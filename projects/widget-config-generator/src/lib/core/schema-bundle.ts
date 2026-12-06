import { JsonSchema } from '../models/schema.model';

/**
 * Esquema repartido en varios ficheros.
 *
 * Desde cualquier fichero se puede referenciar una definición de otro con
 *   "$ref": "columns.schema.json#/$defs/column"
 *
 * Al cargar, todos los ficheros se unen en un único esquema: sus secciones de
 * definiciones ($defs, $defs, …) se mezclan en el principal y las referencias
 * externas pasan a ser locales ("#/$defs/column"). Así el árbol, el formulario
 * y Ajv trabajan con un solo esquema, como si fuera un fichero.
 *
 * Regla: cada definición debe tener un nombre único dentro de su sección,
 * aunque esté en ficheros distintos.
 */

/** Palabras clave de un fichero que no son secciones de definiciones. */
const NOT_SECTIONS = new Set(['$schema', '$id', '$comment', '$ref', '$anchor']);

/**
 * Devuelve en un array todos los objetos que hay dentro de un valor JSON,
 * a cualquier profundidad (no incluye arrays ni valores simples).
 *
 * - Array    → no se añade él mismo; se buscan objetos en cada elemento.
 * - Objeto   → se añade al resultado y después se buscan objetos en sus valores.
 * - Primitivo (texto, número, booleano, null) → no aporta nada.
 *
 * El orden es "primero el padre, luego los hijos". Los objetos devueltos son
 * los originales (no copias): si se modifica uno, se modifica el esquema.
 *
 * Ejemplo: con { "a": { "$ref": "x" }, "b": [ { "$ref": "y" } ] }
 * devuelve: [ el objeto raíz, { "$ref": "x" }, { "$ref": "y" } ]
 *
 * @param value  Esquema (o cualquier valor JSON) a recorrer.
 * @param objectArray  Uso interno: array donde se van acumulando los objetos.
 */
function collectObjectsRecursively(
  value: unknown,
  objectArray: Record<string, unknown>[] = []
): Record<string, unknown>[] {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectObjectsRecursively(item, objectArray);
    }
  } else if (value !== null && typeof value === 'object') {
    const node = value as Record<string, unknown>;
    objectArray.push(node);
    // Recorremos las propiedades del objeto, que pueden ser otros objetos o arrays.
    for (const child of Object.values(node)) {
      collectObjectsRecursively(child, objectArray);
    }
  }
  return objectArray;
}

/** Ficheros externos a los que apunta un esquema: "columns.schema.json#/..." → "columns.schema.json". */
export function externalFiles(schema: unknown): string[] {
  const files = new Set<string>();
  for (const node of collectObjectsRecursively(schema)) {
    const ref = node['$ref'];
    if (typeof ref === 'string' && !ref.startsWith('#')) {
      files.add(ref.split('#')[0]);
    }
  }
  return [...files];
}

/** Une el esquema principal con los ficheros que referencia (ya cargados, por nombre). */
export function bundleSchemas(main: JsonSchema, files: Record<string, JsonSchema>): JsonSchema {
  const out = JSON.parse(JSON.stringify(main)) as Record<string, unknown>;
  const origin = new Map<string, string>(); // "$defs/column" → fichero de origen

  const register = (file: string, content: Record<string, unknown>, isMain: boolean): void => {
    for (const [section, defs] of Object.entries(content)) {
      if (!section.startsWith('$') || NOT_SECTIONS.has(section)) continue;
      if (defs === null || typeof defs !== 'object' || Array.isArray(defs)) continue;
      const target = (out[section] ??= {}) as Record<string, unknown>;
      for (const [name, def] of Object.entries(defs as Record<string, unknown>)) {
        const id = `${section}/${name}`;
        const previous = origin.get(id);
        if (previous && previous !== file) {
          throw new Error(`La definición "${id}" está repetida en ${previous} y en ${file}`);
        }
        origin.set(id, file);
        if (!isMain) {
          target[name] = JSON.parse(JSON.stringify(def));
        }
      }
    }
  };

  register('(principal)', out, true);
  for (const [file, content] of Object.entries(files)) {
    register(file, content as Record<string, unknown>, false);
  }

  // Las referencias externas pasan a ser locales: "fichero.json#/x" → "#/x"
  for (const node of collectObjectsRecursively(out)) {
    const ref = node['$ref'];
    if (typeof ref === 'string' && !ref.startsWith('#')) {
      const hash = ref.indexOf('#');
      if (hash < 0) {
        throw new Error(`Referencia "${ref}" sin ruta: usa "fichero.json#/$defs/nombre"`);
      }
      node['$ref'] = ref.slice(hash);
    }
  }

  return out as JsonSchema;
}
