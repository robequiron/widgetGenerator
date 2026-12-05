import { JsonSchema } from '../models/schema.model';
import { ConfigTreeNode, JsonPath, NodeKind } from '../models/tree.model';
import { pathToKey, ROOT_KEY } from './json-path';
import { childProperties, itemOptions, kindOf, labelOf, matchOption, resolveSchema } from './schema-utils';

const DEFAULT_ICONS: Record<NodeKind, string> = {
  object: 'pi pi-folder',
  array: 'pi pi-list',
  keyValue: 'pi pi-key',
  primitive: 'pi pi-circle'
};

function itemLabel(schema: JsonSchema, item: unknown, index: number): string {
  const from = schema['x-ui']?.labelFrom;
  if (from && item && typeof item === 'object') {
    const keys = Array.isArray(from) ? from : [from];
    const parts = keys
      .map(k => (item as Record<string, unknown>)[k])
      .filter(v => v !== undefined && v !== null && v !== '')
      .map(String);
    if (parts.length) {
      return parts.join(' · ');
    }
  }
  if (item !== null && typeof item !== 'object' && item !== undefined && item !== '') {
    return String(item);
  }
  return `${labelOf(schema, 'Elemento')} ${index + 1}`;
}

function buildNode(
  root: JsonSchema,
  schema: JsonSchema,
  value: unknown,
  path: JsonPath,
  label: string,
  removable: boolean,
  hidden: Set<string>
): ConfigTreeNode {
  const kind = kindOf(schema);
  const node: ConfigTreeNode = {
    key: pathToKey(path),
    label,
    icon: schema['x-ui']?.icon ?? DEFAULT_ICONS[kind],
    data: { path, schema, kind, addOptions: [], removable },
    children: []
  };

  if (kind === 'object') {
    const record = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
    for (const [key, prop] of childProperties(root, schema)) {
      const childPath = [...path, key];
      if (hidden.has(pathToKey(childPath))) {
        continue; // prohibida por una regla condicional del esquema
      }
      node.children.push(buildNode(root, prop, record[key], childPath, labelOf(prop, key), false, hidden));
    }
  } else if (kind === 'array') {
    const items = Array.isArray(value) ? value : [];
    const options = itemOptions(root, schema);
    // Array homogéneo: el primer elemento fija el tipo de todos los demás.
    const allowed =
      schema['x-ui']?.homogeneous && items.length ? [matchOption(options, items[0])] : options;
    node.data.addOptions = allowed.map(option => ({
      label: option.title ?? option['x-ui']?.label ?? 'Elemento',
      icon: option['x-ui']?.icon,
      schema: option
    }));
    node.label = `${label} (${items.length})`;
    items.forEach((item, i) => {
      const itemSchema = matchOption(options, item);
      node.children.push(
        buildNode(root, itemSchema, item, [...path, i], itemLabel(itemSchema, item, i), true, hidden)
      );
    });
  } else if (kind === 'keyValue') {
    const count = value && typeof value === 'object' ? Object.keys(value).length : 0;
    node.label = `${label} (${count})`;
  }

  node.leaf = node.children.length === 0 && kind !== 'array';
  return node;
}

/**
 * Construye el árbol completo a partir del esquema y del JSON actual.
 * `hidden`: claves de propiedades que no deben aparecer (reglas if/then del esquema).
 */
export function buildTree(rootSchema: JsonSchema, config: unknown, hidden = new Set<string>()): ConfigTreeNode[] {
  const resolved = resolveSchema(rootSchema, rootSchema);
  return [buildNode(rootSchema, resolved, config, [], labelOf(resolved, 'Widget'), false, hidden)];
}

export function indexTree(nodes: ConfigTreeNode[], index = new Map<string, ConfigTreeNode>()): Map<string, ConfigTreeNode> {
  for (const node of nodes) {
    index.set(node.key, node);
    indexTree(node.children, index);
  }
  return index;
}

/** Clave del nodo del árbol más cercano que contiene una ruta (p. ej. un campo simple → su objeto). */
export function nearestNodeKey(key: string, keys: Set<string>): string {
  let current = key;
  while (!keys.has(current) && current !== ROOT_KEY) {
    current = current.slice(0, current.lastIndexOf('/')) || ROOT_KEY;
  }
  return current;
}

/** Para cada error de Ajv, el nodo del árbol más cercano que lo contiene. */
export function nodeKeysForErrors(instancePaths: string[], keys: Set<string>): Set<string> {
  return new Set(instancePaths.map(instancePath => nearestNodeKey(ROOT_KEY + instancePath, keys)));
}
