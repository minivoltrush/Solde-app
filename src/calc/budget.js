/* Solde : le budget de la paie en cours (onglet Budget). Pur, testé sous Node (test/budget.js).
   Ce que devient la paie, poste par poste : ce qui en est déjà parti (g) et ce qui doit encore partir (a − g) ; le reste est libre.
   Tout vient du cash flow du cycle, au réel pour ce qui est passé (E.flux 'cycle', opt.real) : « Ce cycle » du Cash flow dit les mêmes montants.
   Le libre est ce que cette paie ajoutera au solde : le solde prévu la veille de la suivante (celui de la courbe) = ce qui restait avant cette paie
   + le libre + ce qui est réservé aux envies. Égalité tenue au centime (testée) ; « avant » est ce qu'elle laisse, et ok dit qu'il colle au dernier
   solde saisi avant la paie, à quelques jours de quotidien près. Sinon (loyer du mois payé juste avant la paie, compte ajouté à la main), l'interface
   ne le cite pas.
   Sans solde connu avant la paie (les premières semaines), rien à mesurer : le mois type (mode 'type', E.fluxType), sans parti ni à venir.
   Postes : échéances, abonnements, mis de côté (livrets, Bourse, envies), projets, exceptionnel, quotidien ; jamais de catégories.
   Dépend de E (engine.js : summary, cycleBook, ops, held, dailyOf ; flux.js). Montants en centimes, jours depuis 1970. */
