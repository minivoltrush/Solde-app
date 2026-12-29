/* Solde : moteur du reste à vivre (opérations, paies, projection, saisie de soldes, plan des notifications, semaine, cycle). Pur.
   Montants en centimes, dates en jours depuis 1970 (UTC). L'épargne et la Bourse sont dans epargne.js et bourse.js, réunies dans E. */
(function (root) {
'use strict';
const DAY = 864e5;
const toDay = s => { const [y, m, d] = s.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / DAY); };
const iso = n => new Date(n * DAY).toISOString().slice(0, 10);
const parts = n => { const d = new Date(n * DAY); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), wd: (d.getUTCDay() + 6) % 7 }; };
const monthDay = (y, m, d) => Math.round(Date.UTC(y, m, Math.min(d, new Date(Date.UTC(y, m + 1, 0)).getUTCDate())) / DAY);
const cents = v => Math.round(v * 100);
const sum = a => a.reduce((t, v) => t + v, 0);
const copy = o => JSON.parse(JSON.stringify(o));
const mkey = i => { const p = parts(i); return p.y * 12 + p.m; };

function blank(today) {
  return { app: 'solde', v: 2, anchor: today, banks: [], monthly: [], extras: [], over: {}, tripV: 1, realV: 1, history: [],
    pay: { day: 27, salary: 0, list: [] }, daily: { on: true, amount: 1300 },
    notif: { on: false, hour: 20, minute: 0, weekly: false, low: 10000, kinds: { rav: true, soon: true, low: true, cycle: true } },
    invest: { holdings: [], cache: {}, remindDay: 0 }, savings: [], saving: 0, cycles: {}, settings: { hidden: false } };
}
/* comptes comptés dans le total : tous, sauf une carte prépayée marquée hors budget (simple rappel de son solde) */
const counted = b => !(b.kind === 'wallet' && b.out);
const total = st => sum(st.banks.filter(counted).map(b => b.balance));
/* montant du quotidien d'un jour : celui de la semaine s'il a été posé (semaine personnalisée ou calculée), sinon le montant habituel */
const weekMon = i => i - (i + 3) % 7;
/* Réglages d'un voyage ou d'un projet. « Je pars » : ses jours se partagent son budget, qui remplace le quotidien. « Je reste » (tr.home) : le
   quotidien continue, le budget est à part. « Sur mesure » (tr.adv, sauf tr.adv.off) :
   life : la vie de tous les jours, 'hab' (comme d'habitude, hors du projet), 'own' (un montant pour ces jours, pris dans le budget) ou 'share'
     (ce qui reste, partagé) ; per : montant par jour, we : celui du week-end, days : { jour : montant } d'un jour à part ;
   big : une dépense notée, 'day' (prise sur son jour), 'split' (répartie sur tous les jours) ou 'apart' (hors des jours) ; e.sp : pour elle seule ;
   real : la vraie dépense compte (tr.use, tirée des saisies par history.js) ; carry : report d'un jour à l'autre ; keep : marge hors du partage ;
   now : mis de côté dès maintenant ; sav : le reste proposé à l'épargne une fois fini. « Je pars » compte aussi la vraie dépense. */
const tripAdv = tr => tr.adv && !tr.adv.off ? tr.adv : null;
const tripLife = tr => { const a = tripAdv(tr); return a ? a.life : tr.home ? 'hab' : 'share'; };
const tripStay = tr => tripLife(tr) === 'hab';
const tripReal = tr => !tripStay(tr) && !!tr.use && (!tripAdv(tr) || !!tr.adv.real);
/* le projet du jour i qui remplace le quotidien ; un projet où il continue n'est jamais rendu ici */
const tripAt = (st, i) => i == null ? null : (st.trips || []).find(t => i >= t.start && i <= t.end && !tripStay(t)) || null;
/* Le quotidien selon le jour (st.daily.wd = { on, auto, P : [{ i : lundi, w : [7 poids, lundi d'abord] }] }, calc/selon-le-jour.js). Le montant par
   jour reste une moyenne : chaque semaine en partage sept fois la valeur selon les poids en vigueur à son lundi (la dernière répartition posée ce
   lundi-là ou avant ; aucune : chaque jour vaut pareil). wdOf : ces poids, ou null. wdSplit : les sept montants, en euros entiers, les centimes sur
   le jour le plus gros ; leur somme fait sept fois la moyenne, au centime. wdShare : la part du jour i, 1 en moyenne. wdAt : le montant du jour i
   pour une moyenne a. Les poids ne sont jamais modifiés sur place : wdSplit garde son dernier résultat. */
const wdOf = (st, i) => { const W = st.daily && st.daily.wd; if (!W || !W.on || i == null) return null; const P = Array.isArray(W.P) ? W.P : [], m = weekMon(i); for (let k = P.length - 1; k >= 0; k--) if (P[k] && P[k].i <= m) return Array.isArray(P[k].w) && P[k].w.length === 7 ? P[k].w : null; return null; };
let wdC = { a: null, w: null, r: null };
function wdSplit(a, w) {
  if (wdC.a === a && wdC.w === w) return wdC.r; const s = w.reduce((x, y) => x + y, 0), T = 7 * a; let r;
  if (!(s > 0) || !(a > 0) || w.every(x => x === w[0])) r = w.map(() => a);
  else {
    const X = w.map(x => T * x / s / 100), R = X.map(Math.floor), by = X.map((x, k) => [x - R[k], k]).sort((p, q) => q[0] - p[0] || p[1] - q[1]);
    for (let left = Math.floor(T / 100) - R.reduce((x, y) => x + y, 0), k = 0; left > 0; left--, k = (k + 1) % 7) R[by[k][1]]++;
    r = R.map(x => x * 100); r[R.indexOf(Math.max(...R))] += T % 100;
  }
  wdC = { a, w, r }; return r;
}
const wdShare = (st, i) => { const w = wdOf(st, i), s = w ? w.reduce((x, y) => x + y, 0) : 0; return s > 0 ? 7 * w[(i + 3) % 7] / s : 1; };
const wdAt = (st, i, a) => { const w = wdOf(st, i); return w ? wdSplit(a, w)[(i + 3) % 7] : a; };
/* dailyAvg : le montant par jour en vigueur le jour i (celui de sa semaine, sinon l'habituel ; 0 sans quotidien ou dans un projet qui le remplace) ;
   dailyOf : ce que ce jour-là compte vraiment, selon le jour */
const dailyAvg = (st, i) => { if (!st.daily.on) return 0; if (tripAt(st, i)) return 0; const w = i != null && st.weekDly && st.weekDly[weekMon(i)]; return w && w.a != null ? w.a : st.daily.amount; };
const dailyOf = (st, i) => wdAt(st, i, dailyAvg(st, i));

/* Paies : dates connues, puis le jour habituel chaque mois (supposé) */
function normPay(st) { if (st.pay.dates) { st.pay.list = st.pay.dates.map(i => ({ i, amount: st.pay.salary })); delete st.pay.dates; } return st; }
/* Une sauvegarde venue d'ailleurs (fichier, Drive, PC). Ses textes libres (FREE) passent par esc() à l'affichage ; tout le reste (identifiants, clés, types, jours) est écrit par l'app
   et n'a jamais besoin de < ni de " : ils y deviennent ‹ et ”, partout pareil, si bien qu'un identifiant et ses références restent égaux, et que rien ne peut s'écrire dans une page. */
