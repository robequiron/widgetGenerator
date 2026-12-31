import { FieldControl, FieldDef } from '../models/field.model';
import { JsonSchema, JsonSchemaType } from '../models/schema.model';
import { I18nLanguage } from '../models/i18n.model';
import { JsonPath, NodeKind } from '../models/tree.model';
import { getIn, pathToKey, setIn } from './json-path';

function clone<T>(value: T): T {
  return value === undefined ? value : JSON.parse(JSON.stringify(value));
}

/** Resuelve un $ref local ("#/$defs/column"). */
export function resolveRef(root: JsonSchema, ref: string): JsonSchema {
  if (!ref.startsWith('#')) {
    throw new Error(`Solo se admiten $ref locales al esquema: ${ref}`);
  }
  const parts = ref
    .slice(1)
    .split('/')
    .filter(Boolean)
    .map(p => decodeURIComponent(p).replace(/~1/g, '/').replace(/~0/g, '~'));
  let current: unknown = root;
  for (const part of parts) {
    current = (current as Record<string, unknown> | undefined)?.[part];
    if (current === undefined) {
      throw new Error(`No se encuentra ${ref} en el esquema`);
    }
  }
  return current as JsonSchema;
}

/**
 * Sigue los $ref y mezcla las palabras clave hermanas, de modo que
 * { "$ref": "#/$defs/keyValueMap", "x-ui": { "label": "Criteria share" } }
 * hereda la definición y sobrescribe solo la etiqueta. Las partes de un allOf también se juntan en un solo esquema.
 */
export function resolveSchema(root: JsonSchema, schema: JsonSchema, depth = 0): JsonSchema {
  return mergeParts(root, resolveReference(root, schema, depth), depth);
}

/** ¿Es una parte de una combinación, y no una regla (if/then/else, o "al menos una" con anyOf)? */
function isPart(schema: JsonSchema): boolean {
  return !schema.if && ['$ref', 'type', 'properties', 'allOf'].some(keyword => keyword in schema);
}

/**
 * Junta en un solo esquema las partes de un allOf: { "allOf": [{ "$ref": A }, { "$ref": B }] } es un objeto con las
 * propiedades de A y de B. Las reglas de cada parte se quedan en allOf, y lo que hay al lado de allOf tiene preferencia.
 */
function mergeParts(root: JsonSchema, schema: JsonSchema, depth: number): JsonSchema {
  if (!schema.allOf?.some(isPart)) {
    return schema;
  }
  const { allOf, ...own } = schema;
  const parts = allOf.filter(isPart).map(part => resolveSchema(root, part, depth + 1));
  const rules = allOf.filter(part => !isPart(part));
  return [...parts, own].reduce<JsonSchema>(
    (merged, partSchema) => {
      const { if: condition, then: effect, else: otherwise, allOf: partRules = [], ...part } = partSchema;
      const properties = { ...merged.properties };
      for (const [key, prop] of Object.entries(part.properties ?? {})) {
        const other = properties[key];
        // Si dos partes definen la misma propiedad, tiene que cumplir las dos; si una la prohíbe, no existe.
        properties[key] =
          other === undefined || other === prop || isForbidden(prop) ? prop : isForbidden(other) ? other : { allOf: [other, prop] };
      }
      const required = [...new Set<string>([...(merged.required ?? []), ...(part.required ?? [])])];
      return {
        ...merged,
        ...part,
        'x-ui': { ...merged['x-ui'], ...part['x-ui'] },
        ...(Object.keys(properties).length ? { properties } : {}),
        ...(required.length ? { required } : {}),
        allOf: [
          ...(merged.allOf ?? []),
          ...(condition ? [{ if: condition, then: effect, else: otherwise }] : []),
          ...(partRules as JsonSchema[])
        ]
      };
    },
    { allOf: rules } as JsonSchema
  );
}

