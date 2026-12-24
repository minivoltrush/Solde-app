/* Solde : analyse des abonnements et des échéances régulières. Pur, testé sous Node.
   Les échéances sortantes en cours (Budget › Chaque mois), hors versements vers l'épargne ou la Bourse : leur coût sur les 12 mois à venir
   (changements de prix, fréquences et arrêts compris), ce qu'elles ont déjà coûté, leur part des rentrées régulières (l'année « jusqu'au
   jour où vous êtes libre »), leur place dans le cycle de paie, et ce que changerait leur absence : le reste à vivre est recalculé par
   summary sur une copie où elles s'arrêtent aujourd'hui (le calcul fait foi, aucune approximation).
   Dépend de E (engine.js : ops, copy, summary, ruleActive, ruleStop, amtLog, amtAt, lastPay). Montants en centimes, jours depuis 1970. */
(function (root) {
'use strict';
function makeAbos(E) {
/* Abonnement ou pas : choisi d'un toucher (r.abo), sinon deviné. Sont écartés d'office le loyer, l'énergie, les assurances, les mutuelles,
   les crédits et les impôts (d'après le libellé, accents ignorés), et tout ce qui dépasse 100 € par mois : on compare des abonnements
   entre eux, pas un forfait à 3 € et un loyer. Pas de catégories : deux familles seulement, et l'utilisateur tranche. */
const NOT_ABO = /\b(loyers?|charges?|credits?|prets?|emprunts?|impots?|taxes?|assurances?|mutuelles?|electricite|gaz|eau|energies?|edf|engie|totalenergies|cantine|creche|pension|syndic|alan|allianz|axa|maif|macif|matmut|groupama|gmf|generali|mgen|harmonie|swisslife)\b/i;
const plainLab = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const aboGuess = r => !NOT_ABO.test(plainLab(r.label)) && -r.amount / (r.every || 1) <= 10000;
const outflow = r => !!r && E.ruleActive(r) && !r.dest && r.amount < 0;
/* une échéance analysée : en cours, sortante, sans destination d'épargne, et abonnement */
const isAbo = r => outflow(r) && (r.abo != null ? !!r.abo : aboGuess(r));
/* les autres échéances sortantes en cours, écartées de l'analyse (loyer, charges…), avec leur coût sur un an */
function aboOut(st, t) { const O = E.ops(st, t - 1, t + 364); return (st.monthly || []).filter(r => outflow(r) && !isAbo(r)).map(r => ({ id: r.id, label: r.label, year: -O.filter(o => o.rule === r.id).reduce((s, o) => s + o.amount, 0), guessed: r.abo == null })).sort((a, b) => b.year - a.year); }
/* Toutes les échéances analysées, de la plus chère à la moins chère sur un an.
   Échéances passées et à venir partagées par leur jour nominal (une échéance en retard reste de son mois). Le passé commence au premier
   jour que l'app connaît (première saisie, sinon dernière) : une échéance d'avant n'a pas de date de début, on ne l'invente pas. */
function aboList(st, t) {
  const R = (st.monthly || []).filter(isAbo); if (!R.length) return [];
  const t0 = Math.min(st.anchor, ...(st.log || []).filter(l => l.after != null).map(l => l.i));
  const O = E.ops(st, Math.max(t0 - 1, t - 3651), t + 400, true), nom = o => o.nominal != null ? o.nominal : o.i;
  return R.map(r => {
    const mine = O.filter(o => o.rule === r.id), P = mine.filter(o => nom(o) < t && nom(o) >= t0), F = mine.filter(o => nom(o) >= t && nom(o) <= t + 364);
    const year = -F.reduce((s, o) => s + o.amount, 0), paid = -P.reduce((s, o) => s + o.amount, 0);
    return { id: r.id, label: r.label, every: r.every || 1, day: r.day, year, month: Math.round(year / 12), perDay: year / 365, next: F[0] ? { i: F[0].i, a: -F[0].amount } : null,
      paid, n: P.length, since: P.length ? nom(P[0]) : null, known: t0, past: P.map(o => ({ i: nom(o), a: -o.amount })), steps: E.amtLog(r).map(e => ({ i: e.i, a: -e.a })) };
  }).sort((a, b) => b.year - a.year || a.label.localeCompare(b.label));
}
/* Rentrées régulières des 12 mois à venir : paies (connues ou supposées) et échéances entrantes en cours */
function aboIncome(st, t) { return E.ops(st, t - 1, t + 364).filter(o => o.amount > 0 && (o.kind === 'paie' || o.kind === 'mensuel')).reduce((s, o) => s + o.amount, 0); }
/* L'année : si les rentrées de l'année payaient d'abord les échéances, chacune occuperait year / rentrées × 365 jours, mises bout à bout
   depuis le 1er janvier (la plus chère d'abord). free : jour de l'année (décimal) où elles sont payées ; gained : jours rendus par celles qu'on
   retire (off). null sans rentrées connues. */
function aboYear(L, income, off) {
  if (!(income > 0)) return null; const out = off || [];
  let x = 0, gained = 0; const segs = [];
  L.forEach(a => { const d = a.year / income * 365; if (out.includes(a.id)) { gained += d; return; } segs.push({ id: a.id, from: x, to: x + d }); x += d; });
  return { segs, free: x, gained, share: (x + gained) / 365, over: x + gained > 365 };
}
/* Le cycle de paie en cours : chaque échéance analysée à son jour, compté depuis la paie (0 = jour de paie) */
function aboCycle(st, t, L) {
  const s = E.summary(st, t), np = s.pay.i, lp = s.card ? s.card.c0 : Math.min(E.lastPay(st, t), np - 1), ids = (L || aboList(st, t)).map(a => a.id);
  const items = E.ops(st, lp - 1, np - 1, true).concat(s.card ? E.cardOps(st, lp, np - 1) : []).filter(o => ids.includes(o.rule)).map(o => ({ id: o.rule, off: (o.nominal != null ? o.nominal : o.i) - lp, a: -o.amount, label: o.label })).filter(o => o.off >= 0);
  const tot = items.reduce((v, o) => v + o.a, 0), early = items.filter(o => o.off < 10).reduce((v, o) => v + o.a, 0);
  return { from: lp, len: np - lp, items, tot, early, earlyShare: tot ? early / tot : 0 };
}
/* Et sans… ? Les échéances ids s'arrêtent aujourd'hui (les passées restent) : gain sur un an, et reste à vivre recalculé pour de vrai */
function aboWithout(st, t, ids, L) {
  if (!ids || !ids.length) return null;
  const n = E.copy(st); ids.forEach(id => { const r = (n.monthly || []).find(x => x.id === id); if (r && E.ruleActive(r)) E.ruleStop(r, t - 1); });
  const s0 = E.summary(st, t), s1 = E.summary(n, t), year = (L || aboList(st, t)).filter(a => ids.includes(a.id)).reduce((v, a) => v + a.year, 0);
  return { year, perDay: year / 365, rav: s1.rav - s0.rav, dayNow: s1.perDay == null || s0.perDay == null ? null : s1.perDay - s0.perDay };
}
/* Intérêts d'un an si ce que coûte une échéance était versé chaque mois sur un livret au taux r (%) : chaque versement placé jusqu'à la fin
   de l'année, en moyenne 6,5 mois sur 12 (approché : les quinzaines ne sont pas comptées) */
const aboInterest = (year, r) => Math.round(year * (r || 0) / 100 * 6.5 / 12);
return { aboGuess, isAbo, aboOut, aboList, aboIncome, aboYear, aboCycle, aboWithout, aboInterest };
}
if (typeof module !== 'undefined') module.exports = makeAbos; else Object.assign(root.Engine, makeAbos(root.Engine));
})(this);
