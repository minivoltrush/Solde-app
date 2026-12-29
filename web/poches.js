/* Solde : les poches d'un livret. Pur, testé sous Node (test/poches.js).
   Une poche est une part d'un livret gardée pour un achat : un nom, un prix, un livret. L'argent ne bouge pas, la poche dit seulement à quoi il
   servira. Elle ne change ni le solde du livret, ni le reste à vivre, ni le patrimoine ; un projet d'épargne compte le livret entier, sauf s'il
   demande le contraire (noPots, epargne/projets.js).
   Ce qu'une poche contient n'est jamais enregistré : il se relit, jour après jour, dans les mouvements du livret qui portent son nom (potRun). Un
   mouvement modifié, déplacé ou supprimé la change donc de lui-même.
   st.pots = [{ id, name, ico, a : le prix, at : créée le, sav : id du livret (null : elle en attend un), log : [{ i, a, s, z }], done : { i, a : payé },
   mute : le jour où elle s'est remplie, si « La somme est là » a été écartée }], dans l'ordre de création. log : la part changée à la main, sans mouvement d'argent
   (« déjà de côté »), dans le livret s ; z : comptée après les retraits de ce jour-là.
   Portent le nom d'une poche : moves[].pot (l'argent qui arrive) et potF (celui qui part), savings[].ops[].pot, extras[].pot, et
   monthly[].pots = [{ i, p }], la poche servie à partir du jour i (comme amts : en changer ne touche pas aux versements passés).
   Règles : une poche ne dépasse pas son prix, le surplus d'un versement va au reste du livret ; un retrait se prend dans la poche qu'il nomme, sinon
   dans le reste ; si le livret descend sous la somme de ses poches, la dernière créée paie d'abord ; les intérêts vont au reste.
   Dépend de E (engine.js : segs, ruleActive, shapeNext, amtAt ; epargne.js : savingOps, savingAt, isInt ; programme.js : progStop ; recherche.js :
   findWords). Montants en centimes, jours depuis 1970. */
