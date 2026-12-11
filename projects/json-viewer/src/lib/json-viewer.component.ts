import {
  AfterViewChecked,
  Component,
  ElementRef,
  EventEmitter,
  Inject,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
} from "@angular/core";
import { JV_I18N, JV_TEXTS, JvTexts, jvPlural } from "./json-viewer.i18n";
import {
  buildNode,
  duplicateKeysIssue,
  JV_ROOT_KEY,
  JvNode,
  JvTextError,
  jsonSyntaxIssue,
} from "./json-viewer.utils";


@Component({
  selector: "jv-json-viewer",
  templateUrl: "./json-viewer.component.html",
  styleUrls: ["./json-viewer.component.scss"],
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
  /**
   * Idioma de los textos: "es" (por defecto) o "en". Sin él se usan los del token
   * JV_TEXTS, que la aplicación puede cambiar para todos los visores.
   */
  @Input() lang?: string;
  /**
   * Traducciones propias: un objeto con la forma de i18n/es.json (completo, p. ej. un
   * ru.json cargado por la aplicación) o solo algunos textos: [texts]="{ apply: 'Guardar' }".
   */
  @Input() texts?: Partial<JvTexts>;
  /** Texto cuando no hay datos (por defecto, el del idioma). */
  @Input() emptyText?: string;
  /** Texto de ayuda al pasar el ratón por una clave (por defecto, el del idioma). */
  @Input() keyTitle?: string;
  // ---- Edición (opcional) ----
  /** Permite pasar a modo edición (por defecto el visor es de solo lectura). */
  @Input() editable = false;
  /** Texto del botón Aplicar (por defecto, el del idioma). */
  @Input() applyText?: string;
  /** Texto del botón Cancelar (por defecto, el del idioma). */
  @Input() cancelText?: string;

  /** Textos en uso: los del idioma, con los cambios de [texts] encima. */
  t: JvTexts;

  /** JSON editado y válido, al pulsar Aplicar. Quien lo use decide qué hacer con él. */
  @Output() readonly valueEdit = new EventEmitter<unknown>();
  /** Se emite al entrar (true) o salir (false) del modo edición. */
  @Output() readonly editingChange = new EventEmitter<boolean>();
  /** Al pulsar una clave del JSON, se pide seleccionar ese nodo. */
  @Output() readonly keySelect = new EventEmitter<string>();

  /** Si está en modo edición. */
  editing = false;
  /** Texto que se está editando. */
  draft = "";
  /** Error del texto (sintaxis o clave repetida), o null si es válido. */
  private draftIssue: JvTextError | null = null;
  root: JvNode | null = null;
  private readonly overrides = new Map<string, boolean>();
  private scrollPending = false;

  constructor(
    private readonly host: ElementRef<HTMLElement>,
    @Inject(JV_TEXTS) private readonly defaultTexts: JvTexts,
  ) {
    this.t = defaultTexts;
  }

  /** Mensaje del error del texto en edición, o null si es válido. */
  get draftError(): string | null {
    return this.draftIssue?.message ?? null;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes["lang"] || changes["texts"]) {
      const base = (this.lang && JV_I18N[this.lang]) || this.defaultTexts;
      this.t = { ...base, ...(this.texts ?? {}) };
      // El error que se está mostrando, en el idioma nuevo
      if (this.editing) this.draftIssue = this.checkDraft(this.draft);
    }
    if (changes["value"]) {
      this.root = null;
      if (this.value !== undefined) {
        this.root = buildNode(this.value, JV_ROOT_KEY, null, null, 0, true, {
          next: 1,
        });
      }
    }
    if (changes["selectedKey"] && this.selectedKey) {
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
    this.host.nativeElement
      .querySelector(selector)
      ?.scrollIntoView({ block: "nearest" });
  }

  /** Pasa a modo edición con el JSON actual formateado. */
  edit(): void {
    if (!this.editable || this.editing) return;
    this.draft = JSON.stringify(this.value ?? null, null, 2);
    this.draftIssue = null;
    this.setEditing(true);
  }

  /** Sale del modo edición sin aplicar los cambios. */
  cancelEdit(): void {
    this.draftIssue = null;
    this.setEditing(false);
  }

  /** Emite el JSON editado si es válido y vuelve al modo lectura. Devuelve si se aplicó. */
  applyEdit(): boolean {
    this.draftIssue = this.checkDraft(this.draft);
    if (this.draftIssue) return false;
    this.valueEdit.emit(JSON.parse(this.draft));
    this.setEditing(false);
    return true;
  }

  onDraftInput(text: string): void {
    this.draft = text;
    this.draftIssue = this.checkDraft(text);
  }

  /** Atajos: Cmd/Ctrl + Enter aplica, Esc cancela y Tab inserta 2 espacios. */
  onDraftKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      this.applyEdit();
    } else if (event.key === "Escape") {
      event.preventDefault();
      this.cancelEdit();
    } else if (event.key === "Tab") {
      event.preventDefault();
      const area = event.target as HTMLTextAreaElement;
      const { selectionStart: start, selectionEnd: end } = area;
      area.setRangeText("  ", start, end, "end");
      this.onDraftInput(area.value);
    }
  }

  /** Filas del área de texto: tantas como líneas tenga el JSON (mínimo 10). */
  /** 1, 2, 3… una por cada línea del texto en edición. */
  get draftLineNumbers(): number[] {
    const count = this.draft.split('\n').length;
    if (this.lineNumbersCache.length !== count) {
      this.lineNumbersCache = Array.from({ length: count }, (_, i) => i + 1);
    }
    return this.lineNumbersCache;
  }
  private lineNumbersCache: number[] = [];

  /** Línea del error (sintaxis o clave repetida), para marcarla en rojo. */
  get draftErrorLine(): number | null {
    return this.draftIssue?.line ?? null;
  }

  get draftRows(): number {
    return Math.max(10, this.draft.split("\n").length + 1);
  }

  isExpanded(node: JvNode): boolean {
    return this.overrides.get(node.pointer) ?? node.depth < this.defaultDepth;
  }

  toggle(node: JvNode): void {
    this.overrides.set(node.pointer, !this.isExpanded(node));
  }

  expandAll(): void {
    this.forEachContainer((node) => this.overrides.set(node.pointer, true));
  }

  collapseAll(): void {
    this.forEachContainer((node) =>
      this.overrides.set(node.pointer, node.depth === 0),
    );
  }

  isSelected(node: JvNode): boolean {
    return node.kind !== "primitive" && node.pointer === this.selectedKey;
  }

  hasError(node: JvNode): boolean {
    return this.errorPointers.has(node.pointer);
  }

  open(node: JvNode): string {
    return node.kind === "array" ? "[" : "{";
  }

  close(node: JvNode): string {
    return node.kind === "array" ? "]" : "}";
  }

  summary(node: JvNode): string {
    return node.kind === "array"
      ? jvPlural(this.t.items, node.count)
      : jvPlural(this.t.properties, node.count);
  }

  trackNode(_: number, node: JvNode): string {
    return node.pointer;
  }

  private revealPath(key: string): void {
    let current = key;
    while (current !== JV_ROOT_KEY) {
      current = current.slice(0, current.lastIndexOf("/")) || JV_ROOT_KEY;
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
      if (!node || node.kind === "primitive") return;
      fn(node);
      node.children.forEach(visitContainersRecursively);
    };
    visitContainersRecursively(this.root);
  }

  private setEditing(editing: boolean): void {
    this.editing = editing;
    this.editingChange.emit(editing);
  }

  /** Primero la sintaxis; si es JSON válido, que no tenga claves repetidas. */
  private checkDraft(text: string): JvTextError | null {
    return jsonSyntaxIssue(text, this.t) ?? duplicateKeysIssue(text, this.t);
  }
}
