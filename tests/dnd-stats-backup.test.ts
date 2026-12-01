import { describe, expect, it } from 'vitest';
import { parseBackup, serializeBackup } from '../src/shared/backup';
import { createDefaultPersistedData } from '../src/shared/defaults';
import { isWithinDndWindow } from '../src/shared/dnd';
import { computeDailyTrend, computeTodaySummary, formatClock, formatDurationHuman } from '../src/shared/stats';

describe('DND window checks', () => {
  it('supports same-day and overnight windows', () => {
    const lunch = { enabled: true, startTime: '12:00', endTime: '13:30' };
    expect(isWithinDndWindow(new Date(2026, 4, 10, 12, 30).getTime(), lunch)).toBe(true);
    expect(isWithinDndWindow(new Date(2026, 4, 10, 13, 30).getTime(), lunch)).toBe(false);

    const night = { enabled: true, startTime: '22:30', endTime: '08:00' };
    expect(isWithinDndWindow(new Date(2026, 4, 10, 23, 15).getTime(), night)).toBe(true);
    expect(isWithinDndWindow(new Date(2026, 4, 11, 7, 45).getTime(), night)).toBe(true);
    expect(isWithinDndWindow(new Date(2026, 4, 11, 9, 0).getTime(), night)).toBe(false);
  });
});

describe('Statistics helpers', () => {
  it('computes today summary, streak days, and daily trends', () => {
    const day0 = new Date(2026, 4, 10, 10, 0).getTime();
    const day1 = new Date(2026, 4, 9, 14, 0).getTime();
    const sessions = [
      {
        id: '1',
        type: 'work' as const,
        startedAt: day0,
        endedAt: day0 + 2700_000,
        durationSeconds: 2700,
        status: 'completed' as const,
        planId: 'focus-45',
        planName: '标准专注',
      },
      {
        id: '2',
        type: 'rest' as const,
        startedAt: day0 + 2700_000,
        endedAt: day0 + 3000_000,
        durationSeconds: 300,
        status: 'completed' as const,
        planId: 'focus-45',
        planName: '标准专注',
      },
      {
        id: '3',
        type: 'work' as const,
        startedAt: day1,
        endedAt: day1 + 1500_000,
        durationSeconds: 1500,
        status: 'completed' as const,
        planId: 'pomodoro-25',
        planName: '番茄钟',
      },
    ];

    const summary = computeTodaySummary(sessions, 90, day0 + 4000_000);
    expect(summary.workSeconds).toBe(2700);
    expect(summary.restSeconds).toBe(300);
    expect(summary.completedSessions).toBe(1);
    expect(summary.goalProgress).toBe(0.5);
    expect(summary.streakDays).toBe(2);

    const trend7 = computeDailyTrend(sessions, 7, day0);
    expect(trend7).toHaveLength(7);
    expect(trend7[6].workMinutes).toBe(45);
    expect(trend7[5].workMinutes).toBe(25);

    expect(formatClock(3661)).toBe('01:01:01');
    expect(formatDurationHuman(5400)).toBe('1小时30分');
  });
});

describe('Backup serialization and validation', () => {
  it('round-trips valid backup and rejects invalid files', () => {
    const initial = createDefaultPersistedData();
    initial.settings.dailyGoalMinutes = 240;
    const json = serializeBackup(initial);
    const parsed = parseBackup(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.settings.dailyGoalMinutes).toBe(240);
    }

    const bad = parseBackup('{"format":"other"}');
    expect(bad.ok).toBe(false);
  });
});
