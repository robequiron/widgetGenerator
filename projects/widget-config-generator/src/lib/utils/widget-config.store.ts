import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { getIn, pruneEmpty, removeIn, setIn } from '../core/json-path';
import { createDefault, inferVirtuals, orderBySchema } from '../core/schema-utils';
import { JsonSchema } from '../models/schema.model';
import { JsonPath } from '../models/tree.model';

/**
 * Único modelo de la configuración. El árbol y el panel de edición solo leen
 * y escriben aquí, así siempre están sincronizados.
 * Tras cada cambio se eliminan las propiedades vacías ([] y {}), de modo que
 * el JSON solo contiene lo que tiene datos, y se ordenan las propiedades
 * según el esquema. Se provee a nivel de
 * WidgetGeneratorComponent, de modo que cada generador tiene su propio estado.
 */
@Injectable()
export class WidgetConfigStore {
  /**
   * Propiedades prohibidas ahora mismo por las reglas if/then del esquema
   * (claves "#/..."). Las calcula el generador; el formulario las oculta.
   * Sus datos se conservan aquí, pero no salen en el JSON.
   */
  hidden = new Set<string>();

  /**
   * Propiedades obligatorias ahora mismo por las reglas if/then del esquema
   * (claves "#/..."). Las calcula el generador; el formulario les pone el asterisco.
   */
  requiredByRule = new Set<string>();
  /**
   * Opción elegida en los campos con varios tipos (oneOf), por clave ("#/config/operator").
   * Hace falta mientras el valor está vacío: p. ej. al elegir "Objeto", el {} vacío no
   * aparece en el JSON, pero el nodo del árbol sí debe aparecer para rellenarlo.
   * También decide cuando el valor encaja en varias opciones.
   */
  readonly choices = new Map<string, number>();

  /** La configuración actual; emite con cada cambio. */
  readonly config$: Observable<unknown>;

  /** Configuración actual (fuente única de verdad). */
  private readonly state = new BehaviorSubject<unknown>(undefined);
  private rootSchema: JsonSchema = {};

  constructor() {
    // Se asigna aquí porque depende de `state`, declarado después (orden de la skill)
    this.config$ = this.state.asObservable();
  }

  get schema(): JsonSchema {
    return this.rootSchema;
  }

  get config(): unknown {
    return this.state.value;
  }

  init(schema: JsonSchema, initial?: unknown): void {
    this.rootSchema = schema;
    const config = initial === undefined ? createDefault(schema, schema) : structuredClone(initial);
    // Las propiedades "solo de pantalla" (x-ui.virtual) no vienen en el JSON: se deducen.
    this.commit(inferVirtuals(schema, config));
  }

  get<T = unknown>(path: JsonPath): T | undefined {
    return getIn(this.state.value, path) as T | undefined;
  }

  set(path: JsonPath, value: unknown): void {
    this.commit(setIn(this.state.value, path, value));
  }

  /** Mezcla campos en el objeto de la ruta; los vacíos (null, undefined, '') se eliminan del JSON. */
  mergeFields(path: JsonPath, fields: Record<string, unknown>): void {
    const current = { ...(this.get<Record<string, unknown>>(path) ?? {}) };
    for (const [key, value] of Object.entries(fields)) {
      if (value === null || value === undefined || value === '') {
        delete current[key];
      } else {
        current[key] = value;
      }
    }
    this.set(path, current);
  }

  /** Añade un elemento al array de la ruta y devuelve su índice. */
  addItem(path: JsonPath, item: unknown): number {
    const current = this.get(path);
    const items = [...(Array.isArray(current) ? current : []), item];
    this.set(path, items);
    return items.length - 1;
  }

  remove(path: JsonPath): void {
    this.commit(removeIn(this.state.value, path));
  }

  private commit(config: unknown): void {
    this.state.next(pruneEmpty(orderBySchema(this.rootSchema, this.rootSchema, config)) ?? {});
  }
}
