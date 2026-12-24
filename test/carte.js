/* Carte à débit différé (src/calc/carte.js) : dates, reste à vivre, mise à jour sans solde, historique jour par jour, cash flow. Données fictives. */
module.exports = (E, eq) => {
const makeHistory = require('../src/calc/history.js'), d = E.toDay, eur = c => (c / 100).toFixed(2), J = JSON.stringify;
const at = (i, h, m) => new Date(E.iso(i) + 'T00:00:00').getTime() + (h == null ? 15 : h) * 36e5 + (m || 0) * 6e4;
const HX = (S, t, h) => makeHistory(E, () => S, () => t, { now: () => at(t, h == null ? 15 : h) });
/* un compte, une paie, un loyer ; o : { bal, day, cut, pay, sal, rent, rday, dly, init, from } */
function base(o) {
  o = Object.assign({ bal: 150000, day: 31, cut: 0, pay: 28, sal: 180000, rent: 70000, rday: 5, dly: 2000, from: '2026-12-01' }, o); const t = d(o.from), b = E.blank ? E.blank() : {};
  const S = Object.assign(b, { banks: [{ id: 'b', name: 'Compte', balance: o.bal }], anchor: t, monthly: o.rent ? [{ id: 'lo', label: 'Loyer', amount: -o.rent, day: o.rday, on: true, from: 0 }] : [], extras: [], over: {}, moves: [], trips: [], log: [], history: [{ i: t, v: o.bal }],
    pay: { day: o.pay, salary: o.sal, list: [], status: '' }, daily: { on: o.dly > 0, amount: o.dly }, dailyHist: [{ i: 0, a: o.dly }], weekDly: {}, saving: 0, settings: Object.assign({}, b.settings, o.set) });
  return E.cardStart(S, t, at(t, 9), { day: o.day, cut: o.cut, bank: 'b', init: o.init });
}
const buy = (S, day, a, x, l) => E.cardPut(S, { i: typeof day === 'string' ? d(day) : day, a, x, l }, at(typeof day === 'string' ? d(day) : day, 12) + (buy.n = (buy.n || 0) + 1));
const per = (S, i) => { const p = E.cardPer(S, typeof i === 'string' ? d(i) : i); return [p.c0, p.c1, p.d].map(E.iso).join(' '); };

/* ---------- les dates ---------- */
eq('carte : fin de mois, tout le mois', per(base(), '2026-12-15'), '2026-12-01 2026-12-31 2026-12-31');
eq('carte : le jour du débit compte encore', per(base(), '2026-12-31'), '2026-12-01 2026-12-31 2026-12-31');
eq('carte : le lendemain, le débit suivant', per(base(), '2027-01-01'), '2027-01-01 2027-01-31 2027-01-31');
eq('carte : débit le 5, achats du mois d\'avant', per(base({ day: 5, cut: 31 }), '2026-12-15'), '2026-12-01 2026-12-31 2027-01-05');
eq('carte : débit fin de mois, arrêté le 25', per(base({ day: 31, cut: 25 }), '2026-12-26'), '2026-12-26 2027-01-25 2027-01-31');
eq('carte : débit le 5, sans arrêté à part', per(base({ day: 5 }), '2026-12-15'), '2026-12-06 2027-01-05 2027-01-05');
eq('carte : jours ouvrés, dernier jour ouvré du mois', per(base({ set: { workdays: true } }), '2027-01-10'), '2027-01-01 2027-01-29 2027-01-29');
eq('carte : jours ouvrés, le 5 un samedi, le lundi', per(base({ day: 5, set: { workdays: true } }), '2026-12-06'), '2026-11-06 2026-12-07 2026-12-07');
/* chaque jour a une seule période, qui se suivent sans trou, et l'arrêté ne dépasse jamais le débit */
{ let bad = 0; [[31, 0], [5, 31], [5, 0], [31, 25], [15, 10], [10, 15], [1, 0], [28, 27]].forEach(([day, cut]) => [false, true].forEach(w => { const S = base({ day, cut, from: '2026-01-10', set: { workdays: w } }); let p = E.cardPer(S, d('2026-01-10'));
    for (let i = d('2026-01-11'); i < d('2028-03-01'); i++) { const q = E.cardPer(S, i); if (i <= p.c1 ? q.k !== p.k : q.k !== p.k + 1 || q.c0 !== i) bad++; if (q.c0 > i || q.c1 < i || q.c1 > q.d) bad++; p = q; } })); eq('carte : une période et une seule par jour', bad, 0); }

/* ---------- le reste à vivre ---------- */
{ const S = base(), t = d('2026-12-10'), s = E.summary(S, t);
  /* 1 500 − loyer 700 ; débit le 31, le plus bas avant le débit suivant : après le loyer de janvier ; la paie du 28 décembre compte, pas celle du 28 janvier */
  eq('carte : solde du jour', s.now, 80000); eq('carte : reste à vivre', s.rav, 150000 - 70000 + 180000 - 70000); eq('carte : jour le plus bas', E.iso(s.to), '2027-01-05');
  eq('carte : jours partagés, aujourd\'hui compris', [s.days, s.perDay, E.iso(s.last)].join(), [22, Math.round(190000 / 22), '2026-12-31'].join());
  const S1 = buy(S, t, 4550), s1 = E.summary(S1, t); eq('carte : un achat baisse le reste à vivre d\'autant', s.rav - s1.rav, 4550); eq('carte : le compte ne bouge pas', s1.now, s.now);
  eq('carte : une seule opération à venir', J(E.ops(S1, t, d('2027-01-02')).filter(o => o.kind === 'carte').map(o => [o.id, E.iso(o.i), o.amount, o.n])), J([['card@' + (2026 * 12 + 11), '2026-12-31', -4550, 1]]));
  const S2 = buy(S1, t, 12000, 1, 'Pneus'); eq('carte : pas du quotidien, même effet sur le reste à vivre', s1.rav - E.summary(S2, t).rav, 12000);
  /* la courbe : le quotidien part avec le débit ; un achat du quotidien prend la place du montant du jour, un autre s'ajoute */
  const P0 = E.project(S, d('2027-01-01'), t).v, P1 = E.project(S1, d('2027-01-01'), t).v, P2 = E.project(S2, d('2027-01-01'), t).v, z = d('2026-12-31');
  eq('carte : la courbe ne baisse pas chaque jour', P0[d('2026-12-20')], P0[t]); eq('carte : débit prévu', P0[z - 1] - P0[z], 22 * 2000); eq('carte : débit prévu, 45,50 € notés aujourd\'hui', P1[z - 1] - P1[z], 21 * 2000 + 4550); eq('carte : débit prévu, plus les pneus', P2[z - 1] - P2[z], 21 * 2000 + 16550);
  /* pas à pas */
  const R = E.ravSteps(S2, t); eq('carte : pas à pas, première égalité', R.saisi + R.before.reduce((x, o) => x + o.amount, 0) - R.dly, R.base); eq('carte : pas à pas, seconde égalité', R.base + R.ops.reduce((x, o) => x + o.amount, 0) - R.saving - R.res, R.rav);
  const X = E.ravMix(Object.assign(E.copy(S2), { settings: Object.assign({}, S2.settings, { mix: { q: true } }) }), E.summary(S2, t)); eq('carte : composer, le quotidien restant', [X.parts.q.a, X.parts.q.n].join(), [21 * 2000, 21].join()); }

/* ---------- un achat prévu (« dans deux jours »), du quotidien ---------- */
{ const S = base(), t = d('2026-12-09'), f = t + 2, S1 = buy(S, f, 4500, 0, 'Coiffeur'), s0 = E.summary(S, t), s1 = E.summary(S1, t), z = d('2026-12-31');
  eq('prévu : retiré du reste à vivre dès qu\'il est noté', s0.rav - s1.rav, 4500); eq('prévu : dans le quotidien, la semaine le paie', E.project(S1, z, t).v[z] - E.project(S, z, t).v[z], 0);
  eq('prévu : plus gros que ces jours, le reste en plus', E.project(buy(S, f, 10000), z, t).v[z] - E.project(S, z, t).v[z], -(10000 - 3 * 2000));
  eq('prévu : pas du quotidien, en plus', E.project(buy(S, f, 4500, 1), z, t).v[z] - E.project(S, z, t).v[z], -4500);
  eq('prévu : pas encore sur la carte', [E.cardSum(S1, E.cardPer(S1, t).k, t).a, E.cardSum(S1, E.cardPer(S1, t).k, t).next, E.cardSum(S1, E.cardPer(S1, f).k, f).a].join(), '0,4500,4500');
  eq('prévu : le jour venu, rien ne saute', E.summary(S1, f).rav, s1.rav);
  /* la semaine (lundi 7 au dimanche 13) : l'argent de l'achat est gardé dès qu'il est noté */
  const mon = d('2026-12-07'), P0 = HX(S, t).pocket(mon), P1 = HX(S1, t).pocket(mon); eq('prévu : semaine, sans achat prévu', [P0.now, P0.free].join(), '6000,6000'); eq('prévu : semaine, 45 € vendredi', [P1.now, P1.free, P1.end].join(), [6000, 5500, 14000 - 4500].join());
  eq('prévu : semaine, le jour venu', [HX(S1, f).pocket(mon).now, HX(S1, f).pocket(mon).free].join(), '5500,5500');
  /* Composer retire déjà le quotidien : le chiffre ne baisse que de ce que la semaine ne peut pas payer (60 € disponibles, et 20 € par jour), et ne saute
     pas le jour venu */
  const net = (x, i) => { const y = E.copy(x); y.settings.mix = { q: true }; return E.ravMix(y, E.summary(y, i), { wk: HX(y, i).ravWk() }).v; }, n0 = net(S, t);
  eq('prévu, quotidien retiré : la semaine paie', [4500, 10000, 15000, 16000].map(a => n0 - net(buy(S, f, a), t)).join(), '0,0,5000,6000'); eq('prévu, quotidien retiré : deux achats', n0 - net(buy(buy(S, f, 7000), f + 1, 6000), t), 1000);
  eq('prévu, quotidien retiré : le jour venu, rien ne saute', [4500, 10000, 15000].map(a => net(buy(S, f, a), t) - net(buy(S, f, a), f)).join(), '0,0,0'); eq('prévu, quotidien retiré : pas du quotidien, en plus', n0 - net(buy(S, f, 4500, 1), t), 4500);
  { const R = HX(buy(S, f, 10000), t).pkRav(); eq('prévu : le budget disponible garde de quoi payer', [R.P, R.F, R.P + R.F].join(), [0, 20 * 2000, 6000 + 22 * 2000 - 10000].join()); }
  /* après l'arrêté, dans la même semaine : le quotidien de cette période ne le paie pas, il est retiré en entier */
  { const u = d('2026-12-30'), N = net(S, u); eq('prévu : la période suivante ne prend rien au quotidien de celle-ci', [N - net(buy(S, '2027-01-02', 8000), u), E.cardRest(buy(S, '2027-01-02', 8000), u, d('2026-12-31')).a].join(), '8000,4000'); }
  /* un jour de voyage : son budget paie, pas la semaine */
  { const V = E.copy(S); V.trips.push({ id: 'v', name: 'Noël', start: f, end: f + 2, budget: 15000, use: {} }); const a = E.summary(V, t).rav, b = net(V, t); eq('prévu un jour de voyage : pris sur son budget', [4500, 15000, 18000].map(x => a - E.summary(buy(V, f, x), t).rav).join(), '0,0,3000'); eq('prévu un jour de voyage : pas du quotidien, en plus', a - E.summary(buy(V, f, 4500, 1), t).rav, 4500); eq('prévu un jour de voyage : le quotidien ne paie rien', [4500, 18000].map(x => b - net(buy(V, f, x), t)).join(), '0,3000'); }
  /* après la période : débité plus tard, mais mis de côté dès qu'il est noté ; la courbe du compte, elle, ne le voit qu'à son débit */
  { const n1 = d('2027-01-03'), A = buy(S, n1, 4500), a = E.summary(A, t), R = E.ravSteps(A, t); eq('prévu après la période : retiré tout de suite', [s0.rav - a.rav, a.later, a.low.v - s0.low.v].join(), '4500,4500,0');
    eq('prévu après la période : pas à pas', R.base + R.ops.reduce((x, o) => x + o.amount, 0) - R.saving - R.res - R.later, R.rav); eq('prévu après la période : pas du quotidien, pareil', s0.rav - E.summary(buy(S, n1, 4500, 1), t).rav, 4500);
    eq('prévu après la période : quotidien retiré, retiré aussi', net(S, t) - net(A, t), 4500); eq('prévu après la période : un remboursement attend', E.summary(buy(S, n1, -4500), t).rav, s0.rav);
    /* le dernier jour de la période : l'achat du lendemain pèse déjà ; le lendemain, il est dans le débit de sa période */
    const v = d('2026-12-31'), B = buy(S, v + 1, 10000, 0, 'Demain'); eq('prévu le lendemain de l\'arrêté : la veille, il pèse déjà', E.summary(S, v).rav - E.summary(B, v).rav, 10000);
    eq('prévu le lendemain de l\'arrêté : le jour venu, une seule fois', [E.summary(S, v + 1).rav - E.summary(B, v + 1).rav, E.summary(B, v + 1).later].join(), '10000,0');
    /* deux périodes plus loin, et avec un achat dans la période */
    eq('prévu : une fois chacun', s0.rav - E.summary(buy(buy(A, f, 1000), '2027-02-10', 2000), t).rav, 7500);
    /* un projet : son budget, mis de côté dans sa période, paie ses achats du quotidien ; à cheval ou mis de côté d'avance, sa réserve pèse déjà */
    const V = (x, o) => { const n = E.copy(x); n.trips.push(Object.assign({ id: 'v', name: 'Ski', start: d('2027-01-02'), end: d('2027-01-05'), budget: 40000, use: {} }, o)); return n; }, k = (o, b) => E.summary(V(S, o), t).rav - E.summary(buy(V(S, o), n1, 4500, b), t).rav;
    eq('prévu après la période, un jour de projet : son budget paiera', [k({}), k({ start: d('2026-12-30') }), k({ now: true })].join(), '0,0,0'); eq('prévu après la période, un jour de projet : pas du quotidien, en plus', [k({}, 1), k({ start: d('2026-12-30') }, 1)].join(), '4500,4500'); } }

/* ---------- un retrait d'espèces : débité le jour même, jamais avec la carte ---------- */
{ const S = base(), t = d('2026-12-09'), z = d('2026-12-31'), draw = (st, i, a, x, now) => E.cardPut(st, { i, a, x, c: 1, l: '' }, at(now == null ? t : now, 12) + (buy.n = (buy.n || 0) + 1)), s0 = E.summary(S, t);
  const R1 = draw(S, t + 1, 10000, 1), s1 = E.summary(R1, t), id = R1.card.ops[0].id, P0 = E.project(S, z + 1, t).v, P1 = E.project(R1, z + 1, t).v;
  eq('retrait prévu demain : retiré du reste à vivre dès qu\'il est noté', s0.rav - s1.rav, 10000); eq('retrait : sort du compte son jour, pas avant', [P1[t] - P0[t], P1[t + 1] - P0[t + 1], P1[z] - P0[z]].join(), '0,-10000,-10000');
  eq('retrait : jamais sur la carte', [E.cardSum(R1, E.cardPer(R1, t).k, z).a, E.cardDebits(R1, t, z).length].join(), '0,0'); eq('retrait : une opération du compte', J(E.ops(R1, t, z).filter(o => o.kind === 'retrait').map(o => [E.iso(o.i), o.amount, o.label])), J([['2026-12-10', -10000, 'Retrait']]));
  const net = (x, i) => { const y = E.copy(x); y.settings.mix = { q: true }; return E.ravMix(y, E.summary(y, i), { wk: HX(y, i).ravWk() }).v; }; eq('retrait, quotidien retiré : retiré aussi', net(S, t) - net(R1, t), 10000);
  { const V = E.copy(S); V.trips.push({ id: 'v', name: 'Noël', start: t, end: t + 5, budget: 30000, use: {} }); eq('retrait un jour de projet : en plus de son budget', E.summary(V, t).rav - E.summary(draw(V, t + 1, 10000, 1), t).rav, 10000); }
  eq('retrait la veille d\'une nouvelle période : il pèse déjà', E.summary(S, z).rav - E.summary(draw(S, z + 1, 10000, 1), z).rav, 10000);
  /* après le débit, avec une paie entre les deux : le jour le plus bas est avant elle, le retrait pèse quand même, seul ou à plusieurs, et la courbe le voit son jour */
  { const V = E.copy(S); V.monthly = []; V.pay = Object.assign({}, V.pay, { day: 2, list: [{ i: d('2027-01-02'), amount: 200000 }] }); const v = E.summary(V, t).rav, a = d('2027-01-02'), b = d('2027-01-20'), one = draw(V, a, 10000, 1), two = draw(draw(one, b, 5000, 1), d('2027-03-03'), 700, 1), x = E.summary(two, t), R = E.ravSteps(two, t);
    eq('retrait après le débit, une paie entre les deux', [v - E.summary(one, t).rav, v - x.rav, x.later, E.project(V, b, t).v[b] - E.project(two, b, t).v[b]].join(), '10000,15700,15700,15000'); eq('retrait après le débit : pas à pas', R.base + R.ops.reduce((y, o) => y + o.amount, 0) - R.saving - R.res - R.later, R.rav); eq('retrait après le débit : pas compté deux fois', R.ops.filter(o => o.kind === 'retrait').length, 0); }
  /* du quotidien, si on le dit : pris sur ses jours, comme un achat */
  { const Q = draw(S, t, 3000, 0); eq('retrait du quotidien : pris sur le quotidien du jour', [E.cardNoted(Q, t), E.cardRest(S, t, z).a - E.cardRest(Q, t, z).a, s0.rav - E.summary(Q, t).rav].join(), '3000,2000,3000'); }
  /* le jour d'une saisie : pas encore dans ce solde, compté dès maintenant ; d'avant un solde tapé : déjà dedans */
  { const U = E.update(S, t, { b: 80000 }, [], [], null, at(t, 10)), W = draw(U, t, 5000, 1), o = E.ops(W, U.anchor, t + 3).find(x => x.kind === 'retrait'); eq('retrait après la saisie du jour : compté', [E.summary(U, t).rav - E.summary(W, t).rav, o && o.i - t, o && o.late - t].join(), '5000,1,0'); eq('retrait d\'avant un solde tapé : déjà dedans', [E.cardSeenBy(U, t - 1), E.cardSeenBy(U, t), E.ops(draw(U, t - 1, 5000, 1), U.anchor, z).filter(x => x.kind === 'retrait').length].join(), [t, 0, 0].join()); }
  /* la mise à jour, sans solde tapé : il part du compte, une fois ; puis il ne se corrige plus */
  { const u = t + 1, U = E.cardUpdate(R1, u, {}, [], [], null, at(u, 20)), o = R1.card.ops[0]; eq('retrait : validé, le compte baisse', [E.total(U) - E.total(E.cardUpdate(S, u, {}, [], [], null, at(u, 20))), E.ops(U, u, z).filter(x => x.kind === 'retrait').length].join(), '-10000,0'); eq('retrait : plus à corriger une fois passé', [E.cardOpen(R1, o), E.cardOpen(U, U.card.ops[0])].join(), 'true,false');
    eq('retrait : le reste à vivre ne bouge pas en le validant', E.summary(U, u).rav, E.summary(R1, u).rav);
    const L = E.cardUpdate(R1, u, {}, [id], [], null, at(u, 20)); eq('retrait : pas encore passé, reporté au lendemain', E.ops(L, u, z).filter(x => x.kind === 'retrait').map(x => [x.i - u, x.late - u].join()).join(), '1,0'); }
  /* prévu plus tard, coché « déjà passé » : il a eu lieu aujourd'hui */
  { const A = draw(S, t + 3, 6000, 1), U = E.cardUpdate(A, t, {}, [], [A.card.ops[0].id], null, at(t, 20)); eq('retrait : fait en avance', [U.card.ops[0].i - t, E.ops(U, t, z).filter(x => x.kind === 'retrait').length, E.cardOpen(U, U.card.ops[0])].join(), '0,0,false'); }
  /* l'historique : une dépense de son jour, une seule fois ; son passage au compte est neutre */
  { const spent = (x, i, q) => { const X = q ? draw(x, t, 6000, 0) : draw(x, t, 6000, 1), U = E.cardUpdate(X, t + 1, {}, [], [], null, at(t + 1, 20)); return HX(U, t + 2, 21).weekStat(d('2026-12-07')).spent; };
    eq('retrait : historique, du quotidien compte dans la semaine, sinon non', [spent(S, t, true), spent(S, t, false)].join(), '6000,0'); }
  /* corriger, changer d'avis, supprimer */
  { const o = R1.card.ops[0], K = E.cardPut(R1, { id: o.id, i: o.i, a: 10000, l: 'Marché', x: 0 }, 1), B = E.cardPut(K, { id: o.id, i: o.i, a: 8000, l: '', x: 1, c: 1 }, 2); eq('retrait devenu achat, et l\'inverse', [E.ops(K, t, z).filter(x => x.kind === 'retrait').length, K.card.ops[0].k === E.cardPer(S, o.i).k, B.card.ops[0].k === undefined, -E.ops(B, t, z).find(x => x.kind === 'retrait').amount].join(), '0,true,true,8000'); eq('retrait supprimé', E.summary(E.cardDrop(R1, o.id), t).rav, s0.rav);
    eq('retrait : libellé qui répète le mot, effacé', ['retrait', ' Retraits ', 'Retrait gare'].map(l => E.cardPut(S, { i: t, a: 1000, l, c: 1 }, 3).card.ops[0].l).join('|'), '||Retrait gare'); eq('retrait : reconnu dans le libellé', ['Retrait', 'retraits banque', 'DAB gare', 'Distributeur', 'Retraite aux flambeaux', 'Boulangerie', ''].map(l => +E.cardCash(l)).join(''), '1111000'); }
  /* autre jour de débit ; carte arrêtée : il reste prévu, au même jour */
  eq('retrait : un autre jour de débit n\'y change rien', E.cardSet(R1, { day: 5 }).card.ops[0].k, undefined); { const X = E.cardStop(R1, t, true); eq('retrait : carte arrêtée, il reste prévu', [X.extras.map(x => [E.iso(x.i), x.amount, x.label].join(' ')).join('|'), X.card.ops.length].join(), '2026-12-10 -10000 Retrait,0'); }
  /* le cash flow le compte une fois, à son jour */
  { const F = x => E.flux(x, t, 'cycle', {}), g = x => F(x).use.filter(u => !['free', 'rest', 'short'].includes(u.k)).reduce((a, u) => a + u.a, 0); eq('retrait : cash flow, une seule fois', g(R1) - g(S), 10000); }
  /* celui qu'on avait noté comme un achat (avant la 4.3.38) : converti une seule fois, s'il n'est pas passé */
  { const O = E.copy(buy(buy(buy(S, t + 1, 10000, 0, 'Retrait '), t + 1, 900, 0, 'Retraite aux flambeaux'), t, 1200, 0, 'Pain')), a = E.summary(O, t).rav; delete O.card.cv; E.cardOld(O); const C = O.card.ops.map(o => [o.c || 0, o.x || 0, o.k === undefined].join('')).join(); eq('ancien retrait noté en achat : converti', [C, E.summary(O, t).rav - a].join(), '11true,00false,00false,0');
    O.card.ops[1].l = 'Retrait'; E.cardOld(O); eq('ancien retrait : une seule fois', O.card.ops[1].c, undefined); } }

/* ---------- dépenser tout le reste à vivre amène le compte à zéro, pas en dessous ; mois après mois, on retrouve ce qui rentre moins les charges ---------- */
{ const CAS = [['fin de mois, paie le 28', {}], ['fin de mois, paie le 2', { pay: 2 }], ['le 5, achats du mois d\'avant', { day: 5, cut: 31 }], ['fin de mois, arrêté le 25', { cut: 25 }], ['le 5, paie le 28', { day: 5 }], ['le 1er', { day: 1 }]];
  CAS.forEach(([n, o]) => { let S = base(Object.assign({ dly: 0, bal: 200000, from: '2026-01-15' }, o)), mois = [], low = Infinity;
    for (let i = d('2026-01-15'); i < d('2027-02-01'); i++) { const p = E.cardPer(S, i); if (i === Math.max(p.c0, d('2026-01-15'))) { const r = E.summary(S, i).rav; mois.push(r); if (r > 0) S = buy(S, i, r, 1); const s = E.summary(S, i); if (s.rav !== Math.min(0, r)) low = NaN; }
      const due = E.due(S, i).filter(e => e.i <= i); if (due.length) S = E.cardUpdate(S, i, {}, [], [], null, at(i, 20)); low = Math.min(low, S.banks[0].balance); }
    eq('carte : ' + n + ', jamais sous zéro', low >= 0, true); eq('carte : ' + n + ', un mois ordinaire', mois.slice(2, 12).every(x => x === 110000), true); });
  /* deux rentrées par mois, le 1er et le 9 (retraites), débit en fin de mois */
  let S = base({ dly: 0, sal: 0, bal: 90000, from: '2026-01-15', rent: 50000 }), mois = []; S.monthly.push({ id: 'r1', label: 'Retraite', amount: 90000, day: 1, on: true, from: 0 }, { id: 'r2', label: 'Complémentaire', amount: 30000, day: 9, on: true, from: 0 });
  let low = Infinity; for (let i = d('2026-01-15'); i < d('2027-02-01'); i++) { const p = E.cardPer(S, i); if (i === Math.max(p.c0, d('2026-01-15'))) { const r = E.summary(S, i).rav; mois.push(r); if (r > 0) S = buy(S, i, r, 1); } if (E.due(S, i).some(e => e.i <= i)) S = E.cardUpdate(S, i, {}, [], [], null, at(i, 20)); low = Math.min(low, S.banks[0].balance); }
  eq('carte : retraites le 1er et le 9', [low >= 0, mois.slice(2, 12).join()].join(' '), 'true ' + Array(10).fill(70000).join()); }

/* ---------- la mise à jour sans solde ---------- */
{ let S = buy(base(), '2026-12-03', 3000); const t = d('2026-12-06'), k = E.cardPer(S, t).k;
  const N = E.cardUpdate(S, t, {}, [], [], null, at(t)); eq('sans solde : le loyer coché sort du compte', N.banks[0].balance, 80000); eq('sans solde : la saisie le dit', N.log[N.log.length - 1].calc, 1);
  eq('sans solde : aucune dépense', HX(N, t).hSince(t - 5).sp, 3000); eq('sans solde : le reste à vivre ne bouge pas', E.summary(N, t).rav, E.summary(S, t).rav);
  const R = E.cardUpdate(S, t, {}, ['lo@' + E.mkey(d('2026-12-05'))], [], null, at(t)); eq('sans solde : loyer décoché, le compte ne bouge pas', R.banks[0].balance, 150000);
  /* solde tapé : pris tel quel, l'écart est une dépense hors carte (un retrait) */
  const M = E.cardUpdate(S, t, { b: 76000 }, [], [], null, at(t)); eq('solde tapé : pris tel quel', [M.banks[0].balance, M.log[M.log.length - 1].calc].join(), '76000,'); eq('solde tapé : ce qui manque est une dépense', HX(M, t).hSince(t - 5).sp, 7000);
  /* le débit du mois */
  const z = d('2026-12-31'), D = E.cardUpdate(N, z, {}, [], [], null, at(z)); eq('débit : passé, le compte baisse du total', D.banks[0].balance, 80000 + 180000 - 3000); eq('débit : le mois est fermé', [D.card.paid[k].a, E.cardShut(D, k), per(D, z + 1)].join(), '3000,true,2027-01-01 2027-01-31 2027-01-31');
  eq('débit : aucune dépense de plus', HX(D, z).hSince(d('2026-12-01')).sp, 3000); eq('débit : un achat oublié rejoint le suivant', buy(D, '2026-12-30', 900).card.ops.pop().k, k + 1);
  /* en retard : reporté, le mois d'après ouvert quand même ; en avance : le mois se ferme ce jour-là */
  const L = E.cardUpdate(N, z, {}, ['card@' + k], [], null, at(z)); eq('débit en retard : reporté au lendemain', J(E.ops(L, z, z + 3).filter(o => o.kind === 'carte').map(o => [E.iso(o.i), o.amount])), J([['2027-01-01', -3000]])); eq('débit en retard : les achats de janvier vont au suivant', E.cardPer(L, z + 1).k, k + 1);
  const L2 = E.cardUpdate(L, z + 2, {}, [], [], null, at(z + 2)); eq('débit en retard : passé ensuite', [L2.banks[0].balance, L2.card.paid[k].a].join(), '257000,3000');
  const A = E.cardUpdate(N, z - 2, {}, [], ['card@' + k], null, at(z - 2)); eq('débit en avance : le mois se ferme', [A.banks[0].balance, per(A, z - 1)].join(), '257000,2026-12-30 2027-01-31 2027-01-31'); eq('débit en avance : pas prélevé deux fois', E.ops(A, z - 2, z + 5).filter(o => o.kind === 'carte').length, 0); }

/* ---------- l'historique, jour par jour ---------- */
{ let S = base(); const N = [[1, 1250], [2, 0], [3, 3810], [3, 640], [5, 2000], [8, 9900]]; N.forEach(([k, a]) => { if (a) S = buy(S, d('2026-12-01') + k - 1, a); }); S = buy(S, '2026-12-04', 25000, 1, 'Pneus');
  S = E.cardUpdate(S, d('2026-12-06'), {}, [], [], null, at(d('2026-12-06'), 19)); const t = d('2026-12-09'), H = HX(S, t), D = H.weekDays(d('2026-12-01'), 9), by = {}; N.forEach(([k, a]) => { by[k] = (by[k] || 0) + a; });
  eq('historique : chaque jour vaut ses achats', D.map(x => Math.round(x.spent)).join(), [1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => by[k] || 0).join()); eq('historique : le total', H.hSince(d('2026-12-01')).sp, 1250 + 3810 + 640 + 2000 + 9900);
  eq('historique : semaine en cours', [H.pocket(d('2026-12-07')).now, H.pkUnk(d('2026-12-07')).u].join(), [6000 - 9900, 0].join()); eq('historique : relié au reste à vivre', H.pkRav().stale, false);
  /* rien de noté depuis une semaine : des jours sans dépense */
  const H2 = HX(S, d('2026-12-20')); eq('historique : une semaine sans achat', H2.weekStat(d('2026-12-14')).spent, 0); eq('historique : la marge de cette semaine', H2.weekStat(d('2026-12-14')).ord > 11000, true); }
/* ce qui était déjà sur la carte au départ ne compte pas dans les jours ; il compte dans le débit et dans le budget du mois */
{ const k = E.mkey(d('2026-12-31')), S = base({ from: '2026-12-10', init: { [k]: 31240 } }), t = d('2026-12-10'); eq('départ : déjà sur la carte', E.cardSum(S, k, t).a, 31240); eq('départ : pas une dépense du jour', HX(S, t).hSince(t).sp, 0); eq('départ : retiré du reste à vivre', E.summary(base({ from: '2026-12-10' }), t).rav - E.summary(S, t).rav, 31240);
  const F = E.flux(S, t, 'cycle', { real: HX(S, t).hSince(d('2026-12-01')) }); eq('départ : dans le quotidien du mois', F.use.find(x => x.k === 'vie').g, 31240); }
/* débit le 5 et achats du mois d'avant : le 2, deux totaux attendent */
{ const S = base({ day: 5, cut: 31, from: '2026-12-02' }); eq('départ : deux débits en attente', E.cardWait(S, d('2026-12-02')).map(p => E.iso(p.d)).join(), '2026-12-05,2027-01-05'); eq('départ : après le débit, un seul', E.cardWait(base({ day: 5, cut: 31, from: '2026-12-08' }), d('2026-12-08')).map(p => E.iso(p.d)).join(), '2027-01-05'); }

/* ---------- le total de la banque, les réglages, l'arrêt ---------- */
{ let S = buy(base(), '2026-12-03', 3000); const t = d('2026-12-10'), k = E.cardPer(S, t).k, F = E.cardFix(S, k, 8000, t, at(t)); eq('total de la banque : la différence devient un achat', [E.cardSum(F, k, t).a, F.card.ops[1].a, F.card.ops[1].l].join(), '8000,5000,Achats non notés'); eq('total de la banque : le même, rien', E.cardFix(S, k, 3000, t, at(t)) === S, true);
  eq('total de la banque : en trop', [E.cardFix(S, k, 2500, t, at(t)).card.ops[1].a, HX(E.cardFix(S, k, 2500, t, at(t)), t).hSince(t - 9).sp].join(), '-500,2500');
  const C = E.cardSet(buy(S, '2026-12-28', 1000), { cut: 25 }); eq('réglages : arrêté le 25, chaque achat rejoint son débit', C.card.ops.map(o => o.k - k).join(), '0,1');
  S = buy(buy(buy(S, '2026-12-12', 700, 1, 'Cadeau'), '2026-12-13', 800), '2026-12-10', 100); const Z = E.cardStop(S, t, true), z0 = E.cardStop(S, t, false);
  eq('arrêt : le débit devient une opération, l\'achat prévu aussi', J(Z.extras.map(e => [e.label, E.iso(e.i), e.amount])), J([['Cadeau', '2026-12-12', -700], ['Carte à débit différé', '2026-12-31', -3100]])); eq('arrêt : ou rien', [z0.extras.length, z0.card.ops.length, E.cardOn(z0)].join(), '0,0,false'); }

/* ---------- une échéance payée avec la carte ---------- */
{ const S = base(), t = d('2026-12-10'); S.monthly.push({ id: 'ab', label: 'Abonnement', amount: -1500, day: 15, on: true, from: 0, card: d('2026-12-01') }); const k = E.cardPer(S, t).k, s = E.summary(S, t), z = d('2026-12-31');
  eq('échéance de la carte : plus une opération du compte', E.ops(S, t, z).filter(o => o.label === 'Abonnement').length, 0); eq('échéance de la carte : dans le débit', E.ops(S, t, z).find(o => o.kind === 'carte').amount, -1500); eq('échéance de la carte : à venir, pas encore sur la carte', [E.cardSum(S, k, t).a, E.cardSum(S, k, t).next, E.cardSum(S, k, d('2026-12-15')).a].join(), '0,1500,1500');
  eq('échéance de la carte : même reste à vivre que sur le compte, celle de janvier en moins', E.summary(base(), t).rav - s.rav, 1500);
  const F = E.flux(S, d('2026-12-20'), 'cycle', { real: HX(S, d('2026-12-20')).hSince(d('2026-12-01')) }); eq('échéance de la carte : une échéance dans le cash flow', F.use.filter(x => x.k === 'fixe' || x.k === 'abo').reduce((x, g) => x + g.a, 0), 71500); eq('échéance de la carte : pas du quotidien', HX(S, d('2026-12-20')).hSince(d('2026-12-01')).sp, 0); }

/* la payer avec la carte ou de nouveau par le compte ; celle d'avant le départ */
{ let S = base(); const t = d('2026-12-20'), ab = o => Object.assign({ id: 'ab', label: 'Abonnement', amount: -1500, day: 15, on: true, from: 0 }, o); S.monthly.push(ab()); S = E.cardRule(S, 'ab', true, 1);
  eq('échéance passée à la carte : dès la prochaine', E.iso(S.monthly[1].card), '2026-12-02'); S = E.cardUpdate(S, t, {}, [], [], null, at(t)); const k = E.cardPer(S, t).k, N = E.cardRule(E.copy(S), 'ab', false, at(t));
  eq('échéance rendue au compte : la carte garde celle qu\'elle a payée', [E.cardSum(S, k, t).a, N.card.ops.map(o => o.a + ' ' + o.x).join(), E.cardSum(N, k, t).a, N.monthly[1].card == null].join(' '), '1500 1500 1 1500 true');
  eq('échéance rendue au compte : la prochaine y revient', E.ops(N, t, d('2027-01-31')).filter(o => o.rule === 'ab').map(o => E.iso(o.i)).join(), '2027-01-15'); eq('échéance rendue au compte : celle de janvier pèse sur le compte', E.summary(N, t).rav - E.summary(S, t).rav, -1500);
  const P = base({ from: '2026-12-20' }); P.monthly.push(ab({ card: d('2026-12-01') })); eq('échéance d\'avant le départ : dans le total de départ', E.cardRules(P, d('2026-12-01'), d('2026-12-31')).length, 0); }

/* ---------- le jour du débit confirmé, le dernier achat noté ---------- */
{ const S = buy(base(), '2026-12-30', 3000), t = d('2026-12-31'), k = E.cardPer(S, t).k; S.over['card@' + k] = { ok: t, okT: 1 }; const N = buy(S, t, 700);
  eq('débit confirmé : un achat noté ensuite rejoint le suivant', [E.cardSum(N, k, t).a, E.cardSum(N, k + 1, t).a].join(), '3000,700');
  const I = buy(base({ init: { [k]: 5000 } }), '2026-12-03', 1000), D = E.ops(I, I.anchor, t).find(o => o.kind === 'carte'); eq('débit : le total de départ n\'est pas un achat', [D.amount, D.n].join(), '-6000,1');
  eq('dernier achat noté', [E.cardLast(I, d('2026-12-10')), E.cardLast(I, d('2026-12-02')), E.cardLast(base(), d('2026-12-10'))].map(E.iso).join(), '2026-12-03,2026-12-01,2026-12-01');
  I.notif = Object.assign({}, I.notif, { on: true, hour: 8, staleDays: 4 }); const P = E.plan(I, d('2026-12-05'), eur, E.iso), b = i => /Aucun achat noté depuis (\d+) jours/.exec(P.find(x => x.d === i).b) || [];
  eq('notification : quatre jours sans achat, pas avant', [b('2026-12-06')[1], b('2026-12-07')[1], b('2026-12-09')[1]].join(), ',4,6'); eq('notification : jamais « Paie demain »', P.some(x => /Paie demain|fin de cycle/.test(x.t + x.w)), false); }

/* ---------- cash flow et budget : la période de la carte ---------- */
{ const S = base({ sal: 0 }), t = d('2026-12-09'); eq('budget : aucune paie dans la période, un mois ordinaire', E.budget(S, t, { real: HX(S, t).hSince(d('2026-12-01')) }).mode, 'type'); }
{ const S = base(), t = d('2026-12-09'); S.monthly.push({ id: 'ab', label: 'Netflix', amount: -1500, day: 15, on: true, from: 0, card: d('2026-12-01') }, { id: 'sp', label: 'Salle de sport', amount: -3000, day: 3, on: true, from: 0 }); const C = E.aboCycle(S, t);
  eq('abonnements : la période de la carte, et ceux qu\'elle paie', [E.iso(C.from), C.len, C.tot, C.items.map(o => o.id + o.off).sort().join('/')].join(), '2026-12-01,31,4500,ab14/sp2'); }
{ let S = base(); [[2, 1500], [4, 2600], [9, 3000]].forEach(([k, a]) => { S = buy(S, d('2026-12-01') + k - 1, a); }); S = buy(S, '2026-12-08', 9000, 1, 'Lunettes'); S = buy(S, '2026-12-14', 5000, 0, 'Coiffeur'); S = E.cardUpdate(S, d('2026-12-06'), {}, [], [], null, at(d('2026-12-06')));
  const t = d('2026-12-09'), real = HX(S, t).hSince(d('2026-12-01')), F = E.flux(S, t, 'cycle', { real }), g = k => F.use.find(x => x.k === k) || { a: 0, g: 0 };
  eq('cash flow : la période', [E.iso(F.from), E.iso(F.to)].join(), '2026-12-01,2026-12-31'); eq('cash flow : le débit n\'est pas une dépense de plus', F.use.some(x => x.items.some(i => /débit différé/.test(i.label))), false);
  eq('cash flow : quotidien, parti et à venir', [g('vie').g, g('vie').a].join(), [7100, 7100 + 0 + 21 * 2000 + 5000].join()); eq('cash flow : lunettes à part', [g('exc').a, g('exc').g].join(), '9000,9000'); eq('cash flow : tout tombe juste', F.tin, F.tout);
  const V = E.budget(S, t, { real }); eq('budget : la période de la carte', [V.mode, V.n, V.days, V.eve.ok].join(), 'cycle,9,31,false'); eq('budget : libre', V.free, 180000 - 70000 - 9000 - g('vie').a); }

/* ---------- sans la carte, rien ne change : un projet « Sur mesure » dont le dépassement se reporte ---------- */
{ const S = base(), t = d('2026-12-10'), U = {}; S.settings.carte = false; delete S.card; S.anchor = t; S.log = [{ i: d('2026-12-01'), at: 0, after: 150000 }, { i: t, at: 1, after: 150000 }]; for (let i = 0; i < 10; i++) U[d('2026-12-01') + i] = 2500;
  S.trips = [{ id: 'n', name: 'Noël', start: d('2026-12-01'), end: d('2026-12-26'), budget: 25000, adv: { life: 'own', big: 'day', per: 1000, real: 1, carry: 1 }, use: U }]; const V = E.tripRun(S, S.trips[0], t);
  eq('projet sans la carte : jour en dépassement reporté', V.days[9].cr < 0, true); eq('projet sans la carte : la réserve reste la vie à venir', V.held, Math.max(V.rest, V.next)); eq('projet sans la carte : 16 jours à 10 €', V.held, 16000); }

/* ---------- un voyage payé avec la carte ---------- */
{ const S = base(); S.trips = [{ id: 'v', name: 'Lyon', start: d('2026-12-12'), end: d('2026-12-14'), budget: 30000 }]; let t = d('2026-12-10'); const s0 = E.summary(base(), t).rav; eq('voyage : son budget est réservé', s0 - E.summary(S, t).rav, 30000);
  { const P = E.tripUsed(buy(S, '2026-12-13', 8000), HX(buy(S, '2026-12-13', 8000), t).tripUse()), F = E.flux(P, t, 'cycle', { real: HX(P, t).hSince(d('2026-12-01')) }), g = F.use.find(x => x.k === 'trip');
    eq('voyage : un achat prévu sur place est déjà dans son budget', [s0 - E.summary(P, t).rav, E.ops(P, t, d('2026-12-31')).filter(o => o.kind !== 'mensuel' && o.amount < 0).map(o => o.amount).join('/')].join(), '30000,-8000/-22000'); eq('voyage : le cash flow aussi', [g.a, F.tin === F.tout].join(), '30000,true');
    const M = E.copy(P); M.trips[0].adv = { life: 'own', big: 'apart', real: 1, per: 5000 }; eq('voyage : un achat prévu plus gros que le montant de son jour', s0 - E.summary(E.tripUsed(M, HX(M, t).tripUse()), t).rav, 30000);
    M.trips[0].budget = 15000; eq('voyage : il manque la différence', s0 - E.summary(E.tripUsed(M, HX(M, t).tripUse()), t).rav, 18000); }
  let N = buy(S, '2026-12-12', 8000); t = d('2026-12-12'); N = E.tripUsed(N, HX(N, t).tripUse()); eq('voyage : un achat sur place sort de son budget', s0 - E.summary(N, t).rav, 30000); eq('voyage : ce qu\'il en reste', E.tripRun(N, N.trips[0], t).rest, 22000);
  t = d('2026-12-16'); N = E.tripUsed(N, HX(N, t).tripUse()); eq('voyage : terminé, le reste revient', s0 - E.summary(N, t).rav, 8000); }

/* ---------- au hasard : chaque achat est prélevé une fois et une seule, l'historique retrouve chaque jour ---------- */
{ let r = 7; const rnd = n => (r = (r * 1103515245 + 12345) & 0x7fffffff) % n; let bad = [];
  [[31, 0], [5, 31], [31, 25], [10, 0]].forEach(([day, cut]) => { let S = base({ day, cut, bal: 500000, from: '2026-02-10', set: { workdays: day === 5 } }), tot = 0; const by = {}; let out = 0, last = S.anchor;
    for (let i = d('2026-02-10'); i < d('2026-09-20'); i++) { const n = rnd(4); for (let j = 0; j < n; j++) { const a = 100 + rnd(6000), x = rnd(5) === 0 ? 1 : 0, f = rnd(12) === 0 ? 2 : 0; S = buy(S, i + f, a, x); tot += a; if (!x) by[i + f] = (by[i + f] || 0) + a; }
      if (rnd(6) === 0) { const L = E.due(S, i), late = L.filter(e => e.i <= i && rnd(5) === 0).map(e => e.id), early = L.filter(e => e.i > i && rnd(6) === 0).map(e => e.id), b0 = S.banks[0].balance; S = E.cardUpdate(S, i, {}, late, early, null, at(i, 8 + rnd(12))); last = i; void b0; } }
    const t = d('2026-09-19'); out = Object.values(S.card.paid).reduce((x, p) => x + p.a, 0); const wait = S.card.ops.filter(o => !E.cardShut(S, o.k)).reduce((x, o) => x + o.a, 0); if (out + wait !== tot) bad.push('débits ' + day + ' ' + (out + wait) + ' ' + tot);
    const H = HX(S, t, 23), D = H.weekDays(d('2026-06-01'), t - d('2026-06-01') + 1); D.forEach(x => { if (Math.abs(x.spent - (by[x.i] || 0)) > 1) bad.push(day + ' ' + E.iso(x.i) + ' ' + Math.round(x.spent) + ' ' + (by[x.i] || 0)); }); void last; });
  eq('carte : au hasard, sept mois', bad.slice(0, 6).join(' | '), ''); }
};
