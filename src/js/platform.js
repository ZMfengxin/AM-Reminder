/* 平台检测与适配层 */
const Platform = {
  _isAndroid: null,
  _isElectron: null,

  get isAndroid() {
    if (this._isAndroid === null) {
      this._isAndroid = !!(window.Capacitor && window.Capacitor.getPlatform() === 'android');
    }
    return this._isAndroid;
  },

  get isElectron() {
    if (this._isElectron === null) {
      this._isElectron = !!window.electronAPI;
    }
    return this._isElectron;
  },

  get isWeb() {
    return !this.isAndroid && !this.isElectron;
  },

  /* 通知适配 */
  notification: {
    async requestPermission() {
      if (Platform.isAndroid) {
        try {
          const { LocalNotifications } = window.Capacitor.Plugins;
          const perm = await LocalNotifications.checkPermissions();
          if (perm.display !== 'granted') {
            const result = await LocalNotifications.requestPermissions();
            return result.display === 'granted';
          }
          return true;
        } catch (e) {
          console.error('Android notification permission error:', e);
          return false;
        }
      } else if ('Notification' in window) {
        if (Notification.permission === 'granted') return true;
        const result = await Notification.requestPermission();
        return result === 'granted';
      }
      return false;
    },

    async schedule(title, body, id, delaySeconds) {
      if (Platform.isAndroid) {
        try {
          const { LocalNotifications } = window.Capacitor.Plugins;
          await LocalNotifications.schedule({
            notifications: [{
              id: id || 1,
              title: title,
              body: body,
              schedule: { at: new Date(Date.now() + delaySeconds * 1000) },
              sound: 'default',
              smallIcon: 'ic_stat_icon',
              largeIcon: 'ic_launcher',
            }]
          });
        } catch (e) {
          console.error('Android notification schedule error:', e);
        }
      } else if (Platform.isElectron) {
        setTimeout(() => {
          window.electronAPI.showNotification({ title, body });
        }, delaySeconds * 1000);
      }
    },

    async cancelAll() {
      if (Platform.isAndroid) {
        try {
          const { LocalNotifications } = window.Capacitor.Plugins;
          const pending = await LocalNotifications.getPending();
          if (pending.notifications.length > 0) {
            await LocalNotifications.cancel(pending);
          }
        } catch (e) {
          console.error('Android notification cancel error:', e);
        }
      }
    }
  },

  /* 应用生命周期适配 */
  app: {
    _onBackground: null,
    _onForeground: null,

    init() {
      if (Platform.isAndroid) {
        try {
          const { App } = window.Capacitor.Plugins;
          App.addListener('appStateChange', ({ isActive }) => {
            if (!isActive && this._onBackground) {
              this._onBackground();
            } else if (isActive && this._onForeground) {
              this._onForeground();
            }
          });
        } catch (e) {
          console.error('App lifecycle listener error:', e);
        }
      }
    },

    onBackground(cb) { this._onBackground = cb; },
    onForeground(cb) { this._onForeground = cb; }
  },

  /* 存储适配 */
  storage: {
    async get(key) {
      if (Platform.isAndroid) {
        try {
          const { Preferences } = window.Capacitor.Plugins;
          const result = await Preferences.get({ key });
          if (result.value === null || result.value === undefined) return null;
          try { return JSON.parse(result.value); } catch { return result.value; }
        } catch (e) {
          return localStorage.getItem(key);
        }
      }
      return localStorage.getItem(key);
    },

    async set(key, value) {
      if (Platform.isAndroid) {
        try {
          const { Preferences } = window.Capacitor.Plugins;
          await Preferences.set({ key, value: JSON.stringify(value) });
          return;
        } catch (e) {
          // fallback
        }
      }
      localStorage.setItem(key, JSON.stringify(value));
    },

    async remove(key) {
      if (Platform.isAndroid) {
        try {
          const { Preferences } = window.Capacitor.Plugins;
          await Preferences.remove({ key });
          return;
        } catch (e) {
          // fallback
        }
      }
      localStorage.removeItem(key);
    },

    async keys() {
      if (Platform.isAndroid) {
        try {
          const { Preferences } = window.Capacitor.Plugins;
          const result = await Preferences.keys();
          return result.keys;
        } catch (e) {
          // fallback
        }
      }
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        keys.push(localStorage.key(i));
      }
      return keys;
    },

    async clear() {
      if (Platform.isAndroid) {
        try {
          const { Preferences } = window.Capacitor.Plugins;
          await Preferences.clear();
          return;
        } catch (e) {
          // fallback
        }
      }
      localStorage.clear();
    }
  }
};
