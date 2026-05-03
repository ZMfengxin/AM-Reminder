/* 统计页面 UI */
const StatisticsUI = {
  chartCanvas: null,
  chartCtx: null,

  init() {
    this.chartCanvas = document.createElement('canvas');
    this.chartCanvas.className = 'stats-chart';
  },

  render() {
    const body = document.getElementById('statsBody');
    const todayStats = Statistics.getTodayStats();
    const allTimeStats = Statistics.getAllTimeStats();
    const trend = Statistics.getWeekTrend();

    body.innerHTML = `
      <div class="stats-cards">
        <div class="stats-card accent">
          <div class="stats-card-value">${Utils.formatDuration(todayStats.totalWork)}</div>
          <div class="stats-card-label">今日工作</div>
        </div>
        <div class="stats-card">
          <div class="stats-card-value">${todayStats.sessionCount}</div>
          <div class="stats-card-label">今日次数</div>
        </div>
        <div class="stats-card">
          <div class="stats-card-value">${Utils.formatDuration(allTimeStats.totalWork)}</div>
          <div class="stats-card-label">累计工作</div>
        </div>
        <div class="stats-card">
          <div class="stats-card-value">${Utils.formatDuration(todayStats.totalRest)}</div>
          <div class="stats-card-label">今日休息</div>
        </div>
      </div>

      <div class="stats-chart-section">
        <div class="stats-section-title">近7天趋势</div>
        <div class="stats-chart-container" id="chartContainer"></div>
      </div>

      <div class="stats-sessions">
        <div class="stats-section-title">近期会话</div>
        <div class="session-list" id="sessionList"></div>
      </div>
    `;

    // 渲染图表
    const container = document.getElementById('chartContainer');
    container.appendChild(this.chartCanvas);
    this.renderChart(trend);

    // 渲染会话列表
    this.renderSessions(allTimeStats.sessions.slice(0, 20));
  },

  renderChart(trend) {
    const canvas = this.chartCanvas;
    const container = canvas.parentElement;
    canvas.width = container.clientWidth - 32;
    canvas.height = container.clientHeight - 32;

    const ctx = canvas.getContext('2d');
    const padding = { top: 20, right: 20, bottom: 40, left: 50 };
    const width = canvas.width - padding.left - padding.right;
    const height = canvas.height - padding.top - padding.bottom;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const maxMinutes = Math.max(...trend.map(d => d.workMinutes), 1);
    const barWidth = width / trend.length * 0.6;
    const gap = width / trend.length;

    // 绘制网格线
    ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--border').trim() || '#e2e8f0';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = padding.top + (height / 4) * i;
      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(padding.left + width, y);
      ctx.stroke();

      // Y轴标签
      ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text-tertiary').trim() || '#94a3b8';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`${Math.round(maxMinutes * (1 - i / 4))}分`, padding.left - 8, y + 4);
    }

    // 绘制柱状图
    trend.forEach((item, i) => {
      const barHeight = (item.workMinutes / maxMinutes) * height;
      const x = padding.left + gap * i + (gap - barWidth) / 2;
      const y = padding.top + height - barHeight;

      // 柱子
      const gradient = ctx.createLinearGradient(x, y, x, y + barHeight);
      gradient.addColorStop(0, '#3b82f6');
      gradient.addColorStop(1, '#60a5fa');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.roundRect(x, y, barWidth, barHeight, [4, 4, 0, 0]);
      ctx.fill();

      // X轴标签
      ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text-tertiary').trim() || '#94a3b8';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(item.label, padding.left + gap * i + gap / 2, padding.top + height + 20);
    });
  },

  renderSessions(sessions) {
    const list = document.getElementById('sessionList');

    if (sessions.length === 0) {
      list.innerHTML = `
        <div class="stats-empty">
          <div class="stats-empty-icon">📊</div>
          <div class="stats-empty-text">暂无会话记录</div>
        </div>
      `;
      return;
    }

    list.innerHTML = sessions.map(s => `
      <div class="session-item">
        <div class="session-info">
          <span class="session-type ${s.type}">${s.type === 'work' ? '工作' : '休息'}</span>
          <span class="session-time">${Utils.formatTimestamp(s.startTime)} - ${Utils.formatTimestamp(s.endTime)}</span>
        </div>
        <div class="session-meta">
          <div class="session-duration">${Utils.formatDuration(s.duration)}</div>
          <span class="session-status ${s.status}">${this.getStatusLabel(s.status)}</span>
        </div>
      </div>
    `).join('');
  },

  getStatusLabel(status) {
    const labels = { normal: '正常完成', manual: '手动结束' };
    return labels[status] || status;
  },

  show() {
    document.getElementById('statsPage').classList.add('show');
    this.render();
  },

  hide() {
    document.getElementById('statsPage').classList.remove('show');
  }
};