const FREE = { name: 1, label: 1, l: 1, note: 1, lab: 1, bank: 1, done: 1, late: 1, early: 1, text: 1 }, safeS = s => s.replace(/</g, '‹').replace(/"/g, '”');
function safeIn(x, k) {
  if (typeof x === 'string') return FREE[k] ? x : safeS(x); if (!x || typeof x !== 'object') return x; if (Array.isArray(x)) return x.map(v => safeIn(v, k));
  const o = {}; Object.keys(x).forEach(q => { if (q !== '__proto__') o[safeS(q)] = safeIn(x[q], q); }); return o;
}
/* Jours ouvrés : ni samedi, ni dimanche, ni jour férié français */
const HOL = {};
/* dimanche de Pâques */
function easterOf(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return monthDay(y, mo - 1, da);
}
function holidays(y) {
  if (HOL[y]) return HOL[y];
  const easter = easterOf(y);
  return HOL[y] = new Set([[0, 1], [4, 1], [4, 8], [6, 14], [7, 15], [10, 1], [10, 11], [11, 25]].map(([mm, dd]) => monthDay(y, mm, dd)).concat([easter + 1, easter + 39, easter + 50]));
}
function workday(i) { const w = (i + 4) % 7; return w !== 0 && w !== 6 && !holidays(parts(i).y).has(i); }
function toWorkday(i, dir) { while (!workday(i)) i += dir; return i; }
const wdOn = st => !!(st.settings && st.settings.workdays);
/* Paie des agents de l'État (S.pay.status = 'etat') : le calendrier de la DGFiP suit une règle stable, vérifiée sur 2026 et 2027 :
   le 3e jour ouvré avant la fin du mois (lundi à vendredi, hors jours fériés), et en décembre le 22, ou le jour ouvré d'avant.
   Dates prévisionnelles, comme celles publiées chaque automne ; une paie confirmée dans S.pay.list l'emporte toujours. */
function payEtat(y, m) {
  if (m === 11) return toWorkday(monthDay(y, 11, 22), -1);
  let i = monthDay(y, m + 1, 1) - 1, n = 0;
  for (;; i--) if (workday(i) && ++n === 3) return i;
}
/* jour de paie supposé du mois m (0-11) de l'année y : calendrier de l'État, sinon le jour habituel (ramené au jour ouvré d'avant si l'option est cochée) */
const payOn = (st, y, m) => st.pay.status === 'etat' ? payEtat(y, m) : (i => wdOn(st) ? toWorkday(i, -1) : i)(monthDay(y, m, st.pay.day));
/* Les paies : celles de la liste (confirmées : reçues, « Prochaine paie » saisie à la mise à jour, paies confirmées dans Réglages) font le
   calendrier jusqu'à la dernière ; après elle, une paie supposée par mois (payOn), à plus de 12 jours de la dernière confirmée : paie avancée
   au 24 (pas de seconde paie le 27), paie du 2 janvier reçue le 30 décembre, paie de novembre arrivée le 3 décembre (celle du 27 décembre
   reste due). Au moins une paie supposée après la dernière confirmée, même lointaine (summary veut la paie et la suivante). */
const nearPay = (L, j) => L.some(i => Math.abs(i - j) <= 12);
function paydays(st, until) {
  normPay(st);
  const list = st.pay.list.slice().sort((a, b) => a.i - b.i).map(p => ({ i: p.i, amount: p.amount, assumed: false }));
  const last = list.length ? list[list.length - 1].i : -Infinity, amt = list.length ? list[list.length - 1].amount : st.pay.salary;
  for (let k = list.length ? mkey(last) : mkey(st.anchor); ; k++) {
    const i = monthDay(Math.floor(k / 12), k % 12, st.pay.day);
    if (i > until + 70 && i > last + 40) break;
    const j = payOn(st, Math.floor(k / 12), k % 12);
    if (j > last + 12) list.push({ i: j, amount: amt, assumed: true, wd: st.pay.status !== 'etat' && j !== i });
  }
  return list;
}

/* Montant d'une échéance régulière dans le temps : journal daté r.amts = [{ i, a }] (a à partir du jour nominal i), le premier sans limite.
   Un loyer ou un abonnement qui change garde son ancien montant pour les échéances d'avant : l'historique, les virements vers l'épargne et
   les bilans ne sont pas réécrits. Les règles d'avant ce journal n'ont qu'un r.change (ancien montant et jour du changement) : relu ici. */
function amtLog(r) {
  if (r.amts && r.amts.length) return r.amts;
  return r.change && r.change.from !== r.amount ? [{ i: 0, a: r.change.from }, { i: r.change.i, a: r.amount }] : [{ i: 0, a: r.amount }];
}
function amtAt(r, i) { let a = r.amount; amtLog(r).forEach(e => { if (e.i <= i) a = e.a; }); return a; }
/* Nouveau montant a à partir du jour nominal from : les entrées d'après sont remplacées, deux montants égaux de suite fusionnés. Modifie r. */
function amtSet(r, from, a) {
  const L = amtLog(r).filter(e => e.i < from).concat({ i: from, a }).filter((e, k, X) => !k || e.a !== X[k - 1].a);
  L[0] = { i: 0, a: L[0].a }; r.amts = L; r.amount = L[L.length - 1].a; delete r.change; return r;
}
/* Périodes d'une échéance régulière : r.per = [{ from, to, day, every, mk }] (jours nominaux ; to null : en cours). Arrêter, reprendre,
   changer de jour ou de fréquence ajoutent une borne datée : les échéances d'avant gardent leur date, et l'épargne versée reste versée.
   Sans r.per (règles d'avant) : une période ouverte depuis r.from, ou aucune si la règle était coupée (r.on false : jamais comptée).
   r.on, r.day, r.every et r.mk restent ceux de la dernière période (affichage, totaux). */
function segs(r) { return r.per || (r.on === false ? [] : [Object.assign({ from: r.from || 0, to: null, day: r.day, every: r.every || 1, mk: r.mk || 0 }, r.ap ? { ap: 1 } : {})]); }
const ruleActive = r => { const G = segs(r); return !!G.length && G[G.length - 1].to == null; };
/* en cours le jour t : sans fin, ou avec une fin prévue plus tard (le dernier loyer d'une voiture) */
const ruleLive = (r, t) => { const G = segs(r), g = G[G.length - 1]; return !!g && (g.to == null || g.to > t); };
const mStart = i => { const p = parts(i); return monthDay(p.y, p.m, 1); };
/* arrêt : dernière échéance gardée au jour nominal to, plus tôt que la fin prévue s'il y en avait une (une période vide disparaît) */
function ruleStop(r, to) { const G = segs(r).map(g => Object.assign({}, g)), g = G[G.length - 1]; if (g && (g.to == null || g.to > to)) { if (to >= g.from) g.to = to; else G.pop(); } r.per = G; r.on = false; return r; }
/* la fin prévue de la période en cours : son dernier jour nominal, ou null, sans fin ; une fin d'avant son début ne change rien */
function ruleEnd(r, to) { const G = segs(r).map(g => Object.assign({}, g)), g = G[G.length - 1]; if (!g || (to != null && to < g.from)) return r; g.to = to; r.per = G; r.on = to == null; return r; }
/* reprise : nouvelle période à partir du jour nominal from, au jour et à la fréquence actuels */
function ruleResume(r, from) { const G = segs(r).map(g => Object.assign({}, g)); if (G.length && G[G.length - 1].to == null) return r; G.push(Object.assign({ from, to: null, day: r.day, every: r.every || 1, mk: r.mk || 0 }, r.ap ? { ap: 1 } : {})); r.per = G; r.on = true; return r; }
/* nouveau jour ou nouvelle fréquence à partir de l'échéance from : l'ancienne période s'arrête à la fin du mois d'avant (jamais deux échéances le même mois) ;
   la fin prévue reste */
function ruleShape(r, from, sh) {
  const G = segs(r).map(g => Object.assign({}, g)), g = G[G.length - 1], end = mStart(from) - 1, to = g && g.to != null && g.to >= from ? g.to : null;
  if (g && (g.to == null || to != null)) { if (end >= g.from) g.to = end; else G.pop(); }
  G.push(Object.assign({ from, to, day: sh.day, every: sh.every || 1, mk: sh.mk || 0 }, sh.ap ? { ap: 1 } : {})); r.per = G; r.on = to == null; Object.assign(r, { day: sh.day, every: sh.every || 1, mk: sh.mk || 0 }); if (sh.ap) r.ap = 1; else delete r.ap; return r;
}
/* Versement « après la paie » (forme ap, épargne programmée) : le lendemain de la paie de chaque mois, à sa vraie date (calendrier de l'État,
   jour ouvré, paie de la liste à 12 jours près), et non un jour fixe : une paie qui va du 22 au 29 mettrait sinon deux versements dans un cycle. */
function payOfMonth(st, k) { const j = payOn(st, Math.floor(k / 12), k % 12); let b = null; ((st.pay || {}).list || []).forEach(p => { if (Math.abs(p.i - j) <= 12 && (b == null || Math.abs(p.i - j) < Math.abs(b - j))) b = p.i; }); return b == null ? j : b; }
/* jour nominal d'une forme au mois k : son jour du mois, ou le lendemain de la paie de ce mois (ap ; st nécessaire) */
const shapeDay = (st, sh, k) => sh.ap && st ? payOfMonth(st, k) + 1 : monthDay(Math.floor(k / 12), k % 12, sh.day);
/* échéances nominales d'une forme {day, every, mk, ap} après le jour a (exclu), n au plus ; st pour une forme « après la paie » */
function shapeNext(sh, a, n, st) { const out = []; for (let k = mkey(a) - (sh.ap ? 1 : 0); out.length < n && k < mkey(a) + 40; k++) { if ((sh.every || 1) > 1 && (((k - (sh.mk || 0)) % sh.every) + sh.every) % sh.every) continue; const i = shapeDay(st, sh, k); if (i > a) out.push(i); } return out; }
/* Opérations prévues dans ]from, to] */
/* ---------- Voyages et projets : le budget, jour par jour ----------
   Les dépenses notées sont des opérations exceptionnelles rattachées ; ce qui reste du budget est retenu jusqu'à la fin. */
/* payé avant le premier jour (billets, hôtel ; e.pre : coché « payé d'avance » jusqu'à la 4.3.26) */
const tripEarly = (tr, e) => !!e.pre || e.i < tr.start;
/* ce qu'une dépense notée fait aux jours du projet : 'day', 'split' ou 'apart'. Quand le quotidien continue, ces jours ne sont pas ceux du projet :
   toujours 'apart'. Jamais 'day' pour un remboursement, une dépense d'avant le début ou d'après la fin ; jamais 'split' sur un seul jour */
function tripBig(tr, e) { if (tripStay(tr)) return 'apart'; const a = tripAdv(tr), m = a ? e.sp || a.big || 'apart' : 'day'; if (m === 'split' && tr.start === tr.end) return 'apart'; return m === 'day' && (e.amount > 0 || tripEarly(tr, e) || e.i > tr.end) ? 'apart' : m; }
const tripX = (st, tr) => st.extras.filter(e => e.trip === tr.id);
function tripPre(st, tr) { return -sum(tripX(st, tr).filter(e => tripEarly(tr, e)).map(e => e.amount)); }
/* montant du jour i (« un montant pour ces jours ») : le sien, celui du week-end, ou celui de tous les jours */
const tripPer = (tr, i) => { const a = tr.adv || {}, x = (a.days || {})[i]; return x != null ? x : a.we != null && (i + 3) % 7 > 4 ? a.we : a.per || 0; };
/* La part prévue de chaque jour, dépense notée ce jour-là comprise : ce à quoi l'historique se compare. Un montant pour ces jours : le sien. Un
   budget partagé : le budget (moins la marge) divisé par les jours ; une dépense hors des jours le réduit à partir de sa date, jamais les jours
   d'avant. « Je pars » : une dépense plus grosse que la part de son jour (un hôtel) en sort. Ce qui est noté au-delà de la part d'un jour est pris
   sur les suivants, comme sur la page du projet (tripRun) : partagé, sur tous ; reporté (carry), sur le lendemain. Un jour qu'un autre projet compte
   n'a pas de part ici. { plan : { jour : centimes }, on : { jour : noté et pris sur cette part }, out : { id : 1 } } */
const logDay0 = st => ((st.log || []).find(l => !l.err && l.after != null) || { i: -Infinity }).i;
function tripPlans(st, tr) {
  const A = tripAdv(tr), own = !!A && A.life === 'own', carry = own && !!A.carry && tripReal(tr), log0 = carry ? logDay0(st) : 0, plan = {}, on = {}, out = {}, off = {}, day = {}, free = {};
  let rem = tr.budget - (A && A.keep || 0), run = 0, n = 0; for (let i = tr.start; i <= tr.end; i++) { const x = tripAt(st, i); free[i] = !x || x.id === tr.id; if (free[i]) n++; }
  tripX(st, tr).forEach(e => { if (tripBig(tr, e) === 'day' && free[e.i]) (day[e.i] = day[e.i] || []).push(e); else if (e.i < tr.start) rem += e.amount; else off[e.i] = (off[e.i] || 0) + e.amount; });
  for (let i = tr.start; i <= tr.end; i++) {
    rem += off[i] || 0; plan[i] = 0; if (!free[i]) continue; const L = day[i] || []; let p = own ? Math.max(0, tripPer(tr, i) + run) : Math.max(0, rem) / n;
    if (!A) L.sort((x, y) => x.amount - y.amount).forEach(e => { if (-e.amount > p) { out[e.id] = 1; rem += e.amount; p = Math.max(0, rem) / n; } });
    const q = -sum(L.filter(e => !out[e.id]).map(e => e.amount)); plan[i] = Math.round(p); if (q) on[i] = q;
    if (carry && i >= log0) run = Math.min(0, tripPer(tr, i) + run - q); rem -= Math.max(p, q); n--;
  }
  return { plan, on, out };
}
const tripPlan = (st, tr, i) => tripPlans(st, tr).plan[i == null ? tr.start : i] || 0;
/* ce que la vie du jour i devrait coûter : sa part, moins ce qui y est noté, jamais sous zéro. Une dépense notée compte le jour de l'achat, qu'elle
   soit débitée ce jour-là ou plus tard */
const tripNet = (P, i) => Math.max(0, (P.plan[i] || 0) - (P.on[i] || 0));
/* Le projet vu du jour t. Un jour couvert par une saisie a sa vraie dépense (real : tr.use), ou son montant prévu si le projet ne la compte pas ; un
   jour passé depuis la dernière saisie est estimé au prévu (est) ; aujourd'hui garde ce qu'il lui reste ; les suivants ont leur montant, ou se
   partagent le reste, tout ce qui est noté déjà retiré. days : [{ i, on : le projet remplace le quotidien ce jour-là, plan : sa part, noted : noté et
   pris dessus, life : vécu, est : estimé, cr : ce qu'il ouvre au budget de la semaine }] ; by : dépenses notées { day, split, apart }, out : leur total ;
   mode : { id : 'day' | 'split' | 'apart' } ; carry : ce qu'un jour passé n'a pas dépensé passe aux suivants ; left : encore aujourd'hui, dont was reporté des jours d'avant ; per : un jour suivant ; rest : ce qui reste du budget ; next : la vie à venir ;
   free : ce qui n'est promis à rien (négatif : il manque) ; held : la réserve, jamais moins que la vie à venir. Sans la vraie dépense, un budget partagé
   ne voit que ce qui est noté : tout le reste se partage à partir d'aujourd'hui. a : le dernier jour dont la dépense est connue (carte à débit différé : t). */
function tripRun(st, tr, t) {
  const A = tripAdv(tr), life = tripLife(tr), real = tripReal(tr), a = api.cardOn(st) ? api.cardKnown(st, t) : st.anchor, keep = life === 'share' && A && A.keep || 0, P = life === 'hab' ? { plan: {}, out: {} } : tripPlans(st, tr);
  const by = { day: 0, split: 0, apart: 0 }, mode = {}, note = {}, days = [], log0 = logDay0(st);
  for (let i = tr.start; i <= tr.end; i++) days.push({ i, on: life !== 'hab' && (tripAt(st, i) || {}).id === tr.id, plan: life === 'own' ? tripPer(tr, i) : P.plan[i] || 0, noted: 0, life: 0, est: 0, cr: 0 });
  tripX(st, tr).forEach(e => { const b = tripBig(tr, e), m = b === 'day' && (P.out[e.id] || !days[e.i - tr.start].on) ? 'apart' : b; mode[e.id] = m; by[m] -= e.amount; if (m === 'day') days[e.i - tr.start].noted -= e.amount; });
  const D = days.filter(d => d.on), out = by.day + by.split + by.apart; let left = null, per = null, next = 0, was = 0;
  if (life === 'own') { let run = 0; D.forEach(d => {
    const net = d.plan - d.noted, q = Math.max(0, net); if (d.i <= a) d.life = real ? tr.use[d.i] || 0 : q; else if (d.i < t) d.est = q;
    /* avec le report, un jour passé et lu avait ce matin-là son montant et ce que les jours d'avant avaient laissé, ou pris */
    if (d.i < t) { if (A.carry && real && d.i <= a && d.i >= log0) d.plan = Math.max(0, d.plan + run); if (d.i >= log0) run += net - d.life - d.est; d.cr = real ? d.life + d.est : q; return; }
    if (d.i > t) { d.cr = q; next += q; if (per == null) per = d.plan; return; }
    if (!real) { left = net; d.cr = q; next += d.i <= a ? 0 : q; return; }
    was = A.carry ? run : 0; if (A.carry) d.had = Math.max(0, d.plan + was); left = was + net - d.life; d.cr = (A.carry ? left : Math.max(0, left)) + d.life; next += Math.max(0, left);
  }); } else if (life === 'share') {
    let rem = tr.budget - keep - by.apart - by.split - sum(D.filter(d => d.i <= a || d.i > t).map(d => d.noted + (d.i <= a && d.i < t && real ? tr.use[d.i] || 0 : 0)));
    /* un jour passé et lu garde la part qu'il avait ce matin-là : ce qui n'avait pas servi avant lui compris, aucun achat fait après lui. was, ce que
       les jours passés changent à celle d'aujourd'hui : ce que chacun a laissé, ou pris, réparti sur les jours qui restaient après lui */
    const off = i => -sum(tripX(st, tr).filter(e => mode[e.id] !== 'day' && e.i <= i).map(e => e.amount)), n = D.length; let used = 0, pass = 0;
    D.forEach((d, k) => {
      const leave = v => { if (real && k < n - 1) pass += (v - d.noted - d.life - d.est) / (n - k - 1); };
      if (d.i <= a) { d.life = real ? tr.use[d.i] || 0 : 0; if (d.i < t) { if (real) { const v = (tr.budget - keep - off(d.i) - used) / (n - k); d.plan = Math.max(0, v); used += d.noted + d.life; leave(v); } d.cr = d.life; return; } }
      const v = (rem + (d.i === t && d.i <= a ? d.noted : 0)) / (n - k), M = Math.max(0, v); d.plan = M;
      if (d.i > t) { d.plan += d.noted; d.cr = M; if (per == null) per = M; rem -= M; return; }
      if (d.i < t) { if (real) d.est = Math.round(Math.max(0, M - d.noted)); leave(v); rem -= d.noted + d.est; d.cr = d.est; return; }
      left = M - d.noted - d.life; if (real) was = pass + M - v; d.cr = d.life + Math.max(0, left); rem -= (d.i <= a ? 0 : d.noted) + d.life + Math.max(0, left);
    });
  }
  const lived = sum(D.map(d => d.life)), est = sum(D.map(d => d.est)), rest = tr.budget - out - lived - est, r = x => x == null ? null : Math.round(x); if (life === 'share' && D.some(d => d.i >= t)) next = Math.max(0, rest - keep);
  days.forEach(d => { d.plan = r(d.plan); d.cr = r(d.cr); }); next = r(next);
  /* carte : un achat du quotidien prévu pour un de ces jours est déjà dans son débit ; il sort de la réserve sans attendre, sinon il compterait deux fois */
  const buy = d => real && api.cardOn(st) ? Math.max(0, api.cardNoted(st, d.i) - (tr.use[d.i] || 0)) : 0, B = sum(D.map(buy)), bn = sum(D.map(d => Math.max(0, Math.min(buy(d), d.cr)))); /* cr est négatif un jour où un dépassement se reporte */
  return { life, real, keep, carry: life === 'share' || life === 'own' && !!(A && A.carry), days, by, mode, out, lived, est, left: r(left), was: r(was), per: r(per), rest, next, free: rest - next, held: life === 'own' ? Math.max(rest - B, next - bn) : rest - B };
}
/* ce qui reste du budget : dépenses notées et vie comptées ; day : les jours passés depuis la dernière saisie estimés jusqu'à la veille de day */
const tripRest = (st, tr, day) => tripRun(st, tr, day == null ? st.anchor + 1 : day).rest;
/* la vie attendue des jours de projet passés depuis la dernière saisie, avant le jour day : { jour : centimes } ; le solde estimé la déduit */
function tripEst(st, day) { const out = {}; if (day > st.anchor + 1) (st.trips || []).forEach(tr => { if (!tripStay(tr) && tr.end > st.anchor && tr.start < day) tripRun(st, tr, day).days.forEach(d => { if (d.est) out[d.i] = d.est; }); }); return out; }
/* les échéances de la règle r au mois k (année × 12 + mois), sans les changements faits pour une seule fois (over) */
function ruleOcc(st, r, k) {
  return segs(r).flatMap(g => { if (g.every > 1 && (((k - (g.mk || 0)) % g.every) + g.every) % g.every) return []; const i0 = shapeDay(st, g, k), i = wdOn(st) ? toWorkday(i0, 1) : i0;
    const pot = r.pots ? api.potAt(r, i0) : '';
    return i0 >= (g.from || 0) && (g.to == null || i0 <= g.to) ? [Object.assign({ id: r.id + '@' + k, i, nominal: i0, wd: i !== i0, amount: amtAt(r, i0), label: r.label, kind: 'mensuel', rule: r.id, dest: r.dest || '' }, pot ? { pot } : null)] : []; });
}
/* les échéances dues hors des mois k0 à k1 et déplacées à un jour de ]from, to] (repoussées, toujours en retard, ou avancées) : une échéance déplacée
   garde le mois où elle était due, qui peut être loin de la période regardée. Rend [[règle, échéance]] */
function movedOcc(st, k0, k1, from, to) {
  const out = [], inn = i => i > from && i <= to; for (const id in st.over) { const o = st.over[id]; if (!o || !(inn(o.i) || inn(o.on))) continue; const j = id.lastIndexOf('@'), k = Number(id.slice(j + 1)), r = j > 0 && (k < k0 || k > k1) && st.monthly.find(x => x.id === id.slice(0, j)); if (r) ruleOcc(st, r, k).forEach(x => { if (x.id === id) out.push([r, x]); }); }
  return out;
}
/* day : le jour regardé. Le reste d'un budget n'est pas sorti du compte : sa réserve se place ce jour-là, jamais avant ; projet terminé, elle est
   rendue. Les jours de projet passés depuis la dernière saisie sont estimés (tripEst), comme le quotidien : la réserve en est réduite d'autant. Un voyage
   qui ne compte que ce qui est noté reste estimé dépensé, son dernier jour.
   Une opération comptée par une mise à jour est à son jour réel (over.on, calc/passees.js) ; seen : au jour où les soldes saisis l'ont vue, qui n'en
   diffère que si elle est d'avant une mise à jour qui ne la montrait pas encore. due : le jour prévu, s'il est autre. */
function ops(st, from, to, keepDone, day, seen) {
  const out = [], CD = api.cardOn(st), add = (id, e) => {
    const o = st.over[id] || {};
    if (o.cancel && !(keepDone && o.done)) return;
    const x = Object.assign({ id, origin: e.nominal || e.i }, e, o.i !== undefined ? { i: o.i } : null, o.amount !== undefined ? { amount: o.amount } : null, o.late !== undefined ? { late: o.late } : null);
    if (o.on != null && (o.done || x.i <= st.anchor)) { if (seen) x.on = o.on; else x.i = o.on; }
    if (x.i !== e.i) x.due = e.i;
    if (x.i > from && x.i <= to) out.push(x);
  };
  const k0 = mkey(from) - 1, k1 = mkey(to), one = (r, o) => { if (!(CD && r.card != null && o.nominal >= r.card)) add(o.id, o); }; /* payée avec la carte : dans son débit */
  movedOcc(st, k0, k1, from, to).forEach(([r, o]) => one(r, o));
  for (let k = k0; k <= k1; k++) st.monthly.forEach(r => ruleOcc(st, r, k).forEach(o => one(r, o)));
  st.extras.forEach(e => add(e.id, Object.assign({ i: e.i, amount: e.amount, label: e.label, kind: 'exceptionnel', dest: e.dest || '', trip: e.trip || '' }, e.pot ? { pot: e.pot } : null)));
  (st.trips || []).forEach(tr => {
    const A = tripAdv(tr), end = tripLife(tr) === 'share' && !tripReal(tr) ? Math.min(day || 0, tr.end) : day || 0, i = Math.max(A && A.now ? 0 : tr.start, st.anchor + 1, end), j = CD ? Math.max(i, api.cardPer(st, i).d) : i; if (tr.end < i || j <= from || j > to) return; /* payé par la carte : le jour de son débit */
    const rest = tripRun(st, tr, i).held; if (rest > 0) out.push({ id: 'trip@' + tr.id, origin: j, i: j, amount: -rest, label: tr.name + ' : reste du budget', kind: 'voyage', trip: tr.id });
  });
  /* carte à débit différé (calc/carte.js) : les achats notés, en un seul débit par mois ; un retrait, le jour même */
  if (CD) { api.cardDebits(st, from, to).forEach(b => add(b.id, { i: b.i, amount: -b.a, label: api.CARD_LABEL, kind: 'carte', card: b.k, n: b.n })); api.cardDraws(st).forEach(o => add(o.id, o)); }
  /* Mouvements programmés entre comptes : côté compte courant, ils entrent dans la projection comme une opération (jamais demandée à la mise à jour) */
  (st.moves || []).forEach(m => { if (!m.prog) return; const f = /^cc:/.test(m.from), t2 = /^cc:/.test(m.to); if (f === t2) return; add('mv@' + m.id, { i: m.i, amount: f ? -m.amount : m.amount, label: m.lab || 'Virement', kind: 'move', move: m.id }); });
  paydays(st, to).forEach(p => { if (p.amount) add('pay@' + p.i, { wd: p.wd, i: p.i, amount: p.amount, label: 'Salaire' + (p.assumed ? ' (date supposée)' : ''), kind: 'paie' }); });
  return out.sort((a, b) => a.i - b.i || b.amount - a.amount);
}

/* Solde estimé jour par jour depuis la dernière mise à jour */
function project(st, until, day) {
  const v = {}, byDay = {}, est = tripEst(st, day || 0);
  ops(st, st.anchor, until, false, day).forEach(e => (byDay[e.i] = byDay[e.i] || []).push(e));
  let x = total(st); v[st.anchor] = x;
  /* carte à débit différé : le quotidien à venir part avec le débit de son mois, pas chaque jour (exp, calc/carte.js) */
  const exp = api.cardOn(st) ? api.cardExp(st, until, day, est) : null, due = {}; if (exp) exp.forEach(e => { due[e.d] = (due[e.d] || 0) + e.a; });
  for (let i = st.anchor + 1; i <= until; i++) { (byDay[i] || []).forEach(e => { x += e.amount; }); x -= exp ? due[i] || 0 : api.dayCash(st, i) + (est[i] || 0); v[i] = x; }
  return { v, byDay, exp };
}

/* Reste à vivre au jour « today » (aujourd'hui compris, jour de paie exclu).
   from : premier jour dont les opérations sont encore à venir ; first : premier jour qui partage le reste ; pay.i : le jour qui ferme la période ;
   to : dernier jour dont les opérations comptent, la veille de la paie ; last : le jour nommé à l'écran ; x1 et x2 : jusqu'où vont la courbe et « À
   venir », pour une ou deux périodes. Avec une carte à débit différé (card, E.cardSpan) : la période est celle des achats, ouverte dès aujourd'hui ; to
   est le jour le plus bas entre son débit et le suivant ; eve est le jour du débit ; age vaut 0 (le solde se calcule) ; later, ce qui est noté d'avance pour
   après la période, achats et retraits, mis de côté. */
function summary(st, today) {
  const t = Math.max(today, st.anchor), K = api.cardOn(st) ? api.cardSpan(st, t) : null, pays = K ? null : paydays(st, t + 40).filter(p => p.i > t);
  const pay = K ? K.end : pays[0], next = K ? K.next : pays[1], P = project(st, K ? K.until : next.i, t);
  const from = t === st.anchor ? t + 1 : t, first = K ? t : from, base = P.v[from - 1];
  let to = pay.i - 1; if (K) { const W = ops(st, K.d, K.d2 - 1, false, t).filter(e => !api.cardIn(K, e)); let m = P.v[to = K.d]; for (let i = K.d + 1; i < K.d2; i++) { const v = P.v[i] - sum(W.map(e => e.i <= i ? e.amount : 0)); if (v < m) { m = v; to = i; } } }
  /* achats attendus entre le dernier jour noté et t (une notification des jours suivants) : dépensés, pas encore débités */
  const gone = K ? sum(P.exp.filter(e => e.i < t && e.d >= from && e.d <= to).map(e => e.a)) : 0;
  const raw = base + sum(ops(st, from - 1, to, false, t).filter(e => !K || api.cardIn(K, e)).map(e => e.amount)) - gone, saving = st.saving || 0, later = K ? api.cardLater(st, t, K) : 0, rav = raw - saving - later;
  const days = pay.i - first, tripD = days > 0 ? [...Array(days)].filter((_, k) => tripAt(st, first + k)).length : 0, perDay = days > 0 ? Math.round(rav / Math.max(1, days - tripD)) : null;
  const weekDays = Math.min(7 - parts(first).wd, days), x1 = K ? to : pay.i, x2 = K ? K.until : next.i, eve = K ? K.d : to;
  let low = null; for (let i = from - 1; i <= to; i++) if (!low || P.v[i] < low.v) low = { i, v: P.v[i] };
  let neg = null; for (let i = t; i <= x2; i++) if (P.v[i] < 0) { neg = i; break; }
  /* nowOk : le solde estimé, moins ce qui a été validé aujourd'hui (« C'est fait ») */
  const nowOk = base + sum(ops(st, from - 1, t).filter(e => isOk(st, e.id)).map(e => e.amount));
  return { today: t, age: K ? 0 : t - st.anchor, now: base, nowOk, raw, saving, later, rav, days, tripD, perDay, week: perDay === null ? null : perDay * weekDays, weekDays, pay, next, low, eve: { i: eve, v: P.v[eve] }, neg, P, from, first, to, last: K ? K.c1 : pay.i, x1, x2, card: K };
}

/* Le reste à vivre pas à pas (« D'où vient ce chiffre ? ») : le solde saisi, le quotidien estimé et les opérations attendues depuis la saisie
   (jusqu'à la veille du premier jour compté) donnent le solde estimé ; puis chaque opération jusqu'à la veille de la paie, la mise de côté,
   ce qui est noté d'avance pour après la période de la carte (later), le reste à vivre et les jours qui le partagent (un jour de voyage n'en prend pas). Deux égalités tenues au
   centime (testées) : saisi + Σ avant − quotidien = estimé ; estimé + Σ opérations − mise de côté − noté d'avance = reste à vivre. */
function ravSteps(st, today) {
  const s = summary(st, today), first = s.first, from = s.from;
  const est = tripEst(st, s.today); let dly = 0; if (!s.card) for (let i = st.anchor + 1; i <= from - 1; i++) dly += api.dayCash(st, i) + (est[i] || 0);
  const days = []; for (let i = first; i < s.pay.i; i++) days.push({ i, trip: !!tripAt(st, i) });
  return { saisi: total(st), anchor: st.anchor, before: ops(st, st.anchor, from - 1, false, s.today), dly, base: s.now, first, ops: ops(st, from - 1, s.to, false, s.today).filter(e => !s.card || api.cardIn(s.card, e)), saving: s.saving, later: s.later, rav: s.rav, pay: s.pay, to: s.to, days, perDay: s.perDay, card: s.card };
}
/* Composer le reste à vivre (feuille Composer, ouverte en touchant le grand chiffre) : le reste à vivre du moteur (summary), moins ce que
   l'utilisateur choisit d'y compter, st.settings.mix = { q, pd, mat } (rien par défaut) ; jamais un montant saisi, chaque part est calculée :
   q : le quotidien d'ici la veille de la paie, ce que chaque jour compté coûtera encore (dayCash, calc/etaler.js ; 0 en voyage). L'interface peut donner la semaine en
       cours (o.wk = { P : budget de la semaine encore disponible, F : montant des jours suivants, n : leurs jours ; pkRav }) : la part est
       alors P (positif) + F, et dépenser dans le budget ne change plus le chiffre ; sinon, la somme des jours comptés ;
   pd : les dépenses à débiter, pas encore prélevées ; mat : le matelas à garder (o.mat, centimes, lu par l'interface : hSleep, Épargne).
   Rend { base : s.rav, v : le reste à vivre composé, perDay (jours comptés, voyage exclu ; null la veille de la paie), any : une part active,
   parts : { q : { a, on, wk, fut, n }, pd : { a, on, n }, mat : { a, on } } }. Égalité tenue au centime (testée) : v = base − Σ parts actives. */
function ravMix(st, s, o) {
  o = o || {}; const M = (st.settings || {}).mix || {};
  let fut = 0, n = 0; if (s.card) s.P.exp.forEach(e => { if (e.i >= s.first && e.i < s.pay.i) { fut += e.a; n++; } }); else for (let i = s.first; i < s.pay.i; i++) { const d = api.dayCash(st, i); fut += d; if (d > 0) n++; }
  const q = o.wk ? { a: Math.max(0, o.wk.P) + o.wk.F, wk: Math.max(0, o.wk.P), fut: o.wk.F, n: o.wk.n } : { a: fut, wk: 0, fut, n };
  const P = (st.pend || []).filter(x => !x.done), pd = { a: P.reduce((t, x) => t + x.a, 0), n: P.length }, mat = { a: Math.max(0, o.mat || 0) };
  q.on = !!M.q && q.a > 0; pd.on = !!M.pd && pd.n > 0; mat.on = !!M.mat && mat.a > 0;
  const v = s.rav - (q.on ? q.a : 0) - (pd.on ? pd.a : 0) - (mat.on ? mat.a : 0), nd = s.days - s.tripD;
  return { base: s.rav, v, perDay: s.days > 0 ? Math.round(v / Math.max(1, nd)) : null, any: q.on || pd.on || mat.on, parts: { q, pd, mat } };
}
/* Jour où le budget d'un voyage est mis de côté : dès aujourd'hui s'il commence avant la prochaine paie (ou a commencé, ou réglage now), sinon à la paie
   du cycle où il commence. Même règle que ops et summary : l'opération du voyage tombe à son départ, comptée dans le cycle qui le contient. */
function tripReserve(st, tr, today) {
  const t = Math.max(today, st.anchor); if (api.cardOn(st)) { const p = api.cardPer(st, tr.start); return p.k <= api.cardPer(st, t).k || (tripAdv(tr) || {}).now ? today : p.c0; }
  const next = paydays(st, t + 40).find(p => p.i > t);
  return tr.start < next.i || (tripAdv(tr) || {}).now ? today : lastPay(st, tr.start);
}
/* Ce que les projets gardent de côté dans le reste à vivre (ops, « reste du budget »), vu du jour day et jusqu'au jour to, si rien n'est dépensé d'ici là
   (saisies faites jusqu'à la veille). Un projet qui finit rend son reste : l'accueil et le widget s'en servent pour annoncer les jours qui viennent. */
function tripKept(st, day, to) {
  const n = api.cardOn(st) ? st : Object.assign({}, st, { anchor: Math.max(st.anchor, day - 1) }); return -sum(ops(n, n.anchor, to, false, day).filter(o => o.kind === 'voyage').map(o => o.amount));
}
/* Écart relatif de v à sa référence b, en % : (v − b) / |b| × 100 ; 0 sans référence (b nul). Même unité pour v et b.
   Sert aux courbes en % (historique : réel contre attendu ; Bourse : valeur contre versé ou début de période) : une grosse variation
   attendue (paie, versement) bouge v et b ensemble et ne l'écrase plus. */
const relPct = (v, b) => b ? (v - b) / Math.abs(b) * 100 : 0;
/* « Maximum » de la semaine qui commence le lundi mon : le par jour du reste à vivre au jour t, sans le montant fixé pour cette semaine
   (centimes par jour, null la veille de la paie). Au-delà, le cycle finit dans le rouge. */
function weekMax(st, t, mon) {
  const n = copy(st); if (n.weekDly) delete n.weekDly[mon]; const s = summary(n, t); if (s.perDay == null || !(n.daily && n.daily.wd && n.daily.wd.on)) return s.perDay;
  /* selon le jour : la moyenne qui, partagée sur les jours restants, fait le reste à vivre */
  let k = 0; for (let i = s.first; i < s.pay.i; i++) if (!tripAt(n, i)) k += wdShare(n, i); return k > 0 ? Math.floor(s.rav / k) : s.perDay;
}
/* Ce que compte en moyenne un jour d'ici la veille de la paie (s : summary ; jours de projet exclus) : le montant par jour, ou, selon le jour, la
   moyenne des jours qui restent (trois jours de fin de semaine pèsent plus qu'un début de semaine). k : leur part moyenne. */
function dayMean(st, s) {
  if (!(st.daily && st.daily.on)) return { a: 0, k: 1, sh: Math.max(0, s.days - s.tripD) }; let x = 0, k = 0, n = 0;
  if (!(st.daily.wd && st.daily.wd.on)) return { a: st.daily.amount, k: 1, sh: Math.max(0, s.days - s.tripD) };
  for (let i = s.first; i < s.pay.i; i++) if (!tripAt(st, i)) { x += wdAt(st, i, st.daily.amount); k += wdShare(st, i); n++; }
  return n ? { a: Math.round(x / n), k: k / n, sh: k } : { a: st.daily.amount, k: 1, sh: 0 };
}
/* Avancée du cycle de paie le jour t, de 0 (jour de paie) à 1 (veille de la suivante) : depuis la dernière paie passée,
   sinon (aucune paie connue avant t) sur un mois moyen de 30,4 jours. Sert au « chiffre vivant » de l'accueil et aux widgets. */
function cycleProg(st, t, s) {
  s = s || summary(st, t); if (s.card) return Math.max(0, Math.min(1, (t - s.card.c0) / (s.pay.i - s.card.c0))); const last = paydays(st, t).filter(p => p.i <= t).pop();
  return last && s.pay.i > last.i ? Math.min(1, (t - last.i) / (s.pay.i - last.i)) : Math.max(0, Math.min(1, 1 - (s.pay.i - t) / 30.4));
}
/* Dernière paie au jour t (jour inclus) : la plus récente de la liste des paies et des jours de paie supposés de ce mois-ci et du précédent (payOn).
   Comme dans paydays, une paie de la liste remplace le jour supposé à 12 jours près (paie avancée au 22 : pas de seconde paie le 27).
   Sert au fantôme de l'accueil, au bilan d'un cycle, à l'argent qui dort et au voyage mis de côté (tripReserve). */
function lastPay(st, t) {
  normPay(st); const L = st.pay.list.map(p => p.i), k = mkey(t), own = m => (j => nearPay(L, j) ? [] : [j])(payOn(st, Math.floor(m / 12), m % 12));
  /* k − 2 : si la paie habituelle du mois d'avant a été remplacée par une paie de la liste, venue après t */
  return Math.max(...[...own(k), ...own(k - 1), ...own(k - 2), ...L].filter(i => i <= t));
}
/* Comparaison de cycles : le solde jour par jour des n derniers cycles de paie (le cycle en cours d'abord), alignés sur le jour du cycle
   (d = 0 le jour de paie). Réel : la dernière saisie de chaque jour (st.log), reportée les jours sans saisie, à partir de la première saisie
   du cycle (avant, rien : le solde d'avant la paie fausserait le départ). Cycle en cours : après la dernière saisie, le solde prévu (est).
   Un cycle sans saisie est rendu sans points. Rend [{ start, end, pts: [{ d, i, v, est }] }]. */
function cycleCurves(st, t, n) {
  const L = (st.log || []).filter(l => !l.err && l.after != null), real = {}; L.forEach(l => { real[l.i] = l.after; });
  const out = [], s = summary(st, t); let start = lastPay(st, t), end = s.pay.i - 1;
  const P = project(st, end, Math.max(t, st.anchor)).v;
  for (let k = 0; k < n && start > 0; k++) {
    const pts = []; let cur = null;
    for (let i = start; i <= end; i++) {
      if (real[i] != null && i <= st.anchor) cur = real[i];
      if (k === 0 && i > st.anchor) { if (cur != null && P[i] != null) pts.push({ d: i - start, i, v: P[i], est: true }); }
      else if (cur != null && i <= t) pts.push({ d: i - start, i, v: cur, est: false });
    }
    out.push({ start, end, pts });
    end = start - 1; start = lastPay(st, start - 1);
  }
  return out;
}
/* La courbe d'un coup d'œil (widget) : le solde de chaque jour, de dix jours avant aujourd'hui à la veille de la paie : saisi avant la
   dernière mise à jour (st.history), prévu ensuite (s : un E.summary). Rend { x0, x1, p : centimes ou null, low : indice du point bas }. */
function curveSeries(st, s) {
  const a = st.anchor, H = st.history || [], x0 = Math.max(H.length ? H[0].i : a, s.today - 10), x1 = s.to, p = [];
  for (let i = x0, h = 0, v = null; i <= x1; i++) { while (h < H.length && H[h].i <= i) v = H[h++].v; p.push(i >= a ? s.P.v[i] : v); }
  return { x0, x1, p, low: s.low.i - x0 };
}
/* Écart entre deux courbes jour par jour (points { d, v, est }, comme ceux de cycleCurves) : des bandes [{ up, est, pts: [[d, a, b]] }],
   coupées à chaque croisement et au passage du réel au prévu ; up : la courbe A est au-dessus. Les jours sans les deux valeurs sont écartés. */
function curveGap(A, B) {
  const M = {}, out = []; B.forEach(p => { M[p.d] = p.v; }); let last = null;
  const add = (up, est, p, q) => { if (last && last.up === up && last.est === est && last.pts[last.pts.length - 1][0] === p[0]) last.pts.push(q); else out.push(last = { up, est, pts: [p, q] }); };
  for (let k = 1; k < A.length; k++) {
    const p = A[k - 1], q = A[k]; if (q.d !== p.d + 1 || M[p.d] == null || M[q.d] == null) continue;
    const g0 = p.v - M[p.d], g1 = q.v - M[q.d], P = [p.d, p.v, M[p.d]], Q = [q.d, q.v, M[q.d]], est = !!q.est; if (!g0 && !g1) continue;
    if (g0 * g1 < 0) { const f = g0 / (g0 - g1), v = p.v + (q.v - p.v) * f, X = [p.d + f, v, v]; add(g0 > 0, est, P, X); add(g1 > 0, est, X, Q); }
    else add((g0 || g1) > 0, est, P, Q);
  }
  return out;
}
/* Le montant de la paie du jour p : celui de la liste des paies, sinon celui qu'une mise à jour a vu passer dans les trois semaines qui suivent, sinon le
   montant habituel. Après une augmentation, les cycles d'avant gardent ainsi leur vraie paie. */
function payAmt(st, p) {
  const x = (st.pay.list || []).find(q => Math.abs(q.i - p) <= 3); if (x) return x.amount;
  for (const l of st.log || []) if (!l.err && l.i >= p - 3 && l.i <= p + 20) { const o = (l.pass || []).find(q => q.k === 'paie' && q.a > 0); if (o) return o.a; }
  return st.pay.salary || null;
}
/* x (virement, somme reçue : { i, t }) est arrivé après la mise à jour l : son solde ne le montre pas encore. À l'heure près quand on la connaît */
const logAfter = (l, x) => l.at > 1e11 && x.t > 1e11 ? x.t > l.at : x.i > l.i;
/* Bilan d'un cycle (start = jour de paie, end = veille de la suivante) : solde d'avant la paie (dernière saisie avant start), solde de fin
   (dernière saisie du cycle, et son jour), virements nets vers l'épargne ou les placements, paie du cycle.
   Gardé = fin − avant + virés : la part de la paie (et des autres rentrées) qui n'a pas été dépensée ; rate = gardé / paie.
   Un virement ne compte que si ces deux soldes l'encadrent : parti après la dernière saisie du cycle, il est encore dans « fin » et compte dans le
   cycle suivant, dont il baisse le solde. D'un cycle à l'autre, rien n'est compté deux fois, rien n'est perdu.
   null pour ce qui manque (pas de saisie avant la paie, aucune dans le cycle). Centimes. */
function cycleBook(st, start, end) {
  const L = (st.log || []).filter(l => !l.err && l.after != null), pre = L.filter(l => l.i < start).pop(), inC = L.filter(l => l.i >= start && l.i <= end), fin = inC[inC.length - 1];
  const cc = a => /^cc:/.test(a || ''), moved = !fin ? 0 : (st.moves || []).filter(m => !m.prog && !logAfter(fin, m) && (pre ? logAfter(pre, m) : m.i >= start)).reduce((s, m) => s + (cc(m.from) && !cc(m.to) ? m.amount : !cc(m.from) && cc(m.to) ? -m.amount : 0), 0)
    /* versements vers l'épargne ou la Bourse et virements programmés que ces soldes ont vus passer : gardés, pas dépensés */
    + ops(st, pre ? pre.i : start - 1, fin.i, true, 0, true).filter(o => o.kind === 'move' || (o.dest && o.amount < 0)).reduce((s, o) => s - o.amount, 0);
  const pay = payAmt(st, start), kept = pre && fin ? fin.after - pre.after + moved : null;
  return { before: pre ? pre.after : null, beforeI: pre ? pre.i : null, end: fin ? fin.after : null, endI: fin ? fin.i : null, moved, pay, kept, rate: kept != null && pay ? kept / pay : null, n: inC.length, win: pre && fin ? [pre, fin] : null };
}
/* L'argent qui dort. Ce qu'on peut réveiller : le plus bas du compte (le plus petit du plancher des derniers cycles et du point bas
   prévu d'ici la paie), moins le matelas, arrondi aux 50 € inférieurs, sans dépasser la place libre du livret visé (room) ; rien sous 100 €. */
function wakeAmount(floor, low, mat, room) {
  let v = Math.floor((Math.min(floor, low) - mat) / 5000) * 5000;
  if (room != null && room !== Infinity) v = Math.min(v, Math.floor(room / 5000) * 5000);
  return v >= 10000 ? v : 0;
}
/* matelas conseillé : le plus gros imprévu, arrondi aux 50 € supérieurs, 100 € au moins */
const matelas = shock => Math.max(10000, Math.ceil((shock || 0) / 5000) * 5000);
/* dépense réelle par mois, tout compris (opérations, quotidien, exceptionnel) : sur les n derniers cycles terminés, la paie moins ce qui
   a été gardé (cycleBook) ; null avec moins de 2 cycles mesurables. */
function monthlySpend(st, t, n) {
  const B = cycleCurves(st, t, (n || 3) + 1).slice(1).map(k => cycleBook(st, k.start, k.end)).filter(b => b.kept != null && b.pay);
  return B.length < 2 ? null : Math.round(B.reduce((s, b) => s + Math.max(0, b.pay - b.kept), 0) / B.length);
}
/* Saisie depuis la notification (ReplyReceiver.java) : les soldes tapés arrivent en [{ id, a (centimes), t (ms) }].
   Ceux tapés à moins de 15 min d'intervalle, le même jour, forment une seule saisie ; pour un compte, la dernière valeur l'emporte.
   dayOf(t) donne le jour local (l'interface le fournit). Rend [{ i, at, bal: { id: centimes } }], dans l'ordre. */
function replyGroups(R, dayOf) {
  const out = [];
  (R || []).slice().sort((x, y) => x.t - y.t).forEach(r => { const g = out[out.length - 1], i = dayOf(r.t); if (g && r.t - g.at <= 15 * 60e3 && g.i === i) { g.bal[r.id] = r.a; g.at = r.t; } else out.push({ i, at: r.t, bal: { [r.id]: r.a } }); });
  return out;
}
/* Enregistre une saisie de la notification avec les choix par défaut de la feuille de mise à jour : opérations attendues avant ce jour passées,
   celles du jour pas encore ; après une paie passée, la suivante au jour et au montant habituels. null si elle est plus ancienne que la dernière
   saisie ou ne porte sur aucun compte connu. */
function fromReply(st, g) {
  const last = (st.log || []).filter(l => l.after != null).pop();
  if (g.i < st.anchor || (last && last.at && g.at <= last.at)) return null;
  const bal = {}; Object.keys(g.bal).forEach(id => { if (st.banks.some(b => b.id === id)) bal[id] = g.bal[id]; });
  if (!Object.keys(bal).length) return null;
  const list = due(st, g.i), lt = {}; list.forEach(e => { if (e.i === g.i && !isOk(st, e.id)) lt[e.id] = true; });
  /* dépenses de projet : passées si le solde le montre, sinon pas encore */
  const seen = tripSeen(st, g.i, bal, lt, {}), late = list.filter(e => e.i <= g.i && (e.id in seen ? !seen[e.id] : lt[e.id])).map(e => e.id), early = list.filter(e => e.i > g.i && (seen[e.id] || isOk(st, e.id))).map(e => e.id), pay = list.find(e => e.i < g.i && e.kind === 'paie'), nx = pay ? paydays(st, g.i + 70).find(p => p.i > g.i) : null;
  return update(st, g.i, bal, late, early, nx ? { i: nx.i, amount: nx.amount } : null, g.at);
}
/* Écart entre les soldes saisis (balances, centimes par compte) et ce qu'on attendait, compte tenu des opérations cochées (lt : pas encore
   passées, ps : passées en avance ; { id: true }) ; négatif : il est sorti plus que prévu. trip : avec la vie attendue des jours de projet écoulés (life ;
   déjà dans le solde estimé, tripEst, sauf d'un voyage qui ne compte que ce qui est noté : sa part prévue). sep : un achat à part déclaré avec la
   saisie (centimes). */
function updGap(st, today, balances, lt, ps, trip, sep) {
  const s = summary(st, today), first = s.from, est = s.card ? {} : tripEst(st, s.today); let exp = s.now - (sep || 0), life = 0;
  due(st, today).filter(e => e.kind !== 'move').forEach(e => { const inc = e.i <= first - 1, on = e.i <= today ? !lt[e.id] : !!ps[e.id]; exp += (on ? e.amount : 0) - (inc ? e.amount : 0); });
  for (let i = st.anchor + 1; i <= first - 1; i++) { const tr = tripAt(st, i); if (!tr) continue; const own = tripLife(tr) === 'share' && !tripReal(tr) ? tripNet(tripPlans(st, tr), i) : 0; life += own + (est[i] || 0); exp += trip ? -own : est[i] || 0; }
  const typed = sum(st.banks.filter(counted).map(b => balances[b.id] !== undefined ? balances[b.id] : b.balance)); return { exp, typed, gap: typed - exp, life };
}
/* Dépenses de projet déjà faites (achetées au plus tard aujourd'hui) mais pas encore débitées : lesquelles voit-on dans les soldes saisis ? Une
   dépense est vue quand il manque au moins 70 % de son montant au solde attendu sans elle ; de la plus grosse à la plus petite. Celle qui sort de la part
   de son jour est cherchée sans cette part, les autres une fois la vie de ces jours retirée. { id: vue } ; known : { id: true | false }, celles
   qu'on a cochées ou décochées à la main, déjà tranchées. */
const tripBuy = (st, today) => due(st, today).filter(e => e.trip && (e.late != null ? e.late : e.i) <= today);
function tripSeen(st, today, balances, lt, ps, sep, known) {
  const K = known || {}, A = tripBuy(st, today), L = A.filter(e => K[e.id] == null), out = {}; if (!L.length) return out;
  const l2 = Object.assign({}, lt), p2 = Object.assign({}, ps); A.forEach(e => { l2[e.id] = !K[e.id]; p2[e.id] = !!K[e.id]; });
  const G = updGap(st, today, balances, l2, p2, false, sep), life = e => { const tr = (st.trips || []).find(x => x.id === e.trip), x = st.extras.find(q => q.id === e.id); return tr && x && tripBig(tr, x) !== 'day' ? G.life : 0; }; let g = G.gap;
  L.slice().sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)).forEach(e => { const v = Math.sign(e.amount) * (g + life(e)) >= Math.abs(e.amount) * .7; out[e.id] = v; if (v) g -= e.amount; });
  return out;
}
/* À la mise à jour : opérations attendues depuis la dernière fois */
/* validée d'un toucher (« C'est fait ») : la mise à jour du même jour la compte passée, jamais reportée */
const isOk = (st, id) => ((st.over || {})[id] || {}).ok != null;
/* dans une liste d'opérations à venir (notification, widget, ticket) : la réserve d'un voyage n'y a sa place que le jour où il commence */
const tripOpens = (st, e) => e.kind !== 'voyage' || (st.trips || []).some(tr => tr.id === e.trip && tr.start === e.i);
/* la réserve d'un voyage ou d'un projet n'est pas une opération : elle ne « passe » jamais, on ne la demande pas */
function due(st, today) { return ops(st, st.anchor, today + 5, false, today).filter(e => e.kind !== 'voyage'); }
/* Ce qui est encore à venir pendant n jours, aujourd'hui compris : le solde estimé (summary, nowOk) ne le compte pas encore. Avec lui, moins la somme
   réservée, il donne le reste à vivre au centime. */
