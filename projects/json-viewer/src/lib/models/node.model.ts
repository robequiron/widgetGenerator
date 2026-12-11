/** Tipo de bloque del visor. */
export type JvKind = 'object' | 'array' | 'primitive';

/** Un bloque del visor: un valor del JSON con su ruta, sus hijos y sus líneas. */
export interface JvNode {
  /** JSON Pointer con el mismo formato que las claves del árbol: "#/config/columns/0". */
  pointer: string;
  /** Nombre de la propiedad; null en la raíz y en los elementos de un array. */
  name: string | null;
  /** Índice dentro de un array (se muestra en gris como referencia). */
  index: number | null;
  kind: JvKind;
  depth: number;
  count: number;
  display: string;
  cssClass: string;
  children: JvNode[];
  last: boolean;
  /** Número de línea de su apertura en el JSON completo formateado (empieza en 1). */
  line: number;
  /** Número de línea de su cierre ("}" o "]"); igual a `line` si no tiene hijos. */
  closeLine: number;
}
