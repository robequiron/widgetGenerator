// Menú de la aplicación, en la barra de menús del sistema.
const { Menu } = require('electron');

/**
 * Crea el menú. `onLoad` abre un esquema principal; `onUseDefault` vuelve al de la aplicación.
 * `runInPage` ejecuta un script en la página (p. ej. para enfocar el campo de la vista previa).
 */
function buildMenu({ onLoad, onUseDefault, onOpenConfig, isSchemaLoaded, runInPage }) {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    {
      label: 'Archivo',
      submenu: [
        { label: 'Cargar…', accelerator: 'CmdOrCtrl+O', click: onLoad },
        { label: 'Abrir configuración…', accelerator: 'CmdOrCtrl+Shift+O', click: onOpenConfig },
        {
          label: 'Guardar y recargar',
          accelerator: 'CmdOrCtrl+S',
          click: () => runInPage("window.dispatchEvent(new CustomEvent('wg-apply'))"),
        },
        { label: 'Usar el esquema de la aplicación', enabled: isSchemaLoaded, click: onUseDefault },
        { type: 'separator' },
        isMac ? { label: 'Cerrar ventana', role: 'close' } : { label: 'Salir', role: 'quit' },
      ],
    },
    {
      label: 'Vista previa',
      submenu: [
        {
          label: 'Dirección de la vista previa…',
          click: () => runInPage("document.querySelector('.wg-preview-url')?.focus()"),
        },
        {
          label: 'Recargar vista previa',
          click: () =>
            runInPage("(() => { const f = document.querySelector('.wg-preview-frame'); if (f) f.src = f.src; })()"),
        },
      ],
    },
    {
      label: 'Edición',
      submenu: [
        { label: 'Deshacer', role: 'undo' },
        { label: 'Rehacer', role: 'redo' },
        { type: 'separator' },
        { label: 'Cortar', role: 'cut' },
        { label: 'Copiar', role: 'copy' },
        { label: 'Pegar', role: 'paste' },
        { label: 'Seleccionar todo', role: 'selectAll' },
      ],
    },
    {
      label: 'Ver',
      submenu: [
        { label: 'Tamaño real', role: 'resetZoom' },
        { label: 'Acercar', role: 'zoomIn' },
        { label: 'Alejar', role: 'zoomOut' },
        { type: 'separator' },
        { label: 'Pantalla completa', role: 'togglefullscreen' },
        { label: 'Herramientas de desarrollo', role: 'toggleDevTools' },
      ],
    },
    {
      label: 'Ventana',
      role: 'window',
      submenu: [{ label: 'Minimizar', role: 'minimize' }, { label: 'Zoom', role: 'zoom' }],
    },
  ];
  return Menu.buildFromTemplate(template);
}

module.exports = { buildMenu };
