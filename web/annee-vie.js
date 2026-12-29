/* Solde : « Votre année », la vie de tous les jours : les voyages et projets, les paies et ce qui en est gardé, ce que devient l'argent, les plus
   grosses dépenses, les semaines, le solde et les dates qui comptent. Pur, testé sous Node (test/annee-vie.js, sur l'année fictive de
   test/annee-etat.js). Les cartes : patrimoine/annee-vie.js ; le patrimoine de l'année : annee.js.
   Règles : rien n'est estimé à part, chaque chiffre est celui d'une page qui existe déjà : un projet (E.tripRecap), un cycle (E.cycleBook,
   E.flux 'past'), une journée (weekDays, history.js). L'argent se lit d'une mise à jour à l'autre : de la dernière d'avant le 1er janvier (ou de la
   première de l'année, si le suivi a commencé après) à la dernière connue ; ce qui part et ce qui reste font la variation du solde, au centime.
   Aucune catégorie : les dépenses gardent leur propre nom. Carte à débit différé : le compte ne bouge pas au jour le jour, les paies, les flux et le
   solde se taisent (null), les projets et les semaines restent.
   Dépend de E (parts, monthDay, weekMon, lastPay, cycleBook, payAmt, ops, flux, tripAt, tripRun, tripRecap, tripStay, cardOn). Centimes, jours depuis 1970. */
