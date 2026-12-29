import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { AgentUserProfile, MeApi } from "../../utils/meApi";

interface AgentEmptyStateProps {
  agentProfile: AgentUserProfile | null;
  agentProfileLoaded: boolean;
  onOpenOnboarding: () => void;
  onLogin: () => Promise<void>;
  onOpenSettings: () => void;
  onSelectPrompt: (prompt: string) => void;
  isLoginBusy?: boolean;
  me?: MeApi;
  onSyncTimeline?: () => Promise<unknown>;
  onCompleted?: (profile: AgentUserProfile) => void;
}

const CAPABILITY_ROWS = [
  {
    title: "학과·학번 맞춤 공지",
    description: "내 학과와 학년에 해당하는 공지와 장학을 골라드려요",
  },
  {
    title: "아침 브리핑 · 학사일정",
    description: "정한 시각에 오늘 일정과 새 공지를 정리해요",
  },
  {
    title: "연속 대화 · 기억 동기화",
    description: "선톡과 대화를 기기 간에 이어서 보관해요",
  },
  {
    title: "알림 채널",
    description: "중요한 소식만 야간 시간을 피해 조용히 알려요",
  },
];

const QUICK_PROMPTS = ["오늘 학사 일정 알려줘", "최근 학과 공지 확인해줘"];

const INTEREST_OPTIONS = ["장학", "학사", "취업", "비교과", "기숙사", "동아리"];
const BRIEFING_TIMES = ["07:30", "08:00", "08:30", "09:00"];

const AWAKENING_STEPS = [
  { id: "consent", title: "맞춤 알림 설정 저장", detail: "선택한 관심 분야와 브리핑 시각을 기록해요" },
  { id: "interests", title: "공지·학사 기준 연결", detail: "학과와 관심 태그에 맞는 소식을 고를 준비를 해요" },
  { id: "preview", title: "첫 브리핑 카드 준비", detail: "바로 확인하실 수 있는 시작 브리핑을 만들어요" },
  { id: "sync", title: "타임라인 동기화", detail: "에이전트 화면을 최신 상태로 맞춘 뒤 열어드려요" },
] as const;

