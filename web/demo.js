/* Solde : les données fictives du mode test. Pur, testé sous Node (test/demo.js).
   demo(t) rend un état complet de six mois finissant la veille du jour t : deux comptes et une carte prépayée hors budget, échéances
   (dont un abonnement trimestriel et deux versements programmés), paies, montant par jour changé en route, saisies (environ trois par
   semaine, parfois deux le même jour) enregistrées par E.update comme dans l'app, un voyage passé et un à venir, à recevoir (dont une
   somme reçue), à débiter, virements vers les livrets, livrets, Bourse (ordres et cours en cache), un projet.
   Simulation : le vrai solde de chaque compte bouge par les opérations du moteur (sauf la réserve d'un voyage, qui n'est pas un
   débit), les achats du jour aux heures actives, quelques imprévus et rentrées ; chaque saisie relève ces vrais soldes. L'écart de
   l'historique vient donc d'une vraie dépense, plus ou moins forte selon le mois.
   Déterministe : le même jour rend le même état (tirages d'un générateur à graine fixe). Aucun nom de personne, aucune donnée réelle. */
(function (root) {
function makeDemo(E) {
/* générateur pseudo-aléatoire à graine fixe (mulberry32) */
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let x = a; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
/* heure de Paris d'un jour (heure d'été du dernier dimanche de mars au dernier dimanche d'octobre) en millisecondes */
const lastSun = (y, m) => { const i = E.monthDay(y, m + 1, 1) - 1; return i - (i + 4) % 7; };
function ts(i, h, mn) { const p = E.parts(i), summer = i >= lastSun(p.y, 2) && i < lastSun(p.y, 9); return Date.UTC(p.y, p.m, p.d, h - (summer ? 2 : 1), mn || 0); }
const c = eur => Math.round(eur * 100);

function demo(t) {
  const R = rng(4212), r = (a, b) => a + R() * (b - a), ri = (a, b) => Math.floor(r(a, b + 1)), yes = p => R() < p;
  const d0 = t - 182, last = t - 1, dow = i => (i + 3) % 7; /* 0 lundi … 6 dimanche */
  let S = E.blank(d0);
  S.banks = [{ id: 'b1', name: 'Crédit Mutuel', balance: 0 }, { id: 'b2', name: 'BoursoBank', balance: c(300) }, { id: 'b3', name: 'Carte resto', kind: 'wallet', out: true, balance: c(96) }];
  S.pay = { day: 28, salary: c(2080), list: [] };
  S.daily = { on: true, amount: c(16), auto: false, ai: false };
  S.dailyHist = [{ i: d0, a: c(16) }];
  S.settings = { hidden: false, tour: 1, guide: false, hAct: [8, 22], workdays: false };
  S.notif = { on: true, hour: 20, minute: 0, weekly: false, low: c(200), staleDays: 4, wkDay: 6, kinds: Object.assign({}, E.KINDS) };
  const M = (id, day, eur, label, o) => Object.assign({ id, day, amount: c(eur), label, on: true, from: d0 - 400 }, o || {});
  S.monthly = [
    M('m1', 5, -740, 'Loyer'), M('m2', 10, -54, 'Électricité'), M('m3', 12, -29.99, 'Box internet'), M('m4', 15, -12.99, 'Forfait mobile'),
    M('m5', 20, -10.99, 'Musique en ligne'), M('m6', 8, -13.49, 'Vidéo à la demande'), M('m7', 3, -14.2, 'Assurance habitation'),
    M('m8', 7, -38, 'Mutuelle'), M('m9', 2, -86.4, 'Transports'), M('m10', 1, -29.9, 'Salle de sport'),
    M('m11', 18, -135, 'Assurance auto', { every: 3, mk: E.mkey(t) + 1 }),
    M('m12', 29, -100, 'Épargne Livret A', { ap: true, dest: 'l1', destFrom: d0, from: d0 }),
    M('m13', 6, -150, 'Investissement PEA', { dest: 'bourse', sym: 'WPEA.PA', destFrom: d0, from: d0 })];
  const onB2 = /Musique|Vidéo/;
  /* voyages : un week-end passé (vendredi au dimanche), un à venir */
  const s1 = E.weekMon(t - 75) + 4, f1 = E.weekMon(t + 18) + 4;
  S.trips = [{ id: 't1', name: 'Week-end en Bretagne', start: s1, end: s1 + 2, budget: c(300) }, { id: 't2', name: 'Lyon', start: f1, end: f1 + 2, budget: c(250) }];
  S.extras = [{ id: 'x1', i: d0 + 40, amount: c(-45), label: 'Cadeau d\'anniversaire' }, { id: 'x2', i: t - 38, amount: c(-65), label: 'Révision du vélo' },
    { id: 'x3', i: t + 9, amount: c(-52), label: 'Concert' }, { id: 'x4', i: s1, amount: c(-140), label: 'Gîte', trip: 't1' }];
  S.weekDly = { [E.weekMon(t - 63)]: { m: 'perso', a: c(22), at: E.weekMon(t - 63) } };
  const inTrip = i => i >= s1 && i <= s1 + 2;
  /* solde de départ : ce qu'il faut pour finir le cycle en cours à 600 € environ, où que tombe le premier jour */
  S.banks[0].balance = Math.max(c(150), c(600) - S.banks[1].balance - E.summary(S, d0).eve.v);

  /* vrais soldes ; événements datés au quart d'heure près */
  const B = { b1: S.banks[0].balance, b2: S.banks[1].balance, b3: S.banks[2].balance }, ev = {};
  const at = (i, h, mn, f) => (ev[i] = ev[i] || []).push({ k: h * 60 + (mn || 0), h, mn: mn || 0, f });
  const spend = (i, h, eur, b) => at(i, h, ri(0, 59), () => { B[b || (yes(0.7) ? 'b1' : 'b2')] -= c(eur); });
  /* l'humeur du mois : les achats varient d'un mois à l'autre (marge ou dépassement selon le cycle) */
  const mood = i => [0.76, 0.88, 1, 0.8, 0.94, 0.85, 0.9][Math.min(6, Math.floor((i - d0) / 30))];
  for (let i = d0 + 1; i <= last; i++) {
    const w = dow(i), f = mood(i);
    if (E.parts(i).d === 1) at(i, 6, 0, () => { B.b3 += c(160); });
    if (E.parts(i).d === 3) at(i, 9, 0, () => { B.b1 -= c(200); B.b2 += c(200); });
    if (inTrip(i)) { const n = ri(2, 3); for (let k = 0; k < n; k++) spend(i, ri(10, 20), (300 - 140 - 12) / 3 / n, 'b1'); continue; }
    if (w < 5) { spend(i, ri(8, 20), r(3, 14) * f); if (yes(0.35)) spend(i, ri(12, 21), r(3, 22) * f); if (yes(0.6)) spend(i, ri(12, 13), r(8, 12), 'b3'); }
    else if (w === 5) { spend(i, ri(10, 11), r(45, 72) * f); if (yes(0.5)) spend(i, ri(15, 19), r(8, 30) * f); }
    else if (yes(0.4)) spend(i, ri(11, 19), r(5, 22) * f);
  }
  /* imprévus et rentrées hors opérations */
  at(t - 55, 11, 20, () => { B.b1 -= c(180); });
  at(t - 120, 15, 5, () => { B.b2 += c(25); });
  /* virements vers les livrets, saisis dans l'app (S.moves) */
  S.moves = [];
  [[t - 95, 30000, 's:l1', 'Virement vers Livret A'], [t - 35, 20000, 's:l2', 'Virement vers LEP']].forEach(([i, a, to, lab], k) => {
    const tm = ts(i, 14, 10); S.moves.push({ id: 'v' + (k + 1), from: 'cc:b1', to, amount: a, i, lab, t: tm }); at(i, 14, 10, () => { B.b1 -= a; }); });
  /* une somme à recevoir arrivée (vente d'un vélo) */
  const rv = t - 30, rvT = ts(rv, 13, 45);
  at(rv, 13, 45, () => { B.b2 += c(120); });
  /* le montant par jour relevé en route */
  at(t - 70, 7, 0, () => { S.daily.amount = c(18); S.dailyHist.push({ i: t - 70, a: c(18) }); });

  /* saisies : environ trois par semaine, le soir en semaine, n'importe quand le week-end, jamais pendant le voyage ; la dernière hier soir */
  const P = [0.45, 0.25, 0.4, 0.25, 0.2, 0.35, 0.45];
  const saisie = (i, h, mn, wallet) => at(i, h, mn, () => {
    const bal = { b1: Math.round(B.b1), b2: Math.round(B.b2) }; if (wallet) bal.b3 = Math.round(B.b3);
    S = E.update(S, i, bal, [], [], null, ts(i, h, mn));
    S.cycles = S.cycles || {}; const s = E.summary(S, i); if (S.cycles[s.pay.i] === undefined) S.cycles[s.pay.i] = s.eve.v;
  });
  for (let i = d0 + 1; i < last; i++) {
    if (inTrip(i) || !(i === d0 + 1 || yes(P[dow(i)]))) continue;
    const w = dow(i), wk = w >= 5;
    if (!wk && yes(0.1)) saisie(i, 8, ri(5, 50), false);
    saisie(i, wk ? ri(10, 21) : ri(19, 22), ri(0, 59), w === 6 || yes(0.15));
  }
  saisie(last, 20, 40, true);

  /* les opérations du moteur passent au réveil (6 h), la paie comprise ; la réserve d'un voyage n'est pas un débit */
  for (let i = d0 + 1; i <= last; i++) {
    E.ops(S, i - 1, i).filter(o => o.kind !== 'voyage' && o.amount).forEach(o => { B[o.kind !== 'paie' && onB2.test(o.label) ? 'b2' : 'b1'] += o.amount; });
    (ev[i] || []).sort((a, b) => a.k - b.k).forEach(e => e.f());
  }

  /* à recevoir, à débiter */
  S.recv = [{ id: 'r1', name: 'Remboursement mutuelle', mode: 'about', a: c(25), due: 'month', dueI: t + 10, bank: 'b1', got: null },
    { id: 'r2', name: 'Prime de fin d\'année', mode: 'range', a: 0, lo: c(300), hi: c(600), due: 'year', dueI: E.monthDay(E.parts(t).y, 11, 31), bank: '', got: null },
    { id: 'r3', name: 'Vente d\'un vélo', mode: 'sure', a: c(120), due: 'none', dueI: null, bank: 'b2', got: { t: rvT, a: c(120), i: rv } }];
  S.pend = [{ id: 'p1', name: 'Restaurant', a: c(42), i: t - 2, bank: 'b1', done: null }];
  /* livrets */
  S.savings = [{ id: 'l1', type: 'livretA', name: 'Livret A', bank: 'Crédit Mutuel', start: { i: d0 - 400, v: c(4200) }, ops: [] },
    { id: 'l2', type: 'lep', name: 'LEP', bank: 'BoursoBank', start: { i: d0 - 250, v: c(2600) }, ops: [] }];
  S.projects = [{ name: 'Voyage au Japon', goal: c(6000), accts: ['l1'], date: t + 320 }];
  /* Bourse : un ETF acheté chaque mois après le versement programmé, deux autres lignes ; cours en cache (remplacés en ligne) */
  const ord = (id, i, qty, price, fees) => ({ id, i, side: 'buy', qty, price, fees });
  const W = [ord('o1', d0 - 200, 400, 5.08, 2)];
  for (let i = d0 + 1, k = 0; i <= last; i++) if (E.parts(i).d === 7) { const p = Math.round((5.3 + 0.05 * k++ + r(-0.08, 0.08)) * 100) / 100; W.push(ord('o' + (W.length + 1), i, Math.floor(150 / p), p, 1)); }
  const qty = O => O.reduce((s, o) => s + o.qty, 0), ser = (a, b) => Array.from({ length: 12 }, (_, k) => Math.round((a + (b - a) * k / 11 + r(-0.01, 0.01) * a) * 100) / 100);
  const Q = (price, prev, name, a) => ({ price, prev, cur: 'EUR', name, series: ser(a, price), t: 0 });
  S.invest = { remindDay: 7, accounts: [], holdings: [
      { sym: 'WPEA.PA', name: 'iShares MSCI World Swap PEA UCITS ETF', env: 'PEA', bank: 'BoursoBank', qty: qty(W), pru: 0, orders: W },
      { sym: 'PAEEM.PA', name: 'Amundi PEA Emergent ESG Transition', env: 'PEA', bank: 'BoursoBank', qty: 60, pru: 0, orders: [ord('p1', d0 - 150, 60, 23.4, 2)] },
      { sym: 'AI.PA', name: 'Air Liquide', env: 'CTO', bank: 'BoursoBank', qty: 4, pru: 0, orders: [ord('a1', d0 - 90, 4, 166.2, 1)] }],
    cache: { 'WPEA.PA': Q(5.62, 5.59, 'iShares MSCI World Swap PEA UCITS ETF', 5.04), 'PAEEM.PA': Q(25.1, 25.22, 'Amundi PEA Emergent ESG Transition', 22.9), 'AI.PA': Q(176.2, 175.4, 'Air Liquide', 163) } };
  /* deux notes, comme on en laisse */
  const sat = S.log.filter(l => dow(l.i) === 5), big = S.log.find(l => l.i >= t - 55);
  if (sat.length) sat[sat.length - 1].note = 'Courses de la semaine';
  if (big) big.note = 'Garage : plaquettes de frein';
  return S;
}
return { demo };
}
if (typeof module !== 'undefined') module.exports = makeDemo; else Object.assign(root.Engine, makeDemo(root.Engine));
})(this);
