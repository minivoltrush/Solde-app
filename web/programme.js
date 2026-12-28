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
function progMark(st, t, id, how, at) {
  const x = progOcc(st, t, st.anchor, t + 400).find(o => o.id === id); if (!x || x.state === 'done') return false;
  const o = Object.assign({}, (st.over || {})[id]); delete o.ok; delete o.okT;
  if (how === 'ok') { if (x.i > t) return false; o.ok = t; if (at) o.okT = at; delete o.cancel; }
  else if (how === 'later') { if (x.i > t) return false; o.i = t + 1; if (o.late == null) o.late = x.late != null ? x.late : x.i; delete o.cancel; }
  else if (how === 'skip') o.cancel = true;
  else if (how === 'undo') delete o.cancel;
  else return false;
  st.over = Object.assign({}, st.over, { [id]: o }); return true;
}
/* Arrêter le versement id (modifie st) : gardées, les échéances d'avant la dernière saisie et celles validées depuis. Rend sa règle, null s'il n'existe pas */
function progStop(st, t, id) {
  const r = (st.monthly || []).find(x => x.id === id); if (!r) return null;
  E.ruleStop(r, Math.max(st.anchor, ...progOcc(st, t, st.anchor, t).filter(o => o.rule === id && o.state === 'ok').map(o => o.nominal))); return r;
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
/* L'argent arrivé sur un compte de Bourse (dest = 'i:<id>'), en centimes : virements entre comptes et versements programmés. Un versement
   programmé n'arrive qu'une fois validé (over.ok) ou compté par une mise à jour ; le jour venu sans validation, il n'y est pas encore.
   Rend [{ i, a, at (heure de la validation ou du virement), sure (virement ou validation d'un toucher) }], par jour. */
function invIn(st, t, dest) {
  const out = [], over = st.over || {}, R = {}; (st.monthly || []).forEach(r => { R[r.id] = r; });
  (st.moves || []).forEach(m => { if (m.i > t) return; if (m.to === dest) out.push({ i: m.i, a: m.amount, at: m.t || 0, sure: true }); if (m.from === dest) out.push({ i: m.i, a: -m.amount, at: m.t || 0, sure: true }); });
  if ((st.monthly || []).some(r => r.dest === dest) || (st.extras || []).some(x => x.dest === dest)) E.ops(st, t - 1200, t, true).forEach(e => {
    if (e.dest !== dest) return; const r = R[e.rule], w = over[e.id] || {}; if (r && r.destFrom && e.i < r.destFrom) return;
    if (r && w.ok == null && !w.done && e.i > st.anchor) return;
    out.push({ i: e.i, a: -e.amount, at: w.okT || 0, sure: w.ok != null || !r }); });
  return out.sort((a, b) => a.i - b.i);
}
/* Espèces d'un compte de Bourse, en centimes : ce qui y arrive (invIn, et les dividendes reçus : st.invest.divs) moins les achats, plus les ventes. orders : [{ i, a (négatif : achat,
   frais compris), at }].
   Montant saisi (acc.cash, le jour cashI, à l'heure cashT) : on part de lui, avec ce qui est arrivé ou enregistré après.
   Versements déclarés (acc.dep) : tout depuis le début. Ni l'un ni l'autre : on part de zéro au premier virement ou à la première validation,
   et un achat payé avec un argent inconnu ne passe pas sous zéro. null : rien pour le suivre. FT : invIn, déjà lu jusqu'à t ou plus tard. */
function invCash(st, t, acc, orders, FT) {
  const F = FT ? FT.filter(o => o.i <= t) : invIn(st, t, 'i:' + acc.id), V = (((st.invest || {}).divs) || []).filter(d => d.acc === acc.id && d.i <= t).map(d => ({ i: d.i, a: d.a, at: d.at || 0, sure: true })), sum = L => L.reduce((x, o) => x + o.a, 0), O = orders.filter(o => o.i <= t);
  if (acc.cash != null) { const d = acc.cashI || 0, T0 = acc.cashT || 0, after = o => o.i > d || (T0 && o.at > T0); return Math.max(0, acc.cash + sum(F.filter(after)) + sum(O.concat(V).filter(o => o.i > d || (T0 && o.i === d && o.at > T0)))); }
  if (acc.dep) return Math.max(0, acc.dep + sum(F) + sum(O) + sum(V));
  F.push(...V); F.sort((a, b) => a.i - b.i); const f0 = F.find(o => o.sure); if (!f0) return null;
  return F.filter(o => o.i >= f0.i).map(o => ({ i: o.i, k: 0, a: o.a })).concat(O.filter(o => o.i >= f0.i).map(o => ({ i: o.i, k: 1, a: o.a }))).sort((a, b) => a.i - b.i || a.k - b.k).reduce((c, o) => Math.max(0, c + o.a), 0);
}
/* Argent parti des comptes courants vers un livret ou la Bourse depuis la dernière saisie, déjà compté à l'arrivée mais encore dans les soldes
   saisis (centimes, positif) : le patrimoine le retire des comptes, un virement ne crée pas d'argent. */
function sentOut(st, t) {
  const L = new Set((st.savings || []).map(a => a.id)), I = new Set(((st.invest || {}).accounts || []).map(a => 'i:' + a.id)), over = st.over || {};
  return -E.ops(st, st.anchor, t).filter(e => e.dest && e.amount < 0 && (L.has(e.dest) || (I.has(e.dest) && (!e.rule || (over[e.id] || {}).ok != null)))).reduce((x, e) => x + e.amount, 0) || 0;
}
return { progKind, progPlans, progOcc, progDue, progMark, progStop, progSuggest, invIn, invCash, sentOut };
}
if (typeof module !== 'undefined') module.exports = makeProg; else Object.assign(root.Engine, makeProg(root.Engine));
})(this);
