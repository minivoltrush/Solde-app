/* Solde : le quotidien selon le jour de la semaine. Pur, testé sous Node (test/selon-le-jour.js).
   Un samedi ne coûte pas comme un mardi. Le montant par jour reste une moyenne ; ici, comment la semaine le partage : lu dans les mises à jour de
   soldes (wdFit), relu chaque lundi avec ce qu'on savait ce lundi-là (wdWeeks), ou réglé à la main, un jour à la fois (wdMove). Le partage en
   euros est dans engine.js (wdOf, wdSplit, wdAt) ; l'essai sur les dernières semaines dans history.js (hWdTry).
   R = [{ i : jour de la mise à jour, x : [7 durées, en journées actives, lundi d'abord], n : leur somme, y : dépensé, en centimes }], une ligne par
   intervalle entre deux mises à jour (history.js, hRows). Centimes, jours depuis 1970. */
(function (root) {
'use strict';
function makeWeekdays(E) {
const sum = L => L.reduce((t, x) => t + x, 0);
/* il faut au moins dix intervalles et trois semaines et demie de journées actives, sur les six derniers mois */
const WD_N = 10, WD_D = 24, WD_WIN = 182;
/* Ce que coûte chaque jour de la semaine, en centimes, d'après les intervalles : moindres carrés (dépensé = Σ durée de chaque jour × son prix), chaque
   intervalle pesant selon sa durée, les prix ramenés vers la moyenne (comme si chacun avait une journée ordinaire de plus) et jamais négatifs ; puis
   une seconde fois sans les intervalles hors norme (plus de quatre fois l'erreur médiane : une grosse dépense ponctuelle ne fait pas une habitude).
   Un jour garde au moins un dixième de la moyenne. null s'il n'y a pas assez de mises à jour. */
function wdFit(R) {
  R = R.filter(r => r.n > .3); if (R.length < WD_N || sum(R.map(r => r.n)) < WD_D) return null;
  const solve = L => {
    const m = sum(L.map(r => r.y)) / sum(L.map(r => r.n)), J = [0, 1, 2, 3, 4, 5, 6], by = r => 1 / Math.max(1, r.n);
    const A = J.map(a => J.map(b => sum(L.map(r => r.x[a] * r.x[b] * by(r))) + (a === b ? 1 : 0))), B = J.map(a => sum(L.map(r => r.x[a] * r.y * by(r))) + m), w = J.map(() => m);
    for (let k = 0; k < 400; k++) J.forEach(a => { let s = B[a]; J.forEach(b => { if (b !== a) s -= A[a][b] * w[b]; }); w[a] = Math.max(0, s / A[a][a]); });
    return w;
  };
  let w = solve(R); const off = R.map(r => Math.abs(r.y - sum(r.x.map((x, k) => x * w[k]))) / Math.sqrt(Math.max(1, r.n))), med = off.slice().sort((a, b) => a - b)[Math.floor(off.length / 2)];
  w = solve(R.filter((r, k) => off[k] <= 4 * med)); const m = sum(w) / 7; return m > 0 ? w.map(v => Math.round(Math.max(v, m / 10))) : null;
}
/* La répartition de chaque semaine, du lundi m0 au lundi m1, avec les seules mises à jour d'avant ce lundi (et de moins de six mois) :
   [{ i : lundi, w }], sans les semaines où il en manquait */
function wdWeeks(R, m0, m1) { const out = []; for (let m = m0; m <= m1; m += 7) { const w = wdFit(R.filter(r => r.i < m && r.i >= m - WD_WIN)); if (w) out.push({ i: m, w }); } return out; }
/* Un jour réglé à la main : d passe à v centimes, la semaine garde son total (7 × a). Les autres jours se partagent le reste, à proportion de ce
   qu'ils valent ; ceux déjà réglés (held) ne bougent que si les autres n'y suffisent pas. V : les sept montants d'avant ; rend les nouveaux. */
function wdMove(a, V, d, v, held) {
  const T = 7 * a, J = [0, 1, 2, 3, 4, 5, 6].filter(k => k !== d), H = J.filter(k => (held || []).includes(k)), F = J.filter(k => !H.includes(k)), out = V.slice(); out[d] = Math.max(0, Math.min(T, v));
  const rest = T - out[d], hs = sum(H.map(k => V[k])), part = (K, x) => { const s = sum(K.map(k => V[k])); K.forEach(k => { out[k] = s > 0 ? x * V[k] / s : x / K.length; }); };
  if (F.length && rest >= hs) part(F, rest - hs); else { F.forEach(k => { out[k] = 0; }); part(H.length ? H : F, rest); }
  return E.wdSplit(a, out).slice();
}
return { wdFit, wdWeeks, wdMove, WD_N };
}
if (typeof module !== 'undefined') module.exports = makeWeekdays; else Object.assign(root.Engine, makeWeekdays(root.Engine));
})(this);
