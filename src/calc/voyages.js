/* Solde : voyages et projets, la vie d'une dépense. Pur, testé sous Node (test/voyages.js).
   Une dépense de voyage ou de projet est une opération comme une autre : notée, elle sort du budget réservé ; débitée, elle passe dans une
   saisie et l'historique l'affiche par son nom, jamais en dépassement. La saisie où elle est sortie est l'entrée du journal dont pass porte
   son identifiant (x), posé par E.update (cochée à la mise à jour) ou ici (notée après coup, tripPut).
   Pas encore débitée : over[id] = { i : lendemain de la dernière saisie, late : jour d'achat }, comme toute opération pas encore passée.
   « Je reste » (tr.home) : le quotidien continue, le budget est à part. « Je pars » : ses jours se partagent le budget (E.tripAt, E.tripPlan).
   « Sur mesure » (tr.adv) : les réglages un par un (engine.js, tripAdv) ; ici, les modèles de départ et ce qui ne va pas ensemble.
   Dépend de E (engine.js : copy, tripEarly, tripBig, tripRun) et des intervalles de l'historique (history.js : hChain ; tot : écart, sh : part des
   jours du projet, nx : ce que les dépenses notées en ont pris). Centimes, jours depuis 1970. */
(function (root) {
'use strict';
function makeTrips(E) {
/* chez soi ou en voyage, d'après l'émoji, sinon le nom ; un émoji inconnu et un nom muet : en voyage */
const HOME_ICO = ['🎄', '🎁', '🎂', '🎉', '💍', '👶', '🎸', '⚽', '🏠', '🛠️', '🎓', '📦'], AWAY_ICO = ['🏖️', '⛷️', '🏕️', '🚗', '🚆'];
const HOME_NAME = /no[eë]l|cadeau|anniv|f[eê]te|mariage|naissance|bapt|d[eé]m[eé]nag|travaux|rentr[eé]e/i;
const tripHome = (name, ico) => HOME_ICO.includes(ico) || (!AWAY_ICO.includes(ico) && HOME_NAME.test(name || ''));
/* la saisie où la dépense est sortie : son rang dans le journal, −1 sinon */
const tripIn = (st, id) => (st.log || []).findIndex(l => (l.pass || []).some(o => o.x === id));
/* où en est une dépense : in (débitée dans la saisie k, le jour i), wait (faite, pas encore débitée), next (à venir), old (d'avant les saisies) */
function tripState(st, e, t) {
  const k = tripIn(st, e.id), o = (st.over || {})[e.id] || {}; if (k >= 0) return { s: 'in', k, i: st.log[k].i };
  if ((o.i != null ? o.i : e.i) <= st.anchor) return { s: 'old' }; return { s: (o.late != null ? o.late : e.i) <= t ? 'wait' : 'next' };
}
const usable = l => !l.err && !l.rec && l.after != null && Array.isArray(l.pass);
/* la première saisie faite le jour de l'achat ou après : celle qui a pu la voir sortir ; −1 sans saisie */
const tripHold = (st, i) => (st.log || []).findIndex(l => usable(l) && l.i >= i);
/* la saisie où l'argent est visiblement parti, dans la semaine qui suit l'achat : il y manque au moins 70 % du montant, au-delà du prévu (en
   voyage, la part du budget encore libre compte aussi). CH : les intervalles de l'historique, sans cette dépense ; q : une autre part que 70 %.
   { k, u : ce qui manque } ou null */
function tripFind(st, CH, e, q) {
  const tr = (st.trips || []).find(x => x.id === e.trip), on = !!tr && E.tripBig(tr, e) === 'day', a = Math.abs(e.amount), sg = Math.sign(e.amount);
  const c = CH.find(c => c.tot != null && c.prev && !c.gap && usable(c.l) && c.l.i >= e.i && c.l.i <= e.i + 7 && sg * c.tot + (on && sg < 0 ? c.sh - c.nx : 0) >= a * (q || .7));
  return c ? { k: c.k, u: Math.max(0, -c.tot) } : null;
}
const unlink = (n, id) => (n.log || []).forEach(l => { if (l.pass && l.pass.some(o => o.x === id)) l.pass = l.pass.filter(o => o.x !== id); });
/* Enregistre une dépense e { id, i, amount, label, trip } et où elle en est : k = rang de la saisie où elle est sortie, −1 = sortie avant les
   saisies, null = pas encore débitée (à venir si elle est datée après la dernière saisie). u : ce qui manquait dans cette saisie ; une dépense
   exceptionnelle déjà déclarée pour l'expliquer (l.exc) baisse d'autant, sinon elle compterait deux fois. */
function tripPut(st, e, k, u) {
  const n = E.copy(st), was = tripIn(st, e.id), x = n.extras.find(o => o.id === e.id); n.over = n.over || {};
  if (x) { delete x.pre; Object.assign(x, e); } else n.extras.push(Object.assign({}, e));
  unlink(n, e.id); delete n.over[e.id];
  if (k == null) { if (e.i <= n.anchor) n.over[e.id] = { i: n.anchor + 1, late: e.i, on: e.i }; return n; }
  if (k < 0) return n;
  /* passée avant sa date : plus à venir, comme une opération cochée en avance (E.update) */
  const l = n.log[k]; if (e.i > n.anchor) n.over[e.id] = { cancel: true, done: true, i: l.i };
  const a = Math.abs(e.amount); l.pass = l.pass.concat({ l: e.label, a: e.amount, k: 'exceptionnel', o: e.id, p: e.i, x: e.id });
  if (l.exc && was !== k && u != null && u - a < l.exc * .7) { l.exc = Math.max(0, l.exc - a); if (!l.exc) delete l.exc; }
  return n;
}
function tripDrop(st, id) { const n = E.copy(st); n.extras = n.extras.filter(e => e.id !== id); if (n.over) delete n.over[id]; unlink(n, id); return n; }
/* Reprise des données d'avant la 4.3.27, une seule fois (st.tripV) : les projets pas encore terminés prennent leur mode d'après l'émoji ou le nom ;
   chaque dépense déjà datée rejoint la saisie où elle est sortie. chain(st) : l'historique de cet état. Introuvable : la saisie où elle avait été
   cochée (pass avec t, d'avant) si 40 % de l'argent y manque ; sinon, récente, elle attend son débit ; plus ancienne, la saisie où elle avait été
   cochée ou, en voyage, celle qui couvre sa date (la part de ces jours l'attendait) ; sinon elle reste comme avant, hors de l'historique. */
function tripOld(st, t, chain) {
  if (st.tripV) return st; let n = E.copy(st); n.tripV = 1; if (!(n.trips || []).length) return n; n.log = n.log || [];
  n.trips.forEach(tr => { if (tr.home == null && tr.end >= t && tripHome(tr.name, tr.ico)) tr.home = 1; });
  const O = n.over || {}, own = (n.extras || []).filter(e => e.trip && tripIn(n, e.id) < 0 && !(O[e.id] || {}).cancel && (O[e.id] && O[e.id].i != null ? O[e.id].i : e.i) <= n.anchor);
  own.filter(e => e.pre).forEach(e => { const o = n.log.flatMap(l => l.i >= e.i ? l.pass || [] : []).find(o => !o.x && !o.t && o.l === e.label && o.a === e.amount); if (o) o.x = e.id; });
  own.filter(e => !e.pre).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)).forEach(e => {
    const tr = n.trips.find(x => x.id === e.trip), x = { id: e.id, i: e.i, amount: e.amount, label: e.label, trip: e.trip, dest: '' }; if (!tr) return;
    const was = o => o.t === e.trip && o.l === e.label && o.a === e.amount, tk = n.log.findIndex(l => (l.pass || []).some(was)), CH = chain(n), g = tk >= 0 ? tripFind(n, CH.filter(c => c.k === tk), x, .4) : null;
    const f = tripFind(n, CH, x) || g, k = f ? f.k : tr.end >= t && e.i >= n.anchor - 3 ? null : tk >= 0 ? tk : !tr.home ? tripHold(n, e.i) : -1;
    if (k === -1) return;
    n = tripPut(n, x, k, f ? f.u : null); if (tk >= 0) { const l = n.log[tk]; l.pass.splice(l.pass.findIndex(was), 1); }
  });
  return n;
}
/* La vraie dépense de chaque projet (tr.use), posée dans st d'après son historique (use : HX.tripUse) ; relue à chaque enregistrement. Les jours d'avant
   la plus ancienne saisie gardée (E.update en garde 200 au moins) gardent la leur. Un projet où le quotidien continue n'en a pas. */
function tripUsed(st, use) {
  const L = st.log || [], f = L.find(l => !l.err && l.after != null), from = Math.min(f ? f.i : Infinity, E.cardOn(st) ? st.card.from : Infinity), cut = L.length >= 200;
  (st.trips || []).forEach(tr => {
    const u = use[tr.id], was = tr.use || {}; if (!u) { delete tr.use; return; } const n = {};
    Object.keys(was).forEach(i => { if (Number(i) < from || (cut && Number(i) === from && was[i] > (u[i] || 0))) n[i] = was[i]; });
    Object.keys(u).forEach(i => { if (n[i] == null) n[i] = u[i]; }); tr.use = n;
  });
  return st;
}
/* ---------- « Sur mesure » ----------
   Quatre modèles pour partir d'un cas connu ; per : un montant par jour proposé, que l'interface arrondit. */
const TRIP_TPL = {
  trip: { life: 'share', big: 'apart', real: 1 },
  fete: { life: 'own', big: 'split', real: 1 },
  home: { life: 'own', big: 'day', real: 1 },
  work: { life: 'hab', big: 'apart' }
};
const TPL_ICO = { fete: ['🎄', '🎁', '🎂', '🎉', '💍', '👶'], work: ['🛠️', '📦', '🎓', '🏠'] }, TPL_NAME = { work: /travaux|d[eé]m[eé]nag|rentr[eé]e|bricol|renov|rénov/i, fete: /no[eë]l|cadeau|anniv|f[eê]te|mariage|naissance|bapt/i };
/* le modèle proposé d'abord, d'après l'émoji ou le nom ; sinon un voyage s'il part, des vacances chez soi s'il reste */
const tripTpl = tr => ['work', 'fete'].find(k => TPL_ICO[k].includes(tr.ico)) || ['work', 'fete'].find(k => TPL_NAME[k].test(tr.name || '')) || (tr.home ? 'home' : 'trip');
/* ce qui ne va pas ensemble : { réglage : raison }, les réglages coupés d'office tant que la raison dure ; n : jours du projet (un seul : rien à
   répartir ni à reporter) */
function tripNo(a, n) {
  const o = n === 1 ? { split: 'one', carry: 'one' } : {}; if (a.life === 'hab') ['day', 'split', 'real', 'carry'].forEach(k => { o[k] = 'hab'; });
  if (o.carry) return o; if (a.life === 'share') o.carry = 'share'; else if (a.life === 'own' && !a.real) o.carry = 'real'; return o;
}
/* réglages prêts à enregistrer : ce qui ne sert pas au mode choisi est retiré */
function tripSet(a, len) {
  const no = tripNo(a, len), n = { life: a.life, big: no[a.big] ? 'apart' : a.big };
  if (a.life === 'own') { n.per = a.per || 0; if (a.we != null && a.we !== n.per) n.we = a.we; const d = {}; Object.keys(a.days || {}).forEach(i => { if (a.days[i] != null && a.days[i] !== E.tripPer({ adv: { per: n.per, we: n.we } }, Number(i))) d[i] = a.days[i]; }); if (Object.keys(d).length) n.days = d; }
  if (a.life === 'share' && a.keep > 0) n.keep = a.keep;
  ['real', 'carry'].forEach(k => { if (a[k] && !no[k]) n[k] = 1; }); ['now', 'sav'].forEach(k => { if (a[k]) n[k] = 1; }); return n;
}
/* pose les réglages (null : revenir à un mode simple, réglages gardés pour plus tard) et tient tr.home à jour : 1 quand le quotidien continue */
function tripTune(tr, a, home) {
  const x = E.copy(tr); if (a) x.adv = tripSet(a, tr.end - tr.start + 1); else if (x.adv) x.adv.off = 1;
  if (a ? a.life === 'hab' : home) x.home = 1; else delete x.home; return x;
}
/* budget qui couvrirait tout : dépenses notées, vie déjà passée et vie à venir ; null s'il suffit */
const tripShort = (st, tr, t) => { const R = E.tripRun(st, tr, t); return R.free < 0 ? tr.budget - R.free : null; };
return { tripHome, tripIn, tripState, tripHold, tripFind, tripPut, tripDrop, tripOld, tripUsed, TRIP_TPL, tripTpl, tripNo, tripSet, tripTune, tripShort };
}
if (typeof module !== 'undefined') module.exports = makeTrips; else Object.assign(root.Engine, makeTrips(root.Engine));
})(this);
