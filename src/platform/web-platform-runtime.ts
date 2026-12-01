import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Preferences } from '@capacitor/preferences';
import { parseBackup, sanitizePersistedData, serializeBackup } from '../shared/backup';
import { createDefaultPersistedData } from '../shared/defaults';
import type { AppBootstrapState, PlatformKind, TimerAction } from '../shared/ipc';
import { TimerCore } from '../shared/timer-core';
import type { AppSettings, PersistedAppData, SessionRecord, TimerEvent } from '../shared/types';
import type { SoundEngine } from './sound-engine';

const STORAGE_KEY = 'am_reminder_v2_data';
const NOTIFICATION_CHANNEL_ID = 'am_reminder_breaks';

function detectPlatform(): PlatformKind {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    return 'android';
  }
  return 'web';
}

function makeSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `ses_${crypto.randomUUID().slice(0, 10)}`;
  }
  return `ses_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export class WebPlatformRuntime {
  private readonly platform: PlatformKind;
  private readonly soundEngine: SoundEngine;
  private readonly onStateChange: (state: AppBootstrapState) => void;
  private data: PersistedAppData = createDefaultPersistedData();
  private core!: TimerCore;
  private tickHandle: number | null = null;
  private cleanupListeners: Array<() => void> = [];

  constructor(soundEngine: SoundEngine, onStateChange: (state: AppBootstrapState) => void) {
    this.platform = detectPlatform();
    this.soundEngine = soundEngine;
    this.onStateChange = onStateChange;
  }

  public async init(): Promise<AppBootstrapState> {
    this.data = await this.loadData();
    const activePlan = this.getActivePlan();

    this.core = new TimerCore({
      plan: activePlan,
      dnd: this.data.settings.dnd,
      snoozeMinutes: this.data.settings.snoozeMinutes,
      onEvent: (ev) => this.handleTimerEvent(ev),
    });

    await this.setupPlatformNotifications();
    this.setupLifecycleListeners();

    this.tickHandle = window.setInterval(() => {
      if (this.core.tick()) {
        this.emit();
      }
    }, 250);

    return this.getState();
  }

  public dispose(): void {
    if (this.tickHandle !== null) {
      window.clearInterval(this.tickHandle);
      this.tickHandle = null;
    }
    for (const off of this.cleanupListeners) {
      off();
    }
    this.cleanupListeners = [];
  }

  public getState(): AppBootstrapState {
    return {
      platform: this.platform,
      settings: this.data.settings,
      sessions: this.data.sessions,
      snapshot: this.core.getSnapshot(),
    };
  }

  public async dispatch(action: TimerAction): Promise<void> {
    if (action.type === 'start' || action.type === 'toggle' || action.type === 'start-rest' || action.type === 'snooze') {
      this.soundEngine.unlock();
    }

    if (action.type === 'start' || action.type === 'toggle' || action.type === 'skip' || action.type === 'reset') {
      this.soundEngine.stop();
    }

    switch (action.type) {
      case 'start':
        this.core.start();
        break;
      case 'pause':
        this.core.pause('manual');
        break;
      case 'resume':
        this.core.resume();
        break;
      case 'toggle':
        this.core.togglePause();
        break;
      case 'start-rest':
        this.core.startRest();
        break;
      case 'snooze':
        this.core.snooze(action.minutes ?? this.data.settings.snoozeMinutes);
        break;
      case 'skip':
        this.core.skip();
        break;
      case 'reset':
        this.core.reset();
        break;
      case 'switch-plan': {
        const plan = this.data.settings.plans.find((p) => p.id === action.planId);
        if (plan) {
          this.data.settings = { ...this.data.settings, activePlanId: plan.id };
          this.core.switchPlanNow(plan);
          await this.saveData();
        }
        break;
      }
    }

    await this.syncBackgroundNotification();
    this.emit();
  }

  public async updateSettings(next: AppSettings): Promise<AppSettings> {
    const sanitized = sanitizePersistedData({ settings: next, sessions: this.data.sessions }).settings;
    this.data = { ...this.data, settings: sanitized };
    this.core.updateConfig(this.getActivePlan(), sanitized.dnd, sanitized.snoozeMinutes);
    await this.saveData();
    this.emit();
    return sanitized;
  }

  public exportBackup(): string {
    return serializeBackup(this.data);
  }

  public async importBackup(jsonText: string): Promise<{ ok: boolean; error?: string; data?: PersistedAppData }> {
    const parsed = parseBackup(jsonText);
    if (!parsed.ok) return parsed;
    this.data = parsed.data;
    this.core.switchPlanNow(this.getActivePlan());
    this.core.updateConfig(this.getActivePlan(), this.data.settings.dnd, this.data.settings.snoozeMinutes);
    await this.saveData();
    this.emit();
    return { ok: true, data: this.data };
  }

  public async resetAllData(): Promise<AppBootstrapState> {
    this.data = createDefaultPersistedData();
    await this.clearStorage();
    this.core.switchPlanNow(this.getActivePlan());
    this.core.updateConfig(this.getActivePlan(), this.data.settings.dnd, this.data.settings.snoozeMinutes);
    await this.cancelAndroidNotifications();
    this.emit();
    return this.getState();
  }

  private emit(): void {
    this.onStateChange(this.getState());
  }

  private getActivePlan() {
    return (
      this.data.settings.plans.find((p) => p.id === this.data.settings.activePlanId) ?? this.data.settings.plans[0]
    );
  }

  private handleTimerEvent(ev: TimerEvent): void {
    if (ev.type === 'work_completed') {
      this.appendSession({
        id: makeSessionId(),
        type: 'work',
        startedAt: ev.startedAt,
        endedAt: ev.endedAt,
        durationSeconds: ev.durationSeconds,
        status: 'completed',
        planId: ev.plan.id,
        planName: ev.plan.name,
      });

      if (this.data.settings.soundEnabled) {
        void this.soundEngine.play(this.data.settings.soundId);
      }

      if (this.data.settings.notificationsEnabled && this.platform === 'web' && 'Notification' in window) {
        if (Notification.permission === 'granted') {
          new Notification('专注结束 · 该起身休息了', {
            body: `已完成 ${Math.round(ev.durationSeconds / 60)} 分钟「${ev.plan.name}」`,
          });
        }
      }
    } else if (ev.type === 'work_partial') {
      this.appendSession({
        id: makeSessionId(),
        type: 'work',
        startedAt: ev.startedAt,
        endedAt: ev.endedAt,
        durationSeconds: ev.durationSeconds,
        status: ev.status,
        planId: ev.plan.id,
        planName: ev.plan.name,
      });
    } else if (ev.type === 'rest_completed') {
      this.appendSession({
        id: makeSessionId(),
        type: 'rest',
        startedAt: ev.startedAt,
        endedAt: ev.endedAt,
        durationSeconds: ev.durationSeconds,
        status: ev.status,
        planId: ev.plan.id,
        planName: ev.plan.name,
      });

      if (ev.status === 'completed' && this.data.settings.soundEnabled) {
        void this.soundEngine.play(this.data.settings.soundId);
      }

      if (
        ev.status === 'completed' &&
        this.data.settings.notificationsEnabled &&
        this.platform === 'web' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        new Notification('休息结束', { body: '可以开始下一轮专注了' });
      }
    }
  }

  private appendSession(record: SessionRecord): void {
    this.data = {
      ...this.data,
      sessions: [...this.data.sessions, record].slice(-5000),
    };
    void this.saveData();
  }

  private async setupPlatformNotifications(): Promise<void> {
    if (this.platform === 'android') {
      try {
        const perm = await LocalNotifications.checkPermissions();
        if (perm.display !== 'granted') {
          await LocalNotifications.requestPermissions();
        }
        await LocalNotifications.createChannel({
          id: NOTIFICATION_CHANNEL_ID,
          name: '专注与休息提醒',
          description: '到点提醒起身活动或继续下一轮专注',
          importance: 4,
          visibility: 1,
        });
        const handle = await LocalNotifications.addListener('localNotificationActionPerformed', () => {
          this.core.restoreFromBackground();
          this.emit();
        });
        this.cleanupListeners.push(() => void handle.remove());
      } catch (err) {
        console.error('Android notification setup failed:', err);
      }
    } else if ('Notification' in window && Notification.permission === 'default') {
      void Notification.requestPermission();
    }
  }

  private setupLifecycleListeners(): void {
    const onVisChange = () => {
      if (document.visibilityState === 'visible') {
        this.core.restoreFromBackground();
        void this.cancelAndroidNotifications();
        this.emit();
      } else {
        void this.syncBackgroundNotification();
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    this.cleanupListeners.push(() => document.removeEventListener('visibilitychange', onVisChange));

    if (this.platform === 'android') {
      void CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          this.core.restoreFromBackground();
          void this.cancelAndroidNotifications();
          this.emit();
        } else {
          void this.syncBackgroundNotification();
        }
      }).then((h) => this.cleanupListeners.push(() => void h.remove()));
    }
  }

  private async syncBackgroundNotification(): Promise<void> {
    if (this.platform !== 'android') return;
    await this.cancelAndroidNotifications();
    if (!this.data.settings.notificationsEnabled) return;

    const snap = this.core.getSnapshot();
    if (snap.state !== 'running' || !snap.phaseEndAt) return;

    const title = snap.phase === 'work' ? '专注结束 · 该起身休息了' : '休息结束';
    const body =
      snap.phase === 'work'
        ? `已完成「${snap.activePlan.name}」，起来活动远眺一下吧！`
        : '休息完成，准备开始下一轮专注';

    try {
      await LocalNotifications.schedule({
        notifications: [
          {
            id: 101,
            title,
            body,
            channelId: NOTIFICATION_CHANNEL_ID,
            schedule: { at: new Date(snap.phaseEndAt), allowWhileIdle: true },
            sound: this.data.settings.soundEnabled ? 'default' : undefined,
            smallIcon: 'ic_stat_icon',
            largeIcon: 'ic_launcher',
          },
        ],
      });
    } catch (err) {
      console.error('Schedule Android notification failed:', err);
    }
  }

  private async cancelAndroidNotifications(): Promise<void> {
    if (this.platform !== 'android') return;
    try {
      const pending = await LocalNotifications.getPending();
      if (pending.notifications.length > 0) {
        await LocalNotifications.cancel(pending);
      }
    } catch {
      // Ignore cancel errors
    }
  }

  private async loadData(): Promise<PersistedAppData> {
    try {
      let raw: string | null = null;
      if (this.platform === 'android') {
        const res = await Preferences.get({ key: STORAGE_KEY });
        raw = res.value;
      } else {
        raw = localStorage.getItem(STORAGE_KEY);
      }
      if (!raw) return createDefaultPersistedData();
      return sanitizePersistedData(JSON.parse(raw));
    } catch {
      return createDefaultPersistedData();
    }
  }

  private async saveData(): Promise<void> {
    const encoded = JSON.stringify(this.data);
    try {
      if (this.platform === 'android') {
        await Preferences.set({ key: STORAGE_KEY, value: encoded });
      } else {
        localStorage.setItem(STORAGE_KEY, encoded);
      }
    } catch (err) {
      console.error('Failed to persist data:', err);
    }
  }

  private async clearStorage(): Promise<void> {
    try {
      if (this.platform === 'android') {
        await Preferences.remove({ key: STORAGE_KEY });
      }
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}
