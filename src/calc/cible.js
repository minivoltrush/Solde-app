/* Solde : quoi acheter, d'après une cible. Pur, testé sous Node (test/cible.js).
   Une cible par compte de Bourse : la part voulue de chaque ligne (h.tgt, un pourcentage entier ; ensemble, 100). Une ligne à 0 est hors de la
   cible : ni achetée, ni comptée. C'est le choix de l'utilisateur : Solde ne recommande aucun titre, il compte les parts.
   La règle : une part après l'autre, à la ligne la plus en retard une fois l'argent du mois ajouté, tant qu'une part est payable ; une ligne en
   avance ne reçoit rien, rien n'est jamais vendu. Les espèces déjà là ne complètent qu'une part, comme pour un seul titre (calc/ordre.js). Un
   ordre dont les frais dépassent 2 % attend, s'il y en a un autre à passer (son argent va aux lignes en retard, jusqu'à un point de trop) ou si
   l'argent sert à payer une part plus chère. De même, aucun ordre sous le minimum de la banque (min : E.ordMin) : il attend, son argent va aux
   autres lignes en retard, qui peuvent alors dépasser leur part de moins d'un ordre minimum. Avec des fractions de part, il comble les retards d'un coup.
   Dépend de E (engine.js : position ; ordre.js : ordFee). Argent en centimes, cours en euros, écarts en points de pourcentage. */
