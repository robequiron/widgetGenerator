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
