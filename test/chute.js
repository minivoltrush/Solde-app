/* Tests de src/calc/chute.js : une baisse de la Bourse, et le temps pour revenir à la valeur d'aujourd'hui. */
module.exports = function (E, eq) {
  const o = { v: 600478, cash: 0, month: 30000 }, f = E.fall(o, 34);
  eq('chute : valeur au plus bas, perte', [f.low, f.lost].join(), '396315,204163');
  eq('chute : retour avec 300 € par mois, versé d\'ici là', [f.back, f.put].join(), '7,210000');
  eq('chute : le mois du retour, et pas celui d\'avant', [E.fallAt(o, 34, 7, true) >= o.v, E.fallAt(o, 34, 6, true) >= o.v].join(), 'true,false');
  eq('chute : sans rien verser, 5 % par an', [f.alone, E.fallAt(o, 34, f.alone) >= o.v, E.fallAt(o, 34, f.alone - 1) >= o.v].join(), '103,true,false');
  eq('chute : un an à 5 %', E.fallAt({ v: 100000 }, 0, 12), 105000);
  /* les espèces ne baissent pas */
  const c = E.fall({ v: 1000000, cash: 400000, month: 0 }, 50); eq('chute : espèces à l\'abri', [c.low, c.lost, c.back, c.put].join(), '700000,300000,,0');
  eq('chute : tout en espèces, rien ne bouge', JSON.stringify(E.fall({ v: 5000, cash: 5000, month: 100 }, 60)), '{"low":5000,"lost":0,"back":0,"put":0,"alone":0}');
  /* la durée montrée contient toujours le retour ; la baisse la plus forte aussi */
  let ko = 0; for (const v of [20000, 600478, 5000000, 90000000]) for (const month of [0, 2500, 30000, 200000]) for (let p = 5; p <= 60; p++) { const x = { v, cash: Math.round(v * .1), month }, r = E.fall(x, p), b = r.back != null ? r.back : r.alone, n = E.fallSpan(r); if (b == null || b > n * .8 || r.alone < b || r.low + r.lost !== v || E.fallAt(x, p, b, month > 0) < v - 1) ko++; }
  eq('chute : 896 portefeuilles, retour toujours visible et jamais plus tard qu\'en ne versant rien', ko, 0);
  /* plus la baisse est forte, plus le retour est loin */
  let w = -1, bad = 0; for (let p = 5; p <= 60; p++) { const b = E.fall(o, p).back; if (b < w) bad++; w = b; } eq('chute : le retour recule avec la baisse', bad, 0);
  eq('chute : les baisses passées de l\'indice Monde', [10, 20, 34, 40, 56].map(p => E.fallPast(p).n).join(), '7,4,2,1,0');
  eq('chute : chaque baisse passée a été effacée plus vite que l\'hypothèse (la page le dit)', E.FALLS.every(x => x.b < E.fall({ v: 1000000, month: 0 }, x.p).alone), true);
  eq('chute : mars 2020', (s => [s.y, s.m, s.b].join())(E.fallPast(34).same), '2020,2,10'); eq('chute : baisse sans date', E.fallPast(30).same, null);
};