(function (root) {
'use strict';
function makeCible(E) {
const TG_FEE = .02, EPS = 1e-6, sum = L => L.reduce((s, x) => s + x, 0);
/* Les lignes cotées d'un compte (acc : son id, '' pour celles sans compte), détenues ou déjà visées.
   quote(h) : { p : cours en euros, k : change } ou null. Rend [{ k (rang dans holdings), sym, qty, p, t (part voulue, %), f (frais), frac, min (centimes) }]. */
function tgLines(st, t, acc, quote) {
  const H = (st.invest || {}).holdings || [], min = E.ordMin(st, acc);
  return H.map((h, k) => ({ h, k })).filter(({ h }) => !h.avId && !h.unlisted && (h.acc || '') === acc).map(({ h, k }) => {
    const q = quote(h), F = E.ordFee(H, h, q); return { k, sym: h.sym, qty: E.position(h, t).qty || 0, p: q ? q.p : null, t: h.tgt > 0 ? Math.min(100, Math.round(h.tgt)) : 0, f: F.f, frac: F.frac, min };
  }).filter(x => x.qty > 0 || x.t > 0);
}
/* le compte dont la cible s'applique à un versement : « i:<compte> », ou « bourse » (sans compte précisé) : les lignes sans compte, sinon
   le seul compte qui a une cible ; deux comptes avec chacun la leur : on ne devine pas. Rend l'identifiant du compte, '' ou null */
function tgAcc(st, t, dest, quote) {
  if (/^i:/.test(dest || '')) return tgOf(st, t, dest.slice(2), quote) ? dest.slice(2) : null;
  if (dest !== 'bourse' || !(st.settings || {}).cible) return null; if (tgOf(st, t, '', quote)) return '';
  const A = [...new Set((st.invest.holdings || []).map(h => h.acc).filter(Boolean))].filter(a => tgOf(st, t, a, quote)); return A.length === 1 ? A[0] : null;
}
/* les lignes de la cible d'un compte, si l'option est active et la cible complète (100 %) ; sinon null */
function tgOf(st, t, acc, quote) {
  if (!(st.settings || {}).cible) return null; const L = tgLines(st, t, acc, quote).filter(x => x.t > 0); return sum(L.map(x => x.t)) === 100 ? L : null;
}
/* Quoi acheter avec m (l'argent du mois) et c (les espèces déjà là). Rend { n [parts], costs, cost, fees, left, why } ; why, pour une ligne sans
   achat : avance (elle est à sa part ou au-delà), frais (ils mangeraient l'ordre), mini (sous le minimum par ordre), cher (une part dépasse l'argent), apres (d'autres d'abord). */
function tgBuy(L, m, c) {
  c = Math.max(0, c || 0); const min = L.length ? L[0].min || 0 : 0, all = b => b.cost > 0; let b = tgTry(L, m, c, min, false); if (!min) return b;
  /* un ordre écarté laisse de l'argent : les lignes en retard peuvent en recevoir davantage ; puis les espèces complètent un seul ordre */
  if (b.why.includes('mini') && !b.wait) { const x = tgTry(L, m, c, min, true); if (x.cost > b.cost) b = x; }
  if (!all(b) && !b.wait) { const M = Math.min(m + c, min + Math.max(...L.map(x => x.f)) + Math.max(...L.map(x => x.p * 100))); if (M > m) { const x = tgTry(L, M, 0, min, true); if (all(x)) b = Object.assign(x, { left: m + c - x.cost }); } }
  return b;
}
/* un essai ; min : le plus petit ordre admis ; wide : une ligne en retard peut dépasser sa part de moins d'un ordre minimum */
function tgTry(L, m, c, min, wide) {
  const P = L.map(x => x.p * 100), V = L.map((x, j) => x.qty * P[j]), T = sum(V) + m, D = L.map((x, j) => x.t / 100 * T - V[j]), off = new Map(), frac = L.some(x => x.frac);
  /* ce qu'une ligne en retard peut recevoir de trop quand un ordre trop petit attend ; rien si une part chère a besoin de cet argent */
  const wait = L.some((x, j) => D[j] > EPS && P[j] + x.f > m + Math.min(c, P[j]) + EPS), more = () => off.size && !wait ? T * .01 : 0, low = (n, j) => n[j] > 0 && n[j] * P[j] < min - EPS;
  const whole = () => {
    const n = L.map(() => 0), up = more(); let r = m;
    for (let g = 0; g < 2e5; g++) {
      let b = -1, d = -Infinity; L.forEach((x, j) => { const z = D[j] - n[j] * P[j], a = P[j] + (n[j] ? 0 : x.f); if (!off.has(j) && z > d && (z > EPS ? a <= r + Math.min(c, P[j]) + EPS : D[j] > EPS && (z - P[j] >= -up || wide && !wait && z > -min) && a <= r + EPS)) { b = j; d = z; } }); if (b < 0) break;
      r -= P[b] + (n[b] ? 0 : L[b].f); n[b]++; if (r < -EPS) break; /* cette part a été complétée par les espèces */
    }
    return n;
  };
  /* fractions : au même niveau de retard pour toutes celles qui reçoivent (le plein d'un bassin), frais retirés */
  const parts = () => {
    let A = L.map((_, j) => j).filter(j => !off.has(j) && D[j] > EPS), x = {}; const up = wide && !wait ? Math.max(more(), min) : more();
    while (A.length) {
      const B = m - sum(A.map(j => L[j].f)); if (B <= 0) { A = A.sort((a, b) => D[b] - D[a]).slice(0, -1); continue; }
      const lv = Math.max(-up, (sum(A.map(j => D[j])) - B) / A.length), out = A.filter(j => D[j] - lv <= EPS); if (out.length) { A = A.filter(j => !out.includes(j)); continue; }
      x = {}; A.forEach(j => { x[j] = D[j] - lv; }); break;
    }
    return L.map((_, j) => A.includes(j) ? Math.floor(x[j] / P[j] * 1000 + EPS) / 1000 : 0);
  };
  let n; for (;;) {
    n = frac ? parts() : whole(); const W = n.map((v, j) => j).filter(j => n[j] > 0), s = W.filter(j => low(n, j)).sort((a, b) => n[a] * P[a] - n[b] * P[b])[0]; if (s != null) { off.set(s, 'mini'); continue; } if (W.length < 2 && !wait) break;
    const w = W.filter(j => L[j].f > TG_FEE * n[j] * P[j]).sort((a, b) => n[a] * P[a] - n[b] * P[b])[0]; if (w == null) break; off.set(w, 'frais');
  }
  const costs = n.map((v, j) => v ? Math.round(v * P[j]) + L[j].f : 0), cost = sum(costs);
  return { n, costs, cost, wait, fees: sum(n.map((v, j) => v ? L[j].f : 0)), left: m + c - cost, why: n.map((v, j) => v ? '' : D[j] <= EPS ? 'avance' : off.has(j) ? off.get(j) : P[j] + L[j].f > m + Math.min(c, P[j]) + EPS ? 'cher' : 'apres') };
}
/* écart de chaque ligne à sa part voulue, en points ; n : parts achetées en plus */
function tgGap(L, n) { const V = L.map((x, j) => (x.qty + (n ? n[j] : 0)) * x.p), T = sum(V); return V.map((v, j) => (T ? v / T * 100 : 0) - L[j].t); }
/* à sa place : à un point près, ou à une demi-part près quand une part pèse plus lourd */
function tgTol(L) { const T = sum(L.map(x => x.qty * x.p)); return L.map(x => Math.max(1, T ? x.p / 2 / T * 100 : 1)); }
const tgOk = L => { const G = tgGap(L), O = tgTol(L); return G.every((g, j) => Math.abs(g) <= O[j] + 1e-9); };
/* Les N prochains versements aux cours d'aujourd'hui : m, le montant de chacun (ou [le premier, les suivants]) ; c, les espèces.
   Rend [{ n, left, gap, ok (tout est à sa place après ces achats) }]. */
function tgPath(L, m, c, N) {
  const out = []; let X = L, e = c; for (let k = 0; k < N; k++) { const b = tgBuy(X, Array.isArray(m) ? m[Math.min(k, m.length - 1)] : m, e); X = X.map((x, j) => Object.assign({}, x, { qty: x.qty + b.n[j] })); e = b.left; out.push({ n: b.n, left: e, gap: tgGap(X), ok: tgOk(X) }); } return out;
}
/* Ce qu'il en a été : l'écart de chaque ligne à la part voulue, aux jours donnés. px(j, i) : cours en euros de la ligne j le jour i, ou null.
   Commence au premier jour où toutes les lignes détenues aujourd'hui l'étaient. Rend [{ i, g }]. */
function tgPast(st, L, px, days) {
  const H = st.invest.holdings; let out = [];
  days.forEach(i => { const V = L.map((x, j) => (E.position(H[x.k], i).qty || 0) * (px(j, i) || 0)), T = sum(V); if (!T || V.some((v, j) => !(v > 0) && L[j].qty > 0)) out = []; else out.push({ i, g: V.map((v, j) => v / T * 100 - L[j].t) }); }); return out;
}
/* une première cible : ce que vous avez, arrondi à 5 % près (ensemble, 100) */
function tgStart(L) {
  if (!L.length) return []; const V = L.map(x => x.qty * (x.p || 0)), T = sum(V), R = V.map(v => T ? v / T * 20 : 20 / L.length), F = R.map(x => Math.floor(x + 1e-9)); let r = 20 - sum(F);
  R.map((x, j) => [x - F[j], j]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, j]) => { if (r > 0) { F[j]++; r--; } }); return F.map(x => x * 5);
}
/* une cible à laquelle il manque des points (une ligne vendue ou partie d'un autre compte) ou qui en a trop : la plus grosse part absorbe */
function tgFix(G) { const s = sum(G); if (s === 100 || !s) return G.slice(); const R = G.slice(); let d = 100 - s; while (d) { const j = R.indexOf(Math.max(...R)), v = Math.max(0, Math.min(100, R[j] + d)); d -= v - R[j]; R[j] = v; } return R; }
/* la part de la ligne j devient v ; la plus grosse des autres rend ou reçoit la différence : la cible fait toujours 100 */
function tgPut(G, j, v) {
  const R = G.slice(), oth = R.map((x, i) => i).filter(i => i !== j).sort((a, b) => R[b] - R[a] || a - b); if (!oth.length) return R; v = Math.max(0, Math.min(100, Math.round(v))); let d = v - R[j]; R[j] = v;
  if (d < 0) R[oth[0]] -= d; else oth.forEach(i => { const k = Math.min(R[i], d); R[i] -= k; d -= k; }); return R;
}
/* le trait entre les lignes a et b, tiré jusqu'à donner v à la première : au pas de 5 %, chacune garde quelque chose */
function tgCut(G, a, b, v) { const s = G[a] + G[b], lo = s >= 10 ? 5 : 1, x = Math.max(lo, Math.min(s - lo, s >= 10 ? Math.round(v / 5) * 5 : Math.round(v))), R = G.slice(); if (s < 2) return R; R[a] = x; R[b] = s - x; return R; }
return { tgLines, tgOf, tgAcc, tgBuy, tgGap, tgTol, tgOk, tgPath, tgPast, tgStart, tgFix, tgPut, tgCut };
}
if (typeof module !== 'undefined') module.exports = makeCible; else Object.assign(root.Engine, makeCible(root.Engine));
})(this);
