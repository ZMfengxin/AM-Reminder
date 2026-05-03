/* 统计数据模块 */
const Statistics = {
  sessions: [],

  async init() {
    this.sessions = await Storage.getWithDefault('am_sessions', []);
  },

  // 记录一次会话
  async recordSession(session) {
    const record = {
      id: Utils.generateId(),
      type: session.type,           // work | rest
      startTime: session.startTime,
      endTime: Date.now(),
      status: session.status,       // normal | manual
      duration: session.duration,   // 实际持续秒数
      planId: session.planId || 'default'
    };

    this.sessions.push(record);
    await this.save();
    return record;
  },

  async save() {
    await Storage.set('am_sessions', this.sessions);
  },

  // 清除所有数据
  async clearAll() {
    this.sessions = [];
    await Storage.set('am_sessions', []);
  },

  // 删除部分记录
  async deleteSessions(ids) {
    this.sessions = this.sessions.filter(s => !ids.includes(s.id));
    await this.save();
  },

  // 获取今日统计
  getTodayStats() {
    const today = Utils.getToday();
    return this.getStatsForDate(today);
  },

  // 获取指定日期统计
  getStatsForDate(date) {
    const daySessions = this.sessions.filter(s => {
      const sessionDate = Utils.formatDate(s.startTime);
      return sessionDate === date;
    });

    return this.calculateStats(daySessions);
  },

  // 获取统计数据
  calculateStats(sessions) {
    const workSessions = sessions.filter(s => s.type === 'work');
    const restSessions = sessions.filter(s => s.type === 'rest');

    return {
      totalWork: workSessions.reduce((sum, s) => sum + s.duration, 0),
      totalRest: restSessions.reduce((sum, s) => sum + s.duration, 0),
      sessionCount: workSessions.length,
      sessions: sessions.sort((a, b) => b.startTime - a.startTime)
    };
  },

  // 获取昨日统计
  getYesterdayStats() {
    return this.getStatsForDate(Utils.getYesterday());
  },

  // 获取本周统计
  getWeekStats() {
    const weekStart = Utils.getWeekStart();
    const weekSessions = this.sessions.filter(s => {
      const sessionDate = Utils.formatDate(s.startTime);
      return sessionDate >= weekStart;
    });
    return this.calculateStats(weekSessions);
  },

  // 获取本月统计
  getMonthStats() {
    const monthStart = Utils.getMonthStart();
    const monthSessions = this.sessions.filter(s => {
      const sessionDate = Utils.formatDate(s.startTime);
      return sessionDate >= monthStart;
    });
    return this.calculateStats(monthSessions);
  },

  // 获取最近7天每日工作时长 (用于趋势图)
  getWeekTrend() {
    const days = Utils.getRecentDays(7);
    return days.map(date => {
      const stats = this.getStatsForDate(date);
      return {
        date,
        label: this.formatDayLabel(date),
        workMinutes: Math.round(stats.totalWork / 60)
      };
    });
  },

  formatDayLabel(dateStr) {
    const d = new Date(dateStr);
    const days = ['日', '一', '二', '三', '四', '五', '六'];
    return `周${days[d.getDay()]}`;
  },

  // 获取累计统计
  getAllTimeStats() {
    return this.calculateStats(this.sessions);
  }
};
