import { JsonPath } from '../models/tree.model';

export const ROOT_KEY = '#';

export function escapeSegment(segment: string | number): string {
  return String(segment).replace(/~/g, '~0').replace(/\//g, '~1');
}

/** Convierte una ruta en clave de nodo con formato JSON Pointer: ['config', 'columns', 0] → "#/config/columns/0". */
export function pathToKey(path: JsonPath): string {
  return ROOT_KEY + path.map(p => '/' + escapeSegment(p)).join('');
}

export function getIn(obj: unknown, path: JsonPath): unknown {
  let current: unknown = obj;
  for (const segment of path) {
    if (current === null || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string | number, unknown>)[segment];
  }
  return current;
}

/** Escritura inmutable: clona solo los niveles del camino y devuelve una nueva raíz. */
export function setIn(obj: unknown, path: JsonPath, value: unknown): unknown {
  if (path.length === 0) {
    return value;
  }
  const [head, ...rest] = path;
  const container: Record<string | number, unknown> | unknown[] =
    obj === null || obj === undefined || typeof obj !== 'object'
      ? (typeof head === 'number' ? [] : {})
      : Array.isArray(obj) ? [...obj] : { ...(obj as Record<string, unknown>) };
  const target = container as Record<string | number, unknown>;
  target[head] = setIn(target[head], rest, value);
  return container;
}

export function removeIn(obj: unknown, path: JsonPath): unknown {
  if (path.length === 0) {
    return undefined;
  }
  const parentPath = path.slice(0, -1);
  const last = path[path.length - 1];
  const parent = getIn(obj, parentPath);
  if (Array.isArray(parent)) {
    return setIn(obj, parentPath, parent.filter((_, i) => i !== last));
  }
  if (parent && typeof parent === 'object') {
    const copy = { ...(parent as Record<string, unknown>) };
    delete copy[String(last)];
    return setIn(obj, parentPath, copy);
  }
  return obj;
}

function isEmptyContainer(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  return value !== null && typeof value === 'object' && Object.keys(value).length === 0;
}

/**
 * Quita del JSON las propiedades vacías: arrays sin elementos, objetos sin
 * propiedades (también los que se quedan vacíos al limpiar sus hijos) y undefined.
 * Los elementos de un array se conservan aunque estén vacíos: una columna
 * recién añadida sigue existiendo aunque aún no tenga datos.
 */
export function pruneEmpty(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(item => pruneEmpty(item));
  }
  if (value === null || typeof value !== 'object') {
    return value;
  }
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const pruned = pruneEmpty(child);
    if (pruned !== undefined && !isEmptyContainer(pruned)) {
      out[key] = pruned;
    }
  }
  return out;
}

/** Inversa de pathToKey: "#/config/columns" → ['config', 'columns']. */
export function keyToPath(key: string): string[] {
  return key
    .slice(ROOT_KEY.length)
    .split('/')
    .filter(Boolean)
    .map(segment => segment.replace(/~1/g, '/').replace(/~0/g, '~'));
}

/** Ruta con índices numéricos donde el valor es un array ("0" → 0). */
function typedPath(value: unknown, segments: string[]): JsonPath {
  const path: JsonPath = [];
  let current: unknown = value;
  for (const segment of segments) {
    const step = Array.isArray(current) ? Number(segment) : segment;
    path.push(step);
    current = getIn(current, [step]);
  }
  return path;
}

/** Quita del valor todas las rutas indicadas (claves "#/..."). */
export function removeKeys(value: unknown, keys: Iterable<string>): unknown {
  let out = value;
  for (const key of keys) {
    const path = typedPath(out, keyToPath(key));
    if (path.length && getIn(out, path) !== undefined) {
      out = removeIn(out, path);
    }
  }
  return out;
}
