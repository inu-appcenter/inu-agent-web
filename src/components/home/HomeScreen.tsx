import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, ChevronRight, Search, X } from "lucide-react";
import { IconButton } from "../m3/IconButton";
import { cn } from "../m3/cn";
import {
  CAPABILITIES,
  LANDING_HIGHLIGHTS,
  MULTI_TURN_SCENARIOS,
  REQUIREMENT_LABEL,
  REQUIREMENT_NOTE,
  suggestedPrompts,
  type Capability,
  type MultiTurnScenario,
} from "./capabilities";

interface HomeScreenProps {
  onSelect: (prompt: string) => void;
  /** 앱 웹뷰·PC 확장·iframe 호스트처럼 학생 계정 작업을 실행할 경로가 있는가 */
  accountAvailable: boolean;
}

type GuideFilter = "all" | "none" | "account" | "multiturn";

const GUIDE_PARAM = "guide";

const FILTER_OPTIONS: { id: GuideFilter; label: string }[] = [
  { id: "all", label: "전체" },
  { id: "none", label: "로그인 없이 바로" },
  { id: "account", label: "학생 계정" },
  { id: "multiturn", label: "이어서 묻기" },
];

/** 안내 화면 위치를 URL(?guide=, ?guide=<id>)에 둔다. 뒤로가기와 새로고침이 그대로 동작한다. */
function useGuideRoute() {
  const read = () => new URLSearchParams(window.location.search).get(GUIDE_PARAM);
  const [route, setRoute] = useState<string | null>(read);

  useEffect(() => {
    const onPop = () => setRoute(read());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const urlFor = (next: string | null) => {
    const url = new URL(window.location.href);
    if (next === null) url.searchParams.delete(GUIDE_PARAM);
    else url.searchParams.set(GUIDE_PARAM, next);
    return url;
  };

  const go = useCallback((next: string) => {
    window.history.pushState({ guidePushed: true }, "", urlFor(next));
    setRoute(next);
  }, []);

  /** 화면 안의 "뒤로": 이 화면이 쌓은 칸이면 history를 되돌리고, 링크로 바로 들어왔으면 위 단계로 바꾼다 */
  const back = useCallback((parent: string | null) => {
    if ((window.history.state as { guidePushed?: boolean } | null)?.guidePushed) {
      window.history.back();
      return;
    }
    window.history.replaceState(null, "", urlFor(parent));
    setRoute(parent);
  }, []);

  return { route, go, back };
}

/** 빈 대화일 때 보이는 홈. 인사, 빠른 질문, 대표 시나리오 3선, 할 수 있는 일 전체 안내. */
export const HomeScreen: React.FC<HomeScreenProps> = ({ onSelect, accountAvailable }) => {
  const { route, go, back } = useGuideRoute();
  const rootRef = useRef<HTMLDivElement>(null);

  // 안내 화면 단계를 바꾸면 맨 위에서 시작한다
  useLayoutEffect(() => {
    const scroller = rootRef.current?.closest<HTMLElement>("[data-scroll-root]");
    if (scroller) scroller.scrollTop = 0;
  }, [route]);

  const capability = route && route !== "1" ? CAPABILITIES.find((c) => c.id === route) : undefined;

  return (
    <div ref={rootRef} className="flex w-full flex-1 flex-col">
      {route === null ? (
        <Welcome onSelect={onSelect} accountAvailable={accountAvailable} onOpenGuide={() => go("1")} />
      ) : capability ? (
        <CapabilityDetail capability={capability} onBack={() => back("1")} onSelect={onSelect} />
      ) : (
        <CapabilityList onBack={() => back(null)} onOpen={(id) => go(id)} onSelect={onSelect} accountAvailable={accountAvailable} />
      )}
    </div>
  );
};

const Welcome: React.FC<{
  onSelect: (p: string) => void;
  accountAvailable: boolean;
  onOpenGuide: () => void;
}> = ({ onSelect, accountAvailable, onOpenGuide }) => {
  const prompts = useMemo(() => suggestedPrompts(new Date(), accountAvailable), [accountAvailable]);

  return (
    <section
      aria-labelledby="home-greeting"
      className="flex flex-1 flex-col justify-end pb-4 pt-2 expanded:justify-center expanded:pb-[8vh]"
    >
      <h2
        id="home-greeting"
        className="text-headline-md text-on-surface [text-wrap:balance] [word-break:keep-all] expanded:text-display-sm"
      >
        안녕하세요,{" "}
        <span className="whitespace-nowrap">
          <span className="text-primary">챗불이 에이전트</span>예요.
        </span>
        <span className="block text-on-surface-variant">캠퍼스에서 뭐가 궁금하세요?</span>
      </h2>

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

      <div className="mt-6">
        <h3 className="px-1 text-title-sm text-on-surface-variant">이런 것도 할 수 있어요</h3>
        <ul className="mt-2 overflow-hidden rounded-shape-xl bg-surface-container-low">
          {LANDING_HIGHLIGHTS.map((item, idx) => (
            <li key={item.id} className={cn(idx > 0 && "border-t border-outline-variant/60")}>
              <button
                type="button"
                onClick={() => onSelect(item.starterPrompt)}
                className="state-layer flex w-full items-center gap-3 px-4 py-3 text-left"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body-md font-semibold text-on-surface">{item.title}</span>
                  <span className="mt-0.5 block truncate text-body-sm text-on-surface-variant">{item.preview}</span>
                </span>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-primary" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </div>

      <button
        type="button"
        onClick={onOpenGuide}
        className="state-layer -ml-3 mt-4 flex h-10 w-fit items-center gap-1.5 rounded-full px-3 text-label-lg text-primary"
      >
        <span>할 수 있는 일 모두 보기</span>
        <span className="text-body-sm font-normal text-on-surface-variant">{CAPABILITIES.length}개 분야</span>
        <ChevronRight className="h-[18px] w-[18px]" aria-hidden />
      </button>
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

function matchesQuery(text: string, q: string): boolean {
  return text.toLowerCase().includes(q);
}

const CapabilityList: React.FC<{
  onBack: () => void;
  onOpen: (id: string) => void;
  onSelect: (prompt: string) => void;
  accountAvailable: boolean;
}> = ({ onBack, onOpen, onSelect, accountAvailable }) => {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<GuideFilter>("all");

  const normalizedQuery = query.trim().toLowerCase();
  const isSearching = normalizedQuery.length > 0;

  const filteredScenarios = useMemo(() => {
    return MULTI_TURN_SCENARIOS.filter((s) => {
      if (filter === "none" && s.requires !== "none") return false;
      if (filter === "account" && s.requires === "none") return false;
      if (!normalizedQuery) return true;
      return (
        matchesQuery(s.title, normalizedQuery) ||
        matchesQuery(s.summary, normalizedQuery) ||
        s.searchKeywords.some((k) => matchesQuery(k, normalizedQuery)) ||
        s.turns.some((t) => matchesQuery(t.prompt, normalizedQuery))
      );
    });
  }, [filter, normalizedQuery]);

  const filteredCapabilities = useMemo(() => {
    if (filter === "multiturn" && !isSearching) return [];
    return CAPABILITIES.filter((c) => {
      if (filter === "none" && c.requires !== "none") return false;
      if (filter === "account" && c.requires === "none") return false;
      if (!normalizedQuery) return true;
      return (
        matchesQuery(c.title, normalizedQuery) ||
        matchesQuery(c.summary, normalizedQuery) ||
        c.searchKeywords.some((k) => matchesQuery(k, normalizedQuery)) ||
        c.examples.some(
          (ex) => matchesQuery(ex.prompt, normalizedQuery) || (ex.followUp ? matchesQuery(ex.followUp, normalizedQuery) : false),
        )
      );
    });
  }, [filter, isSearching, normalizedQuery]);

  const openCaps = filteredCapabilities.filter((c) => c.requires === "none");
  const accountCaps = filteredCapabilities.filter((c) => c.requires === "account");
  const appCaps = filteredCapabilities.filter((c) => c.requires === "app");

  const hasResults = filteredScenarios.length > 0 || filteredCapabilities.length > 0;
  const showAccountNotice =
    !accountAvailable && (filter === "all" || filter === "account" || filter === "multiturn");

  return (
    <div className="pb-6 pt-2">
      <GuideHeader title="챗불이 에이전트가 할 수 있는 일" onBack={onBack} backLabel="홈으로" />

      <div className="mt-2 flex items-center gap-2 rounded-full border border-outline-variant bg-surface-container-low px-4 py-2">
        <Search className="h-[18px] w-[18px] shrink-0 text-on-surface-variant" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="기능 및 질문 예시 검색"
          placeholder="공인영어, 스터디룸, 공결, 알림 등으로 검색"
          className="min-w-0 flex-1 bg-transparent text-body-md text-on-surface outline-none placeholder:text-on-surface-variant"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="검색어 지우기"
            className="state-layer flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-on-surface-variant"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div role="tablist" aria-label="기능 분류" className="mt-3 flex flex-wrap gap-2">
        {FILTER_OPTIONS.map((opt) => {
          const active = filter === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(opt.id)}
              className={cn(
                "state-layer h-9 rounded-full px-3.5 text-label-lg transition-colors",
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

      {showAccountNotice && (
        <p className="mt-4 rounded-shape-lg bg-secondary-container px-4 py-3 text-body-md text-on-secondary-container">
          학생 계정과 알림 기능은 INTIP·유니돔 앱이나 PC Chrome 확장 프로그램에서 사용할 수 있어요.
        </p>
      )}

      {isSearching && !hasResults ? (
        <div className="mt-8 rounded-shape-xl bg-surface-container-low px-5 py-8 text-center">
          <p className="text-body-lg font-semibold text-on-surface">일치하는 예시가 없어요</p>
          <p className="mt-1 text-body-md text-on-surface-variant">
            다른 단어로 찾아보거나, 아래 입력창에 직접 물어보셔도 괜찮아요.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setFilter("all");
            }}
            className="state-layer mt-4 inline-flex h-10 items-center rounded-full border border-outline-variant px-4 text-label-lg text-primary"
          >
            검색어 지우기
          </button>
        </div>
      ) : (
        <>
          {(filter === "all" || filter === "multiturn" || isSearching) && filteredScenarios.length > 0 && (
            <section className="mt-6">
              <div className="px-1">
                <h3 className="text-title-sm text-primary">이어서 물으면 더 편해요</h3>
                <p className="mt-0.5 text-body-sm text-on-surface-variant">
                  첫 질문을 입력창에 넣은 뒤, 답변을 보고 다음 질문으로 이어갈 수 있어요.
                </p>
              </div>
              <ScenarioList items={filteredScenarios} onSelect={onSelect} />
            </section>
          )}

          {openCaps.length > 0 && (
            <section className="mt-8">
              <h3 className="px-1 text-title-sm text-primary">로그인 없이 바로</h3>
              <CapabilityGroup items={openCaps} onOpen={onOpen} />
            </section>
          )}

          {accountCaps.length > 0 && (
            <section className="mt-8">
              <h3 className="px-1 text-title-sm text-primary">학생 계정으로</h3>
              <CapabilityGroup items={accountCaps} onOpen={onOpen} />
            </section>
          )}

          {appCaps.length > 0 && (
            <section className="mt-8">
              <h3 className="px-1 text-title-sm text-primary">앱 알림으로</h3>
              <CapabilityGroup items={appCaps} onOpen={onOpen} />
            </section>
          )}
        </>
      )}
    </div>
  );
};

const ScenarioList: React.FC<{
  items: MultiTurnScenario[];
  onSelect: (prompt: string) => void;
}> = ({ items, onSelect }) => (
  <ul className="mt-3 overflow-hidden rounded-shape-xl bg-surface-container-low">
    {items.map((s, idx) => (
      <li key={s.id} className={cn(idx > 0 && "border-t border-outline-variant/60", "px-4 py-4")}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-body-lg font-semibold text-on-surface">{s.title}</span>
          {s.requires !== "none" && (
            <span className="rounded-full bg-surface-container-high px-2.5 py-0.5 text-body-sm text-on-surface-variant">
              {REQUIREMENT_LABEL[s.requires]}
            </span>
          )}
          {s.requiresConfirmation && (
            <span className="rounded-full bg-tertiary-container px-2.5 py-0.5 text-body-sm text-on-tertiary-container">
              승인 후 실행
            </span>
          )}
        </div>
        <p className="mt-1 text-body-md text-on-surface-variant">{s.summary}</p>
        <ol className="mt-3 flex flex-col gap-1.5">
          {s.turns.map((turn, tIdx) => (
            <li key={turn.prompt} className="flex items-start gap-2 text-body-md text-on-surface">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-surface-container-high text-label-md text-on-surface-variant">
                {tIdx + 1}
              </span>
              <span className="min-w-0 flex-1">
                {turn.prompt}
                {turn.requiresConfirmation && (
                  <span className="ml-2 text-body-sm text-on-surface-variant">(승인 후 실행)</span>
                )}
              </span>
            </li>
          ))}
        </ol>
        <button
          type="button"
          onClick={() => onSelect(s.turns[0].prompt)}
          className="state-layer mt-3 inline-flex h-9 items-center gap-1 rounded-full border border-outline-variant px-3.5 text-label-lg text-primary"
        >
          <span>첫 질문 입력창에 넣기</span>
          <ArrowUpRight className="h-4 w-4" aria-hidden />
        </button>
      </li>
    ))}
  </ul>
);

const CapabilityGroup: React.FC<{ items: Capability[]; onOpen: (id: string) => void }> = ({ items, onOpen }) => (
  <ul className="mt-3 overflow-hidden rounded-shape-xl bg-surface-container-low">
    {items.map((c, i) => (
      <li key={c.id} className={cn(i > 0 && "border-t border-outline-variant/60")}>
        <button
          type="button"
          onClick={() => onOpen(c.id)}
          className="state-layer flex min-h-[72px] w-full items-center gap-3 px-4 py-3 text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-body-lg font-semibold text-on-surface">{c.title}</span>
            <span className="mt-0.5 block text-body-md text-on-surface-variant">{c.summary}</span>
          </span>
          <span className="shrink-0 text-body-sm text-on-surface-variant">{c.examples.length}개 예시</span>
          <ChevronRight className="h-5 w-5 shrink-0 text-on-surface-variant" aria-hidden />
        </button>
      </li>
    ))}
  </ul>
);

const CapabilityDetail: React.FC<{
  capability: Capability;
  onBack: () => void;
  onSelect: (p: string) => void;
}> = ({ capability: c, onBack, onSelect }) => {
  const relatedScenarios = useMemo(
    () => MULTI_TURN_SCENARIOS.filter((s) => s.capabilityIds.includes(c.id)),
    [c.id],
  );

  return (
    <div className="pb-6 pt-2">
      <GuideHeader title={c.title} onBack={onBack} backLabel="할 수 있는 일 목록으로" />
      <p className="mt-2 px-1 text-body-lg text-on-surface-variant">{c.summary}</p>
      {c.requires !== "none" && (
        <p className="mt-4 rounded-shape-lg bg-secondary-container px-4 py-3 text-body-md text-on-secondary-container">
          {REQUIREMENT_NOTE[c.requires]}
        </p>
      )}

      <h3 className="mt-6 px-1 text-title-sm text-primary">이렇게 물어보세요</h3>
      <ul className="mt-3 flex flex-col gap-2">
        {c.examples.map((ex) => (
          <li key={ex.prompt}>
            <button
              type="button"
              onClick={() => onSelect(ex.prompt)}
              className="state-layer flex min-h-14 w-full items-center gap-3 rounded-shape-lg border border-outline-variant px-4 py-3 text-left"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-body-lg text-on-surface">{ex.prompt}</span>
                {(ex.followUp || ex.requiresConfirmation) && (
                  <span className="mt-1 flex flex-wrap items-center gap-2 text-body-sm text-on-surface-variant">
                    {ex.requiresConfirmation && (
                      <span className="rounded-full bg-tertiary-container px-2 py-0.5 text-on-tertiary-container">
                        승인 후 실행
                      </span>
                    )}
                    {ex.followUp && <span>이어서: "{ex.followUp}"</span>}
                  </span>
                )}
              </span>
              <ArrowUpRight className="h-5 w-5 shrink-0 text-primary" aria-label="입력창에 넣기" />
            </button>
          </li>
        ))}
      </ul>

      {relatedScenarios.length > 0 && (
        <section className="mt-8">
          <h3 className="px-1 text-title-sm text-primary">이어서 묻는 흐름</h3>
          <ScenarioList items={relatedScenarios} onSelect={onSelect} />
        </section>
      )}

      {c.limitation && (
        <p className="mt-5 rounded-shape-lg bg-surface-container-low px-4 py-3 text-body-md text-on-surface-variant">
          참고: {c.limitation}
        </p>
      )}

      <p className="mt-4 px-1 text-body-md text-on-surface-variant">
        예시를 누르면 아래 입력창에 채워져요. 날짜나 과목명을 바꿔서 보내 보세요.
      </p>
    </div>
  );
};
