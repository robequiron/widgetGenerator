import { JV_TEXTS_ES, jvFormat } from './json-viewer.i18n';
import { DuplicateKey, DuplicateKeyLevel, JvTextError } from './models/json-check.model';
import { JvNode } from './models/node.model';
import { JvHighlightSegment, JvTextPart } from './models/search.model';
import { JvTexts } from './models/texts.model';

/**
 * Utilidades del visor JSON: funciones puras (no dependen de Angular ni del
 * componente) que convierten un valor JSON en el árbol de bloques que pinta
 * JsonViewerComponent.
 */

/** Clave de la raíz. Las rutas siguen JSON Pointer: "#", "#/config", "#/config/columns/0". */
export const JV_ROOT_KEY = '#';

/** Escapa un segmento de ruta según JSON Pointer (RFC 6901): "~" → "~0", "/" → "~1". */
export function escapeSegment(segment: string | number): string {
  return String(segment).replace(/~/g, '~0').replace(/\//g, '~1');
}

/**
 * Texto a mostrar y clase de color para un valor simple.
 * Ej.: "hola" → { display: '"hola"', cssClass: 'jv__string' }
 */
export function primitiveDisplay(value: unknown): { display: string; cssClass: string } {
  if (value === null || value === undefined) return { display: 'null', cssClass: 'jv__null' };
  switch (typeof value) {
    case 'string':
      return { display: JSON.stringify(value), cssClass: 'jv__string' };
    case 'number':
      return { display: String(value), cssClass: 'jv__number' };
    case 'boolean':
      return { display: String(value), cssClass: 'jv__boolean' };
    default:
      return { display: JSON.stringify(value), cssClass: '' };
  }
}

/**
 * Construye el árbol del visor. `lines` es el contador de líneas compartido por
 * toda la construcción: cada nodo toma una línea al abrirse y, si tiene hijos,
 * otra al cerrarse, igual que en JSON.stringify(valor, null, 2).
 */
export function buildNode(
  value: unknown,
  pointer: string,
  name: string | null,
  index: number | null,
  depth: number,
  last: boolean,
  lines: { next: number }
): JvNode {
  const isArray = Array.isArray(value);
  const isObject = !isArray && value !== null && typeof value === 'object';
  const node: JvNode = {
    pointer,
    name,
    index,
    kind: isArray ? 'array' : isObject ? 'object' : 'primitive',
    depth,
    count: 0,
    display: '',
    cssClass: '',
    children: [],
    last,
    line: lines.next++,
    closeLine: 0
  };
  if (isArray) {
    const items = value as unknown[];
    node.count = items.length;
    node.children = items.map((item, i) =>
      buildNode(item, `${pointer}/${i}`, null, i, depth + 1, i === items.length - 1, lines)
    );
  } else if (isObject) {
    const entries = Object.entries(value as Record<string, unknown>);
    node.count = entries.length;
    node.children = entries.map(([key, item], i) =>
      buildNode(item, `${pointer}/${escapeSegment(key)}`, key, null, depth + 1, i === entries.length - 1, lines)
    );
  } else {
    Object.assign(node, primitiveDisplay(value));
  }
  // Los bloques con hijos ocupan una línea más para el cierre
  node.closeLine = node.kind !== 'primitive' && node.count > 0 ? lines.next++ : node.line;
  return node;
}

/**
 * Comprueba si un texto es JSON válido. Devuelve null si lo es o, si no,
 * un mensaje de una sola línea con la línea y la columna del error cuando
 * el navegador las da. Ej.: "JSON no válido (línea 4, columna 7): Unexpected token }"
 */
export function jsonSyntaxError(text: string, t: JvTexts = JV_TEXTS_ES): string | null {
  return jsonSyntaxIssue(text, t)?.message ?? null;
}

/** Como jsonSyntaxError, pero devuelve también la línea del error. */
export function jsonSyntaxIssue(text: string, t: JvTexts = JV_TEXTS_ES): JvTextError | null {
  try {
    JSON.parse(text);
    return null;
  } catch (e) {
    const raw = e instanceof Error ? e.message : String(e);
    // Los navegadores dan la ubicación de dos formas: "(line 2 column 10)" o "at position 11"
    const lineCol = /line (\d+) column (\d+)/.exec(raw);
    const position = /position (\d+)/.exec(raw);
    let line: number | null = null;
    let column: number | null = null;
    if (lineCol) {
      line = Number(lineCol[1]);
      column = Number(lineCol[2]);
    } else if (position) {
      const before = text.slice(0, Number(position[1]));
      line = before.split('\n').length;
      column = before.length - before.lastIndexOf('\n');
    }
    const where = line !== null && column !== null ? jvFormat(t.location, { line, column }) : '';
    // Mensaje limpio: sin la ubicación repetida y en una sola línea
    const message = raw
      .replace(/\s*in JSON at position \d+.*$/s, '')
      .replace(/\s*\(line \d+ column \d+\)/, '')
      .replace(/\s+/g, ' ')
      .trim();
    const detail = message.length > 80 ? message.slice(0, 77) + '…' : message;
    return { message: jvFormat(t.invalidJson, { location: where, detail }).replace(/\s+:/, ':'), line };
  }
}

/**
 * Busca claves repetidas en un mismo objeto. JSON.parse las acepta sin avisar
 * y se queda con la última, así que la primera se perdería sin que nadie lo note.
 * Recorre el texto carácter a carácter llevando, por cada objeto abierto,
 * el conjunto de claves que ya han aparecido. Supone que el texto es JSON válido.
 */
export function findDuplicateKeys(text: string): DuplicateKey[] {
  const stack: DuplicateKeyLevel[] = [];
  const found: DuplicateKey[] = [];
  let line = 1;
  let lineStart = 0;

  const currentPath = (): string =>
    stack
      .map(level => level.label)
      .filter(Boolean)
      .join('.')
      .replace(/\.\[\]/g, '[]');

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\n') {
      line++;
      lineStart = i + 1;
    } else if (ch === '{' || ch === '[') {
      const parent = stack[stack.length - 1];
      const label = !parent ? '' : parent.isObject ? parent.lastKey : '[]';
      stack.push({ isObject: ch === '{', keys: new Set(), label, lastKey: '' });
    } else if (ch === '}' || ch === ']') {
      stack.pop();
    } else if (ch === '"') {
      // Lee la cadena completa respetando los escapes (\" no la cierra)
      const start = i;
      let value = '';
      for (i++; i < text.length && text[i] !== '"'; i++) {
        if (text[i] === '\\') {
          value += text[i] + text[i + 1];
          i++;
        } else {
          value += text[i];
        }
      }
      // Es una clave si lo siguiente (sin espacios) son ":" y estamos en un objeto
      let next = i + 1;
      while (next < text.length && /\s/.test(text[next])) next++;
      const level = stack[stack.length - 1];
      if (text[next] === ':' && level?.isObject) {
        const key = JSON.parse(`"${value}"`) as string;
        if (level.keys.has(key)) {
          found.push({ key, path: currentPath(), line, column: start - lineStart + 1 });
        }
        level.keys.add(key);
        level.lastKey = key;
      }
    }
  }
  return found;
}

