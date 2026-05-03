/* 存储抽象层 - 为未来云同步预留接口 */
class StorageAdapter {
  async get(key) { throw new Error('Not implemented'); }
  async set(key, value) { throw new Error('Not implemented'); }
  async delete(key) { throw new Error('Not implemented'); }
  async getAll(prefix) { throw new Error('Not implemented'); }
  async clear() { throw new Error('Not implemented'); }
}

/* 本地存储实现 */
class LocalStorageAdapter extends StorageAdapter {
  async get(key) {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  }

  async set(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  async delete(key) {
    localStorage.removeItem(key);
  }

  async getAll(prefix) {
    const result = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key.startsWith(prefix)) {
        result[key] = await this.get(key);
      }
    }
    return result;
  }

  async clear() {
    localStorage.clear();
  }
}

/* 云存储预留 (未来实现) */

/* Capacitor Preferences 存储适配器 (Android) */
class CapacitorStorageAdapter extends StorageAdapter {
  async get(key) {
    const raw = await Platform.storage.get(key);
    if (raw === null || raw === undefined) return null;
    try {
      return typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch {
      return raw;
    }
  }

  async set(key, value) {
    await Platform.storage.set(key, value);
  }

  async delete(key) {
    await Platform.storage.remove(key);
  }

  async getAll(prefix) {
    const result = {};
    const keys = await Platform.storage.keys();
    for (const key of keys) {
      if (key.startsWith(prefix)) {
        result[key] = await this.get(key);
      }
    }
    return result;
  }

  async clear() {
    await Platform.storage.clear();
  }
}
class CloudStorageAdapter extends StorageAdapter {
  constructor(apiBaseUrl, authToken) {
    super();
    this.baseUrl = apiBaseUrl;
    this.token = authToken;
  }

  async get(key) {
    // TODO: 实现云端 GET
    throw new Error('Cloud sync not available yet');
  }

  async set(key, value) {
    // TODO: 实现云端 SET
    throw new Error('Cloud sync not available yet');
  }

  async delete(key) {
    // TODO: 实现云端 DELETE
    throw new Error('Cloud sync not available yet');
  }

  async getAll(prefix) {
    // TODO: 实现云端批量获取
    throw new Error('Cloud sync not available yet');
  }

  async clear() {
    // TODO: 实现云端清除
    throw new Error('Cloud sync not available yet');
  }
}

/* 存储管理器 - 统一入口 */
const Storage = {
  adapter: (typeof Platform !== 'undefined' && Platform.isAndroid)
    ? new CapacitorStorageAdapter()
    : new LocalStorageAdapter(),

  // 未来切换到云存储
  enableCloud(apiUrl, token) {
    this.adapter = new CloudStorageAdapter(apiUrl, token);
  },

  // 降级回本地存储
  enableLocal() {
    this.adapter = new LocalStorageAdapter();
  },

  async get(key) {
    return this.adapter.get(key);
  },

  async set(key, value) {
    return this.adapter.set(key, value);
  },

  async delete(key) {
    return this.adapter.delete(key);
  },

  async getAll(prefix) {
    return this.adapter.getAll(prefix);
  },

  // 便捷方法: 获取带默认值
  async getWithDefault(key, defaultValue) {
    const value = await this.get(key);
    return value !== null ? value : defaultValue;
  }
};
