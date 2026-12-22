/* Tests de src/calc/flux.js : le cash flow. Tout tombe juste au centime, chaque opération est comptée une fois, dans sa famille. */
module.exports = function (E, eq) {
  const d = x => E.toDay(x), S = E.blank(d('2026-12-10')), t = d('2026-12-10');
  S.settings.workdays = false; S.anchor = t; S.banks = [{ id: 'b1', name: 'LCL', balance: 100000 }];
  S.pay = { day: 27, salary: 200000, list: [{ i: d('2026-11-27'), amount: 200000 }], status: '' };
  S.daily = { on: true, amount: 1500 };
  S.monthly = [
    { id: 'lo', day: 5, amount: -60000, label: 'Loyer', on: true, from: 0 },
    { id: 'sp', day: 16, amount: -1099, label: 'Spotify', on: true, from: 0 },
    { id: 'ep', day: 1, amount: -10000, label: 'Livret A', on: true, dest: 'l1', from: 0 },
    { id: 'ca', day: 5, amount: 23500, label: 'CAF', on: true, from: 0 },
    { id: 'as', day: 15, amount: -9000, label: 'Assurance', on: true, every: 3, mk: E.mkey(d('2026-12-15')), from: 0 }];
  S.extras = [{ id: 'x1', i: d('2026-12-12'), amount: -25000, label: 'Cadeaux' }, { id: 'x2', i: d('2026-12-20'), amount: 4000, label: 'Remboursement' }];
  S.trips = [{ id: 'tr', name: 'Lyon', start: d('2026-12-18'), end: d('2026-12-19'), budget: 12000 }];
  const F = E.flux(S, t, 'cycle'), g = (side, k) => (F[side].find(x => x.k === k) || { a: 0 }).a;
  eq('flux : cycle de la dernière paie à la veille de la suivante', E.iso(F.from) + ' ' + E.iso(F.to), '2026-11-27 2026-12-26');
  eq('flux : rentrées et sorties tombent juste', F.src.reduce((s, x) => s + x.a, 0) + '=' + F.use.reduce((s, x) => s + x.a, 0), F.tin + '=' + F.tout);
  eq('flux : paie, CAF, rentrée exceptionnelle', [g('src', 'paie'), g('src', 'reg'), g('src', 'excIn')].join(), '200000,23500,4000');
  eq('flux : loyer et assurance en échéances, Spotify en abonnement', [g('use', 'fixe'), g('use', 'abo')].join(), '69000,1099');
  eq('flux : versement vers un livret en épargne', g('use', 'sav'), 10000);
  eq('flux : voyage et dépense exceptionnelle', [g('use', 'trip'), g('use', 'exc')].join(), '12000,25000');
  eq('flux : le quotidien, suspendu pendant le voyage', g('use', 'vie'), 1500 * (30 - 2));
  const out = 69000 + 1099 + 10000 + 12000 + 25000 + 1500 * 28, inn = 200000 + 23500 + 4000;
  eq('flux : le reste', g('use', 'rest'), inn - out);
  eq('flux : chaque opération une fois', E.ops(S, F.from - 1, F.to, true).reduce((s, o) => s + o.amount, 0), inn - (out - 1500 * 28));
  eq('flux : abonnements fondus dans les échéances si l\'analyse est coupée', (E.flux(S, t, 'cycle', { abos: false }).use.find(x => x.k === 'fixe') || {}).a, 70099);
  /* une échéance annulée ne compte pas ; une échéance passée en avance (faite) compte */
  const S2 = E.copy(S); S2.over['lo@' + E.mkey(d('2026-12-05'))] = { cancel: true }; eq('flux : échéance annulée écartée', (E.flux(S2, t, 'cycle').use.find(x => x.k === 'fixe') || {}).a, 9000);
  const S3 = E.copy(S); S3.over['lo@' + E.mkey(d('2026-12-05'))] = { cancel: true, done: true }; eq('flux : échéance faite en avance gardée', (E.flux(S3, t, 'cycle').use.find(x => x.k === 'fixe') || {}).a, 69000);
  /* sorties plus fortes que les rentrées : la différence est prise sur le solde, côté rentrées */
  const S4 = E.copy(S); S4.extras.push({ id: 'x3', i: d('2026-12-22'), amount: -300000, label: 'Voiture' }); const F4 = E.flux(S4, t, 'cycle');
  eq('flux : pris sur le solde', [(F4.src.find(x => x.k === 'short') || {}).a, F4.use.some(x => x.k === 'rest')].join(), [300000 - (inn - out), false].join());
  /* l'année et le mois moyen */
  const Y = E.flux(S, t, 'year'), M = E.flux(S, t, 'month'), gy = (k) => (Y.use.find(x => x.k === k) || { a: 0 }).a;
  eq('flux : un an, 365 jours à venir', Y.days, 365);
  eq('flux : un an de loyer, quatre assurances', gy('fixe'), 12 * 60000 + 4 * 9000);
  eq('flux : mois moyen = année / 12', (M.use.find(x => x.k === 'fixe') || {}).a, Math.round((12 * 60000 + 4 * 9000) / 12));
  eq('flux : mois moyen, tombe juste', M.src.reduce((s, x) => s + x.a, 0) + '=' + M.use.reduce((s, x) => s + x.a, 0), M.tin + '=' + M.tout);
  /* détail : regroupé par échéance */
  eq('flux : détail par échéance', Y.use.find(x => x.k === 'fixe').items.map(x => x.label + '×' + x.n).join(), 'Loyer×12,Assurance×4');
  /* la paie qui ouvre le cycle, supposée et déjà passée (hors liste) : comptée une fois, au montant de la suivante */
  const S6 = E.copy(S); S6.pay.list = []; S6.anchor = d('2026-12-08'); const F6 = E.flux(S6, t, 'cycle');
  eq('flux : paie supposée passée comptée', E.iso(F6.from) + ' ' + (F6.src.find(x => x.k === 'paie') || {}).a, '2026-11-27 200000');
  eq('flux : paie de la liste pas comptée deux fois', g('src', 'paie'), 200000);
  /* sans quotidien, sans paie connue avant : un mois avant la prochaine */
  const S5 = E.copy(S); S5.daily.on = false; S5.pay.list = []; const F5 = E.flux(S5, t, 'cycle');
  eq('flux : sans quotidien', F5.use.some(x => x.k === 'vie'), false);
  eq('flux : cycle d\'au plus deux mois', F5.to - F5.from < 62, true);
  /* le mois type : un mois ordinaire, échéances une à une, ramenées au mois ; le budget de chaque jour actuel ; le reste est libre */
  const Ty = E.flux(S, t, 'type'), gt = (side, k) => (Ty[side].find(x => x.k === k) || { a: 0 }).a, vie = Math.round(1500 * 365 / 12);
  eq('flux type : rentrées, paie habituelle puis CAF', Ty.src.map(x => x.k + ' ' + x.a).join(), 'paie 200000,r:ca 23500');
  eq('flux type : sorties dans l\'ordre, une échéance par ruban', Ty.use.map(x => x.k).join(), 'r:lo,r:as,abo,vie,r:ep,free');
  eq('flux type : familles et libellés', Ty.use.filter(x => x.f).map(x => x.f + ':' + x.l).join(), 'fixe:Loyer,fixe:Assurance,sav:Livret A');
  eq('flux type : trimestrielle ramenée au mois', [gt('use', 'r:as'), Ty.use.find(x => x.k === 'r:as').items[0].full].join(), '3000,9000');
  eq('flux type : abonnements ensemble', gt('use', 'abo') + ' ' + Ty.use.find(x => x.k === 'abo').items.map(x => x.label).join(), '1099 Spotify');
  eq('flux type : le quotidien, 365 / 12 jours au montant actuel', gt('use', 'vie'), vie);
  eq('flux type : ni voyage, ni exceptionnel, ni semaine fixée', Ty.use.some(x => x.k === 'trip' || x.k === 'exc'), false);
  eq('flux type : le libre', gt('use', 'free'), 223500 - (60000 + 3000 + 1099 + vie + 10000));
  eq('flux type : tombe juste', Ty.src.reduce((s, x) => s + x.a, 0) + '=' + Ty.use.reduce((s, x) => s + x.a, 0), Ty.tin + '=' + Ty.tout);
  eq('flux type : abonnements une à une si l\'analyse est coupée', E.flux(S, t, 'type', { abos: false }).use.filter(x => x.f === 'fixe').map(x => x.l).join(), 'Loyer,Assurance,Spotify');
  const S7 = E.copy(S); E.ruleStop(S7.monthly[0], t - 1); E.amtSet(S7.monthly[4], d('2027-03-15'), -12000); S7.weekDly = { [E.weekMon(t)]: { m: 'perso', a: 9000 } };
  const T7 = E.flux(S7, t, 'type');
  eq('flux type : échéance arrêtée écartée', T7.use.some(x => x.k === 'r:lo'), false);
  eq('flux type : montant de la prochaine échéance', (T7.use.find(x => x.k === 'r:as') || {}).a, 3000);
  eq('flux type : semaine fixée ignorée', (T7.use.find(x => x.k === 'vie') || {}).a, vie);
  const S8 = E.copy(S); S8.daily.amount = 9000; const T8 = E.flux(S8, t, 'type');
  /* épargne (livret) et investissement (Bourse) séparés ; les virements déjà faits comptent */
  const S9 = E.copy(S); S9.monthly.push({ id: 'pe', day: 8, amount: -5000, label: 'PEA', on: true, from: 0, dest: 'i:a1' });
  S9.moves = [{ id: 'v1', from: 'cc:b1', to: 's:l1', amount: 3000, i: d('2026-12-02'), lab: 'Mis de côté', t: 1 }, { id: 'v2', from: 'cc:b1', to: 'i:a1', amount: 2000, i: d('2026-12-03'), t: 1 }, { id: 'v3', from: 's:l1', to: 'cc:b1', amount: 1000, i: d('2026-12-04'), t: 1 }];
  const F9 = E.flux(S9, t, 'cycle'), g9 = (side, k) => (F9[side].find(x => x.k === k) || { a: 0 }).a;
  eq('flux : investissement à part, virements faits compris', [g9('use', 'sav'), g9('use', 'inv'), g9('src', 'savIn')].join(), [10000 + 3000, 5000 + 2000, 1000].join());
  eq('flux : investissement, tombe juste', F9.tin, F9.tout);
  eq('flux type : versement vers la Bourse en investissement, après l\'épargne', E.flux(S9, t, 'type').use.filter(x => x.f === 'sav' || x.f === 'inv').map(x => x.f + ':' + x.l).join(), 'sav:Livret A,inv:PEA');
  eq('flux type : plus de sorties que de paie, rien de libre', [(T8.src.find(x => x.k === 'short') || {}).a, T8.use.some(x => x.k === 'free')].join(), [60000 + 3000 + 1099 + Math.round(9000 * 365 / 12) + 10000 - 223500, false].join());
  /* un cycle terminé, au réel : les soldes saisis font foi, le quotidien est ce que les opérations n'expliquent pas */
  const S10 = E.copy(S), a0 = d('2026-11-27'), z0 = d('2026-12-26'), lg = (i, after) => ({ i, at: 0, est: after, after, banks: [], done: [], late: [], early: [] });
  S10.moves = [{ id: 'v1', from: 'cc:b1', to: 's:l1', amount: 3000, i: d('2026-12-02'), t: 1 }]; S10.log = [lg(d('2026-11-26'), 50000), lg(d('2026-12-05'), 180000), lg(d('2026-12-26'), 70000)];
  const F10 = E.fluxPast(S10, a0, z0), g10 = (side, k) => (F10[side].find(x => x.k === k) || { a: 0 }).a, B10 = E.cycleBook(S10, a0, z0), sm = L => L.reduce((x, g) => x + g.a, 0);
  eq('flux passé : rentrées = sorties', sm(F10.src) + '=' + sm(F10.use), F10.tin + '=' + F10.tout);
  eq('flux passé : le reste est ce que le solde a gagné', g10('use', 'rest'), 20000);
  eq('flux passé : la paie comptée une fois', g10('src', 'paie'), B10.pay);
  eq('flux passé : gardé = reste + épargne et Bourse, comme le bilan du cycle', g10('use', 'rest') + g10('use', 'sav') + g10('use', 'inv') - g10('src', 'savIn') - g10('src', 'short'), B10.kept);
  eq('flux passé : période et dernière saisie', [F10.mode, E.iso(F10.from), E.iso(F10.to), F10.days, E.iso(F10.last)].join(), 'past,2026-11-27,2026-12-26,30,2026-12-26');
  const S11 = E.copy(S10); S11.log[2].after = 20000; const F11 = E.fluxPast(S11, a0, z0);
  eq('flux passé : solde en baisse, pris sur le solde', (F11.src.find(x => x.k === 'short') || {}).a + ' ' + F11.use.some(x => x.k === 'rest'), '30000 false');
  eq('flux passé : 500 € de moins au bout, 500 € de quotidien en plus', F11.use.find(x => x.k === 'vie').a - g10('use', 'vie'), 50000);
  const S13 = E.copy(S10); S13.log[0].i = d('2026-11-24'); S13.extras = (S13.extras || []).concat({ id: 'rb', i: d('2026-11-25'), amount: 12000, label: 'Vente' }); S13.recv = [{ id: 'q', name: 'Caution', mode: 'sure', a: 5000, got: { t: 0, a: 5000, i: d('2026-12-10') } }, { id: 'q2', name: 'Prime', mode: 'sure', a: 7000, got: null }]; const F13 = E.fluxPast(S13, a0, z0);
  eq('flux passé : une rentrée entre la saisie d\'avant et la paie est comptée', F13.src.some(x => x.k === 'excIn' && x.items.some(y => y.label === 'Vente' && y.a === 12000)), true);
  eq('flux passé : une somme reçue compte, une somme attendue non', F13.src.find(x => x.k === 'excIn').items.filter(y => /Caution|Prime/.test(y.label)).map(y => y.label + ' ' + y.a).join(), 'Caution 5000');
  eq('flux passé : jours mesurés, d\'une saisie à l\'autre', F13.days, 32);
  const S12 = E.copy(S10); S12.log[2].after = 900000; const F12 = E.fluxPast(S12, a0, z0);
  eq('flux passé : hausse inexpliquée, une rentrée et jamais une dépense négative', [F12.use.some(x => x.k === 'vie'), F12.src.find(x => x.k === 'excIn').items.some(x => x.id === 'plus'), F12.tin === F12.tout].join(), 'false,true,true');
  S12.log = S12.log.slice(1); eq('flux passé : sans saisie avant la paie, rien', E.fluxPast(S12, a0, z0), null);
};
