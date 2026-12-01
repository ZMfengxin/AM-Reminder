import { Check, Copy, Download, Pencil, Plus, Trash2, Upload, Volume2 } from 'lucide-react';
import { useRef, useState } from 'react';
import type { ClientSnapshot } from '../platform/app-client';
import { BUILTIN_SOUNDS } from '../shared/defaults';
import type { AppSettings, PresetPlan, RestMode, ThemeMode } from '../shared/types';

interface SettingsViewProps {
  clientState: ClientSnapshot;
  onUpdateSettings: (next: AppSettings) => Promise<void>;
  onAddCustomSound: (file: File) => Promise<{ id: string }>;
  onDeleteCustomSound: (id: string) => Promise<void>;
  onPreviewSound: (soundId: string) => Promise<void>;
  onExportBackup: () => Promise<string>;
  onImportBackup: (jsonText: string) => Promise<{ ok: boolean; error?: string }>;
  onResetAll: () => Promise<void>;
}

interface PlanDraft {
  id: string | null;
  name: string;
  workValue: number;
  workUnit: 'min' | 'sec';
  restMode: RestMode;
  restMinutes: number;
}

function SwitchControl({
  checked,
  label,
  onToggle,
}: {
  checked: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`switch ${checked ? 'checked' : ''}`}
      onClick={onToggle}
    />
  );
}

