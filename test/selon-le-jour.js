/* Tests du quotidien selon le jour (calc/engine.js : wdSplit, wdOf, wdAt, dailyAvg, dayMean, weekMax ; calc/selon-le-jour.js ; calc/history.js : hRows, hAlt,
   hWdTry, et la dépense d'un intervalle répartie comme ses jours comptent). Cas de départ : 18 € par jour en moyenne, une semaine qui coûte vraiment
   5, 14, 14, 16, 22, 46 et 9 €, des mises à jour à 22 h tous les un à quatre jours. */
module.exports = function (E, eq) {
  const TZ = process.env.TZ; process.env.TZ = 'Europe/Paris';
  const makeHistory = require('../src/calc/history.js'), d = E.toDay, sum = L => L.reduce((a, b) => a + b, 0), J = [500, 1400, 1400, 1600, 2200, 4600, 900], dow = i => (i + 3) % 7;
  const at22 = i => new Date(E.iso(i) + 'T22:00:00').getTime();
  let S, t, now; const H = makeHistory(E, () => S, () => t, { now: () => now });

  /* ---------- le partage d'une semaine ---------- */
  eq('jour : la semaine fait 7 × la moyenne', E.wdSplit(1800, J).join(), J.join());
  { let bad = 0; [1, 99, 500, 1300, 1337, 1750, 1800, 2215, 6543, 25001].forEach(a => [J, [1, 1, 1, 1, 1, 3, 1], [0, 0, 0, 0, 0, 1, 0], [463, 1331, 1290, 1402, 1880, 4722, 712]].forEach(w => { const r = E.wdSplit(a, w); if (sum(r) !== 7 * a || r.some(x => x < 0 || !Number.isInteger(x)) || r.filter(x => x % 100).length > 1) bad++; })); eq('jour : au centime, en euros entiers sauf un jour', bad, 0); }
  eq('jour : les centimes sur le jour le plus gros', E.wdSplit(1337, J).map(x => x % 100).join(), '0,0,0,0,0,59,0');
  eq('jour : à parts égales, chaque jour garde sa moyenne', E.wdSplit(1337, [5, 5, 5, 5, 5, 5, 5]).join(), Array(7).fill(1337).join());
  eq('jour : sans poids ou sans montant', E.wdSplit(1800, [0, 0, 0, 0, 0, 0, 0]).join() + '|' + E.wdSplit(0, J).join(), Array(7).fill(1800).join() + '|0,0,0,0,0,0,0');

  /* ---------- le moteur : lundi 5 octobre 2026, paie le 28 ---------- */
  const mon = d('2026-10-05'); eq('jour : le 5 octobre 2026 est un lundi', dow(mon), 0);
  const blank = () => { S = E.blank(mon); S.settings.workdays = false; S.banks = [{ id: 'b', name: 'Banque', balance: 100000 }]; S.anchor = mon; S.daily = { on: true, amount: 1800 }; S.pay = { day: 28, salary: 200000, status: '', list: [{ i: d('2026-10-28'), amount: 200000 }] }; };
  blank(); const flat = E.copy(S), W = (P, o) => Object.assign({ on: true, auto: false, P }, o || {});
  S.daily.wd = W([{ i: mon, w: J }]);
  eq('jour : ce que compte chaque jour', [0, 1, 2, 3, 4, 5, 6, 7].map(k => E.dailyOf(S, mon + k)).join(), J.concat(500).join());
  eq('jour : la moyenne reste lisible', [0, 5].map(k => E.dailyAvg(S, mon + k)).join(), '1800,1800');
  eq('jour : avant la première répartition, chaque jour pareil', E.dailyOf(S, mon - 1), 1800);
  eq('jour : le reste à vivre du jour d\'une mise à jour ne bouge pas', E.summary(S, mon).rav, E.summary(flat, mon).rav);
  eq('jour : une semaine entière coûte pareil', E.project(S, mon + 7).v[mon + 7] - E.project(S, mon).v[mon], E.project(flat, mon + 7).v[mon + 7] - E.project(flat, mon).v[mon]);
  eq('jour : le samedi fait sa marche', E.project(S, mon + 6).v[mon + 5] - E.project(S, mon + 6).v[mon + 4], -4600);
  { const x = E.copy(S); x.daily.wd.on = false; eq('jour : coupé, rien ne reste', JSON.stringify(E.project(x, mon + 20).v), JSON.stringify(E.project(flat, mon + 20).v)); }
  { const x = E.copy(S); x.daily.on = false; eq('jour : sans quotidien, zéro', E.dailyOf(x, mon + 5), 0); }
  /* la répartition est datée : une semaine passée garde la sienne */
  S.daily.wd.P = [{ i: mon, w: J }, { i: mon + 14, w: [1, 1, 1, 1, 1, 1, 1] }];
  eq('jour : chaque semaine prend la dernière répartition posée', [mon + 5, mon + 12, mon + 19].map(i => E.dailyOf(S, i)).join(), '4600,4600,1800');
  /* semaine fixée : sa moyenne se partage pareil ; un projet garde son budget */
  S.daily.wd.P = [{ i: mon, w: J }]; S.weekDly = { [mon + 7]: { m: 'perso', a: 3600 } };
  eq('jour : une semaine fixée se partage aussi', [7, 12].map(k => E.dailyOf(S, mon + k)).join(), '1000,9200'); eq('jour : au centime', sum([7, 8, 9, 10, 11, 12, 13].map(k => E.dailyOf(S, mon + k))), 7 * 3600);
  S.weekDly = {}; S.trips = [{ id: 'v', name: 'Voyage', start: mon + 5, end: mon + 6, budget: 20000 }];
  eq('jour : un projet qui remplace le quotidien garde ses jours', [4, 5, 6, 7].map(k => E.dailyOf(S, mon + k)).join(), '2200,0,0,500'); S.trips = [];
  /* maximum : la moyenne qui, partagée sur les jours restants, fait le reste à vivre */
  { const t1 = d('2026-10-23'), x = E.copy(S), y = E.copy(flat); x.anchor = y.anchor = t1 - 1; const a = E.weekMax(x, t1, E.weekMon(t1)), s = E.summary(x, t1); let c = 0; for (let i = t1; i < s.pay.i; i++) c += E.wdAt(x, i, a);
    eq('jour : maximum, le reste à vivre à moins de 3 € près', Math.abs(c - s.rav) < 300 && a !== s.perDay, true); eq('jour : maximum, pareil chaque jour inchangé', E.weekMax(y, t1, E.weekMon(t1)), E.summary(y, t1).perDay);
    /* du vendredi 23 au mardi 27 : 22 + 46 + 9 + 5 + 14 */
    eq('jour : moyenne des jours qui restent', E.dayMean(x, s).a, Math.round((2200 + 4600 + 900 + 500 + 1400) / 5)); eq('jour : moyenne, pareil chaque jour', JSON.stringify(E.dayMean(y, E.summary(y, t1))), '{"a":1800,"k":1,"sh":5}'); }

  /* ---------- un jour réglé à la main ---------- */
  { const r = E.wdMove(1800, J, 5, 6000, []); eq('à la main : le samedi monte, la semaine garde son total', r[5] + ' ' + sum(r), '6000 12600'); eq('à la main : les autres baissent à proportion', r.join(), '400,1200,1200,1300,1800,6000,700');
    const q = E.wdMove(1800, r, 4, 3000, [5]); eq('à la main : un jour déjà réglé ne bouge plus', q[5] + ' ' + q[4] + ' ' + sum(q), '6000 3000 12600');
    const z = E.wdMove(1800, q, 0, 9000, [4, 5]); eq('à la main : sauf si les autres n\'y suffisent pas', z[0] + ' ' + sum(z) + ' ' + [1, 2, 3, 6].map(k => z[k]).join() + ' ' + (z[4] < 3000 && z[5] < 6000), '9000 12600 0,0,0,0 true');
    eq('à la main : jamais plus que la semaine', E.wdMove(1800, J, 2, 99999, []).join(), '0,0,12600,0,0,0,0'); eq('à la main : jamais moins que zéro', E.wdMove(1800, J, 2, -500, [])[2], 0);
    eq('à la main : tout à zéro, le reste repart à parts égales', E.wdMove(700, [0, 0, 4900, 0, 0, 0, 0], 2, 1900, []).join(), '500,500,1900,500,500,500,500');
    let bad = 0; for (let k = 0; k < 7; k++) for (let v = 0; v <= 13000; v += 700) for (const a of [1800, 1337]) { const m = E.wdMove(a, E.wdSplit(a, J), k, v, [(k + 2) % 7]); if (sum(m) !== 7 * a || m.some(x => x < 0)) bad++; } eq('à la main : toujours au centime', bad, 0);
    eq('à la main : ce qui est montré est ce qui est compté', E.wdSplit(1337, E.wdMove(1337, E.wdSplit(1337, J), 5, 5000, [])).join(), E.wdMove(1337, E.wdSplit(1337, J), 5, 5000, []).join()); }

  /* ---------- lu dans les mises à jour ---------- */
  const row = (i, n) => { const x = [0, 0, 0, 0, 0, 0, 0]; let y = 0; for (let k = i - n + 1; k <= i; k++) { x[dow(k)]++; y += J[dow(k)]; } return { i, x, n, y }; };
  const gaps = [2, 3, 1, 4, 2, 1, 3], R = []; for (let i = mon + 1, k = 0; i < mon + 120; k++) { i += gaps[k % 7]; R.push(row(i, gaps[k % 7])); }
  /* volontairement prudent : les prix sont ramenés vers la moyenne */
  { const w = E.wdFit(R); eq('habitudes : du moins cher au plus cher, le même ordre', [0, 6, 1, 2, 3, 4, 5].map(k => w[k]).every((v, k, L) => !k || v >= L[k - 1] - 150), true); eq('habitudes : la vraie semaine, à 8 € près', w.every((v, k) => Math.abs(v - J[k]) <= 800), true); eq('habitudes : son total aussi', Math.abs(sum(w) - 12600) < 200, true);
    const big = R.map((r, k) => k === 20 ? Object.assign({}, r, { y: r.y + 60000 }) : r); eq('habitudes : une grosse dépense ponctuelle n\'en fait pas une', E.wdFit(big).every((v, k) => Math.abs(v - w[k]) <= 300), true); }
  eq('habitudes : pas assez de mises à jour', E.wdFit(R.slice(0, 9)), null); eq('habitudes : pas assez de jours', E.wdFit(Array.from({ length: 12 }, (_, k) => row(mon + k, 1))), null);
  { const P = E.wdWeeks(R, mon + 28, mon + 70); eq('habitudes : une répartition par lundi', P.map(p => p.i - mon).join(), '28,35,42,49,56,63,70');
    const cheat = R.map(r => r.i >= mon + 49 ? Object.assign({}, r, { y: r.y * 9 }) : r); eq('habitudes : un lundi ne connaît que les mises à jour d\'avant', JSON.stringify(E.wdWeeks(cheat, mon + 28, mon + 49)), JSON.stringify(P.slice(0, 4))); }

  /* ---------- l'historique : 17 semaines de mises à jour ---------- */
  const feed = (f, o) => { blank(); S.anchor = mon - 1; S.log = [{ i: mon - 1, at: at22(mon - 1), after: 900000, dly: 1800, banks: [], done: [], pass: [] }]; S.banks[0].balance = 900000; S.pay.salary = 0; S.pay.list = []; S.dailyHist = [{ i: mon - 1, a: 1800 }]; Object.assign(S, o || {});
    let i = mon - 1, b = 900000, k = 0; while (i < mon + 118) { const g = gaps[k++ % 7]; for (let q = 1; q <= g; q++) b -= f(i + q); i += g; S.log.push({ i, at: at22(i), after: b, dly: 1800, banks: [], done: [], pass: [] }); } S.anchor = i; S.banks[0].balance = b; t = i; now = at22(i) + 6e4; H.clear(); };
  feed(i => J[dow(i)]);
  const X = H.hWdTry(); eq('essai : selon le jour, bien plus juste', X.ok && X.b >= X.a + 5 && X.mb < X.ma / 2, true); eq('essai : 8 semaines', X.weeks, 8);
  { const alt = H.hAlt({ on: true, P: X.P }), base = H.hAlt(null); S.daily.wd = W(X.P, { auto: true }); H.clear(); const now2 = H.hChain().filter(c => c.tot != null);
    eq('essai : l\'écart annoncé est celui de l\'historique une fois activé', alt.map(x => x.k + ':' + x.ord).join(), now2.map(c => c.k + ':' + c.ord).join());
    eq('essai : et revient une fois coupé', H.hAlt(null).map(x => x.ord).join(), base.map(x => x.ord).join()); }
  /* la dépense d'un intervalle suit ses jours : la barre du jeudi ne prend pas la dépense du samedi */
  { S.daily.wd = W([{ i: 0, w: J }]); H.clear(); const w0 = mon + 70, D = H.weekDays(w0, 7); eq('jours : chaque jour ce qu\'il a coûté', D.map(x => Math.round(x.spent)).join(), J.join());
    const s = H.weekStat(w0); eq('jours : la semaine, dépensé et prévu', [s.spent, s.prev, s.ord].join(), '12600,12600,0'); eq('jours : le budget de la semaine', H.weekBudget(w0), 12600);
    const c = H.hChain().filter(x => x.tot != null), tot = c.reduce((a, x) => a + H.hSpend(x), 0), all = H.weekDays(mon, t - mon + 1).reduce((a, x) => a + x.spent, 0); eq('jours : la somme des jours est celle des mises à jour', Math.abs(tot - all) < 1, true);
    const r = H.hRate(c, t - 21, t, true); eq('rythme : une journée moyenne, même avec un samedi de moins', Math.round(r.a), 1800); eq('rythme : montant estimé', H.dailyEstimate().v, 1800); }
  /* chaque jour pareil : les poids valent 1, rien ne change */
  { delete S.daily.wd; H.clear(); const c = H.hChain().filter(x => x.tot != null); eq('jours : sans répartition, les heures seules', c.every(x => x.G === x.H), true); }
  /* une dépense qui ne dépend pas du jour : rien à proposer */
  { let sd = 7; const rnd = () => (sd = (sd * 1103515245 + 12345) % 2147483648) / 2147483648; feed(() => Math.round(1800 * (.4 + 1.2 * rnd()))); const Y = H.hWdTry(); eq('essai : une semaine sans habitude, rien à proposer', Y.ok, false); }
  /* trop court : rien à essayer */
  { feed(i => J[dow(i)]); S.log = S.log.slice(0, 8); t = S.log[7].i; now = at22(t); H.clear(); eq('essai : trop peu de mises à jour', H.hWdTry(), null); eq('essai : à la main, toujours possible', H.hWdTry(J).n > 0, true); }
  process.env.TZ = TZ === undefined ? '' : TZ; if (TZ === undefined) delete process.env.TZ;
};
