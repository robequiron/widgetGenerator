import { InjectionToken } from '@angular/core';
import en from './i18n/en.json';
import es from './i18n/es.json';
import { JvPlural, JvTexts } from './models/texts.model';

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
