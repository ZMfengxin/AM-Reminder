/* 日志与诊断模块 */
const Logger = {
  logs: [],
  maxLogs: 500,

  init() {
    // 捕获未处理错误
    window.addEventListener('error', (e) => {
      this.error('Uncaught Error', {
        message: e.message,
        source: e.filename,
        line: e.lineno,
        col: e.colno,
        stack: e.error?.stack
      });
    });

    // 捕获未处理的 Promise 拒绝
    window.addEventListener('unhandledrejection', (e) => {
      this.error('Unhandled Rejection', {
        reason: String(e.reason),
        stack: e.reason?.stack
      });
    });

    this.info('App started', {
      userAgent: navigator.userAgent,
      platform: navigator.platform,
      language: navigator.language,
      timestamp: new Date().toISOString()
    });
  },

  _log(level, tag, data) {
    const entry = {
      time: new Date().toISOString(),
      level,
      tag,
      data: data ? (typeof data === 'string' ? data : JSON.stringify(data)) : ''
    };

    this.logs.push(entry);
    if (this.logs.length > this.maxLogs) {
      this.logs = this.logs.slice(-this.maxLogs);
    }

    // 保存到 localStorage
    try {
      localStorage.setItem('am_logs', JSON.stringify(this.logs));
    } catch {
      // localStorage 满了，清理旧日志
      this.logs = this.logs.slice(-100);
      localStorage.setItem('am_logs', JSON.stringify(this.logs));
    }

    // 控制台输出
    const method = level === 'error' ? 'error' : level === 'warn' ? 'warn' : 'log';
    console[method](`[${level.toUpperCase()}] [${tag}]`, data || '');
  },

  info(tag, data) { this._log('info', tag, data); },
  warn(tag, data) { this._log('warn', tag, data); },
  error(tag, data) { this._log('error', tag, data); },

  // 加载历史日志
  load() {
    try {
      const saved = localStorage.getItem('am_logs');
      if (saved) this.logs = JSON.parse(saved);
    } catch {
      this.logs = [];
    }
  },

  // 导出日志为文本
  exportText() {
    return this.logs.map(e =>
      `[${e.time}] [${e.level.toUpperCase()}] ${e.tag} ${e.data}`
    ).join('\n');
  },

  // 清除日志
  clear() {
    this.logs = [];
    localStorage.removeItem('am_logs');
  },

  // 获取最近 N 条日志
  getRecent(count = 50) {
    return this.logs.slice(-count);
  }
};
