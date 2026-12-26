/* Solde : le récap d'un voyage ou d'un projet du Prévisionnel. Pur, testé sous Node (test/recap-projet.js).
   tripRecap : le projet relu dans l'ordre, une étape pour ce qui a été payé avant le début, puis une par jour ; tripPeers : les autres projets
   terminés, pour comparer ; tripReady : celui dont le récap s'ouvre tout seul ; tripFilm : le prévu de chaque jour, et ce qui en passe aux suivants.
   Règle : les chiffres de la page du projet (E.tripRun), jamais un autre calcul ; la somme des étapes fait le total, au centime. Aucune catégorie :
   les dépenses se regroupent par leur propre libellé.
   Dépend de E (engine.js : tripRun, tripEarly, tripStay, wdAt, weekMon ; carte.js : cardOn, cardKnown). Centimes, jours depuis 1970. */
(function (root) {
'use strict';
function makeRecap(E) {
const sum = L => L.reduce((s, x) => s + x, 0), cost = L => -sum(L.map(e => e.amount));
const same = l => String(l || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
/* le quotidien qu'aurait eu ce jour sans le projet : celui de sa semaine, sinon le montant en vigueur ce jour-là (journal dailyHist), selon le jour */
function usualAt(st, i) {
  if (!st.daily.on) return 0; const w = (st.weekDly || {})[E.weekMon(i)]; let a = st.daily.amount;
  if (w && w.a != null) a = w.a; else { const H = (st.dailyHist || []).filter(h => h.i <= i); if (H.length) a = H[H.length - 1].a; }
  return E.wdAt(st, i, a || 0);
}
/* t : aujourd'hui. Rend { done : terminé, hab : le quotidien a continué à côté, only : seulement ce qui est noté est compté, real : la vie est lue
   dans les soldes (sinon, au montant prévu), n : jours du projet, now : rang du jour en cours (1…n),
   steps : [{ i : jour, null pour « avant » ; n : rang, L : dépenses notées, noted, life, est, v : l'étape, cum : dépensé jusque-là, fut : à venir,
   on : faux si un autre projet compte ce jour, unk : fini, mais pas encore lu dans les soldes }],
   total : tout ce qui est noté et vécu ; spent : sans ce qui est daté d'après aujourd'hui ; gap : ce qui reste du budget (négatif : dépassé) ;
   est : jours estimés en attendant une saisie, tant qu'il est en cours ; miss : jours qui attendent cette saisie, une fois terminé (rien n'y est
   inventé : l'estimation est la part du budget, le total tomberait juste à chaque fois) ; before : payé avant ; items : [{ l, a, n, life }] du plus
   gros au plus petit ; top, low : le jour le plus cher et, tout étant connu, le plus calme (null si rien ne les distingue) ; usual : ce que ces
   jours auraient compté chez soi, null si leur vie n'est pas comptée ; half : l'étape où la moitié était partie ; one : la plus grosse dépense }. */
function tripRecap(st, tr, t) {
  const R = E.tripRun(st, tr, t), hab = R.life === 'hab', only = hab || (R.life === 'share' && !R.real), done = t > tr.end, n = tr.end - tr.start + 1, X = st.extras.filter(e => e.trip === tr.id).slice().sort((a, b) => a.i - b.i || a.amount - b.amount);
  const a = E.cardOn(st) ? E.cardKnown(st, t) : st.anchor, early = X.filter(e => E.tripEarly(tr, e)), steps = []; let cum = 0;
  const step = (i, k, L, d) => { const noted = cost(L), life = !d ? 0 : R.real ? d.life : d.life + d.est, est = d && R.real && !done ? d.est : 0, v = noted + life + est; cum += v; steps.push({ i, n: k, L, noted, life, est, v, cum, fut: !!d && i > t, on: !d || hab || d.on, unk: !!d && done && R.real && d.on && i > a }); };
  if (early.length) step(null, 0, early);
  /* une dépense datée d'après la fin (dates du projet raccourcies depuis) compte avec le dernier jour */
  R.days.forEach((d, k) => step(d.i, k + 1, X.filter(e => !E.tripEarly(tr, e) && (e.i === d.i || (d.i === tr.end && e.i > d.i))), d));
  const total = cum, live = sum(steps.map(s => s.life + s.est)), miss = steps.filter(s => s.unk).length;
  const G = new Map(); X.forEach(e => { const k = same(e.label), g = G.get(k) || { l: e.label, a: 0, n: 0 }; g.a -= e.amount; g.n++; G.set(k, g); });
  const items = [...G.values()].concat(live > 0 ? [{ l: '', a: live, n: 0, life: true }] : []).filter(x => x.a > 0).sort((a, b) => b.a - a.a || (a.l < b.l ? -1 : 1));
  const seen = steps.filter(s => !s.fut), spent = seen.length ? seen[seen.length - 1].cum : 0, by = seen.filter(s => s.i != null && !s.unk && (!hab || s.v > 0)).sort((a, b) => b.v - a.v || a.i - b.i);
  const diff = by.length > 1 && by[0].v > by[by.length - 1].v, onD = R.days.filter(d => d.on && d.i <= t), pay = X.filter(e => e.amount < 0).sort((a, b) => a.amount - b.amount);
  return { done, hab, only, real: R.real, n, now: done ? n : Math.max(0, t - tr.start + 1), steps, total, spent, gap: tr.budget - total, est: steps.filter(s => s.est > 0).length, miss, before: cost(early), items,
    top: diff ? by[0] : null, low: diff && done && !miss && !hab && by.length > 2 ? by[by.length - 1] : null, usual: only || !st.daily.on || !onD.length ? null : sum(onD.map(d => usualAt(st, d.i))), days: onD.length,
    half: total > 0 ? steps.find(s => s.cum >= total / 2) || null : null, one: pay[0] || null, count: pay.length };
}
/* ce qu'un projet terminé a coûté, d'après ce qui est connu : ses dépenses notées et la vie de ses jours */
const tripCost = R => R.out + R.lived + (R.real ? 0 : R.est);
/* les projets terminés de même nature (partir, ou rester chez soi), celui-ci compris, du plus récent au plus ancien : ce qu'ils ont coûté en tout et par jour */
function tripPeers(st, tr, t) {
  const hab = E.tripStay(tr);
  return (st.trips || []).filter(x => x.end < t && E.tripStay(x) === hab).map(x => { const R = E.tripRun(st, x, t), v = tripCost(R), n = x.end - x.start + 1; return { id: x.id, tr: x, v, n, per: Math.round(v / n) }; }).filter(x => x.v > 0).sort((a, b) => b.tr.end - a.tr.end || b.tr.start - a.tr.start);
}
/* le récap à montrer de lui-même : terminé depuis deux semaines au plus, jamais montré (tr.seen, le jour où il l'a été), avec au moins une
   dépense connue : sans rien à dire, il attend la prochaine mise à jour. Le dernier terminé d'abord */
const tripReady = (st, t) => (st.trips || []).filter(tr => !tr.seen && t > tr.end && t <= tr.end + 14).sort((a, b) => b.end - a.end).find(tr => tripCost(E.tripRun(st, tr, t)) > 0) || null;
/* Le film du récap : ce que chaque jour avait, et ce qu'il laisse aux suivants. Seulement quand le reste d'un jour passe vraiment aux autres (budget
   partagé, ou montant par jour avec report), que la vie est lue dans les soldes et que le projet tient en quatorze jours ; null sinon, ou s'il ne
   restait rien à partager au départ. C : tripRecap. Rend { own : le reste va au seul lendemain, sinon à tous les jours qui restent ; early : payé avant ;
   split : dépenses réparties, share : leur part par jour, parts : [{ k : leur étape, a }] ; box : la case de chaque jour au départ ; days : un par jour
   du projet compté ici, [{ k : son étape dans C.steps, apart : noté hors de sa case, use : pris dessus, box : les cases ce jour-là (de lui au dernier),
   left : ce qu'il laisse (négatif : pris aux suivants), next : les cases d'après, null si la journée n'est pas finie }] }.
   Une dépense répartie l'est dès le départ, même payée en route ; une dépense datée d'après aujourd'hui ne baisse les cases qu'à partir du premier jour
   sans solde saisi, comme sur la page du projet. */
function tripFilm(st, tr, t, C) {
  const R = E.tripRun(st, tr, t), S = C.steps, D = S.map((s, k) => ({ s, k })).filter(x => x.s.i != null && x.s.on), n = D.length; if (!R.carry || !R.real || C.miss || C.n > 14 || n < 2 || t < tr.start) return null;
  const own = R.life === 'own', isS = e => R.mode[e.id] === 'split' && e.amount < 0 && e.i <= t, isD = e => R.mode[e.id] === 'day', pos = v => Math.max(0, v);
  const parts = S.flatMap((s, k) => s.L.filter(isS).map(e => ({ k, a: -e.amount }))), split = sum(parts.map(x => x.a)), early = S[0].i == null ? cost(S[0].L.filter(e => !isS(e))) : 0;
  const last = E.cardOn(st) ? E.cardKnown(st, t) : st.anchor, later = cost(S.filter(s => s.fut).flatMap(s => s.L)), P = own ? E.tripPlans(st, tr).plan : null, days = []; let rem = tr.budget - R.keep - early - split, run = 0, m = 0, seen = later;
  if (own && ((st.log || []).find(l => !l.err && l.after != null) || { i: Infinity }).i >= tr.start) return null; /* des jours d'avant la première saisie : rien n'en est reporté */
  const box = D.map(x => own ? P[x.s.i] || 0 : pos(rem) / n); if (!(sum(box) > 0)) return null;
  S.forEach((s, k) => {
    if (s.i == null || s.fut) return; const use0 = cost(s.L.filter(isD)), apart = cost(s.L.filter(e => !isS(e) && !isD(e))); rem -= apart; if (s.i > last) { rem -= seen; seen = 0; } if (!s.on) return;
    const use = use0 + s.life + s.est, N = n - m, had = own ? box[m] + run : rem / N, left = had - use, over = C.done || s.i < t, rest = D.slice(m + 1); rem -= use; run = left;
    days.push({ k, apart, use, left, box: own ? [pos(had)].concat(box.slice(m + 1)) : Array(N).fill(pos(had)), next: !over ? null : own ? rest.map((x, j) => pos(box[m + 1 + j] + (j ? 0 : run))) : rest.map(() => pos(rem) / (N - 1)) }); m++;
  });
  return { own, early, split, share: split / n, parts, box, cols: D.map(x => x.k), days };
}
return { tripRecap, tripCost, tripPeers, tripReady, tripFilm, tripUsual: usualAt };
}
if (typeof module !== 'undefined') module.exports = makeRecap; else Object.assign(root.Engine, makeRecap(root.Engine));
})(this);
