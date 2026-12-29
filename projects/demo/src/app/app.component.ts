import { HttpClient } from "@angular/common/http";
import { Component } from "@angular/core";
import {
  FhirPathEvaluateRequest,
  JsonSchema,
  SchemaLoaderService,
  ValidationIssue,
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
    >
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

    <ng-template #loadingTpl>
      <p class="app-message" [class.app-message--error]="error">
        {{ error ?? "Cargando esquema…" }}
      </p>
    </ng-template>
  `,
})
export class AppComponent {
  schema?: JsonSchema;
  error?: string;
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

  onConfigChange(config: unknown): void {
    this.config = config;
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
