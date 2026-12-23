/* Solde : l'ordre programmé. Pur, testé sous Node (test/ordre.js).
   Un versement programmé vers la Bourse (calc/programme.js) sert à acheter un titre : combien de parts, à quel prix, ce qu'il restera.
   Le titre est celui choisi (r.sym), sinon le dernier acheté sur ce compte. L'argent est celui du versement ; les espèces déjà sur le compte
   ne servent qu'à compléter une part de plus (le reste des mois d'avant), jamais à acheter davantage : elles peuvent avoir un autre usage.
   Les frais sont ceux du dernier achat. Un courtier à fractions de part (dernier achat non entier) investit tout le versement.
   États : next (à venir), due (virement à valider), todo (virement parti, ordre à passer), placed (ordre enregistré), skip (sauté).
   over[id].ord : l'ordre enregistré pour cette échéance, ou « no » (pas cette fois).
   Dépend de E (engine.js : easter, position ; programme.js : progOcc). Argent en centimes, cours en euros, jours depuis 1970. */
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
/* parts achetables : m = argent du versement, c = espèces en plus, p = cours, f = frais, frac = fractions de part admises */
function ordQty(m, c, p, f, frac) {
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
/* Les ordres des versements vers la Bourse, d'il y a quelques jours à « to » (70 jours par défaut), par date.
   o : { q(h) : { p : cours en euros, k : change } ou null, cash(id) : espèces du compte en centimes ou null (pas suivies) }.
   Rend [{ id, rule, i, late, day (séance), state, k (rang du titre), guess, opt, a (versement), m, c, known, p, f, frac, n, cost, left, ord }]. */
function progOrders(st, t, o, to) {
  const H = ((st.invest || {}).holdings || []), R = {}, over = st.over || {}, used = new Set(); (st.monthly || []).forEach(r => { R[r.id] = r; });
  const O = E.progOcc(st, t, t - 62, to == null ? t + 70 : to).filter(x => x.kind === 'inv').map(x => { const L = ordLine(st, t, R[x.rule]); if (!L) return null; const h = H[L.k], w = over[x.id] || {}, d0 = x.late != null ? Math.min(x.late, x.i) : x.i;
    const ord = w.ord === 'no' ? null : (h.orders || []).find(q => q.id === w.ord) || buys(h).find(q => !used.has(q.id) && q.i >= d0 - ORD_EARLY && q.i <= x.i + 20 && q.i <= t); if (ord) used.add(ord.id);
    const state = x.state === 'skip' ? 'skip' : ord ? 'placed' : w.ord === 'no' ? 'skip' : x.state === 'next' || x.state === 'due' ? x.state : t - x.i <= ORD_LATE ? 'todo' : '';
    return state ? { id: x.id, rule: x.rule, i: x.i, late: x.late, state, moved: x.state === 'ok' || x.state === 'done', k: L.k, guess: L.guess, opt: L.opt, a: x.a, ord: ord || null, acc: h.acc || '' } : null; }).filter(Boolean);
  const free = {}; O.forEach(x => { if (!(x.acc in free)) free[x.acc] = x.acc ? o.cash(x.acc) : null; });
  const known = Object.assign({}, free); O.forEach(x => { if (x.state === 'todo' && free[x.acc] != null) free[x.acc] -= x.a; });
  return O.map(x => {
    const h = H[x.k], q = o.q(h), B = buys(h).sort((a, b) => a.i - b.i), L = B[B.length - 1], S2 = L ? L : H.filter(y => y.acc && y.acc === h.acc).reduce((z, y) => z.concat(buys(y)), []).sort((a, b) => a.i - b.i).pop();
    const f = S2 && S2.fees ? Math.round(S2.fees * (L ? (h.pruCur === 'EUR' ? 1 : L.fx != null ? L.fx : q ? q.k : 1) : 1) * 100) : 0, frac = !!(L && L.qty % 1);
    const e = free[x.acc] || 0, m = Math.max(0, x.a + Math.min(0, e)), c = Math.max(0, e), p = q ? q.p : null, n = p ? ordQty(m, c, p, f, frac) : null, cost = n ? Math.round(n * p * 100) + f : 0;
    if (free[x.acc] != null && ['next', 'due', 'todo'].includes(x.state)) free[x.acc] = m + c - cost;
    return Object.assign(x, { day: ordDay(h.sym, x.i), m, c, known: known[x.acc] != null, p, f, frac, n, cost, left: m + c - cost });
  });
}
/* sans assez pour une part : combien d'autres versements (a) il faudra */
const ordWait = x => x.n || !x.p || !(x.a > 0) ? 0 : Math.max(1, Math.ceil((x.p * 100 + x.f - x.m - x.c) / x.a - 1e-9));
/* Enregistrer l'ordre d'une échéance : l'achat rejoint la ligne, le virement est validé s'il ne l'était pas. v : { id, i, qty, price (devise de la
   ligne), fees, guess, at } ; base : les ordres déjà là (une ligne saisie sans ordre commence par sa position). Modifie st ; faux si l'échéance a changé. */
function ordPlace(st, t, x, v, base) {
  const h = st.invest.holdings[x.k]; if (!h || !(v.qty > 0) || !(v.price > 0)) return false;
  if (x.state === 'due' && !E.progMark(st, t, x.id, 'ok', v.at ? v.at - 1 : 0)) return false;
  h.orders = (base || h.orders || []).concat({ id: v.id, i: v.i, side: 'buy', qty: v.qty, price: v.price, fees: v.fees || 0, guess: !!v.guess, at: v.at || 0 }).sort((a, b) => a.i - b.i);
  st.over = Object.assign({}, st.over, { [x.id]: Object.assign({}, (st.over || {})[x.id], { ord: v.id }) }); return true;
}
return { ordLine, ordQty, ordPx, ordDay, pxMove, progOrders, ordWait, ordPlace };
}
if (typeof module !== 'undefined') module.exports = makeOrdre; else Object.assign(root.Engine, makeOrdre(root.Engine));
})(this);