const ahead = (st, today, n) => ops(st, Math.max(st.anchor, today - 1), today + n, false, today).filter(e => e.amount && !isOk(st, e.id));
/* passedIds : opérations futures déjà débitées ; lateIds : attendues pas encore passées ; nextPay : {i, amount} */
function update(st, today, balances, lateIds, passedIds, nextPay, at) {
  const n = normPay(copy(st));
  /* Journal : soldes avant et après, écart avec l'estimation, opérations validées ou reportées */
  const est = summary(st, today).now, list = due(st, today), lab = id => { const x = list.find(o => o.id === id); return x ? x.label + ' ' + (x.amount / 100).toFixed(2) : id; };
  const entry = { i: today, at: at || 0, est, dly: st.daily && st.daily.on ? st.daily.amount : 0, banks: n.banks.filter(counted).map(b => balances[b.id] !== undefined ? { name: b.name, before: b.balance, after: balances[b.id] } : { name: b.name, before: b.balance, after: b.balance, same: 1 }),
    done: list.filter(o => o.i <= today && !(lateIds || []).includes(o.id)).map(o => o.label), late: (lateIds || []).map(lab), early: (passedIds || []).map(lab) };
  list.forEach(o => { const early = (passedIds || []).includes(o.id); if (early || (o.i <= today && !(lateIds || []).includes(o.id))) api.realPass(n, o, today, early, at); });
  if (nextPay && nextPay.i > today) { n.pay.list = n.pay.list.filter(p => p.i !== nextPay.i && Math.abs(p.i - nextPay.i) > 12 || p.i <= today).concat(nextPay).sort((a, b) => a.i - b.i); n.pay.salary = nextPay.amount; }
  n.banks.forEach(b => { if (balances[b.id] !== undefined) b.balance = balances[b.id]; });
  /* pas encore passée : comptée au plus tôt demain ; late garde le jour où elle était attendue (affichage seul, jamais dans le calcul) */
  lateIds.forEach(id => { const o = n.over[id] || {}, x = list.find(q => q.id === id); n.over[id] = Object.assign({}, o, { i: today + 1, late: o.late !== undefined ? o.late : x ? x.i : today }); delete n.over[id].ok; delete n.over[id].okT; });
  list.forEach(o => { if (n.over[o.id] && n.over[o.id].late !== undefined && !(lateIds || []).includes(o.id) && (o.i <= today || (passedIds || []).includes(o.id))) delete n.over[o.id].late; });
  n.anchor = today;
  /* Décalage de date : l'estimation s'arrête à la veille (ou au jour même pour une 2e mise à jour du jour) ; une opération passée sans y être comptée,
     ou comptée sans être passée, n'est pas une dépense. adj corrige l'estimation de ces seuls décalages. */
  { const first = today === st.anchor ? today + 1 : today; let adj = 0;
    list.forEach(o => { const inc = o.i <= first - 1, passed = (o.i <= today && !(lateIds || []).includes(o.id)) || (passedIds || []).includes(o.id); adj += (passed ? o.amount : 0) - (inc ? o.amount : 0); });
    entry.adj = adj;
    /* opérations passées depuis la saisie précédente, avec montant : base du calcul de saisie à saisie ; o : son identifiant, p : le jour prévu ; x : la dépense de projet que c'est */
    entry.pass = list.filter(o => o.amount && ((o.i <= today && !(lateIds || []).includes(o.id)) || (passedIds || []).includes(o.id))).map(o => Object.assign({ l: o.label, a: o.amount, k: o.kind || '', o: o.id, p: o.due != null ? o.due : o.i }, o.trip ? { x: o.id } : {})); }
  /* paie arrivée dans cette saisie : le jour de la saisie devient sa vraie date, si la précédente date de la veille au plus (paie supposée),
     ou si elle est cochée « déjà passée » avant sa date (supposée ou confirmée) : elle clôt le cycle, la paie suivante est celle d'après */
  { const early = list.find(o => o.kind === 'paie' && o.amount && o.i > today && (passedIds || []).includes(o.id)),
      pd = early || list.find(o => o.kind === 'paie' && o.amount && !n.pay.list.some(p => p.i === o.i) && entry.pass.some(x => x.k === 'paie' && x.a === o.amount));
    if (pd && (early || today - st.anchor <= 1)) n.pay.list = n.pay.list.filter(p => p.i !== pd.i && Math.abs(p.i - today) > 12).concat({ i: today, amount: pd.amount }).sort((a, b) => a.i - b.i); }
  if (api.cardOn(n)) api.cardPass(n, list.filter(o => (o.i <= today && !(lateIds || []).includes(o.id)) || (passedIds || []).includes(o.id)), today, at);
  entry.after = n.banks.filter(counted).reduce((t, b) => t + (balances[b.id] !== undefined ? balances[b.id] : b.balance), 0);
  n.log = keepLog((n.log || []).concat(entry), today, n);
  n.history = tenYears(n.history.filter(h => h.i !== today).concat({ i: today, v: total(n) }).sort((a, b) => a.i - b.i), today);
  return n;
}

