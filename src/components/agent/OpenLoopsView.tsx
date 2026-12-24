import React, { useCallback, useEffect, useState } from "react";
import type { AgentOpenLoopItem, MeApi } from "../../utils/meApi";

interface OpenLoopsViewProps {
  me: MeApi;
  isLoggedIn: boolean;
  onAskAgent: (prompt: string) => void;
  onOpenTimeline: () => void;
}

function formatDday(deadlineAt: string | null): string | null {
  if (!deadlineAt) return null;
  const dl = new Date(deadlineAt);
  if (Number.isNaN(dl.getTime())) return null;
  const now = new Date();
  const dlDay = new Date(dl.getFullYear(), dl.getMonth(), dl.getDate()).getTime();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const diff = Math.round((dlDay - today) / (1000 * 60 * 60 * 24));
  if (diff < 0) return null;
  return diff === 0 ? "D-Day" : `D-${diff}`;
}

export const OpenLoopsView: React.FC<OpenLoopsViewProps> = ({
  me,
  isLoggedIn,
  onAskAgent,
  onOpenTimeline,
}) => {
  const [items, setItems] = useState<AgentOpenLoopItem[]>([]);
  const [loading, setLoading] = useState(isLoggedIn);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    if (!isLoggedIn) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await me.listOpenLoops("OPEN");
      setItems(list);
    } catch {
      setError("마감 목록을 불러오지 못했어요.");
    } finally {
      setLoading(false);
    }
  }, [isLoggedIn, me]);

  useEffect(() => {
    void load();
  }, [load]);

  const markDone = async (id: number) => {
    setBusyId(id);
    try {
      await me.updateOpenLoop(id, "DONE");
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch {
      setError("완료 처리하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="flex w-full flex-1 flex-col items-center overflow-y-auto overscroll-contain px-4 medium:px-6"
      style={{
        paddingTop: "calc(80px + var(--native-safe-area-inset-top, env(safe-area-inset-top, 0px)))",
        paddingBottom: "calc(24px + var(--native-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)))",
      }}
    >
      <div className="w-full max-w-reading">
        <div className="mb-6">
          <h2 className="text-headline-sm font-semibold tracking-tight text-on-surface">
            마감·할 일
          </h2>
          <p className="mt-1 text-body-md text-on-surface-variant">
            공지와 대화에서 추려낸 다가오는 마감 일정이에요.
          </p>
        </div>

        {!isLoggedIn ? (
          <div className="rounded-2xl bg-surface-container-low p-6">
            <p className="text-body-md text-on-surface-variant">
              로그인하면 학과 공지와 대화에서 챙겨야 할 마감을 이곳에 모아 보여드려요.
            </p>
            <button
              type="button"
              onClick={onOpenTimeline}
              className="state-layer mt-4 h-10 rounded-full bg-primary px-5 text-label-lg text-on-primary transition-[transform,opacity] duration-150 active:scale-[0.97] motion-reduce:transition-none"
            >
              에이전트로 이동
            </button>
          </div>
        ) : loading ? (
          <ul className="space-y-3" aria-label="마감 목록 불러오는 중">
            {[0, 1, 2].map((i) => (
              <li
                key={i}
                className="h-24 animate-pulse rounded-2xl bg-surface-container-low"
              />
            ))}
          </ul>
        ) : error ? (
          <div className="rounded-2xl bg-surface-container-low p-6">
            <p role="alert" className="text-body-md text-on-surface-variant">
              {error}
            </p>
            <button
              type="button"
              onClick={() => void load()}
              className="state-layer mt-4 h-10 rounded-full bg-primary px-5 text-label-lg text-on-primary transition-[transform,opacity] duration-150 active:scale-[0.97] motion-reduce:transition-none"
            >
              다시 시도
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl bg-surface-container-low p-6">
            <p className="text-title-sm text-on-surface">다가오는 마감이 없어요</p>
            <p className="mt-1 text-body-sm text-on-surface-variant">
              새 공지나 신청 일정이 올라오면 에이전트가 알려드리고 여기에도 추가해요.
            </p>
            <button
              type="button"
              onClick={onOpenTimeline}
              className="state-layer mt-4 h-10 rounded-full border border-outline-variant px-4 text-label-lg text-on-surface transition-[transform,opacity] duration-150 active:scale-[0.97] motion-reduce:transition-none"
            >
              에이전트 보러 가기
            </button>
          </div>
        ) : (
          <ul className="space-y-3">
            {items.map((item) => {
              const dday = formatDday(item.deadlineAt);
              const isBusy = busyId === item.id;
              return (
                <li
                  key={item.id}
                  className="rounded-2xl bg-surface-container-low p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      {dday && (
                        <span className="inline-block rounded-full bg-primary-container px-2.5 py-0.5 text-label-sm font-medium tabular-nums text-on-primary-container">
                          {dday}
                        </span>
                      )}
                      <p className="mt-1.5 text-title-sm text-on-surface [word-break:keep-all]">
                        {item.title}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onAskAgent(`"${item.title}" 일정과 신청 방법 자세히 알려줘`)}
                      className="state-layer h-9 rounded-full bg-secondary-container px-3.5 text-label-md text-on-secondary-container transition-[transform,opacity] duration-150 active:scale-[0.97] motion-reduce:transition-none"
                    >
                      챗불이에게 묻기
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void markDone(item.id)}
                      className="state-layer h-9 rounded-full border border-outline-variant px-3.5 text-label-md text-on-surface transition-[transform,opacity] duration-150 active:scale-[0.97] disabled:opacity-60 motion-reduce:transition-none"
                    >
                      {isBusy ? "처리 중..." : "완료"}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
