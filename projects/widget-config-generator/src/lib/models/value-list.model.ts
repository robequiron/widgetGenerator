import { FieldOption } from './field.model';

/** Valor que se ofrece al escribir en una lista de valores. */
export interface ValueSuggestion extends FieldOption {
  /** No está entre los preconfigurados: lo ha escrito el usuario. */
  isNew?: boolean;
}
