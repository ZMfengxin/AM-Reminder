const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow;

// 日志目录
const logDir = path.join(app.getPath('userData'), 'logs');
if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });

function logMain(level, msg) {
  const line = `[${new Date().toISOString()}] [${level}] ${msg}\n`;
  const logFile = path.join(logDir, 'main.log');
  try { fs.appendFileSync(logFile, line); } catch {}
}

// 主进程错误捕获
process.on('uncaughtException', (err) => {
  logMain('ERROR', `Uncaught: ${err.message}\n${err.stack}`);
});
process.on('unhandledRejection', (reason) => {
  logMain('ERROR', `Unhandled rejection: ${reason}`);
});

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 420,
    height: 720,
    minWidth: 380,
    minHeight: 600,
    resizable: true,
    frame: false,
    transparent: false,
    backgroundColor: '#0f172a',
    icon: path.join(__dirname, 'src', 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));

  mainWindow.webContents.on('crashed', () => {
    logMain('ERROR', 'Renderer process crashed');
    dialog.showMessageBox(mainWindow, {
      type: 'error',
      title: '应用崩溃',
      message: '渲染进程崩溃，是否重新加载？',
      buttons: ['重新加载', '关闭']
    }).then(({ response }) => {
      if (response === 0) mainWindow.reload();
    });
  });

  mainWindow.webContents.on('console-message', (e, level, message) => {
    if (level >= 2) logMain('RENDERER', message);
  });

  if (process.argv.includes('--dev')) {
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  }

  logMain('INFO', 'Window created');
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => { app.quit(); });
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

// IPC
ipcMain.on('window-minimize', () => mainWindow?.minimize());
ipcMain.on('window-close', () => mainWindow?.close());

ipcMain.handle('show-notification', (event, { title, body }) => {
  const { Notification } = require('electron');
  if (Notification.isSupported()) {
    new Notification({ title, body }).show();
    return true;
  }
  return false;
});

// 打开日志目录
ipcMain.handle('open-log-dir', () => {
  shell.openPath(logDir);
});

// 读取主进程日志
ipcMain.handle('get-main-log', () => {
  const logFile = path.join(logDir, 'main.log');
  try {
    return fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf-8') : '';
  } catch {
    return '';
  }
});
