const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('disk', {
  load: () => ipcRenderer.sendSync('load'),
  save: (data) => ipcRenderer.send('save', data),
});

contextBridge.exposeInMainWorld('shell', {
  theme: (name) => ipcRenderer.send('theme', name),
  window: (action) => ipcRenderer.send('window', action),
  ready: () => ipcRenderer.send('ready'),
  syncEnabled: (on) => ipcRenderer.send('sync-enabled', on),
  syncInfo: () => ipcRenderer.invoke('sync-info'),
  syncRequest: () => ipcRenderer.send('sync-request'),
  syncBackground: (on) => ipcRenderer.send('sync-background', on),
  onSynced: (callback) => ipcRenderer.on('synced', (_e, content) => callback(content)),
});
