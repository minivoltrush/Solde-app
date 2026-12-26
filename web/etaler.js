/* Solde : étaler une dépense (BETA, option settings.etale). Pur, testé sous Node (test/etaler.js).
   De grosses courses, un plein, un coiffeur se paient un jour et servent plusieurs : S.spr en garde la liste, [{ id, i : jour de la dépense, a :
   montant (centimes), n : sur combien de jours (SPR_MIN à SPR_MAX), at : l'instant de la mise à jour qui a vu l'argent partir, l : nom libre,
   facultatif }]. Chaque jour, à partir de celui de la dépense, en compte une part égale, arrondie sur le cumul : leur somme fait le montant au centime. Un jour de projet qui remplace le
   quotidien a son propre budget : il ne prend pas de part, la suite se décale d'autant.
   Rien n'est caché : l'argent est parti ce jour-là, les soldes et le reste à vivre le disent. Seul le quotidien est compté autrement :
   - l'historique (hChain, history.js) remet la dépense et prend les parts des jours de chaque intervalle (spr : parts − montant) ;
   - la prévision n'attend plus, ces jours-là, que le montant du jour moins la part, déjà payée (dayCash) ;
   - le budget de la semaine prend la part de chaque jour (hShare, history.js).
   Ce qui suit l'argent (budget de la paie, cash flow, âge de l'argent, mesure entre deux jours) compte toujours la vraie dépense.
   En veille avec la carte à débit différé, où chaque achat est déjà noté à son jour. Dépend de E : dailyOf, tripAt, cardOn. */
(function (root) {
'use strict';
function makeSpread(E) {
const SPR_MIN = 2, SPR_MAX = 14, SPR_DEF = 7, SPR_LATE = 5;
const sprOk = st => !!st && !!st.settings && st.settings.etale === true && !E.cardOn(st);
const sprOn = st => sprOk(st) && (st.spr || []).length > 0;
/* ce que la dépense x a déjà pris au quotidien au jour i, dont la part f (0 à 1) est écoulée */
function sprTo(st, x, i, f) {
  if (i < x.i) return 0; let k = 0; for (let d = x.i; d < i && k < x.n; d++) if (!E.tripAt(st, d)) k++;
  if (k < x.n && !E.tripAt(st, i)) k += f; return Math.round(x.a * Math.min(k, x.n) / x.n);
}
/* la part de chaque jour, celles finies depuis longtemps passées d'un coup d'œil (un projet de plus de deux mois ne les prolonge pas) */
const sprAt = (st, i) => !sprOn(st) ? 0 : st.spr.reduce((t, x) => i < x.i || i > x.i + 75 ? t : t + sprTo(st, x, i, 1) - sprTo(st, x, i, 0), 0);
/* ce que le jour i coûtera encore : son montant, moins ce qui est déjà payé ; jamais sous zéro */
const dayCash = (st, i) => { const d = E.dailyOf(st, i); return d > 0 ? Math.max(0, d - sprAt(st, i)) : d; };
/* les jours de x : [{ i, a : sa part, cr : le montant du jour, o : la part des autres dépenses étalées }] */
function sprDays(st, x) {
  const L = [], o = sprOn(st) ? Object.assign({}, st, { spr: st.spr.filter(y => y.id !== x.id) }) : st;
  for (let i = x.i; L.length < x.n && i < x.i + 75; i++) if (!E.tripAt(st, i)) L.push({ i, a: sprTo(st, x, i, 1) - sprTo(st, x, i, 0), cr: E.dailyOf(st, i), o: sprAt(o, i) });
  return L;
}
/* les dépenses qui comptent encore au jour t ou après */
const sprLive = (st, t) => !sprOn(st) ? [] : st.spr.filter(x => { const L = sprDays(st, x); return L.length && L[L.length - 1].i >= t; }).sort((a, b) => a.i - b.i);
/* Le montant proposé : celui qui ramène l'intervalle au prévu, une fois étalé sur n jours. over : son dépassement ; spend : tout ce qu'il a coûté ;
   f : combien de jours de part il compte déjà (0 à n). À l'euro, jamais plus que ce qui a été dépensé. */
const sprGuess = (over, spend, f, n) => Math.max(0, Math.min(Math.floor(spend / 100) * 100, Math.round(over / Math.max(.2, 1 - f / n) / 100) * 100));
/* Étalée à la main, sans dire quelle mise à jour l'a vue partir. sprPick : la bonne parmi C [{ i : son jour, i0 : celui de la précédente, room : ce
   qu'elle a coûté et qui n'est pas encore étalé, ord : son écart }], ou -1. Elle couvre le jour de la dépense, ou la suit de SPR_LATE jours au plus (une
   banque débite parfois en retard), et a coûté au moins ce montant ; s'il y en a plusieurs, celle qui dépasse le plus. sprHope : sinon, une mise à jour à
   venir peut-elle encore la montrer ? last : jour de la dernière. La dépense attend alors dans S.sprW, sans effet sur aucun calcul. */
const sprPick = (x, C) => C.reduce((k, c, j) => c.i < x.i || (c.i0 > x.i && c.i > x.i + SPR_LATE) || c.room < x.a - 50 || (k >= 0 && C[k].ord <= c.ord) ? k : j, -1);
const sprHope = (x, last, t) => last <= x.i || t <= x.i + SPR_LATE;
return { SPR_MIN, SPR_MAX, SPR_DEF, SPR_LATE, sprPick, sprHope, sprOk, sprOn, sprTo, sprAt, dayCash, sprDays, sprLive, sprGuess };
}
if (typeof module !== 'undefined') module.exports = makeSpread; else Object.assign(root.Engine, makeSpread(root.Engine));
})(this);
