import { createDefaultPersistedData, createDefaultSettings } from './defaults';
import { isValidHHMM } from './dnd';
import type { AppSettings, PersistedAppData, PresetPlan, SessionRecord } from './types';

export interface BackupEnvelope {
  format: 'am-reminder-backup';
  version: 2;
  exportedAt: string;
  data: PersistedAppData;
}

export type ParseBackupResult =
  | { ok: true; data: PersistedAppData }
  | { ok: false; error: string };

export function sanitizePlan(raw: unknown): PresetPlan | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : null;
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim().slice(0, 32) : null;
  const workSeconds = typeof obj.workSeconds === 'number' && Number.isFinite(obj.workSeconds)
    ? Math.max(10, Math.min(240 * 60, Math.round(obj.workSeconds)))
    : null;
  const restMode = obj.restMode === 'countup' ? 'countup' : 'countdown';
  const restSeconds = typeof obj.restSeconds === 'number' && Number.isFinite(obj.restSeconds)
    ? Math.max(10, Math.min(60 * 60, Math.round(obj.restSeconds)))
    : 5 * 60;

  if (!id || !name || workSeconds === null) return null;
  return { id, name, workSeconds, restMode, restSeconds };
}

export function sanitizeSettings(raw: unknown): AppSettings {
  const fallback = createDefaultSettings();
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;

  const plansRaw = Array.isArray(obj.plans) ? obj.plans.map(sanitizePlan).filter((p): p is PresetPlan => p !== null) : [];
  const plans = plansRaw.length > 0 ? plansRaw.slice(0, 8) : fallback.plans;

  const activePlanId =
    typeof obj.activePlanId === 'string' && plans.some((p) => p.id === obj.activePlanId)
      ? obj.activePlanId
      : plans[0].id;

  const dndRaw = obj.dnd && typeof obj.dnd === 'object' ? (obj.dnd as Record<string, unknown>) : {};
  const desktopRaw = obj.desktop && typeof obj.desktop === 'object' ? (obj.desktop as Record<string, unknown>) : {};
  const posRaw = desktopRaw.miniPosition;
  const miniPosition =
    posRaw &&
    typeof posRaw === 'object' &&
    typeof (posRaw as Record<string, unknown>).x === 'number' &&
    typeof (posRaw as Record<string, unknown>).y === 'number'
      ? { x: Math.round((posRaw as { x: number }).x), y: Math.round((posRaw as { y: number }).y) }
      : null;

  return {
    schemaVersion: 2,
    theme: obj.theme === 'light' || obj.theme === 'dark' || obj.theme === 'system' ? obj.theme : fallback.theme,
    activePlanId,
    plans,
    dailyGoalMinutes:
      typeof obj.dailyGoalMinutes === 'number' && Number.isFinite(obj.dailyGoalMinutes)
        ? Math.max(15, Math.min(720, Math.round(obj.dailyGoalMinutes)))
        : fallback.dailyGoalMinutes,
    notificationsEnabled:
      typeof obj.notificationsEnabled === 'boolean' ? obj.notificationsEnabled : fallback.notificationsEnabled,
    soundEnabled: typeof obj.soundEnabled === 'boolean' ? obj.soundEnabled : fallback.soundEnabled,
    soundId: typeof obj.soundId === 'string' && obj.soundId.trim() ? obj.soundId : fallback.soundId,
    snoozeMinutes:
      typeof obj.snoozeMinutes === 'number' && Number.isFinite(obj.snoozeMinutes)
        ? Math.max(1, Math.min(30, Math.round(obj.snoozeMinutes)))
        : fallback.snoozeMinutes,
    breakOverlayEnabled:
      typeof obj.breakOverlayEnabled === 'boolean' ? obj.breakOverlayEnabled : fallback.breakOverlayEnabled,
    breakTipsEnabled: typeof obj.breakTipsEnabled === 'boolean' ? obj.breakTipsEnabled : fallback.breakTipsEnabled,
    dnd: {
      enabled: typeof dndRaw.enabled === 'boolean' ? dndRaw.enabled : fallback.dnd.enabled,
      startTime:
        typeof dndRaw.startTime === 'string' && isValidHHMM(dndRaw.startTime)
          ? dndRaw.startTime
          : fallback.dnd.startTime,
      endTime:
        typeof dndRaw.endTime === 'string' && isValidHHMM(dndRaw.endTime) ? dndRaw.endTime : fallback.dnd.endTime,
    },
    desktop: {
      minimizeToTrayOnClose:
        typeof desktopRaw.minimizeToTrayOnClose === 'boolean'
          ? desktopRaw.minimizeToTrayOnClose
          : fallback.desktop.minimizeToTrayOnClose,
      autoStart: typeof desktopRaw.autoStart === 'boolean' ? desktopRaw.autoStart : fallback.desktop.autoStart,
      miniAlwaysOnTop:
        typeof desktopRaw.miniAlwaysOnTop === 'boolean'
          ? desktopRaw.miniAlwaysOnTop
          : fallback.desktop.miniAlwaysOnTop,
      pauseOnLock:
        typeof desktopRaw.pauseOnLock === 'boolean' ? desktopRaw.pauseOnLock : fallback.desktop.pauseOnLock,
      idleAction:
        desktopRaw.idleAction === 'none' || desktopRaw.idleAction === 'pause' || desktopRaw.idleAction === 'reset'
          ? desktopRaw.idleAction
          : fallback.desktop.idleAction,
      idleThresholdMinutes:
        typeof desktopRaw.idleThresholdMinutes === 'number' && Number.isFinite(desktopRaw.idleThresholdMinutes)
          ? Math.max(1, Math.min(60, Math.round(desktopRaw.idleThresholdMinutes)))
          : fallback.desktop.idleThresholdMinutes,
      miniPosition,
    },
  };
}

