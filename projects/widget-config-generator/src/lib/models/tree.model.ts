import { JsonSchema } from './schema.model';

export type JsonPath = (string | number)[];

/**
 * - object:    nodo con hijos y/o formulario con sus propiedades simples
 * - array:     colección con botón "+"
 * - keyValue:  mapa propiedad-valor (se edita con el editor de pares)
 * - primitive: valor suelto (solo aparece como nodo dentro de arrays de primitivos)
 */
export type NodeKind = 'object' | 'array' | 'keyValue' | 'primitive';

export interface AddOption {
  label: string;
  icon?: string;
  schema: JsonSchema;
}

export interface NodeData {
  path: JsonPath;
  schema: JsonSchema;
  kind: NodeKind;
  addOptions: AddOption[];
  removable: boolean;
}

/** Compatible estructuralmente con el TreeNode de PrimeNG. */
export interface ConfigTreeNode {
  key: string;
  label: string;
  icon?: string;
  data: NodeData;
  children: ConfigTreeNode[];
  leaf?: boolean;
  expanded?: boolean;
  styleClass?: string;
}

export interface AddRequest {
  node: ConfigTreeNode;
  option: AddOption;
}
