/* Solde : la carte à débit différé (option settings.carte, coupée d'office). Pur, testé sous Node (test/carte.js).
   La banque prélève d'un coup, une fois par mois, tous les achats du mois. On les note un à un (S.card.ops) ; leur total est une seule opération
   prévue, « Carte à débit différé » (card@<mois du débit>), rendue par E.ops : reste à vivre, courbe, À venir et mise à jour la voient donc comme
   les autres. Un achat noté baisse le reste à vivre tout de suite, et le compte seulement le jour du débit. Prévu après la fin de la période, il est mis
   de côté dès qu'il est noté (cardLater). Un retrait d'espèces (o.c) n'attend pas : la banque le débite le jour même. C'est une opération du compte
   (E.ops, kind « retrait »), hors de tout débit ; il se note, se corrige et compte dans les dépenses comme un achat. Règle tenue et testée : tout ce
   qui est noté d'avance baisse le reste à vivre de son montant exact, dès maintenant, sauf ce qu'un projet ou le quotidien déjà retiré paie.
   La période d'un débit : du lendemain d'un arrêté au suivant (cut : le dernier jour d'achat compté ; 0 : le jour du débit).
   Le reste à vivre (E.summary, s.card) : ce qu'on peut encore mettre sur ce débit sans que le compte passe sous zéro avant le débit suivant. C'est le
   solde et les opérations jusqu'à son point le plus bas entre les deux débits (s.to), partagés entre aujourd'hui et le dernier jour de la période.
   S.card = { day : jour du débit (31 : fin du mois), cut, bank : le compte débité, from, at, b0 : jour, heure (ms) et total des comptes au départ,
     ops : [{ id, i : jour d'achat, at, a : centimes, l : libellé, x : 1 si ce n'est pas du quotidien, k : mois de son débit, init : 1 si c'est le
     total déjà sur la carte au départ, fix : 1 si c'est la différence avec le total de la banque, c : 1 si c'est un retrait (alors sans k) }], paid : { [k] : { i, at, a, n, d } } : les débits
     passés dans une mise à jour }.
   Une échéance de Chaque mois payée avec la carte (r.card : à partir de ce jour) n'est plus une opération du compte : elle rejoint le total du mois.
   Dépend de E (engine.js). Montants en centimes, jours depuis 1970, k = année × 12 + mois. */
