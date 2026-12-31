/** Sección del manual de ayuda. */
export interface HelpSection {
  /** Identificador, distinto en cada sección. */
  id: string;
  /** Título, que también sale en el índice. */
  title: string;
  /** Contenido, en el orden en que se lee. */
  blocks: HelpBlock[];
}

/** Parte de una sección. Se rellena lo que haga falta, y sale en este orden. En los textos, `**…**` pone negrita. */
export interface HelpBlock {
  /** Título de la parte. */
  heading?: string;
  text?: string;
  /** Pasos numerados. */
  steps?: string[];
  /** Lista de detalles. */
  notes?: string[];
}

/** Trozo de un texto, normal o en negrita. */
export interface HelpTextPart {
  text: string;
  isBold: boolean;
}
