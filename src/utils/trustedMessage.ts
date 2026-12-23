/**
 * postMessage 출처 확인.
 *
 * 에이전트 웹은 인팁 웹(iframe 부모), INTIP 앱(RN WebView), PC 확장(같은 창 content script)과
 * 메시지를 주고받는다. 다른 사이트가 이 화면을 iframe으로 띄워 가짜 도구 결과나 토큰을
 * 넣지 못하도록, 받는 메시지는 아래 출처만 믿고 보내는 메시지는 확인된 부모 origin으로만 보낸다.
 */

const DEFAULT_PARENT_ORIGINS = ["https://intip.inuappcenter.kr", "https://intip-test.pages.dev"];
// Cloudflare Pages 미리보기 배포(<hash>.intip-test.pages.dev)
const PARENT_ORIGIN_SUFFIXES = [".intip-test.pages.dev"];

function originOf(url: string | undefined | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

const configuredOrigins: string[] = [
  ...DEFAULT_PARENT_ORIGINS,
  originOf(import.meta.env.VITE_PORTAL_WEB_URL),
  ...String(import.meta.env.VITE_TRUSTED_PARENT_ORIGINS || "")
    .split(",")
    .map((s) => originOf(s.trim())),
].filter((o): o is string => Boolean(o));

export function isTrustedParentOrigin(origin: string | null | undefined): boolean {
  if (!origin) return false;
  if (configuredOrigins.includes(origin)) return true;
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (url.protocol === "https:" && PARENT_ORIGIN_SUFFIXES.some((s) => url.hostname.endsWith(s))) return true;
  // 로컬 개발: 인팁 웹을 localhost에서 띄워 에이전트 웹을 iframe으로 붙이는 경우 (운영 빌드에서는 차단)
  if (import.meta.env.DEV) {
    return url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1");
  }
  return false;
}

const isFramed = (): boolean => typeof window !== "undefined" && window.parent !== window;

/** 부모 창의 origin: 실제로 받은 메시지 → ancestorOrigins → referrer 순서로, 신뢰 목록에 든 것만. */
let confirmedParentOrigin: string | null = null;

function guessParentOrigin(): string | null {
  if (confirmedParentOrigin) return confirmedParentOrigin;
  const ancestors = (window.location as Location & { ancestorOrigins?: DOMStringList }).ancestorOrigins;
  const candidates = [ancestors && ancestors.length > 0 ? ancestors[0] : null, originOf(document.referrer)];
  return candidates.find((o) => isTrustedParentOrigin(o)) ?? null;
}

/**
 * 받은 메시지를 믿어도 되는가.
 * - 부모 창(인팁 웹): origin이 신뢰 목록에 있어야 한다.
 * - 같은 창(PC 확장 content script, 앱이 주입한 스크립트): 자기 origin. RN WebView는 origin이 빈 값일 수 있다.
 */
export function isTrustedMessage(event: MessageEvent): boolean {
  if (isFramed() && event.source === window.parent) {
    if (!isTrustedParentOrigin(event.origin)) return false;
    confirmedParentOrigin = event.origin;
    return true;
  }
  if (event.source === window || event.source === null) {
    if (event.origin === window.location.origin) return true;
    const hasNative = Boolean((window as unknown as { ReactNativeWebView?: unknown }).ReactNativeWebView);
    return hasNative && (event.origin === "" || event.origin === "null");
  }
  return false;
}

/** 부모 창(인팁 웹)에 보낸다. 부모가 신뢰 목록 밖이면 보내지 않는다. */
export function postToParent(message: unknown): boolean {
  if (!isFramed()) return false;
  const target = guessParentOrigin();
  if (!target) {
    console.warn("[INU-Agent-Web] 부모 창 출처를 확인하지 못해 메시지를 보내지 않았어요");
    return false;
  }
  window.parent.postMessage(message, target);
  return true;
}
