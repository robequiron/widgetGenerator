export type JsonSchemaType = 'string' | 'number' | 'integer' | 'boolean' | 'object' | 'array' | 'null';

/**
 * Palabra clave propia del generador. Ajv la ignora al validar: solo sirve
 * para decirle a la interfaz cómo pintar cada nodo o campo.
 */
export interface XUi {
  /** Texto del nodo en el árbol o etiqueta del campo en el formulario. */
  label?: string;
  /** Clase de icono de PrimeIcons, p. ej. "pi pi-table". */
  icon?: string;
  /**
   * Texto del aviso de una propiedad obsoleta ("deprecated": true): se muestra al pasar
   * el ratón por el icono "!" junto a su título. Ej.: "Usa elementsPerPageSearch".
   */
  tooltip?: string;
  /** Texto del botón "+" de un array. */
  addLabel?: string;
  /** Propiedad (o propiedades) del elemento cuyo valor se usa como etiqueta en el árbol. */
  labelFrom?: string | string[];
  /**
   * Control especial:
   * - "keyValue": mapa propiedad-valor
   * - "textarea": texto largo
   * - "fhirpath": expresión FHIRPath, con botón para abrir el evaluador
   * - "translationKey": clave de traducción vinculada a las traducciones (ver i18nPath)
   */
  control?: 'keyValue' | 'textarea' | 'fhirpath' | 'translationKey';
  /**
   * Solo con control "translationKey": ruta (con puntos) del objeto de traducciones
   * en el JSON, cuyas propiedades son los idiomas. Ej.: "i18n" → i18n.es, i18n.en.
   * Los nombres de la ruta pueden llevar puntos: se buscan en el esquema.
   */
  i18nPath?: string;
  /** Etiquetas de las columnas del editor de pares. */
  keyLabel?: string;
  valueLabel?: string;
  /** Texto de ayuda dentro del input. */
  placeholder?: string;
  /** Etiquetas legibles para los valores de un enum. */
  enumLabels?: Record<string, string>;
  /**
   * Solo en arrays con items.oneOf: todos los elementos deben ser del mismo tipo.
   * El primer elemento añadido decide el tipo y el "+" ya solo ofrece ese.
   */
  homogeneous?: boolean;
  /**
   * En una propiedad: sección del formulario a la que pertenece, p. ej. "Estilo".
   * Las propiedades sin sección se muestran arriba, fuera de las secciones.
   */
  group?: string;
  /**
   * En un objeto: cómo se muestra cada sección de sus propiedades, por nombre.
   * Ej.: { "Estilo": { "collapsed": true, "icon": "pi pi-palette" } }
   */
  groups?: Record<string, XUiGroup>;
  /** Oculta la propiedad en árbol y formulario (sigue en el JSON). */
  hidden?: boolean;
  /**
   * Propiedad "solo de pantalla": se edita en el formulario y cuenta para las reglas
   * if/then (p. ej. un selector Catálogo / URL que muestra unos campos u otros),
   * pero nunca se escribe en el JSON de salida. Al abrir un JSON se deduce sola.
   */
  virtual?: boolean;
  /** Orden de aparición; las propiedades sin orden van después, en el orden del esquema. */
  order?: number;
}

/** Configuración de una sección del formulario (x-ui.groups). */
export interface XUiGroup {
  /** Texto de la cabecera; por defecto, el nombre de la sección. */
  label?: string;
  /** Icono de PrimeIcons, p. ej. "pi pi-palette". */
  icon?: string;
  /** Si empieza plegada (por defecto, desplegada). */
  collapsed?: boolean;
}

export interface JsonSchema {
  $schema?: string;
  $id?: string;
  $ref?: string;
  $defs?: Record<string, JsonSchema>;
  title?: string;
  description?: string;
  type?: JsonSchemaType | JsonSchemaType[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  additionalProperties?: boolean | JsonSchema;
  items?: JsonSchema;
  oneOf?: JsonSchema[];
  anyOf?: JsonSchema[];
  allOf?: JsonSchema[];
  /** Condicional: si el valor cumple `if`, se aplica `then` (si no, `else`). */
  if?: JsonSchema;
  then?: JsonSchema;
  else?: JsonSchema;
  deprecated?: boolean;
  enum?: unknown[];
  const?: unknown;
  default?: unknown;
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  'x-ui'?: XUi;
  [keyword: string]: unknown;
}
