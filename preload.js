const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  minimize: () => ipcRenderer.send('window-minimize'),
  close: () => ipcRenderer.send('window-close'),
  showNotification: (options) => ipcRenderer.invoke('show-notification', options),
  openLogDir: () => ipcRenderer.invoke('open-log-dir'),
  getMainLog: () => ipcRenderer.invoke('get-main-log')
});
