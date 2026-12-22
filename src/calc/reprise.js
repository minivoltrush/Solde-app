/* Solde : reprendre le passé d'après ce qu'une IA a lu (captures, relevés, texte). Pur, testé sous Node (test/reprise.js) ; complète E.
   L'IA recopie, l'app calcule : elle recoupe les soldes lus avec les opérations lues, n'enregistre qu'un jour vérifié, et dit ce qui
   ne colle pas. Trois sortes : comptes courants (3 mois au plus), livrets (3 ans au plus), Bourse (ordres ou composition).
   Montants en centimes, jours entiers, comme partout ; ce que rend l'IA est en euros et en dates AAAA-MM-JJ.
   Sert à : ui/ia/reprise.js. */
(function (root) {
function makeReprise(E) {
const REP_MAX = { cpt: 92, liv: 1096 };
/* ---------- le coût, annoncé avant l'envoi ---------- */
/* Claude Sonnet : 2 $ le million de jetons lus, 10 $ le million écrits (tarif public) ; compté 1 € pour 1 $, donc un peu au-dessus */
const REP_IN = 2, REP_OUT = 10;
const repCost = (tin, tout) => (tin * REP_IN + tout * REP_OUT) / 1e6;
/* une image : découpée en tranches si elle est très haute (capture défilante), réduite pour tenir dans maxW × maxH ; jetons : un carré de 28 px */
function repSlices(w, h, maxW, maxH) {
  const k = Math.min(1, (maxW || 1100) / w), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k)), hi = maxH || 2000, n = Math.max(1, Math.ceil(H / hi)), out = [];
  for (let j = 0; j < n; j++) { const y0 = Math.max(0, Math.round(H * j / n) - (j ? 60 : 0)), y1 = Math.round(H * (j + 1) / n); out.push({ sy: y0 / k, sh: (y1 - y0) / k, w: W, h: y1 - y0, tok: Math.ceil(W / 28) * Math.ceil((y1 - y0) / 28) }); }
  return out;
}
/* ---------- ce que l'IA a lu, remis au propre ---------- */
const cents = v => { const n = typeof v === 'string' ? Number(v.replace(/[\s\u00a0\u202f€]/g, '').replace(',', '.')) : Number(v); return v == null || v === '' || !isFinite(n) ? null : Math.round(n * 100); };
const day = s => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return null; const i = E.toDay(m[0]); return isFinite(i) && E.iso(i) === m[0] ? i : null; };
const txt = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n || 80);
/* comptes courants ou livrets : [{ name ('' : à choisir), seen (nom lu), bals: [{ i, v }], ops: [{ i, l, a, int }], old, bad }] ;
   names : les noms connus de l'app ; old : lignes trop anciennes ou à venir, écartées ; bad : lignes illisibles */
function repRead(raw, names, t, max) {
  const out = [];
  (Array.isArray(raw && raw.comptes) ? raw.comptes : []).forEach(c => {
    if (!c) return; const r = { name: names.includes(c.compte) ? c.compte : names.length === 1 ? names[0] : '', seen: txt(c.nom_lu || c.compte, 40), bals: [], ops: [], old: 0, bad: 0 };
    const keep = i => { if (i == null) { r.bad++; return false; } if (i > t || i < t - max) { r.old++; return false; } return true; };
    (Array.isArray(c.soldes) ? c.soldes : []).forEach(x => { const i = day(x && x.date), v = cents(x && x.solde); if (v == null) { r.bad++; return; } if (keep(i)) r.bals.push({ i, v }); });
    (Array.isArray(c.operations) ? c.operations : []).forEach(x => { const i = day(x && x.date), a = cents(x && x.montant); if (!a) { r.bad++; return; } if (keep(i)) r.ops.push(Object.assign({ i, l: txt(x.libelle) || 'Opération', a }, x.interets ? { int: 1 } : {})); });
    out.push(r);
  });
  return out.reduce((L, r) => repMerge(L, r), []);
}
/* deux lectures du même compte réunies ; des captures qui se recouvrent ne comptent pas deux fois la même ligne, mais deux achats identiques
   d'une même lecture restent deux */
