/* Solde : une voiture, l'acheter ou la louer, et suivre sa location. Pur, testé sous Node (test/voiture.js).
   st.car : { C: [comparaisons], L: [locations suivies] }.
   Un contrat (c) : { f (premier loyer ; absent : comme les autres), a (loyer par mois), n (durée en mois : le premier loyer, puis n - 1 loyers), dep (dépôt de
     garantie, rendu à la fin), o (option d'achat, LOA), fee (remise en état comptée à la fin), km (compris, par an), kp (centimes par kilomètre en trop ; absent :
     KP), svc (ce que l'entretien ou l'assurance compris vaudraient, par an) }.
   Une comparaison : { id, name, v (prix de la voiture), occ (d'occasion), km (les vôtres, par an), res: { n, v } (revente estimée au bout de n mois), pl (taux de
     l'argent placé, en %), H (mois gardée), sg: { k, id } (signée : la façon, et la location ou le bien qui en est né), k: { cash: true, cr: { ap (apport), r (TAEG), n (mensualités) }, loa: contrat, lld: contrat } } ; une façon absente
     n'est pas comparée.
   Une location suivie : un contrat, plus { id, kind: 'loa' | 'lld', name, i (jour de livraison), v, occ, res, k0 (compteur ce jour-là), odo: [{ i, k }] (relevés),
     rule (son loyer dans Chaque mois), out: { i, how: 'back' | 'buy', p (prix payé, achetée) } (finie) }.
   Règles : une seule mesure pour les quatre façons, sur la même durée : tout ce qui sort, moins ce qui revient à la fin (revente, dépôt), plus ce que cet argent
   aurait rapporté placé ; carburant, entretien et assurance sont les mêmes partout, donc hors du compte, sauf compris dans un loyer, où ils viennent en moins ; un
   contrat plus court que la durée choisie est renouvelé aux mêmes conditions, ou la voiture achetée à la fin (LOA) : la moins chère des deux. Chaque poste est
   arrondi à l'euro, et le coût est leur somme : ce qui s'affiche s'additionne.
   Perte de valeur au départ : 20 % la première année d'une neuve, puis 15 % par an, comme la simulation de La finance pour tous (relue le 27 déc. 2026), qui compte
   aussi 0,11 € par kilomètre en trop (KP). Remboursement en avance d'un crédit : 1 % au plus (0,5 % à moins d'un an de la fin), au-delà de 10 000 €
   (service-public.gouv.fr, F2440). Taux moyens (AVG, AVG_LOA) : ceux du 3e trimestre 2026, Banque de France, taux d'usure du 4e trimestre, relus le 27 déc. 2026 ;
   à relire chaque trimestre. L'échéance reliée à une location s'arrête avec le contrat : aucun loyer n'est compté après.
   Dépend de E (engine.js : parts, monthDay, ruleStop, ruleEnd). Montants en centimes, jours depuis 1970, durées en mois. */
