const { app, BrowserWindow, ipcMain, Menu, Tray, shell } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const syncServer = require('./sync-server.cjs');

// Entries stay in the folder named when the app was called "Journal 2027", so a rename never loses them.
app.setPath('userData', process.env.JOURNAL_DATA || path.join(app.getPath('appData'), 'Journal 2027'));
// a test run stays off the network and out of Windows startup
const testing = !!process.env.JOURNAL_DATA;
// the name Windows knows the app and its Start menu shortcut by
const APP_ID = 'app.tessera.journal';
app.setAppUserModelId(APP_ID);

const file = (name = 'journal.json') => path.join(app.getPath('userData'), name);

function readJson(name) {
  try {
    return fs.existsSync(file(name)) ? JSON.parse(fs.readFileSync(file(name), 'utf8')) : null;
  } catch {
    // keep an unreadable file aside instead of overwriting it
    fs.renameSync(file(name), `${file(name)}.broken-${Date.now()}`);
    return null;
  }
}

function writeJson(data, name = 'journal.json') {
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  fs.writeFileSync(`${file(name)}.tmp`, JSON.stringify(data));
  fs.renameSync(`${file(name)}.tmp`, file(name));
}

ipcMain.on('load', (e) => { e.returnValue = readJson(); });
ipcMain.on('save', (_e, data) => writeJson(data));

// the taskbar icon takes the theme's background color
const THEMES = ['linen', 'matcha', 'graphite'];
const BACKGROUNDS = { linen: '#ece5d8', matcha: '#d5dbc4', graphite: '#1b1917' };
const known = (theme) => (THEMES.includes(theme) ? theme : 'linen');
const icon = (theme) => path.join(__dirname, '..', 'build', `icon-${known(theme)}.ico`);
const savedTheme = () => known(readJson()?.theme);

const trayMenu = () => {
  const farsi = readJson()?.lang === 'fa';
  return Menu.buildFromTemplate([
    { label: farsi ? 'باز کردن Daybook' : 'open daybook', click: openWindow },
    { label: farsi ? 'خروج' : 'quit', click: () => app.quit() },
  ]);
};

let win = null;
let tray = null;
let sync = null;
let settings = null; // { code, enabled, background }
let starting = Promise.resolve();

function openWindow() {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.show();
    return win.focus();
  }
  const theme = savedTheme();
  win = new BrowserWindow({
    frame: false, // Windows 11 still rounds the corners and allows resizing and snapping
    width: 1100, height: 760, minWidth: 760, minHeight: 560,
    backgroundColor: BACKGROUNDS[theme], title: 'daybook',
    show: false, // shown once the opening is in place, so nothing half-drawn flashes first
    icon: icon(theme),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs') },
  });
  // A window sharing the shortcut's id gets the shortcut's saved icon on the taskbar, which Windows
  // does not redraw. Under its own id the taskbar follows the window's icon, live.
  win.setAppDetails({ appId: `${APP_ID}.window`, relaunchCommand: `"${process.execPath}"`, relaunchDisplayName: 'Daybook' });
  win.on('closed', () => { win = null; });
  const opening = win;
  setTimeout(() => { if (!opening.isDestroyed()) opening.show(); }, 4000);
  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

// The Start menu takes its icon from a shortcut, which is rewritten to match the theme.
let shortcutTheme = null;
function applyShortcut(theme) {
  const folder = process.env.SHORTCUT_DIR ?? (app.isPackaged && !testing
    ? path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs') : null);
  if (!folder || theme === shortcutTheme) return;
  try {
    // Windows can't read an icon from inside the packaged app, so it gets a copy; a new name per theme beats its icon cache
    const copy = path.join(app.getPath('userData'), `icon-${theme}.ico`);
    fs.mkdirSync(path.dirname(copy), { recursive: true });
    fs.writeFileSync(copy, fs.readFileSync(icon(theme)));
    const link = path.join(folder, 'Daybook.lnk');
    shell.writeShortcutLink(link, fs.existsSync(link) ? 'replace' : 'create', {
      target: process.execPath, cwd: path.dirname(process.execPath), icon: copy, iconIndex: 0, appUserModelId: APP_ID,
    });
    shortcutTheme = theme;
  } catch (error) {
    console.error('no start menu shortcut:', error.message);
  }
}

// Running in the background: a tray icon, and a quiet start when Windows starts.
function applyBackground() {
  const resident = settings.enabled && settings.background;
  if (resident && !tray) {
    tray = new Tray(icon(savedTheme()));
    tray.setToolTip('daybook');
    tray.setContextMenu(trayMenu());
    tray.on('click', openWindow);
  } else if (!resident && tray) {
    tray.destroy();
    tray = null;
  }
  // the app's earlier name left its own startup entry behind
  if (app.isPackaged && !testing) app.setLoginItemSettings({ openAtLogin: false, name: 'electron.app.Tessera' });
  if (app.isPackaged && !testing) app.setLoginItemSettings({ openAtLogin: resident, args: ['--hidden'] });
}

ipcMain.on('ready', (e) => BrowserWindow.fromWebContents(e.sender)?.show());

ipcMain.on('theme', (e, theme) => {
  const target = BrowserWindow.fromWebContents(e.sender);
  target.setIcon(icon(theme));
  target.setBackgroundColor(BACKGROUNDS[known(theme)]);
  tray?.setImage(icon(theme));
  tray?.setContextMenu(trayMenu());
  applyShortcut(known(theme));
});

ipcMain.on('window', (e, action) => {
  const target = BrowserWindow.fromWebContents(e.sender);
  if (action === 'minimize') target.minimize();
  else if (action === 'close') target.close();
  else if (target.isMaximized()) target.unmaximize();
  else target.maximize();
});

// the network is only listened to while a second device is turned on
function applySync() {
  starting = starting.then(async () => {
    if (settings.enabled && !sync) {
      sync = await syncServer.start({
        port: Number(process.env.JOURNAL_PORT) || 47127,
        host: testing ? '127.0.0.1' : '0.0.0.0',
        code: settings.code,
        readData: () => readJson(),
        writeData: writeJson,
        onSynced: (content) => win?.webContents.send('synced', content),
      });
    } else if (!settings.enabled && sync) {
      sync.close();
      sync = null;
    }
  });
}

ipcMain.on('sync-enabled', (_e, on) => {
  if (settings.enabled === !!on) return;
  settings.enabled = !!on;
  writeJson(settings, 'sync.json');
  applyBackground();
  applySync();
});
ipcMain.handle('sync-info', async () => {
  await starting;
  return { code: settings.code, background: settings.background, addresses: sync?.addresses() ?? [] };
});
ipcMain.on('sync-request', () => sync?.want());
ipcMain.on('sync-background', (_e, on) => {
  settings.background = !!on;
  writeJson(settings, 'sync.json');
  applyBackground();
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', openWindow);
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    settings = readJson('sync.json');
    if (!settings) {
      const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
      const pick = () => Array.from({ length: 4 }, () => letters[crypto.randomInt(letters.length)]).join('');
      settings = { code: `${pick()}-${pick()}`, background: true };
      writeJson(settings, 'sync.json');
    }
    applyBackground();
    applyShortcut(savedTheme());
    applySync();
    if (!process.argv.includes('--hidden')) openWindow();
    else if (!settings.enabled) app.quit();
  });
  // with background sync on, closing the window leaves the app in the tray
  app.on('window-all-closed', () => { if (!(settings?.enabled && settings.background)) app.quit(); });
}