function repMerge(L, r) {
  const o = L.find(x => r.name ? x.name === r.name : !x.name && x.seen === r.seen); if (!o) return L.concat(r);
  const key = x => x.i + '|' + x.a + '|' + x.l.toLowerCase(), cnt = {}; o.ops.forEach(x => { cnt[key(x)] = (cnt[key(x)] || 0) + 1; });
  const add = []; r.ops.forEach(x => { const k = key(x); if (cnt[k] > 0) cnt[k]--; else add.push(x); });
  const by = {}; o.bals.concat(r.bals).forEach(b => { by[b.i] = b; });
  const m = { name: o.name, seen: o.seen || r.seen, bals: Object.values(by), ops: o.ops.concat(add), old: o.old + r.old, bad: o.bad + r.bad };
  return L.map(x => x === o ? m : x);
}
/* ---------- recouper : soldes de fin de journée ---------- */
/* c : { bals, ops } ; ref : un solde que l'app connaît ({ i, v }, sa première saisie ou le départ du livret), pris seulement si rien n'est lu.
   Entre deux soldes lus, les opérations doivent expliquer l'écart : alors chaque jour d'opération est calculé ; sinon (gaps), seuls les soldes
   lus sont gardés. Rend pts [{ i, v, read }] triés, ok (intervalles vérifiés), gaps [{ from, to, d }], src : 'read' ou 'app', et err. */
function repChain(c, ref) {
  const by = {}; c.bals.forEach(b => { by[b.i] = b.v; }); let src = 'read';
  const ops = c.ops.slice().sort((a, b) => a.i - b.i), last = ops.length ? ops[ops.length - 1].i : null;
  if (!c.bals.length) { if (!ops.length) return { pts: [], ok: 0, gaps: [], src, err: 'rien' }; if (!ref || ref.i < last || ref.i - last > 7) return { pts: [], ok: 0, gaps: [], src, err: 'solde' }; by[ref.i] = ref.v; src = 'app'; }
  const B = Object.keys(by).map(Number).sort((a, b) => a - b), P = {}, sum = (a, b) => ops.reduce((s, o) => o.i > a && o.i <= b ? s + o.a : s, 0), gaps = []; let ok = 0;
  B.forEach(i => { P[i] = { i, v: by[i], read: 1 }; });
  /* avant le premier solde lu, et après le dernier : de proche en proche */
  const head = ops.filter(o => o.i <= B[0]); head.forEach(o => { if (P[o.i] == null) P[o.i] = { i: o.i, v: by[B[0]] - sum(o.i, B[0]) }; }); if (head.length) { const i = head[0].i - 1; if (P[i] == null) P[i] = { i, v: by[B[0]] - sum(i, B[0]) }; }
  const z = B[B.length - 1]; ops.forEach(o => { if (o.i > z) P[o.i] = { i: o.i, v: by[z] + sum(z, o.i) }; });
  for (let k = 1; k < B.length; k++) {
    const a = B[k - 1], b = B[k], M = ops.filter(o => o.i > a && o.i <= b); if (!M.length) { if (by[a] === by[b]) ok++; continue; }
    const d = by[b] - by[a] - sum(a, b); if (Math.abs(d) > 1) { gaps.push({ from: a, to: b, d }); continue; }
    ok++; M.forEach(o => { if (P[o.i] == null) P[o.i] = { i: o.i, v: by[a] + sum(a, o.i) }; });
  }
  return { pts: Object.values(P).sort((a, b) => a.i - b.i), ok, gaps, src, err: '' };
}
/* le premier solde connu de l'app : première saisie faite à la main (hors soldes repris), sinon l'ancre */
function repAnchor(st) {
  const l = (st.log || []).filter(x => x.after != null && !x.err && !x.rec && (x.banks || []).length).sort((a, b) => a.i - b.i)[0], K = st.banks.filter(E.counted);
  const v = n => { const x = l && l.banks.find(b => b.name === n), b = K.find(q => q.name === n); return x && x.after != null ? x.after : b ? b.balance || 0 : 0; };
  return { i: l ? l.i : st.anchor, banks: K.map(b => ({ name: b.name, wallet: b.kind === 'wallet', v: v(b.name) })) };
}
/* ---------- comptes courants → historique des soldes ---------- */
/* L : comptes lus (repRead) avec leur nom ; hold : { nom: 1 } pour un compte absent dont le solde n'a pas bougé (l'utilisateur le dit).
   L'historique est un total : chaque compte compté doit être connu ce jour-là. Rend miss (comptes qui manquent), from, to, rows (jours),
   list [{ name, C (repChain), ops }] ; une carte prépayée absente garde son solde connu. */
