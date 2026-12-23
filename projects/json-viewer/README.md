# @robequiron/json-viewer

Visor de JSON para Angular 15, sin dependencias: plegado por bloques, resaltado de
sintaxis, números de línea, selección de claves, marcas de error y modo edición
opcional con detección de errores de sintaxis y de claves repetidas. Textos en
español e inglés, y traducible a cualquier idioma con un fichero JSON.

## Instalación

```bash
npm install @robequiron/json-viewer
```

```ts
import { JsonViewerModule } from '@robequiron/json-viewer';

@NgModule({
  imports: [JsonViewerModule]
})
export class AppModule {}
```

## Uso

```html
<jv-json-viewer [value]="config"></jv-json-viewer>
```

Con selección, errores y edición:

```html
<jv-json-viewer
  #viewer
  [value]="config"
  [selectedKey]="'#/config/columns/0'"
  [errorPointers]="errores"
  [editable]="true"
  (keySelect)="seleccionar($event)"
  (valueEdit)="config = $event"></jv-json-viewer>

<button (click)="viewer.edit()">Editar</button>
<button (click)="viewer.expandAll()">Expandir todo</button>
<button (click)="viewer.collapseAll()">Contraer todo</button>
```

Las claves usan el formato JSON Pointer con `#` delante: `#` es la raíz y
`#/config/columns/0` el primer elemento de `columns`.

### Inputs

| Input | Tipo | Por defecto | Qué hace |
| --- | --- | --- | --- |
| `value` | `unknown` | — | JSON que se muestra |
| `selectedKey` | `string \| null` | `null` | Bloque resaltado; se despliega su camino y se desplaza hasta él |
| `errorPointers` | `Set<string>` | vacío | Claves marcadas con error |
| `defaultDepth` | `number` | `2` | Niveles desplegados al empezar (0 = solo la raíz) |
| `showLineNumbers` | `boolean` | `true` | Números de línea, en lectura y en edición |
| `editable` | `boolean` | `false` | Permite pasar a modo edición con `edit()` |
| `searchable` | `boolean` | `true` | Buscador de claves y valores encima del JSON |
| `copyable` | `boolean` | `true` | Botones de copiar en cada línea, al pasar el ratón (activa o quita los dos) |
| `copyValue` | `boolean` | `true` | Botón «Copiar valor» |
| `copyPath` | `boolean` | `true` | Botón «Copiar ruta» |
| `actions` | `JvLineAction[]` | `[]` | Acciones propias en cada línea, al pasar el ratón (máximo 4) |
| `lang` | `string` | — | Idioma de los textos incluidos: `es` o `en` |
| `texts` | `Partial<JvTexts>` | — | Traducciones propias, completas o solo algunos textos |
| `emptyText`, `keyTitle`, `applyText`, `cancelText` | `string` | del idioma | Cambian un texto concreto |

### Outputs

| Output | Valor | Cuándo |
| --- | --- | --- |
| `keySelect` | `string` | Al pulsar una clave: su puntero (`#/config/columns`) |
| `valueEdit` | `unknown` | Al aplicar un JSON editado y válido |
| `editingChange` | `boolean` | Al entrar (`true`) o salir (`false`) del modo edición |
| `copied` | `JvCopyEvent` | Tras copiar: `{ pointer, kind: 'value' \| 'path', text }` |
| `lineAction` | `JvLineActionEvent` | Al pulsar una acción propia: `{ action, pointer, path, key, value }` |

### Métodos

`edit()`, `cancelEdit()`, `applyEdit()`, `expandAll()`, `collapseAll()`, `search(texto)`,
`goToMatch(1 | -1)`.

### Buscador

Busca el texto en las claves y en los valores, sin distinguir mayúsculas. Resalta las
coincidencias, abre los bloques que las contienen (sin cambiar lo que el usuario había
plegado) y muestra la posición: «2 de 5». **Enter** va al siguiente resultado,
**Mayús + Enter** al anterior y **Esc** borra la búsqueda. Al cambiar el JSON, los
resultados se recalculan.

### Copiar

Al pasar el ratón por una línea aparecen dos botones, que se activan por separado con
`[copyValue]` y `[copyPath]` (o los dos a la vez con `[copyable]`):

- **Copiar valor**: un texto se copia tal cual; un número, booleano, objeto o array,
  como JSON formateado.
- **Copiar ruta**: la ruta como se escribiría en JavaScript, p. ej.
  `config.columns[0]["fhir-path"]`.

Funciona también sin HTTPS (usa un método alternativo si el navegador no deja usar el
portapapeles).

### Acciones propias

Además de copiar, cada línea puede tener **hasta 4 acciones propias** (`JV_MAX_LINE_ACTIONS`),
que aparecen al pasar el ratón, después de los botones de copiar. Si se pasan más, se usan las
4 primeras y se avisa en la consola. El visor no hace nada con ellas: al pulsar una emite
`lineAction` con la acción y los datos de la línea, y quien lo usa decide qué hacer.

