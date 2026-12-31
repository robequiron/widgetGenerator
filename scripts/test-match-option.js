// Comprueba qué opción de una propiedad de varios tipos (oneOf) corresponde a cada valor: `npm test`.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const typescript = require('typescript');

// Carga los .ts de la librería sin compilarla: son funciones que no dependen de Angular.
require.extensions['.ts'] = (module, fileName) => {
  const { outputText } = typescript.transpileModule(fs.readFileSync(fileName, 'utf8'), {
    compilerOptions: { module: typescript.ModuleKind.CommonJS, target: typescript.ScriptTarget.ES2022 },
  });
  module._compile(outputText, fileName);
};
const libraryFolder = path.join(__dirname, '../projects/widget-config-generator/src/lib/core');
const { matchOption, createDefault } = require(path.join(libraryFolder, 'schema-utils.ts'));
const { buildTree } = require(path.join(libraryFolder, 'tree-builder.ts'));

const text = { type: 'string' };
const config = { type: 'object', properties: { title: text, visible: { type: 'boolean' }, header: { type: 'object', properties: {} } } };
const tabs = { type: 'array', items: { type: 'object', properties: { titleTab: text } } };
const section = {
  type: 'object',
  properties: { titleSection: text, visible: { type: 'boolean' }, config, permissions: { type: 'array', items: text } },
};
const options = [config, tabs, section];
const [CONFIG, TABS, SECTION] = [0, 1, 2];

/** Comprueba la opción que corresponde a un valor, con otra elegida en el selector o sin ninguna. */
function check(name, value, chosen, expected, someOptions = options) {
  assert.strictEqual(someOptions.indexOf(matchOption(someOptions, value, chosen)), expected, name);
}

// El fallo: al elegir la sección, su valor inicial se tomaba por el de la primera opción.
check('valor inicial de la sección', createDefault({}, section), SECTION, SECTION);
check('valor inicial de config', createDefault({}, config), CONFIG, CONFIG);
check('sección vacía', {}, SECTION, SECTION);
check('propiedad que está en las dos', { visible: true }, SECTION, SECTION);
check('sección de un JSON abierto', { titleSection: 'Datos', visible: true }, undefined, SECTION);
check('config de un JSON abierto', { title: 'Datos' }, undefined, CONFIG);
check('el valor manda sobre lo elegido', { title: 'Datos' }, SECTION, CONFIG);
check('lista', [{ titleTab: 'Uno' }], SECTION, TABS);
check('sin nada que decida, la primera', {}, undefined, CONFIG);

const typedOptions = ['texto', 'fecha'].map((type) => ({ type: 'object', properties: { type: { const: type } } }));
check('por const', { type: 'fecha' }, 0, 1, typedOptions);
const simpleOptions = [text, { type: 'string', pattern: '^#' }, { type: 'boolean' }];
check('dos textos', '#a', 1, 1, simpleOptions);
check('otro tipo', true, 1, 2, simpleOptions);

// El árbol tiene que abrir la misma opción que está marcada en el formulario.
const root = { type: 'object', properties: { config: { oneOf: options } } };
const [tree] = buildTree(root, { config: { visible: true } }, new Set(), new Map([['#/config', SECTION]]));
assert.ok(tree.children[0].children.some((child) => child.key === '#/config/permissions'), 'árbol de la sección');

console.log('Opciones de varios tipos: correcto');
