/* 应用入口 */
const App = {
  async init() {
    Logger.load();
    Logger.init();
    Logger.info('App init');

    // 平台标记
    if (Platform.isAndroid) {
      document.body.classList.add('platform-android');
      // 切换设备图标为手机
      document.getElementById('deviceStatus').innerHTML = `
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <rect x="3" y="1" width="10" height="14" rx="2" stroke="currentColor" stroke-width="1.5"/>
          <line x1="6" y1="12" x2="10" y2="12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
        </svg>`;
      document.getElementById('deviceStatus').title = '移动设备 - 本地运行';
    } else if (Platform.isElectron) {
      document.body.classList.add('platform-electron');
    }

    await Theme.init();
    await Settings.init();
    await SoundManager.init();
    await Notifications.init();
    await Statistics.init();
    await Quotes.init();

    TimerEngine.init();
    TimerUI.init();
    StatisticsUI.init();
    SettingsUI.init();

    this.bindTimerCallbacks();
    this.bindUIEvents();
    this.initPlatformLifecycle();

    const plan = Settings.getActivePlan();
    TimerUI.reset(plan.work);
    Quotes.render();

    window.addEventListener('beforeunload', () => {
      TimerEngine.worker.postMessage({ type: 'stop' });
    });
  },

  bindTimerCallbacks() {
    TimerEngine.callbacks.onTick = (remaining, phase) => {
      if (phase === 'rest') {
        TimerUI.updateTime(remaining);
        TimerUI.updateProgress(1, 'rest');
        TimerUI.updateRestBadge(remaining);
      } else {
        TimerUI.updateTime(remaining);
        TimerUI.updateProgress(TimerEngine.getProgress(), 'work');
      }
    };

    TimerEngine.callbacks.onPhaseComplete = async (type, duration, status) => {
      status = status || 'normal';
      const plan = Settings.getActivePlan();

      await Statistics.recordSession({
        type,
        startTime: Date.now() - duration * 1000,
        duration,
        status: type === 'work' ? status : 'normal',
        planId: plan.id
      });

      if (type === 'work') {
        Notifications.notifyWorkComplete(Math.round(duration / 60), () => {
          SoundManager.stop();
          TimerEngine.beginRestCountUp();
          TimerUI.showRestBadge();
          TimerUI.update(TimerEngine.getInfo());
        });
      }
    };

    TimerEngine.callbacks.onStateChange = (state, phase) => {
      TimerUI.updateStatus(state, phase);
      TimerUI.updatePlayPauseButton(state);

      // 休息结束时隐藏休息标记
      if (phase === 'work' && state === 'idle') {
        TimerUI.hideRestBadge();
      }
    };

    TimerEngine.callbacks.onRestAutoStop = () => {
      SoundManager.stop();
      TimerUI.hideRestBadge();
      TimerUI.update(TimerEngine.getInfo());
    };
  },

  bindUIEvents() {
    // 播放/暂停
    document.getElementById('btnPlayPause').addEventListener('click', () => {
      SoundManager.stop();
      const info = TimerEngine.getInfo();
      if (info.currentPhase === 'rest' && info.state === 'idle') {
        TimerEngine.beginRestCountUp();
      } else {
        TimerEngine.togglePause();
      }
    });

    // 重置
    document.getElementById('btnReset').addEventListener('click', () => {
      SoundManager.stop();
      TimerEngine.reset();
      TimerUI.update(TimerEngine.getInfo());
    });

    // 跳过
    document.getElementById('btnSkip').addEventListener('click', () => {
      SoundManager.stop();
      const info = TimerEngine.getInfo();
      if (info.currentPhase === 'rest') {
        TimerEngine.endRest();
        TimerUI.update(TimerEngine.getInfo());
      } else if (info.state !== 'idle') {
        TimerEngine.skip();
      }
    });

    // 统计
    document.getElementById('btnStats').addEventListener('click', () => {
      StatisticsUI.show();
    });

    document.getElementById('statsBack').addEventListener('click', () => {
      StatisticsUI.hide();
    });

    // 今日概览
    document.getElementById('btnTodayStats').addEventListener('click', () => {
      this.showTodayStats();
    });

    document.getElementById('todayOverlay').addEventListener('click', () => {
      this.hideTodayStats();
    });

    // 计时方案切换
    this.updatePlanChips();

    // 计时器中央点击：确认进入休息计时
    document.getElementById('timerContainer').addEventListener('click', () => {
      const info = TimerEngine.getInfo();
      if (info.currentPhase === 'rest' && info.state === 'idle') {
        TimerEngine.beginRestCountUp();
        TimerUI.update(TimerEngine.getInfo());
      }
    });

    // 格言点击切换翻译
    document.getElementById('quoteSection').addEventListener('click', () => {
      Quotes.toggleTranslation();
    });

    // 窗口控制 (Electron)
    document.getElementById('minimizeBtn')?.addEventListener('click', () => {
      window.electronAPI?.minimize();
    });

    document.getElementById('closeBtn')?.addEventListener('click', () => {
      window.electronAPI?.close();
    });

    // 键盘快捷键
    document.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && !e.target.matches('input, textarea, select')) {
        e.preventDefault();
        const info = TimerEngine.getInfo();
        if (info.currentPhase === 'rest' && info.state === 'idle') {
          TimerEngine.beginRestCountUp();
        } else {
          TimerEngine.togglePause();
        }
      }
      if (e.code === 'Escape') {
        if (SettingsUI.isOpen) SettingsUI.close();
        else if (document.getElementById('statsPage').classList.contains('show')) StatisticsUI.hide();
      }
    });
  },

  initPlatformLifecycle() {
    if (!Platform.isAndroid) return;

    Platform.app.init();
    Platform.app.onBackground(() => {
      TimerEngine.onBackground();
    });
    Platform.app.onForeground(() => {
      TimerEngine.onForeground();
    });

    // Android 返回手势处理
    try {
      const { App } = window.Capacitor.Plugins;
      App.addListener('backButton', ({ canGoBack }) => {
        // 优先关闭当前打开的面板
        if (SettingsUI.isOpen) {
          SettingsUI.close();
          return;
        }
        if (document.getElementById('statsPage').classList.contains('show')) {
          StatisticsUI.hide();
          return;
        }
        // 关闭弹窗
        const alertOverlay = document.getElementById('alertOverlay');
        if (alertOverlay.classList.contains('show')) {
          Notifications.closeAlert();
          return;
        }
        const todayOverlay = document.getElementById('todayOverlay');
        if (todayOverlay.classList.contains('show')) {
          this.hideTodayStats();
          return;
        }
        // 没有面板打开时，退出应用
        App.exitApp();
      });
    } catch (e) {
      console.error('Back button listener error:', e);
    }
  },

  updatePlanChips() {
    const switcher = document.getElementById('planSwitcher');
    switcher.innerHTML = Settings.data.plans.map(plan => {
      const label = plan.work >= 60 && plan.work % 60 === 0
        ? `${plan.work / 60}分钟`
        : `${plan.work}秒`;
      const active = plan.id === Settings.data.activePlanId ? 'active' : '';
      return `<button class="plan-chip ${active}" data-plan="${plan.id}">${label}</button>`;
    }).join('') + '<button class="plan-chip add-plan" id="btnAddPlan" title="新增方案">+</button>';

    switcher.querySelectorAll('.plan-chip[data-plan]').forEach(chip => {
      chip.addEventListener('click', () => {
        const planId = chip.dataset.plan;
        if (TimerEngine.state === 'running') {
          if (!confirm('计时正在运行，确定要切换方案吗？')) return;
          TimerEngine.stop();
        }
        Settings.switchPlan(planId);
        this.updatePlanChips();
        TimerUI.reset(Settings.getActivePlan().work);
      });
    });

    document.getElementById('btnAddPlan').addEventListener('click', () => {
      SettingsUI.open();
      setTimeout(() => SettingsUI.showPlanEditor(), 400);
    });
  },

  showTodayStats() {
    const stats = Statistics.getTodayStats();
    const el = document.getElementById('todayStats');
    el.innerHTML = `
      <div class="today-stat">
        <div class="today-stat-value">${Utils.formatDuration(stats.totalWork)}</div>
        <div class="today-stat-label">工作时长</div>
      </div>
      <div class="today-stat">
        <div class="today-stat-value">${stats.sessionCount}</div>
        <div class="today-stat-label">完成次数</div>
      </div>
      <div class="today-stat">
        <div class="today-stat-value">${Utils.formatDuration(stats.totalRest)}</div>
        <div class="today-stat-label">休息时长</div>
      </div>
    `;
    document.getElementById('todayOverlay').classList.add('show');
    document.getElementById('todayPopup').classList.add('show');
  },

  hideTodayStats() {
    document.getElementById('todayOverlay').classList.remove('show');
    document.getElementById('todayPopup').classList.remove('show');
  }
};

