/* Tests de src/calc/envies.js : les envies et leur réserve. Un cas chiffré à la main, chaque geste (ajouter, avancer, reprendre, acheter, abandonner,
   changer l'ordre, étaler), la paie qui passe, puis des états tirés au hasard (suite fixe) où ce qui est annoncé doit être ce qui arrive. */
module.exports = function (E, eq) {
  const d = x => E.toDay(x), J = x => JSON.stringify(x), sum = L => L.reduce((t, x) => t + x.a, 0), iso = i => i == null ? '–' : E.iso(i).slice(5);
  /* paie le 28 : 2 000 € ; loyer 900, charges 300, Livret A 150 ; 20 € par jour. Un cycle de 31 jours garde 2 000 − 1 350 − 620 = 30 €, de 30 jours 50, de 28 jours 90 */
  const t = d('2026-12-10'), base = () => {
    const S = E.blank(t); S.settings.workdays = false; S.anchor = t; S.banks = [{ id: 'b1', name: 'Banque', balance: 44000 }];
    S.pay = { day: 28, salary: 200000, list: [{ i: d('2026-11-28'), amount: 200000 }], status: '' }; S.daily = { on: true, amount: 2000 };
    S.savings = [{ id: 'la', type: 'livretA', name: 'Livret A', start: { i: d('2026-11-01'), v: 100000 }, ops: [] }];
    S.monthly = [{ id: 'lo', day: 5, amount: -90000, label: 'Loyer', on: true, from: 0 }, { id: 'ch', day: 12, amount: -30000, label: 'Charges', on: true, from: d('2026-12-20') }, { id: 'pl', day: 30, amount: -15000, label: 'Épargne', on: true, from: d('2026-12-20'), dest: 'la' }];
    return S;
  };
  const o = x => Object.assign({ pace: 2000, real: null, dly: 2000, floor: 0, z: 0, sd: 0, pend: 0, rate: () => null }, x), S = base(), s = E.summary(S, t), way = (W, k) => W.L.find(x => x.w === k);
  /* 440 − 17 jours × 20 = 100 € la veille de la paie, 440 € de reste à vivre ; puis 130, 160 et 250 € aux veilles suivantes */
  eq('envies : cas de départ', [s.rav, s.eve.v, iso(s.pay.i)].join(), '44000,10000,12-28');

  /* ---------- La réserve dans le reste à vivre ---------- */
  { const V = E.copy(S); V.envies = { list: [{ id: 'e', name: 'x', a: 9000 }], log: [{ i: t, a: 5000 }], plan: [{ i: d('2026-12-28'), a: 3000 }], fix: [{ key: 'k', log: [{ i: t, a: 1000 }], plan: [{ i: d('2027-01-28'), a: 700 }], rel: d('2027-02-28') }] };
    eq('réserve : au fil des paies, puis la dépense étalée rendue', ['2026-12-10', '2026-12-27', '2026-12-28', '2027-01-28', '2027-02-28'].map(x => E.held(V, d(x))).join(), '6000,6000,9000,9700,8000');
    eq('réserve : sans envies, ou option coupée', [E.held(S, t), E.held(Object.assign(E.copy(V), { settings: { envies: false } }), t)].join(), '0,0');
    const v = E.summary(V, t), same = ['now', 'nowOk', 'raw', 'neg', 'days'].every(k => v[k] === s[k]) && J(v.low) === J(s.low) && J(v.eve) === J(s.eve) && J(v.P) === J(s.P);
    eq('réserve : retirée du reste à vivre seulement', [s.rav - v.rav, v.res, v.perDay === Math.round(v.rav / v.days), same].join(), '6000,6000,true,true');
    eq('réserve : opérations et projection inchangées', J([E.ops(V, t, t + 90), E.project(V, t + 90)]) === J([E.ops(S, t, t + 90), E.project(S, t + 90)]), true);
    const R = E.ravSteps(V, t); eq('réserve : dans la cascade, au centime', R.base + R.ops.reduce((x, y) => x + y.amount, 0) - R.saving - R.res, R.rav); }

  /* ---------- La place et les parts, à la main ---------- */
  { const P = E.enPlace(S, t, o()); eq('place : à chaque paie, le plus bas jusqu\'à la fin de l\'année suivie', P.C.slice(0, 5).map(c => c.room / 100).join(), '100,130,160,250,280');
    eq('place : montant à garder et mise de côté, le plus grand des deux', [E.enPlace(S, t, o({ floor: 4000 })).C[1].room, E.enPlace(Object.assign(E.copy(S), { saving: 6000 }), t, o({ floor: 4000 })).C[1].room].join(), '9000,7000');
    eq('place : la marge grandit avec le temps', (C => C[0].room - C[0].sure < C[1].room - C[1].sure && C[1].room - C[1].sure < C[3].room - C[3].sure)(E.enPlace(S, t, o({ z: 1, sd: 500 })).C), true);
    eq('place : déjà payé, pas encore débité', E.enPlace(S, t, o({ pend: 2500 })).C[1].room, 10500);
    eq('place : un rythme plus cher que le budget, ce cycle puis les suivants', (C => [C[0].low, C[1].low, C[0].room])(E.enPlace(S, t, o({ pace: 2100 })).C).join(), [10000 - 1700, 13000 - 4800, 16000 - 7900].join());
    eq('parts : égales tant que la place suit (160 € à la troisième paie), le reste à la dernière', J(E.enParts(P.C, 3, 24000, 0, 0).map(x => x.a)), '[5300,5300,5400,8000]'); eq('parts : égales', J(E.enParts(P.C, 2, 12000, 0, 0).map(x => x.a)), '[4000,4000,4000]');
    eq('parts : jamais plus que la place d\'une paie', J(E.enParts([{ i: 1, room: 3000 }, { i: 2, room: 3000 }, { i: 3, room: 9000 }], 2, 9000, 0, 0).map(x => x.r)), '[1500,3000,9000]'); }

  /* ---------- Les façons d'y arriver ---------- */
  const W = E.enWays(S, t, 24000, o()), rien = way(W, 'rien'), vers = way(W, 'vers'), jour = way(W, 'jour');
  eq('façons : sans rien changer, à la quatrième paie', [rien.k, iso(rien.i), rien.S.map(x => x.a).join('+')].join(), '3,02-28,5300+5300+5400+8000');
  eq('façons : un virement réduit, au moins un tiers gardé', [vers.k, vers.label, vers.x, vers.to, vers.n, vers.lim].join(), '2,Épargne,4000,11000,2,10000');
  eq('façons : un montant par jour plus bas, dès lundi, 15 % au plus', [jour.k, jour.to >= 1700 && jour.to < 2000, jour.weeks.every(m => m >= E.weekMon(t) + 7)].join(), '2,true,true');
  eq('façons : la conseillée', W.L[W.best].w, 'vers'); eq('façons : déjà possible', [E.enWays(S, t, 9000, o()).now, E.enWays(S, t, 9000, o()).L.length].join(), 'true,1');
  eq('façons : hors de portée dans l\'année', [E.enWays(S, t, 900000, o()).L[0].k, E.enWays(S, t, 900000, o()).best].join(), ',-1');
  eq('façons : tenir son budget quand on le dépasse', (X => [way(X, 'tenir') ? way(X, 'tenir').to : null, !way(X, 'jour')].join())(E.enWays(S, t, 12000, o({ pace: 2100, real: 2100 }))), '2000,true');
  { const X = E.enWays(S, t, 24000, o(), { cut: { rule: 'pl', x: 99999 } }); eq('façons : la baisse choisie reste bornée', way(X, 'vers').x, 10000); }

  /* ---------- Ajouter ---------- */
  const add = (st, id, a, w, oo, pos) => { const n = E.copy(st), X = E.enWays(n, t, a, oo || o(), pos != null ? { pos } : {}); E.enAdd(n, t, { id, name: id, a }, w === 'mieux' ? X.L[X.best] : way(X, w), oo || o(), pos); return n; };
  const A1 = add(S, 'cafe', 24000, 'rien'), e1 = A1.envies.list[0];
  eq('ajouter : première part prise, les autres prévues', [sum(A1.envies.log), J(A1.envies.plan.map(p => [iso(p.i), p.a])), iso(e1.due), iso(e1.say), iso(e1.was)].join(), '5300,[["12-28",5300],["01-28",5400],["02-28",8000]],02-28,02-28,02-28');
  eq('ajouter : le reste à vivre baisse de la part, rien d\'autre', [s.rav - E.summary(A1, t).rav, E.total(A1) === E.total(S), J(A1.extras) === J(S.extras), J(A1.over) === J(S.over)].join(), '5300,true,true,true');
  { const n = E.copy(A1); E.enKeep(n, t, o()); eq('enregistrer deux fois ne change rien', J(n), J(A1)); }
  const A2 = add(S, 'cafe', 24000, 'vers'), o2 = E.ops(A2, t, d('2027-03-01')).filter(x => x.rule === 'pl');
  eq('versement réduit : les deux échéances visées seulement', o2.map(x => iso(x.i) + ':' + x.amount).join(), '12-30:-11000,01-30:-11000,02-28:-15000'); eq('versement réduit : la date annoncée', iso(A2.envies.list[0].due), '01-28');
  { const n = E.copy(A2); n.over['pl@' + E.mkey(d('2027-01-30'))].amount = -12500; E.enUndo(n, t, n.envies.list[0]); eq('défaire : rétablit, sauf ce que vous avez changé vous-même', E.ops(n, t, d('2027-03-01')).filter(x => x.rule === 'pl').map(x => x.amount).join(), '-15000,-12500,-15000'); }
  const A3 = add(S, 'cafe', 24000, 'jour'); eq('par jour réduit : semaines datées, puis le montant habituel', [E.dailyOf(A3, t), E.dailyOf(A3, E.weekMon(t) + 7), E.dailyOf(A3, A3.envies.list[0].due + 7)].join(), [2000, jour.to, 2000].join());
  { const n = E.copy(A3); E.enDrop(n, t, 'cafe', false, o()); eq('abandonner : tout revient', [E.held(n, t), J(n.weekDly || {}), E.summary(n, t).rav].join(), ['0', '{}', s.rav].join()); }
  { const n = E.copy(A2); E.enDrop(n, t, 'cafe', false, o()); eq('abandonner : le versement retrouve son montant', [J(E.ops(n, t, t + 90)) === J(E.ops(S, t, t + 90)), E.summary(n, t).rav].join(), 'true,' + s.rav); }

  /* ---------- La paie passe ---------- */
  const pay = d('2026-12-28'), t1 = d('2026-12-29'), est = st => E.summary(st, t1).now, upd = (st, dv) => { const n = E.update(st, t1, { b1: est(st) + (dv || 0) }, [], [], null), ev = E.enKeep(n, t1, o()); return { n, ev }; };
  eq('jour de paie, soldes pas encore saisis : la part prévue tient lieu', [E.held(A1, pay - 1), E.held(A1, pay)].join(), '5300,10600');
  { const { n, ev } = upd(A1), b = J(n); eq('paie saisie comme prévu : la part prise une fois, dates tenues', [ev.part, sum(n.envies.log), n.envies.log[1].k, iso(n.envies.log[1].i), ev.late.length, iso(n.envies.list[0].due), E.held(n, t1)].join(), '6200,11500,part,12-28,0,02-28,11500');
    eq('même cycle, autre saisie : rien de plus', [E.enKeep(n, t1, o()).part, J(n) === b].join(), '0,true'); }
  { const { n, ev } = upd(A1, -9000), x = ev.late[0]; eq('une dépense imprévue : la date recule et se dit', [!!x && x.id, x && iso(x.from), x && x.to > x.from, n.envies.list[0].due === x.to, E.held(n, t1) <= E.enPlace(n, t1, o()).C[0].room].join(), 'cafe,02-28,true,true,true'); }
  { const { n, ev } = upd(A1, 15000), f = E.enFast(n, t1, o()); eq('une rentrée : l\'app propose d\'avancer, et ne prend rien seule', [ev.part, !!n.envies.early, iso(f.was), f.i < f.was, f.more > 0].join(), '6200,true,02-28,true,true');
    const H = E.held(n, t1), g = E.copy(n); E.enAdvance(g, t1, o()); eq('avancer : la part en plus prise, la date devient la plus proche', [E.held(g, t1) - H, g.envies.list[0].due === f.i, g.envies.early === undefined].join(), f.more + ',true,true');
    eq('avancer : le par jour annoncé est celui de l\'accueil', E.summary(g, t1).perDay, f.per); }
  { const { n, ev } = upd(A1, 90000); eq('la somme est là quand la réserve couvre le prix', (() => { const g = E.copy(n); E.enAdvance(g, t1, o()); return [ev.ok.length, g.envies.list[0].ok === t1, E.held(g, t1)].join(); })(), '0,true,24000'); }

  /* ---------- Un cycle dérape ---------- */
  { const n0 = E.update(A1, d('2026-12-20'), { b1: E.summary(A1, d('2026-12-20')).now - 14000 }, [], [], null), td = d('2026-12-20'); E.enKeep(n0, td, o()); const k = E.enLack(n0, td, o()), sL = E.summary(n0, td);
    eq('dérape : le manque, le par jour qui reste', [k.m, k.take, k.per === sL.perDay, E.enLack(A1, t, o())].join(), '7300,5300,true,');
    eq('dérape : ce qui manque, partagé entre les jours, est l\'écart entre le rythme et le par jour qui reste', Math.abs(k.m - (k.real - k.per) * E.enPlan(n0, td, o()).C[0].n) <= 100, true);
    eq('dérape : le matelas entamé n\'est pas un manque', [E.enLack(n0, td, o({ floor: 10000 })).m, E.enLack(E.update(A1, td, { b1: E.summary(A1, td).now }, [], [], null), td, o({ floor: 10000 }))].join(), '7300,');
    eq('dérape : déjà payé, pas encore débité', E.enLack(n0, td, o({ pend: 3000 })).m, 10300);
    const g = E.copy(n0), x = E.enMove(g, td, -k.take, o(), 'rep'); eq('dérape : reprendre dans la réserve', [x, E.held(g, td), E.summary(g, td).perDay === k.a.per, E.enLack(g, td, o())].join(), '-5300,0,true,');
    const h = E.copy(n0); h.envies.hold = k.hold; E.enKeep(h, td, o()); eq('dérape : garder la réserve, sans redemander', [E.enLack(h, td, o()), E.held(h, td)].join(), ',5300');
    const h2 = E.update(h, td + 1, { b1: E.summary(h, td + 1).now - 6000 }, [], [], null); eq('dérape : 60 € de plus, l\'app redemande', !!E.enLack(h2, td + 1, o()), true); }
  { const n = E.copy(A1), a = E.enMove(n, t, 99999, o()), b = E.held(n, t), c = E.enMove(n, t, -99999, o()); eq('ajuster : jamais plus que le prix, jamais sous zéro', [a, b, c, E.held(n, t)].join(), '18700,24000,-24000,0'); }

  /* ---------- Acheter ---------- */
  { const n = E.copy(A1); const r = E.enBuy(n, t, 'cafe', 23000, { id: 'x1', i: t + 1 }, o()), z = E.summary(n, t); eq('acheter : une opération, la part rendue', [r.got, E.held(n, t), n.extras[0].amount, n.extras[0].label, s.rav - z.rav, n.envies.list.length].join(), '5300,0,-23000,cafe,23000,0');
    eq('acheter : gardé dans la liste des achats', J(n.envies.past.map(p => [p.id, p.paid, p.got, sum(p.log), iso(p.i)])), '[["cafe",23000,5300,5300,"12-10"]]'); }
  { const n = E.copy(A1); E.enBuy(n, t, 'cafe', 23000, null, o(), t - 2); eq('déjà dans les soldes saisis : aucune opération, le vrai jour', [n.extras.length, E.held(n, t), iso(n.envies.past[0].i)].join(), '0,0,12-08'); }

  /* ---------- Plusieurs envies ---------- */
  const B = add(A1, 'velo', 9000, 'rien'), Q = E.enPlan(B, t, o()).Q; eq('file : la suivante après la première', [Q[0].e.id, Q[1].e.id, Q[1].k >= Q[0].k, Q[1].g1].join(), 'cafe,velo,true,33000');
  { const n = E.copy(B); E.enOrder(n, t, ['velo', 'cafe'], o()); const q = E.enPlan(n, t, o()).Q; eq('ordre changé : la petite passe d\'abord, rien n\'est repris', [q[0].e.id, q[0].e.due < d('2027-01-29'), E.held(n, t) >= E.held(B, t), q[1].k >= q[0].k].join(), 'velo,true,true,true'); }
  { const n = E.copy(B); eq('abandonner en gardant la part pour les suivantes', [E.enDrop(n, t, 'cafe', true, o()), E.held(n, t), n.envies.list[0].id].join(), '0,5300,velo'); const g = E.copy(B); eq('abandonner en rendant la part', [E.held(E.copy(B), t) - E.enDrop(g, t, 'cafe', false, o()) <= 9000, E.held(g, t) <= 9000, g.envies.list[0].id].join(), 'true,true,velo'); }
  { const X = E.enPlan(A1, t, o()), L = E.enLedger(A1, X, 'cafe'); eq('relevé : du dépôt à l\'achat, le cumul finit à zéro', J(L.map(x => [iso(x.i), x.a, x.r, x.k])), '[["12-10",5300,5300,"dep"],["12-28",5300,10600,"part"],["01-28",5400,16000,"part"],["02-28",8000,24000,"part"],["02-28",-24000,0,"achat"]]'); }

  /* ---------- Une dépense à date fixe, étalée ---------- */
  { const F = E.copy(S); F.monthly.push({ id: 'as', day: 10, amount: -12000, label: 'Assurance', on: true, from: d('2027-02-01'), every: 12, mk: E.mkey(d('2027-02-10')) }); const PL = E.enPlace(F, t, o()), f = E.enFixes(F, t, PL).find(x => x.key === 'as');
    eq('à date fixe : proposée, sa part par paie', [f.label, f.a, iso(f.i), f.m, f.share, f.on].join(), 'Assurance,12000,02-10,2,4000,false'); eq('à date fixe : pas ce qui revient chaque mois', E.enFixes(F, t, PL).some(x => x.key === 'lo'), false);
    E.enFix(F, t, 'as', true, o()); const x = F.envies.fix[0]; eq('étalée : une part tout de suite, une à la paie, rendue à celle qui ouvre le cycle de la dépense', [sum(x.log), J(x.plan.map(p => [iso(p.i), p.a])), iso(x.rel), E.held(F, t), E.held(F, d('2027-01-27')), E.held(F, d('2027-01-28'))].join(), '4000,[["12-28",4000]],01-28,4000,8000,0');
    E.enFix(F, t, 'as', false, o()); eq('cesser d\'étaler', [E.held(F, t), E.summary(F, t).rav].join(), '0,' + s.rav); }

  /* ---------- Ce qui en tient compte ailleurs ---------- */
  { const nt = E.copy(A1); nt.envies.list[0].due = t + 3; nt.notif.hour = 20; const P = E.plan(nt, t, c => (c / 100).toFixed(2), i => iso(i)), x = P[3]; eq('notification du jour où la somme est là', /Possible aujourd'hui : cafe/.test(x.t + ' ' + x.b), true); eq('notification : ce jour-là seulement', P.filter(y => /Possible aujourd/.test(y.t + y.b)).length, 1);
    nt.notif.kinds = Object.assign({}, E.KINDS, { env: false }); eq('notification coupée', E.plan(nt, t, c => '' + c, i => iso(i)).some(y => /Possible aujourd/.test(y.t + y.b)), false); }
  { const R = E.copy(S); R.banks[0].balance = 300000; R.log = [0, 1, 2, 3].map(k => ({ i: t - 9 + 3 * k, banks: [] })); const oa = { sp: { mu: 0, sd: 0 }, mat: 0, prof: 'ambi', pace: 2000, room: 1e9, n: 9 }, a0 = E.aside(R, t, oa), n = E.copy(R); n.envies = { list: [{ id: 'e', name: 'x', a: 50000 }], log: [{ i: t, a: 50000 }], plan: [] };
    eq('mettre de côté : la réserve n\'est jamais proposée', a0.raw - E.aside(n, t, oa).raw, 50000); }

  /* ---------- États au hasard : ce qui est annoncé est ce qui arrive ---------- */
  let seed = 18; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, ri = (a, b) => a + Math.floor(rnd() * (b - a + 1)); let bad = null, n = 0, nw = 0; const ways = {};
  const fail = (w, st, x) => { if (!bad) bad = w + ' ' + J(x); };
  for (let q = 0; q < 160 && !bad; q++) {
    const td = d('2026-03-01') + ri(0, 500), G = E.blank(td), sal = ri(140, 320) * 1000, fx = Math.round(sal * (.45 + rnd() * .35)); G.settings.workdays = rnd() < .4; G.anchor = td - ri(0, 2);
    G.banks = [{ id: 'b1', name: 'A', balance: ri(5000, 260000) }]; G.pay = { day: ri(1, 31), salary: sal, list: [], status: rnd() < .15 ? 'etat' : '' }; G.daily = { on: true, amount: ri(8, 36) * 100 }; G.saving = rnd() < .2 ? ri(0, 20) * 1000 : 0;
    G.savings = [{ id: 'la', type: 'livretA', name: 'L', start: { i: td - 200, v: 100000 }, ops: [] }]; G.monthly = [{ id: 'm1', day: ri(1, 28), amount: -Math.round(fx * .7), label: 'Loyer', on: true, from: 0 }, { id: 'm2', day: ri(1, 28), amount: -Math.round(fx * .3), label: 'Autre', on: true, from: 0 }];
    if (rnd() < .7) G.monthly.push({ id: 'pv', day: ri(1, 28), amount: -ri(3, 30) * 1000, label: 'Épargne', on: true, from: 0, dest: 'la' }); if (rnd() < .5) G.monthly.push({ id: 'an', day: ri(1, 28), amount: -ri(7, 60) * 1000, label: 'Annuel', on: true, from: 0, every: [3, 6, 12][ri(0, 2)], mk: E.mkey(td) + ri(0, 5) });
    if (rnd() < .3) G.trips = [{ id: 'v', name: 'V', start: td + ri(5, 90), end: td + ri(91, 99), budget: ri(100, 600) * 100 }].map(v => Object.assign(v, { end: v.start + ri(2, 9) })); if (rnd() < .4) G.extras = [{ id: 'x', i: td + ri(1, 120), amount: -ri(50, 500) * 100, label: 'X' }];
    const real = Math.round(G.daily.amount * (.8 + rnd() * .5)), oo = o({ pace: Math.max(real, G.daily.amount), real, dly: G.daily.amount, floor: ri(0, 3) * 5000, z: [0, .67, 1.28][ri(0, 2)], sd: ri(300, 2500), pend: rnd() < .2 ? ri(1, 60) * 100 : 0 });
    let st = G; if (rnd() < .4) { const X = E.enWays(st, td, ri(30, 400) * 100, oo), w = X.L[Math.max(0, X.best)], c = E.copy(st); E.enAdd(c, td, { id: 'av', name: 'avant', a: X.g1 - X.g0 }, w, oo); st = c; } if (rnd() < .3) { const f = E.enFixes(st, td, E.enPlace(st, td, oo))[0]; if (f) { st = E.copy(st); E.enFix(st, td, f.key, true, oo); } }
    const a = ri(20, 700) * 100, pos = (st.envies ? st.envies.list : []).length && rnd() < .3 ? 0 : null, X = E.enWays(st, td, a, oo, { pos }), s0 = E.summary(st, td); n++;
    if (new Set(X.L.map(x => x.w)).size !== X.L.length || X.L.length > 3) fail('façons en double', st, X.L.map(x => x.w));
    for (const w of X.L) {
      const c = E.copy(st); E.enAdd(c, td, { id: 'e', name: 'e', a }, w, oo, pos != null ? pos : undefined); const e = c.envies.list.find(x => x.id === 'e'), sc = E.summary(c, td), P = E.enPlan(c, td, oo), H = sum(c.envies.log), G1 = sum(c.envies.list), id = [q, w.w, w.k]; nw++; ways[w.w] = (ways[w.w] || 0) + 1;
      if (w.k != null && e.due !== w.i) fail('date tenue', c, id.concat(iso(w.i), iso(e.due)));
      if (w.k == null && w.w !== 'rien') continue; if (H < 0 || H > G1) fail('réserve entre zéro et le total', c, id.concat(H, G1)); if (c.envies.plan.some(p => !(p.a > 0) || p.i <= td)) fail('parts à venir', c, id.concat(c.envies.plan));
      if (P.Q.every(x => x.k != null) && H + sum(c.envies.plan) !== G1) fail('les parts font le prix', c, id.concat(H, sum(c.envies.plan), G1)); if (sc.rav !== E.summary(Object.assign(E.copy(c), { envies: undefined }), td).rav - E.held(c, td)) fail('reste à vivre moins la réserve', c, id);
      /* le par jour annoncé pour ce cycle est celui de l'accueil */
      if (w.per != null && pos == null && Math.abs(w.per - sc.perDay) > 1) fail('par jour annoncé', c, id.concat(w.per, sc.perDay));
      /* jamais plus que la place, aux paies où la réserve grandit */
      if (P.S.some(x => P.C[x.k].room < x.r - 100 && x.a > 0)) fail('part au-delà de la place', c, id.concat(P.S.map(x => [x.k, x.a, x.r, P.C[x.k].room]))); if (c.anchor !== st.anchor || J(c.banks) !== J(st.banks) || J(c.extras) !== J(st.extras)) fail('rien d\'autre ne bouge', c, id);
      const k1 = J(c); E.enKeep(c, td, oo); if (J(c) !== k1) fail('enregistrer deux fois', c, id); for (let k = 1; k < P.Q.length; k++) if (P.Q[k].k != null && P.Q[k - 1].k != null && P.Q[k].k < P.Q[k - 1].k) fail('ordre des dates', c, id);
      /* abandonnée aussitôt : l'état d'avant revient */
      const z = E.copy(c); E.enDrop(z, td, 'e', false, oo); if (J(E.ops(z, td, td + 400)) !== J(E.ops(st, td, td + 400)) || E.dailyOf(z, td + 40) !== E.dailyOf(st, td + 40)) fail('abandonnée : tout revient', z, id); if (!(st.envies || { list: [] }).list.length && E.summary(z, td).rav !== s0.rav) fail('abandonnée : reste à vivre', z, id.concat(E.summary(z, td).rav, s0.rav));
    }
  }
  eq('au hasard : dates, montants et par jour annoncés tenus (' + n + ' états, ' + nw + ' façons)', bad, null); eq('au hasard : chaque sorte de façon essayée', ['rien', 'vers', 'tenir', 'jour'].every(k => ways[k] > 5), true);
  /* ---------- Des mois qui passent : saisies tous les 2 à 5 jours, dépenses au hasard, un geste de temps en temps ---------- */
  let bad2 = null, nk = 0, seen = { late: 0, early: 0, lack: 0, ok: 0, buy: 0, wait: 0, hold: 0 }; const no = (w, x) => { if (!bad2) bad2 = w + ' ' + J(x); };
  for (let q = 0; q < 20 && !bad2; q++) {
    const t0 = d('2026-02-01') + ri(0, 500), pace = ri(12, 30) * 100, sal = ri(170, 260) * 1000, G = E.blank(t0); G.settings.workdays = rnd() < .5; G.anchor = t0; G.banks = [{ id: 'b1', name: 'A', balance: ri(600, 2200) * 100 }];
    G.pay = { day: ri(1, 31), salary: sal, list: [], status: '' }; G.daily = { on: true, amount: Math.round(pace * (.85 + rnd() * .3) / 50) * 50 }; G.savings = [{ id: 'la', type: 'livretA', name: 'L', start: { i: t0 - 200, v: 100000 }, ops: [] }];
    const keep = ri(60, 240) * 100, fx = sal - Math.round(pace * 30.4) - keep; G.monthly = [{ id: 'm1', day: ri(1, 28), amount: -Math.round(fx * .7), label: 'Loyer', on: true, from: 0 }, { id: 'pv', day: ri(1, 28), amount: -Math.round(fx * .3 / 1000) * 1000, label: 'Épargne', on: true, from: 0, dest: 'la' }];
    if (rnd() < .5) G.monthly.push({ id: 'an', day: ri(1, 28), amount: -ri(80, 400) * 100, label: 'Annuel', on: true, from: 0, every: [3, 6, 12][ri(0, 2)], mk: E.mkey(t0) + ri(1, 5) });
    const D = {}; let S1 = G, bal = G.banks[0].balance, now = t0, next = t0 + 1, nid = 0;
    const rate = i => { let v = 0, m = 0; for (let k = i; k <= now; k++) if (D[k] != null) { v += D[k]; m++; } return m ? { v: v / m, n: m } : null; }, oo = () => { const L = Object.keys(D).map(Number).filter(k => k > now - 30).map(k => D[k]), r = L.length > 9 ? Math.round(L.reduce((x, y) => x + y, 0) / L.length) : null; return o({ pace: Math.max(G.daily.amount, r || 0), real: r, dly: G.daily.amount, floor: 5000, z: .67, sd: pace * .8, rate }); };
    for (let i = t0; i <= t0 + 210 && !bad2; i++) {
      now = i; if (i > t0) { E.ops(S1, i - 1, i).filter(x => x.i === i).forEach(x => { bal += x.amount; }); D[i] = Math.round(pace * (rnd() * 2) + (rnd() < .03 ? ri(30, 120) * 100 : 0)); bal -= D[i]; }
      const V = S1.envies, wait = V && V.list.length && E.lastPay(S1, i) > S1.anchor; if (wait) { seen.wait++; if (E.held(S1, i) !== Math.max(0, sum(V.log) + sum(V.plan.filter(p => p.i <= i))) + V.fix.reduce((x, f) => x + (f.rel > i ? sum(f.log) + sum(f.plan.filter(p => p.i <= i)) : 0), 0)) no('réserve en attendant la saisie', [q, i]); }
      if (i < next) continue; next = i + ri(2, 5); const was = {}; ((V || {}).list || []).forEach(e => { was[e.id] = e.due; });
      S1 = E.update(S1, i, { b1: bal }, [], [], null, i * 864e5 + 72e6); const ev = E.enKeep(S1, i, oo()), z = S1.envies; if (z) { const k1 = J(z); E.enKeep(S1, i, oo()); if (J(z) !== k1) no('une saisie tenue deux fois', [q, i]); }
      if (ev) { nk++; (ev.late || []).forEach(l => { seen.late++; if (!(l.to == null || l.to > l.from + 5) || was[l.id] !== l.from) no('recul annoncé', [q, i, l]); }); seen.ok += ev.ok.length; }
      if (z && z.list.length) {
        const X = E.enPlan(S1, i, oo()), H = E.held({ envies: { log: z.log, plan: z.plan } }, i); if (!Number.isFinite(H) || H < 0 || H > sum(z.list)) no('réserve entre zéro et le total', [q, i, H, sum(z.list)]); if (z.plan.some(p => !Number.isFinite(p.a) || p.a <= 0 || p.i <= i)) no('parts à venir', [q, i, z.plan]);
        X.Q.forEach(x => { const due = x.full ? x.e.ok : x.k == null ? null : X.C[x.k].i; if (x.e.due !== due) no('date gardée = date calculée', [q, i, x.e.id, iso(x.e.due), iso(due)]); });
        const f = E.enFast(S1, i, oo()); if (f && rnd() < .6) { seen.early++; const c = E.copy(S1), h = E.held(c, i); E.enAdvance(c, i, oo()); const e = c.envies.list.find(x => x.id === f.id); if (E.held(c, i) - h !== f.more && !c.envies.fix.length) no('avancer : la part annoncée', [q, i, E.held(c, i) - h, f.more]); if (Math.abs(E.summary(c, i).perDay - f.per) > 1) no('avancer : le par jour annoncé', [q, i, E.summary(c, i).perDay, f.per]); if ((e.due > i || f.k > 0) && e.due !== f.i) no('avancer : la date annoncée', [q, i, iso(e.due), iso(f.i)]); S1 = c; }
        const k = E.enLack(S1, i, oo()), Y0 = E.enPlan(S1, i, oo()), C0 = Y0.C[0], sm = E.summary(S1, i), short = C0.n && Y0.H ? C0.sp - sm.perDay * C0.n : 0;
        if (k ? Math.abs(short - k.m) > 100 + C0.n : !S1.envies.hold && short > 5100 + C0.n) no('dérape : le manque est celui de l\'accueil', [q, i, k && k.m, short]);
        if (k) { seen.lack++; if (Math.abs(E.summary(S1, i).perDay - k.per) > 1) no('dérape : le par jour', [q, i, E.summary(S1, i).perDay, k.per]); const c = E.copy(S1);
          if (rnd() < .5) { E.enMove(c, i, -k.take, oo(), 'rep'); if (Math.abs(E.summary(c, i).perDay - k.a.per) > 1) no('dérape : le par jour une fois repris', [q, i, E.summary(c, i).perDay, k.a.per]); if (E.enLack(c, i, oo())) no('dérape : repris, l\'app ne redemande pas', [q, i, k.m, k.take]); } else { seen.hold++; c.envies.hold = k.hold; E.enKeep(c, i, oo()); if (E.enLack(c, i, oo())) no('dérape : gardé, l\'app ne redemande pas', [q, i]); } S1 = c; }
        const e = S1.envies.list.find(x => x.ok != null); if (e && rnd() < .7) { seen.buy++; const c = E.copy(S1), s1 = E.summary(c, i), own = e.way ? 1 : 0, r = E.enBuy(c, i, e.id, e.a, { id: 'b' + (++nid), i: i + 1 }, oo()), s2 = E.summary(c, i); if (r.got !== e.a) no('acheter : toute sa part', [q, i, r.got, e.a]); if (i + 1 < s1.pay.i && !own && !c.envies.list.length && Math.abs((s2.rav + E.held(c, i)) - (s1.rav + E.held(S1, i) - e.a)) > 0) no('acheter : une opération de son prix', [q, i]); if (c.envies.list.some(x => x.id === e.id)) no('acheter : quitte la file', [q, i]); S1 = c; }
      }
      if (rnd() < .08 && ((S1.envies || {}).list || []).length < 3) { const c = E.copy(S1), a = ri(40, 400) * 100, X = E.enWays(c, i, a, oo()), w = X.L[ri(0, X.L.length - 1)]; E.enAdd(c, i, { id: 'e' + (++nid), name: 'e', a }, w, oo()); S1 = c; }
      if (rnd() < .02 && S1.envies && S1.envies.list.length > 1) { const c = E.copy(S1); E.enOrder(c, i, c.envies.list.map(x => x.id).reverse(), oo()); if (sum(c.envies.log) > sum(c.envies.list)) no('ordre : réserve', [q, i]); S1 = c; }
      if (rnd() < .02 && S1.envies && !S1.envies.fix.length) { const f = E.enFixes(S1, i, E.enPlace(S1, i, oo()))[0]; if (f) { const c = E.copy(S1); E.enFix(c, i, f.key, true, oo()); S1 = c; } }
      bal = E.total(S1); if (J(S1.envies || {}).includes('null,"a"') || /NaN/.test(J(S1.envies || {}))) no('valeur vide', [q, i]);
    }
  }
  eq('au fil des mois : chaque annonce tenue (' + nk + ' saisies)', bad2, null); eq('au fil des mois : recul, avance, dérapage, attente et achat rencontrés', Object.keys(seen).filter(k => !seen[k]).join(), '');
};
