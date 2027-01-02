import { useState, useRef, useEffect, useLayoutEffect, useMemo, useCallback } from "react";
import { ArrowDown } from "lucide-react";
import { AGENT_TIMELINE_ROOM_ID, useAgentStream } from "./hooks/useAgentStream";
import { useExtensionSession } from "./hooks/useExtensionSession";
import { useThemePreference } from "./hooks/useThemePreference";
import { useWindowClass } from "./hooks/useWindowClass";
import { useHistoryLayer } from "./hooks/useHistoryLayer";
import { useCampusSearchRoute } from "./hooks/useCampusSearchRoute";
import { isMobileAppEnvironment } from "./utils/navigation";
import { createWebBridgeClient } from "@inu-appcenter/inu-action-core/web";
import { NavigationPanel } from "./components/layout/NavigationPanel";
import { TopAppBar, type PortalSessionControl } from "./components/layout/TopAppBar";
import { SettingsDialog } from "./components/layout/SettingsDialog";
import { AgentOnboardingDialog } from "./components/onboarding/AgentOnboardingDialog";
import { AgentEmptyState } from "./components/agent/AgentEmptyState";
import { OpenLoopsView } from "./components/agent/OpenLoopsView";
import { HomeScreen } from "./components/home/HomeScreen";
import { CampusSearchView } from "./components/search/CampusSearchView";
import { MessageBubble } from "./components/chat/MessageBubble";
import { ChatInput } from "./components/chat/ChatInput";
import { FloatingOverlayView } from "./components/floating/FloatingOverlayView";
import { useSnackbar } from "./components/m3/Snackbar";
import { isTrustedMessage, postToParent } from "./utils/trustedMessage";
import { isStandaloneAppMode } from "./utils/agentAuth";
import { openIntipPopupSso } from "./utils/ssoBridge";
import {
  formatTimelineTimestamp,
  shouldShowTimelineTimestamp,
  toIsoDateTime,
} from "./utils/timelineTimestamp";

const appPortalBridge = createWebBridgeClient({
  nativeEventNames: ["intipAgentResult", "unidormAgentResult"],
});
const NAV_COLLAPSED_KEY = "inu-agent-nav-collapsed";
const ONBOARDING_DISMISSED_KEY = "inu-agent-onboarding-dismissed";
/** 이 거리보다 아래쪽 끝에서 멀어지면 "맨 아래로" 알약을 띄운다 */
const NEAR_BOTTOM_PX = 240;

