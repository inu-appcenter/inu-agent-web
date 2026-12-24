import React, { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Check, ExternalLink, Monitor, Moon, RefreshCw, Sun, X } from "lucide-react";
import type { ThemePreference } from "../../hooks/useThemePreference";
import type { ExtensionSessionState } from "../../hooks/useExtensionSession";
import { Dialog } from "../m3/Dialog";
import { IconButton } from "../m3/IconButton";
import { cn } from "../m3/cn";
import { EXTENSION_RELEASE_URL, maskStudentId, type PortalSessionControl } from "./TopAppBar";
import {
  getSourcePreference,
  setSourcePreference,
  type IntipAccount,
  type SourcePreference,
} from "../../utils/integrations";
import type { AgentJob, JobsApi } from "../../utils/jobs";
import type { AgentUserProfile, MeApi } from "../../utils/meApi";
import { isStandaloneAppMode } from "../../utils/agentAuth";
import { JobsSection } from "./JobsSection";
import { PersonalizationSection } from "./PersonalizationSection";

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
  /** 인팁 계정 토큰이 살아 있는지 서버에 묻는다 */
  checkIntipAccount?: () => Promise<IntipAccount>;
  /** 인팁 다시 로그인: 새 토큰을 받았으면 "done", 이 화면에서 할 수 없으면 "unsupported" */
  onIntipRelogin?: () => Promise<"done" | "unsupported" | "cancelled">;
  /** 학생 계정이 필요한 일을 실행할 기기 */
  runner?: "app" | "extension" | "none";
  /** 설정 > 작업 탭: 에이전트 예약 작업 API */
  jobs?: JobsApi;
  /** 설정 > 개인화 탭: 에이전트 프로필·기억 API */
  me?: MeApi;
  /** 설정 > 개인화에서 프로필이 변경·삭제될 때 상위 상태 동기화 */
  onProfileChange?: (profile: AgentUserProfile | null) => void;
  /** 에이전트 계정 전체 삭제 후 로컬 상태 정리 콜백 */
  onAccountDeleted?: () => void;
  /** 단독 앱 모드에서 '연결 끊기(로그아웃)' 확정 시 호출 */
  onStandaloneLogout?: () => void;
}

type SettingsTab = "general" | "integrations" | "jobs" | "personalization";
const TABS: { id: SettingsTab; label: string }[] = [
  { id: "general", label: "일반" },
  { id: "integrations", label: "연동" },
  { id: "personalization", label: "개인화" },
  { id: "jobs", label: "작업" },
];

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

type Confirm = null | "clear" | "unlink-clear" | "standalone-logout";

export const SettingsDialog: React.FC<SettingsDialogProps> = ({
  open,
  onClose,
  theme,
  onThemeChange,
  roomCount,
  onClearHistory,
  portal,
  extension,
  checkIntipAccount,
  onIntipRelogin,
  runner = "none",
  jobs,
  me,
  onProfileChange,
  onAccountDeleted,
  onStandaloneLogout,
}) => {
  const standaloneMode = isStandaloneAppMode();
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [deleting, setDeleting] = useState<AgentJob | null>(null);
  const [jobsReload, setJobsReload] = useState(0);
  const [tab, setTab] = useState<SettingsTab>("general");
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

          <div role="tablist" aria-label="설정 분류" className="flex border-b border-outline-variant px-2 medium:px-4">
            {TABS.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  id={`settings-tab-${t.id}`}
                  aria-selected={active}
                  aria-controls={`settings-panel-${t.id}`}
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "state-layer relative h-12 min-w-[88px] px-4 text-title-sm transition-colors",
                    active ? "text-primary" : "text-on-surface-variant",
                  )}
                >
                  {t.label}
                  {active && (
                    <span aria-hidden className="absolute inset-x-3 bottom-0 h-[3px] rounded-t-full bg-primary" />
                  )}
                </button>
              );
            })}
          </div>

          {tab === "personalization" ? (
            <div
              role="tabpanel"
              id="settings-panel-personalization"
              aria-labelledby="settings-tab-personalization"
              className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 medium:px-6"
            >
              <Section title="개인화 및 기억">
                <PersonalizationSection
                  open={open && tab === "personalization"}
                  api={me}
                  onAskRelogin={onIntipRelogin}
                  onProfileChange={onProfileChange}
                  onAccountDeleted={onAccountDeleted}
                />
              </Section>
            </div>
          ) : tab === "jobs" ? (
            <div
              role="tabpanel"
              id="settings-panel-jobs"
              aria-labelledby="settings-tab-jobs"
              className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 medium:px-6"
            >
              <Section title="예약 작업">
                <JobsSection open={open} api={jobs} onAskDelete={setDeleting} reloadKey={jobsReload} />
              </Section>
            </div>
          ) : tab === "integrations" ? (
            <div
              role="tabpanel"
              id="settings-panel-integrations"
              aria-labelledby="settings-tab-integrations"
              className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 medium:px-6"
            >
              {standaloneMode && resolvedPortal ? (
                <Section title="내 인천대 계정">
                  <StandalonePortalSection
                    portal={resolvedPortal}
                    onCloseDialog={onClose}
                    onAskLogout={() => setConfirm("standalone-logout")}
                  />
                </Section>
              ) : (
                <>
                  <Section title="인팁 계정">
                    <IntipAccountSection open={open} check={checkIntipAccount} onRelogin={onIntipRelogin} />
                  </Section>

                  <Section title="학교 포털">
                    {resolvedPortal ? (
                      <PortalSection
                        portal={resolvedPortal}
                        onCloseDialog={onClose}
                        onAskUnlinkClear={() => setConfirm("unlink-clear")}
                      />
                    ) : (
                      <p className="text-body-md text-on-surface-variant">
                        학교 포털 연동은 INTIP 앱이나 PC Chrome 확장 프로그램에서 할 수 있어요. 비밀번호는 그 기기에만 저장되고 챗불이 에이전트에게 전달되지 않아요.
                      </p>
                    )}
                  </Section>

                  <Section title="실행 기기">
                    <RunnerSection runner={runner} />
                  </Section>

                  <Section title="시간표·성적 출처">
                    <SourcePreferenceSection />
                  </Section>
                </>
              )}
            </div>
          ) : (
          <div
            role="tabpanel"
            id="settings-panel-general"
            aria-labelledby="settings-tab-general"
            className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 medium:px-6"
          >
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
          )}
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
        open={deleting !== null}
        title="이 작업을 삭제할까요?"
        body={`'${deleting?.goal || deleting?.title || ""}' 작업이 지워지고 더 이상 알림이 오지 않아요. 인팁 루틴 목록에서도 사라져요.`}
        confirmLabel="삭제"
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          const job = deleting;
          setDeleting(null);
          if (job && jobs) {
            void jobs.remove(job.id).finally(() => setJobsReload((n) => n + 1));
          }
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
      <ConfirmDialog
        open={confirm === "standalone-logout"}
        title="연결을 끊고 로그아웃할까요?"
        body="이 기기에 저장된 포털 연결 정보가 지워지고 로그인 화면으로 돌아가요."
        confirmLabel="연결 끊기"
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          onClose();
          if (onStandaloneLogout) {
            onStandaloneLogout();
          } else {
            void resolvedPortal?.unlinkPortal(false);
          }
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

