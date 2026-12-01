import { useEffect } from 'react';
import type { ClientSnapshot } from '../platform/app-client';
import { BREAK_TIPS } from '../shared/defaults';
import type { TimerAction, WindowCommand } from '../shared/ipc';
import { formatClock } from '../shared/stats';

interface BreakOverlayProps {
  clientState: ClientSnapshot;
  onDispatch: (action: TimerAction) => Promise<void>;
  onWindowCommand: (cmd: WindowCommand) => Promise<void>;
}

export function BreakOverlay({ clientState, onDispatch, onWindowCommand }: BreakOverlayProps) {
  const { settings, snapshot } = clientState;
  const isResting = snapshot.phase === 'rest' && snapshot.state === 'running';
  const tip = BREAK_TIPS[snapshot.cycleCount % BREAK_TIPS.length];

  const displaySeconds = isResting
    ? snapshot.restMode === 'countup'
      ? snapshot.elapsedSeconds
      : snapshot.remainingSeconds
    : snapshot.restMode === 'countdown'
      ? snapshot.activePlan.restSeconds
      : 0;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isResting) {
          void onWindowCommand('dismiss-overlay');
        } else {
          void onDispatch({ type: 'skip' });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isResting, onDispatch, onWindowCommand]);

  return (
    <div className="overlay-backdrop">
      <div className="overlay-card" role="dialog" aria-modal="true" aria-label="休息提醒">
        <span className="status-pill rest">
          <span className="status-dot" />
          {isResting ? '休息恢复中' : `已完成「${snapshot.activePlan.name}」`}
        </span>

        <h1 className="overlay-title">{isResting ? '放松视线，活动肩颈' : '该起身休息一下了'}</h1>

        {settings.breakTipsEnabled && <p className="overlay-tip">{tip}</p>}

        <div className="overlay-clock tabular">{formatClock(displaySeconds)}</div>

        <div className="overlay-actions">
          {isResting ? (
            <>
              <button type="button" className="btn btn-rest" onClick={() => void onDispatch({ type: 'skip' })}>
                结束休息
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void onWindowCommand('dismiss-overlay')}
              >
                收起遮罩
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-rest" onClick={() => void onDispatch({ type: 'start-rest' })}>
                开始休息
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void onDispatch({ type: 'snooze', minutes: settings.snoozeMinutes })}
              >
                延后 {settings.snoozeMinutes} 分钟
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => void onDispatch({ type: 'skip' })}>
                跳过这次
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
