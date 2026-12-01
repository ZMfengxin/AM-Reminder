export type RestMode = 'countdown' | 'countup';

export interface PresetPlan {
  id: string;
  name: string;
  workSeconds: number;
  restMode: RestMode;
  restSeconds: number;
}

export interface DndWindow {
  enabled: boolean;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
}

export type ThemeMode = 'system' | 'light' | 'dark';
export type IdleAction = 'none' | 'pause' | 'reset';

export interface DesktopSettings {
  minimizeToTrayOnClose: boolean;
  autoStart: boolean;
  miniAlwaysOnTop: boolean;
  pauseOnLock: boolean;
  idleAction: IdleAction;
  idleThresholdMinutes: number;
  miniPosition: { x: number; y: number } | null;
}

export interface AppSettings {
  schemaVersion: 2;
  theme: ThemeMode;
  activePlanId: string;
  plans: PresetPlan[];
  dailyGoalMinutes: number;
  notificationsEnabled: boolean;
  soundEnabled: boolean;
  soundId: string;
  snoozeMinutes: number;
  breakOverlayEnabled: boolean;
  breakTipsEnabled: boolean;
  dnd: DndWindow;
  desktop: DesktopSettings;
}

export type SessionStatus = 'completed' | 'skipped' | 'reset-partial';

export interface SessionRecord {
  id: string;
  type: 'work' | 'rest';
  startedAt: number;
  endedAt: number;
  durationSeconds: number;
  status: SessionStatus;
  planId: string;
  planName: string;
}

export type TimerPhase = 'work' | 'rest';
export type TimerRunState = 'idle' | 'running' | 'paused' | 'break_pending' | 'dnd_paused';
export type PauseReason = 'manual' | 'idle' | 'lock' | 'dnd' | null;

export interface TimerSnapshot {
  phase: TimerPhase;
  state: TimerRunState;
  pauseReason: PauseReason;
  remainingSeconds: number;
  elapsedSeconds: number;
  totalSeconds: number;
  progress: number;
  cycleCount: number;
  isSnoozed: boolean;
  activePlan: PresetPlan;
  phaseStartedAt: number | null;
  phaseEndAt: number | null;
  restMode: RestMode;
}

export type TimerEvent =
  | {
      type: 'work_completed';
      durationSeconds: number;
      plan: PresetPlan;
      startedAt: number;
      endedAt: number;
      isSnoozed: boolean;
    }
  | {
      type: 'rest_completed';
      durationSeconds: number;
      plan: PresetPlan;
      startedAt: number;
      endedAt: number;
      status: 'completed' | 'skipped';
    }
  | {
      type: 'work_partial';
      durationSeconds: number;
      plan: PresetPlan;
      startedAt: number;
      endedAt: number;
      status: 'skipped' | 'reset-partial';
    };

export interface CustomSoundMeta {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  createdAt: number;
}

export interface PersistedAppData {
  settings: AppSettings;
  sessions: SessionRecord[];
}

export type WindowViewMode = 'main' | 'mini' | 'overlay';
