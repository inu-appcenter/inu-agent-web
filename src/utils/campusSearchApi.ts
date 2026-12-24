/**
 * inu-agent-core 공개 통합 검색 API (/api/v1/campus-search) 클라이언트.
 */

export interface CampusSearchAttachment {
  name: string;
  url: string;
}

export interface CampusSearchResult {
  site_id: string;
  site_name: string;
  title: string;
  url: string;
  snippet: string;
  published_at: string | null;
  attachments: CampusSearchAttachment[];
  score: number;
}

export interface CampusSearchResponse {
  query: string;
  site_hint: string | null;
  highlight_terms: string[];
  count: number;
  took_ms: number;
  degraded_keyword_only: boolean;
  results: CampusSearchResult[];
}

export interface CampusSearchSite {
  site_id: string;
  site_name: string;
  category: string;
  pages: number;
}

function resolveBaseUrl(coreUrl?: string): string {
  const raw = coreUrl || import.meta.env.VITE_AGENT_CORE_URL || "http://localhost:8000";
  return raw.replace(/\/+$/, "");
}

function normalizeResult(raw: any): CampusSearchResult {
  const attachments = Array.isArray(raw?.attachments)
    ? raw.attachments
        .filter((a: any) => a && typeof a.url === "string")
        .map((a: any) => ({
          name: String(a?.name ?? "첨부파일"),
          url: String(a.url),
        }))
    : [];
  return {
    site_id: String(raw?.site_id ?? ""),
    site_name: String(raw?.site_name ?? "인천대학교"),
    title: String(raw?.title ?? raw?.url ?? "제목 없음"),
    url: String(raw?.url ?? ""),
    snippet: String(raw?.snippet ?? ""),
    published_at: typeof raw?.published_at === "string" ? raw.published_at : null,
    attachments,
    score: typeof raw?.score === "number" ? raw.score : 0,
  };
}

export async function searchCampusWeb(
  query: string,
  options: { site?: string | null; limit?: number; coreUrl?: string; signal?: AbortSignal } = {},
): Promise<CampusSearchResponse> {
  const trimmed = query.trim();
  if (!trimmed) {
    return {
      query: "",
      site_hint: options.site ?? null,
      highlight_terms: [],
      count: 0,
      took_ms: 0,
      degraded_keyword_only: false,
      results: [],
    };
  }

  const params = new URLSearchParams({ q: trimmed, limit: String(options.limit ?? 10) });
  if (options.site && options.site.trim()) {
    params.set("site", options.site.trim());
  }

  const resp = await fetch(`${resolveBaseUrl(options.coreUrl)}/api/v1/campus-search?${params.toString()}`, {
    method: "GET",
    signal: options.signal,
  });
  if (!resp.ok) {
    throw new Error(`검색 요청 실패 (HTTP ${resp.status})`);
  }
  const data = await resp.json();
  const results = Array.isArray(data?.results) ? data.results.map(normalizeResult) : [];
  const highlightTerms = Array.isArray(data?.highlight_terms)
    ? data.highlight_terms.filter((t: any): t is string => typeof t === "string" && t.trim().length >= 2)
    : [];
  return {
    query: String(data?.query ?? trimmed),
    site_hint: typeof data?.site_hint === "string" ? data.site_hint : null,
    highlight_terms: highlightTerms,
    count: typeof data?.count === "number" ? data.count : results.length,
    took_ms: typeof data?.took_ms === "number" ? data.took_ms : 0,
    degraded_keyword_only: Boolean(data?.degraded_keyword_only),
    results,
  };
}

export async function fetchCampusSearchSites(
  options: { coreUrl?: string; signal?: AbortSignal } = {},
): Promise<CampusSearchSite[]> {
  const resp = await fetch(`${resolveBaseUrl(options.coreUrl)}/api/v1/campus-search/sites`, {
    method: "GET",
    signal: options.signal,
  });
  if (!resp.ok) {
    throw new Error(`사이트 목록 조회 실패 (HTTP ${resp.status})`);
  }
  const data = await resp.json();
  if (!Array.isArray(data?.sites)) return [];
  return data.sites
    .filter((s: any) => s && typeof s.site_id === "string")
    .map((s: any) => ({
      site_id: String(s.site_id),
      site_name: String(s.site_name ?? s.site_id),
      category: String(s.category ?? "family"),
      pages: typeof s.pages === "number" ? s.pages : 0,
    }));
}
