/** Lo que se ha copiado al portapapeles. */
export interface JvCopyEvent {
  /** Puntero del nodo: "#/config/columns/0". */
  pointer: string;
  /** "value": su valor (JSON formateado o el texto tal cual); "path": su ruta. */
  kind: "value" | "path";
  text: string;
}