const STATUS_TEXT: Record<IntipAccount["status"], { title: string; body: string }> = {
  linked: { title: "연결됨", body: "시간표·성적처럼 인팁에 저장된 내 기록을 바로 볼 수 있어요." },
  expired: {
    title: "로그인이 만료됐어요",
    body: "인팁 기록 대신 학교 포털 기록으로 확인해요. 다시 로그인하면 더 빨리 답할 수 있어요.",
  },
  none: {
    title: "로그인하지 않았어요",
    body: "인팁에 로그인하면 인팁 앱에 저장된 시간표·성적을 바로 볼 수 있어요.",
  },
  unknown: { title: "상태를 확인하지 못했어요", body: "잠시 뒤 다시 확인해 주세요." },
};

const IntipAccountSection: React.FC<{
  open: boolean;
  check?: () => Promise<IntipAccount>;
  onRelogin?: () => Promise<"done" | "unsupported" | "cancelled">;
}> = ({ open, check, onRelogin }) => {
  const [account, setAccount] = useState<IntipAccount | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const refresh = useCallback(async () => {
    if (!check) return;
    setBusy(true);
    try {
      setAccount(await check());
    } finally {
      setBusy(false);
    }
  }, [check]);

  useEffect(() => {
    if (open) {
      setNote("");
      void refresh();
    }
  }, [open, refresh]);

  if (!check) {
    return <p className="text-body-md text-on-surface-variant">이 화면에서는 인팁 계정 상태를 확인할 수 없어요.</p>;
  }

  const text = account ? STATUS_TEXT[account.status] : null;
  const name = account?.status === "linked" ? account.displayName || maskStudentId(account.studentId || "") : "";

  return (
    <>
      <div className="flex items-center gap-3 rounded-shape-md bg-surface-container px-4 py-3" aria-live="polite">
        <span
          aria-hidden
          className={cn(
            "h-2.5 w-2.5 shrink-0 rounded-full",
            account?.status === "linked" ? "bg-primary" : account?.status === "expired" ? "bg-error" : "bg-outline",
          )}
        />
        <div className="min-w-0 flex-1">
          <p className="text-body-lg text-on-surface">
            {!text ? "확인 중…" : name ? `${name} · ${text.title}` : text.title}
          </p>
          {account?.status === "linked" && account.studentId && account.displayName && (
            <p className="text-body-sm text-on-surface-variant">{account.studentId}</p>
          )}
          {text && <p className="text-body-sm text-on-surface-variant">{text.body}</p>}
        </div>
        <IconButton label="다시 확인" onClick={() => void refresh()} disabled={busy}>
          <RefreshCw className={cn("h-5 w-5", busy && "animate-spin")} />
        </IconButton>
      </div>
      {account && (account.status === "expired" || account.status === "none") && onRelogin && (
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setNote("");
            try {
              const r = await onRelogin();
              if (r === "unsupported") setNote("INTIP 앱이나 인팁 웹에서 다시 로그인한 뒤 이 화면을 다시 열어 주세요.");
              if (r === "cancelled") setNote("로그인을 마치지 않았어요.");
            } finally {
              setBusy(false);
            }
            void refresh();
          }}
          className="state-layer mt-3 h-10 rounded-full bg-primary px-6 text-label-lg text-on-primary disabled:opacity-60"
        >
          {account.status === "expired" ? "다시 로그인" : "인팁 로그인"}
        </button>
      )}
      {note && <p className="mt-2 text-body-sm text-on-surface-variant">{note}</p>}
    </>
  );
};

