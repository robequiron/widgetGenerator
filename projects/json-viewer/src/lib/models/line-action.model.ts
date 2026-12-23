import { JvKind } from './node.model';

/**
 * Acción propia que se muestra en cada línea del visor, junto a los botones de copiar, al pasar el
 * ratón. Al pulsarla, el visor emite `lineAction` y quien lo usa decide qué hacer.
 */
export interface JvLineAction {
  /** Identificador de la acción; llega en el evento para saber cuál se pulsó. Ej.: `newFile`. */
  name: string;
  /** Clases del icono (cualquier librería de iconos de la aplicación). Ej.: `pi pi-file-edit`. */
  icon?: string;
  /** Texto del botón si no hay icono, o además del icono. */
  text?: string;
  /** Texto de ayuda al pasar el ratón por el botón. */
  title?: string;
  /** Solo en estos tipos de línea: `object`, `array` o `primitive`. Sin indicar, en todas. */
  kinds?: JvKind[];
  /**
   * Solo en las propiedades con estos nombres (distingue mayúsculas). Sin indicar, en todas.
   * Ej.: `['visible']` para una acción que cambia el valor de `"visible"`.
   */
  keys?: string[];
  /** Si es true, también en la línea raíz (la primera). Por defecto no. */
  showOnRoot?: boolean;
}

/** Lo que emite `lineAction` al pulsar una acción propia. */
export interface JvLineActionEvent {
  /** Acción pulsada. */
  action: JvLineAction;
  /** Puntero del nodo: `#/config/columns/0`. */
  pointer: string;
  /** Ruta legible del nodo: `config.columns[0]`. La raíz es `$`. */
  path: string;
  /** Nombre de la propiedad, o null en la raíz y en los elementos de un array. */
  key: string | null;
  /** Valor del nodo en el JSON (una copia no: el mismo valor que tiene el visor). */
  value: unknown;
}
