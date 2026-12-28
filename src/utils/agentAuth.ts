import {
  createWebBridgeClient,
  isExtensionAgentEnvironment,
} from "@inu-appcenter/inu-action-core/web";

const extAuthBridge = createWebBridgeClient({
  nativeEventNames: ["intipAgentResult", "unidormAgentResult"],
});

/**
 * 에이전트 자체 JWT 세션 관리 (iframe / iOS WKWebView 대응).
 *
 * 서드파티 쿠키가 차단될 수 있는 iframe 환경을 피하기 위해 쿠키 대신
 * 인메모리(+ sessionStorage 폴백)로 보유하고 X-Agent-Auth Bearer 헤더로만 전송한다.
 */

export interface AgentExchangeResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  userId: string;
  isNewUser: boolean;
  profile: Record<string, unknown>;
}

const SESSION_KEY = "inu_agent_jwt";
const SESSION_EXP_KEY = "inu_agent_jwt_exp";
const SESSION_SRC_KEY = "inu_agent_jwt_src";
const SESSION_STANDALONE_KEY = "inu_agent_standalone_mode";

let memoryToken = "";
let memoryExpiresAt = 0;
let memorySourceKey = "";
let memoryStandalone = false;
let inFlightExchange: Promise<string | null> | null = null;

interface NativeRefreshState {
  failedToken: string;
  promise: Promise<string | null>;
  resolve: (token: string | null) => void;
  timer: ReturnType<typeof setTimeout>;
}

const NATIVE_REFRESH_FAIL_COOLDOWN_MS = 1500;
let inFlightNativeRefresh: NativeRefreshState | null = null;
let lastNativeRefreshFailedToken = "";
let lastNativeRefreshFailedAt = 0;

interface NativeBridgeWindow {
  ReactNativeWebView?: { postMessage: (msg: string) => void };
}

export function hasStandaloneNativeBridge(): boolean {
  if (typeof window === "undefined") return false;
  const inIframe = Boolean(window.parent && window.parent !== window);
  if (inIframe) return false;
  const bridge = (window as unknown as NativeBridgeWindow).ReactNativeWebView;
  return Boolean(bridge && typeof bridge.postMessage === "function");
}

export function hasExtensionSessionBridge(): boolean {
  if (typeof window === "undefined") return false;
  const inIframe = Boolean(window.parent && window.parent !== window);
  if (inIframe) return false;
  if (hasStandaloneNativeBridge()) return false;
  return isExtensionAgentEnvironment();
}

export function hasHostSessionBridge(): boolean {
  return hasStandaloneNativeBridge() || hasExtensionSessionBridge();
}

export interface HostSnapshotSyncResult {
  ok: boolean;
  synced: boolean;
  reason: string;
}

