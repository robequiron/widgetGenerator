// Puente seguro entre la página y el proceso principal: solo expone guardar la configuración abierta.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('wgElectron', {
  /** Escribe la configuración en el fichero abierto con Archivo > Abrir configuración. */
  saveConfig: (text) => ipcRenderer.invoke('wg:save-config', text),
  /** Archivo > Cargar esquema. */
  chooseSchema: () => ipcRenderer.invoke('wg:choose-schema'),
  /** Archivo > Usar el esquema de la aplicación. */
  useDefaultSchema: () => ipcRenderer.invoke('wg:use-default-schema'),
  /** Archivo > Abrir configuración. */
  openConfig: () => ipcRenderer.invoke('wg:open-config'),
});
