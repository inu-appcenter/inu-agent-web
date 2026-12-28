import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import {
  createWebBridgeClient,
  isExtensionAgentEnvironment,
  isLocalActionRunnerAvailable,
  isMobileAppEnvironment,
} from "@inu-appcenter/inu-action-core/web";
import {
  ChatMessage,
  ChatRoom,
  GenerativeCard,
  ComponentCardData,
  ClientActionInstruction,
  ClientActionResult,
  AIState,
} from "../types/agent";
import {
  registerHandBackHandler,
  setViewerSupported,
  siteNameFromUrl,
  startViewerStateListener,
} from "../utils/agentViewer";
import { isTrustedMessage, postToParent } from "../utils/trustedMessage";
import { fetchIntipAccount, getSourcePreference, type IntipAccount } from "../utils/integrations";
import { jobsApi } from "../utils/jobs";
import {
  clearAgentToken,
  exchangeAgentToken,
  getAgentAuthHeaders,
  getAgentToken,
  hasHostSessionBridge,
  isStandaloneAppMode,
  notifyNativeTokenRefreshFailed,
  requestNativeTokenRefresh,
  setDirectAgentToken,
  setExtensionAgentToken,
} from "../utils/agentAuth";
import { meApi, type AgentUserProfile, type MessageFeedbackType } from "../utils/meApi";
import { mergeTimelineMessages } from "../utils/timelineMerge";

export const AGENT_TIMELINE_ROOM_ID = "agent-timeline";

const agentWebBridge = createWebBridgeClient({
  nativeEventNames: ["intipAgentResult", "unidormAgentResult"],
});

const CORE_URL = import.meta.env.VITE_AGENT_CORE_URL || "http://localhost:8000";

/**
 * 주소에 실린 ?token=은 처음 한 번만 읽어 메모리에 두고 주소에서 바로 지운다.
 * 주소에 남은 토큰은 브라우저 기록·접속 기록·Referer로 새어 나갈 수 있다.
 */
function consumeUrlToken(): string {
  if (typeof window === "undefined") return "";
  try {
    const url = new URL(window.location.href);
    const token = url.searchParams.get("token") || "";
    if (token) {
      url.searchParams.delete("token");
      window.history.replaceState(window.history.state, "", url.toString());
    }
    return token;
  } catch {
    return "";
  }
}
const URL_TOKEN = consumeUrlToken();
const STORAGE_KEY = "intip_agent_rooms_v1";

function isPendingActionStatus(id?: string): boolean {
  return Boolean(id && (id === "p2p_action_waiting" || id.startsWith("action_")));
}

function withoutPortalAuthStep(cards?: GenerativeCard[]): GenerativeCard[] | undefined {
  if (!cards) return cards;
  const filtered = cards.filter((c) => !("type" in c && c.type === "PORTAL_AUTH_STEP"));
  return filtered.length === cards.length ? cards : filtered;
}

function settleMessageStatuses(msg: ChatMessage, opts?: { cancelled?: boolean }): ChatMessage {
  const cancelled = Boolean(opts?.cancelled);
  const settleState = (s?: "running" | "completed" | "cancelled") =>
    s === "running" || (s as string) === "handoff"
      ? (cancelled ? ("cancelled" as const) : ("completed" as const))
      : s;
  const toolStatuses = (msg.toolStatuses || [])
    .filter((t) => cancelled || !isPendingActionStatus(t.id))
    .map((t) => ({ ...t, state: settleState(t.state) ?? "completed" }));
  const timeline = (msg.timeline || [])
    .filter((t) => cancelled || !isPendingActionStatus(t.id))
    .map((t) => (t.state ? { ...t, state: settleState(t.state) } : t));
  const plan = msg.plan?.map((item) =>
    item.status === "in_progress" ? { ...item, status: "pending" as const } : item,
  );
  return {
    ...msg,
    isStreaming: false,
    ...(cancelled ? { stopped: true } : {}),
    cards: withoutPortalAuthStep(msg.cards),
    plan,
    toolStatuses,
    timeline,
  };
}

function readRoomsFromStorage(): ChatRoom[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((room: ChatRoom) => ({
      ...room,
      messages: Array.isArray(room.messages) ? room.messages.map((m) => settleMessageStatuses(m)) : [],
    }));
  } catch {
    return [];
  }
}

function mergeRoomsLists(
  base: ChatRoom[],
  incoming: ChatRoom[],
  protectedStreamingRoomId?: string,
): ChatRoom[] {
  if (incoming.length === 0) return base;
  const baseMap = new Map(base.map((r) => [r.id, r]));
  const result: ChatRoom[] = [];
  const seen = new Set<string>();

  for (const inc of incoming) {
    if (!inc || !inc.id) continue;
    seen.add(inc.id);
    const existing = baseMap.get(inc.id);
    if (!existing) {
      result.push(inc);
      continue;
    }
    if (protectedStreamingRoomId && inc.id === protectedStreamingRoomId) {
      result.push(existing);
      continue;
    }
    const existingStreaming = existing.messages.some((m) => m.isStreaming);
    if (existingStreaming && inc.messages.length <= existing.messages.length) {
      result.push(existing);
    } else if (inc.messages.length > existing.messages.length) {
      result.push(inc);
    } else if (
      inc.messages.length === existing.messages.length &&
      inc.messages.length > 0 &&
      !inc.messages.some((m) => m.isStreaming)
    ) {
      result.push(inc);
    } else {
      result.push(existing);
    }
  }

  for (const b of base) {
    if (!seen.has(b.id)) {
      result.push(b);
    }
  }
  return result;
}

function cardSignature(card: GenerativeCard): string {
  const c = card as unknown as Record<string, unknown>;
  const type = String(c.card_type || c.type || "");
  const title = String(c.title || "");
  const items = Array.isArray(c.items)
    ? (c.items as Array<Record<string, unknown>>).map((it) => String(it.title || "")).join("|")
    : "";
  return `${type}::${title}::${items}`;
}

function appendUniqueCard(existing: GenerativeCard[] | undefined, incoming: GenerativeCard): GenerativeCard[] {
  const list = existing || [];
  const sig = cardSignature(incoming);
  if (list.some((item) => cardSignature(item) === sig)) {
    return list;
  }
  return [...list, incoming];
}

/**
 * Agent Task 런타임 사용 여부 (기본값: 사용).
 * /api/v1/agent/* 로 멀티턴 작업(되묻기·승인·계획·브라우저 조작)을 수행한다.
 * URL ?runtime=legacy 또는 VITE_AGENT_RUNTIME=legacy 이면 기존 /api/v1/chat/* 흐름을 쓴다.
 */
/** 포털 로그인 안내를 보여 준 뒤 연동 창을 띄우기까지 기다리는 시간 */
const PORTAL_AUTH_NOTICE_MS = 1200;

const USE_TASK_RUNTIME = (() => {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("runtime");
    return (fromUrl || import.meta.env.VITE_AGENT_RUNTIME || "task") !== "legacy";
  } catch {
    return true;
  }
})();

/** 브라우저 조작(BROWSER_ACTION) 한 번에 허용하는 시간: 페이지 이동 + 포털 자동 로그인까지 */
const BROWSER_ACTION_TIMEOUT_MS = 90_000;

/** 단말기 브라우저 조작 상태 문구 */
function browserActionStatusTitle(action: ClientActionInstruction): string {
  const body = (action.request?.body || {}) as { op?: string; currentUrl?: string };
  const site = siteNameFromUrl(action.request?.url || body.currentUrl);
  switch (body.op) {
    case "open":
      return `${site} 페이지를 여는 중입니다...`;
    case "click":
      return `${site} 화면에서 항목을 누르는 중입니다...`;
    case "type":
      return `${site} 화면에 입력하는 중입니다...`;
    case "select":
      return `${site} 화면에서 항목을 고르는 중입니다...`;
    case "back":
      return `${site} 이전 페이지로 돌아가는 중입니다...`;
    case "read":
      return `${site} 화면을 다시 확인하는 중입니다...`;
    default:
      return `${site}에서 작업 중입니다...`;
  }
}

const generateUUID = (): string => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "room-" + Date.now() + "-" + Math.random().toString(36).substring(2, 9);
};

const PHOTO_COLUMN_NAMES = new Set(["phtFile1", "phtFile2", "photo", "phtImg"]);
const BASE64_LIKE_REGEX = /^[A-Za-z0-9+/=]+$/;

function stripHeavyBinaryFromSsvString(ssv: string): string {
  if (!ssv || (!ssv.includes("SSV:") && !ssv.includes("Dataset:"))) {
    return ssv;
  }
  const RS = String.fromCharCode(30);
  const US = String.fromCharCode(31);
  const records = ssv.split(RS);
  let columnNames: string[] | null = null;
  let hasRowType = false;
  let inDataset = false;

  const cleanedRecords = records.map((record) => {
    if (!record) return record;
    if (record.startsWith("Dataset:")) {
      inDataset = true;
      columnNames = null;
      hasRowType = false;
      return record;
    }
    if (
      !inDataset ||
      record.startsWith("ErrorCode") ||
      record.startsWith("ErrorMsg") ||
      record.startsWith("_Const_") ||
      record.startsWith("ConstColumnInfo")
    ) {
      return record;
    }

    const tokens = record.split(US);
    if (columnNames === null) {
      const parsedCols = tokens.filter(Boolean).map((p) => p.split(":")[0]);
      if (parsedCols.length > 0) {
        hasRowType = parsedCols[0] === "_RowType_";
        columnNames = hasRowType ? parsedCols.slice(1) : parsedCols;
      }
      return record;
    }

    const startIdx = hasRowType || tokens.length === columnNames.length + 1 ? 1 : 0;
    let modified = false;
    const nextTokens = tokens.map((val, idx) => {
      const colIdx = idx - startIdx;
      const colName = colIdx >= 0 && colIdx < columnNames!.length ? columnNames![colIdx] : "";
      const isPhotoCol = PHOTO_COLUMN_NAMES.has(colName);
      const isLongBinary = val.length > 1500 && BASE64_LIKE_REGEX.test(val);
      if ((isPhotoCol && val.length > 0) || isLongBinary) {
        modified = true;
        return "";
      }
      return val;
    });
    return modified ? nextTokens.join(US) : record;
  });

  return cleanedRecords.join(RS);
}

function sanitizeActionCallbackData(data: unknown): unknown {
  if (typeof data === "string") {
    return stripHeavyBinaryFromSsvString(data);
  }
  if (data && typeof data === "object" && !Array.isArray(data)) {
    const obj = data as Record<string, unknown>;
    let cloned: Record<string, unknown> | null = null;
    for (const key of ["ssv", "rawSsv", "timetableSsv"]) {
      const val = obj[key];
      if (typeof val === "string") {
        const cleaned = stripHeavyBinaryFromSsvString(val);
        if (cleaned !== val) {
          if (!cloned) cloned = { ...obj };
          cloned[key] = cleaned;
        }
      }
    }
    return cloned || data;
  }
  return data;
}

export interface UseAgentStreamOptions {
  onHandoffDraft?: (draft: string) => void;
  onRequestExpand?: () => void;
}