/* Les mises à jour et le solde de chaque jour sont gardés dix ans ; les 2 000 dernières lignes restent quoi qu'il arrive (une horloge
   déréglée n'efface rien). Au-delà de 5 000 mises à jour (plusieurs par jour pendant des années), les jours les plus anciens sont condensés
   en une ligne par jour : les montants ne changent pas, et le téléphone n'offre qu'environ 5 millions de caractères pour tout garder. */
const KEEP_DAYS = 3660, LOG_MAX = 5000;
function tenYears(A, t) { const n = A.length, k = A.findIndex(x => x.i >= t - KEEP_DAYS); return A.slice(Math.min(k < 0 ? n : k, Math.max(0, n - 2000))); }
function keepLog(L, t, st) {
  let R = tenYears(L, t);
  for (const age of [730, 365, 90]) if (R.length > LOG_MAX) R = squeezeLog(R, t - age, st);
  return R;
}
/* les lignes d'un même jour d'avant « before » n'en font plus qu'une : soldes d'avant de la première, d'après de la dernière, toutes les
   opérations, notes et montants exceptionnels. Restent à part : la toute première (le point de départ), erreur, reconstitution, coupure,
   intervalle tout exceptionnel, jour de projet. */
function squeezeLog(L, before, st) {
  const plain = l => l.i < before && l.after != null && !!l.pass && !l.err && !l.cut && !l.rec && !l.ex && !l.ops && !(st && tripAt(st, l.i));
  /* une banque se reconnaît à son nom et à son rang parmi les homonymes */
  const keyed = A => { const seen = {}; return (A || []).map(x => [x.name + '\n' + (seen[x.name] = (seen[x.name] || 0) + 1), x]); };
  const join = (a, b) => {
    const m = Object.assign({}, a, b), B = new Map(keyed(a.banks).map(([k, x]) => [k, Object.assign({}, x)]));
    keyed(b.banks).forEach(([k, x]) => { const y = B.get(k); if (!y) return B.set(k, Object.assign({}, x)); y.after = x.after; if (!x.same) delete y.same; });
    m.banks = [...B.values()];
    ['done', 'late', 'early', 'pass'].forEach(f => { if (a[f] || b[f]) m[f] = (a[f] || []).concat(b[f] || []); });
    ['adj', 'exc'].forEach(f => { if (a[f] || b[f]) m[f] = (a[f] || 0) + (b[f] || 0); });
    if (a.note || b.note) m.note = [a.note, b.note].filter(Boolean).join(' · ');
    if (a.rq) m.rq = a.rq;
    if (a.est != null && b.est != null) m.est = a.est + b.est - a.after;
    return m;
  };
  const out = [];
  L.forEach(l => { const p = out[out.length - 1]; if (p && out.length > 1 && p.i === l.i && plain(p) && plain(l)) out[out.length - 1] = join(p, l); else out.push(l); });
  return out;
}
/* Des données venues d'un appareil qui coupe l'historique (le PC et l'iPhone ne gardent que 200 mises à jour et 120 jours de soldes) : ce que
   « mine » a de plus ancien qu'eux est remis, si ce sont bien les mêmes données (une mise à jour au moins en commun). Rend « theirs ». */
