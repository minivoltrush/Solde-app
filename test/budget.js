/* Tests de src/calc/budget.js : le budget de la paie en cours, sur des comptes simulés jour par jour (vrais soldes bougés par les opérations du
   moteur et par ce qui est dépensé, mises à jour enregistrées par E.update) : ce que la page dit doit coller à ce qui s'est vraiment passé. */
module.exports = function (E, eq, makeHistory) {
  const d = x => E.toDay(x), at = i => new Date(E.iso(i) + 'T22:00:00').getTime();
  /* un compte à 500 € la veille au soir de la paie du 27 nov., un loyer, un abonnement, une épargne, une rentrée ; 20 € dépensés chaque jour pour 15 prévus */
  function base() {
    const a = d('2026-10-20'), S = E.blank(a); S.settings.workdays = false; S.settings.hAct = [8, 22]; S.anchor = a; S.banks = [{ id: 'b1', name: 'LCL', balance: 90000 }];
    S.pay = { day: 27, salary: 200000, list: [{ i: d('2026-10-27'), amount: 200000 }, { i: d('2026-11-27'), amount: 200000 }], status: '' }; S.daily = { on: true, amount: 1500 }; S.dailyHist = [{ i: a, a: 1500 }];
    S.monthly = [{ id: 'lo', day: 5, amount: -60000, label: 'Loyer', on: true, from: 0 }, { id: 'sp', day: 16, amount: -1099, label: 'Spotify', on: true, from: 0 }, { id: 'ep', day: 1, amount: -10000, label: 'Virement Livret A', on: true, dest: 'l1', from: 0 },
      { id: 'ca', day: 5, amount: 23500, label: 'CAF', on: true, from: 0 }, { id: 'as', day: 15, amount: -9000, label: 'Assurance', on: true, from: 0 }];
    S.savings = [{ id: 'l1', name: 'Livret A', type: 'livretA', balance: 100000 }]; return S;
  }
  /* avance de la dernière saisie jusqu'au jour z, en enregistrant une mise à jour le soir de chaque jour de U ; spend(i) : dépensé ce jour-là ;
     opt[jour] : { late, passed (ids), exc, note, plus (rentrée sans opération), n (retouche de l'état avant la saisie) } */
  function run(S, z, U, spend, opt) {
    opt = opt || {}; let bal = S.banks[0].balance, st = S, done = new Set();
    for (let i = S.anchor + 1; i <= z; i++) {
      const o = opt[i] || {}; if (o.n) o.n(st);
      E.ops(st, i - 1, i, false).forEach(x => { if (x.kind === 'voyage' || done.has(x.id) || (o.late || []).includes(x.id)) return; bal += x.amount; done.add(x.id); });
      (o.passed || []).forEach(id => { const x = E.ops(st, i, i + 6).find(y => y.id === id); bal += x.amount; done.add(id); });
      bal += (o.plus || 0) - spend(i) - (o.exc || 0);
      if (U.includes(i)) { st = E.update(st, i, { b1: bal }, o.late || [], o.passed || [], null, at(i)); const l = st.log[st.log.length - 1]; if (o.exc) l.exc = o.exc; if (o.note) l.note = o.note; }
    }
    return { S: st, bal };
  }
  const days = (a, b, k) => { const L = []; for (let i = d(a); i <= d(b); i += k) L.push(i); return L; };
  function bud(S, t, o) {
    const HX = makeHistory(E, () => S, () => t, { now: () => at(t) }), X = E.fluxSpan(S, t, 'cycle');
    return E.budget(S, t, Object.assign({ day: i => E.tripAt(S, i) ? 0 : i < t ? HX.dlyDay(i) : E.dailyOf(S, i), real: HX.hSince(X.from) }, o));
  }
  const g = (B, k) => B.B.find(b => b.k === k) || { a: 0, g: 0, items: [] }, all = B => B.B.reduce((s, b) => s + b.a, 0), U = days('2026-10-23', '2026-12-10', 3).concat(d('2026-11-26'), d('2026-12-10'));
  const R = run(base(), d('2026-12-10'), U, () => 2000), S = R.S, t = d('2026-12-10'), B = bud(S, t);
  eq('budget : cycle du 27 nov. au 26 déc., 14e jour sur 30', [B.mode, E.iso(B.from), E.iso(B.to), B.n, B.days].join(), 'cycle,2026-11-27,2026-12-26,14,30');
  eq('budget : ce qui rentre, la paie et le reste', [B.tin, B.pay.a, B.more.a, B.more.items.map(x => x.label).join()].join(), '223500,200000,23500,CAF');
  eq('budget : échéances, loyer parti, assurance à venir', [g(B, 'fixe').a, g(B, 'fixe').g, g(B, 'fixe').items.map(x => x.label + (x.nx != null ? ' ' + E.iso(x.nx) : '')).join()].join(), '69000,60000,Loyer,Assurance 2026-12-15');
  eq('budget : abonnement à venir', [g(B, 'abo').a, g(B, 'abo').g].join(), '1099,0');
  eq('budget : mis de côté, déjà fait, vers le livret', [g(B, 'side').a, g(B, 'side').g, g(B, 'side').items[0].dest].join(), '10000,10000,l1');
  /* 14 jours à 20 €, 16 jours à venir à 15 € */
  eq('budget : quotidien dépensé, prévu à ce jour, jours qui restent', [g(B, 'vie').g, g(B, 'vie').plan, g(B, 'vie').left, g(B, 'vie').a].join(), [28000, 21000, 16, 28000 + 16 * 1500].join());
  eq('budget : le libre est ce qui reste', B.free, 223500 - 69000 - 1099 - 10000 - 28000 - 24000);
  eq('budget : postes et libre font ce qui rentre', all(B) + B.free, B.tin);
  /* le solde du 26 nov. au soir, veille de la paie, était connu : avant = lui, au centime */
  const L26 = S.log.find(l => l.i === d('2026-11-26')).after;
  eq('budget : avant cette paie, le solde de la veille au soir', [B.eve.before, B.eve.ok].join(), [L26, true].join());
  eq('budget : veille de la paie = avant + libre', B.eve.v, L26 + B.free);
  eq('budget : le solde prévu est celui de la courbe', B.eve.v, E.summary(S, t).eve.v);
  eq('budget : les échéances du cycle, jour par jour', E.budgetDays(S, t, B.from, B.to).map(x => E.iso(x.i).slice(5) + ' ' + x.a + '/' + x.g).join(), '12-01 10000/10000,12-05 60000/60000,12-15 9000/0,12-16 1099/0');
  /* le Cash flow « Ce cycle » dit les mêmes montants */
  { const HX = makeHistory(E, () => S, () => t, { now: () => at(t) }), F = E.flux(S, t, 'cycle', { day: i => i < t ? HX.dlyDay(i) : E.dailyOf(S, i), real: HX.hSince(d('2026-11-27')) });
    eq('budget : le reste du Cash flow, au réel', F.use.find(x => x.k === 'rest').a, B.free); eq('budget : Cash flow au réel, tombe juste', F.src.reduce((s, x) => s + x.a, 0) + '=' + F.use.reduce((s, x) => s + x.a, 0), F.tin + '=' + F.tout);
    eq('budget : dépensé, comme sur la page Dépenses du quotidien', HX.pkCycle(null, 0).sp, g(B, 'vie').g);
    eq('budget : sans opt.real, le cash flow ne change pas', E.flux(S, t, 'cycle').use.some(x => 'g' in x || x.items.some(y => 'g' in y || 'nx' in y)), false); }
  /* une saisie de trois jours : les jours depuis sont comptés au montant prévu, comme le solde estimé */
  { const t2 = d('2026-12-13'), B2 = bud(S, t2); eq('budget : jours sans saisie au montant prévu', [g(B2, 'vie').g, g(B2, 'vie').left, B2.free].join(), [28000 + 2 * 1500, 14, B.free].join()); eq('budget : jours sans saisie, égalité tenue', [B2.eve.v, B2.eve.before].join(), [E.summary(S, t2).eve.v, L26].join()); }
  /* chaque jour du cycle, saisi ou non : postes + libre = rentrées ; avant ne bouge pas ; la veille est celle de la courbe */
  { let bad = []; for (let i = d('2026-11-27'); i <= d('2026-12-26'); i++) { const Q = run(base(), i, U.concat(days('2026-12-12', '2026-12-26', 4)), k => 1000 + k % 5 * 700), V = bud(Q.S, i); if (all(V) + V.free !== V.tin || V.eve.before !== V.eve.v - V.free || !V.eve.ok || V.B.some(b => b.g > b.a || b.g < 0) || V.n !== i - d('2026-11-27') + 1) bad.push(E.iso(i)); } eq('budget : chaque jour du cycle tombe juste', bad.join(), ''); }
  /* le dernier soir : plus rien à venir, le libre est ce que le solde a gagné */
  { const z = d('2026-12-26'), Q = run(base(), z, U.concat(z), () => 1200), V = bud(Q.S, z); eq('budget : dernier soir, plus rien à venir', V.B.every(b => b.g === b.a) && g(V, 'vie').left === 0, true); eq('budget : dernier soir, le libre est ce que le solde a gagné', V.free, Q.bal - Q.S.log.find(l => l.i === d('2026-11-26')).after); }
  /* dépenses à part : une grosse dépense prévue, une dépense exceptionnelle notée dans l'historique, un voyage à venir puis en cours */
  { const b = base(); b.extras = [{ id: 'x1', i: d('2026-12-12'), amount: -25000, label: 'Cadeaux' }, { id: 'x2', i: d('2026-12-03'), amount: -8000, label: 'Garage' }, { id: 'x3', i: d('2026-12-20'), amount: 4000, label: 'Remboursement' }]; b.trips = [{ id: 'tr', name: 'Lyon', start: d('2026-12-18'), end: d('2026-12-19'), budget: 12000 }];
    const Q = run(b, t, U, () => 2000, { [d('2026-12-10')]: { exc: 3000, note: 'Amende' } }), V = bud(Q.S, t);
    eq('budget : exceptionnel, parti et à venir', [g(V, 'exc').a, g(V, 'exc').g, g(V, 'exc').items.map(x => x.label).join()].join(), '36000,11000,Cadeaux,Garage,Amende');
    eq('budget : voyage à venir, réservé', [g(V, 'trip').a, g(V, 'trip').g, g(V, 'trip').items[0].label].join(), '12000,0,Lyon'); eq('budget : pas de quotidien pendant le voyage', g(V, 'vie').left, 14);
    eq('budget : une rentrée à venir compte, avec son jour', V.more.items.map(x => x.label + ' ' + (x.nx != null ? E.iso(x.nx) : 'arrivée')).join(), 'CAF arrivée,Remboursement 2026-12-20'); eq('budget : dépenses à part, égalité tenue', [V.eve.before, V.eve.ok].join(), [L26, true].join());
    const t3 = d('2026-12-19'), Q3 = run(Q.S, t3, [d('2026-12-15'), d('2026-12-18')], i => i === d('2026-12-18') ? 5000 : 2000), HX3 = makeHistory(E, () => Q3.S, () => t3, { now: () => at(t3) }); Q3.S.trips.forEach(tr => { const u = HX3.tripUse()[tr.id]; if (u) tr.use = u; }); const V3 = bud(Q3.S, t3);
    eq('budget : voyage en cours, le budget ne compte qu\'une fois', [g(V3, 'trip').a, all(V3) + V3.free === V3.tin, V3.eve.ok, V3.eve.v === E.summary(Q3.S, t3).eve.v].join(), '12000,true,true,true'); }
  /* paie pas encore passée : comptée une fois, attendue demain ; une échéance débitée en avance est partie */
  { const p = 'pay@' + d('2026-11-27'), z = d('2026-11-27'), Q = run(base(), z, U.concat(z), () => 1500, { [z]: { late: [p] } }), V = bud(Q.S, z); eq('budget : paie en retard, comptée une fois', [V.tin - V.more.a, E.iso(V.pay.nx)].join(), '200000,2026-11-28'); eq('budget : paie en retard, égalité tenue', [V.eve.ok, V.eve.v].join(), [true, E.summary(Q.S, z).eve.v].join());
    const as = 'as@' + E.mkey(d('2026-12-15')), Q2 = run(base(), t, U, () => 2000, { [t]: { passed: [as] } }), V2 = bud(Q2.S, t); eq('budget : débitée en avance, partie', [g(V2, 'fixe').a, g(V2, 'fixe').g, V2.free, V2.eve.before].join(), [69000, 69000, B.free, L26].join()); }
  /* loyer du cycle payé avant la paie : il reste une charge de cette paie, mais « avant » ne correspond plus au solde de la veille : non cité */
  { const b = base(); b.monthly[0].day = 28; const lo = 'lo@' + E.mkey(d('2026-11-28')), Q = run(b, t, U, () => 2000, { [d('2026-11-26')]: { passed: [lo] } }), V = bud(Q.S, t); eq('budget : payé avant la paie, avant n\'est pas cité', V.eve.ok, false); }
  /* rentrée sans opération : elle réduit le quotidien ; plus grosse que lui, c'est une rentrée ; jamais une dépense négative */
  { const V = bud(run(base(), t, U, () => 2000, { [d('2026-12-04')]: { plus: 5000 } }).S, t); eq('budget : petite rentrée inexpliquée', [g(V, 'vie').g, V.free].join(), [23000, B.free + 5000].join()); const W = bud(run(base(), t, U, () => 2000, { [d('2026-12-04')]: { plus: 40000 } }).S, t); eq('budget : grosse rentrée inexpliquée', [g(W, 'vie').g, W.more.items.map(x => x.label + ' ' + x.a).join(), W.free].join(), ['0', 'CAF 23500,Rentrées non expliquées 12000', B.free + 40000].join()); }
  /* envies : la part de cette paie est réservée, le libre baisse d'autant ; pas si le reste à vivre ne la retire pas */
  { const n = E.copy(S); n.envies = { list: [{ id: 'v', name: 'Vélo', a: 30000 }], log: [{ i: d('2026-10-27'), a: 4000, k: 'part' }, { i: d('2026-11-27'), a: 5000, k: 'part' }], plan: [{ i: d('2026-12-27'), a: 5000 }], past: [] }; const V = bud(n, t);
    eq('budget : envies, la part de cette paie seulement', [g(V, 'side').a, V.free, V.eve.env, V.eve.before, V.eve.ok].join(), [15000, B.free - 5000, 5000, L26, true].join()); n.settings.mix = { env: false }; eq('budget : envies hors du reste à vivre', bud(n, t).free, B.free); }
  /* trop de sorties : le libre est négatif, il prend sur ce qui restait avant */
  { const b = base(); b.extras = [{ id: 'x', i: d('2026-12-22'), amount: -300000, label: 'Voiture' }]; const V = bud(run(b, t, U, () => 2000).S, t); eq('budget : il manque', [V.free, V.eve.before].join(), [B.free - 300000, L26].join()); }
  /* sans quotidien prévu : ce qui part du solde se voit quand même, sans jour à venir */
  { const b = base(); b.daily.on = false; b.dailyHist = [{ i: b.anchor, a: 0 }]; const V = bud(run(b, t, U, () => 2000).S, t); eq('budget : sans quotidien prévu', [g(V, 'vie').g, g(V, 'vie').a, g(V, 'vie').left, V.eve.ok].join(), '28000,28000,0,true'); }
  /* premières semaines, sans solde d'avant la paie : le mois type ; sans paie ni rentrée, rien à partager */
  { const n = E.copy(S); n.log = n.log.filter(l => l.i >= d('2026-11-27')); const V = bud(n, t), Ty = E.flux(n, t, 'type'); eq('budget : premières semaines, mois type', [V.mode, V.n, V.free, V.eve].join(), ['type', '', Ty.use.find(x => x.k === 'free').a, ''].join()); eq('budget : mois type, tombe juste', all(V) + V.free, V.tin); eq('budget : mois type, postes', V.B.map(b => b.k).join(), 'fixe,abo,side,vie');
    n.pay = { day: 27, salary: 0, list: [], status: '' }; n.monthly = n.monthly.filter(r => r.amount < 0); eq('budget : rien ne rentre', bud(n, t).tin, 0); }
  /* données du mode test : chaque jour sur trois mois, les postes tombent juste et l'avant colle au solde de la veille de la paie */
  { let bad = []; for (let k = 0; k < 92; k += 5) { const z = d('2026-09-17') + k, D = E.demo(z), V = bud(D, z); if (V.mode !== 'cycle' || all(V) + V.free !== V.tin || !V.eve.ok || V.eve.v !== E.summary(D, z).eve.v || V.B.some(b => b.g > b.a)) bad.push(E.iso(z) + ' ' + V.mode + ' ' + V.eve.ok); } eq('budget : données du mode test', bad.join(' ; '), ''); }
};
