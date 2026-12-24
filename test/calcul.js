/* Calculer dans un montant (calc/calcul.js) : le résultat, le texte remis au propre et le curseur. */
module.exports = (E, eq0) => {
  const eq = (n, a, b) => eq0(n, JSON.stringify(a), JSON.stringify(b));
  const C = E.calcul, T = (s, p) => { const r = E.calcTidy(s, p); return r.s + '|' + r.p; }, P = (s, a, b, op) => { const r = E.calcPut(s, a, b, op); return r.s + '|' + r.p; };
  /* un simple nombre : comme avant */
  eq('calcul : un nombre à virgule', C('58,40'), 58.4); eq('calcul : un point, des espaces, un euro', C('1 234.50 €'), 1234.5); eq('calcul : négatif', C('-12,5'), -12.5);
  eq('calcul : virgule seule devant', C(',5'), .5); eq('calcul : virgule en suspens', C('12,'), 12);
  eq('calcul : illisible', ['', '-', ',', 'abc', '1,2,3', null, undefined].map(C).every(Number.isNaN), true);
  /* deux tickets, une note partagée, un chèque */
  eq('calcul : deux tickets', C('42,60 + 18,35'), 60.95); eq('calcul : une note à trois', C('96 ÷ 3'), 32); eq('calcul : trois places', C('12,50 × 3'), 37.5); eq('calcul : un chèque à retirer', C('1 284,30 − 60'), 1224.3);
  eq('calcul : × et ÷ avant + et −', C('10 + 2 × 3 − 8 ÷ 4'), 14); eq('calcul : ÷ puis ×, de gauche à droite', C('100 ÷ 4 × 3'), 75); eq('calcul : − puis −', C('10 − 3 − 2'), 5);
  eq('calcul : signes du clavier', C('10+2*3-8/4'), 14); eq('calcul : part d\'un négatif', C('-10 + 25'), 15); eq('calcul : fois un négatif', C('10 × -2'), -20);
  eq('calcul : pas de poussière de virgule', [C('0,1 + 0,2'), Math.round(C('1,15 × 1,5') * 100), Math.round(C('4,35 × 3') * 100)], [.3, 173, 1305]);
  eq('calcul : signe en suspens, pas encore compté', [C('42,60 + '), C('42,60 + 18,35 × ')], [42.6, 60.95]); eq('calcul : division par zéro', Number.isNaN(C('12 ÷ 0')), true);
  eq('calcul : combien d\'opérations', ['', '12', '-12', '12 + ', '12 + 3', '12 + 3 × 4 −'].map(E.calcOps), [0, 0, 0, 0, 1, 2]);
  /* pendant la frappe */
  eq('frappe : un signe s\'espace, le curseur suit', T('42,60+'), '42,60 + |8'); eq('frappe : le point devient une virgule', T('42.6'), '42,6|4'); eq('frappe : le tiret entre deux nombres', T('58-3'), '58 − 3|6');
  eq('frappe : le tiret devant reste un signe', T('-3'), '-3|2'); eq('frappe : + devant, ignoré', T('+3'), '3|1'); eq('frappe : deux signes, le dernier gagne', T('42 + ×'), '42 × |5');
  eq('frappe : l\'espace effacé efface le signe', T('42,60 +'), '42,60|5'); eq('frappe : lettres et € retirés', T('12 €a'), '12|2'); eq('frappe : au milieu, le curseur reste', T('4 2,60 + 18', 1), '42,60 + 18|1');
  eq('frappe : remis au propre une seule fois', T(E.calcTidy('10+2*3-8/4').s), '10 + 2 × 3 − 8 ÷ 4|18');
  /* les touches de la bande */
  eq('touche : à la fin', P('42,60', 5, 5, '+'), '42,60 + |8'); eq('touche : tout sélectionné, à la fin aussi', P('42,60', 0, 5, '×'), '42,60 × |8'); eq('touche : un signe remplace le précédent', P('42 + ', 5, 5, '÷'), '42 ÷ |5');
  eq('touche : au milieu', P('4260', 2, 2, '−'), '42 − 60|5'); eq('touche : juste avant un signe, il le remplace', P('42 + 6', 2, 2, '×'), '42 × 6|5'); eq('touche : champ vide', [P('', 0, 0, '+'), P('', 0, 0, '−')], ['|0', '-|1']);
};
