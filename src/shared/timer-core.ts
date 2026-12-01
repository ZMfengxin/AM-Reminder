import { REST_COUNTUP_MAX_SECONDS } from './defaults';
import { isWithinDndWindow } from './dnd';
import type {
  DndWindow,
  PauseReason,
  PresetPlan,
  RestMode,
  TimerEvent,
  TimerPhase,
  TimerRunState,
  TimerSnapshot,
} from './types';

export interface TimerCoreOptions {
  plan: PresetPlan;
  dnd: DndWindow;
  snoozeMinutes: number;
  now?: () => number;
  onEvent?: (event: TimerEvent) => void;
}

export class TimerCore {
  private plan: PresetPlan;
  private dnd: DndWindow;
  private snoozeMinutes: number;
  private readonly now: () => number;
  private readonly onEvent?: (event: TimerEvent) => void;

  private phase: TimerPhase = 'work';
  private state: TimerRunState = 'idle';
  private pauseReason: PauseReason = null;
  private cycleCount = 0;
  private isSnoozed = false;

  // Monotonic wall-clock tracking
  private totalSeconds: number;
  private remainingSeconds: number;
  private elapsedSeconds = 0;
  private phaseStartedAt: number | null = null;
  private phaseEndAt: number | null = null;
  private activeSegmentStartAt: number | null = null;
  private accumulatedElapsedMs = 0;
  private dndOverrideActive = false;

  constructor(options: TimerCoreOptions) {
    this.plan = { ...options.plan };
    this.dnd = { ...options.dnd };
    this.snoozeMinutes = Math.max(1, options.snoozeMinutes);
    this.now = options.now ?? (() => Date.now());
    this.onEvent = options.onEvent;

    this.totalSeconds = this.plan.workSeconds;
    this.remainingSeconds = this.plan.workSeconds;
  }

  public updateConfig(plan: PresetPlan, dnd: DndWindow, snoozeMinutes: number): void {
    const planChanged =
      plan.id !== this.plan.id ||
      plan.workSeconds !== this.plan.workSeconds ||
      plan.restMode !== this.plan.restMode ||
      plan.restSeconds !== this.plan.restSeconds;

    this.plan = { ...plan };
    this.dnd = { ...dnd };
    this.snoozeMinutes = Math.max(1, snoozeMinutes);

    if (!this.dnd.enabled) {
      this.dndOverrideActive = false;
    }

    if (planChanged && this.state === 'idle' && this.phase === 'work') {
      this.totalSeconds = this.plan.workSeconds;
      this.remainingSeconds = this.plan.workSeconds;
      this.elapsedSeconds = 0;
    }
  }

  public switchPlanNow(plan: PresetPlan): void {
    this.plan = { ...plan };
    this.resetInternal('work', 'idle', null);
  }

  public start(nowMs = this.now()): void {
    if (this.state === 'running') return;

    if (isWithinDndWindow(nowMs, this.dnd)) {
      // User explicitly chose to start/resume during DND -> allow override for current window
      this.dndOverrideActive = true;
    }

    if (this.state === 'break_pending') {
      this.startRest(nowMs);
      return;
    }

    if (this.state === 'idle') {
      this.phaseStartedAt = nowMs;
      this.accumulatedElapsedMs = 0;
      this.activeSegmentStartAt = nowMs;
      this.state = 'running';
      this.pauseReason = null;

      if (this.phase === 'work') {
        this.totalSeconds = this.isSnoozed ? this.snoozeMinutes * 60 : this.plan.workSeconds;
        this.remainingSeconds = this.totalSeconds;
        this.elapsedSeconds = 0;
        this.phaseEndAt = nowMs + this.totalSeconds * 1000;
      } else {
        this.initRestTiming(nowMs);
      }
      return;
    }

    if (this.state === 'paused' || this.state === 'dnd_paused') {
      this.resume(nowMs);
    }
  }