function keepOlder(mine, theirs) {
  const key = l => l.i + ':' + (l.at || 0), M = (mine && mine.log) || [], K = new Set(M.map(key)), L = theirs.log || [];
  if (!L.some(l => K.has(key(l)))) return theirs;
  const f = L[0], h = theirs.history || [], h0 = h.length ? h[0].i : Infinity;
  theirs.log = M.filter(l => l.i < f.i || (l.i === f.i && (l.at || 0) < (f.at || 0))).concat(L);
  theirs.history = (mine.history || []).filter(x => x.i < h0).concat(h);
  return theirs;
}

/* Fin de cycle : solde estimé la veille de la paie « payI », et prévision notée au début */
function cycleEnd(st, payI) {
  const k = payI - 1; let v = null;
  if (k >= st.anchor) v = project(st, k).v[k];
  else for (const h of st.history) if (h.i <= k) v = h.v;
  const f = st.cycles && st.cycles[payI];
  return v === null ? null : { v, forecast: f === undefined ? null : f, diff: f === undefined ? null : v - f };
}

/* La notification du jour et les widgets, préparés pour les 60 prochains jours.
   Contenus (S.notif.kinds) : rav (montant par jour, reste à vivre), soon (opérations du lendemain), low (point bas, passage sous zéro), cycle (paie,
   fin de cycle), stale (soldes anciens), recap (ticket du dimanche, option settings.ticket), prog (virement à faire), env (poche pleine) ici ; pk (budget de la semaine),
   wk (semaine à fixer), recv (relance à recevoir) et car sont ajoutés par l'interface (fullPlan).
   Chaque contenu est un sujet (G) ; l'ordre, le titre et ce qui tient sont l'affaire de E.notifLay (notification.js), rejouée par fullPlan.
   Le soir (heure de notification après 15 h), le montant par jour est celui du lendemain.
   o : { mat : matelas ; m0 : écrit une estimation (l'interface l'arrondit à l'euro) ; m1 : écrit un montant connu } ; à défaut, money. */
