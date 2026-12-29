/* Solde : une opération d'À venir réglée d'un geste (solde/glisser.js) : « c'est passé », ou plus tard. Pur, testé sous Node (test/echeance.js).
   Passée : elle compte aujourd'hui (over[id] = { i, ok : le jour, okT, was : sa date d'avant }), comme un versement validé (calc/programme.js) ; la
     prochaine mise à jour la coche d'elle-même. Soldes déjà saisis aujourd'hui et l'argent y manque (70 % au moins, la règle d'E.tripSeen) : elle
     était dedans, elle rejoint cette saisie et ne compte plus à venir.
   Plus tard : sa nouvelle date, pour cette fois seulement. Une paie déplacée l'est dans le calendrier (pay.list) : le cycle finit la veille de l'arrivée.
   Règle : ni voyage, ni achat ou débit de la carte, ni virement entre comptes. Une paie n'est jamais « passée » d'un geste : la mise à jour s'en charge.
   Dépend de E (engine.js : ops, paydays, copy, isOk). Chaque fonction rend un nouvel état, ou null si l'opération n'est pas de celles-là. */
(function (root) {
'use strict';
function makeEcheance(E) {
const KEEP = ['mensuel', 'exceptionnel', 'paie'];
/* l'opération telle qu'À venir la montre */
const opFind = (st, t, id) => { const e = E.ops(st, st.anchor, t + 430, false, t).find(x => x.id === id); return e && KEEP.includes(e.kind) && !e.trip ? e : null; };
const tidy = (n, id) => { if (n.over[id] && !Object.keys(n.over[id]).length) delete n.over[id]; return n; };
/* gap : l'écart de la dernière saisie (négatif : sorti plus que prévu), null s'il n'est pas connu. Rend { n, how : 'seen' (déjà dans le solde) | 'now' } */
function opPass(st, t, id, at, gap) {
  const e = opFind(st, t, id); if (!e || e.kind === 'paie') return null;
  const n = E.copy(st), o = Object.assign({}, (n.over = n.over || {})[id]), l = (n.log || [])[n.log ? n.log.length - 1 : 0];
  if (st.anchor === t && l && l.i === t && Array.isArray(l.pass) && gap != null && Math.sign(e.amount) * gap >= Math.abs(e.amount) * .7) {
    const lab = e.label + ' ' + (e.amount / 100).toFixed(2); ['ok', 'okT', 'late', 'was'].forEach(k => delete o[k]); n.over[id] = Object.assign(o, { cancel: true, done: true }, e.i > t ? { i: t } : null);
    l.pass = l.pass.concat({ l: e.label, a: e.amount, k: e.kind, o: id, p: e.due != null ? e.due : e.i }); l.late = (l.late || []).filter(x => x !== lab); if (l.adj != null) l.adj += e.amount;
    if ((e.late != null ? e.late : e.i) <= t) l.done = (l.done || []).concat(e.label); else l.early = (l.early || []).concat(lab);
    return { n, how: 'seen' };
  }
  if (e.i > t) { if (o.was == null) o.was = e.i; o.i = Math.max(t, st.anchor + 1); }
  n.over[id] = Object.assign(o, { ok: t }, at ? { okT: at } : {}); return { n, how: 'now' };
}
/* finalement pas passée : elle reprend sa date */
function opUnpass(st, t, id) {
  if (!E.isOk(st, id)) return null; const e = opFind(st, t, id); if (!e) return null; const n = E.copy(st), o = n.over[id]; delete o.ok; delete o.okT;
  if (o.was != null) { if (o.was === (e.kind === 'exceptionnel' ? n.extras.find(x => x.id === id).i : e.origin) && o.late == null) delete o.i; else o.i = o.was; delete o.was; }
  return tidy(n, id);
}
/* une paie à une autre date (et, si a est donné, un autre montant) : confirmée ce jour-là, avec celles attendues avant elle, qui sinon disparaîtraient du calendrier */
function payMove(st, from, i, a) {
  const P = E.paydays(st, from), p = P.find(x => x.i === from); if (!p || !(i > st.anchor)) return null; const n = E.copy(st), L = n.pay.list.filter(x => x.i !== from);
  P.forEach(x => { if (x.i > st.anchor && x.i < from && x.i < i - 12 && !L.some(y => y.i === x.i)) L.push({ i: x.i, amount: x.amount }); });
  n.pay.list = L.filter(x => x.i <= st.anchor || Math.abs(x.i - i) > 12).concat({ i, amount: a != null ? a : p.amount }).sort((x, y) => x.i - y.i); if (n.over) delete n.over['pay@' + from]; return n;
}
function opLater(st, t, id, i) {
  const e = opFind(st, t, id); if (!e || !(i > st.anchor)) return null;
  if (e.kind === 'paie') return payMove(st, Number(id.slice(4)), i, e.amount);
  const n = E.copy(st), o = Object.assign({}, (n.over = n.over || {})[id]); ['ok', 'okT', 'late', 'was', 'i', 'on'].forEach(k => delete o[k]);
  if (e.kind === 'exceptionnel') n.extras.find(x => x.id === id).i = i; else o.i = i;
  n.over[id] = o; return tidy(n, id);
}
return { opFind, opPass, opUnpass, opLater, payMove };
}
if (typeof module !== 'undefined') module.exports = makeEcheance; else Object.assign(root.Engine, makeEcheance(root.Engine));
})(this);
