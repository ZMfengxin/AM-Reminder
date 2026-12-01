import type { SessionRecord } from './types';

export interface DailyTrendPoint {
  dateKey: string;
  label: string;
  workMinutes: number;
  restMinutes: number;
  completedSessions: number;
}

export interface TodaySummary {
  workSeconds: number;
  restSeconds: number;
  completedSessions: number;
  goalProgress: number;
  streakDays: number;
}

export function formatLocalDateKey(timestampMs: number): string {
  const d = new Date(timestampMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function computeTodaySummary(
  sessions: readonly SessionRecord[],
  dailyGoalMinutes: number,
  nowMs = Date.now(),
): TodaySummary {
  const todayKey = formatLocalDateKey(nowMs);
  let workSeconds = 0;
  let restSeconds = 0;
  let completedSessions = 0;

  for (const s of sessions) {
    if (formatLocalDateKey(s.startedAt) !== todayKey) continue;
    if (s.type === 'work') {
      workSeconds += s.durationSeconds;
      if (s.status === 'completed') {
        completedSessions += 1;
      }
    } else {
      restSeconds += s.durationSeconds;
    }
  }

  const goalSeconds = Math.max(60, dailyGoalMinutes * 60);
  const goalProgress = Math.min(1, workSeconds / goalSeconds);
  const streakDays = computeStreakDays(sessions, nowMs);

  return {
    workSeconds,
    restSeconds,
    completedSessions,
    goalProgress,
    streakDays,
  };
}

export function computeStreakDays(sessions: readonly SessionRecord[], nowMs = Date.now()): number {
  const activeDays = new Set<string>();
  for (const s of sessions) {
    if (s.type === 'work' && s.durationSeconds >= 60) {
      activeDays.add(formatLocalDateKey(s.startedAt));
    }
  }

  let streak = 0;
  const cursor = new Date(nowMs);
  cursor.setHours(0, 0, 0, 0);

  // If today has no sessions yet, start checking from yesterday so streak doesn't prematurely reset mid-morning
  if (!activeDays.has(formatLocalDateKey(cursor.getTime()))) {
    cursor.setDate(cursor.getDate() - 1);
  }

  while (activeDays.has(formatLocalDateKey(cursor.getTime()))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}

export function computeDailyTrend(
  sessions: readonly SessionRecord[],
  daysCount: 7 | 30,
  nowMs = Date.now(),
): DailyTrendPoint[] {
  const byDay = new Map<string, { workSec: number; restSec: number; count: number }>();

  for (const s of sessions) {
    const key = formatLocalDateKey(s.startedAt);
    const entry = byDay.get(key) ?? { workSec: 0, restSec: 0, count: 0 };
    if (s.type === 'work') {
      entry.workSec += s.durationSeconds;
      if (s.status === 'completed') entry.count += 1;
    } else {
      entry.restSec += s.durationSeconds;
    }
    byDay.set(key, entry);
  }

  const weekNames = ['日', '一', '二', '三', '四', '五', '六'];
  const points: DailyTrendPoint[] = [];
  const base = new Date(nowMs);
  base.setHours(0, 0, 0, 0);

  for (let offset = daysCount - 1; offset >= 0; offset -= 1) {
    const d = new Date(base);
    d.setDate(base.getDate() - offset);
    const key = formatLocalDateKey(d.getTime());
    const entry = byDay.get(key);
    const label =
      daysCount === 7
        ? offset === 0
          ? '今天'
          : `周${weekNames[d.getDay()]}`
        : `${d.getMonth() + 1}/${d.getDate()}`;

    points.push({
      dateKey: key,
      label,
      workMinutes: entry ? Math.round(entry.workSec / 60) : 0,
      restMinutes: entry ? Math.round(entry.restSec / 60) : 0,
      completedSessions: entry ? entry.count : 0,
    });
  }

  return points;
}

export function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDurationHuman(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hours > 0) {
    return remMins > 0 ? `${hours}小时${remMins}分` : `${hours}小时`;
  }
  if (mins > 0) {
    return `${mins}分钟`;
  }
  return `${clamped}秒`;
}
