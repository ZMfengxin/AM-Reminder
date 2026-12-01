import crypto from 'node:crypto';
import path from 'node:path';
import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  Notification,
  powerMonitor,
  screen,
  Tray,
} from 'electron';
import { parseBackup, sanitizeSettings, serializeBackup } from '../src/shared/backup';
import type { AppBootstrapState, AudioCommand, TimerAction, WindowCommand } from '../src/shared/ipc';
import { formatClock } from '../src/shared/stats';
import { TimerCore } from '../src/shared/timer-core';
import type { AppSettings, PersistedAppData, SessionRecord, TimerEvent, WindowViewMode } from '../src/shared/types';
import { ElectronSoundStore } from './sound-store';
import { ElectronDataStore } from './storage';

// Optional isolated userData directory for automated verification runs
if (process.env.AM_REMINDER_USER_DATA_DIR) {
  app.setPath('userData', process.env.AM_REMINDER_USER_DATA_DIR);
}

const singleLock = app.requestSingleInstanceLock();
if (!singleLock) {
  app.quit();
}

let dataStore: ElectronDataStore;
let soundStore: ElectronSoundStore;
let appData: PersistedAppData;
let core: TimerCore;

let mainWindow: BrowserWindow | null = null;
let miniWindow: BrowserWindow | null = null;
let overlayWindow: BrowserWindow | null = null;
let tray: Tray | null = null;

let isQuitting = false;
let overlayKeepDuringRest = false;
let lastTrayIconKey = '';
let lastTrayMenuSignature = '';
let miniMoveSaveTimer: NodeJS.Timeout | null = null;

const trayIcons: Record<string, Electron.NativeImage> = {};

function assetPath(...segments: string[]): string {
  return path.join(__dirname, '../../assets', ...segments);
}

function preloadPath(): string {
  return path.join(__dirname, 'preload.js');
}

function getActivePlan() {
  return appData.settings.plans.find((p) => p.id === appData.settings.activePlanId) ?? appData.settings.plans[0];
}

function getBootstrapState(): AppBootstrapState {
  return {
    platform: 'electron',
    settings: appData.settings,
    sessions: appData.sessions,
    snapshot: core.getSnapshot(),
  };
}

function loadRendererUrl(win: BrowserWindow, mode: WindowViewMode): void {
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void win.loadURL(`${devUrl}/?mode=${mode}`);
  } else {
    void win.loadFile(path.join(__dirname, '../../www/index.html'), { search: `mode=${mode}` });
  }
}

function sendAudioCommand(cmd: AudioCommand): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('audio:command', cmd);
  }
}

function broadcastState(): void {
  const payload = getBootstrapState();
  for (const win of [mainWindow, miniWindow, overlayWindow]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send('app:state-sync', payload);
    }
  }
  updateTrayAppearance();
}

function loadTrayIcons(): void {
  const keys = ['idle', 'focus', 'rest', 'paused'] as const;
  for (const key of keys) {
    const img = nativeImage.createFromPath(assetPath(`tray-${key}.png`));
    trayIcons[key] = img;
  }
}

function resolveTrayStateKey(): 'idle' | 'focus' | 'rest' | 'paused' {
  const snap = core.getSnapshot();
  if (snap.state === 'running') {
    return snap.phase === 'rest' ? 'rest' : 'focus';
  }
  if (snap.state === 'paused' || snap.state === 'dnd_paused' || snap.state === 'break_pending') {
    return 'paused';
  }
  return 'idle';
}

function buildTrayTooltip(): string {
  const snap = core.getSnapshot();
  const displaySeconds =
    snap.phase === 'rest' && snap.restMode === 'countup' ? snap.elapsedSeconds : snap.remainingSeconds;
  const clock = formatClock(displaySeconds);

  if (snap.state === 'break_pending') return `AM提醒器 · 休息待确认 (${snap.activePlan.name})`;
  if (snap.state === 'dnd_paused') return `AM提醒器 · 勿扰暂停 (${clock})`;
  if (snap.state === 'paused') return `AM提醒器 · 已暂停 (${clock})`;
  if (snap.state === 'running') {
    const label = snap.phase === 'rest' ? '休息中' : snap.isSnoozed ? '延后计时' : '专注中';
    return `AM提醒器 · ${label} ${clock}`;
  }
  return `AM提醒器 · 待机 (${snap.activePlan.name})`;
}

