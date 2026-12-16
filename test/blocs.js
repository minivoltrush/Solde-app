/* Preuve d'un déplacement mécanique : deux app.js assemblés contiennent-ils exactement les mêmes déclarations ?
   node test/blocs.js ancien.js nouveau.js
   - « identique » : même suite de jetons, commentaires et blancs mis à part ;
   - « mêmes blocs, ordre différent » : les mêmes instructions de premier niveau (dans l'IIFE), chacune à l'identique, rangées autrement ;
   - sinon, la liste des blocs ajoutés ou retirés.
   Outil de vérification seulement, hors de l'app : il utilise acorn, installé à part (npm i acorn dans un dossier temporaire, puis NODE_PATH). */
const acorn = require('acorn'), fs = require('fs');
const [a, b] = process.argv.slice(2).map(f => fs.readFileSync(f, 'utf8'));
const toks = src => { const out = []; for (const t of acorn.tokenizer(src, { ecmaVersion: 2022 })) out.push(src.slice(t.start, t.end)); return out; };
const blocks = src => {
  const ast = acorn.parse(src, { ecmaVersion: 2022 }), body = ast.body[0].expression.callee.body.body;
  return body.map(s => toks(src.slice(s.start, s.end)).join(' '));
};
const ta = toks(a), tb = toks(b);
if (ta.length === tb.length && ta.every((x, k) => x === tb[k])) { console.log('BLOCS : identique (' + ta.length + ' jetons)'); process.exit(0); }
const A = blocks(a), B = blocks(b), count = L => L.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map());
const ca = count(A), cb = count(B), only = (x, y) => [...x].filter(([k, n]) => (y.get(k) || 0) < n).map(([k]) => k);
const lost = only(ca, cb), added = only(cb, ca);
if (!lost.length && !added.length) { console.log('BLOCS : mêmes blocs, ordre différent (' + A.length + ' instructions de premier niveau)'); process.exit(0); }
console.log('BLOCS : différents. Retirés : ' + lost.length + ', ajoutés : ' + added.length);
lost.slice(0, 10).forEach(x => console.log('  - ' + x.slice(0, 160)));
added.slice(0, 10).forEach(x => console.log('  + ' + x.slice(0, 160)));
process.exit(1);
