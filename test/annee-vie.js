/* Tests de src/calc/annee-vie.js : « Votre année », la vie de tous les jours, sur l'année fictive de test/annee-etat.js. Ce qui part et ce qui reste font la variation
   du solde au centime, les flux de l'année sont la somme de ceux des cycles, un projet a partout le même total ; suivi commencé en route, mois sans mise à jour, projets à cheval
   sur deux années, un seul projet, rien du tout, carte à débit différé. */
module.exports = function (E, eq) {
  const make = require('./annee-etat.js'), HM = require('../src/calc/history.js'), d = E.toDay, iso = i => i == null ? null : E.iso(i), t = d('2026-12-08'), sum = (L, f) => L.reduce((s, x) => s + f(x), 0);
  const hx = (S, now) => { const T = now || t, H = HM(E, () => S, () => T, { now: () => new Date(E.iso(T) + 'T14:30:00').getTime() }); E.tripUsed(S, H.tripUse()); return H; };
  const S = make(E, t), H = hx(S), Y = 2026, fam = (F, side, k) => (F[side].find(g => g.k === k) || { a: 0 }).a;

  // les mises à jour : l'année entière, un suivi commencé en route, un trou avant le 1er janvier, rien
  const W = E.yearLogs(S, Y, t); eq('année, vie : de la dernière mise à jour d\'avant le 1er janvier à la dernière', [W.full, iso(W.a.i), iso(W.z.i), iso(W.from), W.L.every(l => l.i >= W.y0)].join(), 'true,2025-12-31,2026-12-07,2026-01-01,true');
  const Sm = make(E, t, { from: '2026-05-20' }), Hm = hx(Sm), Wm = E.yearLogs(Sm, Y, t); eq('année, vie : suivi commencé en mai', [Wm.full, iso(Wm.from), Wm.n === Sm.log.length].join(), 'false,2026-05-21,true');
  { const X = E.copy(S); X.log = X.log.filter(l => l.i < d('2025-12-26') || l.i > d('2026-02-20')); X.log.forEach(l => { if (l.i < d('2026-01-01')) l.i -= 60; }); eq('année, vie : une mise à jour de l\'automne d\'avant ne compte pas', E.yearLogs(X, Y, t).full, false); }
  { const X = E.copy(S), k = X.log.findIndex(l => l.i >= d('2026-07-01')), z = X.log[k].i; X.history = X.log.slice(0, k).map(l => ({ i: l.i, v: l.after })).filter((h, j, L) => !L[j + 1] || L[j + 1].i !== h.i); X.log = X.log.slice(k); const Z = E.yearSt(X), A = E.yearPays(S, Y, t), Q = E.yearPays(Z, Y, t), F0 = E.yearFlow(S, Y, t), F1 = E.yearFlow(Z, Y, t), W1 = E.yearLogs(Z, Y, t);
    eq('année, vie : un journal coupé en juillet se complète des soldes jour par jour', [E.yearLogs(X, Y, t).from === z, W1.full, W1.n === X.log.length, Q.kept === A.kept, Q.L.length === A.L.length, F1.delta === F0.delta].join(), 'true,true,true,true,true,true'); eq('année, vie : l\'état de départ n\'est pas touché', [X.log[0].i === z, E.yearSt(S) === S || !S.history.some(h => h.i < S.log[0].i)].join(), 'true,true'); }
  eq('année, vie : aucune mise à jour', [E.yearLogs(E.blank(t), Y, t), E.yearPays(E.blank(t), Y, t), E.yearFlow(E.blank(t), Y, t), E.yearTrips(E.blank(t), Y, t), E.yearBal(E.blank(t), Y, t), E.yearDates(E.blank(t), Y, t).length].join(), ',,,,,0');

  // les paies : un cycle par paie close, au montant de l'époque, ce qui en est gardé
  const P = E.yearPays(S, Y, t);
  eq('paies : dix cycles clos', [P.L.length, iso(P.L[0].i), iso(P.L[9].i)].join(), '10,2026-01-28,2026-10-28');
  eq('paies : le montant d\'avant l\'augmentation reste le sien', P.L.map(c => c.pay / 100).join(), '2080,2080,2080,2080,2080,2080,2140,2140,2140,2140');
  eq('paies : gardé, comme le bilan de chaque cycle', P.kept, sum(P.L, c => E.cycleBook(S, c.i, c.end).kept));
  eq('paies : la part, le meilleur et le plus dur', [P.rate === P.kept / P.pay, iso(P.best.i), iso(P.worst.i), P.worst.kept < 0].join(), 'true,2026-07-28,2026-05-28,true');
  eq('paies : ce qu\'il reste avant la suivante, en moyenne', P.left, Math.round(sum(P.L, c => E.cycleBook(S, c.i, c.end).end) / 10));
  eq('paies : vu en janvier, le dernier cycle de l\'année est clos', (() => { const j = d('2027-01-30'), X = make(E, d('2026-12-31')); X.pay.list.push({ i: d('2027-01-28'), amount: 214000 }); const L = E.yearPays(X, Y, j).L; return [L.length, iso(L[L.length - 1].i)].join(); })(), '12,2026-12-28');
  const Sh = E.copy(S); Sh.log = Sh.log.filter(l => !(l.i > d('2026-03-25') && l.i < d('2026-06-03'))); hx(Sh); const Ph = E.yearPays(Sh, Y, t);
  eq('paies : deux cycles sans mise à jour, et celui d\'après, ne se mesurent pas', Ph.L.map(c => c.kept == null ? '·' : 'x').join(''), 'xx···xxxxx');
  eq('paies : un seul cycle mesuré, rien à dire', E.yearPays(make(E, t, { from: '2026-10-10' }), Y, t), null);

  // ce que devient l'argent
  const F = E.yearFlow(S, Y, t, { abos: true }), chk = (n, F, W) => {
    eq(n + ' : entrées = sorties', sum(F.src, g => g.a) === F.tin && sum(F.use, g => g.a) === F.tin, true);
    eq(n + ' : ce qui reste est la variation du solde', fam(F, 'use', 'rest') - fam(F, 'src', 'short'), W.z.after - W.a.after);
    eq(n + ' : chaque famille est la somme de ses lignes', F.src.concat(F.use).every(g => g.k === 'rest' || g.k === 'short' || g.a === sum(g.items, x => x.a)), true); };
  chk('flux', F, W); chk('flux, suivi en route', E.yearFlow(Sm, Y, t, { abos: true }), Wm); chk('flux, mois sans mise à jour', E.yearFlow(Sh, Y, t, { abos: true }), E.yearLogs(Sh, Y, t));
  { const cyc = P.L.concat({ i: d('2026-11-28'), end: t }).map(c => E.fluxPast(S, c.i, c.end, { abos: true })), all = k => sum(cyc, C => fam(C, 'use', k)), b = E.cycleBook(S, d('2026-01-28'), d('2026-02-27')), F0 = E.flux(S, b.beforeI, 'past', { abos: true, span: { from: W.a.i + 1, to: b.beforeI }, day: () => 0, delta: b.before - W.a.after });
    eq('flux : la somme des cycles, plus les jours d\'avant la première paie', ['fixe', 'abo', 'exc', 'sav', 'inv'].map(k => all(k) + fam(F0, 'use', k) - fam(F, 'use', k)).join(), '0,0,0,0,0');
    eq('flux : quotidien et projets, ensemble, aussi', all('vie') + all('trip') + fam(F0, 'use', 'vie') + fam(F0, 'use', 'trip'), fam(F, 'use', 'vie') + fam(F, 'use', 'trip')); }
  eq('flux : onze paies, à leur vrai montant', F.src[0].items.map(x => x.n + ' × ' + x.a / 100).join(), '11 × 23180');
  eq('flux : une paie sans mise à jour dans son cycle compte quand même', E.yearFlow(Sh, Y, t).src[0].items[0].n, 11);
  eq('flux : l\'abonnement arrêté en mai n\'est payé que cinq fois', F.use.flatMap(g => g.items).find(x => x.label === 'Salle de sport').n, 5);
  eq('flux : moins de quatre semaines, rien', E.yearFlow(make(E, t, { from: '2026-11-16' }), Y, t), null);

  // les plus grosses dépenses : chacune sous son nom, sans l'épargne ni le quotidien
  const top = E.yearTop(F, 5); eq('dépenses : les cinq premières', top.map(x => x.l + ' ' + x.n).join(' | '), 'Loyer 12 | Transports 12 | Ski à Valmorel 2 | Bretagne 2 | Électricité 11');
  eq('dépenses : ni épargne, ni quotidien', E.yearTop(F, 99).some(x => /Épargne|Investissement|quotidien/.test(x.l)), false); eq('dépenses : sans flux', E.yearTop(null).length, 0);

  // les voyages et projets
  const T = E.yearTrips(S, Y, t);
  eq('projets : dans l\'ordre, sans celui à venir', T.L.map(x => x.name).join(' | '), 'Ski à Valmorel | Lisbonne | Festival | Bretagne | Anniversaire surprise | Noël');
  eq('projets : le total de chacun est celui de son récap', T.L.map(x => x.v - (z => z.done ? z.total : z.spent)(E.tripRecap(S, x.tr, t))).join(), '0,0,0,0,0,0');
  eq('projets : le même total dans les flux de l\'année', T.L.map(x => (F.use.find(g => g.k === 'trip').items.find(q => q.id === x.id) || {}).a - x.v).join(), '0,0,0,0,0,0');
  eq('projets : en tout, et les jours partis', [T.tot === sum(T.L, x => x.v), T.days].join(), 'true,24');
  eq('projets : le plus cher, le plus long, en cours, tenus', [T.top.name, T.long.name, T.now.map(x => x.name).join(), T.held + '/' + T.judged].join(), 'Ski à Valmorel,Bretagne,Noël,4/5');
  eq('projets : par jour, à côté d\'un jour ordinaire', [T.per, T.usual].join(), [Math.round(sum(T.L.slice(0, 4), x => x.v) / 24), Math.round(sum(T.L.slice(0, 4), x => x.usual) / 24)].join());
  eq('projets : les marches finissent sur ce qui est dépensé', T.L.every(x => x.pts[x.pts.length - 1] === x.v), true); eq('projets : payé d\'avance, puis un par jour', T.L[0].pre && T.L[0].pts.length, 8);
  { const one = make(E, t, { trips: [0] }); hx(one); const Q = E.yearTrips(one, Y, t); eq('un seul projet', [Q.L.length, Q.top.id === Q.long.id, Q.now.length].join(), '1,true,0'); }
  { const home = make(E, t, { trips: [4] }); hx(home); const Q = E.yearTrips(home, Y, t); eq('un projet chez soi : aucun jour parti, aucune comparaison', [Q.L.length, Q.days, Q.per, Q.long].join(), '1,0,,'); }
  { const X = E.blank(d('2027-05-01')), tr = (id, a, b) => ({ id, name: id, start: d(a), end: d(b), budget: 10000, home: 1 }); X.trips = [tr('noel', '2026-12-28', '2027-01-04'), tr('travaux', '2026-11-15', '2027-03-20')]; X.extras = [{ id: 'a', i: d('2026-12-30'), amount: -5000, label: 'A', trip: 'noel' }, { id: 'b', i: d('2026-12-01'), amount: -7000, label: 'B', trip: 'travaux' }];
    eq('projets à cheval : dans l\'année où ils commencent, et dans la suivante s\'ils y passent le plus de jours', [2026, 2027].map(y => (E.yearTrips(X, y, d('2027-05-01')) || { L: [] }).L.map(x => x.id).join('+')).join(' | '), 'travaux+noel | travaux'); }
  { const X = E.copy(S), k = X.log.findIndex(l => l.i >= d('2026-04-01')); X.log = X.log.slice(k); X.trips[0].use = {}; const Q = E.yearTrips(X, Y, t), q = Q.L[0]; eq('projets : commencé avant la plus ancienne mise à jour gardée, son budget ne se juge pas', [q.name, q.done, q.end0, Q.judged].join(), 'Ski à Valmorel,true,false,4');
    hx(S); X.trips[0].use = E.copy(S).trips[0].use || {}; const has = Object.keys(X.trips[0].use).length > 0; eq('projets : sauf si la vie de ses jours a été gardée', [has, E.yearTrips(X, Y, t).L[0].end0].join(), 'true,true'); }
  { const X = E.copy(S); X.trips.push({ id: 'z', name: 'Rien', start: d('2026-10-01'), end: d('2026-10-02'), budget: 5000, home: 1 }); eq('projets : sans rien de connu, il n\'y est pas', E.yearTrips(X, Y, t).L.length, 6); }

  // le solde
  const B = E.yearBal(S, Y, t); eq('solde : le plus haut et le plus bas', [B.hi.v === Math.max(...B.pts.map(p => p.v)), B.lo.v === Math.min(...B.pts.map(p => p.v)), B.neg].join(), 'true,true,0');
  { const X = E.blank(d('2026-03-01')); X.log = [[1, 100], [5, -20], [8, -50], [10, 30], [20, -1], [25, 40]].map(([k, v]) => ({ i: d('2026-01-01') + k, after: v })); const Q = E.yearBal(X, Y, d('2026-03-01')); eq('solde : deux passages sous zéro, dix jours', [Q.neg, Q.negD, Q.n, Q.every, iso(Q.from)].join(), '2,10,6,4.8,2026-01-02'); eq('solde : la moyenne pèse chaque jour autant', Q.avg, 23); }
  eq('solde : la moyenne tient entre le plus bas et le plus haut', B.avg > B.lo.v && B.avg < B.hi.v, true);

  // les semaines
  const wk = (S, H, W) => E.yearWeeks(H.weekDays(W.from, W.z.i - W.from + 1), { act: H.hActLen(), bud: i => H.dlyDay(i), off: i => !!E.tripAt(S, i) }), K = wk(S, H, W);
  eq('semaines : une par semaine, les projets à part', [K.weeks.length, K.weeks.filter(w => w.off).length, sum(K.weeks, w => w.off)].join(), '50,7,24');
  eq('semaines : la vie des projets est celle de leur récap', Math.abs(sum(K.weeks, w => w.pr) - sum(T.L, x => sum(E.tripRun(S, x.tr, t).days, q => q.life))) < 10, true);
  eq('semaines : les mêmes que dans le budget', (() => { const A = H.pkWeeks(K.weeks[1].a, W.z.i).weeks, by = Object.fromEntries(A.map(w => [w.a, w])); return K.weeks.slice(1).filter(w => !w.off && w.n > 6.9).every(w => Math.abs(by[w.a].sp - w.sp) <= 1 && Math.abs(by[w.a].cr - w.bud) <= 7); })(), true);
  eq('semaines : tenues, la moins chère, la plus chère', [K.ok <= K.judged, K.low.sp === Math.min(...K.weeks.filter(w => w.n >= 6.9).map(w => w.sp)), K.top.sp === Math.max(...K.weeks.filter(w => w.n >= 6.9).map(w => w.sp))].join(), 'true,true,true');
  eq('semaines : trois semaines, rien', (() => { const X = make(E, t, { from: '2026-11-22' }), h = hx(X); return wk(X, h, E.yearLogs(X, Y, t)); })(), null);

  // les dates
  const g = { goals: [{ i: d('2026-08-29'), name: 'Matelas' }], envies: S.envies.past, caps: [{ i: d('2026-09-30'), c: 500000 }], opened: [{ i: d('2026-04-15'), l: 'LDDS' }] }, L = E.yearDates(S, Y, t, T, B, P, g), many = E.yearDates(S, Y, t, T, B, P, Object.assign({ max: 99 }, g));
  eq('dates : huit au plus, dans l\'ordre', [L.length, L.every((x, k) => !k || L[k - 1].i <= x.i)].join(), '8,true');
  eq('dates : l\'augmentation', many.filter(x => x.k === 'pay').map(x => iso(x.i) + ' ' + x.was + ' ' + x.v).join(), '2026-07-28 208000 214000');
  eq('dates : un achat de la liste d\'envies n\'est dit qu\'une fois', [many.filter(x => x.l === 'Vélo').length, (many.find(x => x.k === 'out') || {}).l].join(), '1,Lunettes');
  eq('dates : la plus grosse rentrée ponctuelle', many.find(x => x.k === 'in').l, 'Remboursement d\'impôts');
  { const X = E.copy(S); X.pay.list = P.L.map((c, k) => ({ i: c.i, amount: 200000 + k * 777 })); eq('dates : une paie qui varie chaque mois n\'est pas une augmentation', E.yearDates(X, Y, t, null, null, E.yearPays(X, Y, t), { max: 99 }).some(x => x.k === 'pay'), false); }
  { const X = make(E, t, { from: '2026-11-05' }), b = E.yearBal(X, Y, t), has = (B1, D) => D.some(x => x.k === 'hi' || x.k === 'lo'); eq('dates : le plus haut et le plus bas attendent six semaines de suivi', [b.pts.length > 7, b.to - b.from < 45, has(b, E.yearDates(X, Y, t, null, b, null, { max: 99 })), has(B, many)].join(), 'true,true,false,true'); }
  { const X = E.copy(Sm); X.history = X.history.slice(-100); eq('dates : le premier jour, quand le suivi a commencé en route', E.yearDates(X, Y, t, null, null, null, {})[0].k, 'first'); X.log = X.log.concat(Array.from({ length: 200 }, () => X.log[X.log.length - 1])); eq('dates : journal peut-être coupé, aucun premier jour annoncé', E.yearDates(X, Y, t, null, null, null, {}).some(x => x.k === 'first'), false); }

  // carte à débit différé : paies, flux et solde se taisent, les projets restent
  { const X = E.copy(S); X.settings.carte = true; X.card = { from: d('2026-06-01'), at: 0, b0: 0, day: 28, ops: [] }; if (E.cardOn(X)) eq('carte : ni paies, ni flux, ni solde ; les projets oui', [E.yearPays(X, Y, t), E.yearFlow(X, Y, t), E.yearBal(X, Y, t), E.yearTrips(X, Y, t).L.length > 0].join(), ',,,true'); else eq('carte : état de test à revoir', 1, 0); }
};
