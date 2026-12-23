/* Tests de src/calc/envies.js : les envies et leur réserve. Un cas chiffré à la main, chaque geste (ajouter, acheter, supprimer), la paie qui passe,
   les données de la 4.3.19 reprises, puis des états tirés au hasard (suite fixe) où ce qui est annoncé doit être ce qui arrive. */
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
  const o = x => Object.assign({ pace: 2000, real: null, dly: 2000, floor: 0, z: 0, sd: 0, pend: 0 }, x), S = base(), s = E.summary(S, t);
  /* 440 − 17 jours × 20 = 100 € la veille de la paie, 440 € de reste à vivre ; puis 130, 160 et 250 € aux veilles suivantes */
  eq('envies : cas de départ', [s.rav, s.eve.v, iso(s.pay.i)].join(), '44000,10000,12-28');

  /* ---------- La réserve dans le reste à vivre ---------- */
  { const V = E.copy(S); V.envies = { list: [{ id: 'e', name: 'x', a: 9000 }], log: [{ i: t, a: 5000 }], plan: [{ i: d('2026-12-28'), a: 3000 }] }; const off = Object.assign(E.copy(V), { settings: Object.assign({}, V.settings, { mix: { env: false } }) });
    eq('réserve : au fil des paies', ['2026-12-10', '2026-12-27', '2026-12-28'].map(x => E.held(V, d(x))).join(), '5000,5000,8000');
    eq('réserve : sans envies, ou option coupée', [E.held(S, t), E.held(Object.assign(E.copy(V), { settings: { envies: false } }), t)].join(), '0,0');
    eq('réserve : laissée dans le reste à vivre', [E.held(off, t), E.held(off, t, true), E.summary(off, t).res, E.summary(off, t).rav, E.summary(off, t).perDay].join(), [0, 5000, 0, s.rav, s.perDay].join());
    const v = E.summary(V, t), same = ['now', 'nowOk', 'raw', 'neg', 'days'].every(k => v[k] === s[k]) && J(v.low) === J(s.low) && J(v.eve) === J(s.eve) && J(v.P) === J(s.P);
    eq('réserve : retirée du reste à vivre seulement', [s.rav - v.rav, v.res, v.perDay === Math.round(v.rav / v.days), same].join(), '5000,5000,true,true');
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

  /* ---------- Ajouter ---------- */
  const add = (st, id, a, oo) => { const n = E.copy(st); E.enAdd(n, t, { id, name: id, a }, oo || o()); return n; };
  const A1 = add(S, 'cafe', 24000), e1 = A1.envies.list[0];
  eq('ajouter : première part prise, les autres prévues', [sum(A1.envies.log), J(A1.envies.plan.map(p => [iso(p.i), p.a])), iso(e1.due)].join(), '5300,[["12-28",5300],["01-28",5400],["02-28",8000]],02-28');
  eq('ajouter : le reste à vivre baisse de la part, rien d\'autre', [s.rav - E.summary(A1, t).rav, E.total(A1) === E.total(S), J(A1.extras) === J(S.extras), J(A1.over) === J(S.over)].join(), '5300,true,true,true');
  eq('ajouter : ses parts, une à une', J(E.enShare(E.enPlan(A1, t, o()), 'cafe').map(x => [iso(x.i), x.a])), '[["12-28",5300],["01-28",5400],["02-28",8000]]');
  { const n = E.copy(A1); E.enKeep(n, t, o()); eq('enregistrer deux fois ne change rien', J(n), J(A1)); E.enAdd(n, t, { id: 'cafe', name: 'Café', ico: '☕', a: 24000 }, o()); eq('renommer ne change ni la date ni les parts', [n.envies.list[0].name, iso(n.envies.list[0].due), J(n.envies.log) === J(A1.envies.log)].join(), 'Café,02-28,true'); }
  { const n = add(S, 'x', 9000), e = n.envies.list[0]; eq('déjà possible : toute la somme, tout de suite', [E.held(n, t), e.ok === t, e.due === t, n.envies.plan.length].join(), '9000,true,true,0'); }
  { const n = add(S, 'x', 900000), q = E.enPlan(n, t, o()).Q[0]; eq('hors de portée : pas de date, rien de réservé, ce qui manque', [n.envies.list[0].due, E.held(n, t), q.k, q.miss > 0 && q.miss < 900000].join(), ',0,,true');
    const m = add(n, 'velo', 9000); eq('hors de portée : n\'arrête pas la suivante', [m.envies.list[1].ok === t, E.held(m, t)].join(), 'true,9000'); }
  { const n = add(A1, 'cafe', 4000); eq('prix baissé sous la part : le trop revient', [E.held(n, t), n.envies.list[0].ok === t].join(), '4000,true'); }

  /* ---------- La paie passe ---------- */
  const pay = d('2026-12-28'), t1 = d('2026-12-29'), upd = (st, dv, i) => { i = i || t1; const n = E.update(st, i, { b1: E.summary(st, i).now + (dv || 0) }, [], [], null), ev = E.enKeep(n, i, o()); return { n, ev }; };
  eq('jour de paie, soldes pas encore saisis : la part prévue tient lieu', [E.held(A1, pay - 1), E.held(A1, pay)].join(), '5300,10600');
  { const { n, ev } = upd(A1), b = J(n); eq('paie saisie comme prévu : la part prise une fois, date tenue', [ev.part, sum(n.envies.log), n.envies.log[1].k, iso(n.envies.log[1].i), ev.late.length, iso(n.envies.list[0].due), E.held(n, t1)].join(), '6200,11500,part,12-28,0,02-28,11500');
    eq('même cycle, autre saisie : rien de plus', [E.enKeep(n, t1, o()).part, J(n) === b].join(), '0,true'); }
  { const { n, ev } = upd(A1, -9000), x = ev.late[0]; eq('une dépense imprévue : la date recule et se dit', [!!x && x.id, x && x.to > d('2027-02-28'), n.envies.list[0].due === x.to, E.held(n, t1) <= E.enPlace(n, t1, o()).C[0].room].join(), 'cafe,true,true,true'); }
  { const { n, ev } = upd(A1, 15000); eq('une rentrée : la date avance d\'elle-même', [n.envies.list[0].due < d('2027-02-28'), ev.late.length].join(), 'true,0'); }
  { const { n } = upd(A1, 90000); eq('la somme est là quand la place couvre le prix', [n.envies.list[0].ok === t1, E.held(n, t1)].join(), 'true,24000'); }

  /* ---------- Un cycle dérape ---------- */
  { const td = d('2026-12-20'), { n, ev } = upd(A1, -14000, td), m = E.summary(n, td); eq('dérape : la part baisse de ce qui manque, le cycle reste à flot', [ev.cut, E.held(n, td), m.rav >= 0, E.enKeep(n, td, o()).cut].join(), '5300,0,true,0');
    eq('dérape : 50 € de manque au plus, la part ne bouge pas', [upd(A1, -11000, td).ev.cut, upd(A1, -11800, td).ev.cut].join(), '0,5100');
    eq('dérape : jamais sur des soldes anciens', (() => { const z = E.copy(A1); z.banks[0].balance -= 14000; return E.enKeep(z, t + 5, o()).cut; })(), 0); }

  /* ---------- Acheter, supprimer ---------- */
  { const n = E.copy(A1), r = E.enBuy(n, t, 'cafe', 23000, { id: 'x1', i: t + 1 }, o()), z = E.summary(n, t); eq('acheter : une opération, la part rendue', [r.got, E.held(n, t), n.extras[0].amount, n.extras[0].label, s.rav - z.rav, n.envies.list.length].join(), '5300,0,-23000,cafe,23000,0');
    eq('acheter : gardé dans la liste des achats', J(n.envies.past.map(p => [p.id, p.paid, iso(p.i)])), '[["cafe",23000,"12-10"]]'); }
  { const n = E.copy(A1); E.enBuy(n, t, 'cafe', 23000, null, o(), t - 2); eq('déjà dans les soldes saisis : aucune opération, le vrai jour', [n.extras.length, E.held(n, t), iso(n.envies.past[0].i)].join(), '0,0,12-08'); }
  { const n = E.copy(A1); eq('supprimer : tout revient', [E.enDrop(n, t, 'cafe', o()), E.held(n, t), E.summary(n, t).rav, J(E.ops(n, t, t + 90)) === J(E.ops(S, t, t + 90))].join(), [5300, 0, s.rav, true].join()); }
  { const B = add(A1, 'velo', 9000), Q = E.enPlan(B, t, o()).Q; eq('deux envies : la première ajoutée d\'abord', [Q[0].e.id, Q[1].e.id, Q[1].k >= Q[0].k, Q[1].g1].join(), 'cafe,velo,true,33000');
    const n = E.copy(B); E.enBuy(n, t, 'velo', 9000, { id: 'x', i: t + 1 }, o()); eq('acheter la seconde : la part de la première reste, sauf ce que le compte ne couvre plus', [n.envies.list[0].id, E.held(n, t) <= 5300].join(), 'cafe,true'); }

  /* ---------- Les données de la 4.3.19 ---------- */
  { const n = E.copy(S), k1 = 'pl@' + E.mkey(d('2026-12-30')), k2 = 'pl@' + E.mkey(d('2027-01-30')), m = E.weekMon(t) + 7; n.over = { [k1]: { amount: -11000 }, [k2]: { amount: -12500 } }; n.weekDly = { [m]: { m: 'perso', a: 1700, at: t, en: 'j' }, [m + 7]: { m: 'perso', a: 1500, at: t } };
    n.envies = { list: [{ id: 'v', name: 'v', a: 24000, at: t, was: 1, say: 1, due: d('2027-01-28'), way: { w: 'vers', rule: 'pl', a: 15000, to: 11000, set: { [k1]: -11000, [k2]: -11000 }, end: d('2027-01-30') } }, { id: 'j', name: 'j', a: 5000, at: t, way: { w: 'jour', to: 1700, weeks: [m], end: m + 6 } }], log: [{ i: t, a: 3000, k: 'dep' }], plan: [], fix: [{ key: 'as', log: [{ i: t, a: 4000 }], plan: [], rel: t + 60 }], early: { id: 'v' }, hold: { cyc: 1 }, past: [], cyc: E.lastPay(S, t) };
    eq('4.3.19 : une dépense étalée ne pèse plus', E.held(n, t), 3000); E.enOld(n, t);
    eq('4.3.19 : versements rétablis, sauf ce que vous avez changé vous-même', E.ops(n, t, d('2027-02-01')).filter(x => x.rule === 'pl').map(x => x.amount).join(), '-15000,-12500'); eq('4.3.19 : semaines rétablies, sauf les vôtres', J(Object.keys(n.weekDly)), J([String(m + 7)]));
    eq('4.3.19 : plus rien de l\'ancienne forme', /"(way|say|was|fix|early|hold)"/.test(J(n.envies)), false); const b = J(n); E.enOld(n, t); eq('4.3.19 : une seule fois', J(n), b); }

  /* ---------- Ce qui en tient compte ailleurs ---------- */
  { const nt = E.copy(A1); nt.envies.list[0].due = t + 3; nt.notif.hour = 20; const P = E.plan(nt, t, c => (c / 100).toFixed(2), i => iso(i)), x = P[3]; eq('notification du jour où la somme est là', /Possible aujourd'hui : cafe/.test(x.t + ' ' + x.b), true); eq('notification : ce jour-là seulement', P.filter(y => /Possible aujourd/.test(y.t + y.b)).length, 1);
    nt.notif.kinds = Object.assign({}, E.KINDS, { env: false }); eq('notification coupée', E.plan(nt, t, c => '' + c, i => iso(i)).some(y => /Possible aujourd/.test(y.t + y.b)), false); }
  { const R = E.copy(S); R.banks[0].balance = 300000; R.log = [0, 1, 2, 3].map(k => ({ i: t - 9 + 3 * k, banks: [] })); const oa = { sp: { mu: 0, sd: 0 }, mat: 0, prof: 'ambi', pace: 2000, room: 1e9, n: 9 }, a0 = E.aside(R, t, oa), n = E.copy(R); n.envies = { list: [{ id: 'e', name: 'x', a: 50000 }], log: [{ i: t, a: 50000 }], plan: [] };
    eq('mettre de côté : la réserve n\'est jamais proposée', a0.raw - E.aside(n, t, oa).raw, 50000); }

  /* ---------- États au hasard : ce qui est annoncé est ce qui arrive ---------- */
  let seed = 18; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, ri = (a, b) => a + Math.floor(rnd() * (b - a + 1)); let bad = null, n = 0; const seen0 = { far: 0, now: 0, later: 0 };
  const fail = (w, x) => { if (!bad) bad = w + ' ' + J(x); };
  for (let q = 0; q < 300 && !bad; q++) {
    const td = d('2026-03-01') + ri(0, 500), G = E.blank(td), sal = ri(140, 320) * 1000, fx = Math.round(sal * (.45 + rnd() * .35)); G.settings.workdays = rnd() < .4; G.anchor = td - ri(0, 2);
    G.banks = [{ id: 'b1', name: 'A', balance: ri(5000, 260000) }]; G.pay = { day: ri(1, 31), salary: sal, list: [], status: rnd() < .15 ? 'etat' : '' }; G.daily = { on: true, amount: ri(8, 36) * 100 }; G.saving = rnd() < .2 ? ri(0, 20) * 1000 : 0;
    G.savings = [{ id: 'la', type: 'livretA', name: 'L', start: { i: td - 200, v: 100000 }, ops: [] }]; G.monthly = [{ id: 'm1', day: ri(1, 28), amount: -Math.round(fx * .7), label: 'Loyer', on: true, from: 0 }, { id: 'm2', day: ri(1, 28), amount: -Math.round(fx * .3), label: 'Autre', on: true, from: 0 }];
    if (rnd() < .7) G.monthly.push({ id: 'pv', day: ri(1, 28), amount: -ri(3, 30) * 1000, label: 'Épargne', on: true, from: 0, dest: 'la' }); if (rnd() < .5) G.monthly.push({ id: 'an', day: ri(1, 28), amount: -ri(7, 60) * 1000, label: 'Annuel', on: true, from: 0, every: [3, 6, 12][ri(0, 2)], mk: E.mkey(td) + ri(0, 5) });
    if (rnd() < .3) G.trips = [{ id: 'v', name: 'V', start: td + ri(5, 90), end: td + ri(91, 99), budget: ri(100, 600) * 100 }].map(v => Object.assign(v, { end: v.start + ri(2, 9) })); if (rnd() < .4) G.extras = [{ id: 'x', i: td + ri(1, 120), amount: -ri(50, 500) * 100, label: 'X' }];
    const pace = Math.round(G.daily.amount * (1 + rnd() * .3)), oo = o({ pace, floor: ri(0, 3) * 5000, z: [0, .67, 1.28][ri(0, 2)], sd: ri(300, 2500), pend: rnd() < .2 ? ri(1, 60) * 100 : 0 });
    const c = E.copy(G), N = ri(1, 3), s0 = E.summary(G, td); for (let k = 0; k < N; k++) E.enAdd(c, td, { id: 'e' + k, name: 'e' + k, a: ri(20, 700) * 100 }, oo); n++;
    const V = c.envies, P = E.enPlan(c, td, oo), H = sum(V.log), sc = E.summary(c, td), G1 = sum(P.Q.filter(x => x.k != null).map(x => x.e)); V.list.forEach(e => { seen0[e.due == null ? 'far' : e.due <= td ? 'now' : 'later']++; });
    if (H < 0 || H > sum(V.list)) fail('réserve entre zéro et le total', [q, H]); if (V.plan.some(p => !(p.a > 0) || p.i <= td)) fail('parts à venir', [q, V.plan]); if (H + sum(V.plan) !== Math.max(H, G1)) fail('les parts font le prix', [q, H, sum(V.plan), G1]);
    if (sc.rav !== s0.rav - H) fail('reste à vivre moins la réserve', [q, sc.rav, s0.rav, H]); if (H && P.C[0].eve < H + P.save - 100) fail('la veille de la paie, la réserve est couverte', [q, P.C[0].eve, H]);
    if (P.S.some(x => P.C[x.k].room < x.r - 100 && x.a > 0)) fail('part au-delà de la place', [q, P.S]); if (J([c.banks, c.extras, c.over, c.weekDly, c.anchor]) !== J([G.banks, G.extras, G.over, G.weekDly, G.anchor])) fail('rien d\'autre ne bouge', q);
    P.Q.forEach(x => { if (sum(E.enShare(P, x.e.id)) + x.got !== (x.k == null ? x.got : x.e.a)) fail('les parts de chacune font son prix', [q, x.e.id]); if (x.e.due !== (x.full ? x.e.ok : x.k == null ? null : P.C[x.k].i)) fail('date gardée = date calculée', [q, x.e.id]); });
    const k1 = J(c); E.enKeep(c, td, oo); if (J(c) !== k1) fail('enregistrer deux fois', q); V.list.slice().forEach(e => E.enDrop(c, td, e.id, oo)); if (E.held(c, td) || E.summary(c, td).rav !== s0.rav) fail('supprimées : tout revient', q);
  }
  eq('au hasard : dates, parts et reste à vivre tenus (' + n + ' états)', bad, null); eq('au hasard : aujourd\'hui, plus tard, hors de portée rencontrés', Object.values(seen0).every(v => v > 20), true);

  /* ---------- Des mois qui passent : saisies tous les 2 à 5 jours, dépenses au hasard, un geste de temps en temps ---------- */
  let bad2 = null, nk = 0, seen = { late: 0, cut: 0, ok: 0, buy: 0, wait: 0, part: 0 }; const no = (w, x) => { if (!bad2) bad2 = w + ' ' + J(x); };
  for (let q = 0; q < 40 && !bad2; q++) {
    const t0 = d('2026-02-01') + ri(0, 500), pace = ri(12, 30) * 100, sal = ri(170, 260) * 1000, G = E.blank(t0); G.settings.workdays = rnd() < .5; G.anchor = t0; G.banks = [{ id: 'b1', name: 'A', balance: ri(600, 2200) * 100 }];
    G.pay = { day: ri(1, 31), salary: sal, list: [], status: '' }; G.daily = { on: true, amount: Math.round(pace * (.85 + rnd() * .3) / 50) * 50 }; G.savings = [{ id: 'la', type: 'livretA', name: 'L', start: { i: t0 - 200, v: 100000 }, ops: [] }];
    const keep = ri(60, 240) * 100, fx = sal - Math.round(pace * 30.4) - keep; G.monthly = [{ id: 'm1', day: ri(1, 28), amount: -Math.round(fx * .7), label: 'Loyer', on: true, from: 0 }, { id: 'pv', day: ri(1, 28), amount: -Math.round(fx * .3 / 1000) * 1000, label: 'Épargne', on: true, from: 0, dest: 'la' }];
    if (rnd() < .5) G.monthly.push({ id: 'an', day: ri(1, 28), amount: -ri(80, 400) * 100, label: 'Annuel', on: true, from: 0, every: [3, 6, 12][ri(0, 2)], mk: E.mkey(t0) + ri(1, 5) });
    let S1 = G, bal = G.banks[0].balance, next = t0 + 1, nid = 0; const oo = o({ pace: Math.max(G.daily.amount, pace), floor: 5000, z: .67, sd: pace * .8 });
    for (let i = t0; i <= t0 + 210 && !bad2; i++) {
      if (i > t0) { E.ops(S1, i - 1, i).filter(x => x.i === i).forEach(x => { bal += x.amount; }); bal -= Math.round(pace * (rnd() * 2) + (rnd() < .03 ? ri(30, 120) * 100 : 0)); }
      const V = S1.envies; if (V && V.list.length && E.lastPay(S1, i) > S1.anchor) { seen.wait++; if (E.held(S1, i) !== Math.max(0, sum(V.log) + sum(V.plan.filter(p => p.i <= i)))) no('réserve en attendant la saisie', [q, i]); }
      if (i < next) continue; next = i + ri(2, 5); const was = {}, h0 = E.held(S1, i); ((V || {}).list || []).forEach(e => { was[e.id] = e.due; });
      S1 = E.update(S1, i, { b1: bal }, [], [], null, i * 864e5 + 72e6); const ev = E.enKeep(S1, i, oo), z = S1.envies; if (z) { const k1 = J(z); E.enKeep(S1, i, oo); if (J(z) !== k1) no('une saisie tenue deux fois', [q, i]); }
      if (ev) { nk++; if (ev.part) seen.part++; if (ev.cut) { seen.cut++; if (ev.cut > h0) no('jamais plus rendu que réservé', [q, i, ev.cut, h0]); } ev.late.forEach(l => { seen.late++; if (!(l.to == null || l.to > was[l.id] + 5)) no('recul annoncé', [q, i, l]); }); }
      if (z && z.list.length) {
        const X = E.enPlan(S1, i, oo), H = E.held(S1, i); if (!Number.isFinite(H) || H < 0 || H > sum(z.list)) no('réserve entre zéro et le total', [q, i, H]); if (z.plan.some(p => !Number.isFinite(p.a) || p.a <= 0 || p.i <= i)) no('parts à venir', [q, i, z.plan]);
        if (H > 0 && X.H + X.save - X.C[0].eve > E.EN_TOL + 100) no('un cycle jamais dans le rouge pour une envie', [q, i, X.H, X.C[0].eve]);
        X.Q.forEach(x => { const due = x.full ? x.e.ok : x.k == null ? null : X.C[x.k].i; if (x.e.due !== due) no('date gardée = date calculée', [q, i, x.e.id]); });
        const e = z.list.find(x => x.ok != null); if (e) seen.ok++; if (e && rnd() < .7) { seen.buy++; const c = E.copy(S1), s1 = E.summary(c, i), r = E.enBuy(c, i, e.id, e.a, { id: 'b' + (++nid), i: i + 1 }, oo), s2 = E.summary(c, i); if (r.got !== e.a) no('acheter : toute sa part', [q, i, r.got, e.a]); if (i + 1 < s1.pay.i && (s2.rav + E.held(c, i)) !== (s1.rav + H - e.a)) no('acheter : une opération de son prix', [q, i]); if (c.envies.list.some(x => x.id === e.id)) no('acheter : quitte la liste', [q, i]); S1 = c; }
      }
      if (rnd() < .08 && ((S1.envies || {}).list || []).length < 3) { const c = E.copy(S1); E.enAdd(c, i, { id: 'e' + (++nid), name: 'e', a: ri(40, 400) * 100 }, oo); S1 = c; }
      if (rnd() < .02 && S1.envies && S1.envies.list.length) { const c = E.copy(S1); E.enDrop(c, i, c.envies.list[0].id, oo); S1 = c; }
      bal = E.total(S1); if (/NaN|null,"a"/.test(J(S1.envies || {}))) no('valeur vide', [q, i]);
    }
  }
  eq('au fil des mois : chaque annonce tenue (' + nk + ' saisies)', bad2, null); eq('au fil des mois : recul, baisse, part, attente et achat rencontrés', Object.keys(seen).filter(k => !seen[k]).join(), '');
};
