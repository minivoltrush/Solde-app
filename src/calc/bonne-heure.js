/* Solde : la notification à votre heure. Pur, testé sous Node (test/bonne-heure.js). Complète E.
   goodHour(st, t) regarde à quelle heure on met Solde à jour (carte à débit différé : on y note aussi ses achats), sur les 90 dernières fois
   des 120 derniers jours : by (24 heures, combien de fois), n, h (le début des deux heures de suite les plus chargées), k (combien de fois dedans),
   cur (l'heure de la notification, en minutes), far (à combien de minutes de ces deux heures elle arrive ; 0 dedans).
   go : la changer vaut la peine. Il faut 12 fois au moins, 4 sur 10 dans ces deux heures, et une notification à plus d'une heure et demie de là. */
(function (root) {
'use strict';
function makeHeure(E) {
const MIN = 12, SHARE = .4, FAR = 90;
function goodHour(st, t) {
  const A = (st.log || []).filter(l => l.at > 1e11 && !l.rec && !l.cut).concat(E.cardOn(st) ? ((st.card || {}).ops || []).filter(o => o.at > 1e11 && !o.init) : []).filter(x => x.i > t - 120).map(x => x.at).sort((a, b) => a - b).slice(-90);
  const by = Array(24).fill(0); A.forEach(x => { by[new Date(x).getHours()]++; });
  let h = 0; const two = k => by[k] + by[(k + 1) % 24]; for (let k = 1; k < 24; k++) if (two(k) > two(h) || (two(k) === two(h) && by[k] > by[h])) h = k;
  const n = st.notif || {}, cur = (n.hour == null ? 20 : n.hour) * 60 + (n.minute || 0), a = h * 60, d = ((cur - a) % 1440 + 1440) % 1440, far = d < 120 ? 0 : Math.min(d - 120, 1440 - d), k = A.length ? two(h) : 0;
  return { n: A.length, by, h, k, cur, far, need: Math.max(0, MIN - A.length), go: A.length >= MIN && k >= A.length * SHARE && far > FAR };
}
return { goodHour };
}
if (typeof module !== 'undefined') module.exports = makeHeure; else Object.assign(root.Engine, makeHeure(root.Engine));
})(this);
