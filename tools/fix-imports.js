// npm run imports -- js/a.js js/b.js ...: rewrites those files' import lines from what they actually use, and makes
// every module's export list match its top-level names (a new function is importable straight away; a removed one
// drops out).
// Names from a file listed earlier in js/index.js come from that file; names from a later one come from ./index.js
// (so importing never changes the order modules run in).
import fs from 'node:fs';
import * as acorn from 'acorn';
import * as es from 'eslint-scope';

const ROOT = new URL('..', import.meta.url).pathname;
const files = [...fs.readFileSync(ROOT + 'js/index.js', 'utf8').matchAll(/from '\.\/([^']+)'/g)].map(m => 'js/' + m[1]);
const idx = Object.fromEntries(files.map((f, i) => [f, i]));
const parse = src => acorn.parse(src, {ecmaVersion: 2022, sourceType: 'module', locations: true, ranges: true});
const wrap = (head, names, tail) => {
  const lines = []; let cur = head;
  for (const n of names) { const add = (cur.endsWith('{') ? '' : ',') + n; if (cur.length + add.length > 118) { lines.push(cur + ','); cur = '  ' + n; } else cur += add; }
  lines.push(cur + tail); return lines.join('\n');
};
// every module's top-level names, and make sure they're all exported
const owner = {};
for (const f of files) {
  let src = fs.readFileSync(ROOT + f, 'utf8');
  const ast = parse(src), mod = es.analyze(ast, {ecmaVersion: 2022, sourceType: 'module'}).globalScope.childScopes[0];
  const names = mod.variables.map(v => v.name).filter(n => !mod.variables.find(v => v.name === n).defs.some(d => d.type === 'ImportBinding'));
  for (const n of names) owner[n] = f;
  const ex = ast.body.find(n => n.type === 'ExportNamedDeclaration' && !n.declaration && !n.source);
  const have = new Set(ex ? ex.specifiers.map(s => s.exported.name) : []);
  const keep = [...have].filter(n => names.includes(n));  // (names no longer declared drop out)
  if (names.some(n => !have.has(n)) || keep.length < have.size) {
    const list = wrap('export {', [...keep, ...names.filter(n => !have.has(n))], '};');
    src = ex ? src.slice(0, ex.range[0]) + list + src.slice(ex.range[1]) : src.replace(/\s*$/, '\n') + list + '\n';
    fs.writeFileSync(ROOT + f, src); console.log('exports updated:', f);
  }
}
for (const f of process.argv.slice(2)) {
  if (!(f in idx)) { console.log(f + ' is not in js/index.js: add it there first'); process.exitCode = 1; continue; }
  let src = fs.readFileSync(ROOT + f, 'utf8');
  // drop the old import lines, then work out what's used from scratch
  let ast = parse(src);
  for (const n of [...ast.body].reverse()) if (n.type === 'ImportDeclaration') {
    let e = n.range[1]; const m = src.slice(e).match(/^[ \t]*(\/\/[^\n]*)?\n/); if (m) e += m[0].length;
    src = src.slice(0, n.range[0]) + src.slice(e);
  }
  ast = parse(src);
  const through = es.analyze(ast, {ecmaVersion: 2022, sourceType: 'module'}).globalScope.through;
  const uses = {}; let three = false;
  for (const r of through) {
    const n = r.identifier.name; if (n === 'THREE') { three = true; continue; }
    const o = owner[n]; if (!o || o === f) continue; (uses[o] = uses[o] || new Set()).add(n);
  }
  const imp = []; if (three) imp.push("import * as THREE from 'three';");
  for (const u of Object.keys(uses).filter(u => idx[u] < idx[f]).sort((a, b) => idx[a] - idx[b]))
    imp.push(wrap('import {', [...uses[u]].sort(), "} from './" + u.slice(3) + "';"));
  const late = [].concat(...Object.keys(uses).filter(u => idx[u] > idx[f]).map(u => [...uses[u]])).sort();
  if (late.length) imp.push(wrap('import {', late, "} from './index.js';  // (files loaded later: index.js runs every module in order)"));
  const m = src.match(/^\/\*[^\n]*\*\/\n/), head = m ? m[0] : '';
  src = head + (imp.length ? imp.join('\n') + '\n' : '') + src.slice(head.length).replace(/^\n+/, '');
  fs.writeFileSync(ROOT + f, src); console.log('imports written:', f);
}