```ts
import { JvLineAction, JvLineActionEvent } from '@robequiron/json-viewer';

actions: JvLineAction[] = [
  // Solo en los textos (valores): p. ej. abrir el fichero al que apunta "prop:x.json"
  { name: 'openFile', icon: 'pi pi-external-link', title: 'Abrir fichero', kinds: ['primitive'] },
  // En objetos y arrays: crear un fichero nuevo con ese bloque
  { name: 'newFile', icon: 'pi pi-file-plus', title: 'Nuevo fichero con este bloque', kinds: ['object', 'array'] },
  // Solo en la propiedad "visible": cambiar su valor a true/false
  { name: 'toggleBoolean', icon: 'pi pi-eye', title: 'Cambiar a true/false', kinds: ['primitive'], keys: ['visible'] },
];

onLineAction(event: JvLineActionEvent): void {
  // event = { action: { name: 'newFile', … }, pointer: '#/config/columns', path: 'config.columns',
  //           key: 'columns', value: [ … ] }
}
```

```html
<jv-json-viewer [value]="json" [actions]="actions" (lineAction)="onLineAction($event)"></jv-json-viewer>
```

| Campo de `JvLineAction` | Qué hace |
| --- | --- |
| `name` | Identificador; llega en el evento para saber cuál se pulsó |
| `icon` | Clases del icono de la librería que use la aplicación (p. ej. PrimeIcons: `pi pi-file`) |
| `text` | Texto del botón, si no hay icono o además de él |
| `title` | Ayuda al pasar el ratón (si falta, se usa `text` o `name`) |
| `kinds` | Solo en esos tipos de línea: `object`, `array`, `primitive`. Sin indicar, en todas |
| `keys` | Solo en las propiedades con esos nombres (distingue mayúsculas). Sin indicar, en todas. Ej.: `['visible']` |
| `showOnRoot` | `true` para mostrarla también en la primera línea (la raíz). Por defecto no |

Las acciones se muestran aunque `[copyable]` esté a `false`.

## Tramos señalados (`regions`)

`[regions]` marca bloques del JSON con un **fondo gris** (y una raya a la izquierda) y pone en su primera línea una **etiqueta** que se puede pulsar. Sirve, por ejemplo, para indicar que un bloque viene de otro fichero. Los tramos se pueden anidar: el fondo se suma y se ve más oscuro. Al pulsar la etiqueta se emite `regionSelect` con el tramo.

```ts
import { JvRegion } from '@robequiron/json-viewer';

json = { defaultAction: true, actions: [{ label: 'ver' }] };
regions: JvRegion[] = [
  { pointer: '#/actions', label: 'widget.actions.json', title: 'Viene de widget.actions.json', data: 'id-del-nodo' },
];

onRegionSelect(region: JvRegion): void {
  // region.data → 'id-del-nodo': abrir ese fichero
}
```

```html
<jv-json-viewer [value]="json" [regions]="regions" (regionSelect)="onRegionSelect($event)"></jv-json-viewer>
```

| Campo de `JvRegion` | Qué hace |
| --- | --- |
| `pointer` | Puntero del bloque (`#/actions`, `#/columns/0`) |
| `label` | Texto de la etiqueta |
| `title` | Ayuda al pasar el ratón |
| `data` | Dato libre que vuelve en `regionSelect` |

Colores: `--jv-color-region` (fondo) y `--jv-color-region-border` (raya y borde de la etiqueta).

En modo edición: **Ctrl/⌘ + Enter** aplica, **Esc** cancela y **Tab** inserta dos espacios.
No se puede aplicar un JSON con errores de sintaxis ni con claves repetidas; la línea
del error se marca en rojo.

## Traducciones

Los textos están en ficheros JSON, uno por idioma, en `i18n/` dentro del paquete
(`node_modules/@robequiron/json-viewer/i18n/es.json` y `en.json`).

```json
{
  "empty": "Sin datos.",
  "selectKey": "Seleccionar",
  "items": { "one": "1 elemento", "other": "{count} elementos" },
  "properties": { "one": "1 propiedad", "other": "{count} propiedades" },
  "apply": "Aplicar",
  "cancel": "Cancelar",
  "valid": "JSON válido",
  "shortcuts": "Ctrl/⌘ + Enter aplica · Esc cancela",
  "location": "(línea {line}, columna {column})",
  "invalidJson": "JSON no válido {location}: {detail}",
  "duplicateKey": "Clave repetida «{key}»{path} {location}{more}",
  "inPath": " en {path}",
  "andMore": " (y {count} más)",
  "search": "Buscar clave o valor",
  "matchCount": "{current} de {count}",
  "noMatches": "Sin coincidencias",
  "previous": "Anterior (Mayús + Enter)",
  "next": "Siguiente (Enter)",
  "copyValue": "Copiar valor",
  "copyPath": "Copiar ruta",
  "copied": "Copiado"
}
```