function resolveReference(root: JsonSchema, schema: JsonSchema, depth: number): JsonSchema {
  if (!schema.$ref) {
    return schema;
  }
  if (depth > 32) {
    throw new Error(`Referencia circular en ${schema.$ref}`);
  }
  const { $ref, ...siblings } = schema;
  const target = resolveSchema(root, resolveRef(root, $ref), depth + 1);
  const merged: JsonSchema = {
    ...target,
    ...siblings,
    'x-ui': { ...(target['x-ui'] ?? {}), ...(siblings['x-ui'] ?? {}) }
  };
  // "properties" al lado de un $ref se AÑADEN a las del destino (no las sustituyen).
  // Así se reutiliza una definición quitándole propiedades con false:
  //   { "$ref": "#/$defs/field", "properties": { "tooltip": false } }
  if (target.properties && siblings.properties) {
    merged.properties = { ...target.properties, ...siblings.properties };
  }
  // Las reglas y las partes de al lado tampoco sustituyen a las del destino.
  if (target.allOf && siblings.allOf) {
    merged.allOf = [...target.allOf, ...siblings.allOf];
  }
  return merged;
}

/** Una propiedad puesta a false está prohibida: no existe para el formulario ni el árbol. */
function isForbidden(prop: unknown): boolean {
  return prop === false;
}

export function primaryType(schema: JsonSchema): JsonSchemaType | undefined {
  if (Array.isArray(schema.type)) {
    return schema.type.find(t => t !== 'null');
  }
  return schema.type;
}

export function kindOf(schema: JsonSchema): NodeKind {
  if (schema['x-ui']?.control === 'keyValue') {
    return 'keyValue';
  }
  const type = primaryType(schema);
  if (type === 'array') {
    return 'array';
  }
  if (type === 'object' || schema.properties) {
    return !schema.properties && schema.additionalProperties ? 'keyValue' : 'object';
  }
  return 'primitive';
}

/** Si el valor es un objeto con propiedades propias: un objeto o un mapa propiedad-valor. */
function hasProperties(schema: JsonSchema): boolean {
  return ['object', 'keyValue'].includes(kindOf(schema));
}

/**
 * Aviso de una propiedad obsoleta ("deprecated": true): el texto de x-ui.tooltip,
 * o uno genérico. null si no está marcada como obsoleta.
 */
export function deprecationOf(schema: JsonSchema | undefined): string | null {
  if (!schema?.deprecated) {
    return null;
  }
  return schema['x-ui']?.tooltip ?? 'Propiedad obsoleta: evita usarla en configuraciones nuevas.';
}

export function labelOf(schema: JsonSchema, fallback: string): string {
  return schema['x-ui']?.label ?? schema.title ?? fallback;
}

/** Propiedades resueltas en el orden de x-ui.order (y si no, en el del esquema). */
export function orderedProperties(root: JsonSchema, schema: JsonSchema): [string, JsonSchema][] {
  return Object.entries(schema.properties ?? {})
    .filter(([, prop]) => !isForbidden(prop))
    .map(([key, prop], index) => ({ key, prop: resolveSchema(root, prop), index }))
    .filter(({ prop }) => !prop['x-ui']?.hidden)
    .sort((a, b) => (a.prop['x-ui']?.order ?? 1e6 + a.index) - (b.prop['x-ui']?.order ?? 1e6 + b.index))
    .map(({ key, prop }) => [key, prop]);
}

/** Tipos de elemento que admite un array (más de uno si items usa oneOf). */
export function itemOptions(root: JsonSchema, arraySchema: JsonSchema): JsonSchema[] {
  if (!arraySchema.items) {
    return [{ type: 'string' }];
  }
  const items = resolveSchema(root, arraySchema.items);
  return items.oneOf ? items.oneOf.map(o => resolveSchema(root, o)) : [items];
}

/**
 * Esquema de los elementos de una lista de textos o números con valores preconfigurados, o null si no lo es:
 *   { "type": "array", "items": { "type": "string", "examples": ["leer", "crear"] } }
 * Con `enum` solo valen esos; con `examples` son sugerencias y se admiten otros. Se edita como un campo del
 * formulario (autocompletado), no como un nodo del árbol.
 */