/** Mensaje para las claves repetidas, o null si no hay ninguna. */
export function duplicateKeysError(text: string, t: JvTexts = JV_TEXTS_ES): string | null {
  return duplicateKeysIssue(text, t)?.message ?? null;
}

/** Como duplicateKeysError, pero devuelve también la línea de la primera clave repetida. */
export function duplicateKeysIssue(text: string, t: JvTexts = JV_TEXTS_ES): JvTextError | null {
  const duplicates = findDuplicateKeys(text);
  // Sin claves repetidas no hay error
  if (!duplicates.length) return null;
  const [first] = duplicates;
  return {
    message: jvFormat(t.duplicateKey, {
      key: first.key,
      path: first.path ? jvFormat(t.inPath, { path: first.path }) : '',
      location: jvFormat(t.location, { line: first.line, column: first.column }),
      more: duplicates.length > 1 ? jvFormat(t.andMore, { count: duplicates.length - 1 }) : ''
    }),
    line: first.line
  };
}

/** Segmentos de un puntero "#/config/columns/0" → ["config", "columns", "0"]. */
export function pointerSegments(pointer: string): string[] {
  return pointer
    .slice(JV_ROOT_KEY.length)
    .split('/')
    .filter(Boolean)
    .map(segment => segment.replace(/~1/g, '/').replace(/~0/g, '~'));
}

