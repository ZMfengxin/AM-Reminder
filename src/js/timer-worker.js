/* 计时 Web Worker - 精确计时 */
let timer = null;
let remaining = 0;
let mode = 'cycle'; // cycle | manual
let isRunning = false;

self.onmessage = function(e) {
  const { type, remaining: r, mode: m } = e.data;

  switch (type) {
    case 'start':
      mode = m || 'cycle';
      if (mode === 'cycle') {
        remaining = r;
      } else {
        remaining = 0;
      }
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

      if (remaining <= 0) {
        stopTimer();
        self.postMessage({ type: 'complete' });
      }
    } else {
      remaining++;
      self.postMessage({ type: 'tick', remaining });
    }
  }, 1000);
}

function stopTimer() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  isRunning = false;
}
