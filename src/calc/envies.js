/* Solde : les envies et leur réserve. Pur, testé sous Node (test/envies.js).
   Une envie est un achat qui peut attendre (une machine à café) : un nom, un prix. L'app dit à quelle paie il devient possible, et met une part de
   côté à chaque paie d'ici là.
   Règle : la réserve ne bouge aucun argent. Elle est seulement retirée du reste à vivre (E.held, lue par summary, engine.js), et seulement si
   l'utilisateur le veut (settings.mix.env, l'interrupteur « Vos envies » de Composer) : le solde, l'historique, le cash flow et le patrimoine n'en
   savent rien. L'achat, lui, devient une opération exceptionnelle et libère sa part.
   La place (enPlace) : ce qui peut quitter le compte pour de bon à partir d'une paie, sans passer sous le montant à garder dans l'année qui
   suit, au rythme réel et avec toutes les échéances connues. Une envie est possible à la première paie où la place, moins une marge de prudence
   (z écarts types de vos dépenses d'ici là), couvre son prix et celui des envies d'avant. Une envie hors de portée n'arrête pas les suivantes.
   st.envies = { list : [{ id, name, ico, a (prix), at, due (date annoncée, null si pas d'ici un an), ok (jour où la somme est là), mute }], dans
   l'ordre d'ajout ; log : [{ i, a, k }], les mouvements passés de la réserve, une seule pour toutes les envies (k : dep, part, rep) ;
   plan : [{ i, a }], les parts des paies à venir, refaites à chaque enregistrement (enKeep) ; cyc : la paie déjà servie ; past : les achats faits }.
   Options o, données par l'interface : { pace : dépense par jour retenue (la plus chère du budget et du rythme réel), floor : à garder, z,
   sd : écart type par jour, pend : déjà payé mais pas encore débité }.
   Dépend de E (engine.js : project, paydays, lastPay, dailyAvg, wdShare, copy ; programme.js : progOcc, pour enOld). Centimes, jours depuis 1970. */
