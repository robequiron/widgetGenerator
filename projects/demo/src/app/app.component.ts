import { HttpClient } from "@angular/common/http";
import { Component, HostListener, ViewChild } from "@angular/core";
import desktopPackage from "../../../../electron/package.json";
import { DemoMenu, DemoMenuItem } from "./models/demo-menu.model";
import "./models/desktop-bridge.model";
import { applyTheme, loadDarkMode, saveDarkMode } from "./theme.utils";
import {
  FhirPathEvaluateRequest,
  JsonSchema,
  SchemaLoaderService,
  ValidationIssue,
  WidgetGeneratorComponent,
} from "@robequiron/widget-config-generator";

/**
 * El esquema se lee en tiempo de ejecución desde assets/schemas/: widget.schema.json
 * y los ficheros a los que referencia. Al editar cualquiera y guardar, ng serve recarga
 * el navegador con el esquema nuevo (sin recompilar).
 */
const SCHEMA_URL = "assets/schemas/widget.schema.json";
/** La configuración se recuerda en este navegador con esta clave. */
const CONFIG_STORAGE_KEY = "widget-generator.config";
/**
 * Carpeta desde la que la aplicación de escritorio sirve el esquema elegido con Archivo > Cargar.
 * Lo indica en la dirección: ?schema=cargado/mi.schema.json (ver electron/main.js).
 */
const LOADED_SCHEMA_FOLDER = "cargado/";

/** Autor que sale en Ayuda > Acerca de. */
const AUTHOR = "Roberto Guerra";

/** Recurso de ejemplo para el evaluador FHIRPath. */
const SAMPLE_RESOURCE_URL = "assets/fhir/patient-example.json";
/** El último recurso usado en el evaluador se recuerda en este navegador. */
const RESOURCE_STORAGE_KEY = "widget-generator.fhirpath-resource";
/** Las variables de entorno del evaluador también se recuerdan en este navegador. */
const ENVIRONMENT_STORAGE_KEY = "widget-generator.fhirpath-environment";

