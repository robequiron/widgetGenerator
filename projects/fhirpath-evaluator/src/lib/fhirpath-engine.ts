import { InjectionToken } from '@angular/core';

/**
 * Motor que evalúa expresiones FHIRPath. La librería no depende de ninguna
 * implementación concreta: la aplicación decide cuál usar (fhirpath.js tal
 * cual, o una clase propia con funciones personalizadas, p. ej. con
 * fhirpath.compile y userInvocationTable).
 */
export interface FhirPathEngine {
  /** Nombre que se muestra en el evaluador, p. ej. "fhirpath.js 4.9.1 (R4)". */
  readonly name?: string;

  /**
   * Evalúa la expresión sobre el recurso y devuelve la colección resultado.
   * Puede ser síncrono o devolver una promesa. Si la expresión no es válida, debe lanzar un error.
   *
   * @param resource     Recurso FHIR (u otro JSON) sobre el que se evalúa.
   * @param expression   Expresión FHIRPath.
   * @param environment  Variables de entorno (%nombre), opcional.
   */
  evaluate(
    resource: unknown,
    expression: string,
    environment?: Record<string, unknown>
  ): unknown[] | Promise<unknown[]>;
}

/**
 * Token para proporcionar el motor:
 *   providers: [{ provide: FHIRPATH_ENGINE, useClass: MiMotor }]
 */
export const FHIRPATH_ENGINE = new InjectionToken<FhirPathEngine>('FHIRPATH_ENGINE');
