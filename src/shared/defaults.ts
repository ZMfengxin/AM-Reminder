import type { AppSettings, PersistedAppData, PresetPlan } from './types';

export const DEFAULT_PLANS: PresetPlan[] = [
  {
    id: 'focus-45',
    name: '标准专注',
    workSeconds: 45 * 60,
    restMode: 'countdown',
    restSeconds: 5 * 60,
  },
  {
    id: 'pomodoro-25',
    name: '番茄钟',
    workSeconds: 25 * 60,
    restMode: 'countdown',
    restSeconds: 5 * 60,
  },
  {
    id: 'deep-60',
    name: '深度工作',
    workSeconds: 60 * 60,
    restMode: 'countup',
    restSeconds: 10 * 60,
  },
];

export const BUILTIN_SOUNDS = [
  { id: 'gentle', name: '柔和双音' },
  { id: 'chime', name: '清脆风铃' },
  { id: 'beacon', name: '沉稳提示' },
] as const;

export const BREAK_TIPS: readonly string[] = [
  '起身站立 2 分钟，活动肩颈和下肢血液循环',
  '尝试 20-20-20 护眼法：远眺 6 米外景物至少 20 秒',
  '喝一小杯温水，顺便放松手腕与前臂',
  '做三次缓慢深呼吸，让视线离开屏幕片刻',
  '轻轻向左右转头并下沉双肩，缓解斜方肌紧张',
];

export const REST_COUNTUP_MAX_SECONDS = 60 * 60;

export function createDefaultSettings(): AppSettings {
  return {
    schemaVersion: 2,
    theme: 'system',
    activePlanId: DEFAULT_PLANS[0].id,
    plans: DEFAULT_PLANS.map((p) => ({ ...p })),
    dailyGoalMinutes: 180,
    notificationsEnabled: true,
    soundEnabled: true,
    soundId: 'gentle',
    snoozeMinutes: 5,
    breakOverlayEnabled: true,
    breakTipsEnabled: true,
    dnd: {
      enabled: false,
      startTime: '12:00',
      endTime: '13:30',
    },
    desktop: {
      minimizeToTrayOnClose: true,
      autoStart: false,
      miniAlwaysOnTop: true,
      pauseOnLock: true,
      idleAction: 'pause',
      idleThresholdMinutes: 5,
      miniPosition: null,
    },
  };
}

export function createDefaultPersistedData(): PersistedAppData {
  return {
    settings: createDefaultSettings(),
    sessions: [],
  };
}