@Component({
  selector: "app-root",
  template: `
    <wg-widget-generator
      *ngIf="schema; else loadingTpl"
      [schema]="schema"
      [storageKey]="configStorageKey"
      (configChange)="onConfigChange($event)"
      (issuesChange)="issues = $event"
      (fhirPathEvaluate)="openEvaluator($event)"
      [applyEnabled]="isDesktop"
      [previewUrl]="desktopPreviewUrl"
      (applyConfig)="saveConfig($event)"
      title=""
      [showNew]="false"
    >
      <!-- La barra de menús y la del generador son la misma -->
      <ng-container ngProjectAs="[wgToolbarStart]">
        <ng-container *ngTemplateOutlet="menubarTpl"></ng-container>
      </ng-container>
      <ng-container ngProjectAs="[wgToolbarEnd]">
        <ng-container *ngTemplateOutlet="filesTpl"></ng-container>
      </ng-container>

      <!--
        Vista previa del widget (panel central, arriba). Cuando esté disponible el
        integrador, descomenta esta plantilla y añade su módulo a AppModule:

        <ng-template #widgetPreview let-config let-valid="valid">
          <app-integrador [config]="config"></app-integrador>
        </ng-template>

        <ng-container *ngFor="let c of [config]">
          <app-integrador [config]="c"></app-integrador>    
        </ng-container>

        let-config → configuración actual; se actualiza con cada cambio del formulario.
        let-valid  → false si la configuración tiene errores (p. ej. para no pintarla).
      -->
    </wg-widget-generator>

    <!-- Evaluador FHIRPath: se abre con el botón ▶ de los campos FHIRPath -->
    <p-dialog
      header="Evaluador FHIRPath"
      [visible]="!!evaluatorRequest"
      (visibleChange)="!$event && closeEvaluator()"
      [modal]="true"
      [dismissableMask]="true"
      [maximizable]="true"
      [style]="{ width: '80vw' }"
      [breakpoints]="{ '960px': '96vw' }"
    >
      <fpe-evaluator
        *ngIf="evaluatorRequest"
        [expression]="evaluatorRequest.expression"
        [resource]="resource"
        [environment]="environment"
        (resourceChange)="saveResource($event)"
        (environmentChange)="saveEnvironment($event)"
        (apply)="useExpression($event)"
        (cancel)="closeEvaluator()"
      ></fpe-evaluator>
    </p-dialog>

    <p-dialog
      header="Ayuda"
      [(visible)]="helpVisible"
      [modal]="true"
      [dismissableMask]="true"
      [draggable]="false"
      [maximizable]="true"
      [style]="{ width: '860px', height: '600px' }"
      [breakpoints]="{ '960px': '96vw' }"
      contentStyleClass="app-help"
    >
      <app-help-manual></app-help-manual>
    </p-dialog>

    <p-dialog
      header="Acerca de"
      [(visible)]="aboutVisible"
      [modal]="true"
      [dismissableMask]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '360px' }"
    >
      <div class="app-about">
        <img src="assets/icon.svg" alt="" width="72" height="72" />
        <h2>{{ appInfo.productName }}</h2>
        <p>{{ appInfo.description }}</p>
        <dl>
          <dt>Versión</dt>
          <dd>{{ appInfo.version }}</dd>
          <dt>Autor</dt>
          <dd>{{ author }}</dd>
        </dl>
      </div>
    </p-dialog>

    <ng-template #menubarTpl>
      <nav class="menubar app-menubar" (click)="$event.stopPropagation()">
        <div class="menubar__menu" *ngFor="let menu of menus; trackBy: trackMenu">
          <button
            type="button"
            class="menubar__title"
            [class.menubar__title--open]="openMenu === menu.label"
            (click)="toggleMenu(menu.label)"
            (mouseenter)="hoverMenu(menu.label)"
          >
            {{ menu.label }}
          </button>
          <div class="menubar__dropdown" *ngIf="openMenu === menu.label">
            <ng-container *ngFor="let item of menu.submenu; trackBy: trackMenuItem">
              <hr *ngIf="item.type === 'separator'; else option" />
              <ng-template #option>
                <button
                  type="button"
                  [attr.role]="item.type === 'checkbox' ? 'menuitemcheckbox' : null"
                  [attr.aria-checked]="item.type === 'checkbox' ? !!item.checked : null"
                  (click)="runMenuItem(item)"
                >
                  {{ item.label }}<i class="pi pi-check menubar__check" *ngIf="item.checked"></i>
                </button>
              </ng-template>
            </ng-container>
          </div>
        </div>
      </nav>
    </ng-template>

    <!-- Ficheros abiertos, al final de la barra -->
    <ng-template #filesTpl>
      <ng-container *ngIf="isDesktop">
        <span class="app-file" [title]="schemaFullPath || 'Esquema de la aplicación'">
          Esquema: {{ schemaName }}
        </span>
        <span class="app-file" [title]="configFullPath || 'Sin configuración abierta'">
          Configuración: {{ configName }}
        </span>
      </ng-container>
    </ng-template>

    <ng-template #loadingTpl>
      <!-- También sin esquema, para poder cargar otro si este falla -->
      <div class="app-bar"><ng-container *ngTemplateOutlet="menubarTpl"></ng-container></div>
      <p class="app-message" [class.app-message--error]="error">
        {{ error ?? "Cargando esquema…" }}
      </p>
    </ng-template>
  `,
})
export class AppComponent {
  schema?: JsonSchema;
  error?: string;
  /** true con la aplicación de escritorio: solo entonces se muestra Aplicar. */
  isDesktop = !!window.wgElectron;
  @ViewChild(WidgetGeneratorComponent) generator?: WidgetGeneratorComponent;
  /** Nombre, descripción y versión de la aplicación, para Acerca de. */
  readonly appInfo = desktopPackage;
  readonly author = AUTHOR;
  helpVisible = false;
  aboutVisible = false;
  /** Ver > Modo oscuro. Se recuerda en este navegador. */
  isDark = loadDarkMode();
  /** Menú abierto de la barra (null si ninguno). */
  openMenu: string | null = null;
  /** Nombre del esquema que se está leyendo (solo el fichero). */
  schemaName = "Esquema de la aplicación";
  /** Ruta completa del esquema cargado, para el aviso al pasar el cursor. */
  schemaFullPath = "";
  /** Nombre de la configuración abierta (solo el fichero), o "Ninguna". */
  configName = "Ninguna";
  /** Ruta completa de la configuración abierta. */
  configFullPath = "";
  /** Con la aplicación de escritorio, la vista previa es el proyecto de Angular que corre en localhost:4200. */
  desktopPreviewUrl = window.wgElectron ? 'http://localhost:4200' : '';
  /** Cada esquema cargado recuerda su propia configuración. */
  configStorageKey = CONFIG_STORAGE_KEY;