const KINDS = { rav: true, pk: true, soon: true, low: true, cycle: true, stale: true, recap: true, wk: true, recv: true, prog: true, env: true, car: true };
function plan(st, today, money, dm, o) {
  o = o || {}; const out = [], n = st.notif || {}, k = Object.assign({}, KINDS, n.kinds), evening = (n.hour === undefined ? 20 : n.hour) >= 15, mo = { mat: o.mat }, m0 = o.m0 || money, m1 = o.m1 || money;
  const sg = c => (c > 0 ? '+' : '') + money(c), s1 = c => (c > 0 ? '+' : '') + m1(c), CD = api.cardOn(st); let eve = null; if (CD) st = api.cardSeen(st, today); /* carte : les achats sont connus jusqu'à aujourd'hui */
  const ready = k.env && !CD && (st.settings || {}).envies !== false ? api.potFull(st, Math.max(today - 1, st.anchor), today + 60) : [], real = x => x.label.replace(' (date supposée)', '');
  for (let d = today; d < today + 60; d++) {
    const ref = evening ? d + 1 : d, s = summary(st, ref), X = ravMix(st, s, mo), qd = X.parts.q.on, to = 'jusqu\'au ' + dm(s.last), G = [];
    /* w et p, les widgets « par jour » et « prochaines opérations » (Widget.java) : affichés toute la journée, ils donnent le jour même, comme
       l'accueil, alors qu'une notification du soir parle du lendemain (déjà calculé au tour d'avant, eve) */
    const D = !evening ? { s, X } : eve || (z => ({ s: z, X: ravMix(st, z, mo) }))(summary(st, d)), w = D.X.perDay === null ? CD ? money(D.X.v) : 'Paie demain' : money(D.X.perDay) + ' / jour'; eve = { s, X };
    /* widget « prochaines opérations » (Widget.java) : à pointer (p = 1) une opération passée depuis la dernière mise à jour, ou décochée
       (alors montrée à sa date attendue) ; c'est la seule règle du retard côté widget */
    const next = ops(st, st.anchor, d + 62, false, d).filter(x => tripOpens(st, x)).slice(0, 8).map(x => ({ l: real(x), a: sg(x.amount), d: dm(x.late != null ? x.late : x.i), c: x.amount > 0 ? 1 : -1, p: x.i < d || x.late != null ? 1 : 0 }));
    let H = null, x = '';
    if (k.rav) H = X.perDay === null ? { a: m0(X.v), m: 'reste à vivre', u: CD ? to : 'paie demain', t: 'Reste à vivre ' + m0(X.v), y: 'Reste à vivre ' + m0(X.v) + (CD ? ' ' + to : ', paie demain'), z: CD ? to.charAt(0).toUpperCase() + to.slice(1) : 'Paie demain' }
      : { a: m0(X.perDay), m: 'par jour', u: qd ? 'en plus du quotidien' : to, v: m0(X.v) + (qd ? ' à vivre' : ''), vl: qd ? to : 'reste à vivre', t: m0(X.perDay) + ' par jour' + (qd ? ' en plus' : ''), y: m0(X.perDay) + ' par jour ' + (qd ? 'en plus du quotidien' : to), z: 'Reste à vivre ' + m0(X.v) };
    /* la paie : elle prend la tête, puis le cycle qui finit (cycleEnd) et ce qui vient ensuite */
    const pay = k.cycle && !CD ? paydays(st, ref).find(p => p.i === ref && ref > st.anchor) : null, c = pay ? cycleEnd(st, ref) : null, day = ref === d ? 'aujourd\'hui' : 'demain';
    if (c) {
      if (pay.amount > 0) H = { a: '+' + m0(pay.amount), m: 'paie ' + day, u: pay.assumed ? 'date supposée' : '', v: H && X.perDay !== null ? m0(X.perDay) : '', vl: H && X.perDay !== null ? 'par jour ensuite' : '', c: '+', t: 'Paie ' + day + ' : +' + m0(pay.amount), z: '' };
      G.push({ o: 1, l: 'Ce cycle', w: c.v < 0 ? 'Il finit à' : 'Il vous reste', a: m0(c.v), c: c.v < 0 ? '-' : '', sub: c.diff === null ? [] : [{ w: 'par rapport au prévu', a: (c.diff > 0 ? '+' : '') + m0(c.diff), c: c.diff < 0 ? '-' : '+' }], say: c.v < 0 ? 'Ce cycle finit à ' + m0(c.v) : 'Il vous reste ' + m0(c.v) + ' de ce cycle', t: 'Paie ' + day + ' : fin de cycle' });
      if (k.rav) G.push({ o: 1, l: 'Ensuite', w: 'Reste à vivre au ' + dm(s.last), a: m0(X.v) });
      if (ref === d) x = 'bilan';
    }
    if (k.low) {
      if (s.neg !== null && s.neg <= s.to) G.push(Object.assign({ o: 0, l: 'Alerte', w: 'Sous zéro le ' + dm(s.neg), c: 'A', say: 'Sous zéro le ' + dm(s.neg), top: true }, s.low.i === s.neg ? { a: m0(s.low.v) } : { sub: [{ w: 'au plus bas, le ' + dm(s.low.i), a: m0(s.low.v), c: '-' }] }));
      else if (s.low.v < (n.low || 0)) G.push({ o: 5, l: 'Point bas', w: 'le ' + dm(s.low.i), a: m0(s.low.v), say: 'Point bas ' + m0(s.low.v) + ' le ' + dm(s.low.i) });
    }
    /* versement programmé du jour (épargne, Bourse) : à faire, puis à valider dans l'app (programme.js) ; une fois validé, plus rien */
    if (k.prog && (st.settings || {}).prog !== false && d > st.anchor) ops(st, d - 1, d).filter(y => y.kind === 'mensuel' && y.dest && y.amount < 0 && ((st.over || {})[y.id] || {}).ok == null).forEach(y => {
      const nm = api.notifTo(st, y.dest), a = m1(-y.amount); G.push({ o: 2, l: 'À faire', w: nm ? 'Virement vers ' + nm : y.label, a, c: 'F', say: 'À faire : ' + (nm ? 'virement vers ' + nm : y.label) + ', ' + a, prog: 1, dest: y.dest }); });
    /* soldes anciens : l'âge est celui du jour de la notification, même le soir. Carte : le compte se calcule seul ; ce sont les achats qui peuvent manquer */
    const age = d - (CD ? api.cardLast(st, today) : st.anchor);
    if (k.stale && age >= (n.staleDays || 7)) G.push(CD ? { o: 2, l: 'À faire', w: 'Noter vos achats', a: age + ' j', c: 'F', sub: [{ w: 'aucun depuis le ' + dm(d - age) }], say: 'Aucun achat noté depuis ' + age + ' jours', weak: 1 }
      : { o: 2, l: 'À faire', w: 'Mettre vos soldes à jour', a: age + ' j', c: 'F', say: 'À faire : mettre vos soldes à jour', t: 'Mettez vos soldes à jour', weak: 1 });
    /* une poche que le versement du jour finit de remplir (poches.js) */
    ready.filter(y => y.i === d).forEach(y => G.push({ o: 3, l: 'Poche', w: y.p.name, a: 'pleine', c: '+', say: 'La somme est là : ' + y.p.name }));
    if (k.soon) {
      const T = ops(st, Math.max(d, st.anchor), d + 1).filter(y => y.i === d + 1 && tripOpens(st, y) && !(c && y.kind === 'paie')), sum = T.reduce((t, y) => t + y.amount, 0);
      if (T.length) G.push({ o: 4, l: 'Demain', list: T.map(y => ({ w: real(y), a: s1(y.amount), v: y.amount, c: y.amount > 0 ? '+' : '' })), f: s1, say: 'Demain : ' + (T.length > 2 ? T.length + ' opérations, ' + s1(sum) : T.map(y => real(y) + ' ' + s1(y.amount)).join(', ')) });
      else if (H && !c) G.push({ o: 4, l: 'Demain', w: 'Rien de prévu', say: 'Rien de prévu demain', weak: 2 });
    }
    if (k.recap && (st.settings || {}).ticket && (d + 4) % 7 === 0) {
      const wk = ops(st, d - 7, d, true).filter(y => y.kind !== 'exceptionnel' && y.amount < 0).length; x = 'recap';
      G.push({ o: 6, l: 'Semaine', w: wk ? wk + ' prélèvement' + (wk > 1 ? 's' : '') + ' passé' + (wk > 1 ? 's' : '') : 'Aucun prélèvement', n: 'ticket prêt', say: 'Votre ticket de la semaine est prêt', recap: 1 });
    }
    /* s : de quand datent les soldes, à côté du nom de l'app. v, q, u, le reste à vivre dans le volet (Volet.java) : du jour même lui aussi,
       par jour (null : pas de montant par jour) et dernier jour couvert. H et G : pour fullPlan, qui les complète puis les retire */
    out.push(Object.assign({ d: iso(d) }, api.notifLay(H, G), { x, s: CD ? 'dernier achat le ' + dm(d - age) : age > 0 ? 'soldes du ' + dm(st.anchor) : 'soldes à jour', w, p: CD ? 'débit le ' + dm(D.s.card.d) : D.s.pay.i ? 'paie le ' + dm(D.s.pay.i) : '', n: next, v: D.X.v, q: D.X.perDay, u: D.s.last, H, G }));
  }
  return out;
}

