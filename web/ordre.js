/* Solde : l'ordre programmé. Pur, testé sous Node (test/ordre.js).
   Un versement programmé vers la Bourse (calc/programme.js) sert à acheter un titre : combien de parts, à quel prix, ce qu'il restera.
   Le titre est celui choisi (r.sym), sinon le dernier acheté sur ce compte. L'argent est celui du versement ; les espèces déjà sur le compte
   ne servent qu'à compléter une part de plus (le reste des mois d'avant), jamais à acheter davantage : elles peuvent avoir un autre usage.
   Les frais sont ceux du dernier achat. Un courtier à fractions de part (dernier achat non entier) investit tout le versement.
   États : next (à venir), due (virement à valider), todo (virement parti, ordre à passer), placed (ordre enregistré), skip (sauté).
   over[id].ord : l'ordre enregistré pour cette échéance (une liste s'il y en a plusieurs), ou « no » (pas cette fois).
   Un compte qui a une cible (calc/cible.js) : le versement s'y répartit, quel que soit le titre choisi.
   Dépend de E (engine.js : easter, position ; programme.js : progOcc ; cible.js : tgOf, tgBuy, tgGap). Argent en centimes, cours en euros, jours depuis 1970. */
(function (root) {
'use strict';
function makeOrdre(E) {
const ORD_LATE = 5, ORD_EARLY = 4; /* jours : un ordre reste proposé après son jour ; un achat fait un peu avant compte pour lui */
const buys = h => (h.orders || []).filter(o => o.side === 'buy' && !o.init);
/* le titre visé par un versement r : { k (rang dans holdings), guess (deviné), opt (les autres titres possibles) } ou null */
function ordLine(st, t, r) {
  const H = ((st.invest || {}).holdings || []).map((h, k) => ({ h, k })).filter(x => !x.h.avId), acc = /^i:/.test(r.dest || '') ? r.dest.slice(2) : '', on = H.filter(x => !acc || x.h.acc === acc);
  if (r.sym) { const x = on.find(y => y.h.sym === r.sym) || H.find(y => y.h.sym === r.sym); return x ? { k: x.k, guess: false, opt: [] } : null; }
  const last = x => Math.max(-1, ...buys(x.h).filter(o => o.i <= t).map(o => o.i)), L = on.filter(x => !x.h.unlisted && (last(x) >= t - 100 || E.position(x.h, t).qty > 0)).sort((a, b) => last(b) - last(a) || a.k - b.k);
  return L.length ? { k: L[0].k, guess: L.length > 1, opt: L.map(x => x.k) } : null;
}
/* le plus petit ordre qu'un compte accepte, en centimes : réglé pour ce compte (accounts[].min, 0 : aucun), sinon l'usage de sa banque.
   BoursoBank : 100 € par ordre d'achat, sur un PEA comme sur un compte-titres (200 € jusqu'à la mi-2026). */
const ORD_MIN = [[/bourso/i, 10000]];
function ordMin(st, acc) { const a = acc && ((st.invest || {}).accounts || []).find(x => x.id === acc); if (!a) return 0; if (a.min >= 0 && typeof a.min === 'number') return a.min; const b = ORD_MIN.find(x => x[0].test(a.bank || '')); return b ? b[1] : 0; }
/* le moins cher des ordres possibles, frais compris : une part, ou assez de parts pour le minimum */
const ordLeast = (p, f, frac, min) => { const P = p * 100, n = Math.max(1, min || 0 ? Math.ceil((min || 0) / P * (frac ? 1000 : 1) - 1e-9) / (frac ? 1000 : 1) : 1); return Math.round((frac && min ? Math.ceil(min / P * 1000 - 1e-9) / 1000 : n) * P) + f; };
/* parts achetables : m = argent du versement, c = espèces en plus, p = cours, f = frais, frac = fractions de part admises, min = le plus petit ordre
   (dessous : le minimum tout juste si les espèces le permettent, sinon rien) */
function ordQty(m, c, p, f, frac, min) {
  const n = ordFit(m, c, p, f, frac); if (!(min > 0) || !(p > 0) || n * p * 100 >= min - 1e-6) return n;
  const k = Math.ceil(min / 100 / p * (frac ? 1000 : 1) - 1e-9) / (frac ? 1000 : 1); return k * p * 100 + f <= m + Math.max(0, c) + 1e-6 ? k : 0;
}
function ordFit(m, c, p, f, frac) {
  if (!(p > 0)) return 0; const x = (m - f) / 100 / p; if (frac) return Math.max(0, Math.floor(x * 1000 + 1e-6) / 1000);
  return Math.max(0, Math.floor(x + Math.min(1, Math.max(0, c) / 100 / p) + 1e-9));
}
/* l'inverse : le cours le plus haut où n parts restent achetables */
function ordPx(m, c, f, n, frac) {
  if (!(n > 0)) return Infinity; const a = (m - f) / 100, e = Math.max(0, c) / 100; if (frac) return a / n;
  const p = (a + e) / n; return n === 1 || p >= e ? p : a / (n - 1);
}
/* séance où l'ordre peut passer : ni week-end, ni jour de fermeture d'Euronext pour un titre qui y est coté */
function ordDay(sym, i) {
  const eur = /\.(PA|AS|BR|LS)$/.test(sym || '');
  const shut = d => { const w = (d + 4) % 7, p = E.parts(d), md = (p.m + 1) * 100 + p.d; if (w === 0 || w === 6) return true; if (!eur) return false; const x = E.easter(p.y); return [101, 501, 1225, 1226].includes(md) || d === x - 2 || d === x + 1; };
  while (shut(i)) i++; return i;
}
/* de combien le cours peut bouger d'ici n séances (8 fois sur 10), d'après les dernières clôtures : 0,04 = 4 % ; null sans assez de clôtures */
function pxMove(C, n) {
  if (!(n > 0)) return 0; const L = C.slice(-61), R = []; for (let k = 1; k < L.length; k++) if (L[k] > 0 && L[k - 1] > 0) R.push(Math.log(L[k] / L[k - 1])); if (R.length < 12) return null;
  const m = R.reduce((s, x) => s + x, 0) / R.length, sd = Math.sqrt(R.reduce((s, x) => s + (x - m) * (x - m), 0) / (R.length - 1)); return 1.28 * sd * Math.sqrt(n);
}
/* frais d'un ordre sur h, en centimes : ceux du dernier achat de la ligne, sinon du compte ; frac : son dernier achat n'était pas entier */
function ordFee(H, h, q) {
  const last = B => B.sort((a, b) => a.i - b.i).pop(), L = last(buys(h)), X = L || last(H.filter(y => y.acc && y.acc === h.acc).reduce((z, y) => z.concat(buys(y)), []));
  return { f: X && X.fees ? Math.round(X.fees * (L ? (h.pruCur === 'EUR' ? 1 : L.fx != null ? L.fx : q ? q.k : 1) : 1) * 100) : 0, frac: !!(L && L.qty % 1) };
}
/* Les ordres des versements vers la Bourse, d'il y a quelques jours à « to » (70 jours par défaut), par date.
   o : { q(h) : { p : cours en euros, k : change } ou null, cash(id) : espèces du compte en centimes ou null (pas suivies) }.
   Rend [{ id, rule, i, late, day (séance), state, k (rang du titre), guess, opt, a (versement), m, c, known, p, f, frac, n, cost, left, ord, ords [{ k, q }] }].
   Un compte qui a une cible (calc/cible.js) : tg, une entrée par ligne visée { k, t, qty, p, f, n, cost, why, g0, g1 (écart avant, après) } ; n, cost et f
   sont alors les totaux ; min : le plus petit ordre admis, mn : 'no' s'il empêche l'achat, 'up' si les espèces l'ont complété ; k la ligne qui reçoit le plus. Des achats déjà saisis à la main (part, en centimes) diminuent ce qui reste à acheter. */
function progOrders(st, t, o, to) {
  const H = ((st.invest || {}).holdings || []), R = {}, over = st.over || {}, used = new Set(), TG = {}; (st.monthly || []).forEach(r => { R[r.id] = r; });
  const tgt = r => { const a = E.tgAcc(st, t, r.dest, o.q); if (a == null) return null; if (!(a in TG)) TG[a] = E.tgOf(st, t, a, o.q); return TG[a] ? { a, L: TG[a] } : null; };
  const eur = ({ k, q }) => { const h = H[k], x = o.q(h); return Math.round((q.qty * q.price + (q.fees || 0)) * (h.pruCur === 'EUR' ? 1 : q.fx != null ? q.fx : x ? x.k : 1) * 100); };
  const O = E.progOcc(st, t, t - 62, to == null ? t + 70 : to).filter(x => x.kind === 'inv').map(x => {
    const r = R[x.rule], w = over[x.id] || {}, d0 = x.late != null ? Math.min(x.late, x.i) : x.i, ids = w.ord && w.ord !== 'no' ? [].concat(w.ord) : [], got = []; if (ids.length) H.forEach((h, k) => (h.orders || []).forEach(q => { if (ids.includes(q.id)) got.push({ k, q }); }));
    const G = tgt(r), L = G ? { k: G.L[0].k, guess: false, opt: [] } : ordLine(st, t, r); if (!L && !got.length) return null;
    /* sans ordre enregistré ici, un achat saisi à la main autour de ce jour compte pour lui */
    const near = q => !used.has(q.id) && q.i >= d0 - ORD_EARLY && q.i <= x.i + 20 && q.i <= t, hand = got.length || w.ord === 'no' ? [] : G ? G.L.reduce((z, l) => z.concat(buys(H[l.k]).filter(near).map(q => ({ k: l.k, q }))), []) : buys(H[L.k]).filter(near).slice(0, 1).map(q => ({ k: L.k, q }));
    const ords = got.length ? got : hand, part = G ? hand.reduce((s, y) => s + eur(y), 0) : 0, all = got.length || hand.length && (!G || part >= .8 * x.a); ords.forEach(y => used.add(y.q.id));
    const state = x.state === 'skip' ? 'skip' : all ? 'placed' : w.ord === 'no' ? 'skip' : x.state === 'next' || x.state === 'due' ? x.state : t - x.i <= ORD_LATE ? 'todo' : '', k = all ? ords[0].k : L.k;
    return state ? { id: x.id, rule: x.rule, i: x.i, late: x.late, state, moved: x.state === 'ok' || x.state === 'done', k, guess: !all && L.guess, opt: all ? [] : L.opt, a: x.a, ord: all ? ords[0].q : null, ords, part: all ? 0 : part, acc: G ? G.a : H[k].acc || '', G: G && G.L } : null; }).filter(Boolean);
  const free = {}, plus = {}; O.forEach(x => { if (!(x.acc in free)) free[x.acc] = x.acc ? o.cash(x.acc) : null; });
  const known = Object.assign({}, free); O.forEach(x => { if (x.state === 'todo' && free[x.acc] != null) free[x.acc] -= x.a; });
  return O.map(x => {
    /* un achat fait avant de valider le virement n'est pas encore sorti de ses espèces */
    const G = x.G, act = ['next', 'due', 'todo'].includes(x.state), e = free[x.acc] || 0, m = Math.max(0, x.a - (x.state === 'todo' && known[x.acc] != null ? 0 : x.part) + Math.min(0, e)), c = Math.max(0, e); let v; delete x.G;
    if (G && act) {
      const add = plus[x.acc] = plus[x.acc] || {}, L = G.map(l => Object.assign({}, l, { qty: l.qty + (add[l.k] || 0) })), b = L.every(l => l.p > 0) ? E.tgBuy(L, m, c) : null, g0 = b && E.tgGap(L), g1 = b && E.tgGap(L, b.n);
      if (b) L.forEach((l, j) => { add[l.k] = (add[l.k] || 0) + b.n[j]; });
      const tg = L.map((l, j) => Object.assign(l, { n: b ? b.n[j] : null, cost: b ? b.costs[j] : 0, why: b ? b.why[j] : '', g0: b ? g0[j] : null, g1: b ? g1[j] : null })), top = tg.slice().sort((x1, x2) => x2.cost - x1.cost || x1.g0 - x2.g0)[0], n = b ? Math.round(b.n.reduce((s, z) => s + z, 0) * 1000) / 1000 : null;
      v = { k: top.k, tg, p: b ? top.p : null, f: b ? b.fees : 0, frac: L.some(l => l.frac), min: L[0].min, mn: b && !n && b.why.includes('mini') ? 'no' : '', least: b ? ordLeast(top.p, top.f, top.frac, L[0].min) : 0, n, cost: b ? b.cost : 0, day: Math.max(...L.map(l => ordDay(l.sym, x.i))) };
      if (x.part && !n) Object.assign(v, { state: 'placed', ord: x.ords[0].q });
    } else { const h = H[x.k], q = o.q(h), F = ordFee(H, h, q), p = q ? q.p : null, min = ordMin(st, x.acc), n = p ? ordQty(m, c, p, F.f, F.frac, min) : null, n0 = p ? ordFit(m, c, p, F.f, F.frac) : null; v = { p, f: F.f, frac: F.frac, min, mn: n === n0 ? '' : n ? 'up' : 'no', least: p ? ordLeast(p, F.f, F.frac, min) : 0, n, cost: n ? Math.round(n * p * 100) + F.f : 0, day: ordDay(h.sym, x.i) }; }
    if (free[x.acc] != null && act) free[x.acc] = m + c - v.cost;
    return Object.assign(x, { m, c, known: known[x.acc] != null, left: m + c - v.cost }, v);
  });
}
/* sans assez pour un ordre (least : son prix) : combien d'autres versements (a) il faudra */
const ordWait = x => x.n || !x.p || !(x.a > 0) ? 0 : Math.max(1, Math.ceil((x.least - x.m - x.c) / x.a - 1e-9));
/* Enregistrer l'ordre d'une échéance : l'achat rejoint la ligne, le virement est validé s'il ne l'était pas. v : { id, i, qty, price (devise de la
   ligne), fees, guess, at }, ou plusieurs avec leur ligne k ; base : les ordres déjà là (une ligne saisie sans ordre commence par sa position).
   x sans id : des achats sans versement programmé. Modifie st ; faux si l'échéance a changé. */
function ordPlace(st, t, x, v, base) {
  const V = [].concat(v).map(o => Object.assign({ k: x.k, base }, o)), H = st.invest.holdings; if (!V.length || V.some(o => !H[o.k] || !(o.qty > 0) || !(o.price > 0))) return false;
  if (x.id && x.state === 'due' && !E.progMark(st, t, x.id, 'ok', V[0].at ? V[0].at - 1 : 0)) return false;
  V.forEach(o => { const h = H[o.k]; h.orders = (o.base || h.orders || []).concat({ id: o.id, i: o.i, side: 'buy', qty: o.qty, price: o.price, fees: o.fees || 0, guess: !!o.guess, at: o.at || 0 }).sort((a, b) => a.i - b.i); });
  if (x.id) st.over = Object.assign({}, st.over, { [x.id]: Object.assign({}, (st.over || {})[x.id], { ord: V.length > 1 ? V.map(o => o.id) : V[0].id }) }); return true;
}
return { ordLine, ordFee, ordMin, ordLeast, ordQty, ordPx, ordDay, pxMove, progOrders, ordWait, ordPlace };
}
if (typeof module !== 'undefined') module.exports = makeOrdre; else Object.assign(root.Engine, makeOrdre(root.Engine));
})(this);
