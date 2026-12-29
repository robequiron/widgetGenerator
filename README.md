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
```

> En desarrollo, la demo importa la librería **desde el código fuente** (`paths` en `tsconfig.json`),
> así cualquier cambio en la librería se ve al momento con `npm start`. Para consumir la librería
> empaquetada, cambia ese `paths` a `dist/widget-config-generator`.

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
| `array` con `items.oneOf` | **+** abre un menú con cada tipo | un botón por tipo |

Validaciones que pasan al formulario: `required`, `minLength`, `maxLength`, `minimum`, `maximum`, `pattern`.
Además, Ajv valida el JSON completo: los nodos con errores salen en rojo y el detalle está en «Ver JSON».

### Palabra clave `x-ui` (solo interfaz, Ajv la ignora)

| Clave | Para qué |
|---|---|
| `label` | texto del nodo o del campo |
| `icon` | icono de PrimeIcons (`"pi pi-table"`) |
| `addLabel` | texto del botón «+» de un array |
| `labelFrom` | propiedad(es) del elemento que se muestran como etiqueta (`["type", "fhirPath"]`) |
| `control` | control especial: `"keyValue"`, `"textarea"`, `"fhirpath"` o `"translationKey"` |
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