/* Import de l'ancien fichier de données */
function fromLegacy(data, today) {
  const st = blank(today), h = data.historique_quotidien, last = h[h.length - 1];
  st.anchor = toDay(last.date);
  st.banks = [{ id: 'b1', name: 'LCL', balance: cents(last.lcl) }, { id: 'b2', name: 'BoursoBank', balance: cents(last.bourso) }];
  st.monthly = data.echeancier_mensuel.map((r, n) => ({ id: 'm' + n, day: r.jour, amount: cents(r.montant), label: r.libelle.split(' (')[0], on: !r.incertain }));
  st.extras = (data.ponctuels_prevus || []).map((p, n) => ({ id: 'x' + n, i: toDay(p.date), amount: cents(p.montant), label: p.libelle.split(' (')[0] }));
  const sal = (data.operations || []).filter(o => o.detail === 'salaire');
  st.pay.salary = sal.length ? cents(sal[sal.length - 1].montant) : 0;
  st.pay.list = data.paies.map(toDay).filter(i => i > st.anchor).map(i => ({ i, amount: st.pay.salary }));
  const ref = data.regles && data.regles.depense_jour_reference; if (ref) st.daily.amount = cents(ref);
  st.history = h.slice(-KEEP_DAYS).map(x => ({ i: toDay(x.date), v: cents(x.total !== undefined ? x.total : x.lcl + x.bourso) }));
  return st;
}