/** Valor del JSON en un puntero ("#" es la raíz). */
export function valueAtPointer(value: unknown, pointer: string): unknown {
  let current = value;
  for (const segment of pointerSegments(pointer)) {
    if (current === null || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

/**
 * Ruta legible de un puntero, como se escribiría en JavaScript:
 * "#/config/columns/0/fhir-path" → config.columns[0]["fhir-path"]. La raíz es "$".
 */
export function readablePath(value: unknown, pointer: string): string {
  let out = '';
  let current = value;
  for (const segment of pointerSegments(pointer)) {
    if (Array.isArray(current)) {
      out += `[${segment}]`;
    } else if (/^[A-Za-z_$][\w$]*$/.test(segment)) {
      out += out ? `.${segment}` : segment;
    } else {
      out += `[${JSON.stringify(segment)}]`;
    }
    current = current && typeof current === 'object' ? (current as Record<string, unknown>)[segment] : undefined;
  }
  return out || '$';
}

/** Parte el texto en trozos que coinciden (sin distinguir mayúsculas) y que no. */
export function splitMatches(text: string, query: string): JvTextPart[] {
  const parts: JvTextPart[] = [];
  const lower = text.toLowerCase();
  const q = query.toLowerCase();
  let from = 0;
  for (let at = lower.indexOf(q); q && at >= 0; at = lower.indexOf(q, at + q.length)) {
    if (at > from) parts.push({ text: text.slice(from, at), match: false });
    parts.push({ text: text.slice(at, at + q.length), match: true });
    from = at + q.length;
  }
  if (from < text.length) parts.push({ text: text.slice(from), match: false });
  return parts;
}

/** Partes del texto JSON y su clase de color: clave, texto, número, booleano, null o puntuación. */
const JSON_TOKEN = /("(?:\\.|[^"\\\n])*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false)\b|\b(null)\b|([{}[\],:])/g;

/**
 * Trozos coloreados de un texto JSON para pintarlos detrás del área de texto en modo edición,
 * con las coincidencias de la búsqueda marcadas. La coincidencia número `currentMatch`
 * (desde 0) va marcada como actual.
 * Funciona también con JSON a medio escribir: lo que no reconoce queda sin color.
 */
export function highlightJson(text: string, query: string, currentMatch: number): { segments: JvHighlightSegment[]; matchCount: number } {
  // Rangos de las coincidencias en el texto completo
  const ranges: [number, number][] = [];
  const needle = query.trim().toLowerCase();
  if (needle) {
    const haystack = text.toLowerCase();
    for (let at = haystack.indexOf(needle); at >= 0; at = haystack.indexOf(needle, at + needle.length)) {
      ranges.push([at, at + needle.length]);
    }
  }

  // Trozos del texto con su clase de color
  const pieces: { start: number; end: number; cssClass: string }[] = [];
  let position = 0;
  for (const token of text.matchAll(JSON_TOKEN)) {
    const start = token.index ?? 0;
    if (start > position) pieces.push({ start: position, end: start, cssClass: '' });
    if (token[1] !== undefined) {
      const stringEnd = start + token[1].length;
      pieces.push({ start, end: stringEnd, cssClass: token[2] !== undefined ? 'jv__key' : 'jv__string' });
      if (token[2] !== undefined) pieces.push({ start: stringEnd, end: start + token[0].length, cssClass: 'jv__punct' });
    } else {
      const cssClass = token[3] !== undefined ? 'jv__number' : token[4] !== undefined ? 'jv__boolean'
        : token[5] !== undefined ? 'jv__null' : 'jv__punct';
      pieces.push({ start, end: start + token[0].length, cssClass });
    }
    position = start + token[0].length;
  }
  if (position < text.length) pieces.push({ start: position, end: text.length, cssClass: '' });

  // Cada trozo, partido por los límites de las coincidencias
  const segments: JvHighlightSegment[] = [];
  let rangeIndex = 0;
  for (const piece of pieces) {
    let cursor = piece.start;
    while (cursor < piece.end) {
      while (rangeIndex < ranges.length && ranges[rangeIndex][1] <= cursor) rangeIndex++;
      const range = ranges[rangeIndex];
      let segmentEnd = piece.end;
      let isMatch = false;
      if (range && range[0] <= cursor) {
        isMatch = true;
        segmentEnd = Math.min(piece.end, range[1]);
      } else if (range && range[0] < piece.end) {
        segmentEnd = range[0];
      }
      segments.push({
        text: text.slice(cursor, segmentEnd),
        cssClass: piece.cssClass,
        match: isMatch,
        current: isMatch && rangeIndex === currentMatch,
      });
      cursor = segmentEnd;
    }
  }
  // Un salto final necesita un carácter detrás para ocupar su línea, igual que en el textarea
  segments.push({ text: '\n ', cssClass: '', match: false, current: false });
  return { segments, matchCount: ranges.length };
}
