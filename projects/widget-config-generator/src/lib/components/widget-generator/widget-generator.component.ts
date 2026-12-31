import {
  Component,
  ContentChild,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  Output,
  SimpleChanges,
  TemplateRef,
  ViewChild,
  ViewEncapsulation
} from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Subscription, debounceTime, filter, map } from 'rxjs';
import { pathToKey, removeKeys, ROOT_KEY } from '../../core/json-path';
import { conditionalRequiredKeys, createDefault, forbiddenKeys, virtualKeys } from '../../core/schema-utils';
import { buildTree, indexTree, nearestNodeKey, nodeKeysForErrors } from '../../core/tree-builder';
import { FhirPathEvaluateRequest, ValidationIssue } from '../../models/field.model';
import { JsonSchema } from '../../models/schema.model';
import { AddRequest, ConfigTreeNode } from '../../models/tree.model';
import { SchemaValidationService } from '../../services/schema-validation.service';
import { WidgetLayout, WidgetPreviewContext } from '../../models/preview.model';
import { WidgetConfigStore } from '../../utils/widget-config.store';

/** Clave de localStorage con la URL de la vista previa escrita en la barra superior. */
const PREVIEW_URL_KEY = 'wg.previewUrl';

/**
 * Generador completo: barra superior, árbol (izquierda), JSON (centro) y edición (derecha).
 * La barra admite contenido de la aplicación al principio (wgToolbarStart) y al final (wgToolbarEnd).
 * Todo se deriva del esquema JSON que recibe por @Input.
 */
@Component({
  selector: 'wg-widget-generator',
  templateUrl: './widget-generator.component.html',
  styleUrls: ['./widget-generator.component.scss'],
  encapsulation: ViewEncapsulation.None,
  providers: [WidgetConfigStore]
})
export class WidgetGeneratorComponent implements OnChanges, OnInit, OnDestroy {
  @Input() schema!: JsonSchema;
  /** JSON de partida (p. ej. una configuración existente). Si no se pasa, se crea con los valores por defecto. */
  @Input() initialConfig?: unknown;
  /** Título de la barra superior. Vacío = no se muestra. */
  @Input() title = 'Generador de widgets';
  /** Muestra el botón Nueva. Con false, la aplicación lo ofrece por su cuenta (p. ej. en un menú) llamando a newConfig(). */
  @Input() showNew = true;
  /**
   * Clave de localStorage donde se guarda la configuración en cada cambio.
   * Al abrir el generador se recupera de ahí (salvo que se pase initialConfig).
   * Sin clave no se guarda nada.
   */
  @Input() storageKey?: string;
  /** Muestra el botón Aplicar (y Ctrl+S, desde Electron). Lo que se aplica llega por (applyConfig). */
  @Input() applyEnabled = false;
  /**
   * URL por defecto de la vista previa: una aplicación que pinta el widget en un iframe
   * (p. ej. http://localhost:4200). Lo que se escriba en la barra superior se guarda y tiene prioridad.
   * Vacía = se usa la plantilla #widgetPreview.
   */
  @Input() previewUrl?: string;

  @Output() readonly configChange = new EventEmitter<unknown>();
  @Output() readonly issuesChange = new EventEmitter<ValidationIssue[]>();
  /**
   * Se emite al pulsar el botón de un campo FHIRPath. Si nadie se suscribe,
   * el botón aparece desactivado. Para guardar una expresión: request.apply(nueva).
   */
  @Output() readonly fhirPathEvaluate = new EventEmitter<FhirPathEvaluateRequest>();
  /** Se emite al pulsar Aplicar: la aplicación guarda la configuración y recarga la vista previa. */
  @Output() readonly applyConfig = new EventEmitter<unknown>();

  /**
   * Plantilla de la vista previa del widget (panel central, arriba). La aporta la
   * aplicación, así la librería no depende del componente que dibuja el widget:
   *
   *   <wg-widget-generator [schema]="schema">
   *     <ng-template #widgetPreview let-config let-valid="valid">
   *       <mi-integrador [config]="config"></mi-integrador>
   *     </ng-template>
   *   </wg-widget-generator>
   */
  @ContentChild('widgetPreview', { read: TemplateRef })
  previewTemplate?: TemplateRef<WidgetPreviewContext>;

