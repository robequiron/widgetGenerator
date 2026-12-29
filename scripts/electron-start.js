// Abre la aplicación de escritorio sin instalarla: node scripts/electron-start.js <carpeta> <nombre> <id>
//
// En Mac, el Dock y la barra de menús enseñan el nombre que está dentro de Electron.app, y no se puede cambiar desde el
// código. Por eso se abre una copia de Electron.app con el nombre y el icono de la aplicación, que se guarda en
// node_modules/.cache y solo se vuelve a hacer si cambia algo. En los demás sistemas se abre Electron tal cual.
const { execFileSync, spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const ICON_FILE = path.join(ROOT, 'electron', 'icons', 'icon.icns');

/** Devuelve el programa de la copia de Electron.app con ese nombre. La crea si no existe o si ya no vale. */
function prepareMacApp(electronProgram, appName, appId) {
  const originalApp = path.resolve(electronProgram, '..', '..', '..');
  const cacheFolder = path.join(ROOT, 'node_modules', '.cache', 'electron-app');
  const copiedApp = path.join(cacheFolder, `${appName}.app`);
  const copiedProgram = path.join(copiedApp, 'Contents', 'MacOS', path.basename(electronProgram));
  const stampFile = path.join(cacheFolder, 'stamp.json');
  const { version } = require('electron/package.json');
  const stamp = JSON.stringify({ version, appName, appId, icon: fs.statSync(ICON_FILE).mtimeMs });
  if (fs.existsSync(copiedProgram) && fs.existsSync(stampFile) && fs.readFileSync(stampFile, 'utf8') === stamp) {
    return copiedProgram;
  }

  fs.rmSync(cacheFolder, { recursive: true, force: true });
  fs.mkdirSync(cacheFolder, { recursive: true });
  execFileSync('/usr/bin/ditto', [originalApp, copiedApp]);
  fs.copyFileSync(ICON_FILE, path.join(copiedApp, 'Contents', 'Resources', 'electron.icns'));
  const infoFile = path.join(copiedApp, 'Contents', 'Info.plist');
  const names = { CFBundleName: appName, CFBundleDisplayName: appName, CFBundleIdentifier: appId };
  for (const [key, value] of Object.entries(names)) {
    execFileSync('/usr/bin/plutil', ['-replace', key, '-string', value, infoFile]);
  }
  // Al cambiar la copia, su firma deja de valer. Con Apple Silicon hace falta una, aunque sea local.
  execFileSync('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', copiedApp], { stdio: 'ignore' });
  fs.writeFileSync(stampFile, stamp);
  return copiedProgram;
}

function getProgram(appName, appId) {
  const electronProgram = require('electron');
  if (process.platform !== 'darwin') {
    return electronProgram;
  }
  try {
    return prepareMacApp(electronProgram, appName, appId);
  } catch (error) {
    console.warn(`No se ha podido poner el nombre «${appName}», así que saldrá «Electron»: ${error.message}`);
    return electronProgram;
  }
}

if (require.main === module) {
  const [folder, appName, appId] = process.argv.slice(2);
  const child = spawn(getProgram(appName, appId), [path.resolve(ROOT, folder)], { stdio: 'inherit' });
  child.on('close', (code) => process.exit(code ?? 1));
  // Con Ctrl + C en el terminal se cierra también la aplicación.
  ['SIGINT', 'SIGTERM'].forEach((signal) => process.on(signal, () => child.kill(signal)));
}

module.exports = { getProgram };
