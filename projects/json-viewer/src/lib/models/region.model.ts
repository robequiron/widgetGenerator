/**
 * Tramo del JSON que se quiere señalar en el visor (p. ej. un bloque que viene de otro fichero). Se pinta
 * con un fondo gris y, en su primera línea, una etiqueta que se puede pulsar (emite `regionSelect`).
 */
export interface JvRegion {
  /** Puntero del bloque, con el mismo formato que el visor: `#/actions` o `#/columns/0`. */
  pointer: string;
  /** Texto de la etiqueta. Ej.: el nombre del fichero de donde viene. */
  label: string;
  /** Ayuda al pasar el ratón por la etiqueta. */
  title?: string;
  /** Dato libre que vuelve en `regionSelect` (p. ej. el id del nodo). */
  data?: unknown;
}
