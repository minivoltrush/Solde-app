/* Solde : la fiche d'une ligne de Bourse. Pur, testé sous Node (test/ligne.js).
   costSteps : le prix payé en moyenne au fil des ordres ; orderGains : ce que chaque achat vaut aujourd'hui et ce que chaque vente a rapporté ;
   yearRange : la fourchette d'un an ; priceMove et heldMove : le cours, et l'argent de la ligne, entre deux jours ; alertHits : les jours où une alerte de cours aurait sonné ; alertFired : celles qui ont vraiment sonné ;
   buyMore, buyTop, buyAt, buyPos : racheter des parts, pour voir.
   Dépend de E (bourse.js : position). Cours et prix dans la devise de cotation, coûts et gains en euros, jours depuis 1970.
   Une série de clôtures s : { d: [jours], c: [clôtures] }, du plus ancien au plus récent. */
(function (root) {
'use strict';
function makeLigne(E) {
/* le prix payé en moyenne, en marches : [{ i, v, q }], une par jour d'ordre (v : prix moyen frais compris après les ordres du jour, q : parts
   détenues). Une vente ne le change pas ; une position soldée l'efface (v : null) jusqu'à l'achat suivant. */
const costSteps = h => [...new Set((h.orders || []).map(o => o.i))].sort((a, b) => a - b).map(i => { const p = E.position(h, i); return { i, v: p.qty ? p.pru : null, q: p.qty }; });
/* chaque ordre, aujourd'hui, dans l'ordre des dates. px : cours, k : change vers l'euro (taux du jour, pour un ordre sans le sien).
   Achat { o, buy: true, cost (frais compris), rest (parts qu'il en reste), gain, pct } : une vente retire la même part de chaque achat, c'est la
   règle du prix moyen ; la somme des gains est donc le gain de la ligne. Vente { o, buy: false, got (encaissé), gain (sur le prix moyen) }. */
function orderGains(h, px, k) {
  const R = []; let qty = 0, cost = 0;
  (h.orders || []).slice().sort((a, b) => a.i - b.i).forEach(o => {
    const f = o.fees || 0, r = h.pruCur === 'EUR' ? 1 : o.fx != null ? o.fx : k;
    if (o.side === 'buy') { const c = (o.qty * o.price + f) * r; R.push({ o, buy: true, cost: c, rest: o.qty }); qty += o.qty; cost += c; return; }
    const q = Math.min(o.qty, qty), pru = qty ? cost / qty : 0, left = qty ? 1 - q / qty : 0, got = (q * o.price - f) * r;
    R.forEach(x => { if (x.buy) x.rest *= left; }); R.push({ o, buy: false, got, gain: got - q * pru }); cost -= q * pru; qty -= q;
  });
  R.forEach(x => { if (!x.buy) return; const u = x.o.qty ? x.cost / x.o.qty : 0; x.gain = px == null ? null : x.rest * (px * k - u); x.pct = px == null || !u ? null : (px * k / u - 1) * 100; });
  return R;
}
/* le plus bas et le plus haut des clôtures d'un an, cours du jour compris : { lo: { i, v }, hi: { i, v } } ; null à moins de deux clôtures.
   À égalité, le jour le plus récent. */
function yearRange(s, t, px) {
  const P = []; (s && s.d || []).forEach((d, n) => { if (d > t - 366 && d < t) P.push({ i: d, v: s.c[n] }); }); if (P.length < 2) return null;
  P.push({ i: t, v: px > 0 ? px : s.c[s.c.length - 1] }); let lo = P[0], hi = P[0];
  P.forEach(p => { if (p.v <= lo.v) lo = p; if (p.v >= hi.v) hi = p; }); return { lo, hi };
}
/* les jours, sur un an, où une alerte au prix v aurait sonné : la clôture passe sous v (side « below ») ou au-dessus (« above »), v compris,
   alors que la précédente était de l'autre côté. La même règle dans Alertes.java : elle ne sonne pas deux jours de suite pour le même passage. */
function alertHits(s, t, v, side) {
  const on = c => side === 'above' ? c >= v : c <= v, R = [];
  for (let n = 1; n < (s && s.d || []).length; n++) if (s.d[n] > t - 366 && on(s.c[n]) && !on(s.c[n - 1])) R.push(s.d[n]);
  return R;
}
/* clé d'une alerte, la même chez Android : titre, côté, prix, et « 1 » si elle ne sonne qu'une fois (changer ce choix en fait une autre alerte) */
const alertKey = (sym, side, v, once) => sym + '|' + side + '|' + v + (once ? '|1' : '');
/* les alertes qui ont sonné (hits : { clé: { d: jour ISO, p: cours } }, tenu par Android) : la ligne garde la dernière dans rang, et « une seule
   fois » s'éteint. Change st et rend [{ k (rang de la ligne), side, v, i, p }], sans celles déjà connues. */
function alertFired(st, hits, toDay) {
  const R = [];
  ((st.invest || {}).holdings || []).forEach((h, k) => ['below', 'above'].forEach(side => {
    const v = h[side], once = h[side + '1'], x = v > 0 ? (hits || {})[alertKey(h.sym, side, v, once)] : null, g = h.rang; if (!x || !x.d) return;
    const r = { side, v, i: toDay(x.d), p: x.p }; if (!once && g && (g.i > r.i || (g.i === r.i && g.side === side && g.v === v))) return;
    if (once) { h[side] = 0; delete h[side + '1']; } if (!g || r.i >= g.i) h.rang = r; R.push(Object.assign({ k }, r));
  }));
  return R;
}
/* entre deux points d'une série P [{ t, v }] (a avant b, ses index) : la variation en %, et après une baisse le premier jour où le cours est revenu
   au prix de départ (back : ce jour, null s'il n'y est pas encore) */
function priceMove(P, a, b) {
  const v0 = P[a].v, v1 = P[b].v, r = P.slice(b + 1).find(p => p.v >= v0); return { pct: v0 ? (v1 / v0 - 1) * 100 : 0, back: v1 < v0 && r ? r.t : null };
}
/* la valeur d'une ligne entre deux jours (cours v0 le jour i0, v1 le jour i1), dans la devise de ses prix : d = put (versé en ordres, frais compris,
   ventes en moins) + won (ce que les cours ont apporté, ou pris). q0, q1 : les parts détenues à chaque bout. */
function heldMove(h, i0, v0, i1, v1) {
  const q0 = E.position(h, i0).qty, q1 = E.position(h, i1).qty, d = q1 * v1 - q0 * v0, put = (h.orders || []).reduce((t, o) => t + (o.i > i0 && o.i <= i1 ? (o.side === 'buy' ? 1 : -1) * o.qty * o.price + (o.fees || 0) : 0), 0);
  return { d, put, won: d - put, q0, q1 };
}
/* racheter n parts au cours du jour, pour voir (frais à part). L : { qty, avg (prix moyen, null : inconnu), px (cours), k (change vers l'euro),
   tot (tous les titres, en euros) }. gap : l'écart du prix moyen au cours, en % du cours : négatif, le cours peut baisser d'autant avant de
   perdre ; positif, il doit monter d'autant. Le prix moyen d'après reste entre l'ancien et le cours : il ne change jamais de côté. */
function buyMore(L, n) {
  const q = L.qty + n, avg = L.avg == null ? null : (L.avg * L.qty + L.px * n) / q, gap = a => a == null ? null : (a / L.px - 1) * 100, v = L.qty * L.px * L.k, cost = n * L.px * L.k, tot = Math.max(L.tot || 0, v);
  return { q, cost, avg, gap0: gap(L.avg), gap: gap(avg), part0: tot ? v / tot * 100 : 0, part: tot + cost ? (v + cost) / (tot + cost) * 100 : 0 };
}
/* le curseur du nombre de parts (f de 0 à 1) : fin au début, large au bout, et des nombres ronds. top : les parts tout au bout (la ligne doublée, ou
   2 000 €) ; pe : une part en euros ; frac : une ligne à fractions avance par sommes rondes, pas par parts */
const buyTop = (qty, pe, last) => Math.max(2, Math.ceil(Math.max(qty, (last || 0) * 4, 2000 / pe)));
const buyStep = x => x < 30 ? 1 : x < 100 ? 5 : x < 500 ? 10 : x < 2000 ? 50 : 100;
function buyAt(f, top, pe, frac) {
  const x = top * f * f, s = frac ? Math.max(5, buyStep(x * pe)) : buyStep(x);
  return frac ? Number((Math.max(s, Math.round(x * pe / s) * s) / pe).toFixed(4)) : Math.max(1, Math.min(top, Math.round(x / s) * s));
}
const buyPos = (n, top) => Math.sqrt(Math.max(0, Math.min(1, n / top)));
return { costSteps, orderGains, yearRange, alertHits, alertKey, alertFired, priceMove, heldMove, buyMore, buyTop, buyAt, buyPos };
}
if (typeof module !== 'undefined') module.exports = makeLigne; else Object.assign(root.Engine, makeLigne(root.Engine));
})(this);
