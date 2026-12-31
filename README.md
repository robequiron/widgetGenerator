# Generador de widgets (Angular 15 + PrimeNG 15)

Generador genérico de la configuración JSON de los widgets. **Todo sale de un JSON Schema**:
el árbol de la izquierda y los formularios de la derecha se pintan leyendo el esquema, así que
para añadir propiedades nuevas solo se edita el JSON, sin tocar código.

## Arrancar

Requiere **Node 16.14+ o 18.10+** (Angular 15 no admite Node 20 ni posteriores).

```bash
npm install
npm start            # http://localhost:4201
```

Otros comandos:

```bash
npm run build:lib    # empaqueta la librería en dist/widget-config-generator
npm run build        # compila la demo
npm test             # comprueba qué opción de un oneOf corresponde a cada valor
```

> En desarrollo, la demo importa la librería **desde el código fuente** (`paths` en `tsconfig.json`),
> así cualquier cambio en la librería se ve al momento con `npm start`. Para consumir la librería
> empaquetada, cambia ese `paths` a `dist/widget-config-generator`.

## Barra de arriba

Los menús y los controles van en una sola línea. Si la ventana es estrecha, lo que no cabe pasa a la siguiente.

| Menú | Opciones |
| --- | --- |
| **Archivo** | **Nueva configuración** (pregunta antes, porque se pierde la actual). En la aplicación de escritorio, también **Abrir configuración…**, **Guardar y recargar**, **Cargar esquema…** y **Usar el esquema de la aplicación** |
| **Ver** | **Modo oscuro**, que se recuerda para la próxima vez, y **Recargar vista previa** |
| **Ayuda** | **Ayuda general**, con el manual del programa, y **Acerca de**, con la versión y el autor |

A su derecha están **Aplicar** (solo en la aplicación de escritorio), la dirección de la vista previa, la hora del último
guardado, si la configuración es válida y, en la aplicación de escritorio, el esquema y la configuración abiertos.

- **Aplicar** (Ctrl/⌘ + S) escribe la configuración en el fichero abierto con **Archivo > Abrir configuración…** y recarga la
  vista previa. Si no hay ninguno abierto, no guarda nada.
- El modo oscuro cambia el tema de PrimeNG (`lara-light-blue` o `lara-dark-blue`). La vista previa no cambia: sus colores son
  los de la aplicación que pinta el widget.
- El texto de la ayuda está en `projects/demo/src/app/help-manual/help-sections.ts`. La versión de **Acerca de** es la de
  `electron/package.json`.

En la librería, `wg-widget-generator` admite contenido propio en su barra con `wgToolbarStart` (al principio) y
`wgToolbarEnd` (al final). Con `title=""` no se muestra el título y con `[showNew]="false"` se quita el botón **Nueva**; la
aplicación puede ofrecerlo por su cuenta con el método `newConfig()`.

## Aplicación de escritorio

La misma demo, como aplicación de Electron. No necesita conexión ni servidor.

| Comando | Qué hace |
| --- | --- |
| `npm run electron:start` | Compila la demo y la abre en una ventana de escritorio |
| `npm run electron:dist` | Crea los `.dmg` para Mac con Intel (`x64`) y con Apple Silicon (`arm64`); solo se puede hacer en un Mac |
| `npm run electron:dist:win` | Crea el instalador y la versión portable para Windows (`x64`); también funciona desde un Mac |

- Electron necesita **Node 22.12 o posterior**. La demo también se compila bien con Node 24, aunque Angular 15 avise de que no
  es una versión compatible.
- Los instaladores quedan en `release/`. La primera vez se descarga Electron.
- **Archivo > Cargar esquema…** abre el fichero principal del esquema, por ejemplo `widget.schema.json`. Los ficheros a
  los que hace referencia se leen solos, pero tienen que estar en su misma carpeta o en una de dentro.
