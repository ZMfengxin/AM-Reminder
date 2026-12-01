# AM提醒器 v2 - 项目上下文

## 项目概述
面向久坐工作者的跨平台专注与休息提醒工具，采用 Apple / macOS 原生桌面小组件视觉风格，支持 Windows 桌面（Electron）与 Android 移动端（Capacitor）。

## 技术架构

### 前端与共享领域层
- **React 19 + TypeScript + Vite 8**，设计系统见 [PRODUCT.md](PRODUCT.md) 与 [DESIGN.md](DESIGN.md)（OKLCH 令牌、System Sans + `tabular-nums`）。
- `src/shared/` 为零平台依赖的纯 TypeScript 核心：
  - `timer-core.ts`：基于 `Date.now()` 单调时间差的状态机（`idle` / `running` / `paused` / `break_pending` / `dnd_paused`），支持倒计时/正计时休息、延后（Snooze）、勿扰覆盖与锁屏/空闲响应。
  - `dnd.ts`、`stats.ts`、`backup.ts`、`defaults.ts`、`ipc.ts`、`types.ts`。

### 桌面端（Electron）
- `electron/main.ts` 直接运行 `TimerCore`，作为唯一权威状态源向主窗口（`?mode=main`）、悬浮迷你小组件（`?mode=mini`）与休息遮罩（`?mode=overlay`）同步状态。
- 支持系统托盘动态图标与右键菜单、关闭最小化到托盘、开机自启、`powerMonitor` 锁屏/空闲自动暂停。
- 数据原子写入 `userData/am-reminder-v2-data.json`；自定义音频存放在 `userData/custom-sounds-v2/`。

### 移动端与 Web（Capacitor / Web）
- `src/platform/web-platform-runtime.ts` 在前端实例运行同款 `TimerCore`，结合 `@capacitor/preferences`、`@capacitor/local-notifications`、`@capacitor/app` 处理前后台切换与通知点击跳转。
- 自定义音频在 Web / Android 下存放在 IndexedDB（`am_reminder_v2_audio`）。

## 常用命令

```bash
npm run dev           # 启动 Vite 开发服务器与 Electron 调试窗口
npm start             # 编译 Vite + Electron 并启动桌面版
npm test              # 运行 Vitest 单元测试
npm run typecheck     # 前后端 TypeScript 类型检查
npm run cap:sync      # 构建 www/ 并同步到 Capacitor Android
npm run pack          # 打包精简的 Windows x64 便携目录
```

Android 调试包编译：
```bash
cd android && ./gradlew assembleDebug
```
