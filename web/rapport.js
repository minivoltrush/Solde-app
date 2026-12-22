/* Solde : statistiques du bilan de patrimoine (patrimoine/rapport.js). Pures, testées sous Node (test/rapport.js).
   Elles reçoivent des séries déjà calculées (jours depuis 1970, montants en centimes) et rendent des chiffres ; aucun état. */
(function (root) {
'use strict';
/* Une série de valeurs : bornes, moyenne, écart type (sur n − 1), première et dernière valeur, variation */
function seriesStats(V) {
  const L = (V || []).filter(v => v != null && isFinite(v)); if (!L.length) return null;
  const n = L.length, mean = L.reduce((a, b) => a + b, 0) / n, sd = n > 1 ? Math.sqrt(L.reduce((a, v) => a + (v - mean) * (v - mean), 0) / (n - 1)) : 0;
  return { n, min: Math.min(...L), max: Math.max(...L), mean, sd, first: L[0], last: L[n - 1], ch: L[n - 1] - L[0] };
}
/* Variations d'un mois sur l'autre : valeur du dernier point de chaque mois moins celle du mois d'avant.
   mk(jour) → clé de mois croissante. Le mois en cours compte jusqu'au dernier point. Rend les mois, le meilleur, le pire, la moyenne. */
function monthSteps(days, V, mk) {
  const last = []; days.forEach((d, k) => { const m = mk(d); if (last.length && last[last.length - 1].m === m) last[last.length - 1].v = V[k]; else last.push({ m, v: V[k], d }); });
  const M = []; for (let k = 1; k < last.length; k++) M.push({ m: last[k].m, ch: last[k].v - last[k - 1].v });
  if (!M.length) return null;
  const best = M.reduce((a, b) => b.ch > a.ch ? b : a), worst = M.reduce((a, b) => b.ch < a.ch ? b : a);
  return { M, best, worst, mean: M.reduce((a, b) => a + b.ch, 0) / M.length, up: M.filter(x => x.ch > 0).length };
}
/* Valeur d'une suite de points datés { i, v } au soir du jour d (dernier point ≤ d), 0 avant le premier */
function stepAt(L, d) { let v = 0; for (const h of L || []) { if (h.i <= d) v = h.v; else break; } return v; }
/* D'où part un gain de patrimoine : le premier jour où chaque bloc qui vaut quelque chose aujourd'hui avait déjà une valeur. Avant,
   un bloc qui apparaît (première saisie d'un compte, cours pas encore chargés) passerait pour un gain.
   B : [{v : valeur du jour, V : valeurs dans le temps}]. Rend l'indice, ou null si ce jour est le dernier (rien à comparer). */
function baseDay(B) {
  const n = B.length ? B[0].V.length : 0; for (let k = 0; k < n - 1; k++) if (B.every(b => b.v <= 0 || b.V[k] > 0)) return k;
  return null;
}
const api = { baseDay, seriesStats, monthSteps, stepAt };
if (typeof module !== 'undefined') module.exports = api; else Object.assign(root.Engine, api);
})(this);
