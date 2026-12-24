import React from "react";
import { Link2, Menu as MenuIcon, Puzzle, Search, SquarePen, X } from "lucide-react";
import type { ExtensionSessionState } from "../../hooks/useExtensionSession";
import type { WindowClass } from "../../hooks/useWindowClass";
import { IconButton } from "../m3/IconButton";
import { cn } from "../m3/cn";
import ChatbotLogo from "../../assets/chatbot-logo.svg";

export const EXTENSION_RELEASE_URL =
  "https://github.com/inu-appcenter/inu-campus-extension/releases/latest";

export interface PortalSessionControl {
  mode: "extension" | "app";
  available: boolean;
  linked: boolean;
  studentId: string;
  expiresAt: number | null;
  isBusy: boolean;
  openAuthModal: () => Promise<unknown>;
  unlinkPortal: (alsoClear?: boolean) => Promise<unknown>;
}

interface TopAppBarProps {
  windowClass: WindowClass;
  /** 대화 중이면 대화 제목, 홈이면 null */
  title: string | null;
  onOpenNav: () => void;
  onNewChat: () => void;
  onOpenSettings: () => void;
  onOpenSearch?: () => void;
  portal?: PortalSessionControl;
  /** @deprecated portal 사용 권장 */
  extension?: ExtensionSessionState & { openAuthModal: () => Promise<unknown> };
  /** 앱 위 플로팅에서 전체 화면으로 펼쳤을 때 오버레이 닫기 */
  onCloseFloating?: () => void;
}

export function maskStudentId(studentId: string): string {
  if (!studentId) return "";
  return studentId.length <= 4 ? studentId : `${studentId.slice(0, 4)}****`;
}

/**
 * 본문 위에 떠 있는 알약 앱바. 뒤로 지나가는 대화가 흐리게 비친다.
 * compact·medium: [메뉴] 제목 [연동] [새 대화]
 * expanded: 대화 목록 패널이 옆에 있으므로 제목 알약과 연동 알약만 둔다.
 */
export const TopAppBar: React.FC<TopAppBarProps> = ({
  windowClass,
  title,
  onOpenNav,
  onNewChat,
  onOpenSettings,
  onOpenSearch,
  portal,
  extension,
  onCloseFloating,
}) => {
  const expanded = windowClass === "expanded";
  const resolvedPortal: PortalSessionControl | undefined =
    portal ??
    (extension
      ? {
          mode: "extension",
          available: extension.extensionInstalled,
          linked: extension.linked,
          studentId: extension.studentId,
          expiresAt: extension.expiresAt,
          isBusy: extension.isBusy,
          openAuthModal: extension.openAuthModal,
          unlinkPortal: async () => undefined,
        }
      : undefined);
  const chip = resolvedPortal ? (
    <PortalStatusChip portal={resolvedPortal} onOpenSettings={onOpenSettings} />
  ) : null;

  return (
    <header
      className="pointer-events-none absolute inset-x-0 top-0 z-30 bg-gradient-to-b from-surface/95 via-surface/65 to-transparent px-3 pb-4 medium:px-4"
      style={{ paddingTop: "calc(8px + var(--native-safe-area-inset-top, env(safe-area-inset-top, 0px)))" }}
    >
      {expanded ? (
        <div className="flex items-center gap-3">
          {title && (
            <h1 className="surface-float pointer-events-auto min-w-0 max-w-[min(480px,50%)] truncate rounded-full px-5 py-3 text-title-sm text-on-surface shadow-elev-1">
              {title}
            </h1>
          )}
          <div className="flex-1" />
          {(chip || onOpenSearch || onCloseFloating) && (
            <div className="surface-float pointer-events-auto flex items-center gap-1 rounded-full p-1 shadow-elev-1">
              {onOpenSearch && (
                <IconButton label="통합 검색" size="sm" onClick={onOpenSearch}>
                  <Search className="h-5 w-5" />
                </IconButton>
              )}
              {chip}
              {onCloseFloating && (
                <IconButton label="닫기" size="sm" onClick={onCloseFloating}>
                  <X className="h-5 w-5" />
                </IconButton>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="surface-float pointer-events-auto mx-auto flex h-14 max-w-reading items-center gap-1 rounded-full px-1 shadow-elev-2">
          <IconButton label="대화 목록 열기" onClick={onOpenNav}>
            <MenuIcon className="h-6 w-6" />
          </IconButton>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {title ? (
              <h1 className="truncate text-title-md text-on-surface">{title}</h1>
            ) : (
              <>
                <img src={ChatbotLogo} alt="" className="h-7 w-7 shrink-0" />
                <h1 className="truncate text-title-md text-on-surface">챗불이 에이전트</h1>
              </>
            )}
          </div>
          {onOpenSearch && (
            <IconButton label="통합 검색" onClick={onOpenSearch}>
              <Search className="h-5 w-5" />
            </IconButton>
          )}
          {chip}
          {title && (
            <IconButton label="새 대화" onClick={onNewChat}>
              <SquarePen className="h-5 w-5" />
            </IconButton>
          )}
          {onCloseFloating && (
            <IconButton label="닫기" onClick={onCloseFloating}>
              <X className="h-6 w-6" />
            </IconButton>
          )}
        </div>
      )}
    </header>
  );
};

/** 포털 연동 상태 알약. 연동 관리는 설정 화면에서 한다. */
const PortalStatusChip: React.FC<{
  portal: PortalSessionControl;
  onOpenSettings: () => void;
}> = ({ portal, onOpenSettings }) => {
  const isApp = portal.mode === "app";
  const base = cn(
    "state-layer inline-flex shrink-0 items-center rounded-full whitespace-nowrap",
    isApp
      ? "h-8 gap-1.5 px-2.5 text-label-md medium:h-10 medium:gap-2 medium:px-4 medium:text-label-lg"
      : "h-10 gap-2 px-4 text-label-lg",
  );

  if (!portal.available) {
    return (
      <a
        href={EXTENSION_RELEASE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(base, "bg-secondary-container text-on-secondary-container")}
      >
        <Puzzle className="h-4 w-4" />
        확장 설치
      </a>
    );
  }

  if (portal.linked) {
    const masked = maskStudentId(portal.studentId);
    return (
      <button
        type="button"
        onClick={onOpenSettings}
        title="포털 연동 관리"
        className={cn(base, "text-on-surface-variant")}
      >
        <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-primary" />
        {isApp ? (
          <>
            <span className="medium:hidden">연동됨</span>
            <span className="hidden medium:inline">{masked || "포털"} 연동됨</span>
          </>
        ) : (
          <span>{masked || "포털"} 연동됨</span>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void portal.openAuthModal()}
      disabled={portal.isBusy}
      className={cn(base, "border border-outline text-primary disabled:opacity-60")}
    >
      <Link2 className="h-3.5 w-3.5 medium:h-4 medium:w-4" />
      {portal.isBusy ? "확인 중…" : "포털 연동"}
    </button>
  );
};
