/**
 * 단독 PC 웹 브라우저(inu-agent-web)에서 INTIP 로그인 토큰(JWT)을 확보하기 위한 팝업 SSO 브릿지.
 * URL 쿼리에 토큰을 싣지 않고 window.opener.postMessage(targetOrigin 검증)로만 전달합니다.
 */

export function getPortalWebBaseUrl(): string {
  return (
    import.meta.env.VITE_PORTAL_WEB_URL || "https://intip.inuappcenter.kr"
  ).replace(/\/$/, "");
}

export function openIntipPopupSso(): Promise<string | null> {
  if (typeof window === "undefined") return Promise.resolve(null);

  const portalBase = getPortalWebBaseUrl();
  const portalOrigin = new URL(portalBase).origin;
  const bridgeUrl = `${portalBase}/auth/agent-bridge?origin=${encodeURIComponent(window.location.origin)}`;

  const popup = window.open(
    bridgeUrl,
    "intip_agent_sso",
    "width=440,height=680,menubar=no,toolbar=no,status=no"
  );

  if (!popup) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    let settled = false;

    const cleanup = () => {
      window.removeEventListener("message", onMessage);
      clearInterval(closeWatcher);
      clearTimeout(timeoutId);
    };

    const finish = (token: string | null) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(token);
    };

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== portalOrigin) return;
      const data = event.data;
      if (!data || typeof data !== "object" || data.type !== "INTIP_SSO_TOKEN") {
        return;
      }
      const token = String(data.accessToken || data.token || "").trim();
      if (token) {
        try {
          sessionStorage.setItem("accessToken", token);
        } catch {
          // 스토리지 제한 환경 무시
        }
        finish(token);
      }
    };

    const closeWatcher = setInterval(() => {
      if (popup.closed) {
        finish(null);
      }
    }, 500);

    const timeoutId = setTimeout(() => {
      try {
        if (!popup.closed) popup.close();
      } catch {
        // 무시
      }
      finish(null);
    }, 120_000);

    window.addEventListener("message", onMessage);
  });
}
