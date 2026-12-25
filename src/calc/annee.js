/* Solde : « Votre année », le récap de l'année en cartes et le patrimoine rejoué mois par mois. Pur, testé sous Node (test/annee.js).
   Instantanés : la veille du 1er janvier (ou le premier jour connu, si rien n'était suivi avant), chaque fin de mois écoulé, puis aujourd'hui (ou
   le 31 décembre d'une année finie).
   Valeur de chaque placement à chaque instantané (items : { id, g, l, v: [centimes] }, g : liv, inv, col). Les comptes courants n'y sont
   pas : leur solde suit la paie, pas le patrimoine (demandé par l'auteur) :
   - livrets : savingAt (epargne.js), unités de compte d'une assurance vie ajoutées par l'interface (uc). Un livret ajouté à Solde en cours d'année
     existait souvent déjà : sa valeur d'avant est celle de son premier jour connu, pas zéro, sinon il passerait pour un gain (yearOwn) ;
   - Bourse, par enveloppe : quantité détenue ce jour-là (ordres) × dernière clôture connue (bourse/clotures.js) × change d'aujourd'hui,
     comme la courbe du patrimoine, et les espèces du compte (yearCash) ; le dernier instantané est remplacé par l'interface par la valeur au
     cours du jour ;
   - collection : donnée par l'interface.
   D'où vient la hausse (yearRise) : ce que vous avez versé, et ce que les placements ont ajouté (int : intérêts versés, mk : marchés et dividendes,
   posés sur chaque placement) ; la somme fait la variation au centime.
   Mosaïque : rectangles en deux niveaux (familles, puis comptes), squarified, dans un ordre fixe (le plus gros à la fin de l'année
   d'abord) pour que les blocs glissent d'un mois à l'autre ; surface proportionnelle au patrimoine du mois (scale : racine du patrimoine
   sur le plus haut de l'année). Le gain de la Bourse est hors versements (Dietz modifié : les versements pèsent selon leur durée).
   Dépend de E (parts, monthDay, savingOps, savingAt, interest, intIn, SAVING_TYPES, position, invIn, invCash). Centimes, jours
   depuis 1970. */
