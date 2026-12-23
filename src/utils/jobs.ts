/**
 * 설정 창 '작업' 탭: 에이전트 예약 작업(인팁 루틴 중 AGENT_RECIPE) 목록·켜기·끄기·삭제·지금 실행.
 * 에이전트 서버 /api/v1/agent/jobs가 학생 토큰으로 인팁 서버에 전달한다.
 */

export type JobLastStatus = "SENT" | "EMPTY" | "ERROR" | "STOPPED" | null;

export interface AgentJob {
  id: number;
  title: string;
  goal: string;
  targetTime?: string;
  repeatType?: string;
  repeatTypeDesc?: string;
  enabled: boolean;
  lastStatus: JobLastStatus;
  lastRunAt?: string | null;
}

export class JobsError extends Error {
  constructor(public status: number) {
    super(`jobs ${status}`);
  }
}

import { getAgentAuthHeaders, getAgentToken } from "./agentAuth";

function headers(token: string): Record<string, string> {
  const out: Record<string, string> = { ...getAgentAuthHeaders() };
  const clean = token.replace(/^Bearer\s+/i, "").trim();
  if (clean) {
    out.Authorization = `Bearer ${clean}`;
    out.Auth = clean;
  }
  return out;
}

async function call<T>(coreUrl: string, token: string, path: string, init: RequestInit = {}): Promise<T> {
  if (!token && !getAgentToken()) throw new JobsError(401);
  const res = await fetch(`${coreUrl}/api/v1/agent/jobs${path}`, { ...init, headers: headers(token) });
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

export function scheduleLabel(job: AgentJob): string {
  const when = job.repeatType === "WEEKDAYS" ? "평일" : job.repeatType === "EVERYDAY" ? "매일" : job.repeatTypeDesc || "";
  return [when, job.targetTime].filter(Boolean).join(" ");
}

export function lastStatusLabel(status: JobLastStatus): string {
  switch (status) {
    case "SENT":
      return "마지막 실행: 알림 보냄";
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
