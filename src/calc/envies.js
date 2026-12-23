/* Solde : les envies et leur réserve. Pur, testé sous Node (test/envies.js).
   Une envie est un achat qui peut attendre (une machine à café). L'app dit à quelle paie il devient possible, propose jusqu'à trois façons
   d'y arriver, et met une part de côté à chaque paie.
   Règle : la réserve ne bouge aucun argent. Elle est seulement retirée du reste à vivre (E.held, lue par summary, engine.js) : le solde, la
   courbe, l'historique, le cash flow et le patrimoine n'en savent rien. L'achat, lui, devient une opération exceptionnelle et libère sa part.
   La place (enPlace) : ce qui peut quitter le compte pour de bon à partir d'une paie, sans passer sous le montant à garder dans l'année qui
   suit, au rythme réel et avec toutes les échéances connues. Une envie est prête à la première paie où la place, moins une marge de prudence
   (z écarts types de vos dépenses d'ici là), couvre son prix et celui des envies d'avant.
   st.envies = { list : [{ id, name, ico, a (prix), at, was (date annoncée au choix de la façon), say (date tenue pour promise), due (date du
   jour), ok (jour où la somme est là), way }], dans l'ordre de la file ; log : [{ i, a, k }], les mouvements passés de la réserve, une seule pour
   toutes les envies (k : dep, part, av, main, rep) ; plan : [{ i, a }], les parts des paies à venir, refaites à chaque enregistrement (enKeep) ;
   cyc : la paie déjà servie ; fix : [{ key, id, log, plan, rel, cyc }], les dépenses à date fixe étalées ; past : les achats faits ; early :
   l'avance proposée ; hold : { cyc, m, pace, from, to }, la réserve gardée malgré un dépassement (enLack) }.
   way, la façon choisie : { w : 'vers', rule, set } un versement programmé réduit (over[id].amount, échéance par échéance) ;
   { w : 'jour', to, weeks } un montant par jour plus bas (weekDly, semaine par semaine) ; { w : 'tenir', to } tenir son budget. Datés : passé
   end, tout revient de soi-même.
   Options o, données par l'interface : { pace : dépense par jour retenue (la plus chère du budget et du rythme réel), real, floor : à garder,
   z, sd : écart type par jour, pend : déjà payé mais pas encore débité, rate(i) : { v, n } dépense par jour et jours suivis depuis le jour i }.
   Dépend de E (engine.js : project, paydays, lastPay, dailyOf, tripAt, weekMon, ops, copy, held ; programme.js : progPlans, progOcc). Centimes, jours depuis 1970. */
