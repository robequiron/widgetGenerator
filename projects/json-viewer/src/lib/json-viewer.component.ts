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
import { buildNode, duplicateKeysError, JV_ROOT_KEY, JvNode, jsonSyntaxError } from './json-viewer.utils';

/**
 * Visor de JSON de solo lectura con plegado por bloques, resaltado de sintaxis,
 * marca del nodo seleccionado y de los errores de validación.
 * Sin dependencias: pensado para JSON grandes.
 */
@Component({
  selector: 'jv-json-viewer',
  templateUrl: './json-viewer.component.html',
  styleUrls: ['./json-viewer.component.scss']
})
export class JsonViewerComponent implements OnChanges, AfterViewChecked {
  @Input() value: unknown;
  /** Clave del nodo seleccionado en el árbol: se despliega su camino y se resalta. */
  @Input() selectedKey: string | null = null;
  /** Punteros (formato "#/...") con errores de validación. */
  @Input() errorPointers: Set<string> = new Set();
  /** Niveles desplegados por defecto (0 = solo la raíz). */
  @Input() defaultDepth = 2;

  /** Muestra los números de línea a la izquierda. */
  @Input() showLineNumbers = true;

  /** Texto cuando no hay datos. */
  @Input() emptyText = 'Sin datos.';
  /** Texto de ayuda al pasar el ratón por una clave. */
  @Input() keyTitle = 'Seleccionar';

  /** Al pulsar una clave del JSON, se pide seleccionar ese nodo. */
  @Output() readonly keySelect = new EventEmitter<string>();

  // ---- Edición (opcional) ----

  /** Permite pasar a modo edición (por defecto el visor es de solo lectura). */
  @Input() editable = false;
  @Input() applyText = 'Aplicar';
  @Input() cancelText = 'Cancelar';

  /** JSON editado y válido, al pulsar Aplicar. Quien lo use decide qué hacer con él. */
  @Output() readonly valueEdit = new EventEmitter<unknown>();
  /** Se emite al entrar (true) o salir (false) del modo edición. */
  @Output() readonly editingChange = new EventEmitter<boolean>();

  /** Si está en modo edición. */
  editing = false;
  /** Texto que se está editando. */
  draft = '';
  /** Error del texto (sintaxis o clave repetida), o null si es válido. */
  draftError: string | null = null;

  root: JvNode | null = null;
  private readonly overrides = new Map<string, boolean>();
  private scrollPending = false;

  constructor(private readonly host: ElementRef<HTMLElement>) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['value']) {
      this.root = this.value === undefined ? null : buildNode(this.value, JV_ROOT_KEY, null, null, 0, true, { next: 1 });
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

  /** Pasa a modo edición con el JSON actual formateado. */
  edit(): void {
    if (!this.editable || this.editing) return;
    this.draft = JSON.stringify(this.value ?? null, null, 2);
    this.draftError = null;
    this.setEditing(true);
  }

  /** Sale del modo edición sin aplicar los cambios. */
  cancelEdit(): void {
    this.draftError = null;
    this.setEditing(false);
  }

  /** Emite el JSON editado si es válido y vuelve al modo lectura. Devuelve si se aplicó. */
  applyEdit(): boolean {
    this.draftError = this.checkDraft(this.draft);
    if (this.draftError) return false;
    this.valueEdit.emit(JSON.parse(this.draft));
    this.setEditing(false);
    return true;
  }

  onDraftInput(text: string): void {
    this.draft = text;
    this.draftError = this.checkDraft(text);
  }

  /** Primero la sintaxis; si es JSON válido, que no tenga claves repetidas. */
  private checkDraft(text: string): string | null {
    return jsonSyntaxError(text) ?? duplicateKeysError(text);
  }

  /** Atajos: Cmd/Ctrl + Enter aplica, Esc cancela y Tab inserta 2 espacios. */
  onDraftKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      this.applyEdit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.cancelEdit();
    } else if (event.key === 'Tab') {
      event.preventDefault();
      const area = event.target as HTMLTextAreaElement;
      const { selectionStart: start, selectionEnd: end } = area;
      area.setRangeText('  ', start, end, 'end');
      this.onDraftInput(area.value);
    }
  }

  /** Filas del área de texto: tantas como líneas tenga el JSON (mínimo 10). */
  get draftRows(): number {
    return Math.max(10, this.draft.split('\n').length + 1);
  }

  private setEditing(editing: boolean): void {
    this.editing = editing;
    this.editingChange.emit(editing);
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
    while (current !== JV_ROOT_KEY) {
      current = current.slice(0, current.lastIndexOf('/')) || JV_ROOT_KEY;
      this.overrides.set(current, true);
    }
    this.overrides.set(key, true);
  }

  /**
   * Ejecuta `fn` con cada bloque plegable del visor (objetos y arrays),
   * empezando por la raíz. Lo usan expandAll() y collapseAll().
   */
  private forEachContainer(fn: (node: JvNode) => void): void {
    /**
     * Recorre recursivamente el árbol del visor, a cualquier profundidad:
     * - Valor simple (texto, número…) o nodo nulo → no hace nada.
     * - Objeto o array → llama a `fn` con él y después baja a cada hijo.
     * El orden es "primero el padre, luego los hijos".
     */
    const visitContainersRecursively = (node: JvNode | null): void => {
      if (!node || node.kind === 'primitive') return;
      fn(node);
      node.children.forEach(visitContainersRecursively);
    };
    visitContainersRecursively(this.root);
  }
}
