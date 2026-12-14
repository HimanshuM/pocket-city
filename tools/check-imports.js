// npm run check: every name a module uses must be declared in it, imported, or a browser global; every import must
// exist in the file it's imported from (./index.js: in any module). A missed import otherwise only shows as an
// error when that bit of code first runs.
import fs from 'node:fs';
import * as acorn from 'acorn';
import * as es from 'eslint-scope';

const ROOT = new URL('..', import.meta.url).pathname;
const files = [...fs.readFileSync(ROOT + 'js/index.js', 'utf8').matchAll(/from '\.\/([^']+)'/g)].map(m => 'js/' + m[1]);
const BROWSER = new Set([...Object.getOwnPropertyNames(globalThis), 'window', 'document', 'navigator', 'localStorage',
  'sessionStorage', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame', 'AudioContext', 'webkitAudioContext',
  'Image', 'HTMLCanvasElement', 'innerWidth', 'innerHeight', 'devicePixelRatio', 'location', 'matchMedia', 'getComputedStyle',
  'screen', 'history', 'ResizeObserver', 'KeyboardEvent', 'PointerEvent', 'OffscreenCanvas', 'ImageData', 'Path2D',
  'visualViewport', 'pocketCity', 'alert', 'addEventListener', 'indexedDB']);
const mods = {}, exportsOf = {};
for (const f of files) {
  const src = fs.readFileSync(ROOT + f, 'utf8');
  const ast = acorn.parse(src, {ecmaVersion: 2022, sourceType: 'module', locations: true, ranges: true});
  mods[f] = {ast, scope: es.analyze(ast, {ecmaVersion: 2022, sourceType: 'module'})};
  exportsOf[f] = new Set();
  for (const n of ast.body) if (n.type === 'ExportNamedDeclaration') for (const s of n.specifiers) exportsOf[f].add(s.exported.name);
}
const all = new Set(files.flatMap(f => [...exportsOf[f]]));
let bad = 0;
// two modules exporting the same name: js/index.js's export * leaves it out silently (and window, js/globals.js)
{const owner = {};for (const f of files) for (const n of exportsOf[f]) {
  if (owner[n]) { bad++; console.log(`${f}  exports ${n}, and so does ${owner[n]}: index.js drops both (rename one)`); } else owner[n] = f; }}
for (const f of files) {
  const {ast, scope} = mods[f];
  for (const r of scope.globalScope.through) {
    const n = r.identifier.name;
    if (!BROWSER.has(n)) { bad++; console.log(`${f}:${r.identifier.loc.start.line}  ${n} is used but not declared or imported`); }
  }
  for (const n of ast.body) if (n.type === 'ImportDeclaration' && n.source.value.startsWith('./')) {
    // a plain script imported only for what it does (js/nwdata.js, shared with the map page): it need only exist
    if (!n.specifiers.length && !exportsOf['js/' + n.source.value.slice(2)]) {
      if (!fs.existsSync(ROOT + 'js/' + n.source.value.slice(2))) { bad++; console.log(`${f}:${n.loc.start.line}  imports ${n.source.value}, which doesn't exist`); }
      continue;
    }
    const from = 'js/' + n.source.value.slice(2), have = from === 'js/index.js' ? all : exportsOf[from];
    if (!have) { bad++; console.log(`${f}:${n.loc.start.line}  imports from ${n.source.value}, which isn't in js/index.js`); continue; }
    for (const s of n.specifiers) if (s.type === 'ImportSpecifier' && !have.has(s.imported.name)) {
      bad++; console.log(`${f}:${s.loc.start.line}  imports ${s.imported.name}, which ${n.source.value} doesn't export`);
    }
  }
}
console.log(bad ? `${bad} problem(s)` : `imports OK (${files.length} modules)`);
process.exit(bad ? 1 : 0);
