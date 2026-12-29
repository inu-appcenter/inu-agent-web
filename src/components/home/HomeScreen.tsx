import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, ChevronRight } from "lucide-react";
import { IconButton } from "../m3/IconButton";
import { cn } from "../m3/cn";
import type { AgentUserProfile } from "../../utils/meApi";
import {
  CAPABILITIES,
  CATEGORIES,
  LEGACY_GUIDE_CATEGORY_MAP,
  REQUIREMENT_LABEL,
  suggestedPrompts,
  type CategoryId,
} from "./capabilities";

interface HomeScreenProps {
  onSelect: (prompt: string) => void;
  /** 앱 웹뷰·PC 확장·iframe 호스트처럼 학생 계정 작업을 실행할 경로가 있는가 */
  accountAvailable: boolean;
  /** 로그인 상태이지만 맞춤 선톡을 아직 켜지 않은 사용자에게 온보딩 카드 노출 */
  showProactiveCta?: boolean;
  onOpenOnboarding?: () => void;
  /** 메인 랜딩 에이전트 진입 카드 */
  onOpenAgent?: () => void;
  agentProfile?: AgentUserProfile | null;
  unreadProactiveCount?: number;
}

const GUIDE_PARAM = "guide";

function resolveInitialCategory(route: string): CategoryId {
  if (CATEGORIES.some((c) => c.id === route)) return route as CategoryId;
  if (route in LEGACY_GUIDE_CATEGORY_MAP) return LEGACY_GUIDE_CATEGORY_MAP[route];
  return "proactive";
}

/** 안내 화면 위치를 URL(?guide=1)에 둔다. 뒤로가기와 새로고침이 그대로 동작한다. */
function useGuideRoute() {
  const read = () => new URLSearchParams(window.location.search).get(GUIDE_PARAM);
  const [route, setRoute] = useState<string | null>(read);

  useEffect(() => {
    const sync = () => setRoute(read());
    window.addEventListener("popstate", sync);
    window.addEventListener("inu:guidechange", sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("inu:guidechange", sync);
    };
  }, []);

  const urlFor = (next: string | null) => {
    const url = new URL(window.location.href);
    if (next === null) url.searchParams.delete(GUIDE_PARAM);
    else url.searchParams.set(GUIDE_PARAM, next);
    return url;
  };

  const go = useCallback((next: string) => {
    const base = window.history.state && typeof window.history.state === "object" ? window.history.state : {};
    window.history.pushState({ ...base, guidePushed: true }, "", urlFor(next));
    window.dispatchEvent(new Event("inu:guidechange"));
    setRoute(next);
  }, []);

  /** 화면 안의 "뒤로": 이 화면이 쌓은 칸이면 history를 되돌리고, 링크로 바로 들어왔으면 홈으로 바꾼다 */
  const back = useCallback((parent: string | null) => {
    if ((window.history.state as { guidePushed?: boolean } | null)?.guidePushed) {
      window.history.back();
      return;
    }
    const base = window.history.state && typeof window.history.state === "object" ? window.history.state : {};
    const nextState = { ...base } as Record<string, unknown>;
    delete nextState.guidePushed;
    window.history.replaceState(nextState, "", urlFor(parent));
    window.dispatchEvent(new Event("inu:guidechange"));
    setRoute(parent);
  }, []);

  return { route, go, back };
}

/** 빈 대화일 때 보이는 홈. 간결한 인사와 빠른 질문, 한 화면 기능 안내로 이어진다. */
export const HomeScreen: React.FC<HomeScreenProps> = ({
  onSelect,
  accountAvailable,
  showProactiveCta = false,
  onOpenOnboarding,
  onOpenAgent,
  agentProfile = null,
  unreadProactiveCount = 0,
}) => {
  const { route, go, back } = useGuideRoute();
  const rootRef = useRef<HTMLDivElement>(null);

  // 안내 화면에 들어오면 맨 위에서 시작한다
  useLayoutEffect(() => {
    const scroller = rootRef.current?.closest<HTMLElement>("[data-scroll-root]");
    if (scroller) scroller.scrollTop = 0;
  }, [route]);

  return (
    <div ref={rootRef} className="flex w-full flex-1 flex-col">
      {route === null ? (
        <Welcome
          onSelect={onSelect}
          accountAvailable={accountAvailable}
          onOpenGuide={() => go("1")}
          showProactiveCta={showProactiveCta}
          onOpenOnboarding={onOpenOnboarding}
          onOpenAgent={onOpenAgent}
          agentProfile={agentProfile}
          unreadProactiveCount={unreadProactiveCount}
        />
      ) : (
        <CapabilityGuide
          initialCategory={resolveInitialCategory(route)}
          onBack={() => back(null)}
          onSelect={onSelect}
          accountAvailable={accountAvailable}
        />
      )}
    </div>
  );
};

