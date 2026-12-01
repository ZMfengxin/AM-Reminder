import { Maximize2, Pause, Play, SkipForward } from 'lucide-react';
import type { ClientSnapshot } from '../platform/app-client';
import type { TimerAction, WindowCommand } from '../shared/ipc';
import { formatClock } from '../shared/stats';

interface MiniWidgetProps {
  clientState: ClientSnapshot;
  onDispatch: (action: TimerAction) => Promise<void>;
  onWindowCommand: (cmd: WindowCommand) => Promise<void>;
}

const MINI_RADIUS = 23;
const MINI_CIRC = 2 * Math.PI * MINI_RADIUS;

export function MiniWidget({ clientState, onDispatch, onWindowCommand }: MiniWidgetProps) {
  const { snapshot } = clientState;
  const displaySeconds =
    snapshot.phase === 'rest' && snapshot.restMode === 'countup'
      ? snapshot.elapsedSeconds
      : snapshot.remainingSeconds;
  const dashOffset = MINI_CIRC * (1 - snapshot.progress);

  const phaseText = (() => {
    if (snapshot.state === 'break_pending') return { label: '该休息了', cls: 'rest' };
    if (snapshot.state === 'dnd_paused') return { label: '勿扰暂停', cls: 'warning' };
    if (snapshot.state === 'paused') return { label: '已暂停', cls: 'warning' };
    if (snapshot.state === 'running') {
      return snapshot.phase === 'rest' ? { label: '休息中', cls: 'rest' } : { label: '专注中', cls: '' };
    }
    return { label: '准备开始', cls: '' };
  })();

  return (
    <div className="mini-widget-shell">
      <div className="mini-widget-card">
        <div className="mini-left">
          <div className="mini-ring-wrap">
            <svg className="ring-svg" viewBox="0 0 56 56" aria-hidden="true">
              <circle className="ring-track" cx="28" cy="28" r={MINI_RADIUS} style={{ strokeWidth: 5 }} />
              <circle
                className={`ring-arc ${snapshot.phase === 'rest' ? 'rest' : ''} ${
                  snapshot.state === 'paused' || snapshot.state === 'dnd_paused' ? 'paused' : ''
                }`}
                cx="28"
                cy="28"
                r={MINI_RADIUS}
                style={{ strokeWidth: 5 }}
                strokeDasharray={MINI_CIRC}
                strokeDashoffset={dashOffset}
              />
            </svg>
          </div>

          <div className="mini-info">
            <div className={`mini-phase ${phaseText.cls}`}>{phaseText.label}</div>
            <div className="mini-time tabular">{formatClock(displaySeconds)}</div>
            <div className="mini-plan">{snapshot.activePlan.name}</div>
          </div>
        </div>

        <div className="mini-controls">
          {snapshot.state === 'break_pending' ? (
            <button
              type="button"
              className="btn-icon"
              style={{
                width: '32px',
                height: '32px',
                background: 'var(--rest-fill)',
                borderColor: 'var(--rest-fill)',
                color: 'var(--on-fill)',
              }}
              title="开始休息"
              aria-label="开始休息"
              onClick={() => void onDispatch({ type: 'start-rest' })}
            >
              <Play size={14} />
            </button>
          ) : snapshot.phase === 'rest' && snapshot.state === 'running' ? (
            <button
              type="button"
              className="btn-icon"
              style={{
                width: '32px',
                height: '32px',
                background: 'var(--rest-fill)',
                borderColor: 'var(--rest-fill)',
                color: 'var(--on-fill)',
              }}
              title="结束休息"
              aria-label="结束休息"
              onClick={() => void onDispatch({ type: 'skip' })}
            >
              <SkipForward size={14} />
            </button>
          ) : (
            <button
              type="button"
              className="btn-icon"
              style={{
                width: '32px',
                height: '32px',
                background: 'var(--primary-fill)',
                borderColor: 'var(--primary-fill)',
                color: 'var(--on-fill)',
              }}
              title={snapshot.state === 'running' ? '暂停' : '开始'}
              aria-label={snapshot.state === 'running' ? '暂停' : '开始'}
              onClick={() => void onDispatch({ type: 'toggle' })}
            >
              {snapshot.state === 'running' ? <Pause size={14} /> : <Play size={14} />}
            </button>
          )}

          <button
            type="button"
            className="btn-icon"
            style={{ width: '32px', height: '32px' }}
            title="展开主窗口"
            aria-label="展开主窗口"
            onClick={() => void onWindowCommand('open-main')}
          >
            <Maximize2 size={13} />
          </button>
        </div>
      </div>
    </div>
  );
}
