import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, ChevronRight, Info } from "lucide-react";
import { IconButton } from "../m3/IconButton";
import { cn } from "../m3/cn";
import { CAPABILITIES, REQUIREMENT_NOTE, suggestedPrompts, type Capability } from "./capabilities";

interface HomeScreenProps {
  onSelect: (prompt: string) => void;
  /** 앱 웹뷰·PC 확장·iframe 호스트처럼 학생 계정 작업을 실행할 경로가 있는가 */
  accountAvailable: boolean;
}

const GUIDE_PARAM = "guide";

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

  /** 질문을 보내면 대화가 시작되므로 안내 위치를 URL에서 지운다 */
  const clear = useCallback(() => {
    if (new URLSearchParams(window.location.search).has(GUIDE_PARAM)) {
      window.history.replaceState(window.history.state, "", urlFor(null));
    }
  }, []);

  return { route, go, back, clear };
}

/** 빈 대화일 때 보이는 홈. 인사, 지금 물어볼 만한 질문, 할 수 있는 일 안내. */
export const HomeScreen: React.FC<HomeScreenProps> = ({ onSelect: send, accountAvailable }) => {
  const { route, go, back, clear } = useGuideRoute();
  const rootRef = useRef<HTMLDivElement>(null);
  const onSelect = (prompt: string) => {
    clear();
    send(prompt);
  };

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
        <CapabilityList onBack={() => back(null)} onOpen={(id) => go(id)} accountAvailable={accountAvailable} />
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
    // 인사와 질문은 엄지가 닿는 화면 아래쪽에 둔다. 넓은 화면에서는 가운데보다 조금 아래.
    <section aria-labelledby="home-greeting" className="flex flex-1 flex-col justify-end pb-4 expanded:justify-center expanded:pb-[12vh]">
      <h2 id="home-greeting" className="text-headline-md text-on-surface [text-wrap:balance] [word-break:keep-all] expanded:text-display-sm">
        안녕하세요, <span className="whitespace-nowrap"><span className="text-primary">챗불이 에이전트</span>예요.</span>
        <span className="block text-on-surface-variant">캠퍼스에서 뭐가 궁금하세요?</span>
      </h2>

      <ul aria-label="추천 질문" className="mt-6 flex flex-wrap gap-2">
        {prompts.map(({ label, prompt, icon: Icon }) => (
          <li key={label}>
            <button
              type="button"
              onClick={() => onSelect(prompt)}
              title={prompt}
              className="state-layer flex h-10 items-center gap-2 rounded-full border border-outline-variant bg-surface-container-low pl-3 pr-4 text-label-lg text-on-surface"
            >
              <Icon className="h-[18px] w-[18px] text-primary" />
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
        할 수 있는 일 모두 보기
        <ChevronRight className="h-[18px] w-[18px]" />
      </button>
    </section>
  );
};

const GuideHeader: React.FC<{ title: string; onBack: () => void; backLabel: string }> = ({ title, onBack, backLabel }) => (
  <div className="-ml-3 flex items-center gap-1 pb-2">
    <IconButton label={backLabel} onClick={onBack}>
      <ArrowLeft className="h-6 w-6" />
    </IconButton>
    <h2 className="text-headline-sm text-on-surface">{title}</h2>
  </div>
);

const CapabilityList: React.FC<{
  onBack: () => void;
  onOpen: (id: string) => void;
  accountAvailable: boolean;
}> = ({ onBack, onOpen, accountAvailable }) => {
  const open = CAPABILITIES.filter((c) => c.requires === "none");
  const personal = CAPABILITIES.filter((c) => c.requires !== "none");

  return (
    <div className="pb-6 pt-2">
      <GuideHeader title="챗불이 에이전트가 할 수 있는 일" onBack={onBack} backLabel="홈으로" />

      <h3 className="mt-4 px-1 text-title-sm text-primary">로그인 없이 바로</h3>
      <CapabilityGroup items={open} onOpen={onOpen} />

      <h3 className="mt-8 px-1 text-title-sm text-primary">학생 계정으로</h3>
      {!accountAvailable && (
        <p className="mt-2 flex gap-2 px-1 text-body-md text-on-surface-variant">
          <Info className="mt-0.5 h-[18px] w-[18px] shrink-0" />
          지금 쓰는 브라우저에서는 실행할 수 없어요. INTIP·유니돔 앱이나 PC 확장 프로그램에서 열어 주세요.
        </p>
      )}
      <CapabilityGroup items={personal} onOpen={onOpen} />
    </div>
  );
};

const CapabilityGroup: React.FC<{ items: Capability[]; onOpen: (id: string) => void }> = ({ items, onOpen }) => (
  <ul className="mt-3 overflow-hidden rounded-shape-xl bg-surface-container-low">
    {items.map((c, i) => (
      <li key={c.id} className={cn(i > 0 && "border-t border-outline-variant/60")}>
        <button
          type="button"
          onClick={() => onOpen(c.id)}
          className="state-layer flex min-h-[72px] w-full items-center gap-4 px-4 py-3 text-left"
        >
          <c.icon className="h-6 w-6 shrink-0 text-on-surface-variant" />
          <span className="min-w-0 flex-1">
            <span className="block text-body-lg font-semibold text-on-surface">{c.title}</span>
            <span className="block text-body-md text-on-surface-variant">{c.summary}</span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-on-surface-variant" />
        </button>
      </li>
    ))}
  </ul>
);

const CapabilityDetail: React.FC<{
  capability: Capability;
  onBack: () => void;
  onSelect: (p: string) => void;
}> = ({ capability: c, onBack, onSelect }) => (
  <div className="pb-6 pt-2">
    <GuideHeader title={c.title} onBack={onBack} backLabel="할 수 있는 일 목록으로" />
    <p className="mt-2 px-1 text-body-lg text-on-surface-variant">{c.summary}</p>
    {c.requires !== "none" && (
      <p className="mt-4 flex gap-3 rounded-shape-lg bg-secondary-container px-4 py-3 text-body-md text-on-secondary-container">
        <Info className="mt-0.5 h-[18px] w-[18px] shrink-0" />
        {REQUIREMENT_NOTE[c.requires]}
      </p>
    )}

    <h3 className="mt-6 px-1 text-title-sm text-primary">이렇게 물어보세요</h3>
    <ul className="mt-3 flex flex-col gap-2">
      {c.examples.map((ex) => (
        <li key={ex}>
          <button
            type="button"
            onClick={() => onSelect(ex)}
            className="state-layer flex min-h-14 w-full items-center gap-3 rounded-shape-lg border border-outline-variant px-4 py-3 text-left text-body-lg text-on-surface"
          >
            <span className="flex-1">{ex}</span>
            <ArrowUpRight className="h-5 w-5 shrink-0 text-primary" aria-label="보내기" />
          </button>
        </li>
      ))}
    </ul>
    <p className="mt-4 px-1 text-body-md text-on-surface-variant">
      예시와 다르게 말해도 괜찮아요. 아래 입력창에 편하게 물어보세요.
    </p>
  </div>
);
