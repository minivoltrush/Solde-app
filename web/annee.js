/* Solde : « Votre année », le récap de l'année en cartes et le patrimoine rejoué mois par mois. Pur, testé sous Node (test/annee.js).
   Instantanés : la veille du 1er janvier, chaque fin de mois écoulé, puis aujourd'hui (ou le 31 décembre d'une année finie).
   Valeur de chaque compte à chaque instantané (items : { id, g, l, v: [centimes], est: [estimé ?] }, g : cpt, liv, inv, col) :
   - comptes courants : le solde de la dernière saisie (st.log), celui d'aujourd'hui au dernier instantané ; avant le premier relevé, le
     premier solde connu, marqué estimé (la variation de l'année ne compte alors que depuis ce relevé) ;
   - livrets : savingAt (epargne.js), unités de compte d'une assurance vie ajoutées par l'interface (uc) ;
   - Bourse, par enveloppe : quantité détenue ce jour-là (ordres) × dernière clôture connue (bourse/clotures.js) × change d'aujourd'hui,
     comme la courbe du patrimoine ; le dernier instantané est remplacé par l'interface par la valeur au cours du jour ;
   - collection : donnée par l'interface.
   Mosaïque : rectangles en deux niveaux (familles, puis comptes), squarified, dans un ordre fixe (le plus gros à la fin de l'année
   d'abord) pour que les blocs glissent d'un mois à l'autre ; surface proportionnelle au patrimoine du mois (scale : racine du patrimoine
   sur le plus haut de l'année). Le gain de la Bourse est hors versements (Dietz modifié : les versements pèsent selon leur durée).
   Dépend de E (parts, monthDay, counted, savingOps, savingAt, interest, SAVING_TYPES, position, lastPay, cycleBook). Centimes, jours
   depuis 1970. */