(function (root) {
'use strict';
function makeLife(E) {
const sum = (L, f) => L.reduce((s, x) => s + f(x), 0), good = l => !l.err && l.after != null, TOL = 1000, GAP = 45;
const bounds = (y, t) => [E.monthDay(y, 0, 1), Math.min(t, E.monthDay(y, 11, 31))];

/* L'état, avec les soldes d'avant la plus ancienne mise à jour gardée (un par jour, st.history) ajoutés au journal : de quoi mesurer les paies, les flux et
   le solde plus loin en arrière. À ne donner qu'aux fonctions de ce fichier. */
function yearSt(st) {
  const L = st.log || [], f = L.find(good), H = f ? (st.history || []).filter(h => h.i < f.i && h.v != null) : [];
  return H.length ? Object.assign({}, st, { log: H.map(h => ({ i: h.i, after: h.v, rec: 1 })).concat(L) }) : st;
}
/* Les mises à jour de l'année : a, celle d'où l'on part (la dernière d'avant le 1er janvier, si elle a moins de 45 jours ; sinon la première de
   l'année) ; z, la dernière ; L : celles de l'année ; full : l'année est suivie depuis le début, sinon from dit depuis quand ; n : combien, sans
   les soldes reconstitués ; cut : le journal a pu perdre ses plus anciennes (200 au plus jusqu'à la 4.3.47), a n'est donc pas forcément la première de
   toutes. null sans aucune mise à jour dans l'année. */
function yearLogs(st, y, t) {
  const [y0, y1] = bounds(y, t), V = (st.log || []).filter(good), L = V.filter(l => l.i >= y0 && l.i <= y1); if (!L.length) return null;
  const p = V.filter(l => l.i < y0).pop(), full = !!p && y0 - p.i <= GAP, a = full ? p : L[0];
  return { y, y0, y1, a, z: L[L.length - 1], V, L, full, from: full ? y0 : a.i, n: L.filter(l => !l.rec).length, cut: (st.log || []).length >= 200 || (st.history || []).length >= 120 };
}
/* les jours de paie d'après le jour a jusqu'au jour z, dans l'ordre */
function payDays(st, a, z) { const P = []; for (let p = E.lastPay(st, z), k = 0; isFinite(p) && p > a && k < 80; p = E.lastPay(st, p - 1), k++) P.unshift(p); return P; }

/* ---------- Les paies ----------
   Un cycle par paie de l'année, une fois clos par la suivante : ce qu'il a gardé de sa paie (E.cycleBook : ce qui n'a pas été dépensé, épargne et
   placements compris). L : [{ i, end, pay, kept (null : pas de mise à jour pour le mesurer), rate, left : le solde à sa dernière mise à jour }] ; pay, kept,
   rate : leur somme sur les cycles mesurés, et left : ce qu'il restait avant la paie suivante, en moyenne (K ; un cycle ne se mesure que si le précédent a eu une mise à jour, sinon il porterait ses dépenses) ; best et worst : le meilleur et le plus dur, d'après la part gardée. null avec moins de deux cycles mesurés. */
function yearPays(st, y, t) {
  if (E.cardOn(st)) return null; const W = yearLogs(st, y, t); if (!W) return null;
  const P = payDays(st, W.y0 - 1, t), L = [];
  P.forEach((p, k) => { const nx = P[k + 1]; if (nx == null || p > W.y1) return; const B = E.cycleBook(st, p, nx - 1), ok = B.pay && B.kept != null && B.beforeI >= (k ? P[k - 1] : p - GAP); L.push({ i: p, end: nx - 1, pay: B.pay || 0, kept: ok ? B.kept : null, rate: ok ? B.rate : null, left: ok ? B.end : null, n: B.n }); });
  while (L.length && L[0].kept == null) L.shift(); /* les cycles d'avant le suivi */
  const K = L.filter(c => c.kept != null); if (K.length < 2) return null; const by = K.slice().sort((a, b) => b.rate - a.rate || a.i - b.i), pay = sum(K, c => c.pay), kept = sum(K, c => c.kept);
  return { L, K, pay, kept, rate: kept / pay, left: Math.round(sum(K, c => c.left) / K.length), best: by[0], worst: by[by.length - 1] };
}

/* ---------- Ce que devient l'argent ----------
   Le cash flow de l'année, au réel, même forme qu'E.flux : la somme des cycles, mesurés comme sur la page de chacun (E.fluxPast), d'une mise à jour à
   l'autre. Une paie dont le cycle n'a eu aucune mise à jour passe avec la suivante. La vie des jours de projet quitte le quotidien pour rejoindre
   son projet : la carte des projets dit le même chiffre. rest ou short : ce que le solde a gagné ou perdu, exactement.
   Rend aussi from, last (les jours mesurés) et full ; null sur moins de quatre semaines. */
function yearFlow(st, y, t, o) {
  if (E.cardOn(st)) return null; const W = yearLogs(st, y, t); if (!W || W.z.i - W.a.i < 28) return null; o = o || {};
  const P = payDays(st, W.a.i, W.z.i), V = W.V.slice(W.V.indexOf(W.a), W.V.indexOf(W.z) + 1), cut = [W.a], G = { src: {}, use: {} };
  P.forEach(p => { const b = V.filter(l => l.i < p).pop(); if (b && b !== cut[cut.length - 1]) cut.push(b); }); if (cut[cut.length - 1] !== W.z) cut.push(W.z);
  const add = (side, k, x) => { if (!x.a) return; const g = G[side][k] = G[side][k] || { k, a: 0, items: {} }, id = k === 'paie' ? 'paie' : x.id, it = g.items[id] = g.items[id] || { id, label: k === 'paie' ? 'Salaire' : x.label, a: 0, n: 0, i: x.i }; g.a += x.a; it.a += x.a; it.n += x.n; };
  for (let k = 1; k < cut.length; k++) {
    const u = cut[k - 1], v = cut[k], Q = P.filter(p => p > u.i && p <= v.i), p = Q[Q.length - 1];
    const F = E.flux(st, v.i, 'past', { abos: o.abos, span: { from: u.i + 1, to: v.i, pay: p }, payA: p == null ? null : E.payAmt(st, p), day: () => 0, delta: v.after - u.after, win: [u, v] });
    F.src.forEach(g => { if (g.k !== 'short') g.items.forEach(x => add('src', g.k, x)); }); F.use.forEach(g => { if (g.k !== 'rest') g.items.forEach(x => add('use', g.k, x)); });
    if (Q.length > 1) { const has = E.ops(st, u.i, v.i, true).filter(q => q.kind === 'paie'); Q.slice(0, -1).forEach(q => { if (!has.some(x => Math.abs(x.i - q) <= 12)) late(q); }); }
  }
  /* une paie que rien n'avait comptée : elle explique d'abord la rentrée « non expliquée », le reste est parti dans le quotidien */
  function late(p) { let a = E.payAmt(st, p); if (!a) return; add('src', 'paie', { a, n: 1, i: p }); const e = G.src.excIn, x = e && e.items.plus; if (x) { const m = Math.min(a, x.a); x.a -= m; e.a -= m; a -= m; if (!x.a) delete e.items.plus; if (!e.a) delete G.src.excIn; } add('use', 'vie', { id: 'vie', label: 'Le quotidien', a, n: 0, i: p }); }
  /* la vie des jours de projet, celle de sa page */
  (st.trips || []).forEach(tr => { if (E.tripStay(tr) || !G.use.vie || tr.start > W.z.i || tr.end <= W.a.i) return; const a = Math.min(G.use.vie.a, sum(E.tripRun(st, tr, t).days, d => d.i > W.a.i && d.i <= W.z.i ? d.life : 0)); if (!(a > 0)) return;
    G.use.vie.a -= a; G.use.vie.items.vie.a -= a; if (!G.use.vie.a) delete G.use.vie; add('use', 'trip', { id: tr.id, label: tr.name, a, n: 0, i: tr.start }); });
  const tot = side => sum(Object.values(G[side]), g => g.a), d = tot('src') - tot('use'); if (d > 0) G.use.rest = { k: 'rest', a: d, items: {} }; else if (d < 0) G.src.short = { k: 'short', a: -d, items: {} };
  const list = (side, order) => order.filter(k => G[side][k] && G[side][k].a > 0).map(k => ({ k, a: G[side][k].a, items: Object.values(G[side][k].items).sort((a, b) => b.a - a.a || (a.label < b.label ? -1 : 1)) })), tin = Math.max(tot('src'), tot('use'));
  return { mode: 'past', from: W.a.i + 1, to: W.z.i, last: W.z.i, days: W.z.i - W.a.i, full: W.full, src: list('src', E.FLUX_SRC), use: list('use', E.FLUX_USE), tin, tout: tin, delta: W.z.after - W.a.after };
}
/* les plus grosses dépenses de l'année, chacune sous son nom : échéances et abonnements additionnés, projets entiers, dépenses ponctuelles ; ni le
   quotidien, ni l'épargne. F : yearFlow. [{ id, k (famille), l, a, n (combien de fois) }] */
const yearTop = (F, n) => F ? F.use.filter(g => ['fixe', 'abo', 'trip', 'exc'].includes(g.k)).flatMap(g => g.items.map(x => ({ id: x.id, k: g.k, l: x.label, a: x.a, n: x.n }))).sort((a, b) => b.a - a.a || (a.l < b.l ? -1 : 1)).slice(0, n || 6) : [];

/* ---------- Les voyages et projets ----------
   Ceux de l'année : commencés dans l'année, ou qui y ont passé le plus gros de leurs jours ; pas ceux à venir, ni ceux où rien n'est connu.
   L, dans l'ordre : [{ id, name, ico, start, end, n : jours, k : jours écoulés, v : dépensé, budget, gap, end0 : terminé et tout connu (pas s'il a commencé
   avant la plus ancienne mise à jour gardée : la vie de ses jours manque, son budget ne se juge pas), away : son budget a
   remplacé le quotidien, usual : ce que ces jours auraient compté sans lui (null : pas comparable), per : par jour, pts : dépensé jusque-là, marche après
   marche (la première : ce qui a été payé avant) }].
   tot : en tout ; days : jours de projet qui ont remplacé le quotidien, sans doublon ; per et usual : par jour sur ces projets-là, contre un jour ordinaire ;
   top : le plus cher ; long : le plus long de ceux-là ; judged et held : terminés, et tenus dans leur budget (à 1 € près) ; now : en cours. */
function yearTrips(st, y, t) {
  const [y0, y1] = bounds(y, t), f = (st.log || []).find(good), seen = tr => !!f && (tr.start >= f.i || Object.keys(tr.use || {}).some(i => Number(i) < f.i)), L = (st.trips || []).filter(tr => tr.start <= y1 && tr.end >= y0 && (tr.start >= y0 || tr.start + tr.end >= 2 * y0)).sort((a, b) => a.start - b.start || a.end - b.end).map(tr => {
    const C = E.tripRecap(st, tr, t), v = C.done ? C.total : C.spent, k = C.done ? C.n : C.now, bud = Number(tr.budget) || 0;
    return { id: tr.id, tr, name: tr.name, ico: tr.ico, start: tr.start, end: tr.end, n: C.n, k, v, budget: bud, gap: bud - v, end0: C.done && !C.miss && (C.only || seen(tr)), done: C.done, away: !C.hab, usual: C.usual, per: Math.round(v / k), pts: C.steps.filter(s => !s.fut).map(s => s.cum), pre: C.steps[0].i == null };
  }).filter(x => x.v > 0);
  if (!L.length) return null; const D = new Set(), A = L.filter(x => x.away), U = A.filter(x => x.usual != null && x.end0), J = L.filter(x => x.end0), by = f => (a, b) => f(b) - f(a) || a.start - b.start;
  A.forEach(x => { for (let i = Math.max(y0, x.start); i <= Math.min(y1, x.end); i++) D.add(i); });
  const nU = sum(U, x => x.n);
  return { L, tot: sum(L, x => x.v), days: D.size, per: nU ? Math.round(sum(U, x => x.v) / nU) : null, usual: nU ? Math.round(sum(U, x => x.usual) / nU) : null, top: L.slice().sort(by(x => x.v))[0], long: A.slice().sort(by(x => x.n))[0] || null, judged: J.length, held: J.filter(x => x.gap > -100).length, now: L.filter(x => !x.done) };
}

/* ---------- Le solde ----------
   pts : le solde au soir de chaque jour de mise à jour ; hi et lo : le plus haut et le plus bas ; neg : combien de fois il est passé sous zéro, et negD :
   combien de jours en tout ; avg : le solde moyen, chaque jour comptant autant ; every : jours entre deux mises à jour, en moyenne ; n : mises à jour.
   null avec moins de deux jours. */
function yearBal(st, y, t) {
  if (E.cardOn(st)) return null; const W = yearLogs(st, y, t); if (!W) return null; const by = new Map(); W.L.forEach(l => by.set(l.i, l.after));
  const pts = [...by].map(([i, v]) => ({ i, v })); if (W.full && pts[0].i > W.y0) pts.unshift({ i: W.y0, v: W.a.after }); if (pts.length < 2) return null;
  let neg = 0, negD = 0, area = 0; pts.forEach((p, k) => { const d = (k + 1 < pts.length ? pts[k + 1].i : p.i + 1) - p.i; area += p.v * d; if (p.v >= 0) return; if (!k || pts[k - 1].v >= 0) neg++; negD += d; });
  return { pts, from: pts[0].i, to: pts[pts.length - 1].i, full: W.full, hi: pts.reduce((a, p) => p.v > a.v ? p : a), lo: pts.reduce((a, p) => p.v < a.v ? p : a), neg, negD, avg: Math.round(area / (pts[pts.length - 1].i + 1 - pts[0].i)), n: W.n, every: W.L.length > 1 ? (W.z.i - W.L[0].i) / (W.L.length - 1) : null };
}

/* ---------- Le quotidien, semaine après semaine ----------
   D : la dépense de chaque jour (weekDays, history.js : [{ i, spent, cov : heures actives connues }]) ; o : { act : heures actives d'un jour, bud(i) : son
   montant prévu, off(i) : un projet a remplacé le quotidien ce jour-là }.
   weeks : [{ a : lundi, sp : dépensé, bud : prévu, pr : dépensé en projet, n : jours connus hors projet, off : jours de projet, ok : dans le budget, à 10 €
   près (null : moins de trois jours connus) }] ; per et plan : par jour, dépensé et prévu ; ok et judged ; low et top : la semaine entière la moins chère et la
   plus chère (null avec moins de quatre). null avec moins de quatre semaines jugées. */
function yearWeeks(D, o) {
  const M = new Map(); D.forEach(d => {
    const a = E.weekMon(d.i), f = Math.min(1, d.cov / o.act), w = M.get(a) || { a, sp: 0, bud: 0, pr: 0, n: 0, off: 0 }; M.set(a, w); if (!(f > 0)) return;
    if (o.off(d.i)) { w.pr += d.spent; w.off++; } else { w.sp += d.spent; w.bud += o.bud(d.i) * f; w.n += f; } });
  const weeks = [...M.values()].map(w => Object.assign(w, { sp: Math.round(w.sp), bud: Math.round(w.bud), pr: Math.round(w.pr), ok: w.n >= 2.95 ? w.sp - w.bud <= TOL : null })), J = weeks.filter(w => w.ok != null); if (J.length < 4) return null;
  while (weeks.length && !weeks[0].n && !weeks[0].off) weeks.shift();
  const N = sum(weeks, w => w.n), full = weeks.filter(w => w.n >= 6.9).sort((a, b) => a.sp - b.sp || a.a - b.a);
  return { weeks, judged: J.length, ok: J.filter(w => w.ok).length, per: Math.round(sum(weeks, w => w.sp) / N), plan: Math.round(sum(weeks, w => w.bud) / N), low: full.length > 3 ? full[0] : null, top: full.length > 3 ? full[full.length - 1] : null };
}

/* ---------- Les dates de l'année ----------
   Ce qui est vraiment arrivé, dans l'ordre, sans jamais dépasser max lignes : d'abord ce qui compte le plus (r : son rang). T : yearTrips ; B : yearBal ; P : yearPays ;
   o : { pots : achats payés par une poche (E.potBought), marks : dates marquantes, goals : [{ i, name, ico }], opened : [{ i, l }] livrets ouverts, caps : [{ i, c }] palier passé
   pour de bon (au mois), max }. Rend [{ i, k, r, … }] ; mo : la date n'est connue qu'au mois. Le plus haut et le plus bas du solde attendent six semaines de suivi. */
function yearDates(st, y, t, T, B, P, o) {
  const [y0, y1] = bounds(y, t), W = yearLogs(st, y, t), L = [], inn = i => i >= y0 && i <= y1, same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase(); o = o || {};
  const put = (r, k, i, x) => { if (inn(i)) L.push(Object.assign({ r, k, i }, x)); };
  if (W && !W.full && !W.cut) put(1, 'first', W.a.i, { v: W.a.after });
  if (T) T.L.slice().sort((a, b) => b.v - a.v).forEach((x, n) => put(n < 3 ? 2 : 6, 'trip', Math.max(y0, x.start), { x }));
  if (B && B.pts.length > 7 && B.to - B.from >= 45) { put(3, 'lo', B.lo.i, { v: B.lo.v }); put(4, 'hi', B.hi.i, { v: B.hi.v }); }
  (o.goals || []).forEach(g => put(3, 'goal', g.i, { l: g.name, ico: g.ico })); (o.caps || []).forEach(c => put(4, 'cap', c.i, { v: c.c, mo: 1 })); (o.opened || []).forEach(a => put(5, 'open', a.i, { l: a.l }));
  const V = (o.pots || []).slice().sort((a, b) => b.paid - a.paid); V.forEach((e, n) => put(n ? 6 : 4, 'env', e.i, { l: e.name, ico: e.ico, v: e.paid }));
  (o.marks || []).forEach(m => put(2, 'mark', m.i, { l: m.l }));
  /* la plus grosse dépense et la plus grosse rentrée ponctuelles, déjà passées, si elles ne sont pas dites autrement */
  const X = E.ops(st, y0 - 1, Math.min(y1, st.anchor), true).filter(e => e.kind === 'exceptionnel' && !e.trip && !e.dest && !V.some(v => same(v.name, e.label) && Math.abs(v.i - e.i) <= 5)), out = X.filter(e => e.amount <= -10000).sort((a, b) => a.amount - b.amount)[0], into = X.filter(e => e.amount >= 10000).sort((a, b) => b.amount - a.amount)[0];
  if (out) put(5, 'out', out.i, { l: out.label, v: -out.amount }); if (into) put(5, 'in', into.i, { l: into.label, v: into.amount });
  /* une paie qui change pour de bon : deux cycles au moins avant, et tous ceux d'après au nouveau montant */
  if (P) { const K = P.L.filter(c => c.pay > 0), n = K.length, a = n ? K[n - 1].pay : 0; let k = n; while (k > 0 && K[k - 1].pay === a) k--; if (n - k >= 2 && k >= 2 && K[k - 1].pay === K[k - 2].pay && Math.abs(a - K[k - 1].pay) >= K[k - 1].pay * .01) put(3, 'pay', K[k].i, { v: a, was: K[k - 1].pay }); }
  return L.sort((a, b) => a.r - b.r || a.i - b.i).slice(0, o.max || 8).sort((a, b) => a.i - b.i || a.r - b.r);
}
return { yearSt, yearLogs, yearPays, yearFlow, yearTop, yearTrips, yearBal, yearWeeks, yearDates };
}
if (typeof module !== 'undefined') module.exports = makeLife; else Object.assign(root.Engine, makeLife(root.Engine));
})(this);
