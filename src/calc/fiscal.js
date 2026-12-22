/* Solde : la fiscalité d'une année. Pur, testé sous Node ; complète E.
   fiscal(S, y, t, o) rassemble ce que les placements ont rapporté dans l'année civile y, ce qui est imposable, ce qui a été prélevé à la
   source, les frais payés, et les cases de la déclaration où les retrouver. Montants en centimes, jours depuis 1970.
   o = { env(ligne) → enveloppe, fx(ligne) → change en euros de sa devise (défaut 1), val(compte) → valeur en centimes ou null,
         dep(compte) → versements nets en centimes ou null }.
   Règles : un livret réglementé est exonéré ; un PEA, un PER et une assurance vie ne sont pas imposés tant que rien n'en sort ; ailleurs,
   prélèvement forfaitaire (12,8 % d'impôt + prélèvements sociaux : 18,6 % depuis 2026, 17,2 % avant), pris à la source par une banque
   française sur les intérêts et les dividendes, jamais sur les plus-values. Une moins-value s'impute sur les plus-values des dix années
   suivantes. Un revenu compte l'année où il est versé. L'app estime ; l'imprimé fiscal (IFU) de la banque fait foi. */
(function (root) {
'use strict';
function makeFiscal(E) {
const IR = 0.128, NEW = 20454 /* 1er janvier 2026 */, LOG18 = 17532 /* 1er janvier 2018 */, FREE_ENV = { 'PEA': 1, 'PER': 1, 'Assurance vie': 1 }, r = Math.round;
/* prélèvements sociaux d'un revenu de placement au jour i (épargne logement et assurance vie : restés à 17,2 %) */
const psAt = (i, old) => old || i < NEW ? 0.172 : 0.186;
/* nature fiscale d'un livret l'année y : free (réglementé), tax (imposé chaque année), parts (comme un dividende), av, old (épargne logement
   ouverte avant 2018 : prélèvements sociaux seuls ; un PEL devient imposable passé ses douze ans, un CEL jamais). Brochure IR 2026, ligne 2TR */
function savKind(a, y) {
  const ty = E.SAVING_TYPES[a.type] || {}; if (a.type === 'av') return 'av'; if (a.type === 'parts') return 'parts'; if (!ty.tax) return 'free';
  const op = a.open || (a.start && a.start.i) || 0; return ty.group === 'log' && op < LOG18 && !(ty.pel && y != null && y - E.parts(op).y >= 12) ? 'old' : 'tax';
}
/* intérêts d'un livret versés dans l'année y : ceux comptés dans le solde, sinon calculés ; bruts, et la part réellement comptée */
function savInt(S, a, y) {
  if (!a.start) return null; const D0 = E.monthDay(y, 0, 1), D1 = E.monthDay(y, 11, 31), f = E.intFreq(a), P = [], ty = E.SAVING_TYPES[a.type] || {};
  if (a.type === 'parts') P.push(E.intPer('y', E.monthDay(y - 1, 5, 1), a));
  else if (f === 'e') { if (a.end >= D0 && a.end <= D1) P.push([a.start.i, a.end]); }
  else { let p = E.intPer(f === 'n' ? 'y' : f, D0, a); for (let n = 0; n < 12 && p[1] <= D1; n++) { P.push(p); p = E.intPer(f === 'n' ? 'y' : f, p[1] + 1, a); } }
  const list = E.savingOps(S, a, D1), got = list.filter(E.isInt); let gross = 0, net = 0, real = 0, n = 0;
  P.forEach(p => {
    if (p[1] <= a.start.i) return; const G = got.filter(o => { const q = E.intOf(a, o); return q[0] <= p[1] && q[1] >= p[0]; });
    if (G.length) { const v = G.reduce((s, o) => s + (o.bal != null ? Math.max(0, o.bal - E.savingAt(a, o.i - 1, list)) : o.amount), 0), x = E.taxAt(ty, p[1]); net += v; gross += v / (1 - x); real += v; n++; return; }
    const c = E.intCalc(a, p, list); gross += c.gross; net += c.net;
  });
  return { gross: r(gross), net: r(net), real: n > 0 && n === P.length, part: r(real) };
}
/* ventes d'une ligne, une par une : { i, sold (net de frais), cost, pv }, centimes d'euro */
function sales(h, k) {
  const L = (h.orders || []).slice().sort((a, b) => a.i - b.i), out = []; let prev = 0;
  L.forEach((o, n) => { const P = E.position(Object.assign({}, h, { orders: L.slice(0, n + 1) }), null, k); if (o.side !== 'buy') { const c = h.pruCur === 'EUR' ? 1 : o.fx != null ? o.fx : k, pv = P.realE - prev, sold = o.qty * o.price * c - (o.fees || 0) * c; out.push({ i: o.i, qty: o.qty, sold: r(sold * 100), pv: r(pv * 100), cost: r((sold - pv) * 100) }); } prev = P.realE; });
  return out;
}
/* moins-values des dix années d'avant encore à imputer au 1er janvier de l'année y ; nets : { année : plus ou moins-value nette } */
function carry(nets, y) {
  let L = []; Object.keys(nets).map(Number).filter(a => a < y).sort((a, b) => a - b).forEach(a => {
    L = L.filter(x => x.y >= a - 10); let v = nets[a]; if (v < 0) { L.push({ y: a, v: -v }); return; }
    for (const x of L) { const u = Math.min(x.v, v); x.v -= u; v -= u; } L = L.filter(x => x.v > 0);
  });
  return L.filter(x => x.y >= y - 10).reduce((s, x) => s + x.v, 0);
}
function fiscal(S, y, t, o) {
  o = o || {}; const env = o.env || (h => h.env || ''), kf = h => { const k = o.fx ? o.fx(h) : 1; return k == null ? 1 : k; }, yr = i => E.parts(i).y, D0 = E.monthDay(y, 0, 1), D1 = E.monthDay(y, 11, 31), inv = S.invest || {}, H = inv.holdings || [], acc = id => (inv.accounts || []).find(a => a.id === id) || {};
  /* intérêts */
  const int = (S.savings || []).map((a, k) => { const c = savInt(S, a, y); return c && c.gross > 0 ? Object.assign({ k, id: a.id, kind: savKind(a, y) }, c) : null; }).filter(Boolean);
  int.forEach(x => { const ty = E.SAVING_TYPES[S.savings[x.k].type] || {}; x.tax = x.gross - x.net; x.ir = x.kind === 'tax' || x.kind === 'parts' ? r(x.gross * IR) : 0; x.ps = x.tax - x.ir; x.log = ty.group === 'log'; });
  /* dividendes reçus dans l'année ; brut retrouvé s'il manque */
  const div = []; (inv.divs || []).filter(d => yr(d.i) === y).forEach(d => {
    const h = H.find(z => z.sym === d.sym && (z.acc || '') === (d.acc || '')) || H.find(z => z.sym === d.sym) || {}, e = env(h), x = E.divTax(e, d.ex || d.i), free = !!FREE_ENV[e], ab = !!acc(d.acc).abroad, g = d.g || r(d.a / (1 - x));
    let q = div.find(z => z.sym === d.sym && z.acc === (d.acc || '')); if (!q) div.push(q = { sym: d.sym, acc: d.acc || '', env: e, free, abroad: ab, g: 0, a: 0, n: 0 }); q.g += g; q.a += d.a; q.n++;
  });
  /* ventes */
  const sell = [], nets = {}; H.forEach((h, k) => { if (h.avId) return; const e = env(h), free = !!FREE_ENV[e]; sales(h, kf(h)).forEach(s => { if (!free) nets[yr(s.i)] = (nets[yr(s.i)] || 0) + s.pv; if (yr(s.i) === y) sell.push(Object.assign({ k, sym: h.sym, acc: h.acc || '', env: e, free }, s)); }); });
  sell.sort((a, b) => a.i - b.i);
  const pvN = nets[y] || 0, old = carry(nets, y), used = Math.min(old, Math.max(0, pvN));
  /* frais payés dans l'année, par compte : courtage des ordres, tenue de compte (un an, sauf si le compte s'ouvre après) */
  const fees = {}, fee = (id, e) => fees[id || e] = fees[id || e] || { id, env: e, court: 0, n: 0, keep: 0 };
  (inv.accounts || []).forEach(a => { if (a.open && yr(a.open) > y) return; const f = fee(a.id, a.env); f.keep = a.fee || 0; });
  H.forEach(h => { if (h.avId) return; (h.orders || []).filter(q => q.i && yr(q.i) === y).forEach(q => { const f = fee(h.acc || '', env(h)), k = h.pruCur === 'EUR' ? 1 : q.fx != null ? q.fx : kf(h); f.court += (q.fees || 0) * k * 100; f.n++; }); });
  const fl = Object.values(fees); fl.forEach(f => { f.court = r(f.court); f.tot = f.court + f.keep; });
  /* enveloppes : ce qui en est sorti dans l'année, leur ancienneté, et ce que coûterait une sortie complète aujourd'hui (PEA) */
  const envs = (inv.accounts || []).filter(a => !(a.open && yr(a.open) > y)).map(a => {
    const c = E.envClock(a.env, a.open, t, E.parts, E.monthDay), mv = (S.moves || []).filter(m => m.from === 'i:' + a.id && m.i >= D0 && m.i <= Math.min(D1, t)), out = mv.reduce((s, m) => s + m.amount, 0);
    const v = o.val ? o.val(a) : null, dp = o.dep ? o.dep(a) : null, gain = v != null && dp != null ? v - dp : null, rate = a.env !== 'PEA' ? null : c && c.done ? psAt(t) : IR + psAt(t);
    return { id: a.id, env: a.env, bank: a.bank || '', abroad: !!a.abroad, clock: c, out, early: a.env === 'PEA' && !!c && mv.some(m => m.i < c.at), val: v, dep: dp, gain, exit: gain != null && rate != null ? { rate, a: r(Math.max(0, gain) * rate) } : null };
  });
  /* versements sur un PER, à déduire du revenu : le montant noté pour l'année, ou les virements vers lui s'ils font plus */
  const per = (inv.accounts || []).filter(a => a.env === 'PER').reduce((s, a) => s + Math.max(a.y === y ? a.depY || 0 : 0, E.invIn ? E.invIn(S, Math.min(D1, t), 'i:' + a.id).filter(x => x.i >= D0).reduce((q, x) => q + x.a, 0) : 0), 0);
  const sum = (L, f) => L.reduce((s, x) => s + f(x), 0), Ti = int.filter(x => x.kind === 'tax'), Tp = int.filter(x => x.kind === 'parts'), Td = div.filter(x => !x.free), Tf = Td.filter(x => !x.abroad);
  const tr = sum(Ti, x => x.gross), dc = sum(Td, x => x.g) + sum(Tp, x => x.gross), src = tr + sum(Tp, x => x.gross) + sum(Tf, x => x.g);
  const box = { '2TR': tr, '2DC': dc, '2BH': src, '2CK': r(src * IR), '3VG': Math.max(0, pvN - used), '3VH': Math.max(0, -pvN), '6NS': per };
  const free = sum(int.filter(x => x.kind === 'free'), x => x.gross) + sum(int.filter(x => x.kind === 'av' || x.kind === 'old'), x => x.net), kept = sum(div.filter(x => x.free), x => x.a) + sum(sell.filter(x => x.free), x => x.pv);
  /* prélevé : à la source, dans l'année ; reste dû : l'impôt au forfait sur ce que personne n'a prélevé (plus-values, courtier étranger) */
  const taken = sum(int, x => x.tax) + sum(Tf, x => x.g - x.a), ab = sum(Td.filter(x => x.abroad), x => x.g), due = r((box['3VG'] + ab) * (IR + psAt(D0)));
  return { y, int, div, sell, fees: fl, feeTot: sum(fl, f => f.tot), envs, per, box, pv: { net: pvN, old, used, left: old - used + Math.max(0, -pvN) }, taxable: tr + dc + box['3VG'], free, kept, taken, due, abroad: envs.some(e => e.abroad), early: envs.some(e => e.early), over: t > D1 };
}
/* Forfait ou barème (case 2OP), impôt sur le revenu seul : forfait 12,8 % ; barème : tranche tmi (0,11…), dividendes comptés pour 60 %,
   6,8 points de CSG déductibles sur les intérêts et les dividendes. Ordre de grandeur : l'option vaut pour tous les revenus de l'année. */
function pfuOrBar(F, tmi) {
  const i = F.box['2TR'], d = F.box['2DC'], p = F.box['3VG'], pfu = r((i + d + p) * IR), bar = r(Math.max(0, i + d * 0.6 + p - (i + d) * 0.068) * tmi);
  return { pfu, bar, gain: pfu - bar };
}
/* L'année montrée d'abord : celle à déclarer jusqu'à la mi-juin, sinon l'année en cours. Printemps : du 1er avril au 10 juin. */
const fiscYear = t => { const p = E.parts(t); return p.m < 5 || (p.m === 5 && p.d <= 15) ? p.y - 1 : p.y; };
const fiscSpring = t => { const p = E.parts(t); return p.m === 3 || p.m === 4 || (p.m === 5 && p.d <= 10); };
return { fiscal, pfuOrBar, fiscYear, fiscSpring, fiscCarry: carry, savKind };
}
if (typeof module !== 'undefined') module.exports = makeFiscal; else Object.assign(root.Engine, makeFiscal(root.Engine));
})(this);