  /** Versión segura de previewUrl para el iframe (se calcula al cambiar la URL, no en cada ciclo). */
  previewSafeUrl?: SafeResourceUrl;
  /** Texto del campo de la barra superior. Vacío = plantilla #widgetPreview. */
  previewUrlValue = '';
  @ViewChild('previewFrame') previewFrame?: ElementRef<HTMLIFrameElement>;

  /** Paneles contraídos. Se recuerdan en localStorage ("<storageKey>.layout"). */
  layout: WidgetLayout = { tree: false, editor: false, json: false };

  /** Datos que recibe la plantilla de vista previa; se renuevan con cada cambio. */
  previewContext: WidgetPreviewContext = { $implicit: undefined, config: undefined, valid: true, issues: [] };
  /** Árbol de la izquierda. */
  tree: ConfigTreeNode[] = [];
  /** Nodo seleccionado, el que se edita a la derecha. */
  selectedNode: ConfigTreeNode | null = null;
  /** Errores de validación del JSON. */
  issues: ValidationIssue[] = [];
  /** JSON de salida (sin las propiedades prohibidas por reglas if/then): visor, copiar, guardar. */
  config: unknown;
  /** Punteros con error ("#/config/columns/0"), para marcarlos en el visor. */
  errorPointers = new Set<string>();
  copied = false;
  /** Hora del último guardado en localStorage (null si no se ha guardado). */
  savedAt: Date | null = null;
  /** Si al abrir se recuperó una configuración guardada. */
  restored = false;

  /** Nodos del árbol por clave ("#/config/columns/0"). */
  private index = new Map<string, ConfigTreeNode>();
  private selectedKey: string | null = ROOT_KEY;
  private readonly expandedKeys = new Set<string>([ROOT_KEY]);
  private firstBuild = true;
  private sub?: Subscription;
  private saveSub?: Subscription;

  constructor(
    readonly store: WidgetConfigStore,
    private readonly validation: SchemaValidationService,
    private readonly sanitizer: DomSanitizer
  ) {}

  /** El botón FHIRPath del formulario solo se activa si alguien escucha (fhirPathEvaluate). */
  get fhirPathEvaluatorEnabled(): boolean {
    return this.fhirPathEvaluate.observed;
  }

  get json(): string {
    return JSON.stringify(this.config, null, 2);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if ((changes['schema'] || changes['initialConfig']) && this.schema) {
      const saved = this.initialConfig === undefined ? this.loadSaved() : undefined;
      this.restored = saved !== undefined;
      this.store.init(this.schema, this.initialConfig ?? saved);
    }
  }

  ngOnInit(): void {
    this.layout = this.loadLayout();
    this.previewUrlValue = this.loadPreviewUrl() ?? this.previewUrl ?? '';
    this.applyPreviewUrl(this.previewUrlValue);

    this.sub = this.store.config$
      .pipe(filter(config => config !== undefined))
      .subscribe(config => this.rebuild(config));

    // Guardado en localStorage, agrupando los cambios seguidos (p. ej. al escribir).
    this.saveSub = this.store.config$
      .pipe(
        filter(config => config !== undefined),
        debounceTime(300),
        map(config => this.toOutput(config))
      )
      .subscribe(config => this.persist(config));
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.saveSub?.unsubscribe();
  }

  /** Aplicar solo tiene sentido con la vista previa en iframe; con la plantilla, el widget ya se actualiza solo. */
  get canApply(): boolean {
    return this.applyEnabled && !!this.previewSafeUrl;
  }

  /** Aplicar la configuración actual (botón Aplicar o Ctrl+S desde Electron). */
  apply(): void {
    this.applyConfig.emit(this.toOutput(this.config));
  }

  @HostListener('window:wg-apply')
  onApplyEvent(): void {
    if (this.canApply) {
      this.apply();
    }
  }

  /** Abrir una configuración ya hecha (Electron: Archivo > Abrir configuración). Se muestra en el visor. */
  @HostListener('window:wg-open-config', ['$event'])
  onOpenConfigEvent(event: Event): void {
    if (!this.schema) {
      return;
    }
    const text = (event as CustomEvent<string>).detail;
    try {
      this.store.init(this.schema, JSON.parse(text));
    } catch {
      // El texto ya se validó al abrirlo; si algo falla, se deja la configuración actual.
    }
  }

