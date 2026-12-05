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
  widget?: 'keyValue' | 'textarea' | 'fhirpath' | 'translationKey';
  /**
   * Solo con widget "translationKey": ruta (con puntos) del objeto de traducciones
   * en el JSON, cuyas propiedades son los idiomas. Ej.: "i18n" → i18n.es, i18n.en.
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
  /** Oculta la propiedad en árbol y formulario (sigue en el JSON). */
  hidden?: boolean;
  /** Orden de aparición; las propiedades sin orden van después, en el orden del esquema. */
  order?: number;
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