  public pause(reason: Exclude<PauseReason, null> = 'manual', nowMs = this.now()): void {
    if (this.state !== 'running') return;

    this.syncAt(nowMs);
    if (this.state !== 'running') return;

    if (this.activeSegmentStartAt !== null) {
      this.accumulatedElapsedMs += Math.max(0, nowMs - this.activeSegmentStartAt);
      this.activeSegmentStartAt = null;
    }
    this.phaseEndAt = null;
    this.pauseReason = reason;
    this.state = reason === 'dnd' ? 'dnd_paused' : 'paused';
  }

  public resume(nowMs = this.now()): void {
    if (this.state !== 'paused' && this.state !== 'dnd_paused') return;

    if (isWithinDndWindow(nowMs, this.dnd)) {
      this.dndOverrideActive = true;
    }

    this.activeSegmentStartAt = nowMs;
    this.pauseReason = null;
    this.state = 'running';

    if (this.phase === 'work' || this.plan.restMode === 'countdown') {
      const remainingMs = Math.max(0, this.totalSeconds * 1000 - this.accumulatedElapsedMs);
      this.phaseEndAt = nowMs + remainingMs;
    } else {
      this.phaseEndAt = null;
    }
  }

  public togglePause(nowMs = this.now()): void {
    if (this.state === 'running') {
      this.pause('manual', nowMs);
    } else {
      this.start(nowMs);
    }
  }

  public startRest(nowMs = this.now()): void {
    this.phase = 'rest';
    this.isSnoozed = false;
    this.state = 'running';
    this.pauseReason = null;
    this.phaseStartedAt = nowMs;
    this.accumulatedElapsedMs = 0;
    this.activeSegmentStartAt = nowMs;
    this.initRestTiming(nowMs);
  }

  public snooze(minutes = this.snoozeMinutes, nowMs = this.now()): void {
    const safeMinutes = Math.max(1, Math.round(minutes));
    this.phase = 'work';
    this.isSnoozed = true;
    this.state = 'running';
    this.pauseReason = null;
    this.totalSeconds = safeMinutes * 60;
    this.remainingSeconds = this.totalSeconds;
    this.elapsedSeconds = 0;
    this.phaseStartedAt = nowMs;
    this.accumulatedElapsedMs = 0;
    this.activeSegmentStartAt = nowMs;
    this.phaseEndAt = nowMs + this.totalSeconds * 1000;
  }

  public skip(nowMs = this.now()): void {
    if (this.state === 'idle' && this.phase === 'work') return;

    if (this.state === 'running') {
      this.syncAt(nowMs);
      const updatedState: TimerRunState = this.state;
      if (updatedState !== 'running') return;
    }

    if (this.state === 'break_pending') {
      this.resetInternal('work', 'idle', null);
      return;
    }

    if (this.phase === 'work') {
      const workedSeconds = this.getCurrentElapsedSeconds(nowMs);
      if (workedSeconds >= 10 && this.phaseStartedAt !== null) {
        this.onEvent?.({
          type: 'work_partial',
          durationSeconds: workedSeconds,
          plan: { ...this.plan },
          startedAt: this.phaseStartedAt,
          endedAt: nowMs,
          status: 'skipped',
        });
      }
      this.enterBreakPending();
      return;
    }

    // Rest phase skipped -> end rest early
    this.finishRest('skipped', nowMs);
  }

  public reset(nowMs = this.now()): void {
    if (this.phase === 'rest') {
      this.finishRest('skipped', nowMs);
      return;
    }

    if (this.state === 'running' || this.state === 'paused' || this.state === 'dnd_paused') {
      const workedSeconds = this.getCurrentElapsedSeconds(nowMs);
      if (workedSeconds >= Math.max(30, Math.floor(this.totalSeconds / 2)) && this.phaseStartedAt !== null) {
        this.onEvent?.({
          type: 'work_partial',
          durationSeconds: workedSeconds,
          plan: { ...this.plan },
          startedAt: this.phaseStartedAt,
          endedAt: nowMs,
          status: 'reset-partial',
        });
      }
    }

    this.resetInternal('work', 'idle', null);
  }

