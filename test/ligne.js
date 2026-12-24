/* Tests de src/calc/ligne.js : la fiche d'une ligne de Bourse. Prix moyen en marches, gain de chaque achat (leur somme est le gain de la ligne,
   ventes et change compris), fourchette d'un an, passages d'un seuil, alertes « une seule fois ». */
module.exports = function (E, eq) {
  const d = x => E.toDay(x), r2 = x => Math.round(x * 100) / 100, B = (i, qty, price, fees, x) => Object.assign({ i: d(i), side: 'buy', qty, price, fees }, x), V = (i, qty, price, fees, x) => Object.assign({ i: d(i), side: 'sell', qty, price, fees }, x);
  /* sept achats, sans vente (les chiffres de la maquette) */
  const h = { sym: 'AAA.PA', orders: [B('2025-11-02', 400, 5.08, 2), B('2026-06-07', 28, 5.34, 1), B('2026-07-07', 28, 5.29, 1), B('2026-08-07', 27, 5.42, 1), B('2026-09-07', 27, 5.43, 1), B('2026-10-07', 27, 5.5, 1), B('2026-11-07', 26, 5.6, 1)] };
  const S = E.costSteps(h); eq('ligne : prix moyen en marches', S.map(x => E.iso(x.i).slice(2) + ' ' + r2(x.v) + ' ' + x.q).join(', '), '25-11-02 5.09 400, 26-06-07 5.1 428, 26-07-07 5.12 456, 26-08-07 5.14 483, 26-09-07 5.15 510, 26-10-07 5.17 537, 26-11-07 5.19 563');
  const G = E.orderGains(h, 5.71, 1); eq('ligne : gain de chaque achat, frais compris', G.map(x => r2(x.gain) + ' ' + r2(x.pct)).join(', '), '250 12.29, 9.36 6.22, 10.76 7.22, 6.83 4.64, 6.56 4.44, 4.67 3.12, 1.86 1.27');
  eq('ligne : la somme des achats est le gain de la ligne', r2(G.reduce((s, x) => s + x.gain, 0)), r2(563 * 5.71 - E.position(h).costE));
  /* deux achats le même jour : une seule marche ; une vente ne change pas le prix moyen ; soldée, plus de prix ; rachetée, il repart */
  const m = { sym: 'B', orders: [B('2026-01-05', 10, 10, 0), B('2026-01-05', 10, 20, 0), V('2026-02-02', 5, 30, 1), V('2026-03-02', 15, 12, 0), B('2026-04-01', 4, 8, 2)] };
  eq('ligne : marches, vente et position soldée', E.costSteps(m).map(x => x.v + '×' + x.q).join(', '), '15×20, 15×15, null×0, 8.5×4');
  const M = E.orderGains(m, 10, 1); eq('ligne : ventes, encaissé et gain', M.filter(x => !x.buy).map(x => r2(x.got) + ' ' + r2(x.gain)).join(', '), '149 74, 180 -45');
  eq('ligne : ce qui reste de chaque achat', M.filter(x => x.buy).map(x => r2(x.rest) + ' ' + r2(x.gain)).join(', '), '0 0, 0 0, 4 6');
  /* une vente partielle prend la même part de chaque achat */
  const p = { sym: 'C', orders: [B('2026-01-05', 30, 10, 0), B('2026-02-05', 10, 14, 0), V('2026-03-05', 10, 15, 0)] };
  eq('ligne : vente partielle, même part de chaque achat', E.orderGains(p, 16, 1).filter(x => x.buy).map(x => x.rest + ' ' + r2(x.gain)).join(', '), '22.5 135, 7.5 15');
  /* invariants : achats, ventes, frais, change de chaque ordre, prix saisis en euros : la somme des achats restants est le gain de la ligne, celle des ventes le gain réalisé */
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648; let ko = 0;
  for (let n = 0; n < 300; n++) {
    const eur = n % 3 === 0, x = { sym: 'X', pruCur: n % 5 === 0 ? 'EUR' : undefined, orders: [] }; let q = 0;
    for (let j = 0, i = 20000; j < 2 + Math.floor(rnd() * 9); j++) { i += Math.floor(rnd() * 40); const sell = q > 2 && rnd() < .35, k = sell ? Math.ceil(q * rnd()) : 1 + Math.floor(rnd() * 20); q += sell ? -k : k; x.orders.push(Object.assign({ i, side: sell ? 'sell' : 'buy', qty: k, price: r2(5 + rnd() * 20), fees: r2(rnd() * 3) }, eur || rnd() < .3 ? {} : { fx: .8 + rnd() * .3 })); }
    const px = 5 + rnd() * 20, k = eur ? 1 : .8 + rnd() * .3, P = E.position(x, null, k), L = E.orderGains(x, px, k), sum = f => L.filter(f).reduce((s, y) => s + y.gain, 0);
    if (Math.abs(sum(y => y.buy) - (P.qty * px * k - P.costE)) > 1e-6 || Math.abs(sum(y => !y.buy) - P.realE) > 1e-6 || Math.abs(L.filter(y => y.buy).reduce((s, y) => s + y.rest, 0) - P.qty) > 1e-5) ko++;
  }
  eq('ligne : 300 positions au hasard, sommes exactes', ko, 0);
  eq('ligne : sans cours, pas de gain', E.orderGains(p, null, 1).map(x => x.buy ? x.gain : r2(x.gain)).join(), ',,40'); eq('ligne : sans ordre', [E.costSteps({ sym: 'Z' }).length, E.orderGains({ sym: 'Z' }, 5, 1).length].join(), '0,0');
  /* la fourchette d'un an : le cours du jour compte, les clôtures de plus d'un an non */
  const t = d('2026-11-19'), s = { d: [t - 400, t - 300, t - 200, t - 100, t - 50, t - 1], c: [1, 5, 4.6, 5.75, 4.6, 5.7] }, y = E.yearRange(s, t, 5.71);
  eq('ligne : fourchette d\'un an', [y.lo.v, t - y.lo.i, y.hi.v, t - y.hi.i].join(), '4.6,50,5.75,100'); eq('ligne : un record aujourd\'hui', (z => [z.hi.v, t - z.hi.i].join())(E.yearRange(s, t, 6)), '6,0');
  eq('ligne : fourchette, sans clôture', [E.yearRange(null, t, 5), E.yearRange({ d: [t - 3], c: [4] }, t, 5)].join(), ',');
  /* entre deux jours : la variation, et le premier jour où le cours est revenu à son prix de départ après une baisse */
  const Pm = [[1, 10], [2, 9], [3, 8], [4, 9.5], [5, 10], [6, 11]].map(([t, v]) => ({ t, v })), pm = (a, b) => { const m = E.priceMove(Pm, a, b); return r2(m.pct) + ' ' + m.back; };
  eq('ligne : entre deux jours, le cours', [pm(0, 2), pm(1, 2), pm(2, 5), pm(0, 4), E.priceMove(Pm.slice(0, 4), 0, 2).back].join(), '-20 5,-11.11 4,37.5 null,0 null,');
  /* l'argent de la ligne : un achat de 10 à 12 € et 1 € de frais entre les deux jours, une vente de 5 à 13 € */
  const hm = (x => [x.d, x.put, x.won, x.q0, x.q1].map(r2).join(' ')), Lh = { sym: 'D', orders: [B('2026-01-05', 10, 10, 0), B('2026-02-05', 10, 12, 1), V('2026-03-05', 5, 13, 0)] };
  eq('ligne : versé et gagné entre deux jours', hm(E.heldMove(Lh, d('2026-01-20'), 11, d('2026-02-20'), 13)), '150 121 29 10 20'); eq('ligne : avec une vente', hm(E.heldMove(Lh, d('2026-01-20'), 11, d('2026-03-20'), 14)), '100 56 44 10 15');
  eq('ligne : avant le premier achat', hm(E.heldMove(Lh, d('2025-12-20'), 9, d('2026-01-20'), 11)), '110 100 10 0 10'); eq('ligne : rien d\'acheté ni de vendu', hm(E.heldMove(Lh, d('2026-01-10'), 11, d('2026-01-20'), 10)), '-10 0 -10 10 10');
  /* passages : la clôture au prix même compte, pas deux jours de suite, le premier jour de la série non plus */
  const a = { d: [1, 2, 3, 4, 5, 6, 7].map(x => t - 8 + x), c: [5, 4, 4, 5, 4.5, 5, 3] }, days = L => L.map(i => i - t + 8).join();
  eq('ligne : passages sous un prix', days(E.alertHits(a, t, 4.5, 'below')), '2,5,7'); eq('ligne : passages au-dessus', days(E.alertHits(a, t, 5, 'above')), '4,6'); eq('ligne : jamais passé', [E.alertHits(a, t, 1, 'below').length, E.alertHits(null, t, 1, 'below').length].join(), '0,0');
  /* une alerte qui a sonné laisse une trace ; « une seule fois » s'éteint, les autres restent posées ; rien de neuf au second passage */
  const st = { invest: { holdings: [{ sym: 'AAA.PA', below: 5.35, below1: true, above: 6 }, { sym: 'BBB.PA', below: 20 }, { sym: 'AAA.PA', below: 5.1, below1: true }] } }, H = { 'AAA.PA|below|5.35|1': { d: '2026-11-18', p: 5.31 }, 'BBB.PA|below|20': { d: '2026-11-17', p: 19 }, 'AAA.PA|above|6': { d: '2026-11-01', p: 6.1 }, 'AAA.PA|below|5.1|1': { in: false } };
  const F = E.alertFired(st, H, E.toDay), [A0, A1, A2] = st.invest.holdings, say = r => r ? r.side + ' ' + r.v + ' ' + E.iso(r.i).slice(5) + ' ' + r.p : '-';
  eq('ligne : alerte éteinte après avoir sonné', [F.map(x => x.k).join('+'), A0.below, A0.below1, A0.above, say(A0.rang)].join(), '0+1,0,,6,below 5.35 11-18 5.31'); eq('ligne : alerte à chaque passage, gardée', [A1.below, say(A1.rang), A2.below, A2.below1, say(A2.rang)].join(), '20,below 20 11-17 19,5.1,true,-');
  eq('ligne : déjà connue', E.alertFired(st, H, E.toDay).length, 0); H['BBB.PA|below|20'] = { d: '2026-11-19', p: 18 }; eq('ligne : elle resonne', [E.alertFired(st, H, E.toDay).length, say(A1.rang)].join(), '1,below 20 11-19 18');
  /* passée à « une seule fois » au même prix après avoir sonné : une autre alerte, encore armée */
  A1.below1 = true; eq('ligne : devenue « une seule fois »', [E.alertFired(st, H, E.toDay).length, A1.below, E.alertKey('BBB.PA', 'below', 20), E.alertKey('BBB.PA', 'below', 20, true)].join(), '0,20,BBB.PA|below|20,BBB.PA|below|20|1');
  eq('ligne : rien n\'a sonné', E.alertFired(st, null, E.toDay).length, 0);
};
