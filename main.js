const { app, BrowserWindow, session, shell, ipcMain, dialog } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const fs = require('fs');

// Repositorio de GitHub donde publicas las versiones.
// OJO: electron-builder quita "build" del package.json al empaquetar, así que no se puede
// leer de ahí. Se lee de app-update.yml, que él mismo crea a partir de build.publish.
function datosRepo() {
  const txt = fs.readFileSync(path.join(process.resourcesPath, 'app-update.yml'), 'utf8');
  return {
    owner: txt.match(/^owner:\s*(\S+)/m)[1],
    repo: txt.match(/^repo:\s*(\S+)/m)[1],
  };
}

const PARTITION = 'persist:discord'; // así se guarda la sesión de Discord

// --- Ahorro de memoria ---
// Limita la memoria de JavaScript de la página (si ves cierres raros, súbelo a 1024)
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=512');
// No mantiene un proceso de reserva abierto "por si acaso"
app.commandLine.appendSwitch('disable-features', 'SpareRendererForSitePerProcess');

// Solo una copia de la app a la vez (dos copias = el doble de memoria)
const esLaUnica = app.requestSingleInstanceLock();
if (!esLaUnica) app.quit();

// ---------------------------------------------------------------- Vencord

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

// ---------------------------------------------------------------- Ventanas

let splash = null;
let ventanaPrincipal = null;

function crearSplash() {
  splash = new BrowserWindow({
    width: 360,
    height: 240,
    frame: false,
    resizable: false,
    show: false,
    alwaysOnTop: true,
    center: true,
    backgroundColor: '#1e1f22',
  });
  splash.loadFile(path.join(__dirname, 'splash.html'));
  splash.once('ready-to-show', () => splash.show());
  splash.on('closed', () => { splash = null; });
}

// Cambia el texto (y la barra, si pasas un porcentaje) del splash
function estado(texto, porcentaje) {
  if (!splash || splash.isDestroyed()) return;
  const p = typeof porcentaje === 'number' ? Math.round(porcentaje) : 'null';
  splash.webContents
    .executeJavaScript(`setEstado(${JSON.stringify(texto)}, ${p})`)
    .catch(() => {});
}

function crearVentana() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    show: false, // se muestra cuando Discord ya pintó algo
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'assets', 'discord.png'),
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

  win.once('ready-to-show', () => {
    win.show();
    if (splash && !splash.isDestroyed()) splash.close();
  });

  win.loadURL('https://discord.com/app');
  return win;
}

// Abre la ventana de Discord (solo una vez, aunque se llame varias)
function abrirApp() {
  if (ventanaPrincipal) return ventanaPrincipal;
  ventanaPrincipal = crearVentana();
  return ventanaPrincipal;
}

// ---------------------------------------------------------------- Actualizaciones

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// ¿Esta copia de la app puede actualizarse sola?
//  - Windows: solo si se instaló con el instalador .exe (el .zip no tiene desinstalador)
//  - Linux: solo AppImage y .deb (el .zip no)
function sePuedeAutoActualizar() {
  try {
    if (process.platform === 'win32') {
      const dir = path.dirname(process.execPath);
      return fs.readdirSync(dir).some((f) => /^Uninstall .*\.exe$/i.test(f));
    }
    if (process.platform === 'linux') {
      return !!process.env.APPIMAGE || fs.existsSync(path.join(process.resourcesPath, 'package-type'));
    }
  } catch {}
  return false;
}

// Actualización automática (instalador .exe, AppImage, .deb)
function actualizarSolo(limite) {
  return new Promise((resolve) => {
    const seguir = () => { clearTimeout(limite); resolve(); };

    autoUpdater.autoDownload = true;
    autoUpdater.on('checking-for-update', () => estado('Comprobando actualizaciones…'));
    autoUpdater.on('update-available', (info) => {
      clearTimeout(limite); // ya hay conexión: esperamos lo que haga falta
      estado(`Descargando la versión ${info.version}…`, 0);
    });
    autoUpdater.on('download-progress', (p) => estado(`Descargando… ${Math.round(p.percent)}%`, p.percent));
    autoUpdater.on('update-not-available', seguir);
    autoUpdater.on('error', seguir);
    autoUpdater.on('update-downloaded', () => {
      // Si la app ya se abrió (sin internet al principio), se instalará al cerrarla
      if (ventanaPrincipal) return;
      estado('Instalando la actualización…', 100);
      setTimeout(() => autoUpdater.quitAndInstall(true, true), 1200);
    });

    autoUpdater.checkForUpdates().catch(seguir);
  });
}

// Para la copia .zip: no se puede actualizar sola, así que solo avisamos
function esMayor(a, b) {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  }
  return false;
}

async function buscarVersionNueva() {
  const { owner, repo } = datosRepo();
  const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/releases/latest`, {
    headers: { 'User-Agent': 'mi-discord' },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  const rel = await res.json();
  const version = String(rel.tag_name).replace(/^v/, '');
  return esMayor(version, app.getVersion()) ? { version, url: rel.html_url } : null;
}

async function avisarSiHayVersionNueva(win) {
  const nueva = await buscarVersionNueva().catch(() => null);
  if (!nueva) return;
  const { response } = await dialog.showMessageBox(win, {
    type: 'info',
    buttons: ['Descargar', 'Más tarde'],
    defaultId: 0,
    cancelId: 1,
    title: 'Actualización disponible',
    message: `Hay una versión nueva (${nueva.version})`,
    detail: 'Esta copia (.zip) no se actualiza sola. ¿Abrir la página de descarga?',
  });
  if (response === 0) shell.openExternal(nueva.url);
}

async function comprobarActualizaciones() {
  // Probando con "npm start" no hay nada que actualizar
  if (!app.isPackaged) {
    estado('Modo desarrollo: sin comprobación');
    await esperar(1200);
    return abrirApp();
  }

  // Si no hay internet, no te quedas atascado en el splash
  const limite = setTimeout(abrirApp, 15000);

  if (sePuedeAutoActualizar()) {
    await actualizarSolo(limite);
    abrirApp();
  } else {
    estado('Comprobando actualizaciones…');
    const nueva = await buscarVersionNueva().catch(() => null);
    clearTimeout(limite);
    const win = abrirApp();
    if (nueva) {
      win.once('ready-to-show', () => avisarSiHayVersionNueva(win));
    }
  }
}

// ---------------------------------------------------------------- Arranque

app.on('second-instance', () => {
  const win = ventanaPrincipal || BrowserWindow.getAllWindows()[0];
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
      .replace(new RegExp('\\s?' + app.getName() + '/\\S+'), '')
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

  crearSplash();
  splash.webContents.once('did-finish-load', comprobarActualizaciones);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      ventanaPrincipal = null;
      abrirApp();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});