function repHistory(st, L, t, hold) {
  const A = repAnchor(st), X = A.banks.map(b => { const c = L.find(x => x.name === b.name); return { name: b.name, wallet: b.wallet, c, v: b.v, C: c ? repChain(c, { i: A.i, v: b.v }) : null }; });
  const list = X.filter(x => x.c), good = list.filter(x => x.C.pts.length), miss = X.filter(x => !(x.C && x.C.pts.length) && !x.wallet && !(hold || {})[x.name]).map(x => x.name);
  if (!good.length || miss.length) return { A, list, miss, rows: [], from: null, to: null };
  const from = Math.max(t - REP_MAX.cpt, ...good.map(x => x.C.pts[0].i)), to = A.i - 1;
  const at = (x, d) => { if (!x.C || !x.C.pts.length) return x.v; const P = x.C.pts.filter(p => p.i <= d); return P.length ? P[P.length - 1].v : null; };
  /* un virement entre deux comptes lus : la même somme sort d'un côté et entre de l'autre à 3 jours près */
  const O = good.map(x => x.c.ops.map(o => Object.assign({}, o))); O.forEach((P, a) => P.forEach(o => { if (o.a >= 0 || o.mv) return; for (let b = 0; b < O.length; b++) { if (b === a) continue; const m = O[b].find(q => !q.mv && q.a === -o.a && Math.abs(q.i - o.i) <= 3); if (m) { o.mv = m.mv = 1; break; } } }));
  const days = [...new Set([from].concat(good.flatMap(x => x.C.pts.map(p => p.i))))].filter(d => d >= from && d <= to).sort((a, b) => a - b), rows = []; let was = null;
  days.forEach(d => {
    const bal = {}; X.forEach(x => { bal[x.name] = at(x, d); }); if (Object.values(bal).some(v => v == null)) return;
    const ops = []; good.forEach((x, k) => { const prev = was ? was.d : d - 1, M = O[k].filter(o => o.i > prev && o.i <= d), dv = was ? bal[x.name] - was.bal[x.name] : 0, s = M.reduce((a, o) => a + o.a, 0); if (!was) return;
      if (M.length && Math.abs(dv - s) <= 1) M.forEach(o => ops.push(Object.assign({ l: o.l, a: o.a, b: x.name }, o.mv ? { mv: 1 } : {}))); else if (dv) ops.push({ l: 'Variation du solde', a: dv, b: x.name }); });
    was = { d, bal, ops }; rows.push(was);
  });
  return { A, list, miss: [], rows, from, to };
}
/* les lignes d'historique : at(i) rend l'heure du soir (l'horloge est à l'interface) ; elles remplacent les soldes repris de la même période */
function repLog(st, H, batch, at) {
  if (!H.rows.length) return st; const n = E.copy(st), a = H.rows[0].d, z = H.rows[H.rows.length - 1].d, sum = b => Object.values(b).reduce((s, v) => s + v, 0);
  const add = H.rows.map((r, k) => { const p = k ? H.rows[k - 1] : r, v = sum(r.bal); return { i: r.d, at: at(r.d), est: v, after: v, dly: st.daily ? st.daily.amount : 0, rec: batch, ops: r.ops, banks: Object.keys(r.bal).map(name => ({ name, before: p.bal[name], after: r.bal[name] })), done: [], late: [], early: [], pass: [] }; });
  n.log = (n.log || []).filter(l => !(l.rec && l.i >= a && l.i <= z)).concat(add).sort((x, y) => x.i - y.i || (x.at || 0) - (y.at || 0)); return n;
}
/* ---------- un livret : ses soldes et mouvements passés ---------- */
/* Les mouvements lus deviennent des opérations ; un solde lu, ou un jour d'intérêts, un relevé. Rien de ce qui est déjà saisi n'est doublé
   (même montant à 3 jours près, relevé du même jour). Le départ recule au premier jour connu, l'ancien reste comme relevé.
   Rend acc (le livret à jour), nb (relevés), no (mouvements), dup, C, before et after : le solde d'aujourd'hui, avant et après. */
