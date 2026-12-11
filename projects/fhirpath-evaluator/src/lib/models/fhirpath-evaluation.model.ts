/** Resultado de la última evaluación. */
export interface FhirPathEvaluation {
  /** Colección resultado (vacía si hubo error). */
  result: unknown[];
  /** Mensaje de error, o null si fue bien. */
  error: string | null;
  /** Tiempo de la evaluación en milisegundos. */
  timeMs: number;
}
