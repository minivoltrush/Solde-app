/* Solde : changer de situation (déménager, un autre salaire, une voiture en plus). Le mois type d'aujourd'hui et le même mois une fois
   quelques montants changés. Pur, testé sous Node (test/situation.js).
   st.sit : { ch: { <ligne>: montant par mois, 0 : la ligne disparaît (le quotidien, 'vie' : montant par jour) },
     add: [{ id, l, a (par mois ; positif : une rentrée) }], cost (dépense de départ, payée une fois) }.
   Une ligne effacée depuis dans l'app est ignorée ; une ligne non changée suit l'app (le loyer augmente : les deux côtés bougent).
   Règle : rien n'est écrit dans les opérations, aucun montant n'est estimé. Dépend de E.fluxType (flux.js). Centimes. */
(function (root) {
'use strict';
function makeSituation(E) {
const FAM = ['fixe', 'abo', 'vie', 'sav', 'inv'], PER = 365 / 12;
function side(L, k) {
  const fam = {}; let tin = 0, out = 0; FAM.forEach(f => { fam[f] = 0; });
  L.forEach(x => { if (x.in) tin += x[k]; else { out += x[k]; fam[x.f] += x[k]; } });
  return { in: tin, out, fam, free: tin - out };
}
/* { lines: [{ id, l, f (famille), in, a (aujourd'hui, par mois), b (après), dayA, dayB (quotidien), ch (changée), add }], now, next (in, out, fam, free),
     d (libre en plus ou en moins par mois), n (changements), cost, months (mois pour payer la dépense de départ avec le libre d'après ; null : jamais) } */
function situation(st, t, sit) {
  sit = sit || {}; const ch = sit.ch || {}, F = E.fluxType(st, t, {}), L = [], fam = g => g.f || g.k;
  const line = (g, x, inn) => { const v = ch[x.id], vie = x.id === 'vie', b = v == null || !(v >= 0) ? x.a : vie ? Math.round(v * PER) : v, o = { id: x.id, l: x.label, f: fam(g), in: inn, a: x.a, b, ch: b !== x.a }; if (vie) { o.dayA = F.daily; o.dayB = v == null ? F.daily : v; } L.push(o); };
  F.src.forEach(g => { if (g.k !== 'short') g.items.forEach(x => line(g, x, true)); }); F.use.forEach(g => { if (g.k !== 'free') g.items.forEach(x => line(g, x, false)); });
  (sit.add || []).forEach(x => { if (x.a) L.push({ id: x.id, l: x.l, f: x.a > 0 ? 'reg' : 'fixe', in: x.a > 0, a: 0, b: Math.abs(x.a), ch: true, add: true }); });
  const now = side(L, 'a'), next = side(L, 'b'), cost = sit.cost > 0 ? sit.cost : 0;
  return { lines: L, now, next, d: next.free - now.free, n: L.filter(x => x.ch).length, cost, months: cost ? next.free > 0 ? Math.ceil(cost / next.free) : null : 0 };
}
return { situation, SIT_FAM: FAM };
}
if (typeof module !== 'undefined') module.exports = makeSituation; else Object.assign(root.Engine, makeSituation(root.Engine));
})(this);