export function SettingsView({
  clientState,
  onUpdateSettings,
  onAddCustomSound,
  onDeleteCustomSound,
  onPreviewSound,
  onExportBackup,
  onImportBackup,
  onResetAll,
}: SettingsViewProps) {
  const { settings, customSounds, platform } = clientState;
  const isElectron = platform === 'electron';

  const [planDraft, setPlanDraft] = useState<PlanDraft | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean } | null>(null);
  const soundInputRef = useRef<HTMLInputElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const patchSettings = (partial: Partial<AppSettings>) =>
    void onUpdateSettings({ ...settings, ...partial });

  const patchDesktop = (partial: Partial<AppSettings['desktop']>) =>
    void onUpdateSettings({
      ...settings,
      desktop: { ...settings.desktop, ...partial },
    });

  const patchDnd = (partial: Partial<AppSettings['dnd']>) =>
    void onUpdateSettings({
      ...settings,
      dnd: { ...settings.dnd, ...partial },
    });

  const openNewPlan = () => {
    setPlanDraft({
      id: null,
      name: '',
      workValue: 45,
      workUnit: 'min',
      restMode: 'countdown',
      restMinutes: 5,
    });
  };

  const openEditPlan = (plan: PresetPlan) => {
    const useSec = plan.workSeconds < 60 || plan.workSeconds % 60 !== 0;
    setPlanDraft({
      id: plan.id,
      name: plan.name,
      workValue: useSec ? plan.workSeconds : plan.workSeconds / 60,
      workUnit: useSec ? 'sec' : 'min',
      restMode: plan.restMode,
      restMinutes: Math.max(1, Math.round(plan.restSeconds / 60)),
    });
  };

  const savePlanDraft = () => {
    if (!planDraft) return;
    const rawWork = Math.max(1, Math.round(planDraft.workValue || 1));
    const workSeconds = Math.max(10, Math.min(240 * 60, planDraft.workUnit === 'sec' ? rawWork : rawWork * 60));
    const restSeconds = Math.max(60, Math.min(60 * 60, Math.round(planDraft.restMinutes || 5) * 60));
    const name = planDraft.name.trim() || `${Math.round(workSeconds / 60)}分钟专注`;

    let nextPlans: PresetPlan[];
    if (planDraft.id) {
      nextPlans = settings.plans.map((p) =>
        p.id === planDraft.id ? { ...p, name, workSeconds, restMode: planDraft.restMode, restSeconds } : p,
      );
    } else {
      if (settings.plans.length >= 8) {
        setFeedback({ text: '最多支持保留 8 个计时方案', error: true });
        return;
      }
      const newPlan: PresetPlan = {
        id: `plan_${Date.now().toString(36)}`,
        name,
        workSeconds,
        restMode: planDraft.restMode,
        restSeconds,
      };
      nextPlans = [...settings.plans, newPlan];
    }

    setPlanDraft(null);
    void onUpdateSettings({ ...settings, plans: nextPlans });
  };

  const deletePlan = (planId: string) => {
    if (settings.plans.length <= 1) return;
    const nextPlans = settings.plans.filter((p) => p.id !== planId);
    const nextActive = settings.activePlanId === planId ? nextPlans[0].id : settings.activePlanId;
    void onUpdateSettings({ ...settings, plans: nextPlans, activePlanId: nextActive });
  };

  const handleSoundUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const saved = await onAddCustomSound(file);
      await onUpdateSettings({ ...settings, soundId: saved.id });
      setFeedback({ text: '自定义铃声已保存并设为当前提示音' });
    } catch {
      setFeedback({ text: '音频保存失败，请确认文件格式有效', error: true });
    }
  };

  const handleExportDownload = async () => {
    const json = await onExportBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `am-reminder-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setFeedback({ text: '已生成并导出 JSON 备份文件' });
  };

  const handleExportCopy = async () => {
    const json = await onExportBackup();
    try {
      await navigator.clipboard.writeText(json);
      setFeedback({ text: '备份 JSON 已复制到剪贴板' });
    } catch {
      setFeedback({ text: '剪贴板写入受限，请改用文件导出', error: true });
    }
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const res = await onImportBackup(text);
    setFeedback(res.ok ? { text: '备份数据已恢复' } : { text: res.error ?? '导入失败', error: true });
  };

  const handleImportPaste = async () => {
    const res = await onImportBackup(pasteText);
    if (res.ok) {
      setPasteOpen(false);
      setPasteText('');
      setFeedback({ text: '备份数据已从文本导入并生效' });
    } else {
      setFeedback({ text: res.error ?? '导入失败', error: true });
    }
  };

  return (
    <div className="stack-md">
      {feedback && (
        <div className={`feedback-line ${feedback.error ? 'error' : ''}`} role="status">
          {feedback.text}
        </div>
      )}

      {/* 1. 计时方案 */}
      <div>
        <div className="settings-group-label">计时方案</div>
        <div className="settings-group">
          {settings.plans.map((plan) => (
            <div key={plan.id} className="plan-row">
              <div className="setting-text">
                <div className="setting-title">
                  {plan.name}{' '}
                  {plan.id === settings.activePlanId && (
                    <span style={{ color: 'var(--primary-text)', fontSize: '11.5px', fontWeight: 600 }}>
                      · 当前使用
                    </span>
                  )}
                </div>
                <div className="setting-desc tabular">
                  工作{' '}
                  {plan.workSeconds >= 60 && plan.workSeconds % 60 === 0
                    ? `${plan.workSeconds / 60} 分钟`
                    : `${plan.workSeconds} 秒`}{' '}
                  · {plan.restMode === 'countdown' ? `休息倒计时 ${Math.round(plan.restSeconds / 60)} 分钟` : '自由正计时休息'}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  className="btn-icon"
                  style={{ width: '32px', height: '32px' }}
                  title="编辑方案"
                  aria-label={`编辑方案 ${plan.name}`}
                  onClick={() => openEditPlan(plan)}
                >
                  <Pencil size={14} />
                </button>
                {settings.plans.length > 1 && (
                  <button
                    type="button"
                    className="btn-icon"
                    style={{ width: '32px', height: '32px' }}
                    title="删除方案"
                    aria-label={`删除方案 ${plan.name}`}
                    onClick={() => deletePlan(plan.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>
          ))}

          {planDraft ? (
            <div className="plan-editor-box">
              <div className="form-field">
                <label className="form-label" htmlFor="planName">
                  方案名称
                </label>
                <input
                  id="planName"
                  type="text"
                  className="field-input"
                  placeholder="例如：深度编码"
                  value={planDraft.name}
                  onChange={(e) => setPlanDraft({ ...planDraft, name: e.target.value })}
                />
              </div>

              <div className="form-grid-2">
                <div className="form-field">
                  <label className="form-label" htmlFor="workVal">
                    工作时长
                  </label>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input
                      id="workVal"
                      type="number"
                      min={1}
                      className="field-input"
                      style={{ width: '100%' }}
                      value={planDraft.workValue}
                      onChange={(e) => setPlanDraft({ ...planDraft, workValue: Number(e.target.value) })}
                    />
                    <select
                      className="field-select"
                      value={planDraft.workUnit}
                      onChange={(e) => setPlanDraft({ ...planDraft, workUnit: e.target.value as 'min' | 'sec' })}
                    >
                      <option value="min">分</option>
                      <option value="sec">秒</option>
                    </select>
                  </div>
                </div>

                <div className="form-field">
                  <label className="form-label" htmlFor="restModeSelect">
                    休息方式
                  </label>
                  <select
                    id="restModeSelect"
                    className="field-select"
                    value={planDraft.restMode}
                    onChange={(e) => setPlanDraft({ ...planDraft, restMode: e.target.value as RestMode })}
                  >
                    <option value="countdown">倒计时休息</option>
                    <option value="countup">自由正计时</option>
                  </select>
                </div>
              </div>

              {planDraft.restMode === 'countdown' && (
                <div className="form-field">
                  <label className="form-label" htmlFor="restMin">
                    休息时长（分钟）
                  </label>
                  <input
                    id="restMin"
                    type="number"
                    min={1}
                    max={60}
                    className="field-input compact"
                    value={planDraft.restMinutes}
                    onChange={(e) => setPlanDraft({ ...planDraft, restMinutes: Number(e.target.value) })}
                  />
                </div>
              )}

              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPlanDraft(null)}>
                  取消
                </button>
                <button type="button" className="btn btn-primary btn-sm" onClick={savePlanDraft}>
                  <Check size={14} />
                  保存方案
                </button>
              </div>
            </div>
          ) : (
            <div className="setting-row">
              <span className="setting-desc">最多保存 8 个计时方案</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={settings.plans.length >= 8}
                onClick={openNewPlan}
              >
                <Plus size={14} />
                新增方案
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 2. 提醒与休息遮罩 */}
      <div>
        <div className="settings-group-label">提醒与休息</div>
        <div className="settings-group">
          <div className="setting-row">
            <div className="setting-text">
              <div className="setting-title">系统通知提醒</div>
              <div className="setting-desc">专注完成或休息结束时推送系统通知</div>
            </div>
            <SwitchControl
              checked={settings.notificationsEnabled}
              label="系统通知提醒"
              onToggle={() => patchSettings({ notificationsEnabled: !settings.notificationsEnabled })}
            />
          </div>

          <div className="setting-row">
            <div className="setting-text">
              <div className="setting-title">温柔休息遮罩</div>
              <div className="setting-desc">
                {isElectron ? '到点弹出半透明休息卡片，支持延后或跳过' : '到点在页面顶部显示休息提示卡'}
              </div>
            </div>
            <SwitchControl
              checked={settings.breakOverlayEnabled}
              label="温柔休息遮罩"
              onToggle={() => patchSettings({ breakOverlayEnabled: !settings.breakOverlayEnabled })}
            />
          </div>

          <div className="setting-row">
            <div className="setting-text">
              <div className="setting-title">休息护眼与拉伸建议</div>
              <div className="setting-desc">在休息卡片中展示简短活动提示</div>
            </div>
            <SwitchControl
              checked={settings.breakTipsEnabled}
              label="休息护眼与拉伸建议"
              onToggle={() => patchSettings({ breakTipsEnabled: !settings.breakTipsEnabled })}
            />
          </div>

          <div className="setting-row">
            <div className="setting-text">
              <div className="setting-title">延后提醒时长</div>
              <div className="setting-desc">点击“延后”后重新提醒的时间</div>
            </div>
            <select
              className="field-select"
              value={settings.snoozeMinutes}
              onChange={(e) => patchSettings({ snoozeMinutes: Number(e.target.value) })}
            >
              <option value={3}>3 分钟</option>
              <option value={5}>5 分钟</option>
              <option value={10}>10 分钟</option>
              <option value={15}>15 分钟</option>
            </select>
          </div>

          <div className="setting-row">
            <div className="setting-text">
              <div className="setting-title">提示音</div>
              <div className="setting-desc">使用本地合成音或自定义音频文件</div>
            </div>
            <SwitchControl
              checked={settings.soundEnabled}
              label="提示音"
              onToggle={() => patchSettings({ soundEnabled: !settings.soundEnabled })}
            />
          </div>

          <div className="setting-row">
            <div className="setting-text">
              <div className="setting-title">当前提示音效</div>
              <div className="setting-desc">支持内置音与自定义音频</div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <select
                className="field-select"
                value={settings.soundId}
                onChange={(e) => patchSettings({ soundId: e.target.value })}
              >
                {BUILTIN_SOUNDS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
                {customSounds.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} (自定义)
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn-icon"
                style={{ width: '32px', height: '32px' }}
                title="试听提示音"
                aria-label="试听提示音"
                onClick={() => void onPreviewSound(settings.soundId)}
              >
                <Volume2 size={14} />
              </button>
            </div>
          </div>

          <div className="setting-row">
            <div className="setting-text">
              <div className="setting-title">上传自定义铃声</div>
              <div className="setting-desc">独立存储于本地文件/IndexedDB，不占配置空间</div>
            </div>
            <div>
              <input
                ref={soundInputRef}
                type="file"
                accept="audio/*,.mp3,.wav,.aac,.m4a,.ogg"
                style={{ display: 'none' }}
                onChange={(e) => {
                  void handleSoundUpload(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => soundInputRef.current?.click()}>
                选择音频
              </button>
            </div>
          </div>

          {customSounds.map((cs) => (
            <div key={cs.id} className="setting-row">
              <div className="setting-text">
                <div className="setting-title">{cs.name}</div>
                <div className="setting-desc tabular">{Math.max(1, Math.round(cs.size / 1024))} KB</div>
              </div>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  className="btn-icon"
                  style={{ width: '30px', height: '30px' }}
                  title="试听"
                  onClick={() => void onPreviewSound(cs.id)}
                >
                  <Volume2 size={13} />
                </button>
                <button
                  type="button"
                  className="btn-icon"
                  style={{ width: '30px', height: '30px' }}
                  title="删除"
                  onClick={() => void onDeleteCustomSound(cs.id)}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 3. 智能暂停与勿扰 */}
      <div>
        <div className="settings-group-label">智能暂停与勿扰</div>
        <div className="settings-group">
          <div className="setting-row">
            <div className="setting-text">
              <div className="setting-title">午休 / 勿扰时段自动暂停</div>
              <div className="setting-desc">进入设定时间段后自动暂停，结束后自动恢复</div>
            </div>
            <SwitchControl
              checked={settings.dnd.enabled}
              label="午休勿扰时段"
              onToggle={() => patchDnd({ enabled: !settings.dnd.enabled })}
            />
          </div>

          {settings.dnd.enabled && (
            <div className="setting-row">
              <div className="setting-title">勿扰时间范围</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input
                  type="time"
                  className="field-input tabular"
                  value={settings.dnd.startTime}
                  onChange={(e) => patchDnd({ startTime: e.target.value })}
                />
                <span className="setting-desc">至</span>
                <input
                  type="time"
                  className="field-input tabular"
                  value={settings.dnd.endTime}
                  onChange={(e) => patchDnd({ endTime: e.target.value })}
                />
              </div>
            </div>
          )}

          {isElectron && (
            <>
              <div className="setting-row">
                <div className="setting-text">
                  <div className="setting-title">锁屏或休眠时自动暂停</div>
                  <div className="setting-desc">离开电脑锁屏时自动保留当前进度</div>
                </div>
                <SwitchControl
                  checked={settings.desktop.pauseOnLock}
                  label="锁屏或休眠时自动暂停"
                  onToggle={() => patchDesktop({ pauseOnLock: !settings.desktop.pauseOnLock })}
                />
              </div>

              <div className="setting-row">
                <div className="setting-text">
                  <div className="setting-title">无操作空闲处理</div>
                  <div className="setting-desc">检测到长期无鼠标/键盘输入时的动作</div>
                </div>
                <select
                  className="field-select"
                  value={settings.desktop.idleAction}
                  onChange={(e) =>
                    patchDesktop({ idleAction: e.target.value as AppSettings['desktop']['idleAction'] })
                  }
                >
                  <option value="none">不处理</option>
                  <option value="pause">自动暂停</option>
                  <option value="reset">重置计时</option>
                </select>
              </div>

              {settings.desktop.idleAction !== 'none' && (
                <div className="setting-row">
                  <div className="setting-title">空闲判定时间</div>
                  <select
                    className="field-select"
                    value={settings.desktop.idleThresholdMinutes}
                    onChange={(e) => patchDesktop({ idleThresholdMinutes: Number(e.target.value) })}
                  >
                    <option value={3}>3 分钟</option>
                    <option value={5}>5 分钟</option>
                    <option value={10}>10 分钟</option>
                    <option value={15}>15 分钟</option>
                  </select>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* 4. 外观与桌面 */}
      <div>
        <div className="settings-group-label">外观与目标</div>
        <div className="settings-group">
          <div className="setting-row">
            <div className="setting-title">主题外观</div>
            <div className="segmented-nav" role="group" aria-label="主题模式">
              {(
                [
                  ['system', '跟随系统'],
                  ['light', '浅色'],
                  ['dark', '深色'],
                ] as Array<[ThemeMode, string]>
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  className={`segmented-btn ${settings.theme === val ? 'active' : ''}`}
                  style={{ padding: '4px 10px', fontSize: '12px' }}
                  onClick={() => patchSettings({ theme: val })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="setting-row">
            <div className="setting-text">
              <div className="setting-title">每日专注目标</div>
              <div className="setting-desc">用于首页目标进度条统计</div>
            </div>
            <select
              className="field-select"
              value={settings.dailyGoalMinutes}
              onChange={(e) => patchSettings({ dailyGoalMinutes: Number(e.target.value) })}
            >
              <option value={60}>60 分钟</option>
              <option value={120}>120 分钟</option>
              <option value={180}>180 分钟</option>
              <option value={240}>240 分钟</option>
              <option value={300}>300 分钟</option>
              <option value={360}>360 分钟</option>
            </select>
          </div>

          {isElectron && (
            <>
              <div className="setting-row">
                <div className="setting-text">
                  <div className="setting-title">关闭窗口时最小化到托盘</div>
                  <div className="setting-desc">保持后台计时与系统托盘快捷菜单</div>
                </div>
                <SwitchControl
                  checked={settings.desktop.minimizeToTrayOnClose}
                  label="关闭窗口最小化到托盘"
                  onToggle={() => patchDesktop({ minimizeToTrayOnClose: !settings.desktop.minimizeToTrayOnClose })}
                />
              </div>

              <div className="setting-row">
                <div className="setting-text">
                  <div className="setting-title">迷你小组件始终置顶</div>
                  <div className="setting-desc">悬浮窗保持在桌面最前方</div>
                </div>
                <SwitchControl
                  checked={settings.desktop.miniAlwaysOnTop}
                  label="迷你小组件始终置顶"
                  onToggle={() => patchDesktop({ miniAlwaysOnTop: !settings.desktop.miniAlwaysOnTop })}
                />
              </div>

              <div className="setting-row">
                <div className="setting-text">
                  <div className="setting-title">开机自启动</div>
                  <div className="setting-desc">登录 Windows 后自动启动（打包版生效）</div>
                </div>
                <SwitchControl
                  checked={settings.desktop.autoStart}
                  label="开机自启动"
                  onToggle={() => patchDesktop({ autoStart: !settings.desktop.autoStart })}
                />
              </div>
            </>
          )}
        </div>
      </div>

      {/* 5. 数据备份与重置 */}
      <div>
        <div className="settings-group-label">数据与备份</div>
        <div className="settings-group">
          <div className="setting-row">
            <div className="setting-text">
              <div className="setting-title">导出本地备份</div>
              <div className="setting-desc">导出方案、设置及全部统计记录（JSON）</div>
            </div>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleExportDownload()}>
                <Download size={13} />
                导出文件
              </button>
              <button
                type="button"
                className="btn-icon"
                style={{ width: '32px', height: '32px' }}
                title="复制备份 JSON"
                onClick={() => void handleExportCopy()}
              >
                <Copy size={13} />
              </button>
            </div>
          </div>

          <div className="setting-row">
            <div className="setting-text">
              <div className="setting-title">恢复备份数据</div>
              <div className="setting-desc">从导出的 JSON 文件或文本恢复</div>
            </div>
            <div style={{ display: 'flex', gap: '6px' }}>
              <input
                ref={importInputRef}
                type="file"
                accept=".json,application/json"
                style={{ display: 'none' }}
                onChange={(e) => {
                  void handleImportFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => importInputRef.current?.click()}>
                <Upload size={13} />
                选文件
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPasteOpen(!pasteOpen)}>
                粘贴
              </button>
            </div>
          </div>

          {pasteOpen && (
            <div className="plan-editor-box">
              <textarea
                rows={4}
                className="field-input"
                placeholder="在此粘贴备份 JSON 内容..."
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
              />
              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPasteOpen(false)}>
                  取消
                </button>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleImportPaste()}>
                  确认恢复
                </button>
              </div>
            </div>
          )}

          <div className="setting-row">
            <div className="setting-text">
              <div className="setting-title">重置应用数据</div>
              <div className="setting-desc">清空所有记录、方案及自定义铃声，不可撤销</div>
            </div>
            {confirmReset ? (
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => {
                    setConfirmReset(false);
                    void onResetAll();
                    setFeedback({ text: '已重置为初始默认状态' });
                  }}
                >
                  确认清空
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirmReset(false)}>
                  取消
                </button>
              </div>
            ) : (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirmReset(true)}>
                重置数据
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
