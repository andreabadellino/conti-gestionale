// Converte l'output CommonJS di tsc (dist-electron) in moduli TypeScript/ESM (senza tipi).
const fs = require('fs');
const [, , input, output] = process.argv;
let s = fs.readFileSync(input, 'utf8');
const lines = s.split('\n');
const out = [];
const exported = new Set();
const imports = []; // {alias, mod, def}
const helperStart = /^var __(importDefault|createBinding|setModuleDefault|importStar|exportStar) = /;
let skipHelper = false;
for (let i = 0; i < lines.length; i++) {
  let l = lines[i];
  if (skipHelper) { if (/^};\s*$/.test(l) || /^}\)\);?\s*$/.test(l) || /^}\);?\s*$/.test(l)) skipHelper = false; continue; }
  if (helperStart.test(l)) { if (!/;\s*$/.test(l) || /\{\s*$/.test(l)) skipHelper = true; continue; }
  if (l.trim() === '"use strict";') continue;
  if (/^Object\.defineProperty\(exports, "__esModule"/.test(l)) continue;
  let m;
  if ((m = l.match(/^exports\.[\w$]+ = (exports\.[\w$]+ = )*void 0;$/))) continue;
  if ((m = l.match(/^exports\.([\w$]+) = \1;$/))) { exported.add(m[1]); continue; }
  if ((m = l.match(/^__exportStar\(require\("([^"]+)"\), exports\);$/))) { out.push(`export * from '${m[1]}';`); continue; }
  if ((m = l.match(/^const ([\w$]+) = __importDefault\(require\("([^"]+)"\)\);$/))) { imports.push({ alias: m[1], mod: m[2], def: true }); continue; }
  if ((m = l.match(/^const ([\w$]+) = __importStar\(require\("([^"]+)"\)\);$/))) { imports.push({ alias: m[1], mod: m[2], star: true }); continue; }
  if ((m = l.match(/^const ([\w$]+) = require\("([^"]+)"\);$/))) { imports.push({ alias: m[1], mod: m[2] }); continue; }
  if ((m = l.match(/^exports\.([\w$]+) = (.*)$/))) { out.push(`export const ${m[1]} = ${m[2]}`); continue; }
  out.push(l);
}
let body = out.join('\n');
// export sulle dichiarazioni
for (const n of exported) {
  const re = new RegExp(`^(async function\\*? |function\\*? |class |const |let )(${n.replace(/\$/g, '\\$')})\\b`, 'm');
  if (re.test(body)) body = body.replace(re, 'export $1$2');
  else console.error('WARN export non trovato', n, input);
}
body = body.replace(/\(0, exports\.([\w$]+)\)/g, '$1').replace(/\bexports\.([\w$]+)/g, '$1');
const head = [];
for (const im of imports) {
  const a = im.alias.replace(/\$/g, '\\$');
  if (im.def) {
    const base = { 'node:path': 'path', 'node:fs': 'fs', 'node:os': 'os', 'sql.js': 'initSqlJs', '@anthropic-ai/sdk': 'Anthropic' }[im.mod] || im.alias.replace(/_1$/, '');
    body = body.replace(new RegExp(`\\b${a}\\.default\\b`, 'g'), base);
    head.push(`import ${base} from '${im.mod}';`);
  } else if (im.star) {
    const base = im.alias.replace(/_1$/, '');
    body = body.replace(new RegExp(`\\b${a}\\b`, 'g'), base);
    head.push(`import * as ${base} from '${im.mod}';`);
  } else {
    const names = new Set();
    body = body.replace(new RegExp(`\\(0, ${a}\\.([\\w$]+)\\)`, 'g'), (_, n) => (names.add(n), n));
    body = body.replace(new RegExp(`\\b${a}\\.([\\w$]+)`, 'g'), (_, n) => (names.add(n), n));
    head.push(`import { ${[...names].sort().join(', ')} } from '${im.mod}';`);
  }
}
const res = (head.length ? head.join('\n') + '\n' : '') + body.replace(/^\n+/, '');
fs.mkdirSync(require('path').dirname(output), { recursive: true });
fs.writeFileSync(output, res);
