/**
 * 설정 창 '작업' 탭: 에이전트 범용 감시·루틴(서버 공개 감시 + 기기 개인 감시) 관리.
 */

export type JobLastStatus = "SENT" | "EMPTY" | "ERROR" | "STOPPED" | "COMPLETED" | "EXPIRED" | null;
export type JobExecutionSide = "SERVER" | "DEVICE";

export interface AgentJob {
  id: number;
  title: string;
  goal: string;
  targetTime?: string;
  repeatType?: string;
  repeatTypeDesc?: string;
  executionSide?: JobExecutionSide;
  intervalMinutes?: number | null;
  weekdays?: number[];
  oneShot?: boolean;
  expiresAt?: string | null;
  lastSummary?: string | null;
  enabled: boolean;
  lastStatus: JobLastStatus;
  lastRunAt?: string | null;
}

export class JobsError extends Error {
  constructor(public status: number) {
    super(`jobs ${status}`);
  }
}

import {
  getAgentAuthHeaders,
  getAgentToken,
  hasStandaloneNativeBridge,
  requestNativeTokenRefresh,
} from "./agentAuth";

function headers(token: string): Record<string, string> {
  const out: Record<string, string> = { ...getAgentAuthHeaders() };
  const clean = token.replace(/^Bearer\s+/i, "").trim();
  if (clean) {
    out.Authorization = `Bearer ${clean}`;
    out.Auth = clean;
  }
  return out;
}

async function call<T>(
  coreUrl: string,
  token: string,
  path: string,
  init: RequestInit = {},
  retried = false,
): Promise<T> {
  let usedToken = getAgentToken();
  if (!token && !usedToken) {
    if (hasStandaloneNativeBridge()) {
      const refreshed = await requestNativeTokenRefresh("");
      if (refreshed) {
        usedToken = refreshed;
      }
    }
    if (!usedToken) throw new JobsError(401);
  }
  const res = await fetch(`${coreUrl}/api/v1/agent/jobs${path}`, { ...init, headers: headers(token) });
  if (res.status === 401 && !retried && !token && hasStandaloneNativeBridge()) {
    const refreshed = await requestNativeTokenRefresh(usedToken);
    if (refreshed) {
      return call<T>(coreUrl, token, path, init, true);
    }
  }
  if (!res.ok) throw new JobsError(res.status);
  return (await res.json()) as T;
}

export const jobsApi = (coreUrl: string, token: () => string) => ({
  list: async () => (await call<{ jobs: AgentJob[] }>(coreUrl, token(), "")).jobs,
  toggle: (id: number, enabled: boolean) =>
    call(coreUrl, token(), `/${id}/toggle?enabled=${enabled}`, { method: "PATCH" }),
  remove: (id: number) => call(coreUrl, token(), `/${id}`, { method: "DELETE" }),
  run: (id: number) => call(coreUrl, token(), `/${id}/run`, { method: "POST" }),
});

export type JobsApi = ReturnType<typeof jobsApi>;

const WEEKDAY_KO = ["월", "화", "수", "목", "금", "토", "일"];

export function scheduleLabel(job: AgentJob): string {
  if (job.repeatType === "INTERVAL") {
    const mins = Math.max(15, Number(job.intervalMinutes || 60));
    const period = mins % 60 === 0 ? `매 ${mins / 60}시간마다` : `매 ${mins}분마다`;
    return job.oneShot ? `${period} (1회 감지)` : period;
  }
  if (job.repeatType === "WEEKLY") {
    const days = (job.weekdays || []).filter((d) => d >= 0 && d <= 6).map((d) => WEEKDAY_KO[d]);
    const prefix = days.length > 0 ? `매주 ${days.join("·")}` : "매주";
    return [prefix, job.targetTime].filter(Boolean).join(" ");
  }
  if (job.repeatType === "ONCE") {
    return [job.targetTime, "1회 감시"].filter(Boolean).join(" · ");
  }
  const when = job.repeatType === "WEEKDAYS" ? "평일" : job.repeatType === "EVERYDAY" ? "매일" : job.repeatTypeDesc || "";
  const base = [when, job.targetTime].filter(Boolean).join(" ");
  return job.oneShot ? `${base} (1회 감지)` : base;
}

export function executionSideLabel(job: AgentJob): string {
  return job.executionSide === "DEVICE" ? "기기 감시" : "서버 감시";
}

export function lastStatusLabel(status: JobLastStatus): string {
  switch (status) {
    case "SENT":
      return "마지막 실행: 알림 보냄";
    case "COMPLETED":
      return "감지 완료 (자동 종료)";
    case "EXPIRED":
      return "기간 만료 (자동 종료)";
    case "EMPTY":
      return "마지막 실행: 새 항목 없음";
    case "ERROR":
      return "마지막 실행: 확인하지 못함";
    case "STOPPED":
      return "여러 번 실패해서 멈췄어요";
    default:
      return "아직 실행 전이에요";
  }
}
