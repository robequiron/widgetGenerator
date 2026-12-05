import { Injectable } from '@angular/core';
import Ajv2020, { ErrorObject, ValidateFunction } from 'ajv/dist/2020';
import { ValidationIssue } from '../models/field.model';
import { JsonSchema } from '../models/schema.model';

/** Valida el JSON generado contra el esquema (draft 2020-12) con Ajv. */
@Injectable({ providedIn: 'root' })
export class SchemaValidationService {
  private readonly ajv = new Ajv2020({ allErrors: true, strict: false });
  private readonly cache = new WeakMap<JsonSchema, ValidateFunction>();

  constructor() {
    // Palabra clave propia de la interfaz: Ajv la acepta sin validar nada con ella.
    this.ajv.addVocabulary(['x-ui']);
  }

  validate(schema: JsonSchema, data: unknown): ValidationIssue[] {
    const validateFn = this.compile(schema);
    if (validateFn(data)) {
      return [];
    }
    return (validateFn.errors ?? []).map(error => ({
      instancePath: error.instancePath,
      keyword: error.keyword,
      message: this.toMessage(error)
    }));
  }

  private compile(schema: JsonSchema): ValidateFunction {
    let fn = this.cache.get(schema);
    if (!fn) {
      if (schema.$id) {
        this.ajv.removeSchema(schema.$id);
      }
      fn = this.ajv.compile(schema);
      this.cache.set(schema, fn);
    }
    return fn;
  }

  private toMessage(error: ErrorObject): string {
    const p = error.params as Record<string, unknown>;
    switch (error.keyword) {
      case 'required':
        return `Falta la propiedad obligatoria «${p['missingProperty']}»`;
      case 'type':
        return `Debe ser de tipo ${p['type']}`;
      case 'minimum':
        return `Debe ser mayor o igual que ${p['limit']}`;
      case 'maximum':
        return `Debe ser menor o igual que ${p['limit']}`;
      case 'minLength':
        return `Debe tener al menos ${p['limit']} caracteres`;
      case 'maxLength':
        return `Debe tener como máximo ${p['limit']} caracteres`;
      case 'enum':
        return `Debe ser uno de: ${(p['allowedValues'] as unknown[]).join(', ')}`;
      case 'const':
        return `Debe valer ${JSON.stringify(p['allowedValue'])}`;
      case 'pattern':
        return 'No cumple el formato esperado';
      case 'additionalProperties':
        return `Propiedad no permitida «${p['additionalProperty']}»`;
      case 'oneOf':
        return 'No coincide con ningún tipo permitido';
      case 'false schema':
        return 'Esta propiedad no está permitida con la configuración actual';
      case 'if':
        return 'No cumple una regla condicional del esquema';
      case 'anyOf':
        return 'No coincide con ninguna de las formas permitidas';
      default:
        return error.message ?? 'Valor no válido';
    }
  }
}
