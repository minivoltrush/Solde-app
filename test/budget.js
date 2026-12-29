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
  /* loyer prévu après la paie, débité avant : il est au cycle d'avant, à son jour réel, et « avant la paie » correspond au solde de la veille */
  { const b = base(); b.monthly[0].day = 28; const lo = 'lo@' + E.mkey(d('2026-11-28')), Q = run(b, t, U, () => 2000, { [d('2026-11-26')]: { passed: [lo] } }), V = bud(Q.S, t); eq('budget : payé avant la paie, au cycle d\'avant', [V.eve.ok, g(V, 'fixe').a - g(bud(run(base(), t, U, () => 2000).S, t), 'fixe').a].join(), 'true,-60000'); }
  /* rentrée sans opération : elle réduit le quotidien ; plus grosse que lui, c'est une rentrée ; jamais une dépense négative */
  { const V = bud(run(base(), t, U, () => 2000, { [d('2026-12-04')]: { plus: 5000 } }).S, t); eq('budget : petite rentrée inexpliquée', [g(V, 'vie').g, V.free].join(), [23000, B.free + 5000].join()); const W = bud(run(base(), t, U, () => 2000, { [d('2026-12-04')]: { plus: 40000 } }).S, t); eq('budget : grosse rentrée inexpliquée', [g(W, 'vie').g, W.more.items.map(x => x.label + ' ' + x.a).join(), W.free].join(), ['0', 'CAF 23500,Rentrées non expliquées 12000', B.free + 40000].join()); }
  /* une poche dit à quoi servira l'argent d'un livret : le budget de la paie est le même */
  { const n = E.copy(S), r = n.monthly.find(x => x.dest); n.savings = n.savings && n.savings.length ? n.savings : [{ id: 'l1', type: 'livretA', name: 'Livret A', start: { i: d('2026-10-01'), v: 100000 }, ops: [] }]; const V0 = bud(n, t); n.pots = [{ id: 'v', name: 'Vélo', ico: '', a: 30000, at: t, sav: n.savings[0].id, log: [{ i: t, a: 20000, s: n.savings[0].id }] }]; if (r) r.pots = [{ i: 0, p: 'v' }];
    eq('budget : une poche n\'y change rien', JSON.stringify(bud(n, t)), JSON.stringify(V0)); }
  /* trop de sorties : le libre est négatif, il prend sur ce qui restait avant */
  { const b = base(); b.extras = [{ id: 'x', i: d('2026-12-22'), amount: -300000, label: 'Voiture' }]; const V = bud(run(b, t, U, () => 2000).S, t); eq('budget : il manque', [V.free, V.eve.before].join(), [B.free - 300000, L26].join()); }
  /* sans quotidien prévu : ce qui part du solde se voit quand même, sans jour à venir */
  { const b = base(); b.daily.on = false; b.dailyHist = [{ i: b.anchor, a: 0 }]; const V = bud(run(b, t, U, () => 2000).S, t); eq('budget : sans quotidien prévu', [g(V, 'vie').g, g(V, 'vie').a, g(V, 'vie').left, V.eve.ok].join(), '28000,28000,0,true'); }
  /* premières semaines, sans solde d'avant la paie : le mois type ; sans paie ni rentrée, rien à partager */
  { const n = E.copy(S); n.log = n.log.filter(l => l.i >= d('2026-11-27')); const V = bud(n, t), Ty = E.flux(n, t, 'type'); eq('budget : premières semaines, mois type', [V.mode, V.n, V.free, V.eve].join(), ['type', '', Ty.use.find(x => x.k === 'free').a, ''].join()); eq('budget : mois type, tombe juste', all(V) + V.free, V.tin); eq('budget : mois type, postes', V.B.map(b => b.k).join(), 'fixe,abo,side,vie');
    n.pay = { day: 27, salary: 0, list: [], status: '' }; n.monthly = n.monthly.filter(r => r.amount < 0); eq('budget : rien ne rentre', bud(n, t).tin, 0); }
  /* données du mode test : chaque jour sur trois mois, les postes tombent juste et l'avant colle au solde de la veille de la paie */
  { let bad = []; for (let k = 0; k < 92; k += 5) { const z = d('2026-09-17') + k, D = E.demo(z), V = bud(D, z); if (V.mode !== 'cycle' || all(V) + V.free !== V.tin || !V.eve.ok || V.eve.v !== E.summary(D, z).eve.v || V.B.some(b => b.g > b.a)) bad.push(E.iso(z) + ' ' + V.mode + ' ' + V.eve.ok); } eq('budget : données du mode test', bad.join(' ; '), ''); }
  /* ---------- La page Chaque mois ---------- */
  { const A = d('2026-12-07'), z = d('2026-12-08'), key = (id, day) => id + '@' + E.mkey(d(day)), W = M => M.rows.map(x => E.iso(x.i).slice(5) + ' ' + (x.pay ? 'Paie' : x.r.label) + (x.late ? ' en retard' : '') + (x.end ? ' (dernière)' : x.until ? ' (jusqu\'au ' + E.iso(x.until).slice(5) + ')' : '')).join(', ');
    const mois = f => { const b = base(); b.anchor = A; b.pay = { day: 28, salary: 200000, list: [], status: '' }; b.monthly = [{ id: 'lo', day: 5, amount: -74000, label: 'Loyer', on: true, from: 0 }, { id: 'vi', day: 8, amount: -1349, label: 'Vidéo', on: true, from: 0 }, { id: 'el', day: 10, amount: -5400, label: 'Électricité', on: true, from: 0 }, { id: 'ca', day: 15, amount: 23500, label: 'CAF', on: true, from: 0 }, { id: 'au', day: 18, amount: -13500, label: 'Auto', on: true, from: 0, every: 3, mk: 0 }, { id: 'li', day: 29, amount: -10000, label: 'Livret A', on: true, from: 0, dest: 'l1' }]; if (f) f(b); return b; };
    const M = E.rulesAt(mois(), z);
    eq('chaque mois : à payer avant la paie, déjà parti', [E.iso(M.from), E.iso(M.to), M.left, M.gone].join(), '2026-11-28,2026-12-27,6749,84000');
    eq('chaque mois : la suite dans l\'ordre, la paie à sa place', W(M), '12-08 Vidéo, 12-10 Électricité, 12-15 CAF, 12-28 Paie, 12-29 Livret A, 01-05 Loyer, 01-18 Auto');
    eq('chaque mois : date de paie supposée, sauf si elle est confirmée', [M.rows.find(x => x.pay).assumed, E.rulesAt(mois(b => { b.pay.list = [{ i: d('2026-12-28'), amount: 200000 }]; }), z).rows.find(x => x.pay).assumed].join(), 'true,false');
    eq('chaque mois : une année ordinaire', [M.year.out, M.year.in].join(), [12 * (74000 + 1349 + 5400 + 10000) + 4 * 13500, 12 * (200000 + 23500)].join());
    eq('chaque mois : un prix par an, exact au centime', E.rulesAt(mois(b => { b.monthly = [{ id: 'x', day: 3, amount: -10000, label: 'Impôt', on: true, from: 0, every: 12, mk: 5 }]; }), z).year.out, 10000);
    eq('chaque mois : le jour d\'une saisie, les échéances du jour sont parties', (N => [N.left, N.gone, N.first - z].join())(E.rulesAt(mois(b => { b.anchor = z; }), z)), '5400,85349,1');
    /* en retard : dite pas encore passée à la mise à jour du 7 ; attendue à son jour prévu, comptée à payer, demain comme dans trois jours */
    const lo = key('lo', '2026-12-05'), late = b => { b.over[lo] = { i: A + 1, late: d('2026-12-05') }; }; [z, z + 1, z + 3].forEach(q => { const N = E.rulesAt(mois(late), q), D = N.days.find(x => x.i === d('2026-12-05')); eq('chaque mois : en retard, encore à payer (' + E.iso(q).slice(8) + ')', [N.rows[0].r.id, N.rows[0].late, E.iso(N.rows[0].i), N.left >= 74000, D.a, D.g, D.L[0].late].join(), 'lo,true,2026-12-05,true,74000,0,true'); });
    eq('chaque mois : en retard depuis le cycle d\'avant, toujours à payer', (N => [W(N).split(', ')[0], N.left, N.days[0].i - N.from, N.days[0].a].join())(E.rulesAt(mois(b => { b.anchor = d('2026-11-26'); b.monthly.push({ id: 'ga', day: 25, amount: -3000, label: 'Gaz', on: true, from: 0 }); b.over[key('ga', '2026-11-25')] = { i: d('2026-11-27'), late: d('2026-11-25') }; }), d('2026-11-30'))), '11-25 Gaz en retard,97749,0,3000'.replace('97749', String(3000 + 74000 + 1349 + 5400 + 3000)));
    { const b = run(base(), t, U, () => 2000, { [t]: { late: [] } }).S, n = E.copy(b), k = key('lo', '2026-12-05'); n.over[k] = { i: t + 1, late: d('2026-12-05') }; const V = bud(n, t + 3), x = g(V, 'fixe').items.find(y => y.id === 'lo'); eq('budget : une échéance en retard n\'est pas partie, jours après', [x.g, x.late, x.nx - t].join(), '0,true,3'); eq('budget : en retard, l\'égalité tient', all(V) + V.free, V.tin); }
    /* validée, cochée en avance, annulée, déplacée */
    eq('chaque mois : validée d\'un geste, elle est partie', (N => [N.left, N.gone, W(N).split(', ').filter(x => /Élec/.test(x)).join()].join())(E.rulesAt(mois(b => { b.over[key('el', '2026-12-10')] = { ok: z, was: d('2026-12-10'), i: z }; }), z)), '1349,89400,01-10 Électricité');
    eq('chaque mois : débitée en avance', (N => [N.left, N.gone, W(N).split(', ').filter(x => /Élec/.test(x)).join()].join())(E.rulesAt(mois(b => { b.over[key('el', '2026-12-10')] = { cancel: true, done: true }; }), z)), '1349,89400,01-10 Électricité');
    eq('chaque mois : pas ce mois-ci', (N => [N.left, N.gone, W(N).split(', ').filter(x => /Élec/.test(x)).join()].join())(E.rulesAt(mois(b => { b.over[key('el', '2026-12-10')] = { cancel: true }; }), z)), '1349,84000,01-10 Électricité');
    eq('chaque mois : déplacée, et un autre montant pour cette fois', (N => { const x = N.rows.find(q => q.r && q.r.id === 'el'); return [E.iso(x.i), x.moved, x.wd, x.a, N.left, N.year.out === M.year.out].join(); })(E.rulesAt(mois(b => { b.over[key('el', '2026-12-10')] = { i: d('2026-12-13'), amount: -6000 }; }), z)), '2026-12-13,true,false,-6000,7349,true');
    eq('chaque mois : reportée au jour ouvré', (N => { const x = N.rows.find(q => q.r && q.r.id === 'el'); return [E.iso(x.i), x.wd, x.moved].join(); })(E.rulesAt(mois(b => { b.settings.workdays = true; b.monthly[2].day = 12; }), z)), '2026-12-14,true,false');
    /* arrêtée : ce qui doit encore partir compte et se voit, avec sa dernière date ; rien à venir, elle est à part */
    eq('chaque mois : arrêtée après une dernière échéance', (N => [W(N).split(', ')[1], N.left, N.off.length].join())(E.rulesAt(mois(b => { E.ruleStop(b.monthly[2], d('2026-12-10')); }), z)), '12-10 Électricité (dernière),6749,0');
    eq('chaque mois : arrêtée dans deux mois', W(E.rulesAt(mois(b => { E.ruleStop(b.monthly[2], d('2027-01-10')); }), z)).split(', ')[1], '12-10 Électricité (jusqu\'au 01-10)');
    eq('chaque mois : arrêtée, plus rien à venir', (N => [N.left, N.off.map(x => x.label).join(), W(N).includes('Élec'), M.year.out - N.year.out].join())(E.rulesAt(mois(b => { E.ruleStop(b.monthly[2], A); }), z)), '1349,Électricité,false,64800');
    eq('chaque mois : une année d\'écart et une fois annulée, elle reste sur la page', (N => [N.off.length, E.iso(N.rows.find(x => x.r && x.r.id === 'im').i)].join())(E.rulesAt(mois(b => { b.monthly.push({ id: 'im', day: 15, amount: -40000, label: 'Taxe', on: true, from: 0, every: 12, mk: 9 }); [2027, 2028].forEach(y => { b.over['im@' + (y * 12 + 9)] = { cancel: true }; }); }), z)), '0,2029-10-15');
    /* deux fois la même avant la paie : deux lignes, et le total compte les deux */
    eq('chaque mois : deux échéances avant la paie', (N => [W(N).split(', ').filter(x => /Livret/.test(x)).join(), N.left].join())(E.rulesAt(mois(b => { b.anchor = d('2026-11-27'); b.pay.list = [{ i: d('2026-11-28'), amount: 200000 }, { i: d('2026-12-31'), amount: 200000 }]; }), d('2026-11-28'))), '11-29 Livret A,12-29 Livret A,' + (20000 + 74000 + 1349 + 5400));
    /* la paie : le jour même, en retard, sans montant */
    eq('chaque mois : le jour de la paie, celle du jour puis la suivante', W(E.rulesAt(mois(b => { b.anchor = d('2026-12-27'); }), d('2026-12-28'))).split(', ').filter(x => /Paie/.test(x)).join(), '12-28 Paie,01-28 Paie');
    eq('chaque mois : paie en retard', W(E.rulesAt(mois(b => { b.anchor = d('2026-12-28'); b.over['pay@' + d('2026-12-28')] = { i: d('2026-12-29'), late: d('2026-12-28') }; }), d('2026-12-30'))).split(', ')[0], '12-28 Paie en retard');
    eq('chaque mois : paie sans montant, à sa date quand même', (N => N.rows.filter(x => x.pay).map(x => E.iso(x.i) + ' ' + x.a).join())(E.rulesAt(mois(b => { b.pay.salary = 0; }), z)), '2026-12-28 0');
    eq('chaque mois : rien de noté', (N => [N.left, N.gone, N.days.length, N.rows.length, N.off.length, N.year.out].join())(E.rulesAt(mois(b => { b.monthly = []; }), z)), '0,0,0,1,0,0');
    /* carte à débit différé : la période de ses achats ; une échéance payée avec elle compte le jour de l'achat */
    { const b = mois(); b.settings.carte = true; b.card = { day: 4, from: d('2026-11-01'), ops: [], paid: {} }; b.monthly[2].card = d('2026-11-01'); const N = E.rulesAt(b, z), X = E.fluxSpan(b, z, 'cycle'), el = N.rows.find(x => x.r && x.r.id === 'el'); eq('chaque mois : avec la carte, sa période', [N.from === X.from, N.to === X.to, el.card, E.iso(el.i), N.left === N.rows.filter(x => x.here && x.a < 0).reduce((s, x) => s - x.a, 0)].join(), 'true,true,true,2026-12-10,true'); const N2 = E.rulesAt(b, d('2026-12-10')); eq('chaque mois : payée avec la carte le jour même, elle est partie', E.iso(N2.rows.find(x => x.r && x.r.id === 'el').i), '2027-01-10'); }
    /* au hasard : le chiffre est la somme des lignes d'avant la paie et celle du graphique ; chaque opération est à venir ou arrêtée ; mêmes montants que le budget */
    { let seed = 20261226, bad = [], n = 0, seenLate = 0, seenStop = 0, seenCard = 0; const R = () => { seed = seed + 0x6D2B79F5 | 0; let q = Math.imul(seed ^ seed >>> 15, 1 | seed); q = q + Math.imul(q ^ q >>> 7, 61 | q) ^ q; return ((q ^ q >>> 14) >>> 0) / 4294967296; }, I = (a, b) => a + Math.floor(R() * (b - a + 1)), pick = L => L[I(0, L.length - 1)];
      for (let k = 0; k < 1500; k++) { const b = base(), a = d('2026-06-01') + I(0, 400), q = a + pick([0, 0, 1, 2, 5, 12, 30]); b.anchor = a; b.settings.workdays = R() < .4; b.pay = { day: I(1, 31), salary: pick([0, 150000, 200000]), list: R() < .5 ? [{ i: a - I(0, 40), amount: 190000 }] : [], status: R() < .15 ? 'etat' : '' };
        b.monthly = Array.from({ length: I(0, 9) }, (_, j) => { const r = { id: 'r' + j, day: I(1, 31), amount: (R() < .8 ? -1 : 1) * I(100, 90000), label: 'Op ' + j, on: true, from: R() < .7 ? 0 : a - I(-20, 60), every: pick([1, 1, 1, 3, 6, 12]), mk: I(0, 11) }; if (R() < .15) r.dest = 'l1'; if (R() < .2) E.ruleStop(r, a + I(-90, 70)); return r; });
        if (R() < .2) { b.settings.carte = true; b.card = { day: I(1, 28), from: a - I(0, 60), ops: [], paid: {} }; b.monthly.forEach(r => { if (r.amount < 0 && !r.dest && R() < .4) r.card = b.card.from; }); if (E.cardOn(b)) seenCard++; }
        E.ops(b, a - 40, a + 70, true, q).forEach(o => { if (o.kind !== 'mensuel' || R() > .25) return; const w = I(0, 5); b.over[o.id] = w === 0 ? { cancel: true } : w === 1 ? { cancel: true, done: true } : w === 2 && o.i <= a + 5 ? { i: a + 1, late: Math.min(a, o.i) } : w === 3 ? { i: o.i + I(1, 9) } : w === 4 && o.i > a ? { ok: q, was: o.i, i: Math.max(q, a + 1) } : { amount: o.amount + 50 }; });
        const N = E.rulesAt(b, q), sum = (L, f) => L.reduce((s, x) => s + f(x), 0), here = sum(N.rows.filter(x => x.here && x.a < 0), x => -x.a), ids = N.rows.filter(x => x.r).map(x => x.r.id), F = E.flux(b, q, 'cycle', { real: { sp: 0, exc: 0 } }), G = F.use.filter(x => ['fixe', 'abo', 'sav', 'inv'].includes(x.k)), old = sum(N.rows.filter(x => x.here && x.late && x.a < 0), x => { const o = Object.entries(b.over).find(([id, w]) => id.startsWith(x.r.id + '@') && w.late === x.i); return o && o[1].i < N.from ? -x.a : 0; });
        n++; if (N.rows.some(x => x.late)) seenLate++; if (N.off.length) seenStop++;
        const why = here !== N.left ? 'lignes ' + here + '/' + N.left : sum(N.days, x => x.a - x.g) !== N.left ? 'graphique ' + sum(N.days, x => x.a - x.g) + '/' + N.left : sum(N.days, x => sum(x.L, y => y.a)) !== sum(N.days, x => x.a) ? 'jour' : b.monthly.some(r => !ids.includes(r.id) && !N.off.includes(r)) ? 'opération perdue' : N.off.some(r => ids.includes(r.id) || E.ruleActive(r)) ? 'arrêtée en double' : N.rows.slice(0, -1).some((x, j) => N.rows[j + 1].i < x.i && E.ops(b, a, q + 800, false, q).some(o => o.rule === (N.rows[j + 1].r || {}).id)) ? 'ordre' : N.rows.some(x => !x.late && x.i < N.first && !x.card) ? 'déjà passée' : sum(G, x => x.a - x.g) + old !== N.left ? 'budget ' + (sum(G, x => x.a - x.g) + old) + '/' + N.left : sum(G, x => x.g) !== N.gone ? 'parti ' + sum(G, x => x.g) + '/' + N.gone : '';
        if (why) bad.push(k + ' ' + E.iso(q) + ' ' + why); }
      eq('chaque mois : ' + n + ' situations au hasard', bad.slice(0, 4).join(' ; ') + (bad.length ? ' (' + bad.length + ')' : ''), ''); eq('chaque mois : le hasard a vu des retards, des arrêtées et la carte', [seenLate > 100, seenStop > 100, seenCard > 100].join(), 'true,true,true'); } }
};
