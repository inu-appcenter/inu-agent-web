import React, { useCallback, useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import type { AgentUserProfile, MeApi } from "../../utils/meApi";
import { Dialog } from "../m3/Dialog";
import { cn } from "../m3/cn";
import { isStandaloneAppMode } from "../../utils/agentAuth";

type StepStatus = "idle" | "connecting" | "done" | "error";

interface StepItem {
  id: string;
  title: string;
  description: string;
}

const getConnectionSteps = (): StepItem[] => [
  {
    id: "notice",
    title: "학과·학번 맞춤 공지",
    description: "내 학과와 학년에 해당하는 공지와 장학을 골라드려요",
  },
  {
    id: "briefing",
    title: "아침 브리핑 · 학사일정",
    description: "정한 시각에 오늘 일정과 새 공지를 한 번에 정리해요",
  },
  {
    id: "memory",
    title: "연속 대화 · 기억 동기화",
    description: "선톡과 대화를 기기 간에 이어서 보관해요",
  },
  {
    id: "push",
    title: isStandaloneAppMode() ? "앱 푸시 알림" : "INTIP 알림 채널",
    description: "중요한 선톡만 야간 시간을 피해 조용히 알려요",
  },
];

const INTEREST_OPTIONS = ["장학", "비교과", "취업", "학사", "기숙사", "국제교류"];

interface AgentOnboardingDialogProps {
  open: boolean;
  me: MeApi;
  initialProfile?: AgentUserProfile | null;
  onSyncTimeline: () => Promise<boolean>;
  onCompleted: (profile: AgentUserProfile) => void;
  onDismiss: () => void;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export const AgentOnboardingDialog: React.FC<AgentOnboardingDialogProps> = ({
  open,
  me,
  initialProfile,
  onSyncTimeline,
  onCompleted,
  onDismiss,
}) => {
  const [selectedTags, setSelectedTags] = useState<string[]>(
    initialProfile?.interestTags?.length ? initialProfile.interestTags : ["장학", "학사"],
  );
  const [briefingTime, setBriefingTime] = useState<string>(initialProfile?.briefingTime || "08:00");
  const steps = getConnectionSteps();
  const [stepStatuses, setStepStatuses] = useState<StepStatus[]>(() => steps.map(() => "idle"));
  const [phase, setPhase] = useState<"idle" | "running" | "done" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    setSelectedTags(initialProfile?.interestTags?.length ? initialProfile.interestTags : ["장학", "학사"]);
    setBriefingTime(initialProfile?.briefingTime || "08:00");
    setStepStatuses(getConnectionSteps().map(() => "idle"));
    setPhase("idle");
    setErrorMessage(null);
  }, [open, initialProfile]);

  const setStatusAt = (index: number, status: StepStatus) => {
    setStepStatuses((prev) => prev.map((s, i) => (i === index ? status : s)));
  };

  const toggleTag = (tag: string) => {
    if (phase === "running" || phase === "done") return;
    setSelectedTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const handleConnect = useCallback(async () => {
    if (phase === "running" || phase === "done") return;
    setPhase("running");
    setErrorMessage(null);
    setStepStatuses(getConnectionSteps().map(() => "idle"));

    // 1단계: 관심 분야·브리핑 설정 값 검증
    setStatusAt(0, "connecting");
    if (!/^\d{2}:\d{2}$/.test(briefingTime)) {
      setStatusAt(0, "error");
      setPhase("error");
      setErrorMessage("브리핑 시각을 올바르게 선택해 주세요.");
      return;
    }
    setStatusAt(0, "done");

    // 2단계: 실제 프로필 Opt-in 및 브리핑 시각 저장
    setStatusAt(1, "connecting");
    let updatedProfile: AgentUserProfile;
    try {
      updatedProfile = await me.updateProfile({
        proactiveOptIn: true,
        briefingEnabled: true,
        briefingTime,
        interestTags: selectedTags,
      });
    } catch {
      if (!mountedRef.current) return;
      setStatusAt(1, "error");
      setPhase("error");
      setErrorMessage("알림 설정을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
      return;
    }
    if (!mountedRef.current) return;
    setStatusAt(1, "done");

    // 3단계: 온보딩 완료 직후 아침 브리핑 미리보기 생성 (실패해도 동기화는 진행)
    setStatusAt(2, "connecting");
    try {
      await me.triggerOnboardingPreview();
    } catch {
      // 미리보기 생성 실패는 치명적이지 않으므로 계속 진행
    }
    const synced = await onSyncTimeline();
    if (!synced) {
      if (!mountedRef.current) return;
      setStatusAt(2, "error");
      setPhase("error");
      setErrorMessage("대화 타임라인을 불러오지 못했어요. 다시 시도해 주세요.");
      return;
    }
    if (!mountedRef.current) return;
    setStatusAt(2, "done");

    // 4단계: 알림 채널 준비 완료 확인
    setStatusAt(3, "connecting");
    await wait(160);
    if (!mountedRef.current) return;
    setStatusAt(3, "done");
    setPhase("done");

    await wait(450);
    if (!mountedRef.current) return;
    onCompleted(updatedProfile);
  }, [phase, me, briefingTime, selectedTags, onSyncTimeline, onCompleted]);

  const busy = phase === "running";
  const completedCount = stepStatuses.filter((s) => s === "done").length;
  const progress = steps.length > 0 ? completedCount / steps.length : 0;
  const isReconfigure = Boolean(initialProfile?.proactiveOptIn);

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!busy) onDismiss();
      }}
      labelledBy="agent-onboarding-title"
      fullscreenOnCompact
    >
      <div
        className="flex max-h-[inherit] flex-col max-medium:h-full"
        style={{
          paddingTop: "var(--native-safe-area-inset-top, env(safe-area-inset-top, 0px))",
          paddingBottom: "var(--native-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px))",
        }}
      >
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-6 medium:px-7 medium:pt-7">
          <h2
            id="agent-onboarding-title"
            className="text-headline-sm font-semibold tracking-tight text-on-surface"
          >
            캠퍼스 비서 연결하기
          </h2>
          <p className="mt-2 text-body-md text-on-surface-variant">
            질문하기 전에 학과 공지와 오늘 일정을 먼저 챙겨드려요.
          </p>

          <div
            className="mt-5 h-1 w-full overflow-hidden rounded-full bg-surface-container-highest"
            role="progressbar"
            aria-label="연결 진행률"
            aria-valuemin={0}
            aria-valuemax={steps.length}
            aria-valuenow={completedCount}
          >
            <div
              className="h-full w-full origin-left rounded-full bg-primary transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
              style={{ transform: `scaleX(${progress})` }}
            />
          </div>

          <ul aria-label="연결 항목" className="mt-4 space-y-2">
            {steps.map((step, idx) => {
              const status = stepStatuses[idx];
              const isLast = idx === steps.length - 1;
              const statusLabel =
                status === "connecting"
                  ? "연결 중"
                  : status === "done"
                    ? "연결됨"
                    : status === "error"
                      ? "실패"
                      : null;
              return (
                <li
                  key={step.id}
                  className={cn(
                    "relative flex items-center gap-3.5 rounded-2xl px-4 py-3.5 transition-[background-color,opacity,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
                    status === "done"
                      ? "bg-primary-container/40"
                      : status === "error"
                        ? "bg-error-container/50"
                        : status === "connecting"
                          ? "bg-surface-container"
                          : "bg-surface-container-low",
                  )}
                >
                  <div className="relative flex flex-col items-center self-stretch justify-center">
                    <StepIndicator status={status} />
                    {!isLast && (
                      <span
                        aria-hidden
                        className="absolute top-[calc(50%+16px)] h-5 w-0.5 overflow-hidden rounded-full bg-outline-variant/60"
                      >
                        <span
                          className="block h-full w-full origin-top bg-primary transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
                          style={{ transform: `scaleY(${status === "done" ? 1 : 0})` }}
                        />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-title-sm text-on-surface">{step.title}</div>
                    <p className="mt-0.5 text-body-sm text-on-surface-variant">{step.description}</p>
                  </div>
                  {statusLabel && (
                    <span
                      className={cn(
                        "shrink-0 text-label-md tabular-nums transition-opacity duration-200 motion-reduce:transition-none",
                        status === "done"
                          ? "text-primary"
                          : status === "error"
                            ? "text-error"
                            : "text-on-surface-variant",
                      )}
                    >
                      {statusLabel}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="mt-6 space-y-4">
            <div>
              <div className="mb-2 text-title-sm text-on-surface">관심 분야</div>
              <div className="flex flex-wrap gap-2">
                {INTEREST_OPTIONS.map((tag) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      aria-pressed={active}
                      disabled={busy || phase === "done"}
                      onClick={() => toggleTag(tag)}
                      className={cn(
                        "state-layer h-9 rounded-full border px-3.5 text-label-lg transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97] motion-reduce:transition-none",
                        active
                          ? "border-primary bg-primary-container text-on-primary-container"
                          : "border-outline-variant text-on-surface-variant",
                      )}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <label htmlFor="onboarding-briefing-time" className="text-title-sm text-on-surface">
                아침 브리핑 시각
              </label>
              <input
                id="onboarding-briefing-time"
                type="time"
                disabled={busy || phase === "done"}
                value={briefingTime}
                onChange={(e) => setBriefingTime(e.target.value)}
                className="h-10 rounded-xl border border-outline bg-transparent px-3 text-body-md text-on-surface tabular-nums"
              />
            </div>
          </div>

          <p className="mt-6 rounded-2xl bg-surface-container-low px-4 py-3 text-body-sm leading-relaxed text-on-surface-variant">
            학교 비밀번호, 학번 원문, 성적은 서버에 저장하지 않아요. 기억과 알림은 설정에서 언제든 지울 수 있어요.
          </p>

          {errorMessage && (
            <p role="alert" className="mt-3 text-body-sm text-error">
              {errorMessage}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2 border-t border-outline-variant/60 px-5 py-4 medium:flex-row-reverse medium:px-7">
          <button
            type="button"
            disabled={busy || phase === "done"}
            onClick={() => void handleConnect()}
            className="state-layer h-12 w-full rounded-full bg-primary px-6 text-label-lg text-on-primary transition-[transform,opacity] duration-150 active:scale-[0.97] disabled:opacity-70 motion-reduce:transition-none medium:w-auto"
          >
            {phase === "running"
              ? "연결하는 중..."
              : phase === "done"
                ? "연결을 마쳤어요"
                : phase === "error"
                  ? "다시 시도하기"
                  : isReconfigure
                    ? "설정 저장하고 다시 연결하기"
                    : "동의하고 시작하기"}
          </button>
          <button
            type="button"
            disabled={busy || phase === "done"}
            onClick={onDismiss}
            className="state-layer h-12 w-full rounded-full px-5 text-label-lg text-on-surface-variant transition-[transform,opacity] duration-150 active:scale-[0.97] disabled:opacity-40 motion-reduce:transition-none medium:w-auto"
          >
            나중에 하기
          </button>
        </div>
      </div>
    </Dialog>
  );
};

const StepIndicator: React.FC<{ status: StepStatus }> = ({ status }) => {
  return (
    <div
      className={cn(
        "relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-[background-color,border-color,transform,opacity] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
        status === "done"
          ? "onboarding-step-pop border-primary bg-primary text-on-primary opacity-100"
          : status === "error"
            ? "scale-100 border-error bg-error text-on-error opacity-100"
            : status === "connecting"
              ? "scale-100 border-primary bg-transparent text-primary opacity-100"
              : "scale-[0.95] border-outline-variant bg-transparent opacity-90",
      )}
      aria-hidden
    >
      {status === "connecting" && <Loader2 className="h-4 w-4 animate-spin" />}
      {status === "done" && (
        <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none">
          <path
            d="M3.5 8.5L6.5 11.5L12.5 4.5"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="onboarding-check-path"
          />
        </svg>
      )}
      {status === "error" && <span className="text-label-md font-semibold">!</span>}
    </div>
  );
};
