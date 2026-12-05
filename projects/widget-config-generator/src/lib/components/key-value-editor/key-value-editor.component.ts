import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';
import { AbstractControl, FormArray, FormControl, FormGroup, ValidationErrors } from '@angular/forms';
import { Subscription } from 'rxjs';

/** Propiedad ya conocida de un mapa propiedad-valor (sale de `properties` en el esquema). */
export interface KnownKey {
  key: string;
  type: 'string' | 'boolean' | 'number' | 'integer';
  description?: string;
  /** Valores permitidos (enum): se ofrecen como sugerencias al escribir el valor. */
  options?: string[];
}

type KvRow = FormGroup<{ key: FormControl<string>; value: FormControl<unknown> }>;

function createRow(key = '', value: unknown = ''): KvRow {
  return new FormGroup({
    key: new FormControl(key, { nonNullable: true }),
    value: new FormControl<unknown>(value)
  });
}

/** Un objeto no puede tener dos claves iguales: si se repiten, no se guarda nada hasta corregirlo. */
function uniqueKeysValidator(control: AbstractControl): ValidationErrors | null {
  const rows = (control as FormArray<KvRow>).controls;
  const keys = rows.map(r => r.controls.key.value.trim()).filter(Boolean);
  const duplicated = [...new Set(keys.filter((k, i) => keys.indexOf(k) !== i))];
  return duplicated.length ? { duplicateKeys: duplicated } : null;
}

let nextId = 0;

/**
 * Editor de un objeto de pares propiedad-valor.
 * Ej.: { "idWidget": "w1", "flgCreateElement": true, "otroInput": "x" }
 *
 * - Las propiedades libres tienen valor de texto.
 * - Las propiedades conocidas (`knownKeys`) se ofrecen como botones de añadido
 *   rápido y como sugerencias al escribir el nombre, y su valor usa el control
 *   de su tipo (interruptor para booleanos).
 */
@Component({
  selector: 'wg-key-value-editor',
  templateUrl: './key-value-editor.component.html'
})
export class KeyValueEditorComponent implements OnChanges, OnDestroy {
  @Input() value: Record<string, unknown> | null = {};
  @Input() keyLabel = 'Propiedad';
  @Input() valueLabel = 'Valor';
  @Input() knownKeys: KnownKey[] = [];
  @Output() readonly valueChange = new EventEmitter<Record<string, unknown>>();

  rows = new FormArray<KvRow>([], { validators: uniqueKeysValidator });
  readonly listId = `wg-kv-keys-${nextId++}`;
  private known = new Map<string, KnownKey>();
  private sub?: Subscription;

  get duplicateKeys(): string[] {
    return (this.rows.errors?.['duplicateKeys'] as string[] | undefined) ?? [];
  }

  /** Propiedades conocidas que todavía no se han añadido. */
  get pendingKnownKeys(): KnownKey[] {
    const used = new Set(this.rows.controls.map(r => r.controls.key.value.trim()));
    return this.knownKeys.filter(k => !used.has(k.key));
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['knownKeys']) {
      this.known = new Map(this.knownKeys.map(k => [k.key, k]));
    }
    if (changes['value']) {
      this.reset(this.value ?? {});
    }
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  addRow(): void {
    this.rows.push(createRow());
  }

  addKnown(known: KnownKey): void {
    this.rows.push(createRow(known.key, known.type === 'boolean' ? false : ''));
  }

  removeRow(index: number): void {
    this.rows.removeAt(index);
  }

  knownFor(row: KvRow): KnownKey | undefined {
    return this.known.get(row.controls.key.value.trim());
  }

  isBoolean(row: KvRow): boolean {
    return this.knownFor(row)?.type === 'boolean';
  }

  isDuplicate(row: KvRow): boolean {
    return this.duplicateKeys.includes(row.controls.key.value.trim());
  }

  isEmptyKey(row: KvRow): boolean {
    const value = row.controls.value.value;
    return !row.controls.key.value.trim() && value !== '' && value !== null && value !== false;
  }

  valueListId(index: number): string {
    return `${this.listId}-v${index}`;
  }

  private reset(value: Record<string, unknown>): void {
    this.sub?.unsubscribe();
    this.rows = new FormArray<KvRow>(
      Object.entries(value).map(([k, v]) =>
        createRow(k, typeof v === 'boolean' ? v : v === null || v === undefined ? '' : String(v))
      ),
      { validators: uniqueKeysValidator }
    );
    this.sub = this.rows.valueChanges.subscribe(() => this.emit());
  }

  /** Convierte el valor del control al tipo de la propiedad conocida (texto si es libre). */
  private toTyped(key: string, raw: unknown): unknown {
    const known = this.known.get(key);
    switch (known?.type) {
      case 'boolean':
        return raw === true || raw === 'true';
      case 'number':
      case 'integer': {
        if (raw === '' || raw === null || raw === undefined) return '';
        const n = Number(raw);
        return Number.isNaN(n) ? raw : n;
      }
      default:
        return raw === null || raw === undefined ? '' : String(raw);
    }
  }

  private emit(): void {
    if (this.duplicateKeys.length) {
      return;
    }
    const out: Record<string, unknown> = {};
    for (const row of this.rows.getRawValue()) {
      const key = row.key.trim();
      if (key) {
        out[key] = this.toTyped(key, row.value);
      }
    }
    this.valueChange.emit(out);
  }
}
