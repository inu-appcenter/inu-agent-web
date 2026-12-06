import { useCallback, useEffect, useState } from "react";

export type ThemePreference = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

// index.html의 첫 페인트 전 스크립트와 같은 키를 쓴다. 바꾸면 양쪽을 같이 바꾼다.
const STORAGE_KEY = "inu-agent-theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

function readPreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark" || saved === "system") return saved;
  } catch {
    // 비공개 창 등에서 저장소 접근이 막히면 시스템 설정을 따른다
  }
  return "system";
}

function resolve(pref: ThemePreference): ResolvedTheme {
  if (pref !== "system") return pref;
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

function apply(theme: ResolvedTheme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  // 모바일 브라우저 주소창 색을 면 색에 맞춘다
  const surface = getComputedStyle(root).getPropertyValue("--md-surface").trim();
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta && surface) meta.content = `rgb(${surface.split(" ").join(",")})`;
}

/** 라이트·다크·시스템 테마 설정. 선택은 이 기기에만 저장된다. */
export function useThemePreference() {
  const [preference, setPreferenceState] = useState<ThemePreference>(readPreference);
  const [resolved, setResolved] = useState<ResolvedTheme>(() => resolve(readPreference()));

  useEffect(() => {
    const next = resolve(preference);
    setResolved(next);
    apply(next);

    if (preference !== "system") return;
    const mq = window.matchMedia(DARK_QUERY);
    const onChange = () => {
      const t = mq.matches ? "dark" : "light";
      setResolved(t);
      apply(t);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [preference]);

  const setPreference = useCallback((pref: ThemePreference) => {
    try {
      localStorage.setItem(STORAGE_KEY, pref);
    } catch {
      // 저장이 안 돼도 이번 방문 동안은 적용된다
    }
    setPreferenceState(pref);
  }, []);

  return { preference, resolved, setPreference };
}
