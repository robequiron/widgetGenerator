import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';
import { FormControl, FormGroup, ValidatorFn, Validators } from '@angular/forms';
import { Subscription } from 'rxjs';
import { pathToKey } from '../../core/json-path';
import {
  addButtonLabel,
  fieldDefFor,
  fieldDefs,
  I18nLanguage,
  i18nLanguages,
  primaryType,
  resolveSchema
} from '../../core/schema-utils';
import { KnownKey } from '../key-value-editor/key-value-editor.component';
import { FhirPathEvaluateRequest, FieldDef } from '../../models/field.model';
import { AddOption, AddRequest, ConfigTreeNode, NodeKind } from '../../models/tree.model';
import { WidgetConfigStore } from '../../services/widget-config.store';

function validatorsFor(field: FieldDef): ValidatorFn[] {
  const s = field.schema;
  const validators: ValidatorFn[] = [];
  if (field.required && field.control !== 'boolean') {
    validators.push(Validators.required);
  }
  if (s.minLength !== undefined) validators.push(Validators.minLength(s.minLength));
  if (s.maxLength !== undefined) validators.push(Validators.maxLength(s.maxLength));
  if (s.minimum !== undefined) validators.push(Validators.min(s.minimum));
  if (s.maximum !== undefined) validators.push(Validators.max(s.maximum));
  if (s.pattern !== undefined) validators.push(Validators.pattern(s.pattern));
  return validators;
}

/**
 * Panel derecho: pinta el formulario del nodo seleccionado leyendo su esquema.
 * - object:    un campo por cada propiedad simple + accesos a sus hijos
 * - array:     lista de elementos + botones para añadir
 * - keyValue:  editor de pares propiedad-valor
 * - primitive: un único campo
 */
@Component({
  selector: 'wg-node-editor',
  templateUrl: './node-editor.component.html'
})
export class NodeEditorComponent implements OnChanges, OnDestroy {
  @Input() node!: ConfigTreeNode;
  /** El formulario solo se reconstruye cuando cambia la clave (no en cada pulsación). */
  @Input() nodeKey!: string;

  /** Si hay evaluador FHIRPath conectado; si no, el botón aparece desactivado. */
  @Input() fhirPathEvaluatorEnabled = false;

  @Output() readonly add = new EventEmitter<AddRequest>();
  @Output() readonly fhirPathEvaluate = new EventEmitter<FhirPathEvaluateRequest>();
  @Output() readonly selectChild = new EventEmitter<ConfigTreeNode>();

  kind: NodeKind = 'object';
  fields: FieldDef[] = [];
  form = new FormGroup<Record<string, FormControl<unknown>>>({});
  kvValue: Record<string, unknown> = {};
  kvKeyLabel = 'Propiedad';
  kvValueLabel = 'Valor';
  kvKnown: KnownKey[] = [];
  private readonly langCache = new Map<string, I18nLanguage[]>();

  private sub?: Subscription;

  constructor(private readonly store: WidgetConfigStore) {}

