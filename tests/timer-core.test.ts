import { describe, expect, it } from 'vitest';
import { TimerCore } from '../src/shared/timer-core';
import type { DndWindow, PresetPlan, TimerEvent } from '../src/shared/types';

const planCountdown: PresetPlan = {
  id: 'p1',
  name: '标准专注',
  workSeconds: 60,
  restMode: 'countdown',
  restSeconds: 30,
};

const planCountup: PresetPlan = {
  id: 'p2',
  name: '自由休息',
  workSeconds: 60,
  restMode: 'countup',
  restSeconds: 30,
};

const disabledDnd: DndWindow = {
  enabled: false,
  startTime: '12:00',
  endTime: '13:30',
};

describe('TimerCore', () => {
  it('tracks countdown from wall clock without drift across pause/resume and enters break_pending', () => {
    let now = 1_000_000;
    const events: TimerEvent[] = [];
    const core = new TimerCore({
      plan: planCountdown,
      dnd: disabledDnd,
      snoozeMinutes: 5,
      now: () => now,
      onEvent: (ev) => events.push(ev),
    });

    core.start();
    now += 25_000;
    core.tick();
    expect(core.getSnapshot().remainingSeconds).toBe(35);
    expect(core.getSnapshot().elapsedSeconds).toBe(25);

    core.pause('manual');
    now += 120_000; // 2 minutes paused should not advance timer
    core.tick();
    expect(core.getSnapshot().remainingSeconds).toBe(35);
    expect(core.getSnapshot().state).toBe('paused');

    core.resume();
    now += 35_000;
    core.tick();

    expect(core.getSnapshot().state).toBe('break_pending');
    expect(core.getSnapshot().phase).toBe('rest');
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('work_completed');
  });

  it('supports snooze and rest countdown completion', () => {
    let now = 2_000_000;
    const events: TimerEvent[] = [];
    const core = new TimerCore({
      plan: planCountdown,
      dnd: disabledDnd,
      snoozeMinutes: 5,
      now: () => now,
      onEvent: (ev) => events.push(ev),
    });

    core.start();
    now += 60_000;
    core.tick();
    expect(core.getSnapshot().state).toBe('break_pending');

    core.snooze(2);
    expect(core.getSnapshot().state).toBe('running');
    expect(core.getSnapshot().phase).toBe('work');
    expect(core.getSnapshot().isSnoozed).toBe(true);
    expect(core.getSnapshot().remainingSeconds).toBe(120);

    now += 120_000;
    core.tick();
    expect(core.getSnapshot().state).toBe('break_pending');

    core.startRest();
    expect(core.getSnapshot().phase).toBe('rest');
    expect(core.getSnapshot().state).toBe('running');

    now += 30_000;
    core.tick();
    expect(core.getSnapshot().state).toBe('idle');
    expect(core.getSnapshot().phase).toBe('work');
    expect(core.getSnapshot().cycleCount).toBe(1);
    expect(events.some((e) => e.type === 'rest_completed' && e.status === 'completed')).toBe(true);
  });

  it('supports count-up rest mode and early manual finish', () => {
    let now = 3_000_000;
    const events: TimerEvent[] = [];
    const core = new TimerCore({
      plan: planCountup,
      dnd: disabledDnd,
      snoozeMinutes: 5,
      now: () => now,
      onEvent: (ev) => events.push(ev),
    });

    core.start();
    now += 60_000;
    core.tick();
    core.startRest();

    now += 42_000;
    core.tick();
    expect(core.getSnapshot().elapsedSeconds).toBe(42);
    expect(core.getSnapshot().remainingSeconds).toBe(42);

    core.skip();
    expect(core.getSnapshot().state).toBe('idle');
    expect(core.getSnapshot().phase).toBe('work');
    const restEv = events.find((e) => e.type === 'rest_completed');
    expect(restEv).toBeDefined();
    if (restEv && restEv.type === 'rest_completed') {
      expect(restEv.durationSeconds).toBe(42);
      expect(restEv.status).toBe('skipped');
    }
  });

  it('auto-pauses on DND window and allows manual override within the same window', () => {
    // Use local noon time: 12:15 -> inside 12:00-13:30
    const noon = new Date(2026, 4, 10, 12, 15, 0).getTime();
    let now = noon;
    const dnd: DndWindow = { enabled: true, startTime: '12:00', endTime: '13:30' };

    const core = new TimerCore({
      plan: { ...planCountdown, workSeconds: 300 },
      dnd,
      snoozeMinutes: 5,
      now: () => now,
    });

    // Start before DND (11:59)
    now = new Date(2026, 4, 10, 11, 59, 0).getTime();
    core.start();
    expect(core.getSnapshot().state).toBe('running');

    // Cross into DND (12:00:30 -> 90s elapsed, 210s left)
    now = new Date(2026, 4, 10, 12, 0, 30).getTime();
    core.tick();
    expect(core.getSnapshot().state).toBe('dnd_paused');
    expect(core.getSnapshot().pauseReason).toBe('dnd');

    // User overrides DND manually
    core.resume();
    expect(core.getSnapshot().state).toBe('running');
    now += 5_000;
    core.tick();
    expect(core.getSnapshot().state).toBe('running');
  });

  it('pauses on lock and handles idle action', () => {
    let now = 5_000_000;
    const core = new TimerCore({
      plan: planCountdown,
      dnd: disabledDnd,
      snoozeMinutes: 5,
      now: () => now,
    });

    core.start();
    core.handleSystemLock(true);
    expect(core.getSnapshot().state).toBe('paused');
    expect(core.getSnapshot().pauseReason).toBe('lock');

    core.resume();
    core.handleSystemIdle(300, 'reset', 5);
    expect(core.getSnapshot().state).toBe('idle');
    expect(core.getSnapshot().remainingSeconds).toBe(60);
  });
});
