/* Dates marquantes (calc/dates-marquantes.js) : rythme du patrimoine avant et depuis une date, sans se faire piéger par la paie. */
module.exports = (E, eq) => {
  const D = s => E.toDay(s), near = (n, a, b, tol) => eq(n + ' (' + a + ')', Math.abs(a - b) <= tol, true);
  /* une paie de 2 000 € tous les 30 jours, 60 € dépensés par jour, puis 50 € : +200 €, puis +500 € par 30 jours */
  const d0 = D('2025-06-01'), cut = D('2026-03-01'), t = D('2026-12-08');
  const make = ph => { const M = {}; let v = 300000; for (let d = d0; d <= t; d++) { if ((d - d0 + ph) % 30 === 0) v += 200000; v -= d < cut ? 6000 : 5000; M[d] = v; } return L => L.map(d => M[d]); };
  const want1 = 20000 / 30 * 365.25 / 12, want2 = 50000 / 30 * 365.25 / 12;
  [0, 7, 15, 29].forEach(ph => { const R = E.markPace(cut, d0, t, make(ph)); near('avant, paie décalée de ' + ph + ' j', R.before.m, want1, 60); near('depuis, paie décalée de ' + ph + ' j', R.after.m, want2, 60); });
  const R = E.markPace(cut, d0, t, make(3));
  eq('avant : du début du suivi à la veille', R.before.from + '|' + R.before.to, d0 + '|' + (cut - 1));
  eq('depuis : du jour même à aujourd\'hui', R.after.from + '|' + R.after.to, cut + '|' + t);
  eq('avant : un an au plus', E.markPace(d0 + 500, d0, t, make(0)).before.from, d0 + 500 - 365);
  /* recul trop court : rien, et le jour où l'on saura */
  const S1 = E.markPace(t - 58, d0, t, make(0)), S2 = E.markPace(t - 59, d0, t, make(0));
  eq('59 jours : pas encore', S1.after, null); eq('le jour où l\'on saura', S1.ready, t + 1); eq('60 jours : oui', !!S2.after, true); eq('avant déjà connu', !!S1.before, true);
  eq('suivi trop court avant', E.markPace(d0 + 59, d0, t, make(0)).before, null); eq('assez de suivi avant', !!E.markPace(d0 + 60, d0, t, make(0)).before, true);
  const L = E.markPace(d0 - 1, d0, t, make(0)); eq('date d\'avant le suivi', L.late, true); eq('rien à comparer', L.before === null && L.after === null, true);
  eq('cours pas encore chargés', E.markPace(cut, d0, t, () => null).after, null);
  /* un gros achat le jour même : la marche ne compte pas dans le rythme d'après */
  const buy = L2 => make(0)(L2).map((v, k) => L2[k] >= cut ? v - 120000 : v);
  near('gros achat : le rythme d\'après n\'en tient pas compte', E.markPace(cut, d0, t, buy).after.m, want2, 60);
  /* le point sur la courbe */
  eq('point entre deux jours', JSON.stringify(E.markSpot([10, 20, 30], [100, 200, 100], 15)), '{"k":0.5,"v":150}');
  eq('point sur le dernier jour', JSON.stringify(E.markSpot([10, 20, 30], [100, 200, 100], 30)), '{"k":2,"v":100}');
  eq('point hors de la courbe', E.markSpot([10, 20], [1, 2], 9), null); eq('courbe vide', E.markSpot([], [], 9), null);
};