(function (root) {
'use strict';
function makeYear(E) {
/* l'année du récap : celle en cours, sauf en janvier (l'année qui vient de finir) ; mise en avant en décembre et en janvier */
const yearOf = t => { const p = E.parts(t); return p.m === 0 ? p.y - 1 : p.y; };
const yearFresh = t => { const m = E.parts(t).m; return m === 11 || m === 0; };
/* jours des instantanés de l'année y vue le jour t : la veille du 1er janvier (from : le premier jour connu, s'il est plus tard), chaque fin de mois
   passée, puis t (ou le 31 décembre) */
function yearDays(y, t, from) {
  const y0 = E.monthDay(y, 0, 1) - 1, end = Math.min(t, E.monthDay(y, 11, 31)), out = [from > y0 ? Math.min(from, end - 1) : y0];
  for (let m = 0; m < 12; m++) { const e = E.monthDay(y, m + 1, 1) - 1; if (e > out[0] && e < end) out.push(e); }
  if (end > out[out.length - 1]) out.push(end);
  return out;
}
/* valeur d'une suite [{ i, v }] au jour d (la dernière à ce jour), null avant la première */
const stepAt = (H, d) => { let v = null; for (const h of H || []) if (h.i <= d) v = h.v; return v; };

/* Un livret dont le suivi commence avec un solde : ouvert avec votre argent (vrai), ou seulement ajouté à Solde (faux) ? Votre argent : à cinq jours
   près, un autre livret a baissé de ce montant, une opération le vaut, ou un compte courant a perdu à peu près autant sans que rien ne l'explique
   (CH : HX.hChain). Un livret parti de zéro est le vôtre depuis zéro. */
function yearOwn(st, a, CH) {
  const s = a.start, v = s ? s.v : 0; if (!(v > 0)) return true;
  const near = (x, i, k) => Math.abs(i - s.i) <= 5 && Math.abs(x - v) <= Math.max(500, v * k);
  return (st.savings || []).some(b => b.id !== a.id && E.savingOps(st, b, s.i + 5).some(o => o.bal == null && near(-o.amount, o.i, .02))) || (st.extras || []).some(e => near(-e.amount, e.i, .02))
    || (CH || []).some(c => c.tot != null && c.prev && c.prev.l.i <= s.i + 5 && c.l.i >= s.i - 5 && near(-c.tot, s.i, .1));
}
/* livrets et assurances vie. uc(acc, d) : unités de compte, en centimes. o : { own(acc) : faux si le livret existait avant son premier jour connu ;
   put(acc, d) : ce que vous aviez mis dans ses unités de compte }. from : le premier jour connu, s'il tombe dans la période ; back : sa valeur d'avant
   est reprise de ce jour ; int : intérêts versés dans la période ; mk : ce que les unités de compte ont gagné ou perdu */
function yearLiv(st, days, t, uc, o) {
  const d0 = days[0], d1 = days[days.length - 1]; o = o || {};
  return (st.savings || []).map(a => {
    const list = E.savingOps(st, a, t), ty = E.SAVING_TYPES[a.type] || E.SAVING_TYPES.autre || {}, f = a.start ? a.start.i : 0, late = f > d0 && f <= d1, back = late && !!o.own && !o.own(a), u = d => uc ? uc(a, back ? Math.max(d, f) : d) || 0 : 0;
    const x = { id: 's:' + a.id, g: 'liv', l: a.name || ty.label || 'Livret', v: days.map(d => (back && d < f ? a.start.v : E.savingAt(a, d, list)) + u(d)), int: E.intIn(a, Math.max(d0 + 1, f + 1), d1, list), mk: o.put ? u(d1) - u(d0) - (o.put(a, d1) - o.put(a, back ? Math.max(d0, f) : d0)) : 0 };
    return Object.assign(x, late ? { from: f } : {}, back ? { back } : {});
  });
}
/* les espèces des comptes de Bourse à chaque instantané : [{ acc, env, v }]. ords(acc) : ses ordres, comme pour E.invCash. Avant un montant saisi, ou
   avec des versements déclarés sans date, elles sont tenues pour égales, aux dividendes près : le passé n'invente ni versement ni gain */
function yearCash(st, days, t, ords) {
  const V = ((st.invest || {}).divs) || [], c0 = c => c != null && c >= 50 ? c : 0;
  return (((st.invest || {}).accounts) || []).filter(a => a.env !== 'Assurance vie').map(a => {
    const O = ords(a), F = E.invIn(st, t, 'i:' + a.id), at = d => E.invCash(st, d, a, O, F), flat = a.cash != null ? a.cashI || 0 : a.dep ? t : -1, f = a.cash != null ? a.cash : a.dep ? at(t) : 0;
    return { acc: a.id, env: a.env, v: days.map(d => c0(d < flat ? Math.max(0, f - V.filter(x => x.acc === a.id && x.i > d && x.i <= flat).reduce((s, x) => s + x.a, 0)) : at(d))) };
  }).filter(x => x.v.some(v => v > 0));
}
/* Bourse, par enveloppe : CL clôtures { sym: { d, c, cur } }, fx(cur) → change d'aujourd'hui (null : inconnu), envOf(h), px(h) → cours
   d'aujourd'hui (titre sans clôtures) ; cash : les espèces (yearCash), ajoutées à leur enveloppe. Rend { items, flows: [{ i, a }] (versements nets du
   jour, centimes), inv: [versé net à chaque instantané], lines: [valeur des lignes seules à chaque instantané] }. Chaque enveloppe dit aussi c, ses
   espèces à chaque instantané, et put, ce que ses lignes ont coûté dans la période */
function yearInv(st, days, CL, fx, envOf, px, cash) {
  const H = ((st.invest || {}).holdings || []).filter(h => !h.avId), E2 = {}, put = {}, flows = {}, inv = days.map(() => 0), d0 = days[0], d1 = days[days.length - 1];
  H.forEach(h => {
    const s = h.unlisted ? null : (CL || {})[h.sym], cur = h.unlisted ? h.unlisted.cur || 'EUR' : s ? s.cur : null, k = fx(cur || 'EUR');
    const fk = k == null ? 1 : k, env = envOf(h), row = E2[env] = E2[env] || days.map(() => 0);
    const close = d => {
      if (h.unlisted) return h.unlisted.price;
      if (s && s.d && s.d.length) { let c = s.c[0]; for (let j = 0; j < s.d.length && s.d[j] <= d; j++) c = s.c[j]; return c; }
      return px(h) || 0;
    };
    days.forEach((d, j) => { const q = E.position(h, d, fk), p = Math.round(q.investedE * 100); if (q.qty > 0) row[j] += Math.round(q.qty * close(d) * fk * 100); inv[j] += p; if (!j) put[env] = (put[env] || 0) - p; if (d === d1) put[env] += p; });
    /* versements de l'année : l'écart du versé net le jour de chaque ordre */
    [...new Set((h.orders || []).map(o => o.i).filter(i => i > d0 && i <= d1))].forEach(i => {
      const a = Math.round((E.position(h, i, fk).investedE - E.position(h, i - 1, fk).investedE) * 100); if (a) flows[i] = (flows[i] || 0) + a;
    });
  });
  const C = {}; (cash || []).forEach(x => { E2[x.env] = E2[x.env] || days.map(() => 0); C[x.env] = (C[x.env] || days.map(() => 0)).map((c, j) => c + x.v[j]); });
  const items = Object.keys(E2).map(env => ({ id: 'e:' + env, g: 'inv', l: env, env, v: E2[env].map((v, j) => v + (C[env] ? C[env][j] : 0)), c: C[env] || days.map(() => 0), put: put[env] || 0 }));
  return { items, inv, lines: days.map((_, j) => Object.values(E2).reduce((s, r) => s + r[j], 0)), flows: Object.keys(flows).map(i => ({ i: Number(i), a: flows[i] })).sort((a, b) => a.i - b.i) };
}
/* ce que les marchés ont ajouté à chaque enveloppe (x.mk) : la variation de ses lignes, moins ce qu'elles ont coûté, plus les dividendes encaissés sur ses
   espèces ; à appeler une fois le dernier instantané remplacé par la valeur du jour */
function yearMarket(st, items, days) {
  const d0 = days[0], d1 = days[days.length - 1], I = st.invest || {}, env = {}; (I.accounts || []).forEach(a => { env[a.id] = a.env; });
  items.forEach(x => { if (x.g !== 'inv') return; const n = x.v.length - 1, div = (I.divs || []).filter(d => d.acc && env[d.acc] === x.env && d.i > d0 && d.i <= d1).reduce((s, d) => s + d.a, 0); x.div = div; x.mk = x.v[n] - x.c[n] - x.v[0] + x.c[0] - x.put + div; });
  return items;
}
/* D'où vient la hausse, au centime : liv et inv, ce que vous avez versé sur vos livrets et en Bourse (négatif : repris) ; int, les intérêts versés ; mk, ce
   que la Bourse et les unités de compte ont gagné ou perdu, dividendes compris ; col, la collection. start + liv + inv + int + mk + col = end.
   Chaque placement dit int et mk ; ce qui reste de sa variation, c'est vous. */
function yearRise(B) {
  const last = B.n - 1, R = { start: B.start, liv: 0, inv: 0, int: 0, mk: 0, col: 0, end: B.end };
  B.order.forEach(x => { const d = x.v[last] - x.v[0]; if (x.g === 'col') { R.col += d; return; } const i = x.int || 0, m = x.mk || 0; R.int += i; R.mk += m; R[x.g] += d - i - m; });
  return Object.assign(R, { put: R.liv + R.inv, own: R.int + R.mk + R.col });
}
/* gain hors versements et rendement de Dietz modifié : chaque versement pèse selon la part de la période où il a été placé */
function dietz(v0, v1, flows, d0, d1) {
  const F = (flows || []).filter(f => f.i > d0 && f.i <= d1), net = F.reduce((s, f) => s + f.a, 0), gain = v1 - v0 - net;
  const base = v0 + F.reduce((s, f) => s + f.a * (d1 - f.i) / Math.max(1, d1 - d0), 0);
  return { gain, net, pct: base > 0 ? gain / base * 100 : null };
}

/* le bilan des valeurs : totaux, variation, ordre fixe de la mosaïque, ce qui a le plus bougé, meilleur et pire mois */
const GROUPS = ['liv', 'inv', 'col'];
function yearBook(items, days) {
  const n = days.length, L = items.filter(x => x.v.some(v => v > 0)), tot = days.map((_, k) => L.reduce((s, x) => s + x.v[k], 0));
  const pos = days.map((_, k) => L.reduce((s, x) => s + Math.max(0, x.v[k]), 0)), max = Math.max(1, ...pos), last = n - 1;
  const gsum = (g, k) => L.filter(x => x.g === g).reduce((s, x) => s + Math.max(0, x.v[k]), 0);
  const groups = GROUPS.filter(g => L.some(x => x.g === g)).sort((a, b) => gsum(b, last) - gsum(a, last) || GROUPS.indexOf(a) - GROUPS.indexOf(b));
  const order = L.slice().sort((a, b) => groups.indexOf(a.g) - groups.indexOf(b.g) || Math.max(0, b.v[last]) - Math.max(0, a.v[last]) || (a.id < b.id ? -1 : 1));
  const grow = L.map(x => ({ id: x.id, g: x.g, l: x.l, d: x.v[last] - x.v[0] })).filter(x => x.d).sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  const months = days.slice(1).map((d, k) => ({ k: k + 1, i: d, d: tot[k + 1] - tot[k] }));
  const best = months.length ? months.reduce((a, b) => b.d > a.d ? b : a) : null, worst = months.length ? months.reduce((a, b) => b.d < a.d ? b : a) : null;
  return { days, n, tot, pos, max, groups, order, grow, months, best, worst, start: tot[0], end: tot[last], delta: tot[last] - tot[0], pct: tot[0] > 0 ? (tot[last] - tot[0]) / tot[0] * 100 : null };
}

/* la mosaïque de l'instantané k, dans une boîte de rapport largeur / hauteur ar : [{ id, g, x, y, w, h }] en fractions de la boîte (0 à 1),
   et scale, le côté de la boîte au regard du plus haut de l'année (surface proportionnelle au patrimoine) */
function mosaic(B, k, ar) {
  const val = x => Math.max(0, x.v[k]), G = B.groups.map(g => ({ id: g, v: B.order.filter(x => x.g === g).reduce((s, x) => s + val(x), 0) }));
  const rects = [];
  E.squarify(G, 0, 0, ar, 1).forEach(r => {
    E.squarify(B.order.filter(x => x.g === r.id).map(x => ({ id: x.id, v: val(x) })), r.x, r.y, r.w, r.h).forEach(q => rects.push({ id: q.id, g: r.id, x: q.x / ar, y: q.y, w: q.w / ar, h: q.h }));
  });
  return { rects, scale: Math.sqrt(B.pos[k] / B.max) };
}

/* intérêts de l'année : ceux de chaque livret (versés le 31 décembre ; acquis : jusqu'au jour t) */
function yearInterest(st, y, t) {
  const by = (st.savings || []).map(a => { const it = E.interest(a, y, t, E.savingOps(st, a, E.monthDay(y, 11, 31))); return { id: 's:' + a.id, total: it.total, acq: it.acquired }; });
  return { total: by.reduce((s, x) => s + x.total, 0), acq: by.reduce((s, x) => s + x.acq, 0), by };
}
return { yearOf, yearFresh, yearDays, yearLiv, yearOwn, yearCash, yearInv, yearMarket, yearBook, yearRise, mosaic, yearInterest, dietz, yearStepAt: stepAt };
}
if (typeof module !== 'undefined') module.exports = makeYear; else Object.assign(root.Engine, makeYear(root.Engine));
})(this);