export function valueListItem(root: JsonSchema, schema: JsonSchema): JsonSchema | null {
  if (kindOf(schema) !== 'array' || !schema.items) {
    return null;
  }
  const item = resolveSchema(root, schema.items);
  const isSimple = ['string', 'number', 'integer'].includes(primaryType(item) ?? '');
  return isSimple && (item.enum?.length || exampleValues(item).length) ? item : null;
}

/** Valores de `examples`, si los hay. */
function exampleValues(schema: JsonSchema): unknown[] {
  return Array.isArray(schema['examples']) ? schema['examples'] : [];
}

/** Campo de una lista de valores: ofrece los preconfigurados, con las etiquetas de x-ui.enumLabels. */
export function valueListFieldDef(key: string, schema: JsonSchema, itemSchema: JsonSchema, required: boolean): FieldDef {
  const labels = { ...itemSchema['x-ui']?.enumLabels, ...schema['x-ui']?.enumLabels };
  return {
    ...fieldDefFor(key, schema, required),
    control: 'valueList',
    itemSchema,
    options: (itemSchema.enum ?? exampleValues(itemSchema)).map(value => ({
      value,
      label: labels[String(value)] ?? String(value)
    }))
  };
}

/**
 * Elige la opción de un oneOf que corresponde a un valor:
 * 1. por tipo (un array va con la opción array; un objeto, con una opción objeto)
 * 2. entre objetos, comparando sus propiedades "const" (p. ej. "type": "text") con el valor
 * 3. si ninguna las tiene, la que conoce más propiedades del valor
 * Si varias encajan igual, vale la elegida en el selector (`chosen`, su posición) o, si no, la primera.
 */
export function matchOption(options: JsonSchema[], value: unknown, chosen?: number): JsonSchema {
  if (options.length <= 1) {
    return options[0];
  }
  const valueKind = Array.isArray(value)
    ? 'array'
    : value !== null && typeof value === 'object'
      ? 'object'
      : 'primitive';
  const sameKind = options.filter(option => {
    const kind = kindOf(option);
    if (valueKind === 'object') {
      return kind === 'object' || kind === 'keyValue';
    }
    return kind === valueKind;
  });
  const candidates = sameKind.length ? sameKind : options;
  if (candidates.length === 1) {
    return candidates[0];
  }
  const chosenOption = candidates.find(option => option === options[chosen ?? -1]);
  if (valueKind === 'primitive') {
    if (chosenOption && acceptsPrimitive(chosenOption, value)) return chosenOption;
    // Entre valores simples: primero la opción cuyo enum/const lo contiene,
    // después la de su mismo tipo (texto, booleano, número).
    const byEnum = candidates.find(o => ('const' in o && o.const === value) || o.enum?.includes(value));
    if (byEnum) return byEnum;
    return candidates.find(option => hasTypeOf(option, value)) ?? candidates[0];
  }
  if (valueKind !== 'object') {
    return chosenOption ?? candidates[0];
  }
  const record = value as Record<string, unknown>;
  const match = candidates.find(option => {
    const consts = Object.entries(option.properties ?? {}).filter(
      ([, p]) => !isForbidden(p) && typeof p === 'object' && 'const' in p
    );
    return consts.length > 0 && consts.every(([k, p]) => record[k] === p.const);
  });
  if (match) {
    return match;
  }
  const unknownCounts = candidates.map(option => countUnknownKeys(option, record));
  const fewestUnknown = Math.min(...unknownCounts);
  const bestOptions = candidates.filter((_option, position) => unknownCounts[position] === fewestUnknown);
  return bestOptions.find(option => option === chosenOption) ?? bestOptions[0];
}

/** Si un valor simple es del tipo de la opción. */
function hasTypeOf(option: JsonSchema, value: unknown): boolean {
  const type = primaryType(option);
  return type === typeof value || (typeof value === 'number' && type === 'integer');
}

