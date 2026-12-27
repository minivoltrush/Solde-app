/* Solde : les logements loués. Pur, testé sous Node (test/locations.js) ; complète E.
   Un logement loué est un bien (st.goods, kind 'home') qui porte loc : { ty: 'vide' | 'meu', from (premier jour loué), to (dernier, si la location s'est arrêtée),
     hist: [{ ty, to }] (loué autrement avant : vide puis meublé, par exemple ; to : le dernier jour de cette façon-là),
     L: [{ i, r, c }] (loyer hors charges et charges par mois, à partir du jour i), day (jour du mois où le loyer arrive), off: [année × 12 + mois] (mois sans
     locataire), acc: 'cur' (compte courant) | 'sep' (compte à part), rule (son loyer dans Chaque mois), co (sa société, ou ''),
     k: { tf, cop, rec, as, cfe, gest, oth } (taxe foncière, ordures ménagères comprises ; copropriété ; ce que le locataire en rembourse ; assurances, CFE,
       gestion en %, autres : par an),
     wk: [{ id, i, a, n, add }] (travaux et dépenses ; add : agrandissement, jamais déduit), mob: { a, i } (meubles), land (% du prix qui est du terrain) }.
   st.loc : { y0 (année du premier réglage), v, m ('auto' | 'micro' | 'reel' : vides, meublés à son nom), cpt (comptable, par an),
     cos: [{ id, name, ty: 'ir' | 'is' | 'fam', part, cpt }], def: { y, v, m, am } (déficits et usure des années passées, au 1er janvier y) }.
   Règles : le prix, les parts et les prêts viennent de Biens et dettes, jamais saisis deux fois ; un loyer sur un compte à part ne touche jamais au reste à
   vivre ; « un mois normal », ce sont douze loyers, la mensualité d'aujourd'hui et aucun travaux ; une année réelle compte les mois vides et les travaux ;
   tout est à la part de l'utilisateur, l'impôt au taux de sa tranche. L'app estime, la déclaration fait foi.
   Dépend de E (engine.js : parts, monthDay, ruleActive, amtAt ; biens.js : goodsAt, goodVal, loanAt, loanFee, zoneSer). Centimes, jours depuis 1970. */
