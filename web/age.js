/* Solde : « L'âge de votre argent » (BETA, option settings.age). Pur, testé sous Node (test/age.js).
   Combien de jours un euro reste sur les comptes courants entre son arrivée (paie, somme reçue, virement d'un livret, hausse
   inexpliquée) et sa dépense. Lu dans l'historique des soldes (hChain, history.js), saisie par saisie :
   - la première saisie ouvre un lot daté de ce jour-là (son vrai âge est inconnu : un âge qui en vient est un minimum, min) ;
   - entre deux saisies : chaque opération passée positive ouvre un lot daté de la saisie qui la constate ; le reste de la variation
     (variation réelle − opérations passées) est une rentrée s'il est positif, une dépense s'il est négatif ;
   - une dépense prend les euros les plus anciens d'abord (premier entré, premier sorti) ; un virement vers un livret ou un compte de
     Bourse (virement, versement programmé) n'est pas une dépense : il part des euros les plus récents, la paie qui vient d'arriver
     le finance d'ordinaire ; une dépense au-delà de ce qu'il y a (découvert) a 0 jour, la rentrée suivante rembourse d'abord ;
   - les rentrées d'un intervalle passent avant ses sorties.
   Âge du jour d : moyenne des âges des euros dépensés sur les 30 jours finissant à d, pondérée par les montants.
   Dépend de E (rien d'autre que les jours en entiers). Centimes, jours depuis 1970. */
(function (root) {
'use strict';
function makeAge(E) {
const AGE_W = 30;
/* versement vers l'épargne : virement sortant ou échéance de Chaque mois avec destination */
const ageOut = (S, o) => o.a < 0 && (o.k === 'move' || (S.monthly || []).some(r => r.dest && r.label === o.l));
/* rejoue la chaîne : rend les dépenses datées [{ i, a, d : âge moyen, m : part d'âge minimum }], les paies vues et les lots restants */
function ageRun(S, CH) {
  const lots = [], spends = [], pays = []; let debt = 0, start = null;
  const add = (i, a, est) => { if (debt) { const r = Math.min(debt, a); debt -= r; a -= r; } if (a > 0) lots.push({ i, a, est: !!est }); };
  const take = (a, fifo) => { const got = []; while (a > 0 && lots.length) { const L = fifo ? lots[0] : lots[lots.length - 1], r = Math.min(a, L.a); got.push({ i: L.i, a: r, est: L.est }); L.a -= r; a -= r; if (!L.a) fifo ? lots.shift() : lots.pop(); } if (a > 0) { debt += a; got.push({ i: null, a }); } return got; };
  (CH || []).forEach(c => {
    if (c.err || !c.l || c.l.after == null) return; const i = c.l.i;
    if (c.first || start == null) { start = i; if (c.l.after > 0) add(i, c.l.after, true); else debt = -c.l.after; return; }
    if (c.real == null) return;
    const P = c.pass || [], sum = P.reduce((t, o) => t + o.a, 0), r = c.real - sum;
    P.filter(o => o.a > 0).forEach(o => { add(i, o.a); if (o.k === 'paie' || /^Salaire/.test(o.l)) pays.push(i); });
    if (r > 0) add(i, r);
    P.filter(o => o.a < 0 && ageOut(S, o)).forEach(o => take(-o.a, false));
    const sp = -P.filter(o => o.a < 0 && !ageOut(S, o)).reduce((t, o) => t + o.a, 0) + Math.max(0, -r);
    if (sp > 0) { const got = take(sp, true); let w = 0, m = 0; got.forEach(g => { if (g.i != null) { w += g.a * (i - g.i); if (g.est) m += g.a; } }); spends.push({ i, a: sp, d: w / sp, m: m / sp }); }
  });
  return { spends, pays: pays.filter((p, k) => pays.indexOf(p) === k), lots, start };
}
/* âge du jour d : moyenne pondérée des dépenses de la fenêtre (d − 30, d] ; null sans dépense */
function ageAt(spends, d) {
  let a = 0, w = 0, m = 0; spends.forEach(s => { if (s.i > d - AGE_W && s.i <= d) { a += s.a; w += s.a * s.d; m += s.a * s.m; } });
  return a > 0 ? { v: w / a, min: m / a > 0.01, a } : null;
}
/* l'âge d'aujourd'hui, sa courbe (un point par jour de saisie, 180 jours au plus) et de quoi dessiner la barre :
   null tant qu'il n'y a pas 3 intervalles entre saisies ni de dépense dans les 30 derniers jours */
function moneyAge(S, CH, t) {
  const R = ageRun(S, CH), n = (CH || []).filter(c => !c.err && c.prev && c.real != null).length;
  if (n < 3 || R.start == null) return null;
  const now = ageAt(R.spends, t); if (!now) return null;
  const days = R.spends.map(s => s.i).filter((d, k, a) => a.indexOf(d) === k && d > t - 180);
  const pts = days.map(d => { const x = ageAt(R.spends, d); return x ? { i: d, v: Math.round(x.v * 10) / 10 } : null; }).filter(Boolean);
  const age = Math.round(now.v), past = ageAt(R.spends, t - 30);
  return { age, raw: now.v, min: now.min, from: t - age, spent: now.a, since: R.start, pays: R.pays, pts, before: past ? Math.round(past.v) : null,
    pool: R.lots.reduce((s, L) => s + L.a, 0), oldest: R.lots.length ? R.lots[0].i : null };
}
return { moneyAge, ageRun, ageAt, AGE_W };
}
if (typeof module !== 'undefined') module.exports = makeAge; else Object.assign(root.Engine, makeAge(root.Engine));
})(this);
