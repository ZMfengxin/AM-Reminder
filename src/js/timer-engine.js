/* 计时引擎 - 状态机驱动 */
const TimerEngine = {
  state: 'idle',

  workDuration: 45 * 60,
  restMaxDuration: 3600,   // 休息上限1小时
  currentPhase: 'work',
  remaining: 0,
  cycleCount: 0,

  sessionStart: null,
  restStartTime: null,

  worker: null,

  callbacks: {
    onTick: null,
    onPhaseComplete: null,
    onCycleComplete: null,
    onStateChange: null,
    onRestAutoStop: null
  },

  init() {
    // 内联 Worker 代码，避免 Capacitor/Android 环境下外部文件加载失败
    const workerCode = `
      let timer = null;
      let remaining = 0;
      let mode = 'cycle';
      let isRunning = false;

      self.onmessage = function(e) {
        const { type, remaining: r, mode: m } = e.data;
        switch (type) {
          case 'start':
            mode = m || 'cycle';
            remaining = mode === 'cycle' ? r : 0;
            startTimer();
            break;
          case 'resume':
            remaining = r;
            startTimer();
            break;
          case 'pause':
          case 'stop':
            stopTimer();
            break;
        }
      };

      function startTimer() {
        if (timer) clearInterval(timer);
        isRunning = true;
        timer = setInterval(() => {
          if (!isRunning) return;
          if (mode === 'cycle') {
            remaining--;
            self.postMessage({ type: 'tick', remaining });
            if (remaining <= 0) { stopTimer(); self.postMessage({ type: 'complete' }); }
          } else {
            remaining++;
            self.postMessage({ type: 'tick', remaining });
          }
        }, 1000);
      }

      function stopTimer() {
        if (timer) { clearInterval(timer); timer = null; }
        isRunning = false;
      }
    `;
    const blob = new Blob([workerCode], { type: 'application/javascript' });
    const workerUrl = URL.createObjectURL(blob);
    this.worker = new Worker(workerUrl);
    this.worker.onmessage = (e) => this.handleWorkerMessage(e.data);
  },

  handleWorkerMessage(data) {
    switch (data.type) {
      case 'tick':
        this.onTick(data.remaining);
        break;
      case 'complete':
        this.onPhaseComplete();
        break;
    }
  },

  onTick(value) {
    this.remaining = value;
    // 休息达到上限自动停止
    if (this.currentPhase === 'rest' && value >= this.restMaxDuration) {
      this.endRest();
      this.callbacks.onRestAutoStop?.();
      return;
    }
    this.callbacks.onTick?.(this.remaining, this.currentPhase);
  },

  onPhaseComplete() {
    this.state = 'completed';
    this.worker.postMessage({ type: 'stop' });

    this.callbacks.onPhaseComplete?.('work', this.workDuration);
    this.callbacks.onCycleComplete?.(this.cycleCount + 1);

    // 进入等待状态，等用户点击弹窗确定后开始休息
    this.startRest();
  },

  // 进入休息等待状态
  startRest() {
    this.currentPhase = 'rest';
    this.remaining = 0;
    this.restStartTime = Date.now();
    this.state = 'idle';
    this.callbacks.onStateChange?.('completed', 'rest');
  },

  // 用户确认后开始休息正计时
  beginRestCountUp() {
    this.state = 'running';
    this.worker.postMessage({ type: 'start', remaining: 0, mode: 'manual' });
    this.callbacks.onStateChange?.(this.state, 'rest');
  },

  // 结束休息，进入下一轮工作
  endRest() {
    this.worker.postMessage({ type: 'stop' });

    const restDuration = this.restStartTime
      ? Math.min(Math.floor((Date.now() - this.restStartTime) / 1000), this.restMaxDuration)
      : 0;
    this.callbacks.onPhaseComplete?.('rest', restDuration);

    this.cycleCount++;
    this.currentPhase = 'work';
    this.remaining = this.workDuration;
    this.restStartTime = null;
    this.state = 'idle';
    this.callbacks.onStateChange?.(this.state, 'work');
  },

  start() {
    if (this.state === 'running') return;

    // 确保 AudioContext 在用户交互时被激活 (Android 必需)
    if (typeof SoundManager !== 'undefined' && SoundManager.audioContext?.state === 'suspended') {
      SoundManager.audioContext.resume();
    }

    if (this.state === 'idle') {
      if (this.currentPhase === 'work') {
        this.sessionStart = Date.now();
        this.remaining = this.workDuration;
        this.state = 'running';
        this.worker.postMessage({ type: 'start', remaining: this.remaining, mode: 'cycle' });
      } else if (this.currentPhase === 'rest') {
        this.beginRestCountUp();
        return;
      }
    } else if (this.state === 'paused') {
      this.state = 'running';
      this.worker.postMessage({ type: 'resume', remaining: this.remaining });
    }

    this.callbacks.onStateChange?.(this.state, this.currentPhase);
  },

  pause() {
    if (this.state !== 'running') return;
    this.state = 'paused';
    this.worker.postMessage({ type: 'pause' });
    this.callbacks.onStateChange?.(this.state, this.currentPhase);
  },

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'running';
    this.worker.postMessage({ type: 'resume', remaining: this.remaining });
    this.callbacks.onStateChange?.(this.state, this.currentPhase);
  },

  togglePause() {
    if (this.state === 'running') {
      this.pause();
    } else {
      this.start();
    }
  },

  skip() {
    if (this.state === 'idle' && this.currentPhase === 'work') return;

    this.worker.postMessage({ type: 'stop' });

    if (this.currentPhase === 'rest') {
      this.endRest();
    } else if (this.currentPhase === 'work' && this.state !== 'idle') {
      const elapsed = this.workDuration - this.remaining;
      this.callbacks.onPhaseComplete?.('work', elapsed, 'manual');
      this.startRest();
    }
  },

  reset() {
    this.worker.postMessage({ type: 'stop' });

    if (this.currentPhase === 'rest') {
      this.endRest();
      return;
    }

    const T = this.workDuration;
    const R = this.remaining;

    if (this.state === 'completed') {
      // 计时结束状态
    } else if (this.state !== 'idle' && R <= T / 2) {
      const elapsed = T - R;
      this.callbacks.onPhaseComplete?.('work', elapsed, 'manual');
    }

    this.remaining = this.workDuration;
    this.state = 'idle';
    this.currentPhase = 'work';
    this.callbacks.onStateChange?.(this.state, 'work');
  },

  stop() {
    this.worker.postMessage({ type: 'stop' });
    this.state = 'idle';
    this.currentPhase = 'work';
    this.remaining = this.workDuration;
    this.cycleCount = 0;
    this.sessionStart = null;
    this.restStartTime = null;
    this.callbacks.onStateChange?.(this.state, 'work');
  },

  setPlanSeconds(workSeconds) {
    this.workDuration = workSeconds;
    if (this.state === 'idle' && this.currentPhase === 'work') {
      this.remaining = workSeconds;
    }
  },

  getProgress() {
    if (this.currentPhase === 'rest') return 1;
    return this.workDuration > 0 ? (this.workDuration - this.remaining) / this.workDuration : 0;
  },

  getInfo() {
    return {
      state: this.state,
      currentPhase: this.currentPhase,
      remaining: this.remaining,
      elapsed: this.currentPhase === 'work' ? this.workDuration - this.remaining : this.remaining,
      cycleCount: this.cycleCount,
      progress: this.getProgress()
    };
  },

  /* 后台/前台切换处理 (Android) */
  _bgTimestamp: null,
  _bgRemaining: null,
  _bgPhase: null,
  _bgRestStart: null,

  async onBackground() {
    if (this.state !== 'running') return;

    this._bgTimestamp = Date.now();
    this._bgRemaining = this.remaining;
    this._bgPhase = this.currentPhase;
    this._bgRestStart = this.restStartTime;

    // 暂停 Web Worker
    this.worker.postMessage({ type: 'pause' });

    // 如果是工作阶段，调度一个到时间的本地通知
    if (this.currentPhase === 'work' && this.remaining > 0) {
      const title = '工作结束';
      const body = `你已连续工作 ${Math.round(this.workDuration / 60)} 分钟，起来活动一下吧！`;
      await Platform.notification.schedule(title, body, 1, this.remaining);
    }
  },

  async onForeground() {
    if (!this._bgTimestamp) return;

    const elapsed = Math.floor((Date.now() - this._bgTimestamp) / 1000);
    this._bgTimestamp = null;

    // 取消后台调度的通知
    await Platform.notification.cancelAll();

    if (this._bgPhase === 'work') {
      const newRemaining = this._bgRemaining - elapsed;
      if (newRemaining <= 0) {
        // 后台期间计时已完成
        this.worker.postMessage({ type: 'stop' });
        this.remaining = 0;
        this.onPhaseComplete();
      } else {
        // 还有剩余时间，更新并恢复
        this.remaining = newRemaining;
        this.worker.postMessage({ type: 'resume', remaining: this.remaining });
      }
    } else if (this._bgPhase === 'rest') {
      // 休息阶段：更新休息时长
      if (this._bgRestStart) {
        this.restStartTime = this._bgRestStart;
      }
      const newRest = this._bgRemaining + elapsed;
      if (newRest >= this.restMaxDuration) {
        this.endRest();
        this.callbacks.onRestAutoStop?.();
      } else {
        this.remaining = newRest;
        this.worker.postMessage({ type: 'resume', remaining: this.remaining });
      }
    }

    this._bgRemaining = null;
    this._bgPhase = null;
    this._bgRestStart = null;
  }
};