(function (root) {
'use strict';
function makePots(E) {
const sum = (L, f) => L.reduce((t, x) => t + f(x), 0);
/* un argent bloqué ne paie pas un achat : ces placements n'ont pas de poche */
const LOCKED = ['pel', 'cat', 'parts', 'av'], potCan = acc => !LOCKED.includes(acc.type);
const potFind = (st, id) => (st.pots || []).find(p => p.id === id);
const potAcc = (st, p) => (p && p.sav && (st.savings || []).find(a => a.id === p.sav)) || null;

/* ---------- La poche servie par une échéance ---------- */
/* au jour nominal i ('' : juste le livret), et depuis le dernier changement */
const potAt = (r, i) => { let p = ''; (r.pots || []).forEach(x => { if (x.i <= i) p = x.p; }); return p; };
const potLast = r => potAt(r, Infinity);
/* change la poche servie à partir du jour i. Modifie r. */
function potAtSet(r, i, p) {
  const L = (r.pots || []).filter(x => x.i < i); if ((L.length ? L[L.length - 1].p : '') !== (p || '')) L.push({ i, p: p || '' });
  if (L.length) r.pots = L; else delete r.pots; return r;
}
/* les versements de chaque mois qui remplissent une poche : [{ r, a, every, next }] */
function potRules(st, id, t) {
  const p = potFind(st, id); if (!p || p.done || !p.sav) return [];
  return (st.monthly || []).filter(r => r.dest === p.sav && potLast(r) === id && E.ruleActive(r)).map(r => {
    const G = E.segs(r), g = G[G.length - 1], n = E.shapeNext(g, Math.max(t, (g.from || 0) - 1), 1, st)[0]; return { r, a: -E.amtAt(r, n != null ? n : t), every: g.every || 1, next: n != null ? n : null };
  }).filter(x => x.a > 0);
}

/* ---------- Ce que contiennent les poches d'un livret ---------- */
/* Du premier mouvement au jour to. Le même jour : les versements, ce qui a été changé à la main, les retraits, le relevé, puis l'achat qui ferme la poche.
   Un mouvement d'avant le solde de départ du livret compte dans sa poche : ce solde le contient. list : E.savingOps, s'il est déjà lu.
   Rend { L : [{ p, v, flows : [{ i, a, v : ce que la poche contient ensuite, k, l, id }] }], sum, bal : le solde du livret, rest : sans ses poches, to }.
   k : in (versement), out (retrait), set (changée à la main), cut (le livret est descendu trop bas), end (achetée). */
function potRun(st, acc, to, list) {
  const L = (st.pots || []).filter(p => p.sav === acc.id).map(p => ({ p, v: 0, end: false, flows: [] })), by = new Map(L.map(x => [x.p.id, x])), D = new Map(), i0 = acc.start ? acc.start.i : -Infinity;
  const put = (i, k, e) => { if (!(i <= to)) return; if (!D.has(i)) D.set(i, []); D.get(i).push(Object.assign({ k }, e)); };
  (list || E.savingOps(st, acc, to)).forEach(o => put(o.i, o.bal != null ? 4 : o.amount < 0 ? 2 : 0, { o }));
  L.forEach(x => { (x.p.log || []).forEach(l => { if (l.s === acc.id) put(l.i, l.z ? 3 : 1, { x, a: l.a }); }); if (x.p.done) put(x.p.done.i, 5, { x }); });
  let bal = acc.start ? acc.start.v : 0;
  const move = (x, a, i, k, o) => { const v = Math.max(0, Math.min(x.p.a, x.v + a)), d = v - x.v; if (!d || x.end) return; x.v = v; x.flows.push(Object.assign({ i, a: d, v, k }, o ? { l: o.label || '', id: o.id } : null)); };
  if (L.length && i0 > -Infinity && i0 <= to && !D.has(i0)) D.set(i0, []);
  [...D.keys()].sort((a, b) => a - b).forEach(i => {
    D.get(i).sort((a, b) => a.k - b.k).forEach(e => {
      if (e.o) { const o = e.o, x = o.bal == null && o.pot ? by.get(o.pot) : null; if (i >= i0) bal = o.bal != null ? o.bal : bal + o.amount; if (x) move(x, o.amount, i, o.amount > 0 ? 'in' : 'out', o); }
      else if (e.k === 5) { move(e.x, -e.x.v, i, 'end'); e.x.end = true; }
      else move(e.x, e.a, i, 'set');
    });
    if (i < i0) return; let over = sum(L, x => x.v) - Math.max(0, bal);
    for (let k = L.length - 1; k >= 0 && over > 0; k--) { const c = Math.min(L[k].v, over); if (c) move(L[k], -c, i, 'cut'); over -= c; }
  });
  const s = sum(L, x => x.v); return { L, sum: s, bal, rest: bal - s, to };
}
/* ce que contient une poche au jour t */
const potIn = (st, id, t) => { const acc = potAcc(st, potFind(st, id)); return acc ? potRun(st, acc, t).L.find(x => x.p.id === id).v : 0; };
/* Une poche au jour t : { p, acc, v, miss : ce qu'il manque, full, past et next : ses mouvements passés, puis à venir jusqu'à la somme, ready : le jour où
   elle y sera (null : pas d'ici cinq ans), rules : ses versements de chaque mois (potRules) } */
const FAR = 1830;
function potSee(st, id, t) {
  const p = potFind(st, id), acc = potAcc(st, p); if (!p) return null; if (!acc) return { p, acc: null, v: 0, miss: p.a, full: false, past: [], next: [], ready: null, rules: [] };
  const F = potRun(st, acc, t + FAR).L.find(x => x.p === p).flows, past = F.filter(f => f.i <= t), v = past.length ? past[past.length - 1].v : 0, full = !p.done && v >= p.a, next = F.filter(f => f.i > t), k = full ? -1 : next.findIndex(f => f.v >= p.a);
  return { p, acc, v, miss: Math.max(0, p.a - v), full, past, next: k < 0 ? next : next.slice(0, k + 1), ready: k < 0 ? null : next[k].i, rules: potRules(st, id, t) };
}
/* les poches ouvertes, avec leur livret et ce qu'elles contiennent au jour t : [{ p, acc, v, full }], dans l'ordre de création */
function potList(st, t) {
  const V = new Map(); (st.savings || []).forEach(a => { if ((st.pots || []).some(p => p.sav === a.id && !p.done)) potRun(st, a, t).L.forEach(x => V.set(x.p, x.v)); });
  return (st.pots || []).filter(p => !p.done).map(p => ({ p, acc: potAcc(st, p), v: V.get(p) || 0, full: V.get(p) >= p.a }));
}
/* Les mêmes, rangées pour une liste : les pleines d'abord, puis la plus avancée ; sans livret, elles n'y sont pas. ready : le jour où la somme y sera, comme
   potSee, en ne lisant chaque livret qu'une fois. [{ p, acc, v, miss, full, ready }] */
function potRank(st, t) {
  const out = []; (st.savings || []).forEach(a => { if ((st.pots || []).some(p => p.sav === a.id && !p.done)) potRun(st, a, t + FAR).L.forEach(({ p, flows }) => {
    if (p.done) return; const was = flows.filter(f => f.i <= t).pop(), v = was ? was.v : 0, full = v >= p.a, n = full ? null : flows.find(f => f.i > t && f.v >= p.a);
    out.push({ p, acc: a, v, miss: Math.max(0, p.a - v), full, ready: n ? n.i : null }); }); });
  return out.sort((x, y) => y.full - x.full || y.v / y.p.a - x.v / x.p.a);
}
/* les poches qu'un mouvement finit de remplir dans ]from, to] : [{ p, i, k : la sorte de mouvement }], par jour */
function potFull(st, from, to) {
  const out = []; (st.savings || []).forEach(a => { if ((st.pots || []).some(p => p.sav === a.id && !p.done)) potRun(st, a, to).L.forEach(x => { if (x.p.done) return; const k = x.flows.findIndex(f => f.v >= x.p.a && f.i > from), was = x.flows.filter(f => f.i <= from).pop(); if (k >= 0 && !(was && was.v >= x.p.a)) out.push({ p: x.p, i: x.flows[k].i, k: x.flows[k].k }); }); });
  return out.sort((x, y) => x.i - y.i);
}
/* Le livret sans ses poches (R : potRun, list : E.savingOps) : ses mouvements après le jour t, moins ce qui entre dans ses poches, plus ce qui en sort. [{ i, amount }] */
function potRestOps(R, list, t) {
  const M = new Map(), add = (i, a) => { if (i > t && i <= R.to) M.set(i, (M.get(i) || 0) + a); };
  list.forEach(o => { if (o.bal == null) add(o.i, o.amount); }); R.L.forEach(x => x.flows.forEach(f => add(f.i, -f.a)));
  return [...M].filter(x => x[1]).map(([i, amount]) => ({ i, amount })).sort((a, b) => a.i - b.i);
}

/* ---------- Les mouvements déjà faits pour elle ---------- */
/* les mots d'un virement ordinaire n'apprennent rien */
const PLAIN = new Set('virement virer versement verser verse epargne livret compte ldd ldds lep cel poche projet achat argent cote mensuel mois chaque'.split(' '));
const words = s => (E.findWords(s) || []).filter(w => !PLAIN.has(w) && w.length > 1);
/* Ce qui est arrivé sur le livret avec le nom de la poche dans son libellé (« PC », « Virement PC »), sans poche encore : { n, a : leur somme, month : par
   mois encore, ids : ce que potTie rattache }. Une échéance de chaque mois est rattachée en entier, passé et avenir. */
function potNamed(st, acc, name, t) {
  const A = words(name), out = { n: 0, a: 0, month: 0, ids: [] }; if (!A.length || !acc) return out;
  const hit = l => { const B = words(l); return B.length > 0 && (A.every(w => B.includes(w)) || B.every(w => A.includes(w))); };
  const R = (st.monthly || []).filter(r => r.dest === acc.id && !(r.pots || []).length && hit(r.label)), rid = id => id.slice(2, id.lastIndexOf('@'));
  R.forEach(r => { out.ids.push('r:' + r.id); if (E.ruleActive(r)) { const G = E.segs(r); out.month += Math.round(-E.amtAt(r, t) / (G[G.length - 1].every || 1)); } });
  E.savingOps(st, acc, t).forEach(o => {
    if (!(o.amount > 0) || o.i > t || o.pot || E.isInt(o)) return; const auto = o.id.startsWith('l:'), rule = auto && o.id.includes('@');
    if (rule ? !R.some(r => r.id === rid(o.id)) : !hit(o.label)) return; out.n++; out.a += o.amount; if (!rule) out.ids.push(auto ? 'x:' + o.id.slice(2) : o.move != null ? o.id : 'o:' + o.id);
  });
  return out;
}
/* rattache ces mouvements à la poche id. Modifie st. */
function potTie(st, acc, id, ids) {
  (ids || []).forEach(q => {
    const j = q.indexOf(':'), k = q.slice(0, j), x = q.slice(j + 1), find = L => (L || []).find(y => y.id === x);
    if (k === 'r') { const r = find(st.monthly); if (r) r.pots = [{ i: 0, p: id }]; return; }
    const o = k === 'mv' ? find(st.moves) : k === 'x' ? find(st.extras) : find(acc.ops); if (o) o.pot = id;
  });
}

/* ---------- Les gestes (modifient st) ---------- */
/* Ajoute une poche, ou la change (x.id connu) : { id, name, ico, a, sav, ids : les mouvements à lui rattacher, v : ce qu'elle doit contenir, au plus ce que
   le livret a de libre (absent : ce que disent ses mouvements) }. Une fois enregistrée, elle contient v. */
function potPut(st, t, x) {
  const L = st.pots = st.pots || []; let p = potFind(st, x.id); if (!p) L.push(p = { id: x.id, at: t, log: [] });
  Object.assign(p, { name: x.name, ico: x.ico || '', a: x.a, sav: x.sav || null }); const acc = potAcc(st, p); if (!acc) return p; potTie(st, acc, p.id, x.ids); if (x.v == null) return p;
  const R = potRun(st, acc, t), was = R.L.find(y => y.p === p).v, goal = Math.max(0, Math.min(x.v, p.a, R.rest + was)), log = p.log || []; if (goal === was) return p;
  /* avant les retraits du jour ; après eux, si l'un d'eux empêche d'arriver au montant voulu */
  for (const z of [0, 1]) { p.log = log.concat(Object.assign({ i: t, a: goal - was, s: acc.id }, z ? { z: 1 } : null)); if (potIn(st, p.id, t) === goal) break; }
  return p;
}
/* C'est acheté : la poche se ferme au jour day, ce qu'elle contient encore va au reste du livret. o : { a : prix payé, x : { id, i }, la dépense à noter
   (null : déjà dans les soldes saisis), stop : arrêter ses versements de chaque mois }. L'argent qui revient du livret est un virement (E.moveIn). */
function potBuy(st, t, id, day, o) {
  const p = potFind(st, id); if (!p) return null; if (o.stop) potRules(st, id, t).forEach(x => E.progStop(st, t, x.r.id));
  p.done = { i: day, a: o.a }; delete p.mute; if (o.x) st.extras = st.extras.concat({ id: o.x.id, i: o.x.i, amount: -o.a, label: p.name, dest: '' }); return p;
}
/* supprime une poche : son argent reste sur le livret, ses mouvements aussi */
function potDrop(st, id) {
  const off = (o, k) => { if (o[k] === id) delete o[k]; }; st.pots = (st.pots || []).filter(p => p.id !== id); if (!st.pots.length) delete st.pots;
  (st.moves || []).forEach(m => { off(m, 'pot'); off(m, 'potF'); }); (st.extras || []).forEach(e => off(e, 'pot')); (st.savings || []).forEach(a => (a.ops || []).forEach(o => off(o, 'pot')));
  (st.monthly || []).forEach(r => { if (!r.pots) return; const L = r.pots.map(x => x.p === id ? { i: x.i, p: '' } : x).filter((x, k, X) => x.p !== (k ? X[k - 1].p : '')); if (L.length) r.pots = L; else delete r.pots; });
}
/* le livret proposé d'office : celui de la dernière poche, sinon le plus rempli ; null sans livret disponible */
function potHome(st, t) {
  const L = (st.savings || []).filter(potCan), last = (st.pots || []).filter(p => !p.done && L.some(a => a.id === p.sav)).pop(); if (last) return last.sav;
  return L.map(a => ({ id: a.id, v: E.savingAt(a, t, E.savingOps(st, a, t)) })).sort((a, b) => b.v - a.v).map(a => a.id)[0] || null;
}
/* les poches dont le livret n'existe plus, ou pas encore : elles prennent celui qu'on vient d'ajouter */
function potHost(st, t) { const L = (st.pots || []).filter(p => !p.done && !potAcc(st, p)); if (!L.length) return; L.forEach(p => { p.sav = null; }); const id = potHome(st, t); if (id) L.forEach(p => { p.sav = id; }); }
/* les achats faits, pour le récap de l'année : [{ i, name, ico, paid }] */
const potBought = st => (st.pots || []).filter(p => p.done).map(p => ({ i: p.done.i, name: p.name, ico: p.ico, paid: p.done.a }));

/* ---------- Au chargement et à l'import (modifie st) ----------
   Les envies d'avant la 4.4.5 deviennent des poches vides dans le livret proposé d'office : leur part n'était qu'un calcul, elle revient au reste à vivre.
   Puis ce qui n'a pas la forme attendue est écarté. */
function potSafe(st, t) {
  if (!st) return st; const obj = v => !!v && typeof v === 'object' && !Array.isArray(v), arr = v => Array.isArray(v) ? v.filter(obj) : [], num = v => typeof v === 'number' && isFinite(v) && Math.abs(v) < 1e13, day = Number.isInteger, str = v => typeof v === 'string' ? v : '';
  if (st.envies !== undefined) {
    let sav = null; try { sav = potHome(st, t); } catch (e) {} /* un livret illisible n'empêche pas l'app de s'ouvrir */
    const V = obj(st.envies) ? st.envies : {}, one = (e, done) => Object.assign({ id: e.id, name: e.name, ico: e.ico, a: e.a, at: e.at, sav, log: [] }, done ? { done } : null);
    st.pots = arr(st.pots).concat(arr(V.past).map(e => one(e, { i: e.i, a: e.paid })), arr(V.list).map(e => one(e))); delete st.envies; if (st.settings && st.settings.mix) delete st.settings.mix.env;
  }
  if (st.pots !== undefined) {
    const seen = new Set(); st.pots = arr(st.pots).filter(p => { const ok = str(p.id) && !seen.has(p.id) && num(p.a) && p.a > 0 && (p.done === undefined || (obj(p.done) && day(p.done.i) && num(p.done.a))); if (ok) seen.add(p.id); return ok; }).map(p => {
      const q = { id: p.id, name: str(p.name), ico: str(p.ico), a: p.a, at: day(p.at) ? p.at : p.done ? p.done.i : t, sav: str(p.sav) || null, log: arr(p.log).filter(x => day(x.i) && num(x.a) && str(x.s)) }; if (p.done) q.done = p.done; if (day(p.mute)) q.mute = p.mute; return q; });
    if (!st.pots.length) delete st.pots;
  }
  arr(st.monthly).forEach(r => { if (r.pots === undefined) return; const L = arr(r.pots).filter(x => day(x.i) && typeof x.p === 'string'); if (L.length) r.pots = L; else delete r.pots; }); return st;
}
return { potCan, potFind, potAcc, potAt, potLast, potAtSet, potRules, potRun, potIn, potSee, potList, potRank, potFull, potRestOps, potNamed, potPut, potBuy, potDrop, potHome, potHost, potBought, potSafe };
}
if (typeof module !== 'undefined') module.exports = makePots; else Object.assign(root.Engine, makePots(root.Engine));
})(this);
