/* Solde : biens et dettes. Pur, testé sous Node (test/biens.js).
   Un bien (st.goods) : { id, kind: 'home' | 'car' | 'other', name, i (jour d'achat), v (prix payé), fee (frais d'achat), part (votre part, en %),
     ty: 'apt' | 'house', zone (clé de ZONES), loss (% perdu par an, véhicule), est: [{ i, v }] (vos estimations), rules: [échéances de Chaque mois] }.
   Une dette (st.loans) : { id, kind: 'immo' | 'conso' | 'etud' | 'proche' | 'autre', name, good (id du bien payé, ou ''), part (%), rule (son échéance
     dans Chaque mois), ins (assurance par mois), et
     lines: [{ a (emprunté), r (taux annuel en %), n (mensualités), i (jour de la première), df (mois de différé avant elle), dt: 'int' (intérêts payés
     pendant le différé) | 'tot' (rien à payer, les intérêts s'ajoutent) }], ev: [{ i, a, how: 'time' | 'pay' | 'set', m, k }] (remboursements en avance
     et changements de mensualité) — un prêt à mensualités ;
     ou a (emprunté), i (jour de l'enregistrement), back: [{ i, a }] — une dette libre, qui baisse quand on rembourse }.
   Règles : un prêt se calcule seul, jour après jour ; une échéance liée est celle de Chaque mois, jamais une seconde (le reste à vivre ne bouge pas) ;
   la valeur d'un logement est ce qu'il a coûté, suivie par l'indice officiel de sa zone, sinon votre dernière estimation, suivie de la même façon.
   Dépend de E (engine.js : parts, monthDay, ops, segs, ruleActive, ruleLive, amtAt, shapeNext). Montants en centimes, jours depuis 1970. */
