/* Tests de src/calc/chute.js : une crise en Bourse, étalée dans le temps, avec et sans versements. */
module.exports = function (E, eq) {
  const o = { v: 600478, month: 30000 }, c = { p: 30, d: 12, r: 6 }, x = E.crisis(o, c), near = (a, b, e) => Math.abs(a - b) <= (e || 1);
  /* le marché */
  eq('crise : le marché aujourd\'hui, à la moitié, au plus bas, un an après', [0, 6, 12, 24].map(n => E.crLevel(c, n).toFixed(4)).join(), '1.0000,0.8367,0.7000,0.7420');
  eq('crise : une chute en un mois', [1, 13].map(n => E.crLevel({ p: 34, d: 1, r: 6 }, n).toFixed(4)).join(), '0.6600,0.6996');
  /* la règle : un versement n'est jamais un gain */
  eq('crise : marché immobile, verser ne fait rien gagner', E.crPath(o, { p: 0, d: 1, r: 0 }, 240).every(([v, put]) => near(v, put, .01)), true);
  eq('crise : ce qui a été mis, un an plus tard', E.crPath(o, c, 12)[12][1], 600478 + 12 * 30000);
  /* au plus bas : le calcul fermé d'une suite géométrique */
  { const q = Math.pow(.7, 1 / 12), w = 600478 * .7 + 30000 * (1 - Math.pow(q, 12)) / (1 - q); eq('crise : perte au plus bas, sans et avec versements', [x.low.a, near(x.low.w, w - 600478 - 360000)].join(), Math.round(-600478 * .3) + ',true'); }
  eq('crise : en versant, plus d\'euros perdus au plus bas, mais un moindre %', x.low.w < x.low.a && x.low.wp > x.low.ap, true);
  /* la perte rattrapée : ce mois-là, et pas celui d'avant */
  { const L = E.crPath(o, c, 200), g = n => L[n][0] - L[n][1]; eq('crise : avec versements, le mois où la perte est rattrapée', [x.back.w, g(x.back.w) >= -.5, g(x.back.w - 1) < 0].join(), '48,true,true');
    eq('crise : le marché est alors encore sous son niveau', near(x.mk, (1 - L[x.back.w][2]) * 100, .001) && x.mk > 10, true); }
  eq('crise : sans versement, le temps que le marché revienne', x.back.a, 12 + Math.ceil(12 * Math.log(1 / .7) / Math.log(1.06)));
  /* dans 10 ans : la crise a un coût, versements ou pas */
  eq('crise : dans 10 ans, sans versement', [x.end.a, x.end.a0].join(), [Math.round(600478 * (.7 * Math.pow(1.06, 9) - 1)), Math.round(600478 * (Math.pow(1.06, 10) - 1))].join());
  eq('crise : elle coûte toujours quelque chose', x.end.w < x.end.w0 && x.end.a < x.end.a0, true);
  /* sans versement prévu, les deux cas se confondent */
  { const y = E.crisis({ v: 600478, month: 0 }, c); eq('crise : rien de versé, un seul constat', [y.low.w === y.low.a, y.back.w === y.back.a, y.end.w === y.end.a, Math.round(y.mk)].join(), 'true,true,true,0'); }
  /* partout : verser ne retarde jamais, ne cache jamais la perte, et une chute plus forte ou une reprise plus lente ne rend jamais service */
  let ko = 0, n = 0; const later = (a, b) => (a == null ? 1e9 : a) >= (b == null ? 1e9 : b);
  for (const v of [5000, 600478, 90000000]) for (const month of [0, 2500, 200000]) for (const d of [1, 12, 36, 120]) for (const r of [0, 1, 6, 20]) { let was = null;
    for (let p = 5; p <= 80; p += 5) { const y = E.crisis({ v, month }, { p, d, r }), s = E.crisis({ v, month }, { p, d, r: r + 2 }); n++;
      if (!later(y.back.a, y.back.w) || y.low.w >= 0 || y.low.w > y.low.a || (y.back.w != null && y.back.w <= d) || (was && !later(y.back.w, was.back.w)) || (was && !later(y.back.a, was.back.a)) || !later(y.back.w, s.back.w) || y.end.w > y.end.w0 || (!month && y.back.w !== y.back.a)) ko++; was = y; } }
  eq('crise : ' + n + ' crises, constats cohérents', [n, ko].join(), '2304,0');
  /* un marché qui ne remonte pas (0 % par an) : la perte reste, versements ou pas ; elle ne bouge plus une fois le plus bas passé */
  { const y = E.crisis(o, { p: 30, d: 12, r: 0 }); eq('crise : sans reprise, jamais rattrapée', [y.back.w, y.back.a, y.mk, near(y.end.w, y.low.w), y.end.a === y.low.a].join(), ',,,true,true'); }
  /* un autre horizon que 10 ans, pour une crise longue */
  { const k = { p: 65, d: 102, r: 6 }, y = E.crisis(o, k, 240), L = E.crPath(o, k, 240); eq('crise : le constat à 20 ans', [y.end.w, y.end.a, E.crisis(o, k).end.a].join(), [Math.round(L[240][0] - L[240][1]), Math.round(600478 * (.35 * Math.pow(1.06, 138 / 12) - 1)), Math.round(600478 * (.35 * Math.pow(1.06, 18 / 12) - 1))].join()); }
  eq('crise : plus de 50 ans, pas de date', E.crisis({ v: 600478, month: 0 }, { p: 60, d: 36, r: 1 }).back.a, null);
  /* les vraies crises, citées à l'écran */
  eq('crise : les vraies, de la plus ancienne à la plus récente', E.CRISES.map(k => [k.k, k.p, k.d, k.b, E.crRate(k).toFixed(1)].join(' ')).join(' | '), '2000 59 30 144 7.7 | 2008 55 21 58 18.0 | 2020 34 1 10 64.6 | 2025 21 2 7 49.8');
  eq('crise : toutes effacées plus vite qu\'à 6 % par an (l\'Aide le dit)', E.CRISES.every(k => k.d + k.b < E.crisis({ v: 1000000, month: 0 }, { p: k.p, d: k.d, r: 6 }).back.a), true);
};
