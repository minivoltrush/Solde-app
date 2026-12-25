/* Solde : « Et si le marché chutait ? » (Bourse). Pur, testé sous Node (test/chute.js).
   Une crise c : { p, d, r }. Le marché perd p % en d mois, régulièrement, puis gagne r % par an.
   crLevel : le niveau du marché dans n mois (1 aujourd'hui) ; crPath : le portefeuille mois par mois, avec des versements ; crisis : le
   constat, avec et sans versements ; CRISES : quatre vraies crises de l'indice Monde.
   Règle : la perte se mesure sur tout ce qui a été mis, la valeur du jour et chaque versement depuis. Un versement n'est jamais compté
   comme un gain, sinon le portefeuille « remonte » du seul fait qu'on y ajoute de l'argent.
   Montants en centimes, durées en mois. */
(function (root) {
'use strict';
/* CR_MAX : au-delà de 50 ans, on ne donne plus de date ; CR_SEE : l'horizon du constat, 10 ans, ou celui que l'écran demande */
const CR_MAX = 600, CR_SEE = 120;
/* Quatre crises de l'indice MSCI World, en euros et hors dividendes, mesurées de sommet à plus bas : k, l'année où elle commence ; p, la
   baisse en % ; d, les mois de chute ; i, le mois du plus bas ; b, les mois du plus bas au retour. Clôtures de Yahoo (^990100-USD-STRD) et
   taux de change de la Banque centrale européenne, depuis 1999 ; relevé du 25 décembre 2026. Après 2000, 2008 est passé par là : le
   sommet de septembre 2000 n'a été retrouvé qu'en février 2015. */
const CRISES = [{ k: 2000, p: 59, d: 30, i: [2003, 2], b: 144 }, { k: 2008, p: 55, d: 21, i: [2009, 2], b: 58 }, { k: 2020, p: 34, d: 1, i: [2020, 2], b: 10 }, { k: 2025, p: 21, d: 2, i: [2025, 3], b: 7 }];
/* ce que le marché a repris par an, du plus bas au retour */
const crRate = x => (Math.pow(100 / (100 - x.p), 12 / x.b) - 1) * 100;
const crLevel = (c, n) => { const low = 1 - c.p / 100; return n <= 0 ? 1 : n <= c.d ? Math.pow(low, n / c.d) : low * Math.pow(1 + c.r / 100, (n - c.d) / 12); };
/* o : { v : ce que valent les titres, month : versé chaque mois, le premier dans un mois }. [[valeur, tout ce qu'on a mis, niveau du marché]…] */
function crPath(o, c, N) {
  const L = [[o.v, o.v, 1]]; let w = o.v, m = 1;
  for (let n = 1; n <= N; n++) { const k = crLevel(c, n); w = w * k / m + (o.month || 0); m = k; L.push([w, o.v + (o.month || 0) * n, k]); }
  return L;
}
/* w : avec les versements ; a : sans rien verser (le portefeuille suit le marché).
   low : la perte au plus bas, en centimes et en % ; back : mois, crise comprise, avant d'avoir rattrapé la perte (null : plus de 50 ans, ou
   jamais si le marché ne remonte pas, r = 0) ;
   mk : de combien de % le marché est encore sous son niveau d'aujourd'hui quand la perte est rattrapée avec les versements ;
   end : le gain ou la perte au bout de see mois (10 ans d'office), et ce qu'il aurait été sans la crise (w0, a0). */
function crisis(o, c, see) {
  see = see || CR_SEE;
  const L = crPath(o, c, CR_MAX), Z = crPath(o, { p: 0, d: 0, r: c.r }, see), of = (P, n) => ({ w: Math.round(P[n][0] - P[n][1]), a: Math.round(o.v * (P[n][2] - 1)) });
  const first = f => { for (let n = c.d; n <= CR_MAX; n++) if (f(L[n])) return n; return null; };
  const a = first(x => x[2] > 1 - 1e-9), w = o.month ? first(x => x[0] > x[1] - .5) : a, l = of(L, c.d), e = of(L, see), z = of(Z, see);
  return { low: Object.assign(l, { wp: (L[c.d][0] / L[c.d][1] - 1) * 100, ap: -c.p }), back: { w, a }, mk: w == null ? null : (1 - L[w][2]) * 100, end: Object.assign(e, { w0: z.w, a0: z.a }) };
}
const api = { crLevel, crPath, crisis, crRate, CRISES, CR_SEE };
if (typeof module !== 'undefined') module.exports = api; else Object.assign(root.Engine, api);
})(this);