  public handleSystemLock(pauseOnLock: boolean, nowMs = this.now()): void {
    if (!pauseOnLock) return;
    if (this.state === 'running') {
      this.pause('lock', nowMs);
    }
  }

  public handleSystemIdle(idleSeconds: number, action: 'none' | 'pause' | 'reset', thresholdMinutes: number, nowMs = this.now()): void {
    if (action === 'none' || this.state !== 'running') return;
    if (idleSeconds < Math.max(1, thresholdMinutes) * 60) return;

    if (action === 'pause') {
      this.pause('idle', nowMs);
    } else if (action === 'reset') {
      this.resetInternal('work', 'idle', null);
    }
  }

  public tick(nowMs = this.now()): boolean {
    const inDnd = isWithinDndWindow(nowMs, this.dnd);
    if (!inDnd) {
      this.dndOverrideActive = false;
    }

    if (inDnd && !this.dndOverrideActive && this.state === 'running') {
      this.pause('dnd', nowMs);
      return true;
    }

    if (!inDnd && this.state === 'dnd_paused' && this.pauseReason === 'dnd') {
      this.resume(nowMs);
      return true;
    }

    if (this.state !== 'running') {
      return false;
    }

    return this.syncAt(nowMs);
  }

  public restoreFromBackground(nowMs = this.now()): void {
    this.tick(nowMs);
  }

  public getSnapshot(): TimerSnapshot {
    const restMode: RestMode = this.plan.restMode;
    let progress = 0;

    if (this.phase === 'work') {
      progress = this.totalSeconds > 0 ? Math.min(1, Math.max(0, this.elapsedSeconds / this.totalSeconds)) : 0;
    } else if (restMode === 'countdown') {
      progress = this.totalSeconds > 0 ? Math.min(1, Math.max(0, this.elapsedSeconds / this.totalSeconds)) : 1;
    } else {
      progress = Math.min(1, this.elapsedSeconds / Math.max(1, this.plan.restSeconds));
    }

    return {
      phase: this.phase,
      state: this.state,
      pauseReason: this.pauseReason,
      remainingSeconds: this.remainingSeconds,
      elapsedSeconds: this.elapsedSeconds,
      totalSeconds: this.totalSeconds,
      progress,
      cycleCount: this.cycleCount,
      isSnoozed: this.isSnoozed,
      activePlan: { ...this.plan },
      phaseStartedAt: this.phaseStartedAt,
      phaseEndAt: this.phaseEndAt,
      restMode,
    };
  }

  private initRestTiming(nowMs: number): void {
    if (this.plan.restMode === 'countdown') {
      this.totalSeconds = Math.max(10, this.plan.restSeconds);
      this.remainingSeconds = this.totalSeconds;
      this.elapsedSeconds = 0;
      this.phaseEndAt = nowMs + this.totalSeconds * 1000;
    } else {
      this.totalSeconds = REST_COUNTUP_MAX_SECONDS;
      this.remainingSeconds = 0;
      this.elapsedSeconds = 0;
      this.phaseEndAt = null;
    }
  }

  private getCurrentElapsedSeconds(nowMs: number): number {
    const runningDelta = this.activeSegmentStartAt !== null ? Math.max(0, nowMs - this.activeSegmentStartAt) : 0;
    return Math.floor((this.accumulatedElapsedMs + runningDelta) / 1000);
  }