/* nouvelle version de l'app, proposée à l'ouverture : une fois, puis une seconde fois 3 jours plus tard au plus tôt, puis plus jamais pour
   cette version ; une version plus récente repart de zéro. r : ce qui a déjà été proposé {v, n, at (ms)}. Rend l'état à garder, ou null : ne rien montrer. */
const UPD_AGAIN = 3 * 864e5;
function updDue(r, v, now) { r = r && r.v === v ? r : { v, n: 0, at: 0 }; if (r.n >= 2 || (r.n && now - r.at < UPD_AGAIN)) return null; return { v, n: r.n + 1, at: now }; }
/* a plus récente que b : numéros « 4.2.31 » (ou « 3.20.1P ») comparés nombre à nombre */
function verNewer(a, b) { const x = String(a).split('.').map(n => parseInt(n, 10) || 0), y = String(b).split('.').map(n => parseInt(n, 10) || 0); for (let k = 0; k < Math.max(x.length, y.length); k++) if ((x[k] || 0) !== (y[k] || 0)) return (x[k] || 0) > (y[k] || 0); return false; }
/* Les nouveautés à montrer après une mise à jour : les lignes du journal (log : [[version, date, [lignes]]]) plus récentes que from,
   rangées par domaine (« Domaine : texte »), le domaine touché le plus récemment d'abord, ses lignes dans l'ordre où elles sont
   arrivées, les correctifs à la fin ; les lignes ◇ (collections) seulement si col. Rend [[domaine, [textes]]]. */
function newsSince(log, from, col) {
  const G = new Map();
  log.filter(x => verNewer(x[0], from)).forEach(x => {
    const V = new Map();
    x[2].forEach(l => {
      if (l[0] === '◇') { if (!col) return; l = l.slice(1).trim(); }
      const k = l.indexOf(' : '), d = k > 0 ? l.slice(0, k) : '', r = k > 0 ? l.slice(k + 3) : l;
      V.set(d, (V.get(d) || []).concat(r.charAt(0).toUpperCase() + r.slice(1)));
    });
    V.forEach((L, d) => G.set(d, L.concat(G.get(d) || []))); /* le journal va du plus récent au plus ancien */
  });
  const fix = G.get('Correctif'); G.delete('Correctif');
  return [...G].concat(fix ? [['Correctifs', fix]] : []);
}
/* Le journal par x.x : [[« 4.3 », [{ v, e, sub }]]], dans l'ordre du journal. e : l'entrée de la version x.x.X (nulle si le journal ne l'a pas) ; sub : celles
   de ses correctifs et petites évolutions, x.x.X.Y. Avant la 4 (demandé une fois pour toutes, les suivantes gardent x.x) : un seul groupe par version, « 3 », puis « 2 » ;
   dedans chaque 3.X, et sous elle les 3.X.Y. */
function logTree(log) {
  const G = new Map();
  log.forEach(e => {
    const p = String(e[0]).split('.'), k = +p[0] < 4 ? 1 : 2, g = p.slice(0, k).join('.'), v = p.slice(0, k + 1).join('.'); if (!G.has(g)) G.set(g, []);
    const L = G.get(g); let m = L.find(x => x.v === v); if (!m) L.push(m = { v, e: null, sub: [] }); if (p.length > k + 1) m.sub.push(e); else m.e = e;
  });
  return [...G];
}
const api = { ahead, logAfter, logTree, safeIn, keepLog, squeezeLog, keepOlder, easter: easterOf, isOk, payOfMonth, segs, ruleActive, ruleLive, ruleStop, ruleEnd, ruleResume, ruleShape, shapeNext, amtLog, amtAt, amtSet, counted, relPct, weekMax, cycleProg, ravSteps, ravMix, tripReserve, tripKept, tripAdv, tripLife, tripStay, tripReal, tripBig, tripPer, tripPre, tripEarly, tripPlans, tripPlan, tripNet, tripRun, tripEst, updGap, tripBuy, tripSeen, tripOpens, updDue, verNewer, newsSince, lastPay, payEtat, payOn, cycleCurves, curveGap, curveSeries, payAmt, cycleBook, wakeAmount, matelas, monthlySpend, replyGroups, fromReply, tripAt, ruleOcc, movedOcc, wdOf, wdSplit, wdShare, wdAt, dailyAvg, dailyOf, dayMean, weekMon, tripRest, mkey, workday, toWorkday, holidays, KINDS, cycleEnd, normPay, toDay, iso, parts, monthDay, cents, copy, blank, total, paydays, ops, project, summary, due, update, plan, fromLegacy };
/* l'épargne (calc/epargne.js), la Bourse (calc/bourse.js), les poches (calc/poches.js) et les autres complètent E : sous Node ici, dans la page par leur propre <script> */
if (typeof module !== 'undefined') module.exports = Object.assign(api, require('./carte.js')(api), require('./epargne.js')(api), require('./synchro.js')(api), require('./bourse.js'), require('./abonnements.js')(api), require('./flux.js')(api), require('./budget.js')(api), require('./situation.js')(api), require('./programme.js')(api), require('./voyages.js')(api), require('./passees.js')(api), require('./recap-projet.js')(api), require('./ordre.js')(api), require('./cible.js')(api), require('./ligne.js')(api), require('./biens.js')(api), require('./locations.js')(api), require('./voiture.js')(api), require('./selon-le-jour.js')(api), require('./etaler.js')(api), require('./poches.js')(api), require('./notification.js')(api), require('./fiscal.js')(api), require('./bourse-semaine.js')(api), require('./recherche.js')(api), require('./calcul.js')(), require('./echeance.js')(api), require('./bonne-heure.js')(api), require('./dates-marquantes.js'), require('./mosaique.js'), require('./annee.js')(api), require('./annee-vie.js')(api), require('./age.js')(api), require('./xray.js')(), require('./rapport.js'), require('./chute.js'), require('./reprise.js')(api), require('./demo.js')(api)); else root.Engine = api;
})(this);
