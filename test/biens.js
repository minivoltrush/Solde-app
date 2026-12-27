/* Tests de src/calc/biens.js : tableau d'amortissement au centime (différé, plusieurs lignes, remboursement en avance, mensualité changée),
   dettes libres, valeur d'un bien (indice, perte par an, estimation, part), échéance reconnue, total net. */
module.exports = function (E, eq) {
  const d = x => E.toDay(x), t = d('2026-12-08'), sum = (R, k) => R.reduce((s, r) => s + r[k], 0), m = (y, x, dd) => d(y + '-' + String(x).padStart(2, '0') + '-' + String(dd).padStart(2, '0'));
  const ln = (a, r, n, i, o) => Object.assign({ a, r, n, i }, o), immo = o => Object.assign({ id: 'l1', kind: 'immo', name: 'Prêt', good: 'g1', ins: 4250, lines: [ln(17000000, 1.55, 300, d('2021-08-05'))] }, o);
  const st0 = E.blank(t), st = o => Object.assign(E.copy(st0), { monthly: [], goods: [], loans: [] }, o);
  /* le tableau, au centime : capital remboursé = capital emprunté, dernière mensualité ajustée, intérêts connus */
  { const L = immo(), x = E.loanAt(st(), L, t);
    eq('prêt : mensualité', E.loanPay(17000000, 1.55, 300), 68389);
    eq('prêt : reste dû après 65 mensualités', [x.due, x.paid, x.n, E.iso(x.end)].join(), '13853812,65,300,2046-07-05');
    eq('prêt : la mensualité du 5 décembre', [x.last.cap, x.last.int, x.last.ins, x.last.pay].join(), '50429,17960,4250,72639');
    eq('prêt : payé + à payer = tout', [x.P.cap + x.F.cap, x.P.cap + x.due, x.P.ins + x.F.ins].join(), '17000000,17000000,' + 300 * 4250);
    eq('prêt : année par année, au centime', [E.loanYears(x).reduce((s, y) => s + y.cap, 0), E.loanYears(x).reduce((s, y) => s + y.cost, 0)].join(), [17000000, x.P.int + x.F.int + 300 * 4250].join());
    eq('prêt : pas commencé, puis fini', [E.loanAt(st(), L, d('2021-07-01')).due, E.loanAt(st(), L, d('2021-07-01')).paid, E.loanAt(st(), L, d('2046-07-04')).done, E.loanAt(st(), L, d('2046-07-05')).done].join(), '17000000,0,false,true'); }
  { const x = E.loanAt(st(), { id: 'a', lines: [ln(700000, 5.4, 48, d('2025-04-05'))] }, t); eq('crédit auto : reste dû', [x.due, x.next.pay, x.n - x.paid, x.F.int].join(), '412204,16248,27,26472'); }
  /* beaucoup de prêts : la somme du capital fait toujours l'emprunt ; la dernière mensualité ne s'écarte des autres que de l'arrondi au centime de
     chaque mois (un demi pour la mensualité, un demi pour les intérêts), grossi par le taux jusqu'à la fin */
  { let ko = 0; for (const a of [100000, 1234567, 25000000]) for (const r of [0, .9, 3.45, 12, 21]) for (const n of [1, 10, 84, 300]) { const R = E.lineRows(ln(a, r, n, d('2020-01-31')), []); const i = r / 1200, tol = 2 + (i ? (Math.pow(1 + i, n) - 1) / i : n), z = R[R.length - 1]; if (sum(R, 'cap') !== a || z.left !== 0 || (tol < E.loanPay(a, r, n) ? R.length !== n || Math.abs(z.pay - E.loanPay(a, r, n)) > tol : Math.abs(R.length - n) > 1)) ko++; }
    eq('prêt : 60 tableaux tombent juste', ko, 0);
    eq('prêt : le 31 suit la fin du mois', E.lineRows(ln(100000, 0, 3, d('2027-01-31')), []).map(r => E.iso(r.i)).join(), '2027-01-31,2027-02-28,2027-03-31'); }
  /* différé : intérêts payés, ou ajoutés au prêt */
  { const P = E.lineRows(ln(1000000, 2.4, 60, d('2028-10-05'), { df: 24, dt: 'int' }), []), T = E.lineRows(ln(1000000, 2.4, 60, d('2028-10-05'), { df: 24, dt: 'tot' }), []);
    eq('différé partiel : intérêts seuls, capital intact', [P.length, E.iso(P[0].i), P[0].pay, P[23].left, sum(P, 'cap')].join(), '84,2026-10-05,2000,1000000,1000000');
    eq('différé total : rien à payer, le prêt grossit', [T[0].pay, T[23].pay, T[23].left > 1048000, T[23].left < 1050000, sum(T, 'cap')].join(), '0,0,true,true,1000000');
    const x = E.loanAt(st(), { id: 'e', kind: 'etud', lines: [ln(1000000, 2.4, 60, d('2028-10-05'), { df: 24, dt: 'tot' })] }, d('2028-09-20')); eq('différé total : intérêts ajoutés', [x.grow, x.due].join(), [T[23].left - 1000000, T[23].left].join()); }
  /* plusieurs lignes : le taux zéro et le prêt principal, chacun son rythme */
  { const x = E.loanAt(st(), immo({ lines: [ln(15000000, 3.2, 300, d('2024-02-05')), ln(4000000, 0, 120, d('2034-02-05'), { df: 120, dt: 'int' })] }), t);
    eq('deux lignes : total emprunté et mensualité', [x.amt, x.last.pay, x.n].join(), [19000000, E.loanPay(15000000, 3.2, 300) + 4250, 300].join());
    eq('deux lignes : le taux zéro intact pendant son différé', x.due - 4000000 > 13800000 && x.due - 4000000 < 14100000, true); eq('deux lignes : remboursé en entier', x.P.cap + x.F.cap, 19000000); }
  /* remboursement en avance : le même prêt finit plus tôt, ou la mensualité baisse ; une mensualité choisie */
  { const ev = how => immo({ ev: [{ i: d('2026-12-20'), a: 2000000, how }] }), A = E.loanAt(st(), ev('time'), d('2027-01-05')), B = E.loanAt(st(), ev('pay'), d('2027-01-05')), Z = E.loanAt(st(), immo(), d('2027-01-05'));
    eq('en avance : mensualité gardée, fin plus tôt', [A.last.pay, A.end < Z.end - 700, A.P.cap + A.F.cap].join(), '72639,true,17000000');
    eq('en avance : même fin, mensualité plus basse', [E.iso(B.end), B.last.pay < 72639 - 9000, B.P.cap + B.F.cap].join(), '2046-07-05,true,17000000');
    eq('en avance : moins d\'intérêts, encore moins si le prêt raccourcit', A.F.int < B.F.int && B.F.int < Z.F.int, true); eq('en avance : pas compté comme mensualité', [A.paid, A.n < Z.n].join(), '66,true');
    const S = E.loanAt(st(), immo({ ev: [{ i: d('2026-12-20'), a: 0, how: 'set', m: 90000 }] }), d('2027-01-05')); eq('mensualité choisie : le prêt se raccourcit', [S.last.pay, S.end < Z.end - 1500, S.P.cap + S.F.cap].join(), '94250,true,17000000');
    eq('mensualité trop basse : refusée', E.loanRows(immo({ ev: [{ i: d('2026-12-20'), a: 0, how: 'set', m: 5000 }] })), null); eq('mensualité trop basse : reste dû inconnu, rien ne casse', E.loanAt(st(), immo({ ev: [{ i: d('2026-12-20'), a: 0, how: 'set', m: 5000 }] }), t).bad, true);
    const Q = E.loanAt(st(), immo({ ev: [{ i: d('2026-12-01'), a: 99900000, how: 'time' }] }), t); eq('en avance : tout soldé', [Q.due, Q.done, Q.P.cap].join(), '0,true,17000000'); }
  /* votre part d'un prêt à deux */
  { const x = E.loanAt(st(), immo({ part: 50 }), t); eq('à deux : la moitié', [x.due, x.last.pay, x.amt].join(), '6926906,36320,8500000'); }
  /* dette libre : saisie, puis comptée par l'échéance liée */
  { const L = { id: 'p', kind: 'proche', a: 300000, i: d('2026-10-01'), back: [{ i: d('2026-10-01'), a: 120000 }], rule: 'r1' }, s = st({ loans: [L], monthly: [{ id: 'r1', day: 3, amount: -10000, label: 'Remboursement', on: true }] });
    eq('dette libre : sans échéance', E.loanAt(st({ loans: [L] }), L, t).due, 180000); eq('dette libre : l\'échéance la fait baisser', E.loanAt(s, L, t).due, 150000); eq('dette libre : jamais sous zéro', [E.loanAt(s, L, t + 900).due, E.loanAt(s, L, t + 900).done].join(), '0,true'); }
  /* indice : lecture de la réponse, trimestres, bornes */
  { const X = E.ixParse('<Obs TIME_PERIOD="2021-Q3" OBS_VALUE="128.9"/><Obs TIME_PERIOD="2021-Q2" OBS_VALUE="127.3" OBS_STATUS="A"/><Obs TIME_PERIOD="2021-Q4" OBS_VALUE="131.1"/>');
    eq('indice : lu et rangé', [X.f, X.v.join('/')].join(), (2021 * 4 + 1) + ',127.3/128.9/131.1'); eq('indice : trimestre, dernier publié, premier connu', [E.ixAt(X, d('2021-08-10')), E.ixAt(X, d('2026-12-08')), E.ixAt(X, d('1999-01-01'))].join(), '128.9,131.1,127.3');
    eq('indice : trou ou réponse vide refusés', [E.ixParse('TIME_PERIOD="2021-Q1" OBS_VALUE="1" TIME_PERIOD="2021-Q3" OBS_VALUE="1"'), E.ixParse('erreur')].join(), ','); }
  { const X = { f: 2021 * 4 + 1, v: [127.3].concat(Array(20).fill(130), [129.9]) }, g = { id: 'g1', kind: 'home', ty: 'apt', zone: 'ara', i: d('2021-06-15'), v: 18600000, part: 100, est: [] };
    eq('logement : le prix suivi par l\'indice, à 100 € près', E.goodVal(g, t, X).v, 18980000); eq('logement : sans indice, le prix payé', E.goodVal(g, t, null).v, 18600000); eq('logement : le jour de l\'achat, le prix exact', E.goodVal(Object.assign({}, g, { v: 18612345 }), g.i, X).v, 18612345);
    const o = Object.assign({}, g, { est: [{ i: d('2026-11-02'), v: 20000000 }] }); eq('logement : votre estimation l\'emporte, à partir de sa date', [E.goodVal(o, t, X).v, E.goodVal(o, t, X).base.own, E.goodVal(o, d('2026-11-01'), X).base.own].join(), '20000000,true,false');
    eq('zones : 15, deux séries chacune, toutes distinctes d\'écriture', Object.values(E.ZONES).filter(z => z.length === 3 && /^0105670\d\d$|^0105671\d\d$/.test(z[1]) && /^0105670\d\d$|^0105671\d\d$/.test(z[2])).length, 15);
    eq('zones : série et repli dit', [E.zoneSer(g), E.zoneSer({ zone: 'lyon', ty: 'house' }), E.zoneNear({ zone: 'lyon', ty: 'house' }), E.zoneNear(g), E.zoneNear({ zone: 'd75', ty: 'house' }), E.zoneNear({ zone: 'x', ty: 'apt' })].join('|'), '010567129|010567133|Auvergne-Rhône-Alpes||Île-de-France|France hors Île-de-France');
    /* ensemble */
    const s = st({ goods: [g, { id: 'g2', kind: 'car', i: d('2025-03-10'), v: 1450000, loss: 15, est: [] }, { id: 'g3', kind: 'other', i: d('2020-01-01'), v: 80000, part: 50, est: [] }], loans: [immo(), { id: 'l2', kind: 'conso', good: 'g2', lines: [ln(700000, 5.4, 48, d('2025-04-05'))] }, { id: 'l3', kind: 'proche', a: 300000, i: t, back: [{ i: t, a: 120000 }] }] }), G = E.goodsAt(s, t, { '010567129': X });
    eq('ensemble : à vous sur l\'appartement', G.goods[0].net, 18980000 - 13853812); eq('véhicule : 15 % de moins par an', G.goods[1].v, 1090000); eq('autre bien : votre part', G.goods[2].v, 40000);
    eq('ensemble : ce que vous avez, devez, net', [G.have, G.owe, G.net, G.loans.map(x => x.l.id).join()].join(), [18980000 + 1090000 + 40000, 13853812 + 412204 + 180000, 20110000 - 14446016, 'l3'].join()); eq('ensemble : un bien retiré laisse sa dette', E.goodsAt(Object.assign({}, s, { goods: [] }), t, {}).loans.length, 3);
    eq('ensemble : rien', E.goodsAt(E.blank(t), t, {}).net, 0);
    /* la courbe : de l'achat à la fin du prêt, la dette tombe à zéro */
    const C = E.goodCurve(s, g, t, X); eq('courbe : bornes', [E.iso(C.i0), E.iso(C.end), C.val[0][1], C.val[C.val.length - 1][1], C.on[C.on.length - 1][1]].join(), '2021-06-15,2046-07-05,18600000,18980000,18980000');
    eq('courbe : la dette, de l\'emprunt à zéro', [C.due[0][1], C.due.find(x => x[0] === t)[1], C.due[C.due.length - 1][1]].join(), '17000000,13853812,0'); const C2 = E.goodCurve(s, s.goods[1], t, null); eq('courbe : un véhicule continue de baisser', C2.on[12][1] < C2.on[0][1], true);
    eq('courbe : un prêt pris plus tard part de zéro', E.goodCurve(st({ goods: [g], loans: [immo({ lines: [ln(1000000, 2, 60, d('2025-01-05'))] })] }), g, t, X).due[0][1], 0); }
  /* l'échéance de Chaque mois : au centime, proche, prise ailleurs */
  { const M = [{ id: 'a', day: 5, amount: -72639, label: 'Crédit immobilier', on: true }, { id: 'b', day: 2, amount: -72000, label: 'Loyer', on: true }, { id: 'c', day: 5, amount: -72639, label: 'Coupée', on: false }, { id: 'e', day: 5, amount: -72639, label: 'PEA', on: true, dest: 'bourse' }, { id: 'f', day: 9, amount: 72639, label: 'Rentrée', on: true }, { id: 'h', day: 8, amount: -85800, label: 'Taxe foncière', on: true, every: 12, mk: 9 }], s = st({ monthly: M });
    eq('échéance : au centime d\'abord', E.ruleFor(s, 72639, 5, t).map(r => r.id + (r.exact ? '=' : r.near ? '~' : '')).join(), 'a=,b~'); eq('échéance : prise par une autre dette', E.ruleFor(Object.assign({}, s, { loans: [{ id: 'z', rule: 'a' }] }), 72639, 5, t).map(r => r.id).join(), 'b'); eq('échéance : prise par une voiture en location, sauf par la sienne', [undefined, 'z'].map(b => E.ruleFor(Object.assign({}, s, { car: { C: [], L: [{ id: 'z', rule: 'a' }] } }), 72639, 5, t, b).map(r => r.id).join('+')).join(), 'b,a+b'); eq('échéance : sa propre dette ne la prend pas', E.ruleFor(Object.assign({}, s, { loans: [{ id: 'z', rule: 'a' }] }), 72639, 5, t, 'z')[0].id, 'a');
    { const L = immo({}), D0 = E.loanAt(st({ loans: [L] }), L, t).due; eq('indemnité : six mois d\'intérêts, 3 % au plus, votre part, prêt immobilier seul', [E.loanFee(s, L, 1000000, t), E.loanFee(s, Object.assign({}, L, { lines: [Object.assign({}, L.lines[0], { r: 9 })] }), 13000000, t) <= Math.round(17000000 * .03), E.loanFee(s, Object.assign({}, L, { part: 50 }), 1000000, t), E.loanFee(s, Object.assign({}, L, { kind: 'conso' }), 1000000, t), E.loanFee(s, L, 0, t), D0 > 0].join(), '7750,true,3875,0,0,true'); }
    eq('échéance : taxe annuelle ramenée au mois', E.ruleMonth(M[5], t), 7150); eq('bien : échéances à rattacher, probables d\'abord', E.goodRules(Object.assign({}, s, { loans: [{ id: 'z', rule: 'a' }] }), { id: 'g1', rules: [] }).map(r => r.label + (r.guess ? '*' : '')).join(), 'Loyer*,Taxe foncière*'); }
};
