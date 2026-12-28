/* Tests de src/calc/demo.js : les données fictives du mode test. Même état pour un même jour, dates relatives au jour, saisies régulières,
   comptes qui restent crédibles quel que soit le jour (sur un an de jours de départ), historique avec des écarts de toutes sortes,
   et chaque volet rempli (voyages, à recevoir, à débiter, livrets, Bourse, épargne programmée). La suite (demoTo) : jusqu'à l'instant même et
   jamais au-delà, sans perdre ce qui a été essayé. */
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
  { const V = E.potList(S, t); eq('demo: trois poches, aucune pleine, l\'une remplie chaque mois', [V.map(x => x.v > 0 && !x.full), E.potRules(S, 'k1', t).length, E.potSee(S, 'k1', t).ready > t], [[true, true, true], 1, true]); }
  /* quel que soit le jour : le total des comptes ne passe jamais sous zéro, le reste à vivre reste positif */
  let bad = [];
  for (let k = 0; k < 52; k += 3) {
    const u = t + k * 7, X = E.demo(u), m = Math.min(...X.history.map(h => h.v)), r = E.summary(X, u).rav;
    if (m < 0 || r <= 0) bad.push(E.iso(u) + ' ' + m + ' ' + r);
  }
  eq('demo: comptes crédibles toute l\'année', bad, []);
  /* la suite : ouvert un autre jour, le test continue jusqu'à maintenant */
  const at = (i, h, m) => { const p = E.parts(i); return new Date(p.y, p.m, p.d, h, m).getTime(); }, tot = X => X.banks.filter(E.counted).reduce((a, b) => a + b.balance, 0); bad = [];
  for (let k = 0; k < 52; k += 5) {
    const u = t + k * 7, D0 = E.demo(u), j0 = JSON.stringify(D0);
    for (const [n, h] of [[0, 0], [0, 15], [1, 7], [6, 23], [24, 12]]) {
      const w = u + n, now = at(w, h, 20), X = E.demoTo(D0, w, now), G = X.log, no = x => bad.push(E.iso(u) + ' +' + n + ' ' + h + ' h : ' + x);
      if (X.anchor !== w || G[G.length - 1].at !== now) no('pas jusqu\'à maintenant');
      if (G.some((l, x) => l.at > now || (x && l.at <= G[x - 1].at)) || X.invest.holdings.some(l => l.orders.some(o => o.i > w))) no('futur ou désordre');
      if (X.banks.some(b => !Number.isInteger(b.balance)) || tot(X) < 0 || E.summary(X, w).rav <= 0) no('comptes');
      const Q = makeHistory(E, () => X, () => w, { now: () => now }), C = Q.hChain(); if (C.some(c => c.err)) no('saisie en erreur');
      C.slice(-6).forEach((a, x, T) => T.slice(x + 1).forEach(b => { const M = Q.hBetween(a.k, b.k, C); if (M.v1 - M.v0 !== M.in - M.out + M.rise + M.gap - M.spend - M.exc) no('pas au centime'); }));
    }
    if (JSON.stringify(D0) !== j0) bad.push(E.iso(u) + ' : l\'état de départ a changé');
  }
  eq('demo: la suite va jusqu\'à maintenant, sans rien dans le futur', bad, []);
  { let X = S; for (let n = 0; n <= 25; n++) X = E.demoTo(X, t + n, at(t + n, 14, 30)); const Y = E.demoTo(S, t + 25, at(t + 25, 14, 30)), O = Y.invest.holdings[0];
    eq('demo: ouvert chaque jour ou d\'un coup, le même solde', tot(X), tot(Y));
    eq('demo: l\'ETF du mois acheté le 7', [O.orders.filter(o => o.i >= t).map(o => E.parts(o.i).d), O.qty === O.orders.reduce((a, o) => a + o.qty, 0)], [[7], true]);
    eq('demo: aucune saisie pendant le voyage à venir, sauf à l\'ouverture', Y.log.some(l => l.i >= next.start && l.i <= next.end), false);
    eq('demo: déjà à jour, rien ne change', E.demoTo(Y, t + 25, at(t + 25, 22, 0)) === Y, true); }
  { const Z = E.copy(S), p3 = E.parts(t + 3).d; Z.monthly = Z.monthly.filter(m => m.label !== 'Loyer').concat({ id: 'q1', day: p3, amount: -4321, label: 'Cours de piano', on: true, from: t }); Z.extras.push({ id: 'q2', i: t + 4, amount: -1234, label: 'Essai' }); Z.banks.push({ id: 'q3', name: 'Joint', balance: 55500 });
    const X = E.demoTo(Z, t + 24, at(t + 24, 9, 0)), L = [].concat(...X.log.filter(l => l.i >= t).map(l => l.pass.map(p => p.l)));
    eq('demo: ce qui a été essayé compte dans la suite', [L.includes('Cours de piano'), L.includes('Essai'), L.includes('Loyer'), X.banks.find(b => b.id === 'q3').balance], [true, true, false, 55500]);
    const V = E.copy(S); V.banks = []; eq('demo: sans compte, rien à continuer', E.demoTo(V, t + 5, at(t + 5, 9, 0)) === V, true);
    const K = E.copy(S); K.settings.carte = true; K.card = { day: 5, cut: 0, bank: 'b1', from: t, at: 0, b0: {}, ops: [], paid: {} }; eq('demo: carte à débit différé, sans saisie', E.demoTo(K, t + 5, at(t + 5, 9, 0)) === K, true); }
  process.env.TZ = TZ;
};