function updateTrayAppearance(): void {
  if (!tray) return;

  const iconKey = resolveTrayStateKey();
  if (iconKey !== lastTrayIconKey && trayIcons[iconKey]) {
    tray.setImage(trayIcons[iconKey]);
    lastTrayIconKey = iconKey;
  }

  tray.setToolTip(buildTrayTooltip());

  const snap = core.getSnapshot();
  const miniVisible = Boolean(miniWindow && !miniWindow.isDestroyed() && miniWindow.isVisible());
  const sig = `${snap.state}:${snap.phase}:${snap.isSnoozed}:${miniVisible}`;
  if (sig === lastTrayMenuSignature) return;
  lastTrayMenuSignature = sig;

  const menuTemplate: Electron.MenuItemConstructorOptions[] = [
    {
      label: buildTrayTooltip(),
      enabled: false,
    },
    { type: 'separator' },
  ];

  if (snap.state === 'break_pending') {
    menuTemplate.push(
      {
        label: '开始休息',
        click: () => handleTimerAction({ type: 'start-rest' }),
      },
      {
        label: `延后 ${appData.settings.snoozeMinutes} 分钟`,
        click: () => handleTimerAction({ type: 'snooze' }),
      },
      {
        label: '跳过本次休息',
        click: () => handleTimerAction({ type: 'skip' }),
      },
    );
  } else if (snap.phase === 'rest' && snap.state === 'running') {
    menuTemplate.push({
      label: '结束休息',
      click: () => handleTimerAction({ type: 'skip' }),
    });
  } else if (snap.state === 'running') {
    menuTemplate.push(
      {
        label: '暂停计时',
        click: () => handleTimerAction({ type: 'pause' }),
      },
      {
        label: '跳过当前阶段',
        click: () => handleTimerAction({ type: 'skip' }),
      },
    );
  } else {
    menuTemplate.push({
      label: snap.state === 'paused' || snap.state === 'dnd_paused' ? '继续计时' : '开始专注',
      click: () => handleTimerAction({ type: 'start' }),
    });
  }

  menuTemplate.push(
    { type: 'separator' },
    {
      label: '打开主窗口',
      click: () => showMainWindow(),
    },
    {
      label: miniVisible ? '隐藏迷你小组件' : '打开迷你小组件',
      click: () => {
        if (miniVisible) {
          miniWindow?.hide();
          showMainWindow();
        } else {
          openMiniWindow();
        }
      },
    },
    { type: 'separator' },
    {
      label: '完全退出',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  );

  tray.setContextMenu(Menu.buildFromTemplate(menuTemplate));
}

function createTray(): void {
  loadTrayIcons();
  tray = new Tray(trayIcons.idle);
  tray.on('click', () => {
    if (miniWindow && !miniWindow.isDestroyed() && miniWindow.isVisible()) {
      miniWindow.focus();
    } else {
      showMainWindow();
    }
  });
  updateTrayAppearance();
}

function resolveIsDark(theme: AppSettings['theme']): boolean {
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
  return nativeTheme.shouldUseDarkColors;
}

function createMainWindow(): void {
  if (mainWindow && !mainWindow.isDestroyed()) return;

  const isDark = resolveIsDark(appData.settings.theme);

  mainWindow = new BrowserWindow({
    width: 400,
    height: 660,
    minWidth: 360,
    minHeight: 540,
    frame: false,
    resizable: true,
    backgroundColor: isDark ? '#1c1e22' : '#f7f8fa',
    icon: assetPath('icon.png'),
    show: false,
    webPreferences: {
      preload: preloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed() && !process.argv.includes('--hidden')) {
      mainWindow.show();
    }
  });

  mainWindow.on('close', (e) => {
    if (!isQuitting && appData.settings.desktop.minimizeToTrayOnClose) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  loadRendererUrl(mainWindow, 'main');
}

function showMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
  }
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  if (miniWindow && !miniWindow.isDestroyed() && miniWindow.isVisible()) {
    miniWindow.hide();
    updateTrayAppearance();
  }
}

function clampPositionToDisplays(pos: { x: number; y: number } | null, width: number, height: number): { x: number; y: number } {
  const primary = screen.getPrimaryDisplay().workArea;
  if (!pos) {
    return {
      x: primary.x + primary.width - width - 24,
      y: primary.y + primary.height - height - 24,
    };
  }
  const matched = screen.getDisplayNearestPoint(pos).workArea;
  return {
    x: Math.max(matched.x, Math.min(pos.x, matched.x + matched.width - width)),
    y: Math.max(matched.y, Math.min(pos.y, matched.y + matched.height - height)),
  };
}

function openMiniWindow(): void {
  const width = 280;
  const height = 116;

  if (!miniWindow || miniWindow.isDestroyed()) {
    const pos = clampPositionToDisplays(appData.settings.desktop.miniPosition, width, height);
    miniWindow = new BrowserWindow({
      width,
      height,
      x: pos.x,
      y: pos.y,
      frame: false,
      transparent: true,
      resizable: false,
      maximizable: false,
      minimizable: false,
      skipTaskbar: true,
      alwaysOnTop: appData.settings.desktop.miniAlwaysOnTop,
      icon: assetPath('icon.png'),
      webPreferences: {
        preload: preloadPath(),
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false,
      },
    });

    if (appData.settings.desktop.miniAlwaysOnTop) {
      miniWindow.setAlwaysOnTop(true, 'floating');
    }

    miniWindow.on('moved', () => {
      if (!miniWindow || miniWindow.isDestroyed()) return;
      const [x, y] = miniWindow.getPosition();
      if (miniMoveSaveTimer) clearTimeout(miniMoveSaveTimer);
      miniMoveSaveTimer = setTimeout(() => {
        appData = {
          ...appData,
          settings: {
            ...appData.settings,
            desktop: {
              ...appData.settings.desktop,
              miniPosition: { x, y },
            },
          },
        };
        dataStore.save(appData);
      }, 300);
    });

    miniWindow.on('closed', () => {
      miniWindow = null;
      updateTrayAppearance();
    });

    loadRendererUrl(miniWindow, 'mini');
  } else {
    miniWindow.setAlwaysOnTop(appData.settings.desktop.miniAlwaysOnTop, 'floating');
    miniWindow.show();
    miniWindow.focus();
  }

  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()) {
    mainWindow.hide();
  }
  updateTrayAppearance();
}

