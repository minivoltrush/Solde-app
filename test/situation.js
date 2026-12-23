/* Changer de situation (calc/situation.js) : le mois type avant et après, au centime. Lancé par test/run.js. */
'use strict';
module.exports = (E, eq) => {
  const t = E.toDay('2026-12-08'), st = E.blank(t); st.pay = { day: 27, salary: 185000, list: [], status: '' }; st.daily = { on: true, amount: 1500 };
  st.monthly = [{ id: 'l', day: 5, amount: -62000, label: 'Loyer', on: true }, { id: 'a', day: 10, amount: -36000, label: 'Assurance auto', on: true, every: 12, mk: 2026 * 12 + 9 }, { id: 'n', day: 3, amount: -1399, label: 'Vidéo', on: true, abo: true }, { id: 'p', day: 2, amount: -5000, label: 'Vers LEP', on: true, dest: 's1' }, { id: 'r', day: 8, amount: 4000, label: 'Aide', on: true }, { id: 'x', day: 8, amount: -9000, label: 'Coupée', on: false }];
  const before = JSON.stringify(st), vie = Math.round(1500 * 365 / 12), free = 189000 - 62000 - 3000 - 1399 - 5000 - vie, F = E.fluxType(st, t, {});
  const Z = E.situation(st, t, null); eq('situation : sans changement, le mois type des deux côtés', [Z.now.free, Z.next.free, Z.d, Z.n, Z.months].join(), [free, free, 0, 0, 0].join());
  eq('situation : le libre du cash flow', Z.now.free, F.use.find(g => g.k === 'free').a); eq('situation : familles', [Z.now.fam.fixe, Z.now.fam.abo, Z.now.fam.vie, Z.now.fam.sav, Z.now.fam.inv].join(), [65000, 1399, vie, 5000, 0].join());
  const X = E.situation(st, t, { ch: { l: 80000, a: 0, pay: 210000, vie: 1200, parti: 5 }, add: [{ id: 'n1', l: 'Parking', a: -7000 }, { id: 'n2', l: 'Prime', a: 5000 }], cost: 160000 }), v2 = Math.round(1200 * 365 / 12);
  eq('situation : tout ensemble', X.next.free, 210000 + 4000 + 5000 - 80000 - 1399 - 5000 - v2 - 7000); eq('situation : écart', X.d, X.next.free - free); eq('situation : l\'aujourd\'hui ne bouge pas', X.now.free, free); eq('situation : ligne effacée ignorée', X.n, 6);
  eq('situation : dépense de départ, arrondie au mois du dessus', X.months, Math.ceil(160000 / X.next.free)); eq('situation : quotidien par jour', [X.lines.find(x => x.id === 'vie').dayA, X.lines.find(x => x.id === 'vie').dayB].join(), '1500,1200');
  eq('situation : même montant, pas un changement', E.situation(st, t, { ch: { l: 62000 } }).n, 0); const N = E.situation(st, t, { ch: { pay: 50000 }, cost: 100 }); eq('situation : plus de sorties que de rentrées', [N.next.free < 0, N.months].join(), 'true,'); eq('situation : rien n\'est écrit', JSON.stringify(st), before);
  eq('situation : application vide', E.situation(E.blank(t), t, {}).next.free <= 0, true);
};
