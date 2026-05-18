/* 设置管理模块 */
const Settings = {
  data: {
    appName: 'AM提醒器',
    workDuration: 45 * 60,   // 秒
    maxCycles: 0,
    notificationsEnabled: true,
    soundEnabled: true,
    soundId: 'gentle',
    theme: 'light',
    plans: [
      { id: 'default', name: '默认 45分钟', work: 45 * 60 }
    ],
    activePlanId: 'default'
  },

  async init() {
    // 兼容旧数据：如果存在旧的 rest 字段，迁移到新结构
    const saved = await Storage.getWithDefault('am_settings', null);
    if (saved) {
      if (saved.plans) {
        saved.plans = saved.plans.map(p => ({
          id: p.id,
          name: p.name,
          work: p.work // 旧数据 work 是分钟数，需要检测
        }));
        // 检测旧数据：work 值如果小于 180 说明是分钟，需要转换
        // 但这不可靠，所以我们靠版本号判断
        if (!saved._version) {
          saved.plans = saved.plans.map(p => ({
            ...p,
            work: typeof p.work === 'number' && p.work < 1000 ? p.work * 60 : p.work
          }));
          saved._version = 2;
        }
      }
      if (saved.workDuration && saved.workDuration < 1000) {
        saved.workDuration = saved.workDuration * 60;
      }
      this.data = { ...this.data, ...saved };
    }
    this.data._version = 2;
    this.applyAll();
  },

  async save() {
    await Storage.set('am_settings', this.data);
  },

  async update(key, value) {
    this.data[key] = value;
    await this.save();
    this.applySetting(key, value);
  },

  applyAll() {
    document.getElementById('appTitle').textContent = this.data.appName;
    document.title = this.data.appName;
    Theme.apply(this.data.theme);

    const plan = this.getActivePlan();
    if (plan) {
      TimerEngine.setPlanSeconds(plan.work);
    }

    Notifications.enabled = this.data.notificationsEnabled;
    Notifications.soundEnabled = this.data.soundEnabled;
    Notifications.soundId = this.data.soundId;
  },

  applySetting(key, value) {
    switch (key) {
      case 'appName':
        document.getElementById('appTitle').textContent = value;
        document.title = value;
        break;
      case 'theme':
        Theme.apply(value);
        break;
      case 'workDuration':
        TimerEngine.setPlanSeconds(this.data.workDuration);
        break;
      case 'notificationsEnabled':
        Notifications.enabled = value;
        break;
      case 'soundEnabled':
        Notifications.soundEnabled = value;
        break;
      case 'soundId':
        Notifications.soundId = value;
        break;
    }
  },

  getActivePlan() {
    return this.data.plans.find(p => p.id === this.data.activePlanId) || this.data.plans[0];
  },

  async switchPlan(planId) {
    const plan = this.data.plans.find(p => p.id === planId);
    if (!plan) return;

    this.data.activePlanId = planId;
    this.data.workDuration = plan.work;
    await this.save();
    TimerEngine.setPlanSeconds(plan.work);
  },

  async addPlan(name, workSeconds) {
    if (this.data.plans.length >= 6) return;
    const plan = {
      id: Utils.generateId(),
      name,
      work: parseInt(workSeconds)
    };
    this.data.plans.push(plan);
    await this.save();
    return plan;
  },

  async deletePlan(planId) {
    if (this.data.plans.length <= 1) return;
    this.data.plans = this.data.plans.filter(p => p.id !== planId);
    if (this.data.activePlanId === planId) {
      this.data.activePlanId = this.data.plans[0].id;
    }
    await this.save();
  },

  async updatePlan(planId, name, workSeconds) {
    const plan = this.data.plans.find(p => p.id === planId);
    if (!plan) return;
    plan.name = name;
    plan.work = parseInt(workSeconds);
    await this.save();
  }
};
