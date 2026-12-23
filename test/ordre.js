/* Tests de src/calc/ordre.js : l'ordre programmé. Nombre de parts, cours limite, séance, espèces des mois d'avant, états d'une échéance,
   enregistrement d'un toucher. */
module.exports = function (E, eq) {
  const d = x => E.toDay(x), t = d('2026-12-14');
  /* parts : 150 € et 1 € de frais à 5,58 € ; les espèces ne complètent qu'une part, même abondantes */
  eq('ordre : parts entières', [E.ordQty(15000, 0, 5.58, 100), E.ordQty(15000, 1240, 5.58, 100), E.ordQty(15000, 200000, 5.58, 100)].join(), '26,27,27');
  eq('ordre : moins d\'une part', [E.ordQty(15000, 0, 560, 100), E.ordQty(15000, 45000, 560, 100), E.ordQty(50, 0, 5, 100)].join(), '0,1,0');
  eq('ordre : fractions de part', E.ordQty(15000, 1240, 560, 100, true), 0.266);
  /* cours limite : l'exact inverse du nombre de parts, avec ou sans espèces */
  { let ko = 0; for (const c of [0, 300, 1240, 60000]) for (const p of [3.1, 5.58, 48, 149, 420]) { const n = E.ordQty(15000, c, p, 100); if (!n) continue; const x = E.ordPx(15000, c, 100, n); if (p > x + 1e-9 || E.ordQty(15000, c, x - 1e-6, 100) < n || E.ordQty(15000, c, x + 1e-4, 100) >= n) ko++; }
    eq('ordre : cours limite, inverse des parts', ko, 0); }
  /* séance : week-end, Noël, Pâques à Paris ; ailleurs, le week-end seulement */
  eq('ordre : séance', [['CW8.PA', '2026-12-25'], ['CW8.PA', '2027-03-26'], ['AAPL', '2026-12-25'], ['CW8.PA', '2026-12-15'], ['CW8.PA', '2027-01-01']].map(([s, i]) => E.iso(E.ordDay(s, d(i))).slice(5)).join(), '12-28,03-30,12-25,12-15,01-04');
  eq('ordre : mouvement du cours', [E.pxMove([1, 2, 3], 5), E.pxMove([1, 2], 0), E.pxMove(Array.from({ length: 40 }, () => 10), 5)].join(), ',0,0');
  { const C = Array.from({ length: 80 }, (_, k) => 10 * (1 + .01 * (k % 2))), a = E.pxMove(C, 4), b = E.pxMove(C, 16); eq('ordre : mouvement, deux fois plus en quatre fois plus de jours', Math.abs(b / a - 2) < 1e-9 && a > .02 && a < .03, true); }
  /* un versement de 150 € le 15 vers le PEA, sans titre choisi : le dernier acheté */
  const S = E.blank(t); S.settings.workdays = false; S.anchor = d('2026-12-10'); S.banks = [{ id: 'b1', name: 'Banque', balance: 150000 }]; S.pay = { day: 22, salary: 200000, list: [{ i: d('2026-11-22'), amount: 200000 }], status: '' };
  S.invest.accounts = [{ id: 'pea', env: 'PEA', bank: 'Courtier' }];
  const B = (id, i, qty, price, fees) => ({ id, i: d(i), side: 'buy', qty, price, fees });
  S.invest.holdings = [{ sym: 'AAA.PA', acc: 'pea', qty: 4, orders: [B('a1', '2026-03-02', 4, 20, 2)] }, { sym: 'BBB.PA', acc: 'pea', qty: 54, orders: [B('b1', '2026-10-15', 27, 5.4, 1), B('b2', '2026-11-16', 27, 5.5, 1)] }];
  S.monthly = [{ id: 'pb', day: 15, amount: -15000, label: 'PEA', on: true, from: d('2026-12-01'), dest: 'i:pea' }];
  const o = (cash, p) => ({ q: h => ({ p: p || (h.sym === 'BBB.PA' ? 5.58 : 21), k: 1 }), cash: () => cash }), id = 'pb@' + E.mkey(d('2026-12-15')), get = (st, i, c, p) => E.progOrders(st, i, o(c, p)).find(x => x.id === id), say = x => [x.state, x.k, x.guess, x.n, x.cost, x.left, x.f].join();
  eq('ordre : à venir, titre deviné, frais du dernier', say(get(S, t, 1240)), 'next,1,true,27,15166,1074,100');
  eq('ordre : espèces pas suivies', (x => [x.known, x.n, x.left].join())(get(S, t, null)), 'false,26,392');
  { const L = E.progOrders(S, t, o(1240)); eq('ordre : le reste passe au mois suivant', [L.length, L[1].c, L[1].n].join(), '3,1074,27'); }
  { const C = E.copy(S); C.monthly[0].sym = 'AAA.PA'; eq('ordre : titre choisi', say(get(C, t, 0)), 'next,0,false,7,14900,100,200'); C.monthly[0].sym = 'ZZZ'; eq('ordre : titre vendu et retiré', get(C, t, 0), undefined); }
  const t1 = d('2026-12-15'); eq('ordre : le jour même', say(get(S, t1, 1240)), 'due,1,true,27,15166,1074,100');
  /* virement validé, ordre plus tard : les 150 € sont déjà dans les espèces */
  const V = E.copy(S); E.progMark(V, t1, id, 'ok', 5); eq('ordre : virement fait, ordre à passer', say(get(V, t1, 16240)), 'todo,1,true,27,15166,1074,100');
  eq('ordre : argent déjà dépensé en partie', (x => [x.m, x.c, x.n].join())(get(V, t1, 10000)), '10000,0,17');
  eq('ordre : proposé quelques jours', [t1 + 5, t1 + 6].map(i => (get(V, i, 16240) || {}).state || '').join(), 'todo,');
  /* enregistré d'un toucher : virement validé, achat sur la ligne, plus rien à faire */
  { const N = E.copy(S), x = get(N, t1, 1240), ok = E.ordPlace(N, t1, x, { id: 'n1', i: t1, qty: 27, price: 5.57, fees: 1, at: 9 }); const y = get(N, t1, 1240);
    eq('ordre : enregistré', [ok, y.state, y.ord.id, N.over[id].ok === t1, N.over[id].okT, E.position(N.invest.holdings[1]).qty, E.progDue(N, t1).length].join(), 'true,placed,n1,true,8,81,0'); }
  /* un achat saisi à la main compte aussi ; un ancien, non ; « pas cette fois » */
  { const M = E.copy(V); M.invest.holdings[1].orders.push(B('m1', '2026-12-13', 26, 5.6, 1)); eq('ordre : achat saisi à la main', get(M, t1, 0).state, 'placed'); M.invest.holdings[1].orders[2].i = d('2026-12-08'); eq('ordre : achat trop ancien', get(M, t1, 0).state, 'todo'); }
  { const M = E.copy(V); M.over[id].ord = 'no'; eq('ordre : pas cette fois', get(M, t1, 0).state, 'skip'); }
  /* pas encore une part : combien de versements manquent */
  { const x = get(S, t, 0, 560); eq('ordre : pas encore une part', [x.n, x.cost, x.left, E.ordWait(x)].join(), '0,0,15000,3'); eq('ordre : une part, rien à attendre', E.ordWait(get(S, t, 0)), 0); }
};
