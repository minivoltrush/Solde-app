/* Tests des dividendes (calc/bourse.js : divDue, divTax ; calc/programme.js : invCash). Titres et montants fictifs. */
module.exports = function (E, eq) {
  const D = E.toDay, t = D('2026-12-20'), ex = D('2026-12-04');
  const inv = { holdings: [
    { sym: 'AAA', acc: 'p', orders: [{ side: 'buy', i: D('2026-01-05'), qty: 10, price: 20 }, { side: 'buy', i: ex, qty: 5, price: 20 }] },
    { sym: 'BBB', acc: 'c', qty: 4, pru: 100 }, { sym: 'AAA', acc: 'c', orders: [{ side: 'buy', i: D('2026-12-10'), qty: 1, price: 20 }] } ] };
  const o = { divs: s => ({ AAA: [[D('2026-05-04'), 1], [ex, .5]], BBB: [[D('2026-11-10'), 1.25], [t - 1, 1]] })[s], cur: s => s === 'BBB' ? 'USD' : 'EUR', fx: c => c === 'USD' ? .8 : 1, env: h => h.acc === 'p' ? 'PEA' : 'Compte-titres' };
  const L = E.divDue(inv, t, o);
  eq('dividendes : détenus la veille, récents, détachés depuis deux jours', L.map(d => d.key).join(), 'BBB|c|' + D('2026-11-10') + ',AAA|p|' + ex);
  eq('dividendes : PEA, brut, sans l\'achat du jour du détachement', L[1].a, 500);
  eq('dividendes : compte-titres, change et 31,4 %', [L[0].g, L[0].a].join(), '400,274');
  eq('dividendes : 30 % avant 2026', E.divTax('Compte-titres', D('2025-12-31')), .3);
  eq('dividendes : reçu ou écarté, plus proposé', E.divDue(Object.assign({}, inv, { divs: [{ sym: 'AAA', acc: 'p', ex, i: t, a: 500 }], divNo: [L[0].key] }), t, o).length, 0);
  eq('dividendes : une saisie à la main proche vaut celui-ci', E.divDue(Object.assign({}, inv, { divs: [{ sym: 'AAA', acc: 'p', i: ex + 5, a: 480 }] }), t, o).length, 1);
  eq('dividendes : change inconnu, rien', E.divDue(inv, t, Object.assign({}, o, { fx: c => c === 'USD' ? null : 1 })).length, 1);
  /* espèces */
  const st = E.blank(t), acc = { id: 'p', env: 'PEA', cash: 10000, cashI: D('2026-12-10') }; st.invest.accounts = [acc];
  st.invest.divs = [{ sym: 'AAA', acc: 'p', i: t, a: 500, at: 1 }, { sym: 'AAA', acc: 'p', i: ex, a: 300, at: 1 }, { sym: 'BBB', acc: 'c', i: t, a: 900, at: 1 }];
  eq('dividendes : ajoutés aux espèces saisies avant, pas après', E.invCash(st, t, acc, []), 10500);
  delete acc.cash; eq('dividendes : suffisent à suivre les espèces', E.invCash(st, t, acc, []), 800);
};