(function (root) {
'use strict';
function makeVoiture(E) {
const LOSS1 = .2, LOSS = .15, KP = 11, AVG = [[600000, 6.42], [300000, 11.82], [0, 17.7]], AVG_LOA = 8.24, sum = L => L.reduce((s, v) => s + v, 0), addM = (i, k) => { const p = E.parts(i); return E.monthDay(p.y, p.m + k, p.d); };
/* un taux annuel effectif (TAEG, livret) ramené au mois */
const rateM = r => Math.pow(1 + r / 100, 1 / 12) - 1;
/* le TAEG moyen d'un crédit de a, d'après sa tranche : plus de 6 000 €, de 3 000 à 6 000 €, jusqu'à 3 000 € */
const carAvg = a => AVG.find(([m]) => a > m || !m)[1];
/* la mensualité d'un crédit au TAEG r */
const carPay = (a, r, n) => { const i = rateM(r); return !(n > 0) ? 0 : i ? Math.round(a * i / (1 - Math.pow(1 + i, -n))) : Math.round(a / n); };
/* part de la valeur qui reste après m mois, sans estimation */
const keep = (m, occ) => occ ? Math.pow(1 - LOSS, m / 12) : m <= 12 ? Math.pow(1 - LOSS1, m / 12) : (1 - LOSS1) * Math.pow(1 - LOSS, (m - 12) / 12);
/* La valeur de revente après m mois, aux 50 € près. Une revente estimée (res) donne son rythme à toute la courbe, qui passe par elle. */
function carVal(x, m) {
  const r = x.res, near = v => Math.round(v / 5000) * 5000; if (!(m > 0)) return x.v; if (!r || !(r.n > 0)) return near(x.v * keep(m, x.occ)); if (m === r.n) return Math.min(x.v, r.v);
  const p = Math.max(.01, Math.min(1, r.v / x.v)), k = p === 1 ? 0 : Math.log(p) / Math.log(keep(r.n, x.occ)); return near(x.v * Math.pow(keep(m, x.occ), k));
}
/* les loyers d'un contrat : le premier, puis nb loyers égaux */
const carRents = c => { const f = c.f == null ? c.a : c.f, nb = Math.max(0, c.n - 1); return { f, nb, all: f + nb * c.a }; };
/* les kilomètres au-delà du forfait, sur tout le contrat, pour km par an */
const carOver = (c, km) => { const k = c.km == null || km == null ? 0 : Math.max(0, Math.round((km - c.km) * c.n / 12)); return { k, a: Math.round(k * (c.kp == null ? KP : c.kp)) }; };
/* le crédit : mensualité, reste dû après H mois, indemnité pour le solder ce jour-là */
function carLoan(x, H) {
  const c = x.k.cr, a = Math.max(0, x.v - (c.ap || 0)), i = rateM(c.r), m = carPay(a, c.r, c.n), nb = Math.min(c.n, H); let left = a, paid = 0; for (let k = 1; k <= nb; k++) { const p = k === c.n ? Math.round(left * (1 + i)) : Math.min(m, Math.round(left * (1 + i))); left = Math.round(left * (1 + i)) - p; paid += p; }
  const rest = c.n - H, fine = left > 1000000 ? Math.min(Math.round(left * (rest > 12 ? .01 : .005)), Math.max(0, m * rest - left)) : 0; return { a, m, nb, paid, left, fine, cost: Math.max(0, m * c.n - a) };
}
/* le taux que cache une LOA achetée à la fin, en % par an : celui du crédit qui donnerait les mêmes versements ; null sans option d'achat */
function carRate(c, v) {
  if (c.o == null || !(v > 0) || !(c.n > 1)) return null; const R = carRents(c), dep = c.dep || 0, s = (c.svc || 0) / 12, at = i => { let p = R.f + dep - s; for (let j = 1; j < c.n; j++) p += (c.a - s) / Math.pow(1 + i, j); return p + (c.o - dep) / Math.pow(1 + i, c.n) - v; };
  let lo = -.02, hi = .05; if (at(lo) < 0 || at(hi) > 0) return null; for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (at(m) > 0) lo = m; else hi = m; } return (Math.pow(1 + (lo + hi) / 2, 12) - 1) * 100;
}
/* la durée la plus courte où tout se compare : celle du plus long contrat */
const carMin = x => Math.max(12, ...['loa', 'lld'].map(k => x.k[k] ? x.k[k].n : 0));
/* Une façon, sur H mois : { k, own (à vous à la fin), up (le premier jour), mo et nb (par mois, combien de fois), L (les postes), cost, pm (par mois), ren (combien
   de contrats de suite), over (les kilomètres en trop d'un contrat) } */
function carWay(x, k, H, pl) {
  const i = rateM(pl || 0), F = [], L = {}, put = (q, m, a) => { if (!a) return; L[q] = (L[q] || 0) + a; F.push([m, a]); }, val = carVal(x, H);
  const end = o => { L.lost = sum(F.map(([m, a]) => a * (Math.pow(1 + i, H - m) - 1))); Object.keys(L).forEach(q => { L[q] = Math.round(L[q] / 100) * 100; if (!L[q]) delete L[q]; }); const cost = sum(Object.values(L)); return Object.assign({ k, H, L, cost, pm: Math.round(cost / H) }, o); };
  if (k === 'cash') { put('price', 0, x.v); put('back', H, -val); return end({ own: true, up: x.v, mo: 0, nb: 0 }); }
  if (k === 'cr') { const c = x.k.cr, P = carLoan(x, H); put('ap', 0, c.ap || 0); for (let j = 1, s = 0; j <= P.nb; j++) { const p = j === P.nb ? P.paid - s : P.m; s += p; put('pays', j, p); } put('left', H, P.left); put('fine', H, P.fine); put('back', H, -val); return end({ own: true, up: c.ap || 0, mo: P.m, nb: c.n, loan: P }); }
  const c = x.k[k === 'lld' ? 'lld' : 'loa'], R = carRents(c), dep = c.dep || 0, svc = (c.svc || 0) / 12, o = { up: R.f + dep, mo: c.a, nb: R.nb, dep, c }; if (H < c.n) return null;
  if (k === 'buy') { /* LOA, achetée au bout */ if (c.o == null) return null; put('first', 0, R.f); if (dep) F.push([0, dep], [c.n, -dep]); for (let j = 1; j < c.n; j++) put('rents', j, c.a); put('opt', c.n, c.o); if (svc) for (let j = 0; j < c.n; j++) put('svc', j, -svc); put('back', H, -val); return end(Object.assign(o, { own: true, ren: 1 })); }
  /* rendue, puis renouvelée : les contrats entiers à leur date, le dernier au prorata, étalé */
  const ov = carOver(c, x.km), one = R.all + ov.a + (c.fee || 0); let s = 0;
  for (; s + c.n <= H; s += c.n) { put('first', s, R.f); if (dep) F.push([s, dep], [s + c.n, -dep]); for (let j = 1; j < c.n; j++) put('rents', s + j, c.a); put('over', s + c.n, ov.a); put('fee', s + c.n, c.fee || 0); }
  if (s < H) { const n = H - s, q = n / c.n; L.first = (L.first || 0) + R.f * q; L.rents = (L.rents || 0) + R.nb * c.a * q; if (ov.a) L.over += ov.a * q; if (c.fee) L.fee += c.fee * q; for (let j = 0; j < n; j++) F.push([s + j, one * q / n]); if (dep) F.push([s, dep], [H, -dep]); }
  if (svc) for (let j = 0; j < H; j++) put('svc', j, -svc); return end(Object.assign(o, { own: false, over: ov, ren: H / c.n }));
}
/* Les façons comparées, de la moins chère à la plus chère. Une LOA y est une fois, au mieux de ses deux fins (alt : l'autre). own et rent : la meilleure façon d'être
   propriétaire, la meilleure de louer ; even : la revente en dessous de laquelle louer devient moins cher ; gap : l'écart entre les deux premières ; wear : ce que
   la voiture perd de valeur, quelle que soit la façon. */
function carCmp(x, H, pl) {
  const W = ['cash', 'cr', 'buy', 'back', 'lld'].filter(k => k === 'buy' || k === 'back' ? x.k.loa : x.k[k]).map(k => carWay(x, k, H, pl)).filter(Boolean), low = L => L.slice().sort((a, b) => a.cost - b.cost)[0] || null, own = low(W.filter(w => w.own)), rent = low(W.filter(w => !w.own));
  const loa = W.filter(w => w.k === 'buy' || w.k === 'back'), best = low(loa), A = W.filter(w => !loa.includes(w)).concat(best ? [Object.assign({}, best, { alt: loa.find(w => w !== best) || null })] : []).sort((a, b) => a.cost - b.cost), val = carVal(x, H);
  return { H, val, wear: x.v - val, A, own, rent, gap: A.length > 1 ? A[1].cost - A[0].cost : 0, even: own && rent ? val + own.cost - rent.cost : null };
}
/* Le coût par mois selon la durée, de la fin du plus long contrat à 10 ans : [{ H, own, rent }] ; own : la meilleure façon d'acheter, rent : la meilleure de louer.
   cross : la première durée où acheter devient, et reste, moins cher ; 0 s'il l'est toujours, null s'il ne l'est jamais, ou s'il n'y a rien à comparer. */
function carLine(x, pl) {
  const P = [], a = carMin(x); for (let H = a; H <= 120; H = H % 3 ? H + 3 - H % 3 : H + 3) { const C = carCmp(x, H, pl); P.push({ H, own: C.own ? C.own.pm : null, rent: C.rent ? C.rent.pm : null }); }
  const B = P.filter(p => p.own != null && p.rent != null); let cross = null; if (B.length) { let k = B.length; while (k > 0 && B[k - 1].own <= B[k - 1].rent) k--; cross = k === B.length ? null : k === 0 ? 0 : B[k].H; } return { P, cross };
}
/* ---------- une location suivie ---------- */
/* les jours des loyers après le premier : celui de l'échéance reliée, sinon celui de la livraison */
function leaseDays(st, l) { const r = l.rule && (st.monthly || []).find(q => q.id === l.rule), d = r ? r.day : E.parts(l.i).d, p = E.parts(l.i), D = []; for (let k = 0; D.length < l.n - 1 && k < l.n + 2; k++) { const i = E.monthDay(p.y, p.m + k, d); if (i > l.i) D.push(i); } return D; }
const leaseLast = l => addM(l.i, l.n), months = (a, b) => Math.max(0, Math.round((b - a) / 30.4375));
/* Où en est une location le jour t : loyers payés et à payer, kilomètres faits et permis, ce que coûte chaque fin. */
function leaseAt(st, l, t) {
  const end = leaseLast(l), D = leaseDays(st, l), R = carRents(l), on = t >= l.i, paid = D.filter(i => i <= t).length, left = D.length - paid, days = Math.max(1, end - l.i);
  const all = l.km == null ? null : Math.round(l.km * l.n / 12), O = (l.odo || []).filter(q => q.i <= t).sort((a, b) => a.i - b.i), z = O[O.length - 1], k0 = l.k0 || 0, done = z ? Math.max(0, z.k - k0) : null, d = z ? z.i - l.i : 0, pace = z && d >= 14 ? done / d : null;
  const now = pace == null ? done : Math.round(done + pace * Math.max(0, Math.min(t, end) - z.i)), proj = pace == null ? null : Math.round(done + pace * Math.max(0, end - z.i)), over = proj == null || all == null ? null : Math.max(0, proj - all), fine = over == null ? 0 : Math.round(over * (l.kp == null ? KP : l.kp)), mo = Math.max(0, (end - t) / 30.4375);
  const val = l.v > 0 ? carVal(l, l.n) : null, buy = l.kind === 'loa' && l.o != null ? { o: l.o, pay: l.o - (l.dep || 0), val, win: val == null ? null : val - l.o } : null;
  return { end, on, over: !!l.out || t >= end, out: l.out ? l.out.i : end, D, first: R.f, paid, left, due: left * l.a, next: D.find(i => i > t) || null, spent: (on ? R.f : 0) + paid * l.a, all: R.all, share: on ? Math.min(1, (t - l.i) / days) : 0, mo,
    km: { all, done, now, at: z ? z.i : null, may: all == null ? null : Math.round(all * Math.min(1, Math.max(0, (t - l.i) / days))), pace, proj, over, fine, spare: over === 0 && all != null ? all - proj : 0, per: all == null || now == null || !(mo > .5) ? null : Math.max(0, Math.round((all - now) / mo)) },
    back: fine + (l.fee || 0) - (l.dep || 0), buy };
}
/* le jour t est-il celui d'un rappel : 3 mois avant la fin, 1 mois avant, ou le jour même (0) ? null sinon, ou si elle est finie */
const leaseSoon = (l, t) => { const k = l.out ? -1 : [3, 1, 0].findIndex(m => addM(leaseLast(l), -m) === t); return k < 0 ? null : [3, 1, 0][k]; };
/* la comparaison devenue contrat : une location suivie, prête à dater */
const leaseOf = (x, k) => Object.assign({}, x.k[k], { kind: k, name: x.name || '', v: x.v, occ: !!x.occ, k0: 0, odo: [], rule: '' }, x.res ? { res: x.res } : {});
/* l'échéance reliée s'arrête avec le contrat, au dernier loyer (ou au jour où la voiture a été rendue) ; open : le lien est défait, elle court à nouveau */
function leaseRule(st, l, open) {
  const r = l.rule && (st.monthly || []).find(q => q.id === l.rule); if (!r) return null; const D = leaseDays(st, l), last = D.length ? D[D.length - 1] : l.i;
  return l.out ? E.ruleStop(r, Math.min(l.out.i, last)) : E.ruleEnd(r, open ? null : last);
}
/* La fin d'un contrat, le jour i : rendue ('back') ou achetée ('buy') au prix v, option comprise. Achetée, elle devient un bien, à sa valeur du moment. Modifie st et l,
   rend le bien. */
function leaseEnd(st, l, i, how, v, id) {
  l.out = how === 'buy' ? { i, how, p: v } : { i, how }; leaseRule(st, l); if (how !== 'buy') return null; const worth = l.v > 0 ? carVal(l, months(l.i, i)) : 0, g = { id, kind: 'car', name: l.name || '', i, v, part: 100, loss: 15 };
  if (worth > 0 && worth !== v) g.est = [{ i, v: worth }]; st.goods = (st.goods || []).concat(g); return g;
}
/* Une sauvegarde abîmée ou écrite ailleurs : une ligne sans son prix, son loyer ou sa durée disparaît, un champ illisible s'efface. */
function carSafe(st) {
  const obj = v => !!v && typeof v === 'object' && !Array.isArray(v), pos = v => typeof v === 'number' && v >= 0 && v < 1e12, int = v => Number.isInteger(v), str = v => typeof v === 'string', drop = (o, L) => L.forEach(([k, f]) => { if (o[k] != null && !f(o[k])) delete o[k]; });
  const len = v => int(v) && v >= 1 && v <= 240, day = v => int(v) && v > 0 && v < 60000, deal = c => obj(c) && pos(c.a) && len(c.n), clean = c => drop(c, [['f', pos], ['dep', pos], ['o', pos], ['fee', pos], ['km', pos], ['kp', pos], ['svc', pos]]), res = o => { if (o.res != null && !(obj(o.res) && len(o.res.n) && pos(o.res.v))) delete o.res; };
  if (!obj(st) || st.car === undefined) return st; if (!obj(st.car)) { delete st.car; return st; } const c = st.car, list = v => Array.isArray(v) ? v : [], ok = o => obj(o) && str(o.id) && !!o.id;
  c.C = list(c.C).filter(x => ok(x) && pos(x.v) && x.v > 0 && obj(x.k)); c.C.forEach(x => { drop(x, [['name', str], ['km', pos], ['pl', v => pos(v) && v <= 30], ['H', len], ['sg', o => obj(o) && ['cash', 'cr', 'loa', 'lld'].includes(o.k) && str(o.id)]]); res(x); const k = x.k; if (k.cr != null && !(obj(k.cr) && len(k.cr.n) && pos(k.cr.r) && k.cr.r < 100)) delete k.cr; else if (k.cr) drop(k.cr, [['ap', pos]]); ['loa', 'lld'].forEach(q => { if (k[q] != null && !deal(k[q])) delete k[q]; else if (k[q]) clean(k[q]); }); });
  c.C = c.C.filter(x => ['cash', 'cr', 'loa', 'lld'].some(k => x.k[k])); c.L = list(c.L).filter(l => ok(l) && deal(l) && day(l.i) && (l.kind === 'loa' || l.kind === 'lld'));
  c.L.forEach(l => { clean(l); res(l); drop(l, [['name', str], ['v', pos], ['k0', pos], ['rule', str], ['out', o => obj(o) && day(o.i) && (o.how === 'back' || o.how === 'buy')]]); if (l.out) drop(l.out, [['p', pos], ['g', str]]); l.odo = list(l.odo).filter(q => obj(q) && day(q.i) && pos(q.k)); }); return st;
}
return { CAR_KP: KP, CAR_LOA: AVG_LOA, carAvg, carPay, carVal, carRents, carOver, carLoan, carRate, carMin, carWay, carCmp, carLine, leaseDays, leaseLast, leaseSoon, leaseAt, leaseOf, leaseRule, leaseEnd, carSafe };
}
if (typeof module !== 'undefined') module.exports = makeVoiture; else Object.assign(root.Engine, makeVoiture(root.Engine));
})(this);
