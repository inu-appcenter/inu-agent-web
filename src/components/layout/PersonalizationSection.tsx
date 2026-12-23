import React, { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import type { AgentMemoryItem, AgentUserProfile, MeApi } from "../../utils/meApi";
import { MeApiError } from "../../utils/meApi";
import { isStandaloneAppMode } from "../../utils/agentAuth";
import { cn } from "../m3/cn";
import { useSnackbar } from "../m3/Snackbar";

interface PersonalizationSectionProps {
  open: boolean;
  api?: MeApi;
  onAskRelogin?: () => Promise<"done" | "unsupported" | "cancelled">;
  onAccountDeleted?: () => void;
}

const DEFAULT_INTEREST_TAGS = ["장학", "비교과", "취업", "학사", "기숙사", "국제교류", "도서관", "동아리"];

export const PersonalizationSection: React.FC<PersonalizationSectionProps> = ({
  open,
  api,
  onAskRelogin,
  onAccountDeleted,
}) => {
  const snackbar = useSnackbar();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [unauth, setUnauth] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<AgentUserProfile | null>(null);
  const [memories, setMemories] = useState<AgentMemoryItem[]>([]);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);

  const load = useCallback(async () => {
    if (!api) return;
    setLoading(true);
    setError(null);
    setUnauth(false);
    try {
      const [p, m] = await Promise.all([api.getProfile(), api.listMemories()]);
      setProfile(p);
      setMemories(m);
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
      } catch {
        snackbar({ message: "설정을 저장하지 못했어요." });
      } finally {
        setSaving(false);
      }
    },
    [api, profile, snackbar],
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

  const handleDeleteAccount = async () => {
    if (!api) return;
    try {
      await api.deleteAccount();
      setProfile(null);
      setMemories([]);
      setUnauth(true);
      snackbar({ message: "에이전트 대화와 개인화 데이터를 모두 삭제했어요." });
      onAccountDeleted?.();
    } catch {
      snackbar({ message: "데이터를 삭제하지 못했어요." });
    }
  };

  if (!api || unauth) {
    return (
      <div className="space-y-3">
        <p className="text-body-md text-on-surface-variant">
          인팁 계정을 연동하면 대화 기록을 기기 간에 이어보고, 학과·관심 분야에 맞는 알림 설정과 기억 관리 기능을 쓸 수 있어요.
        </p>
        {onAskRelogin && (
          <button
            type="button"
            onClick={async () => {
              const res = await onAskRelogin();
              if (res === "done") void load();
            }}
            className="state-layer h-10 rounded-full bg-primary px-5 text-label-lg text-on-primary"
          >
            인팁 계정 연동하기
          </button>
        )}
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
                  "state-layer h-9 rounded-full border px-3.5 text-label-lg transition-colors",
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

      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h4 className="text-title-sm text-on-surface">기억 중인 내용</h4>
          {memories.length > 0 && !confirmDeleteAll && (
            <button
              type="button"
              onClick={() => setConfirmDeleteAll(true)}
              className="state-layer rounded-full px-3 py-1 text-label-md text-error"
            >
              전체 삭제
            </button>
          )}
          {confirmDeleteAll && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteAll(false)}
                className="state-layer rounded-full px-2.5 py-1 text-label-md text-on-surface-variant"
              >
                취소
              </button>
              <button
                type="button"
                onClick={() => void handleClearMemories()}
                className="state-layer rounded-full bg-error px-3 py-1 text-label-md text-on-error"
              >
                지우기
              </button>
            </div>
          )}
        </div>
        {memories.length === 0 ? (
          <p className="text-body-sm text-on-surface-variant">저장된 기억이 없어요.</p>
        ) : (
          <ul className="divide-y divide-outline-variant rounded-2xl border border-outline-variant">
            {memories.map((mem) => (
              <li key={mem.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0 flex-1 break-words text-body-md text-on-surface">{mem.factText}</span>
                <button
                  type="button"
                  aria-label="기억 삭제"
                  onClick={() => void handleDeleteMemory(mem.id)}
                  className="state-layer flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-on-surface-variant"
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
          에이전트 서버에 저장된 대화 기록, 개인화 설정, 기억을 모두 지울 수 있어요.{" "}
          {isStandaloneAppMode() ? "학교 포털 계정은 그대로 유지돼요." : "인팁 계정은 그대로 유지돼요."}
        </p>
        <button
          type="button"
          onClick={() => void handleDeleteAccount()}
          className="state-layer h-10 rounded-full border border-error px-4 text-label-lg text-error"
        >
          에이전트 데이터 모두 삭제
        </button>
      </div>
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
      className={cn(
        "relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition-colors",
        checked ? "bg-primary" : "bg-surface-container-highest",
      )}
    >
      <span
        className={cn(
          "absolute top-1 h-5 w-5 rounded-full bg-surface transition-transform",
          checked ? "left-6" : "left-1",
        )}
      />
    </button>
  </label>
);
