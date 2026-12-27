/* Tests du mode « Sur mesure » d'un projet et de la vraie dépense (calc/engine.js : tripRun, tripPlans, tripEst ; calc/voyages.js : tripUsed, tripTune,
   tripNo ; calc/history.js : tripUse, dayBud). Cas de départ : 1 000 €, 14 € par jour d'habitude, Noël du 18 au 29 décembre, 400 €, 15 € par jour
   pour vivre pris dans ce budget, 140 € de cadeaux répartis, une saisie chaque soir à 22 h. */
module.exports = function (E, eq) {
  const TZ = process.env.TZ; process.env.TZ = 'Europe/Paris';
  const makeHistory = require('../src/calc/history.js'), d = E.toDay, D = n => d('2026-12-' + String(n).padStart(2, '0')), ts = (x, h) => new Date(x + 'T' + String(h).padStart(2, '0') + ':00:00').getTime();
  let S, bal, t, now; const H = makeHistory(E, () => S, () => t, { now: () => now }), live = () => { H.clear(); E.tripUsed(S, H.tripUse()); H.clear(); };
  const FETE = { life: 'own', per: 1500, big: 'split', real: 1 };
  const start = (tr, o) => { S = E.blank(D(17)); bal = 100000; S.settings.workdays = false; S.banks = [{ id: 'b', name: 'Banque', balance: bal }]; S.anchor = D(17); S.daily = { on: true, amount: 1400 };
    S.pay = { day: 5, salary: 200000, status: '', list: [{ i: d('2026-12-05'), amount: 200000 }, { i: d('2027-01-05'), amount: 200000 }] };
    S.log = [{ i: D(17), at: ts('2026-12-17', 22), after: bal, dly: 1400, banks: [], done: [], pass: [] }];
    S.trips = [Object.assign({ id: 't', name: 'Noël', ico: '🎄', start: D(18), end: D(29), budget: 40000 }, tr === undefined ? { adv: Object.assign({}, FETE) } : tr)]; S.tripV = 1; Object.assign(S, o || {}); t = D(17); now = ts('2026-12-17', 22); live(); };
  const at = (n, h) => { t = D(n); now = ts('2026-12-' + n, h); H.clear(); };
  const upd = (n, spend, h) => { at(n, h || 22); bal -= spend; const L = E.due(S, t).filter(e => e.kind !== 'move'), lt = {}; L.forEach(e => { if (e.i === t && !E.isOk(S, e.id)) lt[e.id] = true; });
    const seen = E.tripSeen(S, t, { b: bal }, lt, {}); S = E.update(S, t, { b: bal }, L.filter(e => e.i <= t && (e.id in seen ? !seen[e.id] : lt[e.id])).map(e => e.id), [], null, now); live(); return seen; };
  const gift = (n, a, o) => Object.assign({ id: 'g', i: D(n), amount: -(a || 14000), label: 'Cadeaux', trip: 't', dest: '' }, o || {});
  const R = x => E.tripRun(S, S.trips[0], x == null ? t : x), rav = () => E.summary(S, t).rav, L5 = [1200, 1800, 900, 1600, 600];
  /* les cinq premiers jours, cadeaux payés le 20 */
  const five = (o, g) => { for (let k = 0; k < 5; k++) { const n = 18 + k; if (n === 20) { at(20, 18); S = E.tripPut(S, gift(20, 14000, g), null); live(); } upd(n, L5[k] + (n === 20 ? 14000 : 0)); } };

  /* ---------- le cas de la maquette ---------- */
  start(); const r0 = rav(); five();
  { const r = R(); eq('sur mesure : reste du budget', r.rest, 19900); eq('sur mesure : vie déjà passée, à venir, libre', [r.lived, r.next, r.free].join(), '6100,11400,8500');
    eq('sur mesure : cadeaux + vie + vie à venir + libre = budget', r.out + r.lived + r.est + r.next + r.free, 40000);
    eq('sur mesure : encore aujourd\'hui', [r.left, r.per].join(), '900,1500'); eq('sur mesure : chaque jour vécu', r.days.slice(0, 5).map(x => x.life).join(), L5.join());
    eq('sur mesure : cadeaux répartis', [r.by.split, r.by.day, r.mode.g].join(), '14000,0,split'); }
  eq('sur mesure : le reste à vivre ne bouge pas de tout le séjour', rav(), r0);
  eq('sur mesure : l\'historique attend 15 € par jour', H.hChain().filter(c => c.tot != null).map(c => c.daily + '/' + c.ord).join(), '-1500/300,-1500/-300,-1500/600,-1500/-100,-1500/900');
  eq('sur mesure : cadeaux, une opération', H.hChain()[3].ops, -14000);
  /* la semaine : jours passés réglés, aujourd'hui le même chiffre que la page */
  eq('sur mesure : semaine, encore aujourd\'hui', H.pocket(E.weekMon(t)).now, 900); eq('sur mesure : semaine, les jours suivants', H.pkCred(D(23)), 1500);
  eq('sur mesure : aucun jour du projet ne compte dans « par jour »', E.summary(S, t).tripD, 7); eq('sur mesure : quotidien en pause', [E.dailyOf(S, D(22)), E.dailyOf(S, D(30))].join(), '0,1400');
  { const F = E.flux(S, t, 'cycle'), g = k => (F.use.find(x => x.k === k) || { a: 0, items: [] }); eq('sur mesure : cash flow, le projet vaut son budget', [g('trip').a, g('trip').items.map(x => x.label).join('+'), g('exc').a, g('vie').a].join(), '40000,Noël,0,' + 19 * 1400); eq('sur mesure : cash flow, tombe juste', F.tin, F.tout); }
  /* des jours sans saisie : estimés au prévu, dans le solde comme dans le budget */
  at(25, 12); { const r = R(), s = E.summary(S, t); eq('sans saisie : deux jours estimés', [r.est, r.rest, r.left].join(), '3000,16900,1500'); eq('sans saisie : solde estimé', s.now, bal - 3000); eq('sans saisie : reste à vivre inchangé', s.rav, r0);
    const q = E.ravSteps(S, t), sum = L => L.reduce((a, e) => a + e.amount, 0); eq('sans saisie : cascade juste', [q.saisi + sum(q.before) - q.dly - q.base, q.base + sum(q.ops) - q.saving - q.rav].join(), '0,0');
    eq('sans saisie : soldes attendus', E.updGap(S, t, { b: bal - 3000 }, {}, {}, true).gap, 0); }
  /* fini : ce qui n'a pas servi revient */
  { const e30 = D(30), r = R(e30); eq('fini : sept jours estimés, plus rien à venir', [r.est, r.next, r.free, r.left].join(), '10500,0,9400,'); eq('fini : la réserve est rendue', E.ops(S, S.anchor, e30 + 3, false, e30).some(o => o.kind === 'voyage'), false); eq('fini : le reste à vivre remonte de ce qui n\'a pas servi', E.summary(S, e30).rav, r0 + 9400); }
  /* noter les cadeaux ne change ni le reste à vivre ni l'argent des jours */
  start(); at(18, 12); { const a = [rav(), R().left].join(); S = E.tripPut(S, gift(18), null); live(); eq('noter une grosse dépense : reste à vivre et jours inchangés', [rav(), R().left].join(), a); eq('noter une grosse dépense : reconnue le soir même', upd(18, 15200).g, true); eq('noter une grosse dépense : vie du jour', R().days[0].life, 1200); }
  /* plusieurs jours sans saisie, puis une saisie : la vie attendue ne fait pas croire à un achat */
  start(); at(20, 18); S = E.tripPut(S, gift(20, 4000), null); live(); { const X = E.copy(S), b0 = bal; eq('pas débité : la vie des jours passés ne trompe pas', upd(20, 4400).g, false); S = X; bal = b0; live(); eq('débité : reconnu', upd(20, 8400).g, true); eq('débité : la vie seule', R().lived, 4400); }

  /* ---------- une grosse dépense ---------- */
  start({ adv: Object.assign({}, FETE, { big: 'day' }) }); five(); { const r = R(); eq('sur le jour même : le jour prend tout', [r.days[2].noted, r.days[2].plan - r.days[2].noted - r.days[2].life].join(), '14000,-13400'); eq('sur le jour même : les autres jours ne changent pas', [r.left, r.per, r.rest, r.free].join(), '900,1500,19900,8500'); eq('sur le jour même : attendu de ce jour, rien de plus', H.hChain()[3].daily, 0); }
  start({ adv: Object.assign({}, FETE, { big: 'apart' }) }); five(); { const r = R(); eq('à part : sort du budget, les jours ne changent pas', [r.by.apart, r.by.split, r.left, r.rest].join(), '14000,0,900,19900'); }
  start(); five(null, { sp: 'day' }); eq('exception pour une dépense', [R().mode.g, R().by.day].join(), 'day,14000');
  eq('jamais prise sur un jour : remboursement, avant, après', [gift(20, -500), gift(10), gift(31)].map(e => E.tripBig({ start: D(18), end: D(29), adv: { life: 'own', big: 'day' } }, e)).join(), 'apart,apart,apart');

  /* ---------- la vie de tous les jours ---------- */
  /* week-end et jour à part */
  start({ adv: Object.assign({}, FETE, { we: 2000, days: { [D(24)]: 6000 } }) }); { const r = R(D(18)); eq('week-end et réveillon', r.days.map(x => x.plan / 100).join(), '15,20,20,15,15,15,60,15,20,20,15,15'); eq('week-end et réveillon : vie à venir', r.next, 24500); }
  /* report d'un jour à l'autre, dans les deux sens */
  start({ adv: Object.assign({}, FETE, { carry: 1 }) }); five(); eq('report : 5 € économisés les jours d\'avant', R().left, 1400); eq('report : la semaine dit pareil', H.pocket(E.weekMon(t)).now, 1400);
  eq('report : un jour passé avait aussi ce qui restait d\'avant', R().days.slice(0, 4).map(x => x.plan).join(), '1500,1800,1500,2100'); eq('report : aujourd\'hui, la case a ce qui est gardé', R().days[4].had, 2000);
  start({ adv: Object.assign({}, FETE, { carry: 1 }) }); upd(18, 4000); at(19, 12); eq('report : un jour cher réduit le suivant', R().left, -1000); eq('report : après un jour cher, la case du jour est vide', R().days[1].had, 0); eq('report : reste à vivre inchangé', rav(), r0);
  /* sans la vraie dépense : chaque jour compte pour son montant */
  start({ adv: { life: 'own', per: 1500, big: 'split' } }); five(); { const r = R(); eq('montant seul : cinq jours à 15 €', [r.lived, r.next, r.rest].join(), '7500,10500,18500'); eq('montant seul : moins dépensé, le reste à vivre monte', rav(), r0 + 1400); eq('montant seul : pour aujourd\'hui', r.left, 1500); }
  /* ce qui reste, partagé : la vraie dépense ne compte plus deux fois */
  const LY = { name: 'Lyon', ico: '✈️', start: D(18), end: D(21), budget: 40000 };
  start(LY); { const a = rav(); upd(18, 6000); at(19, 12); const r = R(); eq('je pars : le reste se partage', [r.left, r.per, r.rest].join(), '11333,11333,34000'); eq('je pars : une dépense pas notée ne touche pas le reste à vivre', rav(), a); eq('je pars : semaine, même chiffre, plus les 14 € du jeudi 17', H.pocket(E.weekMon(t)).now, 11333 + 1400); eq('je pars : dont, des 100 € du premier jour non dépensés', R().was, 1333); eq('je pars : rien à reporter le premier jour', R(D(18)).was, 0);
    upd(19, 2000, 13); eq('je pars : encore aujourd\'hui', [R().left, R().per].join(), '9333,11333'); eq('je pars : semaine à la mi-journée', H.pocket(E.weekMon(t)).now, 9333 + 1400); at(20, 9); eq('je pars : le lendemain, tout se repartage', R().left, 16000);
    eq('je pars : un jour passé garde la part de ce matin-là', R().days.slice(0, 2).map(x => x.plan).join(), '10000,11333'); eq('je pars : reporté des jours d\'avant', [R().was, R().carry].join(), '6000,true');
    const X = E.copy(S); delete X.trips[0].use; eq('je pars : sans la vraie dépense, comptée deux fois', E.summary(X, t).rav, a - 8000); }
  /* un achat pris sur son jour ne change pas la part des jours d'avant lui, seulement celle des suivants */
  start({ adv: { life: 'share', big: 'day', real: 1, keep: 4000 } }); { const sans = (five(null, { amount: -100 }), R().days.slice(0, 2).map(x => x.plan).join()); start({ adv: { life: 'share', big: 'day', real: 1, keep: 4000 } }); five(); const r = R();
    eq('partagé, achat sur son jour : les jours d\'avant gardent leur part', [r.days.slice(0, 2).map(x => x.plan).join(), sans].join(' '), '3000,3164 3000,3164');
    eq('partagé, achat sur son jour : le jour même, puis les suivants', r.days.slice(2, 4).map(x => x.plan).join(), '3300,' + Math.round((36000 - 1200 - 1800 - 14000 - 900) / 9)); }
  /* reporté : ce que les jours passés ont laissé, rien d'autre. Un jour pris par un autre projet, un achat noté d'avance ou un budget épuisé n'y changent rien */
  { const cas = (two, xs, spend) => { const use = {}, out = []; [6, 7, 8, 9].forEach(j => { const s = E.blank(D(j - 1)); s.banks = [{ id: 'b', name: 'B', balance: 100000 }]; s.extras = xs;
      s.trips = (two ? [{ id: 'u', name: 'U', start: D(7), end: D(7), budget: 5000, use: {} }] : []).concat({ id: 't', name: 'N', start: D(6), end: D(9), budget: 40000, adv: { life: 'share', big: 'apart', real: 1 }, use: Object.assign({}, use) });
      const r = E.tripRun(s, s.trips[s.trips.length - 1], D(j)), x = r.days[j - 6]; if (!x.on) return; out.push(r.was); use[D(j)] = spend == null ? x.plan : spend; }); return out.join(); };
    eq('reporté : rien quand chaque jour dépense sa part', cas(false, []), '0,0,0,0'); eq('reporté : rien non plus avec un jour pris par un autre projet', cas(true, []), '0,0,0');
    eq('reporté : un achat noté d\'avance ne le cache pas', cas(false, [{ id: 'g', i: D(9), amount: -9000, label: 'c', trip: 't' }], 6000), cas(false, [], 6000)); eq('reporté : 60 € par jour sur 100', cas(false, [], 6000), '0,1333,4000,12000');
    eq('reporté : budget épuisé le premier jour', cas(false, [], 45000), '0,-10000,-10000,-10000'); }
  /* un hôtel plus gros que la part du jour sort des jours, dans la page et dans l'historique */
  start(LY); at(18, 12); S = E.tripPut(S, gift(18, 25000, { label: 'Hôtel' }), null); live(); eq('je pars : hôtel, le reste entre les jours', [R().left, R().mode.g].join(), '3750,apart'); upd(18, 28000); eq('je pars : hôtel, la vie du jour dans le prévu', [H.hChain()[1].daily, H.hChain()[1].ord].join(), '-3750,750');
  eq('je pars : l\'hôtel ne réécrit pas les jours d\'avant', E.tripPlans({ extras: [gift(20, 15000)] }, Object.assign({ id: 't' }, LY)).plan[D(18)], 10000);
  /* une marge gardée hors du partage */
  start(Object.assign({}, LY, { adv: { life: 'share', big: 'apart', real: 1, keep: 4000 } })); at(18, 9); eq('marge : hors du partage', [R().left, R().free, R().held].join(), '9000,4000,40000');
  /* comme d'habitude : le quotidien continue, rien n'est pris dans le budget */
  start({ home: 1, adv: { life: 'hab', big: 'apart' } }); five(); { const r = R(); eq('comme d\'habitude : seules les dépenses notées', [r.rest, r.lived, r.next, r.left].join(), '26000,0,0,'); eq('comme d\'habitude : quotidien habituel', [E.dailyOf(S, D(22)), H.hChain()[1].daily].join(), '1400,-1400'); eq('comme d\'habitude : pas de vraie dépense', S.trips[0].use, undefined); }

  /* ---------- le budget ne suffit pas ---------- */
  start({ budget: 25000, adv: Object.assign({}, FETE) }); { const a = rav(); at(18, 12); S = E.tripPut(S, gift(18), null); live(); const r = R(); eq('trop court : il manque 70 €', [r.free, E.tripShort(S, S.trips[0], t)].join(), '-7000,32000'); eq('trop court : le reste à vivre paie ce qui manque', a - rav(), 7000);
    S.trips[0].budget = 32000; eq('trop court : budget porté à 320 €, reste à vivre inchangé', a - rav(), 7000); eq('trop court : plus rien ne manque', E.tripShort(S, S.trips[0], t), null); }

  /* ---------- mettre de côté dès maintenant ---------- */
  start({ start: d('2027-01-10'), end: d('2027-01-12'), adv: { life: 'share', big: 'apart', real: 1 } }); { const a = rav(), T1 = S.trips[0]; eq('après la paie : pas encore retenu', [E.ops(S, S.anchor, d('2027-01-04'), false, t).some(o => o.kind === 'voyage'), E.iso(E.tripReserve(S, T1, t))].join(), 'false,2027-01-05');
    T1.adv.now = 1; eq('dès maintenant : retenu aujourd\'hui', [a - rav(), E.iso(E.tripReserve(S, T1, t))].join(), '40000,2026-12-17'); eq('dès maintenant : une seule fois', E.ops(S, S.anchor, d('2027-02-01'), false, t).filter(o => o.kind === 'voyage').length, 1); }

  /* ---------- réglages ---------- */
  eq('modèle deviné', [['Noël', ''], ['Truc', '🛠️'], ['Lisbonne', '✈️'], ['Repos', '🎸'], ['Déménagement', '']].map(x => E.tripTpl({ name: x[0], ico: x[1], home: x[1] === '🎸' ? 1 : undefined })).join(), 'fete,work,trip,home,work');
  eq('incompatibles : comme d\'habitude', JSON.stringify(E.tripNo({ life: 'hab', big: 'split', real: 1 })), JSON.stringify({ day: 'hab', split: 'hab', real: 'hab', carry: 'hab' })); eq('incompatibles : partagé, sans la vraie dépense', [E.tripNo({ life: 'share' }).carry, E.tripNo({ life: 'own' }).carry, E.tripNo({ life: 'own', real: 1 }).carry].join(), 'share,real,');
  eq('réglages enregistrés : seulement ceux du mode', JSON.stringify(E.tripSet({ life: 'hab', big: 'day', per: 900, we: 2000, keep: 500, real: 1, carry: 1, now: 1 })), JSON.stringify({ life: 'hab', big: 'apart', now: 1 }));
  eq('réglages enregistrés : un jour au montant habituel n\'est pas à part', JSON.stringify(E.tripSet({ life: 'own', big: 'day', per: 1500, we: 1500, days: { [D(24)]: 1500, [D(25)]: 0 } })), JSON.stringify({ life: 'own', big: 'day', per: 1500, days: { [D(25)]: 0 } }));
  { const x = E.tripTune({ id: 't', home: 1, start: 1, end: 2, budget: 5 }, FETE), y = E.tripTune(x, null, true), z = E.tripTune(x, { life: 'hab', big: 'split' }); eq('sur mesure : tr.home suit la vie de tous les jours', [x.home, y.home, z.home].join(), ',1,1'); eq('retour à un mode simple : réglages gardés, plus lus', [E.tripAdv(y), y.adv.per, E.tripStay(y)].join(), ',1500,true'); eq('sur mesure relu par un appareil d\'avant : je pars', !!x.home, false); }
  /* un seul jour : rien à répartir ni à reporter */
  eq('un jour : ni réparti ni reporté', [JSON.stringify(E.tripNo(FETE, 1)), JSON.stringify(E.tripSet(Object.assign({ carry: 1 }, FETE), 1))].join(), '{"split":"one","carry":"one"},{"life":"own","big":"apart","per":1500,"real":1}');
  { const one = { start: 9, end: 9, adv: { life: 'own', big: 'split', per: 1500 } }; eq('un jour : une dépense répartie est à part, même après un changement de dates', [E.tripBig(one, { amount: -5, i: 9 }), E.tripBig(Object.assign({}, one, { end: 10 }), { amount: -5, i: 9 }), E.tripTune(one, one.adv).adv.big].join(), 'apart,split,apart'); }
  /* la semaine et la page du projet : le même chiffre au centime, même quand une dépense tombe sur des heures partagées entre deux jours */
  for (const [h, ...L] of [[15, 1440, 931, 1091, 351], [17, 1662, 937, 1085, 357]]) { start(); L.forEach((v, k) => { const x = k === 3 ? 12 : h; at(19 + k, x); upd(19 + k, v, x); }); eq('semaine et projet au centime, saisies à ' + h + ' h', H.pocket(E.weekMon(t)).now, R().left); }
  /* journal limité à 200 saisies : la vraie dépense des jours plus anciens reste */
  { const st = { log: Array.from({ length: 200 }, (_, k) => ({ i: 100 + k, after: 1 })), trips: [{ id: 't', use: { 98: 500, 100: 900, 101: 700 } }, { id: 'u', use: { 98: 1 } }] }; E.tripUsed(st, { t: { 100: 200, 101: 650 } }); eq('vieux jours gardés, les autres relus', JSON.stringify(st.trips[0].use), JSON.stringify({ 98: 500, 100: 900, 101: 650 })); eq('projet où le quotidien continue : rien', st.trips[1].use, undefined); }
  { const st = { log: [{ i: 100, after: 1 }], trips: [{ id: 't', use: { 100: 900 } }] }; E.tripUsed(st, { t: { 100: 200 } }); eq('premier jour du journal : relu, pas gardé', st.trips[0].use[100], 200); }
  /* une rentrée probable cache la dépense du jour : elle vaut le prévu */
  start(); upd(18, -5000); eq('rentrée probable : la vie du jour au prévu', R().lived, 1500);
  /* une dépense exceptionnelle déclarée à la saisie n'est pas la vie du projet */
  start(); upd(18, 9200); S.log[1].exc = 7700; live(); eq('exceptionnelle déclarée : hors du projet', R().lived, 1500);
  /* deux projets en même temps : la vie va au premier, jamais aux deux */
  start(); S.trips.push({ id: 'u', name: 'Week-end', start: D(19), end: D(21), budget: 20000 }); live(); { const a = E.summary(S, D(18)).rav; S.trips.pop(); live(); eq('deux projets : chacun sa réserve', E.summary(S, D(18)).rav - a, 20000); S.trips.push({ id: 'u', name: 'Week-end', start: D(19), end: D(21), budget: 20000 }); five(); const u = E.tripRun(S, S.trips[1], t); eq('deux projets : la vie une seule fois', [R().lived, u.lived, u.next, u.free].join(), '6100,0,0,20000'); }
  /* ses jours n'entrent pas dans le quotidien habituel : 10 € par jour, sauf quatre jours à 60 € pris sur le budget de Lyon */
  { const days = tr => { start(tr); for (let n = 18; n <= 31; n++) upd(n, n >= 24 && n <= 27 ? 6000 : 1000); const e = H.dailyEstimate(), q = H.dailyStats(), p = H.realPace(), w = H.hWeekType(H.hChain()); return [e.v, e.days, q.n, Math.round(q.med), p.v, p.proj - p.rav, Math.round(w[3])].join(); }, LT = Object.assign({}, LY, { start: D(24), end: D(27) });
    eq('quotidien habituel : sans les jours du voyage', days(LT), '1000,10,9,1000,1000,1600,1000'); eq('quotidien habituel : chez soi, tous les jours comptent', days(Object.assign({}, LT, { home: 1 })), '2450,14,13,1000,2429,-4116,3500'); }
  /* bords compris : 14 € par jour, 70 € les quatre jours de Lyon, dépensés d'heure en heure. Quel que soit le rythme des mises à jour, l'app doit retrouver
     14 €, ou ne rien dire ; jamais un peu du voyage. [ajusté, rythme, médiane, bilan du cycle : dépensé, prévu, jours de projet], puis la semaine type */
  { const real = n => n >= 24 && n <= 27 ? 500 : 100, go = (k, h, tr) => { start(Object.assign({}, LY, { start: D(24), end: D(27) }, tr)); let sum = 0; for (let n = 18; n <= 31; n++) for (let x = 8; x < 22; x++) { sum += real(n); if (x + 1 === h && ((n - 17) % k === 0 || n === 31)) { upd(n, sum, h); sum = 0; } }
      const e = H.dailyEstimate(), p = H.realPace(), q = H.dailyStats(), c = H.hCycleStats(D(18), D(31)); return [[e && e.v, p && p.v, q && Math.round(q.med), c.spend, c.plan, c.trips].join(), H.hWeekType(H.hChain()).every(v => v == null || Math.round(v) === 1400), H.ownDays(D(18), 14).filter(x => x.i < D(24) || x.i > D(27)).every(x => Math.abs(x.spent - x.cov * 100) < 1)].join(); };
    [[1, 22], [1, 13], [1, 9], [2, 19]].forEach(([k, h]) => eq(`quotidien habituel : une mise à jour tous les ${k} j à ${h} h, sans rien du voyage`, go(k, h), '1400,1400,1400,1400,1400,4,true,true'));
    eq('quotidien habituel : trop peu de jours hors du voyage, pas d\'estimation', go(5, 19).split(',')[0], ''); }
  /* accueil, « vous dépensez en vrai » : 14 € par jour, et des projets. Que leurs dépenses soient notées le jour même, le lendemain, dix jours après, avant le
     départ, après le retour, ou débitées plus tard, le rythme reste 14 € ; compter les projets (paceTrips) est à part, et vaut ce qu'ils ont coûté. Seule une
     dépense de projet jamais notée, chez soi, ne se distingue pas du quotidien. [rythme, avec les projets, leur coût] */
  { const V = 1400, VOY = Object.assign({}, LY, { start: D(24), end: D(27) }), CH = { name: 'Cadeaux', home: 1, start: D(20), end: D(27), budget: 40000 }, jours = f => { for (let n = 18; n <= 31; n++) f(n); };
    const note = (n, a, o) => { const x = gift(n, a, o), f = x.i <= S.anchor ? E.tripFind(S, H.hChain(), x) : null; S = E.tripPut(S, x, f ? f.k : null, f && f.u); live(); }, vie = n => n >= 24 && n <= 27 ? 7000 : V, lit = () => { const p = H.realPace(), x = H.paceTrips(p); return [p.v, x && x.v, x && x.a].join(); };
    [['chez soi, deux cadeaux notés le jour même', CH, () => jours(n => { const g = n === 21 || n === 24; if (g) { at(n, 18); note(n, 9000, { id: 'g' + n, label: 'Cadeau ' + n }); } upd(n, V + (g ? 9000 : 0)); }), '1400,2686,18000'],
      ['chez soi, noté le lendemain', CH, () => jours(n => { upd(n, V + (n === 21 ? 9000 : 0)); if (n === 22) { at(22, 23); note(21, 9000); } }), '1400,2043,9000'],
      ['chez soi, noté dix jours après', CH, () => { jours(n => upd(n, V + (n === 21 ? 9000 : 0))); at(31, 23); note(21, 9000); }, '1400,2043,9000'],
      ['chez soi, débité deux jours après', CH, () => jours(n => { if (n === 21) { at(21, 18); note(21, 9000); } upd(n, V + (n === 23 ? 9000 : 0)); }), '1400,2043,9000'],
      ['chez soi, jamais noté', CH, () => jours(n => upd(n, V + (n === 21 ? 9000 : 0))), '2043,,'],
      ['voyage à 70 € par jour', VOY, () => jours(n => upd(n, vie(n))), '1400,3000,28000'],
      ['voyage, billets payés et notés avant', VOY, () => { at(19, 18); note(19, 12000, { label: 'Billets' }); jours(n => upd(n, vie(n) + (n === 19 ? 12000 : 0))); }, '1400,3857,40000'],
      ['voyage, billets notés à la fin', VOY, () => { jours(n => upd(n, vie(n) + (n === 19 ? 12000 : 0))); at(31, 23); note(19, 12000, { label: 'Billets' }); }, '1400,3857,40000'],
      ['voyage, taxi payé après le retour', VOY, () => jours(n => { if (n === 29) { at(29, 18); note(29, 8000, { label: 'Taxi' }); } upd(n, vie(n) + (n === 29 ? 8000 : 0)); }), '1400,3571,36000'],
      ['sur mesure, cadeau noté', Object.assign({}, VOY, { adv: Object.assign({}, FETE) }), () => jours(n => { const g = n === 25; if (g) { at(25, 18); note(25, 14000); } upd(n, n >= 24 && n <= 27 ? 3000 + (g ? 14000 : 0) : V); }), '1400,2857,26000']
    ].forEach(([nom, tr, f, w]) => { start(tr); f(); eq('dépense par jour, ' + nom, lit(), w); if (nom === 'voyage, billets notés à la fin' || nom === 'sur mesure, cadeau noté') { const C = E.tripRecap(S, S.trips[0], D(31)); eq('avec les projets : le coût dit par le récap, ' + nom, C.total, Number(w.split(',')[2])); } });
    start(VOY); eq('avec les projets : rien tant qu\'aucun n\'a coûté', H.paceTrips(H.realPace()), null); }
  /* tout est dépensé comme prévu, d'heure en heure : aucun écart nulle part (mises à jour, semaines, projet), où que tombent les mises à jour. Chaque
     heure pèse ce que pèse son jour (hWSplit) ; au retour, il reste ce que le quotidien laisse, pas un dépassement venu du voyage. Le disponible se lit
     dès le 21 : la semaine d'avant crédite aussi le jour de la première saisie, dont la dépense n'est pas connue */
  { const DEP = [['je pars', {}], ['sur mesure, sa vie à elle', { adv: { life: 'own', per: 7000, big: 'day', real: 1 } }], ['sur mesure, partagé', { adv: { life: 'share', big: 'day', real: 1 } }]];
    DEP.forEach(([nom, x]) => [[1, 22], [1, 13], [2, 19], [3, 19], [4, 9]].forEach(([k, h]) => { start(Object.assign({}, LY, { start: D(22), end: D(24), budget: 21000 }, x)); let sum = 0, n = 17; const bad = [];
      for (n = 18; n <= 31; n++) for (let y = 8; y < 22; y++) { sum += n >= 22 && n <= 24 ? 500 : 100; if (y + 1 === h && (n - 17) % k === 0) { upd(n, sum, h); sum = 0; const m = E.weekMon(t), w = H.weekStat(m), due = n >= 22 && n <= 24 ? 7000 : 1400, left = H.pocket(m).now, max = due * (22 - h) / 14; if (Math.abs(w.ord) > 3 || (n > 20 && Math.abs(left - max) > 3)) bad.push(n + ' : écart ' + w.ord + ', reste ' + left + ' au lieu de ' + max); } }
      H.hChain().filter(c => c.tot != null && Math.abs(c.ord) > 3).forEach(c => bad.push('écart ' + c.ord)); const u = Object.values(S.trips[0].use || {}).reduce((a, b) => a + b, 0); if (Math.abs(u - 21000) > 3) bad.push('projet ' + u);
      eq(`tout comme prévu, ${nom}, tous les ${k} j à ${h} h : aucun écart nulle part`, bad.join(' ; '), ''); })); }
  /* un gros achat noté réduit la part des jours suivants, pas ce que la vie y coûte : de la veille 20 h à 14 h, 40 € se partagent en 2 h et 6 h */
  { start({ adv: { life: 'own', per: 3000, big: 'day', real: 1, carry: 1 } }); at(18, 12); S = E.tripPut(S, gift(18, 9000), null); live(); upd(18, 9000, 20); upd(19, 0, 20); upd(20, 0, 20); upd(21, 4000, 14);
    eq('projet dépassé : la dépense du matin ne glisse pas vers la veille', [S.trips[0].use[D(20)], S.trips[0].use[D(21)]].join(), '1000,3000'); }
  /* noté ce jour-là : un repas prend sur la vie du jour, un gros cadeau non */
  { const jour = a => { start({ adv: { life: 'own', per: 3000, big: 'day', real: 1 } }); upd(18, 0, 20); upd(19, 0, 20); at(20, 12); S = E.tripPut(S, gift(20, a), null); live(); upd(20, a + 4000, 14); return [S.trips[0].use[D(19)], S.trips[0].use[D(20)]].join(); };
    eq('noté ce jour-là : un cadeau de 90 € ne remplace pas la vie du jour', jour(9000), '1000,3000'); eq('noté ce jour-là : un repas de 20 € sur 30 €', jour(2000), '2000,2000'); }
  /* noter plus tard un achat d'un jour suivant ne change rien aux jours déjà passés */
  { start(Object.assign({}, LY, { start: D(22), end: D(26), budget: 35000 })); for (let n = 18; n <= 23; n++) upd(n, n < 22 ? 1400 : 5000, 13); const v = () => H.weekDays(D(18), 5).map(x => Math.round(x.spent)).join(), a = v(); at(25, 18); S = E.tripPut(S, gift(25, 12000), null); live(); eq('achat noté plus tard : les jours passés ne bougent pas', v(), a); }
  { start(Object.assign({}, LY, { start: D(24), end: D(27) })); for (let n = 18; n <= 23; n++) upd(n, 1000); eq('à ce rythme : l\'économie des jours habituels seulement', [E.summary(S, t).days, E.summary(S, t).tripD, H.realPace().d].join(), '12,4,3200'); }
  process.env.TZ = TZ === undefined ? '' : TZ; if (TZ === undefined) delete process.env.TZ;
};
