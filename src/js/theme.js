/* 主题管理 */
const Theme = {
  current: 'light',

  async init() {
    this.current = await Storage.getWithDefault('am_theme', 'light');
    this.apply(this.current);
  },

  apply(theme) {
    this.current = theme;
    document.documentElement.setAttribute('data-theme', theme);
    Storage.set('am_theme', theme);
  },

  toggle() {
    this.apply(this.current === 'light' ? 'dark' : 'light');
  },

  isDark() {
    return this.current === 'dark';
  }
};
