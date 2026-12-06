import React from "react";
import { Link2, Menu as MenuIcon, Puzzle, SquarePen, X } from "lucide-react";
import type { ExtensionSessionState } from "../../hooks/useExtensionSession";
import type { WindowClass } from "../../hooks/useWindowClass";
import { IconButton } from "../m3/IconButton";
import { cn } from "../m3/cn";
import ChatbotLogo from "../../assets/chatbot-logo.svg";

export const EXTENSION_RELEASE_URL =
  "https://github.com/inu-appcenter/inu-campus-extension/releases/latest";

interface TopAppBarProps {
  windowClass: WindowClass;
  /** 대화 중이면 대화 제목, 홈이면 null */
  title: string | null;
  onOpenNav: () => void;
  onNewChat: () => void;
  onOpenSettings: () => void;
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
  extension,
  onCloseFloating,
}) => {
  const expanded = windowClass === "expanded";
  const chip = extension ? <ExtensionChip ext={extension} onOpenSettings={onOpenSettings} /> : null;

  return (
    <header
      className="pointer-events-none absolute inset-x-0 top-0 z-30 px-3 medium:px-4"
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
          {(chip || onCloseFloating) && (
            <div className="surface-float pointer-events-auto flex items-center gap-1 rounded-full p-1 shadow-elev-1">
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

/** PC 확장 상태. 연동 관리는 설정 화면에서 한다. */
const ExtensionChip: React.FC<{
  ext: ExtensionSessionState & { openAuthModal: () => Promise<unknown> };
  onOpenSettings: () => void;
}> = ({ ext, onOpenSettings }) => {
  const base =
    "state-layer inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-label-lg whitespace-nowrap";

  if (!ext.extensionInstalled) {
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

  if (ext.linked) {
    return (
      <button
        type="button"
        onClick={onOpenSettings}
        title="포털 연동 관리"
        className={cn(base, "text-on-surface-variant")}
      >
        <span aria-hidden className="h-2 w-2 rounded-full bg-primary" />
        {maskStudentId(ext.studentId) || "포털"} 연동됨
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void ext.openAuthModal()}
      disabled={ext.isBusy}
      className={cn(base, "border border-outline text-primary disabled:opacity-60")}
    >
      <Link2 className="h-4 w-4" />
      {ext.isBusy ? "확인 중…" : "포털 연동"}
    </button>
  );
};
