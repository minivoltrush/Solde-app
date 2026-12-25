/* Solde : « Et si le marché chutait ? » (Bourse). Pur, testé sous Node (test/chute.js).
   fall : ce que devient le portefeuille après une baisse, et le nombre de mois pour revenir à sa valeur d'aujourd'hui, avec et sans les
   versements ; fallAt : sa valeur n mois après ; fallSpan : la durée à montrer ; fallPast : les vraies baisses de l'indice Monde.
   Montants en centimes, baisse en %, durées en mois. */
(function (root) {
'use strict';
/* hypothèse prudente, dite à l'écran : après la baisse, la Bourse remonte de 5 % par an, régulièrement. Toutes les baisses de FALLS ont été
   effacées plus vite (vérifié par test/chute.js) : le texte de la page le dit, à revoir si une nouvelle baisse l'infirme. */
const FALL_RATE = 5, FALL_MAX = 600;
/* Les baisses d'au moins 10 % de l'indice MSCI World depuis 2004, en euros et hors dividendes : p, la baisse en %, i, le jour du plus bas,
   m, les mois écoulés du plus bas au retour. Clôtures de Yahoo (^990100-USD-STRD et EURUSD=X, change lissé sur 7 jours), relevées le
   25 décembre 2026 ; à compléter quand une nouvelle baisse d'au moins 10 % est effacée. */
const FALLS = [{ p: 12, y: 2006, m: 5, b: 4 }, { p: 55, y: 2009, m: 2, b: 58 }, { p: 22, y: 2016, m: 1, b: 10 }, { p: 16, y: 2018, m: 11, b: 3 }, { p: 34, y: 2020, m: 2, b: 10 }, { p: 17, y: 2022, m: 5, b: 18 }, { p: 21, y: 2025, m: 3, b: 7 }];
const FALLS_FROM = 2004;
const grow = r => Math.pow(1 + (r == null ? FALL_RATE : r) / 100, 1 / 12);
/* o : { v : valeur du portefeuille, cash : sa part en espèces (elle ne baisse pas), month : versé chaque mois, r : % par an } */
const fallAt = (o, p, n, put) => { const g = grow(o.r); let m = (o.v - (o.cash || 0)) * (1 - p / 100); for (let k = 0; k < n; k++) m = m * g + (put ? o.month || 0 : 0); return Math.round(m + (o.cash || 0)); };
/* low : la valeur au plus bas ; lost : ce qui manque ; back : mois avant de retrouver v avec les versements (null sans versement), put : ce
   qu'on aura versé d'ici là ; alone : mois sans rien verser. Plus de 50 ans : null. */
function fall(o, p) {
  const low = fallAt(o, p, 0), n = put => { const g = grow(o.r), cash = o.cash || 0, goal = o.v - cash; let m = goal * (1 - p / 100), k = 0; while (m < goal - .5 && k < FALL_MAX) { m = m * g + (put ? o.month : 0); k++; } return m < goal - .5 ? null : k; };
  const back = o.month > 0 ? n(true) : null; return { low, lost: o.v - low, back, put: back == null ? 0 : back * o.month, alone: n(false) };
}
/* la durée montrée à droite d'aujourd'hui : le retour y tombe toujours, à 80 % de la largeur au plus */
const SPANS = [6, 12, 18, 24, 36, 60, 84, 120, 180, 240, 300, 360, 480, FALL_MAX];
const fallSpan = f => { const b = f.back != null ? f.back : f.alone; return b == null ? FALL_MAX : SPANS.find(n => n * .8 >= b) || FALL_MAX; };
/* combien de fois l'indice Monde a perdu au moins p % depuis 2004, et la baisse qui porte exactement ce nombre */
const fallPast = p => ({ n: FALLS.filter(x => x.p >= p).length, from: FALLS_FROM, same: FALLS.find(x => x.p === p) || null });
const api = { fall, fallAt, fallSpan, fallPast, FALLS, FALL_RATE };
if (typeof module !== 'undefined') module.exports = api; else Object.assign(root.Engine, api);
})(this);