export function sanitizeSessions(raw: unknown): SessionRecord[] {
  if (!Array.isArray(raw)) return [];
  const valid: SessionRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id ? obj.id : null;
    const type = obj.type === 'work' || obj.type === 'rest' ? obj.type : null;
    const startedAt = typeof obj.startedAt === 'number' && Number.isFinite(obj.startedAt) ? obj.startedAt : null;
    const endedAt = typeof obj.endedAt === 'number' && Number.isFinite(obj.endedAt) ? obj.endedAt : null;
    const durationSeconds =
      typeof obj.durationSeconds === 'number' && Number.isFinite(obj.durationSeconds)
        ? Math.max(0, Math.round(obj.durationSeconds))
        : null;
    const status =
      obj.status === 'completed' || obj.status === 'skipped' || obj.status === 'reset-partial'
        ? obj.status
        : 'completed';
    const planId = typeof obj.planId === 'string' ? obj.planId : 'unknown';
    const planName = typeof obj.planName === 'string' ? obj.planName : '专注方案';

    if (!id || !type || startedAt === null || endedAt === null || durationSeconds === null) continue;
    valid.push({ id, type, startedAt, endedAt, durationSeconds, status, planId, planName });
  }
  return valid.slice(-5000);
}

export function sanitizePersistedData(raw: unknown): PersistedAppData {
  if (!raw || typeof raw !== 'object') return createDefaultPersistedData();
  const obj = raw as Record<string, unknown>;
  return {
    settings: sanitizeSettings(obj.settings),
    sessions: sanitizeSessions(obj.sessions),
  };
}

export function serializeBackup(data: PersistedAppData): string {
  const envelope: BackupEnvelope = {
    format: 'am-reminder-backup',
    version: 2,
    exportedAt: new Date().toISOString(),
    data,
  };
  return JSON.stringify(envelope, null, 2);
}

export function parseBackup(jsonText: string): ParseBackupResult {
  try {
    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: '备份文件格式无效' };
    }
    if (parsed.format !== 'am-reminder-backup' || parsed.version !== 2 || !parsed.data) {
      return { ok: false, error: '不是有效的 AM提醒器 v2 备份文件' };
    }
    return {
      ok: true,
      data: sanitizePersistedData(parsed.data),
    };
  } catch {
    return { ok: false, error: 'JSON 解析失败，请检查文件是否损坏' };
  }
}