- El fichero elegido se recuerda la próxima vez, y se lee del disco: si lo cambias, vuelve a cargarlo, sin compilar. Cada
  esquema, por su nombre de fichero, recuerda su propia configuración.
- **Archivo > Usar el esquema de la aplicación** vuelve al incluido: los de `projects/demo/src/assets/schemas/` que había al
  compilar. Si cambias uno de esos, ejecuta otra vez el comando.
- La configuración se guarda sola en la aplicación, aparte de la del navegador. **Descargar** pregunta dónde guardar el JSON.
- No está firmada con un certificado, así que al abrirla en otro ordenador Mac y Windows avisan de que el desarrollador no
  es de confianza.

El proceso principal está en `electron/main.js`, el menú en `electron/menu.js`, el
esquema cargado en `electron/schema-file.js` y la configuración de los instaladores en
`electron-builder.json`. El icono está en `electron/icons/`: `icon.icns` para Mac, `icon.ico` para Windows y `icon.png` para
el Dock con `electron:start`. Se han sacado de los tres `.svg` de esa carpeta.

En Mac, `electron:start` abre una copia de Electron con el nombre y el icono de la aplicación, para que el Dock no ponga
«Electron». La hace `scripts/electron-start.js` y la guarda en `node_modules/.cache/electron-app`.

## Estructura

```
projects/
├── widget-config-generator/          ← la librería
│   └── src/lib/
│       ├── models/                   ← tipos: JsonSchema + x-ui, nodos del árbol, campos
│       ├── core/                     ← lógica pura (sin Angular): rutas, $ref, árbol, valores por defecto
│       ├── services/
│       │   ├── widget-config.store.ts        ← ÚNICO modelo del JSON (los dos paneles leen/escriben aquí)
│       │   └── schema-validation.service.ts  ← validación con Ajv (draft 2020-12)
│       └── components/
│           ├── widget-generator/     ← contenedor: barra + p-splitter + diálogo JSON
│           ├── config-tree/          ← panel izquierdo (p-tree, "+" y papelera)
│           ├── node-editor/          ← panel derecho (formulario generado)
│           └── key-value-editor/     ← editor de objetos propiedad-valor
└── demo/
    └── src/app/schemas/widget.schema.json   ← EL ESQUEMA (lo que vas ampliando)
```

## Cómo se interpreta el esquema

| En el esquema | En el árbol | En el panel derecho |
|---|---|---|
| `string`, `integer`, `number`, `boolean` | — (no es nodo) | campo del formulario del objeto padre |
| `enum` | — | `p-dropdown` |
| `const` | — | campo de solo lectura |
| `object` con `properties` | nodo | campos simples + accesos a sus hijos |
| `object` con `additionalProperties` (o `x-ui.control: "keyValue"`) | nodo | editor de pares propiedad-valor; las listas y los objetos de sus `properties` van debajo, cada uno con su formulario |
| `array` | nodo con **+** | lista de elementos + botón añadir |
| `array` de textos o números con `enum` o `examples` en `items` | — | autocompletado para ir añadiendo valores (ver abajo) |
| `array` con `items.oneOf` | **+** abre un menú con cada tipo | un botón por tipo |

Validaciones que pasan al formulario: `required`, `minLength`, `maxLength`, `minimum`, `maximum`, `pattern`.

Un `allOf` con varias partes, por ejemplo dos `$ref`, se edita como un solo objeto con las propiedades de todas.

En una propiedad de varios tipos (`oneOf`), el valor va con la opción de su tipo. Entre varios objetos, con la que tiene sus mismos
`const` o, si no, con la que conoce más de sus propiedades. Si encaja igual en varias, vale la elegida en el selector.

