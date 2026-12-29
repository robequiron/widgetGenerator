import { JsonSchema } from './schema.model';
import { JsonPath } from './tree.model';

export type FieldControl =
  | 'text'
  | 'textarea'
  | 'fhirpath'
  | 'translationKey'
  | 'integer'
  | 'number'
  | 'boolean'
  | 'select'
  | 'const'
  | 'choice'
  | 'valueList';

/**
 * Una opción de un campo con varios tipos posibles (oneOf / anyOf en la propiedad),
 * p. ej. un operador que puede ser texto, booleano u objeto.
 */
export interface FieldChoice {
  /** Texto del selector: title o x-ui.label de la opción (si no, según su tipo). */
  label: string;
  schema: JsonSchema;
  /** 'primitive': se edita en el propio campo; 'object' / 'array' / 'keyValue': como nodo del árbol. */
  kind: 'primitive' | 'object' | 'array' | 'keyValue';
  /** Control con el que se edita una opción simple (texto, booleano, número, lista…). */
  field?: FieldDef;
}

export interface FieldOption {
  label: string;
  value: unknown;
}

export interface FieldDef {
  key: string;
  label: string;
  description?: string;
  placeholder?: string;
  control: FieldControl;
  options?: FieldOption[];
  required: boolean;
  schema: JsonSchema;
  /** Sección del formulario (x-ui.group), si la tiene. */
  group?: string;
  /** Si es obsoleta ("deprecated": true): el texto del aviso (x-ui.tooltip). */
  deprecated?: string;
  /** Solo en control 'choice': las opciones del oneOf/anyOf. */
  choices?: FieldChoice[];
  /** Solo en control 'valueList': el esquema de cada elemento de la lista. */
  itemSchema?: JsonSchema;
}

/** Petición para abrir el evaluador FHIRPath sobre un campo. */
export interface FhirPathEvaluateRequest {
  /** Ruta del objeto que contiene el campo, p. ej. ['config', 'columns', 0, 'columnField', 1]. */
  path: JsonPath;
  /** Nombre de la propiedad, p. ej. "fhirPath". */
  field: string;
  /** Expresión actual. */
  expression: string;
  /** Para que el evaluador devuelva la expresión corregida y se guarde en el campo. */
  apply: (expression: string) => void;
}

export interface ValidationIssue {
  /** JSON Pointer del dato con el problema, p. ej. "/config/columns/0". */
  instancePath: string;
  keyword: string;
  message: string;
}

/** Sección plegable del formulario (x-ui.group en las propiedades). */
export interface FieldGroup {
  id: string;
  label: string;
  icon?: string;
  /** Cómo empieza: plegada o desplegada (x-ui.groups[id].collapsed). */
  collapsed: boolean;
  fields: FieldDef[];
  /** Propiedades objeto/array de la sección (p. ej. "tooltipList"): se muestran como accesos al árbol. */
  childKeys: string[];
}
