// Proceso principal de la aplicación de escritorio: una ventana con la demo ya compilada, el menú y las descargas.
//
// La demo se sirve con el protocolo propio app://. Con file://, Chromium bloquea las peticiones a assets y no podría
// leer los esquemas.
const { app, BrowserWindow, Menu, net, protocol, session, shell } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { buildMenu } = require('./menu');

/** Demo compilada por `npm run electron:web`. */
const DEMO_FOLDER = path.join(__dirname, 'demo');
const DEMO_URL = 'app://demo/';

/** Icono de la aplicación. En Mac, la instalada usa el suyo (`icon.icns`). */
const ICON_FILE = path.join(__dirname, 'icons', process.platform === 'win32' ? 'icon.ico' : 'icon.png');

// Tiene que registrarse antes de que la aplicación esté lista. Con estos permisos, app:// se comporta como https://:
// rutas relativas, peticiones, portapapeles y localStorage, donde se guarda la configuración.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

/** Sirve los ficheros de la demo, y ninguno de fuera de su carpeta. */
function serveDemo() {
  protocol.handle('app', (request) => {
    const { pathname } = new URL(request.url);
    const filePath = path.join(DEMO_FOLDER, pathname === '/' ? 'index.html' : decodeURIComponent(pathname));
    if (!filePath.startsWith(DEMO_FOLDER + path.sep)) {
      return new Response('No encontrado', { status: 404 });
    }
    return net.fetch(pathToFileURL(filePath).toString()).catch(() => new Response('No encontrado', { status: 404 }));
  });
}

/** Al descargar el JSON, pregunta dónde guardarlo. */
function registerDownloads() {
  session.defaultSession.on('will-download', (_event, item) => {
    item.setSaveDialogOptions({
      title: 'Guardar JSON',
      defaultPath: path.join(app.getPath('downloads'), item.getFilename()),
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
  });
}

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 560,
    title: app.name,
    icon: ICON_FILE,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // La aplicación no navega a otras páginas: los enlaces de fuera se abren en el navegador del ordenador.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event) => event.preventDefault());
  mainWindow.on('page-title-updated', (event) => event.preventDefault());

  mainWindow.loadURL(DEMO_URL);
}

app.whenReady().then(() => {
  // Con `electron:start` no está instalada: sin esto, en el Dock saldría el icono de Electron.
  if (process.platform === 'darwin' && !app.isPackaged) {
    app.dock.setIcon(ICON_FILE);
  }
  serveDemo();
  registerDownloads();
  Menu.setApplicationMenu(buildMenu());
  createWindow();

  // En Mac, la aplicación sigue abierta sin ventanas: al pulsar su icono se crea otra.
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