/** Si un valor simple puede ser de la opción: es uno de los suyos o, si no los limita, de su tipo. */
function acceptsPrimitive(option: JsonSchema, value: unknown): boolean {
  if ('const' in option) {
    return option.const === value;
  }
  return option.enum ? option.enum.includes(value) : hasTypeOf(option, value);
}

/** Cuántas propiedades del valor no están en la opción. Un mapa propiedad-valor las admite todas. */
function countUnknownKeys(option: JsonSchema, record: Record<string, unknown>): number {
  if (kindOf(option) === 'keyValue') {
    return 0;
  }
  const properties = option.properties ?? {};
  return Object.keys(record).filter(key => !(key in properties) || isForbidden(properties[key])).length;
}

/** Valor inicial de un nodo: const > default > estructura vacía. */
export function createDefault(root: JsonSchema, schema: JsonSchema): unknown {
  const s = resolveSchema(root, schema);
  if ('const' in s) {
    return clone(s.const);
  }
  if (s.default !== undefined) {
    return clone(s.default);
  }
  switch (kindOf(s)) {
    case 'keyValue':
      return {};
    case 'array':
      return [];
    case 'object': {
      const out: Record<string, unknown> = {};
      for (const [key, prop] of Object.entries(s.properties ?? {})) {
        if (isForbidden(prop)) continue;
        const value = createDefault(root, prop);
        if (value !== undefined) {
          out[key] = value;
        }
      }
      return out;
    }
    default:
      return undefined;
  }
}

export function fieldDefFor(key: string, schema: JsonSchema, required: boolean): FieldDef {
  const ui = schema['x-ui'] ?? {};
  const type = primaryType(schema);
  let control: FieldControl;
  if ('const' in schema) {
    control = 'const';
  } else if (Array.isArray(schema.enum)) {
    control = 'select';
  } else if (type === 'boolean') {
    control = 'boolean';
  } else if (type === 'integer') {
    control = 'integer';
  } else if (type === 'number') {
    control = 'number';
  } else if (ui.control === 'fhirpath') {
    control = 'fhirpath';
  } else if (ui.control === 'translationKey') {
    control = 'translationKey';
  } else if (ui.control === 'textarea') {
    control = 'textarea';
  } else {
    control = 'text';
  }
  return {
    key,
    label: labelOf(schema, key),
    description: schema.description,
    placeholder: ui.placeholder,
    group: ui.group,
    deprecated: deprecationOf(schema) ?? undefined,
    control,
    options: schema.enum?.map(value => ({ value, label: ui.enumLabels?.[String(value)] ?? String(value) })),
    required,
    schema
  };
}

/**
 * Opciones de una propiedad con varios tipos posibles: oneOf (o anyOf) sin "type" propio.
 *   "operator": { "oneOf": [ { "type": "string" }, { "type": "boolean" }, { "type": "object", ... } ] }
 * Devuelve null si la propiedad no es de este tipo (p. ej. un array con items.oneOf no cuenta).
 */
export function choiceOptions(root: JsonSchema, schema: JsonSchema): JsonSchema[] | null {
  const list = schema.oneOf ?? schema.anyOf;
  if (!list?.length || kindOf(schema) !== 'primitive' || 'const' in schema || schema.enum) {
    return null;
  }
  return list.map(option => {
    const resolved = resolveSchema(root, option);
    // Las x-ui de la propiedad (grupo, icono…) valen para todas sus opciones.
    return { ...resolved, 'x-ui': { ...schema['x-ui'], ...resolved['x-ui'] } };
  });
}

const CHOICE_TYPE_LABELS: Record<string, string> = {
  string: 'Texto',
  boolean: 'Sí / No',
  integer: 'Número',
  number: 'Número',
  object: 'Objeto',
  array: 'Lista'
};

