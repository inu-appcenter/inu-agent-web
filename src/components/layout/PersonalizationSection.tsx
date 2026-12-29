import React, { useCallback, useEffect, useState } from "react";
import { Pencil, Trash2, X } from "lucide-react";
import type {
  AgentCampusSnapshot,
  AgentMemoryItem,
  AgentUserProfile,
  AutonomyLevel,
  MeApi,
} from "../../utils/meApi";
import { MeApiError } from "../../utils/meApi";
import {
  hasHostSessionBridge,
  requestHostSnapshotSync,
} from "../../utils/agentAuth";
import { Dialog } from "../m3/Dialog";
import { cn } from "../m3/cn";
import { useSnackbar } from "../m3/Snackbar";

interface PersonalizationSectionProps {
  open: boolean;
  api?: MeApi;
  onAskRelogin?: () => Promise<"done" | "unsupported" | "cancelled">;
  onProfileChange?: (profile: AgentUserProfile | null) => void;
  onAccountDeleted?: () => void;
}

const DEFAULT_INTEREST_TAGS = ["장학", "비교과", "취업", "학사", "기숙사", "국제교류", "도서관", "동아리"];

export const PersonalizationSection: React.FC<PersonalizationSectionProps> = ({
  open,
  api,
  onAskRelogin: _onAskRelogin,
  onProfileChange,
  onAccountDeleted,
}) => {
  const snackbar = useSnackbar();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [unauth, setUnauth] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<AgentUserProfile | null>(null);
  const [memories, setMemories] = useState<AgentMemoryItem[]>([]);
  const [snapshot, setSnapshot] = useState<AgentCampusSnapshot | null>(null);
  const [syncingSnapshot, setSyncingSnapshot] = useState(false);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [newMemoryText, setNewMemoryText] = useState("");
  const [editingMemoryId, setEditingMemoryId] = useState<number | null>(null);
  const [editingMemoryText, setEditingMemoryText] = useState("");

  const load = useCallback(async () => {
    if (!api) return;
    setLoading(true);
    setError(null);
    setUnauth(false);
    try {
      const [p, m, snap] = await Promise.all([
        api.getProfile(),
        api.listMemories(),
        api.getCampusSnapshot().catch(() => null),
      ]);
      setProfile(p);
      setMemories(m);
      setSnapshot(snap);
    } catch (e) {
      if (e instanceof MeApiError && e.status === 401) {
        setUnauth(true);
      } else {
        setError("개인화 설정을 불러오지 못했어요.");
      }
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const updateProfile = useCallback(
    async (patch: Partial<Omit<AgentUserProfile, "userId" | "consentedAt" | "updatedAt">>) => {
      if (!api || !profile) return;
      setSaving(true);
      try {
        const next = await api.updateProfile(patch);
        setProfile(next);
        onProfileChange?.(next);
      } catch {
        snackbar({ message: "설정을 저장하지 못했어요." });
      } finally {
        setSaving(false);
      }
    },
    [api, onProfileChange, profile, snackbar],
  );

  const toggleTag = (tag: string) => {
    if (!profile) return;
    const current = profile.interestTags || [];
    const next = current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag];
    void updateProfile({ interestTags: next });
  };

  const handleDeleteMemory = async (id: number) => {
    if (!api) return;
    try {
      await api.deleteMemory(id);
      setMemories((prev) => prev.filter((m) => m.id !== id));
      snackbar({ message: "기억을 지웠어요." });
    } catch {
      snackbar({ message: "기억을 지우지 못했어요." });
    }
  };

  const handleClearMemories = async () => {
    if (!api) return;
    try {
      await api.clearMemories();
      setMemories([]);
      setConfirmDeleteAll(false);
      snackbar({ message: "저장된 기억을 모두 지웠어요." });
    } catch {
      snackbar({ message: "기억을 지우지 못했어요." });
    }
  };

  const handleAddMemory = async () => {
    const trimmed = newMemoryText.trim();
    if (!api || !trimmed) return;
    try {
      const created = await api.createMemory(trimmed);
      setMemories((prev) => [created, ...prev]);
      setNewMemoryText("");
      snackbar({ message: "기억을 저장했어요." });
    } catch {
      snackbar({ message: "기억을 저장하지 못했어요." });
    }
  };

  const handleSaveMemoryEdit = async (id: number) => {
    const trimmed = editingMemoryText.trim();
    if (!api || !trimmed) return;
    try {
      const updated = await api.updateMemory(id, trimmed);
      setMemories((prev) => prev.map((m) => (m.id === id ? updated : m)));
      setEditingMemoryId(null);
      setEditingMemoryText("");
      snackbar({ message: "기억을 수정했어요." });
    } catch {
      snackbar({ message: "기억을 수정하지 못했어요." });
    }
  };

  const handleRemoveMutedTopic = (topic: string) => {
    if (!profile) return;
    void updateProfile({ mutedTopics: (profile.mutedTopics || []).filter((t) => t !== topic) });
  };

  const handleDeleteAccount = async () => {
    if (!api) return;
    try {
      await api.deleteAccount();
      setConfirmDeleteAccount(false);
      setProfile(null);
      onProfileChange?.(null);
      setMemories([]);
      setUnauth(true);
      snackbar({ message: "에이전트 대화와 개인화 데이터를 모두 삭제했어요." });
      onAccountDeleted?.();
    } catch {
      snackbar({ message: "데이터를 삭제하지 못했어요." });
    }
  };

  const handleManualSnapshotSync = async () => {
    if (!api || syncingSnapshot) return;
    setSyncingSnapshot(true);
    try {
      const res = await requestHostSnapshotSync();
      const latest = await api.getCampusSnapshot().catch(() => null);
      if (latest) setSnapshot(latest);
      if (res.synced) {
        snackbar({ message: "학사 요약을 최신으로 동기화했어요." });
      } else if (res.reason === "in_flight") {
        snackbar({ message: "이미 동기화가 진행 중이에요. 잠시 후 다시 확인해 주세요." });
      } else if (res.reason === "unsupported") {
        snackbar({ message: "앱 또는 크롬 확장에서만 기기 동기화를 실행할 수 있어요." });
      } else if (res.reason === "empty_payload") {
        snackbar({ message: "가져올 학사 정보가 없어요. 학교 계정 연동 상태를 확인해 주세요." });
      } else {
        snackbar({ message: "학사 요약을 동기화하지 못했어요. 잠시 후 다시 시도해 주세요." });
      }
    } finally {
      setSyncingSnapshot(false);
    }
  };

  const formatSnapshotSummary = (snap: AgentCampusSnapshot): string => {
    const rawDate = snap.updatedAt || snap.tasksSyncedAt || snap.timetableSyncedAt;
    const label = rawDate
      ? new Intl.DateTimeFormat("ko-KR", {
          month: "numeric",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).format(new Date(rawDate))
      : "";
    const parts = [
      `시간표 ${snap.timetable.length}건`,
      `과제 ${snap.lmsTasks.length}건`,
      `대출 ${snap.libraryLoans.length}건`,
    ];
    return label ? `마지막 동기화 ${label} · ${parts.join(" · ")}` : parts.join(" · ");
  };

  const quietHoursEnabled =
    profile?.quietHoursEnabled ?? Boolean(profile && profile.quietStart !== profile.quietEnd);

  const handleToggleQuietHours = (checked: boolean) => {
    if (!profile) return;
    if (profile.quietHoursEnabled !== undefined) {
      void updateProfile({ quietHoursEnabled: checked });
      return;
    }
    void updateProfile(
      checked ? { quietStart: "22:00", quietEnd: "07:30" } : { quietStart: "00:00", quietEnd: "00:00" },
    );
  };

  if (!api || unauth) {
    return (
      <div className="space-y-3">
        <p className="text-body-md text-on-surface-variant">
          학교 포털 계정으로 로그인하면 대화 기록을 이어보고, 학과·관심 분야에 맞는 브리핑과 기억 관리 기능을 쓸 수 있어요.
        </p>
      </div>
    );
  }

  if (loading && !profile) {
    return <p className="text-body-md text-on-surface-variant">불러오는 중...</p>;
  }

  if (error || !profile) {
    return (
      <div className="space-y-2">
        <p className="text-body-md text-error">{error || "설정을 불러오지 못했어요."}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="state-layer h-10 rounded-full border border-outline px-4 text-label-lg text-on-surface"
        >
          다시 시도
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <ToggleRow
          label="맞춤 선제 알림 받기"
          description="학과·입학년도·관심 분야와 대화 맥락을 바탕으로 놓치기 쉬운 공지나 일정을 먼저 알려드려요."
          checked={profile.proactiveOptIn}
          disabled={saving}
          onChange={(checked) => void updateProfile({ proactiveOptIn: checked })}
        />
        <ToggleRow
          label="아침 브리핑"
          description="설정한 시각에 오늘 일정과 새 맞춤 공지를 한 번에 정리해 보내요."
          checked={profile.briefingEnabled}
          disabled={saving || !profile.proactiveOptIn}
          onChange={(checked) => void updateProfile({ briefingEnabled: checked })}
        />
        {profile.briefingEnabled && profile.proactiveOptIn && (
          <div className="flex items-center justify-between gap-4 pt-1">
            <label htmlFor="briefing-time" className="text-body-md text-on-surface">
              브리핑 시각
            </label>
            <input
              id="briefing-time"
              type="time"
              value={profile.briefingTime}
              onChange={(e) => void updateProfile({ briefingTime: e.target.value })}
              className="h-10 rounded-lg border border-outline bg-transparent px-3 text-body-md text-on-surface"
            />
          </div>
        )}
      </div>

      <div className="space-y-2.5">
        <h4 className="text-title-sm text-on-surface">관심 분야</h4>
        <div className="flex flex-wrap gap-2">
          {DEFAULT_INTEREST_TAGS.map((tag) => {
            const active = profile.interestTags.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={active}
                disabled={saving}
                onClick={() => toggleTag(tag)}
                className={cn(
                  "state-layer h-10 rounded-full border px-4 text-label-lg transition-colors",
                  active
                    ? "border-primary bg-primary-container text-on-primary-container"
                    : "border-outline-variant text-on-surface-variant",
                )}
              >
                {tag}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-3 rounded-2xl bg-surface-container-low p-4">
        <ToggleRow
          label="방해 금지 시간"
          description="설정한 시간에는 일반 공지 선톡을 보내지 않아요. 아침 브리핑에는 적용되지 않아요."
          checked={quietHoursEnabled}
          disabled={saving}
          onChange={handleToggleQuietHours}
        />
        {quietHoursEnabled && (
          <>
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="quiet-start" className="text-body-md text-on-surface">
                방해 금지 시작
              </label>
              <input
                id="quiet-start"
                type="time"
                value={profile.quietStart}
                onChange={(e) => void updateProfile({ quietStart: e.target.value })}
                className="h-10 rounded-lg border border-outline bg-transparent px-2.5 text-body-md text-on-surface tabular-nums"
              />
            </div>
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="quiet-end" className="text-body-md text-on-surface">
                방해 금지 종료
              </label>
              <input
                id="quiet-end"
                type="time"
                value={profile.quietEnd}
                onChange={(e) => void updateProfile({ quietEnd: e.target.value })}
                className="h-10 rounded-lg border border-outline bg-transparent px-2.5 text-body-md text-on-surface tabular-nums"
              />
            </div>
          </>
        )}
        <div className="flex items-center justify-between gap-4">
          <label htmlFor="max-daily-proactive" className="text-body-md text-on-surface">
            하루 선톡 상한
          </label>
          <select
            id="max-daily-proactive"
            value={profile.maxDailyProactive}
            onChange={(e) => void updateProfile({ maxDailyProactive: Number(e.target.value) })}
            className="h-10 rounded-lg border border-outline bg-surface px-2.5 text-body-md text-on-surface tabular-nums"
          >
            {[0, 1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n}회
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center justify-between gap-4">
          <label htmlFor="autonomy-level" className="text-body-md text-on-surface">
            실행 확인 방식
          </label>
          <select
            id="autonomy-level"
            value={profile.autonomyLevel || "confirm_all"}
            onChange={(e) => void updateProfile({ autonomyLevel: e.target.value as AutonomyLevel })}
            className="h-10 rounded-lg border border-outline bg-surface px-2.5 text-body-md text-on-surface"
          >
            <option value="confirm_all">변경 전 항상 물어보기</option>
            <option value="auto_safe">조회 자동, 변경 전 확인</option>
          </select>
        </div>
        <div className="space-y-2 border-t border-outline-variant/60 pt-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p id="snapshot-sync-label" className="text-body-md text-on-surface">개인 학사 스냅샷 동기화</p>
              <p className="text-body-sm text-on-surface-variant">
                시간표·LMS 미제출 과제·도서 반납일을 기기에서 요약해 아침 브리핑에 포함해요.
              </p>
              <p className="mt-1 text-body-sm text-on-surface-variant">
                앱을 열 때 주기적으로 자동 갱신해요(시간표 7일 · 과제·대출 12시간). 오래 열지 않으면 마지막 동기화 기준으로 브리핑해요.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-labelledby="snapshot-sync-label"
              aria-checked={Boolean(profile.campusSnapshotOptIn)}
              disabled={saving}
              onClick={() => void updateProfile({ campusSnapshotOptIn: !profile.campusSnapshotOptIn })}
              className="relative -my-2 flex h-11 w-12 shrink-0 items-center justify-center rounded-full"
            >
              <span
                aria-hidden
                className={cn(
                  "flex h-7 w-12 items-center rounded-full p-1 transition-colors",
                  profile.campusSnapshotOptIn ? "bg-primary" : "border border-outline bg-surface-container-highest",
                )}
              >
                <span
                  className={cn(
                    "block h-5 w-5 rounded-full transition-transform",
                    profile.campusSnapshotOptIn ? "translate-x-5 bg-on-primary" : "translate-x-0 bg-outline",
                  )}
                />
              </span>
            </button>
          </div>
          {profile.campusSnapshotOptIn && (
            <div className="space-y-2 pt-1">
              <p className="text-body-sm text-on-surface-variant tabular-nums">
                {snapshot
                  ? formatSnapshotSummary(snapshot)
                  : "아직 동기화된 학사 요약이 없어요. 앱을 다시 열거나 아래 버튼으로 동기화할 수 있어요."}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {hasHostSessionBridge() && (
                  <button
                    type="button"
                    disabled={syncingSnapshot}
                    onClick={() => void handleManualSnapshotSync()}
                    className="state-layer h-10 rounded-full border border-outline px-4 text-label-md text-on-surface disabled:opacity-50"
                  >
                    {syncingSnapshot ? "동기화 중..." : "지금 동기화"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    void api
                      .deleteCampusSnapshot()
                      .then(() => {
                        setSnapshot(null);
                        snackbar({ message: "동기화된 학사 스냅샷을 지웠어요." });
                      })
                      .catch(() => snackbar({ message: "스냅샷을 지우지 못했어요." }));
                  }}
                  className="state-layer h-10 rounded-full px-3 text-label-md text-error"
                >
                  동기화된 학사 스냅샷 삭제
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {profile.mutedTopics && profile.mutedTopics.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-title-sm text-on-surface">줄여둔 주제</h4>
          <div className="flex flex-wrap gap-2">
            {profile.mutedTopics.map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() => handleRemoveMutedTopic(topic)}
                className="state-layer inline-flex h-10 items-center gap-1.5 rounded-full border border-outline-variant px-3.5 text-label-md text-on-surface-variant"
                aria-label={`${topic} 차단 해제`}
              >
                <span>{topic}</span>
                <X className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h4 className="text-title-sm text-on-surface">기억 중인 내용</h4>
          {memories.length > 0 && !confirmDeleteAll && (
            <button
              type="button"
              onClick={() => setConfirmDeleteAll(true)}
              className="state-layer h-10 rounded-full px-3 text-label-md text-error"
            >
              전체 삭제
            </button>
          )}
          {confirmDeleteAll && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteAll(false)}
                className="state-layer h-10 rounded-full px-3 text-label-md text-on-surface-variant"
              >
                취소
              </button>
              <button
                type="button"
                onClick={() => void handleClearMemories()}
                className="state-layer h-10 rounded-full bg-error px-4 text-label-md text-on-error"
              >
                지우기
              </button>
            </div>
          )}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={newMemoryText}
            onChange={(e) => setNewMemoryText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) void handleAddMemory();
            }}
            placeholder="예: 국가장학금 마감 챙겨야 함"
            maxLength={200}
            className="h-10 min-w-0 flex-1 rounded-xl border border-outline-variant bg-transparent px-3 text-body-md text-on-surface outline-none focus:border-primary"
          />
          <button
            type="button"
            disabled={!newMemoryText.trim()}
            onClick={() => void handleAddMemory()}
            className="state-layer h-10 shrink-0 rounded-full bg-primary px-4 text-label-lg text-on-primary disabled:opacity-50"
          >
            추가
          </button>
        </div>
        {memories.length === 0 ? (
          <p className="text-body-sm text-on-surface-variant">저장된 기억이 없어요.</p>
        ) : (
          <ul className="divide-y divide-outline-variant rounded-2xl border border-outline-variant">
            {memories.map((mem) => (
              <li key={mem.id} className="flex items-center justify-between gap-2 px-4 py-3">
                {editingMemoryId === mem.id ? (
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <input
                      type="text"
                      value={editingMemoryText}
                      onChange={(e) => setEditingMemoryText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.nativeEvent.isComposing) void handleSaveMemoryEdit(mem.id);
                        if (e.key === "Escape") setEditingMemoryId(null);
                      }}
                      maxLength={200}
                      className="h-10 min-w-0 flex-1 rounded-lg border border-primary bg-transparent px-2.5 text-body-md text-on-surface outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveMemoryEdit(mem.id)}
                      className="state-layer h-10 shrink-0 rounded-full bg-primary px-4 text-label-md text-on-primary"
                    >
                      저장
                    </button>
                  </div>
                ) : (
                  <div className="min-w-0 flex-1">
                    <span className="break-words text-body-md text-on-surface">{mem.factText}</span>
                    {mem.source && mem.source !== "MANUAL" && (
                      <span className="ml-2 inline-flex rounded-full bg-surface-container px-2 py-0.5 text-label-md text-on-surface-variant">
                        자동 기억
                      </span>
                    )}
                  </div>
                )}
                {editingMemoryId !== mem.id && (
                  <button
                    type="button"
                    aria-label="기억 수정"
                    onClick={() => {
                      setEditingMemoryId(mem.id);
                      setEditingMemoryText(mem.factText);
                    }}
                    className="state-layer flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-on-surface-variant"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  aria-label="기억 삭제"
                  onClick={() => void handleDeleteMemory(mem.id)}
                  className="state-layer flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-on-surface-variant"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="border-t border-outline-variant pt-4">
        <p className="mb-3 text-body-sm text-on-surface-variant">
          에이전트 서버에 저장된 대화 기록, 개인화 설정, 기억을 모두 지울 수 있어요. 학교 포털 계정은 그대로 유지돼요.
        </p>
        <button
          type="button"
          onClick={() => setConfirmDeleteAccount(true)}
          className="state-layer h-10 rounded-full border border-error px-4 text-label-lg text-error"
        >
          에이전트 데이터 모두 삭제
        </button>
      </div>

      <Dialog
        open={confirmDeleteAccount}
        onClose={() => setConfirmDeleteAccount(false)}
        labelledBy="confirm-delete-account-title"
      >
        <div className="p-6">
          <h3 id="confirm-delete-account-title" className="text-headline-sm text-on-surface">
            에이전트 데이터를 모두 삭제할까요?
          </h3>
          <p className="mt-2 text-body-md text-on-surface-variant">
            대화 기록, 개인화 설정, 기억, 예약 작업이 모두 지워지며 되돌릴 수 없어요.
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmDeleteAccount(false)}
              className="state-layer h-10 rounded-full px-4 text-label-lg text-on-surface-variant"
            >
              취소
            </button>
            <button
              type="button"
              onClick={() => void handleDeleteAccount()}
              className="state-layer h-10 rounded-full bg-error px-5 text-label-lg text-on-error"
            >
              삭제하기
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
};

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ label, description, checked, disabled, onChange }) => (
  <label className={cn("flex items-start justify-between gap-4", disabled && "opacity-60")}>
    <div className="min-w-0 flex-1">
      <div className="text-body-lg text-on-surface">{label}</div>
      <p className="mt-0.5 text-body-sm text-on-surface-variant">{description}</p>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="relative -my-1.5 flex h-11 w-12 shrink-0 items-center justify-center rounded-full"
    >
      <span
        aria-hidden
        className={cn(
          "relative block h-7 w-12 rounded-full transition-colors",
          checked ? "bg-primary" : "border border-outline bg-surface-container-highest",
        )}
      >
        <span
          className={cn(
            "absolute top-[3px] h-5 w-5 rounded-full transition-transform",
            checked ? "left-[23px] bg-on-primary" : "left-[3px] bg-outline",
          )}
        />
      </span>
    </button>
  </label>
);