function repSaving(st, acc, c, t, id) {
  const C = repChain(c, acc.start ? { i: acc.start.i, v: acc.start.v } : null), n = E.copy(acc), now = a => E.savingAt(a, t, E.savingOps(st, a, t)), before = now(acc); let nb = 0, no = 0, dup = 0, k = 0;
  if (!C.pts.length) return { acc, nb, no, dup, C, before, after: before };
  n.ops = n.ops || []; const P = C.pts, from = P[0], known = E.savingOps(st, acc, t).slice(), s0 = acc.start;
  const bad = i => C.gaps.some(g => i > g.from && i <= g.to);
  if (!s0 || from.i < s0.i) { if (s0 && s0.v) { n.ops.push({ id: id + 's', i: s0.i, bal: s0.v, label: 'Ancien départ' }); } n.start = { i: from.i, v: from.v }; }
  c.ops.forEach(o => { if (o.int || bad(o.i) || o.i <= n.start.i) return; const j = known.findIndex(x => x.bal == null && x.amount === o.a && Math.abs(x.i - o.i) <= 3); if (j >= 0) { known.splice(j, 1); dup++; return; } n.ops.push({ id: id + 'o' + k++, i: o.i, amount: o.a, label: o.l }); no++; });
  const ints = new Set(c.ops.filter(o => o.int).map(o => o.i)), have = new Set((acc.ops || []).filter(o => o.bal != null).map(o => o.i));
  P.forEach(p => { if (p.i <= n.start.i || (!p.read && !ints.has(p.i))) return; if (C.src === 'app' && s0 && p.i === s0.i) return; if (have.has(p.i) || (s0 && p.i === s0.i && n.ops.some(o => o.id === id + 's'))) { dup++; return; } n.ops.push({ id: id + 'b' + k++, i: p.i, bal: p.v, label: ints.has(p.i) ? 'Intérêts versés' : '' }); nb++; });
  n.ops.sort((a, b) => a.i - b.i); return { acc: n, nb, no, dup, C, before, after: now(n) };
}
/* ---------- Bourse : ordres et composition ---------- */
const num = v => { const n = typeof v === 'string' ? Number(v.replace(/[\s\u00a0\u202f€]/g, '').replace(',', '.')) : Number(v); return v == null || v === '' || !isFinite(n) ? null : n; };
const ISIN = /^[A-Z]{2}[A-Z0-9]{9}\d$/;
/* [{ name, isin, sym, cur, qty, pru, orders: [{ i, side, qty, price (null : à chercher), fees }], bad }], un titre par ligne */
function repLines(raw, t) {
  const out = [];
  (Array.isArray(raw && raw.lignes) ? raw.lignes : []).forEach(x => {
    if (!x) return; const isin = txt(x.isin, 12).toUpperCase(), r = { name: txt(x.nom, 80), isin: ISIN.test(isin) ? isin : '', sym: txt(x.symbole, 16).toUpperCase(), cur: /^[A-Z]{3}$/.test(x.devise || '') ? x.devise : 'EUR', qty: num(x.quantite), pru: num(x.prix_revient), orders: [], bad: 0 };
    if (!(r.qty > 0)) r.qty = null; if (!(r.pru > 0)) r.pru = null;
    (Array.isArray(x.ordres) ? x.ordres : []).forEach(o => { const i = day(o && o.date), q = num(o && o.quantite), p = num(o && o.prix), f = num(o && o.frais); if (i == null || i > t || !(q > 0) || !/^(achat|vente)$/.test(o.sens || '')) { r.bad++; return; } r.orders.push({ i, side: o.sens === 'vente' ? 'sell' : 'buy', qty: q, price: p > 0 ? p : null, fees: f > 0 ? f : 0 }); });
    if (!r.name && !r.isin && !r.sym) return; if (!r.orders.length && !r.qty) return;
    const s = out.find(y => r.isin && y.isin ? y.isin === r.isin : r.sym && y.sym ? y.sym === r.sym : y.name.toLowerCase() === r.name.toLowerCase());
    if (!s) { out.push(r); return; }
    r.orders.forEach(o => { if (!s.orders.some(q => sameOrder(q, o))) s.orders.push(o); }); s.qty = r.qty || s.qty; s.pru = r.pru || s.pru; s.isin = s.isin || r.isin; s.bad += r.bad;
  });
  out.forEach(r => r.orders.sort((a, b) => a.i - b.i)); return out;
}
const sameOrder = (a, b) => a.side === b.side && Math.abs(a.i - b.i) <= 3 && Math.abs(a.qty - b.qty) < 1e-6;
/* une ligne lue posée sur une ligne de l'app (h) ou nouvelle (h null). Les ordres déjà saisis ne sont pas doublés. S'il manque des titres
   pour arriver à la quantité connue, une position de départ sans date les porte (init), au prix qui redonne le prix de revient.
   Rend h, add (ordres ajoutés), dup, base (titres de départ), over (les ordres lus dépassent la quantité connue). */
