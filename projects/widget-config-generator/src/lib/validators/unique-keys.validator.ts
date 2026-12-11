import { AbstractControl, FormArray, ValidationErrors } from '@angular/forms';
import { KvRow } from '../models/key-value.model';

/**
 * Validador del FormArray de filas del editor propiedad-valor.
 * Un objeto no puede tener dos claves iguales: si se repiten, devuelve
 * { duplicateKeys: [nombres repetidos] } y no se guarda nada hasta corregirlo.
 */
export function uniqueKeysValidator(control: AbstractControl): ValidationErrors | null {
  const rows = (control as FormArray<KvRow>).controls;
  const keys = rows.map(r => r.controls.key.value.trim()).filter(Boolean);
  const duplicated = [...new Set(keys.filter((k, i) => keys.indexOf(k) !== i))];
  return duplicated.length ? { duplicateKeys: duplicated } : null;
}
