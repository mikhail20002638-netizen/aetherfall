const path = require('node:path');
const { app, BrowserWindow, Menu, ipcMain, screen } = require('electron');
const { registerSaveStore } = require('./save-store.cjs');

const DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL || 'http://127.0.0.1:5173';
const RESOLUTIONS = Object.freeze({
  '1280x720': { width: 1280, height: 720 },
  '1600x900': { width: 1600, height: 900 },
  '1920x1080': { width: 1920, height: 1080 },
  '2560x1440': { width: 2560, height: 1440 },
});

let mainWindow = null;
let isQuitting = false;

app.setName('AETHERFALL');
app.setPath('userData', path.join(app.getPath('appData'), 'Aetherfall'));
Menu.setApplicationMenu(null);

function sendWindowState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('window:state', {
    fullscreen: mainWindow.isFullScreen(),
    maximized: mainWindow.isMaximized(),
  });
}

function toggleFullscreen() {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  mainWindow.setFullScreen(!mainWindow.isFullScreen());
  sendWindowState();
  return mainWindow.isFullScreen();
}

function setResolution(preset) {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  if (preset === 'native') {
    mainWindow.setFullScreen(false);
    const display = screen.getDisplayMatching(mainWindow.getBounds());
    mainWindow.setBounds(display.workArea, true);
    return true;
  }
  const size = RESOLUTIONS[preset];
  if (!size) return false;
  const display = screen.getDisplayMatching(mainWindow.getBounds());
  const width = Math.min(size.width, display.workAreaSize.width);
  const height = Math.min(size.height, display.workAreaSize.height);
  mainWindow.setFullScreen(false);
  mainWindow.unmaximize();
  mainWindow.setBounds({
    width,
    height,
    x: display.workArea.x + Math.round((display.workAreaSize.width - width) / 2),
    y: display.workArea.y + Math.round((display.workAreaSize.height - height) / 2),
  }, true);
  return true;
}

function registerWindowIpc() {
  ipcMain.handle('window:minimize', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    mainWindow.minimize();
    return true;
  });
  ipcMain.handle('window:close', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    mainWindow.close();
    return true;
  });
  ipcMain.handle('window:toggle-fullscreen', toggleFullscreen);
  ipcMain.handle('window:set-resolution', (_event, preset) => setResolution(preset));
  ipcMain.handle('window:get-state', () => {
    const activeWindow = mainWindow && !mainWindow.isDestroyed() ? mainWindow : null;
    const display = activeWindow
      ? screen.getDisplayMatching(activeWindow.getBounds())
      : screen.getPrimaryDisplay();
    return {
      fullscreen: Boolean(activeWindow && activeWindow.isFullScreen()),
      maximized: Boolean(activeWindow && activeWindow.isMaximized()),
      bounds: activeWindow ? activeWindow.getBounds() : null,
      display: display.workAreaSize,
    };
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 1280,
    minHeight: 720,
    show: false,
    frame: false,
    autoHideMenuBar: true,
    title: 'AETHERFALL',
    backgroundColor: '#e5a84e',
    icon: path.join(__dirname, '..', 'assets', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      webSecurity: true,
    },
  });

  mainWindow.setMenu(null);
  mainWindow.setTitle('AETHERFALL');
  mainWindow.webContents.setZoomFactor(1);
  mainWindow.webContents.setVisualZoomLevelLimits(1, 1);

  mainWindow.webContents.on('context-menu', (event) => event.preventDefault());
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const localOrigin = app.isPackaged ? null : new URL(DEV_SERVER_URL).origin;
    if (app.isPackaged || new URL(url).origin !== localOrigin) event.preventDefault();
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      event.preventDefault();
      toggleFullscreen();
      return;
    }
    const devToolsShortcut = input.key === 'F12' ||
      (input.control && input.shift && input.key.toLowerCase() === 'i');
    const reloadShortcut = input.control && ['r', 'f5'].includes(input.key.toLowerCase());
    const zoomShortcut = input.control && ['+', '-', '=', '0'].includes(input.key.toLowerCase());
    if (devToolsShortcut || reloadShortcut || zoomShortcut) event.preventDefault();
  });

  mainWindow.on('enter-full-screen', sendWindowState);
  mainWindow.on('leave-full-screen', sendWindowState);
  mainWindow.on('maximize', sendWindowState);
  mainWindow.on('unmaximize', sendWindowState);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const pageReady = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.show();
    mainWindow.focus();
    sendWindowState();
  };
  mainWindow.once('ready-to-show', pageReady);

  if (app.isPackaged) {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  } else {
    mainWindow.loadURL(DEV_SERVER_URL);
  }
}

app.whenReady().then(() => {
  registerSaveStore(ipcMain, app);
  registerWindowIpc();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' || isQuitting) app.quit();
});
