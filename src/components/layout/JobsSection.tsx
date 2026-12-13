import React, { useCallback, useEffect, useState } from "react";
import { Play, RefreshCw, Trash2 } from "lucide-react";
import { IconButton } from "../m3/IconButton";
import { cn } from "../m3/cn";
import { JobsError, lastStatusLabel, scheduleLabel, type AgentJob, type JobsApi } from "../../utils/jobs";

/** 설정 창 '작업' 탭: 에이전트가 정해진 시각마다 대신 확인하는 예약 작업. 인팁 루틴 목록에도 함께 나온다. */
export const JobsSection: React.FC<{ open: boolean; api?: JobsApi; onAskDelete: (job: AgentJob) => void; reloadKey: number }> = ({
  open,
  api,
  onAskDelete,
  reloadKey,
}) => {
  const [jobs, setJobs] = useState<AgentJob[] | null>(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [note, setNote] = useState("");

  const refresh = useCallback(async () => {
    if (!api) return;
    setError("");
    try {
      setJobs(await api.list());
    } catch (e) {
      setJobs([]);
      setError(e instanceof JobsError && e.status === 401 ? "인팁에 로그인하면 내 작업을 볼 수 있어요." : "작업 목록을 불러오지 못했어요.");
    }
  }, [api]);

  useEffect(() => {
    if (open) {
      setNote("");
      void refresh();
    }
  }, [open, refresh, reloadKey]);

  if (!api) {
    return <p className="text-body-md text-on-surface-variant">이 화면에서는 예약 작업을 볼 수 없어요.</p>;
  }

  const act = async (job: AgentJob, fn: () => Promise<unknown>, done?: string) => {
    setBusyId(job.id);
    setNote("");
    try {
      await fn();
      if (done) setNote(done);
      await refresh();
    } catch {
      setNote("요청을 처리하지 못했어요. 잠시 뒤 다시 해 주세요.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <p className="text-body-md text-on-surface-variant">
        “매일 8시에 장학 공지 새 글 있으면 알려줘”처럼 말하면, 에이전트가 정해진 시각마다 확인하고 조건이 맞을 때만 알려 드려요.
        공개 정보만 확인하고, 아무것도 바꾸지 않아요.
      </p>
      <div className="mt-3 flex items-center justify-between">
        <span className="text-body-sm text-on-surface-variant">{jobs ? `${jobs.length}개 / 최대 5개` : "불러오는 중…"}</span>
        <IconButton label="새로고침" onClick={() => void refresh()}>
          <RefreshCw className="h-5 w-5" />
        </IconButton>
      </div>
      {error && <p className="mt-2 text-body-md text-on-surface-variant">{error}</p>}
      {jobs && jobs.length === 0 && !error && (
        <p className="mt-2 rounded-shape-md bg-surface-container px-4 py-3 text-body-md text-on-surface-variant">
          아직 만든 작업이 없어요.
        </p>
      )}
      <ul className="mt-2 flex flex-col gap-2">
        {jobs?.map((job) => {
          const busy = busyId === job.id;
          return (
            <li key={job.id} className="rounded-shape-md bg-surface-container px-4 py-3">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-body-lg text-on-surface">{job.goal || job.title}</p>
                  <p className="text-body-sm text-on-surface-variant">{scheduleLabel(job)}</p>
                  <p className={cn("text-body-sm", job.lastStatus === "STOPPED" ? "text-error" : "text-on-surface-variant")}>
                    {lastStatusLabel(job.lastStatus)}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={job.enabled}
                  aria-label={`${job.goal || job.title} ${job.enabled ? "끄기" : "켜기"}`}
                  disabled={busy}
                  onClick={() => void act(job, () => api.toggle(job.id, !job.enabled))}
                  className={cn(
                    "relative mt-1 h-8 w-[52px] shrink-0 rounded-full border-2 transition-colors disabled:opacity-60",
                    job.enabled ? "border-primary bg-primary" : "border-outline bg-surface-container-highest",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "absolute top-1/2 -translate-y-1/2 rounded-full transition-all",
                      job.enabled ? "left-[22px] h-6 w-6 bg-on-primary" : "left-[4px] h-4 w-4 bg-outline",
                    )}
                  />
                </button>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy || !job.enabled}
                  onClick={() => void act(job, () => api.run(job.id), "실행을 시작했어요. 조건이 맞으면 잠시 뒤 알림이 와요.")}
                  className="state-layer inline-flex h-10 items-center gap-2 rounded-full border border-outline px-4 text-label-lg text-primary disabled:opacity-40"
                >
                  <Play className="h-4 w-4" />
                  지금 실행해 보기
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onAskDelete(job)}
                  className="state-layer inline-flex h-10 items-center gap-2 rounded-full px-4 text-label-lg text-error disabled:opacity-40"
                >
                  <Trash2 className="h-4 w-4" />
                  삭제
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {note && (
        <p className="mt-2 text-body-sm text-on-surface-variant" aria-live="polite">
          {note}
        </p>
      )}
    </>
  );
};
