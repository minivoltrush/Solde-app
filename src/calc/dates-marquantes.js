/* Solde : dates marquantes du patrimoine (option « marks »). Pures, testées sous Node (test/dates-marquantes.js). Complète E.
   La question : depuis cette date (nouveau travail, déménagement, gros achat), le patrimoine avance-t-il plus vite qu'avant ?
   Règle : un compte monte à la paie et redescend ensuite. Comparer deux jours donnerait surtout la place de chacun dans le cycle ;
   on compare donc deux moyennes d'un mois, celle du début et celle de la fin de la période. Il faut deux mois de chaque côté, sinon rien. */
(function (root) {
'use strict';
const MK_M = 30, MK_YEAR = 365;
/* Rythme par mois (centimes) de a à b inclus ; vals([jours]) → [patrimoine au soir de chaque jour] ou null (cours pas encore chargés) */
function paceOf(vals, a, b) {
  const n = b - a + 1; if (n < 2 * MK_M) return null;
  const seq = x => Array.from({ length: MK_M }, (_, k) => x + k), V = vals(seq(a).concat(seq(b - MK_M + 1))); if (!V) return null;
  const mean = L => L.reduce((s, v) => s + v, 0) / L.length;
  return { from: a, to: b, m: Math.round((mean(V.slice(MK_M)) - mean(V.slice(0, MK_M))) / (n - MK_M) * 365.25 / 12) };
}
/* Avant et depuis la date i. base : premier jour où tout ce qui compte est suivi (E.trackDay) ; t : aujourd'hui.
   Avant : l'année qui précède, ou depuis le début du suivi. Rend { before, after } (null : pas assez de recul), ready : le jour où
   « depuis » se calcule, late : la date est d'avant le suivi, rien à comparer. */
function markPace(i, base, t, vals) {
  if (i < base) return { late: true, base, before: null, after: null, ready: 0 };
  return { late: false, base, before: paceOf(vals, Math.max(base, i - MK_YEAR), i - 1), after: paceOf(vals, i, t), ready: i + 2 * MK_M - 1 };
}
/* Où poser le point sur une courbe de points datés (days croissants, V) : rang (fraction) et valeur entre deux points ; null hors de la courbe */
function markSpot(days, V, i) {
  const n = days.length; if (!n || i < days[0] || i > days[n - 1]) return null;
  let k = 0; while (k < n - 1 && days[k + 1] <= i) k++;
  const f = k < n - 1 ? (i - days[k]) / (days[k + 1] - days[k]) : 0;
  return { k: k + f, v: V[k] + (f ? (V[k + 1] - V[k]) * f : 0) };
}
const api = { markPace, markSpot };
if (typeof module !== 'undefined') module.exports = api; else Object.assign(root.Engine, api);
})(this);
