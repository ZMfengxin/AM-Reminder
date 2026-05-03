/* 设置面板 UI */
const SettingsUI = {
  isOpen: false,

  init() {
    this.bindEvents();
  },

  bindEvents() {
    document.getElementById('menuBtn').addEventListener('click', () => this.toggle());
    document.getElementById('settingsOverlay').addEventListener('click', () => this.close());
  },

  toggle() {
    this.isOpen ? this.close() : this.open();
  },

  open() {
    this.isOpen = true;
    document.getElementById('settingsPanel').classList.add('show');
    document.getElementById('settingsOverlay').classList.add('show');
    this.render();
  },

  close() {
    this.isOpen = false;
    document.getElementById('settingsPanel').classList.remove('show');
    document.getElementById('settingsOverlay').classList.remove('show');
  },

  render() {
    const body = document.getElementById('settingsBody');
    body.innerHTML = `
      <!-- 应用名称 -->
      <div class="settings-group">
        <div class="settings-group-title">应用</div>
        <div class="settings-item">
          <div>
            <div class="settings-item-label">应用名称</div>
            <div class="settings-item-desc">自定义显示名称</div>
          </div>
          <input type="text" class="settings-input" id="settingAppName" value="${Utils.escapeHtml(Settings.data.appName)}" style="width:120px">
        </div>
      </div>

      <!-- 计时方案 -->
      <div class="settings-group">
        <div class="settings-group-title">计时方案</div>
        <div class="plan-list" id="planList"></div>
        <button class="plan-add-btn" id="btnAddPlanForm">+ 新增方案</button>
      </div>

      <!-- 通知 -->
      <div class="settings-group">
        <div class="settings-group-title">通知</div>
        <div class="settings-item">
          <div class="settings-item-label">提醒通知</div>
          <div class="toggle ${Settings.data.notificationsEnabled ? 'active' : ''}" id="toggleNotifications"></div>
        </div>
        <div class="settings-item">
          <div class="settings-item-label">提示音</div>
          <div class="toggle ${Settings.data.soundEnabled ? 'active' : ''}" id="toggleSound"></div>
        </div>
        <div class="settings-item">
          <div class="settings-item-label">提示音效</div>
          <select class="settings-select" id="selectSound"></select>
        </div>
        <div class="settings-item">
          <div class="settings-item-label">自定义铃声</div>
          <label class="sound-upload-btn">
            选择文件
            <input type="file" accept=".mp3,.wav,.aac" id="soundFileInput" style="display:none">
          </label>
        </div>
        <div class="sound-list" id="customSoundList"></div>
      </div>

      <!-- 主题 -->
      <div class="settings-group">
        <div class="settings-group-title">外观</div>
        <div class="settings-item">
          <div class="settings-item-label">深色模式</div>
          <div class="toggle ${Theme.isDark() ? 'active' : ''}" id="toggleTheme"></div>
        </div>
      </div>

      <!-- 账号 -->
      <div class="settings-group">
        <div class="settings-group-title">账号</div>
        <div class="account-section">
          <div class="account-avatar">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
              <circle cx="12" cy="7" r="4"/>
            </svg>
          </div>
          <div class="account-mode">游客模式</div>
          <div class="account-hint">数据仅保存在本地设备</div>
        </div>
      </div>

      <!-- 诊断 -->
      <div class="settings-group">
        <div class="settings-group-title">诊断</div>
        <div class="settings-item">
          <div class="settings-item-label">应用日志</div>
          <button class="settings-btn" id="btnExportLog">导出日志</button>
        </div>
        <div class="settings-item">
          <div class="settings-item-label">日志目录</div>
          <button class="settings-btn" id="btnOpenLogDir">打开目录</button>
        </div>
        <div class="settings-item">
          <div class="settings-item-label">清除数据</div>
          <button class="settings-btn danger" id="btnClearData">重置应用</button>
        </div>
      </div>
    `;

    this.renderPlanList();
    this.refreshSoundDropdown();
    this.renderCustomSounds();
    this.bindSettingEvents();
  },

  renderPlanList() {
    const list = document.getElementById('planList');
    list.innerHTML = Settings.data.plans.map(plan => {
      const display = this.formatWorkDuration(plan.work);
      return `
      <div class="plan-item ${plan.id === Settings.data.activePlanId ? 'active' : ''}" data-plan-id="${plan.id}">
        <div class="plan-item-info">
          <span class="plan-item-name">${Utils.escapeHtml(plan.name)}</span>
          <span class="plan-item-detail">${display}</span>
        </div>
        <div class="plan-item-actions">
          <button class="plan-item-btn edit-plan" data-plan-id="${plan.id}" title="编辑">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
            </svg>
          </button>
          ${Settings.data.plans.length > 1 ? `
          <button class="plan-item-btn delete delete-plan" data-plan-id="${plan.id}" title="删除">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
            </svg>
          </button>` : ''}
        </div>
      </div>
    `}).join('');

    list.querySelectorAll('.plan-item').forEach(item => {
      item.addEventListener('click', (e) => {
        if (e.target.closest('.plan-item-btn')) return;
        const planId = item.dataset.planId;
        if (TimerEngine.state === 'running') {
          if (!confirm('计时正在运行，确定要切换方案吗？')) return;
          TimerEngine.stop();
        }
        Settings.switchPlan(planId);
        this.renderPlanList();
        TimerUI.reset(Settings.getActivePlan().work);
        App.updatePlanChips();
      });
    });

    list.querySelectorAll('.edit-plan').forEach(btn => {
      btn.addEventListener('click', () => this.showPlanEditor(btn.dataset.planId));
    });

    list.querySelectorAll('.delete-plan').forEach(btn => {
      btn.addEventListener('click', async () => {
        await Settings.deletePlan(btn.dataset.planId);
        this.renderPlanList();
        App.updatePlanChips();
      });
    });
  },

  formatWorkDuration(seconds) {
    if (seconds >= 60 && seconds % 60 === 0) {
      return `${seconds / 60} 分钟`;
    }
    return `${seconds} 秒`;
  },

  // 刷新提示音下拉框
  refreshSoundDropdown() {
    const select = document.getElementById('selectSound');
    if (!select) return;
    const allSounds = SoundManager.getAllSounds();
    select.innerHTML = allSounds.map(s =>
      `<option value="${s.id}" ${s.id === Settings.data.soundId ? 'selected' : ''}>${Utils.escapeHtml(s.name)}</option>`
    ).join('');
  },

  renderCustomSounds() {
    const list = document.getElementById('customSoundList');
    const customs = SoundManager.customSounds;
    if (customs.length === 0) {
      list.innerHTML = '';
      return;
    }

    list.innerHTML = customs.map(s => `
      <div class="sound-item">
        <span class="sound-item-name">${Utils.escapeHtml(s.name)}</span>
        <button class="sound-item-btn preview-sound" data-sound-id="${s.id}" title="预览">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            <polygon points="5,3 19,12 5,21"/>
          </svg>
        </button>
        <button class="sound-item-btn delete-sound" data-sound-id="${s.id}" title="删除">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18"/>
            <line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
    `).join('');

    list.querySelectorAll('.preview-sound').forEach(btn => {
      btn.addEventListener('click', () => SoundManager.preview(btn.dataset.soundId));
    });

    list.querySelectorAll('.delete-sound').forEach(btn => {
      btn.addEventListener('click', async () => {
        await SoundManager.removeCustomSound(btn.dataset.soundId);
        this.renderCustomSounds();
        this.refreshSoundDropdown();
      });
    });
  },

  bindSettingEvents() {
    const appNameInput = document.getElementById('settingAppName');
    appNameInput.addEventListener('change', () => {
      Settings.update('appName', appNameInput.value.trim() || 'AM提醒器');
    });

    document.getElementById('toggleNotifications').addEventListener('click', function() {
      this.classList.toggle('active');
      Settings.update('notificationsEnabled', this.classList.contains('active'));
    });

    document.getElementById('toggleSound').addEventListener('click', function() {
      this.classList.toggle('active');
      Settings.update('soundEnabled', this.classList.contains('active'));
    });

    document.getElementById('selectSound').addEventListener('change', function() {
      Settings.update('soundId', this.value);
    });

    document.getElementById('soundFileInput').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (file) {
        await SoundManager.addCustomSound(file);
        this.renderCustomSounds();
        this.refreshSoundDropdown();
        // 自动选中新上传的音效
        const select = document.getElementById('selectSound');
        if (select && SoundManager.customSounds.length > 0) {
          const newId = SoundManager.customSounds[SoundManager.customSounds.length - 1].id;
          select.value = newId;
          Settings.update('soundId', newId);
        }
      }
    });

    document.getElementById('toggleTheme').addEventListener('click', function() {
      this.classList.toggle('active');
      Settings.update('theme', this.classList.contains('active') ? 'dark' : 'light');
    });

    document.getElementById('btnAddPlanForm').addEventListener('click', () => this.showPlanEditor());

    // 诊断按钮
    document.getElementById('btnExportLog').addEventListener('click', () => this.exportLog());
    document.getElementById('btnOpenLogDir').addEventListener('click', () => {
      if (window.electronAPI) window.electronAPI.openLogDir();
    });
    document.getElementById('btnClearData').addEventListener('click', () => this.clearAllData());
  },

  exportLog() {
    const rendererLog = Logger.exportText();
    const blob = new Blob([rendererLog], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `am-reminder-log-${new Date().toISOString().slice(0,10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    Logger.info('Log exported');
  },

  clearAllData() {
    if (!confirm('确定要重置应用吗？所有设置和统计数据将被清除，应用将重新加载。')) return;
    Logger.info('User reset app');
    localStorage.clear();
    location.reload();
  },

  showPlanEditor(planId = null) {
    this.close();
    setTimeout(() => this._openPlanEditor(planId), 300);
  },

  _openPlanEditor(planId) {
    const plan = planId ? Settings.data.plans.find(p => p.id === planId) : null;
    const isNew = !plan;

    const currentSeconds = plan ? plan.work : 45 * 60;
    let useSeconds = currentSeconds < 60 || currentSeconds % 60 !== 0;
    let displayValue = useSeconds ? currentSeconds : currentSeconds / 60;

    const overlay = document.getElementById('alertOverlay');
    const popup = document.getElementById('alertPopup');
    const icon = document.getElementById('alertIcon');
    const text = document.getElementById('alertText');
    const btn = document.getElementById('alertBtn');

    const renderForm = () => {
      icon.textContent = '📋';
      text.innerHTML = `
        <div style="text-align:left">
          <div style="margin-bottom:12px">
            <label style="font-size:13px;color:var(--text-secondary);display:block;margin-bottom:4px">方案名称</label>
            <input type="text" id="planNameInput" class="settings-input" value="${plan ? Utils.escapeHtml(plan.name) : ''}" placeholder="如：番茄工作法" style="width:100%">
          </div>
          <div style="margin-bottom:8px">
            <label style="font-size:13px;color:var(--text-secondary);display:block;margin-bottom:4px">工作时长</label>
            <div style="display:flex;align-items:center;gap:8px">
              <input type="number" id="planWorkInput" class="settings-input" value="${displayValue}" min="1" style="flex:1">
              <select id="planUnitSelect" class="settings-select" style="width:70px">
                <option value="min" ${!useSeconds ? 'selected' : ''}>分钟</option>
                <option value="sec" ${useSeconds ? 'selected' : ''}>秒</option>
              </select>
            </div>
          </div>
        </div>
      `;
      btn.textContent = isNew ? '添加' : '保存';

      document.getElementById('planUnitSelect').addEventListener('change', function() {
        const workInput = document.getElementById('planWorkInput');
        const oldVal = parseInt(workInput.value) || 0;
        if (this.value === 'sec' && !useSeconds) {
          workInput.value = oldVal * 60;
        } else if (this.value === 'min' && useSeconds) {
          workInput.value = Math.round(oldVal / 60);
        }
        useSeconds = this.value === 'sec';
      });
    };

    renderForm();
    overlay.classList.add('show');
    popup.classList.add('show');

    const close = () => {
      overlay.classList.remove('show');
      popup.classList.remove('show');
      btn.removeEventListener('click', save);
      overlay.removeEventListener('click', close);
    };

    const save = async () => {
      const name = document.getElementById('planNameInput').value.trim();
      const workVal = parseInt(document.getElementById('planWorkInput').value);
      const unit = document.getElementById('planUnitSelect').value;

      if (!name || !workVal || workVal <= 0) return;

      const workSeconds = unit === 'sec' ? workVal : workVal * 60;

      if (isNew) {
        await Settings.addPlan(name, workSeconds);
      } else {
        await Settings.updatePlan(planId, name, workSeconds);
      }

      // 如果修改的是当前激活方案或新增方案，更新主计时器和方案按钮
      const targetId = isNew ? Settings.data.plans[Settings.data.plans.length - 1].id : planId;
      await Settings.switchPlan(targetId);
      TimerUI.reset(workSeconds);
      App.updatePlanChips();

      close();
      this.open();
    };

    btn.addEventListener('click', save);
    overlay.addEventListener('click', close);
  }
};
