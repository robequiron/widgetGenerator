import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';
import { FormControl, FormGroup, ValidatorFn, Validators } from '@angular/forms';
import { Subscription } from 'rxjs';
import { pathToKey } from '../../core/json-path';
import {
  addButtonLabel,
  childProperties,
  createDefault,
  deprecationOf,
  fieldDefFor,
  fieldDefs,
  i18nLanguages,
  i18nPathSteps,
  kindOf,
  matchOption,
  primaryType,
  resolveSchema,
  valueListFieldDef,
  valueListItem
} from '../../core/schema-utils';
import { I18nLanguage } from '../../models/i18n.model';
import { KnownKey } from '../../models/key-value.model';
import { FhirPathEvaluateRequest, FieldChoice, FieldDef, FieldGroup } from '../../models/field.model';
import { JsonSchema } from '../../models/schema.model';
import { AddOption, AddRequest, ConfigTreeNode, NodeKind } from '../../models/tree.model';
import { WidgetConfigStore } from '../../utils/widget-config.store';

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

  /** Tipo del nodo: objeto, array, mapa propiedad-valor o valor simple. */
  kind: NodeKind = 'object';
  /** Todos los campos simples del nodo. */
  fields: FieldDef[] = [];
  /** Campos sin sección: se muestran arriba, como siempre. */
  ungroupedFields: FieldDef[] = [];
  /** Secciones, en el orden en que aparece su primer campo. */
  fieldGroups: FieldGroup[] = [];
  /** Formulario con un control por campo. */
  form = new FormGroup<Record<string, FormControl<unknown>>>({});
  /** Mapa propiedad-valor (nodos keyValue). */
  kvValue: Record<string, unknown> = {};
  kvKeyLabel = 'Propiedad';
  kvValueLabel = 'Valor';
  /** Propiedades ya conocidas del mapa (las `properties` del esquema). */
  kvKnown: KnownKey[] = [];
  /** Propiedades del mapa que son listas u objetos: no se editan como pares. */
  kvNestedKeys: string[] = [];

  /**
   * Secciones abiertas o cerradas por el usuario, compartidas entre nodos del
   * mismo tipo durante la sesión: si pliegas "Estilo" en una columna, sigue
   * plegada al pasar a otra columna.
   */
  private static readonly groupState = new Map<string, boolean>();
  /** Nombre del tipo de nodo, para recordar el estado de sus secciones. */
  private groupScope = '';
  /** Propiedades objeto/array que están dentro de alguna sección (no salen en la lista de hijos). */
  private groupedChildKeys = new Set<string>();
  /** Pasos e idiomas de i18n por ruta, para no recalcularlos en cada pintado. */
  private readonly i18nCache = new Map<string, { steps: string[]; languages: I18nLanguage[] }>();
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

  /** Aviso si el nodo (o un hijo) es una propiedad obsoleta. */
  deprecation(node: ConfigTreeNode): string | null {
    return deprecationOf(node.data.schema);
  }

  get description(): string | undefined {
    return this.node.data.schema.description;
  }

  /** Array cuyos elementos son nodos del árbol (no una lista de valores, que se edita en un campo). */
  get isNodeList(): boolean {
    return this.kind === 'array' && !this.fields.length;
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

  /** Obligatorio por el `required` fijo del esquema o por una regla if/then con los valores actuales. */
  /** Si el campo no tiene valor, es decir, si no aparece en el JSON. */
  isUnset(field: FieldDef): boolean {
    const value = this.form.get(field.key)?.value;
    return value === null || value === undefined;
  }

  /** Quita el campo del JSON (p. ej. un booleano que ya no hace falta indicar). */
  clearField(field: FieldDef): void {
    this.form.get(field.key)?.setValue(null);
  }

  isRequired(field: FieldDef): boolean {
    return field.required || this.store.requiredByRule.has(pathToKey([...this.node.data.path, field.key]));
  }

  errorText(field: FieldDef): string | null {
    const control = this.form.get(field.key);
    if (!control || control.disabled) {
      return null;
    }
    // Obligatorio solo por una regla condicional: el control no lleva Validators.required
    const items = Array.isArray(control.value) ? control.value : null;
    const empty = control.value === null || control.value === undefined || control.value === '' || items?.length === 0;
    if (empty && field.control !== 'boolean' && this.isRequired(field)) {
      return 'Campo obligatorio';
    }
    if (items?.length) {
      const { minItems, maxItems } = field.schema;
      if (typeof minItems === 'number' && items.length < minItems) return `Mínimo ${minItems} elementos`;
      if (typeof maxItems === 'number' && items.length > maxItems) return `Máximo ${maxItems} elementos`;
    }
    if (control.valid) {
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

  // ---- Campos con varios tipos (oneOf): selector + control de la opción elegida ----

  private choiceKey(field: FieldDef): string {
    return pathToKey([...this.node.data.path, field.key]);
  }

  /**
   * Opción activa: la que corresponde al valor actual; si el campo está vacío o encaja en varias,
   * la última elegida en el selector (-1 si ninguna: la propiedad no está en el JSON).
   */
  choiceIndex(field: FieldDef): number {
    const choices = field.choices ?? [];
    const value = this.form.get(field.key)?.value;
    const chosen = this.store.choices.get(this.choiceKey(field));
    if (value !== null && value !== undefined && value !== '') {
      const option = matchOption(choices.map(choice => choice.schema), value, chosen);
      return choices.findIndex(choice => choice.schema === option);
    }
    return chosen ?? -1;
  }

  activeChoice(field: FieldDef): FieldChoice | undefined {
    return field.choices?.[this.choiceIndex(field)];
  }

  /** Cambia de tipo: el valor pasa a ser el por defecto de la nueva opción. */
  selectChoice(field: FieldDef, index: number): void {
    if (index === this.choiceIndex(field)) {
      return;
    }
    const choice = field.choices?.[index];
    if (!choice) {
      return;
    }
    this.store.choices.set(this.choiceKey(field), index);
    const value = createDefault(this.store.schema, choice.schema);
    this.form.get(field.key)?.setValue(value ?? null);
  }

  /** Quita el valor y la opción elegida: la propiedad desaparece del JSON. */
  clearChoice(field: FieldDef): void {
    this.store.choices.delete(this.choiceKey(field));
    this.form.get(field.key)?.setValue(null);
  }

  /** Nodo del árbol de la opción objeto/array, para editarla. */
  choiceChild(field: FieldDef): ConfigTreeNode | undefined {
    return this.childByKey(field.key);
  }

  // ---- Campos traducibles (control "translationKey") ----

  /** Ruta de las traducciones en el JSON para un campo traducible. */
  private i18nPathOf(field: FieldDef): string[] {
    return this.readI18n(field).steps;
  }

  /** Idiomas de un campo traducible. */
  i18nLangs(field: FieldDef): I18nLanguage[] {
    const { steps, languages } = this.readI18n(field);
    if (languages.length) {
      return languages;
    }
    // El esquema no dice cuáles son (admite cualquiera): se usan los que ya hay en el JSON.
    const translations = this.store.get<Record<string, unknown>>(steps) ?? {};
    return Object.keys(translations)
      .filter(code => translations[code] !== null && typeof translations[code] === 'object')
      .map(code => ({ code, label: code }));
  }

  private readI18n(field: FieldDef): { steps: string[]; languages: I18nLanguage[] } {
    const i18nPath = field.schema['x-ui']?.i18nPath ?? 'i18n';
    let i18n = this.i18nCache.get(i18nPath);
    if (!i18n) {
      const steps = i18nPathSteps(this.store.schema, i18nPath);
      i18n = { steps, languages: i18nLanguages(this.store.schema, steps) };
      this.i18nCache.set(i18nPath, i18n);
    }
    return i18n;
  }

  /** Mantiene el campo de cada idioma mientras se escribe en él. */
  trackLanguage(_index: number, language: I18nLanguage): string {
    return language.code;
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
    // Las listas y los objetos no están en los pares: se conservan los que ya hubiera.
    const current = this.store.get<Record<string, unknown>>(this.node.data.path) ?? {};
    const nested = Object.entries(current).filter(([, item]) => this.isContainer(item));
    this.store.set(this.node.data.path, { ...value, ...Object.fromEntries(nested) });
  }

  /** Si un valor es una lista o un objeto. */
  private isContainer(value: unknown): boolean {
    return value !== null && typeof value === 'object';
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
      case 'keyValue': {
        const entries = Object.entries(this.store.get<Record<string, unknown>>(path) ?? {});
        const properties = Object.entries(schema.properties ?? {}).map(
          ([key, prop]) => [key, resolveSchema(this.store.schema, prop)] as [string, JsonSchema]
        );
        this.kvValue = Object.fromEntries(entries.filter(([, item]) => !this.isContainer(item)));
        this.kvNestedKeys = [
          ...properties.filter(([, prop]) => kindOf(prop) !== 'primitive').map(([key]) => key),
          ...entries.filter(([, item]) => this.isContainer(item)).map(([key]) => key)
        ];
        this.kvKeyLabel = schema['x-ui']?.keyLabel ?? 'Propiedad';
        this.kvValueLabel = schema['x-ui']?.valueLabel ?? 'Valor';
        // Inputs ya definidos: las `properties` simples del mapa, con su tipo.
        this.kvKnown = properties
          .filter(([key]) => !this.kvNestedKeys.includes(key))
          .map(([key, prop]) => {
            const type = primaryType(prop);
            return {
              key,
              type: type === 'boolean' || type === 'number' || type === 'integer' ? type : 'string',
              description: prop.description,
              options: prop.enum?.map(String)
            };
          });
        break;
      }
      case 'array': {
        // Lista de valores que no está en un objeto (p. ej. en un mapa): el mismo campo, en su propio nodo.
        const listItem = valueListItem(this.store.schema, schema);
        if (listItem) {
          this.fields = [{ ...valueListFieldDef('value', schema, listItem, false), label: 'Valores', description: undefined }];
          this.buildForm({ value: this.store.get(path) }, value => this.store.set(path, value['value'] ?? []));
        }
        break;
      }
    }
    this.buildGroups(schema);
  }

  /** Reparte los campos entre "sin sección" y las secciones de x-ui.group. */
  private buildGroups(schema: JsonSchema): void {
    const config = schema['x-ui']?.groups ?? {};
    const groups = new Map<string, FieldGroup>();
    const groupFor = (id: string): FieldGroup => {
      let group = groups.get(id);
      if (!group) {
        const cfg = config[id] ?? {};
        group = { id, label: cfg.label ?? id, icon: cfg.icon, collapsed: !!cfg.collapsed, fields: [], childKeys: [] };
        groups.set(id, group);
      }
      return group;
    };

    // Campos simples
    this.ungroupedFields = [];
    for (const field of this.fields) {
      if (field.group) {
        groupFor(field.group).fields.push(field);
      } else {
        this.ungroupedFields.push(field);
      }
    }

    // Propiedades objeto/array con sección (p. ej. tooltipList en "Tooltip")
    this.groupedChildKeys = new Set();
    if (this.kind === 'object') {
      // La opción objeto de un campo con varios tipos se abre desde el propio campo.
      this.fields.filter(f => f.control === 'choice').forEach(f => this.groupedChildKeys.add(f.key));
      for (const [key, prop] of childProperties(this.store.schema, schema)) {
        const id = prop['x-ui']?.group;
        if (id) {
          groupFor(id).childKeys.push(key);
          this.groupedChildKeys.add(key);
        }
      }
    }
    this.fieldGroups = [...groups.values()];
    this.groupScope = schema.title ?? schema['x-ui']?.label ?? '';
  }

  private groupKey(group: FieldGroup): string {
    return `${this.groupScope}|${group.id}`;
  }

  isGroupOpen(group: FieldGroup): boolean {
    return NodeEditorComponent.groupState.get(this.groupKey(group)) ?? !group.collapsed;
  }

  toggleGroup(group: FieldGroup): void {
    NodeEditorComponent.groupState.set(this.groupKey(group), !this.isGroupOpen(group));
  }

  /** Nodo hijo actual (del árbol) de una propiedad; no existe si una regla if/then la oculta. */
  private childByKey(key: string): ConfigTreeNode | undefined {
    return this.node.children.find(child => String(child.data.path[child.data.path.length - 1]) === key);
  }

  /** Accesos a los objetos/arrays de una sección, con sus datos actuales (p. ej. "tooltipList (2)"). */
  groupChildren(group: FieldGroup): ConfigTreeNode[] {
    return group.childKeys
      .map(key => this.childByKey(key))
      .filter((child): child is ConfigTreeNode => !!child);
  }

  /** Hijos que van en la lista, debajo de los campos: todos menos los que están dentro de una sección. */
  get ungroupedChildren(): ConfigTreeNode[] {
    if (this.kind !== 'object' || !this.groupedChildKeys.size) {
      return this.node.children;
    }
    return this.node.children.filter(
      child => !this.groupedChildKeys.has(String(child.data.path[child.data.path.length - 1]))
    );
  }

  /** Si la sección tiene algo que mostrar (campos visibles o accesos). */
  groupHasContent(group: FieldGroup): boolean {
    return this.visibleFields(group).length > 0 || this.groupChildren(group).length > 0;
  }

  /** Campos de la sección que se ven ahora (sin los que oculta una regla if/then). */
  visibleFields(group: FieldGroup): FieldDef[] {
    return group.fields.filter(field => !this.isHidden(field));
  }

  /** Cuántos campos de la sección tienen valor (un interruptor apagado no cuenta). */
  filledCount(group: FieldGroup): number {
    return this.visibleFields(group).filter(field => {
      const value = this.form.get(field.key)?.value;
      return value !== null && value !== undefined && value !== '' && value !== false && !(Array.isArray(value) && !value.length);
    }).length;
  }

  /** Si algún campo de la sección tiene un error (incluido "obligatorio" vacío). */
  groupHasError(group: FieldGroup): boolean {
    return this.visibleFields(group).some(field => this.errorText(field) !== null);
  }

  trackGroup(_: number, group: FieldGroup): string {
    return group.id;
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
