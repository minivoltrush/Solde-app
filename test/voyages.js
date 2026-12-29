/* Tests des dépenses de voyage et de projet (calc/voyages.js, engine.js : tripSeen, updGap ; history.js) : chaque dépense est une opération, quel
   que soit le moment où on la note et où elle est débitée. Départ : 1 000 €, 14 € par jour prévus et dépensés, une saisie chaque soir à 22 h. */
module.exports = function (E, eq) {
  const TZ = process.env.TZ; process.env.TZ = 'Europe/Paris';
  const makeHistory = require('../src/calc/history.js'), d = E.toDay, ts = (x, h) => new Date(x + 'T' + String(h).padStart(2, '0') + ':00:00').getTime();
  let S, bal, t, now; const H = makeHistory(E, () => S, () => t, { now: () => now }), chain = st => { const s = S; S = st; H.clear(); const v = H.hChain(); S = s; H.clear(); return v; };
  const start = tr => { S = E.blank(d('2026-12-14')); bal = 100000; S.settings.workdays = false; S.banks = [{ id: 'b', name: 'Banque', balance: bal }]; S.anchor = d('2026-12-14'); S.daily = { on: true, amount: 1400 };
    S.pay = { day: 28, salary: 200000, status: '', list: [{ i: d('2026-11-28'), amount: 200000 }, { i: d('2026-12-28'), amount: 200000 }] };
    S.log = [{ i: d('2026-12-14'), at: ts('2026-12-14', 22), after: bal, dly: 1400, banks: [], done: [], pass: [] }];
    S.trips = [Object.assign({ id: 't', name: 'Noël', ico: '🎄', home: 1, start: d('2026-12-10'), end: d('2026-12-26'), budget: 25000 }, tr || {})]; S.tripV = 1; t = d('2026-12-14'); };
  const at = (x, h) => { t = d(x); now = ts(x, h); H.clear(); };
  /* une saisie, comme la feuille : les dépenses de projet cochées d'après le solde, les autres du jour pas encore passées */
  const upd = (x, spend) => { at(x, 22); bal -= spend; const L = E.due(S, t).filter(e => e.kind !== 'move'), lt = {}; L.forEach(e => { if (e.i === t && !E.isOk(S, e.id)) lt[e.id] = true; });
    const seen = E.tripSeen(S, t, { b: bal }, lt, {}); S = E.update(S, t, { b: bal }, L.filter(e => e.i <= t && (e.id in seen ? !seen[e.id] : lt[e.id])).map(e => e.id), L.filter(e => e.i > t && seen[e.id]).map(e => e.id), null, now); H.clear(); return seen; };
  const gift = (x, a) => ({ id: 'g', i: d(x), amount: -(a || 14000), label: 'Cadeau', trip: 't', dest: '' });
  const gaps = () => H.hChain().filter(c => c.tot != null).map(c => c.ord).join(), rav = () => E.summary(S, t).rav;

  /* A. noté avant la saisie du soir, débité le jour même */
  start(); upd('2026-12-15', 1400); at('2026-12-16', 18); let r0 = rav(); S = E.tripPut(S, gift('2026-12-16'), null);
  eq('projet : noter ne change pas le reste à vivre', rav(), r0); eq('projet : à venir ou en attente', E.tripState(S, S.extras[0], t).s, 'wait');
  let seen = upd('2026-12-16', 15400); upd('2026-12-17', 1400);
  eq('projet : débité le jour même, reconnu', seen.g, true); eq('projet : débité le jour même, aucun écart', gaps(), '0,0,0');
  eq('projet : l\'opération porte son nom', H.hChain()[2].pass.map(o => o.l + o.a).join(), 'Cadeau-14000'); eq('projet : où elle est passée', E.tripState(S, S.extras[0], t).i, d('2026-12-16'));
  /* B. débité deux jours plus tard */
  start(); upd('2026-12-15', 1400); at('2026-12-16', 18); S = E.tripPut(S, gift('2026-12-16'), null); const s1 = upd('2026-12-16', 1400).g, s2 = upd('2026-12-17', 1400).g, s3 = upd('2026-12-18', 15400).g; upd('2026-12-19', 1400);
  eq('projet : débité deux jours après, reconnu ce jour-là', [s1, s2, s3].join(), 'false,false,true'); eq('projet : débité deux jours après, aucun écart', gaps(), '0,0,0,0,0');
  /* C. déjà dans les soldes, noté après coup : retrouvé dans sa saisie */
  start(); upd('2026-12-15', 1400); upd('2026-12-16', 15400); at('2026-12-17', 9); eq('projet : avant de noter, un dépassement', gaps(), '0,-14000'); r0 = rav();
  let f = E.tripFind(S, H.hChain(), gift('2026-12-16')); eq('projet : saisie retrouvée', E.iso(S.log[f.k].i), '2026-12-16');
  S = E.tripPut(S, gift('2026-12-16'), f.k, f.u); H.clear(); eq('projet : noté après coup, plus d\'écart', gaps(), '0,0'); eq('projet : noté après coup, son budget est rendu', rav() - r0, 14000);
  upd('2026-12-17', 1400); eq('projet : et rien ne revient à la saisie suivante', gaps(), '0,0,0');
  /* corriger, repasser en attente, supprimer */
  { const k = E.tripIn(S, 'g'); let X = E.tripPut(S, gift('2026-12-16', 12000), k); eq('projet : montant corrigé dans l\'historique', chain(X)[2].ops, -12000); eq('projet : une seule fois', X.log[k].pass.length, 1);
    X = E.tripPut(S, gift('2026-12-16'), null); eq('projet : remis en attente', [E.tripIn(X, 'g'), X.over.g.i, X.over.g.late].join(), [-1, X.anchor + 1, d('2026-12-16')].join());
    X = E.tripDrop(S, 'g'); eq('projet : supprimé partout', [X.extras.length, E.tripIn(X, 'g'), chain(X)[2].ord].join(), '0,-1,-14000'); }
  /* une dépense exceptionnelle déjà déclarée pour l'expliquer ne compte pas deux fois ; une autre reste */
  { start(); upd('2026-12-15', 1400); upd('2026-12-16', 15400); S.log[2].exc = 14000; H.clear(); const q = E.tripFind(S, H.hChain(), gift('2026-12-16')), X = E.tripPut(S, gift('2026-12-16'), q.k, q.u); eq('projet : exceptionnelle remplacée', [X.log[2].exc, chain(X)[2].ord].join(), ',0');
    start(); upd('2026-12-15', 1400); upd('2026-12-16', 30400); S.log[2].exc = 15000; H.clear(); const w = E.tripFind(S, H.hChain(), gift('2026-12-16')), Y = E.tripPut(S, gift('2026-12-16'), w.k, w.u); eq('projet : autre exceptionnelle gardée', [Y.log[2].exc, chain(Y)[2].ord].join(), '15000,0'); }
  /* D. noté juste après la saisie du jour */
  start(); upd('2026-12-15', 1400); at('2026-12-15', 23); r0 = rav(); eq('projet : rien à retrouver', E.tripFind(S, H.hChain(), gift('2026-12-15')), null);
  S = E.tripPut(S, gift('2026-12-15'), null); eq('projet : noté après la saisie, reste à vivre inchangé', rav(), r0);
  { const c = bal; now = ts('2026-12-15', 23); bal -= 14000; const L = E.due(S, t), sn = E.tripSeen(S, t, { b: bal }, {}, {}); S = E.update(S, t, { b: bal }, [], L.filter(e => sn[e.id]).map(e => e.id), null, now); H.clear(); eq('projet : seconde saisie du jour, reconnu', [sn.g, H.hChain()[2].ord, rav()].join(), ['true', 0, r0].join()); bal = c; }
  /* F. projet long, chez soi : le quotidien continue, l'historique reste juste ; en voyage, le budget le remplace */
  start({ start: d('2026-12-01'), end: d('2026-12-29') }); ['15', '16', '17'].forEach(x => upd('2026-12-' + x, 1400)); eq('projet chez soi : quotidien habituel', gaps(), '0,0,0');
  eq('projet chez soi : la semaine garde son budget', H.weekBudget(E.weekMon(t)), 7 * 1400); eq('projet chez soi : aucun jour hors compte', E.summary(S, t).tripD, 0);
  { const X = E.copy(S); delete X.trips[0].home; eq('en voyage : la part du budget', chain(X)[1].daily, -862); }
  /* la réserve n'est pas une dépense : ni solde estimé, ni écart à la mise à jour, ni opération à cocher */
  at('2026-12-19', 12); eq('réserve : solde estimé', E.summary(S, t).now, bal - 1400); eq('réserve : rien à cocher', E.due(S, t).length, 0); eq('réserve : retenue', E.ops(S, S.anchor, t + 5, false, t).map(o => E.iso(o.i) + o.amount).join(), '2026-12-19-25000');
  eq('réserve : soldes attendus', E.updGap(S, t, { b: bal - 1400 }, {}, {}, true).gap, 0); eq('réserve : projet fini, rendue', E.summary(S, d('2026-12-30')).P.v[d('2026-12-30')] - bal + 13 * 1400, 200000);
  /* En voyage : noter ou ne pas noter donne le même attendu ; une grosse dépense passe par son nom */
  const away = { name: 'Lyon', ico: '✈️', home: undefined, start: d('2026-12-15'), end: d('2026-12-18'), budget: 40000 };
  start(away); upd('2026-12-15', 10000); eq('voyage : rien noté, dans le prévu', gaps(), '0');
  start(away); at('2026-12-15', 20); S = E.tripPut(S, gift('2026-12-15', 4000), null); seen = upd('2026-12-15', 10000); eq('voyage : repas noté, reconnu', seen.g, true);
  { const c = H.hChain()[1]; eq('voyage : repas noté, même attendu', [c.ops, c.daily, c.ord, c.sh, c.nx].join(), '-4000,-6000,0,10000,4000'); }
  eq('voyage : jours restants, comme sa page', [H.pkCred(d('2026-12-16')), Math.round(E.tripRest(S, S.trips[0]) / 4)].join(), '9000,9000');
  start(away); at('2026-12-15', 20); S = E.tripPut(S, gift('2026-12-15', 25000), null); upd('2026-12-15', 25000); eq('voyage : hôtel plus gros que la part du jour, hors des jours', [H.hChain()[1].ops, H.hChain()[1].daily, gaps()].join(), '-25000,-3750,3750');
  eq('voyage : payé avant le départ', [E.tripPre(S, Object.assign({}, S.trips[0], { start: d('2026-12-16') })), E.tripPre(S, S.trips[0])].join(), '25000,0');
  start(away); eq('voyage : jours écoulés sans saisie attendus aussi', E.updGap(S, d('2026-12-17'), { b: bal - 20000 }, {}, {}, true).gap, 0);
  /* la réserve d'un projet en cours n'est jamais « demain » ni « à pointer » */
  start(); { const L = E.plan(Object.assign(E.copy(S), { notif: Object.assign({}, S.notif, { on: true }) }), t, c => c + ' c', i => E.iso(i)); eq('réserve : ni notification, ni widget', L.some(n => JSON.stringify(n).includes('reste du budget')), false);
    const X = E.copy(S); X.trips[0].start = t + 3; eq('réserve : annoncée le jour du départ', E.plan(Object.assign(X, { notif: Object.assign({}, S.notif, { on: true }) }), t, c => c + ' c', i => E.iso(i)).some(n => JSON.stringify(n).includes('reste du budget')), true); }
  /* saisie depuis la notification : même reconnaissance */
  start(); at('2026-12-15', 18); S = E.tripPut(S, gift('2026-12-15'), null); { const no = E.fromReply(S, { i: t, at: ts('2026-12-15', 20), bal: { b: bal - 1400 } }), yes = E.fromReply(S, { i: t, at: ts('2026-12-15', 20), bal: { b: bal - 15400 } }); eq('projet : notification', [E.tripIn(no, 'g'), no.over.g.i, E.tripIn(yes, 'g')].join(), [-1, t + 1, 1].join()); }
  /* cochée en avance puis corrigée : toujours comptée une seule fois */
  { start(); upd('2026-12-15', 1400); at('2026-12-15', 23); const c = Object.assign(gift('2026-12-18')); S.extras = [c]; bal -= 14000; S = E.update(S, t, { b: bal }, [], ['g'], null, now); r0 = rav(); const X = E.tripPut(S, Object.assign({}, c, { label: 'Billets' }), E.tripIn(S, 'g')), Q = S; S = X; H.clear(); eq('projet : passée en avance, libellé corrigé', [rav() - r0, E.ops(S, S.anchor, t + 5).filter(o => o.id === 'g').length, S.log[2].pass[0].l].join(), '0,0,Billets'); S = Q; }
  /* mode d'office */
  eq('mode d\'office', [['Noël', '✈️'], ['Lisbonne', ''], ['Anniversaire', ''], ['Surprise', '🎁'], ['Noël au ski', '⛷️'], ['Truc', '🐙']].map(x => E.tripHome(x[0], x[1]) ? 'reste' : 'pars').join(), 'reste,pars,reste,reste,pars,pars');
  /* reprise d'une version d'avant : le cadeau rejoint sa saisie, le mode suit l'émoji, une seule fois */
  { start({ home: undefined }); delete S.tripV; upd('2026-12-15', 1400); upd('2026-12-16', 15400); upd('2026-12-17', 1400); S.extras = [gift('2026-12-16')]; at('2026-12-18', 9);
    const X = E.tripOld(S, t, chain); eq('reprise : cadeau rattaché', [X.trips[0].home, E.tripIn(X, 'g'), chain(X).filter(c => c.tot != null).map(c => c.ord).join('/')].join(), '1,2,0/0/0'); eq('reprise : une fois', E.tripOld(X, t, chain) === X, true);
    const W = E.copy(S); W.extras = [gift('2026-12-17')]; W.log[2].after += 14000; W.log[3].after += 14000; eq('reprise : pas encore débité', E.tripState(E.tripOld(W, t, chain), W.extras[0], t).s, 'wait');
    const Y = E.copy(S); Y.log[2].pass = [{ l: 'Cadeau', a: -14000, k: 'exceptionnel', t: 't' }]; Y.log[2].after += 6000; Y.log[3].after += 6000; const Y2 = E.tripOld(Y, t, chain); eq('reprise : déjà cochée, sans doublon', JSON.stringify(Y2.log[2].pass), JSON.stringify([{ l: 'Cadeau', a: -14000, k: 'exceptionnel', o: 'g', p: Y2.extras.find(e => e.id === 'g').i, x: 'g' }]));
    const Z = E.copy(S); Z.trips[0].end = d('2026-12-17'); eq('reprise : projet terminé, mode gardé', E.tripOld(Z, t, chain).trips[0].home, undefined);
    const Q = E.copy(S); Q.extras = [Object.assign(gift('2026-12-16'), { pre: 1 })]; Q.log[2].pass = [{ l: 'Cadeau', a: -14000, k: 'exceptionnel' }]; const Q2 = E.tripOld(Q, t, chain); eq('reprise : payé d\'avance relié', [E.tripIn(Q2, 'g'), Q2.log[2].pass.length].join(), '2,1'); }
  process.env.TZ = TZ === undefined ? '' : TZ; if (TZ === undefined) delete process.env.TZ;
};
