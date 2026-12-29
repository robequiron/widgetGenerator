/**
 * Menú de la barra superior de la demo. Tiene la misma forma que la plantilla de menús de Electron
 * (`label`, `submenu`, `type: 'separator'`, `checked`, `click`), para poder pasarlo a la barra de menús nativa.
 */
export interface DemoMenu {
  /** Texto del menú en la barra. Ej.: `Archivo`. */
  label: string;
  /** True si alguna opción del menú tiene un aviso (se pinta en rojo). */
  alert?: boolean;
  /** Opciones del menú, en orden. */
  submenu: DemoMenuItem[];
}

/** Opción de un menú. */
export interface DemoMenuItem {
  /** Texto de la opción. No hace falta en un separador. */
  label?: string;
  /**
   * `separator` para una línea divisoria; `radio` para opciones de las que solo hay una elegida;
   * `checkbox` para una opción que se marca o desmarca.
   */
  type?: 'normal' | 'separator' | 'radio' | 'checkbox';
  /** En opciones `radio` y `checkbox`: true si está marcada. */
  checked?: boolean;
  /** True si la opción tiene un aviso (p. ej. rules.json con errores). */
  alert?: boolean;
  /** Lo que hace la opción al pulsarla. */
  click?: () => void;
}
