import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, Search, X } from "lucide-react";
import {
  searchCampusWeb,
  type CampusSearchResponse,
  type CampusSearchResult,
} from "../../utils/campusSearchApi";
import { cn } from "../m3/cn";

interface CampusSearchViewProps {
  activeQuery: string;
  onSubmitQuery: (query: string) => void;
  onResetToHome: () => void;
  onAskAgent: (prompt: string) => void;
}

const RECENT_KEY = "inu-campus-search-recent";
const MAX_RECENT = 6;
const SUGGESTED_QUERIES = [
  "컴공 졸업요건",
  "생활원 상벌점",
  "교환학생 파견",
  "외국어교육센터 토익",
];

function readRecentQueries(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string" && x.trim().length > 0).slice(0, MAX_RECENT)
      : [];
  } catch {
    return [];
  }
}

function saveRecentQueries(list: string[]): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, MAX_RECENT)));
  } catch {
    // 저장 불가 환경 무시
  }
}

function formatDisplayPath(url: string): string {
  try {
    const u = new URL(url);
    const path = u.pathname === "/" ? "" : u.pathname;
    const compact = `${u.hostname}${path}`;
    return compact.length > 52 ? `${compact.slice(0, 51)}…` : compact;
  } catch {
    return url;
  }
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderHighlighted(
  text: string,
  terms: string[],
  variant: "title" | "snippet" = "snippet",
): React.ReactNode {
  const unique = Array.from(new Set(terms.map((t) => t.trim()).filter((t) => t.length >= 2)));
  if (!text || unique.length === 0) return text;
  const pattern = unique
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join("|");
  if (!pattern) return text;
  const regex = new RegExp(`(${pattern})`, "gi");
  const lowerSet = new Set(unique.map((t) => t.toLowerCase()));
  const markClass =
    variant === "title"
      ? "bg-transparent font-bold text-primary underline decoration-primary/50 decoration-2 underline-offset-4"
      : "bg-transparent font-semibold text-on-surface";
  return text.split(regex).map((part, idx) =>
    lowerSet.has(part.toLowerCase()) ? (
      <mark key={idx} className={markClass}>
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    ),
  );
}

function isNonEmpty(s: string): boolean {
  return s.trim().length > 0;
}

export const CampusSearchView: React.FC<CampusSearchViewProps> = ({
  activeQuery,
  onSubmitQuery,
  onResetToHome,
  onAskAgent,
}) => {
  const [input, setInput] = useState(activeQuery);
  const [resultFilterSite, setResultFilterSite] = useState<string | null>(null);
  const [recentQueries, setRecentQueries] = useState<string[]>(readRecentQueries);
  const [response, setResponse] = useState<CampusSearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const hasSearched = activeQuery.trim().length > 0;

  const pushRecent = useCallback((q: string) => {
    setRecentQueries((prev) => {
      const next = [q, ...prev.filter((item) => item !== q)].slice(0, MAX_RECENT);
      saveRecentQueries(next);
      return next;
    });
  }, []);

  const removeRecent = useCallback((q: string) => {
    setRecentQueries((prev) => {
      const next = prev.filter((item) => item !== q);
      saveRecentQueries(next);
      return next;
    });
  }, []);

  const clearAllRecent = useCallback(() => {
    setRecentQueries([]);
    saveRecentQueries([]);
  }, []);

  const fetchResults = useCallback(
    async (queryText: string) => {
      const cleaned = queryText.trim();
      abortRef.current?.abort();
      if (!isNonEmpty(cleaned)) {
        setResponse(null);
        setError(null);
        setLoading(false);
        setResultFilterSite(null);
        return;
      }

      const ctrl = new AbortController();
      abortRef.current = ctrl;

      setResultFilterSite(null);
      setLoading(true);
      setError(null);
      pushRecent(cleaned);
      if (scrollRef.current) scrollRef.current.scrollTop = 0;

      try {
        const data = await searchCampusWeb(cleaned, { limit: 15, signal: ctrl.signal });
        if (!ctrl.signal.aborted) {
          setResponse(data);
        }
      } catch (err) {
        if (ctrl.signal.aborted) return;
        setResponse(null);
        setError(err instanceof Error ? err.message : "검색 결과를 불러오지 못했습니다.");
      } finally {
        if (!ctrl.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [pushRecent],
  );

  // activeQuery 변화에 맞춰 검색 실행 및 입력창 동기화 (back stack / popstate 대응)
  useEffect(() => {
    setInput(activeQuery);
    if (!activeQuery.trim()) {
      abortRef.current?.abort();
      setResponse(null);
      setError(null);
      setLoading(false);
      setResultFilterSite(null);
      requestAnimationFrame(() => inputRef.current?.focus());
      return;
    }
    void fetchResults(activeQuery);
    return () => abortRef.current?.abort();
  }, [activeQuery, fetchResults]);

  // '/' 키로 검색창 즉시 포커스
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea") return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmitQuery(input);
  };

  const handleAskAbout = (item: CampusSearchResult) => {
    onAskAgent(`${item.title} (${item.url}) 내용의 핵심을 정리해줘`);
  };

  // 결과에 포함된 고유 사이트가 2개 이상일 때만 결과 내 필터 칩을 동적으로 노출
  const resultSites = useMemo(() => {
    if (!response || response.results.length === 0) return [];
    const counts = new Map<string, number>();
    for (const r of response.results) {
      counts.set(r.site_name, (counts.get(r.site_name) ?? 0) + 1);
    }
    if (counts.size < 2) return [];
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  }, [response]);

  const visibleResults = useMemo(() => {
    if (!response) return [];
    if (!resultFilterSite) return response.results;
    return response.results.filter((r) => r.site_name === resultFilterSite);
  }, [response, resultFilterSite]);

  const extraExpandedTerms = useMemo(() => {
    if (!response || !activeQuery) return [];
    const rawLower = activeQuery.toLowerCase();
    return response.highlight_terms.filter((t) => !rawLower.includes(t.toLowerCase())).slice(0, 2);
  }, [response, activeQuery]);

  if (!hasSearched) {
    return (
      <div
        ref={scrollRef}
        data-scroll-root
        style={{
          paddingTop: "calc(72px + var(--native-safe-area-inset-top, env(safe-area-inset-top, 0px)))",
          paddingBottom: "calc(48px + var(--native-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)))",
        }}
        className="flex w-full flex-1 flex-col items-center overflow-y-auto overscroll-contain px-4 medium:px-6"
      >
        <div className="flex w-full max-w-reading flex-1 flex-col justify-center pb-20 pt-8">
          <div className="mb-7 text-center">
            <h2 className="text-display-sm font-bold tracking-[-0.02em] text-on-surface">
              인천대 통합 검색
            </h2>
            <p className="mt-2 text-body-lg text-on-surface-variant">
              학과·학부, 생활원, 국제교류과, 도서관 문서를 한 번에 찾아요.
            </p>
          </div>

          <form onSubmit={handleSubmit} role="search" className="w-full">
            <div className="surface-float flex h-14 items-center gap-2 rounded-full pl-5 pr-2 shadow-elev-2 focus-within:ring-2 focus-within:ring-primary/50">
              <Search className="h-5 w-5 shrink-0 text-on-surface-variant" aria-hidden />
              <input
                ref={inputRef}
                type="search"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="컴공 졸업요건, 생활원 택배실, 교환학생…"
                aria-label="인천대학교 통합 검색어"
                className="min-w-0 flex-1 bg-transparent text-body-lg text-on-surface outline-none placeholder:text-on-surface-variant"
              />
              {input && (
                <button
                  type="button"
                  onClick={() => {
                    setInput("");
                    inputRef.current?.focus();
                  }}
                  aria-label="검색어 지우기"
                  className="state-layer flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-on-surface-variant"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              <button
                type="submit"
                className="state-layer h-10 shrink-0 rounded-full bg-primary px-5 text-label-lg text-on-primary"
              >
                검색
              </button>
            </div>
          </form>

          {recentQueries.length > 0 && (
            <section className="mt-7" aria-label="최근 검색어">
              <div className="mb-2 flex items-center justify-between px-1">
                <h3 className="text-label-md text-on-surface-variant">최근 검색</h3>
                <button
                  type="button"
                  onClick={clearAllRecent}
                  className="inline-flex min-h-10 items-center px-2 text-label-md text-on-surface-variant hover:text-on-surface"
                >
                  모두 지우기
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {recentQueries.map((q) => (
                  <div
                    key={q}
                    className="inline-flex h-10 max-w-full items-center rounded-full bg-surface-container-low pl-4 pr-0 text-body-md text-on-surface"
                  >
                    <button
                      type="button"
                      onClick={() => onSubmitQuery(q)}
                      className="min-h-10 truncate pr-1 hover:underline"
                    >
                      {q}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeRecent(q)}
                      aria-label={`${q} 삭제`}
                      className="state-layer flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-on-surface-variant"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="mt-7" aria-label="자주 찾는 검색어">
            <h3 className="mb-2 px-1 text-label-md text-on-surface-variant">자주 찾는 검색어</h3>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED_QUERIES.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onSubmitQuery(q)}
                  className="state-layer h-10 rounded-full bg-surface-container-low px-4 text-label-lg text-on-surface"
                >
                  {q}
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-1 flex-col overflow-hidden">
      {/* 상단 검색바·필터 영역을 독립 고정해 결과 목록이 앱바와 검색바 사이로 비쳐 올라오지 않게 한다 */}
      <div
        className="shrink-0 border-b border-outline-variant/50 bg-surface px-4 pb-3 medium:px-6"
        style={{
          paddingTop: "calc(76px + var(--native-safe-area-inset-top, env(safe-area-inset-top, 0px)))",
        }}
      >
        <div className="mx-auto w-full max-w-reading">
          <form onSubmit={handleSubmit} role="search" className="flex w-full items-center gap-1.5">
            <button
              type="button"
              onClick={onResetToHome}
              aria-label="검색 처음으로"
              title="검색 처음으로"
              className="state-layer flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-on-surface-variant"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-full bg-surface-container-high pl-4 pr-1 focus-within:ring-2 focus-within:ring-primary/50">
              <Search className="h-4 w-4 shrink-0 text-on-surface-variant" aria-hidden />
              <input
                ref={inputRef}
                type="search"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="검색어 입력"
                aria-label="인천대학교 통합 검색어"
                className="min-w-0 flex-1 bg-transparent text-body-lg text-on-surface outline-none placeholder:text-on-surface-variant"
              />
              {input && (
                <button
                  type="button"
                  onClick={() => {
                    setInput("");
                    inputRef.current?.focus();
                  }}
                  aria-label="검색어 지우기"
                  className="state-layer flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-on-surface-variant"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              <button
                type="submit"
                className="state-layer h-10 shrink-0 rounded-full bg-primary px-4 text-label-md text-on-primary"
              >
                검색
              </button>
            </div>
          </form>

          {resultSites.length > 0 && (
            <div className="relative mt-2.5">
              <div
                className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5 pr-8"
                aria-label="결과 내 사이트 필터"
              >
                <button
                  type="button"
                  onClick={() => setResultFilterSite(null)}
                  className={cn(
                    "state-layer h-10 shrink-0 rounded-full border px-4 text-label-md transition-colors whitespace-nowrap",
                    resultFilterSite === null
                      ? "border-transparent bg-secondary-container text-on-secondary-container"
                      : "border-outline-variant/70 bg-transparent text-on-surface-variant",
                  )}
                >
                  전체 ({response?.count ?? 0})
                </button>
                {resultSites.map(([siteName, count]) => {
                  const active = resultFilterSite === siteName;
                  return (
                    <button
                      key={siteName}
                      type="button"
                      onClick={() => setResultFilterSite(active ? null : siteName)}
                      className={cn(
                        "state-layer h-10 shrink-0 rounded-full border px-4 text-label-md transition-colors whitespace-nowrap",
                        active
                          ? "border-transparent bg-secondary-container text-on-secondary-container"
                          : "border-outline-variant/70 bg-transparent text-on-surface-variant",
                      )}
                    >
                      {siteName} ({count})
                    </button>
                  );
                })}
              </div>
              <div
                aria-hidden
                className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-surface to-transparent"
              />
            </div>
          )}
        </div>
      </div>

      <div
        ref={scrollRef}
        data-scroll-root
        style={{
          paddingBottom: "calc(48px + var(--native-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)))",
        }}
        className="flex w-full flex-1 flex-col items-center overflow-y-auto overscroll-contain px-4 pt-2 medium:px-6"
      >
        <div className="w-full max-w-reading">

          {loading && (
            <div className="mt-4 divide-y divide-outline-variant/30" role="status" aria-label="검색 중">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="space-y-2.5 py-5 animate-pulse">
                  <div className="h-3.5 w-48 rounded bg-surface-container-high" />
                  <div className="h-5 w-3/4 rounded bg-surface-container-high" />
                  <div className="h-4 w-full rounded bg-surface-container" />
                  <div className="h-8 w-28 rounded-full bg-surface-container" />
                </div>
              ))}
            </div>
          )}

          {!loading && error && (
            <div className="mt-6 rounded-shape-lg bg-surface-container-low p-6 text-center">
              <p className="text-body-lg text-on-surface">{error}</p>
              <button
                type="button"
                onClick={() => void fetchResults(activeQuery)}
                className="state-layer mt-4 h-10 rounded-full bg-primary px-5 text-label-lg text-on-primary"
              >
                다시 시도
              </button>
            </div>
          )}

          {!loading && !error && response && visibleResults.length === 0 && (
            <div className="mt-6 rounded-shape-lg bg-surface-container-low p-6 text-center">
              <p className="text-body-lg text-on-surface">
                ‘{activeQuery}’에 맞는 색인 문서가 없습니다.
              </p>
              <p className="mt-1 text-body-md text-on-surface-variant">
                검색어를 줄이거나 다른 표현으로 다시 찾아 보세요.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => onAskAgent(activeQuery)}
                  className="state-layer h-10 rounded-full bg-primary px-5 text-label-lg text-on-primary"
                >
                  챗불이에게 직접 물어보기
                </button>
                <button
                  type="button"
                  onClick={onResetToHome}
                  className="state-layer h-10 rounded-full bg-surface-container-high px-5 text-label-lg text-on-surface"
                >
                  검색 처음으로
                </button>
              </div>
            </div>
          )}

          {!loading && !error && response && visibleResults.length > 0 && (
            <div className="mt-2">
              <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-body-sm text-on-surface-variant">
                <span className="tabular-nums">검색 결과 {visibleResults.length}건</span>
                {extraExpandedTerms.length > 0 && (
                  <>
                    <span aria-hidden>·</span>
                    <span>
                      {extraExpandedTerms.map((t) => `‘${t}’`).join(", ")} 포함
                    </span>
                  </>
                )}
              </div>

              <ul className="divide-y divide-outline-variant/40">
                {visibleResults.map((item) => (
                  <li key={item.url} className="py-5 first:pt-2">
                    <div className="flex min-w-0 items-center justify-between gap-3 text-body-sm text-on-surface-variant">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="shrink-0 font-medium text-on-surface">{item.site_name}</span>
                        <span aria-hidden>·</span>
                        <span className="min-w-0 truncate">{formatDisplayPath(item.url)}</span>
                      </div>
                      {item.published_at && (
                        <span className="shrink-0 tabular-nums">{item.published_at}</span>
                      )}
                    </div>

                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group mt-1.5 inline-flex max-w-full items-start gap-1 break-words text-title-md font-semibold text-primary underline-offset-4 hover:underline"
                    >
                      <span className="min-w-0">
                        {renderHighlighted(item.title, response.highlight_terms, "title")}
                      </span>
                      <ArrowUpRight
                        className="mt-1 h-4 w-4 shrink-0 opacity-60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:opacity-100"
                        aria-hidden
                      />
                    </a>

                    {item.snippet && (
                      <p className="mt-1.5 line-clamp-2 break-words text-body-md text-on-surface-variant">
                        {renderHighlighted(item.snippet, response.highlight_terms, "snippet")}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleAskAbout(item)}
                        className="state-layer h-10 rounded-full bg-secondary-container px-4 text-label-md text-on-secondary-container"
                      >
                        챗불이로 요약
                      </button>
                      {item.attachments.slice(0, 2).map((att) => (
                        <a
                          key={att.url}
                          href={att.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="max-w-[200px] truncate rounded-full bg-surface-container px-3 py-1 text-body-sm text-on-surface-variant hover:text-on-surface hover:underline"
                        >
                          {att.name}
                        </a>
                      ))}
                      {item.attachments.length > 2 && (
                        <span className="text-body-sm text-on-surface-variant">
                          외 첨부 {item.attachments.length - 2}건
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>

              <div className="mt-6 flex flex-col items-center gap-3 rounded-shape-lg bg-surface-container-low px-4 py-5 text-center">
                <p className="text-body-md text-on-surface-variant">
                  원하는 내용을 찾지 못하셨나요?
                </p>
                <button
                  type="button"
                  onClick={() => onAskAgent(activeQuery)}
                  className="state-layer h-10 rounded-full bg-primary px-5 text-label-lg text-on-primary"
                >
                  챗불이에게 직접 물어보기
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
