/** Texto con singular y plural: { "one": "1 elemento", "other": "{count} elementos" }. */
export interface JvPlural {
  one: string;
  other: string;
}

/**
 * Textos del visor JSON. Es la forma de los ficheros i18n/<idioma>.json:
 * para traducir el visor basta con copiar es.json, traducir sus valores y
 * pasar el objeto con el input [texts] o el token JV_TEXTS.
 * Los huecos van entre llaves: {count}, {line}, {column}, {key}, {path}, {more},
 * {location}, {detail}.
 */
export interface JvTexts {
  /** Visor sin datos. */
  empty: string;
  /** Ayuda al pasar el ratón por una clave. */
  selectKey: string;
  /** Resumen de un bloque plegado. */
  items: JvPlural;
  properties: JvPlural;
  // ---- Modo edición ----
  apply: string;
  cancel: string;
  valid: string;
  shortcuts: string;
  /** "(línea {line}, columna {column})" */
  location: string;
  /** "JSON no válido {location}: {detail}" */
  invalidJson: string;
  /** "Clave repetida «{key}»{path} {location}{more}" */
  duplicateKey: string;
  /** Se pone en {path} de duplicateKey: " en {path}". */
  inPath: string;
  /** Se pone en {more} de duplicateKey: " (y {count} más)". */
  andMore: string;
  // ---- Buscador ----
  /** Texto gris del buscador. */
  search: string;
  /** Posición en los resultados: "{current} de {count}". */
  matchCount: string;
  noMatches: string;
  previous: string;
  next: string;
  // ---- Copiar ----
  copyValue: string;
  copyPath: string;
  /** Aviso breve tras copiar. */
  copied: string;
}