function readNavCollapsed(): boolean {
  try {
    return localStorage.getItem(NAV_COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

export default function App() {
  const [inputDraft, setInputDraft] = useState<{ text: string; nonce: number } | null>(null);
  const expandRequestRef = useRef<() => void>(() => {});

  const handlePrefillPrompt = useCallback((prompt: string) => {
    setInputDraft({ text: prompt, nonce: Date.now() });
  }, []);

  const {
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
    loadOlderTimelineMessages,
    openAgentTimeline,
    syncServerTimeline,
    submitMessageFeedback,
  } = useAgentStream({
    onHandoffDraft: handlePrefillPrompt,
    onRequestExpand: () => expandRequestRef.current(),
  });

  const windowClass = useWindowClass();
  const { preference: themePreference, setPreference: setThemePreference } = useThemePreference();
  const showSnackbar = useSnackbar();

  const [navCollapsed, setNavCollapsed] = useState(readNavCollapsed);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [loopsOpen, setLoopsOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const {
    searchOpen,
    searchQuery,
    openSearch,
    submitSearch,
    resetToHome: resetSearchHome,
    leaveSearch,
  } = useCampusSearchRoute();
  const [loginBusy, setLoginBusy] = useState(false);
  const [onboardingDismissed, setOnboardingDismissed] = useState(() => {
    try {
      return localStorage.getItem(ONBOARDING_DISMISSED_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [nearBottom, setNearBottom] = useState(true);

  const chatAreaRef = useRef<HTMLDivElement>(null);
  const prevMsgLengthRef = useRef(currentRoom.messages.length);
  const prevRoomIdRef = useRef<string | null>(null);

  const isModalNav = windowClass !== "expanded";
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const closeLoops = useCallback(() => setLoopsOpen(false), []);

  // 드로어와 설정은 history 한 칸씩. 안드로이드 뒤로가기로 닫힌다.
  useHistoryLayer(isModalNav && drawerOpen, closeDrawer, "drawer");
  useHistoryLayer(settingsOpen, closeSettings, "settings");
  useHistoryLayer(loopsOpen, closeLoops, "open-loops");

  // 화면이 넓어져 드로어가 고정 패널이 되면 모달 상태를 정리한다
  useEffect(() => {
    if (!isModalNav) setDrawerOpen(false);
  }, [isModalNav]);

  // 스낵바가 본문 영역 가운데에 오도록 고정 패널 너비를 알려 준다
  useEffect(() => {
    const w = isModalNav ? 0 : navCollapsed ? 80 : 300;
    document.documentElement.style.setProperty("--nav-w", `${w}px`);
  }, [isModalNav, navCollapsed]);

  const toggleNavCollapsed = () => {
    setNavCollapsed((prev) => {
      try {
        localStorage.setItem(NAV_COLLAPSED_KEY, prev ? "0" : "1");
      } catch {
        // 저장이 안 돼도 지금 화면에는 적용된다
      }
      return !prev;
    });
  };

  const handleChatAreaScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    setNearBottom(el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX);
  };

  useLayoutEffect(() => {
    // 대화방을 바꾸거나 처음 열 때: 에이전트 타임라인은 첫 미읽음 선톡 또는 맨 아래(최신)로 이동하고,
    // 일반 대화방은 마지막 질문이 화면 위쪽에 오도록 애니메이션 없이 맞춘다.
    if (prevRoomIdRef.current !== currentRoomId) {
      prevRoomIdRef.current = currentRoomId;
      prevMsgLengthRef.current = currentRoom.messages.length;

      if (currentRoom.messages.length === 0) {
        if (chatAreaRef.current) chatAreaRef.current.scrollTop = 0;
        setNearBottom(true);
        return;
      }

      if (currentRoomId === AGENT_TIMELINE_ROOM_ID) {
        const firstUnreadMsg = currentRoom.messages.find((m) => m.isProactive && !m.readAt);
        const scrollTimelineOnEnter = () => {
          const container = chatAreaRef.current;
          if (!container) return;
          if (firstUnreadMsg) {
            const targetEl = document.getElementById(`msg-${firstUnreadMsg.id}`);
            if (targetEl) {
              const offset = targetEl.getBoundingClientRect().top - container.getBoundingClientRect().top;
              container.scrollTop = Math.max(0, container.scrollTop + offset - 88);
              return;
            }
          }
          container.scrollTop = container.scrollHeight;
          setNearBottom(true);
        };

        scrollTimelineOnEnter();
        const frameId = requestAnimationFrame(scrollTimelineOnEnter);
        return () => cancelAnimationFrame(frameId);
      }

      const lastUserMsg = [...currentRoom.messages].reverse().find((m) => m.role === "user");

      const scrollToLastQuestion = () => {
        const container = chatAreaRef.current;
        if (!container) return;
        if (lastUserMsg) {
          const targetEl = document.getElementById(`msg-${lastUserMsg.id}`);
          if (targetEl) {
            const offset = targetEl.getBoundingClientRect().top - container.getBoundingClientRect().top;
            // 떠 있는 앱바 아래로 오도록 위쪽 여백을 둔다
            container.scrollTop = Math.max(0, container.scrollTop + offset - 88);
            return;
          }
        }
        container.scrollTop = 0;
      };

      scrollToLastQuestion();
      const frameId = requestAnimationFrame(scrollToLastQuestion);
      return () => cancelAnimationFrame(frameId);
    }
  }, [currentRoomId, currentRoom.messages]);

  useEffect(() => {
    // 같은 방에서 새 메시지가 추가될 때만 한 번 내린다. 스트리밍 중에는 끌어내리지 않는다.
    if (prevRoomIdRef.current === currentRoomId && currentRoom.messages.length > prevMsgLengthRef.current) {
      chatAreaRef.current?.scrollTo({ top: chatAreaRef.current.scrollHeight, behavior: "smooth" });
    }
    prevMsgLengthRef.current = currentRoom.messages.length;
  }, [currentRoom.messages.length, currentRoomId]);

  const scrollToBottom = () =>
    chatAreaRef.current?.scrollTo({ top: chatAreaRef.current.scrollHeight, behavior: "smooth" });

  const handleLoadOlderTimeline = useCallback(async () => {
    const container = chatAreaRef.current;
    const prevScrollHeight = container?.scrollHeight ?? 0;
    const prevScrollTop = container?.scrollTop ?? 0;
    const loaded = await loadOlderTimelineMessages();
    if (!loaded || !container) return;
    requestAnimationFrame(() => {
      const delta = container.scrollHeight - prevScrollHeight;
      if (delta > 0) {
        container.scrollTop = prevScrollTop + delta;
      }
    });
  }, [loadOlderTimelineMessages]);

  const handleSelectRoom = (id: string) => {
    setCurrentRoomId(id);
    setDrawerOpen(false);
  };

  const handleNewChat = () => {
    createNewRoom();
    setDrawerOpen(false);
  };

  const handleDeleteRoom = (id: string) => {
    const index = rooms.findIndex((r) => r.id === id);
    const room = rooms[index];
    if (!room) return;
    const wasCurrent = id === currentRoomId;
    deleteRoom(id);
    showSnackbar({
      message: "대화를 삭제했어요",
      actionLabel: "실행 취소",
      onAction: () => restoreRoom(room, index, wasCurrent),
    });
  };

  const handleClearHistory = () => {
    clearHistory();
    showSnackbar({ message: "모든 대화를 삭제했어요" });
  };

  const openSettings = () => {
    setDrawerOpen(false);
    setSettingsOpen(true);
  };

  const hasMessages = currentRoom.messages.length > 0;
  const [hasGuideParam, setHasGuideParam] = useState(() => {
    if (typeof window === "undefined") return false;
    return new URLSearchParams(window.location.search).has("guide");
  });

  const clearGuideParam = useCallback(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has("guide")) return;
    url.searchParams.delete("guide");
    const base = window.history.state && typeof window.history.state === "object" ? { ...window.history.state } : {};
    delete (base as Record<string, unknown>).guidePushed;
    window.history.replaceState(base, "", url);
    setHasGuideParam(false);
    window.dispatchEvent(new Event("inu:guidechange"));
  }, []);

  useEffect(() => {
    const syncGuideParam = () => {
      setHasGuideParam(new URLSearchParams(window.location.search).has("guide"));
    };
    window.addEventListener("popstate", syncGuideParam);
    window.addEventListener("inu:guidechange", syncGuideParam);
    return () => {
      window.removeEventListener("popstate", syncGuideParam);
      window.removeEventListener("inu:guidechange", syncGuideParam);
    };
  }, []);

  // 입력창이 없는 화면(통합 검색·마감·할 일)에서는 스낵바가 이전 채팅방 입력창 높이만큼 뜨지 않게 초기화한다
  useEffect(() => {
    if (loopsOpen || searchOpen) {
      document.documentElement.style.setProperty("--composer-h", "16px");
    }
  }, [loopsOpen, searchOpen]);

  // 대화가 시작되면 안내 화면 위치(?guide=)를 URL에서 지운다. 입력창으로 바로 물어본 경우도 포함.
  useEffect(() => {
    if (!hasMessages) return;
    clearGuideParam();
  }, [hasMessages, clearGuideParam]);

  const hasIframeParent =
    typeof window !== "undefined" && Boolean(window.parent) && window.parent !== window;

  const { isFloatingMode, isEmbeddedFullscreen, supportsExternalExpand } = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const modeParam = params.get("mode");
    const handoffParam = params.get("handoff");
    return {
      isFloatingMode: modeParam === "floating" || (!modeParam && hasIframeParent),
      isEmbeddedFullscreen: modeParam === "fullscreen" && hasIframeParent,
      supportsExternalExpand: Boolean(handoffParam && ["webview", "tab", "route"].includes(handoffParam)),
    };
  }, [hasIframeParent]);

  const handleExpandFromFloating = useCallback(
    (draft?: string) => {
      if (isLoading) return;
      if (supportsExternalExpand && hasIframeParent) {
        flushRoomsToStorage();
        const snapshotRoom = rooms.find((r) => r.id === currentRoomId);
        postToParent({
            type: "AI_EXPAND_TO_FULLSCREEN",
            payload: {
              roomId: currentRoomId,
              room: snapshotRoom,
              draft: (draft ?? "").trim(),
            },
          });
        return;
      }
      setAiState("expanded");
    },
    [currentRoomId, flushRoomsToStorage, hasIframeParent, isLoading, rooms, setAiState, supportsExternalExpand],
  );

  expandRequestRef.current = () => handleExpandFromFloating();

  const isIntipApp =
    isMobileAppEnvironment(clientContext || undefined) ||
    (isFloatingMode && Boolean(clientContext?.isApp));

  const showExtensionControls = useMemo(() => {
    if (isFloatingMode || isMobileAppEnvironment()) return false;
    return !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  }, [isFloatingMode]);

  const extensionSession = useExtensionSession(clearHistory);

  // 단독 RN WebView 환경(iframe 아님)일 때 앱에 직접 포털 연동 상태 조회
  const [standalonePortal, setStandalonePortal] = useState<{ linked: boolean; studentId: string }>({
    linked: false,
    studentId: "",
  });
  const [appPortalBusy, setAppPortalBusy] = useState(false);

  const refreshStandalonePortal = useCallback(async () => {
    if (hasIframeParent || !(window as any).ReactNativeWebView) return;
    try {
      const res = await appPortalBridge.sendAction<{ linked?: boolean; studentId?: string }>(
        "checkPortalAccount",
        null,
        4000,
      );
      if (res.success && res.data) {
        setStandalonePortal({
          linked: Boolean(res.data.linked),
          studentId: typeof res.data.studentId === "string" ? res.data.studentId : "",
        });
      }
    } catch {
      // 무시
    }
  }, [hasIframeParent]);

  useEffect(() => {
    if (hasIframeParent || !(window as any).ReactNativeWebView) return;
    void refreshStandalonePortal();
    const onFocus = () => void refreshStandalonePortal();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [hasIframeParent, refreshStandalonePortal]);

  const openAppPortalModal = useCallback(async () => {
    setSettingsOpen(false);
    if (hasIframeParent) {
      postToParent({ type: "OPEN_PORTAL_ACCOUNT_MODAL" });
      return { success: true };
    }
    if ((window as any).ReactNativeWebView) {
      (window as any).ReactNativeWebView.postMessage(
        JSON.stringify({
          type: "navigateTo",
          payload: { path: "/mypage/portal", url: "/mypage/portal" },
        }),
      );
      return { success: true };
    }
    return { success: false };
  }, [hasIframeParent]);

  const unlinkAppPortal = useCallback(
    async (alsoClearHistory = false) => {
      setAppPortalBusy(true);
      try {
        if (hasIframeParent) {
          const requestId = `unlink_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          const res = await new Promise<{ success: boolean; errorMessage?: string }>((resolve) => {
            const timer = setTimeout(() => {
              window.removeEventListener("message", onMsg);
              resolve({ success: false, errorMessage: "응답 시간이 초과되었어요." });
            }, 8000);
            const onMsg = (event: MessageEvent) => {
              if (!isTrustedMessage(event)) return;
              const data =
                typeof event.data === "string"
                  ? (() => {
                      try {
                        return JSON.parse(event.data);
                      } catch {
                        return null;
                      }
                    })()
                  : event.data;
              if (data?.type === "UNLINK_PORTAL_ACCOUNT_RESULT" && data.requestId === requestId) {
                clearTimeout(timer);
                window.removeEventListener("message", onMsg);
                resolve({ success: Boolean(data.success), errorMessage: data.errorMessage });
              }
            };
            window.addEventListener("message", onMsg);
            postToParent({ type: "UNLINK_PORTAL_ACCOUNT", requestId });
          });
          if (res.success) {
            if (alsoClearHistory) clearHistory();
            refreshClientContext();
            showSnackbar({ message: "포털 연동을 해제했어요" });
          } else {
            showSnackbar({ message: res.errorMessage || "연동 해제에 실패했어요" });
          }
          return res;
        }
        if ((window as any).ReactNativeWebView) {
          const res = await appPortalBridge.sendAction("deletePortalAccount", null, 5000);
          if (res.success) {
            if (alsoClearHistory) clearHistory();
            await refreshStandalonePortal();
            showSnackbar({ message: "포털 연동을 해제했어요" });
          } else {
            showSnackbar({ message: res.errorMessage || "연동 해제에 실패했어요" });
          }
          return res;
        }
        return { success: false };
      } finally {
        setAppPortalBusy(false);
      }
    },
    [clearHistory, hasIframeParent, refreshClientContext, refreshStandalonePortal, showSnackbar],
  );

  /**
   * 설정 > 연동의 '다시 로그인'.
   * iframe 안: 부모(인팁 웹)에 새 토큰을 요청한다. 부모가 아직 이 요청을 모르면 4초 뒤 포기한다.
   * 앱: 로그인은 앱이 관리하므로 이 화면에서는 하지 않는다.
   * 단독 PC 웹: 인팁 SSO 팝업.
   */
  const reloginIntip = useCallback(async (): Promise<"done" | "unsupported" | "cancelled"> => {
    if (hasIframeParent) {
      const got = await new Promise<boolean>((resolve) => {
        const onMsg = (event: MessageEvent) => {
          if (!isTrustedMessage(event)) return;
          const data = typeof event.data === "string" ? (() => { try { return JSON.parse(event.data); } catch { return null; } })() : event.data;
          if (data?.type === "INTIP_TOKEN_UPDATED" && (data.token || data.accessToken)) {
            clearTimeout(timer);
            window.removeEventListener("message", onMsg);
            resolve(true);
          }
        };
        const timer = setTimeout(() => {
          window.removeEventListener("message", onMsg);
          resolve(false);
        }, 4000);
        window.addEventListener("message", onMsg);
        if (!postToParent({ type: "INTIP_TOKEN_REFRESH_REQUEST" })) {
          clearTimeout(timer);
          window.removeEventListener("message", onMsg);
          resolve(false);
        }
      });
      return got ? "done" : "unsupported";
    }
    if (isIntipApp) return "unsupported";
    const token = await openIntipPopupSso();
    return token ? "done" : "cancelled";
  }, [hasIframeParent, isIntipApp]);

  const portalSession: PortalSessionControl | undefined = useMemo(() => {
    if (isIntipApp) {
      const hasRunner =
        !isStandaloneAppMode() ||
        Boolean(clientContext?.hasActionRunner ?? (window as any).ReactNativeWebView);
      const linked = Boolean(clientContext?.portal?.linked ?? standalonePortal.linked) && hasRunner;
      const studentId =
        (typeof clientContext?.portal?.studentId === "string" ? clientContext.portal.studentId : "") ||
        standalonePortal.studentId;
      return {
        mode: "app",
        available: true,
        linked,
        studentId,
        expiresAt: null,
        isBusy: appPortalBusy,
        openAuthModal: openAppPortalModal,
        unlinkPortal: unlinkAppPortal,
      };
    }
    if (showExtensionControls) {
      return {
        mode: "extension",
        available: extensionSession.extensionInstalled,
        linked: extensionSession.linked,
        studentId: extensionSession.studentId,
        expiresAt: extensionSession.expiresAt,
        isBusy: extensionSession.isBusy,
        openAuthModal: extensionSession.openAuthModal,
        unlinkPortal: extensionSession.unlinkPortal,
      };
    }
    return undefined;
  }, [
    appPortalBusy,
    clientContext,
    extensionSession,
    isIntipApp,
    openAppPortalModal,
    showExtensionControls,
    standalonePortal,
    unlinkAppPortal,
  ]);

  const lastAssistantMessage = useMemo(
    () => [...currentRoom.messages].reverse().find((m) => m.role === "assistant"),
    [currentRoom.messages],
  );
  const lastUserMessage = useMemo(
    () => [...currentRoom.messages].reverse().find((m) => m.role === "user"),
    [currentRoom.messages],
  );

  const filledRoomCount = rooms.filter((r) => r.id !== AGENT_TIMELINE_ROOM_ID && r.messages.length > 0).length;
  const isTimelineActive = currentRoomId === AGENT_TIMELINE_ROOM_ID;

  // INTIP 로그인 완료 && 선톡 미동의 && 일반 화면(플로팅 제외)일 때 모달 대신 에이전트 화면으로 1회 이동
  const didAutoNavigateRef = useRef(false);
  useEffect(() => {
    if (
      didAutoNavigateRef.current ||
      !agentProfileLoaded ||
      !agentProfile ||
      agentProfile.proactiveOptIn ||
      onboardingDismissed ||
      isFloatingMode
    ) {
      return;
    }
    didAutoNavigateRef.current = true;
    openAgentTimeline();
  }, [agentProfileLoaded, agentProfile, onboardingDismissed, isFloatingMode, openAgentTimeline]);

  const handleDismissOnboarding = useCallback(() => {
    setOnboardingOpen(false);
    setOnboardingDismissed(true);
    try {
      localStorage.setItem(ONBOARDING_DISMISSED_KEY, "1");
    } catch {
      // 저장 실패 무시
    }
  }, []);

  const isInActiveSession = !isFloatingMode && !searchOpen && !loopsOpen && (isTimelineActive || hasMessages);
  const handleReturnHome = useCallback(() => {
    leaveSearch();
    setLoopsOpen(false);
    createNewRoom();
  }, [createNewRoom, leaveSearch]);

  // 온보딩 모달 및 활성 세션(에이전트/메시지가 있는 대화방)도 history 한 칸으로 관리해
  // 브라우저·안드로이드 뒤로가기 시 메인 랜딩 페이지로 복귀시킨다.
  useHistoryLayer(onboardingOpen, handleDismissOnboarding, "onboarding");
  useHistoryLayer(isInActiveSession, handleReturnHome, "session");

  const canHandleBack =
    settingsOpen ||
    onboardingOpen ||
    (isModalNav && drawerOpen) ||
    loopsOpen ||
    searchOpen ||
    isTimelineActive ||
    hasMessages ||
    hasGuideParam;

  useEffect(() => {
    (window as unknown as { ReactNativeWebView?: { postMessage: (m: string) => void } }).ReactNativeWebView?.postMessage(
      JSON.stringify({ type: "CAN_HANDLE_BACK", canGoBack: canHandleBack }),
    );
  }, [canHandleBack]);

  // 안드로이드 하드웨어 뒤로가기(HARDWARE_BACK) 우선순위 처리
  const backStateRef = useRef({
    settingsOpen,
    onboardingOpen,
    drawerOpen: isModalNav && drawerOpen,
    loopsOpen,
    searchOpen,
    searchQuery,
    isTimelineActive,
    hasMessages,
    closeSettings,
    handleDismissOnboarding,
    closeDrawer,
    closeLoops,
    resetSearchHome,
    leaveSearch,
    handleReturnHome,
  });
  backStateRef.current = {
    settingsOpen,
    onboardingOpen,
    drawerOpen: isModalNav && drawerOpen,
    loopsOpen,
    searchOpen,
    searchQuery,
    isTimelineActive,
    hasMessages,
    closeSettings,
    handleDismissOnboarding,
    closeDrawer,
    closeLoops,
    resetSearchHome,
    leaveSearch,
    handleReturnHome,
  };

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (ev.origin !== window.location.origin) return;
      const data = ev.data;
      if (!data || typeof data !== "object" || data.type !== "HARDWARE_BACK") return;

      const reply = (handled: boolean) => {
        (window as unknown as { ReactNativeWebView?: { postMessage: (m: string) => void } }).ReactNativeWebView?.postMessage(
          JSON.stringify({ type: "HARDWARE_BACK_RESULT", handled }),
        );
      };

      const st = backStateRef.current;

      // 1) 중첩 확인 다이얼로그 (설정 내 삭제 확인 등)
      const openDialogs = Array.from(document.querySelectorAll("dialog[open]"));
      if (openDialogs.length > 1) {
        openDialogs[openDialogs.length - 1].dispatchEvent(new Event("cancel", { cancelable: true }));
        reply(true);
        return;
      }
      // 2) 설정 창
      if (st.settingsOpen) {
        st.closeSettings();
        reply(true);
        return;
      }
      // 3) 온보딩 다이얼로그
      if (st.onboardingOpen) {
        st.handleDismissOnboarding();
        reply(true);
        return;
      }
      // 4) 모바일 사이드바 드로어
      if (st.drawerOpen) {
        st.closeDrawer();
        reply(true);
        return;
      }
      // 5) 마감·할 일 화면
      if (st.loopsOpen) {
        st.closeLoops();
        reply(true);
        return;
      }
      // 6) 통합 검색 화면 (결과 → 검색 메인 → 챗불이 메인)
      if (st.searchOpen) {
        if (st.searchQuery) {
          st.resetSearchHome();
        } else {
          st.leaveSearch();
        }
        reply(true);
        return;
      }
      // 7) 홈 기능 안내(?guide= 상세 -> 목록 -> 홈)
      const currentUrl = new URL(window.location.href);
      if (currentUrl.searchParams.has("guide")) {
        window.history.back();
        reply(true);
        return;
      }
      // 8) 에이전트 타임라인 또는 메시지가 있는 대화 세션 -> 메인 랜딩 복귀
      if (st.isTimelineActive || st.hasMessages) {
        st.handleReturnHome();
        reply(true);
        return;
      }
      // 9) 메인 랜딩 루트 -> 앱(OS)에 뒤로가기 위임
      reply(false);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const handleOpenTimeline = useCallback(() => {
    clearGuideParam();
    leaveSearch();
    setLoopsOpen(false);
    openAgentTimeline();
    setDrawerOpen(false);
  }, [clearGuideParam, leaveSearch, openAgentTimeline]);

  const handleOpenLoops = useCallback(() => {
    clearGuideParam();
    leaveSearch();
    setLoopsOpen(true);
    setDrawerOpen(false);
  }, [clearGuideParam, leaveSearch]);

  const handleOpenSearch = useCallback(() => {
    clearGuideParam();
    setLoopsOpen(false);
    openSearch();
    setDrawerOpen(false);
  }, [clearGuideParam, openSearch]);

  const handleAskFromSearch = useCallback(
    (prompt: string) => {
      leaveSearch();
      setLoopsOpen(false);
      createNewRoom();
      void sendMessage(prompt);
    },
    [createNewRoom, leaveSearch, sendMessage],
  );

  const handleAgentLogin = useCallback(async () => {
    if (loginBusy) return;
    setLoginBusy(true);
    try {
      const result = await reloginIntip();
      if (result === "done") {
        const prof = await reloadAgentProfile();
        if (prof && !prof.proactiveOptIn) {
          setOnboardingOpen(true);
        }
      } else if (result === "unsupported") {
        showSnackbar({ message: "앱이나 설정에서 로그인해 주세요" });
      }
    } finally {
      setLoginBusy(false);
    }
  }, [loginBusy, reloginIntip, reloadAgentProfile, showSnackbar]);

  // 플로팅 모드에서 아직 전체 화면으로 펼치지 않았으면 오버레이만 그린다 (모든 훅 선언 이후에 분기)
  if (isFloatingMode && aiState !== "expanded") {
    return (
      <div className="fixed inset-0 h-full w-full select-none overflow-hidden bg-transparent">
        <FloatingOverlayView
          aiState={aiState}
          setAiState={setAiState}
          messages={currentRoom.messages}
          currentMessage={lastAssistantMessage}
          recognizedText={recognizedText || lastUserMessage?.content || ""}
          setRecognizedText={setRecognizedText}
          onSendMessage={sendMessage}
          isLoading={isLoading}
          onStopGeneration={stopGeneration}
          onConfirmTask={respondToConfirmation}
          onClose={() => setAiState("closed")}
          onExpand={handleExpandFromFloating}
          isExpandDisabled={isLoading}
          onCollapse={() => setAiState("answering")}
          onRetry={() => {
            if (lastUserMessage?.content) sendMessage(lastUserMessage.content);
          }}
        />
      </div>
    );
  }

  const navProps = {
    rooms,
    currentRoomId,
    onSelectRoom: (id: string) => {
      clearGuideParam();
      leaveSearch();
      setLoopsOpen(false);
      handleSelectRoom(id);
    },
    onNewChat: () => {
      clearGuideParam();
      leaveSearch();
      setLoopsOpen(false);
      handleNewChat();
    },
    onDeleteRoom: handleDeleteRoom,
    onRenameRoom: updateRoomTitle,
    onOpenSettings: openSettings,
    onOpenTimeline: handleOpenTimeline,
    isTimelineActive: !searchOpen && !loopsOpen && isTimelineActive,
    onOpenLoops: handleOpenLoops,
    isLoopsActive: loopsOpen,
    onOpenSearch: handleOpenSearch,
    isSearchActive: searchOpen,
    unreadProactiveCount,
  };

  return (
    <div className="fixed inset-0 flex h-[100dvh] overflow-hidden bg-surface text-on-surface">
      {isModalNav ? (
        <NavigationPanel variant="modal" open={drawerOpen} onClose={closeDrawer} {...navProps} />
      ) : (
        <NavigationPanel
          variant={navCollapsed ? "rail" : "standard"}
          onToggleCollapse={toggleNavCollapsed}
          {...navProps}
        />
      )}

      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopAppBar
          windowClass={windowClass}
          title={
            loopsOpen
              ? "마감·할 일"
              : searchOpen
                ? "통합 검색"
                : isTimelineActive
                  ? "에이전트"
                  : hasMessages
                    ? currentRoom.title || "새 채팅"
                    : null
          }
          onOpenNav={() => setDrawerOpen(true)}
          onNewChat={() => {
            clearGuideParam();
            leaveSearch();
            setLoopsOpen(false);
            handleNewChat();
          }}
          onOpenSettings={openSettings}
          onOpenSearch={searchOpen ? undefined : handleOpenSearch}
          portal={portalSession}
          onCloseFloating={
            isFloatingMode
              ? () => setAiState("closed")
              : isEmbeddedFullscreen
                ? () => postToParent({ type: "AGENT_CLOSE" })
                : undefined
          }
        />

        {extensionSession.contextInvalidated && (
          <div
            role="status"
            className="absolute inset-x-0 z-20 mx-auto flex w-[calc(100%-24px)] max-w-reading items-center gap-3 rounded-shape-lg bg-tertiary-container py-2 pl-4 pr-2 text-on-tertiary-container shadow-elev-1"
            style={{ top: "calc(76px + var(--native-safe-area-inset-top, env(safe-area-inset-top, 0px)))" }}
          >
            <span className="flex-1 text-body-md">확장 프로그램이 업데이트됐어요. 새로고침하면 이어서 쓸 수 있어요.</span>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="state-layer h-10 shrink-0 rounded-full px-4 text-label-lg"
            >
              새로고침
            </button>
          </div>
        )}

        {loopsOpen ? (
          <OpenLoopsView
            me={me}
            isLoggedIn={Boolean(agentProfile)}
            onAskAgent={handleAskFromSearch}
            onOpenTimeline={handleOpenTimeline}
          />
        ) : searchOpen ? (
          <CampusSearchView
            activeQuery={searchQuery}
            onSubmitQuery={submitSearch}
            onResetToHome={resetSearchHome}
            onAskAgent={handleAskFromSearch}
          />
        ) : (
        <>
        <div
          ref={chatAreaRef}
          data-scroll-root
          onScroll={handleChatAreaScroll}
          style={{
            paddingTop: "calc(80px + var(--native-safe-area-inset-top, env(safe-area-inset-top, 0px)))",
            paddingBottom: "calc(var(--composer-h, 120px) + 24px)",
          }}
          className="flex w-full flex-1 select-text flex-col items-center overflow-y-auto overscroll-contain px-4 medium:px-6"
        >
          {!hasMessages ? (
            // shrink-0: 화면을 채우되 내용이 길면 함께 늘어나야 스크롤 영역의 아래 여백(입력창 높이)이 적용된다
            <div className="flex w-full max-w-reading flex-1 shrink-0 flex-col items-center">
              {isTimelineActive ? (
                <AgentEmptyState
                  agentProfile={agentProfile}
                  agentProfileLoaded={agentProfileLoaded}
                  onOpenOnboarding={() => setOnboardingOpen(true)}
                  onLogin={handleAgentLogin}
                  onOpenSettings={openSettings}
                  onSelectPrompt={handlePrefillPrompt}
                  isLoginBusy={loginBusy}
                  me={me}
                  onSyncTimeline={syncServerTimeline}
                  onCompleted={(updated) => {
                    setAgentProfile(updated);
                    setOnboardingDismissed(false);
                    try {
                      localStorage.removeItem(ONBOARDING_DISMISSED_KEY);
                    } catch {
                      // 무시
                    }
                    void syncServerTimeline();
                    showSnackbar({ message: "캠퍼스 비서 준비를 마쳤어요" });
                  }}
                />
              ) : (
                <HomeScreen
                  key={currentRoomId}
                  onSelect={handlePrefillPrompt}
                  accountAvailable={isMobileAppEnvironment() || isFloatingMode || extensionSession.extensionInstalled}
                  showProactiveCta={Boolean(agentProfileLoaded && agentProfile && !agentProfile.proactiveOptIn)}
                  onOpenOnboarding={() => setOnboardingOpen(true)}
                  onOpenAgent={handleOpenTimeline}
                  agentProfile={agentProfile}
                  unreadProactiveCount={unreadProactiveCount}
                />
              )}
            </div>
          ) : (
            <div className="flex w-full max-w-reading flex-col items-center">
              {isTimelineActive && hasMoreTimeline && (
                <button
                  type="button"
                  onClick={() => void handleLoadOlderTimeline()}
                  className="state-layer mb-4 h-9 rounded-full border border-outline-variant bg-surface-container-low px-4 text-label-md text-on-surface-variant"
                >
                  이전 메시지 더 보기
                </button>
              )}
              {(() => {
                const firstUnreadIdx = isTimelineActive
                  ? currentRoom.messages.findIndex((m) => m.isProactive && !m.readAt)
                  : -1;
                const now = new Date();

                return currentRoom.messages.map((msg, idx) => {
                  const prevMsg = idx > 0 ? currentRoom.messages[idx - 1] : undefined;
                  const prevUserMsg = currentRoom.messages
                    .slice(0, idx)
                    .reverse()
                    .find((m) => m.role === "user");
                  const lastUserQuery = prevUserMsg?.content;
                  const showUnreadSeparator = idx === firstUnreadIdx && idx > 0;
                  const timestampLabel =
                    isTimelineActive && shouldShowTimelineTimestamp(msg.timestamp, prevMsg?.timestamp)
                      ? formatTimelineTimestamp(msg.timestamp, now)
                      : null;

                  return (
                    <div key={msg.id} className="w-full">
                      {showUnreadSeparator && (
                        <div className="my-4 flex items-center gap-3" role="separator" aria-label="여기까지 읽었어요">
                          <span className="h-px flex-1 bg-outline-variant" />
                          <span className="text-label-md text-on-surface-variant">여기까지 읽었어요</span>
                          <span className="h-px flex-1 bg-outline-variant" />
                        </div>
                      )}
                      {timestampLabel && (
                        <div
                          className={
                            idx === 0 || showUnreadSeparator
                              ? "mb-4 flex justify-center"
                              : "-mt-2 mb-4 flex justify-center"
                          }
                        >
                          <time
                            dateTime={toIsoDateTime(msg.timestamp)}
                            className="text-body-sm tabular-nums text-on-surface-variant"
                          >
                            {timestampLabel}
                          </time>
                        </div>
                      )}
                      <MessageBubble
                        message={msg}
                        lastUserQuery={lastUserQuery}
                        isTaskActive={idx === currentRoom.messages.length - 1 && !isLoading}
                        onConfirmTask={respondToConfirmation}
                        onProactiveFeedback={submitMessageFeedback}
                        onReplyProactive={handlePrefillPrompt}
                        onAction={(url) => {
                          if (url) window.open(url, "_blank", "noopener,noreferrer");
                        }}
                        onRetry={(q) => {
                          const queryToSend = q || lastUserQuery;
                          if (queryToSend) sendMessage(queryToSend);
                        }}
                        onChipClick={(chip) => sendMessage(chip)}
                        onConfirmAction={(payload) => {
                          if (typeof payload?.prompt === "string" && payload.prompt.trim()) {
                            sendMessage(payload.prompt.trim());
                          } else if (payload?.roomName) {
                            sendMessage(
                              `${payload.roomName} ${payload.seatNo ? payload.seatNo + "번 " : ""}좌석 배정 신청을 진행해줘`,
                            );
                          }
                        }}
                      />
                    </div>
                  );
                });
              })()}
            </div>
          )}
        </div>

        {hasMessages && !nearBottom && (
          <button
            type="button"
            onClick={scrollToBottom}
            className="surface-float snackbar-in state-layer absolute left-1/2 z-20 flex h-10 -translate-x-1/2 items-center gap-2 rounded-full px-4 text-label-lg text-primary shadow-elev-2"
            style={{ bottom: "calc(var(--composer-h, 120px) + 4px)" }}
          >
            <ArrowDown className="h-4 w-4" />
            {isLoading ? "새 답변" : unreadProactiveCount > 0 ? "새 메시지" : "맨 아래로"}
          </button>
        )}

        <ChatInput
          onSendMessage={sendMessage}
          isLoading={isLoading}
          onStopGeneration={stopGeneration}
          placeholder={isTimelineActive ? "에이전트에게 답장하거나 물어보기" : "챗불이에게 물어보기"}
          draft={inputDraft}
          onLogoClick={isFloatingMode ? () => setAiState(aiState === "expanded" ? "answering" : "expanded") : undefined}
        />
        </>
        )}
      </main>

      <SettingsDialog
        open={settingsOpen}
        onClose={closeSettings}
        theme={themePreference}
        onThemeChange={setThemePreference}
        roomCount={filledRoomCount}
        onClearHistory={handleClearHistory}
        portal={portalSession}
        checkIntipAccount={checkIntipAccount}
        onIntipRelogin={reloginIntip}
        runner={isIntipApp ? "app" : extensionSession.extensionInstalled ? "extension" : "none"}
        jobs={jobs}
        me={me}
        onProfileChange={setAgentProfile}
        onAccountDeleted={() => {
          handleClearHistory();
          if ((window as any).ReactNativeWebView) {
            (window as any).ReactNativeWebView.postMessage(JSON.stringify({ type: "LOGOUT" }));
          }
        }}
        onStandaloneLogout={() => {
          if ((window as any).ReactNativeWebView) {
            (window as any).ReactNativeWebView.postMessage(JSON.stringify({ type: "LOGOUT" }));
          }
        }}
      />

      <AgentOnboardingDialog
        open={onboardingOpen}
        me={me}
        initialProfile={agentProfile}
        onSyncTimeline={syncServerTimeline}
        onCompleted={(updated) => {
          setAgentProfile(updated);
          setOnboardingOpen(false);
          setOnboardingDismissed(false);
          try {
            localStorage.removeItem(ONBOARDING_DISMISSED_KEY);
          } catch {
            // 무시
          }
          openAgentTimeline();
          showSnackbar({ message: "맞춤 선톡을 켰어요" });
        }}
        onDismiss={handleDismissOnboarding}
      />
    </div>
  );
}
