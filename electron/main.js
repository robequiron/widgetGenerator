// Proceso principal de la aplicación de escritorio: una ventana con la demo ya compilada, el menú y las descargas.
//
// La demo se sirve con el protocolo propio app://. Con file://, Chromium bloquea las peticiones a assets y no podría
// leer los esquemas.
const { app, BrowserWindow, Menu, dialog, ipcMain, net, protocol, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { buildMenu } = require('./menu');
const {
  LOADED_PREFIX,
  loadSchemaPath,
  saveSchemaPath,
  loadLastFolder,
  saveLastFolder,
  loadConfigPath,
  saveConfigPath,
  findSchemaProblem,
  resolveLoadedFile,
} = require('./schema-file');

/** Demo compilada por `npm run electron:web`. */
const DEMO_FOLDER = path.join(__dirname, 'demo');
const DEMO_URL = 'app://demo/';

/** Icono de la aplicación. En Mac, la instalada usa el suyo (`icon.icns`). */
const ICON_FILE = path.join(__dirname, 'icons', process.platform === 'win32' ? 'icon.ico' : 'icon.png');

/** La ventana, o null si está cerrada (en Mac la aplicación sigue abierta sin ella). */
let mainWindow = null;
/** Esquema principal elegido con Archivo > Cargar, o null si se usa el de la aplicación. */
let schemaPath = null;
/** Fichero de configuración abierto con Archivo > Abrir configuración; los cambios se guardan ahí. */
let configPath = null;

// Tiene que registrarse antes de que la aplicación esté lista. Con estos permisos, app:// se comporta como https://:
// rutas relativas, peticiones, portapapeles y localStorage, donde se guarda la configuración.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

/** Fichero del disco para una ruta de app://demo/, o null si no se puede servir. */
function resolveFile(pathname) {
  if (pathname.startsWith(LOADED_PREFIX)) {
    return resolveLoadedFile(schemaPath, pathname);
  }
  const filePath = path.join(DEMO_FOLDER, pathname === '/' ? 'index.html' : pathname);
  return filePath.startsWith(DEMO_FOLDER + path.sep) ? filePath : null;
}

/** Sirve los ficheros de la demo y los de la carpeta del esquema cargado, y ninguno más. */
function serveDemo() {
  protocol.handle('app', (request) => {
    const { pathname } = new URL(request.url);
    const filePath = resolveFile(decodeURIComponent(pathname));
    if (!filePath) {
      return new Response('No encontrado', { status: 404 });
    }
    return net.fetch(pathToFileURL(filePath).toString()).catch(() => new Response('No encontrado', { status: 404 }));
  });
}

/** Keycloak (en desarrollo) no deja mostrar su login dentro de un iframe. Quitamos esas cabeceras solo en sus peticiones. */
const KEYCLOAK_URLS = ['http://localhost:8080/*']; // ajusta al host y puerto de Keycloak

function allowKeycloakInFrames() {
  session.defaultSession.webRequest.onHeadersReceived({ urls: KEYCLOAK_URLS }, (details, callback) => {
    const responseHeaders = { ...details.responseHeaders };
    for (const name of Object.keys(responseHeaders)) {
      const lower = name.toLowerCase();
      if (lower === 'x-frame-options') {
        delete responseHeaders[name];
      } else if (lower === 'content-security-policy' || lower === 'content-security-policy-report-only') {
        responseHeaders[name] = responseHeaders[name].map((value) =>
          value
            .split(';')
            .filter((directive) => !directive.trim().toLowerCase().startsWith('frame-ancestors'))
            .join(';'),
        );
      }
    }
    callback({ responseHeaders });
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

/** Abre la página con el esquema que toca. La configuración no se pierde: la página la guarda con cada cambio. */
function showSchema() {
  const fileName = schemaPath && path.basename(schemaPath);
  mainWindow.setTitle(fileName ? `${fileName} — ${app.name}` : app.name);
  // La página lee `schema` en app.component.ts.
  const query = fileName ? `?schema=${encodeURIComponent(LOADED_PREFIX.slice(1) + encodeURIComponent(fileName))}` : '';
  mainWindow.loadURL(DEMO_URL + query);
}

/** Cambia el esquema, lo recuerda y lo enseña. */
function changeSchema(newSchemaPath) {
  schemaPath = newSchemaPath;
  saveSchemaPath(schemaPath);
  updateMenu();
  if (mainWindow) {
    showSchema();
  } else {
    createWindow();
  }
}

function showProblem(filePath, problem) {
  const options = {
    type: 'error',
    message: `No se ha podido cargar «${path.basename(filePath)}»`,
    detail: problem,
    buttons: ['Aceptar'],
  };
  return mainWindow ? dialog.showMessageBox(mainWindow, options) : dialog.showMessageBox(options);
}

/** Archivo > Cargar: pide el esquema principal. Si no sirve, dice por qué y se queda el que había. */
async function chooseSchema() {
  const options = {
    title: 'Cargar el esquema principal',
    message: 'Elige el fichero principal del esquema',
    defaultPath: schemaPath ?? loadLastFolder(),
    filters: [{ name: 'JSON', extensions: ['json'] }],
    properties: ['openFile'],
  };
  const { canceled, filePaths } = await (mainWindow
    ? dialog.showOpenDialog(mainWindow, options)
    : dialog.showOpenDialog(options));
  if (canceled || filePaths.length === 0) {
    return;
  }
  saveLastFolder(path.dirname(filePaths[0]));
  const problem = findSchemaProblem(filePaths[0]);
  if (problem) {
    await showProblem(filePaths[0], problem);
  } else {
    changeSchema(filePaths[0]);
  }
}

/** Archivo > Abrir configuración: lee un JSON del disco y lo pasa al generador, que lo muestra en el visor. */
async function openConfig() {
  const options = {
    title: 'Abrir configuración',
    defaultPath: loadLastFolder(),
    filters: [{ name: 'JSON', extensions: ['json'] }],
    properties: ['openFile'],
  };
  const { canceled, filePaths } = await (mainWindow
    ? dialog.showOpenDialog(mainWindow, options)
    : dialog.showOpenDialog(options));
  if (canceled || filePaths.length === 0) {
    return;
  }
  const text = fs.readFileSync(filePaths[0], 'utf8');
  try {
    JSON.parse(text);
  } catch (err) {
    dialog.showErrorBox(`No se ha podido abrir «${path.basename(filePaths[0])}»`, `No es un JSON válido: ${err.message}`);
    return;
  }
  configPath = filePaths[0];
  saveConfigPath(configPath);
  saveLastFolder(path.dirname(filePaths[0]));
  mainWindow?.webContents.executeJavaScript(
    `window.dispatchEvent(new CustomEvent('wg-open-config', { detail: ${JSON.stringify(text)} })); window.dispatchEvent(new CustomEvent('wg-config-path', { detail: ${JSON.stringify(configPath)} }))`,
  );
}

/** La página guarda cada cambio aquí: se escribe en el fichero abierto y se recarga la vista previa. */
ipcMain.handle('wg:save-config', (_event, text) => {
  if (!configPath) {
    return false;
  }
  fs.writeFileSync(configPath, text, 'utf8');
  // Si el proyecto de la vista previa lee el fichero al arrancar, se recarga; dejamos un momento para que lo recompile.
  setTimeout(() => {
    mainWindow?.webContents.executeJavaScript(
      "(() => { const f = document.querySelector('.wg-preview-frame'); if (f) f.src = f.src; })()",
    );
  }, 800);
  return true;
});

ipcMain.handle('wg:choose-schema', () => chooseSchema());
ipcMain.handle('wg:schema-path', () => schemaPath);
ipcMain.handle('wg:config-path', () => configPath);
ipcMain.handle('wg:use-default-schema', () => changeSchema(null));
ipcMain.handle('wg:open-config', () => openConfig());

/** La barra de menús está dentro de la ventana. La nativa solo queda con Edición en Mac, para copiar y pegar. */
function updateMenu() {
  // En desarrollo, el menú completo de menu.js (con Ver > Herramientas de desarrollo). La aplicación instalada no cambia.
  if (!app.isPackaged) {
    Menu.setApplicationMenu(
      buildMenu({
        onLoad: () => chooseSchema(),
        onUseDefault: () => changeSchema(null),
        onOpenConfig: () => openConfig(),
        isSchemaLoaded: Boolean(schemaPath),
        runInPage: (script) => mainWindow?.webContents.executeJavaScript(script),
      }),
    );
    return;
  }
  Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'editMenu' }]) : null);
}

