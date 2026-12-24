import React, { useCallback, useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import {
  fetchCampusSearchSites,
  searchCampusWeb,
  type CampusSearchResponse,
  type CampusSearchResult,
  type CampusSearchSite,
} from "../../utils/campusSearchApi";
import { cn } from "../m3/cn";

interface CampusSearchViewProps {
  onAskAgent: (prompt: string) => void;
}

const SUGGESTED_QUERIES = [
  "컴공 졸업요건",
  "생활원 상벌점",
  "교환학생 파견",
  "외국어교육센터 토익",
];

function formatDisplayPath(url: string): string {
  try {
    const u = new URL(url);
    const path = u.pathname === "/" ? "" : u.pathname;
    const compact = `${u.hostname}${path}`;
    return compact.length > 56 ? `${compact.slice(0, 55)}…` : compact;
  } catch {
    return url;
  }
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderHighlighted(text: string, terms: string[]): React.ReactNode {
  const unique = Array.from(new Set(terms.map((t) => t.trim()).filter((t) => t.length >= 2)));
  if (!text || unique.length === 0) return text;
  const pattern = unique
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join("|");
  if (!pattern) return text;
  const regex = new RegExp(`(${pattern})`, "gi");
  const lowerSet = new Set(unique.map((t) => t.toLowerCase()));
  return text.split(regex).map((part, idx) =>
    lowerSet.has(part.toLowerCase()) ? (
      <mark key={idx} className="rounded bg-primary-container/70 px-0.5 text-on-primary-container">
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    ),
  );
}

export const CampusSearchView: React.FC<CampusSearchViewProps> = ({ onAskAgent }) => {
  const [input, setInput] = useState("");
  const [activeQuery, setActiveQuery] = useState("");
  const [selectedSite, setSelectedSite] = useState<string | null>(null);
  const [sites, setSites] = useState<CampusSearchSite[]>([]);
  const [response, setResponse] = useState<CampusSearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const ctrl = new AbortController();
    fetchCampusSearchSites({ signal: ctrl.signal })
      .then(setSites)
      .catch(() => {
        // 사이트 목록이 비어도 기본 전체 검색은 정상 동작한다.
      });
    return () => ctrl.abort();
  }, []);

  const runSearch = useCallback(async (queryText: string, siteHint: string | null) => {
    const cleaned = queryText.trim();
    if (!cleaned) {
      abortRef.current?.abort();
      setActiveQuery("");
      setResponse(null);
      setError(null);
      setLoading(false);
      return;
    }

    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    setActiveQuery(cleaned);
    setLoading(true);
    setError(null);
    try {
      const data = await searchCampusWeb(cleaned, { site: siteHint, limit: 12, signal: ctrl.signal });
      if (!ctrl.signal.aborted) {
        setResponse(data);
      }
    } catch (err) {
      if (ctrl.signal.aborted) return;
      setResponse(null);
      setError(err instanceof Error ? err.message : "검색 중 문제가 발생했습니다.");
    } finally {
      if (!ctrl.signal.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(input, selectedSite);
  };

  const handleSelectSite = (siteName: string | null) => {
    setSelectedSite(siteName);
    if (activeQuery) {
      void runSearch(activeQuery, siteName);
    }
  };

  const handleQuickQuery = (q: string) => {
    setInput(q);
    void runSearch(q, selectedSite);
  };

  const handleAskAbout = (item: CampusSearchResult) => {
    onAskAgent(`${item.title} (${item.url}) 내용의 핵심을 정리해줘`);
  };

  const hasSearched = activeQuery.length > 0;

  return (
    <div
      data-scroll-root
      style={{
        paddingTop: "calc(84px + var(--native-safe-area-inset-top, env(safe-area-inset-top, 0px)))",
        paddingBottom: "calc(40px + var(--native-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)))",
      }}
      className="flex w-full flex-1 flex-col items-center overflow-y-auto overscroll-contain px-4 medium:px-6"
    >
      <div className={cn("w-full max-w-reading transition-all", !hasSearched && "pt-8 medium:pt-16")}>
        <div className={cn("mb-5", !hasSearched && "text-center")}>
          <h2 className="text-headline-sm font-semibold text-on-surface">인천대 통합 검색</h2>
          {!hasSearched && (
            <p className="mt-1.5 text-body-md text-on-surface-variant">
              학과·학부, 생활원, 국제교류과, 도서관 등 학교 사이트를 한 번에 찾습니다.
            </p>
          )}
        </div>

        <form onSubmit={handleSubmit} role="search" className="w-full">
          <div className="flex h-14 items-center gap-2 rounded-full bg-surface-container-high pl-5 pr-2 focus-within:outline focus-within:outline-2 focus-within:outline-primary">
            <Search className="h-5 w-5 shrink-0 text-on-surface-variant" aria-hidden />
            <input
              ref={inputRef}
              type="search"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="검색어 입력 (예: 컴공 졸업요건, 생활원 택배실)"
              aria-label="인천대학교 통합 검색어"
              className="min-w-0 flex-1 bg-transparent text-body-lg text-on-surface outline-none placeholder:text-on-surface-variant"
            />
            {input && (
              <button
                type="button"
                onClick={() => {
                  setInput("");
                  void runSearch("", selectedSite);
                  inputRef.current?.focus();
                }}
                aria-label="검색어 지우기"
                className="state-layer flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-on-surface-variant"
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

        {sites.length > 0 && (
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1 no-scrollbar" aria-label="사이트 필터">
            <button
              type="button"
              onClick={() => handleSelectSite(null)}
              className={cn(
                "state-layer h-8 shrink-0 rounded-full px-3.5 text-label-md transition-colors",
                selectedSite === null
                  ? "bg-secondary-container text-on-secondary-container"
                  : "bg-surface-container text-on-surface-variant",
              )}
            >
              전체
            </button>
            {sites.slice(0, 10).map((site) => {
              const active = selectedSite === site.site_name;
              return (
                <button
                  key={site.site_id}
                  type="button"
                  onClick={() => handleSelectSite(active ? null : site.site_name)}
                  className={cn(
                    "state-layer h-8 shrink-0 rounded-full px-3.5 text-label-md transition-colors whitespace-nowrap",
                    active
                      ? "bg-secondary-container text-on-secondary-container"
                      : "bg-surface-container text-on-surface-variant",
                  )}
                >
                  {site.site_name}
                </button>
              );
            })}
          </div>
        )}

        {!hasSearched && (
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {SUGGESTED_QUERIES.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => handleQuickQuery(q)}
                className="state-layer h-9 rounded-full bg-surface-container-low px-4 text-body-md text-on-surface-variant hover:text-on-surface"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        {loading && (
          <div className="mt-6 space-y-6" role="status" aria-label="검색 중">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="space-y-2 animate-pulse">
                <div className="h-3.5 w-48 rounded bg-surface-container-high" />
                <div className="h-5 w-3/4 rounded bg-surface-container-high" />
                <div className="h-4 w-full rounded bg-surface-container" />
              </div>
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="mt-8 rounded-shape-lg bg-surface-container-low p-6 text-center">
            <p className="text-body-lg text-on-surface">{error}</p>
            <button
              type="button"
              onClick={() => void runSearch(activeQuery, selectedSite)}
              className="state-layer mt-4 h-10 rounded-full bg-primary px-5 text-label-lg text-on-primary"
            >
              다시 시도
            </button>
          </div>
        )}

        {!loading && !error && response && response.count === 0 && (
          <div className="mt-8 rounded-shape-lg bg-surface-container-low p-6 text-center">
            <p className="text-body-lg text-on-surface">
              ‘{activeQuery}’에 맞는 색인 문서가 없습니다.
            </p>
            <p className="mt-1 text-body-md text-on-surface-variant">
              검색어를 줄이거나 필터를 ‘전체’로 바꿔 보세요.
            </p>
            <button
              type="button"
              onClick={() => onAskAgent(activeQuery)}
              className="state-layer mt-4 h-10 rounded-full bg-primary px-5 text-label-lg text-on-primary"
            >
              챗불이에게 직접 물어보기
            </button>
          </div>
        )}

        {!loading && !error && response && response.count > 0 && (
          <div className="mt-5">
            <p className="mb-4 text-body-sm text-on-surface-variant tabular-nums">
              약 {response.count}건 ({response.took_ms}ms)
            </p>
            <ul className="divide-y divide-outline-variant/40">
              {response.results.map((item) => (
                <li key={item.url} className="py-4 first:pt-1">
                  <div className="flex min-w-0 items-center gap-2 text-body-sm text-on-surface-variant">
                    <span className="shrink-0 font-medium text-on-surface">{item.site_name}</span>
                    <span aria-hidden>·</span>
                    <span className="min-w-0 truncate">{formatDisplayPath(item.url)}</span>
                    {item.published_at && (
                      <>
                        <span aria-hidden>·</span>
                        <span className="shrink-0 tabular-nums">{item.published_at}</span>
                      </>
                    )}
                  </div>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 block break-words text-title-md font-medium text-primary hover:underline"
                  >
                    {renderHighlighted(item.title, response.highlight_terms)}
                  </a>
                  {item.snippet && (
                    <p className="mt-1 line-clamp-2 break-words text-body-md text-on-surface-variant">
                      {renderHighlighted(item.snippet, response.highlight_terms)}
                    </p>
                  )}
                  <div className="mt-2 flex items-center gap-4 text-body-sm">
                    {item.attachments.length > 0 && (
                      <span className="text-on-surface-variant">첨부 {item.attachments.length}건</span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleAskAbout(item)}
                      className="text-on-surface-variant underline-offset-2 hover:text-on-surface hover:underline"
                    >
                      챗불이에게 물어보기
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};
