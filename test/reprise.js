/* Tests de calc/reprise.js : ce qu'une IA a lu, recoupé puis enregistré (données fictives). */
module.exports = (E, eq) => {
  const D = s => E.toDay(s), t = D('2026-12-20'), J = JSON.stringify;
  /* lecture : montants, dates impossibles, trop anciens, à venir */
  const raw = { comptes: [{ compte: 'Banque A', soldes: [{ date: '2026-11-30', solde: 1000 }, { date: '2026-12-05', solde: '1 250,50' }, { date: '2026-02-30', solde: 5 }, { date: '2026-01-01', solde: 5 }],
    operations: [{ date: '2026-12-01', libelle: 'Loyer', montant: -500 }, { date: '2026-12-03', libelle: 'Salaire', montant: 800 }, { date: '2026-12-04', libelle: 'Café', montant: -24.75 }, { date: '2026-12-04', libelle: 'Café', montant: -24.75 }, { date: '2027-01-04', libelle: 'x', montant: -1 }] }] };
  const R = E.repRead(raw, ['Banque A', 'Banque B'], t, E.REP_MAX.cpt), a = R[0];
  eq('reprise : lu, écarté, illisible', [a.name, a.bals.length, a.ops.length, a.old, a.bad].join(), 'Banque A,2,4,2,1');
  eq('reprise : montant écrit à la française', a.bals[1].v, 125050);
  /* recoupement : les opérations expliquent l'écart entre deux soldes */
  const C = E.repChain(a, null);
  eq('reprise : jours calculés', C.pts.map(p => E.iso(p.i).slice(8) + ' ' + p.v).join(), '30 100000,01 50000,03 130000,04 125050,05 125050');
  eq('reprise : vérifié', C.ok + ' ' + C.gaps.length, '1 0');
  const G = E.repChain({ bals: a.bals, ops: a.ops.slice(1) }, null);
  eq('reprise : une opération manque, seuls les soldes lus restent', G.pts.map(p => p.v).join() + ' | ' + G.gaps.map(g => g.d).join(), '100000,125050 | -50000');
  const N = E.repChain({ bals: [], ops: a.ops }, { i: D('2026-12-06'), v: 125050 });
  eq('reprise : sans solde lu, à rebours depuis celui de l\'app', N.src + ' ' + N.pts[0].v + ' ' + N.pts.length, 'app 100000 5');
  eq('reprise : sans solde lu ni connu à temps', E.repChain({ bals: [], ops: a.ops }, { i: D('2026-12-20'), v: 1 }).err, 'solde');
  /* deux captures qui se recouvrent */
  const M = E.repMerge([a], E.repRead({ comptes: [{ compte: 'Banque A', soldes: [], operations: raw.comptes[0].operations.slice(2, 4).concat({ date: '2026-12-06', libelle: 'Pain', montant: -2 }) }] }, ['Banque A', 'Banque B'], t, 92)[0]);
  eq('reprise : recouvrement, rien en double, deux achats identiques gardés', M.length + ' ' + M[0].ops.length, '1 5');
  /* historique : tous les comptes comptés, avant la première saisie */
  const st = { anchor: D('2026-12-10'), banks: [{ name: 'Banque A', balance: 90000 }, { name: 'Banque B', balance: 20000 }, { name: 'Carte', kind: 'wallet', balance: 3000 }], daily: { amount: 1500 }, savings: [], monthly: [], extras: [], moves: [],
    log: [{ i: D('2026-12-08'), at: 1, after: 118000, banks: [{ name: 'Banque A', before: 0, after: 95000 }, { name: 'Banque B', before: 0, after: 20000 }, { name: 'Carte', before: 0, after: 3000 }] }] };
  eq('reprise : un compte manque', J(E.repHistory(st, R, t).miss), J(['Banque B']));
  const B = { name: 'Banque B', seen: '', bals: [{ i: D('2026-12-01'), v: 10000 }, { i: D('2026-12-04'), v: 14950 }], ops: [{ i: D('2026-12-04'), l: 'Virement', a: 4950 }], old: 0, bad: 0 };
  const H = E.repHistory(st, R.concat(B), t);
  eq('reprise : depuis le jour où tout est connu', E.iso(H.from) + ' ' + H.rows.map(r => E.parts(r.d).d + ':' + Object.values(r.bal).reduce((s, v) => s + v, 0)).join(), '2026-12-01 1:63000,3:143000,4:143000,5:143000');
  const H1 = E.repHistory(st, R, t, { 'Banque B': 1 });
  eq('reprise : un compte dit stable garde son solde', H1.rows[0].bal['Banque B'] + ' ' + H1.miss.length, '20000 0');
  const n = E.repLog(st, H, 'ri1', i => i * 864e5), n2 = E.repLog(n, H, 'ri2', i => i * 864e5);
  eq('reprise : historique ajouté, la saisie intacte', n.log.length + ' ' + n.log.filter(l => l.rec).length + ' ' + (n.log[n.log.length - 1].after), '5 4 118000');
  eq('reprise : reprendre deux fois ne double rien', n2.log.length, 5);
  eq('reprise : l\'état d\'origine n\'est pas touché', st.log.length, 1);
  eq('reprise : les opérations expliquent la variation', n.log[1].ops.map(o => o.l + o.a).join(), 'Salaire80000');
  /* livret : le départ recule, le solde du jour ne bouge pas, rien en double */
  const L = { id: 's1', type: 'livretA', bank: 'Banque A', start: { i: D('2026-06-01'), v: 200000 }, ops: [{ id: 'o1', i: D('2026-07-02'), amount: 10000, label: 'Virement' }], rates: [] };
  const sv = { savings: [L], banks: [], monthly: [], extras: [], moves: [], over: {}, pay: { day: 28, list: [] }, log: [], anchor: t, trips: [] };
  const c = E.repRead({ comptes: [{ compte: 'Livret A', soldes: [{ date: '2025-01-31', solde: 1500 }, { date: '2025-12-31', solde: 1960 }], operations: [{ date: '2025-06-10', libelle: 'VIR', montant: 430 }, { date: '2025-12-31', libelle: 'INTERETS', montant: 30, interets: true }, { date: '2026-07-01', libelle: 'VIR', montant: 100 }] }] }, ['Livret A'], t, E.REP_MAX.liv)[0];
  const Z = E.repSaving(sv, L, c, t, 'r');
  eq('livret : départ au premier solde lu', E.iso(Z.acc.start.i) + ' ' + Z.acc.start.v, '2025-01-31 150000');
  eq('livret : mouvements, relevé d\'intérêts, doublon écarté', [Z.no, Z.nb, Z.dup].join(), '1,1,1');
  eq('livret : solde d\'aujourd\'hui inchangé', Z.before + ' ' + Z.after, '210000 210000');
  eq('livret : solde passé', E.savingAt(Z.acc, D('2025-07-01')) + ' ' + E.savingAt(Z.acc, D('2026-01-15')), '193000 196000');
  /* Bourse */
  const Q = E.repLines({ lignes: [{ nom: 'ETF Monde', isin: 'fr0000000003', devise: 'EUR', quantite: 30, prix_revient: 10, ordres: [{ date: '2026-03-02', sens: 'achat', quantite: 10, prix: 12, frais: 1 }, { date: '2026-05-02', sens: 'achat', quantite: 5 }, { date: '2026-05-40', sens: 'achat', quantite: 5 }] }, { nom: 'Vide' }, { nom: 'Action X', symbole: 'xx.pa', quantite: '3,5', prix_revient: 100 }] }, t);
  eq('Bourse : lignes lues', Q.map(q => [q.name, q.isin, q.sym, q.qty, q.orders.length, q.bad].join('/')).join(' '), 'ETF Monde/FR0000000003//30/2/1 Action X//XX.PA/3.5/0/0');
  Q[0].orders[1].price = 14; const K = E.repHolding(null, Q[0], 'k');
  eq('Bourse : quantité lue atteinte par une position de départ', K.h.qty + ' ' + K.base + ' ' + K.add, '30 15 2');
  eq('Bourse : prix de revient lu retrouvé', K.h.pru, 10);
  eq('Bourse : composition seule', J(E.repHolding(null, Q[1], 'k').h), J({ orders: [], qty: 3.5, pru: 100 }));
  const own = { sym: 'A', qty: 10, pru: 12.1, orders: [{ id: 'z', i: D('2026-03-03'), side: 'buy', qty: 10, price: 12, fees: 1 }] }, K2 = E.repHolding(own, Q[0], 'k');
  eq('Bourse : ordre déjà saisi, à un jour près, pas doublé', K2.add + ' ' + K2.dup + ' ' + K2.h.qty, '1 1 15');
  eq('Bourse : ligne sans ordres, sa quantité fait foi', E.repHolding({ sym: 'A', qty: 15, pru: 13, orders: [] }, Q[0], 'k').h.qty, 15);
  /* coût */
  eq('coût : une capture de téléphone tient en une ou deux tranches', E.repSlices(1080, 2400).length + ' ' + E.repSlices(1080, 9000).length, '2 5');
  eq('coût : en euros', E.repCost(10000, 2000), .04);
  /* capture partagée : à quel compte va chaque solde lu */
  const CAPB = [{ id: 'a', name: 'Banque A', balance: 80000 }, { id: 'b', name: 'Banque B', balance: 50000 }, { id: 'c', name: 'Carte resto', kind: 'wallet', balance: 9000 }];
  const m = (nom, montant, genre) => ({ nom, montant, genre }), ids = (j, L) => E.capMatch(L || CAPB, j).map(r => r.id || '-').join();
  eq('capture : le plus proche du solde d\'avant', ids({ montants: [m('Compte courant', 786.7, 'courant')] }), 'a');
  eq('capture : le compte désigné l\'emporte sur la proximité', ids({ compte: 'Banque B', montants: [m('Compte courant', 786.7, 'courant')] }), 'b');
  eq('capture : banque écrite sur la ligne', ids({ montants: [m('Compte Banque B', 790, 'courant')] }), 'b');
  eq('capture : épargne et carte différée laissées', ids({ montants: [m('Livret A', 5100, 'epargne'), m('Carte différée', -42, 'autre'), m('Compte courant', 786.7, 'courant')] }), '-,-,a');
  eq('capture : deux comptes, un solde chacun', ids({ montants: [m('Compte joint', 505, 'courant'), m('Compte courant', 810, 'courant')] }), 'b,a');
  eq('capture : un solde de trop', ids({ montants: [m('1', 800, 'courant'), m('2', 501, 'courant'), m('3', 100, 'courant')] }), 'a,b,-');
  eq('capture : carte resto', ids({ montants: [m('Titres-restaurant', 12.5, 'carte')] }), 'c');
  eq('capture : montant en centimes, négatif gardé', E.capMatch(CAPB, { montants: [m('Compte', -12.34, 'courant')] })[0].amount, -1234);
  eq('capture : illisible ou inventé, écarté', E.capMatch(CAPB, { montants: [m('x', '12', 'courant'), m('y', NaN, 'courant'), m('z', 1e12, 'courant'), null] }).length, 0);
  eq('capture : réponse vide', E.capMatch(CAPB, null).length + E.capMatch(CAPB, {}).length + E.capMatch(CAPB, { montants: 'x' }).length, 0);
};
