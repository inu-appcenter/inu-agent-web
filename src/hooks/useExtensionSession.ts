import { useCallback, useEffect, useState } from "react";
import {
  createWebBridgeClient,
  isExtensionAgentEnvironment,
} from "@inu-appcenter/inu-action-core/web";

const sessionBridge = createWebBridgeClient();

export interface ExtensionSessionState {
  extensionInstalled: boolean;
  linked: boolean;
  studentId: string;
  expiresAt: number | null;
  contextInvalidated: boolean;
  isBusy: boolean;
}

export function useExtensionSession(onClearHistory?: () => void) {
  const [state, setState] = useState<ExtensionSessionState>(() => ({
    extensionInstalled: isExtensionAgentEnvironment(),
    linked: false,
    studentId: "",
    expiresAt: null,
    contextInvalidated: false,
    isBusy: false,
  }));

  const refreshStatus = useCallback(async () => {
    const installed = isExtensionAgentEnvironment();
    if (!installed) {
      setState((prev) => ({
        ...prev,
        extensionInstalled: false,
        linked: false,
        studentId: "",
        expiresAt: null,
      }));
      return;
    }

    try {
      const res = await sessionBridge.sendAction("getExtensionStatus", null, 4000);
      if (res.errorCode === "EXTENSION_CONTEXT_INVALIDATED") {
        setState((prev) => ({
          ...prev,
          extensionInstalled: true,
          contextInvalidated: true,
        }));
        return;
      }
      if (res.success && res.data && typeof res.data === "object") {
        const d = res.data as {
          linked?: boolean;
          studentId?: string;
          expiresAt?: number | null;
        };
        setState((prev) => ({
          ...prev,
          extensionInstalled: true,
          linked: Boolean(d.linked),
          studentId: d.studentId || "",
          expiresAt: typeof d.expiresAt === "number" ? d.expiresAt : null,
          contextInvalidated: false,
        }));
      }
    } catch {
      // 확장 미응답 시 기존 상태 유지
    }
  }, []);

  useEffect(() => {
    void refreshStatus();

    const handleReady = () => {
      setState((prev) => ({ ...prev, extensionInstalled: true }));
      void refreshStatus();
    };

    const handleInvalidated = () => {
      setState((prev) => ({ ...prev, contextInvalidated: true }));
    };

    const handleWindowMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const msg = event.data;
      if (!msg || typeof msg !== "object" || msg.direction !== "ext-to-web") return;
      if (msg.type === "portalAuthCompleted" || msg.type === "portalSessionChanged") {
        const payload = msg.data || {};
        setState((prev) => ({
          ...prev,
          extensionInstalled: true,
          linked:
            payload.linked !== undefined
              ? Boolean(payload.linked)
              : Boolean(msg.success),
          studentId:
            typeof payload.studentId === "string"
              ? payload.studentId
              : payload.linked === false
                ? ""
                : prev.studentId,
          expiresAt:
            typeof payload.expiresAt === "number"
              ? payload.expiresAt
              : payload.linked === false
                ? null
                : prev.expiresAt,
        }));
      }
    };

    window.addEventListener("inuCampusExtensionReady", handleReady);
    window.addEventListener("unidormExtensionReady", handleReady);
    window.addEventListener("inuExtensionContextInvalidated", handleInvalidated);
    window.addEventListener("message", handleWindowMessage);

    return () => {
      window.removeEventListener("inuCampusExtensionReady", handleReady);
      window.removeEventListener("unidormExtensionReady", handleReady);
      window.removeEventListener("inuExtensionContextInvalidated", handleInvalidated);
      window.removeEventListener("message", handleWindowMessage);
    };
  }, [refreshStatus]);

  const openAuthModal = useCallback(async () => {
    setState((prev) => ({ ...prev, isBusy: true }));
    try {
      const res = await sessionBridge.sendAction("openPortalAuthModal", null, 180_000);
      if (res.errorCode === "EXTENSION_CONTEXT_INVALIDATED") {
        setState((prev) => ({ ...prev, contextInvalidated: true }));
      }
      await refreshStatus();
      return res;
    } finally {
      setState((prev) => ({ ...prev, isBusy: false }));
    }
  }, [refreshStatus]);

  const unlinkPortal = useCallback(
    async (alsoClearHistory = false) => {
      setState((prev) => ({ ...prev, isBusy: true }));
      try {
        const res = await sessionBridge.sendAction("deletePortalAccount", null, 5000);
        if (res.errorCode === "EXTENSION_CONTEXT_INVALIDATED") {
          setState((prev) => ({ ...prev, contextInvalidated: true }));
          return res;
        }
        if (alsoClearHistory && onClearHistory) {
          onClearHistory();
        }
        await refreshStatus();
        return res;
      } finally {
        setState((prev) => ({ ...prev, isBusy: false }));
      }
    },
    [onClearHistory, refreshStatus],
  );

  return {
    ...state,
    refreshStatus,
    openAuthModal,
    unlinkPortal,
  };
}
