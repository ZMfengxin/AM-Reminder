/* 提醒通知模块 */
const Notifications = {
  enabled: true,
  soundEnabled: true,
  soundId: 'gentle',

  async init() {
    this.enabled = await Storage.getWithDefault('am_notifications_enabled', true);
    this.soundEnabled = await Storage.getWithDefault('am_sound_enabled', true);
    this.soundId = await Storage.getWithDefault('am_sound_id', 'gentle');
    await Platform.notification.requestPermission();
  },

  // 工作结束提醒，点击确定后执行 onConfirm 回调
  async notifyWorkComplete(workMinutes, onConfirm) {
    const title = '工作结束';
    const body = `你已连续工作 ${workMinutes} 分钟，起来活动一下吧！`;
    await this.show(title, body, 'work', onConfirm);
  },

  async show(title, body, type, onConfirm) {
    if (!this.enabled) return;

    if (this.soundEnabled) {
      await SoundManager.play(this.soundId);
    }

    this.showInAppAlert(title, body, type, onConfirm);

    if (Platform.isElectron) {
      await window.electronAPI.showNotification({ title, body });
    } else if (Platform.isAndroid) {
      // Android: in-app alert is sufficient when in foreground
      // Background notifications handled by timer-engine via Platform.notification.schedule
    } else if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(title, { body });
    }
  },

  showInAppAlert(title, body, type, onConfirm) {
    const overlay = document.getElementById('alertOverlay');
    const popup = document.getElementById('alertPopup');
    const icon = document.getElementById('alertIcon');
    const text = document.getElementById('alertText');
    const btn = document.getElementById('alertBtn');

    const icons = {
      work: '☕',
      rest: '💪'
    };

    icon.textContent = icons[type] || '📋';
    text.textContent = body;
    btn.textContent = '确定';
    overlay.classList.add('show');
    popup.classList.add('show');

    const close = () => {
      overlay.classList.remove('show');
      popup.classList.remove('show');
      btn.removeEventListener('click', confirm);
      overlay.removeEventListener('click', confirm);
    };

    const confirm = () => {
      close();
      if (onConfirm) onConfirm();
    };

    btn.addEventListener('click', confirm);
    overlay.addEventListener('click', confirm);
  },

  closeAlert() {
    document.getElementById('alertOverlay').classList.remove('show');
    document.getElementById('alertPopup').classList.remove('show');
  }
};
