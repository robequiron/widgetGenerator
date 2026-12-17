import { JvNode } from './node.model';

/** Trozos de un texto con las coincidencias marcadas, para resaltarlas. */
export interface JvTextPart {
  text: string;
  match: boolean;
}

/** Coincidencias de la búsqueda en un nodo: los trozos de su clave y de su valor. */
export interface JvMatch {
  node: JvNode;
  keyParts: JvTextPart[] | null;
  valueParts: JvTextPart[] | null;
}

/** Trozo del texto en edición con su color y, si coincide con la búsqueda, su marca. */
export interface JvHighlightSegment {
  text: string;
  /** Clase de color: jv__key, jv__string, jv__number, jv__boolean, jv__null, jv__punct o vacía. */
  cssClass: string;
  /** Coincide con la búsqueda. */
  match: boolean;
  /** Es la coincidencia actual. */
  current: boolean;
}
