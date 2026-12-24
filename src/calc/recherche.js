/* Solde : chercher dans l'Aide. Pur, testé sous Node (test/recherche.js). Complète E.
   finder(pages) prépare un index ; find(q, n) rend les pages susceptibles de répondre, la meilleure d'abord : [{ p : la page, cut : la phrase
   qui répond, quand le mot n'est ni dans son titre ni dans son sous-titre ; longue, elle commence près du mot, at : le paragraphe où elle est }].
   Une page : { t : titre, s : sous-titre, kw : les mots que l'on taperait et que le texte n'emploie pas, e : ses étapes, p : ses paragraphes (un
   texte, ou [sous-titre, texte]), w : son poids (1 d'office ; un geste courant passe un peu devant) }.
   Un mot cherché vaut selon l'endroit où il est trouvé (WHERE), selon la ressemblance (like : le mot, son début pendant qu'on le tape, la même
   famille, une faute de frappe) et selon sa rareté (« compte » est partout, « dividende » presque nulle part).
   Règle : les petits mots (« comment », « mon ») ne comptent pas ; une page qui a tous les mots passe devant celles qui n'en ont qu'un. */
(function (root) {
'use strict';
function makeRecherche() {
const WHERE = { t: 12, kw: 9, s: 6, h: 4, e: 3, p: 1.5 };
const SMALL = new Set(('a ai au aux avec c ce ces cet cette comment d dans de des du elle en est et etre faire fait faut il ils j je l la le les leur m ma me mes mon n ne nos notre nous on ou par pas peut peux '
  + 'plus pour pourquoi qu quand que quel quelle quelles quels qui quoi s sa sans se ses si son sont sur t ta te tes ton tu un une veut veux vos votre vous y').split(' '));
const flat = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').replace(/æ/g, 'ae');
/* au singulier : « livrets » et « livret » sont le même mot */
const stem = w => w.length > 3 ? w.replace(/[sx]$/, '') : w;
const words = s => (flat(s).match(/[a-z0-9]+/g) || []).map(stem);
/* une lettre en trop, en moins, changée ou inversée (max : le nombre de fautes admis) */
function typo(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1; let p2 = null, p = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) { const r = [i]; let m = i; for (let j = 1; j <= b.length; j++) { let v = Math.min(p[j] + 1, r[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (p2 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1); r.push(v); if (v < m) m = v; } if (m > max) return max + 1; p2 = p; p = r; }
  return p[b.length];
}
/* deux mots qui se ressemblent et n'ont rien à voir : un retrait n'est pas une retraite, des courses ne sont ni des cours de Bourse ni une courbe */
const FAUX = ['retrait retraite', 'cours course', 'courbe course'].map(x => x.split(' ')), faux = (a, b) => FAUX.some(([x, y]) => (a === x && b === y) || (a === y && b === x));
/* ressemblance d'un mot cherché q et d'un mot de la page w : 0 à 1 */
function like(q, w) {
  if (q === w) return 1; if (q.length < 2 || faux(q, w)) return 0; if (w.startsWith(q)) return .6 + .35 * q.length / w.length;
  let c = 0; const L = Math.max(q.length, w.length); while (c < q.length && q[c] === w[c]) c++; if (c >= 5 && c >= L - 3) return .6;
  const max = q.length >= 8 ? 2 : q.length >= 5 ? 1 : 0; return max && q[0] === w[0] && typo(q, w, max) <= max ? .5 : 0;
}
/* les mots utiles d'une recherche ; tous, s'il n'y a que des petits mots */
function asked(q) { const W = [...new Set(words(q))], L = W.filter(w => !SMALL.has(w)); return L.length ? L : W; }
/* les phrases d'un texte */
const phrases = t => String(t).split(/(?<=[.!?])\s+(?=[A-ZÀ-Ý«])/);
/* les paragraphes : [{ h : sous-titre ou '', x : texte }] */
const body = p => (p.p || []).map(x => Array.isArray(x) ? { h: x[0], x: x[1] } : { h: '', x });
function finder(pages) {
  const D = pages.map(p => { const f = { t: p.t, kw: p.kw, s: p.s, h: body(p).map(b => b.h).join(' '), e: (p.e || []).join(' '), p: body(p).map(b => b.x).join(' ') }; return { p, t: flat(p.t), w: Object.keys(WHERE).map(k => [WHERE[k], [...new Set(words(f[k]))]]) }; });
  const all = [...new Set([].concat(...D.map(d => [].concat(...d.w.map(x => x[1])))))];
  /* pour un mot cherché : à quoi ressemble chaque mot de l'Aide (une fois pour toutes les pages) */
  const seen = {}, near = q => seen[q] || (seen[q] = new Map(all.map(w => [w, like(q, w)]).filter(x => x[1] > 0)));
  function find(q, n) {
    const Q = asked(q); if (!Q.length) return []; const line = flat(q).trim(), N = Q.map(near);
    const G = D.map(d => Q.map((_, k) => d.w.reduce((t, [v, L]) => t + v * L.reduce((m, w) => Math.max(m, N[k].get(w) || 0), 0), 0)));
    const rare = Q.map((_, k) => Math.log(1 + D.length / (1 + G.filter(g => g[k] > 0).length)));
    const R = D.map((d, j) => { const got = G[j].filter(x => x > 0).length; let v = G[j].reduce((t, x, k) => t + x * rare[k], 0) * Math.pow(got / Q.length, 1.5) * (d.p.w || 1); if (line.length > 2 && d.t.includes(line)) v *= d.t.startsWith(line) ? 1.6 : 1.3; return { j, v }; }).filter(r => r.v > 0).sort((a, b) => b.v - a.v || a.j - b.j);
    const top = R.length ? R[0].v : 0; return R.filter(r => r.v >= top * .12).slice(0, n || 12).map(r => Object.assign({ p: D[r.j].p }, answer(D[r.j].p, Q)));
  }
  return { find };
}
const hits = (text, Q) => { const W = words(text); return Q.filter(q => W.some(w => like(q, w) >= .5)).length; };
/* la phrase de la page qui en dit le plus sur la recherche, si son titre et son sous-titre n'en disent pas autant ; le sous-titre d'un
   paragraphe compte pour toutes ses phrases */
function answer(p, Q) {
  let b = hits((p.t || '') + ' ' + (p.s || ''), Q), cut = '', at = -1;
  (p.e || []).forEach(t => phrases(t).forEach(x => { const n = hits(x, Q); if (n > b) { b = n; cut = x; } }));
  body(p).forEach((g, k) => phrases(g.x).forEach(x => { const n = hits(g.h + ' ' + x, Q); if (n > b) { b = n; at = k; cut = hits(x, Q) ? x : g.h + ' : ' + x; } }));
  return { cut: crop(cut, Q), at };
}
/* une longue phrase, prise un peu avant le premier mot trouvé : l'extrait n'a que deux lignes */
function crop(x, Q) { const m = found(x, Q)[0]; if (!m || m[1] <= 62) return x; const i = x.indexOf(' ', Math.max(0, m[0] - 34)); return '… ' + x.slice(i + 1); }
/* où sont ces mots dans un texte, pour les montrer : [[début, fin]] */
function found(text, Q) { const L = [], R = /[\p{L}\p{N}]+/gu; let m; while ((m = R.exec(text))) { const w = words(m[0])[0]; if (w && Q.some(x => like(x, w) >= .5)) L.push([m.index, m.index + m[0].length]); } return L; }
const marks = (text, q) => found(text, asked(q));
return { finder, findMarks: marks, findWords: asked };
}
if (typeof module !== 'undefined') module.exports = makeRecherche; else Object.assign(root.Engine, makeRecherche());
})(this);
