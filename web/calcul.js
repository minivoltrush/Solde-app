/* Solde : un petit calcul tapé dans un champ de montant. Pur, testé sous Node (test/calcul.js). Complète E.
   « 42,60 + 18,35 », « 96 ÷ 3 », « 12,50 × 3 + 4 » : × et ÷ passent avant + et − ; virgule ou point ; espaces et € ignorés.
   calcul(s) : le nombre, NaN si le texte n'en est pas un (vide, division par zéro). Un signe en suspens (« 42,60 + ») ne compte pas encore.
   calcOps(s) : combien d'opérations complètes ; 0 pour un simple nombre, même négatif.
   calcTidy(s, p) : le texte remis au propre pendant la frappe (vrais signes, un espace autour, un seul signe à la fois), p : le curseur, suivi.
     Effacer l'espace qui suit un signe final efface le signe.
   calcPut(s, a, b, op) : un signe posé au curseur (a, b : la sélection, jamais remplacée ; tout sélectionné : à la fin). Rend { s, p }. */
(function (root) {
'use strict';
function makeCalcul() {
const OP = { '+': '+', '-': '−', '−': '−', '–': '−', '*': '×', x: '×', X: '×', '×': '×', '/': '÷', ':': '÷', '÷': '÷' };
const NUM = '(?:\\d+\\.?\\d*|\\.\\d+)', FULL = new RegExp('^-?' + NUM + '(?:[+×÷−]-?' + NUM + ')*$');
/* lisible par le calcul : « − » entre deux nombres, « - » devant un nombre */
function plainText(s) {
  let t = ''; for (const c of String(s == null ? '' : s).replace(/[\s\u00a0\u202f€]/g, '').replace(/,/g, '.')) { const o = OP[c], last = t.slice(-1); t += !o ? c : o === '−' && (t === '' || '+×÷−'.includes(last)) ? '-' : o; }
  return t.replace(/[+×÷−-]+$/, '');
}
function calcul(s) {
  const t = plainText(s); if (!FULL.test(t)) return NaN; if (!/[+×÷−]/.test(t)) return Number(t);
  let sum = 0, cur = 0, m; const re = /([+×÷−]?)(-?[\d.]+)/g;
  while ((m = re.exec(t))) { const v = Number(m[2]); if (m[1] === '×') cur *= v; else if (m[1] === '÷') cur = v ? cur / v : NaN; else { sum += cur; cur = m[1] === '−' ? -v : v; } }
  sum += cur; return isFinite(sum) ? Math.round(sum * 1e6) / 1e6 : NaN;
}
const calcOps = s => (plainText(s).match(/[+×÷−]/g) || []).length;
function calcTidy(s, p) {
  s = String(s == null ? '' : s); if (p == null) p = s.length;
  if (p === s.length && /[\d,] [+×÷−]$/.test(s)) { s = s.slice(0, -2); p = s.length; }
  let out = '', pos = 0;
  [...s].forEach((c, i) => {
    const o = OP[c];
    if (/\d/.test(c)) out += c; else if (c === ',' || c === '.') out += ',';
    else if (o) { if (out === '' || out === '-') out = o === '−' ? '-' : out; else if (/ [+×÷−] $/.test(out)) out = out.slice(0, -3) + ' ' + o + ' '; else out += ' ' + o + ' '; }
    if (i + 1 === p) pos = out.length;
  });
  return { s: out, p: pos };
}
function calcPut(s, a, b, op) {
  s = String(s == null ? '' : s); const all = a === 0 && b === s.length, p = a == null || b == null || all ? s.length : b;
  return calcTidy(s.slice(0, p) + op + s.slice(p).replace(/^\s*[+×÷−-]\s*/, ''), p + 1);
}
return { calcul, calcOps, calcTidy, calcPut };
}
if (typeof module !== 'undefined') module.exports = makeCalcul; else Object.assign(root.Engine, makeCalcul());
})(this);
