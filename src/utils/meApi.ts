/**
 * inu-agent-core /api/v1/me/* API 클라이언트 (영속 대화 · 읽음 · 피드백 · 프로필 · 장기 기억 · 탈퇴).
 */
import {
  clearAgentToken,
  exchangeAgentToken,
  getAgentAuthHeaders,
  getAgentToken,
  hasHostSessionBridge,
  requestNativeTokenRefresh,
} from "./agentAuth";

export type MessageFeedbackType = "HELPFUL" | "DISMISSED" | "MUTE_TOPIC";

export interface ServerAgentMessage {
  id: number;
  role: "USER" | "ASSISTANT" | "PROACTIVE";
  sourceType: string;
  content: string;
  cards?: any[];
  actions?: any[];
  feedback?: "NONE" | MessageFeedbackType;
  readAt?: string | null;
  createdAt?: string | null;
}

export type AutonomyLevel = "confirm_all" | "auto_safe";

export interface AgentUserProfile {
  userId: string;
  proactiveOptIn: boolean;
  briefingEnabled: boolean;
  briefingTime: string;
  quietHoursEnabled?: boolean;
  quietStart: string;
  quietEnd: string;
  maxDailyProactive: number;
  autonomyLevel?: AutonomyLevel;
  campusSnapshotOptIn?: boolean;
  department: string | null;
  admissionYear: number | null;
  interestTags: string[];
  mutedTopics: string[];
  consentedAt: string | null;
  updatedAt: string | null;
}

export interface AgentOpenLoopItem {
  id: number;
  sourceKey: string;
  title: string;
  category: string;
  deadlineAt: string | null;
  sourceUrl: string | null;
  status: "OPEN" | "DONE" | "DISMISSED";
  lastRemindedAt: string | null;
  createdAt: string | null;
}

export interface AgentMemoryItem {
  id: number;
  factText: string;
  category: string;
  source?: string;
  memoryType?: string;
  expiresAt: string | null;
  createdAt: string | null;
}

export interface AgentCampusSnapshot {
  timetable: Record<string, unknown>[];
  lmsTasks: Record<string, unknown>[];
  libraryLoans: Record<string, unknown>[];
  timetableSyncedAt: string | null;
  tasksSyncedAt: string | null;
  updatedAt: string | null;
}

export class MeApiError extends Error {
  constructor(public status: number) {
    super(`me api ${status}`);
  }
}

async function ensureToken(coreUrl: string, externalToken: () => string): Promise<string> {
  const existing = getAgentToken();
  if (existing) return existing;
  const ext = externalToken();
  if (!ext) {
    if (hasHostSessionBridge()) {
      const refreshed = await requestNativeTokenRefresh("");
      if (refreshed) return refreshed;
    }
    throw new MeApiError(401);
  }
  const exchanged = await exchangeAgentToken(coreUrl, ext);
  if (!exchanged) throw new MeApiError(401);
  return exchanged;
}

async function request<T>(
  coreUrl: string,
  externalToken: () => string,
  path: string,
  init: RequestInit = {},
  retried = false,
): Promise<T> {
  const usedToken = await ensureToken(coreUrl, externalToken);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...getAgentAuthHeaders(),
    ...((init.headers as Record<string, string>) || {}),
  };
  const res = await fetch(`${coreUrl}/api/v1/me${path}`, { ...init, headers });
  if (res.status === 401 && !retried) {
    const ext = externalToken();
    if (ext) {
      const refreshed = await exchangeAgentToken(coreUrl, ext, "INTIP", true);
      if (refreshed) {
        return request<T>(coreUrl, externalToken, path, init, true);
      }
      clearAgentToken();
    } else if (hasHostSessionBridge()) {
      // 단독 앱 / PC 크롬 확장 모드: 동시 401을 1회 요청으로 병합해 호스트에 Refresh Token 재발급 요청
      const refreshed = await requestNativeTokenRefresh(usedToken);
      if (refreshed) {
        return request<T>(coreUrl, externalToken, path, init, true);
      }
      if (getAgentToken() === usedToken) {
        clearAgentToken();
      }
    } else {
      clearAgentToken();
    }
  }
  if (!res.ok) throw new MeApiError(res.status);
  return (await res.json()) as T;
}

