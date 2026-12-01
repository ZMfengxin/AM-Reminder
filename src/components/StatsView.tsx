import { useMemo, useState } from 'react';
import type { ClientSnapshot } from '../platform/app-client';
import { computeDailyTrend, computeTodaySummary, formatDurationHuman } from '../shared/stats';
import { TrendChart } from './TrendChart';

interface StatsViewProps {
  clientState: ClientSnapshot;
}

export function StatsView({ clientState }: StatsViewProps) {
  const { sessions, settings } = clientState;
  const [rangeDays, setRangeDays] = useState<7 | 30>(7);
  const [filterType, setFilterType] = useState<'all' | 'work' | 'rest'>('all');

  const today = useMemo(
    () => computeTodaySummary(sessions, settings.dailyGoalMinutes),
    [sessions, settings.dailyGoalMinutes],
  );

  const trend = useMemo(() => computeDailyTrend(sessions, rangeDays), [sessions, rangeDays]);

  const filteredSessions = useMemo(() => {
    const list =
      filterType === 'all' ? sessions : sessions.filter((s) => s.type === filterType);
    return [...list].sort((a, b) => b.startedAt - a.startedAt).slice(0, 30);
  }, [sessions, filterType]);

  const formatTimestamp = (ms: number) => {
    const d = new Date(ms);
    const month = d.getMonth() + 1;
    const day = d.getDate();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${month}/${day} ${hh}:${mm}`;
  };

  const statusLabel: Record<string, string> = {
    completed: '完成',
    skipped: '跳过',
    'reset-partial': '部分',
  };

  return (
    <div className="stack-md">
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">今日专注</div>
          <div className="kpi-value tabular">{formatDurationHuman(today.workSeconds)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">今日休息</div>
          <div className="kpi-value tabular">{formatDurationHuman(today.restSeconds)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">今日完成轮数</div>
          <div className="kpi-value tabular">{today.completedSessions} 轮</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">连续打卡</div>
          <div className="kpi-value tabular">{today.streakDays} 天</div>
        </div>
      </div>

      <section className="widget-card">
        <div className="widget-header">
          <span className="setting-title">专注趋势</span>
          <div className="segmented-nav" role="group" aria-label="趋势时间范围">
            <button
              type="button"
              className={`segmented-btn ${rangeDays === 7 ? 'active' : ''}`}
              style={{ padding: '4px 10px', fontSize: '12px' }}
              onClick={() => setRangeDays(7)}
            >
              近 7 天
            </button>
            <button
              type="button"
              className={`segmented-btn ${rangeDays === 30 ? 'active' : ''}`}
              style={{ padding: '4px 10px', fontSize: '12px' }}
              onClick={() => setRangeDays(30)}
            >
              近 30 天
            </button>
          </div>
        </div>
        <TrendChart points={trend} themeKey={settings.theme} />
      </section>

      <section className="widget-card">
        <div className="widget-header">
          <span className="setting-title">近期记录</span>
          <div className="segmented-nav" role="group" aria-label="记录筛选">
            {(['all', 'work', 'rest'] as const).map((t) => (
              <button
                key={t}
                type="button"
                className={`segmented-btn ${filterType === t ? 'active' : ''}`}
                style={{ padding: '4px 9px', fontSize: '12px' }}
                onClick={() => setFilterType(t)}
              >
                {t === 'all' ? '全部' : t === 'work' ? '专注' : '休息'}
              </button>
            ))}
          </div>
        </div>

        {filteredSessions.length === 0 ? (
          <div className="empty-state">暂无记录，完成第一轮专注后会在这里自动归档</div>
        ) : (
          <div className="session-list">
            {filteredSessions.map((s) => (
              <div key={s.id} className="session-row">
                <div className="session-left">
                  <span className={`session-dot ${s.type === 'rest' ? 'rest' : ''}`} />
                  <div>
                    <div className="session-name">
                      {s.type === 'work' ? '专注' : '休息'} · {s.planName}
                    </div>
                    <div className="session-meta tabular">
                      {formatTimestamp(s.startedAt)} · {statusLabel[s.status] ?? '完成'}
                    </div>
                  </div>
                </div>
                <div className="session-right">
                  <div className="session-dur tabular">{formatDurationHuman(s.durationSeconds)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
