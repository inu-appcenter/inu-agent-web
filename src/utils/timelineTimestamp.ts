import { parseTimestampMs } from "./timelineMerge";

/** 같은 날이라도 이전 메시지와 이 간격 이상 떨어지면 날짜·시간 라벨을 다시 표시한다. */
export const TIMELINE_TIMESTAMP_GAP_MS = 15 * 60 * 1000;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function isSameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * 에이전트 타임라인 메시지 그룹 상단에 표시할 한국어 날짜·시간 라벨을 만든다.
 * - 오늘: `오늘 오후 2:05`
 * - 어제: `어제 오전 3:47`
 * - 올해: `1월 2일 오후 12:11`
 * - 다른 해: `2026년 12월 31일 오후 12:11`
 */
export function formatTimelineTimestamp(
  timestamp?: string | number | null,
  now: Date = new Date(),
): string | null {
  const ms = parseTimestampMs(timestamp);
  if (ms <= 0) return null;

  const target = new Date(ms);
  const hours = target.getHours();
  const period = hours < 12 ? "오전" : "오후";
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  const minute = String(target.getMinutes()).padStart(2, "0");
  const timeText = `${period} ${hour12}:${minute}`;

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetStart = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const dayDiff = Math.round((todayStart - targetStart) / MS_PER_DAY);

  if (dayDiff === 0) return `오늘 ${timeText}`;
  if (dayDiff === 1) return `어제 ${timeText}`;
  if (target.getFullYear() === now.getFullYear()) {
    return `${target.getMonth() + 1}월 ${target.getDate()}일 ${timeText}`;
  }
  return `${target.getFullYear()}년 ${target.getMonth() + 1}월 ${target.getDate()}일 ${timeText}`;
}

/**
 * 현재 메시지 위에 날짜·시간 라벨을 표시할지 결정한다.
 * - 첫 메시지이거나 직전 메시지에 유효한 시각이 없으면 표시한다.
 * - 로컬 날짜가 바뀌었거나 직전 메시지와 `gapMs` 이상 차이나면 표시한다.
 */
export function shouldShowTimelineTimestamp(
  currentTimestamp?: string | number | null,
  prevTimestamp?: string | number | null,
  gapMs: number = TIMELINE_TIMESTAMP_GAP_MS,
): boolean {
  const currentMs = parseTimestampMs(currentTimestamp);
  if (currentMs <= 0) return false;

  const prevMs = parseTimestampMs(prevTimestamp);
  if (prevMs <= 0) return true;

  if (!isSameLocalDay(new Date(prevMs), new Date(currentMs))) return true;
  return currentMs - prevMs >= gapMs;
}

/** `<time dateTime="...">` 속성에 넣을 ISO 8601 문자열을 반환한다. */
export function toIsoDateTime(timestamp?: string | number | null): string | undefined {
  const ms = parseTimestampMs(timestamp);
  if (ms <= 0) return undefined;
  return new Date(ms).toISOString();
}
