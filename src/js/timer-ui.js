/* 圆形计时器 UI */
const TimerUI = {
  elements: {},
  restBadge: null,
  circumference: 2 * Math.PI * 115,

  init() {
    this.elements = {
      progress: document.getElementById('timerProgress'),
      time: document.getElementById('timerTime'),
      label: document.getElementById('timerLabel'),
      status: document.getElementById('timerStatus'),
      container: document.getElementById('timerContainer'),
      playPause: document.getElementById('btnPlayPause'),
      svg: document.getElementById('timerSvg')
    };

    this.elements.progress.style.strokeDasharray = this.circumference;
    this.elements.progress.style.strokeDashoffset = 0;

    // 创建休息时间标记
    this.createRestBadge();
  },

  createRestBadge() {
    const badge = document.createElement('div');
    badge.className = 'rest-badge';
    badge.innerHTML = `<span class="rest-badge-time">00:00</span>`;
    badge.style.display = 'none';
    this.elements.container.appendChild(badge);
    this.restBadge = badge;
  },

  showRestBadge() {
    if (this.restBadge) {
      this.restBadge.style.display = 'flex';
      this.restBadge.querySelector('.rest-badge-time').textContent = '00:00';
    }
  },

  hideRestBadge() {
    if (this.restBadge) {
      this.restBadge.style.display = 'none';
    }
  },

  updateRestBadge(seconds) {
    if (this.restBadge && this.restBadge.style.display !== 'none') {
      const m = Math.floor(seconds / 60);
      const s = seconds % 60;
      this.restBadge.querySelector('.rest-badge-time').textContent =
        `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
  },

  updateTime(seconds) {
    this.elements.time.textContent = Utils.formatTime(seconds);
  },

  updateProgress(progress, phase) {
    if (phase === 'rest') {
      this.elements.progress.style.strokeDashoffset = 0;
      this.elements.progress.classList.remove('warning', 'danger');
      this.elements.progress.classList.add('resting');
      return;
    }

    const offset = this.circumference * (1 - progress);
    this.elements.progress.style.strokeDashoffset = offset;

    this.elements.progress.classList.remove('warning', 'danger', 'resting');
    if (progress > 0.9) {
      this.elements.progress.classList.add('danger');
    } else if (progress > 0.8) {
      this.elements.progress.classList.add('warning');
    }
  },

  updateStatus(state, phase) {
    const statusMap = {
      idle: phase === 'work' ? '准备开始' : '休息结束',
      running: phase === 'work' ? '工作中' : '休息中',
      paused: phase === 'rest' ? '休息暂停' : '已暂停',
      completed: '工作完成'
    };

    this.elements.status.textContent = statusMap[state] || '准备开始';
    this.elements.status.className = 'timer-status';

    if (state === 'running') {
      this.elements.status.classList.add(phase === 'work' ? 'working' : 'resting');
    } else if (state === 'paused') {
      this.elements.status.classList.add('paused');
    }
  },

  updateLabel(phase) {
    this.elements.label.textContent = phase === 'work' ? '工作倒计时' : '已休息';
  },

  updatePlayPauseButton(state) {
    const playIcon = this.elements.playPause.querySelector('.icon-play');
    const pauseIcon = this.elements.playPause.querySelector('.icon-pause');

    if (state === 'running') {
      playIcon.style.display = 'none';
      pauseIcon.style.display = 'block';
      this.elements.playPause.classList.add('running');
    } else {
      playIcon.style.display = 'block';
      pauseIcon.style.display = 'none';
      this.elements.playPause.classList.remove('running');
    }
  },

  update(info) {
    if (info.currentPhase === 'rest') {
      this.updateTime(info.remaining);
      this.updateProgress(1, 'rest');
      this.updateRestBadge(info.remaining);
    } else {
      this.updateTime(info.remaining);
      this.updateProgress(info.progress, 'work');
    }
    this.updateStatus(info.state, info.currentPhase);
    this.updateLabel(info.currentPhase);
    this.updatePlayPauseButton(info.state);
  },

  reset(workSeconds) {
    this.updateTime(workSeconds);
    this.updateProgress(0, 'work');
    this.updateStatus('idle', 'work');
    this.updateLabel('work');
    this.updatePlayPauseButton('idle');
    this.hideRestBadge();
  }
};
