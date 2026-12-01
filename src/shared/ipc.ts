import type { AppSettings, CustomSoundMeta, PersistedAppData, SessionRecord, TimerSnapshot } from './types';

export type TimerAction =
  | { type: 'start' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'toggle' }
  | { type: 'start-rest' }
  | { type: 'snooze'; minutes?: number }
  | { type: 'skip' }
  | { type: 'reset' }
  | { type: 'switch-plan'; planId: string };

export type WindowCommand =
  | 'minimize'
  | 'close'
  | 'open-mini'
  | 'open-main'
  | 'dismiss-overlay'
  | 'quit';

export type PlatformKind = 'electron' | 'android' | 'web';

export interface AppBootstrapState {
  platform: PlatformKind;
  settings: AppSettings;
  sessions: SessionRecord[];
  snapshot: TimerSnapshot;
}

export type AudioCommand =
  | { action: 'play'; soundId: string }
  | { action: 'stop' };

export interface ElectronBridgeAPI {
  getBootstrap: () => Promise<AppBootstrapState>;
  timerAction: (action: TimerAction) => Promise<void>;
  updateSettings: (settings: AppSettings) => Promise<AppSettings>;
  importBackup: (jsonText: string) => Promise<{ ok: boolean; error?: string; data?: PersistedAppData }>;
  exportBackup: () => Promise<string>;
  resetAllData: () => Promise<AppBootstrapState>;
  windowCommand: (cmd: WindowCommand) => Promise<void>;
  saveCustomSound: (name: string, mimeType: string, bytes: Uint8Array) => Promise<CustomSoundMeta>;
  listCustomSounds: () => Promise<CustomSoundMeta[]>;
  readCustomSound: (id: string) => Promise<{ mimeType: string; bytes: Uint8Array } | null>;
  deleteCustomSound: (id: string) => Promise<void>;
  clearCustomSounds: () => Promise<void>;
  onStateSync: (cb: (state: AppBootstrapState) => void) => () => void;
  onAudioCommand: (cb: (cmd: AudioCommand) => void) => () => void;
}

declare global {
  interface Window {
    electronAPI?: ElectronBridgeAPI;
  }
}