/**
 * Recursos FHIR que devuelve la vista previa (iframe). El depurador de la ventana ve sus peticiones:
 * guardamos cada respuesta JSON con su URL; si se repite la misma URL, sustituye a la anterior.
 */
const FHIR_RESOURCES = new Map(); // url -> { url, resource, capturedAt }
const PENDING_RESPONSES = new Map(); // requestId -> { url, mimeType }

function captureFhirResponses(webContents) {
  try {
    webContents.debugger.attach('1.3');
  } catch (error) {
    console.error('No se pudo adjuntar el depurador para capturar recursos FHIR:', error);
    return;
  }

  webContents.debugger.sendCommand('Network.enable').catch((error) => {
    console.error('No se pudo activar la red del depurador:', error);
  });

  webContents.debugger.on('message', async (_event, method, params) => {
    if (method === 'Network.responseReceived') {
      PENDING_RESPONSES.set(params.requestId, { url: params.response.url, mimeType: params.response.mimeType || '' });
      return;
    }
    if (method === 'Network.loadingFailed') {
      PENDING_RESPONSES.delete(params.requestId);
      return;
    }
    if (method !== 'Network.loadingFinished') {
      return;
    }

    const info = PENDING_RESPONSES.get(params.requestId);
    PENDING_RESPONSES.delete(params.requestId);
    if (!info || !/json|fhir/i.test(info.mimeType)) {
      return;
    }

    try {
      const { body, base64Encoded } = await webContents.debugger.sendCommand('Network.getResponseBody', {
        requestId: params.requestId,
      });
      const resource = JSON.parse(base64Encoded ? Buffer.from(body, 'base64').toString('utf8') : body);
      if (!resource || typeof resource.resourceType !== 'string') {
        return;
      }
      FHIR_RESOURCES.delete(info.url);
      FHIR_RESOURCES.set(info.url, { url: info.url, resource, capturedAt: new Date().toISOString() });
    } catch {
      // No es JSON o el cuerpo ya no está disponible: se ignora.
    }
  });
}

