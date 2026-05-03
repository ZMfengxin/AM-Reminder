# AM提醒器 - 项目上下文

## 项目概述
一款帮助久坐工作者管理时间的计时器应用。支持 Windows 桌面（Electron）和 Android 移动端（Capacitor）。

## 技术架构

### 前端（无框架）
- 纯 HTML5 + CSS3 + Vanilla JavaScript
- 全局变量模式（非 ES Module），各 JS 文件通过 `<script>` 标签顺序加载
- `src/js/` 下的模块通过全局对象通信（如 `TimerEngine`、`Platform`、`SoundManager`）

### 构建系统：Vite + 自定义拼接插件
- `vite.config.js` 中的自定义插件将所有 JS 文件按顺序拼接为单个 `assets/app.js`
- **不要**将 JS 改为 ES Module 导入导出模式，会破坏全局变量依赖
- 入口 HTML 在构建时移除原有 `<script>` 标签，替换为 Vite 产物
- 输出目录：`www/`（Capacitor 使用）

### 平台适配：`src/js/platform.js`
- `Platform.isAndroid` / `Platform.isElectron` / `Platform.isWeb` 平台检测
- 统一接口：`Platform.notification`、`Platform.app`、`Platform.storage`
- Android 使用 Capacitor 插件（`@capacitor/local-notifications`、`@capacitor/app`、`@capacitor/preferences`）
- Electron 使用 IPC（`window.electronAPI`）

### Android 后台计时策略（关键设计）
- **前台**：Web Worker（Blob URL 内联）正常计时
- **进入后台**：`timerEngine.onBackground()` 记录 `Date.now()` + 剩余秒数，用 Capacitor 通知插件 `schedule()` 注册定时通知
- **回到前台**：`timerEngine.onForeground()` 计算经过时间，恢复/更新状态
- 通知点击：应用恢复前台，触发完成流程

### 音频处理
- `SoundManager` 使用 Web Audio API
- Android WebView 要求用户手势后才能播放音频，`timerEngine.start()` 中调用 `SoundManager.audioContext.resume()`

## 构建命令

### Windows 桌面版（Electron）
```bash
npm install
npm start
```
打包便携版：`node scripts/build-portable.js`（输出到 `AM提醒器/`）

### Android 版
```bash
npm run vite:build          # Vite 构建到 www/
npx cap sync android        # 同步到 Android 项目
cd android && ./gradlew assembleDebug   # 构建 APK
```
APK 路径：`android/app/build/outputs/apk/debug/app-debug.apk`

### 浏览器预览（开发）
```bash
npx vite                    # 开发服务器，访问 http://localhost:5173
```

## 关键文件说明

| 文件 | 作用 |
|------|------|
| `main.js` | Electron 主进程 |
| `preload.js` | Electron 预加载脚本 |
| `capacitor.config.ts` | Capacitor 配置（appId: `com.amreminder.app`） |
| `vite.config.js` | Vite 构建配置（含自定义拼接插件） |
| `src/js/timer-engine.js` | 计时引擎核心（Web Worker + 前后台切换） |
| `src/js/platform.js` | 平台检测与适配层 |
| `src/js/sound-manager.js` | 音频管理 |
| `src/js/notifications.js` | 通知管理 |
| `src/js/storage.js` | 存储抽象层（localStorage / Capacitor Preferences） |
| `src/js/app.js` | 应用入口（初始化、生命周期、免责声明弹窗） |
| `src/js/settings.js` / `settings-ui.js` | 设置逻辑与 UI |
| `src/js/statistics.js` / `statistics-ui.js` | 统计逻辑与 UI |
| `src/index.html` | 主页面（含免责声明弹窗 HTML） |
| `src/styles/main.css` | 主样式（含 Android 平台适配 CSS） |

## 已知注意事项

1. **修改 JS 时保持全局变量模式** — 不要用 `export`/`import`，Vite 拼接插件会处理合并
2. **Android 图标** — 不要创建 `mipmap-anydpi-v26/` 的 XML 或 `drawable-v24/` 的矢量图标，它们会覆盖 PNG 图标
3. **Gradle/Maven 下载** — `android/build.gradle` 已配置阿里云镜像加速
4. **Windows 取消按钮** — 使用 `window.electronAPI?.close()` 而非 `innerHTML = ''`
5. **免责声明** — 首次启动弹窗，localStorage 键为 `am_disclaimer_accepted`
6. **字体已本地化** — `src/assets/fonts/` 下的 TTF 文件通过 `fonts.css` 的 `@font-face` 加载
7. **计时器默认显示 45:00** — HTML 默认值和 JS 初始化都应保持一致

## GitHub
- 仓库：https://github.com/ZMfengxin/AM-Reminder
- 用户名：ZMfengxin
- 许可证：GPL-3.0
