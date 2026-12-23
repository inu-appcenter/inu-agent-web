import React from "react";
import type { AgentUserProfile } from "../../utils/meApi";

interface AgentEmptyStateProps {
  agentProfile: AgentUserProfile | null;
  agentProfileLoaded: boolean;
  onOpenOnboarding: () => void;
  onLogin: () => Promise<void>;
  onOpenSettings: () => void;
  onSelectPrompt: (prompt: string) => void;
  isLoginBusy?: boolean;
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

export const AgentEmptyState: React.FC<AgentEmptyStateProps> = ({
  agentProfile,
  agentProfileLoaded,
  onOpenOnboarding,
  onLogin,
  onOpenSettings,
  onSelectPrompt,
  isLoginBusy = false,
}) => {
  // 1) 미로그인 상태
  if (!agentProfile) {
    return (
      <section
        aria-labelledby="agent-empty-title"
        className="flex flex-1 flex-col justify-center pb-8 pt-4"
      >
        <div className="w-full max-w-reading">
          <h2
            id="agent-empty-title"
            className="text-headline-md font-semibold tracking-tight text-on-surface [word-break:keep-all]"
          >
            에이전트
          </h2>
          <p className="mt-2 text-body-md text-on-surface-variant [word-break:keep-all]">
            로그인하면 학과 공지, 장학, 오늘 일정을 먼저 챙겨드려요.
          </p>

          <ul
            aria-label="제공 항목"
            className="mt-6 divide-y divide-outline-variant/60 rounded-2xl bg-surface-container-low px-4"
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

  // 2) 로그인 완료 + 선톡 미동의 상태
  if (!agentProfile.proactiveOptIn) {
    return (
      <section
        aria-labelledby="agent-empty-title"
        className="flex flex-1 flex-col justify-center pb-8 pt-4"
      >
        <div className="w-full max-w-reading">
          <h2
            id="agent-empty-title"
            className="text-headline-md font-semibold tracking-tight text-on-surface [word-break:keep-all]"
          >
            캠퍼스 비서를 연결해 보세요
          </h2>
          <p className="mt-2 text-body-md text-on-surface-variant [word-break:keep-all]">
            한 번만 연결해 두면 질문하기 전에 놓치기 쉬운 공지와 일정을 먼저 알려드려요.
          </p>

          <ul
            aria-label="연결 항목"
            className="mt-6 divide-y divide-outline-variant/60 rounded-2xl bg-surface-container-low px-4"
          >
            {CAPABILITY_ROWS.map((row) => (
              <li key={row.title} className="py-3.5">
                <p className="text-title-sm text-on-surface">{row.title}</p>
                <p className="mt-0.5 text-body-sm text-on-surface-variant">{row.description}</p>
              </li>
            ))}
          </ul>

          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              onClick={onOpenOnboarding}
              className="state-layer h-12 w-full rounded-full bg-primary px-6 text-label-lg text-on-primary transition-[transform,opacity] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] motion-reduce:transition-none medium:w-fit"
            >
              캠퍼스 비서 연결하기
            </button>
            <p className="text-body-sm text-on-surface-variant">
              학교 비밀번호와 학번 원문은 저장하지 않아요.
            </p>
          </div>
        </div>
      </section>
    );
  }

  // 3) 연결 완료 + 선톡 0건 상태
  const briefingLabel = agentProfile.briefingEnabled
    ? agentProfile.briefingTime || "08:00"
    : "꺼짐";
  const tags = agentProfile.interestTags ?? [];

  return (
    <section
      aria-labelledby="agent-empty-title"
      className="flex flex-1 flex-col justify-center pb-8 pt-4"
    >
      <div className="w-full max-w-reading">
        <h2
          id="agent-empty-title"
          className="text-headline-md font-semibold tracking-tight text-on-surface [word-break:keep-all]"
        >
          새 소식을 살피고 있어요
        </h2>
        <p className="mt-2 text-body-md text-on-surface-variant [word-break:keep-all]">
          학과 공지나 일정에 변동이 생기면 여기에 먼저 알려드려요.
        </p>

        <div className="mt-6 rounded-2xl bg-surface-container-low p-4">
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
                className="state-layer flex h-10 items-center rounded-full border border-outline-variant bg-surface-container-low px-4 text-label-lg text-on-surface transition-[transform,opacity] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] motion-reduce:transition-none"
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
