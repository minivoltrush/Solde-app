/* Solde : l'épargne programmée. Pur, testé sous Node (test/programme.js).
   Un versement programmé est une échéance de Chaque mois dirigée vers un livret (dest = id du livret) ou un compte de Bourse (dest = 'i:<id>',
   ou 'bourse' sans compte) : le moteur la compte déjà partout (reste à vivre, livret, versements de Bourse, cash flow, bilan). Ici : la liste
   des versements, leurs échéances et leur état, celles à valider, la validation d'un toucher, et ce qu'on peut programmer chaque mois.
   Valider, le jour fait : over[id].ok (le jour de la validation). « Demain » : over[id] = { i: demain, late }, comme « pas encore passée » à
   la mise à jour. « Pas ce mois » : over[id].cancel (ni reste à vivre, ni livret). Seule une échéance d'après la dernière saisie se valide :
   avant, la mise à jour l'a déjà comptée (la décaler la compterait deux fois).
   Dépend de E (engine.js : ops, segs, ruleActive, shapeNext, amtAt, cycleBook, copy ; flux.js : flux). Montants en centimes, jours depuis 1970. */
(function (root) {
'use strict';
function makeProg(E) {
/* Bourse ('i:<id>' ou 'bourse') ou livret (son id) */
const progKind = d => !d ? '' : d === 'bourse' || /^i:/.test(d) ? 'inv' : 'sav';
/* les versements en cours, du jour du mois le plus tôt au plus tard : montant de la prochaine échéance (positif), équivalent mensuel */
function progPlans(st, t) {
  return (st.monthly || []).filter(r => r.dest && E.ruleActive(r)).map(r => {
    const G = E.segs(r), g = G[G.length - 1], ev = g.every || 1, nx = E.shapeNext(g, Math.max(t - 1, (g.from || 0) - 1), 1, st)[0], a = -E.amtAt(r, nx != null ? nx : t);
    return { id: r.id, label: r.label, dest: r.dest, kind: progKind(r.dest), sym: r.sym || '', day: g.day, ap: !!g.ap, every: ev, a, month: Math.round(a / ev), next: nx != null ? nx : null };
  }).filter(p => p.a > 0).sort((x, y) => x.day - y.day || x.label.localeCompare(y.label));
}
/* Les échéances des versements dans ]from, to], sautées comprises, avec leur état : skip (pas ce mois), done (comptée par une mise à jour,
   ou débitée en avance), ok (validée), due (à valider : passée depuis la dernière saisie), next (à venir). */
function progOcc(st, t, from, to) {
  const over = {}, ids = new Set((st.monthly || []).filter(r => r.dest).map(r => r.id));
  Object.keys(st.over || {}).forEach(k => { const o = st.over[k]; over[k] = o && o.cancel && !o.done ? Object.assign({}, o, { cancel: false }) : o; });
  return E.ops(Object.assign({}, st, { over }), from, to, true).filter(o => o.kind === 'mensuel' && ids.has(o.rule) && o.amount < 0).map(o => {
    const w = (st.over || {})[o.id] || {}, state = w.cancel ? (w.done ? 'done' : 'skip') : w.ok != null ? 'ok' : o.i <= st.anchor ? 'done' : o.i <= t ? 'due' : 'next';
    return { id: o.id, rule: o.rule, label: o.label, dest: o.dest, kind: progKind(o.dest), i: o.i, nominal: o.nominal, a: -o.amount, late: o.late != null ? o.late : null, okI: w.ok != null ? w.ok : null, state };
  });
}
/* à valider : passées depuis la dernière saisie (deux mois au plus), ni validées ni sautées */
const progDue = (st, t) => progOcc(st, t, Math.max(st.anchor, t - 62), t).filter(o => o.state === 'due');
/* Valider une échéance (how : 'ok' fait, 'later' demain, 'skip' pas ce mois, 'undo' retour à « à valider »). Modifie st.over ; rend faux si
   l'échéance n'est pas (ou plus) d'après la dernière saisie. */
function progMark(st, t, id, how) {
  const x = progOcc(st, t, st.anchor, t + 400).find(o => o.id === id); if (!x || x.state === 'done') return false;
  const o = Object.assign({}, (st.over || {})[id]); delete o.ok;
  if (how === 'ok') { if (x.i > t) return false; o.ok = t; delete o.cancel; }
  else if (how === 'later') { if (x.i > t) return false; o.i = t + 1; if (o.late == null) o.late = x.late != null ? x.late : x.i; delete o.cancel; }
  else if (how === 'skip') o.cancel = true;
  else if (how === 'undo') delete o.cancel;
  else return false;
  st.over = Object.assign({}, st.over, { [id]: o }); return true;
}
/* Combien programmer chaque mois, en plus de ce qui l'est déjà : la moitié de ce qui reste libre sur un mois type (l'autre moitié pour
   l'imprévu), sans dépasser ce que le compte a vraiment gardé, en médiane, sur les trois derniers cycles complets (versements vers
   l'épargne comptés comme gardés). Arrondi aux 10 € inférieurs. opt : { abos, except (id d'un versement qu'on modifie : compté comme libre) }.
   Rend { amt, free, kept (null sans deux cycles connus), n }. */
function progSuggest(st, t, opt) {
  opt = opt || {}; let s = st;
  if (opt.except) { s = E.copy(st); s.monthly = s.monthly.filter(r => r.id !== opt.except); }
  const F = E.flux(s, t, 'type', { abos: opt.abos }), free = (F.use.find(g => g.k === 'free') || {}).a || 0;
  const P = (st.pay.list || []).map(p => p.i).filter(i => i <= t).sort((a, b) => a - b), K = [];
  for (let j = Math.max(1, P.length - 3); j < P.length; j++) { const b = E.cycleBook(st, P[j - 1], P[j] - 1); if (b.kept != null && b.n) K.push(b.kept); }
  const med = K.length >= 2 ? K.slice().sort((a, b) => a - b)[Math.floor((K.length - 1) / 2)] : null;
  const raw = Math.max(0, Math.min(free / 2, med != null ? med : Infinity));
  return { amt: Math.floor(raw / 1000) * 1000, free, kept: med, n: K.length };
}
return { progKind, progPlans, progOcc, progDue, progMark, progSuggest };
}
if (typeof module !== 'undefined') module.exports = makeProg; else Object.assign(root.Engine, makeProg(root.Engine));
})(this);
