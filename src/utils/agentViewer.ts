/**
 * 에이전트 작업 화면 보기(실시간 보기 · 넘겨받기 · 돌려주기).
 *
 * 화면은 학생 단말기(INTIP 앱의 숨은 웹뷰, 확장 프로그램의 에이전트 창) 안에만 있다.
 * 이 모듈은 단말기에 "보여 줘 / 내가 할게 / 돌려줄게 / 이 요소를 강조해 줘" 명령만 보내고,
 * 단말기가 알려 주는 상태(지금 누가 조작 중인지, 어느 페이지인지)를 받아 화면에 반영한다.
 * 화면 이미지나 상태는 서버로 보내지 않는다.
 */
import { useSyncExternalStore } from "react";
import { createWebBridgeClient, isExtensionAgentEnvironment } from "@inu-appcenter/inu-action-core/web";
import { isTrustedMessage, postToParent } from "./trustedMessage";

export const VIEWER_CAPABILITY = "browser_viewer";

export type ViewerController = "agent" | "user";

/** 단말기가 알려 주는 작업 화면 상태 */
export interface AgentBrowserViewState {
  taskId: string;
  visible: boolean;
  controller: ViewerController;
  url?: string;
  title?: string;
  /** 지금 하는 일 (예: "신청하기 · 누릅니다") */
  step?: string;
  /** 에이전트가 쓰던 화면이 닫혔으면 true */
  closed?: boolean;
}

export type ViewerCommand =
  | { action: "show"; taskId: string }
  | { action: "hide"; taskId: string }
  | { action: "control"; taskId: string; controller: ViewerController }
  | { action: "highlight"; taskId: string; ref: string; label?: string };

const bridge = createWebBridgeClient({ nativeEventNames: ["intipAgentResult", "unidormAgentResult"] });

// --------------------------------------------------------------------------- 저장소
interface ViewerStore {
  supported: boolean;
  states: Record<string, AgentBrowserViewState>;
}

let store: ViewerStore = { supported: false, states: {} };
const listeners = new Set<() => void>();
let handBackHandler: ((taskId: string, url?: string) => void) | null = null;