(function (root) {
'use strict';
function makeBiens(E) {
/* Indices Notaires-Insee des prix des logements anciens, trimestriels, corrigés des variations saisonnières, base 100 en 2015 : numéros de série de
   la BDM de l'Insee, [appartements, maisons], relevés le 23 déc. 2026. Sans série propre (maisons à Paris, à Lyon, à Marseille, appartements à Lille),
   celle de la région, et near le dit. « Ailleurs » : toute la France hors Île-de-France. */
const ZONES = {
  ara: ['Auvergne-Rhône-Alpes', '010567129', '010567133'], hdf: ['Hauts-de-France', '010567123', '010567127'], paca: ['Provence-Alpes-Côte d\'Azur', '010567111', '010567115'],
  lyon: ['Agglomération de Lyon', '010567011', '010567133'], mars: ['Agglomération de Marseille', '010567007', '010567115'], lille: ['Agglomération de Lille', '010567123', '010567009'],
  d75: ['Paris', '010567013', '010567091'], d77: ['Seine-et-Marne', '010567015', '010567019'], d78: ['Yvelines', '010567021', '010567025'], d91: ['Essonne', '010567027', '010567031'],
  d92: ['Hauts-de-Seine', '010567033', '010567037'], d93: ['Seine-Saint-Denis', '010567039', '010567043'], d94: ['Val-de-Marne', '010567045', '010567049'], d95: ['Val-d\'Oise', '010567051', '010567055'],
  prov: ['Ailleurs en France', '010567063', '010567075']
};
const NEAR = { 'lyon:house': 'ara', 'mars:house': 'paca', 'lille:apt': 'hdf', 'd75:house': 'idf' };
const zoneName = z => (ZONES[z] || ZONES.prov)[0];
const zoneSer = g => (ZONES[g.zone] || ZONES.prov)[g.ty === 'house' ? 2 : 1];
/* la zone dont l'indice est vraiment suivi, quand ce n'est pas exactement celle choisie */
const zoneNear = g => { const k = NEAR[g.zone + ':' + (g.ty === 'house' ? 'house' : 'apt')]; return k ? k === 'idf' ? 'Île-de-France' : ZONES[k][0] : g.zone === 'prov' || !ZONES[g.zone] ? 'France hors Île-de-France' : ''; };
/* trimestre d'un jour, en un entier : 2026-T3 → 2026 × 4 + 2 */
const qOf = i => { const p = E.parts(i); return p.y * 4 + Math.floor(p.m / 3); };
const qDay = q => E.monthDay(Math.floor(q / 4), (q % 4) * 3, 1);
/* réponse de la BDM (XML) → { f : premier trimestre, v : [valeurs] }, sans trou ; null si elle est vide ou incomplète */
function ixParse(x) {
  const M = {}, re = /TIME_PERIOD="(\d{4})-Q([1-4])"\s+OBS_VALUE="([\d.]+)"/g; let m; while ((m = re.exec(String(x)))) { const v = Number(m[3]); if (v > 0) M[m[1] * 4 + (m[2] - 1)] = v; }
  const K = Object.keys(M).map(Number).sort((a, b) => a - b); if (!K.length) return null; const v = []; for (let q = K[0]; q <= K[K.length - 1]; q++) { if (M[q] == null) return null; v.push(M[q]); }
  return { f: K[0], v };
}
/* l'indice d'un jour : son trimestre, ou le plus proche connu (dernier publié, ou premier de la série) */
const ixAt = (X, i) => X && X.v && X.v.length ? X.v[Math.max(0, Math.min(X.v.length - 1, qOf(i) - X.f))] : null;
const near100 = v => Math.round(v / 10000) * 10000;
const partOf = x => x.part > 0 && x.part < 100 ? x.part / 100 : 1;
/* la valeur entière d'un bien le jour t : le prix payé ou la dernière estimation d'avant t, suivi par l'indice X (logement) ou la perte par an (véhicule).
   Rend { v, base: { i, v, own }, k (rapport depuis la base), fresh (vraie si rien n'est encore appliqué) } */
function goodVal(g, t, X) {
  const own = (g.est || []).filter(e => e.i <= t).sort((a, b) => b.i - a.i)[0], b = own ? { i: own.i, v: own.v, own: true } : { i: g.i, v: g.v, own: false };
  let k = 1; if (g.kind === 'home') { const a = ixAt(X, b.i), z = ixAt(X, t); if (a && z) k = z / a; } else if (g.kind === 'car') k = Math.pow(1 - (g.loss != null ? g.loss : 15) / 100, Math.max(0, t - b.i) / 365.25);
  return { v: k === 1 ? b.v : near100(b.v * k), base: b, k };
}
/* ---------- prêts à mensualités ---------- */
/* mensualité constante hors assurance : a emprunté, r taux annuel en %, n mensualités */
const loanPay = (a, r, n) => { const i = r / 1200; return !(n > 0) ? 0 : i ? Math.round(a * i / (1 - Math.pow(1 + i, -n))) : Math.round(a / n); };
const addM = (i, k) => { const p = E.parts(i); return E.monthDay(p.y, p.m + k, p.d); };
/* Le tableau d'une ligne de prêt, au centime : { i, int, cap, left, pay, df (différé), x (remboursement en avance) }. La mensualité ne change qu'à un
   événement : 'time' garde la mensualité (le prêt finit plus tôt), 'pay' garde la date de fin (la mensualité baisse), 'set' prend la mensualité donnée. */
function lineRows(L, ev) {
  const r = L.r / 1200, R = [], X = (ev || []).slice().sort((a, b) => a.i - b.i), df = L.df || 0; let c = L.a, j = 0, end = L.n - 1, m = 0;
  const events = (to, k) => { while (j < X.length && X[j].i < to && c > 0) { const x = X[j++], cap = Math.min(c, Math.max(0, x.a || 0)); c -= cap; if (cap) R.push({ i: x.i, int: 0, cap, left: c, pay: 0, x: true });
    if (k != null && x.how === 'pay') m = loanPay(c, L.r, end == null ? Math.max(1, Math.ceil(c / Math.max(1, m))) : Math.max(1, end - k + 1)); else if (x.how === 'set' && x.m > 0) { m = x.m; end = null; } } };
  for (let k = 0; k < df && c > 0; k++) { const i = addM(L.i, k - df); events(i, null); const it = Math.round(c * r); if (L.dt === 'tot') { c += it; R.push({ i, int: it, cap: -it, left: c, pay: 0, df: true }); } else R.push({ i, int: it, cap: 0, left: c, pay: it, df: true }); }
  m = m || loanPay(c, L.r, L.n);
  for (let k = 0; c > 0 && k < 720; k++) { const i = addM(L.i, k); events(i, k); if (!(c > 0)) break;
    const it = Math.round(c * r), cap = end != null && k >= end ? c : Math.min(c, m - it); if (!(cap > 0)) return null; /* la mensualité ne couvre pas les intérêts */
    c -= cap; R.push({ i, int: it, cap, left: c, pay: it + cap }); }
  return R;
}
const evOf = (L, k) => (L.ev || []).filter(x => (x.k || 0) === k);
/* Le prêt entier, mois par mois : ses lignes réunies, l'assurance jusqu'à la dernière mensualité. null si une ligne ne se rembourse jamais. */
function loanRows(L) {
  const T = (L.lines || []).map((l, k) => lineRows(l, evOf(L, k))); if (!T.length || T.some(x => !x)) return null;
  const by = {}, lefts = L.lines.map(l => l.a), D = [...new Set(T.flatMap(R => R.map(r => r.i)))].sort((a, b) => a - b);
  T.forEach((R, k) => R.forEach(r => (by[r.i] = by[r.i] || []).push(Object.assign({ k }, r))));
  return D.map(i => { const o = { i, int: 0, cap: 0, ins: 0, pay: 0, left: 0, x: true, df: true }; by[i].forEach(r => { lefts[r.k] = r.left; o.int += r.int; o.cap += r.cap; o.pay += r.pay; if (!r.x) { o.x = false; if (!r.df) o.df = false; } }); if (o.x) o.df = false; else { o.ins = L.ins || 0; o.pay += o.ins; } o.left = lefts.reduce((s, v) => s + v, 0); return o; });
}
/* le total emprunté d'une dette */
const loanAmt = L => L.lines ? L.lines.reduce((s, l) => s + l.a, 0) : L.a || 0;
/* Où en est une dette le jour t, à votre part : { due, amt, done, start, end, pay (prochaine mensualité, assurance comprise), next, last (dernière payée),
   n, paid (mensualités), P : payé { cap, int, ins }, F : reste à payer { cap, int, ins }, rows }. Dette libre : due, amt, back (rendu), sans mensualité. */
function loanAt(st, L, t) {
  const p = partOf(L), sh = v => p === 1 ? v : Math.round(v * p), amt = sh(loanAmt(L));
  if (!L.lines) {
    const B = freeBack(st, L, t), back = Math.min(amt, B.reduce((s, x) => s + x.a, 0));
    return { free: true, amt, due: amt - back, back, B, done: back >= amt, start: L.i, end: back >= amt && B.length ? B[B.length - 1].i : null };
  }
  const R = loanRows(L); if (!R) return { bad: true, amt, due: amt, done: false, rows: [], P: {}, F: {}, n: 0, paid: 0 };
  const past = R.filter(r => r.i <= t), fut = R.filter(r => r.i > t), M = R.filter(r => !r.x), add = (A, k) => sh(A.reduce((s, r) => s + r[k], 0)), last = past.length ? past[past.length - 1] : null, nx = fut.find(r => !r.x) || null, lp = past.filter(r => !r.x).pop() || null;
  const one = r => r && { i: r.i, pay: sh(r.pay), int: sh(r.int), cap: sh(r.cap), ins: sh(r.ins), left: sh(r.left), df: r.df };
  return { amt, due: last ? sh(last.left) : amt, done: !!last && last.left <= 0, start: R[0].i, end: M[M.length - 1].i, next: one(nx), last: one(lp), n: M.length, paid: M.filter(r => r.i <= t).length,
    P: { cap: add(past, 'cap'), int: add(past, 'int'), ins: add(past, 'ins') }, F: { cap: add(fut, 'cap'), int: add(fut, 'int'), ins: add(fut, 'ins') }, grow: sh(M.filter(r => r.cap < 0).reduce((s, r) => s - r.cap, 0)), rows: R, sh };
}
/* dette libre : ce qui a été rendu, saisi ou compté par l'échéance liée depuis l'enregistrement */
function freeBack(st, L, t) {
  const out = (L.back || []).filter(x => x.i <= t).map(x => Object.assign({ i: x.i, a: x.a, id: x.id }, x.s ? { s: true } : {}));
  if (L.rule && (st.monthly || []).some(r => r.id === L.rule)) E.ops(st, L.i, t, true).filter(o => o.rule === L.rule && o.amount < 0).forEach(o => out.push({ i: o.i, a: -o.amount, auto: true }));
  return out.sort((a, b) => a.i - b.i);
}
/* ---------- l'échéance de Chaque mois ---------- */
const ruleOf = (st, id) => id && (st.monthly || []).find(r => r.id === id) || null;
/* les échéances déjà prises par une dette ou une voiture en location (calc/voiture.js), sauf celle de but */
const taken = (st, but) => new Set((st.loans || []).concat((st.car || {}).L || []).filter(l => l.id !== but).map(l => l.rule).filter(Boolean));
/* Les échéances qui peuvent être celle d'un prêt : sortantes, en cours, sans destination d'épargne, pas déjà prises par une autre dette. La plus proche du
   montant d'abord, à égalité celle du même jour ; exact au centime, near à 3 % ou 5 € près. pay en centimes, day du mois. */
function ruleFor(st, pay, day, t, but) {
  const used = taken(st, but);
  return (st.monthly || []).filter(r => E.ruleLive(r, t) && !r.dest && r.amount < 0 && (r.every || 1) === 1 && !used.has(r.id)).map(r => { const a = -E.amtAt(r, t), d = Math.abs(a - pay); return { id: r.id, label: r.label, day: r.day, a, exact: d === 0, near: d <= Math.max(500, pay * .03), d }; }).sort((x, y) => x.d - y.d || Math.abs(x.day - day) - Math.abs(y.day - day));
}
/* ce qu'une échéance coûte par mois (une taxe annuelle ramenée au mois), en positif */
const ruleMonth = (r, t) => Math.round(-E.amtAt(r, t) / (r.every || 1));
const RUN = /\b(copro\w*|syndic|fonciere?s?|habitation|ordures|chauffage|eau|electricite|gaz|edf|engie|assurances?|entretien|parking|garage|essence|carburant|peage|autoroute|leasing|loyer|location)\b/i;
const flat = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/* les échéances qu'on peut rattacher à un bien, les plus probables d'abord : celles des dettes sont déjà comptées avec elles */
function goodRules(st, g) {
  const used = taken(st), other = new Set((st.goods || []).filter(x => x.id !== g.id).flatMap(x => x.rules || []));
  return (st.monthly || []).filter(r => E.ruleActive(r) && !r.dest && r.amount < 0 && !used.has(r.id) && !other.has(r.id)).map(r => ({ id: r.id, label: r.label, on: (g.rules || []).includes(r.id), guess: RUN.test(flat(r.label)) })).sort((a, b) => b.on - a.on || b.guess - a.guess || a.label.localeCompare(b.label));
}
/* ---------- ensemble ---------- */
/* Tout, le jour t. ix : id de série → { f, v }. goods : [{ g, val (entière), v (votre part), due, net, L: [{ l, x }] }], loans : les dettes sans bien ;
   have, owe, net : le total. Un bien retiré laisse sa dette seule. */
function goodsAt(st, t, ix) {
  const LX = (st.loans || []).map(l => ({ l, x: loanAt(st, l, t) })), ids = new Set((st.goods || []).map(g => g.id));
  const G = (st.goods || []).map(g => { const val = goodVal(g, t, g.kind === 'home' ? (ix || {})[zoneSer(g)] : null), v = Math.round(val.v * partOf(g)), L = LX.filter(x => x.l.good === g.id), due = L.reduce((s, x) => s + x.x.due, 0); return { g, val, v, L, due, net: v - due }; });
  const loans = LX.filter(x => !ids.has(x.l.good)), have = G.reduce((s, x) => s + x.v, 0), owe = LX.reduce((s, x) => s + x.x.due, 0);
  return { goods: G, loans, all: LX, have, owe, net: have - owe };
}
/* La valeur et la dette d'un bien, de l'achat à la fin du prêt (au moins jusqu'à t) : val [[i, v]…] jusqu'à t, un point par trimestre et par estimation ;
   on : la suite (dernière valeur gardée pour un logement, la perte continue pour un véhicule) ; due [[i, v]…], une marche par mensualité (un prêt pris plus de 100 jours après l'achat, des travaux, part de zéro). */
function goodCurve(st, g, t, X) {
  const p = partOf(g), V = d => Math.round(goodVal(g, d, X).v * p), L = (st.loans || []).filter(l => l.good === g.id).map(l => ({ l, x: loanAt(st, l, t) })).filter(y => !y.x.bad);
  const end = Math.max(t, ...L.filter(y => y.x.end).map(y => y.x.end)), i0 = Math.min(g.i, t), D = new Set([i0, t]); for (let q = qOf(i0) + 1; qDay(q) < t; q++) D.add(qDay(q)); (g.est || []).forEach(e => { if (e.i > i0 && e.i <= t) { D.add(e.i); D.add(e.i - 1); } });
  const val = [...D].sort((a, b) => a - b).map(d => [d, V(d)]), on = [[t, V(t)]]; if (end > t) { if (g.kind === 'car') for (let k = 1; k <= 12; k++) { const d = Math.round(t + (end - t) * k / 12); on.push([d, V(d)]); } else on.push([end, V(t)]); }
  const at = (y, d) => { if (y.x.free) return d < y.l.i ? 0 : loanAt(st, y.l, d).due; let v = y.x.start - 100 > i0 && d < addM(y.x.start, -1) ? 0 : y.x.amt; for (const r of y.x.rows) { if (r.i > d) break; v = y.x.sh(r.left); } return v; };
  const DD = [...new Set([i0, t, end].concat(L.flatMap(y => y.x.free ? y.x.B.map(b => b.i) : y.x.rows.map(r => r.i))))].filter(d => d >= i0 && d <= end).sort((a, b) => a - b);
  return { i0, end, val, on, due: L.length ? DD.map(d => [d, L.reduce((s, y) => s + at(y, d), 0)]) : [] };
}
/* année par année : ce qui a été remboursé et ce qu'a coûté le prêt (intérêts et assurance) */
function loanYears(x) { const Y = {}; (x.rows || []).forEach(r => { const y = E.parts(r.i).y, o = Y[y] = Y[y] || { y, cap: 0, cost: 0 }; o.cap += x.sh(Math.max(0, r.cap)); o.cost += x.sh((r.df && r.cap < 0 ? 0 : r.int) + r.ins); }); return Object.values(Y).sort((a, b) => a.y - b.y); }
/* Prêt immobilier remboursé en avance de a le jour i : le plus que la banque peut demander (code de la consommation, R313-25) : six mois d'intérêts
   sur la somme rendue, sans dépasser 3 % de ce qui restait dû. À votre part. */
function loanFee(st, L, a, i, k) { const x = loanAt(st, L, i), r = ((L.lines || [])[k || 0] || {}).r || 0; return L.kind === 'immo' && a > 0 ? Math.min(Math.round(x.sh(a) * r / 200), Math.round(x.due * .03)) : 0; }
return { ZONES, zoneName, zoneSer, zoneNear, ixParse, ixAt, goodVal, loanPay, lineRows, loanRows, loanAmt, loanAt, ruleOf, ruleFor, ruleMonth, goodRules, goodsAt, goodCurve, loanYears, loanFee, addMonths: addM };
}
if (typeof module !== 'undefined') module.exports = makeBiens; else Object.assign(root.Engine, makeBiens(root.Engine));
})(this);