function openOverlayWindow(): void {
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.show();
    overlayWindow.focus();
    return;
  }

  const targetDisplay = mainWindow && !mainWindow.isDestroyed()
    ? screen.getDisplayMatching(mainWindow.getBounds())
    : screen.getPrimaryDisplay();
  const bounds = targetDisplay.bounds;

  overlayWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: true,
    icon: assetPath('icon.png'),
    webPreferences: {
      preload: preloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  overlayWindow.setAlwaysOnTop(true, 'screen-saver');
  overlayWindow.on('closed', () => {
    overlayWindow = null;
  });

  loadRendererUrl(overlayWindow, 'overlay');
}

function closeOverlayWindow(): void {
  overlayKeepDuringRest = false;
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.close();
    overlayWindow = null;
  }
}

function appendSession(record: SessionRecord): void {
  appData = {
    ...appData,
    sessions: [...appData.sessions, record].slice(-5000),
  };
  dataStore.save(appData);
}

function showDesktopNotification(title: string, body: string): void {
  if (!appData.settings.notificationsEnabled || !Notification.isSupported()) return;
  const note = new Notification({
    title,
    body,
    icon: assetPath('icon.png'),
  });
  note.on('click', () => {
    if (core.getSnapshot().state === 'break_pending' && appData.settings.breakOverlayEnabled) {
      openOverlayWindow();
    } else {
      showMainWindow();
    }
  });
  note.show();
}

