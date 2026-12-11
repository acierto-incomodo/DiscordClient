const { app, BrowserWindow, session, shell, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

const PARTITION = 'persist:discord'; // así se guarda la sesión de Discord

// --- Ahorro de memoria ---
// Limita la memoria de JavaScript de la página (si ves cierres raros, súbelo a 1024)
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=512');
// No mantiene un proceso de reserva abierto "por si acaso"
app.commandLine.appendSwitch('disable-features', 'SpareRendererForSitePerProcess');

// Solo una copia de la app a la vez (dos copias = el doble de memoria)
const esLaUnica = app.requestSingleInstanceLock();
if (!esLaUnica) app.quit();

// Lee Vencord.user.js / .css de la carpeta "vencord"
function leerVencord() {
  const dir = path.join(__dirname, 'vencord');
  const leer = (f) => {
    try { return fs.readFileSync(path.join(dir, f), 'utf8'); }
    catch { return ''; }
  };
  return { code: leer('Vencord.user.js'), css: leer('Vencord.user.css') };
}

// El preload pide aquí el código de Vencord
let vencordCache;
ipcMain.on('vencord:get', (event) => {
  vencordCache ??= leerVencord();
  event.returnValue = vencordCache;
});

function crearVentana() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    autoHideMenuBar: true,
    webPreferences: {
      partition: PARTITION,
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false, // el corrector gasta memoria
    },
  });

  // Los enlaces que no son de Discord se abren en tu navegador
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!/^https:\/\/([\w-]+\.)*discord\.com/.test(url)) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  win.loadURL('https://discord.com/app');
  return win;
}

app.on('second-instance', () => {
  const win = BrowserWindow.getAllWindows()[0];
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

app.whenReady().then(() => {
  if (!esLaUnica) return;
  const ses = session.fromPartition(PARTITION);

  // Que Discord vea un Chrome normal, no Electron
  ses.setUserAgent(
    ses.getUserAgent()
      .replace(/\s?Electron\/\S+/, '')
      .replace(/\s?mi-discord\/\S+/, '')
  );

  // Quitar el CSP de Discord para que Vencord pueda funcionar
  ses.webRequest.onHeadersReceived({ urls: ['*://*.discord.com/*'] }, (details, callback) => {
    const headers = { ...details.responseHeaders };
    for (const key of Object.keys(headers)) {
      const k = key.toLowerCase();
      if (k === 'content-security-policy' || k === 'content-security-policy-report-only') {
        delete headers[key];
      }
    }
    callback({ responseHeaders: headers });
  });

  crearVentana();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) crearVentana();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
