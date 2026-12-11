# @robequiron/fhirpath-evaluator

Evaluador de expresiones FHIRPath para Angular 15. Escribes la expresión, el recurso y las
variables de entorno, y ves el resultado al momento, con el número de elementos, el tiempo
y los errores.

La librería **no incluye ningún motor FHIRPath**: la aplicación le pasa el suyo (fhirpath.js
tal cual, o una clase propia con funciones personalizadas). Así no depende de ninguna
implementación ni versión concreta.

## Instalación

```bash
npm install @robequiron/fhirpath-evaluator @robequiron/json-viewer
```

`@robequiron/json-viewer` es necesario: el evaluador lo usa para mostrar y editar el
recurso, las variables y el resultado.

## 1. Crear el motor

El motor es una clase que implementa `FhirPathEngine`: un método `evaluate` que recibe el
recurso, la expresión y las variables de entorno, y devuelve el resultado. Si la expresión
no es válida, tiene que **lanzar un error**; el evaluador mostrará su mensaje.

```ts
export interface FhirPathEngine {
  /** Nombre que se muestra en el evaluador (opcional). */
  readonly name?: string;
  evaluate(
    resource: unknown,
    expression: string,
    environment?: Record<string, unknown>
  ): unknown[] | Promise<unknown[]>;
}
```

Puede ser síncrono (devuelve el array) o asíncrono (devuelve una promesa).

### Ejemplo con fhirpath.js

```bash
npm install fhirpath
```

```ts
import { Injectable } from '@angular/core';
import * as fhirpath from 'fhirpath';
import * as r4Model from 'fhirpath/fhir-context/r4';
import { FhirPathEngine } from '@robequiron/fhirpath-evaluator';

@Injectable()
export class FhirpathJsEngine implements FhirPathEngine {
  readonly name = 'fhirpath.js (R4)';

  evaluate(resource: unknown, expression: string, environment?: Record<string, unknown>): unknown[] {
    // Una copia, para que la evaluación no modifique el recurso del editor
    const result = fhirpath.evaluate(structuredClone(resource), expression, environment ?? {}, r4Model);
    return Array.isArray(result) ? result : [result];
  }
}
```

Con algunos empaquetadores, fhirpath.js llega dentro de `.default`; en ese caso usa
`(fhirpath as any).default ?? fhirpath`.

### Ejemplo con un servicio propio

Si ya tienes un servicio que evalúa FHIRPath (con funciones personalizadas, caché…), crea
un adaptador que lo use. Angular le inyecta sus dependencias en el constructor como a
cualquier servicio:

```ts
@Injectable()
export class MiMotorFhirPath implements FhirPathEngine {
  readonly name = 'Motor propio';

  constructor(private readonly fhirpathService: FhirpathService) {}

  evaluate(resource: unknown, expression: string, environment?: Record<string, unknown>): unknown[] {
    return this.fhirpathService.evaluate(resource, expression, environment);
  }
}
```

## 2. Registrar el motor

En el módulo de la aplicación, con el token `FHIRPATH_ENGINE`:

```ts
import { FHIRPATH_ENGINE, FhirPathEvaluatorModule } from '@robequiron/fhirpath-evaluator';
import { FhirpathJsEngine } from './fhirpath/fhirpath-js.engine';

@NgModule({
  imports: [FhirPathEvaluatorModule],
  providers: [{ provide: FHIRPATH_ENGINE, useClass: FhirpathJsEngine }]
})
export class AppModule {}
```

- `useClass`: Angular crea la clase (lo habitual).
- `useExisting: MiServicio`: usa un servicio que ya existe y que implementa `FhirPathEngine`.
- `useValue: miObjeto`: usa un objeto ya creado.

Si no se registra ningún motor, el evaluador no da error al arrancar: no evalúa y muestra
el aviso «No hay motor FHIRPath configurado».

## 3. Usar el componente

```html
<fpe-evaluator
  [expression]="'Patient.name.given.first()'"
  [resource]="paciente"
  [environment]="{ hoy: '2026-12-11' }"
  (apply)="usarExpresion($event)"
  (cancel)="cerrar()"></fpe-evaluator>
```

La expresión se evalúa 300 ms después de dejar de escribir, y al momento cuando se aplica
un recurso o unas variables editadas. **Ctrl/⌘ + Enter** en la expresión equivale a pulsar
«Usar expresión».

### Inputs

| Input | Tipo | Por defecto | Qué hace |
| --- | --- | --- | --- |
| `expression` | `string` | `''` | Expresión inicial |
| `resource` | `unknown` | `null` | Recurso inicial (se puede editar en el evaluador) |
| `environment` | `Record<string, unknown>` | `{}` | Variables de entorno iniciales (se pueden editar) |
| `showEnvironment` | `boolean` | `true` | Muestra el bloque de variables de entorno |
| `resourceDepth` | `number` | `Infinity` | Niveles del recurso desplegados al mostrarlo |
| `showActions` | `boolean` | `true` | Botones «Usar expresión» y «Cancelar» |
| `applyText` | `string` | `'Usar expresión'` | Texto del botón de aplicar |
| `cancelText` | `string` | `'Cancelar'` | Texto del botón de cancelar |

### Outputs

| Output | Valor | Cuándo |
| --- | --- | --- |
| `expressionChange` | `string` | Cada vez que cambia la expresión |
| `resourceChange` | `unknown` | Al aplicar un recurso editado (siempre JSON válido) |
| `environmentChange` | `Record<string, unknown>` | Al aplicar variables editadas (siempre un objeto) |
| `evaluated` | `FhirPathEvaluation` | Tras cada evaluación: `{ result, error, timeMs }` |
| `apply` | `string` | Al pulsar «Usar expresión»: la expresión actual |
| `cancel` | `void` | Al pulsar «Cancelar» |

### Métodos

`evaluate()`: evalúa al momento, sin esperar al retardo.

## Variables de entorno

Las variables son un objeto JSON; cada clave se usa en la expresión con `%`:

```json
{
  "usuario": "roberto",
  "hoy": "2026-12-11",
  "pacienteRef": "Patient/example"
}
```

```text
Patient.id = %pacienteRef.substring(8)
```

En el evaluador se ven con el visor JSON y se editan con «Editar». En la cabecera aparecen
sus nombres (`%usuario · %hoy · %pacienteRef`). Si lo que se aplica no es un objeto, se
muestra un aviso y no se aplica.

Para recordarlas entre sesiones, guarda lo que emite `environmentChange` (por ejemplo en
`localStorage`) y pásalo de nuevo en `[environment]`.

## Estilos

Variables CSS. Por defecto usan las del tema de PrimeNG si existen.

| Variable | Para |
| --- | --- |
| `--fpe-font-family` | Fuente de la expresión y los errores |
| `--fpe-color-primary` | Botones y enlaces |
| `--fpe-color-muted` | Textos secundarios |
| `--fpe-color-error` | Errores |
| `--fpe-color-border` | Bordes |
| `--fpe-color-bg`, `--fpe-color-bg-alt` | Fondos |

El recurso, las variables y el resultado usan `@robequiron/json-viewer`: sus variables
`--jv-*` también se aplican.

## Compilar y publicar

```bash
npm run build:fhirpath-evaluator           # → dist/fhirpath-evaluator
npm run publish:fhirpath-evaluator:check   # simula la publicación
npm run publish:fhirpath-evaluator         # publica (publica antes @robequiron/json-viewer)
```

## Licencia

MIT © robequiron
