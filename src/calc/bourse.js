/* Solde : calculs de Bourse. Purs, testés sous Node : position d'une ligne à une date (ordres, PRU, plus-value réalisée),
   cours lus dans les réponses Yahoo (règle de la veille, partagée avec WidgetKit.quote en Java), rendement interne (XIRR).
   Aucune dépendance. Montants dans la devise de cotation (position) ou en euros (XIRR), jours depuis 1970. */
(function (root) {
'use strict';
/* Position d'une ligne de Bourse à une date (null : aujourd'hui), à partir de ses ordres.
   PRU frais compris ; une vente garde le PRU et dégage une plus-value réalisée. Sans ordres : quantité et PRU saisis. */
function position(h, day, fxd) {
  const d = fxd == null ? 1 : fxd;
  if (!h.orders || !h.orders.length) { const c = (h.pru || 0) * h.qty, k = h.pruCur === 'EUR' ? 1 : d; return { qty: h.qty, pru: h.pru || 0, cost: c, real: 0, invested: c, costE: c * k, realE: 0, investedE: c * k, fxKnown: false }; }
  let qty = 0, cost = 0, real = 0, inv = 0, costE = 0, realE = 0, invE = 0, known = true;
  for (const o of h.orders.slice().sort((a, b) => a.i - b.i)) {
    if (day != null && o.i > day) break;
    const f = o.fees || 0, k = h.pruCur === 'EUR' ? 1 : o.fx != null ? o.fx : (known = false, d);
    if (o.side === 'buy') { qty += o.qty; cost += o.qty * o.price + f; inv += o.qty * o.price + f; costE += (o.qty * o.price + f) * k; invE += (o.qty * o.price + f) * k; }
    else { const q = Math.min(o.qty, qty), pru = qty ? cost / qty : 0, pruE = qty ? costE / qty : 0; real += q * o.price - f - q * pru; realE += (q * o.price - f) * k - q * pruE; cost -= q * pru; costE -= q * pruE; inv -= q * o.price - f; invE -= (q * o.price - f) * k; qty -= q; }
  }
  qty = Math.round(qty * 1e6) / 1e6; if (!qty) { cost = 0; costE = 0; }
  return { qty, pru: qty ? cost / qty : 0, cost, real, invested: inv, costE, realE, investedE: invE, fxKnown: known };
}
/* Cours d'un titre à partir des réponses Yahoo (j : série d'un mois, j1 : séance du jour, null si indisponible) :
   { price, prev, cur, name, series } — prix et veille dans la devise de cotation, série des clôtures connues.
   Règle de la veille, la même dans WidgetKit.quote (Java) : la clôture précédente que Yahoo donne pour la séance du jour ;
   à défaut, la dernière clôture d'un jour antérieur à la dernière cotation (jour de la place) ; à défaut, la veille de la série. */
function yahooQuote(j, j1, sym) {
  const r = j.chart && j.chart.result && j.chart.result[0]; if (!r) throw new Error('symbole inconnu');
  const closes = ((r.indicators.quote[0] || {}).close || []).filter(v => v != null);
  /* veille : la clôture précédente que Yahoo donne pour la séance du jour (celle de son site) ; à défaut, déduite de la série */
  const m1 = j1 && j1.chart && j1.chart.result && j1.chart.result[0] && j1.chart.result[0].meta || {}, pc = m1.previousClose || m1.chartPreviousClose;
  const m = r.meta, price = pc && m1.regularMarketPrice ? m1.regularMarketPrice : m.regularMarketPrice;
  /* veille : dernière clôture d'un jour antérieur à la dernière cotation (jour de la place), pas l'avant-dernier point de la série,
     qui peut manquer (séance sans clôture) ou être doublé par Yahoo */
  const ts = r.timestamp || [], cl = (r.indicators.quote[0] || {}).close || [], off = m.gmtoffset || 0, dayOf = x => Math.floor((x + off) / 86400);
  const rd = dayOf(m.regularMarketTime || ts[ts.length - 1] || 0); let prev = null;
  for (let k = ts.length - 1; k >= 0; k--) if (cl[k] != null && dayOf(ts[k]) < rd) { prev = cl[k]; break; }
  return { price, prev: pc || (prev != null ? prev : m.previousClose || m.chartPreviousClose), cur: m.currency || '', name: m.longName || m.shortName || sym, series: closes };
}
/* Taux de rendement interne annuel (XIRR) de flux F = [{ t: jour, v: euros }] triés par date, versements négatifs, valeur finale positive :
   taux décimal (0.1 = 10 % par an), ou null sans versement, sans valeur, ou sans solution entre −99 % et +1 000 %. Recherche par dichotomie. */
function xirr(F) {
  if (F.length < 2 || !F.some(f => f.v < 0) || !F.some(f => f.v > 0)) return null; const t0 = F[0].t;
  const npv = r => F.reduce((s, f) => s + f.v / Math.pow(1 + r, (f.t - t0) / 365), 0);
  let lo = -0.99, hi = 10; if (npv(lo) * npv(hi) > 0) return null;
  for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2, v = npv(m); if (Math.abs(v) < 1e-7) return m; if (npv(lo) * v < 0) hi = m; else lo = m; }
  return (lo + hi) / 2;
}
/* Performance et risque d'un portefeuille à partir de sa courbe (loadPf : [jour ISO, valeur €, versé €, …]).
   Rendement pondéré par le temps : un versement n'est pas un gain (variation du jour moins la variation du versé).
   Rend l'indice base 100, le rendement de la période, la volatilité annualisée, la pire baisse depuis un sommet,
   la meilleure et la pire variation d'un point au suivant ; null avec moins de 11 points.
   Pas des cours : quotidien (√252 séances par an) ou hebdomadaire sur un an et plus (√52), lu sur l'écart médian entre deux points ;
   per dit lequel (« jour » ou « semaine »). Utilisé par « En chiffres » et le bilan de patrimoine. */
function pfRisk(pts, toDay) {
  const P = (pts || []).filter(p => p[1] > 0); if (P.length < 11) return null;
  const R = [], idx = [{ t: toDay(P[0][0]), v: 100 }];
  for (let i = 1; i < P.length; i++) { const flow = P[i][2] - P[i - 1][2], rr = P[i - 1][1] ? (P[i][1] - flow) / P[i - 1][1] - 1 : 0; R.push({ t: toDay(P[i][0]), r: rr }); idx.push({ t: toDay(P[i][0]), v: idx[idx.length - 1].v * (1 + rr) }); }
  let peak = idx[0].v, dd = 0, ddT = null; idx.forEach(p => { peak = Math.max(peak, p.v); const x = p.v / peak - 1; if (x < dd) { dd = x; ddT = p.t; } });
  const gaps = R.map((x, k) => x.t - (k ? R[k - 1].t : toDay(P[0][0]))).sort((a, b) => a - b), gap = gaps[Math.floor(gaps.length / 2)], week = gap >= 5, per = week ? 'semaine' : 'jour';
  const m = R.reduce((s, x) => s + x.r, 0) / R.length, vol = Math.sqrt(R.reduce((s, x) => s + (x.r - m) * (x.r - m), 0) / Math.max(1, R.length - 1)) * Math.sqrt(week ? 52 : 252) * 100;
  const best = R.reduce((a, b) => b.r > a.r ? b : a), worst = R.reduce((a, b) => b.r < a.r ? b : a);
  return { idx, R, twr: (idx[idx.length - 1].v / 100 - 1) * 100, vol, dd, ddT, best, worst, per };
}
/* Horloge fiscale d'une enveloppe : 5 ans pour un PEA, 8 ans pour une assurance vie, à partir de la date d'ouverture.
   Rend { years, at (jour anniversaire), done } ; null pour les autres enveloppes ou sans date. parts(i) → { y, m, d }, monthDay(y, m, d) → jour. */
function envClock(env, open, today, parts, monthDay) {
  const years = env === 'PEA' ? 5 : env === 'Assurance vie' ? 8 : 0; if (!years || open == null) return null;
  const p = parts(open), at = monthDay(p.y + years, p.m, p.d); return { years, at, done: today >= at };
}
/* Dividendes. Prélevé à la source : rien dans un PEA, un PER ou une assurance vie ; ailleurs le prélèvement forfaitaire, 31,4 % depuis le
   1er janvier 2026 (jour 20454), 30 % avant. */
const divTax = (env, i) => env === 'PEA' || env === 'PER' || env === 'Assurance vie' ? 0 : i >= 20454 ? 0.314 : 0.3;
/* Dividendes détachés par les titres détenus et pas encore reçus. inv : S.invest ; o : { divs(sym) → [[jour du détachement, par titre]],
   cur(sym), fx(devise) → change en euros ou null, env(ligne) }. Détachés depuis 2 à 120 jours, quantité détenue la veille ; ni ceux déjà reçus
   (inv.divs : même détachement, ou saisi à la main dans les 45 jours qui suivent), ni les écartés (inv.divNo).
   Rend [{ key, sym, acc, ex, q, u (par titre), cur, g (brut), a (net) }], centimes d'euro, du plus ancien au plus récent. */
function divDue(inv, t, o) {
  const got = inv.divs || [], no = inv.divNo || [], out = [];
  (inv.holdings || []).forEach(h => {
    if (h.avId || h.unlisted || !h.sym) return; const acc = h.acc || '', cur = o.cur(h.sym) || 'EUR', k = o.fx(cur); if (k == null) return;
    (o.divs(h.sym) || []).forEach(([ex, u]) => {
      if (!(u > 0) || ex > t - 2 || ex < t - 120) return; const key = [h.sym, acc, ex].join('|'); if (no.includes(key) || out.some(d => d.key === key)) return;
      if (got.some(d => d.sym === h.sym && (d.acc || '') === acc && (d.ex ? d.ex === ex : d.i >= ex && d.i <= ex + 45))) return;
      const q = position(h, ex - 1).qty; if (!(q > 0)) return; const g = Math.round(q * u * k * 100), a = Math.round(g * (1 - divTax(o.env(h), ex)));
      if (a >= 1) out.push({ key, sym: h.sym, acc, ex, q, u, cur, g, a });
    });
  });
  return out.sort((a, b) => a.ex - b.ex);
}
const api = { position, yahooQuote, xirr, pfRisk, envClock, divTax, divDue };
if (typeof module !== 'undefined') module.exports = api; else Object.assign(root.Engine, api);
})(this);
