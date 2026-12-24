/* Solde : le cash flow, où va l'argent sur une période. Pur, testé sous Node (test/flux.js).
   Les rentrées (paie, échéances entrantes, rentrées exceptionnelles, argent repris à l'épargne) et ce qu'elles deviennent : échéances,
   abonnements, le quotidien (le budget de chaque jour, celui de la courbe), voyages, exceptionnel, épargne (versements vers un livret),
   investissement (versements vers un compte de Bourse), programmés ou faits d'un coup (virements) ; puis le reste, ou ce que les sorties prennent sur le solde quand elles dépassent les rentrées.
   Tout vient du moteur (ops, dailyOf, et les virements déjà faits, appliqués aux soldes sans passer par ops) : les montants sont ceux du
   reste à vivre et de la courbe, rien n'est estimé à part.
   Pas de catégories (rejetées) : des familles tirées de ce que l'app sait déjà (nature de l'opération, abonnement ou pas, destination).
   Périodes : 'type' (le mois type : un mois ordinaire, voir fluxType), 'cycle' (de la dernière paie à la veille de la suivante, passé compris),
   'month' (l'année / 12), 'year' (les 365 jours à venir ; plus montré, il sert au mois moyen), 'past' (un cycle terminé, au réel : fluxPast).
   Dépend de E (engine.js : ops, dailyOf, summary, lastPay, paydays, segs, ruleActive, shapeNext, amtAt ; abonnements.js : isAbo ;
   programme.js : progKind). Montants en centimes, jours depuis 1970. */
