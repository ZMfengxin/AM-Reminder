# AM提醒器 v2

一款帮助久坐工作者维持专注与休息节律的跨平台桌面小组件应用，支持 **Windows（Electron）** 与 **Android（Capacitor）**。

## 功能特性

- **双端统一内核**：基于真实时间戳的状态机，支持多计时方案（分钟/秒）、休息倒计时 / 自由正计时切换与延后提醒（Snooze）
- **macOS 小组件风格界面**：浅色 / 深色 / 跟随系统主题，桌面端支持主窗口与可拖拽置顶的迷你悬浮小组件切换
- **桌面端守护能力**：系统托盘常驻、到点半透明温柔休息遮罩（含护眼/拉伸建议）、锁屏休眠及无操作空闲自动暂停
- **智能勿扰时段**：支持日间及跨夜勿扰时间段自动暂停与恢复
- **高精度统计与备份**：今日目标进度、连续打卡天数、高分屏自适应 7/30 天柱状趋势图、JSON 导出/导入备份
- **独立音频存储**：内置柔和提示音 + 自定义音频上传（桌面独立文件 / 移动端 IndexedDB）
- **Android 后台通知**：切后台自动计算时间并调度本地通知，点击通知直接恢复当前状态

## 技术栈

- **前端**: React 19 + TypeScript + Vite 8
- **桌面**: Electron 28（系统托盘、多窗口协调、`powerMonitor`）
- **移动端**: Capacitor 8 (Android)
- **测试**: Vitest

## 快速开始

```bash
npm install
npm test
npm run typecheck
npm start          # 运行 Windows 桌面版
```

### Android 构建

```bash
npm run cap:sync
cd android && ./gradlew assembleDebug
```

## 许可证

[GPL-3.0](LICENSE)