const Welcome: React.FC<{
  onSelect: (p: string) => void;
  accountAvailable: boolean;
  onOpenGuide: () => void;
  showProactiveCta?: boolean;
  onOpenOnboarding?: () => void;
  onOpenAgent?: () => void;
  agentProfile?: AgentUserProfile | null;
  unreadProactiveCount?: number;
}> = ({
  onSelect,
  accountAvailable,
  onOpenGuide,
  showProactiveCta,
  onOpenOnboarding,
  onOpenAgent,
  agentProfile,
  unreadProactiveCount = 0,
}) => {
  const prompts = useMemo(() => suggestedPrompts(new Date(), accountAvailable), [accountAvailable]);
  const isAgentActive = Boolean(agentProfile?.proactiveOptIn);
  const briefingTime = agentProfile?.briefingTime || "08:00";

  return (
    <section
      aria-labelledby="home-greeting"
      className="flex flex-1 flex-col justify-end pb-4 expanded:justify-center expanded:pb-[12vh]"
    >
      <h2
        id="home-greeting"
        className="text-headline-md text-on-surface [text-wrap:balance] [word-break:keep-all] expanded:text-display-sm"
      >
        안녕하세요,{" "}
        <span className="whitespace-nowrap">
          <span className="text-primary">챗불이</span>예요.
        </span>
        <span className="block text-on-surface-variant">캠퍼스에서 뭐가 궁금하세요?</span>
      </h2>

      {onOpenAgent ? (
        <button
          type="button"
          onClick={onOpenAgent}
          className="state-layer mt-6 flex w-full items-center justify-between gap-4 rounded-2xl border border-primary/20 bg-surface-container-low px-4 py-3.5 text-left transition-[transform,border-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] motion-reduce:transition-none"
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-title-sm text-on-surface">에이전트</span>
              {isAgentActive && unreadProactiveCount > 0 && (
                <span className="rounded-full bg-primary px-2 py-0.5 text-label-md font-medium tabular-nums text-on-primary">
                  {unreadProactiveCount}
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate text-body-sm text-on-surface-variant">
              {isAgentActive
                ? agentProfile?.briefingEnabled
                  ? `매일 ${briefingTime} 브리핑`
                  : "새 공지와 일정을 살피고 있어요"
                : "학과 공지와 일정을 먼저 챙겨드려요"}
            </p>
          </div>
          <span className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-primary px-3.5 text-label-md text-on-primary">
            <span>{isAgentActive ? "열기" : "시작하기"}</span>
            <ChevronRight className="h-4 w-4" aria-hidden />
          </span>
        </button>
      ) : null}

      <ul aria-label="추천 질문" className="mt-5 flex flex-wrap gap-2">
        {prompts.map(({ label, prompt }) => (
          <li key={label}>
            <button
              type="button"
              onClick={() => onSelect(prompt)}
              title={prompt}
              className="state-layer flex h-10 items-center rounded-full border border-outline-variant bg-surface-container-low px-4 text-label-lg text-on-surface"
            >
              {label}
            </button>
          </li>
        ))}
      </ul>

      <button
        type="button"
        onClick={onOpenGuide}
        className="state-layer -ml-3 mt-4 flex h-10 w-fit items-center gap-1 rounded-full px-3 text-label-lg text-primary"
      >
        <span>할 수 있는 일 모두 보기</span>
        <ChevronRight className="h-[18px] w-[18px]" aria-hidden />
      </button>

      {!onOpenAgent && showProactiveCta && onOpenOnboarding && (
        <div className="mt-6 flex w-full flex-col gap-3 rounded-2xl bg-surface-container-low p-4 medium:flex-row medium:items-center medium:justify-between">
          <div className="min-w-0 flex-1">
            <p className="text-title-sm text-on-surface">맞춤 선톡 · 아침 브리핑</p>
            <p className="mt-0.5 text-body-sm text-on-surface-variant">
              놓치기 쉬운 학과 공지와 오늘 일정을 먼저 받아보세요.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenOnboarding}
            className="state-layer h-10 shrink-0 rounded-full bg-primary px-4 text-label-lg text-on-primary transition-[transform,opacity] duration-150 active:scale-[0.97] motion-reduce:transition-none"
          >
            맞춤 선톡 켜기
          </button>
        </div>
      )}
    </section>
  );
};

const GuideHeader: React.FC<{ title: string; onBack: () => void; backLabel: string }> = ({
  title,
  onBack,
  backLabel,
}) => (
  <div className="-ml-3 flex items-center gap-1 pb-2">
    <IconButton label={backLabel} onClick={onBack}>
      <ArrowLeft className="h-6 w-6" />
    </IconButton>
    <h2 className="text-headline-sm text-on-surface">{title}</h2>
  </div>
);

const CapabilityGuide: React.FC<{
  initialCategory: CategoryId;
  onBack: () => void;
  onSelect: (prompt: string) => void;
  accountAvailable: boolean;
}> = ({ initialCategory, onBack, onSelect, accountAvailable }) => {
  const [category, setCategory] = useState<CategoryId>(initialCategory);

  useEffect(() => {
    setCategory(initialCategory);
  }, [initialCategory]);

  const items = useMemo(
    () => CAPABILITIES.filter((c) => c.category === category),
    [category],
  );

  return (
    <div className="pb-6 pt-2">
      <GuideHeader title="할 수 있는 일" onBack={onBack} backLabel="홈으로" />
      <p className="mt-1 px-1 text-body-md text-on-surface-variant [word-break:keep-all]">
        질문하거나 맡길 수 있는 일이에요. 예시를 누르면 입력창에 바로 채워져요.
      </p>

      <div role="tablist" aria-label="분야 선택" className="mt-4 flex flex-wrap gap-2">
        {CATEGORIES.map((opt) => {
          const active = category === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setCategory(opt.id)}
              className={cn(
                "state-layer h-10 rounded-full px-4 text-label-lg transition-colors",
                active
                  ? "bg-primary-container text-on-primary-container"
                  : "border border-outline-variant text-on-surface-variant",
              )}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {!accountAvailable && (
        <p className="mt-4 px-1 text-body-sm text-on-surface-variant [word-break:keep-all]">
          포털 연동·앱 전용 기능은 챗불이 앱이나 포털 연동 후 이용할 수 있어요.
        </p>
      )}

      <div role="tabpanel" className="mt-4 flex flex-col gap-3">
        {items.map((c) => (
          <section key={c.id} className="rounded-shape-xl bg-surface-container-low p-4">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-title-md font-semibold text-on-surface [word-break:keep-all]">
                {c.title}
              </h3>
              {c.requires !== "none" && (
                <span className="shrink-0 text-label-md text-on-surface-variant">
                  {REQUIREMENT_LABEL[c.requires]}
                </span>
              )}
            </div>
            <p className="mt-1 text-body-md text-on-surface-variant [word-break:keep-all]">
              {c.summary}
            </p>
            <ul className="mt-3 flex flex-col gap-2">
              {c.examples.map((prompt) => (
                <li key={prompt}>
                  <button
                    type="button"
                    onClick={() => onSelect(prompt)}
                    className="state-layer flex min-h-11 w-full items-center justify-between gap-3 rounded-shape-lg border border-outline-variant/80 bg-surface px-3.5 py-2.5 text-left transition-[transform,border-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.99] motion-reduce:transition-none"
                  >
                    <span className="min-w-0 flex-1 text-body-md text-on-surface [word-break:keep-all]">
                      {prompt}
                    </span>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <p className="mt-5 px-1 text-body-sm text-on-surface-variant [word-break:keep-all]">
        예약·신청·외박처럼 실제 변경이 필요한 작업은 실행 전에 한 번 더 확인해요.
      </p>
    </div>
  );
};
