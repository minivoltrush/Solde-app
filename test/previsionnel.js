/* Tests de src/calc/previsionnel.js : à recevoir et à débiter. */
module.exports = function (eq) {
  const PV = require('../src/calc/previsionnel.js');
  const r1 = { id: 'r1', mode: 'about', a: 4500, dueI: 100, got: null }, r2 = { id: 'r2', mode: 'range', lo: 30000, hi: 50000, dueI: null, got: null },
    r3 = { id: 'r3', mode: 'sure', a: 60000, dueI: 90, got: { t: 1, a: 60000, i: 95 } }, S = { recv: [r1, r2, r3], pend: [{ a: 3800, done: null }, { a: 6400, done: { i: 3 } }] };
  eq('pv: en attente', PV.rvPend(S).map(r => r.id).join(','), 'r1,r2');
  eq('pv: sans liste', PV.rvPend({}).length, 0);
  eq('pv: milieu de fourchette', PV.rvMid(r2), 40000); eq('pv: montant', PV.rvMid(r1), 4500);
  eq('pv: pas en retard le jour même', PV.rvLate(r1, 100), false); eq('pv: en retard le lendemain', PV.rvLate(r1, 101), true);
  eq('pv: reçue jamais en retard', PV.rvLate(r3, 200), false); eq('pv: sans échéance jamais en retard', PV.rvLate(r2, 1e6), false);
  eq('pv: total', JSON.stringify(PV.rvTot(S, 101)), JSON.stringify({ n: 2, v: 44500, approx: true, late: 1 }));
  eq('pv: environ, écart à 25 % retenu', PV.rvFit(r1, 5000), 5000); eq('pv: environ, écart trop loin', PV.rvFit(r1, 9000), 4500);
  eq('pv: fourchette ramenée dedans', PV.rvFit(r2, 60000), 50000); eq('pv: sûr', PV.rvFit(r3, 1), 60000);
  eq('pv: ressemble (3 € mini)', PV.rvMatch({ mode: 'sure', a: 500 }, 790), true); eq('pv: ne ressemble pas', PV.rvMatch(r1, 6000), false);
  eq('pv: fourchette élargie', PV.rvMatch(r2, 62000), true);
  eq('pv: à débiter', PV.pdTot(S), 3800); eq('pv: à débiter vide', PV.pdTot({}), 0);
};