(function (root) {
'use strict';
function makeEnvies(E) {
const sum = L => (L || []).reduce((t, x) => t + x.a, 0), eur = v => Math.floor(v / 100) * 100;
/* au-delà de 50 € de manque, la réserve baisse d'elle-même (sous ce seuil, la part suivante rattrape) */
const EN_TOL = 5000;

/* ---------- La place ---------- */
/* Douze cycles de paie au rythme retenu : C = [{ k, i : jour où il s'ouvre, x1 : la veille de la paie suivante, eve : solde ce jour-là,
   room : la place, sure : la place, marge déduite }] ; floor : gardé sur le compte */
function enPlace(st, t, o) {
  const a = Math.max(t, st.anchor), pays = E.paydays(st, a + 440).filter(p => p.i > a).slice(0, 12), last = pays[pays.length - 1].i - 1, P = E.project(st, last), V = {};
  let more = o.pend || 0; V[st.anchor] = P.v[st.anchor] - more;
  for (let i = st.anchor + 1; i <= last; i++) { const d = E.dailyAvg(st, i); if (d > 0) more += Math.max(0, o.pace - d) * E.wdShare(st, i); V[i] = P.v[i] - Math.round(more); }
  const save = st.saving || 0, floor = Math.max(o.floor || 0, save), from = a === st.anchor ? a : a - 1;
  const C = pays.map((p, k) => { const x0 = k ? pays[k - 1].i : from, x1 = p.i - 1; let low = Infinity; for (let i = x0; i <= x1; i++) low = Math.min(low, V[i]); return { k, i: k ? x0 : t, x1, low, eve: V[x1] }; });
  let m = Infinity; for (let k = C.length - 1; k >= 0; k--) { const c = C[k]; m = Math.min(m, c.low); c.room = Math.floor(m - floor); c.sure = c.room - (o.z || 0) * (o.sd || 0) * Math.sqrt(Math.max(0, c.x1 - a)); }
  return { t, C, floor, save };
}
/* première paie, à partir de from, où la place couvre le cumul g ; null si aucune dans l'année */
function enReady(C, g, from) { for (let k = from || 0; k < C.length; k++) if (C[k].sure >= g) return k; return null; }
/* Les parts, aussi égales que possible, de la paie from à la paie k, jamais plus que la place (la corde tendue sous les places), en euros
   entiers sauf la dernière. r0 : déjà réservé. Rend [{ k, i, a : la part, r : le cumul }]. */
function enParts(C, k, g, r0, from) {
  const R = []; let at = (from || 0) - 1, cur = r0 || 0;
  while (at < k) {
    let b = null; for (let j = at + 1; j <= k; j++) { const cap = j === k ? g : Math.max(cur, Math.min(g, C[j].room)), s = (cap - cur) / (j - at); if (!b || s < b.s + 1e-9) b = { j, s, cap }; }
    for (let j = at + 1; j <= b.j; j++) R[j] = j === k ? g : Math.max(R[j - 1] || r0 || 0, eur(cur + b.s * (j - at)));
    cur = b.j === k ? g : b.cap; at = b.j;
  }
  const out = []; for (let j = from || 0; j <= k; j++) out.push({ k: j, i: C[j].i, a: R[j] - (j > (from || 0) ? R[j - 1] : r0 || 0), r: R[j] });
  return out;
}

/* ---------- Où en sont les envies ---------- */
/* H, déjà réservé ; Q : chaque envie avec sa part (got), ses bornes dans la réserve (g0, g1), la paie où elle est possible (k) et, hors de
   portée (k null, rangée après les autres), ce qui manque au mieux dans l'année (miss) ; S : les parts à venir ; start : 0 si la part de ce
   cycle reste à prendre ; wait : la paie est passée mais pas encore saisie, la part prévue en tient lieu.
   Une date annoncée (due) ne recule que si, au rythme retenu, la place n'y est plus ; la marge de prudence ne sert qu'à annoncer.
   q : { first : première part de la réserve, now : tout prendre ce cycle } */
function enPlan(st, t, o, q) {
  q = q || {}; const V = st.envies || {}, { C, save } = enPlace(st, t, o), lp = E.lastPay(st, t);
  const fresh = V.cyc == null || lp - V.cyc > 12, wait = fresh && !q.first && !q.now && st.anchor < lp, start = q.now || (fresh && !wait) ? 0 : 1;
  const H = sum(V.log) + (wait ? sum((V.plan || []).filter(x => x.i <= t)) : 0), Q = [], far = []; let g = 0, last = start;
  (V.list || []).forEach(e => {
    const g1 = g + e.a; if (H >= g1) { Q.push({ e, g0: g, g1, full: true, k: 0 }); g = g1; return; }
    const r = enReady(C, g1, start); let k = r == null ? null : Math.max(r, last);
    if (e.due != null) { const s = Math.max(last, e.due <= t ? 0 : C.reduce((m, c) => c.i <= e.due + 5 ? c.k : m, 0)); if ((k == null || k > s) && C[s].room >= g1) k = s; }
    if (k == null) { far.push({ e, full: false, k: null, miss: Math.ceil(Math.min(...C.slice(start).map(c => g1 - c.sure)) / 100) * 100 }); return; }
    Q.push({ e, g0: g, g1, full: false, k }); g = g1; last = k;
  });
  far.forEach(x => { x.g0 = g; g += x.e.a; x.g1 = g; Q.push(x); });
  Q.forEach(x => { x.got = Math.max(0, Math.min(x.e.a, H - x.g0)); });
  const J = [], S = []; Q.forEach(x => { if (x.full || x.k == null || H >= x.g1) return; const l = J[J.length - 1]; if (l && l.k === x.k) l.g = x.g1; else J.push({ k: x.k, g: x.g1 }); });
  let r = H, f = start; J.forEach(x => { S.push(...enParts(C, x.k, x.g, r, f)); r = x.g; f = x.k + 1; });
  return { t, C, save, lp, H, start, wait, Q, S };
}
/* les parts à venir d'une envie, dans l'ordre : [{ i, a }] */
function enShare(X, id) { const q = X.Q.find(x => x.e.id === id), al = c => Math.max(0, Math.min(q.e.a, c - q.g0)); let c = X.H; return X.S.map(s => { const a = al(s.r) - al(c); c = s.r; return { i: s.i, a }; }).filter(s => s.a > 0); }

/* ---------- La réserve au fil des paies ---------- */
const enSet = st => { const V = st.envies = st.envies || {}; ['list', 'log', 'plan', 'past'].forEach(k => { V[k] = V[k] || []; }); return V; };
/* Les données de la 4.3.19 (test) : les versements et montants par jour réduits pour une envie retrouvent leur valeur, sauf ce que l'utilisateur a
   changé depuis ; les dépenses étalées, la file et ses avances sont oubliées. Sans effet ensuite. */
function enOld(st, t) {
  const V = st.envies; if (!V) return; ['fix', 'early', 'hold'].forEach(k => delete V[k]);
  (V.list || []).concat(V.past || []).forEach(e => {
    const w = e.way; ['way', 'say', 'was'].forEach(k => delete e[k]); if (!w) return;
    if (w.w === 'vers' && Object.keys(w.set || {}).length) { const L = E.progOcc(st, t, st.anchor, t + 440); st.over = Object.assign({}, st.over); Object.keys(w.set).forEach(k => { const x = L.find(z => z.id === k), v = st.over[k]; if (!x || !v || v.amount !== w.set[k] || (x.state !== 'next' && x.state !== 'due')) return; const c = Object.assign({}, v); delete c.amount; if (Object.keys(c).length) st.over[k] = c; else delete st.over[k]; }); }
    if (w.w === 'jour') { st.weekDly = Object.assign({}, st.weekDly); (w.weeks || []).forEach(m => { const x = st.weekDly[m]; if (m > E.weekMon(t) && x && x.en === e.id && x.a === w.to) delete st.weekDly[m]; }); }
  });
}
/* Tient la réserve à jour, à chaque enregistrement (modifie st) : à la première mise à jour des soldes qui suit une paie, la part du cycle est
   prise, recalculée sur les vrais soldes ; les parts à venir et les dates sont refaites. Quand ce qu'il restera la veille de la paie ne la couvre
   plus, à plus de 50 € et sur des soldes de trois jours au plus, elle baisse de ce qui manque : une envie ne met jamais un cycle dans le rouge.
   Rend { part : prise à l'instant, cut : rendue, late : [{ id, name, to }] dates qui reculent }, null sans envie. Refaite sans effet si rien n'a changé. */
function enKeep(st, t, o, q) {
  if (!st.envies) return null; const V = enSet(st); q = q || {}; enOld(st, t);
  if (!V.list.length) { V.log = []; V.plan = []; delete V.cyc; return null; }
  const ev = { part: 0, cut: 0, late: [] }, over = sum(V.log) - sum(V.list); if (over > 0) V.log.push({ i: t, a: -over, k: 'rep' });
  let X = enPlan(st, t, o, q);
  if (!X.wait && X.H > 0 && t - st.anchor <= 3) { const m = Math.ceil((X.H + X.save - X.C[0].eve) / 100) * 100; if (m > EN_TOL) { ev.cut = Math.min(X.H, m); V.log.push({ i: t, a: -ev.cut, k: 'rep' }); X = enPlan(st, t, o, q); } }
  const took = X.start === 0, s0 = X.S.find(s => s.k === 0);
  if (took) { if (s0 && s0.a) { V.log.push({ i: q.first || q.now ? t : X.lp, a: s0.a, k: q.first || q.now ? 'dep' : 'part' }); ev.part = s0.a; } V.cyc = X.lp; }
  /* dates lues une fois la part prise : enregistrer à nouveau, sans rien de neuf, ne les change pas */
  const Y = took ? enPlan(st, t, o) : X; V.plan = (X.wait ? V.plan.filter(x => x.i <= t) : []).concat(Y.S.filter(s => s.k > 0 && s.a > 0).map(s => ({ i: s.i, a: s.a })));
  Y.Q.forEach(x => { const e = x.e, was = e.due; if (x.full && !X.wait) { if (e.ok == null) e.ok = t; e.due = e.ok; } else { delete e.ok; e.due = x.k == null ? null : Y.C[x.k].i; if (was != null && (e.due == null || e.due > was + 5)) ev.late.push({ id: e.id, name: e.name, to: e.due }); } });
  return ev;
}
/* une envie quitte la liste : sa part (ses bornes dans la réserve) part avec elle ; la part prévue d'une paie passée mais pas saisie est d'abord prise */
function enOut(st, t, id, o) {
  const V = enSet(st), P = V.plan.filter(p => p.i <= t), q = enPlan(st, t, o).Q.find(x => x.e.id === id), al = c => Math.max(0, Math.min(q.e.a, c - q.g0));
  if (P.length) { V.log = V.log.concat(P.map(p => ({ i: p.i, a: p.a, k: 'part' }))); V.plan = V.plan.filter(p => p.i > t); V.cyc = E.lastPay(st, t); }
  let c = 0; V.log = V.log.map(m => { const b = al(c); c += m.a; return Object.assign({}, m, { a: m.a - (al(c) - b) }); }).filter(m => m.a); V.list = V.list.filter(e => e !== q.e); return q;
}
/* C'est acheté : la part de l'envie quitte la réserve, l'achat entre dans les opérations (x : { id, i }) sauf s'il est déjà dans les soldes saisis
   (x : null). day : le jour de l'achat, pour la liste des achats (x.i peut être plus tard : une opération compte après la dernière saisie). */
function enBuy(st, t, id, price, x, o, day) {
  const V = enSet(st); if (!V.list.some(e => e.id === id)) return null; const { e, got } = enOut(st, t, id, o);
  if (x) st.extras = st.extras.concat({ id: x.id, i: x.i, amount: -price, label: e.name, dest: '' });
  V.past = V.past.concat({ id: e.id, name: e.name, ico: e.ico, a: e.a, paid: price, i: day != null ? day : t }).slice(-600);
  enKeep(st, t, o); return { got, e };
}
/* supprimer : sa part revient au reste à vivre ; rend ce montant */
function enDrop(st, t, id, o) { if (!enSet(st).list.some(e => e.id === id)) return 0; const { got } = enOut(st, t, id, o); enKeep(st, t, o); return got; }
/* ajoute une envie, ou change son nom, son émoji ou son prix (e.id connu). La première part est prise aussitôt, tout si l'achat est déjà possible */
function enAdd(st, t, e, o) {
  const V = enSet(st), old = V.list.find(x => x.id === e.id), x = old || { id: e.id, at: t }, same = !!old && old.a === e.a; Object.assign(x, { name: e.name, ico: e.ico, a: e.a }); if (same) return enKeep(st, t, o); if (!old) V.list.push(x); delete x.due; delete x.ok;
  const first = !sum(V.log); if (first) delete V.cyc; return enKeep(st, t, o, { first, now: enPlan(st, t, o, { now: true }).Q.find(z => z.e === x).k === 0 });
}
return { enPlace, enReady, enParts, enPlan, enShare, enOld, enKeep, enBuy, enDrop, enAdd, EN_TOL };
}
if (typeof module !== 'undefined') module.exports = makeEnvies; else Object.assign(root.Engine, makeEnvies(root.Engine));
})(this);
