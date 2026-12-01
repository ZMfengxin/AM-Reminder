import { Pause, Play, Plus, RotateCcw, SkipForward } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ClientSnapshot } from '../platform/app-client';
import { BREAK_TIPS } from '../shared/defaults';
import { isWithinDndWindow } from '../shared/dnd';
import { computeTodaySummary, formatClock, formatDurationHuman } from '../shared/stats';
import type { TimerAction } from '../shared/ipc';

interface TimerViewProps {
  clientState: ClientSnapshot;
  onDispatch: (action: TimerAction) => Promise<void>;
  onUpdateRestMode: (restMode: 'countdown' | 'countup') => Promise<void>;
  onOpenPlansSettings: () => void;
}

const RADIUS = 94;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function TimerView({ clientState, onDispatch, onUpdateRestMode, onOpenPlansSettings }: TimerViewProps) {
  const { settings, sessions, snapshot, platform } = clientState;
  const [pendingPlanSwitch, setPendingPlanSwitch] = useState<string | null>(null);

  const today = useMemo(
    () => computeTodaySummary(sessions, settings.dailyGoalMinutes),
    [sessions, settings.dailyGoalMinutes],
  );

  const dndActiveNow = isWithinDndWindow(Date.now(), settings.dnd);
  const displaySeconds =
    snapshot.phase === 'rest' && snapshot.restMode === 'countup'
      ? snapshot.elapsedSeconds
      : snapshot.remainingSeconds;
  const clockText = formatClock(displaySeconds);
  const dashOffset = CIRCUMFERENCE * (1 - snapshot.progress);

  const statusMeta = (() => {
    if (snapshot.state === 'break_pending') return { text: '休息待确认', cls: 'rest' };
    if (snapshot.state === 'dnd_paused') return { text: '勿扰自动暂停', cls: 'warning' };
    if (snapshot.state === 'paused') {
      const reasonMap: Record<string, string> = {
        lock: '已暂停 · 锁屏',
        idle: '已暂停 · 离开',
        manual: '已暂停',
      };
      return { text: reasonMap[snapshot.pauseReason ?? 'manual'] ?? '已暂停', cls: 'warning' };
    }
    if (snapshot.state === 'running') {
      if (snapshot.phase === 'rest') return { text: '休息中', cls: 'rest' };
      return { text: snapshot.isSnoozed ? '延后提醒中' : '专注中', cls: 'focus' };
    }
    return { text: '准备开始', cls: '' };
  })();

  const subLabel = (() => {
    if (snapshot.phase === 'rest') {
      return snapshot.restMode === 'countup' ? '已休息时长' : '休息倒计时';
    }
    return snapshot.isSnoozed ? '延后倒计时' : '工作倒计时';
  })();

  const breakTip = BREAK_TIPS[snapshot.cycleCount % BREAK_TIPS.length];
  const showInlineBreakBanner =
    snapshot.state === 'break_pending' && (platform !== 'electron' || !settings.breakOverlayEnabled);

  const handlePlanClick = (planId: string) => {
    if (planId === snapshot.activePlan.id) return;
    if (snapshot.state === 'running' || snapshot.state === 'paused') {
      setPendingPlanSwitch(planId);
      return;
    }
    void onDispatch({ type: 'switch-plan', planId });
  };

  const formatPlanChipLabel = (seconds: number) =>
    seconds >= 60 && seconds % 60 === 0 ? `${seconds / 60}分钟` : `${seconds}秒`;

  return (
    <div className="stack-md">
      {showInlineBreakBanner && (
        <section className="break-banner" aria-live="polite">
          <div className="break-banner-title">本轮专注已完成，起来活动一下吧</div>
          {settings.breakTipsEnabled && <div className="break-banner-tip">{breakTip}</div>}
          <div className="break-banner-actions">
            <button type="button" className="btn btn-rest btn-sm" onClick={() => void onDispatch({ type: 'start-rest' })}>
              开始休息
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void onDispatch({ type: 'snooze', minutes: settings.snoozeMinutes })}
            >
              延后 {settings.snoozeMinutes} 分钟
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void onDispatch({ type: 'skip' })}>
              跳过
            </button>
          </div>
        </section>
      )}

      <section className="widget-card">
        <div className="widget-header">
          <span className={`status-pill ${statusMeta.cls}`}>
            <span className="status-dot" />
            {statusMeta.text}
          </span>
          <span className="plan-badge">
            {snapshot.activePlan.name} ·{' '}
            {snapshot.restMode === 'countdown'
              ? `休息${Math.round(snapshot.activePlan.restSeconds / 60)}分`
              : '自由休息'}
          </span>
        </div>

        <div className="timer-stage">
          <div className="ring-wrap">
            <svg className="ring-svg" viewBox="0 0 210 210" aria-hidden="true">
              <circle className="ring-track" cx="105" cy="105" r={RADIUS} />
              <circle
                className={`ring-arc ${snapshot.phase === 'rest' ? 'rest' : ''} ${
                  snapshot.state === 'paused' || snapshot.state === 'dnd_paused' ? 'paused' : ''
                }`}
                cx="105"
                cy="105"
                r={RADIUS}
                strokeDasharray={CIRCUMFERENCE}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <div className="ring-center">
              <div className="hero-time tabular">{clockText}</div>
              <div className="hero-sublabel">{subLabel}</div>
            </div>
          </div>

          <div className="transport-row">
            {snapshot.state === 'break_pending' ? (
              <>
                <button type="button" className="btn btn-rest" onClick={() => void onDispatch({ type: 'start-rest' })}>
                  <Play size={16} />
                  开始休息
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void onDispatch({ type: 'snooze', minutes: settings.snoozeMinutes })}
                >
                  延后 {settings.snoozeMinutes} 分钟
                </button>
                <button
                  type="button"
                  className="btn-icon"
                  title="跳过本次休息"
                  aria-label="跳过本次休息"
                  onClick={() => void onDispatch({ type: 'skip' })}
                >
                  <SkipForward size={16} />
                </button>
              </>
            ) : snapshot.phase === 'rest' ? (
              <>
                <button type="button" className="btn btn-rest" onClick={() => void onDispatch({ type: 'skip' })}>
                  结束休息
                </button>
                <button
                  type="button"
                  className="btn-icon"
                  title={snapshot.state === 'running' ? '暂停休息' : '继续休息'}
                  aria-label="暂停或继续休息"
                  onClick={() => void onDispatch({ type: 'toggle' })}
                >
                  {snapshot.state === 'running' ? <Pause size={16} /> : <Play size={16} />}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="btn-icon"
                  title="重置当前计时 (R)"
                  aria-label="重置当前计时"
                  disabled={snapshot.state === 'idle'}
                  onClick={() => void onDispatch({ type: 'reset' })}
                >
                  <RotateCcw size={16} />
                </button>
                <button type="button" className="btn btn-primary" onClick={() => void onDispatch({ type: 'toggle' })}>
                  {snapshot.state === 'running' ? <Pause size={16} /> : <Play size={16} />}
                  {snapshot.state === 'running'
                    ? '暂停'
                    : snapshot.state === 'paused' || snapshot.state === 'dnd_paused'
                      ? '继续专注'
                      : '开始专注'}
                </button>
                <button
                  type="button"
                  className="btn-icon"
                  title="跳过工作阶段 (S)"
                  aria-label="跳过工作阶段"
                  disabled={snapshot.state === 'idle'}
                  onClick={() => void onDispatch({ type: 'skip' })}
                >
                  <SkipForward size={16} />
                </button>
              </>
            )}
          </div>
        </div>

        <div className="preset-strip">
          {settings.plans.map((plan) => (
            <button
              key={plan.id}
              type="button"
              className={`preset-pill ${plan.id === snapshot.activePlan.id ? 'active' : ''}`}
              onClick={() => handlePlanClick(plan.id)}
            >
              {plan.name} {formatPlanChipLabel(plan.workSeconds)}
            </button>
          ))}
          <button
            type="button"
            className="preset-pill"
            title="管理计时方案"
            aria-label="管理计时方案"
            onClick={onOpenPlansSettings}
          >
            <Plus size={12} style={{ verticalAlign: '-1px' }} />
          </button>

          <div style={{ marginLeft: 'auto' }}>
            <div className="segmented-nav" role="group" aria-label="休息计时模式">
              <button
                type="button"
                className={`segmented-btn ${snapshot.restMode === 'countdown' ? 'active' : ''}`}
                style={{ padding: '3px 8px', fontSize: '11.5px' }}
                onClick={() => void onUpdateRestMode('countdown')}
              >
                倒计时休
              </button>
              <button
                type="button"
                className={`segmented-btn ${snapshot.restMode === 'countup' ? 'active' : ''}`}
                style={{ padding: '3px 8px', fontSize: '11.5px' }}
                onClick={() => void onUpdateRestMode('countup')}
              >
                正计时休
              </button>
            </div>
          </div>
        </div>

        {pendingPlanSwitch && (
          <div className="inline-confirm">
            <span>当前计时正在进行，确定切换方案吗？</span>
            <div className="inline-confirm-actions">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  const target = pendingPlanSwitch;
                  setPendingPlanSwitch(null);
                  void onDispatch({ type: 'switch-plan', planId: target });
                }}
              >
                切换
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setPendingPlanSwitch(null)}
              >
                取消
              </button>
            </div>
          </div>
        )}
      </section>

      <div className="bento-grid-2">
        <article className="micro-widget">
          <div className="micro-title">
            <span>今日专注目标</span>
            <span className="tabular">{Math.round(today.goalProgress * 100)}%</span>
          </div>
          <div className="micro-value tabular">{formatDurationHuman(today.workSeconds)}</div>
          <div className="progress-bar-track">
            <div className="progress-bar-fill" style={{ transform: `scaleX(${today.goalProgress})` }} />
          </div>
          <div className="micro-caption tabular">
            目标 {settings.dailyGoalMinutes} 分钟 · 已完成 {today.completedSessions} 轮
          </div>
        </article>

        <article className="micro-widget">
          <div className="micro-title">
            <span>节律与守护</span>
            <span className="tabular">连续 {today.streakDays} 天</span>
          </div>
          <div className="micro-value">{dndActiveNow ? '勿扰时段中' : '守护已就绪'}</div>
          <div className="micro-caption">
            {settings.dnd.enabled
              ? `勿扰 ${settings.dnd.startTime}–${settings.dnd.endTime}`
              : '未开启勿扰时段'}
            {platform === 'electron' && settings.desktop.pauseOnLock ? ' · 锁屏自动暂停' : ''}
          </div>
        </article>
      </div>
    </div>
  );
}