(function (root) {
'use strict';
function makeCarte(E) {
const LABEL = 'Carte à débit différé', mkey = i => { const p = E.parts(i); return p.y * 12 + p.m; }, sum = (L, f) => L.reduce((t, x) => t + f(x), 0);
const cardOn = st => !!(st && st.settings && st.settings.carte && st.card && st.card.day > 0);
/* ---------- Les dates d'un débit ---------- */
const dom = (k, d) => E.monthDay(Math.floor(k / 12), k % 12, d);
/* jour du débit du mois k ; option jours ouvrés : en fin de mois le jour ouvré d'avant, sinon le suivant */
const debit = (st, k) => { const i = dom(k, st.card.day); return st.settings.workdays ? E.toWorkday(i, st.card.day > 27 ? -1 : 1) : i; };
/* jour où il est attendu : déplacé, ou pas encore passé à la dernière mise à jour (over) */
const dueAt = (st, k) => { const o = (st.over || {})['card@' + k]; return o && o.i != null ? o.i : debit(st, k); };
const paidAt = (st, k) => (st.card.paid || {})[k] || null;
/* dernier jour d'achat compté dans le débit k : l'arrêté (le mois d'avant s'il tombe après le jour du débit), jamais après le débit lui-même */
function cutAt(st, k) {
  const c = st.card, u = c.cut && c.cut !== c.day ? c.cut : 0, d = debit(st, k), i = u ? Math.min(d, dom(u < c.day ? k : k - 1, u)) : d, p = paidAt(st, k);
  return Math.min(i, p ? p.i : dueAt(st, k));
}
/* déjà prélevé (validé, ou son jour est derrière la dernière mise à jour sans rien à prélever) : un achat oublié rejoint le débit suivant */
const shut = (st, k) => !!paidAt(st, k) || dueAt(st, k) <= st.anchor;
/* plus d'achat nouveau dans ce débit : prélevé, ou son montant confirmé le jour venu (over.ok) */
const full = (st, k) => shut(st, k) || E.isOk(st, 'card@' + k);
const cardK = (st, k) => ({ k, c0: cutAt(st, k - 1) + 1, c1: cutAt(st, k), d: dueAt(st, k) });
/* la période qui reçoit un achat du jour i ; celle d'aujourd'hui */
function cardPer(st, i) { let k = mkey(i) - 1; while (cutAt(st, k) < i || full(st, k)) k++; return cardK(st, k); }
/* la période du jour t, pour le reste à vivre : c0 à c1 (achats), d (débit), d2 (débit suivant) ; end et next la ferment, comme deux paies ;
   until : jusqu'où projeter le solde */
function cardSpan(st, t) {
  const p = cardPer(st, t), n = cardK(st, p.k + 1);
  return Object.assign(p, { d2: Math.max(n.d, p.d + 1), end: { i: p.c1 + 1, amount: 0, card: true }, next: { i: n.c1 + 1, amount: 0, card: true }, until: Math.max(n.d, n.c1 + 1) });
}
/* ---------- Les achats ---------- */
/* index des achats notés, par débit et par jour ; toute modification passe par une copie de S (cardPut), donc par un nouveau tableau */
const IX = new WeakMap(), NONE = [];
function index(st) {
  const L = st.card.ops || NONE, c = IX.get(L); if (c && c.n === L.length) return c; const x = { n: L.length, k: {}, q: {} };
  L.forEach(o => { if (!o.c) (x.k[o.k] = x.k[o.k] || []).push(o); if (!o.x && !o.init) x.q[o.i] = (x.q[o.i] || 0) + o.a; }); IX.set(L, x); return x;
}
/* ce qui est noté au quotidien le jour i */
const cardNoted = (st, i) => Math.max(0, index(st).q[i] || 0);
/* Le quotidien encore attendu, jour par jour, du jour a au jour b : le montant de chaque jour moins ce qui y est déjà noté, achat prévu compris (il pèse
   sur le reste à vivre dès qu'il est noté, et ne compte pas deux fois). Un achat plus gros que son jour est payé comme par le budget de la semaine : par ce
   que les jours d'avant, à partir de a, n'auront pas dépensé, du plus proche au plus lointain ; ce qui manque encore est un dépassement. Un jour de projet
   a son propre budget. Rend { jour : centimes } ; cardRest : leur total a, et n, les jours où il reste quelque chose. Sans carte, le montant du jour, moins sa part des dépenses étalées. */
function cardDays(st, a, b) {
  const L = {}, on = cardOn(st);
  for (let i = a; i <= b; i++) {
    let x = on ? E.dailyOf(st, i) - cardNoted(st, i) : E.dayCash(st, i); if (x < 0 && !E.tripAt(st, i)) for (let j = i - 1; x < 0 && j >= a && E.weekMon(j) === E.weekMon(i); j--) { const g = Math.min(-x, L[j]); L[j] -= g; x += g; }
    L[i] = Math.max(0, x);
  }
  return L;
}
const cardRest = (st, a, b) => { const V = Object.values(cardDays(st, a, b)); return { a: sum(V, x => x), n: V.filter(x => x > 0).length }; };
/* les échéances de Chaque mois payées avec la carte, du jour a au jour b ; celles d'avant le départ sont dans le total « déjà sur la carte » */
function cardRules(st, a, b) {
  const out = [], k0 = mkey(a) - 1, k1 = mkey(b) + 1, one = (r, o) => {
    const w = (st.over || {})[o.id] || {}, i = w.i != null ? w.i : o.nominal, v = w.amount != null ? w.amount : o.amount; if (w.cancel || o.nominal < Math.max(r.card, st.card.from || 0) || i < a || i > b || !(v < 0)) return;
    out.push({ id: o.id, i, a: -v, l: r.label, x: 1, auto: 1, rule: r.id }); };
  (st.monthly || []).forEach(r => { if (r.card == null) return; for (let k = k0; k <= k1; k++) E.ruleOcc(st, r, k).forEach(o => one(r, o)); });
  E.movedOcc(st, k0, k1, a - 1, b).forEach(([r, o]) => { if (r.card != null) one(r, o); });
  return out;
}
/* les achats qui ne sont pas du quotidien et les échéances de la carte, du jour a au jour b, comme des opérations du jour de l'achat : la dépense a
   lieu ce jour-là, même si le compte ne bouge que le jour du débit (cash flow, budget, historique) */
function cardOps(st, a, b) {
  return (st.card.ops || NONE).filter(o => o.x && !o.init && o.i >= a && o.i <= b).map(o => ({ id: o.id, i: o.i, amount: -o.a, label: o.l || (o.c ? 'Retrait' : 'Achat'), kind: 'exceptionnel', buy: 1 }))
    .concat(cardRules(st, a, b).map(o => ({ id: o.id, i: o.i, amount: -o.a, label: o.l, kind: 'mensuel', rule: o.rule, buy: 1 })));
}
/* ce qui était déjà sur la carte au départ, pour les achats du jour a au jour b : du quotidien, sans en connaître les jours (budget) ; un achat du
   quotidien daté d'avant le départ en est, l'historique ne commence qu'au départ */
const cardInit = (st, a, b) => sum((st.card.ops || NONE).filter(o => (o.init || (!o.x && o.i < st.card.from)) && o.i >= a && o.i <= b), o => o.a);
/* tout ce que porte le débit k, dans l'ordre des jours : achats notés et échéances de la carte, à venir comprises */
function cardItems(st, k) { const p = cardK(st, k); return (index(st).k[k] || []).concat(cardRules(st, p.c0, p.c1)).sort((x, y) => x.i - y.i || (x.at || 0) - (y.at || 0)); }
/* le total d'un débit au jour t (celui qu'affiche la banque), et ce qu'il portera en plus d'ici l'arrêté (échéances de la carte) */
function cardSum(st, k, t) { const L = cardItems(st, k), now = L.filter(o => t == null || o.i <= t); return { a: sum(now, o => o.a), n: now.filter(o => !o.init && !o.fix).length, next: sum(L, o => o.a) - sum(now, o => o.a), items: L }; }
/* les débits pour E.ops : ceux déjà validés à leur montant, les autres au total noté ; un mois sans achat n'en a pas */
function cardDebits(st, from, to) {
  const out = []; if (!cardOn(st)) return out;
  for (let k = mkey(Math.max(from, (st.card.from || 0) - 40)) - 2; k <= mkey(to) + 1; k++) {
    const p = paidAt(st, k), id = 'card@' + k; if (p) { out.push({ id, k, i: p.d != null ? p.d : debit(st, k), a: p.a, n: p.n || 0 }); continue; }
    if (shut(st, k)) continue; const L = cardItems(st, k), a = sum(L, o => o.a); if (a) out.push({ id, k, i: debit(st, k), a, n: L.filter(o => !o.init && !o.fix).length });
  }
  return out;
}
/* ---------- Les retraits d'espèces ---------- */
const CASH = /^\s*retraits?(?![\wÀ-ÿ])|\b(dab|distributeur)\b/i, cardCash = l => CASH.test(l || '');
/* les opérations du compte qu'ils sont, pour E.ops ; notés le jour d'une saisie, ils n'y sont pas encore : comptés au plus tôt le lendemain (over) */
const cardDraws = st => (st.card.ops || NONE).filter(o => o.c).map(o => ({ id: o.id, i: o.i, amount: -o.a, label: o.l || 'Retrait', kind: 'retrait' }));
/* jour où un retrait sort du compte ; -1 s'il a été annulé */
const drawAt = (st, o) => { const w = (st.over || {})[o.id] || {}; return w.cancel ? -1 : w.i != null ? w.i : o.i; };
/* pas encore passé dans une mise à jour : il se corrige encore */
const cardOpen = (st, o) => !!o.c && drawAt(st, o) > st.anchor;
/* un retrait du jour i serait-il déjà dans le solde ? Oui si un solde a été tapé un jour d'après ; rend ce jour, ou 0 */
const cardSeenBy = (st, i) => { const c = cardChecked(st); return c > i ? c : 0; };
/* 4.3.38, une seule fois (card.cv) : un retrait à venir noté comme un achat sort du compte le jour même, en plus du quotidien. Modifie st */
function cardOld(st) {
  if (!st || !st.card || st.card.cv) return st; st.card.cv = 1;
  st.card.ops = (st.card.ops || []).map(o => { if (o.init || o.fix || o.c || !/^\s*retraits?(?![\wÀ-ÿ])/i.test(o.l || '') || o.i <= st.anchor || shut(st, o.k)) return o; const q = Object.assign({}, o, { c: 1, x: 1 }); delete q.k; return q; });
  return st;
}
/* ---------- Ce qui reste à dépenser ---------- */
/* Notés d'avance pour après la période p : achats du débit suivant, retraits d'après ce débit-ci. Mis de côté dès qu'ils sont notés (E.summary,
   later), quelle que soit la suite : une paie qui arrive entre-temps ne les cache pas. Un achat du quotidien pris sur un projet n'y est que si le
   budget de ce projet est déjà mis de côté : cette réserve vient d'en être réduite (tripRun, held). Un remboursement attendu ne compte qu'une fois
   arrivé dans sa période. */
const cardAfter = (st, p) => (st.card.ops || NONE).filter(o => !o.init && o.a > 0 && (o.c ? drawAt(st, o) > p.d : o.k > p.k));
/* une opération du compte entre-t-elle dans le calcul jusqu'au jour le plus bas ? Pas ces retraits-là : ils sont déjà dans later */
const cardIn = (p, e) => e.kind !== 'retrait' || e.i <= p.d;
function cardLater(st, t, p) {
  return sum(cardAfter(st, p), o => { const tr = o.x ? null : E.tripAt(st, o.i); return tr && E.tripReal(tr) && E.tripReserve(st, tr, t) > t ? 0 : o.a; });
}
/* le dernier jour connu, vu du jour t : avec la carte, tout achat est noté, donc aujourd'hui ; seen (posé par cardSeen) : le jour où l'on prépare
   les notifications des jours suivants, dont les achats sont alors attendus au montant prévu */
const cardKnown = (st, t) => Math.max(st.anchor, Math.min(t, st.card.seen != null ? st.card.seen : t));
const cardSeen = (st, day) => Object.assign({}, st, { card: Object.assign({}, st.card, { seen: day }) });
/* les achats attendus, jour par jour, à partir du dernier jour connu : le quotidien encore attendu (cardDays, jamais d'un débit à l'autre) et la vie d'un
   projet (est). d : le jour où ils quittent le compte ; seulement les débits d'ici until */
function cardExp(st, until, day, est) {
  const out = [], t0 = cardKnown(st, day);
  for (let p = cardPer(st, t0), g = 0; p.d <= until && g < 60; p = cardK(st, p.k + 1), g++) { const a = Math.max(t0, p.c0), L = cardDays(st, a, p.c1); for (let i = a; i <= p.c1; i++) { const x = L[i] + ((est || {})[i] || 0); if (x) out.push({ i, d: p.d, a: x }); } }
  return out;
}
/* ---------- Modifier : chaque fonction rend une copie ---------- */
/* activer. o : { day, cut, bank, init : { [k] : total déjà sur la carte, à prélever ce mois-là } } */
function cardStart(st, t, at, o) {
  const n = E.copy(st), old = n.card || {}; n.settings.carte = true;
  n.card = Object.assign({}, old, { day: o.day, cut: o.cut || 0, bank: o.bank || '', from: t, at, b0: E.total(n), ops: old.ops || [], paid: old.paid || {}, cv: 1 });
  Object.keys(o.init || {}).forEach(k => { const a = o.init[k]; if (a > 0) n.card.ops = n.card.ops.concat({ id: 'c' + at + '-' + k, i: Math.min(t, cutAt(n, Number(k))), at, a, l: 'Déjà sur la carte', x: 1, init: 1, k: Number(k) }); });
  return n;
}
/* les débits qui attendent au jour t, tant qu'aucun achat n'est noté : celui d'aujourd'hui, et celui d'avant entre son arrêté et son prélèvement */
function cardWait(st, t) { const p = cardPer(st, t), b = cardK(st, p.k - 1); return (b.d > st.anchor && b.d >= t && !paidAt(st, b.k) ? [b] : []).concat(p); }
/* couper. Ce qui n'est pas encore prélevé devient une opération prévue le jour de son débit (keep), sinon s'efface */
function cardStop(st, t, keep) {
  const n = E.copy(st), K = new Set(cardWait(st, t).map(p => p.k).concat((st.card.ops || []).filter(o => !o.c && !shut(st, o.k)).map(o => o.k)));
  if (keep) (st.card.ops || []).forEach(o => { if (o.c ? !cardOpen(st, o) : !(o.i > t && o.x)) return; const w = n.over[o.id]; if (o.c && w) { n.over['x' + o.id] = w; delete n.over[o.id]; } n.extras.push({ id: 'x' + o.id, i: o.i, amount: -o.a, label: o.l || (o.c ? 'Retrait' : 'Achat'), dest: '' }); });
  K.forEach(k => { const a = sum(cardItems(st, k).filter(o => o.i <= t && (!o.auto || o.i <= st.anchor)), o => o.a); if (keep && a > 0) n.extras.push({ id: 'x' + st.card.at + '-' + k, i: Math.max(dueAt(st, k), st.anchor + 1), amount: -a, label: LABEL, dest: '' }); });
  n.card.ops = (n.card.ops || []).filter(o => o.c ? !cardOpen(st, o) : shut(st, o.k)); n.settings.carte = false; return n;
}
/* noter ou corriger un achat p { id, i, a, l, x, c } ; il rejoint le débit de son jour, sauf s'il est déjà parti ; un retrait (c), aucun. at : l'heure */
function cardPut(st, p, at) {
  const n = E.copy(st), was = n.card.ops.find(o => o.id === p.id), per = cardPer(n, p.i), k = was && !was.c && was.i === p.i && !shut(n, was.k) ? was.k : per.k;
  const o = { id: p.id || 'c' + at, i: p.i, at: was ? was.at : at, a: p.a, l: String(p.l || '').trim() }; if (p.c) { o.c = 1; if (/^retraits?$/i.test(o.l)) o.l = ''; } else o.k = k; if (p.x) o.x = 1;
  if (p.c && p.i <= n.anchor && !cardSeenBy(n, p.i)) n.over[o.id] = { i: n.anchor + 1, late: p.i, on: p.i }; else if (p.c || (was && was.c)) delete n.over[o.id]; ['init', 'fix'].forEach(f => { if (was && was[f]) o[f] = 1; });
  n.card.ops = was ? n.card.ops.map(q => q.id === was.id ? o : q) : n.card.ops.concat(o); return n;
}
const cardDrop = (st, id) => { const n = E.copy(st); if ((n.card.ops.find(o => o.id === id) || {}).c) delete n.over[id]; n.card.ops = n.card.ops.filter(o => o.id !== id); return n; };
/* le total de la banque pour le débit k : la différence avec ce qui est noté devient un achat du quotidien, « Achats non notés » */
function cardFix(st, k, total, t, at) {
  const d = total - cardSum(st, k, t).a; if (!d) return st; const n = E.copy(st);
  n.card.ops = n.card.ops.concat({ id: 'c' + at, i: Math.min(t, cutAt(st, k)), at, a: d, l: d > 0 ? 'Achats non notés' : 'Noté en trop', fix: 1, k }); return n;
}
/* autre jour de débit, autre arrêté, autre compte : les achats pas encore prélevés rejoignent le débit de leur jour */
function cardSet(st, o) {
  const n = E.copy(st), open = new Set(n.card.ops.filter(q => !q.c && !full(st, q.k)).map(q => q.id)); Object.assign(n.card, o);
  n.card.ops = n.card.ops.map(q => open.has(q.id) ? Object.assign({}, q, { k: cardPer(n, q.i).k }) : q); return n;
}
/* payer l'échéance id avec la carte (on) à partir de la prochaine, ou de nouveau par le compte : ce que la carte a déjà payé, et qu'une mise à jour a
   passé, y reste, en achat. Modifie n, une copie de S */
function cardRule(n, id, on, at) {
  const r = n.monthly.find(x => x.id === id); if (!r || on === (r.card != null)) return n; if (on) { r.card = n.anchor + 1; return n; }
  const L = cardWait(n, n.anchor).flatMap(p => cardRules(n, p.c0, Math.min(p.c1, n.anchor)).filter(o => o.rule === id).map(o => ({ i: o.i, a: o.a, l: o.l, k: p.k })));
  n.card.ops = n.card.ops.concat(L.map((o, j) => ({ id: 'c' + at + '-' + j, i: o.i, at, a: o.a, l: o.l, x: 1, k: o.k }))); delete r.card; return n;
}
/* ---------- La mise à jour ---------- */
const cardBank = st => st.banks.find(b => b.id === st.card.bank) || st.banks.find(b => b.kind !== 'wallet') || st.banks[0];
/* sans solde tapé : les opérations cochées, et rien d'autre. Elles vont au compte de la carte, un virement programmé au sien. bal : les soldes tapés,
   jamais recalculés. Rend { bal, calc : le compte de la carte est calculé, main : son identifiant } */
function cardBal(st, today, bal, late, passed) {
  const L = new Set(late || []), P = new Set(passed || []), out = Object.assign({}, bal), main = cardBank(st).id, add = {};
  E.due(st, today).forEach(o => { if (!o.amount || !(o.i <= today ? !L.has(o.id) : P.has(o.id))) return; let id = main;
    if (o.move) { const m = (st.moves || []).find(x => x.id === o.move) || {}, b = st.banks.find(x => 'cc:' + x.id === (o.amount < 0 ? m.from : m.to)); if (b) id = b.id; }
    add[id] = (add[id] || 0) + o.amount; });
  st.banks.forEach(b => { if (out[b.id] === undefined && add[b.id]) out[b.id] = b.balance + add[b.id]; });
  return { bal: out, calc: (bal || {})[main] === undefined, main };
}
/* la mise à jour en mode carte : E.update, soldes manquants calculés ; la saisie le dit (calc : le solde de la banque n'a pas été vérifié) */
function cardUpdate(st, today, bal, late, passed, np, at) { const B = cardBal(st, today, bal, late, passed), n = E.update(st, today, B.bal, late || [], passed || [], np, at); if (B.calc) n.log[n.log.length - 1].calc = 1; return n; }
/* jour du dernier achat noté, au plus tard t ; à défaut le départ */
const cardLast = (st, t) => (st.card.ops || NONE).reduce((m, o) => !o.init && !o.fix && o.i <= t ? Math.max(m, o.i) : m, st.card.from);
/* débits passés dans cette mise à jour (E.update) : leur mois se ferme ; un retrait prévu plus tard et coché « déjà passé » a eu lieu aujourd'hui.
   L : les opérations passées */
function cardPass(n, L, today, at) {
  const W = new Set(L.filter(o => o.kind === 'retrait' && o.i > today).map(o => o.id)); if (W.size) n.card.ops = n.card.ops.map(o => W.has(o.id) ? Object.assign({}, o, { i: today }) : o);
  L.filter(o => o.kind === 'carte').forEach(o => { n.card.paid = Object.assign({}, n.card.paid, { [o.card]: { i: today, at: at || 0, a: -o.amount, n: o.n || 0, d: o.origin } }); });
}
/* la dernière fois que le compte de la carte a vraiment été vérifié : jour d'une saisie avec son solde tapé, sinon le départ */
function cardChecked(st) { const L = (st.log || []).filter(l => !l.err && !l.calc && l.after != null); return Math.max(st.card.from, L.length ? L[L.length - 1].i : 0); }
/* ---------- L'historique vu à travers la carte ----------
   history.js compare deux saisies : ce que le compte a perdu en dehors des opérations est la dépense réelle. Avec la carte, le compte ne bouge pas : on
   lui rend un journal où chaque jour, depuis le départ, se ferme sur le solde moins les achats notés. Ses calculs (semaine, rythme réel, dépense d'un
   projet, selon le jour) valent alors tels quels, au jour près. Le débit y est neutre : ses achats ont déjà compté, le jour où ils ont été faits ; un
   retrait aussi.
   Un jour sans achat est un jour sans dépense. Un solde tapé qui ne colle pas dit ce qui n'a pas été noté : cet écart compte le jour de la saisie.
   now : l'heure (ms) ; act : heures actives [début, fin]. Les entrées d'avant le départ sont gardées ; k0 : le rang d'origine dans S.log. */
function cardView(st, t, now, act) {
  const C = st.card, L = st.log || [], at = (i, h) => { const d = new Date(E.iso(i) + 'T00:00:00'); d.setHours(h, 0, 0, 0); return d.getTime(); }, ts = l => l.at > 1e11 ? l.at : at(l.i, 12), SIX = 36e4, cc = a => /^cc:/.test(a || ''), gone = o => o.k === 'carte' || o.k === 'retrait';
  /* ce qui change le total des comptes hors d'une saisie : virements immédiats, sommes reçues (mêmes règles que hChainRaw) */
  const MV = (st.moves || []).filter(m => !m.prog && m.t).map(m => ({ t: m.t, a: (cc(m.to) ? m.amount : 0) - (cc(m.from) ? m.amount : 0) })).concat((st.recv || []).filter(r => r.got && r.got.t).map(r => ({ t: r.got.t, a: r.got.a })));
  const K = L.map((l, k) => ({ l, k, t: ts(l) })), old = L.length >= 200 ? L[0].i + 1 : 0, start = Math.max(C.from, t - 400, old), first = start === C.from;
  const pre = K.filter(x => first ? x.t <= C.at : x.l.i < start), R = K.filter(x => !pre.includes(x)), lp = pre.filter(x => !x.l.err && x.l.after != null).pop();
  const out = pre.map(x => Object.assign({}, x.l, { k0: x.k })), dayPre = pre.filter(x => x.l.i === start).pop();
  const cut = Math.min(Math.max(at(start, act[0]), dayPre ? dayPre.t : 0), first ? Math.max(C.at, dayPre ? dayPre.t : 0) : Infinity); let bank = first ? C.b0 : lp ? lp.l.after : E.total(st), tb = first ? C.at : lp ? lp.t : cut, adj = 0, hold = [], lastT = cut;
  const moved = u => sum(MV.filter(m => m.t > tb && m.t <= u), m => m.a);
  out.push({ i: start, at: cut, after: first ? bank : bank + moved(cut), banks: [], pass: [], cut: 1, k0: -1 });
  /* achats de chaque jour : le quotidien, et ce qui n'en est pas (une opération de ce jour-là) */
  const D = {}, day = i => D[i] = D[i] || { a: 0, P: [] }; (C.ops || []).forEach(o => { if (!o.x && !o.init && o.i >= start && o.i <= t) day(o.i).a += o.a; });
  cardOps(st, start, t).forEach(o => { const d = day(o.i); d.a -= o.amount; d.P.push({ l: o.label, a: o.amount, k: o.kind }); });
  for (let i = start; i <= t; i++) {
    const a0 = Math.max(at(i, act[0]), i === start ? cut : 0), a1 = at(i, act[1]), own = R.filter(x => x.l.i === i), has = D[i], end = i < t ? a1 : Math.max(at(i, act[0]) + SIX, Math.min(a1, now)), marks = own.map(x => x.t).concat(end);
    /* les achats du jour vont à son plus long morceau entre deux saisies */
    let best = 0, bl = -1, p = a0; marks.forEach((m, j) => { const len = Math.min(m, a1) - Math.max(p, a0); if (len > bl) { bl = len; best = j; } p = Math.max(p, m); });
    marks.forEach((m, j) => {
      if (j === best && has) { adj -= has.a; hold = hold.concat(has.P); }
      if (j < own.length) { const x = own[j], l = x.l, e = Object.assign({}, l, { k0: x.k });
        if (Array.isArray(l.pass)) { l.pass.forEach(o => { if (gone(o)) adj -= o.a; }); e.pass = l.pass.filter(o => !gone(o)).concat(hold); hold = []; }
        if (l.after != null) { e.after = l.after + adj; if (!l.err) { bank = l.after; tb = x.t; } } lastT = Math.max(lastT, x.t); out.push(e); return; }
      /* la fin du jour : rien à fermer s'il vient d'y avoir une saisie, si le jour n'a pas commencé, ou si la prochaine saisie tombe avant qu'il
         ne reprenne le lendemain (elle ferme alors les deux) */
      const nx = R.find(x => x.l.i === i + 1); if (m <= lastT + (hold.length || (has && best === j) ? 0 : 6e4) || (i === t && now < at(i, act[0]) && !has) || (nx && nx.t <= at(i + 1, act[0]) + SIX)) return;
      out.push({ i, at: m, after: bank + moved(m) + adj, banks: [], pass: hold, k0: -1 }); hold = []; lastT = m;
    });
  }
  /* un virement d'avant le départ, le même jour, est déjà dans b0 */
  const keep = m => !(first && m > cut && m <= C.at);
  return Object.assign({}, st, { log: out, moves: (st.moves || []).filter(m => m.prog || !m.t || keep(m.t)), recv: (st.recv || []).filter(r => !r.got || !r.got.t || keep(r.got.t)) });
}
return { cardOn, cardK, cardPer, cardSpan, cardNoted, cardDays, cardRest, cardRules, cardOps, cardInit, cardItems, cardSum, cardDebits, cardKnown, cardSeen, cardExp, cardLater, cardAfter, cardIn, cardCash, cardDraws, cardOpen, cardSeenBy, cardOld, cardStart, cardWait, cardStop, cardPut, cardDrop, cardFix, cardSet, cardRule, cardBank, cardBal, cardUpdate, cardPass, cardLast, cardChecked, cardView, cardShut: shut, CARD_LABEL: LABEL };
}
if (typeof module !== 'undefined') module.exports = makeCarte; else Object.assign(root.Engine, makeCarte(root.Engine));
})(this);
