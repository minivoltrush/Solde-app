/* Solde : le jour réel d'une opération passée. Pur, testé sous Node (test/passees.js).
   Trois jours, souvent le même :
   · prévu : celui de l'échéance, ou celui donné en notant l'opération (over ne le change pas ; ops le rend dans due quand il diffère) ;
   · vu : celui où les soldes saisis la montrent. Au jour prévu si une mise à jour faite ensuite l'a comptée ; au jour de cette mise à jour si elle
     était déjà passée ; au lendemain de celle qui l'a dite « pas encore passée ». Il est donc toujours entre la mise à jour qui la compte et la
     précédente : un cycle terminé, mesuré d'un solde à l'autre, s'y fie (ops, seen) ;
   · réel (over.on, posé seulement s'il diffère du jour vu) : le jour où elle a été faite. D'office, le plus tôt entre le jour vu, celui où l'on a dit
     « c'est passé » et celui donné en la notant après la mise à jour du même jour. Modifiable (realSet), jamais après la mise à jour qui l'a comptée.
   Partout ailleurs que dans ces cycles mesurés, une opération passée est à son jour réel : ops le rend dans i.
   Une dépense de projet compte dans les jours de son projet au jour écrit sur elle (extras[].i), que son propre écran change.
   Dépend de E (engine.js : ops, copy). */
(function (root) {
'use strict';
function makePassed(E) {
/* la paie a son calendrier, le débit de la carte le sien : leur jour ne se change pas ici */
const DATED = ['mensuel', 'exceptionnel', 'move', 'retrait'], REAL_BACK = 62;
/* une mise à jour, le jour today à l'heure at, compte l'opération o (modifie n.over) ; early : cochée « déjà passée » avant son jour */
function realPass(n, o, today, early, at) {
  const w = Object.assign({}, n.over[o.id]); if (early) { w.cancel = true; w.done = true; }
  if (DATED.includes(o.kind)) {
    const seen = Math.min(o.i, today), said = w.on != null ? w.on : w.ok != null ? w.ok : seen;
    if (seen < o.i) { w.i = seen; if (o.dest && at && w.okT == null) w.okT = at; } /* un versement parti en avance : son heure le départage des espèces saisies ce jour-là */
    if (said < seen) w.on = said; else delete w.on;
  }
  if (Object.keys(w).length) n.over[o.id] = w;
}
/* le jour réel choisi pour l'opération id, comptée par la mise à jour du jour c : un nouvel état, null si ce jour n'est pas possible */
function realSet(st, id, i, c) {
  if (!(i <= c && i >= c - REAL_BACK)) return null; const o = E.ops(st, c - REAL_BACK - 40, st.anchor + 1, true, 0, true).find(x => x.id === id); if (!o || !DATED.includes(o.kind)) return null;
  const n = E.copy(st), w = Object.assign({}, (n.over = n.over || {})[id]); delete w.okT; if (i === o.i) delete w.on; else w.on = i;
  if (Object.keys(w).length) n.over[id] = w; else delete n.over[id]; return n;
}
/* Reprise des données d'avant la 4.4.9.3, et d'un PC qui ne connaît pas encore le jour réel ; sans effet une fois faite. Une opération cochée « déjà passée » avant son
   jour rejoint celui de la mise à jour qui l'a cochée (son journal dit early) ; pass garde alors son identifiant (o, 0 : introuvable), et n'est plus relu.
   Une seule fois (st.realV) : une opération notée ou validée après la mise à jour du même jour, repoussée au lendemain pour le calcul, retrouve ce jour. */
function realOld(st) {
  const lab = o => (o.l != null ? o.l : o.label) + ' ' + ((o.a != null ? o.a : o.amount) / 100).toFixed(2), todo = l => (l.early || []).length && Array.isArray(l.pass) ? l.pass.filter(p => p.o == null && l.early.includes(lab(p))) : [];
  if (st.realV && !(st.log || []).some(l => todo(l).length)) return st;
  const n = E.copy(st), L = n.log || []; n.over = n.over || {}; const list = keep => E.ops(n, (L.length ? L[0].i : n.anchor) - 1, n.anchor + 6, keep).filter(o => DATED.includes(o.kind) && o.amount), used = new Set(L.flatMap(l => (l.pass || []).map(p => p.o || p.x)).filter(Boolean)), A = list(true);
  L.forEach(l => todo(l).forEach(p => {
    const o = A.find(x => (p.x ? x.id === p.x : !used.has(x.id)) && (n.over[x.id] || {}).done && x.label === p.l && x.amount === p.a && x.i > l.i && x.i <= l.i + 5); p.o = o ? o.id : 0; if (!o) return;
    used.add(o.id); p.p = o.due != null ? o.due : o.i; n.over[o.id].i = l.i;
  }));
  if (!n.realV) list(true).forEach(o => {
    const w = n.over[o.id]; if (!w || w.on != null) return; if (w.ok != null && w.ok < o.i) { if (w.done || o.i <= n.anchor) w.on = w.ok; return; }
    if (o.kind !== 'mensuel' && o.due != null && o.i === o.due + 1 && L.some(l => l.i === o.due) && !L.some(l => l.i >= o.due && (l.late || []).includes(lab(o)))) w.on = o.due;
  });
  n.realV = 1; return n;
}
return { realPass, realSet, realOld, REAL_BACK, realCan: k => DATED.includes(k) };
}
if (typeof module !== 'undefined') module.exports = makePassed; else Object.assign(root.Engine, makePassed(root.Engine));
})(this);