  /** Lo escrito en el campo de la barra superior: se guarda y se aplica al iframe. Vacío = plantilla. */
  onPreviewUrlChange(value: string): void {
    this.previewUrlValue = value.trim();
    try {
      if (this.previewUrlValue) {
        localStorage.setItem(PREVIEW_URL_KEY, this.previewUrlValue);
      } else {
        localStorage.setItem(PREVIEW_URL_KEY, '');
      }
    } catch {
      // Sin localStorage la URL sirve solo para esta sesión.
    }
    this.applyPreviewUrl(this.previewUrlValue);
  }

  private applyPreviewUrl(url: string): void {
    // Sin esquema (p. ej. «localhost:4200») el iframe lo tomaría como ruta relativa y quedaría en blanco.
    const full = url && !/^https?:\/\//i.test(url) ? `http://${url}` : url;
    this.previewSafeUrl = full ? this.sanitizer.bypassSecurityTrustResourceUrl(full) : undefined;
  }

  private loadPreviewUrl(): string | undefined {
    try {
      return localStorage.getItem(PREVIEW_URL_KEY) ?? undefined;
    } catch {
      return undefined;
    }
  }

  /** Recarga el iframe de la vista previa (p. ej. tras reescribir el JSON desde Electron). */
  reloadPreview(): void {
    const frame = this.previewFrame?.nativeElement;
    if (frame) {
      frame.src = frame.src; // asignar el mismo src vuelve a cargar la página
    }
  }

  /** Contrae o despliega un panel: árbol (izquierda), edición (derecha) o JSON (centro, abajo). */
  togglePanel(panel: keyof WidgetLayout): void {
    this.layout = { ...this.layout, [panel]: !this.layout[panel] };
    this.saveLayout();
  }

  /** true si solo se ve la vista previa del widget (los otros tres paneles contraídos). */
  get widgetFocused(): boolean {
    return this.layout.tree && this.layout.editor && this.layout.json;
  }

  /** Contrae los demás paneles para ver el widget a todo el ancho, o los vuelve a abrir. */
  toggleWidgetFocus(): void {
    const collapse = !this.widgetFocused;
    this.layout = { tree: collapse, editor: collapse, json: collapse };
    this.saveLayout();
  }

  /** Empieza una configuración nueva con los valores por defecto y borra la guardada. */
  newConfig(): void {
    if (!window.confirm('¿Empezar una configuración nueva? Se perderá la actual.')) {
      return;
    }
    this.removeSaved();
    this.restored = false;
    this.selectedKey = ROOT_KEY;
    this.store.init(this.schema);
  }

  onSelect(node: ConfigTreeNode): void {
    this.selectedKey = node.key;
    this.selectedNode = node;
    // Al navegar desde el panel derecho, se despliega el camino en el árbol.
    let key = node.key;
    while (key !== ROOT_KEY) {
      key = key.slice(0, key.lastIndexOf('/')) || ROOT_KEY;
      this.expandedKeys.add(key);
    }
    this.applyExpansion();
  }

  /**
   * JSON editado a mano en el visor central: sustituye la configuración entera.
   * El árbol, el formulario y la validación se actualizan solos; si no cumple
   * el esquema, los errores aparecen como siempre.
   */
  onJsonEdit(value: unknown): void {
    this.store.init(this.store.schema, value);
  }

  /** Selección desde el visor JSON o la lista de errores: va al nodo del árbol más cercano. */
  onSelectKey(key: string): void {
    const node = this.index.get(nearestNodeKey(key, new Set(this.index.keys())));
    if (node) {
      this.onSelect(node);
    }
  }

  onExpandedChange(event: { key: string; expanded: boolean }): void {
    if (event.expanded) {
      this.expandedKeys.add(event.key);
    } else {
      this.expandedKeys.delete(event.key);
    }
  }

  onAdd({ node, option }: AddRequest): void {
    const path = node.data.path;
    const item = createDefault(this.store.schema, option.schema);
    const current = this.store.get(path);
    const index = Array.isArray(current) ? current.length : 0;
    this.expandedKeys.add(node.key);
    this.selectedKey = pathToKey([...path, index]);
    this.store.addItem(path, item);
  }

