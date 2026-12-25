import type { ChatMessage } from "../types/agent";

const DEDUP_WINDOW_MS = 10 * 60 * 1000;

/** ISO 문자열 또는 숫자 타임스탬프를 밀리초로 안전하게 변환한다. */
export function parseTimestampMs(ts?: string | number | null): number {
  if (typeof ts === "number") {
    return Number.isFinite(ts) ? ts : 0;
  }
  if (!ts) return 0;
  const parsed = Date.parse(ts);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** 중복 판별용 본문 정규화 (연속 공백·앞뒤 공백 제거). */
export function normalizeContentForDedup(text?: string | null): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

function isLocalDuplicateOfServer(
  local: ChatMessage,
  server: ChatMessage,
): boolean {
  if (local.role !== server.role) return false;
  const localText = normalizeContentForDedup(local.content);
  const serverText = normalizeContentForDedup(server.content);
  if (!localText || localText !== serverText) return false;

  const localMs = parseTimestampMs(local.timestamp);
  const serverMs = parseTimestampMs(server.timestamp);
  if (localMs === 0 || serverMs === 0) return false;
  return Math.abs(localMs - serverMs) <= DEDUP_WINDOW_MS;
}

function mergeServerMessage(
  existing: ChatMessage,
  incoming: ChatMessage,
): ChatMessage {
  return {
    ...existing,
    ...incoming,
    // 로컬에서만 임시로 갖고 있던 상태(스트리밍 완료 후 등)는 덮어쓰지 않는다.
    readAt: incoming.readAt ?? existing.readAt ?? null,
    feedback:
      incoming.feedback && incoming.feedback !== "NONE"
        ? incoming.feedback
        : existing.feedback ?? incoming.feedback,
  };
}

/** 타임라인 메시지를 시간 오름차순(오래된 것 → 최신)으로 안정 정렬한다. */
export function sortTimelineMessages(messages: ChatMessage[]): ChatMessage[] {
  return messages
    .map((msg, index) => ({ msg, index }))
    .sort((a, b) => {
      const aId = a.msg.serverMessageId;
      const bId = b.msg.serverMessageId;
      if (typeof aId === "number" && typeof bId === "number" && aId !== bId) {
        return aId - bId;
      }
      const diff =
        parseTimestampMs(a.msg.timestamp) - parseTimestampMs(b.msg.timestamp);
      if (diff !== 0) return diff;
      return a.index - b.index;
    })
    .map((entry) => entry.msg);
}

/**
 * 기존 타임라인 메시지와 서버에서 받은 메시지를 중복 없이 병합하고 시간 오름차순으로 정렬한다.
 * - serverMessageId가 일치하면 서버 최신 메타로 갱신한다.
 * - serverMessageId가 없는 로컬 메시지(스트리밍 완료 상태)가 서버 사본과 일치하면 서버 사본으로 승격한다.
 * - 스트리밍 중인 메시지는 건드리지 않는다.
 */
export function mergeTimelineMessages(
  existing: ChatMessage[],
  incoming: ChatMessage[],
): ChatMessage[] {
  const incomingById = new Map<number, ChatMessage>();
  const consumedIds = new Set<number>();

  for (const inc of incoming) {
    if (typeof inc.serverMessageId === "number") {
      incomingById.set(inc.serverMessageId, inc);
    }
  }

  const merged: ChatMessage[] = [];

  for (const ex of existing) {
    if (typeof ex.serverMessageId === "number") {
      const latest = incomingById.get(ex.serverMessageId);
      if (latest) {
        consumedIds.add(ex.serverMessageId);
        merged.push(mergeServerMessage(ex, latest));
      } else {
        merged.push(ex);
      }
      continue;
    }

    if (!ex.isStreaming && incoming.length > 0) {
      const matchedServer = incoming.find(
        (inc) =>
          typeof inc.serverMessageId === "number" &&
          !consumedIds.has(inc.serverMessageId) &&
          isLocalDuplicateOfServer(ex, inc),
      );
      if (matchedServer && typeof matchedServer.serverMessageId === "number") {
        consumedIds.add(matchedServer.serverMessageId);
        merged.push(mergeServerMessage(ex, matchedServer));
        continue;
      }
    }

    merged.push(ex);
  }

  for (const inc of incoming) {
    if (
      typeof inc.serverMessageId === "number" &&
      consumedIds.has(inc.serverMessageId)
    ) {
      continue;
    }
    merged.push(inc);
  }

  return sortTimelineMessages(merged);
}
