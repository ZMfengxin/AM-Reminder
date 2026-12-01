import { contextBridge, ipcRenderer } from 'electron';
import type { AppBootstrapState, AudioCommand, ElectronBridgeAPI, TimerAction, WindowCommand } from '../src/shared/ipc';
import type { AppSettings } from '../src/shared/types';

const api: ElectronBridgeAPI = {
  getBootstrap: () => ipcRenderer.invoke('app:bootstrap'),
  timerAction: (action: TimerAction) => ipcRenderer.invoke('timer:action', action),
  updateSettings: (settings: AppSettings) => ipcRenderer.invoke('settings:update', settings),
  importBackup: (jsonText: string) => ipcRenderer.invoke('backup:import', jsonText),
  exportBackup: () => ipcRenderer.invoke('backup:export'),
  resetAllData: () => ipcRenderer.invoke('data:reset'),
  windowCommand: (cmd: WindowCommand) => ipcRenderer.invoke('window:command', cmd),
  saveCustomSound: (name: string, mimeType: string, bytes: Uint8Array) =>
    ipcRenderer.invoke('sound:save', name, mimeType, bytes),
  listCustomSounds: () => ipcRenderer.invoke('sound:list'),
  readCustomSound: (id: string) => ipcRenderer.invoke('sound:read', id),
  deleteCustomSound: (id: string) => ipcRenderer.invoke('sound:delete', id),
  clearCustomSounds: () => ipcRenderer.invoke('sound:clear'),
  onStateSync: (cb: (state: AppBootstrapState) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, state: AppBootstrapState) => cb(state);
    ipcRenderer.on('app:state-sync', listener);
    return () => ipcRenderer.removeListener('app:state-sync', listener);
  },
  onAudioCommand: (cb: (cmd: AudioCommand) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, cmd: AudioCommand) => cb(cmd);
    ipcRenderer.on('audio:command', listener);
    return () => ipcRenderer.removeListener('audio:command', listener);
  },
};

contextBridge.exposeInMainWorld('electronAPI', api);
