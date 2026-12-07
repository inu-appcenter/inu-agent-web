import React, { useState } from "react";
import { ArrowLeft, Check, ExternalLink, Monitor, Moon, Sun, X } from "lucide-react";
import type { ThemePreference } from "../../hooks/useThemePreference";
import type { ExtensionSessionState } from "../../hooks/useExtensionSession";
import { Dialog } from "../m3/Dialog";
import { IconButton } from "../m3/IconButton";
import { cn } from "../m3/cn";
import { EXTENSION_RELEASE_URL, maskStudentId, type PortalSessionControl } from "./TopAppBar";

interface SettingsDialogProps {
  open: boolean;
  onClose: () => void;
  theme: ThemePreference;
  onThemeChange: (t: ThemePreference) => void;
  /** 대화가 있는 방 수 */
  roomCount: number;
  onClearHistory: () => void;
  /** 포털 연동 제어 (PC 확장 또는 INTIP 앱) */
  portal?: PortalSessionControl;
  /** @deprecated portal 사용 권장 */
  extension?: ExtensionSessionState & {
    openAuthModal: () => Promise<unknown>;
    unlinkPortal: (alsoClear?: boolean) => Promise<unknown>;
  };
}

const THEMES: { value: ThemePreference; label: string; icon: React.ReactNode }[] = [
  { value: "system", label: "시스템", icon: <Monitor className="h-[18px] w-[18px]" /> },
  { value: "light", label: "라이트", icon: <Sun className="h-[18px] w-[18px]" /> },
  { value: "dark", label: "다크", icon: <Moon className="h-[18px] w-[18px]" /> },
];

function expiryLabel(expiresAt: number | null): string {
  if (!expiresAt) return "이번 세션 동안 유지돼요";
  const diff = expiresAt - Date.now();
  if (diff <= 0) return "세션이 만료됐어요";
  return `약 ${Math.max(1, Math.ceil(diff / 60_000))}분 뒤 자동으로 풀려요`;
}

type Confirm = null | "clear" | "unlink-clear";

export const SettingsDialog: React.FC<SettingsDialogProps> = ({
  open,
  onClose,
  theme,
  onThemeChange,
  roomCount,
  onClearHistory,
  portal,
  extension,
}) => {
  const [confirm, setConfirm] = useState<Confirm>(null);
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
          unlinkPortal: extension.unlinkPortal,
        }
      : undefined);

  return (
    <>
      <Dialog open={open} onClose={onClose} labelledBy="settings-title" fullscreenOnCompact>
        <div className="flex max-h-[inherit] flex-col max-medium:h-full">
          <div
            className="flex items-center gap-1 px-2 pb-2 pt-2 medium:px-6 medium:pt-6"
            style={{ paddingTop: "max(8px, var(--native-safe-area-inset-top, env(safe-area-inset-top, 0px)))" }}
          >
            <IconButton label="닫기" onClick={onClose} className="medium:hidden">
              <ArrowLeft className="h-6 w-6" />
            </IconButton>
            <h2 id="settings-title" className="flex-1 text-title-lg medium:text-headline-sm">
              설정
            </h2>
            <IconButton label="닫기" onClick={onClose} className="max-medium:hidden">
              <X className="h-6 w-6" />
            </IconButton>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 medium:px-6">
            <Section title="화면 테마">
              <div role="radiogroup" aria-label="화면 테마" className="flex h-12 overflow-hidden rounded-full border border-outline">
                {THEMES.map((t, i) => {
                  const selected = theme === t.value;
                  return (
                    <button
                      key={t.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => onThemeChange(t.value)}
                      className={cn(
                        "state-layer flex flex-1 items-center justify-center gap-2 text-label-lg",
                        i > 0 && "border-l border-outline",
                        selected ? "bg-secondary-container text-on-secondary-container" : "text-on-surface",
                      )}
                    >
                      {selected ? <Check className="h-[18px] w-[18px]" /> : t.icon}
                      {t.label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-body-sm text-on-surface-variant">
                ‘시스템’은 기기의 라이트·다크 설정을 따라가요.
              </p>
            </Section>

            {resolvedPortal && (
              <Section title="포털 연동">
                <PortalSection
                  portal={resolvedPortal}
                  onCloseDialog={onClose}
                  onAskUnlinkClear={() => setConfirm("unlink-clear")}
                />
              </Section>
            )}

            <Section title="대화 기록">
              <p className="text-body-md text-on-surface-variant">
                대화 기록은 서버가 아니라 이 기기의 브라우저에만 저장돼요. 지금 {roomCount}개가 있어요.
              </p>
              <button
                type="button"
                disabled={roomCount === 0}
                onClick={() => setConfirm("clear")}
                className="state-layer mt-3 h-10 rounded-full border border-outline px-4 text-label-lg text-error disabled:opacity-40"
              >
                모든 대화 삭제
              </button>
            </Section>

            <Section title="정보">
              <ul className="-mx-2 flex flex-col">
                <LinkRow href="https://home.inuappcenter.kr" label="만든 곳" value="인천대학교 앱센터" />
                <LinkRow href={EXTENSION_RELEASE_URL} label="PC 확장 프로그램" value="최신 버전 받기" />
              </ul>
            </Section>
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={confirm === "clear"}
        title="모든 대화를 삭제할까요?"
        body={`대화 ${roomCount}개가 이 기기에서 지워져요. 되돌릴 수 없어요.`}
        confirmLabel="삭제"
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          onClearHistory();
        }}
      />
      <ConfirmDialog
        open={confirm === "unlink-clear"}
        title="연동을 풀고 대화도 삭제할까요?"
        body="포털 연동이 해제되고, 이 기기에 저장된 대화가 모두 지워져요. 되돌릴 수 없어요."
        confirmLabel="해제하고 삭제"
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          void resolvedPortal?.unlinkPortal(true);
        }}
      />
    </>
  );
};

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="border-t border-outline-variant py-5 first:border-t-0 first:pt-2">
    <h3 className="mb-3 text-title-sm text-primary">{title}</h3>
    {children}
  </section>
);

