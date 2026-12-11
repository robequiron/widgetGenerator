import { InjectionToken } from '@angular/core';
import { FhirPathEngine } from './models/fhirpath-engine.model';

/**
 * Token para proporcionar el motor:
 *   providers: [{ provide: FHIRPATH_ENGINE, useClass: MiMotor }]
 */
export const FHIRPATH_ENGINE = new InjectionToken<FhirPathEngine>('FHIRPATH_ENGINE');
