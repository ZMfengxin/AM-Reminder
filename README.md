# AM提醒器

一款帮助久坐工作者管理时间的计时器应用，支持 Windows 桌面和 Android 移动端。

## 功能特性

- 自定义工作时长方案（支持分钟/秒单位）
- 工作倒计时 → 休息正计时（自动切换）
- 圆形进度条动画
- 内置提示音 + 自定义铃声上传
- 每日中英双语格言
- 数据统计（今日/本周/本月）
- 深色/浅色主题切换
- Android 后台计时 + 本地通知

## 技术栈

- **前端**: HTML5 + CSS3 + Vanilla JavaScript
- **桌面**: Electron
- **移动端**: Capacitor (Android)
- **构建**: Vite
- **图表**: Canvas 2D

## 快速开始

### 环境要求

- Node.js >= 18
- Android Studio（构建 Android 版需要）

### 安装依赖

```bash
npm install
```

### Windows 桌面版

```bash
npm start
```

### Android 版

```bash
npm run vite:build
npx cap sync android
cd android && ./gradlew assembleDebug
```

APK 输出在 `android/app/build/outputs/apk/debug/app-debug.apk`

## 项目结构

```
src/
├── index.html          # 主页面
├── js/
│   ├── app.js          # 应用入口
│   ├── timer-engine.js # 计时引擎（Web Worker）
│   ├── platform.js     # 平台适配层
│   ├── notifications.js
│   ├── sound-manager.js
│   ├── settings.js / settings-ui.js
│   ├── statistics.js / statistics-ui.js
│   ├── quotes.js
│   ├── storage.js      # 存储抽象层
│   └── utils.js
├── styles/             # CSS 样式
├── assets/             # 图标、字体、提示音
└── data/quotes.json    # 格言数据
```

## 许可证

[GPL-3.0](LICENSE)