- Los datos van en huecos entre llaves: `{count}`, `{line}`, `{column}`, `{key}`,
  `{path}`, `{more}`, `{location}`, `{detail}`, `{current}`. Se traducen los textos, nunca las
  claves ni los huecos.
- `items` y `properties` llevan singular (`one`) y plural (`other`).
- `{detail}` es el mensaje técnico del navegador y sale en su idioma.

### Elegir un idioma incluido

```html
<jv-json-viewer [value]="config" lang="en"></jv-json-viewer>
```

### Añadir un idioma (ejemplo: francés)

1. Copia `es.json` en tu aplicación como `assets/i18n/fr.json` y traduce los valores:

```json
{
  "empty": "Aucune donnée.",
  "selectKey": "Sélectionner",
  "items": { "one": "1 élément", "other": "{count} éléments" },
  "properties": { "one": "1 propriété", "other": "{count} propriétés" },
  "apply": "Appliquer",
  "cancel": "Annuler",
  "valid": "JSON valide",
  "shortcuts": "Ctrl/⌘ + Entrée applique · Échap annule",
  "location": "(ligne {line}, colonne {column})",
  "invalidJson": "JSON non valide {location} : {detail}",
  "duplicateKey": "Clé dupliquée « {key} »{path} {location}{more}",
  "inPath": " dans {path}",
  "andMore": " (et {count} de plus)",
  "search": "Rechercher une clé ou une valeur",
  "matchCount": "{current} sur {count}",
  "noMatches": "Aucun résultat",
  "previous": "Précédent (Maj + Entrée)",
  "next": "Suivant (Entrée)",
  "copyValue": "Copier la valeur",
  "copyPath": "Copier le chemin",
  "copied": "Copié"
}
```

2. Pásalo a todos los visores de la aplicación con el token `JV_TEXTS`
   (requiere `"resolveJsonModule": true` en el `tsconfig.json`):

```ts
import { JV_TEXTS } from '@robequiron/json-viewer';
import frTexts from '../assets/i18n/fr.json';

@NgModule({
  providers: [{ provide: JV_TEXTS, useValue: frTexts }]
})
export class AppModule {}
```

   O solo a un visor, con el input `texts`:

```ts
frTexts = frTexts;
```

```html
<jv-json-viewer [value]="config" [texts]="frTexts"></jv-json-viewer>
```

   También se puede cargar en tiempo de ejecución, sin importar el fichero:

```ts
this.http.get<JvTexts>('assets/i18n/fr.json').subscribe(texts => (this.frTexts = texts));
```

### Cambiar solo algunos textos

```html
<jv-json-viewer [texts]="{ apply: 'Guardar', empty: 'Nada que mostrar.' }"></jv-json-viewer>
```

Prioridad: `applyText`/`cancelText`/`emptyText`/`keyTitle` → `texts` → `lang` →
token `JV_TEXTS` → español.

### Utilidades exportadas

| Export | Qué es |
| --- | --- |
| `JvTexts`, `JvPlural` | Tipos de un fichero de traducción |
| `JV_TEXTS` | Token con los textos por defecto de la aplicación |
| `JV_TEXTS_ES`, `JV_TEXTS_EN`, `JV_I18N` | Textos incluidos |
| `jvFormat(texto, datos)` | Rellena los huecos: `jvFormat('{count} elementos', { count: 3 })` |
| `jvPlural(plural, n)` | Elige singular o plural |
| `valueAtPointer(json, puntero)` | Valor en un puntero: `valueAtPointer(json, '#/config/columns/0')` |
| `readablePath(json, puntero)` | Ruta legible: `config.columns[0].name` |

## Estilos

Los colores y la fuente se cambian con variables CSS. Por defecto usan las del tema de
PrimeNG si existen (`--primary-color`, `--surface-border`…).

| Variable | Para |
| --- | --- |
| `--jv-font-family` | Fuente monoespaciada |
| `--jv-color-key`, `--jv-color-string`, `--jv-color-number`, `--jv-color-boolean` | Resaltado de sintaxis |
| `--jv-color-muted` | Números de línea, resúmenes, puntuación |
| `--jv-color-primary` | Selección y foco |
| `--jv-color-selected`, `--jv-color-hover` | Fondo del bloque seleccionado y al pasar el ratón |
| `--jv-color-text-selection` | Fondo del texto seleccionado en el modo edición. Tiene que ser semitransparente (por defecto `rgba(59, 130, 246, 0.25)`): uno opaco tapa el texto |
| `--jv-color-error` | Errores |
| `--jv-color-match`, `--jv-color-match-current` | Resaltado de la búsqueda y del resultado actual |
| `--jv-color-border`, `--jv-color-badge`, `--jv-color-gutter` | Bordes, resúmenes plegados, fondo |

```css
jv-json-viewer {
  --jv-color-key: #9333ea;
  --jv-font-family: 'JetBrains Mono', monospace;
}
```

## Compilar

```bash
npm run build:json-viewer   # → dist/json-viewer (incluye i18n/*.json)
```

## Licencia

MIT © robequiron
