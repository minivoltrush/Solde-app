/* Solde : la mise en page de la notification du jour. Pur, testé sous Node (test/notification.js).
   E.plan (engine.js) et fullPlan (ui/android/notifications.js) donnent un chiffre de tête H et des sujets G ; ici, et nulle part ailleurs, se
   décident l'ordre, le titre, la ligne repliée et ce qui tient dans le tableau. Notifs.java dessine g et r, sans rien calculer.
   L'ordre ne change jamais (o) : 0 alerte, 1 paie et fin de cycle, 2 à faire, 3 nouvelles du jour (poche pleine, somme attendue, voiture),
   4 demain, 5 point bas, 6 la semaine. Le titre est le montant par jour, sauf la veille ou le jour de la paie (H le dit) et un passage sous
   zéro (top) ; sans montant par jour (contenu coupé), le premier sujet le prend.
   H : { a, m, u, v, vl, c, t, y, z } : le chiffre, ses deux légendes, le chiffre de droite et sa légende, la couleur, le titre (court : repliée,
   Android met « soldes du… » à côté), le même en entier quand une alerte prend sa place, la ligne à défaut.
   Un sujet : { o, l : libellé, w : quoi, n : précision, a : montant, c : couleur, sub : [{ w, a, c }] lignes de détail (laissées si la place
   manque), list : [{ w, a, v }] opérations repliées en « et n autres » (f : écrit une somme), say : la même chose en une phrase, t : son titre
   s'il est seul, weak : ce qui passe après les autres sur la ligne repliée (1), et part le premier si la place manque (2), opt : déjà dit par un bouton quand il y a un chiffre de tête }.
   Couleurs : A alerte, F à faire (toute la ligne) ; + et − (le montant seul). */
(function (root) {
'use strict';
function makeNotif(E) {
const MAX = 5; /* lignes du tableau : au-delà, Android coupe la notification */
/* k lignes pour une liste d'opérations : toutes, ou les plus grosses puis « et n autres », ou leur nombre et leur somme */
function fold(L, k, f) {
  if (L.length <= k) return L; const sum = X => f(X.reduce((t, x) => t + x.v, 0)); if (k < 2) return [{ w: L.length + ' opérations', a: sum(L) }];
  const S = L.slice().sort((a, b) => Math.abs(b.v) - Math.abs(a.v)), R = S.slice(k - 1); return S.slice(0, k - 1).concat({ w: 'et ' + R.length + ' autres', a: sum(R) });
}
/* rend { t, b : la notification repliée ; g : le chiffre de tête ou null ; r : [{ l, w, n, a, c, s }] les lignes, s : ligne de détail, en gris } */
function notifLay(H, G) {
  G = G.map((g, k) => [g, k]).sort((x, y) => x[0].o - y[0].o || x[1] - y[1]).map(x => x[0]);
  const top = G.find(g => g.top), say = G.filter(g => g.say).map((g, k) => [g, (g.weak || 0) * 99 + k]).sort((x, y) => x[1] - y[1]).map(x => x[0]), own = top || (H ? null : say[0]);
  if (!H && !own) return { t: '', b: '', g: null, r: [] };
  const nx = say.find(g => g !== own), t = own ? own.t || own.say : H.t, b = top && H ? H.y || H.t : nx ? nx.say : H ? H.z : ((own.sub || [])[0] || { w: '' }).w;
  let L = G.filter(g => (g.w || g.list) && !(g.opt && H)), more = 0;
  if (L.length > MAX) L = L.filter(g => !(g.weak > 1)); if (L.length > MAX) { more = L.length - MAX + 1; L = L.slice(0, MAX - 1); }
  let room = MAX - L.length - (more ? 1 : 0), was = ''; const r = [], put = (l, x, s) => { const o = { w: x.w }; if (l) o.l = l; if (x.n) o.n = x.n; if (x.a) o.a = x.a; if (x.c) o.c = x.c; if (s) o.s = 1; r.push(o); };
  L.forEach(g => {
    const k = Math.min(room, (g.list || g.sub || []).length - (g.list ? 1 : 0)), l = g.l === was ? '' : g.l; was = g.l; room -= Math.max(0, k);
    if (g.list) fold(g.list, 1 + k, g.f).forEach((x, j) => put(j ? '' : l, x)); else { put(l, g); (g.sub || []).slice(0, k).forEach(x => put('', x, true)); }
  });
  if (more) put('', { w: 'et ' + more + ' autres, dans Solde' }, true);
  return { t, b, g: H ? { a: H.a, m: H.m, u: H.u || '', v: H.v || '', vl: H.vl || '', c: H.c || '' } : null, r };
}
/* « le PEA », « le Livret A », « la Bourse » : le nom d'un compte après « vers » ; un nom choisi librement reste tel quel */
const notifTo = (st, dest) => {
  if (dest === 'bourse') return 'la Bourse'; const a = /^i:/.test(dest) ? ((st.invest || {}).accounts || []).find(x => 'i:' + x.id === dest) : (st.savings || []).find(x => x.id === dest);
  return !a || !a.name ? '' : (/^(livret|compte|plan|pea|pel|cel|cto|lep|per|ldds?)\b/i.test(a.name) ? 'le ' : '') + a.name;
};
return { notifLay, notifTo };
}
if (typeof module !== 'undefined') module.exports = makeNotif; else Object.assign(root.Engine, makeNotif(root.Engine));
})(this);