function handleTimerEvent(ev: TimerEvent): void {
  if (ev.type === 'work_completed') {
    appendSession({
      id: `ses_${crypto.randomBytes(5).toString('hex')}`,
      type: 'work',
      startedAt: ev.startedAt,
      endedAt: ev.endedAt,
      durationSeconds: ev.durationSeconds,
      status: 'completed',
      planId: ev.plan.id,
      planName: ev.plan.name,
    });

    if (appData.settings.soundEnabled) {
      sendAudioCommand({ action: 'play', soundId: appData.settings.soundId });
    }

    showDesktopNotification(
      '专注结束 · 该起身休息了',
      `已完成 ${Math.round(ev.durationSeconds / 60)} 分钟「${ev.plan.name}」，起来活动远眺一下吧。`,
    );

    if (appData.settings.breakOverlayEnabled) {
      overlayKeepDuringRest = true;
      openOverlayWindow();
    }
    broadcastState();
    return;
  }

  if (ev.type === 'work_partial') {
    appendSession({
      id: `ses_${crypto.randomBytes(5).toString('hex')}`,
      type: 'work',
      startedAt: ev.startedAt,
      endedAt: ev.endedAt,
      durationSeconds: ev.durationSeconds,
      status: ev.status,
      planId: ev.plan.id,
      planName: ev.plan.name,
    });
    return;
  }

  if (ev.type === 'rest_completed') {
    appendSession({
      id: `ses_${crypto.randomBytes(5).toString('hex')}`,
      type: 'rest',
      startedAt: ev.startedAt,
      endedAt: ev.endedAt,
      durationSeconds: ev.durationSeconds,
      status: ev.status,
      planId: ev.plan.id,
      planName: ev.plan.name,
    });

    closeOverlayWindow();

    if (ev.status === 'completed' && appData.settings.soundEnabled) {
      sendAudioCommand({ action: 'play', soundId: appData.settings.soundId });
    }
    if (ev.status === 'completed') {
      showDesktopNotification('休息结束', '状态已恢复，随时可以开始下一轮专注。');
    }
    broadcastState();
  }
}

function handleTimerAction(action: TimerAction): void {
  if (action.type === 'start' || action.type === 'toggle' || action.type === 'skip' || action.type === 'reset') {
    sendAudioCommand({ action: 'stop' });
  }

  switch (action.type) {
    case 'start':
      core.start();
      break;
    case 'pause':
      core.pause('manual');
      break;
    case 'resume':
      core.resume();
      break;
    case 'toggle':
      core.togglePause();
      break;
    case 'start-rest':
      sendAudioCommand({ action: 'stop' });
      core.startRest();
      if (!overlayKeepDuringRest) {
        closeOverlayWindow();
      }
      break;
    case 'snooze':
      sendAudioCommand({ action: 'stop' });
      closeOverlayWindow();
      core.snooze(action.minutes ?? appData.settings.snoozeMinutes);
      break;
    case 'skip':
      core.skip();
      if (core.getSnapshot().state !== 'break_pending') {
        closeOverlayWindow();
      }
      break;
    case 'reset':
      closeOverlayWindow();
      core.reset();
      break;
    case 'switch-plan': {
      const target = appData.settings.plans.find((p) => p.id === action.planId);
      if (target) {
        appData = {
          ...appData,
          settings: { ...appData.settings, activePlanId: target.id },
        };
        dataStore.save(appData);
        closeOverlayWindow();
        core.switchPlanNow(target);
      }
      break;
    }
  }

  const snap = core.getSnapshot();
  if (snap.state === 'idle' && snap.phase === 'work') {
    closeOverlayWindow();
  }

  broadcastState();
}