function emit(next: ViewerStore) {
  store = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 단말기가 작업 화면 보기를 지원하는지(지원 기능 목록에 browser_viewer). */
export function setViewerSupported(capabilities: string[]) {
  const supported = capabilities.includes(VIEWER_CAPABILITY);
  if (supported !== store.supported) emit({ ...store, supported });
}

/**
 * 단말기 상태 반영. 알 수 없는 값은 버린다.
 * fromDevice: 단말기가 알려 준 상태. 학생이 단말기 화면에서 직접 돌려줬으면(직접 조작 → 에이전트)
 * 에이전트에게 이어서 하라고 보낸다(웹 버튼으로 돌려준 경우는 이미 보냈으므로 상태가 같아 다시 보내지 않음).
 */
export function applyViewerState(raw: unknown, fromDevice = false) {
  const s = raw as Partial<AgentBrowserViewState> | null;
  if (!s || typeof s.taskId !== "string" || !s.taskId) return;
  const prev = store.states[s.taskId];
  const next: AgentBrowserViewState = {
    taskId: s.taskId,
    visible: Boolean(s.visible),
    controller: s.controller === "user" ? "user" : "agent",
    url: typeof s.url === "string" ? s.url : prev?.url,
    title: typeof s.title === "string" ? s.title : prev?.title,
    step: typeof s.step === "string" ? s.step : prev?.step,
    closed: Boolean(s.closed),
  };
  emit({ ...store, states: { ...store.states, [s.taskId]: next } });
  if (fromDevice && prev?.controller === "user" && next.controller === "agent" && !next.closed) {
    handBackHandler?.(next.taskId, next.url);
  }
}

/** useAgentStream이 등록: 돌려주기 버튼을 누르면 에이전트에게 이어서 하라고 보낸다. */
export function registerHandBackHandler(fn: ((taskId: string, url?: string) => void) | null) {
  handBackHandler = fn;
}

// --------------------------------------------------------------------------- 단말기로 보내기
function hasIframeParent() {
  return typeof window !== "undefined" && Boolean(window.parent) && window.parent !== window;
}

/** 단말기에 작업 화면 명령을 보낸다. 앱(iframe 부모 중계 / 직접) · 확장 순으로 고른다. */
export function sendViewerCommand(command: ViewerCommand) {
  if (typeof window === "undefined") return;
  if (hasIframeParent()) {
    postToParent({ type: "AGENT_BROWSER_VIEWER", command });
    return;
  }
  const native = (window as any).ReactNativeWebView;
  if (native) {
    native.postMessage(JSON.stringify({ type: "agentBrowserViewer", payload: command }));
    return;
  }
  if (isExtensionAgentEnvironment()) {
    void bridge
      .sendAction("agentBrowserViewer", command, 5000)
      .then((res) => {
        const state = (res?.data as { state?: unknown } | undefined)?.state;
        if (state) applyViewerState(state, true);
      })
      .catch(() => undefined);
  }
}

export function showAgentBrowser(taskId: string) {
  sendViewerCommand({ action: "show", taskId });
}

export function takeOverAgentBrowser(taskId: string) {
  sendViewerCommand({ action: "control", taskId, controller: "user" });
  // 단말기 응답 전에도 버튼이 바로 바뀌게 낙관적으로 반영
  applyViewerState({ ...(store.states[taskId] || { taskId }), taskId, visible: true, controller: "user" });
}

export function handBackAgentBrowser(taskId: string) {
  const url = store.states[taskId]?.url;
  sendViewerCommand({ action: "control", taskId, controller: "agent" });
  applyViewerState({ ...(store.states[taskId] || { taskId }), taskId, controller: "agent" });
  handBackHandler?.(taskId, url);
}

export function showAgentTarget(taskId: string, ref: string, label?: string) {
  sendViewerCommand({ action: "show", taskId });
  sendViewerCommand({ action: "highlight", taskId, ref, label });
}

// --------------------------------------------------------------------------- 단말기에서 받기
let listening = false;

/** 단말기 상태 알림을 듣기 시작한다(한 번만). */
export function startViewerStateListener() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  // iframe 부모(inu-portal-web)가 앱 상태를 중계
  window.addEventListener("message", (event: MessageEvent) => {
    if (!isTrustedMessage(event)) return;
    const data = typeof event.data === "string" ? safeParse(event.data) : event.data;
    if (data?.type === "AGENT_BROWSER_STATE") applyViewerState(data.state, true);
  });
  // 앱이 직접 주입하는 이벤트, 확장 content script가 보내는 이벤트
  const onCustom = (event: Event) => {
    const detail = (event as CustomEvent).detail;
    if (detail?.type === "agentBrowserState") applyViewerState(detail.data ?? detail.state, true);
    // 앱에 직접 보낸 명령의 응답(iframe 없이 앱 WebView에서 열린 경우)
    if (detail?.type === "agentBrowserViewerResult" && detail.data?.state) applyViewerState(detail.data.state, true);
  };
  window.addEventListener("intipAgentResult", onCustom);
  window.addEventListener("inuAgentBrowserState", (event: Event) => applyViewerState((event as CustomEvent).detail, true));
}

function safeParse(raw: string) {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

// --------------------------------------------------------------------------- React
export function useAgentViewer(taskId?: string) {
  const snapshot = useSyncExternalStore(subscribe, () => store, () => store);
  return {
    supported: snapshot.supported,
    state: taskId ? snapshot.states[taskId] : undefined,
  };
}

// --------------------------------------------------------------------------- 표시용
/** 학교 사이트 주소 → 짧은 이름 */
export function siteNameFromUrl(url?: string): string {
  let host = "학교 사이트";
  try {
    host = new URL(String(url || "")).hostname.replace(/\.inu\.ac\.kr$/, "") || host;
  } catch {
    return host;
  }
  return host === "starinu"
    ? "STARinU"
    : host === "portal" || host === "erp"
      ? "포털"
      : host === "lms"
        ? "이러닝"
        : host === "lib"
          ? "도서관"
          : host === "job"
            ? "취업경력개발원"
            : host === "www"
              ? "학교 홈페이지"
              : host;
}