  private syncAt(nowMs: number): boolean {
    if (this.state !== 'running') return false;

    const totalElapsedMs =
      this.accumulatedElapsedMs +
      (this.activeSegmentStartAt !== null ? Math.max(0, nowMs - this.activeSegmentStartAt) : 0);

    if (this.phase === 'work') {
      const targetMs = this.totalSeconds * 1000;
      const newRemaining = Math.max(0, Math.ceil((targetMs - totalElapsedMs) / 1000));
      const newElapsed = Math.min(this.totalSeconds, Math.floor(totalElapsedMs / 1000));
      const changed = newRemaining !== this.remainingSeconds || newElapsed !== this.elapsedSeconds;

      this.remainingSeconds = newRemaining;
      this.elapsedSeconds = newElapsed;

      if (totalElapsedMs >= targetMs) {
        const startedAt = this.phaseStartedAt ?? nowMs - targetMs;
        const durationSeconds = this.totalSeconds;
        const wasSnoozed = this.isSnoozed;
        this.enterBreakPending();
        this.onEvent?.({
          type: 'work_completed',
          durationSeconds,
          plan: { ...this.plan },
          startedAt,
          endedAt: nowMs,
          isSnoozed: wasSnoozed,
        });
        return true;
      }

      return changed;
    }

    // Rest phase
    if (this.plan.restMode === 'countdown') {
      const targetMs = this.totalSeconds * 1000;
      const newRemaining = Math.max(0, Math.ceil((targetMs - totalElapsedMs) / 1000));
      const newElapsed = Math.min(this.totalSeconds, Math.floor(totalElapsedMs / 1000));
      const changed = newRemaining !== this.remainingSeconds || newElapsed !== this.elapsedSeconds;

      this.remainingSeconds = newRemaining;
      this.elapsedSeconds = newElapsed;

      if (totalElapsedMs >= targetMs) {
        this.finishRest('completed', nowMs);
        return true;
      }
      return changed;
    }

    // Rest countup mode
    const newElapsed = Math.min(REST_COUNTUP_MAX_SECONDS, Math.floor(totalElapsedMs / 1000));
    const changed = newElapsed !== this.elapsedSeconds;
    this.elapsedSeconds = newElapsed;
    this.remainingSeconds = newElapsed;

    if (newElapsed >= REST_COUNTUP_MAX_SECONDS) {
      this.finishRest('completed', nowMs);
      return true;
    }

    return changed;
  }

  private enterBreakPending(): void {
    this.phase = 'rest';
    this.state = 'break_pending';
    this.pauseReason = null;
    this.isSnoozed = false;
    this.activeSegmentStartAt = null;
    this.phaseEndAt = null;
    this.accumulatedElapsedMs = 0;
    this.elapsedSeconds = 0;
    this.totalSeconds = this.plan.restMode === 'countdown' ? this.plan.restSeconds : REST_COUNTUP_MAX_SECONDS;
    this.remainingSeconds = this.plan.restMode === 'countdown' ? this.plan.restSeconds : 0;
  }

  private finishRest(status: 'completed' | 'skipped', nowMs: number): void {
    const startedAt = this.phaseStartedAt ?? nowMs;
    const duration =
      status === 'completed' && this.plan.restMode === 'countdown'
        ? this.totalSeconds
        : this.getCurrentElapsedSeconds(nowMs);

    if (duration > 0) {
      this.onEvent?.({
        type: 'rest_completed',
        durationSeconds: duration,
        plan: { ...this.plan },
        startedAt,
        endedAt: nowMs,
        status,
      });
    }

    this.cycleCount += 1;
    this.resetInternal('work', 'idle', null);
  }

  private resetInternal(phase: TimerPhase, state: TimerRunState, pauseReason: PauseReason): void {
    this.phase = phase;
    this.state = state;
    this.pauseReason = pauseReason;
    this.isSnoozed = false;
    this.phaseStartedAt = null;
    this.phaseEndAt = null;
    this.activeSegmentStartAt = null;
    this.accumulatedElapsedMs = 0;
    this.elapsedSeconds = 0;
    this.totalSeconds = this.plan.workSeconds;
    this.remainingSeconds = this.plan.workSeconds;
  }
}
