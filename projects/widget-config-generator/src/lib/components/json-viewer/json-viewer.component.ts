import {
  AfterViewChecked,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  SimpleChanges
} from '@angular/core';
import { escapeSegment, ROOT_KEY } from '../../core/json-path';

type JvKind = 'object' | 'array' | 'primitive';

interface JvNode {
  /** JSON Pointer con el mismo formato que las claves del árbol: "#/config/columns/0". */
  pointer: string;
  /** Nombre de la propiedad; null en la raíz y en los elementos de un array. */
  name: string | null;
  /** Índice dentro de un array (se muestra en gris como referencia). */
  index: number | null;
  kind: JvKind;
  depth: number;
  count: number;
  display: string;
  cssClass: string;
  children: JvNode[];
  last: boolean;
}

function primitiveDisplay(value: unknown): { display: string; cssClass: string } {
  if (value === null || value === undefined) return { display: 'null', cssClass: 'wg-jv__null' };
  switch (typeof value) {
    case 'string':
      return { display: JSON.stringify(value), cssClass: 'wg-jv__string' };
    case 'number':
      return { display: String(value), cssClass: 'wg-jv__number' };
    case 'boolean':
      return { display: String(value), cssClass: 'wg-jv__boolean' };
    default:
      return { display: JSON.stringify(value), cssClass: '' };
  }
}

function buildNode(value: unknown, pointer: string, name: string | null, index: number | null, depth: number, last: boolean): JvNode {
  const isArray = Array.isArray(value);
  const isObject = !isArray && value !== null && typeof value === 'object';
  const node: JvNode = {
    pointer,
    name,
    index,
    kind: isArray ? 'array' : isObject ? 'object' : 'primitive',
    depth,
    count: 0,
    display: '',
    cssClass: '',
    children: [],
    last
  };
  if (isArray) {
    const items = value as unknown[];
    node.count = items.length;
    node.children = items.map((item, i) =>
      buildNode(item, `${pointer}/${i}`, null, i, depth + 1, i === items.length - 1)
    );
  } else if (isObject) {
    const entries = Object.entries(value as Record<string, unknown>);
    node.count = entries.length;
    node.children = entries.map(([key, item], i) =>
      buildNode(item, `${pointer}/${escapeSegment(key)}`, key, null, depth + 1, i === entries.length - 1)
    );
  } else {
    Object.assign(node, primitiveDisplay(value));
  }
  return node;
}

/**
 * Visor de JSON de solo lectura con plegado por bloques, resaltado de sintaxis,
 * marca del nodo seleccionado y de los errores de validación.
 * Sin dependencias: pensado para JSON grandes.
 */
@Component({
  selector: 'wg-json-viewer',
  templateUrl: './json-viewer.component.html'
})
export class JsonViewerComponent implements OnChanges, AfterViewChecked {
  @Input() value: unknown;
  /** Clave del nodo seleccionado en el árbol: se despliega su camino y se resalta. */
  @Input() selectedKey: string | null = null;
  /** Punteros (formato "#/...") con errores de validación. */
  @Input() errorPointers: Set<string> = new Set();
  /** Niveles desplegados por defecto (0 = solo la raíz). */
  @Input() defaultDepth = 2;

  /** Al pulsar una clave del JSON, se pide seleccionar ese nodo. */
  @Output() readonly keySelect = new EventEmitter<string>();

  root: JvNode | null = null;
  private readonly overrides = new Map<string, boolean>();
  private scrollPending = false;

  constructor(private readonly host: ElementRef<HTMLElement>) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['value']) {
      this.root = this.value === undefined ? null : buildNode(this.value, ROOT_KEY, null, null, 0, true);
    }
    if (changes['selectedKey'] && this.selectedKey) {
      this.revealPath(this.selectedKey);
      this.scrollPending = true;
    }
  }

  ngAfterViewChecked(): void {
    if (!this.scrollPending || !this.selectedKey) {
      return;
    }
    this.scrollPending = false;
    const selector = `[data-pointer="${CSS.escape(this.selectedKey)}"]`;
    this.host.nativeElement.querySelector(selector)?.scrollIntoView({ block: 'nearest' });
  }

  isExpanded(node: JvNode): boolean {
    return this.overrides.get(node.pointer) ?? node.depth < this.defaultDepth;
  }

  toggle(node: JvNode): void {
    this.overrides.set(node.pointer, !this.isExpanded(node));
  }

  expandAll(): void {
    this.forEachContainer(node => this.overrides.set(node.pointer, true));
  }

  collapseAll(): void {
    this.forEachContainer(node => this.overrides.set(node.pointer, node.depth === 0));
  }

  isSelected(node: JvNode): boolean {
    return node.kind !== 'primitive' && node.pointer === this.selectedKey;
  }

  hasError(node: JvNode): boolean {
    return this.errorPointers.has(node.pointer);
  }

  open(node: JvNode): string {
    return node.kind === 'array' ? '[' : '{';
  }

  close(node: JvNode): string {
    return node.kind === 'array' ? ']' : '}';
  }

  summary(node: JvNode): string {
    if (node.kind === 'array') {
      return node.count === 1 ? '1 elemento' : `${node.count} elementos`;
    }
    return node.count === 1 ? '1 propiedad' : `${node.count} propiedades`;
  }

  trackNode(_: number, node: JvNode): string {
    return node.pointer;
  }

  private revealPath(key: string): void {
    let current = key;
    while (current !== ROOT_KEY) {
      current = current.slice(0, current.lastIndexOf('/')) || ROOT_KEY;
      this.overrides.set(current, true);
    }
    this.overrides.set(key, true);
  }

  private forEachContainer(fn: (node: JvNode) => void): void {
    const walk = (node: JvNode | null): void => {
      if (!node || node.kind === 'primitive') return;
      fn(node);
      node.children.forEach(walk);
    };
    walk(this.root);
  }
}
