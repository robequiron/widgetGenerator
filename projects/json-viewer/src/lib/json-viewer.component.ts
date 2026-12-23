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
import { JV_I18N, JV_TEXTS, jvFormat, jvPlural } from "./json-viewer.i18n";
import { JvCopyEvent } from "./models/copy.model";
import { JvLineAction, JvLineActionEvent } from "./models/line-action.model";
import { JvRegion } from "./models/region.model";
import { JvTextError } from "./models/json-check.model";
import { JvNode } from "./models/node.model";
import { JvHighlightSegment, JvMatch } from "./models/search.model";
import { JvTexts } from "./models/texts.model";
import {
  buildNode,
  duplicateKeysIssue,
  JV_ROOT_KEY,
  highlightJson,
  jsonSyntaxIssue,
  readablePath,
  splitMatches,
  valueAtPointer,
} from "./json-viewer.utils";

/** Máximo de acciones propias por línea; las demás se ignoran con un aviso en la consola. */
export const JV_MAX_LINE_ACTIONS = 4;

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
  /** Muestra el buscador encima del JSON. */
  @Input() searchable = true;
  /** Muestra en cada línea, al pasar el ratón, los botones de copiar (los dos a la vez). */
  @Input() copyable = true;
  /** Botón "Copiar valor" (solo si copyable está activo). */
  @Input() copyValue = true;
  /** Botón "Copiar ruta" (solo si copyable está activo). */
  @Input() copyPath = true;
  /**
   * Acciones propias en cada línea, al pasar el ratón, después de los botones de copiar.
   * Como máximo JV_MAX_LINE_ACTIONS (4); al pulsar una se emite `lineAction`.
   */
  @Input() actions: JvLineAction[] = [];
  // ---- Edición (opcional) ----
  /** Permite pasar a modo edición (por defecto el visor es de solo lectura). */
  /**
   * Tramos que se señalan con fondo gris y una etiqueta en su primera línea (p. ej. lo que viene de otro
   * fichero). Al pulsar la etiqueta se emite `regionSelect`. Se pueden anidar: el fondo se oscurece.
   */
  @Input() regions: JvRegion[] = [];
  @Input() editable = false;
  /** Texto del botón Aplicar (por defecto, el del idioma). */
  @Input() applyText?: string;
  /** Texto del botón Cancelar (por defecto, el del idioma). */
  @Input() cancelText?: string;

  /** JSON editado y válido, al pulsar Aplicar. Quien lo use decide qué hacer con él. */
  @Output() readonly valueEdit = new EventEmitter<unknown>();
  /** Se emite al entrar (true) o salir (false) del modo edición. */
  @Output() readonly editingChange = new EventEmitter<boolean>();
  /** Al pulsar una clave del JSON, se pide seleccionar ese nodo. */
  @Output() readonly keySelect = new EventEmitter<string>();
  /** Tras copiar un valor o una ruta al portapapeles. */
  @Output() readonly copied = new EventEmitter<JvCopyEvent>();
  /** Al pulsar una acción propia de [actions], con la acción, la ruta, la clave y el valor del nodo. */
  @Output() readonly lineAction = new EventEmitter<JvLineActionEvent>();
  /** Se ha pulsado la etiqueta de un tramo de [regions]. */
  @Output() readonly regionSelect = new EventEmitter<JvRegion>();

  /** Textos en uso: los del idioma, con los cambios de [texts] encima. */
  t: JvTexts;
  /** Árbol de bloques que se pinta. */
  root: JvNode | null = null;
  /** Si está en modo edición. */
  editing = false;
  /** Texto que se está editando. */
  draft = "";
  /** Texto buscado. */
  query = "";
  /** Nodos que coinciden, en el orden del JSON. */
  matches: JvMatch[] = [];
  /** Posición del resultado actual en `matches` (-1 si no hay). */
  current = -1;
  /** Nodo y tipo recién copiados, para el aviso "Copiado". */
  copiedKey: string | null = null;
  /** [actions] recortadas al máximo permitido. */
  limitedActions: JvLineAction[] = [];
  /** [regions] por puntero, para buscarlos al pintar cada línea. */
  regionByPointer = new Map<string, JvRegion>();
  /** Trozos coloreados del texto en edición, pintados detrás del área de texto. */
  draftSegments: JvHighlightSegment[] = [];
  /** Coincidencias de la búsqueda en el texto en edición. */
  editMatchCount = 0;

  /** Bloques que el usuario ha abierto o cerrado a mano. */
  private readonly overrides = new Map<string, boolean>();
  /** Coincidencias de la búsqueda por puntero. */
  private readonly matchByPointer = new Map<string, JvMatch>();
  /** Bloques que se abren para enseñar los resultados (sin tocar lo que plegó el usuario). */
  private readonly revealed = new Set<string>();
  /** Error del texto (sintaxis o clave repetida), o null si es válido. */
  private draftIssue: JvTextError | null = null;
  /** Números de línea del texto en edición (se reutiliza mientras no cambie el número de líneas). */
  private lineNumbersCache: number[] = [];
  /** Hay que desplazarse al bloque seleccionado tras pintar. */
  private scrollPending = false;
  /** Puntero del resultado de búsqueda al que desplazarse tras pintar. */
  private scrollTo: string | null = null;
  /** Hay que desplazarse a la coincidencia actual del texto en edición tras pintar. */
  private scrollToEditMatch = false;
  private copiedTimer?: ReturnType<typeof setTimeout>;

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
    if (changes["actions"]) {
      const actions = this.actions ?? [];
      if (actions.length > JV_MAX_LINE_ACTIONS) {
        console.warn(
          `[json-viewer] Se han configurado ${actions.length} acciones y el máximo es ${JV_MAX_LINE_ACTIONS}. ` +
            `Solo se muestran las ${JV_MAX_LINE_ACTIONS} primeras.`,
          actions,
        );
      }
      this.limitedActions = actions.slice(0, JV_MAX_LINE_ACTIONS);
    }
    if (changes["regions"]) {
      this.regionByPointer = new Map((this.regions ?? []).map((region) => [region.pointer, region]));
    }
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
      // Los resultados se recalculan con el JSON nuevo
      if (this.query) this.runSearch(false);
    }
    if (changes["selectedKey"] && this.selectedKey) {
      this.revealPath(this.selectedKey);
      this.scrollPending = true;
    }
  }

  ngAfterViewChecked(): void {
    if (this.scrollToEditMatch) {
      this.scrollToEditMatch = false;
      this.revealEditMatch();
    }
    let pointer: string | null = null;
    if (this.scrollTo) {
      pointer = this.scrollTo;
      this.scrollTo = null;
    } else if (this.scrollPending && this.selectedKey) {
      pointer = this.selectedKey;
      this.scrollPending = false;
    }
    if (!pointer) return;
    const selector = `[data-pointer="${CSS.escape(pointer)}"]`;
    this.host.nativeElement
      .querySelector(selector)
      ?.scrollIntoView({ block: "nearest" });
  }

  // ---- Búsqueda ----

  /** Busca un texto en las claves y en los valores (sin distinguir mayúsculas). */
  search(query: string): void {
    this.query = query;
    if (this.editing) {
      this.current = 0;
      this.refreshHighlight();
      this.scrollToEditMatch = this.current >= 0;
    } else {
      this.runSearch(true);
    }
  }

  /** Número de coincidencias: en el árbol (lectura) o en el texto (edición). */
  get matchCount(): number {
    return this.editing ? this.editMatchCount : this.matches.length;
  }

  /** Pasa al resultado siguiente (o al anterior con -1), dando la vuelta al final. */
  goToMatch(step: 1 | -1): void {
    const count = this.matchCount;
    if (!count) return;
    this.current = (this.current + step + count) % count;
    if (this.editing) {
      this.refreshHighlight();
      this.scrollToEditMatch = true;
    } else {
      this.scrollTo = this.matches[this.current].node.pointer;
    }
  }

  /** Enter: siguiente; Mayús + Enter: anterior; Esc: borra la búsqueda. */
  onSearchKeydown(event: KeyboardEvent): void {
    if (event.key === "Enter") {
      event.preventDefault();
      this.goToMatch(event.shiftKey ? -1 : 1);
    } else if (event.key === "Escape") {
      event.preventDefault();
      this.search("");
    }
  }

  matchOf(node: JvNode): JvMatch | undefined {
    return this.matchByPointer.get(node.pointer);
  }

  isCurrentMatch(node: JvNode): boolean {
    return this.current >= 0 && this.matches[this.current]?.node === node;
  }

  /** "2 de 5", "Sin coincidencias" o nada si no se busca. */
  get matchStatus(): string {
    if (!this.query) return "";
    if (!this.matchCount) return this.t.noMatches;
    return jvFormat(this.t.matchCount, { current: this.current + 1, count: this.matchCount });
  }

  trackPart(index: number): number {
    return index;
  }

  private runSearch(jumpToFirst: boolean): void {
    this.matches = [];
    this.matchByPointer.clear();
    this.revealed.clear();
    const query = this.query.trim();
    if (query && this.root) {
      const visit = (node: JvNode): void => {
        const keyParts =
          node.name !== null && node.name.toLowerCase().includes(query.toLowerCase())
            ? splitMatches(node.name, query)
            : null;
        const valueParts =
          node.kind === "primitive" && node.display.toLowerCase().includes(query.toLowerCase())
            ? splitMatches(node.display, query)
            : null;
        if (keyParts || valueParts) {
          const match: JvMatch = { node, keyParts, valueParts };
          this.matches.push(match);
          this.matchByPointer.set(node.pointer, match);
          this.revealAncestors(node.pointer);
        }
        node.children.forEach(visit);
      };
      visit(this.root);
    }
    const previous = this.current;
    this.current = this.matches.length
      ? jumpToFirst ? 0 : Math.min(Math.max(previous, 0), this.matches.length - 1)
      : -1;
    if (jumpToFirst && this.current >= 0) {
      this.scrollTo = this.matches[0].node.pointer;
    }
  }

  /** Vuelve a colorear el texto en edición y a contar sus coincidencias. */
  private refreshHighlight(): void {
    let result = highlightJson(this.draft, this.query, this.current);
    const lastIndex = result.matchCount - 1;
    if (this.current > lastIndex) {
      this.current = lastIndex;
      result = highlightJson(this.draft, this.query, this.current);
    }
    if (this.current < 0 && result.matchCount) {
      this.current = 0;
      result = highlightJson(this.draft, this.query, this.current);
    }
    this.draftSegments = result.segments;
    this.editMatchCount = result.matchCount;
  }

  /** Desplaza hasta la coincidencia actual del texto en edición. */
  private revealEditMatch(): void {
    const host = this.host.nativeElement;
    const mark = host.querySelector<HTMLElement>(".jv-edit__highlight .jv__mark--current");
    const highlight = host.querySelector<HTMLElement>(".jv-edit__highlight");
    const area = host.querySelector<HTMLTextAreaElement>(".jv-edit__area");
    if (!mark || !highlight || !area) return;
    // Horizontal: dentro del área de texto; vertical: en el contenedor con scroll de la página
    const markLeft = mark.offsetLeft;
    if (markLeft < area.scrollLeft || markLeft + mark.offsetWidth > area.scrollLeft + area.clientWidth) {
      area.scrollLeft = Math.max(0, markLeft - area.clientWidth / 3);
    }
    this.syncHighlightScroll(area, highlight);
    mark.scrollIntoView({ block: "nearest", inline: "nearest" });
    this.syncHighlightScroll(area, highlight);
  }

  private revealAncestors(pointer: string): void {
    let current = pointer;
    while (current !== JV_ROOT_KEY) {
      current = current.slice(0, current.lastIndexOf("/")) || JV_ROOT_KEY;
      this.revealed.add(current);
    }
  }

  // ---- Tramos ([regions]) ----

  /** Tramo de [regions] que empieza en ese nodo, o undefined. */
  regionOf(node: JvNode): JvRegion | undefined {
    return this.regionByPointer.get(node.pointer);
  }

  /** Pulsación de la etiqueta de un tramo. */
  selectRegion(region: JvRegion, event: MouseEvent): void {
    event.stopPropagation();
    this.regionSelect.emit(region);
  }

  // ---- Acciones propias ----

  /** Acciones de [actions] que se muestran en esa línea (respeta el máximo, `kinds`, `keys` y `showOnRoot`). */
  actionsFor(node: JvNode): JvLineAction[] {
    return this.limitedActions.filter(
      (action) =>
        (action.showOnRoot || node.depth > 0) &&
        (!action.kinds || action.kinds.includes(node.kind)) &&
        (!action.keys || (node.name !== null && action.keys.includes(node.name))),
    );
  }

  /** Pulsación de una acción propia: emite `lineAction` con los datos del nodo. */
  runLineAction(action: JvLineAction, node: JvNode, event: MouseEvent): void {
    event.stopPropagation();
    this.lineAction.emit({
      action,
      pointer: node.pointer,
      path: readablePath(this.value, node.pointer),
      key: node.name,
      value: valueAtPointer(this.value, node.pointer),
    });
  }

  trackAction(_index: number, action: JvLineAction): string {
    return action.name;
  }

  // ---- Copiar ----

  /** Copia el valor del nodo: un texto tal cual; lo demás, como JSON formateado. */
  copyNodeValue(node: JvNode): void {
    const value = valueAtPointer(this.value, node.pointer);
    const text = typeof value === "string" ? value : JSON.stringify(value, null, 2);
    this.copy(node, "value", text);
  }

  /** Copia la ruta del nodo: config.columns[0].name */
  copyNodePath(node: JvNode): void {
    this.copy(node, "path", readablePath(this.value, node.pointer));
  }

  isCopied(node: JvNode, kind: "value" | "path"): boolean {
    return this.copiedKey === `${kind}:${node.pointer}`;
  }

  private copy(node: JvNode, kind: "value" | "path", text: string): void {
    const done = (): void => {
      this.copiedKey = `${kind}:${node.pointer}`;
      clearTimeout(this.copiedTimer);
      this.copiedTimer = setTimeout(() => (this.copiedKey = null), 1500);
      this.copied.emit({ pointer: node.pointer, kind, text });
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(done, () => this.copyFallback(text) && done());
    } else if (this.copyFallback(text)) {
      done();
    }
  }

  /** Copia sin la API del portapapeles (http sin https, navegadores antiguos). */
  private copyFallback(text: string): boolean {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      area.remove();
    }
  }

  /** Pasa a modo edición con el JSON actual formateado. */
  edit(): void {
    if (!this.editable || this.editing) return;
    this.draft = JSON.stringify(this.value ?? null, null, 2);
    this.draftIssue = null;
    this.setEditing(true);
    this.current = 0;
    this.refreshHighlight();
  }

  /** Sale del modo edición sin aplicar los cambios. */
  cancelEdit(): void {
    this.draftIssue = null;
    this.setEditing(false);
    if (this.query) this.runSearch(false);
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
    this.refreshHighlight();
  }

  /** El texto coloreado se mueve con el área de texto al desplazarla. */
  syncHighlightScroll(area: HTMLTextAreaElement, highlight: HTMLElement): void {
    highlight.scrollTop = area.scrollTop;
    highlight.scrollLeft = area.scrollLeft;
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

  /** Línea del error (sintaxis o clave repetida), para marcarla en rojo. */
  get draftErrorLine(): number | null {
    return this.draftIssue?.line ?? null;
  }

  get draftRows(): number {
    return Math.max(10, this.draft.split("\n").length + 1);
  }

  isExpanded(node: JvNode): boolean {
    // Mientras se busca, los bloques con resultados dentro se ven abiertos
    if (this.revealed.has(node.pointer)) return true;
    return this.overrides.get(node.pointer) ?? node.depth < this.defaultDepth;
  }

  toggle(node: JvNode): void {
    const open = this.isExpanded(node);
    this.revealed.delete(node.pointer);
    this.overrides.set(node.pointer, !open);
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