function syncAutoStart(enabled: boolean): void {
  if (!app.isPackaged) return;
  try {
    app.setLoginItemSettings({ openAtLogin: enabled });
  } catch (err) {
    console.error('Failed to update login item settings:', err);
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('app:bootstrap', () => getBootstrapState());

  ipcMain.handle('timer:action', (_event, action: TimerAction) => {
    handleTimerAction(action);
  });

  ipcMain.handle('settings:update', (_event, rawSettings: AppSettings) => {
    const next = sanitizeSettings(rawSettings);
    const prevAutoStart = appData.settings.desktop.autoStart;
    appData = { ...appData, settings: next };
    dataStore.save(appData);

    core.updateConfig(getActivePlan(), next.dnd, next.snoozeMinutes);
    nativeTheme.themeSource = next.theme;

    if (miniWindow && !miniWindow.isDestroyed()) {
      miniWindow.setAlwaysOnTop(next.desktop.miniAlwaysOnTop, 'floating');
    }
    if (prevAutoStart !== next.desktop.autoStart) {
      syncAutoStart(next.desktop.autoStart);
    }

    broadcastState();
    return next;
  });

  ipcMain.handle('backup:export', () => serializeBackup(appData));

  ipcMain.handle('backup:import', (_event, jsonText: string) => {
    const parsed = parseBackup(jsonText);
    if (!parsed.ok) return parsed;
    appData = parsed.data;
    dataStore.save(appData);
    closeOverlayWindow();
    core.switchPlanNow(getActivePlan());
    core.updateConfig(getActivePlan(), appData.settings.dnd, appData.settings.snoozeMinutes);
    syncAutoStart(appData.settings.desktop.autoStart);
    broadcastState();
    return { ok: true, data: appData };
  });

  ipcMain.handle('data:reset', () => {
    sendAudioCommand({ action: 'stop' });
    soundStore.clearAll();
    appData = dataStore.reset();
    closeOverlayWindow();
    core.switchPlanNow(getActivePlan());
    core.updateConfig(getActivePlan(), appData.settings.dnd, appData.settings.snoozeMinutes);
    syncAutoStart(false);
    broadcastState();
    return getBootstrapState();
  });

  ipcMain.handle('window:command', (_event, cmd: WindowCommand) => {
    switch (cmd) {
      case 'minimize':
        mainWindow?.minimize();
        break;
      case 'close':
        if (appData.settings.desktop.minimizeToTrayOnClose) {
          mainWindow?.hide();
        } else {
          isQuitting = true;
          app.quit();
        }
        break;
      case 'open-mini':
        openMiniWindow();
        break;
      case 'open-main':
        showMainWindow();
        break;
      case 'dismiss-overlay':
        closeOverlayWindow();
        break;
      case 'quit':
        isQuitting = true;
        app.quit();
        break;
    }
  });

  ipcMain.handle('sound:save', (_event, name: string, mimeType: string, bytes: Uint8Array) =>
    soundStore.save(name, mimeType, bytes),
  );
  ipcMain.handle('sound:list', () => soundStore.list());
  ipcMain.handle('sound:read', (_event, id: string) => soundStore.read(id));
  ipcMain.handle('sound:delete', (_event, id: string) => {
    soundStore.remove(id);
  });
  ipcMain.handle('sound:clear', () => {
    soundStore.clearAll();
  });
}

function setupSystemMonitors(): void {
  powerMonitor.on('lock-screen', () => {
    core.handleSystemLock(appData.settings.desktop.pauseOnLock);
    broadcastState();
  });

  powerMonitor.on('suspend', () => {
    core.handleSystemLock(appData.settings.desktop.pauseOnLock);
    broadcastState();
  });

  powerMonitor.on('unlock-screen', () => {
    core.tick();
    broadcastState();
  });

  powerMonitor.on('resume', () => {
    core.tick();
    broadcastState();
  });

  setInterval(() => {
    const idleAction = appData.settings.desktop.idleAction;
    if (idleAction !== 'none' && core.getSnapshot().state === 'running') {
      const idleSec = powerMonitor.getSystemIdleTime();
      core.handleSystemIdle(idleSec, idleAction, appData.settings.desktop.idleThresholdMinutes);
    }

    if (core.tick()) {
      broadcastState();
    } else {
      // Keep tray tooltip fresh even when idle/paused state changes
      updateTrayAppearance();
    }
  }, 500);
}

app.on('second-instance', () => {
  showMainWindow();
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('window-all-closed', () => {
  if (isQuitting) {
    app.quit();
  }
});

app.whenReady().then(() => {
  const userDataDir = app.getPath('userData');
  dataStore = new ElectronDataStore(userDataDir);
  soundStore = new ElectronSoundStore(userDataDir);
  appData = dataStore.load();

  core = new TimerCore({
    plan: getActivePlan(),
    dnd: appData.settings.dnd,
    snoozeMinutes: appData.settings.snoozeMinutes,
    onEvent: handleTimerEvent,
  });

  nativeTheme.themeSource = appData.settings.theme;
  registerIpcHandlers();
  createTray();
  createMainWindow();
  setupSystemMonitors();
  syncAutoStart(appData.settings.desktop.autoStart);
});
