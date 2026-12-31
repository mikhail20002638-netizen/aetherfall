const { contextBridge, ipcRenderer } = require('electron');

const allowedStorageKeys = new Set(['aetherfall-meta', 'aetherfall-best', 'aetherfall-combat-loadout']);

const storage = Object.freeze({
  getItem(key) {
    if (!allowedStorageKeys.has(key)) return null;
    return ipcRenderer.sendSync('storage:get-item', key);
  },
  setItem(key, value) {
    if (!allowedStorageKeys.has(key)) throw new Error('Unsupported AETHERFALL save key');
    const result = ipcRenderer.sendSync('storage:set-item', key, String(value));
    if (!result || result.ok !== true) throw new Error(result?.error || 'Could not write save data');
  },
  removeItem(key) {
    if (!allowedStorageKeys.has(key)) return;
    const result = ipcRenderer.sendSync('storage:remove-item', key);
    if (!result || result.ok !== true) throw new Error(result?.error || 'Could not remove save data');
  },
});

contextBridge.exposeInMainWorld('aetherfallDesktop', Object.freeze({
  isDesktop: true,
  platform: process.platform,
  storage,
  minimize: () => ipcRenderer.invoke('window:minimize'),
  close: () => ipcRenderer.invoke('window:close'),
  toggleFullscreen: () => ipcRenderer.invoke('window:toggle-fullscreen'),
  setResolution: (preset) => ipcRenderer.invoke('window:set-resolution', preset),
  getWindowState: () => ipcRenderer.invoke('window:get-state'),
  onWindowState(callback) {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('window:state', listener);
    return () => ipcRenderer.removeListener('window:state', listener);
  },
}));
