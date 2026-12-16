/* Solde · calcul du prévisionnel : sommes à recevoir (S.recv) et dépenses à débiter (S.pend). Pur : reçoit S et le jour, testé sous Node (test/previsionnel.js).
   Règle : « ce qui doit rentrer ne compte qu'une fois arrivé » ; rien ici n'entre dans le reste à vivre. Montants en centimes, jours entiers depuis 1970.
   S.recv = [{ id, name, mode: 'sure'|'about'|'range', a, lo, hi, due, dueI, bank, got: { t, a, i } | null }] ; S.pend = [{ id, name, a, i, bank, done: { i } | null }] */
(function (root) {
'use strict';
/* sommes à recevoir pas encore reçues (liste) */
const rvPend = st => (st.recv || []).filter(r => !r.got);
/* montant attendu d'une somme (centimes) : le milieu d'une fourchette, sinon le montant */
const rvMid = r => r.mode === 'range' ? Math.round((r.lo + r.hi) / 2) : r.a;
/* en retard le jour t : pas reçue, échéance connue et dépassée (booléen) */
const rvLate = (r, t) => !r.got && r.dueI != null && t > r.dueI;
/* total attendu : nombre, montant (centimes), approximatif ou non, nombre en retard le jour t */
const rvTot = (st, t) => { const P = rvPend(st); return { n: P.length, v: P.reduce((s, r) => s + rvMid(r), 0), approx: P.some(r => r.mode !== 'sure'), late: P.filter(r => rvLate(r, t)).length }; };
/* montant retenu quand une hausse inexpliquée x (centimes) est rattachée à une somme : sûr = le montant ; environ = l'écart s'il est à 25 % près ; fourchette = l'écart ramené dedans */
const rvFit = (r, x) => r.mode === 'sure' ? r.a : r.mode === 'about' ? (x > 0 && Math.abs(x - r.a) <= r.a * .25 ? x : r.a) : Math.min(r.hi, Math.max(r.lo, x));
/* une hausse x (centimes) ressemble-t-elle à cette somme ? fourchette élargie de 25 %, sinon 25 % (3 € au moins) autour du montant (booléen) */
const rvMatch = (r, x) => r.mode === 'range' ? x >= r.lo * .75 && x <= r.hi * 1.25 : Math.abs(x - r.a) <= Math.max(r.a * .25, 300);
/* dépenses à débiter pas encore prélevées (liste), et leur total (centimes) */
const pdPend = st => (st.pend || []).filter(x => !x.done);
const pdTot = st => pdPend(st).reduce((s, x) => s + x.a, 0);
const api = { rvPend, rvMid, rvLate, rvTot, rvFit, rvMatch, pdPend, pdTot };
if (typeof module !== 'undefined') module.exports = api; else root.Previsionnel = api;
})(this);