export const meApi = (coreUrl: string, externalToken: () => string) => ({
  listMessages: (limit = 30, beforeId?: number) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (beforeId) params.set("beforeId", String(beforeId));
    return request<{ messages: ServerAgentMessage[]; hasMore: boolean; nextCursor: number | null }>(
      coreUrl,
      externalToken,
      `/messages?${params.toString()}`,
    );
  },
  markRead: (messageId: number) =>
    request<{ ok: boolean }>(coreUrl, externalToken, `/messages/${messageId}/read`, { method: "POST" }),
  sendFeedback: (messageId: number, feedback: MessageFeedbackType, topic?: string) =>
    request<{ ok: boolean; feedback: MessageFeedbackType; mutedTopic?: string | null }>(
      coreUrl,
      externalToken,
      `/messages/${messageId}/feedback`,
      { method: "POST", body: JSON.stringify({ feedback, topic }) },
    ),
  getProfile: async () =>
    (await request<{ profile: AgentUserProfile }>(coreUrl, externalToken, "/profile")).profile,
  updateProfile: async (patch: Partial<Omit<AgentUserProfile, "userId" | "consentedAt" | "updatedAt">>) =>
    (
      await request<{ profile: AgentUserProfile }>(coreUrl, externalToken, "/profile", {
        method: "PUT",
        body: JSON.stringify(patch),
      })
    ).profile,
  listMemories: async () =>
    (await request<{ memories: AgentMemoryItem[] }>(coreUrl, externalToken, "/memories")).memories,
  createMemory: async (factText: string, category = "general") =>
    (
      await request<{ memory: AgentMemoryItem }>(coreUrl, externalToken, "/memories", {
        method: "POST",
        body: JSON.stringify({ factText, category }),
      })
    ).memory,
  updateMemory: async (memoryId: number, factText: string, category?: string) =>
    (
      await request<{ memory: AgentMemoryItem }>(coreUrl, externalToken, `/memories/${memoryId}`, {
        method: "PATCH",
        body: JSON.stringify({ factText, ...(category ? { category } : {}) }),
      })
    ).memory,
  deleteMemory: (memoryId: number) =>
    request<{ ok: boolean }>(coreUrl, externalToken, `/memories/${memoryId}`, { method: "DELETE" }),
  clearMemories: () =>
    request<{ ok: boolean; deleted: number }>(coreUrl, externalToken, "/memories", { method: "DELETE" }),
  listOpenLoops: async (status: "OPEN" | "DONE" | "DISMISSED" = "OPEN") =>
    (await request<{ items: AgentOpenLoopItem[] }>(coreUrl, externalToken, `/open-loops?status=${status}`)).items,
  updateOpenLoop: async (loopId: number, status: "OPEN" | "DONE" | "DISMISSED") =>
    (
      await request<{ item: AgentOpenLoopItem }>(coreUrl, externalToken, `/open-loops/${loopId}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      })
    ).item,
  triggerOnboardingPreview: () =>
    request<{ ok: boolean; created: boolean; message?: ServerAgentMessage }>(
      coreUrl,
      externalToken,
      "/onboarding-preview",
      { method: "POST" },
    ),
  getCampusSnapshot: async () =>
    (await request<{ snapshot: AgentCampusSnapshot | null }>(coreUrl, externalToken, "/campus-snapshot")).snapshot,
  deleteCampusSnapshot: () =>
    request<{ ok: boolean }>(coreUrl, externalToken, "/campus-snapshot", { method: "DELETE" }),
  deleteAccount: async () => {
    const out = await request<{ ok: boolean }>(coreUrl, externalToken, "", { method: "DELETE" });
    clearAgentToken();
    return out;
  },
});

export type MeApi = ReturnType<typeof meApi>;
