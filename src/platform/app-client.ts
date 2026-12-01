import type { AppBootstrapState, TimerAction, WindowCommand } from '../shared/ipc';
import type { AppSettings, CustomSoundMeta } from '../shared/types';
import { AudioStore } from './audio-store';
import { SoundEngine } from './sound-engine';
import { WebPlatformRuntime } from './web-platform-runtime';

export interface ClientSnapshot extends AppBootstrapState {
  customSounds: CustomSoundMeta[];
}

export class AppClient {
  private readonly audioStore = new AudioStore();
  private readonly soundEngine = new SoundEngine(this.audioStore);
  private webRuntime: WebPlatformRuntime | null = null;
  private state: ClientSnapshot | null = null;
  private readonly listeners = new Set<(snap: ClientSnapshot) => void>();
  private cleanups: Array<() => void> = [];

  public async init(): Promise<ClientSnapshot> {
    const customSounds = await this.audioStore.list().catch(() => []);

    if (window.electronAPI) {
      const boot = await window.electronAPI.getBootstrap();
      this.state = { ...boot, customSounds };

      const unsubSync = window.electronAPI.onStateSync((next) => {
        if (!this.state) return;
        this.state = { ...next, customSounds: this.state.customSounds };
        this.notify();
      });

      const unsubAudio = window.electronAPI.onAudioCommand((cmd) => {
        if (cmd.action === 'play') {
          void this.soundEngine.play(cmd.soundId);
        } else {
          this.soundEngine.stop();
        }
      });

      this.cleanups.push(unsubSync, unsubAudio);
      return this.state;
    }

    this.webRuntime = new WebPlatformRuntime(this.soundEngine, (next) => {
      const sounds = this.state?.customSounds ?? customSounds;
      this.state = { ...next, customSounds: sounds };
      this.notify();
    });

    const boot = await this.webRuntime.init();
    this.state = { ...boot, customSounds };
    return this.state;
  }

  public dispose(): void {
    for (const off of this.cleanups) off();
    this.cleanups = [];
    this.webRuntime?.dispose();
    this.soundEngine.stop();
  }

  public subscribe(listener: (snap: ClientSnapshot) => void): () => void {
    this.listeners.add(listener);
    if (this.state) listener(this.state);
    return () => this.listeners.delete(listener);
  }

  public async dispatchTimer(action: TimerAction): Promise<void> {
    if (window.electronAPI) {
      await window.electronAPI.timerAction(action);
      return;
    }
    await this.webRuntime?.dispatch(action);
  }

  public async updateSettings(next: AppSettings): Promise<void> {
    if (window.electronAPI) {
      await window.electronAPI.updateSettings(next);
      return;
    }
    await this.webRuntime?.updateSettings(next);
  }

  public async windowCommand(cmd: WindowCommand): Promise<void> {
    if (window.electronAPI) {
      await window.electronAPI.windowCommand(cmd);
    }
  }

  public async addCustomSound(file: File): Promise<CustomSoundMeta> {
    const meta = await this.audioStore.save(file);
    const customSounds = await this.audioStore.list().catch(() => []);
    if (this.state) {
      this.state = { ...this.state, customSounds };
      this.notify();
    }
    return meta;
  }

  public async deleteCustomSound(id: string): Promise<void> {
    await this.audioStore.remove(id);
    const customSounds = await this.audioStore.list().catch(() => []);
    if (this.state) {
      this.state = { ...this.state, customSounds };
      if (this.state.settings.soundId === id) {
        await this.updateSettings({ ...this.state.settings, soundId: 'gentle' });
      } else {
        this.notify();
      }
    }
  }

  public async previewSound(soundId: string): Promise<void> {
    await this.soundEngine.play(soundId);
  }

  public stopSound(): void {
    this.soundEngine.stop();
  }

  public async exportBackupJson(): Promise<string> {
    if (window.electronAPI) {
      return window.electronAPI.exportBackup();
    }
    return this.webRuntime ? this.webRuntime.exportBackup() : '{}';
  }

  public async importBackupJson(jsonText: string): Promise<{ ok: boolean; error?: string }> {
    if (window.electronAPI) {
      const res = await window.electronAPI.importBackup(jsonText);
      return { ok: res.ok, error: res.error };
    }
    if (!this.webRuntime) return { ok: false, error: '运行时未就绪' };
    const res = await this.webRuntime.importBackup(jsonText);
    return { ok: res.ok, error: res.error };
  }

  public async resetAllData(): Promise<void> {
    this.soundEngine.stop();
    await this.audioStore.clearAll().catch(() => undefined);
    if (window.electronAPI) {
      const boot = await window.electronAPI.resetAllData();
      this.state = { ...boot, customSounds: [] };
      this.notify();
      return;
    }
    if (this.webRuntime) {
      const boot = await this.webRuntime.resetAllData();
      this.state = { ...boot, customSounds: [] };
      this.notify();
    }
  }

  private notify(): void {
    if (!this.state) return;
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }
}
