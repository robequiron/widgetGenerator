import { HttpClient } from '@angular/common/http';
import { Component } from '@angular/core';
import { JsonSchema, ValidationIssue } from 'widget-config-generator';

/**
 * El esquema se lee en tiempo de ejecución desde assets/schemas/widget.schema.json.
 * Al editarlo y guardar, ng serve recarga el navegador con el esquema nuevo (sin recompilar).
 */
const SCHEMA_URL = 'assets/schemas/widget.schema.json';

@Component({
  selector: 'app-root',
  template: `
    <wg-widget-generator
      *ngIf="schema; else loadingTpl"
      [schema]="schema"
      storageKey="widget-generator.config"
      (configChange)="onConfigChange($event)"
      (issuesChange)="issues = $event"></wg-widget-generator>

    <ng-template #loadingTpl>
      <p class="app-message" [class.app-message--error]="error">
        {{ error ?? 'Cargando esquema…' }}
      </p>
    </ng-template>
  `
})
export class AppComponent {
  schema?: JsonSchema;
  error?: string;

  config: unknown;
  issues: ValidationIssue[] = [];

  constructor(http: HttpClient) {
    // El parámetro evita que el navegador sirva una versión en caché del esquema.
    http.get<JsonSchema>(SCHEMA_URL, { params: { t: Date.now() } }).subscribe({
      next: schema => (this.schema = schema),
      error: err =>
        (this.error = `No se pudo cargar ${SCHEMA_URL}: ${err.message ?? err}. ¿Es un JSON válido?`)
    });
  }

  onConfigChange(config: unknown): void {
    this.config = config;
  }
}
