import React, { useState, useRef, useEffect } from "react";
import { PanelLeftOpen, ChevronDown } from "lucide-react";
import type { ExtensionSessionState } from "../../hooks/useExtensionSession";

const EXTENSION_RELEASE_URL =
  "https://github.com/inu-appcenter/inu-campus-extension/releases/latest";

interface HeaderProps {
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
  onNewChat?: () => void;
  clientTenant?: string;
  showExtensionControls?: boolean;
  extensionSession?: ExtensionSessionState;
  onOpenAuthModal?: () => void;
  onUnlinkPortal?: (alsoClearHistory?: boolean) => void;
}

function maskStudentId(studentId: string): string {
  if (!studentId) return "연동됨";
  if (studentId.length <= 4) return studentId;
  return `${studentId.slice(0, 4)}****`;
}

function formatExpiryLabel(expiresAt: number | null): string {
  if (!expiresAt) return "1회성 세션";
  const diff = expiresAt - Date.now();
  if (diff <= 0) return "만료됨";
  const mins = Math.max(1, Math.ceil(diff / 60_000));
  return `약 ${mins}분 후 자동 만료`;
}

export const Header: React.FC<HeaderProps> = ({
  isSidebarOpen,
  onToggleSidebar,
  showExtensionControls = false,
  extensionSession,
  onOpenAuthModal,
  onUnlinkPortal,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [menuOpen]);

  return (
    <header
      className="sticky top-0 z-30 w-full min-h-[56px] h-[56px] px-4 md:px-6 flex items-center justify-between border-b border-white/60 bg-white/40 backdrop-blur-md"
    >
      <div className="flex items-center gap-3">
        {!isSidebarOpen && (
          <button
            onClick={onToggleSidebar}
            title="사이드바 열기"
            className="md:hidden p-2 text-slate-600 hover:text-slate-900 hover:bg-white/60 rounded-xl transition-all shadow-2xs cursor-pointer"
          >
            <PanelLeftOpen size={20} />
          </button>
        )}
        <h1 className="text-base font-bold text-slate-800 tracking-tight">챗불이 에이전트</h1>
      </div>

      <div className="flex items-center gap-2 relative" ref={menuRef}>
        {showExtensionControls && extensionSession && (
          <>
            {!extensionSession.extensionInstalled ? (
              <a
                href={EXTENSION_RELEASE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-full text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
              >
                확장 설치
              </a>
            ) : extensionSession.linked ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  disabled={extensionSession.isBusy}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition-colors cursor-pointer"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span>{maskStudentId(extensionSession.studentId)} 연동됨</span>
                  <ChevronDown size={14} />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl border border-slate-200 shadow-lg p-3 z-50 text-left">
                    <div className="pb-2.5 mb-2.5 border-b border-slate-100">
                      <div className="text-xs font-bold text-slate-800">
                        포털 세션 연결됨
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {formatExpiryLabel(extensionSession.expiresAt)}
                      </div>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onUnlinkPortal?.(false);
                        }}
                        className="w-full py-2 px-3 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                      >
                        연동 해제
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onUnlinkPortal?.(true);
                        }}
                        className="w-full py-2 px-3 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                      >
                        연동 해제 및 대화 내역 삭제
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuthModal?.()}
                disabled={extensionSession.isBusy}
                className="px-3 py-1.5 rounded-full text-xs font-semibold bg-[#191F28] hover:bg-[#2D3540] text-white transition-colors cursor-pointer disabled:opacity-60"
              >
                {extensionSession.isBusy ? "확인 중..." : "포털 연동"}
              </button>
            )}
          </>
        )}
      </div>
    </header>
  );
};
