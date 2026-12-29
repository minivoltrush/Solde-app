/* Solde : historique des soldes, sans interface (soldes saisie par saisie, semaine, budget de la semaine, statistiques).
   makeHistory(E, getS, getT, opt) : chaque fonction exportée relit l'état (getS) avant de calculer ;
   hChain est mémorisé jusqu'au prochain clear() (appelé à chaque affichage et à chaque sauvegarde).
   Carte à débit différé (E.cardOn) : S est ici l'état rendu par E.cardView, où chaque jour se ferme sur le solde moins les achats notés ; tout ce
   fichier s'applique alors sans rien y changer, sauf le dernier jour connu (seenI) et la période (pkSpan). */
(function (root) {
'use strict';
function makeHistory(E, getS, getT, opt) {
  opt = opt || {}; let S = null;
  const T = () => getT(), now = () => (opt.now ? opt.now() : Date.now()), rbIsMonthly = o => (opt.rbIsMonthly ? opt.rbIsMonthly(o) : false);
  let memo = null, seen = null, plans = new Map();
  /* l'état lu par ce fichier : S, ou la vue de la carte, gardée jusqu'au prochain clear() */
  function view(st) {
    if (!st || !E.cardOn(st)) return st; const k = [st, st.log, (st.log || []).length, st.card, st.card.ops, T(), (st.moves || []).length, (st.recv || []).length, String((st.settings || {}).hAct)];
    if (seen && seen.k.every((x, z) => x === k[z])) return seen.v; S = st; const v = E.cardView(st, T(), now(), hActW()); seen = { k, v }; return v;
  }
  /* dernier jour dont la dépense est connue : celui de la dernière saisie, aujourd'hui avec la carte */
  const seenI = () => E.cardOn(S) ? T() : S.anchor;
  const memoKey = () => [S, S.spr, (S.spr || []).length, E.sprOn(S), S.log, (S.log || []).length, T(), String(S.settings && S.settings.hAct), (S.recv || []).length, (S.moves || []).length, (S.extras || []).length, S.daily && S.daily.amount, S.daily && S.daily.on, (S.dailyHist || []).length, S.daily && S.daily.wd && S.daily.wd.on ? S.daily.wd.P : null];
  function hChain() { const k = memoKey(); if (memo && memo.k.length === k.length && memo.k.every((x, z) => x === k[z])) return memo.v; const v = hChainRaw(); memo = { k, v }; return v; }
/* ---------- Historique des soldes : méthode de saisie à saisie ----------
   Chaque mise à jour est un relevé daté. Entre deux relevés A et B :
   variation réelle = solde B − solde A ; prévu = opérations passées entre A et B (validées ou cochées en avance)
   + quotidien au prorata des heures actives ; imprévu = réel − prévu. Une opération « pas encore passée » compte dans l'intervalle où elle passe.
   Une dépense exceptionnelle saisie reste visible mais n'entre pas dans l'apprentissage du quotidien. Une erreur de saisie est ignorée. */
function hOp(s) { const m = String(s).match(/\s(-?\d+(?:\.\d+)?)$/); return { l: m ? String(s).slice(0, m.index) : String(s), a: m ? Math.round(parseFloat(m[1]) * 100) : 0 }; }
const hActW = () => { const a = S.settings.hAct || [8, 22]; return [a[0], Math.max(a[0] + 1, a[1])]; };
const hActLen = () => { const [a, b] = hActW(); return b - a; };
const hTs = l => l.at > 1e11 ? l.at : new Date(E.iso(l.i) + 'T12:00:00').getTime();
/* heures actives entre deux instants, réparties par jour */
function hActSplit(t0, t1) {
  const out = []; if (!(t1 > t0)) return out; const [a, b] = hActW(), cur = new Date(t0); cur.setHours(0, 0, 0, 0);
  while (cur.getTime() < t1) { const s = new Date(cur), e = new Date(cur); s.setHours(a, 0, 0, 0); e.setHours(b, 0, 0, 0); const x = Math.max(t0, s.getTime()), y = Math.min(t1, e.getTime()); if (y > x) out.push({ d: (cur.getDay() + 6) % 7, h: (y - x) / 36e5, i: E.toDay(cur.getFullYear() + '-' + String(cur.getMonth() + 1).padStart(2, '0') + '-' + String(cur.getDate()).padStart(2, '0')) }); cur.setDate(cur.getDate() + 1); }
  return out;
}
/* Dépenses étalées (calc/etaler.js). hSprTo : ce que la dépense x a pris au quotidien jusqu'à l'instant ts, au fil des heures actives de chaque jour.
   hSpr : sur un intervalle entre deux saisies, les parts de ses jours moins ce qui y a été payé (négatif le jour de l'achat, puis positif) ; les
   parts d'avant la saisie qui l'a vue partir comptent dans celle-ci. hShare : la part du jour i que la dernière saisie n'a pas encore vue, déjà payée.
   hSprCash : depuis le jour a, ce que le compte a vraiment payé de plus que le quotidien compté (payé d'avance), ou de moins (payé avant a). */
const hSprTo = (x, ts) => { const d = new Date(ts), [a, b] = hActW(), h = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; return E.sprTo(S, x, dayIx(d), Math.max(0, Math.min(1, (h - a) / (b - a)))); };
const dayIx = d => E.toDay(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'));
const hSpr = (t0, t1) => !E.sprOn(S) ? 0 : S.spr.reduce((t, x) => x.at > t1 || t0 > x.at + 100 * 864e5 ? t : t + hSprTo(x, t1) - (t0 < x.at ? x.a : hSprTo(x, t0)), 0);
const hLast = () => { const L = S.log || []; for (let k = L.length - 1; k >= 0; k--) if (!L[k].err && L[k].after != null) return L[k]; return null; };
function hShare(i) {
  if (!E.sprOn(S)) return 0; const l = hLast(), d = l ? dayIx(new Date(hTs(l))) : -1; if (i < d) return 0;
  return i > d ? E.sprAt(S, i) : S.spr.reduce((t, x) => i < x.i || i > x.i + 75 ? t : t + E.sprTo(S, x, i, 1) - hSprTo(x, hTs(l)), 0);
}
function hSprCash(a) {
  const l = E.sprOn(S) && hLast(); if (!l) return 0; const ts = hTs(l);
  return S.spr.reduce((t, x) => t + (x.i >= a ? x.a - hSprTo(x, ts) : ts >= dayTs(a) ? E.sprTo(S, x, a, 0) - hSprTo(x, ts) : 0), 0);
}
const hActHours = (t0, t1) => hActSplit(t0, t1).reduce((t, x) => t + x.h, 0);
/* ce qui a été dépensé entre deux saisies se répartit sur ses heures actives ; selon le jour (E.wdShare), chaque heure pèse ce que pèse son jour :
   un samedi en prend plus qu'un lundi, un jour de projet à 70 € cinq fois plus qu'un jour à 14 € (un dixième au moins, pour qu'aucun jour ne
   disparaisse ; 1 partout quand chaque jour vaut pareil, et pendant un projet sans dépense du quotidien). Quand tout est dépensé comme prévu, aucun
   jour n'a donc d'écart, où que tombent les mises à jour. Le poids d'un jour de projet (hWDay) : ce que le projet prévoyait par jour au départ, ou le
   montant choisi pour ce jour, moins ce qui y est noté (un repas ; un achat plus gros que cette part ne remplace pas la vie du jour, il n'en retire rien).
   Pas sa part du moment : un dépassement la réduit sans rien dire de ce que la vie coûte. hWSplit : comme hActSplit, avec ce poids, g ; hWSum : leur somme ; c.G : celle de tout l'intervalle. */
function hWDay(i) {
  const tr = E.tripAt(S, i), n = tr ? dlyAvg(i) : 0; if (!tr) return E.wdShare(S, i); if (!(n > 0)) return 1;
  const P = tripP(tr); let k = tr.start; while (k < i && E.tripAt(S, k) !== tr) k++;
  const a = E.tripLife(tr) === 'own' ? E.tripPer(tr, i) : P.plan[k] || 0, q = P.on[i] || 0; return (q > a ? a : a - q) / n;
}
const hWSplit = (t0, t1) => hActSplit(t0, t1).map(x => { x.g = x.h * Math.max(.1, hWDay(x.i)); return x; });
const hWSum = (t0, t1) => hWSplit(t0, t1).reduce((t, x) => t + x.g, 0);
/* La dépense d'un intervalle entre deux saisies (hSpend), jour par jour : la seule répartition de l'app (semaine, projets, rythme, cartes de jour). Toute
   dépense est donc comptée, sur un jour et un seul. Ce que l'app sait reste sur son jour : la part d'une dépense étalée, au centime ; le reste suit les
   heures actives (hWSplit). Deux saisies dans la même nuit : le jour qui s'achève (hEve). [{ i, h, g, a : dépensé, r : ce que les dépenses étalées y
   ajoutent, moins ce qui y a été payé (leur somme fait c.spr), s : leur part, comprise dans a }] */
function hDays(c) {
  const t0 = hTs(c.prev.l), t1 = hTs(c.l), L = hWSplit(t0, t1), P = c.rec || !E.sprOn(S) ? {} : hSprDays(t0, t1); if (!L.length) L.push({ i: hEve(c), h: 0, g: 1 });
  let own = hSpend(c), G = 0; for (const i in P) own -= P[i].a; L.forEach(x => { G += x.g; }); L.forEach(x => { const p = P[x.i]; x.a = own * x.g / G + (p ? p.a : 0); x.r = p ? p.a - p.p : 0; x.s = p ? p.a : 0; delete P[x.i]; });
  for (const i in P) L.push({ i: Number(i), h: 0, g: 0, a: P[i].a, r: P[i].a - P[i].p, s: P[i].a }); return L;
}
/* le même intervalle, pour un budget (semaine, projet) : une rentrée probable (hRise) n'est pas une dépense négative, elle cache la vraie dépense, qui vaut
   alors le prévu ; sinon un remboursement gonflerait d'autant ce qui est « à dépenser cette semaine » */
const hLived = c => hRise(c) ? hActSplit(hTs(c.prev.l), hTs(c.l)).map(x => ({ i: x.i, h: x.h, a: lifeDay(x.i, c.l) * x.h / hActLen() })) : hDays(c);
const hEve = c => { const d = new Date(hTs(c.prev.l)); return dayIx(d) - (d.getHours() < hActW()[0] ? 1 : 0); };
/* sur cet intervalle, la part des dépenses étalées de chaque jour (a) et ce qui en a été payé ce jour-là (p) ; les parts d'avant la saisie qui en a vu
   partir une vont à son premier jour, comme dans hSpr */
function hSprDays(t0, t1) {
  const out = {}, at = i => out[i] || (out[i] = { a: 0, p: 0 }), a = dayIx(new Date(t0)), b = dayIx(new Date(t1));
  S.spr.forEach(x => { if (x.at > t1 || t0 > x.at + 100 * 864e5) return; let k = 0; if (t0 < x.at) at(dayIx(new Date(x.at))).p += x.a; else k = hSprTo(x, t0);
    for (let i = a; i <= b; i++) { const q = i === b ? hSprTo(x, t1) : E.sprTo(S, x, i, 1); if (q !== k) at(i).a += q - k; k = q; } });
  return out;
}
/* les dépenses notées d'un projet ne sont pas des opérations attendues ; leur table est faite une fois par calcul (dix ans de saisies) */
const hPlanner = () => { const T = new Set((S.extras || []).filter(e => e.trip && !e.pre).map(e => e.amount + '\n' + e.label)); return o => o.k !== 'voyage' && !o.t && !/ : reste du budget$/.test(o.l) && (!!o.x || !T.has(o.a + '\n' + o.l)); };
const hPlanned = o => hPlanner()(o);
/* projet qui remplace le quotidien : la part prévue de ses jours et ce qui y est noté (E.tripPlans), lus une fois par appel ; tripDly : la part
   du jour, null chez soi et hors projet */
const tripP = tr => { let p = plans.get(tr); if (!p) plans.set(tr, p = E.tripPlans(S, tr)); return p; };
const tripDly = i => { const tr = E.tripAt(S, i); return tr ? tripP(tr).plan[i] || 0 : null; };
const tripNoted = (tr, i) => (S.extras || []).some(e => e.trip === tr.id && !E.tripEarly(tr, e) && e.amount < 0 && !(e.i > i));
/* un voyage qui ne compte que ce qui est noté : ce qui reste du budget, partagé entre les jours qui restent le jour j (aujourd'hui d'office) */
const tripNext = (tr, j, X) => Math.round(Math.max(0, E.tripRest(X || S, tr) - ((E.tripAdv(tr) || {}).keep || 0)) / (tr.end - Math.max(j == null ? T() : j, tr.start) + 1));
/* La vraie dépense des jours de chaque projet qui remplace le quotidien, d'après les saisies : hors opérations et dépenses exceptionnelles, répartie
   comme partout (hDays), jamais négative ; une rentrée probable la cache, elle vaut alors le prévu. { id du projet : { jour :
   centimes } } ; posée dans l'état (tr.use, E.tripUsed) à chaque enregistrement : le moteur la retire du budget du projet. */
function tripUse() {
  const out = {}; (S.trips || []).forEach(tr => { if (!E.tripStay(tr)) out[tr.id] = {}; }); if (!Object.keys(out).length) return out;
  hChain().forEach(c => { if (c.tot == null || !c.prev || c.rec) return; hLived(c).forEach(x => { const tr = x.a > 0 && E.tripAt(S, x.i); if (tr) out[tr.id][x.i] = (out[tr.id][x.i] || 0) + x.a; }); });
  /* arrondi sur le cumul : les jours font le total au centime */
  Object.values(out).forEach(u => { let c = 0; Object.keys(u).sort((a, b) => a - b).forEach(i => { const v = Math.round(c + u[i]) - Math.round(c); c += u[i]; if (v) u[i] = v; else delete u[i]; }); });
  return out;
}
/* opérations passées lors d'une mise à jour : enregistrées depuis la 3.19, reconstituées pour les plus anciennes */
const hPassC = new WeakMap();
function hPass(l, k) {
  if (l.pass) return l.pass; if (hPassC.has(l)) return hPassC.get(l);
  const L = S.log || [], prevI = k ? L[k - 1].i : l.i - 35, cand = E.ops(S, Math.min(prevI, l.i - 1) - 3, l.i + 6, true);
  const find = lab => cand.filter(x => x.label === lab && x.amount).sort((a, b) => Math.abs(a.i - l.i) - Math.abs(b.i - l.i))[0];
  const out = (l.done || []).map(lab => { const o = find(lab); return o ? { l: lab, a: o.amount, k: o.kind || '' } : null; }).filter(Boolean).concat((l.early || []).map(s => { const o = hOp(s); return { l: o.l, a: o.a, k: '' }; }));
  hPassC.set(l, out); return out;
}
/* montant du quotidien d'un jour passé : la part prévue d'un projet, sinon la moyenne en vigueur, selon le jour de la semaine (E.wdAt) */
function dlyDay(i, l) { const tv = tripDly(i); return tv != null ? tv : E.wdAt(S, i, dlyAvg(i, l)); }
/* ce que la vie de ce jour devrait coûter, face à la dépense réelle (hSpend) : le même montant, moins ce qui est noté et pris sur la part d'un jour
   de projet. Une dépense notée compte le jour de l'achat, débitée ce jour-là ou plus tard : l'écart d'un jour ne dépend ni du jour où la banque
   passe l'opération, ni du nombre de mises à jour */
const lifeDay = (i, l) => { const tr = E.tripAt(S, i); return tr ? E.tripNet(tripP(tr), i) : dlyDay(i, l); };
/* la moyenne par jour en vigueur : semaine posée, sinon historique daté des montants (depuis la 3.28), sinon celui de la saisie (avant) */
function dlyAvg(i, l) {
  if (S.daily && S.daily.on === false && !(S.dailyHist || []).length) return l && l.dly != null ? l.dly : 0;
  const w = S.weekDly && S.weekDly[E.weekMon(i)]; if (w && w.a != null) return w.a;
  const H = S.dailyHist || []; if (H.length && i >= H[0].i) { let a = H[0].a; H.forEach(h => { if (h.i <= i) a = h.a; }); return a; }
  if (l && l.dly != null) return l.dly; const L = (S.log || []).find(x => x.i >= i && x.dly != null); return L ? L.dly : (S.daily.on ? S.daily.amount : 0);
}
/* paie attendue entre deux saisies (jour de paie du mois, à 4 jours près, ou date enregistrée) : son montant, sinon 0 */
function hPayIn(a, b) {
  const P = S.pay || {}, amt = (P.list && P.list.length ? P.list[P.list.length - 1].amount : 0) || P.salary || 0; if (!amt || !P.day) return 0;
  if ((P.list || []).some(p => p.i > a - 1 && p.i <= b + 1)) return (P.list.find(p => p.i > a - 1 && p.i <= b + 1) || {}).amount || amt;
  const p0 = E.parts(a - 4), p1 = E.parts(b + 4); for (let y = p0.y, m = p0.m; y < p1.y || (y === p1.y && m <= p1.m); m === 11 ? (y++, m = 0) : m++) { const d0 = E.monthDay(y, m, P.day), dw = E.toWorkday ? E.toWorkday(d0, -1) : d0; if ((d0 > a - 4 && d0 <= b + 1) || (dw > a - 4 && dw <= b + 1)) return amt; }
  return 0;
}
/* ce qui bouge les comptes sans être une opération à cocher : virements faits, puis sommes attendues reçues ; to : le compte d'en face */
const hMoves = () => (S.moves || []).filter(m => !m.prog && m.t).map(m => ({ t: m.t, a: (/^cc:/.test(m.to) ? m.amount : 0) - (/^cc:/.test(m.from) ? m.amount : 0), l: m.lab || 'Virement', k: 'move', i: m.i, to: /^cc:/.test(m.from) ? m.to : m.from })).filter(x => x.a)
  .concat((S.recv || []).filter(r => r.got && r.got.t).map(r => ({ t: r.got.t, a: r.got.a, l: r.name + ' (reçu)', k: 'recv', i: r.got.i, p: r.dueI != null ? r.dueI : null })));
function hChainRaw() {
  const L = S.log || [], out = [], len = hActLen(); let prev = null, carry = [];
  const MV = hMoves(), bare = ({ t, ...x }) => x, planned = hPlanner();
  L.forEach((l, n) => {
    const k = l.k0 != null ? l.k0 : n; if (l.after == null) return; const pass = carry.concat(hPass(l, n));
    if (l.err) { carry = pass; out.push({ l, k, err: true }); return; }
    if (!prev || l.cut) { out.push({ l, k, first: true }); prev = { l, k }; carry = []; return; }
    const t0 = hTs(prev.l), t1 = hTs(l); pass.push(...MV.filter(x => x.t > t0 && x.t <= t1).map(bare));
    let ops = pass.filter(planned).reduce((t, o) => t + o.a, 0); const SP = hWSplit(hTs(prev.l), hTs(l)), H = SP.reduce((t, x) => t + x.h, 0), G = SP.reduce((t, x) => t + x.g, 0), dd = SP.map(x => dlyDay(x.i, l)), dl = SP.map(x => lifeDay(x.i, l)), dly = dd.length && dd.every(v => v === dd[0]) ? dd[0] : (l.dly != null ? l.dly : S.daily.amount), dlyVar = dd.some(v => v !== dd[0]), real = l.after - prev.l.after; let daily = -Math.round(SP.reduce((t, x, z) => t + dl[z] * x.h, 0) / len), spr = l.rec ? 0 : hSpr(t0, t1), tot = real - ops - spr - daily;
    /* soldes reconstitués : les sorties sont des dépenses, sauf les opérations mensuelles déclarées ; les rentrées n'en sont pas */
    if (l.rec) { const P = (l.ops || []).filter(o => o.mv || o.a > 0 || rbIsMonthly(Object.assign({ d: l.i }, o))).map(o => ({ l: o.l, a: o.a, k: 'op' })), po = P.reduce((t, o) => t + o.a, 0); out.push({ l, k, prev, real, ops: po, daily: real - po, tot: 0, exc: 0, ord: 0, H, G, dly, pass: P, rec: true }); prev = { l, k }; carry = []; return; }
    /* trou entre la fin des relevés et la première saisie : rien à comparer */
    if (prev.l.rec && hTs(l) - hTs(prev.l) > 2.5 * 864e5) { out.push({ l, k, prev, real, gap: Math.round((hTs(l) - hTs(prev.l)) / 864e5), H, G, dly }); prev = { l, k }; carry = []; return; }
    /* salaire arrivé sans être coché : reconnu comme attendu (même en saisie manuelle) */
    if (tot > 0 && !pass.some(o => o.k === 'paie' || /^Salaire/.test(o.l))) { const sal = hPayIn(prev.l.i, l.i); if (sal && tot >= sal * .6) { pass.push({ l: 'Salaire (reconnu)', a: sal, k: 'paie', auto: 1 }); ops += sal; tot -= sal; } }
    /* voyage : sh, la part de son budget sur cet intervalle ; nx, ce que les dépenses notées de ces jours en prennent : ce sont des opérations, le
       quotidien attendu (daily, lifeDay) est la part sans elles. Tout noter ou ne rien noter donne ainsi le même écart. */
    const sum = f => SP.reduce((t, x, z) => t + (E.tripAt(S, x.i) ? f(z) * x.h : 0), 0) / len, sh = Math.round(sum(z => dd[z])), nx = sh ? Math.round(sum(z => dd[z] - dl[z])) : 0;
    const exc = l.exc ? l.exc : l.ex ? Math.max(0, -tot) : 0;
    out.push({ l, k, prev, real, ops, spr, daily, tot, exc, ord: tot + exc, H, G, dly, dlyVar, sh, nx, pass: pass.filter(planned) }); prev = { l, k }; carry = [];
  });
  return out;
}
/* Les opérations, une par une : celles comptées par les mises à jour faites depuis le jour a, puis celles arrivées après la dernière (c : null), déjà
   dans le solde estimé. c : la mise à jour qui l'a comptée ; ses « opérations passées » (c.ops) en sont la somme. L'opération est retrouvée parmi celles du
   moteur : à son identifiant (pass.o) ou, avant la 4.4.9.3, au même libellé et au même montant, au plus près de la mise à jour ; la paie, à sa nature.
   i : son jour réel (calc/passees.js), jamais après cette mise à jour ; p : le jour prévu ; null s'ils ne sont plus connus (supprimée depuis).
   id : son identifiant si son jour peut se changer, to : le compte d'en face, trip : son projet. Rend [{ i, p, l, a, k, id, to, trip, c }]. */
function hPassed(a) {
  const CH = hChain(), C = CH.filter(c => c.pass && c.l.i >= a), l = hLast(), t = T(), lo = Math.min(S.anchor, ...C.map(c => c.prev.l.i)) - 40 - E.REAL_BACK, O = E.ops(S, lo, t + 6, true).filter(o => o.amount && o.kind !== 'voyage'), seen = new Set();
  const cap = (i, c) => c && i != null ? Math.min(i, c.l.i) : i, due = (p, o) => p.k === 'move' && p.i != null ? p.i : p.p != null ? p.p : o ? o.due != null ? o.due : o.i : null;
  const line = (p, o, c) => ({ i: cap(p.i != null ? p.i : o ? o.i : due(p, o), c), p: due(p, o), id: o && E.realCan(o.kind) ? o.id : '', l: p.l, a: p.a, k: p.k || (o ? o.kind : ''), to: p.to || (o && (o.dest || mvTo(o))) || '', trip: o && o.trip || '', c });
  const mvTo = o => { const m = o.move && (S.moves || []).find(x => x.id === o.move); return m ? (/^cc:/.test(m.from) ? m.to : m.from) : ''; };
  const find = (p, j) => { if (p.i != null) return null; if (p.o && p.k !== 'paie') { seen.add(p.o); return O.find(x => x.id === p.o) || null; } const o = O.filter(x => !seen.has(x.id) && x.i <= j + 5 && (p.x ? x.id === p.x : p.k === 'paie' ? x.kind === 'paie' : x.label === p.l && x.amount === p.a)).sort((x, y) => Math.abs(x.i - j) - Math.abs(y.i - j))[0]; if (o) seen.add(o.id); return o || null; };
  const L = C.flatMap(c => c.pass.map(p => line(p, find(p, c.l.i), c)));
  const N = E.ops(S, S.anchor, t, false, t).filter(o => o.amount && o.kind !== 'voyage' && (o.i < t || E.isOk(S, o.id))).map(o => { const w = (S.over || {})[o.id] || {}, z = line({ l: o.label, a: o.amount, k: o.kind === 'move' ? '' : o.kind }, o, null); return Object.assign(z, { k: o.kind, i: Math.min(o.i, w.on != null ? w.on : o.i, w.ok != null ? w.ok : o.i), id: '' }); }).concat((l ? hMoves().filter(x => x.t > hTs(l)) : []).map(p => line(p, null, null)));
  const day = o => o.i != null ? o.i : o.c ? o.c.l.i : t, at = o => o.c ? CH.indexOf(o.c) : CH.length; return L.concat(N).sort((x, y) => at(x) - at(y) || day(x) - day(y));
}
/* Dépense réelle hors opérations prévues et hors exceptionnel, sur l'intervalle (positive) ; d'une dépense étalée, seule la part de ses jours.
   variation réelle = opérations + spr (hSpr) + quotidien attendu + écart. hCash : ce que le compte a vraiment payé, dépenses étalées entières. */
const hSpend = c => -c.daily - c.ord, hCash = c => hSpend(c) - (c.spr || 0);
const dayTs = d => new Date(E.iso(d) + 'T00:00:00').getTime();
const ecartWord = v => Math.abs(v) <= 1000 ? 'dans le prévu' : v < 0 ? 'dépassement' : 'marge';
/* ---------- La semaine (lundi → dimanche) : dépensé, prévu à ce jour et écart ----------
   La somme de ses jours (weekDays), dans la langue de son budget (weekBudget) : le prévu à ce jour est la part du budget déjà écoulée à la dernière
   mise à jour. Un jour ordinaire : son montant, au prorata de ses heures actives. Un jour de projet : ce que le projet lui ouvre (dayBud) ; une fois
   fini, ce qu'il a coûté, puisque le reste est retourné au projet (pkBack). L'écart ne dépasse donc jamais ce qui est encore à dépenser (pocket) ;
   l'écart d'un jour de projet à sa part prévue se lit dans l'historique (hChain). n : mises à jour, last : la dernière, Hw : heures connues. */
function weekStat(a, CH) {
  CH = CH || hChain(); const w0 = dayTs(a), w1 = dayTs(a + 7), len = hActLen(); let spent = 0, prev = 0, n = 0, last = null, Hw = 0;
  CH.forEach(c => {
    if (c.tot == null || !c.prev || !(c.H > 0)) return; const t0 = hTs(c.prev.l), t1 = hTs(c.l); if (t1 <= w0 || t0 >= w1) return; const SP = hActSplit(Math.max(t0, w0), Math.min(t1, w1)); if (!SP.length) return;
    n++; last = Math.max(last || 0, Math.min(t1, w1)); SP.forEach(x => { Hw += x.h; if (!E.tripAt(S, x.i)) prev += dlyDay(x.i, c.l) * x.h / len; });
  });
  weekDays(a, 7, CH).forEach(d => {
    spent += d.spent; const tr = d.cov ? E.tripAt(S, d.i) : null; if (!tr) return; const v = dayBud(d.i, CH), end = pkBack(d.i) && d.i < pkDay();
    const k = dayDue(d.i, v); prev += k + (v - k) * (end ? 1 : Math.min(1, d.cov / len));
  });
  return { a, n, spent: Math.round(spent), prev: Math.round(prev), ord: Math.round(prev - spent), last, Hw };
}
const weekMon = t => t - (t + 3) % 7;
/* du montant v du jour en cours (dayBud, pkDay), ce qui ne suit pas ses heures, quand c'est un jour de projet : avec le report, ce que les jours d'avant ont
   laissé, ou pris, est là dès le matin ; sinon, ce qui a été dépensé au-delà de sa part est pris tout de suite sur les jours suivants. Le reste, sa part
   du matin, est son rythme : le prévu à ce jour (weekStat) et la dépense à confirmer (pkUnk) avancent avec elle */
function dayDue(i, v) {
  const tr = i === pkDay() && E.tripAt(S, i); if (!tr || !E.tripReal(tr)) return 0; const R = E.tripRun(S, tr, i), d = R.days[i - tr.start];
  return R.life === 'own' && R.carry ? Math.min(v, R.was) : Math.max(0, d.life - Math.max(0, d.plan - d.noted));
}
/* Le budget d'un jour dans les vues du budget (semaine, Montant par jour, widgets) : le quotidien, ou ce qu'un projet ouvre ce jour-là (E.tripRun, cr).
   Projet qui compte la vraie dépense : un jour passé est réglé (il vaut ce qui a été dépensé), aujourd'hui garde ce qu'il lui reste, les suivants ont
   leur part : le même chiffre que sur la page du projet. S'il ne compte que ce qui est noté : sa part prévue ; dès qu'une dépense est notée sur
   place, elle sort de ces vues (c'est une opération) et le reste se repartage (tripNext), un jour passé ne garde que ce qui a servi sans être noté. */
function dayBud(i, CH) {
  const t = pkDay(), tr = E.tripAt(S, i); if (!tr) return i <= T() ? dlyDay(i) : E.dailyOf(S, i);
  if (E.tripReal(tr) || E.tripLife(tr) === 'own') return E.tripRun(S, tr, t).days[i - tr.start].cr;
  if (!tripNoted(tr)) return tripDly(i); if (i >= t) return tripNext(tr, t);
  return Math.round(Math.max(0, Math.min(weekDays(i, 1, CH)[0].spent, lifeDay(i))));
}
/* le reste d'un jour de projet retourne au projet une fois la journée finie : il quitte la semaine, et le projet le partage entre ses jours, le garde
   pour le lendemain ou, terminé, le rend au reste à vivre. Un projet qui ne compte ni la vraie dépense ni rien de noté : ses jours s'ajoutent comme
   les autres */
const pkBack = i => { const tr = E.tripAt(S, i); return !!tr && (E.tripReal(tr) || (E.tripLife(tr) === 'share' && tripNoted(tr))); };
const weekBudget = a => { let t = 0; for (let i = a; i < a + 7; i++) t += dayBud(i); return t; };
/* de quoi est fait weekBudget : [{ trip : nom du voyage ou null (quotidien), a : montant du jour, n : jours }], total au centime */
function weekParts(a) {
  const out = []; for (let i = a; i < a + 7; i++) { const tr = E.tripAt(S, i), trip = tr ? tr.name : null, v = dayBud(i), p = out.find(x => x.trip === trip && x.a === v); if (p) p.n++; else out.push({ trip, a: v, n: 1 }); }
  return out;
}
const weekSet = a => (S.weekDly || {})[a] || null;
/* Où en est la dépense étalée x (E.sprDays), au jour du budget. L, ses jours : a, sa part ; o, celle des autres dépenses étalées ; cr, le montant du jour ;
   h, ses heures couvertes par des saisies ; w, ce qui y a été dépensé à côté (une rentrée probable le cache : le prévu). k : jours commencés ; got et
   left : ce qu'ils ont pris, ce que les suivants prendront, leur somme fait le montant ; day : ce que le budget laisse à côté, en moyenne, de chaque
   jour encore ouvert, négatif si la dépense le dépasse, null une fois finie ; sp et pr : dépensé à côté, et prévu pour les mêmes heures. */
function hSprSee(x, CH) {
  CH = CH || hChain(); const t = Math.max(pkDay(), Math.min(x.i, T())), len = hActLen(), L = E.sprDays(S, x).map(d => Object.assign(d, { cr: dayBud(d.i, CH), h: 0, w: 0 })), by = new Map(L.map(d => [d.i, d])), free = d => d.cr - d.a - d.o;
  CH.forEach(c => { if (c.tot == null || !c.prev || hTs(c.l) <= dayTs(x.i)) return; hLived(c).forEach(z => { const d = by.get(z.i); if (!d) return; d.h += z.h; d.w += z.s == null ? Math.max(0, free(d)) * z.h / len : z.a - z.s; }); });
  const B = L.filter(d => d.i <= t), N = L.filter(d => d.i >= t), K = L.filter(d => d.h > 0), sum = (M, f) => M.reduce((s, d) => s + f(d), 0), got = sum(B, d => d.a);
  return { L, t, k: B.length, got, left: x.a - got, day: N.length ? Math.round(sum(N, free) / N.length) : null, seen: K.length ? K[K.length - 1].i : null, sp: Math.round(sum(K, d => d.w)), pr: Math.round(sum(K, d => Math.max(0, free(d)) * Math.min(1, d.h / len))) };
}
/* dépense du quotidien de chaque jour d'une semaine (hLived ; cash : hDays, ce que le solde a vraiment fait, rentrées probables comprises) ; cov : ses heures couvertes par des saisies. Un jour de projet qui compte la
   vraie dépense : celle du projet (tr.use), au centime, pour que la semaine et la page du projet disent le même chiffre */
function weekDays(a, len, CH, cash) {
  const L = len || 7, out = Array.from({ length: L }, (_, k) => ({ i: a + k, spent: 0, cov: 0 })), w0 = dayTs(a), w1 = dayTs(a + L) + hActW()[0] * 36e5; /* la dernière nuit comprise */
  (CH || hChain()).forEach(c => { if (c.tot == null || !c.prev || hTs(c.l) <= w0 || hTs(c.prev.l) >= w1) return; (cash ? hDays : hLived)(c).forEach(x => { const d = out[x.i - a]; if (d) { d.spent += x.a; d.cov += x.h; } }); });
  out.forEach(d => { const tr = E.tripAt(S, d.i); if (tr && E.tripReal(tr)) d.spent = tr.use[d.i] || 0; }); return out;
}
/* carte à débit différé : les achats du quotidien déjà notés pour un jour à venir (« dans deux jours ») sortent de la semaine tout de suite */
const pkPlan = i => E.cardOn(S) && i > T() ? E.cardNoted(S, i) : 0;
/* ---------- Poche de la semaine : chaque matin (début des heures actives) le montant du jour y tombe, les dépenses réelles en sortent.
   Son contenu = ce qu'on peut dépenser maintenant en restant dans le prévu. Elle ne sait que ce que disent les mises à jour : un jour sans mise à
   jour n'a encore rien coûté (pkUnk le dit à côté). Le reste d'un jour ordinaire s'ajoute au lendemain ; celui d'un jour de projet retourne au
   projet (pkBack). Report d'une semaine à l'autre en option (S.daily.carry). Purement informatif : le reste à vivre n'en dépend pas.
   days : cr, le montant du jour vu d'aujourd'hui (comme sur la page du projet) ; op, ce qu'il ouvre, lu ce jour-là (pkOn) ; sp, dépensé ; pl, prévu
   ou déjà payé d'avance ; sh, la part des dépenses étalées que les saisies n'ont pas encore vue, dépensée d'un coup le matin : dans sp dès que le jour
   est ouvert, dans pl avant ; top et lv, le niveau du matin et du soir de ce jour-là, tel que
   l'app l'affichait ou l'affichera ; out, ce qu'il en reste le lendemain ; ret, ce qui part dans la nuit : le reste d'un jour de projet, rendu au projet (négatif : pris sur le lendemain) ; fr, lv sans ce que les
   achats prévus d'ici dimanche demanderont. Le niveau d'un jour à venir est donc celui que l'app affichera ce jour-là si rien d'autre n'est dépensé :
   l'accueil, la fiche, la courbe, la notification et le widget l'annoncent d'ici, jamais par une addition à eux. ---------- */
const pkCred = (i, CH) => { const f = hFirst(); return !f || i < f.i ? 0 : dayBud(i, CH); };
const hFirst = () => (S.log || []).find(l => !l.err && l.after != null);
const pkOpen = i => i < T() || (i === T() && new Date(now()).getHours() >= hActW()[0]);
/* le jour du budget : ouvert au début des heures actives, il se ferme quand le suivant s'ouvre, pas à minuit. La nuit est encore à lui : ses dépenses
   (hEve) et ce qu'il lui reste, celui d'un projet compris. Le lundi à minuit, la semaine change quand même */
const pkDay = () => T() - (pkOpen(T()) ? 0 : 1);
/* ce que le jour i ouvre, lu ce jour-là si rien d'autre n'est dépensé avant : pour un jour de projet, sa part une fois rendu ce que les jours d'avant
   n'ont pas pris (tout est connu jusqu'à i, achats déjà notés sur la carte compris) ; sinon, le montant du jour. Un jour fini garde la part qu'il avait :
   comme sur la page du projet, aucun achat fait après lui n'y change rien (tripAsOf) */
const tripAsOf = (tr, i) => i < pkDay() ? Object.assign({}, S, { extras: S.extras.filter(e => e.trip !== tr.id || e.i <= i) }) : S;
/* un jour fini d'un projet qui ne compte que ce qui est noté, avant sa première dépense notée : il s'ajoutait encore comme un jour ordinaire */
const pkCalm = i => { const tr = i < pkDay() && pkBack(i) && E.tripAt(S, i); return !!tr && !E.tripReal(tr) && !tripNoted(tr, i); };
function pkOn(i, CH) {
  const f = hFirst(), tr = E.tripAt(S, i); if (!f || i < f.i || !pkBack(i)) return pkCred(i, CH);
  if (pkCalm(i)) return tripDly(i); const X = tripAsOf(tr, i); if (!E.tripReal(tr)) return tripNext(tr, i, X);
  const use = Object.assign({}, tr.use); if (E.cardOn(S)) for (let j = Math.max(T() + 1, tr.start); j <= i; j++) use[j] = E.cardNoted(S, j);
  return E.tripRun(Object.assign({}, X, { anchor: i }), Object.assign({}, tr, { use }), i).days[i - tr.start].cr;
}
function pocket(a, CH, depth) {
  CH = CH || hChain(); depth = depth || 0; const t = T(), seen = seenI();
  const carry = S.daily.carry && depth < 8 && weekStat(a - 7, CH).n ? pocket(a - 7, CH, depth + 1).out : 0;
  let lv = carry, eve = carry; const days = weekDays(a, 7, CH).map(d => {
    const i = d.i, open = pkOpen(i), back = pkBack(i), calm = pkCalm(i), sh = hShare(i), cr = pkCred(i, CH), op = i < t && i <= seen && !(back && i < pkDay()) ? cr : pkOn(i, CH), sp = d.spent + (open ? sh : 0), pl = pkPlan(i) + (open ? 0 : sh), from = calm ? eve : lv, top = from + op;
    lv += !back ? cr - sp - pl : E.tripReal(E.tripAt(S, i)) ? 0 : Math.min(0, lifeDay(i) - sp - pl); eve = calm ? top - sp - pl : lv; return { i, cr, op, sp, pl, sh, from, top, lv: top - sp - pl, out: lv, open, back };
  });
  days.forEach((d, k) => { d.ret = Math.round(d.lv - (days[k + 1] ? days[k + 1].from : d.out)); });
  const L = days.filter(d => d.open).pop(), now = Math.round(!L ? carry : L.i === pkDay() ? L.lv : L.out), nx = days.find(d => !d.open), back = now < 0 && days.find(d => !d.open && d.lv >= 0);
  let m = 0; for (let k = 6; k >= 0; k--) { const d = days[k]; d.fr = d.lv + m; if (!d.open && !d.back) m = Math.min(0, m + d.cr - d.sp - d.pl); }
  /* free : ce qu'on peut dépenser maintenant en gardant de quoi payer les achats prévus d'ici dimanche ; vaut now sans achat prévu. next : le prochain
     jour ; v, le niveau qu'il affichera ; cr, ce qu'il ajoute, à dire seulement si le niveau y arrive en l'ajoutant (add) */
  return { a, carry: Math.round(carry), now, free: Math.round(now + m), end: Math.round(a + 6 < t ? lv : days[6].lv), out: Math.round(lv), days, zero: back ? back.i : null,
    next: nx ? { i: nx.i, cr: Math.max(0, nx.cr - nx.sh), v: Math.round(nx.lv), add: Math.abs(nx.lv - now - nx.cr + nx.pl) <= 1 } : null };
}
/* À confirmer : la dépense attendue depuis la dernière saisie, que le budget ne voit pas encore (le montant du jour de chaque heure active
   écoulée, moins les dépenses étalées, déjà connues, comme le quotidien attendu de l'historique). Semaine du lundi a, jusqu'à maintenant. Rend { u : total (centimes), by : { jour : part },
   since : jour de la dernière saisie, ou null } ; u = 0 juste après une saisie. Le budget affiché en retire u et le montre « à confirmer ». */
function pkUnk(a) {
  const L = (S.log || []).filter(l => !l.err && l.after != null), l = L[L.length - 1], by = {}; if (!l) return { u: 0, by, since: null };
  const t0 = Math.max(hTs(l), dayTs(a)), t1 = Math.min(now(), dayTs(a + 7)), len = hActLen(); let u = 0;
  /* un jour de projet passé et déjà couvert par une saisie est réglé (dayBud) : il n'attend plus rien */
  const set = i => { const tr = i < pkDay() && i <= S.anchor && E.tripAt(S, i); return !!tr && E.tripReal(tr); };
  hActSplit(t0, t1).forEach(x => { const c = set(x.i) ? 0 : pkCred(x.i), v = Math.max(0, c - dayDue(x.i, c) - E.sprAt(S, x.i)) * x.h / len; by[x.i] = (by[x.i] || 0) + v; u += v; });
  Object.keys(by).forEach(k => { by[k] = Math.round(by[k]); });
  return { u: Math.round(u), by, since: l.i };
}
/* Le budget dans le reste à vivre. L'argent du budget n'est pas créé : chaque matin, le montant du jour sort de la réserve du reste à
   vivre. Reste à vivre = budget disponible + réserve des jours suivants (montant du jour de chacun jusqu'à la veille de la paie) + marge
   (négative : ce qui manque). Carte à débit différé : un achat prévu d'ici la fin de la période est payé par la réserve de sa semaine, puis par le
   budget disponible, qui garde alors de quoi le payer (un jour de projet a son propre budget). Rend { rav, P : budget disponible, F : réserve,
   n : jours qu'elle couvre, G : marge une fois le budget dépensé (reste à vivre − budget positif − réserve), stale : dernière saisie d'avant-hier ou
   plus (le reste à vivre compte alors les jours sans saisie au montant prévu, le budget ne voit pas encore leurs dépenses : on ne les relie pas),
   trip : jour de voyage (son budget est à part), now : le reste à vivre, sa réserve, le jour qui ferme la période (pay) et le dernier dont les
   opérations comptent (to), vus du jour du budget i (pkDay) : ce qu'il laisse dépenser d'ici demain matin est rav − F, la nuit comme la veille au soir }. */
function pkRav(CH) {
  const t = T(), j = pkDay(), s = E.summary(S, t), z = j < t ? E.summary(S, j) : s, k = pocket(E.weekMon(t), CH), { a: F, n } = E.cardRest(S, j + 1, s.pay.i - 1);
  let x = k.now, low = x; k.days.forEach(d => { if (d.i > j && d.i < s.pay.i && !E.tripAt(S, d.i)) { x += d.cr - d.sp - d.pl; low = Math.min(low, x); } }); const P = Math.round(low);
  return { rav: s.rav, P, F, n, G: s.rav - Math.max(0, P) - F, stale: seenI() < j - 1, trip: !!E.tripAt(S, j), now: { i: z.today, rav: z.rav, F: j < t ? E.cardRest(S, j + 1, z.pay.i - 1).a : F, pay: z.pay.i, to: z.to } };
}
/* La semaine en cours pour composer le reste à vivre (E.ravMix, o.wk) : P, le budget encore disponible, F et n, le montant des jours suivants
   et leur nombre (aujourd'hui en est un tant que ses heures actives n'ont pas commencé). null si le budget n'est pas relié au reste à
   vivre (quotidien non estimé, aucune saisie, dernière saisie d'avant-hier ou plus, voyage) : le moteur compte alors chaque jour au montant prévu. */
function ravWk(CH) {
  if (!S.daily || !S.daily.on || !(S.log || []).some(l => !l.err && l.after != null)) return null; const R = pkRav(CH); if (R.stale || R.trip) return null;
  return { P: R.P, F: R.F, n: R.n };
}
/* Le budget semaine par semaine sur une période (Budget › Montant par jour : le cycle de paie). Chaque semaine coupée à la période :
   from, to ; all : son budget entier, cr : crédité à ce jour (matins passés), sp : dépensé (weekDays) ; st : 'done' (finie, et une saisie
   la suit), 'now' (en cours ou en attente d'une saisie), 'next' (à venir). Totaux des semaines done et now : cr, sp, net (cr − sp : ce que
   le quotidien a ajouté ou retiré au reste à vivre), over et nOver (dépassements de plus de 10 € : somme et semaines) ; ok sur done :
   semaines finies dans le budget (à 10 € près) ; rest : budget encore à venir. x1 : nx, la suite jusqu'à x1 (début du cycle suivant). */
function pkWeeks(m0, m1, CH, x1) {
  CH = CH || hChain(); const t = T(), last = (S.log || []).reduce((m, l) => l.err ? m : Math.max(m, l.i), -1), e = Math.max(m1, x1 || m1), D = weekDays(m0, e - m0 + 1, CH);
  const seg = (from, to) => { let all = 0, cr = 0, sp = 0; for (let i = from; i <= to; i++) { const c = pkCred(i, CH); all += c; if (pkOpen(i)) cr += c; sp += D[i - m0].spent; }
    return { a: weekMon(from), from, to, all: Math.round(all), cr: Math.round(cr), sp: Math.round(sp), st: from > t ? 'next' : to < t && last > to ? 'done' : 'now' }; };
  const weeks = []; for (let a = weekMon(m0); a <= m1; a += 7) weeks.push(seg(Math.max(a, m0), Math.min(a + 6, m1)));
  const U = weeks.filter(w => w.st !== 'next' && w.all > 0), Dn = U.filter(w => w.st === 'done'), sum = (L, f) => L.reduce((x, w) => x + f(w), 0);
  const cr = sum(U, w => w.cr), sp = sum(U, w => w.sp), Ov = U.filter(w => w.sp - w.cr > 1000);
  return { m0, m1, weeks, cr, sp, net: cr - sp, over: sum(Ov, w => w.sp - w.cr), nOver: Ov.length, done: Dn.length, ok: Dn.filter(w => w.sp - w.cr <= 1000).length, rest: sum(weeks, w => w.all - w.cr), nx: e > m1 ? seg(m1 + 1, e) : null };
}
/* les bornes du cycle de paie n° k : 0 en cours (de la dernière paie à la veille de la suivante), −1 le précédent, 1 le suivant… (paies
   passées : E.lastPay ; à venir : E.paydays, supposées comprises) ; x1 : la fin de la première semaine du cycle d'après (son dimanche) */
function pkSpan(k) {
  k = k || 0; const t = T();
  /* carte à débit différé : la période de ses achats */
  if (E.cardOn(S)) { const p = E.cardK(S, E.cardPer(S, t).k + k); return { k, m0: p.c0, m1: p.c1, x1: Math.min(weekMon(p.c1 + 1) + 6, E.cardK(S, p.k + 1).c1) }; }
  const s = E.summary(S, t), F = E.paydays(S, s.pay.i + 32 * (Math.max(0, k) + 2)).map(p => p.i).filter(i => i > s.pay.i);
  let m0 = Math.min(E.lastPay(S, t), t), m1 = s.pay.i - 1;
  for (let j = 0; j < k; j++) { m0 = m1 + 1; m1 = (F[j] || m0 + 31) - 1; }
  for (let j = 0; j > k; j--) { m1 = m0 - 1; m0 = E.lastPay(S, m1); }
  const n2 = k < 0 ? m1 + 32 : F[k] || m1 + 32;
  return { k, m0, m1, x1: Math.min(weekMon(m1 + 1) + 6, n2 - 1) };
}
/* le cycle de paie n° k (pkSpan) semaine par semaine, et la première semaine du cycle d'après */
function pkCycle(CH, k) { const c = pkSpan(k); return Object.assign(pkWeeks(c.m0, c.m1, CH, c.x1), { k: c.k }); }
/* série : jours pleins d'affilée, jusqu'à hier, sans dépasser le montant du jour ; un jour de projet, sans rouge sur sa page : au plus ce qu'il avait ce
   matin-là, moins ce qui y est noté */
function pkStreak() {
  const lim = i => { const tr = E.tripAt(S, i); if (!tr) return pkCred(i); if (!E.tripReal(tr)) return lifeDay(i); const d = E.tripRun(S, tr, pkDay()).days[i - tr.start]; return Math.max(0, d.plan - d.noted); };
  const t = pkDay(), f = (S.log || []).find(l => !l.err && l.after != null), lastDay = (S.log || []).reduce((m, l) => Math.max(m, l.i), -1); if (!f) return 0;
  const D = weekDays(t - 28, 28); let n = 0; for (let k = D.length - 1; k >= 0; k--) { const d = D[k]; if (d.i >= t || d.i > lastDay) continue; if (d.i < f.i || !(d.cov > 0)) break; if (d.spent <= lim(d.i) + 50) n++; else break; } return n;
}
/* Bilan d'un cycle (start = jour de paie, end = veille de la suivante), tiré des saisies :
   ecart : écart cumulé sur le cycle (hGhost, rentrées probables écartées) et sa suite G ; spend : dépense réelle du quotidien par journée active
   (hRate) sur days jours, et plan, le montant prévu par jour, en moyenne : les jours ordinaires seulement ; trips : les jours de projet, qui ont leur budget ; weeks : les semaines assez couvertes (3 journées actives au moins), worst et best
   (dépassement, marge de plus de 10 €) ; big : le plus gros dépassement d'une saisie ; late : les opérations passées plus tard que prévu ; n : saisies. */
function hCycleStats(start, end, CH) {
  CH = CH || hChain(); const w0 = dayTs(start), w1 = dayTs(end + 1), len = hActLen();
  const I = CH.filter(c => c.tot != null && c.prev && !c.rec && hTs(c.l) > w0 && hTs(c.prev.l) < w1), In = I.filter(c => c.l.i >= start && c.l.i <= end);
  const G = hGhost(start, CH).filter(g => g.i <= end), r = hRate(I, start, end, true);
  let plan = 0, nd = 0, trips = 0; for (let i = start; i <= Math.min(end, T()); i++) if (E.tripAt(S, i)) trips++; else { plan += dlyDay(i); nd++; }
  const W = []; for (let m = weekMon(start); m <= end; m += 7) { const w = weekStat(m, CH); if (w.n && w.Hw >= len * 3) W.push({ a: m, spent: w.spent, prev: w.prev, ord: w.ord }); }
  const worst = W.filter(w => w.ord < -1000).sort((a, b) => a.ord - b.ord)[0] || null, best = W.filter(w => w.ord > 1000).sort((a, b) => b.ord - a.ord)[0] || null;
  const big = In.filter(c => c.ord < -1000 && !hRise(c)).sort((a, b) => a.ord - b.ord)[0] || null;
  return { n: In.length, ecart: G.length ? G[G.length - 1].v : null, G, spend: r ? Math.round(r.v) : null, days: r ? r.n : 0, plan: nd ? Math.round(plan / nd) : null, trips, weeks: W, worst, best,
    big: big ? { k: big.k, i: big.l.i, ord: big.ord, note: big.l.note || '' } : null, late: [...new Set(In.flatMap(c => c.l.late || []))].length };
}
/* Depuis le jour a (une paie), d'après les mises à jour : sp, ce que le quotidien a vraiment coûté, sans les jours d'un projet (ils ont leur budget) ;
   dépenses étalées comptées entières le jour où elles sont payées ; négatif si le solde a monté sans opération ; exc, les dépenses exceptionnelles notées dans l'historique, et note, leur nom s'il n'y en a qu'une ;
   n : mises à jour depuis. Pour le budget de la paie (E.budget) et « Ce cycle » du Cash flow. */
function hSince(a, CH) {
  CH = CH || hChain(); const z = seenI(), D = z >= a ? weekDays(a, z - a + 1, CH, true) : [], L = CH.filter(c => c.tot != null && c.l.i >= a), X = L.filter(c => c.exc > 0);
  return { sp: Math.round(D.reduce((t, d) => t + (E.tripAt(S, d.i) ? 0 : d.spent), 0)) + hSprCash(a), exc: Math.round(X.reduce((t, c) => t + c.exc, 0)), note: X.length === 1 && X[0].l.note || '', n: L.length };
}
/* Entre deux mises à jour (index de S.log, k0 avant k1) : ce qui explique la différence de leurs soldes, au centime.
   v1 − v0 = opérations + rentrées probables + sans détail − quotidien − dépenses exceptionnelles.
   ops : les opérations regroupées par libellé [{ l, a, n (combien de fois), k, x }], les rentrées d'abord puis les sorties, de la plus grosse à la
   plus petite ; nOps : leur nombre ; in, out : les totaux de chaque sens (out positif). spend : le quotidien réel, dépenses étalées entières (hCash), plan : le prévu, ou null si une
   partie n'a pas de prévu (soldes reconstitués). exc : dépenses exceptionnelles. rise : ce qui est entré sans opération (hRise), le quotidien de
   ces intervalles valant alors le prévu. gap : variation qu'aucune saisie n'explique (trou après des relevés). L : les mises à jour de la période,
   celle de départ exclue. null si l'une des deux manque ou est marquée en erreur. */
function hBetween(k0, k1, CH) {
  CH = (CH || hChain()).filter(c => !c.err); const a = CH.find(c => c.k === k0), b = CH.find(c => c.k === k1); if (!a || !b || !(k1 > k0)) return null;
  const L = CH.filter(c => c.k > k0 && c.k <= k1), G = {}; let spend = 0, plan = 0, exc = 0, rise = 0, gap = 0, rec = false;
  L.forEach(c => {
    if (c.gap) { gap += c.real; rec = true; return; }
    (c.pass || []).forEach(o => { if (!o.a) return; const l = String(o.l).replace(/ \((reconnu|date supposée)\)$/, ''), id = (o.a > 0 ? '+' : '-') + l, g = G[id] = G[id] || { l, a: 0, n: 0, k: o.k || '', x: o.x || null }; g.a += o.a; g.n++; });
    if (c.rec) { spend += -c.daily; rec = true; return; }
    plan += -c.daily; exc += c.exc || 0; if (hRise(c)) { spend += -c.daily - (c.spr || 0); rise += c.ord; } else spend += hCash(c);
  });
  const ops = Object.values(G).sort((x, y) => (y.a > 0) - (x.a > 0) || Math.abs(y.a) - Math.abs(x.a)), sum = f => ops.reduce((t, o) => t + (f(o) ? o.a : 0), 0);
  return { a: a.l, b: b.l, v0: a.l.after, v1: b.l.after, d: b.l.after - a.l.after, days: b.l.i - a.l.i, L, ops, nOps: ops.reduce((t, o) => t + o.n, 0), in: sum(o => o.a > 0), out: -sum(o => o.a < 0) || 0,
    spend: Math.round(spend), plan: rec ? null : Math.round(plan), exc, rise, gap, trip: L.some(c => c.sh > 0) };
}
/* La même période au cycle de paie d'avant : les mêmes heures, décalées de l'écart entre les deux dernières paies (i0, i1 : ses jours). Son quotidien est
   réparti sur ces heures, comme celui d'une semaine ; ses opérations (ops, in, out, exc, rise, comme hBetween) sont celles passées entre les deux mises à
   jour les plus proches, à 3 jours près, choisies pour contenir les mêmes échéances du mois : un loyer passé la veille ou le lendemain de la limite reste
   du bon côté. null : moins de 5 jours, plus d'un cycle, ou soldes pas suivis à ce moment-là. */
function hBefore(k0, k1, CH) {
  CH = (CH || hChain()).filter(c => !c.err); const M = hBetween(k0, k1, CH); if (!M || M.days < 5) return null;
  const p = E.lastPay(S, M.b.i), sh = p - E.lastPay(S, p - 1); if (!(sh > 20 && sh < 45) || M.days > sh) return null;
  const back = x => { const d = new Date(x); d.setDate(d.getDate() - sh); return d.getTime(); }, w0 = back(hTs(M.a)), w1 = back(hTs(M.b)), all = hActHours(w0, w1); let sp = 0, H = 0;
  CH.forEach(c => { if (c.tot == null || !c.prev) return; const u0 = Math.max(hTs(c.prev.l), w0), u1 = Math.min(hTs(c.l), w1); if (u1 <= u0) return; const h = hActHours(u0, u1); if (h > 0 || !(c.H > 0)) { sp += (hRise(c) ? -c.daily : hCash(c)) * (c.H > 0 ? hWSum(u0, u1) / c.G : 1); H += h; } });
  if (!(all > 0) || H < all * .9) return null;
  const mth = l => (S.monthly || []).some(r => r.label === l && !(r.every > 1)), near = i => CH.filter(c => Math.abs(c.l.i - i + sh) <= 3), has = X => new Set(X.ops.filter(o => mth(o.l)).map(o => o.l)), hm = has(M); let best = null;
  near(M.a.i).forEach(x => near(M.b.i).forEach(y => {
    const X = y.k > x.k && y.k <= k1 ? hBetween(x.k, y.k, CH) : null; if (!X || X.gap) return; const hx = has(X), off = L => L.reduce((t, o) => t + (mth(o.l) && !(hm.has(o.l) && hx.has(o.l)) ? Math.abs(o.a) : 0), 0);
    const s = Math.abs(X.a.i - M.a.i + sh) + Math.abs(X.b.i - M.b.i + sh) + 3 * Math.abs(X.days - M.days) + 20 * (off(M.ops) + off(X.ops)) / Math.max(10000, M.out + M.in); if (!best || s < best.s) best = { s, X };
  }));
  return best && Object.assign(best.X, { i0: M.a.i - sh, i1: M.b.i - sh, spend: Math.round(sp), plan: null });
}
/* L'argent qui dort, côté historique : sur les n derniers cycles terminés (3 saisies au moins chacun), le plus bas du compte et son jour,
   puis le plancher (le plus bas de tous) ; sur les 6 derniers, le plus gros imprévu : le creux le plus profond de l'écart cumulé
   depuis la paie (hGhost). pts : le solde jour par jour de chaque cycle, pour la coupe du compte. null avec moins de 2 cycles. */
function hSleep(n) {
  const t = T(), L = (S.log || []).filter(l => !l.err && l.after != null), nb = k => L.filter(l => l.i >= k.start && l.i <= k.end).length;
  const K = E.cycleCurves(S, t, 8).slice(1).filter(k => nb(k) >= 3 && k.pts.some(p => !p.est));
  const C = K.slice(0, n || 3).map(k => { const R = k.pts.filter(p => !p.est), m = R.reduce((a, p) => p.v < a.v ? p : a), M = R.reduce((a, p) => Math.max(a, p.v), -Infinity); return { start: k.start, end: k.end, min: m.v, minI: m.i, max: M, pts: R }; });
  if (C.length < 2) return null;
  const fl = C.reduce((a, c) => c.min < a.min ? c : a);
  const sh = K.slice(0, 6).map(k => ({ start: k.start, v: -Math.min(0, ...hGhost(k.start).filter(g => g.i <= k.end).map(g => g.v)) })).reduce((a, x) => x.v > a.v ? x : a, { start: null, v: 0 });
  return { cycles: C, floor: fl.min, floorI: fl.minI, shock: Math.round(sh.v), shockStart: sh.start, swing: Math.round(C.reduce((a, c) => a + c.max - c.min, 0) / C.length) };
}
/* Cône d'incertitude (option de l'accueil) : la dispersion de vos écarts, par journée active, sur les 90 derniers jours.
   Chaque saisie apporte son écart ordinaire (hors dépense exceptionnelle) sur sa durée D en journées actives ; rentrées probables écartées.
   mu = écart moyen par jour (dérive), sd = écart type par jour, estimé comme si une période de D jours avait une variance D·sd².
   null s'il y a moins de 6 saisies comparables ou moins de 7 journées actives. Centimes. */
function hSpread(CH, days) {
  const t = T(), len = hActLen(), I = (CH || hChain()).filter(c => c.tot != null && c.prev && !c.rec && !hRise(c) && c.l.i > t - (days || 90));
  const D = I.map(c => c.H / len), SD = D.reduce((a, b) => a + b, 0), n = D.filter(x => x > 0).length; if (n < 6 || SD < 7) return null;
  const mu = I.reduce((a, c) => a + c.ord, 0) / SD, v = I.reduce((a, c, k) => a + Math.pow(c.ord - mu * D[k], 2), 0) / SD;
  return { mu, sd: Math.sqrt(v), n };
}
/* bande à d jours de la dernière saisie, autour d'un solde prévu v : 9 fois sur 10 entre lo et hi (loi normale, 1,2816 écart type de part et d'autre) */
const hCone = (sp, v, d) => { const m = v + sp.mu * d, w = 1.2816 * sp.sd * Math.sqrt(Math.max(0, d)); return { lo: Math.round(m - w), hi: Math.round(m + w) }; };
/* Fantôme (option de l'accueil) : écart cumulé des saisies depuis le jour c0 (la dernière paie), soit l'avance (positive) ou le retard sur
   « vous, si chaque jour avait coûté exactement le montant prévu ». Une saisie à cheval sur c0 compte au prorata de ses heures actives après c0 ;
   les rentrées probables (hRise) sont écartées. Rend [{ i : jour de la saisie, v : cumul en centimes }], dans l'ordre. */
function hGhost(c0, CH) {
  const w0 = dayTs(c0), out = []; let v = 0;
  (CH || hChain()).forEach(c => { if (c.tot == null || !c.prev || c.rec || hRise(c)) return; const t0 = hTs(c.prev.l), t1 = hTs(c.l); if (t1 <= w0) return; const f = t0 >= w0 ? 1 : c.H > 0 ? hWSum(w0, t1) / c.G : 0; if (!(f > 0)) return; v += c.tot * f; out.push({ i: c.l.i, v: Math.round(v) }); });
  return out;
}
/* ---------- Statistiques tirées de l'historique (lues par l'historique, l'accueil, les réglages du quotidien et l'IA) ---------- */
/* virements internes probables dans une saisie : un compte baisse, un autre monte d'autant (à 2 % près), plus de 20 € */
function hTransfers(l) {
  const D = (l.banks || []).map(b => ({ n: b.name, d: b.after - b.before })), out = [], used = {};
  D.forEach((a, x) => { if (a.d >= -2000 || used[x]) return; D.forEach((b, y) => { if (used[x] || used[y] || x === y || b.d <= 2000) return; if (Math.abs(a.d + b.d) <= Math.max(100, Math.abs(a.d) * .02)) { used[x] = used[y] = 1; out.push({ from: a.n, to: b.n, v: Math.min(-a.d, b.d) }); } }); });
  return out;
}
/* Imprévu inhabituel : grand pour vous, pas pour une règle fixe. On ramène chaque imprévu à une journée active et on le compare
   à votre écart habituel (médiane des 90 derniers jours) ; il faut au moins 30 € et 3 fois l'habituel. Rien n'est à justifier :
   « C'était normal » retire simplement la marque. */
function hOdd(V) {
  const len = hActLen(), t = T(), I = V.filter(c => c.tot != null && c.H > 0), per = c => Math.abs(c.ord) / Math.max(.5, c.H / len);
  const ref = I.filter(c => c.l.i >= t - 90).map(per).sort((a, b) => a - b), med = ref.length ? ref[Math.floor(ref.length / 2)] : 0;
  const lim = ref.length >= 5 ? Math.max(1500, med * 3) : 4000;
  return new Set(I.filter(c => !c.l.ok && !c.l.note && !c.exc && Math.abs(c.ord) > 3000 && per(c) > lim).map(c => c.k));
}
/* Ponctualité : une opération reportée puis passée le même jour compte comme à l'heure */
function hPunct() {
  const P = {}, add = (k, f) => { (P[k] = P[k] || { late: 0, early: 0, ok: 0 })[f]++; }, byDay = {};
  (S.log || []).forEach(l => { if (l.err) return; const d = byDay[l.i] = byDay[l.i] || { done: [], late: [], early: [] }; (l.done || []).forEach(s => d.done.push(String(s))); (l.late || []).forEach(s => d.late.push(hOp(s).l)); (l.early || []).forEach(s => d.early.push(hOp(s).l)); });
  Object.values(byDay).forEach(d => { d.late.forEach(x => { if (d.early.includes(x)) { d.early.splice(d.early.indexOf(x), 1); add(x, 'ok'); } else add(x, 'late'); }); d.early.forEach(x => add(x, 'early')); d.done.forEach(x => add(x.replace(' (date supposée)', ''), 'ok')); });
  return Object.entries(P).map(([l, x]) => Object.assign({ l: l.replace(' (date supposée)', ''), m: (S.monthly || []).find(r => r.label === l) }, x)).filter(x => x.late + x.early > 0 && !/^Salaire/.test(x.l)).sort((a, b) => (b.late + b.early) - (a.late + a.early));
}
/* Dépense réelle par jour (hors opérations prévues et exceptionnels) entre deux jours, d'après les intervalles de saisie */
/* Rentrée probable : le solde a monté de plus de 5 € par journée active (en une nuit : de plus de 5 €) sans opération prévue (remboursement, caution…).
   Ce n'est pas une dépense négative : l'intervalle est écarté de la dépense réelle (hRate, semaine type, et les jours de dailyStats). */
const RISE = -500, hRise = c => (c.H > 0 ? hSpend(c) / c.H * hActLen() : hSpend(c)) < RISE;
/* Le quotidien habituel ne s'apprend que des intervalles sans aucun jour de projet (hOwn). Une saisie faite la veille du départ et la suivante pendant le
   séjour encadrent des deux : rien ne dit quelle part revient à quels jours, et la partager selon les heures ferait payer le projet au quotidien.
   ownDays : weekDays, où un jour ordinaire n'a que ces intervalles-là ; un jour de projet garde sa dépense. */
const hTrip = c => { if (!(S.trips || []).length) return false; const L = hActSplit(hTs(c.prev.l), hTs(c.l)); return (L.length ? L.map(x => x.i) : [hEve(c)]).some(i => E.tripAt(S, i)); };
const hOwn = CH => (CH || hChain()).filter(c => c.prev && !hTrip(c));
const ownDays = (a, n, CH, cash) => { CH = CH || hChain(); const O = weekDays(a, n, hOwn(CH.filter(c => c.prev && c.l.i >= a && c.prev.l.i <= a + n)), cash); return weekDays(a, n, CH, cash).map((d, k) => E.tripAt(S, d.i) ? d : O[k]); };
/* own : le quotidien habituel, sans les projets. n : les jours vraiment comptés, à afficher à côté du montant. v : par journée active ; a : pour une journée moyenne, le même chiffre sauf selon le jour (E.wdShare) : trois samedis et deux lundis ne le gonflent pas */
function hRate(L, from, to, own) { const len = hActLen(); let sp = 0, H = 0, G = 0; (own ? hOwn(L) : L).filter(c => !hRise(c)).forEach(c => hDays(c).forEach(x => { if (x.i >= from && x.i <= to) { sp += x.a; H += x.h; if (x.h) G += x.g; } })); return H >= len ? { v: sp / H * len, a: sp / G * len, H, n: Math.round(H / len) } : null; }
/* La période de la dépense réelle, choisie sur la page du quotidien (settings.paceD) : 7, 14, 21 (PACE, au départ) ou 30 jours, ou 'pay', depuis la
   dernière paie. L'accueil, Budget et cette page lisent la même. dailyEstimate et « Mettre de côté » restent sur 21 jours. */
const PACE = 21, PACES = [7, 14, PACE, 30, 'pay'], paceWin = () => PACES.includes(S.settings.paceD) ? S.settings.paceD : PACE;
/* À votre rythme réel : ce qu'il resterait à la paie en dépensant comme sur cette période (win, celle qui est choisie si rien n'est dit) */
function realPace(win) {
  if (!S || !S.daily.on) return null; win = win || paceWin(); const t = T(), from = win === 'pay' ? E.lastPay(S, t) : t - win + 1, I = hChain().filter(c => c.tot != null && c.l.i >= Math.min(from, t - 40)); if (I.filter(c => c.H > 0).length < 3) return null;
  const r = hRate(I, from, t, true); if (!r || r.H < hActLen() * 2) return null; const s = E.summary(S, t); if (!(s.days > 0)) return null;
  const m = E.dayMean(S, s), v = Math.max(0, Math.round(r.a)), dly = S.daily.amount, eve = s.eve.v, proj = Math.round(eve - (v - dly) * m.sh), sug = Math.round(v / 50) * 50;
  /* solde la veille de la paie : prévu (quotidien prévu) contre au rythme réel ; d'ici là, vd : ce rythme sur les jours qui restent (selon le jour) */
  return { v, vd: Math.round(v * m.k), dly, proj, rav: eve, pay: s.pay.i, days: s.days, sug, d: proj - eve, H: r.H, n: r.n, win, from, trip: (L => hOwn(L).length < L.length)(I.filter(c => c.l.i >= from)) };
}
/* Le même rythme en comptant aussi les voyages et les projets, pour information (l'accueil ne le montre qu'au toucher) : les jours ordinaires couverts,
   à leur rythme (P, realPace), et ce que les projets ont coûté sur ces mêmes jours, répartis sur tous les jours couverts. Un projet coûte ce qui est
   noté et la vraie dépense de ses jours, les mêmes chiffres que sa page et son récap ; un projet où le quotidien continue, ce qui est noté seulement.
   { v : par jour, a : le total des projets, n : les jours comptés, L : [{ id, a }], le plus cher d'abord } ; null si rien n'a été dépensé pour un projet */
function paceTrips(P) {
  if (!P || !(S.trips || []).length) return null; const t = T(), from = P.from, C = {}, len = hActLen(); let own = 0, all = 0;
  const add = (id, a) => { C[id] = (C[id] || 0) + a; };
  hChain().filter(c => c.tot != null && c.l.i >= from).forEach(c => { const rise = hRise(c); hDays(c).forEach(x => {
    if (x.i < from || x.i > t) return; const tr = E.tripAt(S, x.i), real = !!tr && E.tripReal(tr); if (rise && !real) return;
    all += x.h; if (!tr) own += x.h; else if (!real) add(tr.id, x.a);
  }); });
  S.trips.filter(E.tripReal).forEach(tr => { for (const i in tr.use) if (i >= from && i <= t) add(tr.id, tr.use[i]); });
  (S.extras || []).forEach(e => { if (e.trip && e.i >= from && e.i <= t) add(e.trip, -e.amount); });
  const L = S.trips.map(tr => ({ id: tr.id, a: Math.round(C[tr.id] || 0) })).filter(x => x.a).sort((x, y) => y.a - x.a), a = L.reduce((n, x) => n + x.a, 0);
  return L.length && all > 0 ? { v: Math.max(0, Math.round((P.v * own + a * len) / all)), a, L, n: Math.max(1, Math.round(all / len)) } : null;
}
/* Semaine type : dépense réelle moyenne de chaque jour de la semaine (lundi = 0), en centimes par journée active, rentrées probables écartées ;
   null pour un jour qui n'a pas une journée active couverte ; sans les projets (hOwn). V : intervalles de hChain. */
function hWeekType(V) {
  const len = hActLen(), ws = [0, 0, 0, 0, 0, 0, 0], wh = [0, 0, 0, 0, 0, 0, 0];
  hOwn(V).filter(c => c.tot != null && !hRise(c)).forEach(c => { if (!(c.H > 0)) { ws[(hEve(c) + 3) % 7] += hSpend(c); return; } const per = hSpend(c) / c.H; hActSplit(hTs(c.prev.l), hTs(c.l)).forEach(x => { ws[x.d] += per * x.h; wh[x.d] += x.h; }); });
  return ws.map((v, k) => wh[k] >= len ? v / wh[k] * len : null);
}
/* ---------- Le quotidien selon le jour (calc/selon-le-jour.js) ---------- */
/* les intervalles qui disent ce que coûte chaque jour de la semaine : ni projet, ni rentrée probable, ni solde reconstitué. Rien ici ne dépend du
   montant par jour ni de sa répartition : ce sont les vraies dépenses et leurs heures. */
function hRows(CH) {
  const len = hActLen(); return hOwn(CH).filter(hCmp).map(c => { const x = [0, 0, 0, 0, 0, 0, 0]; hActSplit(hTs(c.prev.l), hTs(c.l)).forEach(q => { x[q.d] += q.h / len; }); return { k: c.k, i: c.l.i, x, n: c.H / len, y: hSpend(c) }; });
}
const hCmp = c => c.tot != null && !!c.prev && c.H > 0 && !c.rec && !hRise(c);
/* l'écart de chaque mise à jour si le quotidien était réparti autrement (W : comme S.daily.wd ; null : chaque jour pareil), au centime, sans refaire
   l'historique : [{ k, i, ord }] */
function hAlt(W, CH) {
  const len = hActLen(), st = Object.assign({}, S, { daily: Object.assign({}, S.daily, { wd: W }) });
  return (CH || hChain()).filter(hCmp).map(c => {
    const SP = hActSplit(hTs(c.prev.l), hTs(c.l)), due = s => Math.round(SP.reduce((t, x) => { const tv = tripDly(x.i); return t + (tv != null ? tv : E.wdAt(s, x.i, dlyAvg(x.i, c.l))) * x.h; }, 0) / len);
    const tot = c.tot + due(st) - due(S); return { k: c.k, i: c.l.i, ord: tot + (c.l.exc ? c.l.exc : c.l.ex ? Math.max(0, -tot) : 0) };
  });
}
/* L'essai sur les 8 dernières semaines : combien de mises à jour seraient tombées à 10 € près, en comptant chaque jour pareil (a) et selon le jour (b) ;
   ma, mb : l'écart moyen. w absent : la répartition relue chaque lundi avec les seules mises à jour d'avant (E.wdWeeks), donc un vrai essai ; w : ces
   poids-là sur toutes les semaines (réglés à la main). P : les répartitions essayées ; ok : selon le jour tombe nettement plus juste (deux mises à jour
   de plus à 10 € près, écart moyen plus petit d'un dixième, sur huit mises à jour au moins). null si rien ne peut être essayé. */
function hWdTry(w, CH) {
  CH = CH || hChain(); const t = T(), from = t - 55, P = w ? [{ i: 0, w }] : E.wdWeeks(hRows(CH), weekMon(from), weekMon(t)); if (!P.length) return null;
  const f0 = Math.max(from, P[0].i), cut = L => L.filter(x => x.i >= f0), A = cut(hAlt(null, CH)), B = cut(hAlt({ on: true, P }, CH)), n = A.length; if (!n) return null;
  const hit = L => L.filter(x => Math.abs(x.ord) <= 1000).length, mean = L => L.reduce((s, x) => s + Math.abs(x.ord), 0) / n, a = hit(A), b = hit(B), ma = mean(A), mb = mean(B);
  return { n, a, b, ma, mb, weeks: Math.max(1, Math.round((t - f0 + 1) / 7)), P, ok: n >= 8 && b >= a + 2 && mb <= ma * .9 };
}
/* Dépense réelle par jour : une seule règle, hRate (chaque intervalle entre saisies réparti heure par heure sur ses heures actives).
   dailyEstimate et realPace la lisent sur 21 jours, les statistiques sur 30 ; dailyStats la lit jour par jour (weekDays, même répartition).
   Dépense du quotidien estimée d'après les mises à jour de soldes, calcul simple sans IA : centimes par jour, arrondis à 50 c ;
   il faut au moins deux intervalles couvrant 7 jours et 5 journées actives. Un projet qui remplace le quotidien n'y entre pas, bords compris (hOwn) :
   ils ont leur budget ; compter une semaine de vacances fausserait le montant habituel, et l'ajustement automatique avec. */
function dailyEstimate() {
  const t = T(), A = hChain().filter(c => c.tot != null && c.l.i > t - PACE), C = hOwn(A); if (C.length < 2) return null;
  const days = C.reduce((n, c) => n + c.l.i - c.prev.l.i, 0); if (days < 7) return null;
  const r = hRate(C, t - PACE + 1, t, true); if (!r || r.H < hActLen() * 5) return null;
  const v = Math.max(0, Math.min(30000, Math.round(r.a / 50) * 50));
  return { v, days: r.n, trip: C.length < A.length, n: new Set(C.flatMap(c => [c.prev.k, c.k])).size };
}
/* La dépense courante depuis la paie (jour p0), mise à jour par mise à jour : opérations passées − variation du solde, la même chose que ce qu'on ferait
   à la main sur l'historique. Tout ce qui est noté (paie, prélèvements, épargne, achats, remboursements) est une opération, donc hors du compte ; une
   dépense étalée ne pèse que la part de ses jours, une dépense exceptionnelle est à part (hSpend). Elle ne change jamais le montant prévu.
   Une mise à jour où le solde a monté sans raison notée (la part d'une dépense étalée n'y est pour rien) : jusqu'à 10 €, l'app la déduit et le dit (up) ; au-delà ce n'est plus de la vie
   courante, elle est mise à part avec ses heures (big). Une rentrée plus petite que la dépense du même intervalle ne se voit pas.
   all : tous les jours ; own : sans les mises à jour qui touchent un jour de projet (hOwn), null s'il n'y en a pas. Dans chacun, sum : le total ;
   d : les jours couverts, au dixième (une mise à jour à midi ne fait pas un jour entier) ; v : par jour ; up ; raw : par jour sans déduire up ; ok : assez
   de jours (REAL_OK) pour s'y fier. L : les lignes ; from, to : les mises à jour qui bornent. null avant une journée active couverte. */
const REAL_OK = 14;
function hReal(p0, CH) {
  const len = hActLen(), C = (CH || hChain()).filter(c => c.tot != null && c.prev && !c.rec && c.l.i >= p0); if (!C.length) return null;
  const O = new Set(hOwn(C)), L = C.map(c => { const a = Math.round(hSpend(c)); return { c, i: c.l.i, ops: c.ops, real: c.real, spr: c.spr || 0, exc: c.exc || 0, a, up: Math.max(0, (c.spr || 0) - a), d: c.H / len, big: a - (c.spr || 0) < -1000, trip: !O.has(c) }; });
  const of = X => { const K = X.filter(x => !x.big), h = K.reduce((t, x) => t + x.d, 0); if (h < 1) return null; const d = Math.round(h * 10) / 10, sum = K.reduce((t, x) => t + x.a, 0), up = K.reduce((t, x) => t + x.up, 0);
    return { sum, up, d, n: K.length, v: Math.max(0, Math.round(sum / d)), raw: Math.round((sum + up) / d), ok: d >= REAL_OK }; };
  const all = of(L), T0 = L.some(x => x.trip); return all && { p0, from: C[0].prev.l, to: C[C.length - 1].l, L, all, own: T0 ? of(L.filter(x => !x.trip)) : null, trip: T0, big: L.filter(x => x.big) };
}
/* Statistiques du quotidien pour l'IA : dépense hors opérations prévues des 28 derniers jours (aujourd'hui exclu), ramenée à une journée active ;
   écartés : jours couverts à moins de la moitié, jours où le solde a monté de plus de 5 € sans opération (rentrée probable). Médiane, moyenne réduite, 7 derniers jours, fourchette. */
/* les jours qu'elle lit : ok, les jours complets { i, v par journée active } ; ex, ceux d'une rentrée probable */
function dailyDays() {
  const len = hActLen(), all = ownDays(T() - 28, 28, null, true).filter(d => d.cov > 0 && !E.tripAt(S, d.i)), ok = [], ex = [];
  all.forEach(d => { if (d.cov < len / 2) return; const v = d.spent * len / d.cov; if (v < RISE) ex.push(E.iso(d.i)); else ok.push({ i: d.i, v: Math.max(0, v) }); });
  return { ok, ex };
}
function dailyStats() {
  const { ok, ex } = dailyDays();
  if (ok.length < 5) return null;
  const V = ok.map(d => d.v).sort((x, y) => x - y), med = V.length % 2 ? V[(V.length - 1) / 2] : (V[V.length / 2 - 1] + V[V.length / 2]) / 2, cut = Math.floor(V.length / 10), Tm = V.slice(cut, V.length - cut), trim = Tm.reduce((t, v) => t + v, 0) / Tm.length;
  const R7 = ok.slice(-7), rec = R7.reduce((t, d) => t + d.v, 0) / R7.length, r50 = v => Math.round(v / 50) * 50, prop = r50(0.6 * trim + 0.4 * rec);
  const lo = Math.max(0, r50(Math.min(med, trim, rec)) - 100), hi = r50(Math.max(med, trim, rec)) + 100;
  return { ok, ex, med, trim, rec, prop, lo, hi, days: 28, n: ok.length, sig: E.iso(T()) + ':' + ok.length };
}
  /* Le journal rangé par paie : les intervalles de la chaîne (hChain), groupés par le cycle de paie du jour de leur mise à jour (E.lastPay), les plus
     récents d'abord. pay : le jour de la paie qui ouvre le cycle ; cur : celui d'aujourd'hui ; C : ses intervalles, les plus récents d'abord ;
     n : mises à jour ; rec : jours reconstitués ; v : les soldes dans l'ordre ; sum : le cumul des écarts de ses lignes, sur m intervalles mesurés,
     sans les rentrées probables (hRise), qui ne sont pas une marge. */
  function hByPay(CH) {
    const now = E.lastPay(S, T()), day = {}, G = {};
    for (let k = CH.length - 1; k >= 0; k--) {
      const c = CH[k], i = c.l.i, pay = i in day ? day[i] : (day[i] = E.lastPay(S, i));
      const g = G[pay] || (G[pay] = { pay, cur: pay === now, C: [], n: 0, rec: 0, m: 0, sum: 0, v: [] });
      g.C.push(c); if (c.err) continue;
      g.v.unshift(c.l.after); if (c.l.rec) { g.rec++; continue; } g.n++; if (c.tot != null && !hRise(c)) { g.m++; g.sum += c.tot; }
    }
    return Object.values(G).sort((a, b) => b.pay - a.pay);
  }
  /* un écart qui se compare au prévu : mesuré, ni en erreur, ni reconstitué, ni une rentrée probable (hRise) */
  const hGap = c => !c.err && !c.l.rec && c.tot != null && !hRise(c);
  /* par jour de mise à jour, la somme de ses écarts : v (la même que le journal), ord (sans l'exceptionnel), n mises à jour, k la dernière */
  function hByDay(L) {
    const D = {}; L.filter(hGap).forEach(c => { const d = D[c.l.i] || (D[c.l.i] = { i: c.l.i, v: 0, ord: 0, n: 0, k: c.k }); d.v += c.tot; d.ord += c.ord; d.n++; d.k = c.k; });
    return Object.values(D).sort((a, b) => a.i - b.i);
  }
  /* Vos mises à jour du jour from au jour t, en chiffres ; les écarts sont comptés par jour, sans l'exceptionnel. n : jours mesurés ; abs : l'écart
     moyen, sans son signe ; avg : avec ; near : part des jours à 10 € près (0 à 1) ; trend : l'écart moyen des 5 derniers jours moins celui des 5
     d'avant ; week : mises à jour par semaine (jours reconstitués à part), depuis la première si elle est plus récente que from ; pause : la plus longue. */
  function hScore(CH, from, t) {
    const V = CH.filter(c => !c.err && !c.l.rec), O = hByDay(V).filter(d => d.i >= from).map(d => d.ord), avg = L => L.length ? L.reduce((a, v) => a + v, 0) / L.length : null, A = O.map(Math.abs);
    const U = [...new Set(V.map(c => c.l.i))].filter(i => i >= from), l5 = A.slice(-5), p5 = A.slice(-10, -5), span = U.length ? t - Math.max(from, V[0].l.i) + 1 : 0;
    return { n: O.length, abs: avg(A), avg: avg(O), near: A.length ? A.filter(v => v <= 1000).length / A.length : null, trend: l5.length >= 3 && p5.length >= 3 ? avg(l5) - avg(p5) : null,
      week: span ? V.filter(c => c.l.i >= from).length / Math.max(1, span / 7) : null, pause: U.reduce((m, i, k) => k ? Math.max(m, i - U[k - 1]) : m, 0) };
  }
  /* semaines d'affilée avec une mise à jour, jusqu'à celle du jour t (ou la précédente, si celle-ci n'en a pas encore) */
  function hStreak(CH, t) { const wk = i => Math.floor((i + 3) / 7), W = new Set(CH.filter(c => !c.err && !c.l.rec).map(c => wk(c.l.i))); let n = 0, w = wk(t); if (!W.has(w)) w--; while (W.has(w)) { n++; w--; } return n; }
  const api = { hOwn, ownDays, hByPay, hGap, hByDay, hScore, hStreak, hOp, hActW, hActLen, hTs, hActSplit, hActHours, hPlanned, tripDly, tripUse, hPass, dlyDay, lifeDay, hPayIn, hChain, hSpend, hDays, dayTs, ecartWord, weekStat, weekMon, weekBudget, weekParts, weekSet, weekDays, pkCred, pkOpen, pkDay, pocket, pkUnk, pkRav, ravWk, pkWeeks, pkSpan, pkCycle, pkStreak, hTransfers, hOdd, hPunct, hRate, realPace, paceTrips, paceWin, dailyEstimate, hReal, dailyDays, dailyStats, hShare, hSprCash, hSprSee, hPassed, hSprTo, hCash, hRise, hWeekType, hRows, hAlt, hWdTry, hWSplit, hGhost, hSpread, hCone, hCycleStats, hSleep, hSince, hBetween, hBefore };
  const out = { clear: () => { memo = null; seen = null; } };
  Object.keys(api).forEach(n => { out[n] = function () { S = view(getS()); plans = new Map(); return api[n].apply(null, arguments); }; }); out.PACE = PACE; out.PACES = PACES;
  return out;
}
if (typeof module !== 'undefined') module.exports = makeHistory; else root.makeHistory = makeHistory;
})(this);
