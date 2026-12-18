/* Tests de src/calc/age.js : l'âge de votre argent. Lots premier entré, premier sorti, virements vers l'épargne pris sur les euros
   récents, découvert à 0 jour remboursé par la rentrée suivante, minimum tant que la première saisie compte, fenêtre de 30 jours,
   et une chaîne réelle tirée de history.js (salaire reconnu). */
module.exports = function (E, eq) {
  const r1 = v => Math.round(v * 10) / 10;
  /* chaîne d'historique minimale : { l: { i, after }, first | prev, real, pass } */
  const chain = (d0, a0, steps) => { const CH = [{ l: { i: d0, after: a0 }, first: true }]; let after = a0;
    steps.forEach(([i, real, pass]) => { const prev = CH[CH.length - 1]; after += real; CH.push({ l: { i, after }, prev, real, pass: pass || [] }); }); return CH; };
  const S = E.blank(20000), pay = a => ({ l: 'Salaire', a, k: 'paie' });
  const A = chain(20000, 100000, [[20010, -30000], [20020, 130000, [pay(150000)]], [20030, -50000], [20040, -40000],
    [20050, 90000, [{ l: 'Virement', a: -50000, k: 'move' }, pay(150000)]]]);
  const R = E.ageRun(S, A);
  eq('âge : dépenses datées', R.spends.map(s => s.i - 20000 + ':' + s.a / 100 + ':' + r1(s.d)).join(), '10:300:10,20:200:20,30:500:30,40:400:20,50:100:30');
  eq('âge : la première saisie donne un minimum', R.spends.map(s => r1(s.m)).join(), '1,1,1,0,0');
  eq('âge : lots restants = solde', [R.lots.map(L => (L.i - 20000) + ':' + L.a / 100).join(), R.lots.reduce((s, L) => s + L.a, 0)].join('|'), '20:1000,50:1000|200000');
  eq('âge : moyenne pondérée sur 30 jours', [20030, 20040, 20050, 20060].map(d => r1(E.ageAt(R.spends, d).v)).join(), '22,24.5,26,22');
  eq('âge : minimum tant que la première saisie compte', [20050, 20060].map(d => E.ageAt(R.spends, d).min).join(), 'true,false');
  eq('âge : rien sur 30 jours', E.ageAt(R.spends, 20081), null);
  const M = E.moneyAge(S, A, 20060);
  eq('âge : aujourd\'hui', [M.age, M.min, M.from - 20000, M.spent, M.before].join(), '22,false,38,50000,22');
  eq('âge : paies et réserve', [M.pays.map(p => p - 20000).join('/'), M.pool, M.oldest - 20000, M.since - 20000].join(), '20/50,200000,20,0');
  eq('âge : courbe aux jours de saisie', M.pts.map(p => (p.i - 20000) + ':' + p.v).join(), '10:10,20:14,30:22,40:24.5,50:26');
  eq('âge : moins de 3 intervalles', E.moneyAge(S, A.slice(0, 3), 20020), null);
  eq('âge : aucune dépense depuis 30 jours', E.moneyAge(S, A, 20085), null);

  /* découvert : la dépense au-delà du solde a 0 jour, la paie suivante le rembourse d'abord */
  const B = E.ageRun(S, chain(20000, 10000, [[20005, -30000], [20010, 150000, [pay(150000)]]]));
  eq('âge : découvert à 0 jour', [r1(B.spends[0].d), r1(B.spends[0].m * 3)].join(), '1.7,1');
  eq('âge : la paie rembourse le découvert', B.lots.map(L => (L.i - 20000) + ':' + L.a).join(), '10:130000');
  eq('âge : solde de départ négatif', E.ageRun(S, chain(20000, -5000, [[20003, 15000]])).lots.map(L => L.a).join(), '10000');

  /* versement programmé (échéance avec destination) : pas une dépense, pris sur les euros récents ; hausse inexpliquée : un lot */
  const P = E.blank(20000); P.monthly = [{ id: 'm', label: 'Versement PEA', amount: -10000, day: 3, dest: 'bourse' }];
  const C = E.ageRun(P, chain(20000, 50000, [[20002, 30000], [20004, -10000, [{ l: 'Versement PEA', a: -10000, k: 'mensuel' }]], [20006, -20000]]));
  eq('âge : versement programmé hors dépenses', C.spends.map(s => (s.i - 20000) + ':' + s.a).join(), '6:20000');
  eq('âge : hausse inexpliquée en lot, versement sur le plus récent', C.lots.map(L => (L.i - 20000) + ':' + L.a).join(), '0:30000,2:20000');
  eq('âge : sans versement programmé, une dépense', E.ageRun(S, chain(20000, 50000, [[20004, -10000, [{ l: 'Versement PEA', a: -10000, k: 'mensuel' }]]])).spends.length, 1);
  eq('âge : saisie en erreur ignorée', E.ageRun(S, [A[0], { l: { i: 20001, after: 1 }, err: true }, A[1]]).spends.length, 1);

  /* chaîne réelle : historique des soldes, salaire arrivé sans être coché */
  const TZ = process.env.TZ; process.env.TZ = 'Europe/Paris';
  const makeHistory = require('../src/calc/history.js');
  const ts = (d, h) => new Date(d + 'T' + String(h).padStart(2, '0') + ':00:00').getTime();
  const mk = (d, h, after) => ({ i: E.toDay(d), at: ts(d, h), after, banks: [{ name: 'B', before: after, after }], done: [] });
  const H0 = E.blank(E.toDay('2026-10-01')); H0.daily = { on: true, amount: 1400 }; H0.settings.hAct = [8, 22]; H0.pay = { day: 1, salary: 150000, list: [] };
  H0.log = [mk('2026-10-20', 20, 80000), mk('2026-10-25', 20, 70000), mk('2026-10-30', 20, 60000), mk('2026-11-02', 20, 205000), mk('2026-11-10', 20, 190000)];
  const H = makeHistory(E, () => H0, () => E.toDay('2026-11-10'), { now: () => ts('2026-11-10', 21) });
  const MH = E.moneyAge(H0, H.hChain(), E.toDay('2026-11-10'));
  eq('âge : salaire reconnu dans l\'historique', E.iso(MH.pays[0]), '2026-11-02');
  eq('âge : historique, âge et minimum', [MH.age, MH.min].join(), '13,true');
  process.env.TZ = TZ;
};