document.addEventListener('DOMContentLoaded', () => {
  // 检查免责声明是否已确认
  if (localStorage.getItem('am_disclaimer_accepted') === 'true') {
    App.init();
  } else {
    App.showDisclaimer();
  }
});

App.showDisclaimer = function() {
  const overlay = document.getElementById('disclaimerOverlay');
  const popup = document.getElementById('disclaimerPopup');
  const expandBtn = document.getElementById('disclaimerExpandBtn');
  const content = document.getElementById('disclaimerContent');
  const checkbox = document.getElementById('disclaimerCheckbox');
  const confirmBtn = document.getElementById('disclaimerConfirm');
  const cancelBtn = document.getElementById('disclaimerCancel');

  overlay.classList.add('show');
  popup.classList.add('show');

  // Android 返回键：直接退出
  if (Platform.isAndroid) {
    try {
      const { App: CapApp } = window.Capacitor.Plugins;
      CapApp.addListener('backButton', () => {
        CapApp.exitApp();
      });
    } catch {}
  }

  // 展开/收起声明
  expandBtn.addEventListener('click', () => {
    expandBtn.classList.toggle('expanded');
    content.classList.toggle('show');
  });

  // 勾选后启用确认按钮
  checkbox.addEventListener('change', () => {
    confirmBtn.disabled = !checkbox.checked;
  });

  // 确认
  confirmBtn.addEventListener('click', () => {
    if (!checkbox.checked) return;
    localStorage.setItem('am_disclaimer_accepted', 'true');
    overlay.classList.remove('show');
    popup.classList.remove('show');
    App.init();
  });

  // 取消 - 退出应用
  cancelBtn.addEventListener('click', () => {
    if (Platform.isAndroid) {
      try { window.Capacitor.Plugins.App.exitApp(); } catch {}
    } else if (Platform.isElectron) {
      window.electronAPI?.close();
    } else {
      window.close();
    }
    // 如果以上都没生效，显示提示
    setTimeout(() => {
      document.body.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100vh;color:#999;font-size:14px">已退出，请关闭窗口</div>';
    }, 200);
  });
};
