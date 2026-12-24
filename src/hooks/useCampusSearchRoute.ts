import { useCallback, useEffect, useState } from "react";

type SearchStage = "home" | "results";

interface SearchHistoryState {
  campusSearch?: SearchStage;
  q?: string;
  [key: string]: unknown;
}

function readUrlQuery(): string {
  try {
    return (new URLSearchParams(window.location.search).get("q") || "").trim();
  } catch {
    return "";
  }
}

function buildUrlWithQuery(q: string): string {
  const url = new URL(window.location.href);
  if (q) url.searchParams.set("q", q);
  else url.searchParams.delete("q");
  return url.toString();
}

function readState(): SearchHistoryState {
  const raw = window.history.state;
  return raw && typeof raw === "object" ? (raw as SearchHistoryState) : {};
}

function stripSearchState(state: SearchHistoryState): Record<string, unknown> {
  const next = { ...state };
  delete next.campusSearch;
  delete next.q;
  return next;
}

/**
 * 통합 검색의 히스토리 스택(챗불이 ↔ 검색 메인 ↔ 검색 결과)을 단일 소유권으로 관리한다.
 * - 중첩 useHistoryLayer 경쟁 조건 방지
 * - 대화창 전환 시 ?q= 잔류 방지
 */
export function useCampusSearchRoute() {
  const [searchOpen, setSearchOpen] = useState<boolean>(() => {
    const st = readState();
    return Boolean(st.campusSearch || readUrlQuery());
  });
  const [searchQuery, setSearchQuery] = useState<string>(() => readUrlQuery());

  useEffect(() => {
    const onPop = () => {
      const st = readState();
      const urlQ = readUrlQuery();
      if (st.campusSearch === "results" || urlQ) {
        setSearchOpen(true);
        setSearchQuery(typeof st.q === "string" && st.q.trim() ? st.q.trim() : urlQ);
        return;
      }
      if (st.campusSearch === "home") {
        setSearchOpen(true);
        setSearchQuery("");
        return;
      }
      setSearchOpen(false);
      setSearchQuery("");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const resetToHome = useCallback(() => {
    const st = readState();
    if (st.campusSearch === "results") {
      // results 칸을 home 칸으로 되돌려 뒤로가기 스택을 깔끔하게 유지
      window.history.back();
      return;
    }
    try {
      const base = stripSearchState(st);
      window.history.replaceState({ ...base, campusSearch: "home" }, "", buildUrlWithQuery(""));
    } catch {
      // history 접근 불가 환경 무시
    }
    setSearchOpen(true);
    setSearchQuery("");
  }, []);

  const openSearch = useCallback(() => {
    if (searchOpen && searchQuery) {
      resetToHome();
      return;
    }
    if (searchOpen) return;
    try {
      const base = stripSearchState(readState());
      window.history.pushState({ ...base, campusSearch: "home" }, "", buildUrlWithQuery(""));
    } catch {
      // 무시
    }
    setSearchOpen(true);
    setSearchQuery("");
  }, [resetToHome, searchOpen, searchQuery]);

  const submitSearch = useCallback(
    (rawQuery: string) => {
      const q = rawQuery.trim();
      if (!q) {
        resetToHome();
        return;
      }
      const st = readState();
      const base = stripSearchState(st);
      try {
        if (st.campusSearch === "results" || searchQuery) {
          window.history.replaceState({ ...base, campusSearch: "results", q }, "", buildUrlWithQuery(q));
        } else {
          window.history.pushState({ ...base, campusSearch: "results", q }, "", buildUrlWithQuery(q));
        }
      } catch {
        // 무시
      }
      setSearchOpen(true);
      setSearchQuery(q);
    },
    [resetToHome, searchQuery],
  );

  const leaveSearch = useCallback(() => {
    if (!searchOpen && !readUrlQuery()) return;
    try {
      const base = stripSearchState(readState());
      window.history.replaceState(base, "", buildUrlWithQuery(""));
    } catch {
      // 무시
    }
    setSearchOpen(false);
    setSearchQuery("");
  }, [searchOpen]);

  return {
    searchOpen,
    searchQuery,
    openSearch,
    submitSearch,
    resetToHome,
    leaveSearch,
  };
}
