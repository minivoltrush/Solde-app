/* Tests de E.aside (calc/epargne.js) : mettre de côté sans descendre sous le plancher, ce cycle et le suivant. */
module.exports = function (E, eq) {
  const d = x => E.toDay(x), t = d('2026-12-14'), S = E.blank(t);
  S.settings.workdays = false; S.anchor = t; S.banks = [{ id: 'b1', name: 'LCL', balance: 90000 }];
  S.pay = { day: 22, salary: 150000, list: [{ i: d('2026-11-22'), amount: 150000 }], status: '' };
  S.daily = { on: true, amount: 1800 };
  S.monthly = [{ id: 'lo', day: 5, amount: -60000, label: 'Loyer', on: true, from: 0 }];
  const sp = { mu: -150, sd: 900 }, o = p => Object.assign({ sp, mat: 15000, n: 12, pace: null, room: null }, p);
  const A = { prudent: E.aside(S, t, o({ prof: 'prudent' })), equi: E.aside(S, t, o({ prof: 'equi' })), ambi: E.aside(S, t, o({ prof: 'ambi' })) };
  eq('aside : montants ronds de 50 €', ['prudent', 'equi', 'ambi'].every(k => A[k].amt % 5000 === 0), true);
  eq('aside : prudent ≤ équilibré ≤ ambitieux', A.prudent.amt <= A.equi.amt && A.equi.amt <= A.ambi.amt && A.prudent.amt < A.ambi.amt, true);
  eq('aside : horizon jusqu\'à la veille de la paie suivante', E.iso(A.equi.to), '2027-01-21');
  eq('aside : pire cas sous le prévu', A.equi.pts.every(p => p.w <= p.v), true);
  ['prudent', 'equi', 'ambi'].forEach(k => eq('aside : ' + k + ', plancher tenu au pire cas', A[k].pts.every(p => p.w - A[k].amt >= A[k].floor), true));
  eq('aside : la courbe prévue reste positive', A.ambi.pts.every(p => p.v - A.ambi.amt >= 0), true);
  eq('aside : plancher par profil', [A.prudent.floor, A.equi.floor, A.ambi.floor].join(), '15000,8000,0');
  // sans incertitude ni dérive, ambitieux : tout ce qui dépasse le point bas prévu
  const Z = E.aside(S, t, o({ prof: 'ambi', sp: { mu: 0, sd: 0 } }));
  eq('aside : sans incertitude, jusqu\'au point bas', Z.raw, Z.hard);
  // une dérive favorable n'est jamais comptée
  eq('aside : dérive favorable ignorée', E.aside(S, t, o({ prof: 'ambi', sp: { mu: 500, sd: 0 } })).raw, Z.hard);
  // confiance faible : marge forfaitaire et moitié
  const L = E.aside(S, t, o({ prof: 'equi', sp: null }));
  eq('aside : peu d\'historique, confiance faible', L.conf, 'low');
  eq('aside : peu d\'historique, plus prudent', L.amt <= A.equi.amt, true);
  eq('aside : peu d\'historique, plancher tenu', L.pts.every(p => p.w - L.amt >= L.floor), true);
  // garde-fous
  eq('aside : saisie de plus de 3 jours', E.aside(S, t + 4, o({ prof: 'equi' })).why, 'stale');
  eq('aside : saisie de 3 jours', E.aside(S, t + 3, o({ prof: 'equi' })).why, undefined);
  eq('aside : moins de 3 saisies', E.aside(S, t, o({ prof: 'equi', n: 2 })).why, 'few');
  eq('aside : place du livret', E.aside(S, t, o({ prof: 'ambi', room: 7300 })).amt, 5000);
  eq('aside : livret presque plein, rien', E.aside(S, t, o({ prof: 'ambi', room: 3000 })).amt, 0);
  const Sl = E.copy(S); Sl.banks[0].balance = 12000;
  eq('aside : compte trop juste, rien', E.aside(Sl, t, o({ prof: 'ambi' })).amt, 0);
  // verdict d'un montant choisi
  const V = A.equi;
  eq('aside : verdicts', [E.asideVerdict(V, V.amt), E.asideVerdict(V, V.hard), E.asideVerdict(V, V.hard + 1)].join(), 'ok,juste,trop');
  eq('aside : profil inconnu → équilibré', E.aside(S, t, o({ prof: 'x' })).prof, 'equi');
};