const LinkRow: React.FC<{ href: string; label: string; value: string }> = ({ href, label, value }) => (
  <li>
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="state-layer flex min-h-12 items-center gap-3 rounded-shape-md px-2 text-body-md"
    >
      <span className="flex-1 text-on-surface">{label}</span>
      <span className="text-on-surface-variant">{value}</span>
      <ExternalLink className="h-4 w-4 text-on-surface-variant" />
    </a>
  </li>
);

const PortalSection: React.FC<{
  portal: PortalSessionControl;
  onCloseDialog: () => void;
  onAskUnlinkClear: () => void;
}> = ({ portal, onCloseDialog, onAskUnlinkClear }) => {
  if (portal.mode === "extension" && !portal.available) {
    return (
      <>
        <p className="text-body-md text-on-surface-variant">
          성적·이러닝·기숙사처럼 학생 계정이 필요한 일은 PC에서 INU 캠퍼스 확장 프로그램을 설치해야 할 수 있어요.
        </p>
        <a
          href={EXTENSION_RELEASE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="state-layer mt-3 inline-flex h-10 items-center rounded-full bg-primary px-6 text-label-lg text-on-primary"
        >
          확장 프로그램 받기
        </a>
      </>
    );
  }

  if (!portal.linked) {
    return (
      <>
        <p className="text-body-md text-on-surface-variant">
          {portal.mode === "app"
            ? "포털 계정을 연결하면 학적, 이러닝, 도서관 정보를 바로 확인할 수 있어요. 입력한 정보는 이 기기의 보안 영역에만 저장돼요."
            : "확장 프로그램이 설치되어 있어요. 포털에 로그인하면 학생 계정이 필요한 일을 맡길 수 있어요. 로그인은 확장 프로그램 창에서 하고, 비밀번호는 챗불이 에이전트에게 전달되지 않아요."}
        </p>
        <button
          type="button"
          disabled={portal.isBusy}
          onClick={() => {
            if (portal.mode === "app") {
              onCloseDialog();
            }
            void portal.openAuthModal();
          }}
          className="state-layer mt-3 h-10 rounded-full bg-primary px-6 text-label-lg text-on-primary disabled:opacity-60"
        >
          {portal.isBusy ? "확인 중…" : "포털 연동하기"}
        </button>
      </>
    );
  }

  return (
    <>
      <div className="flex items-center gap-3 rounded-shape-md bg-surface-container px-4 py-3">
        <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary" />
        <div className="min-w-0">
          <p className="text-body-lg text-on-surface">{maskStudentId(portal.studentId) || "학생 계정"} 연동됨</p>
          <p className="text-body-sm text-on-surface-variant">
            {portal.mode === "app" ? "이 기기의 보안 영역에 저장돼 있어요" : expiryLabel(portal.expiresAt)}
          </p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {portal.mode === "app" && (
          <button
            type="button"
            disabled={portal.isBusy}
            onClick={() => {
              onCloseDialog();
              void portal.openAuthModal();
            }}
            className="state-layer h-10 rounded-full border border-outline px-4 text-label-lg text-primary disabled:opacity-60"
          >
            다시 연동
          </button>
        )}
        <button
          type="button"
          disabled={portal.isBusy}
          onClick={() => void portal.unlinkPortal(false)}
          className="state-layer h-10 rounded-full border border-outline px-4 text-label-lg text-primary disabled:opacity-60"
        >
          연동 해제
        </button>
        <button
          type="button"
          disabled={portal.isBusy}
          onClick={onAskUnlinkClear}
          className="state-layer h-10 rounded-full px-4 text-label-lg text-error disabled:opacity-60"
        >
          연동 해제하고 대화 삭제
        </button>
      </div>
    </>
  );
};

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
}> = ({ open, title, body, confirmLabel, onCancel, onConfirm }) => (
  <Dialog open={open} onClose={onCancel} labelledBy="confirm-title" className="w-[min(400px,calc(100vw-48px))]">
    <div className="p-6">
      <h2 id="confirm-title" className="text-headline-sm text-on-surface">
        {title}
      </h2>
      <p className="mt-4 text-body-md text-on-surface-variant">{body}</p>
      <div className="mt-6 flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          autoFocus
          className="state-layer h-10 rounded-full px-4 text-label-lg text-primary"
        >
          취소
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="state-layer h-10 rounded-full px-4 text-label-lg text-error"
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  </Dialog>
);
