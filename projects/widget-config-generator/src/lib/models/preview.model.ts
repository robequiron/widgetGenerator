import { ValidationIssue } from './field.model';

/**
 * Contexto de la plantilla de vista previa (#widgetPreview):
 *   let-config           → la configuración actual (el JSON de salida)
 *   let-valid="valid"    → si cumple el esquema
 *   let-issues="issues"  → errores de validación
 */
export interface WidgetPreviewContext {
  $implicit: unknown;
  config: unknown;
  valid: boolean;
  issues: ValidationIssue[];
}

/** Paneles del generador que se pueden contraer (true = contraído). */
export interface WidgetLayout {
  /** Árbol, a la izquierda. */
  tree: boolean;
  /** Edición del nodo, a la derecha. */
  editor: boolean;
  /** JSON, en el centro abajo (la vista previa ocupa entonces todo el centro). */
  json: boolean;
}
