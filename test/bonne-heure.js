/* La notification à votre heure (calc/bonne-heure.js). */
module.exports = (E, eq) => {
  const t = E.toDay('2026-12-14'), at = (i, h, m) => { const p = E.parts(i); return new Date(p.y, p.m, p.d, h, m || 0).getTime(); };
  const mk = (H, no) => { const s = E.blank(t); s.notif = Object.assign({}, s.notif, { on: true, hour: 8, minute: 30 }, no); s.log = H.map((h, k) => ({ i: t - H.length + k, at: at(t - H.length + k, h, 15), after: 1, banks: [] })); return s; };
  const soir = [20, 21, 20, 21, 12, 20, 21, 21, 19, 20, 13, 21, 20, 18, 21], r = E.goodHour(mk(soir), t);
  eq('heure : le soir, la notification le matin', [r.n, r.h, r.k, r.cur, r.go].join(), '15,20,11,510,true'); eq('heure : 24 barres', [r.by.length, r.by[20], r.by[21], r.by[3]].join(), '24,5,6,0');
  eq('heure : elle arrive déjà à ce moment-là', (x => [x.far, x.go].join())(E.goodHour(mk(soir, { hour: 21, minute: 0 }), t)), '0,false');
  eq('heure : une heure avant, c\'est bien aussi', (x => [x.far, x.go].join())(E.goodHour(mk(soir, { hour: 19, minute: 0 }), t)), '60,false');
  eq('heure : pas assez de mises à jour', (x => [x.n, x.need, x.go].join())(E.goodHour(mk(soir.slice(0, 7)), t)), '7,5,false');
  eq('heure : à toute heure, rien à proposer', E.goodHour(mk([8, 10, 12, 14, 16, 18, 20, 22, 9, 11, 13, 15, 17, 19]), t).go, false);
  eq('heure : autour de minuit', (x => [x.h, x.k, x.far, x.go].join())(E.goodHour(mk([23, 0, 23, 0, 23, 0, 23, 0, 23, 0, 23, 0, 12], { hour: 1, minute: 30 }), t)), '23,12,30,false');
  eq('heure : rien d\'enregistré', (x => [x.n, x.go].join())(E.goodHour(E.blank(t), t)), '0,false');
  eq('heure : trop vieux, ou reconstitué, ne compte pas', E.goodHour(Object.assign(mk(soir), { log: mk(soir).log.map((l, k) => k % 2 ? Object.assign({}, l, { rec: 1 }) : Object.assign({}, l, { i: t - 200 })) }), t).n, 0);
};