export function useAgentStream(options?: UseAgentStreamOptions) {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const [rooms, setRooms] = useState<ChatRoom[]>(() => {
    const initialRooms = readRoomsFromStorage();
    // 요구사항 7: 앱 최초 진입 시 항상 새로운 대화(메인 화면)로 시작
    const emptyRoom = initialRooms.find((r) => r.messages.length === 0);
    if (!emptyRoom) {
      const freshRoom: ChatRoom = {
        id: generateUUID(),
        title: "새로운 대화",
        createdAt: Date.now(),
        messages: [],
      };
      return [freshRoom, ...initialRooms];
    }
    return initialRooms;
  });

  const [currentRoomId, setCurrentRoomId] = useState<string>(() => {
    const requestedRoomId =
      typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("roomId") : null;
    if (requestedRoomId && rooms.some((r) => r.id === requestedRoomId)) {
      return requestedRoomId;
    }
    const emptyRoom = rooms.find((r) => r.messages.length === 0);
    return emptyRoom ? emptyRoom.id : (rooms[0]?.id || generateUUID());
  });
  const [isLoading, setIsLoading] = useState(false);
  const isLoadingRef = useRef(isLoading);
  isLoadingRef.current = isLoading;
  const [clientTenant, setClientTenant] = useState<string>("INTIP");
  const [clientContext, setClientContext] = useState<Record<string, any> | null>(null);
  const [aiState, setAiStateState] = useState<AIState>(() => {
    const params = new URLSearchParams(window.location.search);
    const initialMode = params.get("state") as AIState;
    if (initialMode && ["closed", "listening", "recognized", "thinking", "answering", "expanded"].includes(initialMode)) {
      return initialMode;
    }
    // iframe 안에 있고 mode=floating인 경우 기본적으로 listening 또는 closed로 시작
    const isFloating = params.get("mode") === "floating";
    return isFloating ? "listening" : "expanded";
  });
  const [recognizedText, setRecognizedText] = useState<string>("");
  const clientContextRef = useRef<Record<string, any> | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const activeRunIdRef = useRef<string | null>(null);
  const currentRoomIdRef = useRef(currentRoomId);
  const lastUserMessageRef = useRef<string>("");
  const lastSendGuardRef = useRef<{ roomId: string; text: string; ts: number }>({ roomId: "", text: "", ts: 0 });
  const lastAssistantMsgIdRef = useRef<string>("");
  const lastPendingInstructionRef = useRef<ClientActionInstruction | null>(null);
  const authRetryAttemptedRef = useRef<boolean>(false);
  // 작업 도중 포털 로그인 단계를 보여 주고 있는 메시지(연동이 끝나면 같은 자리에 "연결됐어요")
  const portalAuthStepRef = useRef<{ roomId: string; msgId: string } | null>(null);
  const processedActionIdsRef = useRef<Set<string>>(new Set());
  const actionMetaMapRef = useRef<
    Map<string, { originalMessage: string; roomId: string; msgId: string; runId: string }>
  >(new Map());
  const hasPendingActionRef = useRef<boolean>(false);
  const pendingActionTimerRef = useRef<any>(null);
  const extensionCapabilitiesRef = useRef<string[]>([]);
  const appCapabilitiesRef = useRef<string[]>([]);
  useEffect(() => {
    // 확장 프로그램 기능 확인 (구버전 확장은 capabilities가 없어 서버가 링크 이동만 하는 모드로 동작)
    const probe = () => {
      if (!isExtensionAgentEnvironment()) return;
      void agentWebBridge
        .sendAction("getExtensionStatus", null, 4000)
        .then((res) => {
          const caps = (res?.data as { capabilities?: unknown } | undefined)?.capabilities;
          extensionCapabilitiesRef.current = Array.isArray(caps) ? caps.map(String) : [];
          setViewerSupported(extensionCapabilitiesRef.current);
        })
        .catch(() => undefined);
    };
    probe();
    window.addEventListener("inuCampusExtensionReady", probe);
    window.addEventListener("unidormExtensionReady", probe);
    return () => {
      window.removeEventListener("inuCampusExtensionReady", probe);
      window.removeEventListener("unidormExtensionReady", probe);
    };
  }, []);
  useEffect(() => {
    // 앱 웹뷰에서 직접 실행되는 경우(iframe 부모 없음) 앱에 지원 기능을 직접 확인한다.
    const hasIframeParent =
      typeof window !== "undefined" && Boolean(window.parent) && window.parent !== window;
    if (hasIframeParent || !(window as any).ReactNativeWebView) return;
    void agentWebBridge
      .sendAction("getAgentCapabilities", null, 4000)
      .then((res) => {
        const caps = (res?.data as { capabilities?: unknown } | undefined)?.capabilities;
        if (Array.isArray(caps)) {
          appCapabilitiesRef.current = caps.map(String);
          setViewerSupported(appCapabilitiesRef.current);
        }
      })
      .catch(() => undefined);
  }, []);
  const roomsRef = useRef<ChatRoom[]>(rooms);
  useEffect(() => {
    currentRoomIdRef.current = currentRoomId;
  }, [currentRoomId]);
  useEffect(() => {
    roomsRef.current = rooms;
  }, [rooms]);

  const patchMessage = useCallback(
    (roomId: string, msgId: string, patch: (msg: ChatMessage) => Partial<ChatMessage>) => {
      setRooms((prev) =>
        prev.map((r) =>
          r.id !== roomId
            ? r
            : { ...r, messages: r.messages.map((m) => (m.id === msgId ? { ...m, ...patch(m) } : m)) },
        ),
      );
    },
    [],
  );

  /**
   * 작업 도중 포털 로그인이 필요해졌을 때: 연동 창을 띄우기 전에 이유를 먼저 보여 주고(waiting),
   * 연동이 끝나면 같은 카드를 "연결됐어요"로 바꾼다(linked). 취소면 카드와 진행 표시를 지운다(cancelled).
   */
  const showPortalAuthStep = useCallback(
    (roomId: string, msgId: string, phase: "waiting" | "linked" | "cancelled", instructionUrl?: string) => {
      portalAuthStepRef.current = phase === "waiting" ? { roomId, msgId } : null;
      patchMessage(roomId, msgId, (m) => {
        const otherCards = (m.cards || []).filter((c) => !("type" in c && c.type === "PORTAL_AUTH_STEP"));
        const otherTimeline = (m.timeline || []).filter((t) => t.id !== "portal_auth");
        if (phase === "cancelled") return { cards: otherCards, timeline: otherTimeline };
        const prevCard = (m.cards || []).find((c) => "type" in c && c.type === "PORTAL_AUTH_STEP") as
          | ComponentCardData
          | undefined;
        const siteName =
          prevCard?.data?.siteName || (instructionUrl ? siteNameFromUrl(instructionUrl) : undefined);
        return {
          cards: [
            ...otherCards,
            {
              card_type: "COMPONENT_CARD",
              type: "PORTAL_AUTH_STEP",
              data: { phase, siteName, clientContext: clientContextRef.current || undefined },
            } as GenerativeCard,
          ],
          timeline: [
            ...otherTimeline,
            {
              id: "portal_auth",
              type: "tool",
              category: "PORTAL_AUTH",
              text: phase === "waiting" ? "포털 로그인이 필요해 연동 창을 띄웠어요" : "포털 계정 연결 완료",
              state: phase === "waiting" ? "running" : "completed",
              timestamp: Date.now(),
            },
          ],
        };
      });
    },
    [patchMessage],
  );

  /**
   * Agent Task 런타임 전용 이벤트(TASK / PLAN / ASK_USER / CONFIRM_REQUIRED / ERROR)를 처리한다.
   * 처리했으면 true를 돌려주고, 나머지 이벤트(TOKEN, CARD, STATUS, ACTION_REQUIRED …)는 기존 로직이 처리한다.
   */
  const applyTaskEvent = useCallback(
    (event: any, roomId: string, msgId: string): boolean => {
      if (!USE_TASK_RUNTIME) return false;
      switch (event.event_type) {
        case "TASK":
          setRooms((prev) =>
            prev.map((r) =>
              r.id === roomId
                ? { ...r, taskId: event.task_id || r.taskId, taskStatus: event.task_status || r.taskStatus }
                : r,
            ),
          );
          if (event.task_status === "completed" || event.task_status === "failed") {
            patchMessage(roomId, msgId, settleMessageStatuses);
          }
          // 계획은 PLAN 이벤트가 온 답변에만 붙인다 (응답마다 같은 목록이 반복되지 않도록)
          return true;
        case "PLAN":
          patchMessage(roomId, msgId, () => ({ plan: event.plan || [] }));
          return true;
        case "ASK_USER":
          patchMessage(roomId, msgId, (m) => ({ ask: event.ask, cards: withoutPortalAuthStep(m.cards) }));
          return true;
        case "CONFIRM_REQUIRED":
          patchMessage(roomId, msgId, (m) => ({
            confirmation: event.confirmation,
            confirmationState: "pending",
            cards: withoutPortalAuthStep(m.cards),
          }));
          return true;
        case "ERROR":
          patchMessage(roomId, msgId, (m) => ({
            content: m.content || event.error || "요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.",
          }));
          return true;
        default:
          return false;
      }
    },
    [patchMessage],
  );

  /** 이번 요청에 실을 인팁 로그인 토큰: 부모·앱이 넘긴 값 → 저장소 → 처음 주소의 ?token= */
  const resolveAuthToken = useCallback((): string => {
    let stored = "";
    try {
      stored =
        localStorage.getItem("accessToken") ||
        localStorage.getItem("token") ||
        sessionStorage.getItem("accessToken") ||
        "";
    } catch {
      stored = "";
    }
    return String(clientContextRef.current?.accessToken || clientContextRef.current?.auth || stored || URL_TOKEN || "");
  }, []);

  /** 설정 > 연동 탭: 인팁 계정 토큰이 살아 있는지 서버에 묻는다 */
  const checkIntipAccount = useCallback(
    (): Promise<IntipAccount> => fetchIntipAccount(CORE_URL, resolveAuthToken()),
    [resolveAuthToken],
  );

  /** 설정 > 작업 탭: 에이전트 예약 작업 */
  const jobs = useMemo(() => jobsApi(CORE_URL, resolveAuthToken), [resolveAuthToken]);

  /** 에이전트 자체 영속 API (대화·프로필·기억·피드백) */
  const me = useMemo(() => meApi(CORE_URL, resolveAuthToken), [resolveAuthToken]);

  const [agentProfile, setAgentProfile] = useState<AgentUserProfile | null>(null);
  const [agentProfileLoaded, setAgentProfileLoaded] = useState(false);
  const [timelineCursor, setTimelineCursor] = useState<number | null>(null);
  const [hasMoreTimeline, setHasMoreTimeline] = useState(false);

  const openAgentTimeline = useCallback(() => {
    setRooms((prev) => {
      const existing = prev.find((r) => r.id === AGENT_TIMELINE_ROOM_ID);
      if (existing) {
        const nextTitle = existing.title === "에이전트 타임라인" ? "에이전트" : existing.title;
        const sortedMessages = mergeTimelineMessages(existing.messages, []);
        const orderChanged =
          sortedMessages.length !== existing.messages.length ||
          sortedMessages.some((m, i) => m.id !== existing.messages[i]?.id);
        if (nextTitle === existing.title && !orderChanged) {
          return prev;
        }
        return prev.map((r) =>
          r.id === AGENT_TIMELINE_ROOM_ID
            ? { ...r, title: nextTitle, messages: sortedMessages }
            : r,
        );
      }
      return [
        {
          id: AGENT_TIMELINE_ROOM_ID,
          title: "에이전트",
          createdAt: Date.now(),
          messages: [],
        },
        ...prev,
      ];
    });
    setCurrentRoomId(AGENT_TIMELINE_ROOM_ID);

    // 직접 에이전트 탭에 진입한 경우 미읽음 선톡 메시지를 일괄 읽음 처리한다.
    const timeline = roomsRef.current.find((r) => r.id === AGENT_TIMELINE_ROOM_ID);
    const unreadIds = (timeline?.messages || [])
      .filter((m) => m.isProactive && !m.readAt && typeof m.serverMessageId === "number")
      .map((m) => m.serverMessageId!);
    if (unreadIds.length > 0) {
      const nowIso = new Date().toISOString();
      setRooms((prev) =>
        prev.map((r) =>
          r.id !== AGENT_TIMELINE_ROOM_ID
            ? r
            : {
                ...r,
                messages: r.messages.map((m) =>
                  m.serverMessageId && unreadIds.includes(m.serverMessageId)
                    ? { ...m, readAt: m.readAt || nowIso }
                    : m,
                ),
              },
        ),
      );
      void Promise.allSettled(unreadIds.map((id) => me.markRead(id)));
    }
  }, [me]);

  const unreadProactiveCount = useMemo(() => {
    const timelineRoom = rooms.find((r) => r.id === AGENT_TIMELINE_ROOM_ID);
    if (!timelineRoom) return 0;
    return timelineRoom.messages.filter((m) => m.isProactive && !m.readAt).length;
  }, [rooms]);

  /** 선톡 메시지 피드백 제출 */
  const submitMessageFeedback = useCallback(
    async (serverMessageId: number, feedback: MessageFeedbackType, topic?: string) => {
      try {
        await me.sendFeedback(serverMessageId, feedback, topic);
        setRooms((prev) =>
          prev.map((r) => ({
            ...r,
            messages: r.messages.map((m) =>
              m.serverMessageId === serverMessageId ? { ...m, feedback } : m,
            ),
          })),
        );
      } catch {
        // 피드백 실패는 UI를 깨뜨리지 않는다
      }
    },
    [me],
  );

  /** 서버 영속 메시지를 전용 에이전트 타임라인 방에 병합 */
  const syncServerTimeline = useCallback(async (beforeId?: number): Promise<boolean> => {
    try {
      const page = await me.listMessages(30, beforeId);
      if (beforeId !== undefined || timelineCursor === null) {
        setHasMoreTimeline(Boolean(page.hasMore));
        setTimelineCursor(page.nextCursor ?? null);
      }
      const mapped: ChatMessage[] = page.messages.map((m) => ({
        id: `srv-${m.id}`,
        serverMessageId: m.id,
        role: m.role === "USER" ? "user" : "assistant",
        isProactive: m.role === "PROACTIVE",
        sourceType: m.sourceType,
        feedback: m.feedback,
        actions: Array.isArray(m.actions) ? m.actions : undefined,
        readAt: m.readAt ?? null,
        content: m.content,
        cards: m.cards,
        timestamp: m.createdAt || new Date().toISOString(),
      }));
      setRooms((prev) => {
        const hasTimeline = prev.some((r) => r.id === AGENT_TIMELINE_ROOM_ID);
        if (!hasTimeline) {
          if (mapped.length === 0) return prev;
          return [
            {
              id: AGENT_TIMELINE_ROOM_ID,
              title: "에이전트",
              createdAt: Date.now(),
              messages: mergeTimelineMessages([], mapped),
            },
            ...prev,
          ];
        }
        return prev.map((r) => {
          if (r.id !== AGENT_TIMELINE_ROOM_ID) return r;
          const nextTitle = r.title === "에이전트 타임라인" ? "에이전트" : r.title;
          const nextMessages = mergeTimelineMessages(r.messages, mapped);
          return { ...r, title: nextTitle, messages: nextMessages };
        });
      });
      return true;
    } catch {
      return false;
    }
  }, [me, timelineCursor]);

  // 인팁 토큰이 확보되면 에이전트 자체 JWT로 자동 교환(쿠키 미사용, iframe 대응) 후 프로필·타임라인 동기화
  const serverSyncedRef = useRef<boolean>(false);
  const lastSyncedUserIdRef = useRef<string | null>(null);
  const reloadAgentProfile = useCallback(async (): Promise<AgentUserProfile | null> => {
    serverSyncedRef.current = false;
    const extToken = resolveAuthToken();
    if (!extToken && !getAgentToken()) {
      return null;
    }
    if (!getAgentToken() && extToken) {
      const exchanged = await exchangeAgentToken(
        CORE_URL,
        extToken,
        clientTenant === "UNIDORM" ? "UNIDORM" : "INTIP",
      );
      if (!exchanged) return null;
    }
    serverSyncedRef.current = true;
    try {
      const [prof] = await Promise.all([me.getProfile().catch(() => null), syncServerTimeline()]);
      if (prof) setAgentProfile(prof);
      setAgentProfileLoaded(true);
      return prof;
    } catch {
      serverSyncedRef.current = false;
      return null;
    }
  }, [clientTenant, me, resolveAuthToken, syncServerTimeline]);

  useEffect(() => {
    if (serverSyncedRef.current) return;
    let cancelled = false;
    const run = async () => {
      const extToken = resolveAuthToken();
      if (!extToken && !getAgentToken()) {
        return;
      }
      if (!getAgentToken() && extToken) {
        const exchanged = await exchangeAgentToken(
          CORE_URL,
          extToken,
          clientTenant === "UNIDORM" ? "UNIDORM" : "INTIP",
        );
        if (!exchanged || cancelled) return;
      }
      if (serverSyncedRef.current || cancelled) return;
      serverSyncedRef.current = true;
      try {
        const [prof] = await Promise.all([me.getProfile().catch(() => null), syncServerTimeline()]);
        if (!cancelled) {
          if (prof) setAgentProfile(prof);
          setAgentProfileLoaded(true);
        }
      } catch {
        serverSyncedRef.current = false;
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [clientContext, clientTenant, me, resolveAuthToken, syncServerTimeline]);

  // URL 쿼리 ?messageId= 또는 부모 postMessage FOCUS_MESSAGE 수신 시 에이전트 타임라인으로 이동 후 스크롤 및 읽음 처리
  useEffect(() => {
    const focusByMessageId = (rawId: unknown) => {
      const id = Number(rawId);
      if (!Number.isFinite(id) || id <= 0) return;
      openAgentTimeline();
      void me
        .markRead(id)
        .then(() => {
          const nowIso = new Date().toISOString();
          setRooms((prev) =>
            prev.map((r) =>
              r.id !== AGENT_TIMELINE_ROOM_ID
                ? r
                : {
                    ...r,
                    messages: r.messages.map((m) =>
                      m.serverMessageId === id ? { ...m, readAt: m.readAt || nowIso } : m,
                    ),
                  },
            ),
          );
        })
        .catch(() => undefined);
      setTimeout(() => {
        const el = document.querySelector(`[data-server-message-id="${id}"]`);
        if (el && "scrollIntoView" in el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 250);
    };

    const params = new URLSearchParams(window.location.search);
    const initialMsgId = params.get("messageId");
    if (initialMsgId) focusByMessageId(initialMsgId);

    const onMessage = (ev: MessageEvent) => {
      const data = ev.data;
      if (!data || typeof data !== "object") return;
      // 단독 앱(inu-agent-app) WebView 토큰 갱신 일시 실패 알림 수신
      if (data.type === "AGENT_SESSION_REFRESH_FAILED" && ev.origin === window.location.origin) {
        notifyNativeTokenRefreshFailed();
        return;
      }
      // 단독 앱(inu-agent-app) WebView가 주입하는 자체 세션 JWT 수신 (same-origin 검증)
      if (
        data.type === "AGENT_SESSION_TOKEN" &&
        typeof data.accessToken === "string" &&
        ev.origin === window.location.origin
      ) {
        setDirectAgentToken(data.accessToken, typeof data.expiresIn === "number" ? data.expiresIn : 1800);
        const incomingCaps = Array.isArray(data.capabilities) ? data.capabilities.map(String) : null;
        if (incomingCaps) {
          appCapabilitiesRef.current = incomingCaps;
          setViewerSupported(incomingCaps);
        }
        const prev = clientContextRef.current || {};
        const nextCtx: Record<string, any> = {
          ...prev,
          isApp: true,
          ...(typeof data.hasActionRunner === "boolean" ? { hasActionRunner: data.hasActionRunner } : {}),
          ...(incomingCaps ? { capabilities: incomingCaps, browserActions: incomingCaps.includes("browser_action") } : {}),
          portal:
            typeof data.portalLinked === "boolean" || typeof data.studentId === "string"
              ? {
                  ...(prev.portal || {}),
                  linked: Boolean(data.portalLinked),
                  studentId: typeof data.studentId === "string" ? data.studentId : (prev.portal?.studentId || ""),
                }
              : prev.portal,
        };
        clientContextRef.current = nextCtx;
        setClientContext(nextCtx);
        const incomingUserId =
          typeof data.userId === "string" && data.userId.trim() ? data.userId.trim() : null;
        const shouldSyncInitial =
          !serverSyncedRef.current ||
          (incomingUserId !== null && lastSyncedUserIdRef.current !== incomingUserId);
        if (shouldSyncInitial) {
          serverSyncedRef.current = true;
          if (incomingUserId) {
            lastSyncedUserIdRef.current = incomingUserId;
          }
          void Promise.all([me.getProfile().catch(() => null), syncServerTimeline()]).then(([prof]) => {
            if (prof) setAgentProfile(prof);
            setAgentProfileLoaded(true);
          });
        }
        return;
      }
      if (!isTrustedMessage(ev)) return;
      if (data.type === "FOCUS_MESSAGE") {
        focusByMessageId(data.messageId);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [me, openAgentTimeline, syncServerTimeline]);

  const applyExtensionSession = useCallback(
    (payload: unknown) => {
      const data = payload as {
        accessToken?: unknown;
        expiresIn?: unknown;
        userId?: unknown;
        portalLinked?: unknown;
        studentId?: unknown;
      } | null;
      if (!data || typeof data.accessToken !== "string" || !data.accessToken.trim()) return;
      setExtensionAgentToken(
        data.accessToken,
        typeof data.expiresIn === "number" ? data.expiresIn : 1800,
      );
      const prev = clientContextRef.current || {};
      const nextCtx: Record<string, any> = {
        ...prev,
        hasExtension: true,
        portal:
          typeof data.portalLinked === "boolean" || typeof data.studentId === "string"
            ? {
                ...(prev.portal || {}),
                linked: Boolean(data.portalLinked),
                studentId:
                  typeof data.studentId === "string" ? data.studentId : (prev.portal?.studentId || ""),
              }
            : prev.portal,
      };
      clientContextRef.current = nextCtx;
      setClientContext(nextCtx);
      const incomingUserId =
        typeof data.userId === "string" && data.userId.trim() ? data.userId.trim() : null;
      const shouldSyncInitial =
        !serverSyncedRef.current ||
        (incomingUserId !== null && lastSyncedUserIdRef.current !== incomingUserId);
      if (shouldSyncInitial) {
        serverSyncedRef.current = true;
        if (incomingUserId) {
          lastSyncedUserIdRef.current = incomingUserId;
        }
        void Promise.all([me.getProfile().catch(() => null), syncServerTimeline()]).then(([prof]) => {
          if (prof) setAgentProfile(prof);
          setAgentProfileLoaded(true);
        });
      }
    },
    [me, syncServerTimeline],
  );

  useEffect(() => {
    // PC 크롬 확장 통합 에이전트 세션 조회 및 갱신/해제 이벤트 수신
    const inIframe =
      typeof window !== "undefined" && Boolean(window.parent) && window.parent !== window;
    const syncExtSession = () => {
      if (inIframe || !isExtensionAgentEnvironment()) return;
      void agentWebBridge
        .sendAction("getAgentSession", null, 4000)
        .then((res) => {
          if (res?.success && res.data) {
            applyExtensionSession(res.data);
          }
        })
        .catch(() => undefined);
    };
    const onExtMessage = (ev: MessageEvent) => {
      if (ev.source !== window || ev.origin !== window.location.origin) return;
      const msg = ev.data;
      if (!msg || typeof msg !== "object" || msg.direction !== "ext-to-web") return;
      if (msg.type === "agentSessionUpdated") {
        applyExtensionSession(msg.data);
      } else if (msg.type === "agentSessionCleared") {
        clearAgentToken();
      }
    };
    syncExtSession();
    window.addEventListener("inuCampusExtensionReady", syncExtSession);
    window.addEventListener("unidormExtensionReady", syncExtSession);
    window.addEventListener("message", onExtMessage);
    return () => {
      window.removeEventListener("inuCampusExtensionReady", syncExtSession);
      window.removeEventListener("unidormExtensionReady", syncExtSession);
      window.removeEventListener("message", onExtMessage);
    };
  }, [applyExtensionSession]);

  const notifyParentStateChange = useCallback((state: AIState, text?: string) => {
    if (typeof window !== "undefined" && window.parent && window.parent !== window) {
      postToParent({
          type: "AI_STATE_CHANGE",
          state,
          payload: {
            recognizedText: text !== undefined ? text : recognizedText,
          },
        });
    }
  }, [recognizedText]);

  const setAiState = useCallback((nextState: AIState) => {
    setAiStateState(nextState);
    notifyParentStateChange(nextState);
  }, [notifyParentStateChange]);

  // Initialize client tenant from URL parameter e.g. ?client=UNIDORM
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const clientParam = params.get("client") || import.meta.env.VITE_DEFAULT_CLIENT || "INTIP";
    setClientTenant(clientParam.toUpperCase());
    
    // 초기 로드시 상태 전송
    notifyParentStateChange(aiState);
  }, []);

  // Save rooms to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(rooms));
    } catch (e) {
      console.warn("로컬 대화방 저장 실패:", e);
    }
  }, [rooms]);

  // Sync rooms updated in another WebView or browser tab
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue);
        if (Array.isArray(parsed)) {
          setRooms((prev) =>
            mergeRoomsLists(prev, parsed, isLoadingRef.current ? currentRoomIdRef.current : undefined),
          );
        }
      } catch {
        // 무시
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const flushRoomsToStorage = useCallback(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(roomsRef.current));
    } catch (e) {
      console.warn("로컬 대화방 동기 저장 실패:", e);
    }
  }, []);

  const applyHandoffRoom = useCallback((roomId?: string, room?: ChatRoom, draft?: string) => {
    if (room && room.id) {
      setRooms((prev) => mergeRoomsLists(prev, [room]));
      setCurrentRoomId(room.id);
      currentRoomIdRef.current = room.id;
    } else if (roomId) {
      const stored = readRoomsFromStorage();
      if (stored.length > 0) {
        setRooms((prev) => mergeRoomsLists(prev, stored));
      }
      if (stored.some((r) => r.id === roomId) || roomsRef.current.some((r) => r.id === roomId)) {
        setCurrentRoomId(roomId);
        currentRoomIdRef.current = roomId;
      }
    }
    if (typeof draft === "string" && draft.trim()) {
      optionsRef.current?.onHandoffDraft?.(draft);
    }
  }, []);

  const currentRoom = rooms.find((r) => r.id === currentRoomId) || rooms[0];

  const createNewRoom = useCallback(() => {
    setRooms((prev) => {
      const activeId = currentRoomIdRef.current;
      // 1. 현재 방이 이미 일반 빈 대화방이라면 현재 방 유지
      const current = prev.find((r) => r.id === activeId);
      if (current && current.id !== AGENT_TIMELINE_ROOM_ID && current.messages.length === 0) {
        return prev;
      }

      // 2. 다른 일반 방 중 빈 대화방이 있다면 그 방으로 전환 (에이전트 타임라인 방 제외)
      const existingEmptyRoom = prev.find(
        (r) => r.id !== AGENT_TIMELINE_ROOM_ID && r.messages.length === 0,
      );
      if (existingEmptyRoom) {
        setCurrentRoomId(existingEmptyRoom.id);
        currentRoomIdRef.current = existingEmptyRoom.id;
        return prev;
      }

      // 3. 메시지가 있는 방만 있다면 새로운 대화방 생성
      const newId = generateUUID();
      const newRoom: ChatRoom = {
        id: newId,
        title: "새로운 대화",
        createdAt: Date.now(),
        messages: [],
      };
      setCurrentRoomId(newId);
      currentRoomIdRef.current = newId;
      return [newRoom, ...prev];
    });
  }, []);

  const sendCancelClientAction = useCallback((actionId: string, roomId: string) => {
    const hasIframeParent =
      typeof window !== "undefined" && Boolean(window.parent) && window.parent !== window;
    const hasNative = !hasIframeParent && Boolean((window as any).ReactNativeWebView);
    const hasExtension = !hasIframeParent && !hasNative && isExtensionAgentEnvironment();

    if (hasIframeParent) {
      postToParent({
        type: "CANCEL_AGENT_ACTION",
        requestId: actionId,
        actionId,
        sessionId: roomId,
      });
    } else if (hasNative) {
      (window as any).ReactNativeWebView.postMessage(
        JSON.stringify({
          type: "cancelAgentAction",
          requestId: actionId,
          payload: { actionId },
          sessionId: roomId,
        }),
      );
    } else if (hasExtension) {
      void agentWebBridge
        .sendAction("cancelAgentAction", { actionId, sessionId: roomId }, 3000)
        .catch(() => undefined);
    }
  }, []);

  const stopGeneration = useCallback(() => {
    const activeRoomId = currentRoomIdRef.current;
    const pendingActionId = lastPendingInstructionRef.current?.action_id;

    // 현재 실행 세대를 무효화해 뒤늦게 도착하는 단말기 결과·콜백을 무시한다
    activeRunIdRef.current = null;

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (pendingActionTimerRef.current) {
      clearTimeout(pendingActionTimerRef.current);
      pendingActionTimerRef.current = null;
    }
    hasPendingActionRef.current = false;
    lastPendingInstructionRef.current = null;

    if (portalAuthStepRef.current) {
      const step = portalAuthStepRef.current;
      showPortalAuthStep(step.roomId, step.msgId, "cancelled");
    }

    if (pendingActionId) {
      sendCancelClientAction(pendingActionId, activeRoomId);
    }

    setIsLoading(false);
    setRooms((prev) =>
      prev.map((r) =>
        r.id === activeRoomId
          ? {
              ...r,
              messages: r.messages.map((m) =>
                m.isStreaming ? settleMessageStatuses(m, { cancelled: true }) : m,
              ),
            }
          : r,
      ),
    );
  }, [sendCancelClientAction, showPortalAuthStep]);

  const deleteRoom = useCallback((id: string) => {
    if (isLoadingRef.current && currentRoomIdRef.current === id) {
      stopGeneration();
    }
    setRooms((prev) => {
      let next = prev.filter((r) => r.id !== id);
      // 보고 있던 대화를 지우면 빈 대화(홈)로 이동한다. 다른 대화로 튀지 않게 하기 위해서다.
      if (currentRoomIdRef.current === id || next.length === 0) {
        let empty = next.find((r) => r.messages.length === 0);
        if (!empty) {
          empty = { id: generateUUID(), title: "새로운 대화", createdAt: Date.now(), messages: [] };
          next = [empty, ...next];
        }
        if (currentRoomIdRef.current === id) {
          setCurrentRoomId(empty.id);
          currentRoomIdRef.current = empty.id;
        }
      }
      return next;
    });
  }, [stopGeneration]);

  /** 삭제 직후 "실행 취소"로 대화를 원래 자리에 되돌린다. */
  const restoreRoom = useCallback((room: ChatRoom, index: number, makeCurrent: boolean) => {
    setRooms((prev) => {
      if (prev.some((r) => r.id === room.id)) return prev;
      const at = Math.min(Math.max(index, 0), prev.length);
      return [...prev.slice(0, at), room, ...prev.slice(at)];
    });
    if (makeCurrent) {
      setCurrentRoomId(room.id);
      currentRoomIdRef.current = room.id;
    }
  }, []);

  const updateRoomTitle = useCallback((id: string, title: string) => {
    setRooms((prev) =>
      prev.map((r) => (r.id === id ? { ...r, title } : r))
    );
  }, []);

  const clearHistory = useCallback(() => {
    if (isLoadingRef.current) {
      stopGeneration();
    }
    const freshId = generateUUID();
    setRooms([{ id: freshId, title: "새로운 대화", createdAt: Date.now(), messages: [] }]);
    setCurrentRoomId(freshId);
  }, [stopGeneration]);

  const armPendingActionTimeout = useCallback(
    (action: ClientActionInstruction, targetRoomId: string, targetMsgId: string) => {
      if (pendingActionTimerRef.current) {
        clearTimeout(pendingActionTimerRef.current);
      }
      const timeoutMs =
        action.protocol === "BROWSER_ACTION" ? BROWSER_ACTION_TIMEOUT_MS + 5000 : 50000;
      pendingActionTimerRef.current = setTimeout(() => {
        if (hasPendingActionRef.current) {
          hasPendingActionRef.current = false;
          setIsLoading(false);
          setRooms((prev) =>
            prev.map((r) => {
              if (r.id !== targetRoomId) return r;
              return {
                ...r,
                messages: r.messages.map((msg) => {
                  if (msg.id !== targetMsgId) return msg;
                  return {
                    ...msg,
                    content:
                      "기기 연동 응답 시간이 초과되었습니다. 포털 연동 상태를 확인한 뒤 다시 시도해 주세요.",
                    toolStatuses: (msg.toolStatuses || []).filter(
                      (t) => t.id !== "p2p_action_waiting" && !t.id.startsWith("action_"),
                    ),
                    timeline: (msg.timeline || []).filter(
                      (t) => t.id !== "p2p_action_waiting" && !t.id.startsWith("action_"),
                    ),
                    cards: [
                      {
                        card_type: "COMPONENT_CARD",
                        type: "PORTAL_AUTH_REQUIRED",
                        title: "포털 계정 연동 확인",
                        data: { clientContext: clientContextRef.current || undefined },
                      } as GenerativeCard,
                    ],
                    isStreaming: false,
                  };
                }),
              };
            }),
          );
        }
      }, timeoutMs);
    },
    [],
  );

  /**
   * 서버가 발행한 ClientActionInstruction(ERP, LMS, 도서관, BROWSER_SNAPSHOT 등)을
   * 단말기 브릿지(iframe parent / RN WebView / Chrome Extension)로 전달합니다.
   * 브릿지가 없는 일반 웹 환경이면 false를 반환해 호출부가 안내 카드를 표시하도록 합니다.
   */
  const dispatchClientAction = useCallback(
    (
      action: ClientActionInstruction,
      originalMessage: string,
      targetRoomId: string,
      targetMsgId: string,
      runId: string,
    ): boolean => {
      // Android WebView는 child iframe에도 window.ReactNativeWebView를 노출하므로
      // iframe 부모가 있으면 반드시 부모(inu-portal-web) 중계를 우선한다.
      const hasIframeParent =
        typeof window !== "undefined" && Boolean(window.parent) && window.parent !== window;
      const hasNative = !hasIframeParent && Boolean((window as any).ReactNativeWebView);
      const hasExtension = !hasIframeParent && !hasNative && isExtensionAgentEnvironment();

      if (!hasIframeParent && !hasNative && !hasExtension) {
        return false;
      }

      hasPendingActionRef.current = true;
      lastPendingInstructionRef.current = action;
      actionMetaMapRef.current.set(action.action_id, {
        originalMessage,
        roomId: targetRoomId,
        msgId: targetMsgId,
        runId,
      });

      const isBrowserAction = action.protocol === "BROWSER_ACTION";
      const isBrowse =
        action.protocol === "BROWSER_SNAPSHOT" || action.action_type === "BROWSE";
      const statusTitle = isBrowserAction
        ? browserActionStatusTitle(action)
        : isBrowse
        ? action.auth_domain === "STARINU"
          ? "STARinU 페이지를 백그라운드에서 탐색 중입니다..."
          : "인천대학교 페이지를 백그라운드에서 탐색 중입니다..."
        : isStandaloneAppMode()
        ? "이 기기에서 학교 포털을 직접 확인하는 중..."
        : "기기 보안 영역에서 안전하게 학교 시스템 데이터를 확인 중입니다...";

      const actionStatus = {
        id: `action_${action.action_id}`,
        category: action.auth_domain || "PORTAL",
        title: statusTitle,
        state: "running" as const,
      };

      setRooms((prev) =>
        prev.map((r) => {
          if (r.id !== targetRoomId) return r;
          return {
            ...r,
            messages: r.messages.map((msg) => {
              if (msg.id !== targetMsgId) return msg;
              const currentTools = msg.toolStatuses || [];
              const currentTimeline = msg.timeline || [];
              const actionBody = (action.request?.body || {}) as { tabKey?: string; currentUrl?: string };
              const browserSession =
                isBrowserAction && actionBody.tabKey
                  ? {
                      taskId: String(actionBody.tabKey),
                      lastUrl: action.request?.url || actionBody.currentUrl || msg.browserSession?.lastUrl,
                      lastStep: statusTitle,
                    }
                  : msg.browserSession;
              return {
                ...msg,
                browserSession,
                toolStatuses: [...currentTools, actionStatus],
                timeline: [
                  ...currentTimeline,
                  {
                    id: actionStatus.id,
                    type: "tool" as const,
                    text: actionStatus.title,
                    category: actionStatus.category,
                    state: "running",
                    timestamp: Date.now(),
                  },
                ],
              };
            }),
          };
        }),
      );

      const needsConfirm =
        action.action_type === "MUTATION" ||
        action.requires_confirmation === true;
      // 서버 승인 카드에서 이미 승인한 작업(user_confirmed)은 다시 묻지 않으며,
      // 단독 앱과 PC 크롬 확장은 모두 서버 승인 카드 기준으로 동작한다.
      if (needsConfirm && !action.user_confirmed && !hasNative && !hasExtension && hasIframeParent) {
        const label = action.ui_label || "학교 시스템 변경 작업을 실행";
        const confirmed = window.confirm(
          `${label}하시겠습니까?\n확인을 누르면 연동된 세션으로 즉시 실행됩니다.`,
        );
        if (!confirmed) {
          window.dispatchEvent(
            new CustomEvent("intipAgentResult", {
              detail: {
                type: "executeAgentActionResult",
                requestId: action.action_id,
                success: false,
                errorCode: "USER_CANCELLED",
                errorMessage: "사용자가 작업 실행을 취소했습니다.",
              },
            }),
          );
          return true;
        }
      }

      if (hasIframeParent) {
        postToParent({
            type: "EXECUTE_AGENT_ACTION",
            instruction: action,
            requestId: action.action_id,
            sessionId: targetRoomId,
          });
      } else if (hasNative) {
        (window as any).ReactNativeWebView.postMessage(
          JSON.stringify({
            type: "executeAgentAction",
            payload: { instruction: action },
            requestId: action.action_id,
            sessionId: targetRoomId,
          }),
        );
      } else if (hasExtension) {
        void agentWebBridge
          .sendAction(
            "executeAgentAction",
            { instruction: action },
            isBrowserAction ? BROWSER_ACTION_TIMEOUT_MS : 45000,
          )
          .then((extRes) => {
            window.dispatchEvent(
              new CustomEvent("intipAgentResult", {
                detail: {
                  type: "executeAgentActionResult",
                  requestId: action.action_id,
                  success: extRes.success,
                  data: extRes.data,
                  errorCode: extRes.errorCode,
                  errorMessage: extRes.errorMessage,
                },
              }),
            );
          });
      }

      return true;
    },
    [],
  );

  // Listen for Native Mobile App (Action Runner) bridge responses and parent iframe messages
  useEffect(() => {
    const handleActionResult = async (rawPayload: any) => {
      try {
        if (!rawPayload) return;

        // Parent window (inu-portal-web) providing client context (academic, LMS events)
        if (rawPayload.type === "INTIP_CLIENT_CONTEXT" && rawPayload.clientContext) {
          console.log("[INU-Agent-Web] Received client context from parent:", Object.keys(rawPayload.clientContext));
          setClientContext(rawPayload.clientContext);
          clientContextRef.current = rawPayload.clientContext;
          if (Array.isArray(rawPayload.clientContext?.capabilities)) {
            setViewerSupported(rawPayload.clientContext.capabilities.map(String));
          }
          return;
        }

        // Parent window (inu-portal-web) updating token
        if (
          (rawPayload.type === "INTIP_TOKEN_UPDATED" ||
            rawPayload.type === "INTIP_SSO_TOKEN") &&
          (rawPayload.token || rawPayload.accessToken)
        ) {
          const freshToken = rawPayload.token || rawPayload.accessToken;
          console.log("[INU-Agent-Web] Received token update:", Boolean(freshToken));
          if (!clientContextRef.current) {
            clientContextRef.current = {};
          }
          clientContextRef.current.accessToken = freshToken;
          clientContextRef.current.auth = freshToken;
          setClientContext({ ...clientContextRef.current });
          return;
        }

        let actionResult: ClientActionResult | null = null;

        if (rawPayload.type === "executeAgentActionResult" || rawPayload.type === "AGENT_ACTION_RESULT") {
          const isSuccess = rawPayload.success !== undefined
            ? Boolean(rawPayload.success)
            : Boolean(rawPayload.result?.success);

          actionResult = {
            action_id: rawPayload.requestId || rawPayload.payload?.action_id || rawPayload.result?.action_id || "action_reported",
            success: isSuccess,
            data: rawPayload.data !== undefined ? rawPayload.data : rawPayload.result?.data,
            error_message: rawPayload.errorMessage || rawPayload.result?.errorMessage || rawPayload.result?.error_message,
            error_code: rawPayload.errorCode || rawPayload.result?.errorCode || rawPayload.result?.error_code,
          };
        }

        if (!actionResult) return;
        console.log("[INU-Agent-Web] Received native action result:", actionResult);

        if (actionResult.success && isStandaloneAppMode()) {
          const doneId = `action_${actionResult.action_id}`;
          const doneRoomId = actionMetaMapRef.current.get(actionResult.action_id)?.roomId || currentRoomIdRef.current;
          const doneMsgId = actionMetaMapRef.current.get(actionResult.action_id)?.msgId || lastAssistantMsgIdRef.current;
          setRooms((prev) =>
            prev.map((r) =>
              r.id !== doneRoomId
                ? r
                : {
                    ...r,
                    messages: r.messages.map((msg) =>
                      msg.id !== doneMsgId
                        ? msg
                        : {
                            ...msg,
                            toolStatuses: (msg.toolStatuses || []).map((t) =>
                              t.id === doneId
                                ? { ...t, title: "이 기기에서 직접 확인함", state: "completed" as const }
                                : t,
                            ),
                            timeline: (msg.timeline || []).map((t) =>
                              t.id === doneId
                                ? { ...t, text: "이 기기에서 직접 확인함", state: "completed" as const }
                                : t,
                            ),
                          },
                    ),
                  },
            ),
          );
        }

        if (pendingActionTimerRef.current) {
          clearTimeout(pendingActionTimerRef.current);
          pendingActionTimerRef.current = null;
        }

        const actionMeta = actionMetaMapRef.current.get(actionResult.action_id);
        if (!activeRunIdRef.current || (actionMeta?.runId && activeRunIdRef.current !== actionMeta.runId)) {
          return;
        }
        const runId = actionMeta?.runId || activeRunIdRef.current;
        const targetMsgId = actionMeta?.msgId || lastAssistantMsgIdRef.current;
        const targetRoomId = actionMeta?.roomId || currentRoomIdRef.current;
        const resolvedOriginalMessage =
          actionMeta?.originalMessage ?? lastUserMessageRef.current;

        if (processedActionIdsRef.current.has(actionResult.action_id)) {
          return;
        }
        processedActionIdsRef.current.add(actionResult.action_id);

        if (actionResult.error_code === "EXTENSION_CONTEXT_INVALIDATED") {
          window.dispatchEvent(new CustomEvent("inuExtensionContextInvalidated"));
          setRooms((prev) =>
            prev.map((r) =>
              r.id !== targetRoomId
                ? r
                : {
                    ...r,
                    messages: r.messages.map((msg) =>
                      msg.id === targetMsgId
                        ? {
                            ...msg,
                            content:
                              "확장 프로그램이 업데이트되어 페이지를 새로고침해야 합니다. 상단 새로고침 버튼을 누른 뒤 다시 시도해 주세요.",
                            cards: [],
                            isStreaming: false,
                          }
                        : msg
                    ),
                  }
            )
          );
          setIsLoading(false);
          return;
        }

        const isEmbeddedMobileApp =
          isMobileAppEnvironment() || Boolean(clientContextRef.current?.isApp);

        if (!actionResult.success && actionResult.error_code === "AUTH_CANCELLED") {
          hasPendingActionRef.current = false;
          showPortalAuthStep(targetRoomId, targetMsgId, "cancelled");
          setRooms((prev) =>
            prev.map((r) =>
              r.id !== targetRoomId
                ? r
                : {
                    ...r,
                    messages: r.messages.map((msg) =>
                      msg.id === targetMsgId
                        ? {
                            ...msg,
                            content:
                              "포털 연동이 취소되었습니다. 아래 버튼을 눌러 언제든 다시 연동할 수 있어요.",
                            toolStatuses: (msg.toolStatuses || []).filter(
                              (t) => t.id !== "p2p_action_waiting" && !t.id.startsWith("action_"),
                            ),
                            timeline: (msg.timeline || []).filter(
                              (t) => t.id !== "p2p_action_waiting" && !t.id.startsWith("action_"),
                            ),
                            cards: [
                              {
                                card_type: "COMPONENT_CARD",
                                type: "PORTAL_AUTH_REQUIRED",
                                title: "포털 계정 연동이 필요해요",
                                data: { clientContext: clientContextRef.current || undefined },
                              } as GenerativeCard,
                            ],
                            isStreaming: false,
                          }
                        : msg
                    ),
                  }
            )
          );
          setIsLoading(false);
          return;
        }

        if (!actionResult.success && actionResult.error_code === "CONSENT_REQUIRED") {
          hasPendingActionRef.current = false;
          setRooms((prev) =>
            prev.map((r) =>
              r.id !== targetRoomId
                ? r
                : {
                    ...r,
                    messages: r.messages.map((msg) =>
                      msg.id === targetMsgId
                        ? {
                            ...msg,
                            content:
                              "포털 정보 불러오기 동의가 필요합니다. 동의 후 다시 시도해 주세요.",
                            toolStatuses: (msg.toolStatuses || []).filter(
                              (t) => t.id !== "p2p_action_waiting" && !t.id.startsWith("action_"),
                            ),
                            timeline: (msg.timeline || []).filter(
                              (t) => t.id !== "p2p_action_waiting" && !t.id.startsWith("action_"),
                            ),
                            cards: [
                              {
                                card_type: "COMPONENT_CARD",
                                type: "PORTAL_AUTH_REQUIRED",
                                title: "포털 계정 연동 확인",
                                data: { clientContext: clientContextRef.current || undefined },
                              } as GenerativeCard,
                            ],
                            isStreaming: false,
                          }
                        : msg
                    ),
                  }
            )
          );
          setIsLoading(false);
          return;
        }

        // 0. 미인증(AUTH_REQUIRED / NO_CREDENTIALS) 시 확장 전용 로그인 창을 띄우고 1회 자동 재시도
        if (
          !actionResult.success &&
          (actionResult.error_code === "AUTH_REQUIRED" ||
            actionResult.error_code === "NO_CREDENTIALS") &&
          !authRetryAttemptedRef.current &&
          lastPendingInstructionRef.current &&
          !isEmbeddedMobileApp &&
          isExtensionAgentEnvironment()
        ) {
          authRetryAttemptedRef.current = true;
          const pendingInstruction = lastPendingInstructionRef.current;
          // 연동 창을 바로 띄우지 않고, 왜 필요한지 먼저 보여 준 뒤 잠깐 있다가 연다
          showPortalAuthStep(targetRoomId, targetMsgId, "waiting", pendingInstruction.request?.url);
          await new Promise((resolve) => setTimeout(resolve, PORTAL_AUTH_NOTICE_MS));
          if (activeRunIdRef.current !== runId) return;
          const authRes = await agentWebBridge.sendAction("openPortalAuthModal", null, 180000);
          if (activeRunIdRef.current !== runId) return;
          showPortalAuthStep(targetRoomId, targetMsgId, authRes.success ? "linked" : "cancelled");
          if (authRes.errorCode === "EXTENSION_CONTEXT_INVALIDATED") {
            window.dispatchEvent(new CustomEvent("inuExtensionContextInvalidated"));
          }
          if (authRes.success) {
            const retryRes = await agentWebBridge.sendAction(
              "executeAgentAction",
              { instruction: pendingInstruction },
              45000,
            );
            if (activeRunIdRef.current !== runId) return;
            if (retryRes.errorCode === "EXTENSION_CONTEXT_INVALIDATED") {
              window.dispatchEvent(new CustomEvent("inuExtensionContextInvalidated"));
            }
            actionResult = {
              action_id: pendingInstruction.action_id,
              success: retryRes.success,
              data: retryRes.data,
              error_code: retryRes.errorCode,
              error_message: retryRes.errorMessage,
            };
          } else if (authRes.errorCode === "AUTH_CANCELLED") {
            setRooms((prev) =>
              prev.map((r) =>
                r.id !== targetRoomId
                  ? r
                  : {
                      ...r,
                      messages: r.messages.map((msg) =>
                        msg.id === targetMsgId
                          ? {
                              ...msg,
                              content:
                                "포털 연동이 취소되었습니다. 아래 버튼을 눌러 언제든 다시 연동할 수 있어요.",
                              cards: [
                                {
                                  card_type: "COMPONENT_CARD",
                                  type: "PORTAL_AUTH_REQUIRED",
                                  title: "포털 계정 연동이 필요해요",
                                  data: { clientContext: clientContextRef.current || undefined },
                                } as GenerativeCard,
                              ],
                              isStreaming: false,
                            }
                          : msg
                      ),
                    }
              )
            );
            setIsLoading(false);
            return;
          }
        }

        // Agent Task 런타임이면 같은 작업(taskId)을 재개하고, 아니면 기존 action-callback 사용
        const resumeTaskId = USE_TASK_RUNTIME
          ? roomsRef.current.find((r) => r.id === targetRoomId)?.taskId
          : undefined;

        // 대기 안내 문구/임시 카드를 비우고 콜백 결과로 대체

        setRooms((prev) =>
          prev.map((r) => {
            if (r.id !== targetRoomId) return r;
            return {
              ...r,
              messages: r.messages.map((msg) =>
                msg.id === targetMsgId
                  ? {
                      ...msg,
                      // Task 런타임은 대기 문구를 보내지 않으므로 앞서 받은 내용/카드를 유지
                      content: resumeTaskId ? msg.content : "",
                      cards: resumeTaskId ? msg.cards : [],
                      isStreaming: true,
                      toolStatuses: (msg.toolStatuses || []).filter((t) => !isPendingActionStatus(t.id)),
                      timeline: (msg.timeline || []).filter((t) => !isPendingActionStatus(t.id)),
                    }
                  : msg
              ),
            };
          })
        );

        const sanitizedCallbackData = sanitizeActionCallbackData(actionResult.data);
        let dispatchedChainedAction = false;
        const cbController = new AbortController();
        abortControllerRef.current = cbController;
        setIsLoading(true);

        // 1. Resume Stream via POST /api/v1/chat/action-callback
        const roomScope = targetRoomId === AGENT_TIMELINE_ROOM_ID ? "TIMELINE" : "CHAT_ROOM";
        const scopedClientContext = {
          ...(clientContextRef.current || {}),
          roomScope,
        };
        try {
          const callbackUrl = resumeTaskId
            ? `${CORE_URL}/api/v1/agent/resume`
            : `${CORE_URL}/api/v1/chat/action-callback`;
          const callbackBody = resumeTaskId
            ? {
                taskId: resumeTaskId,
                kind: "client_action",
                action_id: actionResult.action_id,
                success: actionResult.success,
                data: sanitizedCallbackData,
                error_code: actionResult.error_code,
                error_message: actionResult.error_message,
                client: clientTenant,
                clientContext: scopedClientContext,
              }
            : {
                action_id: actionResult.action_id,
                session_id: targetRoomId,
                success: actionResult.success,
                data: sanitizedCallbackData,
                error_code: actionResult.error_code,
                error_message: actionResult.error_message,
                original_message: resolvedOriginalMessage,
                client: clientTenant,
                client_context: scopedClientContext,
              };
          const cbAuthToken = resolveAuthToken();
          let cbUsedAgentToken = getAgentToken();
          if (!cbAuthToken && !cbUsedAgentToken && hasHostSessionBridge()) {
            const refreshed = await requestNativeTokenRefresh("");
            if (refreshed) {
              cbUsedAgentToken = refreshed;
            }
          }
          const cbHeaders: Record<string, string> = {
            "Content-Type": "application/json",
            "X-AppCenter-Client": clientTenant,
            ...getAgentAuthHeaders(),
          };
          if (cbAuthToken) {
            cbHeaders["Authorization"] = cbAuthToken.startsWith("Bearer ")
              ? cbAuthToken
              : `Bearer ${cbAuthToken}`;
            cbHeaders["Auth"] = cbAuthToken.startsWith("Bearer ")
              ? cbAuthToken.replace("Bearer ", "").trim()
              : cbAuthToken.trim();
          }

          let callbackResponse = await fetch(callbackUrl, {
            method: "POST",
            headers: cbHeaders,
            body: JSON.stringify(callbackBody),
            signal: cbController.signal,
          });

          if (callbackResponse.status === 401 && !cbAuthToken && hasHostSessionBridge()) {
            const refreshed = await requestNativeTokenRefresh(cbUsedAgentToken);
            if (refreshed) {
              cbUsedAgentToken = refreshed;
              callbackResponse = await fetch(callbackUrl, {
                method: "POST",
                headers: {
                  ...cbHeaders,
                  ...getAgentAuthHeaders(),
                },
                body: JSON.stringify(callbackBody),
                signal: cbController.signal,
              });
            }
          }

          if (!callbackResponse.ok || !callbackResponse.body) {
            throw new Error(`Action callback failed with status ${callbackResponse.status}`);
          }

          const reader = callbackResponse.body.getReader();
          const decoder = new TextDecoder("utf-8");
          let cbBuffer = "";

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            cbBuffer += decoder.decode(value, { stream: true });
            const lines = cbBuffer.split("\n");
            cbBuffer = lines.pop() || "";

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed || !trimmed.startsWith("data: ")) continue;
              const jsonStr = trimmed.slice(6);
              if (jsonStr === "[DONE]") continue;

              try {
                const event = JSON.parse(jsonStr);
                if (applyTaskEvent(event, targetRoomId, targetMsgId)) continue;

                if (event.event_type === "STATUS") {
                  const statusItem = {
                    id: event.status_id || `tool_${Date.now()}`,
                    category: event.status_category || "SYSTEM",
                    title: event.status_title || "작업 처리 중...",
                    state: event.status_state || "running",
                  };
                  setRooms((prev) =>
                    prev.map((r) => {
                      if (r.id !== targetRoomId) return r;
                      return {
                        ...r,
                        messages: r.messages.map((msg) => {
                          if (msg.id !== targetMsgId) return msg;
                          const currentTools = msg.toolStatuses || [];
                          const existingIdx = currentTools.findIndex((t) => t.id === statusItem.id);
                          const updatedTools = existingIdx >= 0
                            ? [...currentTools.slice(0, existingIdx), statusItem, ...currentTools.slice(existingIdx + 1)]
                            : [...currentTools, statusItem];

                          const currentTimeline = msg.timeline || [];
                          const timelineIdx = currentTimeline.findIndex((t) => t.id === statusItem.id);
                          const updatedTimeline = timelineIdx >= 0
                            ? [
                                ...currentTimeline.slice(0, timelineIdx),
                                {
                                  ...currentTimeline[timelineIdx],
                                  text: statusItem.title,
                                  category: statusItem.category,
                                  state: statusItem.state,
                                },
                                ...currentTimeline.slice(timelineIdx + 1),
                              ]
                            : [
                                ...currentTimeline,
                                {
                                  id: statusItem.id,
                                  type: "tool" as const,
                                  text: statusItem.title,
                                  category: statusItem.category,
                                  state: statusItem.state,
                                  timestamp: Date.now(),
                                },
                              ];

                          return {
                            ...msg,
                            toolStatuses: updatedTools,
                            timeline: updatedTimeline,
                          };
                        }),
                      };
                    })
                  );
                } else if (event.event_type === "CARD" && event.card) {
                  setRooms((prev) =>
                    prev.map((r) => {
                      if (r.id !== targetRoomId) return r;
                      return {
                        ...r,
                        messages: r.messages.map((msg) =>
                          msg.id === targetMsgId
                            ? { ...msg, cards: appendUniqueCard(withoutPortalAuthStep(msg.cards), event.card!) }
                            : msg
                        ),
                      };
                    })
                  );
                } else if (event.event_type === "THINKING" && event.thinking) {
                  setRooms((prev) =>
                    prev.map((r) => {
                      if (r.id !== targetRoomId) return r;
                      return {
                        ...r,
                        messages: r.messages.map((msg) => {
                          if (msg.id !== targetMsgId) return msg;
                          const prevTimeline = msg.timeline || [];
                          const lastItem = prevTimeline[prevTimeline.length - 1];
                          const updatedTimeline =
                            lastItem && lastItem.type === "thinking"
                              ? [
                                  ...prevTimeline.slice(0, -1),
                                  { ...lastItem, text: lastItem.text + event.thinking },
                                ]
                              : [
                                  ...prevTimeline,
                                  {
                                    id: `think_cb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                                    type: "thinking" as const,
                                    text: event.thinking,
                                    timestamp: Date.now(),
                                  },
                                ];
                          return {
                            ...msg,
                            thinking: (msg.thinking || "") + event.thinking,
                            timeline: updatedTimeline,
                          };
                        }),
                      };
                    }),
                  );
                } else if (event.event_type === "ACTION_REQUIRED" && event.action) {
                  if (activeRunIdRef.current !== runId) break;
                  const chainedAction: ClientActionInstruction = event.action;
                  const dispatched = dispatchClientAction(
                    chainedAction,
                    resolvedOriginalMessage,
                    targetRoomId,
                    targetMsgId,
                    runId,
                  );
                  if (dispatched) {
                    dispatchedChainedAction = true;
                    armPendingActionTimeout(chainedAction, targetRoomId, targetMsgId);
                  }
                } else if (event.event_type === "TOKEN" && event.content) {
                  setRooms((prev) =>
                    prev.map((r) => {
                      if (r.id !== targetRoomId) return r;
                      return {
                        ...r,
                        messages: r.messages.map((msg) =>
                          msg.id === targetMsgId
                            ? { ...msg, content: msg.content + event.content, cards: withoutPortalAuthStep(msg.cards) }
                            : msg
                        ),
                      };
                    })
                  );
                } else if (event.event_type === "DONE") {
                  actionMetaMapRef.current.delete(actionResult.action_id);
                  if (!dispatchedChainedAction) {
                    hasPendingActionRef.current = false;
                    setIsLoading(false);
                  }
                  setRooms((prev) =>
                    prev.map((r) => {
                      if (r.id !== targetRoomId) return r;
                      return {
                        ...r,
                        messages: r.messages.map((msg) =>
                          msg.id === targetMsgId
                            ? dispatchedChainedAction
                              ? {
                                  ...msg,
                                  toolStatuses: (msg.toolStatuses || []).filter((t) => !isPendingActionStatus(t.id)),
                                  timeline: (msg.timeline || []).filter((t) => !isPendingActionStatus(t.id)),
                                }
                              : settleMessageStatuses(msg)
                            : msg
                        ),
                      };
                    })
                  );
                }
              } catch (parseErr) {
                console.warn("[INU-Agent-Web] Action callback JSON parse error:", parseErr);
              }
            }
          }
        } catch (streamErr: any) {
          if (streamErr?.name === "AbortError" || activeRunIdRef.current !== runId) {
            return;
          }
          console.warn("[INU-Agent-Web] Action callback stream failed, falling back to /api/v1/action/report:", streamErr);
          // Fallback to /api/v1/action/report
          try {
            const reportResp = await fetch(`${CORE_URL}/api/v1/action/report`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(actionResult),
            });
            if (reportResp.ok) {
              const reportData = await reportResp.json();
              if (reportData.card) {
                setRooms((prev) =>
                  prev.map((r) => {
                    if (r.id !== targetRoomId) return r;
                    return {
                      ...r,
                      messages: r.messages.map((msg) =>
                        msg.id === targetMsgId
                          ? { ...msg, cards: [...(msg.cards || []), reportData.card], isStreaming: false }
                          : msg
                      ),
                    };
                  })
                );
              }
            }
          } catch (fbErr) {
            console.warn("[INU-Agent-Web] Fallback report error:", fbErr);
          }
        } finally {
          if (abortControllerRef.current === cbController) {
            abortControllerRef.current = null;
          }
          if (!dispatchedChainedAction) {
            hasPendingActionRef.current = false;
            setIsLoading(false);
          }
        }
      } catch (err) {
        console.warn("[INU-Agent-Web] Error handling native action result:", err);
      }
    };

    const handleCustomEvent = (event: Event) => {
      const customEvent = event as CustomEvent;
      if (customEvent?.detail) {
        handleActionResult(customEvent.detail);
      }
    };

    const handleMessageEvent = (event: MessageEvent) => {
      // 인팁 웹(부모)·앱·확장이 아닌 곳에서 온 메시지는 받지 않는다 (가짜 도구 결과·토큰 주입 방지)
      if (!isTrustedMessage(event)) return;
      try {
        const payload = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        // 크롬 확장 브릿지 응답(direction: "ext-to-web")은 agentWebBridge.sendAction() Promise에서 단일 처리합니다.
        if (payload?.direction === "ext-to-web") {
          return;
        }
        if (payload?.type === "AGENT_ACTION_WAITING_USER") {
          if (pendingActionTimerRef.current) {
            clearTimeout(pendingActionTimerRef.current);
            pendingActionTimerRef.current = null;
          }
          // 앱(INTIP)이 포털 로그인 때문에 연동 창을 띄우려는 경우: 이유를 먼저 보여 준다
          if (payload.reason === "PORTAL_AUTH") {
            const pending = lastPendingInstructionRef.current;
            const meta = pending ? actionMetaMapRef.current.get(pending.action_id) : undefined;
            const roomId = meta?.roomId || currentRoomIdRef.current;
            const msgId = meta?.msgId || lastAssistantMsgIdRef.current;
            if (roomId && msgId) showPortalAuthStep(roomId, msgId, "waiting", pending?.request?.url);
          }
          return;
        }
        if (payload?.type === "AGENT_ACTION_RESUMED") {
          const pending = lastPendingInstructionRef.current;
          if (pending && hasPendingActionRef.current) {
            const meta = actionMetaMapRef.current.get(pending.action_id);
            armPendingActionTimeout(
              pending,
              meta?.roomId || currentRoomIdRef.current,
              meta?.msgId || lastAssistantMsgIdRef.current,
            );
          }
          return;
        }
        if (payload?.type === "PORTAL_AUTH_COMPLETED") {
          if (!clientContextRef.current) {
            clientContextRef.current = {};
          }
          clientContextRef.current.portal = {
            linked: Boolean(payload.linked),
            studentId: typeof payload.studentId === "string" ? payload.studentId : "",
          };
          setClientContext({ ...clientContextRef.current });
          const step = portalAuthStepRef.current;
          if (step && payload.linked) showPortalAuthStep(step.roomId, step.msgId, "linked");
          return;
        }
        if (payload?.type === "INTIP_HANDOFF_ROOM") {
          applyHandoffRoom(payload.roomId, payload.room, payload.draft);
          return;
        }
        if (payload?.type === "HOST_COMMAND") {
          if (payload.action === "TRIGGER_OPEN") {
            const stored = readRoomsFromStorage();
            if (stored.length > 0) {
              setRooms((prev) => mergeRoomsLists(prev, stored));
            }
            createNewRoom();
            setRecognizedText("");
            setAiStateState("listening");
            notifyParentStateChange("listening");
          } else if (payload.action === "RESUME") {
            // 게시물 조회 후 복귀 시: 대화방을 새로 만들지 않고 기존 대화 세션 그대로 복원
            const stored = readRoomsFromStorage();
            setRooms((prev) => {
              const merged = stored.length > 0 ? mergeRoomsLists(prev, stored) : prev;
              const activeRoom = merged.find((r) => r.id === currentRoomIdRef.current);
              const targetState: AIState = payload.state || (activeRoom && activeRoom.messages.length > 0 ? "expanded" : "listening");
              setAiStateState(targetState);
              notifyParentStateChange(targetState);
              return merged;
            });
          } else if (payload.action === "FORCE_CLOSE") {
            setAiStateState("closed");
            setRecognizedText("");
            createNewRoom();
          } else if (payload.action === "HANDOFF_CLOSE") {
            setAiStateState("closed");
            setRecognizedText("");
          } else if (payload.action === "REQUEST_EXPAND") {
            optionsRef.current?.onRequestExpand?.();
          } else if (payload.action === "SET_EXPANDED") {
            setAiStateState("expanded");
            notifyParentStateChange("expanded");
          } else if (payload.action === "SET_HALF") {
            setAiStateState("answering");
            notifyParentStateChange("answering");
          }
          return;
        }
        handleActionResult(payload);
      } catch {}
    };

    const handleFocusOrVisible = () => {
      if (typeof window !== "undefined" && window.parent && window.parent !== window) {
        postToParent({ type: "GET_CLIENT_CONTEXT", forceRefresh: true });
      }
    };

    window.addEventListener("intipAgentResult", handleCustomEvent);
    window.addEventListener("message", handleMessageEvent);
    window.addEventListener("focus", handleFocusOrVisible);
    document.addEventListener("visibilitychange", handleFocusOrVisible);

    // If embedded inside an iframe (e.g. inu-portal-web AgentChatModal), request initial client context
    if (typeof window !== "undefined" && window.parent && window.parent !== window) {
      postToParent({ type: "GET_CLIENT_CONTEXT" });
    }

    return () => {
      window.removeEventListener("intipAgentResult", handleCustomEvent);
      window.removeEventListener("message", handleMessageEvent);
      window.removeEventListener("focus", handleFocusOrVisible);
      document.removeEventListener("visibilitychange", handleFocusOrVisible);
    };
  }, [currentRoomId]);

  const sendMessage = useCallback(
    async (
      text: string,
      opts?: { confirmation?: { approved: boolean }; browserHandback?: { taskId: string; url?: string } },
    ) => {
      const trimmedText = text.trim();
      if (!trimmedText || isLoading) return;
      const isConfirmationReply = Boolean(opts?.confirmation && currentRoom.taskId);
      if (!isConfirmationReply && !opts?.browserHandback) {
        const nowTs = Date.now();
        if (
          lastSendGuardRef.current.roomId === currentRoomId &&
          lastSendGuardRef.current.text === trimmedText &&
          nowTs - lastSendGuardRef.current.ts < 2500
        ) {
          return;
        }
        lastSendGuardRef.current = { roomId: currentRoomId, text: trimmedText, ts: nowTs };
      }

      setRecognizedText(text);
      setAiStateState((curr) => {
        const next = curr === "expanded" ? "expanded" : "answering";
        notifyParentStateChange(next, text);
        return next;
      });

      const userMsg: ChatMessage = {
        id: `user_${Date.now()}`,
        role: "user",
        content: text,
        timestamp: new Date().toISOString(),
      };

      const assistantMsgId = `asst_${Date.now()}`;
      const assistantMsg: ChatMessage = {
        id: assistantMsgId,
        role: "assistant",
        content: "",
        isStreaming: true,
        timestamp: new Date().toISOString(),
      };

      // Set initial room title if this is the first message
      const isFirstMessage = currentRoom.messages.length === 0;
      const initialTitle = isFirstMessage
        ? text.slice(0, 18) + (text.length > 18 ? "..." : "")
        : currentRoom.title;

      setRooms((prev) =>
        prev.map((r) =>
          r.id === currentRoomId
            ? {
                ...r,
                title: initialTitle,
                messages: [
                  // 대기 중이던 승인 카드는 이번 응답으로 닫는다 (버튼 또는 채팅으로 답한 경우 모두)
                  ...r.messages.map((m) =>
                    m.confirmation && (m.confirmationState ?? "pending") === "pending"
                      ? {
                          ...m,
                          confirmationState: (opts?.confirmation?.approved ? "approved" : "rejected") as
                            | "approved"
                            | "rejected",
                        }
                      : m,
                  ),
                  userMsg,
                  assistantMsg,
                ],
              }
            : r
        )
      );
      setIsLoading(true);

      const runId = generateUUID();
      activeRunIdRef.current = runId;
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const authToken = resolveAuthToken();
      let usedAgentToken = getAgentToken();
      if (!authToken && !usedAgentToken && hasHostSessionBridge()) {
        const refreshed = await requestNativeTokenRefresh("");
        if (refreshed) {
          usedAgentToken = refreshed;
        }
      }

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "X-AppCenter-Client": clientTenant,
        ...getAgentAuthHeaders(),
      };
      if (authToken) {
        headers["Authorization"] = authToken.startsWith("Bearer ") ? authToken : `Bearer ${authToken}`;
        headers["Auth"] = authToken.startsWith("Bearer ") ? authToken.replace("Bearer ", "").trim() : authToken.trim();
      }

      lastUserMessageRef.current = text;
      lastAssistantMsgIdRef.current = assistantMsgId;
      lastPendingInstructionRef.current = null;
      authRetryAttemptedRef.current = false;
      hasPendingActionRef.current = false;

      const mergedCapabilities = Array.from(
        new Set([
          ...(Array.isArray(clientContextRef.current?.capabilities)
            ? clientContextRef.current.capabilities.map(String)
            : []),
          ...appCapabilitiesRef.current,
          ...(isExtensionAgentEnvironment() ? extensionCapabilitiesRef.current : []),
        ]),
      );
      const resolvedClientContext = {
        ...(clientContextRef.current || {}),
        roomScope: currentRoomId === AGENT_TIMELINE_ROOM_ID ? "TIMELINE" : "CHAT_ROOM",
        isApp: Boolean(clientContextRef.current?.isApp ?? isMobileAppEnvironment()),
        hasExtension: isExtensionAgentEnvironment(),
        capabilities: mergedCapabilities,
        // 단말기(확장 또는 앱)가 숨은 창 브라우저 조작(클릭·입력)을 지원하는지
        browserActions:
          Boolean(clientContextRef.current?.browserActions) ||
          mergedCapabilities.includes("browser_action"),
        hasActionRunner:
          Boolean(clientContextRef.current?.hasActionRunner) ||
          isLocalActionRunnerAvailable(),
        // 학생이 작업 화면을 넘겨받았다가 돌려줌: 서버가 단말기 화면을 다시 읽고 이어 간다
        ...(opts?.browserHandback ? { browserHandback: opts.browserHandback } : {}),
        // 설정 > 연동: 시간표·성적을 항상 학교 포털 기록으로 확인
        ...(getSourcePreference() === "portal"
          ? { preferences: { ...(clientContextRef.current?.preferences || {}), sourcePreference: "portal" } }
          : {}),
      };
      setViewerSupported(mergedCapabilities);

      const recentHistory = currentRoom.messages.slice(-6).map((m) => ({
        role: m.role,
        content: m.content,
      }));
      let streamUrl = `${CORE_URL}/api/v1/chat/stream`;
      let streamBody: Record<string, any> = {
        message: text,
        session_id: currentRoomId,
        client: clientTenant,
        client_context: resolvedClientContext,
        history: recentHistory,
      };
      // 에이전트 타임라인에서 6시간 이상 대화가 끊겼으면 이전 단기 작업(taskId)을 끊고 새 컨텍스트로 시작한다.
      const TIMELINE_RESET_MS = 6 * 60 * 60 * 1000;
      const lastRoomMsg = currentRoom.messages[currentRoom.messages.length - 1];
      const lastRoomMsgTs = lastRoomMsg ? Date.parse(lastRoomMsg.timestamp) : NaN;
      const isStaleTimelineTask =
        currentRoomId === AGENT_TIMELINE_ROOM_ID &&
        Boolean(currentRoom.taskId) &&
        Number.isFinite(lastRoomMsgTs) &&
        Date.now() - lastRoomMsgTs >= TIMELINE_RESET_MS;
      const effectiveTaskId = isStaleTimelineTask ? undefined : currentRoom.taskId;

      if (isConfirmationReply) {
        // 승인 카드 버튼 → 대기 중인 작업 재개
        streamUrl = `${CORE_URL}/api/v1/agent/resume`;
        streamBody = {
          taskId: currentRoom.taskId,
          kind: "confirmation",
          approved: Boolean(opts?.confirmation?.approved),
          client: clientTenant,
          clientContext: resolvedClientContext,
        };
      } else if (USE_TASK_RUNTIME) {
        // 같은 대화방의 작업을 이어간다. 되묻기 대기 중이면 이 메시지가 답변으로 쓰인다.
        streamUrl = `${CORE_URL}/api/v1/agent/stream`;
        streamBody = {
          message: text,
          taskId: effectiveTaskId,
          client: clientTenant,
          clientContext: resolvedClientContext,
          // 서버가 대화를 기억하므로 기존 작업이 있으면 history를 보내지 않는다
          history: effectiveTaskId ? [] : recentHistory,
        };
      }

      try {
        let response = await fetch(streamUrl, {
          method: "POST",
          headers,
          body: JSON.stringify(streamBody),
          signal: controller.signal,
        });

        if (response.status === 401 && !authToken && hasHostSessionBridge()) {
          const refreshed = await requestNativeTokenRefresh(usedAgentToken);
          if (refreshed) {
            usedAgentToken = refreshed;
            response = await fetch(streamUrl, {
              method: "POST",
              headers: {
                ...headers,
                ...getAgentAuthHeaders(),
              },
              body: JSON.stringify(streamBody),
              signal: controller.signal,
            });
          }
        }

        if (!response.ok || !response.body) {
          throw new Error(`서버 응답 오류 (${response.status})`);
        }

        // 응답 스트림이 시작되면 answering (또는 expanded 유지) 상태로 전이
        setAiStateState((curr) => {
          const next = curr === "expanded" ? "expanded" : "answering";
          notifyParentStateChange(next, text);
          return next;
        });

        const reader = response.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed || !trimmed.startsWith("data: ")) continue;

            const jsonStr = trimmed.slice(6);
            if (jsonStr === "[DONE]") continue;

            try {
              const event = JSON.parse(jsonStr);
              if (applyTaskEvent(event, currentRoomId, assistantMsgId)) continue;

              if (event.event_type === "STATUS") {
                const statusItem = {
                  id: event.status_id || `tool_${Date.now()}`,
                  category: event.status_category || "SYSTEM",
                  title: event.status_title || "작업 처리 중...",
                  state: event.status_state || "running",
                };
                setRooms((prev) =>
                  prev.map((r) => {
                    if (r.id !== currentRoomId) return r;
                    return {
                      ...r,
                      messages: r.messages.map((msg) => {
                        if (msg.id !== assistantMsgId) return msg;
                        const currentTools = msg.toolStatuses || [];
                        const existingIdx = currentTools.findIndex((t) => t.id === statusItem.id);
                        let updatedTools;
                        if (existingIdx >= 0) {
                          updatedTools = [...currentTools];
                          updatedTools[existingIdx] = statusItem;
                        } else {
                          updatedTools = [...currentTools, statusItem];
                        }

                        // 통합 타임라인 갱신 (시간 순서대로 유지하면서 동일 도구는 인라인 상태 전환)
                        const currentTimeline = msg.timeline || [];
                        const timelineIdx = currentTimeline.findIndex((item) => item.id === statusItem.id);
                        let updatedTimeline;
                        if (timelineIdx >= 0) {
                          updatedTimeline = [...currentTimeline];
                          updatedTimeline[timelineIdx] = {
                            ...updatedTimeline[timelineIdx],
                            text: statusItem.title,
                            category: statusItem.category,
                            state: statusItem.state,
                          };
                        } else {
                          updatedTimeline = [
                            ...currentTimeline,
                            {
                              id: statusItem.id,
                              type: "tool" as const,
                              text: statusItem.title,
                              category: statusItem.category,
                              state: statusItem.state,
                              timestamp: Date.now(),
                            },
                          ];
                        }

                        return {
                          ...msg,
                          toolStatuses: updatedTools,
                          timeline: updatedTimeline,
                        };
                      }),
                    };
                  })
                );
              } else if (event.event_type === "THINKING" && event.thinking) {
                setRooms((prev) =>
                  prev.map((r) => {
                    if (r.id !== currentRoomId) return r;
                    return {
                      ...r,
                      messages: r.messages.map((msg) => {
                        if (msg.id !== assistantMsgId) return msg;
                        const prevThinking = msg.thinking || "";
                        const newThinking = prevThinking + event.thinking;

                        // 통합 타임라인에 생각 항목 실시간 스트리밍 누적
                        const currentTimeline = msg.timeline || [];
                        let updatedTimeline = currentTimeline;

                        const lastIdx = currentTimeline.length - 1;
                        if (lastIdx >= 0 && currentTimeline[lastIdx].type === "thinking") {
                          // 마지막 항목이 thinking이면 실시간으로 텍스트 추가
                          updatedTimeline = [
                            ...currentTimeline.slice(0, lastIdx),
                            {
                              ...currentTimeline[lastIdx],
                              text: currentTimeline[lastIdx].text + event.thinking,
                            },
                          ];
                        } else {
                          // 새로운 생각 블록 생성
                          updatedTimeline = [
                            ...currentTimeline,
                            {
                              id: `think_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                              type: "thinking" as const,
                              text: event.thinking,
                              timestamp: Date.now(),
                            },
                          ];
                        }

                        return {
                          ...msg,
                          thinking: newThinking,
                          timeline: updatedTimeline,
                        };
                      }),
                    };
                  })
                );
              } else if (event.event_type === "TOKEN" && event.content) {
                setRooms((prev) =>
                  prev.map((r) => {
                    if (r.id !== currentRoomId) return r;
                    return {
                      ...r,
                      messages: r.messages.map((msg) =>
                        msg.id === assistantMsgId
                          ? { ...msg, content: msg.content + event.content, cards: withoutPortalAuthStep(msg.cards) }
                          : msg
                      ),
                    };
                  })
                );
              } else if (event.event_type === "CARD" && event.card) {
                setRooms((prev) =>
                  prev.map((r) => {
                    if (r.id !== currentRoomId) return r;
                    return {
                      ...r,
                      messages: r.messages.map((msg) =>
                        msg.id === assistantMsgId
                          ? { ...msg, cards: appendUniqueCard(withoutPortalAuthStep(msg.cards), event.card!) }
                          : msg
                      ),
                    };
                  })
                );
              } else if (event.event_type === "ACTION_REQUIRED" && event.action) {
                const action: ClientActionInstruction = event.action;
                console.log("[INU-Agent-Web] Action required:", action);
                const dispatched = dispatchClientAction(
                  action,
                  text,
                  currentRoomId,
                  assistantMsgId,
                  runId,
                );
                if (!dispatched) {
                  // Fallback card for standalone web browser without device bridge
                  const domainLabel =
                    action.auth_domain === "LMS"
                      ? "이러닝(LMS)"
                      : action.auth_domain === "LIBRARY"
                      ? "도서관"
                      : "포털 종합정보";

                  const metricLabel =
                    action.auth_domain === "LMS"
                      ? "실시간 과제/진도율 확인"
                      : action.auth_domain === "LIBRARY"
                      ? "도서 대출/연체 조회"
                      : "학적 및 성적 조회";

                  const detailText =
                    action.auth_domain === "LMS"
                      ? "개인정보 보호를 위해 이러닝 과제와 강의 진도는 인천대 서비스 연동 도우미(크롬 확장) 또는 모바일 앱에서 확인됩니다."
                      : action.auth_domain === "LIBRARY"
                      ? "개인정보 보호를 위해 도서관 대출 현황 및 연체 정보는 인천대 서비스 연동 도우미(크롬 확장) 또는 모바일 앱에서 확인됩니다."
                      : "개인정보 보호를 위해 개인 학적 및 성적 정보는 인천대 서비스 연동 도우미(크롬 확장) 또는 모바일 앱에서 확인됩니다.";

                  const fallbackCard: GenerativeCard = {
                    card_type: "METRIC_CARD",
                    title: `${domainLabel} 계정 연동 안내`,
                    main_metric: {
                      label: metricLabel,
                      value: "인천대 서비스 연동 도우미(크롬 확장) 또는 앱에서 이용할 수 있어요.",
                    },
                    sub_details: [
                      {
                        label: "보안 안내",
                        value: detailText,
                      },
                    ],
                  };

                  setRooms((prev) =>
                    prev.map((r) => {
                      if (r.id !== currentRoomId) return r;
                      return {
                        ...r,
                        messages: r.messages.map((msg) => {
                          if (msg.id !== assistantMsgId) return msg;
                          const currentCards = msg.cards || [];
                          if (currentCards.some((c) => ("title" in c && c.title === fallbackCard.title))) {
                            return msg;
                          }
                          return { ...msg, cards: [...currentCards, fallbackCard] };
                        }),
                      };
                    })
                  );
                }

                // Safety timeout guard (50s) if device bridge doesn't respond (45s relay + 35s ERP SSO budget)
                armPendingActionTimeout(action, currentRoomId, assistantMsgId);
              } else if (event.event_type === "DONE") {
                if (!hasPendingActionRef.current) {
                  setIsLoading(false);
                  setRooms((prev) =>
                    prev.map((r) => {
                      if (r.id !== currentRoomId) return r;
                      return {
                        ...r,
                        messages: r.messages.map((msg) =>
                          msg.id === assistantMsgId ? settleMessageStatuses(msg) : msg
                        ),
                      };
                    })
                  );
                }
              }
            } catch (err) {
              console.warn("Failed to parse SSE JSON:", jsonStr, err);
            }
          }
        }
      } catch (err: any) {
        if (err.name !== "AbortError") {
          console.error("Stream error:", err);
          setRooms((prev) =>
            prev.map((r) => {
              if (r.id !== currentRoomId) return r;
              return {
                ...r,
                messages: r.messages.map((msg) =>
                  msg.id === assistantMsgId
                    ? settleMessageStatuses({
                        ...msg,
                        content:
                          msg.content ||
                          "죄송합니다. 응답을 처리하는 중 일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.",
                      })
                    : msg
                ),
              };
            })
          );
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        if (!hasPendingActionRef.current) {
          setIsLoading(false);
        }
      }
    },
    [isLoading, currentRoom, currentRoomId, clientTenant, applyTaskEvent]
  );

  // 작업 화면 보기: 단말기 상태를 듣고, 돌려주기 버튼을 이어서 하기 요청으로 잇는다
  const sendMessageRef = useRef(sendMessage);
  sendMessageRef.current = sendMessage;
  useEffect(() => {
    startViewerStateListener();
    registerHandBackHandler((taskId, url) => {
      void sendMessageRef.current("직접 조작을 마쳤어요. 이어서 해 주세요.", { browserHandback: { taskId, url } });
    });
    return () => registerHandBackHandler(null);
  }, []);

  /** 승인 카드 응답: 사용자 말풍선으로 남기고 대기 중인 작업을 재개한다. */
  const respondToConfirmation = useCallback(
    (approved: boolean) => sendMessage(approved ? "승인할게요" : "취소할게요", { confirmation: { approved } }),
    [sendMessage],
  );

  const refreshClientContext = useCallback(() => {
    if (typeof window !== "undefined" && window.parent && window.parent !== window) {
      postToParent({ type: "GET_CLIENT_CONTEXT", forceRefresh: true });
    }
  }, []);

  return {
    rooms,
    currentRoom,
    currentRoomId,
    setCurrentRoomId,
    isLoading,
    createNewRoom,
    deleteRoom,
    restoreRoom,
    updateRoomTitle,
    clearHistory,
    stopGeneration,
    sendMessage,
    respondToConfirmation,
    useTaskRuntime: USE_TASK_RUNTIME,
    clientTenant,
    clientContext,
    refreshClientContext,
    aiState,
    setAiState,
    recognizedText,
    setRecognizedText,
    flushRoomsToStorage,
    checkIntipAccount,
    jobs,
    me,
    agentProfile,
    agentProfileLoaded,
    setAgentProfile,
    reloadAgentProfile,
    unreadProactiveCount,
    hasMoreTimeline,
    loadOlderTimelineMessages: useCallback(async () => {
      if (!hasMoreTimeline || !timelineCursor) return false;
      return syncServerTimeline(timelineCursor);
    }, [hasMoreTimeline, timelineCursor, syncServerTimeline]),
    openAgentTimeline,
    syncServerTimeline,
    submitMessageFeedback,
  };
}
