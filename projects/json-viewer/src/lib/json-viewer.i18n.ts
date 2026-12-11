import { InjectionToken } from '@angular/core';
import en from './i18n/en.json';
import es from './i18n/es.json';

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

export const JV_TEXTS_ES: JvTexts = es;
export const JV_TEXTS_EN: JvTexts = en;

/** Idiomas incluidos, por código. Se elige con el input [lang]. */
export const JV_I18N: Record<string, JvTexts> = {
  es: JV_TEXTS_ES,
  en: JV_TEXTS_EN
};

/**
 * Textos por defecto de todos los visores de la aplicación (español si no se indica).
 *   providers: [{ provide: JV_TEXTS, useValue: misTextos }]
 */
export const JV_TEXTS = new InjectionToken<JvTexts>('JV_TEXTS', {
  providedIn: 'root',
  factory: () => JV_TEXTS_ES
});

/** Rellena los huecos {nombre} de un texto: jvFormat("{count} elementos", { count: 3 }). */
export function jvFormat(template: string, params: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (hole, name: string) =>
    name in params ? String(params[name]) : hole
  );
}

/** Singular o plural según la cantidad. */
export function jvPlural(plural: JvPlural, count: number): string {
  return jvFormat(count === 1 ? plural.one : plural.other, { count });
}