/** Campo con selector de tipo: una opción por cada elemento del oneOf/anyOf. */
function choiceFieldDef(key: string, prop: JsonSchema, options: JsonSchema[], required: boolean): FieldDef {
  const base = fieldDefFor(key, prop, required);
  return {
    ...base,
    control: 'choice',
    options: undefined,
    choices: options.map(option => {
      const kind = kindOf(option);
      const type = primaryType(option) ?? (kind === 'primitive' ? 'string' : kind);
      return {
        label: option.title ?? option['x-ui']?.label ?? CHOICE_TYPE_LABELS[type] ?? type,
        schema: option,
        kind,
        // Mismo nombre de propiedad: el control escribe en el mismo campo del JSON.
        field:
          kind === 'primitive'
            ? { ...fieldDefFor(key, option, required), label: base.label, description: undefined }
            : undefined
      };
    })
  };
}

/** Campos del formulario de un objeto: sus propiedades simples y sus listas de valores (no objetos, otros arrays ni mapas). */
export function fieldDefs(root: JsonSchema, objectSchema: JsonSchema): FieldDef[] {
  const required = objectSchema.required ?? [];
  return orderedProperties(root, objectSchema)
    .filter(([, prop]) => kindOf(prop) === 'primitive' || valueListItem(root, prop))
    .map(([key, prop]) => {
      const listItem = valueListItem(root, prop);
      if (listItem) {
        return valueListFieldDef(key, prop, listItem, required.includes(key));
      }
      const options = choiceOptions(root, prop);
      return options
        ? choiceFieldDef(key, prop, options, required.includes(key))
        : fieldDefFor(key, prop, required.includes(key));
    });
}

/** Propiedades que son nodos del árbol: objetos, arrays y mapas propiedad-valor. */
export function childProperties(root: JsonSchema, objectSchema: JsonSchema): [string, JsonSchema][] {
  return orderedProperties(root, objectSchema).filter(([, prop]) => kindOf(prop) !== 'primitive');
}

/**
 * Devuelve el valor con las propiedades en el mismo orden que en el esquema
 * (las que no estén en el esquema van al final), recorriendo objetos y arrays.
 * Así una propiedad que desaparece al vaciarse vuelve a su sitio al rellenarse.
 */
export function orderBySchema(root: JsonSchema, schema: JsonSchema, value: unknown): unknown {
  const s = resolveSchema(root, schema);
  const kind = kindOf(s);
  if (kind === 'array' && Array.isArray(value)) {
    const options = itemOptions(root, s);
    return value.map(item => orderBySchema(root, matchOption(options, item), item));
  }
  if (!hasProperties(s) || value === null || typeof value !== 'object' || Array.isArray(value)) {
    return value;
  }
  const record = value as Record<string, unknown>;
  const props = s.properties ?? {};
  if (kind === 'keyValue') {
    // Los pares se quedan en el orden en que se añadieron; solo se ordena lo que tienen dentro.
    return Object.fromEntries(
      Object.entries(record).map(([key, item]) => [key, props[key] ? orderBySchema(root, props[key], item) : item])
    );
  }
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(props)) {
    if (key in record) {
      out[key] = orderBySchema(root, props[key], record[key]);
    }
  }
  for (const key of Object.keys(record)) {
    if (!(key in out)) {
      out[key] = record[key];
    }
  }
  return out;
}

/**
 * Texto del botón "+" de un array. x-ui.addLabel solo se usa cuando el array
 * tiene un único tipo de elemento; con oneOf se nombra el tipo concreto.
 */
export function addButtonLabel(root: JsonSchema, arraySchema: JsonSchema, optionLabel: string): string {
  const single = itemOptions(root, arraySchema).length === 1;
  const custom = arraySchema['x-ui']?.addLabel;
  return single && custom ? custom : `Añadir ${optionLabel.toLowerCase()}`;
}

/**
 * Esquema con el que se edita un valor. En una propiedad de varios tipos (oneOf), el de la opción que le corresponde
 * o, si está vacía, el de la elegida en el selector: así también se aplican las reglas que tenga dentro.
 */