(function (root) {
'use strict';
function makeLocations(E) {
const R = Math.round, YR = i => E.parts(i).y, sum = (L, f) => L.reduce((s, x) => s + f(x), 0);
/* ---------- les règles fiscales, relevées le 27 déc. 2026 (service-public.gouv.fr F1991, F32744, F2329, F23575, F32963 ; BOFiP BIC-CHAMP-40-20) ----------
   Vide : forfait de 30 % jusqu'à 15 000 € de loyers, si un logement au moins est à son nom ; au réel, un déficit hors intérêts baisse les autres revenus, à
   10 700 € près, le reste et la part des intérêts attendent les loyers suivants ; 20 € de frais fixes par logement ; prélèvements sociaux 17,2 % ; jamais ce que
   le locataire rembourse, ordures ménagères comprises (BOI-RFPI-BASE-20-50, § 100).
   Meublé, non professionnel : forfait de 50 % jusqu'à 83 600 € (77 700 € avant 2026) ; au réel, l'usure (amortissement) ne crée jamais de déficit ; 18,6 %. Elle part
   du prix et des frais d'achat (BOI-BIC-CHG-20-20-10, § 50 et 140), qui restent privés si le logement a d'abord été habité ou loué vide.
   Société : 15 % jusqu'à 42 500 € de bénéfice, 25 % au-delà, l'usure déduite sans limite ; la sortir coûte 31,4 %.
   La loi de finances pour 2027, votée le 18 déc. 2026 et soumise au Conseil constitutionnel, limite l'usure des meublés à 2,5 % et 10 000 € par an et par
   foyer, et ne la reporte plus : suivie à partir de 2027. */
const PSV = .172, psM = y => y >= 2025 ? .186 : .172, CAPV = 1500000, capM = y => y >= 2026 ? 8360000 : 7770000, GLOB = 1070000, FIX = 2000, PFU = .314, PRO = 2300000;
const WEAR = .025, LAND = 15, MOBY = 7, W27 = { y: 2027, a: 1000000 }, isTax = b => b <= 0 ? 0 : R(Math.min(b, 4250000) * .15 + Math.max(0, b - 4250000) * .25);
const tmiOf = st => { const k = (st.settings || {}).tmi; return (k != null ? k : 30) / 100; };
/* ---------- un logement loué ---------- */
const partOf = g => g.part > 0 && g.part < 100 ? g.part / 100 : 1;
const rentals = st => (st.goods || []).filter(g => g.kind === 'home' && g.loc);
const locLive = (g, t) => !g.loc.to || g.loc.to >= t;
/* le loyer et les charges du jour i */
const rentAt = (l, i) => { let x = l.L[0] || { r: 0, c: 0 }; for (const q of l.L) if (q.i <= i) x = q; return x; };
/* il compte à partir de l'achat s'il a été loué dans l'année qui suit, sinon à partir du premier jour loué (habité avant, par exemple) */
const locFrom = g => g.loc.lo == null && g.loc.from - g.i <= 366 ? Math.min(g.i, g.loc.from) : g.loc.from;
/* vide ou meublé, le jour i */
const tyAt = (l, i) => { for (const h of l.hist || []) if (i <= h.to) return h.ty; return l.ty; };
/* loué ty depuis le jour i, et autrement avant (le dernier changement, s'il y en a déjà un vers ty, change de date) ; ce qui précède ne bouge pas. Un jour
   avant le premier jour loué : il l'a toujours été. */
function tySet(l, i, ty) {
  let P = (l.hist || []).concat({ ty: l.ty, to: Infinity }); if (l.ty === ty) P = l.hist && l.hist.length ? l.hist.slice(0, -1).concat({ ty: l.hist[l.hist.length - 1].ty, to: Infinity }) : [{ ty: ty === 'meu' ? 'vide' : 'meu', to: Infinity }];
  const H = []; let a = -Infinity; for (const h of P) { if (a >= i) break; const to = Math.min(h.to, i - 1); if (to >= l.from) H.push({ ty: h.ty, to }); a = h.to + 1; } while (H.length && H[H.length - 1].ty === ty) H.pop();
  l.ty = ty; if (H.length) l.hist = H; else delete l.hist; return l;
}
/* un logement loué vide puis meublé (ou l'inverse) : un morceau par façon de louer, chacun avec ses mois ; lo, hi : les jours dont il prend les intérêts et les
   travaux (rien avant le premier, rien après le dernier : null) */
function cuts(x) {
  const l = x.g.loc, H = (l.hist || []).filter(h => h.to >= l.from); if (!H.length) return [x]; let a = l.from; const end = l.to == null ? Infinity : l.to;
  const P = H.map(h => { const p = { ty: h.ty, from: a, to: Math.min(h.to, end) }; a = h.to + 1; return p; }).concat({ ty: l.ty, from: a, to: l.to }).filter(p => p.from <= end && (p.to == null || p.to >= p.from));
  return P.map((p, k) => Object.assign({}, x, { g: Object.assign({}, x.g, { loc: Object.assign({}, l, p, { hist: null, lo: k ? p.from : null, hi: k < P.length - 1 ? p.to : null }) }) }));
}
const inPart = (l, i) => (l.lo == null || i >= l.lo) && (l.hi == null || i <= l.hi);
/* ce que le locataire rembourse par an : saisi, sinon ce qu'il verse chaque mois (des charges payées pour lui, régularisées chaque année) ; sur la copropriété,
   puis sur la taxe foncière pour ses ordures ménagères. Copropriété inconnue : rien n'est supposé. */
const recOf = (l, i) => { const k = l.k || {}, top = (k.cop || 0) + (k.tf || 0); return k.rec != null ? Math.min(k.rec, top) : k.cop == null ? 0 : Math.min(rentAt(l, i).c * 12, top); };
/* la part d'un mois (0 à 1) entre deux jours compris */
function inMonth(y, m, a, b) { const d = E.monthDay(y, m, 1), n = E.monthDay(y, m + 1, 1) - d, u = Math.max(d, a), v = Math.min(d + n, b == null ? d + n : b + 1); return v > u ? (v - u) / n : 0; }
/* ---------- à qui il est, et qui paie l'impôt ---------- */
const coOf = (st, id) => id ? ((st.loc || {}).cos || []).find(c => c.id === id) || null : null;
/* Impôt d'une société : 'ir' (chacun sur sa part), 'fam' (SARL de famille : pareil, en meublé, sans forfait), 'is' (elle le paie). Une société civile qui
   loue meublé paie l'impôt sur les sociétés, sauf si le meublé reste sous 10 % de ses recettes. */
function coTax(st, c, t) {
  if (c.ty !== 'ir') return c.ty; const L = rentals(st).filter(g => g.loc.co === c.id), O = L.filter(g => locLive(g, t)), G = O.length ? O : L, v = f => sum(G.filter(f), g => { const q = rentAt(g.loc, t); return q.r + q.c; }), m = v(g => tyAt(g.loc, t) === 'meu');
  return m > 0 && m > v(() => true) * .1 ? 'is' : 'ir';
}
/* l'année où il a commencé à louer meublé à son nom, ou null : pour cette première année, le réel se choisit encore en déclarant (BOI-BIC-DECLA-10-30, § 50) */
function locMeuY(st) {
  const D = rentals(st).filter(g => !coOf(st, g.loc.co)).map(g => { let a = g.loc.from; for (const h of g.loc.hist || []) { if (h.to < a) continue; if (h.ty === 'meu') return a; a = h.to + 1; } return g.loc.ty === 'meu' ? a : Infinity; }), m = Math.min(...D); return isFinite(m) ? YR(m) : null;
}
/* la famille d'un logement : 'V' (loyers de locations vides), 'M' (meublées), 'C' (société à l'impôt sur les sociétés) */
function locGrp(st, g, t) { const c = coOf(st, g.loc.co), k = c ? coTax(st, c, t) : ''; return k === 'is' ? 'C' : k === 'fam' || tyAt(g.loc, t) === 'meu' ? 'M' : 'V'; }
/* le comptable, réparti : celui de la société entre ses logements, le vôtre entre les meublés à votre nom, ou entre les vides s'il n'y a qu'eux */
function cptOf(st, G, g, t) {
  const c = coOf(st, g.loc.co); if (c) return R((c.cpt || 0) / Math.max(1, G.filter(x => x.loc.co === c.id).length) * partOf(g));
  const O = G.filter(x => !coOf(st, x.loc.co)), M = O.filter(x => tyAt(x.loc, t) === 'meu'), L = M.length ? M : O; return L.includes(g) ? R(((st.loc || {}).cpt || 0) / L.length) : 0;
}
/* ---------- une année d'un logement ---------- */
/* les mensualités d'un prêt, rangées par année */
const byYear = R2 => { const Y = {}; R2.forEach(r => { const y = YR(r.i); (Y[y] = Y[y] || []).push(r); }); return Y; };
/* ses prêts dans l'année : au jour le jour, ou (now) la prochaine mensualité, douze fois ; a, b : les jours loués, dont les intérêts se déduisent */
function loansY(LL, y, now, a, b, loc) {
  const o = { int: 0, ins: 0, cap: 0, pay: 0, ded: 0 };
  LL.forEach(({ x }) => {
    if (x.bad) return; if (x.free) { if (x.rm && !x.done) { const n = R(x.rm * (loc.lo == null && loc.hi == null ? 12 : sum([...Array(12).keys()], m => inMonth(y, m, loc.lo == null ? -1e9 : loc.lo, loc.hi)))); o.cap += n; o.pay += n; } return; }
    if (now) { const n = x.next; if (!n || x.done) return; const int = n.cap < 0 ? 0 : n.int; o.int += int * 12; o.ins += n.ins * 12; o.cap += Math.max(0, n.cap) * 12; o.pay += n.pay * 12; o.ded += (int + n.ins) * 12; return; }
    ((x.Y || byYear(x.rows))[y] || []).forEach(r => { if (!inPart(loc, r.i)) return; const int = r.cap < 0 ? 0 : x.sh(r.int), ins = x.sh(r.ins), cap = Math.max(0, x.sh(r.cap)); o.int += int; o.ins += ins; o.cap += cap; o.pay += r.x ? cap : x.sh(r.pay); if (r.i >= a && (b == null || r.i <= b)) o.ded += int + ins; });
  });
  return o;
}
/* o : { t, norm (année normale : douze loyers d'aujourd'hui, aucun travaux), now (prêts d'aujourd'hui), cpt, at (jour où se lisent sa façon de louer et l'impôt de
   sa société ; t sans lui) } ; tout à la part de l'utilisateur.
   Rend { r, c, rec (r + c), n (mois loués), off (mois vides), act (mois en location), ch (charges), cT (leur total), cr (part remboursée), wk (travaux déduits),
   wa (tous), int, ins, cap, pay, wb, wm (usure du logement, des meubles), base (imposable avant usure et reports) } */
function locYear(st, x, y, o) {
  const g = x.g, l = g.loc, p = partOf(g), sh = v => R(v * p), a = locFrom(g), grp = locGrp(st, g, o.at == null ? o.t : o.at), K = l.k || {}; let r = 0, c = 0, n = 0, act = 0, off = 0;
  for (let m = 0; m < 12; m++) {
    const f = o.norm ? 1 : inMonth(y, m, l.from, l.to); act += o.norm ? 1 : inMonth(y, m, a, l.to); if (!f) continue; if (!o.norm && (l.off || []).includes(y * 12 + m)) { off++; continue; }
    const q = rentAt(l, o.norm ? o.t : E.monthDay(y, m, 1)); r += q.r * f; c += q.c * f; n += f;
  }
  r = sh(r); c = sh(c); const q = v => sh((v || 0) * act / 12), ch = { tf: q(K.tf), cop: q(K.cop), as: q(K.as), cfe: grp === 'V' ? 0 : q(K.cfe), gest: R((r + c) * (K.gest || 0) / 100), oth: q(K.oth), cpt: act ? o.cpt || 0 : 0 };
  const cT = sum(Object.values(ch), v => v), cr = q(recOf(l, o.t)), W = o.norm ? [] : (l.wk || []).filter(w => YR(w.i) === y && inPart(l, w.i)), wa = sh(sum(W, w => w.a)), wk = sh(sum(W.filter(w => !w.add), w => w.a)), D = loansY(x.L, y, o.now, a, l.to, l);
  const co = coOf(st, l.co), fee = co && co.ty === 'is' || l.lo == null && a <= g.i && tyAt(l, l.from) === 'meu' ? g.fee || 0 : 0;
  const wb = grp === 'V' ? 0 : sh((g.v + fee) * (1 - (l.land != null ? l.land : LAND) / 100) * WEAR * act / 12), mb = l.mob, wm = grp === 'V' || !mb || !(mb.a > 0) ? 0 : o.norm ? (y - YR(mb.i) < MOBY ? sh(mb.a / MOBY) : 0) : sh(mb.a / MOBY * sum([...Array(12).keys()], m => inMonth(y, m, l.lo == null ? mb.i : Math.max(mb.i, l.lo), Math.min(E.monthDay(YR(mb.i) + MOBY, E.parts(mb.i).m, E.parts(mb.i).d) - 1, l.to == null ? Infinity : l.to))) / 12);
  const base = grp === 'V' ? r - (cT - cr) - (act ? FIX : 0) - wk - D.ded : r + c - cT - wk - D.ded;
  return Object.assign({ g, x, id: g.id, co, grp, y, r, c, rec: r + c, n, off, act, ch, cT, cr, wk, wa, wb, wm, fix: grp === 'V' && act ? FIX : 0, base }, D);
}
/* ---------- l'impôt d'une année ---------- */
/* T réparti au centime en proportion des poids W */
function shareOut(T, W) { const s = sum(W, w => w); if (!s || !T) return W.map(() => 0); const F = W.map(w => T * w / s), out = F.map(Math.trunc); let d = T - sum(out, v => v); F.map((f, i) => [Math.abs(f - out[i]), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (d && W[i]) { out[i] += Math.sign(d); d -= Math.sign(d); } }); return out; }
const pick = (set, mi, re) => !mi.ok ? 'reel' : set === 'micro' || set === 'reel' ? set : mi.tax <= re.tax ? 'micro' : 'reel';
/* Locations vides, à son nom ou sa part d'une société civile. D : déficits en attente. */
function taxV(A, tmi, set, D) {
  const k = tmi + PSV, gross = sum(A, z => z.r), int = sum(A, z => z.ded), oth = sum(A, z => z.cT - z.cr + z.fix + z.wk), base = gross - int - oth, mi = { ok: A.some(z => !z.co) && gross <= CAPV, base: R(gross * .7) }, re = { base, int, oth, used: 0, glob: 0, add: 0 }; mi.tax = R(mi.base * k);
  if (base >= 0) { re.used = Math.min(D.v, base); re.net = base - re.used; re.tax = R(re.net * k); } else { re.net = base; re.glob = Math.min(GLOB, -base - Math.max(0, int - gross)); re.add = -base - re.glob; re.tax = -R(re.glob * tmi); }
  const reg = pick(set, mi, re), T = reg === 'micro' ? mi.tax : re.tax, W = A.map(z => reg === 'micro' ? z.r : Math.max(0, T < 0 ? -z.base : z.base));
  return { A, gross, k, mi, re, reg, tax: T, by: shareOut(T, W), next: { v: reg === 'micro' ? D.v : D.v - re.used + re.add } };
}
/* Meublés à son nom (own), et la part d'une SARL de famille (toujours au réel). D : déficits et usure en attente. L'usure de chaque logement s'arrête à son
   bénéfice : elle ne crée jamais de déficit. */
function taxM(A, y, tmi, set, D) {
  const k = tmi + psM(y), own = A.filter(z => !z.co), bw = sum(A, z => z.wb), f = y >= W27.y && bw > W27.a ? W27.a / bw : 1;
  const N = A.map(z => { const w = R(z.wb * f) + z.wm, u = Math.min(Math.max(0, z.base), w); return { co: !!z.co, u, lost: w - u, v: z.base - u }; });
  /* b : bénéfice avant reports ; l'usure en attente d'abord, puis les déficits des années passées */
  const end = (b, am) => { const a = Math.min(am, Math.max(0, b)), u = Math.min(D.m, Math.max(0, b - a)), net = b - a - u; return { base: b, am: a, used: u, net, tax: R(Math.max(0, net) * k) }; };
  const gross = sum(own, z => z.rec), flat = R(gross * .5), mi = Object.assign({ ok: own.length > 0 && gross <= capM(y), flat }, end(flat + sum(N.filter(n => n.co), n => n.v), 0));
  const re = Object.assign({ rec: sum(A, z => z.rec), ch: sum(A, z => z.cT + z.wk), int: sum(A, z => z.ded), wear: sum(N, n => n.u), lost: sum(N, n => n.lost), cut: f < 1 }, end(sum(N, n => n.v), D.am));
  const reg = pick(set, mi, re), e = reg === 'micro' ? mi : re, W = A.map((z, i) => Math.max(0, reg === 'micro' && !z.co ? z.rec * .5 : N[i].v));
  return { A, gross, all: re.rec, k, mi, re, reg, tax: e.tax, by: shareOut(e.tax, W), next: { m: D.m - e.used + Math.max(0, -e.net), am: D.am - e.am + (reg === 'reel' && y < W27.y ? re.lost : 0) } };
}
/* Une société à l'impôt sur les sociétés : le bénéfice entier fait la tranche, la part revient à l'utilisateur. loss : pertes en attente, à sa part. */
function taxC(c, A, loss) {
  const p = c.part > 0 && c.part < 100 ? c.part / 100 : 1, wear = sum(A, z => z.wb + z.wm), base = sum(A, z => z.base) - wear, used = Math.min(loss, Math.max(0, base)), net = base - used, tax = R(isTax(net / p) * p);
  return { co: c, A, rec: sum(A, z => z.rec), ch: sum(A, z => z.cT + z.wk), int: sum(A, z => z.ded), wear, base, used, net, tax, by: shareOut(tax, A.map(z => Math.max(0, z.base - z.wb - z.wm))), next: loss - used + Math.max(0, -base) };
}
const NONE = { v: 0, m: 0, am: 0, c: {} };
/* X : les logements (goodsAt) ; rend { y, A (chaque logement, son impôt dans .tax ; deux lignes l'année où il passe du vide au meublé), V, M, C, tax (total),
   D2 (reports au 1er janvier suivant) } */
function taxYear(st, X, y, o, D) {
  /* une année passée se lit à sa fin : ses charges, sa façon de louer ; une année à venir aussi, un passage au meublé peut être prévu */
  D = D || NONE; const cfg = st.loc || {}, ye = E.monthDay(y, 11, 31), at = o.norm && y <= YR(o.t) ? o.t : ye; o = Object.assign({}, o, { at }, o.norm ? {} : { t: Math.min(o.t, ye) }); const XA = o.norm ? X : X.flatMap(cuts).filter(x => locFrom(x.g) <= E.monthDay(y, 11, 31) && (!x.g.loc.to || x.g.loc.to >= E.monthDay(y, 0, 1))), G = XA.map(x => x.g), A = XA.map(x => locYear(st, x, y, Object.assign({ cpt: cptOf(st, G, x.g, at) }, o))), tmi = tmiOf(st), of = k => A.filter(z => z.grp === k), V0 = of('V'), M0 = of('M'), C0 = of('C');
  const V = V0.length ? taxV(V0, tmi, cfg.v, D) : null, M = M0.length ? taxM(M0, y, tmi, cfg.m, D) : null, C = [...new Set(C0.map(z => z.co))].map(c => taxC(c, C0.filter(z => z.co === c), D.c[c.id] || 0));
  [V, M].concat(C).forEach(q => { if (q) q.A.forEach((z, i) => { z.tax = q.by[i]; }); }); const c2 = Object.assign({}, D.c); C.forEach(q => { c2[q.co.id] = q.next; });
  return { y, A, V, M, C, tax: sum(A, z => z.tax), D, D2: { v: V ? V.next.v : D.v, m: M ? M.next.m : D.m, am: M ? M.next.am : D.am, c: c2 } };
}
/* les logements loués, avec leur valeur et leurs prêts ; une dette libre reliée à Chaque mois y compte pour son échéance */
function rentX(st, t, ix) { const B = E.goodsAt(st, t, ix || {}); return B.goods.filter(x => x.g.kind === 'home' && x.g.loc && (x.g.loc.L || []).length).map(x => Object.assign({}, x, { L: x.L.map(q => { const r = q.x.free && E.ruleOf(st, q.l.rule); return { l: q.l, x: Object.assign({}, q.x, q.x.rows ? { Y: byYear(q.x.rows) } : {}, r && E.ruleActive(r) ? { rm: Math.min(q.x.due, E.ruleMonth(r, t)) } : {}) }; }) })); }
/* Les reports au 1er janvier de l'année y : ceux saisis (def), puis ce que chaque année réelle depuis en a fait. Avant le premier réglage : rien. */
function carryTo(st, X, y, t) {
  const c = st.loc || {}, d = c.def || {}; let k = d.y || c.y0 || y, D = Object.assign({}, NONE, { v: d.v || 0, m: d.m || 0, am: d.am || 0 }); if (k > y) return NONE; for (; k < y; k++) D = taxYear(st, X, k, { t }, D).D2; return D;
}
/* l'impôt sur les loyers de l'année y, telle qu'elle s'est passée ; les mois à venir sont supposés loués */
function locTax(st, y, t, ix) { const X = rentX(st, t, ix); return taxYear(st, X, y, { t }, carryTo(st, X, y, t)); }
/* les années à montrer : celle en cours et les deux d'avant, depuis la première location */
function locTaxYears(st, t) { const y = YR(t), G = rentals(st); if (!G.length) return [y]; const a = Math.max(y - 2, Math.min(y, ...G.map(g => YR(g.loc.from)))), L = []; for (let k = a; k <= y; k++) L.push(k); return L; }
/* ---------- un mois normal ---------- */
/* des centimes → des euros entiers qui s'additionnent exactement : la somme arrondie, puis les plus grandes fractions d'abord */
function euros(V) { const T = R(sum(V, v => v) / 100), F = V.map(v => Math.floor(v / 100)); let d = T - sum(F, v => v); V.map((v, i) => [v / 100 - F[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (d > 0) { F[i]++; d--; } }); return F; }
const KEYS = ['cap', 'cost', 'ch', 'tax', 'left'];
/* une année normale ramenée au mois, au centime puis en euros entiers (e) : cap + cost + ch + tax + left = rent */
function monthOf(z) { const m = { rent: R(z.rec / 12), cap: R(z.cap / 12), cost: R((z.pay - z.cap) / 12), ch: R(z.cT / 12), tax: R(z.tax / 12) }; m.pay = m.cap + m.cost; m.left = m.rent - m.pay - m.ch - m.tax; const E2 = euros(KEYS.map(k => m[k])); m.e = { rent: sum(E2, v => v) }; KEYS.forEach((k, i) => { m.e[k] = E2[i]; }); m.e.pay = m.e.cap + m.e.cost; return m; }
/* Tout, le jour t : { has, A: [{ g, x, m (mois normal), z (année normale), grp, co, end (fin du dernier prêt), brut, nette, apres (rendements, 0 à 1) }],
   tot (les mois réunis, en euros entiers), val, due, net, tax (année normale), old (locations arrêtées), X (tous, avec leurs prêts), full (prix et frais d'achat
   de tous, à sa part), pro (loyers meublés au-dessus du seuil des loueurs professionnels, sinon 0), inCo (ce qui reste dans ses sociétés), sep } */
function locAt(st, t, ix) {
  const X = rentX(st, t, ix), on = X.filter(x => locLive(x.g, t)), old = X.filter(x => !locLive(x.g, t)).map(x => x.g), y = YR(t); if (!on.length) return { has: old.length > 0, A: [], old, X };
  const T = taxYear(st, on, y, { t, norm: true, now: true }, carryTo(st, X, y, t)), A = T.A.map(z => {
    const g = z.g, p = partOf(g), v = R(g.v * p), full = v + R((g.fee || 0) * p), E0 = z.x.L.filter(q => q.x.end && !q.x.done).map(q => q.x.end);
    return { g, x: z.x, z, m: monthOf(z), grp: z.grp, co: z.co, end: E0.length ? Math.max(...E0) : null, brut: v ? z.r / v : 0, nette: full ? (z.rec - z.cT) / full : 0, apres: full ? (z.rec - z.cT - z.tax) / full : 0 };
  });
  const tot = {}; ['rent', 'pay'].concat(KEYS).forEach(k => { tot[k] = sum(A, a => a.m.e[k]); }); const val = sum(A, a => a.x.v), due = sum(A, a => a.x.due), M = sum(A.filter(a => a.grp === 'M'), a => a.z.rec);
  return { has: true, A, tot, val, due, net: val - due, tax: T, old, X, pro: M > PRO ? M : 0, full: sum(A, a => R((a.g.v + (a.g.fee || 0)) * partOf(a.g))), inCo: sum(A.filter(a => a.grp === 'C'), a => a.m.e.left), sep: A.filter(a => a.g.loc.acc === 'sep').length };
}
/* ---------- année après année ---------- */
/* Ce qu'il reste par mois, de l'année en cours à celle qui suit le dernier prêt : loyers et charges d'aujourd'hui, prêts tels qu'ils finissent, impôt recalculé
   chaque année. [{ y, left (euros entiers), by: { id: left }, ends: [ids dont le dernier prêt finit cette année-là] }] */
function locYears(st, t, ix, N) {
  N = N || locAt(st, t, ix); if (!N.A.length) return []; const X = N.A.map(a => a.x), y0 = YR(t), end = Math.max(y0, ...N.A.filter(a => a.end).map(a => YR(a.end))), out = [{ y: y0, left: N.tot.left, by: Object.fromEntries(N.A.map(a => [a.g.id, a.m.e.left])), ends: N.A.filter(a => a.end && YR(a.end) === y0).map(a => a.g.id) }]; let D = taxYear(st, N.X, y0, { t }, carryTo(st, N.X, y0, t)).D2;
  for (let y = y0 + 1; y <= Math.min(end + 2, y0 + 40); y++) { const T = taxYear(st, X, y, { t, norm: true }, D), by = {}; D = T.D2; T.A.forEach(z => { by[z.id] = monthOf(z).e.left; }); out.push({ y, left: sum(Object.values(by), v => v), by, ends: N.A.filter(a => a.end && YR(a.end) === y).map(a => a.g.id) }); }
  return out;
}
/* ---------- depuis l'achat ---------- */
const dueOf = (q, d) => { if (q.x.bad) return 0; if (q.x.free) return d < q.l.i ? 0 : E.loanAt({ monthly: [] }, q.l, d).due; let v = q.x.amt; for (const r of q.x.rows) { if (r.i > d) break; v = q.x.sh(r.left); } return v; };
/* Ce que le logement a rapporté, mois après mois : tout l'argent entré et sorti, plus ce qu'il vaut, moins ce qui est dû. Depuis l'achat (il part des frais
   d'achat, perdus), ou depuis le premier jour loué. Après t : loyers, charges et valeur d'aujourd'hui. { P: [[jour, gain]…], buy, now, zero (mois où il passe
   au-dessus de zéro, sans repasser dessous) } */
function locCurve(st, g, t, ix, N) {
  N = N || locAt(st, t, ix); const x = N.X.find(q => q.g.id === g.id); if (!x) return null; const l = g.loc, p = partOf(g), b = locFrom(g), buy = b <= g.i, X = (ix || {})[E.zoneSer(g)], last = E.parts(t), v = d => R(E.goodVal(g, Math.min(d, t), X).v * p);
  /* un prêt pris plus de cent jours après le départ : la somme reçue entre, la dette monte d'autant */
  const LL = x.L.filter(q => !q.x.bad), late = q => (q.x.free ? q.l.i : q.x.start) - 100 > b, i0 = q => q.x.free ? q.l.i : q.x.start - 30, gest = ((l.k || {}).gest || 0) / 100, max = last.y + 15, tx = {}, on = N.X.filter(q => locLive(q.g, t)); let D = NONE;
  for (let y = YR(b); y <= max; y++) { const T = y > last.y ? taxYear(st, on, y, { t, norm: true }, D) : taxYear(st, N.X, y, { t }, carryTo(st, N.X, y, t)); D = T.D2; const Z = T.A.filter(z => z.id === g.id); tx[y] = Z.length ? { act: sum(Z, z => z.act), cost: sum(Z, z => z.cT - z.ch.gest + z.tax) } : null; }
  const due = d => sum(LL, q => late(q) && d < i0(q) ? 0 : dueOf(q, d)), base = (buy ? R(g.v * p) : v(b)) - due(b), fee = buy ? R((g.fee || 0) * p) : 0, P = [[b, -fee]], s = E.parts(b), rows = LL.filter(q => !q.x.free).flatMap(q => q.x.rows.map(r => [r.i, q.x.sh(r.pay) + (r.x ? q.x.sh(r.cap) : 0)])).concat(LL.filter(q => q.x.free).flatMap(q => (q.x.B || []).map(z => [z.i, z.a]))); let cum = 0;
  for (let y = s.y, m = s.m; y <= max; m === 11 ? (y++, m = 0) : m++) {
    const d0 = E.monthDay(y, m, 1), d1 = E.monthDay(y, m + 1, 1) - 1, f = inMonth(y, m, l.from, l.to), z = inMonth(y, m, b, l.to), T = tx[y];
    if (f && !(l.off || []).includes(y * 12 + m)) { const q = rentAt(l, d0 > t ? t : d0), w = (q.r + q.c) * f * p; cum += w * (1 - gest); } if (T && T.act) cum -= T.cost * z / T.act;
    rows.forEach(r => { if (r[0] >= Math.max(d0, b) && r[0] <= d1) cum -= r[1]; }); LL.forEach(q => { if (late(q) && i0(q) >= d0 && i0(q) <= d1) cum += q.x.amt; }); (l.wk || []).forEach(w => { if (w.i >= d0 && w.i <= d1) cum -= w.a * p; });
    P.push([d1, R(cum + v(d1) - due(d1) - base) - fee]);
  }
  /* aujourd'hui : la fin du dernier mois entier */
  let n = P.length - 1; while (n > 0 && P[n][0] > t) n--; const now = P[n]; let zero = null; if (now[1] < 0) { let k = P.length - 1; if (P[k][1] >= 0) { while (k > 0 && P[k - 1][1] >= 0) k--; if (k > n) zero = P[k][0]; } } else { let k = n; while (k > 0 && P[k - 1][1] >= 0) k--; zero = P[k][0]; }
  const far = zero && zero > t ? Math.max(t + 1826, zero + 1096) : t + 1826; return { P: P.filter(q => q[0] <= far), n, buy, now, zero, from: b };
}
/* ---------- de l'argent en plus : sur quel prêt ---------- */
/* a rendu aujourd'hui sur chaque prêt, le prêt finissant plus tôt : intérêts et assurance évités, moins l'indemnité de la banque, moins l'impôt en plus (ces
   intérêts ne se déduisent plus). Le plus avantageux d'abord. */
function locPrepay(st, t, ix, a, N) {
  N = N || locAt(st, t, ix); const T = N.tax, out = [];
  N.A.forEach(({ g, x }) => x.L.forEach(({ l, x: y }) => {
    if (!y.rows || y.done || y.bad || !y.due) return; const p = l.part > 0 && l.part < 100 ? l.part / 100 : 1, z = T.A.find(q => q.id === g.id), k = l.lines.map((L, i) => [L.r, i]).sort((u, w) => w[0] - u[0])[0][1], n = E.loanAt(st, Object.assign({}, l, { ev: (l.ev || []).concat({ i: t, a: R(Math.min(a, y.due) / p), how: 'time', k }) }), t); if (n.bad) return;
    const cost = q => q.P.int + q.F.int + q.P.ins + q.F.ins, int = Math.max(0, cost(y) - cost(n)), fee = E.loanFee(st, l, R(Math.min(a, y.due) / p), t, k), q = z.grp === 'V' ? T.V : z.grp === 'M' ? T.M : T.C.find(w => w.co === z.co), net = z.grp === 'C' ? q.net : (q.re || {}).net;
    const rate = z.grp === 'C' ? net > 0 ? net / (z.co.part > 0 ? z.co.part / 100 : 1) > 4250000 ? .25 : .15 : 0 : q.reg === 'reel' && net > 0 ? q.k : 0; out.push({ g, l, r: l.lines[k].r, int, fee, tax: R(int * rate), net: int - fee - R(int * rate), end: n.end, was: y.end, mo: R((y.end - n.end) / 30.44), a: Math.min(a, y.due) });
  }));
  return out.sort((u, w) => w.net - u.net);
}
/* ---------- et si une location vide devenait meublée ? ---------- */
/* L'impôt d'une année normale, tel quel et avec ce logement meublé à partir d'aujourd'hui (les années passées ne bougent pas, ni leurs reports) : meubles (furn),
   CFE et comptable ajoutés s'ils manquent. null hors de son nom. */
function locSwap(st, t, ix, id, N) {
  N = N || locAt(st, t, ix); const a = N.A.find(q => q.g.id === id); if (!a || a.grp !== 'V' || a.co) return null; const furn = 500000, l = a.g.loc, k = Object.assign({}, l.k), cfe = k.cfe ? 0 : 23000, cpt = (st.loc || {}).cpt ? 0 : 42000; if (cfe) k.cfe = cfe;
  const g = Object.assign({}, a.g, { loc: tySet(Object.assign({}, l, { k, mob: { a: furn, i: t } }), t, 'meu') }), n = Object.assign({}, st, { goods: st.goods.map(q => q.id === id ? g : q), loc: Object.assign({}, st.loc, cpt ? { cpt } : {}) }), M = locAt(n, t, ix); return { now: N.tax.tax, alt: M.tax.tax, gain: N.tax.tax - M.tax.tax, furn, extra: cfe + (M.tax.M.reg === 'reel' ? cpt : 0), reg: M.tax.M.reg };
}
/* ---------- le loyer dans Chaque mois ---------- */
/* ce qui arrive sur le compte chaque mois : loyer et charges, moins les frais d'une agence, à la part de l'utilisateur */
const rentIn = (g, i) => { const l = g.loc, q = rentAt(l, i); return R((q.r + q.c) * (1 - ((l.k || {}).gest || 0) / 100) * partOf(g)); };
/* les rentrées régulières qui peuvent être ce loyer : la plus proche du montant d'abord ; exact au centime, near à 3 % ou 5 € près */
function rentFor(st, a, day, t, but) {
  const used = new Set(rentals(st).filter(g => g.id !== but).map(g => g.loc.rule).filter(Boolean));
  return (st.monthly || []).filter(r => E.ruleActive(r) && r.amount > 0 && (r.every || 1) === 1 && !used.has(r.id)).map(r => { const v = E.amtAt(r, t), d = Math.abs(v - a); return { id: r.id, label: r.label, day: r.day, a: v, exact: d === 0, near: d <= Math.max(500, a * .03), d }; }).sort((x, y) => x.d - y.d || Math.abs(x.day - day) - Math.abs(y.day - day));
}
/* un nouveau loyer à partir du jour i, sans réécrire les mois passés */
function rentSet(l, i, r, c) { const o = rentAt(l, i); if (o.r === r && o.c === c) return l; l.L = l.L.filter(q => q.i !== i).concat({ i, r, c }).sort((a, b) => a.i - b.i); return l; }
/* les douze mois d'une année : 'on' (loué), 'off' (sans locataire), 'no' (hors location) ; next : à venir */
const locMonths = (g, y, t) => [...Array(12).keys()].map(m => ({ m, k: y * 12 + m, s: !inMonth(y, m, g.loc.from, g.loc.to) ? 'no' : (g.loc.off || []).includes(y * 12 + m) ? 'off' : 'on', next: E.monthDay(y, m, 1) > t }));
/* Une sauvegarde abîmée ou écrite ailleurs, relue au chargement et à l'import (socle/etat.js, reglages/donnees.js) : un champ illisible reprend sa valeur de
   départ, une ligne illisible disparaît ; une location sans aucun loyer lisible n'en est plus une, le logement et son prêt restent. Des données saines en
   sortent telles quelles : les calculs et les écrans n'ont plus à s'en méfier. */
function locSafe(st) {
  const obj = v => !!v && typeof v === 'object' && !Array.isArray(v), pos = v => typeof v === 'number' && v >= 0 && v < 1e13, day = v => Number.isInteger(v), no = v => v == null, of = (...L) => v => L.includes(v), str = v => typeof v === 'string';
  const fix = (o, k, f, v) => { if (f(o[k])) return; if (v === undefined) delete o[k]; else o[k] = v; }, keep = (o, k, f) => { const L = Array.isArray(o[k]) ? o[k].filter(f) : []; if (!Array.isArray(o[k]) || L.length < o[k].length) o[k] = L; };
  if (!st) return st; const TY = of('vide', 'meu');
  (Array.isArray(st.goods) ? st.goods : []).forEach(g => {
    if (!obj(g) || g.loc === undefined) return; const l = g.loc; if (obj(l)) keep(l, 'L', q => obj(q) && day(q.i) && pos(q.r) && pos(q.c)); if (!obj(l) || !l.L.length) { delete g.loc; return; }
    fix(l, 'ty', TY, 'vide'); fix(l, 'from', day, l.L[0].i); fix(l, 'to', v => no(v) || day(v) && v >= l.from); fix(l, 'day', v => day(v) && v > 0 && v < 32, 5); fix(l, 'acc', of('cur', 'sep'), 'cur'); fix(l, 'rule', str, ''); fix(l, 'co', str, '');
    if (l.hist !== undefined) { keep(l, 'hist', h => obj(h) && TY(h.ty) && day(h.to)); if (!l.hist.length) delete l.hist; } keep(l, 'off', day); keep(l, 'wk', w => obj(w) && day(w.i) && pos(w.a));
    fix(l, 'k', obj, {}); Object.keys(l.k).forEach(q => fix(l.k, q, v => no(v) || pos(v) && (q !== 'gest' || v <= 100))); fix(l, 'mob', v => no(v) || obj(v) && day(v.i) && pos(v.a)); fix(l, 'land', v => no(v) || pos(v) && v <= 100);
  });
  if (st.loc !== undefined && !obj(st.loc)) delete st.loc; const c = st.loc, y4 = v => no(v) || day(v) && v > 1900 && v < 2200, reg = v => no(v) || ['auto', 'micro', 'reel'].includes(v), n0 = v => no(v) || pos(v);
  if (c) {
    fix(c, 'y0', y4); fix(c, 'v', reg); fix(c, 'm', reg); fix(c, 'cpt', n0); if (c.cos !== undefined) keep(c, 'cos', x => obj(x) && str(x.id) && !!x.id); (c.cos || []).forEach(x => { fix(x, 'name', str, ''); fix(x, 'ty', of('ir', 'is', 'fam'), 'ir'); fix(x, 'part', v => pos(v) && v > 0 && v <= 100, 100); fix(x, 'cpt', n0); });
    if (c.def !== undefined) { fix(c, 'def', obj); if (c.def) { fix(c.def, 'y', y4); ['v', 'm', 'am'].forEach(q => fix(c.def, q, n0)); } }
  }
  if (obj(st.settings)) fix(st.settings, 'tmi', v => no(v) || [0, 11, 30, 41, 45].includes(v)); return st;
}
return { locAt, locYear, locTax, locSafe, locMeuY, tyAt, tySet, locTaxYears, locYears, locCurve, locPrepay, locSwap, locGrp, locLive, locFrom, locMonths, rentals, rentAt, rentIn, rentFor, rentSet, recOf, coOf, coTax, euros, LOC: { CAPV, capM, GLOB, PFU, PRO, PSV, psM, WEAR, LAND, MOBY, W27 } };
}
if (typeof module !== 'undefined') module.exports = makeLocations; else Object.assign(root.Engine, makeLocations(root.Engine));
})(this);