(function (root) {
'use strict';
function makeFlux(E) {
/* familles, dans l'ordre du dessin (haut en bas) */
const SRC = ['paie', 'reg', 'excIn', 'savIn', 'short'], USE = ['fixe', 'abo', 'vie', 'trip', 'exc', 'sav', 'inv', 'rest', 'free'];
/* période : { from, to } jours inclus. Cycle : depuis la dernière paie (à défaut un mois avant la prochaine), jusqu'à la veille de la prochaine. */
function fluxSpan(st, t, mode) {
  if (mode !== 'cycle') return { from: t, to: t + 364 };
  const next = E.summary(st, t).pay.i; let from = E.lastPay(st, t);
  if (!isFinite(from) || from >= next || next - from > 62) return { from: next - 31, to: next - 1 };
  return { from, to: next - 1, pay: from };
}
/* famille d'une opération : côté rentrées (src) ou sorties (use) */
function fluxKind(st, o, abos) {
  if (o.kind === 'paie') return ['src', 'paie'];
  if (o.kind === 'move') { const m = (st.moves || []).find(x => x.id === o.move); return o.amount < 0 ? ['use', m && /^i:/.test(m.to) ? 'inv' : 'sav'] : ['src', 'savIn']; }
  if (o.amount > 0) return ['src', o.kind === 'mensuel' ? 'reg' : 'excIn'];
  if (o.kind === 'voyage' || o.trip) return ['use', 'trip'];
  if (o.dest) return ['use', E.progKind(o.dest)];
  if (o.kind === 'mensuel') { const r = (st.monthly || []).find(x => x.id === o.rule); return ['use', abos && r && E.isAbo(r) ? 'abo' : 'fixe']; }
  return ['use', 'exc'];
}
/* Le cash flow d'une période. opt : { abos (sépare les abonnements, défaut vrai), day (montant du quotidien d'un jour, défaut E.dailyOf) }.
   Rend { mode, from, to, days, src: [{k, a, items}], use: [...], tin, tout } ; items : [{ id, label, a, n, i }] regroupés par échéance
   (ou par libellé), du plus gros au plus petit. tin = tout toujours : 'rest' ou 'short' équilibre. Familles vides absentes. */
function flux(st, t, mode, opt) {
  opt = opt || {}; const abos = opt.abos !== false, day = opt.day || (i => E.dailyOf(st, i));
  if (mode === 'type') return fluxType(st, t, opt);
  if (mode === 'month') return fluxMonth(flux(st, t, 'year', opt));
  const { from, to, pay } = opt.span || fluxSpan(st, t, mode), G = { src: {}, use: {} };
  const add = (side, k, key, label, a, i) => { const g = G[side][k] = G[side][k] || { k, a: 0, items: {} }, it = g.items[key] = g.items[key] || { id: key, label, a: 0, n: 0, i }; g.a += a; it.a += a; it.n++; };
  const O = E.ops(st, from - 1, to, true);
  /* les virements déjà faits entre un compte courant et l'épargne ou la Bourse (le moteur les applique aux soldes, hors ops) */
  (st.moves || []).forEach(m => { const f = /^cc:/.test(m.from), t2 = /^cc:/.test(m.to); if (m.prog || f === t2 || m.i < from || m.i > to) return; O.push({ id: 'mv@' + m.id, i: m.i, amount: f ? -m.amount : m.amount, label: m.lab || 'Virement', kind: 'move', move: m.id }); });
  /* les sommes à recevoir, une fois arrivées (S.recv, hors ops elles aussi) */
  (st.recv || []).forEach(r => { const g = r.got; if (g && g.i >= from && g.i <= to) O.push({ id: 'rv@' + r.id, i: g.i, amount: g.a, label: r.name, kind: 'recv' }); });
  /* la paie qui ouvre le cycle : le moteur ne suppose pas une paie déjà passée (il part de la dernière saisie) ; on la compte, au montant
     de la liste si elle y est, sinon à celui de la paie suivante */
  if (pay != null && !O.some(o => o.kind === 'paie' && o.i === pay)) { const L = (st.pay.list || []).find(p => p.i === pay), nx = E.paydays(st, to + 40).find(p => p.i > pay), a = opt.payA != null ? opt.payA : L ? L.amount : nx ? nx.amount : st.pay.salary; if (a) O.unshift({ id: 'pay@' + pay, i: pay, amount: a, label: 'Salaire', kind: 'paie' }); }
  const trip = id => (st.trips || []).find(x => x.id === id);
  O.forEach(o => { if (!o.amount) return; const [side, k] = fluxKind(st, o, abos), tr = k === 'trip' && trip(o.trip); add(side, k, o.rule || o.trip || o.label, tr ? tr.name : o.label.replace(/ \(date supposée\)$/, ''), Math.abs(o.amount), o.i); });
  /* la vie d'un projet qui remplace le quotidien : déjà sortie de son budget (E.tripRun), elle reste de sa famille ; un cycle terminé la compte au réel */
  if (opt.delta == null) (st.trips || []).forEach(tr => { if (E.tripStay(tr) || tr.start > to || tr.end < from) return; const a = E.tripRun(st, tr, st.anchor + 1).days.reduce((s, d) => s + (d.i >= from && d.i <= to ? d.life : 0), 0); if (a > 0) add('use', 'trip', tr.id, tr.name, a, Math.max(from, tr.start)); });
  /* le quotidien : le budget de chaque jour de la période (suspendu pendant un voyage, montant propre à une semaine compris) */
  let vie = 0, nd = 0; for (let i = from; i <= to; i++) { const a = day(i); if (a > 0) { vie += a; nd++; } }
  /* cycle terminé (delta : ce que le solde a gagné ou perdu) : le quotidien est ce que les opérations n'expliquent pas ; négatif, c'est une rentrée */
  if (opt.delta != null) { vie = Object.values(G.src).reduce((s, g) => s + g.a, 0) - Object.values(G.use).reduce((s, g) => s + g.a, 0) - opt.delta; nd = to - from + 1; if (vie < 0) { add('src', 'excIn', 'plus', 'Rentrées non expliquées', -vie, from); vie = 0; } }
  if (vie > 0) G.use.vie = { k: 'vie', a: vie, items: { vie: { id: 'vie', label: 'Le quotidien', a: vie, n: nd, i: from } } };
  const sum = side => Object.values(G[side]).reduce((s, g) => s + g.a, 0), tin = sum('src'), tout = sum('use');
  if (tin > tout) G.use.rest = { k: 'rest', a: tin - tout, items: {} }; else if (tout > tin) G.src.short = { k: 'short', a: tout - tin, items: {} };
  const list = (side, order) => order.filter(k => G[side][k]).map(k => { const g = G[side][k]; return { k, a: g.a, items: Object.values(g.items).sort((x, y) => y.a - x.a || x.label.localeCompare(y.label)) }; });
  return { mode, from, to, days: to - from + 1, src: list('src', SRC), use: list('use', USE), tin: Math.max(tin, tout), tout: Math.max(tin, tout) };
}
/* Le mois type : un mois ordinaire, tel que l'app le voit aujourd'hui, sans rien qui bouge. La paie habituelle ; les échéances en cours,
   une à une (groupe k 'r:<id>', famille f : 'fixe', 'sav', 'inv' ou 'reg', libellé l), ramenées au mois (une trimestrielle compte pour un tiers),
   au montant de leur prochaine échéance ; les abonnements ensemble ; le budget de chaque jour actuel, sur 365 / 12 jours, comme si chaque
   semaine se passait ainsi. Ni voyages, ni opérations exceptionnelles, ni semaines fixées : ce qui reste est libre ('free'), un vide que
   l'imprévu ou l'épargne rempliront. Rend la même forme que flux, avec days = 365 / 12 et daily (le budget de chaque jour). */
function fluxType(st, t, opt) {
  const abos = opt.abos !== false, src = [], use = [], reg = [], sav = [], inv = [], AB = { k: 'abo', a: 0, items: [] }, desc = (x, y) => y.a - x.a || (x.l || x.label).localeCompare(y.l || y.label);
  const nx = (E.paydays(st, t + 62).find(p => p.i >= t) || {}).amount, sal = st.pay && st.pay.salary || nx || 0;
  if (sal > 0) src.push({ k: 'paie', a: sal, items: [{ id: 'pay', label: 'Salaire', a: sal, n: 1 }] });
  (st.monthly || []).filter(r => E.ruleActive(r)).forEach(r => {
    const G = E.segs(r), g = G[G.length - 1], ev = g.every || 1, i = E.shapeNext(g, Math.max(t - 1, (g.from || 0) - 1), 1, st)[0], a0 = E.amtAt(r, i != null ? i : t), a = Math.round(Math.abs(a0) / ev);
    if (!a) return; const it = { id: r.id, label: r.label, a, n: 1 / ev, every: ev, full: Math.abs(a0), i: i != null ? i : null, day: g.day, ap: !!g.ap };
    const one = f => ({ k: 'r:' + r.id, f, l: r.label, a, items: [it] });
    if (a0 > 0) reg.push(one('reg')); else if (r.dest) (E.progKind(r.dest) === 'inv' ? inv : sav).push(one(E.progKind(r.dest))); else if (abos && E.isAbo(r)) { AB.a += a; AB.items.push(it); } else use.push(one('fixe'));
  });
  src.push(...reg.sort(desc)); use.sort(desc); if (AB.a) { AB.items.sort(desc); use.push(AB); }
  const daily = st.daily && st.daily.on ? st.daily.amount || 0 : 0, vie = Math.round(daily * 365 / 12);
  if (vie > 0) use.push({ k: 'vie', a: vie, items: [{ id: 'vie', label: 'Le quotidien', a: vie, n: 365 / 12 }] });
  use.push(...sav.sort(desc), ...inv.sort(desc));
  const tin = src.reduce((s, g) => s + g.a, 0), tout = use.reduce((s, g) => s + g.a, 0);
  if (tin > tout) use.push({ k: 'free', a: tin - tout, items: [] }); else if (tout > tin) src.push({ k: 'short', a: tout - tin, items: [] });
  return { mode: 'type', from: t, to: t + 30, days: 365 / 12, daily, src, use, tin: Math.max(tin, tout), tout: Math.max(tin, tout) };
}
/* Un cycle terminé (start : jour de la paie, end : veille de la suivante), au réel : les opérations passées, et le quotidien vraiment dépensé,
   soit ce que les soldes saisis ont perdu en dehors d'elles (cycleBook : dernière saisie avant la paie, dernière du cycle). Le reste est ce que
   le solde a gagné. Les opérations sont celles d'entre ces deux saisies, comme dans le bilan : celles des derniers jours d'avant la paie y sont.
   Rend la forme de flux, avec mode 'past', last (jour de la dernière saisie) et days (jours mesurés, d'une saisie à l'autre) ; null sans saisie avant la paie ou dans le cycle. */
function fluxPast(st, start, end, opt) {
  const B = E.cycleBook(st, start, end); if (B.before == null || B.end == null) return null;
  const F = flux(st, end, 'past', Object.assign({}, opt, { span: { from: B.beforeI + 1, to: Math.min(end, B.endI), pay: start }, payA: B.pay, day: () => 0, delta: B.end - B.before }));
  return Object.assign(F, { from: start, to: end, days: B.endI - B.beforeI, last: B.endI });
}
/* le mois moyen : l'année divisée par 12, arrondie au centime ; le reste (ou ce qui manque) recalculé pour que tout tombe juste */
function fluxMonth(Y) {
  const sc = g => ({ k: g.k, a: Math.round(g.a / 12), items: g.items.map(x => Object.assign({}, x, { a: Math.round(x.a / 12), n: x.n / 12 })) });
  const src = Y.src.filter(g => g.k !== 'short').map(sc), use = Y.use.filter(g => g.k !== 'rest').map(sc), tin = src.reduce((s, g) => s + g.a, 0), tout = use.reduce((s, g) => s + g.a, 0);
  if (tin > tout) use.push({ k: 'rest', a: tin - tout, items: [] }); else if (tout > tin) src.push({ k: 'short', a: tout - tin, items: [] });
  return Object.assign({}, Y, { mode: 'month', src, use, tin: Math.max(tin, tout), tout: Math.max(tin, tout) });
}
return { flux, fluxPast, fluxSpan, fluxKind, fluxType, FLUX_SRC: SRC, FLUX_USE: USE };
}
if (typeof module !== 'undefined') module.exports = makeFlux; else Object.assign(root.Engine, makeFlux(root.Engine));
})(this);