Las reglas `if` / `then` / `else` (sueltas o en `allOf`) hacen obligatorias (`required`) u ocultan (`false`) otras propiedades del
mismo objeto. La condición puede mirar el valor (`const`, `enum`), solo si la propiedad está puesta (`required`), o lo contrario (`not`).
También se aplican dentro del objeto elegido en una propiedad de varios tipos (`oneOf`).
Se aplican igual en los objetos que aún no están en el JSON, porque su formulario ya se ve.
Además, Ajv valida el JSON completo: los nodos con errores salen en rojo y el detalle está en «Ver JSON».

### Listas con valores preconfigurados

```json
"permissions": { "type": "array", "items": { "type": "string", "examples": ["leer", "crear"] } }
```

La lista se edita en el formulario de su objeto. El desplegable ofrece los valores que faltan por añadir y se filtra al escribir.

- Con `examples` son **sugerencias**: si escribes otro valor y pulsas **Enter**, también se añade.
- Con `enum` solo se pueden elegir los de la lista.
- `x-ui.enumLabels` pone un texto legible a cada valor. `minItems` y `maxItems` avisan debajo del campo.
- Vale para `string`, `number` e `integer`. Un `array` sin `enum` ni `examples` sigue siendo un nodo del árbol.

### Palabra clave `x-ui` (solo interfaz, Ajv la ignora)

| Clave | Para qué |
|---|---|
| `label` | texto del nodo o del campo |
| `icon` | icono de PrimeIcons (`"pi pi-table"`) |
| `addLabel` | texto del botón «+» de un array |
| `labelFrom` | propiedad(es) del elemento que se muestran como etiqueta (`["type", "fhirPath"]`) |
| `control` | control especial: `"keyValue"`, `"textarea"`, `"fhirpath"` o `"translationKey"` |
| `i18nPath` | con `"translationKey"`, ruta con puntos hasta el objeto de los idiomas (`"config.i18n"`). Los nombres de la ruta pueden llevar puntos: se buscan en el esquema |
| `keyLabel` / `valueLabel` | cabeceras del editor de pares |
| `placeholder` | texto de ayuda del input |
| `enumLabels` | etiquetas legibles para los valores de un enum |
| `order` | orden de aparición |
| `hidden` | ocultar la propiedad |

Un `$ref` puede llevar `x-ui` al lado para sobrescribir solo la interfaz:

```json
"criteriaShare": { "$ref": "#/$defs/keyValueMap", "x-ui": { "label": "Criteria share" } }
```

## Ejemplos de ampliación (solo JSON)

**Nueva propiedad en `config`** → añádela en `$defs.config.properties`:

```json
"showHeader": { "type": "boolean", "default": true, "x-ui": { "label": "Mostrar cabecera" } }
```

**Varios tipos de columna** (normal, agrupada…) → cambia el `items` de `columns` por un `oneOf`
y distingue cada tipo con una propiedad `const`:

```json
"columns": {
  "type": "array",
  "items": { "oneOf": [ { "$ref": "#/$defs/column" }, { "$ref": "#/$defs/groupedColumn" } ] }
}
```

```json
"groupedColumn": {
  "type": "object",
  "title": "Columna agrupada",
  "properties": {
    "kind": { "const": "grouped" },
    "columns": { "type": "array", "items": { "$ref": "#/$defs/column" } }
  },
  "required": ["kind"]
}
```

El **+** de «Columnas» pasará a mostrar un menú con «Columna» y «Columna agrupada».

## Estado actual del esquema

Hecho:
- `extraInputComponent`: objeto propiedad-valor (valores de texto)
- `config.urlShare`: string
- `config.criteriaShare`, `config.firstPathParams`: objetos propiedad-valor
- `config.elementsPerPage`, `config.elementsPerPageShare`: entero ≥ 1, por defecto 5
- `config.columns[].columnField[]`: `type` (normal | day | icon | label), `fhirPath`, `fhirPathCondition`

Pendiente:
- Tipos de columna (agrupada / desagrupada)
- Filtros, acciones y acciones de título
- Confirmar los nombres exactos de las claves (se han supuesto en camelCase)
