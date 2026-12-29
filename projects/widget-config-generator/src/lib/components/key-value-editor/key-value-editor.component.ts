import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';
import { FormArray, FormControl, FormGroup } from '@angular/forms';
import { Subscription } from 'rxjs';
import { KnownKey, KvRow } from '../../models/key-value.model';
import { uniqueKeysValidator } from '../../validators/unique-keys.validator';

let nextId = 0;

/**
 * Editor de un objeto de pares propiedad-valor.
 * Ej.: { "idWidget": "w1", "flgCreateElement": true, "otroInput": "x" }
 *
 * - Las propiedades libres tienen valor de texto.
 * - Las propiedades conocidas (`knownKeys`) se ofrecen como botones de añadido
 *   rápido y como sugerencias al escribir el nombre, y su valor usa el control
 *   de su tipo (interruptor para booleanos).
 * - Las listas y los objetos (`nestedKeys`) no se editan aquí, sino en su propio nodo.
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
  /** Nombres que son listas u objetos: no se pueden usar en un par. */
  @Input() nestedKeys: string[] = [];
  @Output() readonly valueChange = new EventEmitter<Record<string, unknown>>();

  rows = new FormArray<KvRow>([], { validators: uniqueKeysValidator });
  readonly listId = `wg-kv-keys-${nextId++}`;
  private known = new Map<string, KnownKey>();
  private sub?: Subscription;

  get duplicateKeys(): string[] {
    return (this.rows.errors?.['duplicateKeys'] as string[] | undefined) ?? [];
  }

  /** Nombres escritos en un par que en realidad son listas u objetos. */
  get misplacedKeys(): string[] {
    return this.rows.controls
      .map(row => row.controls.key.value.trim())
      .filter(key => this.nestedKeys.includes(key));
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
    this.rows.push(this.createRow());
  }

  addKnown(known: KnownKey): void {
    this.rows.push(this.createRow(known.key, known.type === 'boolean' ? false : ''));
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

  isMisplaced(row: KvRow): boolean {
    return this.nestedKeys.includes(row.controls.key.value.trim());
  }

  isEmptyKey(row: KvRow): boolean {
    const value = row.controls.value.value;
    return !row.controls.key.value.trim() && value !== '' && value !== null && value !== false;
  }

  valueListId(index: number): string {
    return `${this.listId}-v${index}`;
  }

  /** Crea una fila del editor: nombre de la propiedad y su valor. */
  private createRow(key = '', value: unknown = ''): KvRow {
    return new FormGroup({
      key: new FormControl(key, { nonNullable: true }),
      value: new FormControl<unknown>(value)
    });
  }

  private reset(value: Record<string, unknown>): void {
    this.sub?.unsubscribe();
    this.rows = new FormArray<KvRow>(
      Object.entries(value).map(([k, v]) =>
        this.createRow(k, typeof v === 'boolean' ? v : v === null || v === undefined ? '' : String(v))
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
      if (key && !this.nestedKeys.includes(key)) {
        out[key] = this.toTyped(key, row.value);
      }
    }
    this.valueChange.emit(out);
  }
}