  ngOnChanges(changes: SimpleChanges): void {
    const keyChange = changes['nodeKey'];
    if (keyChange && keyChange.currentValue !== keyChange.previousValue) {
      this.rebuild();
    }
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  get description(): string | undefined {
    return this.node.data.schema.description;
  }

  fieldId(field: FieldDef): string {
    return `wg-${this.nodeKey}-${field.key}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  }

  trackField(_: number, field: FieldDef): string {
    return field.key;
  }

  trackNode(_: number, node: ConfigTreeNode): string {
    return node.key;
  }

  addLabel(option: AddOption): string {
    return addButtonLabel(this.store.schema, this.node.data.schema, option.label);
  }

  errorText(field: FieldDef): string | null {
    const control = this.form.get(field.key);
    if (!control || control.valid || control.disabled) {
      return null;
    }
    const e = control.errors ?? {};
    if (e['required']) return 'Campo obligatorio';
    if (e['minlength']) return `Mínimo ${e['minlength'].requiredLength} caracteres`;
    if (e['maxlength']) return `Máximo ${e['maxlength'].requiredLength} caracteres`;
    if (e['min']) return `Valor mínimo: ${e['min'].min}`;
    if (e['max']) return `Valor máximo: ${e['max'].max}`;
    if (e['pattern']) return 'Formato no válido';
    return 'Valor no válido';
  }

  openFhirPathEvaluator(field: FieldDef): void {
    const control = this.form.get(field.key);
    this.fhirPathEvaluate.emit({
      path: this.node.data.path,
      field: field.key,
      expression: (control?.value as string | null) ?? '',
      apply: expression => control?.setValue(expression)
    });
  }

  // ---- Campos traducibles (widget "translationKey") ----

  /** Ruta de las traducciones en el JSON para un campo traducible. */
  private i18nPathOf(field: FieldDef): string[] {
    return (field.schema['x-ui']?.i18nPath ?? 'i18n').split('.').filter(Boolean);
  }

  i18nLangs(field: FieldDef): I18nLanguage[] {
    const key = this.i18nPathOf(field).join('.');
    let langs = this.langCache.get(key);
    if (!langs) {
      langs = i18nLanguages(this.store.schema, key);
      this.langCache.set(key, langs);
    }
    return langs;
  }

  /** Clave escrita ahora en el campo. */
  translationKeyOf(field: FieldDef): string {
    return String(this.form.get(field.key)?.value ?? '').trim();
  }

  /** Todas las claves que existen en algún idioma, para sugerirlas al escribir. */
  existingTranslationKeys(field: FieldDef): string[] {
    const keys = new Set<string>();
    for (const lang of this.i18nLangs(field)) {
      const map = this.store.get<Record<string, unknown>>([...this.i18nPathOf(field), lang.code]) ?? {};
      Object.keys(map).forEach(k => keys.add(k));
    }
    return [...keys].sort();
  }

  translationOf(field: FieldDef, lang: string): string | undefined {
    const key = this.translationKeyOf(field);
    if (!key) return undefined;
    const value = this.store.get<unknown>([...this.i18nPathOf(field), lang, key]);
    return value === undefined || value === null ? undefined : String(value);
  }

  /** Idiomas en los que falta la traducción de la clave actual. */
  missingLangs(field: FieldDef): string[] {
    if (!this.translationKeyOf(field)) return [];
    return this.i18nLangs(field)
      .filter(lang => !this.translationOf(field, lang.code))
      .map(lang => lang.code);
  }

  /** Escribe la traducción en i18n.<idioma>.<clave>; vacía, la elimina. */
  setTranslation(field: FieldDef, lang: string, value: string): void {
    const key = this.translationKeyOf(field);
    if (!key) return;
    const path = [...this.i18nPathOf(field), lang, key];
    if (value.trim()) {
      this.store.set(path, value);
    } else {
      this.store.remove(path);
    }
  }

  /**
   * ¿Lo prohíbe ahora una regla if/then del esquema? Se evalúa en cada cambio,
   * así que al cambiar p. ej. el "type" de un filtro, el campo aparece o desaparece al momento.
   */
  isHidden(field: FieldDef): boolean {
    return this.store.hidden.has(pathToKey([...this.node.data.path, field.key]));
  }

  datalistId(field: FieldDef): string {
    return `${this.fieldId(field)}-keys`;
  }

  onKvChange(value: Record<string, unknown>): void {
    this.store.set(this.node.data.path, value);
  }

  private rebuild(): void {
    this.sub?.unsubscribe();
    this.sub = undefined;
    const { schema, kind, path } = this.node.data;
    this.kind = kind;
    this.fields = [];
    this.form = new FormGroup<Record<string, FormControl<unknown>>>({});

    switch (kind) {
      case 'object':
        // Todos los campos: la visibilidad se decide en vivo con isHidden()
        this.fields = fieldDefs(this.store.schema, schema);
        this.buildForm(this.store.get<Record<string, unknown>>(path) ?? {}, value =>
          this.store.mergeFields(path, value)
        );
        break;
      case 'primitive':
        this.fields = [{ ...fieldDefFor('value', schema, true), label: 'Valor' }];
        this.buildForm({ value: this.store.get(path) }, value => this.store.set(path, value['value'] ?? null));
        break;
      case 'keyValue':
        this.kvValue = { ...(this.store.get<Record<string, unknown>>(path) ?? {}) };
        this.kvKeyLabel = schema['x-ui']?.keyLabel ?? 'Propiedad';
        this.kvValueLabel = schema['x-ui']?.valueLabel ?? 'Valor';
        // Inputs ya definidos: las `properties` del mapa, con su tipo.
        this.kvKnown = Object.entries(schema.properties ?? {}).map(([key, prop]) => {
          const p = resolveSchema(this.store.schema, prop);
          const type = primaryType(p);
          return {
            key,
            type: type === 'boolean' || type === 'number' || type === 'integer' ? type : 'string',
            description: p.description,
            options: p.enum?.map(String)
          };
        });
        break;
      case 'array':
        break;
    }
  }

  private buildForm(values: Record<string, unknown>, onChange: (value: Record<string, unknown>) => void): void {
    const form = new FormGroup<Record<string, FormControl<unknown>>>({});
    for (const field of this.fields) {
      const isConst = field.control === 'const';
      const value = isConst ? field.schema.const : values[field.key] ?? null;
      form.addControl(field.key, new FormControl<unknown>({ value, disabled: isConst }, validatorsFor(field)));
    }
    form.markAllAsTouched();
    this.form = form;
    // form.value excluye los controles deshabilitados (const), que no se tocan.
    this.sub = form.valueChanges.subscribe(() => onChange(form.value as Record<string, unknown>));
  }
}
