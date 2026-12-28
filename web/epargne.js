/* Solde : épargne réglementée et livrets. Pur, testé sous Node. Barèmes officiels (Livret A, LEP, CEL, PEL…), taux saisis,
   opérations d'un livret (les siennes, celles des opérations et des virements dirigés vers lui), solde au jour près, intérêts.
   Dépend de E (engine.js : toDay, monthDay, ops). Montants en centimes, jours depuis 1970. Règle : les quinzaines (voir interest). */
(function (root) {
'use strict';
function makeEpargne(E) {
const { toDay, monthDay, ops } = E;
/* Taux officiels (en %) avec leur date d'effet ; le livret jeune vaut au moins le livret A */
/* historique officiel : Livret A et LDDS */
const LA = [['2020-02-01', 0.5], ['2022-02-01', 1], ['2022-08-01', 2], ['2023-02-01', 3], ['2025-02-01', 2.4], ['2025-08-01', 1.7], ['2026-02-01', 1.5], ['2026-08-01', 1.7]];
const SAVING_TYPES = {
  livretA: { label: 'Livret A', cap: 2295000, rates: LA },
  ldds: { label: 'LDDS', cap: 1200000, rates: LA },
  lep: { label: 'LEP', cap: 1000000, rates: [['2020-02-01', 1], ['2022-02-01', 2.2], ['2022-08-01', 4.6], ['2023-02-01', 6.1], ['2023-08-01', 6], ['2024-02-01', 5], ['2024-08-01', 4], ['2025-02-01', 3.5], ['2025-08-01', 2.7], ['2026-02-01', 2.5]] },
  jeune: { label: 'Livret Jeune', cap: 160000, rates: LA, own: true },
  cel: { label: 'CEL', cap: 1530000, rates: [['2022-08-01', 1.25], ['2023-02-01', 2], ['2025-02-01', 1.5], ['2025-08-01', 1.25], ['2026-02-01', 1], ['2026-08-01', 1.25]], tax: 0.3, group: 'log' },
  pel: { label: 'PEL', cap: 6120000, rates: [], tax: 0.3, group: 'log', pel: true, minYear: 54000 },
  livret: { label: 'Livret bancaire', cap: 0, rates: [], own: true, tax: 0.314, group: 'autre' },
  cat: { label: 'Compte à terme', cap: 0, rates: [], own: true, tax: 0.314, group: 'autre', method: 'jour' },
  av: { label: 'Assurance vie (fonds €)', cap: 0, rates: [], own: true, tax: 0.172, group: 'autre', method: 'jour' },
  parts: { label: 'Parts sociales', cap: 0, rates: [], own: true, tax: 0.314, group: 'autre', method: 'parts' },
  autre: { label: 'Autre livret', cap: 0, rates: [], own: true, group: 'autre' }
};
/* PEL : taux fixé à l'ouverture, pour toute la durée du plan */
const PEL_RATES = [['2003-08-01', 2.5], ['2015-02-01', 2], ['2016-02-01', 1.5], ['2016-08-01', 1], ['2023-01-01', 2], ['2024-01-01', 2.25], ['2025-01-01', 1.75], ['2026-01-01', 2]];
function pelRate(open) { let r = 2.5; for (const [d, x] of PEL_RATES) if (toDay(d) <= open) r = x; return r; }
const openOf = acc => acc.open || (acc.start ? acc.start.i : 0);
/* Périodes de taux : barème officiel et changements saisis. Pour un livret réglementé, la date la plus récente l'emporte
   (à date égale, la saisie personnelle). Pour un livret jeune ou autre, seuls les taux saisis comptent s'il y en a. */
function rateList(acc) {
  const ty = SAVING_TYPES[acc.type] || SAVING_TYPES.autre;
  const off = ty.pel ? [{ i: openOf(acc), r: pelRate(openOf(acc)), own: false }] : ty.rates.map(([d, r]) => ({ i: toDay(d), r, own: false }));
  const own = (acc.rates || []).map(x => ({ i: x.i, r: x.r, own: true }));
  const base = (ty.own || ty.pel) && own.length ? own : off.concat(own);
  return base.sort((a, b) => a.i - b.i || (a.own ? 1 : -1));
}
function rateAt(acc, i) { let r = 0; for (const x of rateList(acc)) if (x.i <= i) r = x.r; return r; }

/* Opérations d'un livret : les siennes, plus celles venues des opérations mensuelles et exceptionnelles dirigées vers lui ; pot : la poche servie ou
   payeuse (poches.js), quand il y en a une */
function savingOps(st, acc, to) {
  const own = (acc.ops || []).map(o => Object.assign({ auto: false }, o));
  const start = acc.start ? acc.start.i : 0;
  const tag = (o, p) => { if (p) o.pot = p; return o; };
  const linked = st ? ops(st, start, to, true).filter(e => e.dest === acc.id).map(e => tag({ id: 'l:' + e.id, i: e.i, amount: -e.amount, label: e.label, auto: true }, e.pot)) : [];
  const key = 's:' + acc.id, mv = st ? (st.moves || []).filter(m => m.to === key || m.from === key).map(m => tag({ id: 'mv:' + m.id, i: m.i, amount: m.to === key ? m.amount : -m.amount, label: m.lab || 'Virement', auto: true, move: m.id }, m.to === key ? m.pot : m.potF)) : [];
  return own.concat(linked, mv).sort((a, b) => a.i - b.i);
}
/* Solde du livret au soir du jour i */
function savingAt(acc, i, list) {
  if (!acc.start || i < acc.start.i) return 0;
  let v = acc.start.v; const L = (list || acc.ops || []).filter(o => o.i <= i && o.i >= acc.start.i).sort((a, b) => a.i - b.i || (a.bal != null) - (b.bal != null));
  for (const o of L) v = o.bal != null ? o.bal : v + o.amount; return v; // un relevé fixe le solde du jour
}
/* Objectif à atteindre depuis cur (centimes) avec les mouvements à venir M = [{ i, amount }], hors intérêts : le jour exact, et les versements
   comptés jusque-là (part = largeur de chacun dans ce qui reste, retraits compris). null si ces mouvements n'y mènent pas. */
function reachBy(cur, goal, M) {
  const L = M.filter(o => o.amount).sort((a, b) => a.i - b.i), left = goal - cur, S = []; let v = cur;
  if (left <= 0) return null;
  for (const o of L) { v += o.amount; if (o.amount > 0) S.push({ i: o.i, a: o.amount, w: v > goal ? o.amount - (v - goal) : o.amount });
    if (v >= goal) { const sum = S.reduce((t, x) => t + x.w, 0); return { i: o.i, steps: S.map(x => ({ i: x.i, a: x.a, part: x.w / sum })) }; } }
  return null;
}
/* Règle des quinzaines : chaque quinzaine rapporte 1/24 du taux annuel sur le plus petit solde de la quinzaine
   (un versement compte à la quinzaine suivante, un retrait dès le début de la sienne). Versement le 31 décembre. */
function interest(acc, year, today, list) {
  const rows = []; let total = 0, acquired = 0; const daily = (SAVING_TYPES[acc.type] || {}).method === 'jour', monthly = (SAVING_TYPES[acc.type] || {}).method === 'parts';
  for (let m = 0; m < 12; m++) for (const half of [0, 1]) {
    const s = monthDay(year, m, half ? 16 : 1), e = half ? monthDay(year, m, 31) : monthDay(year, m, 15);
    let min = Infinity; for (let i = Math.max(s - 1, acc.start ? acc.start.i : s); i <= e; i++) min = Math.min(min, savingAt(acc, i, list));
    if (min === Infinity) min = 0; // quinzaine avant l'ouverture du livret
    let rate = rateAt(acc, s), q = Math.max(0, min) * rate / 100 / 24;
    if (monthly) { min = Infinity; const ms = monthDay(year, m, 1), me = monthDay(year, m + 1, 1) - 1; for (let i = ms; i <= me; i++) min = Math.min(min, acc.start && i < acc.start.i ? 0 : savingAt(acc, i, list)); rate = rateAt(acc, ms); q = Math.max(0, min) * rate / 100 / 24; }
    if (daily) { q = 0; let n = 0, sum = 0; for (let i = Math.max(s, acc.start ? acc.start.i : s); i <= e; i++) { const b = Math.max(0, savingAt(acc, i, list)); q += b * rateAt(acc, i) / 100 / 365; sum += b; n++; } min = n ? sum / n : 0; }
    total += q; if (e < today) acquired += q;
    rows.push({ s, e, bal: Math.max(0, min), rate, int: q, cum: total, past: e < today });
  }
  return { total: Math.round(total), acquired: Math.round(acquired), rows };
}
/* Quinzaines, côté calendrier (même règle que interest) : un versement fait le jour i rapporte à partir du 16 (versé du 1er au 15)
   ou du 1er du mois suivant (versé du 16 à la fin du mois) ; le dernier jour pour en profiter est donc la veille de qStart.
   Un retrait pèse sur toute sa quinzaine : le faire le 1er ou le 16 ne coûte rien de plus (qOut : ce jour-là, ou le prochain). */
const qStart = i => { const p = E.parts(i); return p.d <= 15 ? monthDay(p.y, p.m, 16) : monthDay(p.y, p.m + 1, 1); };
const qOut = i => { const d = E.parts(i).d; return d === 1 || d === 16 ? i : qStart(i); };
/* L'argent réveillé : les virements préparés par Solde du compte vers un livret (move.wake), leur total et, à peu près, ce qu'ils ont
   rapporté depuis leur quinzaine de départ jusqu'au jour t, au taux noté au moment du virement (move.wr, en %). Centimes. */
function wakeGain(st, t) {
  const M = (st.moves || []).filter(m => m.wake && !m.prog && m.i <= t);
  return { n: M.length, amount: M.reduce((s, m) => s + m.amount, 0), gain: Math.round(M.reduce((s, m) => s + m.amount * (m.wr || 0) / 100 * Math.max(0, t - qStart(m.i)) / 365, 0)), since: M.length ? Math.min(...M.map(m => m.i)) : null };
}
/* ---------- Un virement entre dans l'état, ou en sort (modifient st) ----------
   m = { id, from, to, amount, i } ; o : { t : aujourd'hui, now : l'instant (ms), last : celui de la dernière saisie, seen : elle le compte déjà, at : son
   heure, s'il était déjà dans les soldes avant d'être modifié }. À venir, il est programmé : le moteur le compte à sa date. Daté d'avant la dernière
   saisie, ou déjà compté par elle, il est dans les soldes. Sinon les comptes courants changent tout de suite (applied). */
const moveShift = (st, m, sg) => (st.banks || []).forEach(b => { if (m.from === 'cc:' + b.id) b.balance -= sg * m.amount; if (m.to === 'cc:' + b.id) b.balance += sg * m.amount; });
function moveIn(st, m, o) {
  m.t = o.now;
  if (o.at != null && m.i <= o.t) m.t = o.at;
  else if (m.i > o.t) m.prog = true;
  else if (m.i >= st.anchor && !o.seen) { moveShift(st, m, 1); m.applied = true; }
  else m.t = m.i >= st.anchor ? o.last - 1 : new Date(E.iso(m.i) + 'T12:00:00').getTime();
  st.moves = (st.moves || []).concat(m); return m;
}
/* appliqué depuis la dernière saisie (last), il est rendu aux comptes ; déjà dans les soldes, il en sort sans les changer. Rend son heure dans ce cas, sinon null */
function moveOut(st, id, last) {
  const m = (st.moves || []).find(x => x.id === id); if (!m) return null; st.moves = st.moves.filter(x => x !== m);
  if (m.applied && !m.hist && !(last > m.t)) { moveShift(st, m, -1); return null; } return m.prog ? null : m.t;
}
/* Ancien format (soldes saisis) : solde de départ et opérations par différence */
function migrateSaving(acc) {
  if (acc.start || !acc.history) return acc;
  const h = acc.history.slice().sort((a, b) => a.i - b.i);
  acc.start = h.length ? { i: h[0].i, v: h[0].v } : { i: 0, v: 0 };
  acc.ops = h.slice(1).map((x, k) => ({ id: 'm' + k, i: x.i, amount: x.v - h[k].v, label: 'Mise à jour du solde' })).filter(o => o.amount);
  delete acc.history; return acc;
}
/* Mettre de côté (accueil) : ce qui peut partir sur un livret aujourd'hui sans que le compte descende sous un plancher, d'ici la veille
   de la paie suivante. Un virement est définitif : il abaisse chaque jour de la courbe, ce cycle et le suivant.
   Pire cas plausible du jour i (d = i − jour de la saisie) : solde prévu + dérive × d (seulement si elle coûte) − z × écart type × √d (hCone).
   Profils : prudent (z 1,28, 9 fois sur 10 ; plancher = matelas), equi (z 0,67, 3 fois sur 4 ; demi-matelas), ambi (z 0, dérive seule ; plancher 0).
   Confiance faible (sp null : moins de 6 saisies comparables) : marge forfaitaire, 50 % du quotidien de référence par jour plus l'excès du rythme
   réel, et le montant divisé par deux. Rien si la saisie a plus de 3 jours ou s'il y a moins de 3 saisies sur 90 jours. Toujours : la courbe
   prévue reste ≥ 0 après virement (hard). Montants ronds de 50 €, 50 € au moins, place du
   livret comprise.
   o = { sp: {mu, sd} | null, mat, prof, pace (centimes par jour) | null, room (centimes) | null, n : saisies sur 90 jours }.
   Rend { why } si rien, sinon { amt, raw, hard, floor, conf, prof, lowI, from, to, pts: [{ i, v, w }] } (w : pire cas du jour). Centimes. */
const ASIDE = { prudent: { z: 1.2816, f: 1 }, equi: { z: 0.6745, f: 0.5 }, ambi: { z: 0, f: 0 } };
function aside(st, t, o) {
  o = o || {}; const pr = ASIDE[o.prof] ? o.prof : 'equi', P = ASIDE[pr], s = E.summary(st, t), a = st.anchor;
  if (s.age > 3) return { why: 'stale', prof: pr };
  if ((o.n || 0) < 3) return { why: 'few', prof: pr };
  const first = s.today === a ? s.today + 1 : s.today, from = first - 1, to = s.next.i - 1, sp = o.sp, conf = sp ? 'ok' : 'low';
  const floor = Math.round((o.mat || 0) * P.f / 1000) * 1000, pts = [];
  for (let i = from; i <= to; i++) {
    const v = s.P.v[i], d = Math.max(0, i - a); if (s.P.v[i] == null) continue;
    let w;
    if (sp) w = v + Math.min(0, sp.mu) * d - P.z * sp.sd * Math.sqrt(d);
    else { let k = 0; for (let j = a + 1; j <= i; j++) { const dl = E.dailyAvg(st, j); k += (0.5 * Math.max(dl, o.pace || 0) * (pr === 'ambi' ? 0 : 1) + Math.max(0, (o.pace || 0) - dl)) * E.wdShare(st, j); } w = v - k; }
    pts.push({ i, v, w: Math.round(w) });
  }
  if (!pts.length) return { why: 'none', prof: pr };
  const lw = pts.reduce((m, p) => p.w < m.w ? p : m), hard = Math.min(...pts.map(p => p.v));
  let raw = Math.max(0, Math.min(lw.w - floor, hard)); if (conf === 'low') raw = Math.round(raw / 2);
  let amt = Math.floor(raw / 5000) * 5000; if (o.room != null && o.room !== Infinity) amt = Math.min(amt, Math.floor(o.room / 5000) * 5000);
  if (amt < 5000) amt = 0;
  return { amt, raw, hard, floor, conf, prof: pr, lowI: lw.i, from, to, pts, pay: s.pay.i };
}
/* ---------- Intérêts versés ----------
   Une opération d'intérêts porte sa période : int [du, au] (l'année, le trimestre, le mois, ou la durée d'un compte à terme). Elle entre dans
   le solde, jamais dans les versements. Un libellé qui commence par « Intérêts » (saisi avant, importé, ou lu à la banque) vaut intérêts aussi.
   Fréquence du livret : acc.ip = 'y' | 'q' | 'm' | 'e' (à l'échéance, compte à terme) | 'n' (versés sur un autre compte). Réglementés et
   assurance vie : une fois par an, au 31 décembre. Parts sociales : l'année d'avant, au mois de l'assemblée (parts.pay), si réinvesties. */
const INT_RE = /^int[ée]r[êe]ts?\b/i, isInt = o => !!(o && (o.int || ((o.bal != null || o.amount > 0) && INT_RE.test(String(o.label || '').trim()))));
const INT_FREE = { livret: 1, autre: 1, cat: 1 };
const intFreq = acc => acc.type === 'parts' ? (acc.parts && acc.parts.reinvest ? 'y' : 'n') : INT_FREE[acc.type] ? acc.ip || (acc.type === 'cat' && acc.end ? 'e' : 'y') : 'y';
/* la période de la fréquence k qui contient le jour i, et sa voisine d'avant */
function intPer(k, i, acc) {
  const p = E.parts(i); if (k === 'e') return [acc.start ? acc.start.i : i, acc.end || i];
  if (k === 'm') return [monthDay(p.y, p.m, 1), monthDay(p.y, p.m + 1, 1) - 1];
  if (k === 'q') { const m = p.m - p.m % 3; return [monthDay(p.y, m, 1), monthDay(p.y, m + 3, 1) - 1]; }
  return [monthDay(p.y, 0, 1), monthDay(p.y, 11, 31)];
}
/* période d'une opération d'intérêts : la sienne, sinon celle qui finit au plus près avant elle (versée à la fin, ou dans les 45 jours) */
function intOf(acc, o) { if (o.int) return o.int; const k = intFreq(acc), P = intPer(k === 'n' ? 'y' : k, o.i, acc); return P[1] - o.i <= 3 || k === 'e' ? P : intPer(k === 'n' ? 'y' : k, P[0] - 1, acc); }
/* prélèvement forfaitaire : 31,4 % depuis le 1er janvier 2026, 30 % avant (l'épargne logement et l'assurance vie n'ont pas bougé) */
const taxAt = (ty, i) => ty.tax === 0.314 && i < 20454 ? 0.3 : ty.tax || 0;
/* intérêts calculés sur une période (règle des quinzaines), bruts et nets d'impôt ; sans ceux déjà comptés pour elle. Centimes. */
function intCalc(acc, per, list) {
  const L = (list || []).filter(o => !(isInt(o) && o.bal == null && o.i >= per[1] - 3 && intOf(acc, o)[1] === per[1])), ty = SAVING_TYPES[acc.type] || {}; let g = 0;
  if (ty.method === 'jour') for (let i = Math.max(per[0], acc.start ? acc.start.i : per[0]); i <= per[1]; i++) g += Math.max(0, savingAt(acc, i, L)) * rateAt(acc, i) / 100 / 365;
  else for (let y = E.parts(per[0]).y; y <= E.parts(per[1]).y; y++) interest(acc, y, per[1] + 1, L).rows.forEach(q => { if (q.s >= per[0] && q.e <= per[1]) g += q.int; });
  return { gross: Math.round(g), net: Math.round(g * (1 - taxAt(ty, per[1]))) };
}
/* périodes finies dont les intérêts manquent dans le solde, la plus récente d'abord (max au plus). Rien si un relevé postérieur à la période
   fixe déjà le solde, si le livret s'ouvre après, ou si on l'a écartée (acc.intNo : dernier jour des périodes). Rend [{ per, i : jour du versement, gross, net }]. */
function intDue(st, acc, t, max) {
  const k = intFreq(acc), out = []; if (k === 'n' || !acc.start) return out;
  const list = savingOps(st, acc, t), seen = list.filter(isInt).map(o => intOf(acc, o)), bal = Math.max(-1, ...list.filter(o => o.bal != null && !isInt(o)).map(o => o.i));
  let P = intPer(k, t, acc); if (k !== 'e' || P[1] >= t) P = k === 'e' ? null : intPer(k, P[0] - 1, acc);
  for (let n = 0; P && n < 40 && out.length < (max || 3); n++) {
    if (P[1] <= acc.start.i || bal > P[1]) break;
    if ((acc.intNo || []).includes(P[1])) { P = k === 'e' ? null : intPer(k, P[0] - 1, acc); continue; }
    const pay = acc.type === 'parts' ? monthDay(E.parts(P[1]).y + 1, acc.parts.pay || 0, 1) : P[1];
    if (pay <= t && !seen.some(q => q[0] <= P[1] && q[1] >= P[0])) { const c = intCalc(acc, P, list); if (c.net >= 1) out.push({ per: P, i: pay, gross: c.gross, net: c.net }); }
    P = k === 'e' ? null : intPer(k, P[0] - 1, acc);
  }
  return out;
}
/* intérêts entrés dans le solde du jour from au jour to (date du versement), centimes */
const intIn = (acc, from, to, list) => (list || []).filter(o => isInt(o) && o.i >= from && o.i <= to).reduce((s, o) => s + (o.bal != null ? Math.max(0, o.bal - savingAt(acc, o.i - 1, list)) : o.amount), 0);
/* intérêts comptés dans le solde sur [from, to], selon leur période : { a : centimes, n, full : toute la période est couverte } */
function intPaid(acc, from, to, list) {
  const L = (list || []).filter(isInt).map(o => ({ o, p: intOf(acc, o) })).filter(x => x.p[0] >= from && x.p[1] <= to);
  const a = L.reduce((s, x) => s + (x.o.bal != null ? Math.max(0, x.o.bal - savingAt(acc, x.o.i - 1, list)) : x.o.amount), 0), f = Math.max(from, acc.start ? acc.start.i : from);
  return { a, n: L.length, full: L.length > 0 && [...L].sort((x, y) => x.p[0] - y.p[0]).reduce((c, x) => x.p[0] <= c + 31 ? Math.max(c, x.p[1]) : c, f) >= to };
}
/* Mouvements d'un livret sur une période [from, to] (liste de savingOps) : versements, retraits, et leur nombre.
   Un relevé (o.bal) fixe un solde, ce n'est pas un mouvement ; il est écarté, comme les intérêts versés (int : leur total). */
function savFlows(list, from, to) {
  let inn = 0, out = 0, n = 0, int = 0; (list || []).forEach(o => { if (o.bal != null || o.i < from || o.i > to || !o.amount) return; if (isInt(o)) { int += o.amount; return; } n++; if (o.amount > 0) inn += o.amount; else out -= o.amount; });
  return { in: inn, out, net: inn - out, n, int };
}
/* verdict d'un montant choisi : dans la marge du profil, juste (au-dessus de zéro, pas de la marge), ou trop (la courbe passe sous zéro) */
const asideVerdict = (A, x) => x <= A.raw ? 'ok' : x <= A.hard ? 'juste' : 'trop';
return { SAVING_TYPES, pelRate, rateList, rateAt, savingOps, savingAt, reachBy, interest, qStart, qOut, wakeGain, moveIn, moveOut, migrateSaving, aside, asideVerdict, ASIDE, savFlows, isInt, intFreq, INT_FREE, intPer, intOf, intCalc, intDue, intPaid, intIn, taxAt };
}
if (typeof module !== 'undefined') module.exports = makeEpargne; else Object.assign(root.Engine, makeEpargne(root.Engine));
})(this);
