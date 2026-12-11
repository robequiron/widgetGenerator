import { Injectable } from '@angular/core';
import * as fhirpathModule from 'fhirpath';
import * as r4Module from 'fhirpath/fhir-context/r4';
import { FhirPathEngine } from '@robequiron/fhirpath-evaluator';

/** API de fhirpath.js que se usa aquí. */
interface FhirpathJs {
  evaluate(resource: unknown, expression: string, environment?: object, model?: object): unknown;
}

/**
 * fhirpath.js y su modelo R4 son módulos CommonJS: según el empaquetador
 * llegan directos o dentro de .default.
 */
const fhirpath = ((fhirpathModule as { default?: unknown }).default ?? fhirpathModule) as FhirpathJs;
const R4_MODEL = ((r4Module as { default?: unknown }).default ?? r4Module) as object;

/**
 * Motor FHIRPath con fhirpath.js y el modelo R4 (necesario para tipos FHIR como
 * ofType() o los choice types [x]).
 *
 * Más adelante se puede sustituir por un motor propio, por ejemplo una clase que
 * use fhirpath.compile con funciones personalizadas (userInvocationTable):
 * basta con implementar FhirPathEngine y proporcionarla con FHIRPATH_ENGINE.
 */
@Injectable()
export class FhirpathJsEngine implements FhirPathEngine {
  readonly name = 'fhirpath.js (R4)';

  evaluate(resource: unknown, expression: string, environment?: Record<string, unknown>): unknown[] {
    // Se le pasa una copia para que no pueda modificar el recurso del editor
    const result = fhirpath.evaluate(structuredClone(resource), expression, environment ?? {}, R4_MODEL);
    return Array.isArray(result) ? result : [result];
  }
}
