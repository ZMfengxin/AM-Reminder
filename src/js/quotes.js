/* 格言模块 */
const Quotes = {
  data: [],
  currentIndex: 0,
  currentColor: null,

  colorPresets: [
    '#4a6fa5', // 钢蓝
    '#6b8e6b', // 橄榄绿
    '#a06464', // 玫瑰棕
    '#7b6b8e', // 薰衣草紫
    '#6b8a8e', // 青灰蓝
    '#8e7b5a', // 暖驼色
    '#5a7a6b', // 松石绿
    '#8e6b7b', // 梅紫
    '#2c3e50', // 墨黑
    '#5b7a9d', // 雾霾蓝
  ],

  async init() {
    try {
      const response = await fetch('data/quotes.json');
      this.data = await response.json();
    } catch {
      this.data = [
        { en: "The only way to do great work is to love what you do.", cn: "成就伟大事业的唯一途径就是热爱你所做的事。" }
      ];
    }
    // 每次启动随机选一条 + 随机颜色
    this.currentIndex = Math.floor(Math.random() * this.data.length);
    this.currentColor = this.colorPresets[Math.floor(Math.random() * this.colorPresets.length)];
  },

  getCurrent() {
    return this.data[this.currentIndex] || this.data[0];
  },

  render() {
    const quote = this.getCurrent();
    const enEl = document.getElementById('quoteEn');
    const cnEl = document.getElementById('quoteCn');
    if (enEl) {
      enEl.textContent = `"${quote.en}"`;
      enEl.style.color = this.currentColor;
    }
    if (cnEl) {
      cnEl.textContent = quote.cn;
      cnEl.style.color = this.currentColor;
    }
  },

  toggleTranslation() {
    const enEl = document.getElementById('quoteEn');
    const cnEl = document.getElementById('quoteCn');
    if (!enEl || !cnEl) return;

    const isShowingEn = enEl.style.display !== 'none';
    enEl.style.display = isShowingEn ? 'none' : 'block';
    cnEl.style.display = isShowingEn ? 'block' : 'none';
  }
};