(function (root) {
'use strict';
function makeYear(E) {
/* l'année du récap : celle en cours, sauf en janvier (l'année qui vient de finir) ; mise en avant en décembre et en janvier */
const yearOf = t => { const p = E.parts(t); return p.m === 0 ? p.y - 1 : p.y; };
const yearFresh = t => { const m = E.parts(t).m; return m === 11 || m === 0; };
/* jours des instantanés de l'année y vue le jour t : la veille du 1er janvier, chaque fin de mois passée, puis t (ou le 31 décembre) */
function yearDays(y, t) {
  const out = [E.monthDay(y, 0, 1) - 1], end = Math.min(t, E.monthDay(y, 11, 31));
  for (let m = 0; m < 12; m++) { const e = E.monthDay(y, m + 1, 1) - 1; if (e < end) out.push(e); }
  if (end > out[out.length - 1]) out.push(end);
  return out;
}
/* valeur d'une suite [{ i, v }] au jour d (la dernière à ce jour), null avant la première */
const stepAt = (H, d) => { let v = null; for (const h of H || []) if (h.i <= d) v = h.v; return v; };
/* avant la première valeur connue : la première, marquée estimée */
function backfill(v) {
  const f = v.findIndex(x => x != null), est = v.map((x, k) => f < 0 || k < f);
  return { v: v.map(x => x == null ? (f < 0 ? 0 : v[f]) : x), est };
}

/* comptes courants (hors cartes « hors budget »), par banque */
function yearBanks(st, days, t) {
  const L = (st.log || []).filter(l => !l.err && l.banks).slice().sort((a, b) => a.i - b.i || (a.at || 0) - (b.at || 0));
  return (st.banks || []).filter(E.counted).map(b => {
    const v = days.map(d => {
      if (d >= t) return b.balance;
      let x = null; for (const l of L) { if (l.i > d) break; const r = l.banks.find(z => z.name === b.name); if (r && r.after != null) x = r.after; }
      return x;
    });
    return Object.assign({ id: 'b:' + b.name, g: 'cpt', l: b.name }, backfill(v));
  });
}
/* livrets et assurances vie (uc(acc, d) : unités de compte, en centimes) */
function yearLiv(st, days, t, uc) {
  return (st.savings || []).map(a => {
    const list = E.savingOps(st, a, t), ty = E.SAVING_TYPES[a.type] || E.SAVING_TYPES.autre || {};
    return { id: 's:' + a.id, g: 'liv', l: a.name || ty.label || 'Livret', v: days.map(d => E.savingAt(a, d, list) + (uc ? uc(a, d) || 0 : 0)), est: days.map(() => false) };
  });
}
/* Bourse, par enveloppe : CL clôtures { sym: { d, c, cur } }, fx(cur) → change d'aujourd'hui (null : inconnu), envOf(h), px(h) → cours
   d'aujourd'hui (titre sans clôtures). Rend { items, flows: [{ i, a }] (versements nets du jour, centimes), inv: [versé net à chaque instantané] } */
function yearInv(st, days, CL, fx, envOf, px) {
  const H = ((st.invest || {}).holdings || []).filter(h => !h.avId), E2 = {}, flows = {}, inv = days.map(() => 0), d0 = days[0], d1 = days[days.length - 1];
  H.forEach(h => {
    const s = h.unlisted ? null : (CL || {})[h.sym], cur = h.unlisted ? h.unlisted.cur || 'EUR' : s ? s.cur : null, k = fx(cur || 'EUR');
    const fk = k == null ? 1 : k, env = envOf(h), row = E2[env] = E2[env] || days.map(() => 0);
    const close = d => {
      if (h.unlisted) return h.unlisted.price;
      if (s && s.d && s.d.length) { let c = s.c[0]; for (let j = 0; j < s.d.length && s.d[j] <= d; j++) c = s.c[j]; return c; }
      return px(h) || 0;
    };
    days.forEach((d, j) => { const q = E.position(h, d, fk); if (q.qty > 0) row[j] += Math.round(q.qty * close(d) * fk * 100); inv[j] += Math.round(q.investedE * 100); });
    /* versements de l'année : l'écart du versé net le jour de chaque ordre */
    [...new Set((h.orders || []).map(o => o.i).filter(i => i > d0 && i <= d1))].forEach(i => {
      const a = Math.round((E.position(h, i, fk).investedE - E.position(h, i - 1, fk).investedE) * 100); if (a) flows[i] = (flows[i] || 0) + a;
    });
  });
  const items = Object.keys(E2).map(env => ({ id: 'e:' + env, g: 'inv', l: env, env, v: E2[env], est: days.map(() => false) }));
  return { items, inv, flows: Object.keys(flows).map(i => ({ i: Number(i), a: flows[i] })).sort((a, b) => a.i - b.i) };
}
/* gain hors versements et rendement de Dietz modifié : chaque versement pèse selon la part de la période où il a été placé */
function dietz(v0, v1, flows, d0, d1) {
  const F = (flows || []).filter(f => f.i > d0 && f.i <= d1), net = F.reduce((s, f) => s + f.a, 0), gain = v1 - v0 - net;
  const base = v0 + F.reduce((s, f) => s + f.a * (d1 - f.i) / Math.max(1, d1 - d0), 0);
  return { gain, net, pct: base > 0 ? gain / base * 100 : null };
}

/* le bilan des valeurs : totaux, variation, ordre fixe de la mosaïque, ce qui a le plus bougé, meilleur et pire mois */
const GROUPS = ['cpt', 'liv', 'inv', 'col'];
function yearBook(items, days) {
  const n = days.length, L = items.filter(x => x.v.some(v => v > 0)), tot = days.map((_, k) => L.reduce((s, x) => s + x.v[k], 0));
  const pos = days.map((_, k) => L.reduce((s, x) => s + Math.max(0, x.v[k]), 0)), max = Math.max(1, ...pos), last = n - 1;
  const gsum = (g, k) => L.filter(x => x.g === g).reduce((s, x) => s + Math.max(0, x.v[k]), 0);
  const groups = GROUPS.filter(g => L.some(x => x.g === g)).sort((a, b) => gsum(b, last) - gsum(a, last) || GROUPS.indexOf(a) - GROUPS.indexOf(b));
  const order = L.slice().sort((a, b) => groups.indexOf(a.g) - groups.indexOf(b.g) || Math.max(0, b.v[last]) - Math.max(0, a.v[last]) || (a.id < b.id ? -1 : 1));
  const grow = L.map(x => ({ id: x.id, g: x.g, l: x.l, d: x.v[last] - x.v[0], from: x.est.indexOf(false) })).filter(x => x.d).sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  const months = days.slice(1).map((d, k) => ({ k: k + 1, i: d, d: tot[k + 1] - tot[k] }));
  const best = months.length ? months.reduce((a, b) => b.d > a.d ? b : a) : null, worst = months.length ? months.reduce((a, b) => b.d < a.d ? b : a) : null;
  const est = L.some(x => x.est[0]), from = est ? Math.max(...L.map(x => x.est.indexOf(false)).filter(k => k >= 0)) : 0;
  return { days, n, tot, pos, max, groups, order, grow, months, best, worst, start: tot[0], end: tot[last], delta: tot[last] - tot[0], pct: tot[0] > 0 ? (tot[last] - tot[0]) / tot[0] * 100 : null, est, from };
}

/* Rectangles squarified (Bruls, Huizing, van Wijk) des valeurs V [{ id, v }], dans l'ordre donné, dans le rectangle (x, y, w, h) */
function squarify(V, x, y, w, h) {
  const out = [], items = V.filter(o => o.v > 0); let rest = items.reduce((s, o) => s + o.v, 0), i = 0;
  while (i < items.length && w > 1e-9 && h > 1e-9) {
    const scale = w * h / rest, side = Math.min(w, h);
    const worst = R => { const s = R.reduce((a, o) => a + o.v * scale, 0), mx = Math.max(...R.map(o => o.v * scale)), mn = Math.min(...R.map(o => o.v * scale)); return Math.max(side * side * mx / (s * s), s * s / (side * side * mn)); };
    let row = [items[i]], j = i + 1;
    while (j < items.length && worst(row.concat(items[j])) <= worst(row)) { row = row.concat(items[j]); j++; }
    const sum = row.reduce((a, o) => a + o.v, 0), thick = j >= items.length ? (w >= h ? w : h) : sum * scale / side;
    let off = 0;
    row.forEach((o, k) => { const len = k === row.length - 1 ? side - off : o.v * scale / thick; out.push(w >= h ? { id: o.id, x, y: y + off, w: thick, h: len } : { id: o.id, x: x + off, y, w: len, h: thick }); off += len; });
    if (w >= h) { x += thick; w -= thick; } else { y += thick; h -= thick; }
    rest -= sum; i = j;
  }
  return out;
}
/* la mosaïque de l'instantané k, dans une boîte de rapport largeur / hauteur ar : [{ id, g, x, y, w, h }] en fractions de la boîte (0 à 1),
   et scale, le côté de la boîte au regard du plus haut de l'année (surface proportionnelle au patrimoine) */
function mosaic(B, k, ar) {
  const val = x => Math.max(0, x.v[k]), G = B.groups.map(g => ({ id: g, v: B.order.filter(x => x.g === g).reduce((s, x) => s + val(x), 0) }));
  const rects = [];
  squarify(G, 0, 0, ar, 1).forEach(r => {
    squarify(B.order.filter(x => x.g === r.id).map(x => ({ id: x.id, v: val(x) })), r.x, r.y, r.w, r.h).forEach(q => rects.push({ id: q.id, g: r.id, x: q.x / ar, y: q.y, w: q.w / ar, h: q.h }));
  });
  return { rects, scale: Math.sqrt(B.pos[k] / B.max) };
}

/* les cycles de paie de l'année (ceux dont la paie tombe dans l'année y et qui sont finis au jour t) : cycleBook de chacun */
function yearCycles(st, y, t) {
  const y0 = E.monthDay(y, 0, 1), y1 = E.monthDay(y, 11, 31), out = [];
  let p = E.lastPay(st, t);
  for (let n = 0; n < 40 && isFinite(p); n++) {
    const start = E.lastPay(st, p - 1); if (!isFinite(start) || start >= p) break;
    if (start <= y1 && start >= y0) out.unshift(Object.assign({ start, end: p - 1 }, E.cycleBook(st, start, p - 1)));
    if (start < y0) break; p = start;
  }
  return out;
}
/* intérêts de l'année : ceux de chaque livret (versés le 31 décembre ; acquis : jusqu'au jour t) */
function yearInterest(st, y, t) {
  const by = (st.savings || []).map(a => { const it = E.interest(a, y, t, E.savingOps(st, a, E.monthDay(y, 11, 31))); return { id: 's:' + a.id, total: it.total, acq: it.acquired }; });
  return { total: by.reduce((s, x) => s + x.total, 0), acq: by.reduce((s, x) => s + x.acq, 0), by };
}
/* versé net sur les livrets dans l'année (relevés exclus) */
function yearSaved(st, y, t) {
  const y0 = E.monthDay(y, 0, 1), y1 = Math.min(t, E.monthDay(y, 11, 31));
  return (st.savings || []).reduce((s, a) => { const L = E.savingOps(st, a, y1).filter(o => o.bal == null && o.i >= y0 && o.i <= y1 && !(a.start && o.i < a.start.i)); return s + L.reduce((x, o) => x + (o.amount || 0), 0); }, 0);
}
return { yearOf, yearFresh, yearDays, yearBanks, yearLiv, yearInv, yearBook, squarify, mosaic, yearCycles, yearInterest, yearSaved, dietz, yearStepAt: stepAt };
}
if (typeof module !== 'undefined') module.exports = makeYear; else Object.assign(root.Engine, makeYear(root.Engine));
})(this);