function repHolding(h, r, id) {
  const H = h ? E.copy(h) : { orders: [], qty: 0, pru: 0 }, old = (H.orders || []).slice(), mk = (o, k) => Object.assign({ id: id + k, i: o.i, side: o.side, qty: o.qty, price: o.price || 0, fees: o.fees || 0 }, o.guess ? { guess: true } : {}, o.pIn != null ? { pIn: o.pIn } : {}, o.fx ? { fx: o.fx, fxEcb: 1 } : {});
  const add = r.orders.filter(o => !old.some(q => q.i && sameOrder(q, o))), dup = r.orders.length - add.length, net = L => L.reduce((s, o) => s + (o.side === 'buy' ? o.qty : -o.qty), 0);
  let base = 0, over = false;
  if (!r.orders.length) { if (!old.length) { H.qty = r.qty; H.pru = r.pru || H.pru || 0; } return { h: H, add: 0, dup: 0, base: 0, over: false }; }
  H.orders = old.concat(add.map(mk));
  if (!old.length) { /* quantité attendue : celle déjà dans l'app, sinon celle lue */
    const q = h && h.qty > 0 ? h.qty : r.qty, pru = h && h.qty > 0 ? h.pru : r.pru, s = net(add), d = q ? Math.round((q - s) * 1e6) / 1e6 : 0;
    if (d > 1e-4) { const cost = E.position({ orders: H.orders }).cost, p = pru ? (q * pru - cost) / d : 0; base = d; H.orders.push({ id: id + 'z', i: 0, side: 'buy', qty: d, price: p > 0 ? Math.round(p * 1e4) / 1e4 : pru || 0, init: true }); } else over = !!q && d < -1e-4;
  }
  H.orders.sort((a, b) => a.i - b.i); const p = E.position({ orders: H.orders }); H.qty = p.qty; H.pru = p.qty ? Math.round(p.pru * 1e4) / 1e4 : 0;
  return { h: H, add: add.length, dup, base, over };
}
/* ---------- une capture partagée à Solde ---------- */
/* Les soldes lus sur une capture : à quel compte va chacun. j : { compte, montants: [{ nom, montant (euros), genre }] }.
   Seuls un compte courant (genre courant) ou une carte prépayée (genre carte) se mettent à jour ; un compte au plus par solde et un solde au
   plus par compte : d'abord le compte nommé (sur la ligne, ou désigné par la lecture), sinon le solde d'avant le plus proche.
   Rend [{ name, kind, amount (centimes), id ('' : à ne pas utiliser) }]. */
function capMatch(banks, j) {
  const norm = s => ' ' + String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  const L = (j && Array.isArray(j.montants) ? j.montants : []).filter(m => m && typeof m.montant === 'number' && isFinite(m.montant) && Math.abs(m.montant) < 1e9)
    .slice(0, 12).map(m => ({ name: String(m.nom || '').slice(0, 40), kind: ['courant', 'carte', 'epargne'].includes(m.genre) ? m.genre : 'autre', amount: Math.round(m.montant * 100), id: '' }));
  const want = norm(j && j.compte), P = [];
  L.forEach((r, k) => banks.forEach(b => {
    const bn = norm(b.name), named = bn.length > 2 && (norm(r.name).includes(bn) || want === bn), wal = b.kind === 'wallet';
    if (!(r.kind === 'courant' && !wal) && !(r.kind === 'carte' && wal) && !(named && (r.kind === 'courant' || r.kind === 'carte'))) return;
    P.push({ r, b, k, named, d: Math.abs(r.amount - b.balance) });
  }));
  const taken = {};
  P.sort((x, y) => y.named - x.named || x.d - y.d || x.k - y.k).forEach(p => { if (!p.r.id && !taken[p.b.id]) { p.r.id = p.b.id; taken[p.b.id] = true; } });
  return L;
}
return { capMatch, REP_MAX, repCost, repSlices, repRead, repMerge, repChain, repAnchor, repHistory, repLog, repSaving, repLines, repHolding };
}
if (typeof module !== 'undefined') module.exports = makeReprise; else Object.assign(root.Engine, makeReprise(root.Engine));
})(this);