  config: unknown;
  issues: ValidationIssue[] = [];

  /** Petición del campo FHIRPath que abrió el evaluador (null si está cerrado). */
  evaluatorRequest: FhirPathEvaluateRequest | null = null;
  /** Recurso con el que se abre el evaluador. */
  resource: unknown = null;
  /** Variables de entorno (%nombre) del evaluador FHIRPath. */
  environment: Record<string, unknown> = this.loadSavedEnvironment();
  /** Último recurso escrito en el evaluador (se usa la próxima vez que se abra). */
  private lastResource: unknown = null;

  constructor(
    loader: SchemaLoaderService,
    private readonly http: HttpClient,
  ) {
    this.lastResource = this.loadSavedResource();
    void this.loadSchemaInfo();
    // Carga el esquema principal y todos los ficheros a los que referencia
    // ("columns.schema.json#/..."), y los une en uno solo.
    const loadedUrl = this.findLoadedSchemaUrl();
    if (loadedUrl) {
      this.configStorageKey = `${CONFIG_STORAGE_KEY}:${loadedUrl.slice(LOADED_SCHEMA_FOLDER.length)}`;
    }
    loader
      .load(loadedUrl ?? SCHEMA_URL)
      .then((schema) => (this.schema = schema))
      .catch(
        (err) =>
          (this.error = `Error en el esquema: ${err.message ?? err}. ¿Son JSON válidos?`),
      );
  }

  /** Muestra en la barra qué esquema se está leyendo (solo en la aplicación de escritorio). */
  private async loadSchemaInfo(): Promise<void> {
    const path = await window.wgElectron?.schemaPath();
    if (path) {
      this.schemaFullPath = path;
      this.schemaName = path.split(/[\\/]/).pop() ?? path;
    }
    this.setConfigPath((await window.wgElectron?.configPath()) ?? null);
  }

  /** Muestra en la barra qué configuración está abierta. */
  private setConfigPath(path: string | null): void {
    this.configFullPath = path ?? "";
    this.configName = path ? path.split(/[\\/]/).pop() ?? path : "Ninguna";
  }

  /** Al abrir una configuración con Archivo > Abrir configuración, se actualiza la barra. */
  @HostListener("window:wg-config-path", ["$event"])
  onConfigPathEvent(event: Event): void {
    this.setConfigPath((event as CustomEvent<string | null>).detail);
  }

  onConfigChange(config: unknown): void {
    this.config = config;
  }

  /** Barra de menús dentro de la ventana, como en json-map. En el navegador faltan las opciones de ficheros. */
  get menus(): DemoMenu[] {
    const newConfig: DemoMenuItem = { label: "Nueva configuración", click: () => this.generator?.newConfig() };
    const darkMode: DemoMenuItem = {
      label: "Modo oscuro",
      type: "checkbox",
      checked: this.isDark,
      click: () => this.toggleDarkMode(),
    };
    return [
      {
        label: "Archivo",
        submenu: this.isDesktop
          ? [
              newConfig,
              { label: "Abrir configuración…", click: () => window.wgElectron?.openConfig() },
              { label: "Guardar y recargar", click: () => this.generator?.apply() },
              { type: "separator" },
              { label: "Cargar esquema…", click: () => window.wgElectron?.chooseSchema() },
              { label: "Usar el esquema de la aplicación", click: () => window.wgElectron?.useDefaultSchema() },
            ]
          : [newConfig],
      },
      {
        label: "Ver",
        submenu: [
          darkMode,
          { type: "separator" },
          { label: "Recargar vista previa", click: () => this.generator?.reloadPreview() },
        ],
      },
      {
        label: "Ayuda",
        submenu: [
          { label: "Ayuda general", click: () => (this.helpVisible = true) },
          { type: "separator" },
          { label: "Acerca de", click: () => (this.aboutVisible = true) },
        ],
      },
    ];
  }