export function requestHostSnapshotSync(timeoutMs = 60_000): Promise<HostSnapshotSyncResult> {
  if (hasExtensionSessionBridge()) {
    return extAuthBridge
      .sendAction<{ synced?: boolean; reason?: string }>("syncCampusSnapshot", {}, timeoutMs)
      .then((res) => ({
        ok: Boolean(res.success),
        synced: Boolean(res.data?.synced ?? res.success),
        reason: String(res.data?.reason || (res.success ? "ok" : res.errorCode || "error")),
      }))
      .catch(() => ({ ok: false, synced: false, reason: "error" }));
  }

  if (!hasStandaloneNativeBridge()) {
    return Promise.resolve({ ok: false, synced: false, reason: "unsupported" });
  }

  const requestId = `snap_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return new Promise<HostSnapshotSyncResult>((resolve) => {
    let settled = false;
    const finish = (result: HostSnapshotSyncResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(result);
    };

    const onMessage = (event: MessageEvent) => {
      const payload = event.data as
        | { type?: string; requestId?: string; success?: boolean; data?: { synced?: boolean; reason?: string } }
        | undefined;
      if (!payload || payload.type !== "syncCampusSnapshotResult" || payload.requestId !== requestId) {
        return;
      }
      finish({
        ok: Boolean(payload.success),
        synced: Boolean(payload.data?.synced ?? payload.success),
        reason: String(payload.data?.reason || (payload.success ? "ok" : "error")),
      });
    };

    const timer = setTimeout(() => {
      finish({ ok: false, synced: false, reason: "timeout" });
    }, Math.max(3000, timeoutMs));

    window.addEventListener("message", onMessage);
    try {
      (window as unknown as NativeBridgeWindow).ReactNativeWebView!.postMessage(
        JSON.stringify({ type: "syncCampusSnapshot", requestId }),
      );
    } catch {
      finish({ ok: false, synced: false, reason: "error" });
    }
  });
}

function finishNativeRefresh(token: string | null, failed = false): void {
  const pending = inFlightNativeRefresh;
  if (!pending) {
    if (failed) {
      lastNativeRefreshFailedAt = Date.now();
    }
    return;
  }
  inFlightNativeRefresh = null;
  clearTimeout(pending.timer);
  if (token) {
    lastNativeRefreshFailedToken = "";
    lastNativeRefreshFailedAt = 0;
    pending.resolve(token);
  } else {
    lastNativeRefreshFailedToken = pending.failedToken;
    lastNativeRefreshFailedAt = Date.now();
    pending.resolve(null);
  }
}

export function notifyNativeTokenRefreshFailed(): void {
  finishNativeRefresh(null, true);
}

export function requestNativeTokenRefresh(failedToken = "", timeoutMs = 10_000): Promise<string | null> {
  if (hasExtensionSessionBridge()) {
    const current = getAgentToken();
    if (current && current !== failedToken) {
      return Promise.resolve(current);
    }
    if (inFlightNativeRefresh) {
      return inFlightNativeRefresh.promise;
    }
    if (
      lastNativeRefreshFailedAt > 0 &&
      lastNativeRefreshFailedToken === failedToken &&
      Date.now() - lastNativeRefreshFailedAt < NATIVE_REFRESH_FAIL_COOLDOWN_MS
    ) {
      return Promise.resolve(null);
    }
    let resolveFn!: (token: string | null) => void;
    const promise = new Promise<string | null>((resolve) => {
      resolveFn = resolve;
    });
    const timer = setTimeout(() => {
      finishNativeRefresh(null, true);
    }, Math.max(500, timeoutMs));
    inFlightNativeRefresh = {
      failedToken,
      promise,
      resolve: resolveFn,
      timer,
    };
    void extAuthBridge
      .sendAction<{ accessToken?: string; expiresIn?: number }>("refreshAgentSession", null, timeoutMs)
      .then((res) => {
        const nextToken = res.success ? res.data?.accessToken : "";
        if (nextToken) {
          setExtensionAgentToken(nextToken, typeof res.data?.expiresIn === "number" ? res.data.expiresIn : 1800);
          return;
        }
        finishNativeRefresh(null, true);
      })
      .catch(() => {
        finishNativeRefresh(null, true);
      });
    return promise;
  }

  if (!hasStandaloneNativeBridge()) {
    return Promise.resolve(null);
  }
  const current = getAgentToken();
  if (current && current !== failedToken) {
    return Promise.resolve(current);
  }
  if (inFlightNativeRefresh) {
    return inFlightNativeRefresh.promise;
  }
  if (
    lastNativeRefreshFailedAt > 0 &&
    lastNativeRefreshFailedToken === failedToken &&
    Date.now() - lastNativeRefreshFailedAt < NATIVE_REFRESH_FAIL_COOLDOWN_MS
  ) {
    return Promise.resolve(null);
  }

  let resolveFn!: (token: string | null) => void;
  const promise = new Promise<string | null>((resolve) => {
    resolveFn = resolve;
  });
  const timer = setTimeout(() => {
    finishNativeRefresh(null, true);
  }, Math.max(500, timeoutMs));

  inFlightNativeRefresh = {
    failedToken,
    promise,
    resolve: resolveFn,
    timer,
  };

  try {
    (window as unknown as NativeBridgeWindow).ReactNativeWebView!.postMessage(
      JSON.stringify({ type: "TOKEN_EXPIRED" }),
    );
  } catch {
    finishNativeRefresh(null, true);
  }
  return promise;
}

export function setExtensionAgentToken(accessToken: string, expiresInSec = 1800): void {
  const clean = (accessToken || "").replace(/^Bearer\s+/i, "").trim();
  if (!clean) return;
  const parsedSec =
    typeof expiresInSec === "number" && Number.isFinite(expiresInSec) ? expiresInSec : 1800;
  const ttlMs = parsedSec <= 0 ? 0 : parsedSec * 1000;
  memoryToken = clean;
  memoryExpiresAt = Date.now() + ttlMs;
  memorySourceKey = "DIRECT:CHROME_EXT";
  writeSession(SESSION_KEY, memoryToken);
  writeSession(SESSION_EXP_KEY, String(memoryExpiresAt));
  writeSession(SESSION_SRC_KEY, memorySourceKey);
  if (ttlMs > 0) {
    finishNativeRefresh(clean);
  }
}

export function setDirectAgentToken(accessToken: string, expiresInSec = 1800): void {
  const clean = (accessToken || "").replace(/^Bearer\s+/i, "").trim();
  if (!clean) return;
  const parsedSec =
    typeof expiresInSec === "number" && Number.isFinite(expiresInSec) ? expiresInSec : 1800;
  const ttlMs = parsedSec <= 0 ? 0 : parsedSec * 1000;
  memoryToken = clean;
  memoryExpiresAt = Date.now() + ttlMs;
  memorySourceKey = "DIRECT:AGENT_APP";
  memoryStandalone = true;
  writeSession(SESSION_KEY, memoryToken);
  writeSession(SESSION_EXP_KEY, String(memoryExpiresAt));
  writeSession(SESSION_SRC_KEY, memorySourceKey);
  writeSession(SESSION_STANDALONE_KEY, "1");
  if (ttlMs > 0) {
    finishNativeRefresh(clean);
  }
}

export function isStandaloneAppMode(): boolean {
  if (memoryStandalone || readSession(SESSION_STANDALONE_KEY) === "1") return true;
  if (typeof window !== "undefined") {
    const params = new URLSearchParams(window.location.search);
    if (params.get("host") === "agent-app") return true;
  }
  return false;
}

function readSession(key: string): string {
  try {
    return sessionStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

function writeSession(key: string, value: string): void {
  try {
    if (value) {
      sessionStorage.setItem(key, value);
    } else {
      sessionStorage.removeItem(key);
    }
  } catch {
    // 스토리지 제한 환경에서는 인메모리만 유지
  }
}

function fingerprint(token: string): string {
  if (!token) return "";
  return `${token.length}:${token.slice(-12)}`;
}

export function getAgentToken(): string {
  const token = memoryToken || readSession(SESSION_KEY);
  const expRaw = memoryExpiresAt || Number(readSession(SESSION_EXP_KEY) || "0");
  if (!token) return "";
  if (expRaw > 0 && Date.now() >= expRaw - 30_000) {
    clearAgentToken();
    return "";
  }
  return token;
}

export function getAgentAuthHeaders(): Record<string, string> {
  const token = getAgentToken();
  return token ? { "X-Agent-Auth": `Bearer ${token}` } : {};
}

export function clearAgentToken(): void {
  memoryToken = "";
  memoryExpiresAt = 0;
  memorySourceKey = "";
  writeSession(SESSION_KEY, "");
  writeSession(SESSION_EXP_KEY, "");
  writeSession(SESSION_SRC_KEY, "");
}

export async function exchangeAgentToken(
  coreUrl: string,
  externalToken: string,
  provider: "INTIP" | "UNIDORM" = "INTIP",
  force = false,
): Promise<string | null> {
  const clean = externalToken.replace(/^Bearer\s+/i, "").trim();
  if (!clean) return null;

  const srcKey = `${provider}:${fingerprint(clean)}`;
  const cachedSrc = memorySourceKey || readSession(SESSION_SRC_KEY);
  if (!force && cachedSrc === srcKey) {
    const existing = getAgentToken();
    if (existing) return existing;
  }

  if (inFlightExchange && !force) {
    return inFlightExchange;
  }

  const task = (async (): Promise<string | null> => {
    try {
      const res = await fetch(`${coreUrl}/api/v1/auth/exchange`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, token: clean }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as AgentExchangeResponse;
      if (!data?.accessToken) return null;

      const ttlMs = Math.max(60, Number(data.expiresIn || 3600)) * 1000;
      memoryToken = data.accessToken;
      memoryExpiresAt = Date.now() + ttlMs;
      memorySourceKey = srcKey;
      writeSession(SESSION_KEY, memoryToken);
      writeSession(SESSION_EXP_KEY, String(memoryExpiresAt));
      writeSession(SESSION_SRC_KEY, srcKey);
      return memoryToken;
    } catch {
      return null;
    } finally {
      inFlightExchange = null;
    }
  })();

  inFlightExchange = task;
  return task;
}
