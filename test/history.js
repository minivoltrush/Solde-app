/* Tests de src/history.js : historique des soldes, semaine et budget de la semaine.
   Heure de Paris imposée : les heures actives et le passage à l'heure d'hiver se calculent en heure locale. */
module.exports = function (E, eq) {
  const TZ = process.env.TZ; process.env.TZ = 'Europe/Paris';
  const makeHistory = require('../src/calc/history.js');
  const ts = (d, h, m) => new Date(d + 'T' + String(h).padStart(2, '0') + ':' + String(m || 0).padStart(2, '0') + ':00').getTime();
  const mk = (d, h, after, x) => Object.assign({ i: E.toDay(d), at: ts(d, h), after, banks: [{ name: 'B', before: after, after }], done: [] }, x || {});
  /* état minimal : 14 € par jour sur 8 h–22 h, soit 1 € par heure active */
  const base = log => { const S = E.blank(E.toDay('2026-11-01')); S.daily = { on: true, amount: 1400 }; S.settings.hAct = [8, 22]; S.log = log; return S; };
  let S = null, today = E.toDay('2026-12-05'), nowTs = ts('2026-12-05', 13);
  const H = makeHistory(E, () => S, () => today, { now: () => nowTs });
  const run = (st, f) => { S = st; H.clear(); return f(); };
  const last = st => run(st, () => H.hChain()).slice(-1)[0];

  /* une journée entière : 14 € attendus, 14 € dépensés */
  let c = last(base([mk('2026-11-30', 8, 100000), mk('2026-11-30', 22, 98600)]));
  eq('h: quotidien attendu', c.daily, -1400); eq('h: écart nul', c.tot, 0); eq('h: heures actives', c.H, 14);
  /* la nuit ne coûte rien */
  c = last(base([mk('2026-11-30', 22, 100000), mk('2026-12-01', 8, 99500)]));
  eq('h: nuit sans quotidien', c.daily, 0); eq('h: dépense de nuit = écart', c.tot, -500); eq('h: mot dépassement', run(base([]), () => H.ecartWord(-1001)), 'dépassement');
  eq('h: 10 € près', run(base([]), () => H.ecartWord(-1000)), 'dans le prévu');
  /* opération passée comptée comme attendue */
  c = last(base([mk('2026-11-30', 8, 100000), mk('2026-11-30', 22, 48600, { pass: [{ l: 'Loyer', a: -50000, k: '' }] })]));
  eq('h: opération passée', c.ops, -50000); eq('h: écart après loyer', c.tot, 0);
  /* saisie en erreur : ignorée, ses opérations passent à la suivante */
  const CH = run(base([mk('2026-11-30', 8, 100000), mk('2026-11-30', 12, 1, { err: true, pass: [{ l: 'Loyer', a: -50000, k: '' }] }), mk('2026-11-30', 22, 48600)]), () => H.hChain());
  eq('h: erreur marquée', CH[1].err, true); eq('h: opérations reportées', CH[2].ops, -50000); eq('h: écart sans l\'erreur', CH[2].tot, 0);
  /* le journal rangé par paie (le 28), la plus récente d'abord : erreur hors compte, jours reconstitués à part ; le cumul additionne les écarts
     des lignes, sauf les rentrées probables (le 29 nov. : + 50 € sans opération) */
  { const s = base([mk('2026-11-01', 8, 120000, { rec: true }), mk('2026-11-02', 8, 119000, { rec: true }), mk('2026-11-20', 8, 100000), mk('2026-11-20', 22, 98600), mk('2026-11-27', 22, 90000), mk('2026-11-28', 8, 1, { err: true }), mk('2026-11-29', 8, 95000), mk('2026-11-30', 22, 80000), mk('2026-12-01', 22, 70000, { exc: 5000 })]);
    s.pay = { day: 28, salary: 0, list: [] }; const J = run(s, () => H.hByPay(H.hChain()));
    eq('h: journal par paie', J.map(g => [E.iso(g.pay), g.cur, g.n, g.rec, g.C.length].join()).join(' · '), '2026-11-28,true,3,0,4 · 2026-10-28,false,3,2,5');
    eq('h: journal, cumul des écarts sans la rentrée', J.map(g => [g.m, g.sum].join()).join(' · '), '2,-20800 · 2,1200');
    eq('h: journal, soldes dans l\'ordre', J.map(g => g.v.join()).join(' · '), '95000,80000,70000 · 120000,119000,100000,98600,90000'); }
  eq('h: journal vide', run(base([]), () => H.hByPay(H.hChain())).length, 0);
  /* les chiffres d'une période : par jour, sans l'exceptionnel ; rythme depuis la première mise à jour */
  { const s = base([mk('2026-11-20', 22, 100000), mk('2026-11-21', 22, 98100), mk('2026-11-22', 12, 97400), mk('2026-11-22', 22, 93700), mk('2026-11-30', 22, 80000, { exc: 2500 }), mk('2026-12-01', 22, 88600)]), g = f => run(s, () => f(H.hChain())), t = E.toDay('2026-12-01');
    eq('h: chiffres, jours et écarts', g(CH => (X => [X.n, X.abs, Math.round(X.avg), X.near.toFixed(2), X.pause, X.trend].join())(H.hScore(CH, 0, t))), g(CH => (D => [D.length, D.reduce((a, d) => a + Math.abs(d.ord), 0) / D.length, Math.round(D.reduce((a, d) => a + d.ord, 0) / D.length), (D.filter(d => Math.abs(d.ord) <= 1000).length / D.length).toFixed(2), 8, null].join())(H.hByDay(CH))));
    eq('h: chiffres, écart d\'un jour à deux saisies', g(CH => H.hByDay(CH).map(d => [E.iso(d.i).slice(5), d.v, d.ord, d.n].join()).join(' ')), '11-21,-500,-500,1 11-22,-3000,-3000,2 11-30,-2500,0,1');
    eq('h: chiffres, rythme sur 12 jours', g(CH => H.hScore(CH, 0, t).week.toFixed(2)), (6 / (12 / 7)).toFixed(2));
    eq('h: chiffres, rien sur la période', g(CH => (X => [X.n, X.abs, X.near, X.week].join())(H.hScore(CH, t + 1, t))), '0,,,');
    eq('h: série de semaines', g(CH => [H.hStreak(CH, t), H.hStreak(CH, t + 7), H.hStreak(CH, t + 14)].join()), '1,1,0'); }
  /* salaire arrivé sans être coché : reconnu à 4 jours près du jour de paie */
  const P = log => { const s = base(log); s.pay = { day: 1, salary: 150000, list: [] }; return s; };
  c = last(P([mk('2026-11-30', 22, 100000), mk('2026-12-02', 8, 248600)]));
  eq('h: salaire reconnu', c.pass.some(o => o.l === 'Salaire (reconnu)'), true); eq('h: écart après salaire', c.tot, 0);
  c = last(P([mk('2026-12-14', 22, 100000), mk('2026-12-16', 8, 248600)]));
  eq('h: pas de salaire le 15', c.pass.some(o => o.auto), false); eq('h: hausse laissée en écart', c.tot, 150000);
  eq('h: paie à 4 jours près', run(P([]), () => H.hPayIn(E.toDay('2026-12-04'), E.toDay('2026-12-05'))), 150000);
  eq('h: paie trop loin', run(P([]), () => H.hPayIn(E.toDay('2026-12-06'), E.toDay('2026-12-07'))), 0);
  /* voyage : son budget par jour remplace le quotidien */
  const V = base([mk('2026-12-01', 8, 100000), mk('2026-12-01', 22, 95000)]); V.trips = [{ id: 't', name: 'Lyon', start: E.toDay('2026-12-01'), end: E.toDay('2026-12-02'), budget: 10000 }];
  c = last(V); eq('h: quotidien du voyage', c.daily, -5000); eq('h: voyage dans le prévu', c.tot, 0);
  /* frais payés en avance : hors du budget par jour, une opération ordinaire de l'historique */
  const V2 = base([mk('2026-12-01', 8, 100000), mk('2026-12-01', 22, 95000)]); V2.trips = [{ id: 't', name: 'Lyon', start: E.toDay('2026-12-01'), end: E.toDay('2026-12-02'), budget: 14000 }];
  V2.extras = (V2.extras || []).concat([{ id: 'xb', i: E.toDay('2026-11-20'), amount: -4000, label: 'Billets', trip: 't', dest: '', pre: 1 }, { id: 'xr', i: E.toDay('2026-12-01'), amount: -2000, label: 'Resto', trip: 't', dest: '' }]);
  /* 50 € par jour, dont 20 € notés ce jour-là : la vie de la journée en a 30. Le restaurant compte à son jour, que la banque l'ait déjà débité ou non */
  c = last(V2); eq('h: payé en avance, quotidien du voyage', c.daily, -3000); eq('h: 50 € partis en plus du restaurant noté : 20 € de trop', c.tot, -2000);
  { const V3 = E.copy(V2); V3.log[1].pass = [{ l: 'Resto', a: -2000, k: 'exceptionnel', x: 'xr' }]; c = last(V3); eq('h: 50 € partis, restaurant compris : dans le prévu', [c.ops, c.daily, c.tot].join(), '-2000,-3000,0'); }
  eq('h: payé en avance, opération prévue', run(V2, () => [H.hPlanned({ l: 'Billets', a: -4000, k: 'exceptionnel' }), H.hPlanned({ l: 'Resto', a: -2000, k: 'exceptionnel' })].join()), 'true,false');
  /* dépense notée sur place : une opération, hors des vues du budget ; les jours restants se partagent ce qui reste */
  const noted = (x, log) => { const S = base(log || [mk('2026-11-30', 22, 100000), mk('2026-12-01', 22, 100000 - x, { pass: [{ l: 'Cadeau', a: -x, k: 'exceptionnel', x: 'xg' }] })]); S.trips = [{ id: 't', name: 'Noël', start: E.toDay('2026-12-01'), end: E.toDay('2026-12-10'), budget: 10000 }]; S.extras = [{ id: 'xg', i: E.toDay('2026-12-01'), amount: -x, label: 'Cadeau', trip: 't', dest: '' }]; return S; };
  const Gn = noted(6000), d0 = E.toDay('2026-12-01'), trip = () => [...Array(10)].map((_, k) => H.pkCred(d0 + k));
  eq('t: cadeau noté, jours restants', run(Gn, () => trip().slice(4).join()), '667,667,667,667,667,667');
  eq('t: cadeau noté, budget des jours + cadeau = budget du voyage', Math.abs(run(Gn, () => trip().reduce((a, v) => a + v, 0)) + 6000 - 10000) <= 10, true);
  /* plus gros que la part du jour (10 €), il en sort : la part devient (100 − 60) / 10 = 4 €, ce jour-là et les suivants */
  c = last(Gn); eq('t: cadeau noté, pas un dépassement', [c.tot, c.ops, c.daily, c.nx].join(), '400,-6000,-400,0');
  /* la semaine : la journée est finie, ses 4 € non dépensés sont retournés au projet (les jours suivants en profitent), elle n'a donc ni marge ni manque */
  eq('t: cadeau noté, semaine prévue', run(Gn, () => { const w = H.weekStat(E.weekMon(d0)); return [w.prev, w.spent, w.ord].join(); }), '0,0,0');
  eq('t: cadeau noté, à confirmer : aujourd\'hui seul', run(Gn, () => Object.keys(H.pkUnk(E.weekMon(d0)).by).filter(k => H.pkUnk(E.weekMon(d0)).by[k]).join()), String(E.toDay('2026-12-05')));
  eq('t: pas encore dans les soldes, déjà retiré des jours suivants', run(noted(6000, [mk('2026-11-30', 22, 100000)]), () => H.pkCred(E.toDay('2026-12-07'))), 667);
  const Sm = noted(600), sm = run(Sm, () => [...Array(10)].map((_, k) => H.pkCred(d0 + k))); c = last(Sm);
  eq('t: petite dépense, le reste entre les jours restants, comme sur la page', [c.ops, c.daily, sm[6], Math.abs(sm.reduce((a, v) => a + v, 0) + 600 - 10000) <= 10].join(), '-600,-400,1567,true');
  eq('t: budget dépassé, plus rien', run(noted(12000), () => H.pkCred(E.toDay('2026-12-07'))), 0);
  const N0 = noted(6000); N0.extras = []; eq('t: sans dépense notée, le prévu', run(N0, () => trip().join()), Array(10).fill(1000).join());
  /* passage à l'heure d'hiver (25/10) : toujours 14 heures actives par jour */
  eq('h: heure d\'hiver', run(base([]), () => H.hActHours(ts('2026-10-24', 8), ts('2026-10-26', 8))), 28);
  /* montant fixé pour une semaine : il remplace le quotidien ces jours-là */
  const W = base([mk('2026-11-30', 8, 100000), mk('2026-11-30', 22, 98000)]); W.weekDly = { [E.weekMon(E.toDay('2026-11-30'))]: { m: 'perso', a: 2000 } };
  eq('h: semaine fixée', last(W).tot, 0);

  /* la semaine du 30/11 : 6 jours à 14 €, la dépense varie */
  const week = [mk('2026-11-29', 22, 100000), mk('2026-11-30', 22, 98000), mk('2026-12-01', 22, 97000), mk('2026-12-02', 22, 95600), mk('2026-12-03', 22, 92600), mk('2026-12-04', 22, 91200), mk('2026-12-05', 13, 90500)];
  const mon = E.toDay('2026-11-30'), Sw = base(week);
  const ws = run(Sw, () => H.weekStat(mon));
  eq('s: dépensé', ws.spent, 9500); eq('s: prévu à ce jour (75 h)', ws.prev, 7500); eq('s: écart', ws.ord, -2000);
  eq('s: budget de la semaine', run(Sw, () => H.weekBudget(mon)), 9800);
  /* de quoi est fait le budget : une semaine fixée à 14 €, une enveloppe de 200 € sur 4 jours (cas réel : 242 €) */
  const Wp = base(week); Wp.daily = { on: true, amount: 1200 }; Wp.weekDly = { [mon]: { m: 'perso', a: 1400 } }; Wp.trips = [{ id: 't', name: 'Fêtes', start: mon + 2, end: mon + 5, budget: 20000 }];
  eq('s: parts du budget', run(Wp, () => H.weekParts(mon).map(p => [p.trip || 'q', p.a, p.n].join('/')).join()), 'q/1400/3,Fêtes/5000/4');
  eq('s: parts = budget', run(Wp, () => H.weekParts(mon).reduce((x, p) => x + p.a * p.n, 0) - H.weekBudget(mon)), 0); eq('s: budget avec enveloppe', run(Wp, () => H.weekBudget(mon)), 24200);
  /* budget de la semaine : 6 crédits de 14 € (samedi ouvert à 13 h), 95 € dépensés */
  let pk = run(Sw, () => H.pocket(mon));
  eq('b: disponible', pk.now, 6 * 1400 - 9500); eq('b: crédit de demain', pk.next && pk.next.cr, 1400); eq('b: positif dimanche', E.iso(pk.zero), '2026-12-06');
  eq('b: au mieux dimanche soir', pk.end, 7 * 1400 - 9500);
  nowTs = ts('2026-12-05', 7); pk = run(base(week.slice(0, 6)), () => H.pocket(mon)); nowTs = ts('2026-12-05', 13);
  eq('b: avant 8 h, pas encore crédité', pk.now, 5 * 1400 - 8800);
  /* report : la semaine d'avant, suivie depuis le 29/11 au soir seulement */
  eq('b: semaine d\'avant sans intervalle, rien reporté', run(Object.assign(base(week), { daily: { on: true, amount: 1400, carry: true } }), () => H.pocket(mon)).carry, 0);
  const Sc = base([mk('2026-11-28', 22, 101000)].concat(week)); Sc.daily.carry = true; pk = run(Sc, () => H.pocket(mon));
  eq('b: report de la semaine d\'avant', pk.carry, 2 * 1400 - 1000); eq('b: rien avant la première saisie', run(Sc, () => H.pkCred(E.toDay('2026-11-27'))), 0);
  eq('b: série (vendredi seul)', run(Sw, () => H.pkStreak()), 1);
  /* le budget dans le reste à vivre : saisie aujourd'hui (samedi), paie mercredi 9 : réserve de dimanche, lundi et mardi */
  const Rv = (bal, amt, anchor) => { const x = base(week); x.banks = [{ name: 'B', balance: bal }]; x.anchor = E.toDay(anchor || '2026-12-05'); x.pay = { day: 9, salary: 150000, list: [] }; x.daily.amount = amt; return x; };
  let rv = run(Rv(6000, 1400), () => H.pkRav());
  eq('rv: réserve de 3 jours', [rv.n, rv.F, rv.rav].join(), '3,4200,6000');
  eq('rv: budget dépassé, marge du reste à vivre', [rv.P, rv.now.rav - rv.now.F, rv.G, rv.stale].join(), '-1100,1800,1800,false');
  rv = run(Rv(6000, 2000), () => H.pkRav());
  eq('rv: budget plus grand que ce que le reste à vivre couvre', [rv.P, rv.F, rv.now.rav - rv.now.F, rv.G].join(), '2500,6000,0,-2500');
  rv = run(Rv(9000, 2000), () => H.pkRav());
  eq('rv: dépensé, le budget laisse la réserve et la marge', [rv.rav - rv.P, rv.G].join(), '6500,500');
  eq('rv: saisie d\'avant-hier, non relié', run(Rv(6000, 1400, '2026-12-03'), () => H.pkRav()).stale, true);
  /* à confirmer : dépense attendue depuis la dernière saisie, heure active par heure active (1 € par heure ici) ; budget relié au reste à vivre */
  const Uk = base([mk('2026-11-30', 8, 100000), mk('2026-12-04', 20, 95000)]), uk = run(Uk, () => H.pkUnk(E.weekMon(today)));
  eq('u: à confirmer depuis hier 20 h', [uk.u, uk.by[E.toDay('2026-12-04')], uk.by[today]].join(), '700,200,500');
  eq('u: juste après une saisie, rien', run(base([mk('2026-11-30', 8, 100000), mk('2026-12-05', 13, 95000)]), () => H.pkUnk(E.weekMon(today))).u, 0);
  eq('u: semaine passée, rien', run(Uk, () => H.pkUnk(E.weekMon(today) - 7)).u, 0);
  const rw = run(Rv(6000, 1400), () => H.ravWk());
  eq('u: semaine du reste à vivre composé', [rw.P, rw.F, rw.n].join(), '-1100,4200,3');
  eq('u: saisie ancienne, pas de semaine', run(Rv(6000, 1400, '2026-12-03'), () => H.ravWk()), null);
  /* le budget par semaine sur une période : décembre, 5 semaines coupées ; la première (1er–6) en cours, 5 matins crédités, 75 € dépensés */
  const dec = () => H.pkWeeks(E.toDay('2026-12-01'), E.toDay('2026-12-31'));
  let pm = run(Sw, dec);
  eq('m: semaines du mois', [pm.weeks.length, E.iso(pm.weeks[0].from), pm.weeks[0].all, pm.weeks[0].cr, pm.weeks[0].sp, pm.weeks[0].st].join(), '5,2026-12-01,8400,7000,7500,now');
  eq('m: totaux, effet sur le reste à vivre', [pm.net, pm.over, pm.done, pm.rest].join(), '-500,0,0,36400');
  const Cy = base(week); Cy.pay = { day: 9, salary: 150000, list: [] }; const cy = run(Cy, () => H.pkCycle());
  eq('m: cycle de paie et début du suivant', [E.iso(cy.m0), E.iso(cy.m1), cy.weeks.length, E.iso(cy.nx.from), E.iso(cy.nx.to), cy.nx.st, cy.nx.all].join(), '2026-11-09,2026-12-08,5,2026-12-09,2026-12-13,next,7000');
  const cyN = run(Cy, () => H.pkCycle(undefined, 1)), cyP = run(Cy, () => H.pkCycle(undefined, -1)), cy2 = run(Cy, () => H.pkSpan(2));
  eq('m: cycle suivant, à venir', [E.iso(cyN.m0), E.iso(cyN.m1), cyN.weeks.every(w => w.st === 'next'), cyN.sp, cyN.k].join(), '2026-12-09,2027-01-08,true,0,1');
  eq('m: cycle précédent et dans deux cycles', [E.iso(cyP.m0), E.iso(cyP.m1), E.iso(cy2.m0), E.iso(cy2.m1)].join(), '2026-10-09,2026-11-08,2027-01-09,2027-02-08');
  today = E.toDay('2026-12-08'); nowTs = ts('2026-12-08', 13);
  pm = run(base(week.concat([mk('2026-12-06', 22, 89100), mk('2026-12-07', 22, 87700)])), dec);
  eq('m: semaine finie, suivie d\'une saisie', [pm.weeks[0].st, pm.weeks[0].sp, pm.weeks[1].st, pm.weeks[1].cr, pm.weeks[1].sp].join(), 'done,8900,now,2800,1400');
  eq('m: dans le budget à 10 € près', [pm.done, pm.ok, pm.net, pm.over, pm.nOver].join(), '1,1,900,0,0');
  pm = run(base(week.concat([mk('2026-12-06', 22, 89100), mk('2026-12-07', 22, 85000)])), dec);
  eq('m: semaine dépassée de plus de 10 €', [pm.over, pm.nOver, pm.net].join(), '1300,1,-1800');
  today = E.toDay('2026-12-05'); nowTs = ts('2026-12-05', 13);
  const Ss = base([mk('2026-12-02', 22, 100000), mk('2026-12-03', 22, 99000), mk('2026-12-04', 22, 98000), mk('2026-12-05', 13, 97500)]);
  eq('b: série de 2 jours', run(Ss, () => H.pkStreak()), 2);

  /* mémoire : même résultat tant que rien ne change, recalcul après une saisie */
  S = base(week.slice()); H.clear(); const a1 = H.hChain(), a2 = H.hChain(); eq('m: mémorisé', a1 === a2, true);
  S.log.push(mk('2026-12-05', 20, 90000)); eq('m: recalcul après saisie', H.hChain() !== a1 && H.hChain().length === a1.length + 1, true);
  H.clear(); eq('m: vidé', H.hChain() !== a1, true);


  /* entre deux mises à jour : de quoi est faite la différence de leurs soldes, au centime. 14 € par jour, un loyer, une saisie en erreur dont
     l'opération passe à la suivante, 50 € exceptionnels, 200 € entrés sans explication, 6 € de plus que prévu le dernier jour */
  const Ed = base([mk('2026-11-20', 8, 100000), mk('2026-11-21', 8, 48600, { pass: [{ l: 'Loyer', a: -50000, k: '' }] }), mk('2026-11-22', 8, 1, { err: true, pass: [{ l: 'Transport', a: -3000, k: '' }] }),
    mk('2026-11-23', 8, 37800, { exc: 5000 }), mk('2026-11-24', 8, 56400), mk('2026-11-25', 8, 51400, { pass: [{ l: 'Transport', a: -3000, k: '' }] })]);
  const btw = (a, b) => run(Ed, () => H.hBetween(a, b)), sure = M => M.v1 - M.v0 === M.in - M.out + M.rise + M.gap - M.spend - M.exc, m1 = btw(0, 5);
  eq('e: toute la période', [m1.v0, m1.v1, m1.d, m1.days, m1.in, m1.out, m1.exc, m1.rise, m1.gap, m1.spend, m1.plan].join(), '100000,51400,-48600,5,0,56000,5000,20000,0,7600,7000');
  eq('e: opérations regroupées, la plus grosse d\'abord', m1.ops.map(o => [o.l, o.a, o.n].join(' ')).join() + ' ' + m1.nOps, 'Loyer -50000 1,Transport -6000 2 3'); eq('e: les mises à jour de la période', m1.L.map(x => x.k).join(), '1,3,4,5');
  eq('e: toutes les paires, au centime', [0, 1, 3, 4, 5].every(a => [0, 1, 3, 4, 5].every(b => b <= a || sure(btw(a, b)))), true);
  eq('e: rien si l\'une manque, est en erreur, ou à l\'envers', [btw(0, 2), btw(2, 5), btw(0, 9), btw(5, 0), btw(3, 3)].join(), ',,,,'); eq('e: sans opération', [btw(3, 4).nOps, btw(3, 4).out].join(), '0,0');
  eq('e: rentrée reconnue, sans la mention', run(P([mk('2026-11-30', 22, 100000), mk('2026-12-02', 8, 248600)]), () => { const M = H.hBetween(0, 1); return [M.ops[0].l, M.in, M.spend, sure(M)].join(); }), 'Salaire,150000,1400,true');
  /* soldes repris d'un relevé, puis un trou : pas de prévu, ce que rien n'explique est dit à part */
  const Eg = base([mk('2026-11-01', 20, 90000, { rec: true, ops: [] }), mk('2026-11-05', 20, 80000, { rec: true, ops: [{ l: 'Virement reçu', a: 5000 }] }), mk('2026-11-12', 8, 60000), mk('2026-11-13', 8, 58600)]), mg = run(Eg, () => H.hBetween(0, 3));
  eq('e: relevés puis trou', [mg.in, mg.spend, mg.gap, mg.plan, sure(mg)].join(), '5000,16400,-20000,,true');
  /* la même période au cycle d'avant : paie le 1er, loyer le 5 en novembre et le 6 en décembre (juste après la limite), 14 € par jour puis 20 € */
  const Eb = P([mk('2026-10-31', 20, 100000), mk('2026-11-02', 20, 247200, { pass: [{ l: 'Salaire', a: 150000, k: 'paie' }] }), mk('2026-11-04', 20, 244400), mk('2026-11-06', 20, 191600, { pass: [{ l: 'Loyer', a: -50000, k: '' }] }), mk('2026-11-12', 20, 183200),
    mk('2026-12-01', 20, 156600), mk('2026-12-02', 20, 304600, { pass: [{ l: 'Salaire', a: 150000, k: 'paie' }] }), mk('2026-12-04', 20, 300600), mk('2026-12-05', 20, 248600, { pass: [{ l: 'Loyer', a: -50000, k: '' }] }), mk('2026-12-12', 20, 234600)]);
  Eb.monthly = [{ id: 'l', label: 'Loyer', amount: -50000, day: 5, on: true }]; Eb.pay = { day: 1, salary: 150000, list: [{ i: E.toDay('2026-11-01'), amount: 150000 }, { i: E.toDay('2026-12-01'), amount: 150000 }] }; today = E.toDay('2026-12-12'); nowTs = ts('2026-12-12', 21);
  const bf = (a, b) => run(Eb, () => H.hBefore(a, b)), b1 = bf(7, 9), b2 = bf(6, 9);
  eq('e: cycle d\'avant, mêmes jours, même loyer', [E.iso(b1.i0), E.iso(b1.i1), b1.out, b1.spend, run(Eb, () => H.hBetween(7, 9)).spend].join(), '2026-11-04,2026-11-12,50000,11200,16000');
  eq('e: loyer passé au bord, compté des deux côtés', [b2.out, b2.spend].join(), '50000,14000'); eq('e: moins de 5 jours, ou plus d\'un cycle : pas de comparaison', [bf(7, 8), bf(1, 9)].join(), ',');
  eq('e: pas suivi au cycle d\'avant', bf(1, 4), null); today = E.toDay('2026-12-05'); nowTs = ts('2026-12-05', 13);

  /* statistiques tirées de l'historique */
  eq('t: virement interne', JSON.stringify(run(base([]), () => H.hTransfers({ banks: [{ name: 'A', before: 100000, after: 90000 }, { name: 'B', before: 0, after: 10000 }] }))), JSON.stringify([{ from: 'A', to: 'B', v: 10000 }]));
  eq('t: trop petit pour un virement', run(base([]), () => H.hTransfers({ banks: [{ name: 'A', before: 100000, after: 98500 }, { name: 'B', before: 0, after: 1500 }] })).length, 0);
  eq('t: montants trop différents', run(base([]), () => H.hTransfers({ banks: [{ name: 'A', before: 100000, after: 90000 }, { name: 'B', before: 0, after: 9700 }] })).length, 0);
  const Sod = base(week.concat(mk('2026-12-05', 20, 84000)));
  eq('o: imprévu inhabituel', [...run(Sod, () => H.hOdd(H.hChain()))].join(','), '7');
  Sod.log[7].note = 'cadeau'; eq('o: une note retire la marque', run(Sod, () => H.hOdd(H.hChain())).size, 0);
  const Spu = base([{ i: today, after: 1, done: [], late: ['Loyer 500.00'], early: [] }, { i: today, after: 1, done: [], late: [], early: ['Loyer 500.00'] }]);
  eq('p: reportée puis passée le même jour : à l\'heure', run(Spu, () => H.hPunct()).length, 0);
  Spu.log[1].early = []; eq('p: reportée', JSON.stringify(run(Spu, () => H.hPunct()).map(x => [x.l, x.late])), '[["Loyer",1]]');
  const r = run(base([mk('2026-11-30', 8, 100000), mk('2026-11-30', 22, 98000)]), () => H.hRate(H.hChain().filter(c => c.tot != null), E.toDay('2026-11-30'), E.toDay('2026-11-30')));
  eq('r: dépense réelle par jour', JSON.stringify(r), JSON.stringify({ v: 2000, a: 2000, H: 14, n: 1 }));
  eq('r: moins d\'une journée active : rien', run(base([mk('2026-11-30', 8, 100000), mk('2026-11-30', 12, 99000)]), () => H.hRate(H.hChain().filter(c => c.tot != null), E.toDay('2026-11-30'), E.toDay('2026-11-30'))), null);
  eq('r: rythme réel (95 € sur 75 h actives)', run(Sw, () => H.realPace()).v, 1773);
  eq('r: rythme réel, trop peu de saisies', run(base(week.slice(0, 3)), () => H.realPace()), null);
  eq('q: estimation simple (105 € sur 89 h actives)', run(Sc, () => H.dailyEstimate()).v, 1650);
  eq('q: estimation simple, moins de 7 jours', run(Sw, () => H.dailyEstimate()), null);
  const ds = run(Sw, () => H.dailyStats());
  eq('q: stats IA (5 jours complets)', JSON.stringify([ds.n, ds.med, ds.prop, ds.lo, ds.hi]), JSON.stringify([5, 1400, 1750, 1300, 1850]));
  eq('q: stats IA, moins de 5 jours', run(base(week.slice(0, 5)), () => H.dailyStats()), null);


  /* invariants : écart = variation réelle − opérations passées − quotidien attendu, saisie par saisie (état du golden) */
  const G = require('./golden/etat.json'), CG = run(G, () => H.hChain()).filter(c => c.tot != null && !c.rec && !c.gap);
  eq('i: écart = réel − opérations − quotidien (' + CG.length + ' saisies)', CG.every(c => c.tot === c.real - c.ops - c.daily), true);
  /* les parts d'une journée font la journée : la dépense répartie jour par jour redonne celle des intervalles */
  const WD = run(Sw, () => H.weekDays(E.toDay('2026-11-29'), 8)), tot = WD.reduce((t, d) => t + d.spent, 0), CI = run(Sw, () => H.hChain()).filter(c => c.tot != null);
  eq('i: parts des jours = dépense des intervalles', Math.round(tot), Math.round(CI.reduce((t, c) => t + H.hSpend(c), 0)));
  /* changement d'heure (heure d'été, 29/03/2026) : une journée active reste de 14 h */
  eq('i: heure d\'été', run(base([]), () => H.hActHours(ts('2026-03-28', 8), ts('2026-03-30', 8))), 28);
  /* minuit : une saisie à 23 h 59 et une à 0 h 01 n'ont aucune heure active entre elles */
  eq('i: minuit sans heure active', run(base([]), () => H.hActHours(ts('2026-12-01', 23, 59), ts('2026-12-02', 0, 1))), 0);
  /* première utilisation : sans saisie, ni semaine ni budget */
  eq('i: sans saisie, budget nul', run(base([]), () => H.pocket(mon)).now, 0); eq('i: sans saisie, semaine vide', run(base([]), () => H.weekStat(mon)).n, 0);


  /* dépense réelle par jour : une seule règle (hRate) ; l'estimation simple la lit sur les 21 derniers jours, pas au-delà */
  { const L = [], d0 = E.toDay('2026-11-02'); let b = 200000; for (let k = 0; k <= 11; k++) { const day = E.iso(d0 + 3 * k); L.push(mk(day, 21, b)); b -= k < 4 ? 9000 : 4500; }
    const Sl = base(L), est = run(Sl, () => H.dailyEstimate()), ref = run(Sl, () => H.hRate(H.hChain().filter(c => c.tot != null && c.H > 0 && c.l.i > today - 21), today - 20, today));
    eq('q: estimation = hRate sur 21 jours', est.v, Math.max(0, Math.min(30000, Math.round(ref.v / 50) * 50)));
    eq('q: seule la part de l\'intervalle dans la fenêtre compte (1 700 avant)', est.v, 1500); }




  /* rentrée probable (le solde monte de plus de 5 € par journée active sans opération) : pas une dépense négative */
  { const Sr = base([mk('2026-11-30', 8, 100000), mk('2026-11-30', 22, 98600), mk('2026-12-01', 22, 130000)]), C = run(Sr, () => H.hChain().filter(c => c.tot != null));
    eq('r: rentrée probable repérée', run(Sr, () => C.map(c => H.hRise(c)).join()), 'false,true');
    eq('r: écartée de la dépense réelle', run(Sr, () => H.hRate(C, E.toDay('2026-11-30'), E.toDay('2026-12-01'))).v, 1400);
    eq('r: semaine type sans la rentrée', JSON.stringify(run(Sr, () => H.hWeekType(H.hChain())).map(v => v == null ? null : Math.round(v))), JSON.stringify([1400, null, null, null, null, null, null]));
    eq('r: une petite hausse reste une dépense (−2 €)', run(base([mk('2026-11-30', 8, 100000), mk('2026-11-30', 22, 100200)]), () => H.hRise(H.hChain()[1])), false);
    /* un remboursement oublié ne gonfle ni la semaine ni sa dépense : le jour vaut le prévu ; le bilan de la paie, lui, garde l'argent entré (4.4.8.3) */
    const m = E.toDay('2026-11-30'), D = run(Sr, () => H.weekDays(m)), W = run(Sr, () => H.weekStat(m));
    eq('r: semaine, chaque jour', D.slice(0, 3).map(d => Math.round(d.spent)).join(), '1400,1400,0'); eq('r: semaine, dépensé et écart', [W.spent, W.ord].join(), '2800,0');
    { const V = [mk('2026-11-22', 22, 200000)]; let v = 200000; for (let k = 1; k < 8; k++) { v += k === 4 ? 20000 : -1600; V.push(mk(E.iso(E.toDay('2026-11-22') + k), 22, v)); }
      const st = run(base(V), () => H.dailyStats()); eq('r: vrai quotidien, le jour caché est écarté, pas mis au prévu', st && [st.n, Math.round(st.med), st.ex.length].join(), '6,1600,1');
      const dd = run(base(V.slice(0, 5)), () => H.dailyDays()); eq('r: jours complets comptés avant les cinq nécessaires', [dd.ok.length, dd.ex.length].join(), '3,1'); }
    eq('r: paie, l\'argent entré compte', run(Object.assign(Sr, { anchor: E.toDay('2026-12-01') }), () => H.hSince(m)).sp, 1400 - 31400); }
  /* bilan d'un cycle : écart cumulé, dépense réelle par jour, semaines, plus gros dépassement */
  { const L = [mk('2026-11-23', 22, 100000)]; let v = 100000; [0, -2500, 0, 200, 0, 0, 300, -300, 0, 0].forEach((e, k) => { v += e - 1400; L.push(mk(E.iso(E.toDay('2026-11-23') + k + 1), 22, v)); });
    const st = run(base(L), () => H.hCycleStats(E.toDay('2026-11-24'), E.toDay('2026-12-03')));
    eq('b: saisies du cycle', st.n, 10); eq('b: écart cumulé', st.ecart, -2300); eq('b: prévu par jour', st.plan, 1400);
    eq('b: dépense réelle par jour', st.spend, 1630); eq('b: plus gros dépassement', st.big.ord + ' ' + E.iso(st.big.i), '-2500 2026-11-25');
    eq('b: pire semaine', st.worst ? E.iso(st.worst.a) : null, '2026-11-23'); eq('b: pas de meilleure semaine', st.best, null); }
  /* l'argent qui dort : plancher des derniers cycles, plus gros imprévu, amplitude ; rien avec un seul cycle */
  { const L = [mk('2026-09-26', 22, 50000)]; let v = 50000;
    for (let i = E.toDay('2026-09-27'); i <= E.toDay('2026-12-04'); i++) { if (E.parts(i).d === 27) v = { '2026-09-27': 200000, '2026-10-27': 210000 }[E.iso(i)] || 220000; else v -= 1400 + (E.iso(i) === '2026-10-10' ? 23000 : 0); L.push(mk(E.iso(i), 22, v)); }
    const St = base(L); St.anchor = E.toDay('2026-12-04'); const sl = run(St, () => H.hSleep(3));
    eq('d: deux cycles terminés', sl.cycles.length, 2); eq('d: plancher et son jour', sl.floor + ' ' + E.iso(sl.floorI), '136400 2026-10-26');
    eq('d: plus gros imprévu et son cycle', sl.shock + ' ' + E.iso(sl.shockStart), '23000 2026-09-27'); eq('d: ce qui sert, en moyenne', sl.swing, 52800);
    const S1 = base(L.slice(0, 20)); S1.anchor = E.toDay('2026-10-14'); eq('d: un seul cycle, rien', run(S1, () => H.hSleep(3)), null); }
  /* cône d'incertitude : dérive et dispersion par journée active ; rien avant 6 saisies comparables */
  { const L = [mk('2026-11-20', 8, 100000)]; let v = 100000; [-300, 200, -500, 100, -200, 0, -100, 300].forEach((e, k) => { v += e - 1400; L.push(mk(E.iso(E.toDay('2026-11-20') + k + 1), 8, v)); });
    const sp = run(base(L), () => H.hSpread());
    eq('c: dérive (−500 € sur 8 jours)', sp.mu, -62.5); eq('c: saisies', sp.n, 8); eq('c: écart type', Math.round(sp.sd), 250);
    eq('c: bande nulle au départ', JSON.stringify(H.hCone(sp, 50000, 0)), JSON.stringify({ lo: 50000, hi: 50000 }));
    const c4 = H.hCone(sp, 50000, 4); eq('c: bande à 4 jours (dérive −250 €, ±1,28 écart type × √4)', JSON.stringify(c4), JSON.stringify({ lo: 49110, hi: 50390 }));
    eq('c: bande symétrique autour de la dérive', c4.hi + c4.lo, Math.round(2 * (50000 + sp.mu * 4)));
    eq('c: trop peu de saisies', run(base(L.slice(0, 5)), () => H.hSpread()), null); }
  /* fantôme : écart cumulé depuis la paie ; une saisie à cheval compte au prorata, une rentrée probable est écartée */
  { const G = log => run(base(log), () => H.hGhost(E.toDay('2026-12-01')));
    eq('g: avant la paie ignoré', G([mk('2026-11-29', 8, 100000), mk('2026-11-29', 22, 90000)]).length, 0);
    eq('g: cumul', JSON.stringify(G([mk('2026-12-01', 8, 100000), mk('2026-12-01', 22, 97600), mk('2026-12-02', 22, 97000)])), JSON.stringify([{ i: E.toDay('2026-12-01'), v: -1000 }, { i: E.toDay('2026-12-02'), v: -200 }]));
    eq('g: à cheval, au prorata', G([mk('2026-11-30', 8, 100000), mk('2026-12-01', 22, 95200)])[0].v, -1000);
    eq('g: rentrée probable écartée', G([mk('2026-12-01', 8, 100000), mk('2026-12-01', 22, 140000), mk('2026-12-02', 22, 138000)]).map(g => g.v).join(), '-600'); }

  /* historique condensé (dix ans, engine.js squeezeLog) : une ligne par jour, les mêmes totaux au centime, projet compris */
  {
    const L = []; let v = 900000;
    for (let k = 0; k < 40; k++) { const d = E.iso(E.toDay('2026-09-01') + k);
      [[10, 0], [15, 30], [20, 0]].forEach(([h, m], n) => { const sortie = 300 + 70 * ((k * 3 + n) % 11), loyer = k === 4 && n === 1, paie = k === 27 && n === 2; v += (paie ? 200000 : 0) - sortie - (loyer ? 60000 : 0);
        L.push(mk(d, h, v, { at: ts(d, h, m), pass: loyer ? [{ l: 'Loyer', a: -60000, k: '' }] : [] })); }); }
    const st = base(L); st.pay = { day: 28, salary: 200000, list: [] }; st.trips = [{ id: 't', name: 'P', start: E.toDay('2026-09-12'), end: E.toDay('2026-09-14'), budget: 20000 }]; st.moves = [{ id: 'm', t: ts('2026-09-08', 12), from: 'cc:b', to: 's1', amount: 5000 }];
    const sommes = l => run(Object.assign({}, st, { log: l }), () => H.hChain().filter(c => c.tot != null).reduce((a, c) => [a[0] + c.tot, a[1] + c.daily, a[2] + c.ops], [0, 0, 0]).join());
    const C = E.squeezeLog(L, E.toDay('2026-12-01'), st);
    eq('h: condensé, une ligne par jour hors des jours du projet', C.length + ' ' + L.length, '47 120');
    eq('h: condensé, écarts, quotidien et opérations au centime', sommes(C), sommes(L));
  }
  if (TZ === undefined) delete process.env.TZ; else process.env.TZ = TZ;
};
