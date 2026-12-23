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

export function setDirectAgentToken(accessToken: string, expiresInSec = 1800): void {
  const clean = (accessToken || "").replace(/^Bearer\s+/i, "").trim();
  if (!clean) return;
  const ttlMs = Math.max(60, Number(expiresInSec || 1800)) * 1000;
  memoryToken = clean;
  memoryExpiresAt = Date.now() + ttlMs;
  memorySourceKey = "DIRECT:AGENT_APP";
  memoryStandalone = true;
  writeSession(SESSION_KEY, memoryToken);
  writeSession(SESSION_EXP_KEY, String(memoryExpiresAt));
  writeSession(SESSION_SRC_KEY, memorySourceKey);
  writeSession(SESSION_STANDALONE_KEY, "1");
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
