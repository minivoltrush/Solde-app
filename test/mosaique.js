/* Tests de calc/mosaique.js : l'exemple de l'article, et les cas limites (rien, une valeur, des valeurs nulles). */
module.exports = (E, eq) => {
  const r2 = v => Math.round(v * 100) / 100, Q = E.squarify([6, 6, 4, 3, 2, 2, 1].map((v, k) => ({ id: k, v })), 0, 0, 6, 4);
  eq('mosaïque : première colonne', Q.slice(0, 2).map(r => [r.x, r.y, r.w, r.h].map(r2).join(' ')).join(' | '), '0 0 3 2 | 0 2 3 2');
  eq('mosaïque : surfaces exactes', Q.map(r => r2(r.w * r.h)).join(), '6,6,4,3,2,2,1');
  eq('mosaïque : rien', E.squarify([], 0, 0, 6, 4).length, 0);
  eq('mosaïque : une valeur, tout le cadre ; les nulles écartées', JSON.stringify(E.squarify([{ id: 'a', v: 5 }, { id: 'b', v: 0 }], 0, 0, 6, 4)), JSON.stringify([{ id: 'a', x: 0, y: 0, w: 6, h: 4 }]));
  /* les blocs du patrimoine : familles puis montants, de la plus grosse à la plus petite ; surface = part du total */
  const B = E.blocks([{ id: 'a', g: 'liv', v: 1000 }, { id: 'b', g: 'liv', v: 3000 }, { id: 'c', g: 'cpt', v: 500 }, { id: 'd', g: 'inv', v: 5500 }, { id: 'e', g: 'cpt', v: -200 }], 1.2);
  eq('blocs : total des montants positifs', B.tot, 10000);
  eq('blocs : familles par taille', B.groups.map(g => g.id + ' ' + g.v).join(), 'inv 5500,liv 4000,cpt 500');
  eq('blocs : dans l\'ordre, sans le compte à découvert', B.rects.map(r => r.id + ' ' + r2(r.p)).join(), 'd 55,b 30,a 10,c 5');
  eq('blocs : surface = part', B.rects.every(r => Math.abs(r.w * r.h * 100 - r.p) < .001), true);
  eq('blocs : tout tient dans la boîte', B.rects.every(r => r.x >= -1e-9 && r.y >= -1e-9 && r.x + r.w <= 1 + 1e-9 && r.y + r.h <= 1 + 1e-9), true);
  eq('blocs : rien', JSON.stringify(E.blocks([{ id: 'a', g: 'x', v: 0 }], 1)), JSON.stringify({ tot: 0, groups: [], rects: [], small: [] }));
  /* de très petits montants à côté de gros : pas de bloc illisible, ils passent dans small et restent dans le total */
  const Z = E.blocks([['a', 'liv', 180000], ['b', 'liv', 150000], ['c', 'liv', 1200], ['d', 'cpt', 170000], ['e', 'cpt', 900], ['f', 'cpt', 500], ['g', 'inv', 160000], ['h', 'inv', 800]].map(([id, g, v]) => ({ id, g, v })), 350 / 400, 26 / 400);
  eq('blocs : petits montants à part, du plus gros au plus petit', Z.small.map(o => o.id).join(), 'c,e,h,f');
  eq('blocs : aucun côté sous le minimum', Z.rects.every(r => Math.min(r.w * 350, r.h * 400) >= 26), true);
  eq('blocs : toute la boîte est remplie', Math.round(Z.rects.reduce((s, r) => s + r.w * r.h, 0) * 1e6), 1e6);
  eq('blocs : total et familles comptent les petits', Z.tot + ' ' + Z.groups.map(g => g.v).join(), '663400 331200,171400,160800');
  eq('blocs : un seul montant garde son bloc', E.blocks([{ id: 'a', g: 'x', v: 3 }], .01, .5).rects.length, 1);
};
