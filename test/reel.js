/* Tests de la dépense courante depuis la paie (hReal, calc/history.js) : page Dépenses du quotidien et export pour analyse. Chaque chiffre attendu se refait à
   la main : (opérations passées − variation du solde) ÷ jours. Données inventées. */
/* cas : paie le 22, huit jours, un projet du 24 au 26, un achat de ce projet noté, un achat noté, un remboursement noté, deux petites rentrées non notées
   (4,10 € et 2,70 €) ; o : etale (des courses de 42 € payées le 27, sur 7 jours), exc (20 € notés exceptionnels le 28), gros (312 € reçus sans être notés
   le 27), midi (la dernière mise à jour à 15 h), dec (tout décalé de tant de jours vers le passé). Lu aussi par test/browser.py et test/golden.py */
const outils = E => {
  const d = x => E.toDay(x), ts = (i, h) => new Date(E.iso(i) + 'T' + String(h).padStart(2, '0') + ':00:00').getTime(); let dec = 0; const D = n => d('2026-12-29') - 29 + n - dec;
  const cas = (o, H) => { o = o || {}; dec = o.dec || 0; const P = E.parts(D(22)), paie = k => { const m = P.y * 12 + P.m + k; return { i: E.monthDay(Math.floor(m / 12), m % 12, P.d), amount: 190000 }; }; let s = E.blank(D(21)); s.settings.workdays = false; s.settings.hAct = [8, 22]; s.settings.etale = !!o.etale; s.banks = [{ id: 'b1', name: 'Banque', balance: 40000 }]; s.anchor = D(21); s.daily = { on: true, amount: o.dly || 1500, auto: false };
    s.pay = { day: P.d, salary: 190000, list: [-1, 0, 1].map(paie), status: '' };
    s.monthly = [{ id: 'lo', day: E.parts(D(23)).d, amount: -64000, label: 'Loyer', on: true, from: 0 }]; s.trips = o.nu ? [] : [{ id: 'fe', name: 'Fêtes', ico: '🎁', start: D(24), end: D(26), budget: 18000 }];
    s.extras = [{ id: 'ca', i: D(25), amount: -7000, label: 'Cadeaux', dest: '', trip: o.nu ? undefined : 'fe' }, { id: 'pn', i: D(27), amount: -2600, label: 'Pneu', dest: '' }, { id: 'rb', i: D(28), amount: 900, label: 'Remboursement', dest: '' }];
    s.log = [{ i: D(21), at: ts(D(21), 22), after: 40000, banks: [{ name: 'Banque', before: 40000, after: 40000 }], done: [], pass: [] }];
    [[22, 22, 1140], [23, 22, 1400], [24, 22, 1960], [25, 22, 520], [26, 22, 340], [27, 22, 2130 + (o.etale ? 4200 : 0) - (o.gros ? 31200 : 0)], [28, 12, -410], [28, 22, 1620 + (o.exc ? 2000 : 0)], [29, 13, -270], [29, o.midi ? 15 : 22, 1210]].forEach(([n, h, out]) => {
      const op = E.ops(s, s.anchor, D(n)).filter(x => x.kind !== 'voyage').reduce((t, x) => t + x.amount, 0); s = E.update(s, D(n), { b1: s.banks[0].balance + op - out }, [], [], null, ts(D(n), h));
      if (o.etale && n === 27) s.spr = [{ id: 'z', i: D(27), a: 4200, n: 7, at: ts(D(27), 22), l: 'Courses' }]; if (o.exc && n === 28 && h === 22) s.log[s.log.length - 1].exc = 2000; if (H) H(s, D(n), h);
    }); return s; };
  return { d, D, ts, cas };
};
module.exports = function (E, eq) {
  const TZ = process.env.TZ; process.env.TZ = 'Europe/Paris'; const { D, ts, cas } = outils(E);
  let S = null, t = 0, now = 0; const H = require('../src/calc/history.js')(E, () => S, () => t, { now: () => now });
  const see = (s, i, h) => { S = s; t = i; now = ts(i, h); H.clear(); E.tripUsed(S, H.tripUse()); H.clear(); return H.hReal(E.lastPay(S, t)); }, say = x => x && [x.sum, x.d, x.v, x.up, x.raw].join();
  /* 96,40 € en 8 jours = 12,05 € ; sans déduire les 6,80 € de rentrées, 103,20 € = 12,90 €. Hors projet : 68,20 € en 5 jours = 13,64 €, et 15,00 € */
  const R = see(cas(), D(29), 22);
  eq('réel : (opérations − variation) ÷ jours', say(R.all), '9640,8,1205,680,1290'); eq('réel : hors projets, bords compris', say(R.own), '6820,5,1364,680,1500'); eq('réel : trop court pour s\'y fier', [R.all.ok, R.own.ok].join(), 'false,false');
  { const L = H.hChain().filter(c => c.prev), v = L.reduce((a, c) => a + c.ops - c.real, 0); eq('réel : la même somme refaite sur l\'historique', v, R.all.sum); eq('réel : le même total que les soldes et les opérations', E.ops(S, D(21), D(29)).filter(x => x.kind !== 'voyage').reduce((a, x) => a + x.amount, 0) - (S.banks[0].balance - 40000), 9640); }
  eq('réel : part de la dernière mise à jour avant la paie', [E.iso(R.from.i), E.iso(R.to.i), R.L.length].join(), '2026-12-21,2026-12-29,10');
  /* le montant prévu n'y entre pas, et n'en sort pas changé */
  { const a = cas({ dly: 900 }); eq('réel : ne dépend pas du montant prévu', say(see(a, D(29), 22).all), say(R.all)); eq('réel : ne change pas le montant prévu', a.daily.amount, 900); }
  /* sans projet : un seul chiffre */
  { const z = see(cas({ nu: 1 }), D(29), 22); eq('réel : sans projet, rien à exclure', [say(z.all), z.own, z.trip].join('|'), '9640,8,1205,680,1290||false'); }
  /* des courses de 42 € payées le 27 et étalées sur 7 jours : 3 jours sur 7 comptés, soit 18 € de plus, pas 42 */
  { const z = see(cas({ etale: 1 }), D(29), 22); eq('réel : une dépense étalée ne pèse que ses jours', say(z.all), [9640 + 1800, 8, 1430, 680, Math.round(12120 / 8)].join()); }
  { const z = see(cas({ exc: 1 }), D(29), 22); eq('réel : une dépense exceptionnelle est à part', say(z.all), say(R.all)); }
  /* 312 € reçus sans être notés : la mise à jour est mise à part avec sa journée, le reste ne bouge pas */
  { const z = see(cas({ gros: 1 }), D(29), 22); eq('réel : une grosse rentrée non notée n\'efface pas les dépenses', [say(z.all), z.big.length].join('|'), [9640 - 2130, 7, Math.round(7510 / 7), 680, Math.round(8190 / 7)].join() + '|1'); }
  { const z = see(cas({ midi: 1 }), D(29), 15); eq('réel : une mise à jour à 15 h ne fait pas un jour entier', say(z.all), [9640, 7.5, Math.round(9640 / 7.5), 680, Math.round(10320 / 7.5)].join()); }
  /* début de cycle : rien avant une journée couverte ; toute la période en projet : rien hors projets */
  { const s = cas(); s.log = s.log.slice(0, 1); eq('réel : pas de mise à jour depuis la paie', see(s, D(22), 9), null); }
  { const s = cas(); s.log = s.log.slice(0, 2); s.log[1].at = ts(D(22), 12); eq('réel : moins d\'une journée', see(s, D(22), 12), null); }
  { const s = cas(); s.trips[0].start = D(21); s.trips[0].end = D(30); const z = see(s, D(29), 22); eq('réel : tout en projet', [say(z.all), z.own, z.trip].join('|'), '9640,8,1205,680,1290||true'); }
  { const s = cas(); const L = [...Array(16)].map((_, k) => ({ i: D(14) + k, at: ts(D(14) + k, 22), after: 400000 - k * 1000, banks: [], done: [], pass: [] })); s.log = L; s.trips = []; s.pay.list = [{ i: D(15), amount: 0 }]; s.pay.day = 15; s.pay.salary = 0; const z = see(s, D(29), 22); eq('réel : fiable à partir de 14 jours', [z.all.d, z.all.v, z.all.ok].join(), '15,1000,true'); }
  /* l'accueil et l'estimation lisent les mêmes 21 jours, et disent combien ils en comptent */
  { const L = [...Array(40)].map((_, k) => ({ i: D(29) - 39 + k, at: ts(D(29) - 39 + k, 22), after: 400000 - k * 1000 + Math.max(0, 18 - k) * 5000, banks: [], done: [], pass: [] })), s = cas({ nu: 1 }); s.log = L; s.extras = []; s.pay.list = []; s.pay.salary = 0; see(s, D(29), 22);
    const p = H.realPace(), e = H.dailyEstimate(); eq('accueil : 21 jours, les plus anciens oubliés', [p.v, p.n, e.v, e.days].join(), '1000,21,1000,21');
    /* la période choisie (settings.paceD) ; l'estimation du montant prévu et « Mettre de côté » (realPace(21)) n'en dépendent pas ; une valeur inconnue : 21 */
    const par = k => { s.settings.paceD = k; H.clear(); const r = H.realPace(); return [r.v, r.n, r.win].join(); };
    eq('période : 7, 14, 30 jours', [7, 14, 30].map(par).join(' '), '1000,7,7 1000,14,14 2500,30,30'); eq('période : l\'estimation reste sur 21 jours', [H.dailyEstimate().v, H.realPace(21).v].join(), '1000,1000');
    eq('période : depuis la paie', par('pay'), [1000, D(29) - E.lastPay(s, D(29)) + 1, 'pay'].join()); eq('période : valeur inconnue', [par(3), par('21'), par('x')].join(' '), '1000,21,21 1000,21,21 1000,21,21'); delete s.settings.paceD;
    s.trips = [{ id: 'fe', name: 'Fêtes', start: D(24), end: D(26), budget: 18000 }]; see(s, D(29), 22); const q = H.realPace(); eq('accueil : hors projets, les jours vraiment comptés', [q.v, q.n].join(), '1000,18'); eq('accueil : avec les projets, tous les jours', H.paceTrips(q).n, 21); }
  if (TZ === undefined) delete process.env.TZ; else process.env.TZ = TZ;
};
module.exports.outils = outils;