ipcMain.handle('wg:fhir-resources', () => [...FHIR_RESOURCES.values()]);

function createWindow() {
  mainWindow = new BrowserWindow({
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
      // Solo desarrollo: permite llamadas a otros orígenes (como el proyecto de localhost). No usar en producción.
      webSecurity: false,
      preload: path.join(__dirname, 'preload.js'),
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

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  captureFhirResponses(mainWindow.webContents);
  showSchema();
}

app.whenReady().then(() => {
  // Con `electron:start` no está instalada: sin esto, en el Dock saldría el icono de Electron.
  if (process.platform === 'darwin' && !app.isPackaged) {
    app.dock.setIcon(ICON_FILE);
  }
  serveDemo();
  registerDownloads();
  allowKeycloakInFrames();
  schemaPath = loadSchemaPath();
  configPath = loadConfigPath();
  updateMenu();
  createWindow();
  // Si el recordado ya no está o se ha estropeado, se avisa: la página no podría enseñar nada.
  const problem = schemaPath && findSchemaProblem(schemaPath);
  if (problem) {
    const missingPath = schemaPath;
    changeSchema(null);
    showProblem(missingPath, `${problem}\n\nSe usa el esquema de la aplicación.`);
  }

  // En Mac, la aplicación sigue abierta sin ventanas: al pulsar su icono se crea otra.
  app.on('activate', () => {
    if (!mainWindow) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