type SetupStage = "setup" | "activating" | "done";
type StepState = "pending" | "active" | "done" | "error";

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const AgentEmptyState: React.FC<AgentEmptyStateProps> = ({
  agentProfile,
  agentProfileLoaded,
  onOpenOnboarding,
  onLogin,
  onOpenSettings,
  onSelectPrompt,
  isLoginBusy = false,
  me,
  onSyncTimeline,
  onCompleted,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [stage, setStage] = useState<SetupStage>("setup");
  const [selectedTags, setSelectedTags] = useState<string[]>(() =>
    agentProfile?.interestTags?.length ? agentProfile.interestTags : ["장학", "학사"],
  );
  const [briefingTime, setBriefingTime] = useState<string>(agentProfile?.briefingTime || "08:00");
  const [snapshotOptIn, setSnapshotOptIn] = useState<boolean>(Boolean(agentProfile?.campusSnapshotOptIn));
  const [stepStates, setStepStates] = useState<StepState[]>(["pending", "pending", "pending", "pending"]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!agentProfile) return;
    if (agentProfile.interestTags?.length && stage === "setup") {
      setSelectedTags(agentProfile.interestTags);
    }
    if (agentProfile.briefingTime && stage === "setup") {
      setBriefingTime(agentProfile.briefingTime);
    }
    if (stage === "setup") {
      setSnapshotOptIn(Boolean(agentProfile.campusSnapshotOptIn));
    }
  }, [agentProfile, stage]);

  const toggleTag = useCallback((tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? (prev.length > 1 ? prev.filter((t) => t !== tag) : prev) : [...prev, tag],
    );
  }, []);

  const pause = (ms: number) =>
    prefersReducedMotion ? Promise.resolve() : new Promise((resolve) => setTimeout(resolve, ms));

  const runAwakening = useCallback(async () => {
    if (!me) {
      onOpenOnboarding();
      return;
    }
    setErrorMessage(null);
    setStage("activating");
    setStepStates(["active", "pending", "pending", "pending"]);

    try {
      // Step 1: 프로필 · 동의 설정 저장
      const updatedProfile = await me.updateProfile({
        proactiveOptIn: true,
        briefingEnabled: true,
        briefingTime,
        interestTags: selectedTags,
        campusSnapshotOptIn: snapshotOptIn,
      });
      await pause(280);
      setStepStates(["done", "active", "pending", "pending"]);

      // Step 2: 공지·학사 기준 준비 연출
      await pause(340);
      setStepStates(["done", "done", "active", "pending"]);

      // Step 3: 첫 브리핑 카드 생성
      await me.triggerOnboardingPreview().catch(() => null);
      await pause(320);
      setStepStates(["done", "done", "done", "active"]);

      // Step 4: 타임라인 동기화
      if (onSyncTimeline) {
        await onSyncTimeline().catch(() => null);
      }
      await pause(260);
      setStepStates(["done", "done", "done", "done"]);
      setStage("done");

      await pause(520);
      onCompleted?.(updatedProfile);
    } catch {
      setErrorMessage("설정을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
      setStepStates((prev) => prev.map((s) => (s === "active" ? "error" : s)));
      setStage("setup");
    }
  }, [briefingTime, me, onCompleted, onOpenOnboarding, onSyncTimeline, prefersReducedMotion, selectedTags, snapshotOptIn]);

  const doneCount = stepStates.filter((s) => s === "done").length;
  const progressRatio = doneCount / AWAKENING_STEPS.length;

  // 1) 미로그인 상태
  if (!agentProfile) {
    return (
      <section
        aria-labelledby="agent-empty-title"
        className="relative flex flex-1 flex-col justify-center overflow-hidden pb-8 pt-4"
      >
        <div className="agent-ambient-field" aria-hidden />
        <div className="relative z-10 w-full max-w-reading">
          <h2
            id="agent-empty-title"
            className="text-headline-md font-semibold tracking-tight text-on-surface [word-break:keep-all]"
          >
            먼저 챙겨주는 캠퍼스 비서
          </h2>
          <p className="mt-2 text-body-md text-on-surface-variant [word-break:keep-all]">
            로그인하면 학과 공지, 장학, 오늘 일정을 먼저 골라 알려드려요.
          </p>

          <ul
            aria-label="제공 항목"
            className="mt-6 divide-y divide-outline-variant/60 rounded-2xl bg-surface-container-low/90 px-4"
          >
            {CAPABILITY_ROWS.map((row) => (
              <li key={row.title} className="py-3.5">
                <p className="text-title-sm text-on-surface">{row.title}</p>
                <p className="mt-0.5 text-body-sm text-on-surface-variant">{row.description}</p>
              </li>
            ))}
          </ul>

          <div className="mt-6 flex flex-col gap-2 medium:flex-row medium:items-center">
            <button
              type="button"
              disabled={isLoginBusy}
              onClick={() => void onLogin()}
              className="state-layer h-12 w-full rounded-full bg-primary px-6 text-label-lg text-on-primary transition-[transform,opacity] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] disabled:opacity-60 motion-reduce:transition-none medium:w-auto"
            >
              {isLoginBusy ? "로그인 확인 중..." : "로그인하고 시작하기"}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="state-layer h-12 w-full rounded-full px-5 text-label-lg text-on-surface-variant transition-[transform,opacity] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] motion-reduce:transition-none medium:w-auto"
            >
              설정 열기
            </button>
          </div>
          {!agentProfileLoaded && (
            <p className="mt-3 text-body-sm text-on-surface-variant">
              로그인 상태가 없으면 포털 로그인 후 다시 열어도 돼요.
            </p>
          )}
        </div>
      </section>
    );
  }

  // 2) 로그인 완료 + 선톡 미동의 상태: 캔버스 내 3단계 몰입형 설정 · 각성 시퀀스
  if (!agentProfile.proactiveOptIn) {
    return (
      <section
        aria-labelledby="agent-empty-title"
        className="relative flex w-full flex-1 flex-col justify-center overflow-hidden pb-8 pt-4"
      >
        <div className="agent-ambient-field" aria-hidden />
        <div className="relative z-10 w-full max-w-reading">
          <AnimatePresence mode="wait">
            {stage === "setup" ? (
              <motion.div
                key="stage-setup"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -12 }}
                transition={{ duration: 0.34, ease: EASE_OUT }}
              >
                <motion.h2
                  id="agent-empty-title"
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.36, delay: 0.04, ease: EASE_OUT }}
                  className="text-headline-md font-semibold tracking-tight text-on-surface [word-break:keep-all]"
                >
                  먼저 챙겨주는 캠퍼스 비서
                </motion.h2>
                <motion.p
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.36, delay: 0.1, ease: EASE_OUT }}
                  className="mt-2 text-body-md text-on-surface-variant [word-break:keep-all]"
                >
                  관심 분야와 아침 브리핑 시각만 고르면 이 화면에서 바로 준비를 시작해요.
                </motion.p>

                <motion.div
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.36, delay: 0.16, ease: EASE_OUT }}
                  className="mt-6 rounded-2xl bg-surface-container-low/95 p-4"
                >
                  <p className="text-label-lg text-on-surface">관심 분야</p>
                  <div className="mt-2.5 flex flex-wrap gap-2" role="group" aria-label="관심 분야 선택">
                    {INTEREST_OPTIONS.map((tag) => {
                      const active = selectedTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleTag(tag)}
                          className={`state-layer h-10 rounded-full px-4 text-label-lg transition-[transform,background-color,color,border-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.96] motion-reduce:transition-none ${
                            active
                              ? "border border-primary bg-primary text-on-primary"
                              : "border border-outline-variant bg-surface text-on-surface"
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-5 border-t border-outline-variant/60 pt-4">
                    <p className="text-label-lg text-on-surface">아침 브리핑 시각</p>
                    <div className="mt-2.5 grid grid-cols-4 gap-2" role="group" aria-label="브리핑 시각 선택">
                      {BRIEFING_TIMES.map((t) => {
                        const active = briefingTime === t;
                        return (
                          <button
                            key={t}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setBriefingTime(t)}
                            className={`state-layer h-10 rounded-xl text-label-lg tabular-nums transition-[transform,background-color,color,border-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.96] motion-reduce:transition-none ${
                              active
                                ? "border border-primary bg-primary-container text-on-primary-container"
                                : "border border-outline-variant bg-surface text-on-surface"
                            }`}
                          >
                            {t}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-5 border-t border-outline-variant/60 pt-4">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={snapshotOptIn}
                      onClick={() => setSnapshotOptIn((v) => !v)}
                      className="flex w-full items-center justify-between gap-3 text-left"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-label-lg text-on-surface">시간표·과제·도서 반납일 함께 챙기기</p>
                        <p className="mt-0.5 text-body-sm text-on-surface-variant">
                          비밀번호·성적 없이 요약 일정만 기기에서 동기화해요.
                        </p>
                      </div>
                      <span
                        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                          snapshotOptIn ? "bg-primary" : "border border-outline bg-surface-container-highest"
                        }`}
                      >
                        <span
                          className={`mt-[3px] block h-5 w-5 rounded-full transition-transform ${
                            snapshotOptIn ? "translate-x-6 bg-on-primary" : "translate-x-[3px] bg-outline"
                          }`}
                        />
                      </span>
                    </button>
                  </div>
                </motion.div>

                {errorMessage && (
                  <p role="alert" className="mt-3 text-body-sm text-error">
                    {errorMessage}
                  </p>
                )}

                <motion.div
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.36, delay: 0.22, ease: EASE_OUT }}
                  className="mt-6 flex flex-col gap-3"
                >
                  <button
                    type="button"
                    onClick={() => void runAwakening()}
                    className="state-layer h-12 w-full rounded-full bg-primary px-6 text-label-lg text-on-primary transition-[transform,opacity] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] motion-reduce:transition-none"
                  >
                    내 캠퍼스 비서 깨우기
                  </button>
                  <p className="text-center text-body-sm text-on-surface-variant">
                    학교 비밀번호와 학번 원문은 서버에 저장하지 않아요.
                  </p>
                </motion.div>
              </motion.div>
            ) : (
              <motion.div
                key="stage-activating"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -12 }}
                transition={{ duration: 0.32, ease: EASE_OUT }}
                aria-live="polite"
              >
                <h2 id="agent-empty-title" className="text-headline-md font-semibold tracking-tight text-on-surface">
                  {stage === "done" ? "준비가 끝났어요" : "캠퍼스 비서를 준비하고 있어요"}
                </h2>
                <p className="mt-1.5 text-body-md text-on-surface-variant tabular-nums">
                  {stage === "done"
                    ? `매일 ${briefingTime}에 ${selectedTags.join(", ")} 소식을 먼저 알려드릴게요.`
                    : `선택한 기준(${selectedTags.join(", ")})을 연결하는 중이에요.`}
                </p>

                <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-surface-container-highest">
                  <motion.div
                    className="h-full origin-left rounded-full bg-primary"
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: progressRatio }}
                    transition={{ duration: 0.32, ease: EASE_OUT }}
                  />
                </div>

                <ol className="mt-6 space-y-0 rounded-2xl bg-surface-container-low/95 p-4">
                  {AWAKENING_STEPS.map((step, idx) => {
                    const state = stepStates[idx];
                    const isLast = idx === AWAKENING_STEPS.length - 1;
                    return (
                      <li key={step.id} className="relative flex gap-3.5 pb-5 last:pb-0">
                        {!isLast && (
                          <div className="absolute bottom-0 left-[11px] top-6 w-[2px] overflow-hidden bg-outline-variant/50">
                            <motion.div
                              className="h-full w-full origin-top bg-primary"
                              initial={{ scaleY: 0 }}
                              animate={{ scaleY: state === "done" ? 1 : 0 }}
                              transition={{ duration: 0.28, ease: EASE_OUT }}
                            />
                          </div>
                        )}
                        <div
                          className={`relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors duration-200 ${
                            state === "done"
                              ? "onboarding-step-pop border-primary bg-primary text-on-primary"
                              : state === "active"
                                ? "border-primary bg-primary-container"
                                : state === "error"
                                  ? "border-error bg-error-container text-on-error-container"
                                  : "border-outline-variant bg-surface"
                          }`}
                          aria-hidden
                        >
                          {state === "done" ? (
                            <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none">
                              <path
                                d="M3.5 8.5L6.5 11.5L12.5 5"
                                stroke="currentColor"
                                strokeWidth="2.1"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                className="onboarding-check-path"
                              />
                            </svg>
                          ) : state === "active" ? (
                            <span className="h-2 w-2 rounded-full bg-primary" />
                          ) : null}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-title-sm transition-colors duration-200 ${
                              state === "pending" ? "text-on-surface-variant" : "text-on-surface"
                            }`}
                          >
                            {step.title}
                          </p>
                          <p className="mt-0.5 text-body-sm text-on-surface-variant">{step.detail}</p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>
    );
  }

  // 3) 연결 완료 + 선톡 0건 상태
  const briefingLabel = agentProfile.briefingEnabled ? agentProfile.briefingTime || "08:00" : "꺼짐";
  const tags = agentProfile.interestTags ?? [];

  return (
    <section
      aria-labelledby="agent-empty-title"
      className="relative flex flex-1 flex-col justify-center overflow-hidden pb-8 pt-4"
    >
      <div className="agent-ambient-field" aria-hidden />
      <div className="relative z-10 w-full max-w-reading">
        <h2
          id="agent-empty-title"
          className="text-headline-md font-semibold tracking-tight text-on-surface [word-break:keep-all]"
        >
          새 소식을 살피고 있어요
        </h2>
        <p className="mt-2 text-body-md text-on-surface-variant [word-break:keep-all]">
          학과 공지나 일정에 변동이 생기면 여기에 먼저 알려드려요.
        </p>

        <div className="mt-6 rounded-2xl bg-surface-container-low/95 p-4">
          <div className="flex items-center justify-between gap-4 py-1.5">
            <span className="text-body-sm text-on-surface-variant">아침 브리핑</span>
            <span className="text-title-sm text-on-surface tabular-nums">{briefingLabel}</span>
          </div>
          <div className="mt-2 border-t border-outline-variant/60 pt-3">
            <span className="text-body-sm text-on-surface-variant">관심 분야</span>
            {tags.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-surface-container px-3 py-1 text-label-md text-on-surface"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-1 text-body-sm text-on-surface">설정된 항목 없음</p>
            )}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpenSettings}
            className="state-layer h-10 rounded-full border border-outline-variant px-4 text-label-lg text-on-surface transition-[transform,opacity] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] motion-reduce:transition-none"
          >
            설정 바꾸기
          </button>
          <button
            type="button"
            onClick={onOpenOnboarding}
            className="state-layer h-10 rounded-full px-4 text-label-lg text-on-surface-variant transition-[transform,opacity] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] motion-reduce:transition-none"
          >
            연결 다시 설정
          </button>
        </div>

        <div className="mt-6">
          <p className="mb-2 text-body-sm text-on-surface-variant">바로 물어보기</p>
          <div className="flex flex-wrap gap-2">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => onSelectPrompt(prompt)}
                className="state-layer flex h-10 items-center rounded-full border border-outline-variant bg-surface-container-low/95 px-4 text-label-lg text-on-surface transition-[transform,opacity] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] motion-reduce:transition-none"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
