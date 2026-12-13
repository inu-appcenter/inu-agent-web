/**
 * 설정 창 '연동' 탭: 인팁 계정 상태 확인과 시간표·성적 출처 설정.
 */

export type IntipAccountStatus = "linked" | "expired" | "none" | "unknown";

export interface IntipAccount {
  status: IntipAccountStatus;
  /** 서버가 가려서 보낸 학번 (예: 2023***45) */
  studentId?: string;
  displayName?: string;
}

/** 에이전트 서버에 받은 토큰이 살아 있는지 묻는다. 토큰 값은 화면에 보여 주지 않는다. */
export async function fetchIntipAccount(coreUrl: string, token: string): Promise<IntipAccount> {
  if (!token) return { status: "none" };
  const clean = token.replace(/^Bearer\s+/i, "").trim();
  try {
    const res = await fetch(`${coreUrl}/api/v1/agent/integrations`, {
      headers: { Authorization: `Bearer ${clean}`, Auth: clean },
    });
    if (!res.ok) return { status: "unknown" };
    const body = await res.json();
    const intip = body?.intip;
    if (intip && ["linked", "expired", "none", "unknown"].includes(intip.status)) {
      return {
        status: intip.status,
        studentId: typeof intip.studentId === "string" ? intip.studentId : undefined,
        displayName: typeof intip.displayName === "string" ? intip.displayName : undefined,
      };
    }
    return { status: "unknown" };
  } catch {
    return { status: "unknown" };
  }
}

/** 시간표·성적 출처: "auto"(앱 기록 먼저, 원하면 포털 확인) | "portal"(항상 학교 포털 기록) */
export type SourcePreference = "auto" | "portal";

const SOURCE_PREF_KEY = "inu-agent-source-pref";

export function getSourcePreference(): SourcePreference {
  try {
    return localStorage.getItem(SOURCE_PREF_KEY) === "portal" ? "portal" : "auto";
  } catch {
    return "auto";
  }
}

export function setSourcePreference(pref: SourcePreference): void {
  try {
    if (pref === "portal") localStorage.setItem(SOURCE_PREF_KEY, "portal");
    else localStorage.removeItem(SOURCE_PREF_KEY);
  } catch {
    // 저장소를 못 쓰는 환경은 이번 화면에서만 적용
  }
}
