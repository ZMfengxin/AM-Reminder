import { App as CapApp } from '@capacitor/app';
import { Minus, PictureInPicture2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import appBadgeUrl from './assets/app-badge.png';
import { BreakOverlay } from './components/BreakOverlay';
import { MiniWidget } from './components/MiniWidget';
import { SettingsView } from './components/SettingsView';
import { StatsView } from './components/StatsView';
import { TimerView } from './components/TimerView';
import { AppClient, type ClientSnapshot } from './platform/app-client';
import type { WindowViewMode } from './shared/types';

type MainTab = 'timer' | 'stats' | 'settings';

function resolveViewMode(): WindowViewMode {
  const mode = new URLSearchParams(window.location.search).get('mode');
  if (mode === 'mini' || mode === 'overlay') return mode;
  return 'main';
}

export function App() {
  const viewMode = useMemo(() => resolveViewMode(), []);
  const client = useMemo(() => new AppClient(), []);
  const [clientState, setClientState] = useState<ClientSnapshot | null>(null);
  const [activeTab, setActiveTab] = useState<MainTab>('timer');

  useEffect(() => {
    document.body.classList.remove('mode-main', 'mode-mini', 'mode-overlay');
    document.body.classList.add(`mode-${viewMode}`);
  }, [viewMode]);

  useEffect(() => {
    let active = true;
    const unsub = client.subscribe((next) => {
      if (active) setClientState(next);
    });
    void client.init().then((initial) => {
      if (active) setClientState(initial);
    });

    return () => {
      active = false;
      unsub();
      client.dispose();
    };
  }, [client]);

  // Apply theme cleanly
  useEffect(() => {
    const theme = clientState?.settings.theme ?? 'system';
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    };
    apply();

    if (theme === 'system') {
      media.addEventListener('change', apply);
      return () => media.removeEventListener('change', apply);
    }
    return undefined;
  }, [clientState?.settings.theme]);

  // Keyboard shortcuts in main mode
  useEffect(() => {
    if (viewMode !== 'main') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        void client.dispatchTimer({ type: 'toggle' });
      } else if (e.key === 'r' || e.key === 'R') {
        void client.dispatchTimer({ type: 'reset' });
      } else if (e.key === 's' || e.key === 'S') {
        void client.dispatchTimer({ type: 'skip' });
      } else if (e.key === 'Escape' && activeTab !== 'timer') {
        setActiveTab('timer');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, client, viewMode]);

  // Android hardware back button
  useEffect(() => {
    if (!clientState || clientState.platform !== 'android') return;
    let removeFn: (() => void) | undefined;
    void CapApp.addListener('backButton', () => {
      if (activeTab !== 'timer') {
        setActiveTab('timer');
      } else {
        void CapApp.exitApp();
      }
    }).then((h) => {
      removeFn = () => void h.remove();
    });
    return () => removeFn?.();
  }, [activeTab, clientState]);

  if (!clientState) {
    return null;
  }

  if (viewMode === 'mini') {
    return (
      <MiniWidget
        clientState={clientState}
        onDispatch={(action) => client.dispatchTimer(action)}
        onWindowCommand={(cmd) => client.windowCommand(cmd)}
      />
    );
  }

  if (viewMode === 'overlay') {
    return (
      <BreakOverlay
        clientState={clientState}
        onDispatch={(action) => client.dispatchTimer(action)}
        onWindowCommand={(cmd) => client.windowCommand(cmd)}
      />
    );
  }

  const { snapshot, settings, platform } = clientState;
  const dotCls =
    snapshot.state === 'running'
      ? snapshot.phase === 'rest'
        ? 'resting'
        : ''
      : snapshot.state === 'paused' || snapshot.state === 'dnd_paused'
        ? 'paused'
        : '';

  const handleQuickRestMode = async (restMode: 'countdown' | 'countup') => {
    const nextPlans = settings.plans.map((p) =>
      p.id === settings.activePlanId ? { ...p, restMode } : p,
    );
    await client.updateSettings({ ...settings, plans: nextPlans });
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-brand">
          <img src={appBadgeUrl} alt="" width={18} height={18} style={{ borderRadius: '5px', flexShrink: 0 }} />
          <span>AM提醒器</span>
          <span className={`brand-dot ${dotCls}`} />
        </div>

        <nav className="segmented-nav" aria-label="主导航">
          {(
            [
              ['timer', '计时'],
              ['stats', '统计'],
              ['settings', '设置'],
            ] as Array<[MainTab, string]>
          ).map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              className={`segmented-btn ${activeTab === tab ? 'active' : ''}`}
              onClick={() => setActiveTab(tab)}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="window-actions">
          {platform === 'electron' && (
            <>
              <button
                type="button"
                className="win-btn"
                title="切换迷你桌面小组件"
                aria-label="切换迷你桌面小组件"
                onClick={() => void client.windowCommand('open-mini')}
              >
                <PictureInPicture2 size={14} />
              </button>
              <button
                type="button"
                className="win-btn"
                title="最小化"
                aria-label="最小化"
                onClick={() => void client.windowCommand('minimize')}
              >
                <Minus size={14} />
              </button>
              <button
                type="button"
                className="win-btn close"
                title={settings.desktop.minimizeToTrayOnClose ? '隐藏到系统托盘' : '关闭应用'}
                aria-label="关闭窗口"
                onClick={() => void client.windowCommand('close')}
              >
                <X size={14} />
              </button>
            </>
          )}
        </div>
      </header>

      <main className="app-content">
        {activeTab === 'timer' && (
          <TimerView
            clientState={clientState}
            onDispatch={(action) => client.dispatchTimer(action)}
            onUpdateRestMode={handleQuickRestMode}
            onOpenPlansSettings={() => setActiveTab('settings')}
          />
        )}
        {activeTab === 'stats' && <StatsView clientState={clientState} />}
        {activeTab === 'settings' && (
          <SettingsView
            clientState={clientState}
            onUpdateSettings={(next) => client.updateSettings(next)}
            onAddCustomSound={(file) => client.addCustomSound(file)}
            onDeleteCustomSound={(id) => client.deleteCustomSound(id)}
            onPreviewSound={(soundId) => client.previewSound(soundId)}
            onExportBackup={() => client.exportBackupJson()}
            onImportBackup={(json) => client.importBackupJson(json)}
            onResetAll={() => client.resetAllData()}
          />
        )}
      </main>
    </div>
  );
}