(function (root) {
'use strict';
function makeBudget(E) {
const FAM = { fixe: 'fixe', abo: 'abo', sav: 'side', inv: 'side', trip: 'trip', exc: 'exc', vie: 'vie' }, ORD = ['fixe', 'abo', 'side', 'trip', 'exc', 'vie'];
const sum = (L, f) => L.reduce((t, x) => t + f(x), 0);
/* les familles du cash flow, rangées par poste ; lignes de la plus grosse à la plus petite */
function parts(F) {
  const B = {}; F.use.forEach(g => { const k = FAM[g.f || g.k]; if (!k) return; const b = B[k] = B[k] || { k, a: 0, g: 0, items: [] }; b.a += g.a; b.g += g.g || 0; if (g.plan != null) { b.plan = g.plan; b.left = g.nx; } b.items = b.items.concat(g.items); });
  return B;
}
const order = B => ORD.filter(k => B[k] && B[k].a > 0).map(k => { B[k].items.sort((x, y) => y.a - x.a || x.label.localeCompare(y.label)); return B[k]; });
/* réservé aux envies pendant ce cycle, si le reste à vivre en tient compte (E.held) ; une réserve rendue ne compte pas */
function envPart(st, t, from) {
  const h = E.held(st, t), V = st.envies || {}; if (!(h > 0)) return 0;
  return Math.max(0, Math.min(h, sum((V.log || []).filter(x => x.i >= from), x => x.a) + sum((V.plan || []).filter(x => x.i >= from && x.i <= t), x => x.a)));
}
/* Le solde de la veille de la paie, tel que le dernier solde saisi avant elle le laissait prévoir : les opérations, virements et sommes reçues entre
   les deux, le quotidien de ces jours ; tol : à ce quotidien près, et 10 €. */
function eveBefore(st, from, K) {
  const l = (st.log || []).filter(x => !x.err && x.after != null && x.i < from).pop(), cc = a => /^cc:/.test(a || ''), late = x => l.at > 1e11 && x.t > 1e11 ? x.t > l.at : x.i > l.i;
  let v = K.before + sum(E.ops(st, l.i, from - 1).filter(x => x.kind !== 'voyage'), x => x.amount), tol = 1000;
  v += sum((st.moves || []).filter(m => !m.prog && m.i < from && late(m)), m => (cc(m.to) ? m.amount : 0) - (cc(m.from) ? m.amount : 0)) + sum((st.recv || []).filter(r => r.got && r.got.i < from && late(r.got)), r => r.got.a);
  for (let i = l.i; i < from; i++) { const d = E.dailyOf(st, i); tol += d; if (i > l.i) v -= d; }
  return { v, tol };
}
/* Le budget au jour t. o : { abos (abonnements à part, défaut vrai), day (montant du quotidien d'un jour), real (hSince, calc/history.js) }.
   Rend { mode, from, to, n (jour du cycle), days, tin, pay : { a, i, nx }, more : { a, items }, B : les postes [{ k, a, g, items }], celui du quotidien
   avec plan (prévu pour les jours passés) et left (jours qui restent), free (négatif : ce qui manque), eve : { v, before, env, ok } }.
   Une ligne qui n'est pas encore passée a nx, son jour. tin nul : rien ne rentre. */
function budget(st, t, o) {
  o = o || {}; const X = E.fluxSpan(st, t, 'cycle'), K = X.pay != null ? E.cycleBook(st, X.from, Math.max(t, st.anchor)) : { before: null };
  if (!o.real || (K.before == null && !E.cardOn(st))) return budgetType(st, t, o);
  const F = E.flux(st, t, 'cycle', { abos: o.abos, day: o.day, real: o.real }), B = parts(F), env = envPart(st, t, X.from);
  if (env) { const b = B.side = B.side || { k: 'side', a: 0, g: 0, items: [] }; b.a += env; b.g += env; b.items.push({ id: 'env', label: 'Vos envies', a: env, g: env, n: 1, env: true }); }
  const src = F.src.filter(g => g.k !== 'short'), P = src.find(g => g.k === 'paie'), pi = P && P.items[0], more = src.filter(g => g.k !== 'paie').reduce((L, g) => L.concat(g.items), []).sort((x, y) => y.a - x.a);
  if (!P && E.cardOn(st)) return budgetType(st, t, o); /* aucune paie dans la période de la carte : un mois ordinaire */
  const L = order(B), tin = sum(src, g => g.a), free = tin - sum(L, b => b.a), s = E.summary(st, t), v = s.eve.v, before = v - free - env;
  const E0 = K.before == null || E.cardOn(st) ? null : eveBefore(st, X.from, K); /* carte : le solde du compte ne suit pas les achats, « avant » ne se cite pas */
  return { mode: 'cycle', from: F.from, to: F.to, n: Math.max(t, F.from) - F.from + 1, days: F.days, tin, pay: P ? { a: P.a, i: X.pay != null ? X.pay : X.from, nx: pi && pi.nx != null ? pi.nx : null } : null, more: { a: sum(more, x => x.a), items: more }, B: L, free,
    eve: { v, before, env, ok: !!E0 && Math.abs(before - E0.v) <= E0.tol } };
}
/* sans mesure possible : un mois ordinaire, chaque échéance ramenée au mois */
function budgetType(st, t, o) {
  const F = E.flux(st, t, 'type', { abos: o.abos }), src = F.src.filter(g => g.k !== 'short'), P = src.find(g => g.k === 'paie'), more = src.filter(g => g.k !== 'paie').reduce((L, g) => L.concat(g.items), []), L = order(parts(F)), tin = sum(src, g => g.a);
  return { mode: 'type', from: F.from, to: F.to, n: null, days: F.days, tin, pay: P ? { a: P.a, i: null, nx: null } : null, more: { a: sum(more, x => x.a), items: more }, B: L, free: tin - sum(L, b => b.a), daily: F.daily, eve: null };
}
/* les sorties de Chaque mois du cycle [from, to], jour par jour : [{ i, a, g }] (g : déjà parties) ; l'aperçu de l'onglet Budget */
function budgetDays(st, t, from, to) {
  const first = E.dayNext(st, t), D = {}; E.ops(st, from - 1, to, true, Math.max(t, st.anchor)).concat(E.cardOn(st) ? E.cardOps(st, from, to) : []).forEach(o => { if (o.kind !== 'mensuel' || !(o.amount < 0)) return; const d = D[o.i] = D[o.i] || { i: o.i, a: 0, g: 0 }; d.a -= o.amount; if (o.buy ? o.i <= t : E.opGone(st, o, first)) d.g -= o.amount; });
  return Object.values(D).sort((x, y) => x.i - y.i);
}
return { budget, budgetDays };
}
if (typeof module !== 'undefined') module.exports = makeBudget; else Object.assign(root.Engine, makeBudget(root.Engine));
})(this);
