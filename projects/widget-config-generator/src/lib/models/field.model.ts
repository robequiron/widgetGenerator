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
  | 'const';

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
