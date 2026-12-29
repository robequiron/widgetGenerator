// Menú de la aplicación, en la barra de menús del sistema.
const { Menu } = require('electron');

/** Crea el menú: Edición, Ver y Ventana, y Salir en Windows y Linux. */
function buildMenu() {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    ...(isMac ? [] : [{ label: 'Archivo', submenu: [{ label: 'Salir', role: 'quit' }] }]),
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
