/* Une année fictive entière, pour les tests et les captures de « Votre année » (test/annee-vie.js, test/golden.py, docs) : douze mois simulés comme
   dans src/calc/demo.js (de vrais soldes bougés par les opérations du moteur et les achats du jour, relevés par E.update), avec des paies qui
   changent, un abonnement arrêté, un prix qui monte, sept projets (deux chez soi, un en cours, un à venir), deux poches achetées, un livret ouvert en
   route et un objectif atteint. Déterministe. Aucun nom de personne, aucune donnée réelle.
   o.from : premier jour suivi (défaut le 20 décembre d'avant : l'année entière) ; o.trips : les projets gardés (rangs), défaut tous. */
module.exports = function (E, t, o) {
  o = o || {}; const D = E.toDay, c = x => Math.round(x * 100), y = E.parts(t).y, d = s => D(y + '-' + s), d0 = o.from ? D(o.from) : D(y - 1 + '-12-20'), last = t - 1, dow = i => (i + 3) % 7;
  let q = 7 >>> 0; const R = () => { q = (q + 0x6D2B79F5) >>> 0; let x = q; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }, r = (a, b) => a + R() * (b - a), yes = p => R() < p;
  const ts = (i, h, m) => new Date(E.iso(i) + 'T' + String(h).padStart(2, '0') + ':' + String(m || 0).padStart(2, '0') + ':00').getTime();
  let S = E.blank(d0);
  S.banks = [{ id: 'b1', name: 'Crédit Mutuel', balance: c(1240) }, { id: 'b2', name: 'BoursoBank', balance: c(310) }];
  S.pay = { day: 28, salary: c(2080), list: [] };
  S.daily = { on: true, amount: c(16), auto: false, ai: false }; S.dailyHist = [{ i: d0, a: c(16) }];
  S.settings = { hidden: false, tour: 1, guide: false, swipe: 1, hAct: [8, 22], workdays: false };
  S.notif = { on: true, hour: 20, minute: 0, weekly: false, low: c(200), staleDays: 4, wkDay: 6, kinds: Object.assign({}, E.KINDS) };
  const M = (id, day, eur, label, x) => Object.assign({ id, day, amount: c(eur), label, on: true, from: d0 - 400 }, x || {});
  S.monthly = [M('m1', 5, -740, 'Loyer'), M('m2', 10, -54, 'Électricité'), M('m3', 12, -29.99, 'Box internet'), M('m4', 15, -12.99, 'Forfait mobile'), M('m5', 20, -10.99, 'Musique en ligne'),
    M('m6', 8, -14.99, 'Vidéo à la demande', { amts: [{ i: 0, a: c(-13.49) }, { i: d('06-01'), a: c(-14.99) }] }), M('m7', 3, -14.2, 'Assurance habitation'), M('m8', 7, -38, 'Mutuelle'), M('m9', 2, -86.4, 'Transports'),
    E.ruleStop(M('m10', 1, -29.9, 'Salle de sport'), d('05-31')), M('m11', 18, -135, 'Assurance auto', { every: 3, mk: E.mkey(d('02-01')) }),
    M('m12', 29, -100, 'Épargne Livret A', { ap: true, dest: 'l1', destFrom: d0, from: d0 }), M('m13', 6, -150, 'Investissement PEA', { dest: 'bourse', sym: 'CW8.PA', destFrom: d0, from: d0 })];
  const P = [['Ski à Valmorel', '⛷️', '02-14', '02-20', 650, 0, 34, [['01-10', 285, 'Location'], ['02-14', 148, 'Forfait']]],
    ['Lisbonne', '🏖️', '05-08', '05-12', 560, 0, 41, [['03-20', 134, "Billets d'avion"], ['05-08', 210, 'Hôtel'], ['05-10', 24, 'Musée']]],
    ['Festival', '🎵', '07-03', '07-05', 200, 0, 46, [['04-02', 89, 'Billet'], ['07-03', 18, 'Camping']]],
    ['Bretagne', '⛵', '08-08', '08-16', 700, 0, 29, [['06-15', 310, 'Gîte'], ['08-12', 45, 'Bateau']]],
    ['Anniversaire surprise', '🎂', '10-17', '10-17', 120, 1, 0, [['10-14', 62, 'Cadeau commun'], ['10-17', 38, 'Gâteau']]],
    ['Noël', '🎄', '11-21', '12-24', 350, 1, 0, [['11-22', 34, 'Décoration'], ['11-28', 62, 'Cadeau A'], ['12-05', 48, 'Cadeau B']]],
    ['Réveillon à Lyon', '🎆', '12-30', '12-31', 180, 0, 0, []]].filter((x, k) => !o.trips || o.trips.includes(k));
  S.trips = P.map((p, k) => Object.assign({ id: 'p' + (k + 1), name: p[0], ico: p[1], start: d(p[2]), end: d(p[3]), budget: c(p[4]) }, p[5] ? { home: 1 } : {}, d(p[3]) < t ? { seen: d(p[3]) + 1 } : {}));
  const X = [['01-24', -45, "Cadeau d'anniversaire"], ['02-10', -96, 'Dentiste'], ['03-14', -65, 'Révision du vélo'], ['07-30', 312, "Remboursement d'impôts"], ['09-09', -180, 'Lunettes'], ['11-14', -52, 'Concert'], ['03-03', -79.9, 'Casque audio'], ['06-13', -340, 'Vélo']].map((x, k) => ({ id: 'x' + k, i: d(x[0]), amount: c(x[1]), label: x[2] }))
    .concat(P.flatMap((p, k) => p[7].map((x, j) => ({ id: 'q' + k + j, i: d(x[0]), amount: -c(x[1]), label: x[2], trip: 'p' + (k + 1) })))).filter(x => x.i > d0);
  S.extras = X.filter(x => x.i > last); S.moves = [];
  S.savings = [{ id: 'l1', type: 'livretA', name: 'Livret A', bank: 'Crédit Mutuel', start: { i: D(y - 1 + '-06-01'), v: c(4200) }, ops: [{ id: 'i1', i: d('01-01'), amount: c(71.4), label: 'Intérêts ' + (y - 1), int: [D(y - 1 + '-01-01'), D(y - 1 + '-12-31')] }] },
    { id: 'l2', type: 'ldds', name: 'LDDS', bank: 'BoursoBank', start: { i: d('04-15'), v: 0 }, ops: [] }];
  const B = { b1: S.banks[0].balance, b2: S.banks[1].balance }, mood = [1.05, .9, .95, .84, 1.12, .9, 1, .82, .88, 1.1, .92, .86], stay = i => S.trips.find(x => !x.home && i >= x.start && i <= x.end);
  for (let i = d0 + 1; i <= last; i++) {
    if (i === d('04-01')) { S.daily.amount = c(18); S.dailyHist.push({ i, a: c(18) }); } if (i === d('09-01')) { S.daily.amount = c(17); S.dailyHist.push({ i, a: c(17) }); }
    if (i === d('07-01')) { S.pay.salary = c(2140); S.pay.list.push({ i: d('07-28'), amount: c(2140) }); }
    S.extras.push(...X.filter(x => x.i === i || (i === d0 + 1 && x.i <= i)));
    E.ops(S, i - 1, i).filter(p => p.kind !== 'voyage' && p.amount).forEach(p => { B.b1 += p.amount; });
    const w = dow(i), f = mood[E.parts(i).m], tr = stay(i), eur = tr ? P[Number(tr.id.slice(1)) - 1][6] * r(.7, 1.3) : (w < 5 ? r(4, 21) : w === 5 ? r(34, 68) : r(0, 18)) * f; B[w === 5 || tr ? 'b1' : 'b2'] -= c(eur);
    if (E.parts(i).d === 3) { B.b1 -= c(330); B.b2 += c(330); }
    [['04-20', 50000, 's:l2', 'Virement vers LDDS'], ['09-02', 40000, 's:l1', 'Virement vers Livret A']].forEach(([s, a, to, lab], k) => { if (d(s) !== i || d0 >= i) return; S.moves.push({ id: 'v' + k, from: 'cc:b1', to, amount: a, i, lab, t: ts(i, 14, 10) }); B.b1 -= a; S.banks[0].balance -= a; });
    if (i === last || i === d0 + 1 || (yes(w === 5 || w === 6 || w === 2 ? .75 : .42) && !(tr && yes(.5)))) S = E.update(S, i, { b1: Math.round(B.b1), b2: Math.round(B.b2) }, [], [], null, ts(i, w > 4 ? 18 : 21, Math.floor(r(0, 59))));
  }
  S.pots = [{ id: 'e1', name: 'Casque audio', ico: '🎧', a: c(89), at: d('01-20'), sav: 'l1', log: [], done: { i: d('03-03'), a: c(79.9) } }, { id: 'e2', name: 'Vélo', ico: '🚲', a: c(360), at: d('02-10'), sav: 'l1', log: [], done: { i: d('06-13'), a: c(340) } }].filter(e => e.done.i > d0);
  S.projects = [{ id: 'g1', name: 'Matelas de 5 000 €', goal: c(5000), accts: ['l1'], date: null, hit: d('08-29') }];
  const ord = (id, s, qty, price, fees) => ({ id, i: d(s), side: 'buy', qty, price, fees: fees || 1 });
  S.invest = { remindDay: 7, accounts: [], wrapSeen: 99999, fx: {}, cache: {}, holdings: [{ sym: 'CW8.PA', name: 'Amundi MSCI World', env: 'PEA', qty: 0, pru: 0, orders: [ord('o1', '02-09', 1, 552), ord('o2', '05-07', 1, 561), ord('o3', '09-07', 1, 574)] }, { sym: 'PAEEM.PA', name: 'Amundi PEA Emergent', env: 'PEA', qty: 0, pru: 0, orders: [ord('o4', '03-09', 12, 24.1), ord('o5', '11-09', 10, 26.2)] }] };
  S.invest.holdings.forEach(h => { h.orders = h.orders.filter(x => x.i <= t); h.qty = h.orders.reduce((s, x) => s + x.qty, 0); });
  S.yrSeen = y; return S;
};
