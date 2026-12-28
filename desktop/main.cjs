// Family Calendar for Windows (and Mac later): an Electron window showing the same app as the
// phones, from the Expo web build in ./web. The app is served through a private "app://" address,
// never from the internet. The page gets no access to Node.js or the computer's files, except its
// own SQLite database through preload.cjs.
const { app, BrowserWindow, protocol, net, shell, Menu, ipcMain, session } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const WEB_ROOT = path.join(__dirname, 'web');
const ORIGIN = 'app://family';

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

// One window only: opening the app again brings the existing window forward.
const isFirst = app.requestSingleInstanceLock();
if (!isFirst) app.quit();

function serveWebBuild() {
  protocol.handle('app', (request) => {
    const url = new URL(request.url);
    let rel = decodeURIComponent(url.pathname);
    // Screens have no separate pages yet: anything that isn't a file gets the app itself.
    if (!path.extname(rel)) rel = '/index.html';
    const file = path.normalize(path.join(WEB_ROOT, rel));
    if (!file.startsWith(WEB_ROOT + path.sep)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
}

/** The family's data, in SQLite in the user's app-data folder (e.g. %APPDATA%\Family Calendar). */
function openDatabase() {
  const { DatabaseSync } = require('node:sqlite');
  const file = process.env.FAMILY_CALENDAR_DB || path.join(app.getPath('userData'), 'family.db');
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL;');
  ipcMain.on('fc-sql', (event, op, sql, params) => {
    // Only the app's own page may use it.
    if (!event.senderFrame || !event.senderFrame.url.startsWith(ORIGIN)) {
      event.returnValue = { error: 'not allowed' };
      return;
    }
    try {
      if (op === 'exec') {
        db.exec(sql);
        event.returnValue = { value: null };
      } else if (op === 'run') {
        event.returnValue = { value: { changes: Number(db.prepare(sql).run(...params).changes) } };
      } else if (op === 'all') {
        event.returnValue = { value: db.prepare(sql).all(...params) };
      } else {
        event.returnValue = { error: 'unknown op' };
      }
    } catch (e) {
      event.returnValue = { error: String((e && e.message) || e) };
    }
  });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 360,
    minHeight: 600,
    backgroundColor: '#F7F4EF',
    title: 'Family Calendar',
    autoHideMenuBar: true,
    // Spell check off: it would download dictionaries from the internet.
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });
  // Links to the outside world open in the normal browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(ORIGIN)) event.preventDefault();
  });
  win.loadURL(`${ORIGIN}/index.html`);
  return win;
}

app.on('second-instance', () => {
  const [win] = BrowserWindow.getAllWindows();
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

app.whenReady().then(() => {
  if (!isFirst) return;
  Menu.setApplicationMenu(null);
  // No spell-check dictionaries: Chromium would download them from Google. The app contacts nothing outside the home.
  session.defaultSession.setSpellCheckerEnabled(false);
  session.defaultSession.setSpellCheckerLanguages([]);
  session.defaultSession.setSpellCheckerDictionaryDownloadURL('https://localhost.invalid/');
  serveWebBuild();
  openDatabase();
  createWindow();
});

app.on('window-all-closed', () => app.quit());
