/** Lo que la aplicación de escritorio ofrece a la página (electron/preload.js). */
export interface DesktopBridge {
  /** Escribe la configuración en el fichero abierto. False si no hay ninguno. */
  saveConfig(text: string): Promise<boolean>;
  chooseSchema(): Promise<void>;
  useDefaultSchema(): Promise<void>;
  openConfig(): Promise<void>;
  /** Ruta del esquema cargado, o null si se usa el de la aplicación. */
  schemaPath(): Promise<string | null>;
  /** Ruta de la configuración abierta, o null si no hay ninguna. */
  configPath(): Promise<string | null>;
}

declare global {
  interface Window {
    /** Solo existe en la aplicación de escritorio. */
    wgElectron?: DesktopBridge;
  }
}
