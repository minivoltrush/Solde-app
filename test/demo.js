/* Tests de src/calc/demo.js : les données fictives du mode test. Même état pour un même jour, dates relatives au jour, saisies régulières,
   comptes qui restent crédibles quel que soit le jour (sur un an de jours de départ), historique avec des écarts de toutes sortes,
   et chaque volet rempli (voyages, à recevoir, à débiter, livrets, Bourse, épargne programmée). */
module.exports = function (E, eq0) {
  const eq = (n, a, b) => eq0(n, JSON.stringify(a), JSON.stringify(b));
  const TZ = process.env.TZ; process.env.TZ = 'Europe/Paris';
  const makeHistory = require('../src/calc/history.js'), t = E.toDay('2026-12-16'), S = E.demo(t);
  eq('demo: même jour, même état', JSON.stringify(E.demo(t)) === JSON.stringify(S), true);
  eq('demo: dernière saisie hier soir', [S.anchor, new Date(S.log[S.log.length - 1].at).getHours()], [t - 1, 20]);
  eq('demo: six mois de saisies', S.log[0].i >= t - 182 && S.log[0].i <= t - 178, true);
  eq('demo: environ trois saisies par semaine', S.log.length >= 50 && S.log.length <= 90, true);
  eq('demo: deux saisies le même jour au moins une fois', S.log.some((l, k) => k && S.log[k - 1].i === l.i), true);
  eq('demo: montants en centimes entiers', S.banks.every(b => Number.isInteger(b.balance)) && S.log.every(l => Number.isInteger(l.after) && l.banks.every(b => Number.isInteger(b.after))), true);
  const s = E.summary(S, t);
  eq('demo: reste à vivre calculé', Number.isFinite(s.rav) && s.rav > 0, true);
  /* l'historique : chaque saisie a son écart, et il y en a de toutes sortes */
  const H = makeHistory(E, () => S, () => t, { now: () => Date.UTC(2026, 11, 16, 10) }), ch = H.hChain().filter(c => !c.first);
  eq('demo: aucune saisie en erreur', ch.some(c => c.err), false);
  const W = {}; ch.forEach(c => { const w = H.ecartWord(c.tot); W[w] = (W[w] || 0) + 1; });
  eq('demo: dépassements, marges et dans le prévu', ['dépassement', 'marge', 'dans le prévu'].every(w => W[w] >= 5), true);
  eq('demo: paies reconnues', S.log.filter(l => l.pass.some(p => p.k === 'paie')).length >= 5, true);
  /* entre deux mises à jour, quelles qu'elles soient : les opérations, le quotidien et le reste font la différence des soldes, au centime */
  const all = H.hChain(), ko = all.reduce((n, a, x) => n + all.slice(x + 1).filter(b => { const M = H.hBetween(a.k, b.k, all); return M.v1 - M.v0 !== M.in - M.out + M.rise + M.gap - M.spend - M.exc; }).length, 0); eq('demo: entre deux mises à jour, au centime', ko, 0);
  /* chaque volet est rempli */
  const past = S.trips.find(x => x.end < t), next = S.trips.find(x => x.start > t);
  eq('demo: un voyage passé, un à venir', !!past && !!next, true);
  eq('demo: aucune saisie pendant le voyage', S.log.some(l => l.i >= past.start && l.i <= past.end), false);
  eq('demo: à recevoir (dont une reçue) et à débiter', [S.recv.length, S.recv.filter(r => r.got).length, S.pend.length], [3, 1, 1]);
  eq('demo: versements programmés (livret et Bourse)', E.progPlans(S, t).map(p => p.kind).sort(), ['inv', 'sav']);
  eq('demo: lignes de Bourse et leurs cours', S.invest.holdings.every(h => h.qty === h.orders.reduce((a, o) => a + o.qty, 0) && S.invest.cache[h.sym].price > 0), true);
  eq('demo: carte prépayée hors budget', S.banks.filter(b => b.kind === 'wallet' && b.out).length, 1);
  eq('demo: montant par jour changé en route', S.dailyHist.length, 2);
  /* quel que soit le jour : le total des comptes ne passe jamais sous zéro, le reste à vivre reste positif */
  let bad = [];
  for (let k = 0; k < 52; k += 3) {
    const u = t + k * 7, X = E.demo(u), m = Math.min(...X.history.map(h => h.v)), r = E.summary(X, u).rav;
    if (m < 0 || r <= 0) bad.push(E.iso(u) + ' ' + m + ' ' + r);
  }
  eq('demo: comptes crédibles toute l\'année', bad, []);
  process.env.TZ = TZ;
};
