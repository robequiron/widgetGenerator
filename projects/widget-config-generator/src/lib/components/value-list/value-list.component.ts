import { Component, Input, OnDestroy } from '@angular/core';
import { ControlValueAccessor, FormControl, NG_VALUE_ACCESSOR } from '@angular/forms';
import { Subscription } from 'rxjs';
import { FieldOption } from '../../models/field.model';
import { ValueSuggestion } from '../../models/value-list.model';

/**
 * Lista de textos o números que se va llenando con un autocompletado. Ofrece los valores
 * preconfigurados del esquema y, si se admiten, también los nuevos que se escriban.
 */
@Component({
  selector: 'wg-value-list',
  templateUrl: './value-list.component.html',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: ValueListComponent, multi: true }]
})
export class ValueListComponent implements ControlValueAccessor, OnDestroy {
  /** Valores preconfigurados. */
  @Input() options: FieldOption[] = [];
  /** Si se pueden añadir valores que no están en `options`. */
  @Input() acceptsNew = false;
  /** Tipo de los elementos: en un número solo se admite un número. */
  @Input() itemType: 'string' | 'number' | 'integer' = 'string';
  @Input() inputId = '';

  /** Lo que se ofrece ahora en el desplegable. */
  suggestions: ValueSuggestion[] = [];
  /** Hay algo escrito: Enter y Tab eligen la primera opción. Con el desplegable solo abierto, no. */
  isTyping = false;
  /** Elementos elegidos, con su etiqueta. */
  readonly listControl = new FormControl<FieldOption[]>([], { nonNullable: true });

  private notifyChange: (values: unknown[]) => void = () => undefined;
  private readonly changes: Subscription;

  constructor() {
    this.changes = this.listControl.valueChanges.subscribe(items =>
      this.notifyChange((items ?? []).map(item => item.value))
    );
  }

  get emptyMessage(): string {
    return this.isTyping ? 'No hay ningún valor que coincida' : 'Ya están todos los valores';
  }

  ngOnDestroy(): void {
    this.changes.unsubscribe();
  }

  writeValue(values: unknown): void {
    const items = Array.isArray(values) ? values : [];
    this.listControl.setValue(items.map(value => this.toOption(value)), { emitEvent: false });
  }

  registerOnChange(listener: (values: unknown[]) => void): void {
    this.notifyChange = listener;
  }

  registerOnTouched(): void {
    /* el formulario ya enseña los errores desde el principio */
  }

  setDisabledState(isDisabled: boolean): void {
    if (isDisabled) {
      this.listControl.disable({ emitEvent: false });
    } else {
      this.listControl.enable({ emitEvent: false });
    }
  }

  /** Valores sin elegir que contienen el texto y, al final, el propio texto si es nuevo y se admite. */
  suggest(query: string): void {
    const text = query.trim();
    this.isTyping = text !== '';
    const chosenValues = this.listControl.value.map(item => item.value);
    const matches = this.options.filter(
      option =>
        !chosenValues.includes(option.value) && option.label.toLowerCase().includes(text.toLowerCase())
    );
    const newValue = this.readNewValue(text);
    const isKnown = [...chosenValues, ...this.options.map(option => option.value)].includes(newValue);
    this.suggestions =
      newValue === null || isKnown ? matches : [...matches, { label: String(newValue), value: newValue, isNew: true }];
  }

  /** Valor escrito, del tipo de los elementos, o null si no se puede añadir. */
  private readNewValue(text: string): string | number | null {
    if (!this.acceptsNew || text === '') {
      return null;
    }
    if (this.itemType !== 'number' && this.itemType !== 'integer') {
      return text;
    }
    const parsedNumber = Number(text.replace(',', '.'));
    const isValid = this.itemType === 'integer' ? Number.isInteger(parsedNumber) : Number.isFinite(parsedNumber);
    return isValid ? parsedNumber : null;
  }

  private toOption(value: unknown): FieldOption {
    return this.options.find(option => option.value === value) ?? { label: String(value), value };
  }
}