const RunnerSection: React.FC<{ runner: "app" | "extension" | "none" }> = ({ runner }) => {
  if (runner === "app") {
    return (
      <p className="text-body-md text-on-surface-variant">
        INTIP 앱에서 실행 중이에요. 성적·이러닝·기숙사처럼 학생 계정이 필요한 일은 이 휴대폰 안에서 처리해요.
      </p>
    );
  }
  if (runner === "extension") {
    return (
      <p className="text-body-md text-on-surface-variant">
        PC 확장 프로그램이 설치돼 있어요. 학생 계정이 필요한 일은 이 PC의 브라우저 안에서 처리해요.
      </p>
    );
  }
  return (
    <p className="text-body-md text-on-surface-variant">
      연결된 기기가 없어요. 학생 계정이 필요한 일은 INTIP 앱이나 PC Chrome 확장 프로그램에서 할 수 있어요.
    </p>
  );
};

const SourcePreferenceSection: React.FC = () => {
  const [pref, setPref] = useState<SourcePreference>(() => getSourcePreference());
  const portalOnly = pref === "portal";
  const toggle = () => {
    const next: SourcePreference = portalOnly ? "auto" : "portal";
    setSourcePreference(next);
    setPref(next);
  };
  return (
    <>
      <p className="text-body-md text-on-surface-variant">
        평소에는 인팁 앱에 저장된 기록으로 먼저 빠르게 답하고, 원하면 학교 포털 기록을 확인해요.
      </p>
      <div className="mt-3 flex items-center gap-4 rounded-shape-md px-1 py-2">
        <label htmlFor="source-pref-switch" className="flex-1 cursor-pointer">
          <span className="block text-body-lg text-on-surface">항상 학교 포털 기록으로 확인</span>
          <span className="block text-body-sm text-on-surface-variant">
            조금 느리지만 수강 정정까지 반영된 학교 기록을 봐요.
          </span>
        </label>
        <button
          id="source-pref-switch"
          type="button"
          role="switch"
          aria-checked={portalOnly}
          onClick={toggle}
          className={cn(
            "relative h-8 w-[52px] shrink-0 rounded-full border-2 transition-colors",
            portalOnly ? "border-primary bg-primary" : "border-outline bg-surface-container-highest",
          )}
        >
          <span
            aria-hidden
            className={cn(
              "absolute top-1/2 -translate-y-1/2 rounded-full transition-all",
              portalOnly ? "left-[22px] h-6 w-6 bg-on-primary" : "left-[4px] h-4 w-4 bg-outline",
            )}
          />
        </button>
      </div>
    </>
  );
};

const StandalonePortalSection: React.FC<{
  portal: PortalSessionControl;
  onCloseDialog: () => void;
  onAskLogout: () => void;
}> = ({ portal, onCloseDialog, onAskLogout }) => {
  const masked = maskStudentId(portal.studentId);
  return (
    <>
      <div className="flex items-center gap-3 rounded-shape-md bg-surface-container px-4 py-3">
        <span
          aria-hidden
          className={cn(
            "h-2.5 w-2.5 shrink-0 rounded-full",
            portal.linked ? "bg-primary" : "bg-outline",
          )}
        />
        <div className="min-w-0 flex-1">
          <p className="text-body-lg text-on-surface">
            {portal.linked
              ? `${masked || "학생 계정"} · 연결됨`
              : "연결되지 않음"}
          </p>
          <p className="mt-0.5 text-body-sm text-on-surface-variant">
            성적·시간표·이러닝은 서버가 아니라 이 휴대폰에서 직접 확인해요. 비밀번호는 이 기기 밖으로 나가지 않아요.
          </p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={portal.isBusy}
          onClick={() => {
            onCloseDialog();
            void portal.openAuthModal();
          }}
          className="state-layer h-10 rounded-full border border-outline px-4 text-label-lg text-primary disabled:opacity-60"
        >
          다시 로그인
        </button>
        <button
          type="button"
          disabled={portal.isBusy}
          onClick={onAskLogout}
          className="state-layer h-10 rounded-full px-4 text-label-lg text-error disabled:opacity-60"
        >
          연결 끊기
        </button>
      </div>
    </>
  );
};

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