  toggleDarkMode(): void {
    this.isDark = !this.isDark;
    applyTheme(this.isDark);
    saveDarkMode(this.isDark);
  }

  trackMenu(_: number, menu: DemoMenu): string {
    return menu.label;
  }

  trackMenuItem(index: number, item: DemoMenuItem): string {
    return `${index}:${item.label ?? item.type}`;
  }

  toggleMenu(label: string): void {
    this.openMenu = this.openMenu === label ? null : label;
  }

  /** Con un menú abierto, pasar el ratón por otro lo abre. */
  hoverMenu(label: string): void {
    if (this.openMenu) {
      this.openMenu = label;
    }
  }

  runMenuItem(item: DemoMenuItem): void {
    this.openMenu = null;
    item.click?.();
  }

  @HostListener("document:click")
  closeMenus(): void {
    this.openMenu = null;
  }

  /** Ctrl+S (Cmd+S en Mac) guarda y recarga. */
  @HostListener("document:keydown", ["$event"])
  onKeydown(event: KeyboardEvent): void {
    if (this.isDesktop && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      this.generator?.apply();
    }
  }

  /** Aplicar: guarda en el fichero abierto y recarga la vista previa (solo en la aplicación de escritorio). */
  saveConfig(config: unknown): void {
    window.wgElectron?.saveConfig(JSON.stringify(config, null, 2));
  }

  openEvaluator(request: FhirPathEvaluateRequest): void {
    this.resource = this.lastResource;
    this.evaluatorRequest = request;
    if (this.resource == null) {
      this.http
        .get(SAMPLE_RESOURCE_URL)
        .subscribe(
          (resource) => (this.resource = this.lastResource = resource),
        );
    }
  }

  /** "Usar expresión": se guarda en el campo que abrió el evaluador. */
  useExpression(expression: string): void {
    this.evaluatorRequest?.apply(expression);
    this.closeEvaluator();
  }

  closeEvaluator(): void {
    this.evaluatorRequest = null;
  }

  /** No se vuelve a pasar al evaluador mientras se escribe (se reformatearía el texto). */
  saveResource(resource: unknown): void {
    this.lastResource = resource;
    try {
      localStorage.setItem(RESOURCE_STORAGE_KEY, JSON.stringify(resource));
    } catch {
      /* sin localStorage: no se recuerda */
    }
  }

  saveEnvironment(environment: Record<string, unknown>): void {
    this.environment = environment;
    try {
      localStorage.setItem(
        ENVIRONMENT_STORAGE_KEY,
        JSON.stringify(environment),
      );
    } catch {
      /* sin localStorage: no se recuerda */
    }
  }

  /** Esquema elegido en la aplicación de escritorio, o null si se usa el de assets. */
  private findLoadedSchemaUrl(): string | null {
    const url = new URLSearchParams(window.location.search).get("schema");
    return url?.startsWith(LOADED_SCHEMA_FOLDER) ? url : null;
  }

  private loadSavedEnvironment(): Record<string, unknown> {
    try {
      const raw = localStorage.getItem(ENVIRONMENT_STORAGE_KEY);
      const value = raw ? JSON.parse(raw) : null;
      return value && typeof value === "object" && !Array.isArray(value)
        ? value
        : {};
    } catch {
      return {};
    }
  }

  private loadSavedResource(): unknown {
    try {
      const raw = localStorage.getItem(RESOURCE_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }
}