(function (root) {
'use strict';
function makeEnvies(E) {
const sum = L => (L || []).reduce((t, x) => t + x.a, 0), eur = v => Math.floor(v / 100) * 100;
/* au-delà de 50 € de manque, la réserve n'est plus couverte : l'app demande (sous ce seuil, la part suivante rattrape) */
const EN_TOL = 5000;

/* ---------- La place ---------- */
/* Un rythme promis (« tenir », « par jour », ou la réserve gardée malgré un dépassement) : cru au départ, puis de moins en moins si les saisies
   disent plus (deux semaines de saisies comptent autant que la promesse). Rend, pour un jour et son budget d, la dépense retenue, ou null. */
function enWins(st, o) {
  const V = st.envies || {}, L = [], see = i => { const x = o.rate && o.rate(i); return x && x.n > 0 ? { v: x.v, w: x.n / (x.n + 14) } : null; };
  if (o.win) L.push(o.win); if (V.hold) L.push(Object.assign({ see: see(V.hold.from) }, V.hold));
  (V.list || []).forEach(e => { const w = e.way; if (w && w.w !== 'vers') L.push({ id: e.id, from: w.at + 1, to: w.end, see: see(w.at + 1) }); });
  const on = i => L.filter(w => i >= w.from && i <= w.to);
  return Object.assign((i, d) => { const x = on(i)[0]; if (!x) return null; const p = x.pace != null ? Math.min(d, x.pace) : d; return x.see && x.see.v > p ? p + (x.see.v - p) * x.see.w : p; }, { by: i => { const c = on(i); return c.length === 1 ? c[0].id : null; } });
}
/* douze cycles de paie au rythme retenu : V, le solde de chaque jour ; C, les cycles { k, i : jour où il s'ouvre, x0, x1, n : jours qui
   partagent, sp : dépensé au quotidien, gap : ce que l'accueil ne retire pas (déjà payé, rythme réel depuis la saisie) } ; mg : la marge de prudence ; ob : ce que les dépenses étalées gardent. */
function enPlace(st, t, o) {
  const a = Math.max(t, st.anchor), from = a === st.anchor ? a + 1 : a, pays = E.paydays(st, a + 440).filter(p => p.i > a).slice(0, 12), last = pays[pays.length - 1].i - 1;
  const P = E.project(st, last), V = {}, sp = {}, by = {}, C = [], win = enWins(st, o); let more = o.pend || 0; V[st.anchor] = P.v[st.anchor] - more;
  for (let i = st.anchor + 1; i <= last; i++) { const d = E.dailyOf(st, i), w = d > 0 ? win(i, d) : 0, p = w == null ? Math.max(d, o.pace) : w; more += p - d; sp[i] = p; by[i] = win.by(i); V[i] = P.v[i] - more; }
  pays.forEach((p, k) => { const x0 = k ? pays[k - 1].i : from, x1 = p.i - 1; let n = 0, s = 0; for (let i = x0; i <= x1; i++) { if (!E.tripAt(st, i)) n++; s += sp[i] || 0; } C.push({ k, i: k ? x0 : t, x0, x1, n, sp: s, gap: k ? 0 : P.v[from - 1] - V[from - 1] }); });
  const PL = { t, a, from, last, V, C, sp, by, pace: o.pace, byDay: P.byDay, floor: Math.max(o.floor || 0, st.saving || 0), save: st.saving || 0, mg: C.map(c => (o.z || 0) * (o.sd || 0) * Math.sqrt(Math.max(0, c.x1 - a))) };
  PL.fixed = add => enFixRun(st, t, PL, add); Object.assign(PL, PL.fixed()); PL.C = enRooms(PL); return PL;
}
/* les cycles avec un changement (add(i) : ce qu'il ajoute au solde du jour i) : low, li : le plus bas et son jour ; eve : la veille de la
   paie ; ob : gardé par les dépenses étalées, qui suivent le changement elles aussi ; room : la place ; sure : la place, marge déduite */
function enRooms(PL, add) {
  const ob = add && PL.fix.length ? PL.fixed(add).ob : PL.ob, R = PL.C.map((c, k) => { let low = Infinity, li = c.x0; for (let i = k ? c.x0 : c.x0 - 1; i <= c.x1; i++) { const v = PL.V[i] + (add ? add(i) : 0); if (v < low) { low = v; li = i; } } return Object.assign({}, c, { low, li, eve: PL.V[c.x1] + (add ? add(c.x1) : 0), ob: ob[k] }); });
  let m = Infinity; for (let k = R.length - 1; k >= 0; k--) { m = Math.min(m, R[k].low - ob[k]); R[k].room = Math.floor(m - PL.floor); R[k].sure = R[k].room - PL.mg[k]; }
  return R;
}
/* première paie, à partir de from, où la place couvre le cumul g ; null si aucune dans l'année */
function enReady(C, g, from) { for (let k = from || 0; k < C.length; k++) if (C[k].sure >= g) return k; return null; }
/* la même, pour une envie qui compte sur un quotidien plus bas : ce rythme s'arrête à l'achat, la place d'une paie se juge donc sans lui ensuite */
function enReadyOf(PL, C, e, g, from) {
  const w = e.way; if (!w || w.w === 'vers' || w.end < PL.t) return enReady(C, g, from);
  for (let k = from || 0; k < C.length; k++) {
    if (C[k].sure < g) continue; if (C[k].i > w.end) return k; const G = {}; let c = 0;
    for (let i = C[k].i; i <= PL.last; i++) { if (PL.by[i] === e.id && PL.sp[i] > 0) c += Math.max(0, Math.max(w.from || w.to, PL.pace) - PL.sp[i]); G[i] = c; }
    if (enRooms(Object.assign({}, PL, { C }), i => -(G[i] || 0))[k].sure >= g) return k;
  }
  return null;
}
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

/* ---------- Dépenses à date fixe, étalées ---------- */
const enCyc = (C, i) => { const k = C.findIndex(c => i <= c.x1); return k; };
/* la prochaine échéance d'une dépense étalée (règle, voyage ou opération exceptionnelle), pas encore comptée par une saisie */
function enFixOps(PL, key) { const L = []; Object.keys(PL.byDay).map(Number).sort((a, b) => a - b).forEach(d => PL.byDay[d].forEach(e => { if (e.amount < 0 && (e.rule === key || e.id === key)) L.push(e); })); return L; }
/* Chaque cycle porte la même part, celui de la dépense compris ; sa part à lui, c'est la dépense elle-même, une fois la réserve rendue.
   Jamais plus que ce que le cycle laisse au-dessus du montant à garder. add : un changement, comme dans enRooms. Rend { ob : gardé à chaque
   cycle, fix : [{ f, op, m : cycle de la dépense, cum }] }. */
function enFixRun(st, t, PL, add) {
  const F = (st.envies || {}).fix || [], ob = PL.C.map(() => 0), fix = []; if (!F.length) return { ob, fix }; const lp = E.lastPay(st, t), low = PL.C.map((c, k) => { let v = Infinity; for (let i = k ? c.x0 : c.x0 - 1; i <= c.x1; i++) v = Math.min(v, PL.V[i] + (add ? add(i) : 0)); return v; });
  F.forEach(f => {
    const L = enFixOps(PL, f.key), op = L.find(e => e.id === f.id) || L[0] || null; if (!op) { fix.push({ f, op: null, m: -1, cum: [] }); return; }
    const same = op.id === f.id, m = enCyc(PL.C, op.i), A = -op.amount, wait = (f.cyc == null || lp - f.cyc > 12) && st.anchor < lp && (f.plan || []).some(x => x.i <= t), start = (f.cyc == null || lp - f.cyc > 12) && !wait ? 0 : 1;
    let r = same ? sum(f.log) + (wait ? sum(f.plan.filter(x => x.i <= t)) : 0) : 0; const cum = PL.C.map(() => 0), S = [];
    for (let k = 0; k < m; k++) { if (k >= start) { const s = eur(Math.max(0, A - r) / (m - k + 1)), r1 = Math.max(r, Math.min(r + s, eur(low[k] - PL.floor - ob[k]))); S.push({ k, i: PL.C[k].i, a: r1 - r }); r = r1; } cum[k] = Math.min(r, A); }
    cum.forEach((v, k) => { ob[k] += v; }); fix.push({ f, op, m, A, cum, S, start, wait, same });
  });
  return { ob, fix };
}
/* les dépenses à date fixe qu'on peut étaler : au moins 60 €, pas chaque mois, après la prochaine paie ; la prochaine échéance de chacune */
function enFixes(st, t, PL) {
  const F = {}, on = new Set(((st.envies || {}).fix || []).map(f => f.key)), every = {}; (st.monthly || []).forEach(r => { const G = E.segs(r), g = G[G.length - 1]; every[r.id] = g ? g.every || 1 : 1; });
  Object.keys(PL.byDay).map(Number).sort((a, b) => a - b).forEach(d => PL.byDay[d].forEach(e => {
    const key = e.rule || e.id; if (e.amount > -6000 || e.dest || F[key] || (e.rule && every[e.rule] < 2) || !['mensuel', 'exceptionnel', 'voyage'].includes(e.kind) || (e.kind === 'exceptionnel' && e.trip)) return;
    const m = enCyc(PL.C, e.i); if (m < 0 || (m < 1 && !on.has(key))) return; const x = PL.fix.find(q => q.f.key === key);
    F[key] = { key, id: e.id, i: e.i, a: -e.amount, label: e.label, kind: e.kind, trip: e.trip || '', every: every[e.rule] || 0, m, on: on.has(key), got: x && x.m > 0 ? x.cum[0] : 0, share: eur(-e.amount / (m + 1)), open: m > 0 ? PL.C[m].i : t };
  }));
  return Object.values(F);
}

/* ---------- La file ---------- */
/* Le jour où la file en est : H, déjà réservé ; Q : chaque envie avec sa part (got), la paie où elle est prête (k) et la première où elle
   pourrait l'être (r) ; S : les parts à venir ; R[k] : réservé au cycle k (achats prévus compris) ; start : 0 si la part de ce cycle reste à
   prendre ; wait : la paie est passée mais pas encore saisie, la part prévue en tient lieu.
   Une date promise (say) ne recule que si, au rythme retenu, la place n'y est plus ; la marge de prudence ne sert qu'à promettre. Celle de la
   première de la file n'avance pas seule : l'app le propose (enFast). q : { first : première part de la réserve, now : tout prendre ce cycle } */
function enPlan(st, t, o, q) {
  q = q || {}; const V = st.envies || {}, L = V.list || [], PL = enPlace(st, t, o), C = PL.C, lp = E.lastPay(st, t);
  const fresh = V.cyc == null || lp - V.cyc > 12, wait = fresh && !q.first && !q.now && st.anchor < lp, start = q.now || (fresh && !wait) ? 0 : 1;
  const H = sum(V.log) + (wait ? sum((V.plan || []).filter(x => x.i <= t)) : 0); let g = 0, last = start, head = true, stop = false;
  const Q = L.map(e => {
    const g0 = g; g += e.a; const got = Math.max(0, Math.min(e.a, H - g0)), full = H >= g; if (full) return { e, g0, g1: g, got, full, k: 0, r: 0 };
    const r = enReadyOf(PL, C, e, g, start); let k = stop ? null : r == null ? null : Math.max(r, last);
    if (!stop && e.say != null) { const s = Math.max(last, e.say <= t ? 0 : C.reduce((m, c) => c.i <= e.say + 5 ? c.k : m, 0)); if ((k == null || k > s) && C[s].room >= g) k = s; else if (head && k != null) k = Math.max(k, s); }
    if (k == null) stop = true; else last = k; head = false; return { e, g0, g1: g, got, full, k, r };
  });
  const T = [], S = []; Q.forEach(x => { if (x.full || x.k == null) return; const l = T[T.length - 1]; if (l && l.k === x.k) l.g = x.g1; else T.push({ k: x.k, g: x.g1 }); });
  let r = H, f = start; T.forEach(x => { S.push(...enParts(C, x.k, x.g, r, f)); r = x.g; f = x.k + 1; });
  const R = C.map(c => S.reduce((m, s) => s.k <= c.k ? s.r : m, H));
  return { t, PL, C, lp, H, start, wait, Q, S, R };
}
/* ce que l'accueil montrera à la paie k : le reste à vivre de ce cycle, réserve r et dépenses étalées déduites, partagé entre ses jours.
   less : ce qu'un montant par jour plus bas retire à la dépense du cycle */
const enDay = (PL, C, k, r, less) => C[k].n ? Math.round((C[k].eve + C[k].sp + C[k].gap - (less || 0) - PL.save - r - C[k].ob) / C[k].n) : null;
/* l'état sans les envies : versements et montants par jour rétablis, aucune réserve ; sert de point de comparaison */
function enBare(st, t) { const n = E.copy(st); ((n.envies || {}).list || []).forEach(e => enUndo(n, t, e)); n.envies = { list: [], log: [], plan: [] }; return n; }

/* ---------- Les façons d'y arriver ---------- */
/* La plus petite baisse, répétée n(i) fois au jour i, qui ouvre la paie k au cumul g (base(i) : un gain déjà acquis) ; Infinity si rien n'y suffit */
function enNeed(PL, k, g, n, base) {
  let x = 0; for (let j = k; j < PL.C.length; j++) { const c = PL.C[j]; for (let i = j ? c.x0 : c.x0 - 1; i <= c.x1; i++) { const lack = g + PL.mg[k] + PL.floor + PL.ob[j] - PL.V[i] - (base ? base(i) : 0); if (lack <= 0) continue; const m = n(i); if (!m) return Infinity; x = Math.max(x, lack / m); } }
  return x;
}
const enCount = D => { const L = D.slice().sort((a, b) => a - b); return i => { let n = 0; while (n < L.length && L[n] <= i) n++; return n; }; };
/* Jusqu'à trois façons d'atteindre le prix a, l'envie étant au rang pos de la file (la dernière par défaut) :
   rien : sans rien changer ; vers : un versement programmé réduit, la plus petite baisse (par 5 €, un tiers au moins gardé) à la date la plus
   proche ; tenir : son budget par jour, quand on le dépasse ; jour : un montant par jour plus bas (par 0,50 €, 15 % au plus), dès lundi.
   q : { id : l'envie qu'on modifie (sa façon d'avant est défaite), pos, cut : { rule, x } versement choisi et, si x, sa baisse, to : montant par
   jour choisi }.
   Rend { L : [{ w, k, i, S (parts), per (par jour ce cycle, la première part prise), ... }], best, now (possible aujourd'hui), H, g0, PL, st }. */
function enWays(st, t, a, o, q) {
  q = q || {}; const n = E.copy(st); n.envies = n.envies || {}; n.envies.list = n.envies.list || [];
  if (q.id) { const e = n.envies.list.find(x => x.id === q.id); if (e) { enUndo(n, t, e); if (q.pos == null) q.pos = n.envies.list.indexOf(e); n.envies.list = n.envies.list.filter(x => x !== e); } }
  const B = n.envies.list.slice(0, q.pos == null ? undefined : q.pos), g0 = sum(B), g = g0 + a, first = !sum(n.envies.log), X = enPlan(Object.assign({}, n, { envies: Object.assign({}, n.envies, { list: B }) }), t, o, { first });
  const PL = X.PL, C = X.C, H = X.H, pk = B.length ? X.Q[X.Q.length - 1] : null, k1 = pk && !pk.full ? pk.k : null, dead = !!pk && !pk.full && pk.k == null, s0 = first && !B.length ? 0 : X.start, lo = Math.max(s0, k1 || 0);
  const r0 = Math.max(H, k1 != null ? g0 : 0), f0 = k1 != null ? Math.max(s0, k1) : s0, budget = st.daily && st.daily.on ? st.daily.amount : 0;
  const mk = (w, k, C1, x, less) => { const out = Object.assign({ w, k, C: C1 }, x); if (k == null) return out; out.S = H >= g ? [] : enParts(C1, k, g, r0, Math.min(f0, k)); out.i = k ? C1[k].i : t; const p = out.S[0]; out.per = enDay(PL, C1, 0, p && p.k === 0 ? p.r : k1 != null ? X.R[0] : H, less); return out; };
  /* possible aujourd'hui : la place y est, et celles d'avant sont prêtes sans compter sur un rythme promis jusqu'à plus tard */
  const now = !dead && (H >= g || C[0].sure >= g && X.Q.every(x => x.full || x.r === 0)), z0 = dead ? null : now ? 0 : enReady(C, g, lo), L = [mk('rien', z0, C)], done = { H, g0, g1: g, PL, C, start: s0, dead, now, L, st: n };
  if (dead || z0 === 0) return Object.assign(done, { best: dead ? -1 : 0 });
  const top = z0 == null ? C.length - 1 : z0 - 1, from = k1 != null ? C[k1].i : PL.a + 1;
  /* un versement programmé, plus petit pendant quelques échéances : ni celles déjà modifiées, ni celles d'une autre envie */
  const W = [];
  E.progPlans(n, t).filter(p => p.every === 1).forEach(p => {
    const O = E.progOcc(n, t, n.anchor, C[Math.max(0, top)].x1).filter(x => x.rule === p.id && (x.state === 'next' || x.state === 'due') && x.i >= from && ((n.over || {})[x.id] || {}).amount === undefined); if (!O.length) return;
    const lim = Math.floor(Math.min(...O.map(x => x.a)) * 2 / 3 / 500) * 500, fix = q.cut && q.cut.rule === p.id && q.cut.x ? Math.max(500, Math.min(lim, q.cut.x)) : 0, id = { rule: p.id, label: p.label, dest: p.dest, kind: p.kind, a: p.a, lim }; if (lim < 500) return;
    for (let k = lo; k <= top; k++) { const K = O.filter(x => x.i <= C[k].x1); if (!K.length) continue; const cnt = enCount(K.map(x => x.i)), need = Math.ceil(enNeed(PL, k, g, cnt) / 500) * 500; if (!(need <= (fix || lim)) || need <= 0) continue;
      let x = fix || need, R = enRooms(PL, i => x * cnt(i)); while (!fix && R[k].sure < g && x < lim) { x += 500; R = enRooms(PL, i => x * cnt(i)); } if (R[k].sure < g) continue; W.push(mk('vers', enReady(R, g, lo), R, /* une échéance réduite après l'achat peut l'ouvrir une paie plus tôt */ Object.assign(id, { x, to: p.a - x, n: K.length, ids: K.map(z => z.id), dates: K.map(z => z.i), cost: x * K.length }))); return; }
    if (fix) W.push(mk('vers', null, C, Object.assign(id, { x: fix, to: p.a - fix, n: 0, ids: [], dates: [], cost: 0 })));
  });
  /* le livret d'abord (il sert déjà à mettre de côté), puis la date, puis l'effort */
  W.sort((x, y) => (x.kind === 'inv') - (y.kind === 'inv') || (x.k == null) - (y.k == null) || x.k - y.k || x.cost - y.cost); const V = q.cut && W.find(x => x.rule === q.cut.rule) || W[0]; if (V) L.push(Object.assign(V, { alt: W.filter(x => x !== V).map(x => ({ rule: x.rule, label: x.label, dest: x.dest })) }));
  /* le quotidien : tenir son budget quand on le dépasse ; sinon, ou au choix, le baisser à partir de lundi, semaine par semaine, jusqu'à la paie
     visée. Ce que ça garde, jour après jour : la dépense retenue moins ce qu'on se promet */
  if (budget > 0) {
    const over = o.real != null && o.real > budget + 20 && o.pace > budget, m0 = E.weekMon(t) + 7, min = Math.ceil(budget * .85 / 50) * 50, own = n.weekDly || {};
    const save = (k, to) => { const G = {}, M = []; let c = 0, cost = 0; for (let i = PL.a + 1; i <= PL.last; i++) { if (i < C[k].i && PL.sp[i] > 0) { const m = E.weekMon(i), d = E.dailyOf(n, i), low = to < budget && m >= m0 && i >= from && !own[m] && d > to; if (low && !M.includes(m)) M.push(m); if (low) cost += d - to; if (over || low) c += Math.max(0, PL.sp[i] - (low ? to : d)); } G[i] = c; } return { C: enRooms(PL, i => G[i] || 0), less: G[C[0].x1] || 0, M, cost }; };
    const find = (to, k0) => { for (let k = k0; k <= top; k++) { const Z = save(k, to); if (Z.C[k].sure >= g && (to === budget || Z.M.length)) return Object.assign(Z, { k }); } return null; };
    const push = (to, Z) => L.push(mk(to < budget ? 'jour' : 'tenir', Z ? Z.k : null, Z ? Z.C : C, { to, from: budget, real: o.real, min, weeks: Z && to < budget ? Z.M : [], cost: Z ? Z.cost : 0 }, Z ? Z.less : 0));
    if (q.to != null) { const to = Math.max(min, Math.min(budget, q.to)); push(to, find(to, lo)); }
    else if (over) { const Z = find(budget, lo); if (Z) push(budget, Z); }
    else { let Z = null, to = budget; const k0 = V && V.k != null ? V.k : lo; for (let k = k0; k <= top && !Z; k++) for (to = budget - 50; to >= min && !Z; to -= 50) { const z = save(k, to); if (z.M.length && z.C[k].sure >= g) Z = Object.assign(z, { k, to }); } if (Z) push(Z.to, Z); }
  }
  /* conseillé : sans rien changer si la paie suivante suffit ; sinon le versement, sinon son budget tenu, sinon ce qui rend l'achat possible */
  const at = w => L.findIndex(x => x.w === w && x.k != null), pick = z0 != null && z0 <= Math.max(1, lo) ? 0 : [at('vers'), at('tenir'), z0 == null ? at('jour') : -1, z0 != null ? 0 : -1].find(j => j >= 0);
  return Object.assign(done, { best: pick == null ? -1 : pick });
}
/* applique une façon à l'état (échéances et semaines datées) ; rend ce que l'envie en garde pour pouvoir la défaire */
function enApply(st, t, id, w) {
  if (!w || w.w === 'rien') return null;
  if (w.w === 'vers') { const L = E.progOcc(st, t, st.anchor, t + 440), set = {}; w.ids.forEach(k => { const x = L.find(z => z.id === k); if (!x) return; set[k] = -(x.a - w.x); st.over = Object.assign({}, st.over, { [k]: Object.assign({}, (st.over || {})[k], { amount: set[k] }) }); }); return { w: 'vers', rule: w.rule, label: w.label, dest: w.dest, a: w.a, to: w.to, set, end: Math.max(...w.dates) }; }
  if (w.w === 'jour') { st.weekDly = Object.assign({}, st.weekDly); w.weeks.forEach(m => { st.weekDly[m] = { m: 'perso', a: w.to, at: t, en: id }; }); return { w: 'jour', to: w.to, from: w.from, weeks: w.weeks.slice(), at: t, end: w.i - 1 }; }
  return { w: 'tenir', to: w.to, at: t, end: w.i - 1 };
}
/* défait la façon d'une envie : les échéances pas encore comptées ni validées retrouvent leur montant, les semaines à venir le montant habituel ;
   jamais ce que l'utilisateur a changé depuis */
function enUndo(st, t, e) {
  const w = e && e.way; if (!w) return;
  if (w.w === 'vers') { const L = E.progOcc(st, t, st.anchor, t + 440); st.over = Object.assign({}, st.over); Object.keys(w.set || {}).forEach(k => { const x = L.find(z => z.id === k), v = st.over[k]; if (!x || !v || v.amount !== w.set[k] || (x.state !== 'next' && x.state !== 'due')) return; const c = Object.assign({}, v); delete c.amount; if (Object.keys(c).length) st.over[k] = c; else delete st.over[k]; }); }
  if (w.w === 'jour') { st.weekDly = Object.assign({}, st.weekDly); (w.weeks || []).forEach(m => { const x = st.weekDly[m]; if (m > E.weekMon(t) && x && x.en === e.id && x.a === w.to) delete st.weekDly[m]; }); }
  delete e.way;
}

/* ---------- La réserve au fil des paies ---------- */
const enSet = st => { const V = st.envies = st.envies || {}; ['list', 'log', 'plan', 'fix', 'past'].forEach(k => { V[k] = V[k] || []; }); return V; };
/* Tient la réserve à jour, à chaque enregistrement (modifie st) : à la première mise à jour des soldes qui suit une paie, la part du cycle est
   prise, recalculée sur les vrais soldes ; les parts à venir et les dates sont refaites. Une date ne recule que si le compte ne suit plus ;
   si elle peut avancer, l'app le propose (early) et ne prend rien de plus sans un toucher.
   Rend { part : prise à l'instant, late : [{ id, from, to }], ok : [ids prêtes à l'instant] }, null s'il n'y a rien. Refaite sans effet si rien n'a changé. */
function enKeep(st, t, o, q) {
  if (!st.envies) return null; const V = enSet(st); q = q || {};
  if (!V.list.length) { V.log = []; V.plan = []; delete V.cyc; delete V.early; delete V.hold; } if (!V.list.length && !V.fix.length) return null;
  const ev = { part: 0, late: [], ok: [] }, X = enPlan(st, t, o, q), C = X.C, lp = X.lp;
  /* dépenses étalées : échéance suivante quand la précédente est passée, part du cycle, rendue à la paie qui ouvre le cycle de la dépense */
  V.fix = X.PL.fix.filter(z => z.op).map(z => { const f = z.f, r = { key: f.key, id: z.op.id, cyc: f.cyc, log: z.same ? (f.log || []).slice() : [], plan: [], rel: z.m > 0 ? C[z.m].i : Math.min(t, lp) };
    if (z.m > 0) { const s = z.S.find(x => x.k === 0); if (z.start === 0) { if (s && s.a) r.log.push({ i: f.cyc == null ? t : lp, a: s.a }); r.cyc = lp; } if (sum(r.log) > z.A) r.log.push({ i: t, a: z.A - sum(r.log) }); r.plan = (z.wait ? f.plan.filter(x => x.i <= t) : []).concat(z.S.filter(x => x.k > 0 && x.a).map(x => ({ i: x.i, a: x.a }))); } else { r.log = []; r.cyc = lp; }
    return r; });
  if (V.list.length) {
    const s0 = X.S.find(s => s.k === 0), first = X.start === 0 && s0 ? s0.a : 0, took = X.start === 0;
    if (first) V.log.push({ i: q.first || q.now || !V.log.length ? t : lp, a: first, k: q.first || !V.log.length ? 'dep' : q.now ? 'av' : 'part' }); if (took) { V.cyc = lp; ev.part = first; }
    const Y = took ? enPlan(st, t, o) : X; V.plan = (X.wait ? V.plan.filter(x => x.i <= t) : []).concat(Y.S.filter(s => s.k > 0 && s.a > 0).map(s => ({ i: s.i, a: s.a })));
    /* dates lues une fois la part prise : enregistrer à nouveau, sans rien de neuf, ne les change pas */
    const H = sum(V.log) + (X.wait ? sum(V.plan.filter(x => x.i <= t)) : 0), hd = Y.Q.find(x => H < x.g1);
    Y.Q.forEach(x => { const e = x.e, was = e.due; if (H >= x.g1 && !X.wait) { if (e.ok == null) { e.ok = t; ev.ok.push(e.id); } e.due = e.ok; } else { delete e.ok; e.due = x.k == null ? null : C[x.k].i; if (was !== undefined && e.due !== was && (e.due == null || was != null && e.due > was + 5)) ev.late.push({ id: e.id, from: was, to: e.due }); }
      if (e.due != null && (e.say == null || x !== hd || e.due > e.say + 5)) e.say = e.due; });
    /* possible plus tôt ? jugé une fois par paie, au moment de prendre la part, pour la première de la file */
    const r = hd && hd.k != null ? enReadyOf(Y.PL, Y.C, hd.e, hd.g1, 0) : null, can = r != null && r < hd.k; if (took && !q.first && !q.now) { if (can) V.early = { id: hd.e.id }; else delete V.early; } else if (V.early && (!can || V.early.id !== hd.e.id)) delete V.early;
    if (V.hold && (V.hold.to < t || !H)) delete V.hold;
  }
  return ev;
}
/* l'avance proposée : la paie possible, ce qu'elle demande en plus aujourd'hui, le par jour qui reste ; null si elle ne l'est plus */
function enFast(st, t, o) {
  const V = st.envies; if (!V || !V.early) return null; const X = enPlan(st, t, o), q = X.Q.find(x => !x.full); if (!q || q.e.id !== V.early.id || q.k == null) return null;
  const r = enReadyOf(X.PL, X.C, q.e, q.g1, 0); if (r == null || r >= q.k) return null; const S = enParts(X.C, r, q.g1, X.H, 0);
  return { id: q.e.id, k: r, i: r ? X.C[r].i : t, was: X.C[q.k].i, more: S[0].a, per: enDay(X.PL, X.C, 0, S[0].r), S };
}
/* avancer : la part en plus est prise aujourd'hui, la date promise devient la plus proche */
function enAdvance(st, t, o) { const f = enFast(st, t, o); if (!f) return null; const V = enSet(st), e = V.list.find(z => z.id === f.id); if (f.more > 0) V.log.push({ i: t, a: f.more, k: 'av' }); e.say = f.i; delete V.early; V.cyc = E.lastPay(st, t); enKeep(st, t, o); return f; }
/* Un cycle dérape : au rythme retenu, ce qu'il restera la veille de la paie ne couvre plus la réserve, à plus de 50 €. Compté comme le par jour de
   l'accueil (la veille de la paie, ce qui est mis de côté pour la fin du cycle déduit), et moins ce qui est déjà payé mais pas débité ; ni le
   matelas ni un creux en cours de cycle n'y entrent : la réserve, elle, est encore là. Deux issues, chacune avec son par jour et sa date : reprendre
   le manque dans la réserve, ou la garder et dépenser moins jusqu'à la paie. « Garder » vaut jusqu'à la paie, tant que le manque ne grandit pas de
   50 € encore : hold = { cyc, m : ce qui manque même en tenant ce par jour, pace, from, to }. null si tout est couvert. */
function enLack(st, t, o) {
  const V = st.envies; if (!V || !(V.list || []).length) return null; const X = enPlan(st, t, o), c = X.C[0], miss = Y => Math.ceil((X.H + X.PL.ob[0] + X.PL.save - Y.C[0].eve) / 100) * 100, m = miss(X);
  if (!X.H || m <= EN_TOL || !c.n || (V.hold && V.hold.cyc === X.lp && m < V.hold.m + EN_TOL)) return null;
  const take = Math.min(X.H, m), a = E.copy(st); a.envies.log.push({ i: t, a: -take, k: 'rep' }); const A = enPlan(a, t, o), per = enDay(X.PL, X.C, 0, X.H), hd = X.Q.find(x => !x.full) || X.Q[X.Q.length - 1], id = hd.e.id;
  const win = { from: X.PL.from, to: c.x1, pace: Math.max(0, per) }, B = enPlan(st, t, Object.assign({}, o, { win })), m0 = Math.max(0, miss(B)), due = (Y, e) => { const z = Y.Q.find(x => x.e.id === id); return z.full ? t : z.k == null ? null : Y.C[z.k].i; };
  return { m, take, id, H: X.H, per, real: c.n ? Math.round(c.sp / c.n) : o.pace, pay: c.x1 + 1, a: { per: enDay(A.PL, A.C, 0, A.H), i: due(A), r: A.H }, b: { per, i: due(B) }, hold: { cyc: X.lp, m: m0, pace: win.pace, from: win.from, to: win.to } };
}
/* mouvement choisi à la main, borné à la réserve et à ce qui reste à réserver ; repris, on le suppose dépensé : la date annoncée suit */
function enMove(st, t, a, o, k) {
  const V = enSet(st), H = E.held({ envies: { log: V.log, plan: V.plan } }, t), G = sum(V.list), x = Math.max(-H, Math.min(G - H, a)); if (!x) return 0;
  if (x < 0) { const X = enPlan(st, t, Object.assign({}, o, k === 'rep' ? {} : { pend: (o.pend || 0) - x })), hd = X.Q.find(q => H + x < q.g1); if (hd && hd.k != null) { hd.e.say = Math.max(hd.e.say || 0, X.C[enReadyOf(X.PL, X.C, hd.e, hd.g1, X.start) || hd.k].i); } }
  V.log.push({ i: t, a: x, k: k || 'main' }); delete V.early; enKeep(st, t, o); return x;
}
/* retire de la réserve la part d'une envie (son rang dans le cumul : g0 à g0 + a) ; rend ses mouvements, gardés avec l'achat */
function enPull(V, g0, a) {
  const al = c => Math.max(0, Math.min(a, c - g0)), out = [], L = []; let c = 0;
  V.log.forEach(m => { const b = al(c); c += m.a; const d = al(c) - b; if (d) out.push({ i: m.i, a: d, k: m.k }); if (m.a - d) L.push(Object.assign({}, m, { a: m.a - d })); });
  V.log = L; return out;
}
/* la file après un départ ou un changement d'ordre : la nouvelle première reprend la date que le compte permet */
function enHead(V, was) { const h = V.list[0]; if (h && h.id !== was) h.say = null; if (!V.list.length) { V.log = []; V.plan = []; delete V.cyc; } delete V.early; delete V.hold; }
/* C'est acheté : la part de l'envie quitte la réserve, l'achat entre dans les opérations (x : { id, i }) sauf s'il est déjà dans les soldes saisis
   (x : null). day : le jour de l'achat, pour la liste des achats (x.i peut être plus tard : une opération compte après la dernière saisie).
   Le versement ou le montant par jour réduit revient dès maintenant si le compte le permet, sinon à la date prévue. */
function enBuy(st, t, id, price, x, o, day) {
  const V = enSet(st), e = V.list.find(z => z.id === id); if (!e) return null; const j = V.list.indexOf(e), g0 = sum(V.list.slice(0, j)), was = V.list[0].id, H = sum(V.log) + sum(V.plan.filter(p => p.i <= t)), got = Math.max(0, Math.min(e.a, H - g0));
  if (V.plan.some(p => p.i <= t)) { V.log = V.log.concat(V.plan.filter(p => p.i <= t).map(p => ({ i: p.i, a: p.a, k: 'part' }))); V.plan = V.plan.filter(p => p.i > t); V.cyc = E.lastPay(st, t); }
  const rows = enPull(V, g0, e.a); V.list = V.list.filter(z => z !== e); if (x) st.extras = st.extras.concat({ id: x.id, i: x.i, amount: -price, label: e.name, dest: '' });
  let back = true; if (e.way) { const n = E.copy(st), c = E.copy(e); enUndo(n, t, c); back = enPlace(n, t, o).C[0].room >= 0; if (back) enUndo(st, t, e); }
  V.past.push({ id: e.id, name: e.name, ico: e.ico, a: e.a, paid: price, i: day != null ? day : x ? Math.min(t, x.i) : t, at: e.at, got, log: rows, way: e.way && !back ? e.way : undefined }); V.past = V.past.slice(-60);
  enHead(V, was); enKeep(st, t, o); return { got, back, e };
}
/* abandonner : keep, sa part reste dans la réserve pour les suivantes ; sinon elle revient au reste à vivre */
function enDrop(st, t, id, keep, o) {
  const V = enSet(st), e = V.list.find(z => z.id === id); if (!e) return 0; const g0 = sum(V.list.slice(0, V.list.indexOf(e))), was = V.list[0].id; if (V.plan.some(p => p.i <= t)) { V.log = V.log.concat(V.plan.filter(p => p.i <= t).map(p => ({ i: p.i, a: p.a, k: 'part' }))); V.plan = V.plan.filter(p => p.i > t); V.cyc = E.lastPay(st, t); }
  const b = sum(V.log); if (!keep || V.list.length < 2) enPull(V, g0, e.a); const back = b - sum(V.log); enUndo(st, t, e); V.list = V.list.filter(z => z !== e); enHead(V, was); enKeep(st, t, o); return back;
}
/* ajoute une envie (ou en remplace une : e.id connu) au rang pos de la file, avec la façon choisie (une ligne de enWays) ; la première part est
   prise aussitôt */
function enAdd(st, t, e, w, o, pos) {
  const V = enSet(st), old = V.list.find(x => x.id === e.id), was = V.list.length ? V.list[0].id : null, x = old || Object.assign({ at: t }, e); if (old) { enUndo(st, t, old); Object.assign(old, { name: e.name, ico: e.ico, a: e.a }); }
  const at = pos != null ? pos : old ? V.list.indexOf(old) : V.list.length; V.list = V.list.filter(z => z !== x); V.list.splice(at, 0, x); if (V.list.length > 1 && V.list[0].id !== was && V.list[0] !== x) V.list[0].say = null;
  const alone = V.list[0] === x && !sum(V.log); x.say = w && w.k != null ? w.i : null; delete x.due; const y = enApply(st, t, x.id, w); if (y) x.way = y;
  x.was = x.say; if (V.list[0].id !== was) delete V.early; if (alone) delete V.cyc; const now = !!w && w.k === 0; if (now) V.list.slice(0, V.list.indexOf(x) + 1).forEach(z => { if (z.ok == null) z.say = t; }); return enKeep(st, t, o, { first: alone, now });
}
function enOrder(st, t, ids, o) { const V = enSet(st), was = V.list.length ? V.list[0].id : null; V.list = ids.map(k => V.list.find(e => e.id === k)).filter(Boolean).concat(V.list.filter(e => !ids.includes(e.id))); enHead(V, was); enKeep(st, t, o); }
/* étaler une dépense à date fixe, ou cesser */
function enFix(st, t, key, on, o) { const V = enSet(st); V.fix = V.fix.filter(f => f.key !== key); if (on) V.fix.push({ key, id: '', log: [], plan: [], rel: 0 }); enKeep(st, t, o); }
/* Le relevé d'une envie : ce que chaque mouvement de la réserve lui a donné ou repris, puis les parts prévues et l'achat.
   Rend [{ i, a, r : cumul, k, st : 'past' | 'next' }] ; le dernier cumul passé est sa part, le dernier prévu zéro. */
function enLedger(st, X, id) {
  const V = st.envies, q = X.Q.find(z => z.e.id === id), al = c => Math.max(0, Math.min(q.e.a, c - q.g0)), out = []; let c = 0;
  const add = (i, a, k, s) => { const b = al(c); c += a; const d = al(c) - b; if (d) out.push({ i, a: d, r: al(c), k, st: s }); };
  V.log.forEach(m => add(m.i, m.a, m.k, 'past')); if (X.wait) V.plan.filter(p => p.i <= X.t).forEach(p => add(p.i, p.a, 'part', 'past')); X.S.forEach(s => add(s.i, s.a, 'part', 'next'));
  if (q.k != null) out.push({ i: q.full ? X.t : X.C[q.k].i, a: -q.e.a, r: 0, k: 'achat', st: 'next' });
  return out;
}
return { enPlace, enRooms, enReady, enParts, enPlan, enDay, enBare, enWays, enKeep, enFast, enAdvance, enLack, enMove, enBuy, enDrop, enAdd, enOrder, enFix, enFixes, enLedger, enUndo, EN_TOL };
}
if (typeof module !== 'undefined') module.exports = makeEnvies; else Object.assign(root.Engine, makeEnvies(root.Engine));
})(this);