function schemaForValue(root: JsonSchema, schema: JsonSchema, value: unknown, chosen?: number): JsonSchema {
  const resolved = resolveSchema(root, schema);
  const options = choiceOptions(root, resolved);
  if (!options) {
    return resolved;
  }
  const isEmpty = value === undefined || value === null || value === '';
  return (isEmpty ? options[chosen ?? -1] : matchOption(options, value, chosen)) ?? resolved;
}

/**
 * ¿Cumple el valor la condición de un `if`? Se admiten las formas habituales:
 * `required` y, por propiedad, `const`, `enum` o un objeto con más condiciones. También la contraria, con `not`.
 */
export function matchesCondition(root: JsonSchema, condition: JsonSchema, value: unknown): boolean {
  const c = resolveSchema(root, condition);
  const negated = c['not'];
  if (negated && typeof negated === 'object') {
    // Un objeto que aún no está en el JSON es un objeto sin ninguna propiedad.
    return !matchesCondition(root, negated as JsonSchema, value ?? {});
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  if ((c.required ?? []).some(key => !(key in record))) {
    return false;
  }
  return Object.entries(c.properties ?? {}).every(([key, prop]) => {
    const p = resolveSchema(root, prop);
    const v = record[key];
    if (v === undefined) {
      return true;
    }
    if ('const' in p && v !== p.const) {
      return false;
    }
    if (Array.isArray(p.enum) && !p.enum.includes(v)) {
      return false;
    }
    if (p.properties) {
      return matchesCondition(root, p, v);
    }
    return true;
  });
}

/** Rutas (claves "#/...") que un `then` prohíbe con `"propiedad": false`. */
function collectForbidden(root: JsonSchema, schema: JsonSchema, path: JsonPath, out: Set<string>): void {
  const s = resolveSchema(root, schema);
  for (const [key, prop] of Object.entries(s.properties ?? {})) {
    if ((prop as unknown) === false) {
      out.add(pathToKey([...path, key]));
    } else if (prop && typeof prop === 'object') {
      collectForbidden(root, prop, [...path, key], out);
    }
  }
}

/**
 * Recorre el valor junto a su esquema y avisa de la rama (`then` o `else`) que toca en cada regla condicional
 * (if/then/else, suelta o dentro de allOf). Entra también en los objetos que aún no están en el JSON, porque el
 * árbol y el formulario ya los muestran. `choices`: opción elegida en las propiedades de varios tipos sin valor.
 */
function visitRules(
  root: JsonSchema,
  value: unknown,
  choices: Map<string, number>,
  onBranch: (branch: JsonSchema, path: JsonPath) => void
): void {
  // `missingProps`: propiedades sin valor por las que se ha pasado, para no dar vueltas en un esquema recursivo.
  const visit = (schema: JsonSchema, val: unknown, path: JsonPath, missingProps: JsonSchema[]): void => {
    const s = schemaForValue(root, schema, val, choices.get(pathToKey(path)));
    const rules = [s, ...(s.allOf ?? []).map(rule => resolveSchema(root, rule))];
    for (const rule of rules) {
      if (!rule.if) continue;
      const branch = matchesCondition(root, rule.if, val) ? rule.then : rule.else;
      if (branch) {
        onBranch(branch, path);
      }
    }
    if (hasProperties(s) && !Array.isArray(val)) {
      const record = (val && typeof val === 'object' ? val : {}) as Record<string, unknown>;
      for (const [key, prop] of Object.entries(s.properties ?? {})) {
        const isMissing = record[key] === undefined || record[key] === null;
        if ((prop as unknown) !== false && !(isMissing && missingProps.includes(prop))) {
          visit(prop, record[key], [...path, key], isMissing ? [...missingProps, prop] : []);
        }
      }
    }
    // También dentro de los elementos de un array (p. ej. cada filtro de "filters")
    if (kindOf(s) === 'array' && Array.isArray(val)) {
      const options = itemOptions(root, s);
      val.forEach((item, i) => visit(matchOption(options, item), item, [...path, i], []));
    }
  };
  visit(root, value, [], []);
}

/**
 * Propiedades prohibidas por las reglas condicionales del esquema para el valor actual.
 * Ej.: si name es "oh-widget-wc-vital-signs" → { "#/config/columns" }.
 */
export function forbiddenKeys(root: JsonSchema, value: unknown, choices = new Map<string, number>()): Set<string> {
  const out = new Set<string>();
  visitRules(root, value, choices, (branch, path) => collectForbidden(root, branch, path, out));
  return out;
}

/**
 * Recorre el valor junto a su esquema (objetos y elementos de arrays) y devuelve
 * cada objeto encontrado: su esquema resuelto, su valor y su ruta.
 */
function collectObjectNodes(
  root: JsonSchema,
  value: unknown
): { schema: JsonSchema; value: Record<string, unknown>; path: JsonPath }[] {
  const found: { schema: JsonSchema; value: Record<string, unknown>; path: JsonPath }[] = [];
  const visit = (schema: JsonSchema, val: unknown, path: JsonPath): void => {
    const s = schemaForValue(root, schema, val);
    if (hasProperties(s) && val && typeof val === 'object' && !Array.isArray(val)) {
      const record = val as Record<string, unknown>;
      if (kindOf(s) === 'object') {
        found.push({ schema: s, value: record, path });
      }
      for (const [key, prop] of Object.entries(s.properties ?? {})) {
        if ((prop as unknown) !== false) {
          visit(prop, record[key], [...path, key]);
        }
      }
    }
    if (kindOf(s) === 'array' && Array.isArray(val)) {
      const options = itemOptions(root, s);
      val.forEach((item, i) => visit(matchOption(options, item), item, [...path, i]));
    }
  };
  visit(root, value, []);
  return found;
}

/** Nombres de las propiedades "solo de pantalla" (x-ui.virtual) de un objeto. */
function virtualProps(root: JsonSchema, objectSchema: JsonSchema): [string, JsonSchema][] {
  return Object.entries(objectSchema.properties ?? {})
    .filter(([, prop]) => (prop as unknown) !== false)
    .map(([key, prop]) => [key, resolveSchema(root, prop)] as [string, JsonSchema])
    .filter(([, prop]) => !!prop['x-ui']?.virtual);
}

/** Claves ("#/...") de las propiedades x-ui.virtual con valor: se quitan del JSON de salida. */
export function virtualKeys(root: JsonSchema, value: unknown): Set<string> {
  const out = new Set<string>();
  for (const node of collectObjectNodes(root, value)) {
    for (const [key] of virtualProps(root, node.schema)) {
      if (node.value[key] !== undefined) {
        out.add(pathToKey([...node.path, key]));
      }
    }
  }
  return out;
}

/**
 * Rellena las propiedades x-ui.virtual vacías de un JSON que llega sin ellas (al abrirlo,
 * al editarlo a mano, desde localStorage). Para cada una prueba sus valores (default
 * primero, después el enum) y se queda con el que no oculta ningún campo que ya tenga
 * valor. Si no hay datos que lo decidan, deja el default o la deja vacía.
 */
export function inferVirtuals(root: JsonSchema, value: unknown): unknown {
  let out = value;
  for (const node of collectObjectNodes(root, value)) {
    for (const [key, prop] of virtualProps(root, node.schema)) {
      if (node.value[key] !== undefined && node.value[key] !== null) {
        continue;
      }
      const candidates = [
        ...(prop.default !== undefined ? [prop.default] : []),
        ...(prop.enum ?? []).filter(v => v !== prop.default)
      ];
      const prefix = pathToKey(node.path);
      let best: { value: unknown; lost: number } | null = null;
      for (const candidate of candidates) {
        const trial = setIn(out, [...node.path, key], candidate);
        // Campos con valor de este objeto que esa opción ocultaría
        const lost = [...forbiddenKeys(root, trial)].filter(
          k => k.startsWith(prefix + '/') && getIn(trial, keyPath(trial, k)) !== undefined
        ).length;
        if (!best || lost < best.lost) {
          best = { value: candidate, lost };
        }
      }
      const hasData = Object.keys(node.value).some(k => k !== key);
      if (best && (best.lost === 0 || prop.default !== undefined) && (hasData || prop.default !== undefined)) {
        out = setIn(out, [...node.path, key], best.value);
      }
    }
  }
  return out;
}

/** Ruta con índices numéricos de una clave "#/a/0/b" dentro de un valor. */
function keyPath(value: unknown, key: string): JsonPath {
  const segments = key.split('/').slice(1).map(s => s.replace(/~1/g, '/').replace(/~0/g, '~'));
  const path: JsonPath = [];
  let current: unknown = value;
  for (const segment of segments) {
    const step: string | number = Array.isArray(current) ? Number(segment) : segment;
    path.push(step);
    current = current && typeof current === 'object' ? (current as Record<string, unknown>)[step as string] : undefined;
  }
  return path;
}

/**
 * Propiedades por las que pasa una ruta con puntos, según el esquema. Un nombre puede llevar puntos: si la raíz tiene
 * la propiedad "widgets.config.json", "widgets.config.json.i18n" son dos pasos, y no cuatro. null si no lleva a nada.
 */
function findSchemaSteps(root: JsonSchema, schema: JsonSchema, segments: string[]): string[] | null {
  if (!segments.length) {
    return [];
  }
  const properties = resolveSchema(root, schema).properties ?? {};
  for (let length = 1; length <= segments.length; length++) {
    const name = segments.slice(0, length).join('.');
    const prop = Object.prototype.hasOwnProperty.call(properties, name) ? properties[name] : undefined;
    const nextSteps = prop ? findSchemaSteps(root, prop, segments.slice(length)) : null;
    if (nextSteps) {
      return [name, ...nextSteps];
    }
  }
  return null;
}

/** Ruta del objeto de traducciones en el JSON. Si no está en el esquema, cada punto separa un paso. */
export function i18nPathSteps(root: JsonSchema, i18nPath: string): string[] {
  const segments = i18nPath.split('.').filter(Boolean);
  return findSchemaSteps(root, root, segments) ?? segments;
}

/** Idiomas disponibles: las propiedades del objeto de traducciones en el esquema. */
export function i18nLanguages(root: JsonSchema, steps: string[]): I18nLanguage[] {
  let schema: JsonSchema | undefined = resolveSchema(root, root);
  for (const step of steps) {
    const prop: JsonSchema | undefined = schema?.properties?.[step];
    schema = prop ? resolveSchema(root, prop) : undefined;
  }
  return Object.entries(schema?.properties ?? {}).map(([code, prop]) => ({
    code,
    label: labelOf(resolveSchema(root, prop), code)
  }));
}

/** Rutas (claves "#/...") que una rama `then`/`else` hace obligatorias con `required`. */
function collectRequired(root: JsonSchema, schema: JsonSchema, path: JsonPath, out: Set<string>): void {
  const s = resolveSchema(root, schema);
  for (const key of s.required ?? []) {
    out.add(pathToKey([...path, key]));
  }
  for (const [key, prop] of Object.entries(s.properties ?? {})) {
    if (prop && typeof prop === 'object') {
      collectRequired(root, prop, [...path, key], out);
    }
  }
}

/**
 * Propiedades que las reglas condicionales del esquema (if/then/else, sueltas o
 * dentro de allOf) hacen obligatorias para el valor actual.
 * Ej.: un campo con type "NORMAL" → { "#/config/columns/0/columnField/0/fhirpath" }.
 * Las de `required` fijo no se incluyen: esas ya las conoce el formulario.
 */
export function conditionalRequiredKeys(
  root: JsonSchema,
  value: unknown,
  choices = new Map<string, number>()
): Set<string> {
  const out = new Set<string>();
  visitRules(root, value, choices, (branch, path) => collectRequired(root, branch, path, out));
  return out;
}