  onRemove(node: ConfigTreeNode): void {
    const parentPath = node.data.path.slice(0, -1);
    this.selectedKey = pathToKey(parentPath);
    this.store.remove(node.data.path);
  }

  copyJson(): void {
    navigator.clipboard?.writeText(this.json).then(() => {
      this.copied = true;
      setTimeout(() => (this.copied = false), 1500);
    });
  }

  downloadJson(): void {
    const blob = new Blob([this.json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'widget-config.json';
    link.click();
    URL.revokeObjectURL(url);
  }

  private loadSaved(): unknown {
    if (!this.storageKey) {
      return undefined;
    }
    try {
      const raw = localStorage.getItem(this.storageKey);
      return raw ? JSON.parse(raw) : undefined;
    } catch {
      // JSON corrupto o localStorage no disponible: se empieza de cero.
      return undefined;
    }
  }

  private loadLayout(): WidgetLayout {
    const fallback: WidgetLayout = { tree: false, editor: false, json: false };
    if (!this.storageKey) {
      return fallback;
    }
    try {
      const raw = localStorage.getItem(`${this.storageKey}.layout`);
      return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
    } catch {
      return fallback;
    }
  }

  private saveLayout(): void {
    if (!this.storageKey) {
      return;
    }
    try {
      localStorage.setItem(`${this.storageKey}.layout`, JSON.stringify(this.layout));
    } catch {
      /* sin localStorage: solo dura mientras la página esté abierta */
    }
  }

  private persist(config: unknown): void {
    if (!this.storageKey) {
      return;
    }
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(config));
      this.savedAt = new Date();
    } catch {
      // Sin espacio o navegación privada: se sigue trabajando sin guardar.
      this.savedAt = null;
    }
  }

  private removeSaved(): void {
    if (!this.storageKey) {
      return;
    }
    try {
      localStorage.removeItem(this.storageKey);
    } catch {
      /* nada que hacer */
    }
  }

  /**
   * JSON de salida: el modelo sin las propiedades que prohíben las reglas if/then
   * ni las "solo de pantalla" (x-ui.virtual).
   */
  private toOutput(config: unknown): unknown {
    const visible = removeKeys(config, forbiddenKeys(this.store.schema, config));
    return removeKeys(visible, virtualKeys(this.store.schema, visible));
  }

  private rebuild(config: unknown): void {
    // Reglas condicionales del esquema (p. ej. vital-signs no admite columns):
    // lo prohibido se oculta del árbol y del formulario y no sale en el JSON.
    const hidden = forbiddenKeys(this.store.schema, config, this.store.choices);
    this.store.hidden = hidden;
    this.store.requiredByRule = conditionalRequiredKeys(this.store.schema, config, this.store.choices);
    // Ajv valida con las propiedades virtuales: las reglas if/then pueden depender de ellas.
    const validated = removeKeys(config, hidden);
    const output = removeKeys(validated, virtualKeys(this.store.schema, validated));

    const tree = buildTree(this.store.schema, config, hidden, this.store.choices);
    const index = indexTree(tree);

    if (this.firstBuild) {
      tree[0]?.children.forEach(child => this.expandedKeys.add(child.key));
      this.firstBuild = false;
    }

    this.issues = this.validation.validate(this.store.schema, validated);
    this.errorPointers = new Set(this.issues.map(issue => ROOT_KEY + issue.instancePath));
    const errorKeys = nodeKeysForErrors(
      this.issues.map(issue => issue.instancePath),
      new Set(index.keys())
    );
    index.forEach((node, key) => {
      if (errorKeys.has(key)) {
        node.styleClass = 'wg-node--error';
      }
    });

    this.tree = tree;
    this.index = index;
    this.config = output;
    this.previewContext = { $implicit: output, config: output, valid: this.issues.length === 0, issues: this.issues };
    this.applyExpansion(index);
    // Si el nodo seleccionado acaba de ocultarse, se pasa al más cercano.
    this.selectedNode = this.selectedKey
      ? index.get(this.selectedKey) ?? index.get(nearestNodeKey(this.selectedKey, new Set(index.keys()))) ?? null
      : null;

    this.configChange.emit(output);
    this.issuesChange.emit(this.issues);
  }

  private applyExpansion(index = this.index): void {
    index.forEach((node, key) => (node.expanded = this.expandedKeys.has(key)));
  }
}
