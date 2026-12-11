/** Error de un texto JSON: el mensaje ya traducido y la línea (si se conoce). */
export interface JvTextError {
  message: string;
  line: number | null;
}

/** Clave repetida dentro de un mismo objeto del texto JSON. */
export interface DuplicateKey {
  key: string;
  /** Ruta del objeto que la contiene, p. ej. "config.columns[].columnField[]" ("" en la raíz). */
  path: string;
  line: number;
  column: number;
}

/** Nivel abierto (objeto o array) mientras findDuplicateKeys recorre el texto. */
export interface DuplicateKeyLevel {
  isObject: boolean;
  keys: Set<string>;
  /** Nombre con el que se entra a este nivel desde el padre ("columns", "[]"…). */
  label: string;
  /** Última clave leída en este objeto: da nombre al siguiente nivel. */
  lastKey: string;
}
