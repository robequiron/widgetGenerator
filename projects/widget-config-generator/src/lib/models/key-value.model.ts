import { FormControl, FormGroup } from '@angular/forms';

/** Propiedad ya conocida de un mapa propiedad-valor (sale de `properties` en el esquema). */
export interface KnownKey {
  key: string;
  type: 'string' | 'boolean' | 'number' | 'integer';
  description?: string;
  /** Valores permitidos (enum): se ofrecen como sugerencias al escribir el valor. */
  options?: string[];
}

/** Una fila del editor de pares: nombre de la propiedad y su valor. */
export type KvRow = FormGroup<{ key: FormControl<string>; value: FormControl<unknown> }>;
