/* Tests de la fiscalité (calc/fiscal.js). Titres, livrets et montants fictifs. */
module.exports = function (E, eq) {
  const D = E.toDay, t = D('2026-12-20'), J = x => JSON.stringify(x), st = () => E.blank(t);
  const env = h => ({ p: 'PEA', c: 'Compte-titres', x: 'Compte-titres', r: 'PER' })[h.acc] || '';
  const A = [{ id: 'p', env: 'PEA', open: D('2023-03-01'), fee: 0 }, { id: 'c', env: 'Compte-titres', open: D('2020-01-01'), fee: 2400 }];
  /* tout à l'abri : livret A et PEA, rien dans les cases, mais les frais et le zéro restent dits */
  let S = st(); S.savings = [{ id: 'l', type: 'livretA', start: { i: D('2025-12-01'), v: 1000000 }, ops: [] }];
  S.invest = { accounts: [A[0]], holdings: [{ sym: 'AAA', acc: 'p', orders: [{ i: D('2026-01-10'), side: 'buy', qty: 10, price: 20, fees: 2 }, { i: D('2026-06-10'), side: 'sell', qty: 5, price: 30, fees: 1 }] }], divs: [{ sym: 'AAA', acc: 'p', i: D('2026-07-01'), ex: D('2026-06-28'), g: 500, a: 500 }] };
  let F = E.fiscal(S, 2026, t, { env, val: () => 25000, dep: () => 5000 });
  eq('fiscalité : livret A et PEA, aucune case', J(F.box), J({ '2TR': 0, '2DC': 0, '2BH': 0, '2CK': 0, '3VG': 0, '3VH': 0, '6NS': 0 }));
  eq('fiscalité : exonéré = intérêts du livret A', F.free, E.intCalc(S.savings[0], [D('2026-01-01'), D('2026-12-31')], []).gross);
  eq('fiscalité : gains gardés dans le PEA (dividende + vente)', F.kept, 500 + 4800); // vente : 150 − 1 − 5 × 20,20 = 48
  eq('fiscalité : rien de prélevé, rien de dû', F.taken + F.due, 0);
  eq('fiscalité : courtage de l\'année, tenue de compte nulle', J(F.fees), J([{ id: 'p', env: 'PEA', court: 300, n: 2, keep: 0, tot: 300 }]));
  eq('fiscalité : PEA de moins de 5 ans, sortie à 31,4 %', J(F.envs[0].exit), J({ rate: 0.128 + 0.186, a: 6280 }));
  eq('fiscalité : PEA de plus de 5 ans, 18,6 %', E.fiscal(S, 2026, D('2028-03-02'), { env, val: () => 25000, dep: () => 5000 }).envs[0].exit.a, 3720);
  /* imposé : livret bancaire, dividendes en compte-titres, vente */
  S = st(); S.savings = [{ id: 'b', type: 'livret', start: { i: D('2025-12-01'), v: 1000000 }, rates: [{ i: D('2025-01-01'), r: 2.4 }], ops: [] }];
  S.invest = { accounts: A.slice(), holdings: [{ sym: 'BBB', acc: 'c', orders: [{ i: D('2024-01-10'), side: 'buy', qty: 10, price: 100, fees: 0 }, { i: D('2024-05-10'), side: 'sell', qty: 2, price: 50, fees: 0 }, { i: D('2026-02-10'), side: 'sell', qty: 4, price: 150, fees: 2 }] }], divs: [{ sym: 'BBB', acc: 'c', i: D('2026-05-05'), ex: D('2026-05-01'), g: 1000, a: 686 }, { sym: 'BBB', acc: 'c', i: D('2025-05-05'), a: 700 }] };
  F = E.fiscal(S, 2026, t, { env });
  eq('fiscalité : intérêts bruts en 2TR', F.box['2TR'], 24000); eq('fiscalité : dividendes bruts en 2DC', F.box['2DC'], 1000);
  eq('fiscalité : acompte de 12,8 % en 2CK', F.box['2CK'], 3200); eq('fiscalité : déjà soumis aux prélèvements sociaux en 2BH', F.box['2BH'], 25000);
  eq('fiscalité : plus-value moins la perte de 2024', J([F.pv, F.box['3VG']]), J([{ net: 19800, old: 10000, used: 10000, left: 0 }, 9800]));
  eq('fiscalité : prélevé à la source, reste dû sur la vente', [F.taken, F.due].join(), [Math.round(24000 * .314) + 314, Math.round(9800 * .314)].join());
  eq('fiscalité : dividende saisi net, brut retrouvé à 30 %', E.fiscal(S, 2025, t, { env }).box['2DC'], 1000);
  eq('fiscalité : une perte va en 3VH', J(E.fiscal(S, 2024, t, { env }).box['3VH']), '10000');
  /* courtier étranger : rien de prélevé, le dividende reste dû ; livret fini avant l'année */
  S.invest.accounts[1] = Object.assign({}, A[1], { abroad: true }); S.savings = []; F = E.fiscal(S, 2026, t, { env });
  eq('fiscalité : courtier étranger, pas d\'acompte', [F.box['2DC'], F.box['2CK'], F.box['2BH'], F.abroad].join(), '1000,0,0,true');
  eq('fiscalité : courtier étranger, dividende dû', F.due, Math.round(10800 * .314));
  /* intérêts : comptés plutôt que calculés, mensuels, à l'échéance, ouvert après */
  S = st(); S.savings = [{ id: 'b', type: 'livret', ip: 'm', start: { i: D('2026-10-31'), v: 1000000 }, rates: [{ i: D('2025-01-01'), r: 2.4 }], ops: [{ id: 'o', i: D('2026-11-30'), amount: 1372, label: 'Intérêts', int: [D('2026-11-01'), D('2026-11-30')] }] }, { id: 'q', type: 'cat', end: D('2027-03-01'), start: { i: D('2026-03-01'), v: 500000 }, rates: [{ i: D('2026-03-01'), r: 3 }], ops: [] }, { id: 'z', type: 'livretA', start: { i: D('2027-01-10'), v: 1000 }, ops: [] }];
  F = E.fiscal(S, 2026, t, { env }); eq('fiscalité : mois compté + mois calculé', F.int[0].gross, 2000 + E.intCalc(S.savings[0], [D('2026-12-01'), D('2026-12-31')], S.savings[0].ops).gross);
  eq('fiscalité : compte à terme, seulement l\'année de l\'échéance', [F.int.length, E.fiscal(S, 2027, t, { env }).int.some(x => x.id === 'q')].join(), '1,true');
  /* épargne logement : avant 2018, hors déclaration ; PER : à déduire */
  S = st(); S.savings = [{ id: 'l', type: 'pel', open: D('2017-06-01'), start: { i: D('2017-06-01'), v: 1000000 }, ops: [] }, { id: 'n', type: 'pel', open: D('2024-03-15'), start: { i: D('2024-03-15'), v: 1000000 }, ops: [] }]; S.invest = { accounts: [{ id: 'r', env: 'PER', depY: 120000, y: 2026 }], holdings: [], divs: [] };
  F = E.fiscal(S, 2026, t, { env }); eq('fiscalité : PEL d\'avant 2018 écarté de 2TR', F.box['2TR'], F.int.find(x => x.id === 'n').gross); eq('fiscalité : PER en 6NS, son année seulement', [F.box['6NS'], E.fiscal(S, 2025, t, { env }).box['6NS']].join(), '120000,0');
  eq('fiscalité : PEL imposable passé 12 ans, CEL d\'avant 2018 jamais', [E.savKind({ type: 'pel', open: D('2014-05-01') }, 2025), E.savKind({ type: 'pel', open: D('2014-05-01') }, 2026), E.savKind({ type: 'cel', open: D('2010-05-01') }, 2026)].join(), 'old,tax,old');
  S.invest = { accounts: [A[0]], holdings: [] }; S.moves = [{ id: 'm', from: 'i:p', to: 'cc', i: D('2026-05-05'), amount: 10000 }]; F = E.fiscal(S, 2026, t, { env }); eq('fiscalité : retrait d\'un PEA avant 5 ans signalé', [F.early, F.envs[0].out, E.fiscal(S, 2025, t, { env }).early].join(), 'true,10000,false');
  /* report des moins-values : dix ans, les plus anciennes d'abord */
  eq('fiscalité : moins-value perdue après dix ans', [E.fiscCarry({ 2015: -100 }, 2025), E.fiscCarry({ 2015: -100 }, 2026)].join(), '100,0');
  eq('fiscalité : la plus ancienne s\'impute d\'abord', E.fiscCarry({ 2016: -100, 2020: -50, 2021: 120 }, 2027), 30);
  /* forfait ou barème */
  const G = { box: { '2TR': 10000, '2DC': 10000, '3VG': 0 } }; eq('fiscalité : non imposable, le barème rend l\'acompte', E.pfuOrBar(G, 0).gain, 2560); eq('fiscalité : tranche à 30 %, le forfait gagne', E.pfuOrBar(G, .3).gain < 0, true);
  eq('fiscalité : année montrée', [E.fiscYear(D('2027-06-15')), E.fiscYear(D('2027-06-16')), E.fiscYear(D('2027-01-01'))].join(), '2026,2027,2026');
  eq('fiscalité : printemps', ['2027-03-31', '2027-04-01', '2027-06-10', '2027-06-11'].map(x => E.fiscSpring(D(x))).join(), 'false,true,true,false');
  eq('fiscalité : aucune donnée, tout à zéro', [E.fiscal(st(), 2026, t).taxable, E.fiscal(st(), 2026, t).feeTot].join(), '0,0');
};
