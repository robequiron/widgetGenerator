// Esquema principal elegido con Archivo > Cargar. Se recuerda de una vez para otra.
const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

/** Carpeta de app://demo/ con la que la página pide el fichero elegido y los que usa. */
const LOADED_PREFIX = '/cargado/';

/** Claves con las que se reconoce un JSON Schema. */
const SCHEMA_KEYS = ['$schema', '$defs', '$ref', 'properties', 'allOf', 'anyOf', 'oneOf'];

function getSettingsFile() {
  return path.join(app.getPath('userData'), 'settings.json');
}

/** Ajustes guardados (esquema y última carpeta). Si no existen todavía, un objeto vacío. */
function readSettings() {
  try {
    return JSON.parse(fs.readFileSync(getSettingsFile(), 'utf8'));
  } catch {
    // La primera vez no existe: se usan los valores por defecto.
    return {};
  }
}

/** Guarda algunos ajustes sin perder los demás. */
function writeSettings(changes) {
  try {
    fs.writeFileSync(getSettingsFile(), JSON.stringify({ ...readSettings(), ...changes }), 'utf8');
  } catch {
    // Sin permiso para escribir: vale hasta que se cierre la aplicación.
  }
}

/** Ruta del esquema recordado, o null si se usa el de la aplicación. */
function loadSchemaPath() {
  return readSettings().schemaPath ?? null;
}

/** Recuerda el esquema elegido. Con null, se vuelve al de la aplicación. */
function saveSchemaPath(schemaPath) {
  writeSettings({ schemaPath });
}

/** Ruta de la configuración abierta por última vez, si el fichero todavía existe; si no, null. */
function loadConfigPath() {
  const configPath = readSettings().configPath ?? null;
  return configPath && fs.existsSync(configPath) ? configPath : null;
}

/** Recuerda la configuración abierta, para reabrirla al arrancar la aplicación. */
function saveConfigPath(configPath) {
  writeSettings({ configPath });
}

/** Carpeta del último JSON abierto (o del esquema elegido), o undefined si no hay ninguna. */
function loadLastFolder() {
  return readSettings().lastFolder ?? undefined;
}

/** Recuerda la carpeta de un JSON abierto, para que el próximo explorador empiece ahí. */
function saveLastFolder(folder) {
  writeSettings({ lastFolder: folder });
}

/** Motivo por el que un fichero no sirve como esquema principal, o null si sirve. */
function findSchemaProblem(filePath) {
  let content;
  try {
    content = fs.readFileSync(filePath, 'utf8');
  } catch (error) {
    return error.code === 'ENOENT' ? 'El fichero ya no existe.' : 'No se puede leer el fichero.';
  }
  try {
    const schema = JSON.parse(content.replace(/^\uFEFF/, ''));
    const isObject = schema !== null && typeof schema === 'object' && !Array.isArray(schema);
    return isObject && SCHEMA_KEYS.some((key) => key in schema)
      ? null
      : 'No es un JSON Schema. Elige el fichero principal del esquema, por ejemplo widget.schema.json.';
  } catch (error) {
    return `No es un JSON válido: ${error.message}`;
  }
}

/** Fichero del disco que corresponde a una petición de la página, o null si no se puede leer: solo los .json de su carpeta. */
function resolveLoadedFile(schemaPath, pathname) {
  if (!schemaPath) {
    return null;
  }
  const folder = path.dirname(schemaPath);
  const filePath = path.join(folder, pathname.slice(LOADED_PREFIX.length));
  const relativePath = path.relative(folder, filePath);
  const isInside = !relativePath.startsWith('..') && !path.isAbsolute(relativePath);
  return isInside && path.extname(filePath).toLowerCase() === '.json' ? filePath : null;
}

module.exports = {
  LOADED_PREFIX,
  loadSchemaPath,
  saveSchemaPath,
  loadLastFolder,
  saveLastFolder,
  loadConfigPath,
  saveConfigPath,
  findSchemaProblem,
  resolveLoadedFile,
};
