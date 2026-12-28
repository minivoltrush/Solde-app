/* Tests de src/calc/programme.js : l'épargne programmée. Versements vers un livret et vers la Bourse, leurs échéances, la validation
   d'un toucher (fait, demain, pas ce mois), la notification du jour, le bilan d'un cycle et le montant conseillé. */
module.exports = function (E, eq) {
  const d = x => E.toDay(x), t = d('2026-12-14'), S = E.blank(t);
  S.settings.workdays = false; S.anchor = d('2026-12-10'); S.banks = [{ id: 'b1', name: 'LCL', balance: 150000 }];
  S.pay = { day: 22, salary: 200000, list: [{ i: d('2026-09-22'), amount: 200000 }, { i: d('2026-10-22'), amount: 200000 }, { i: d('2026-11-22'), amount: 200000 }], status: '' };
  S.daily = { on: true, amount: 1500 };
  S.savings = [{ id: 'la', type: 'livretA', name: 'Livret A', start: { i: d('2026-01-01'), v: 100000 }, ops: [] }];
  S.invest.accounts = [{ id: 'pea', env: 'PEA', bank: 'Courtier' }];
  S.monthly = [
    { id: 'lo', day: 5, amount: -60000, label: 'Loyer', on: true, from: 0 },
    { id: 'pl', day: 12, amount: -10000, label: 'Livret A', on: true, from: 0, dest: 'la' },
    { id: 'pb', day: 15, amount: -5000, label: 'PEA', on: true, from: 0, dest: 'i:pea', sym: 'CW8.PA' },
    { id: 'px', day: 20, amount: -3000, label: 'Ancien', on: true, from: 0, dest: 'la' }];
  E.ruleStop(S.monthly[3], d('2026-11-20'));
  S.log = [{ i: d('2026-09-21'), after: 40000, banks: [] }, { i: d('2026-10-21'), after: 50000, banks: [] }, { i: d('2026-11-21'), after: 80000, banks: [] }, { i: d('2026-12-10'), after: 150000, banks: [] }];
  const P = E.progPlans(S, t);
  eq('prog : versements en cours, par jour du mois', P.map(p => p.id + ':' + p.kind + ':' + p.a).join(), 'pl:sav:10000,pb:inv:5000');
  eq('prog : prochaine échéance à partir d\'aujourd\'hui', P.map(p => E.iso(p.next)).join(), '2027-01-12,2026-12-15');
  const O = E.progOcc(S, t, S.anchor, t + 31);
  eq('prog : états des échéances', O.map(o => o.rule + '@' + E.iso(o.i).slice(5) + ':' + o.state).join(), 'pl@12-12:due,pb@12-15:next,pl@01-12:next');
  eq('prog : à valider', E.progDue(S, t).map(o => o.rule).join(), 'pl');
  const rav = E.summary(S, t).rav, liv = id => E.savingAt(S.savings[0], d('2026-12-20'), E.savingOps(S, S.savings[0], d('2026-12-20')));
  /* fait : validé, rien d'autre ne bouge */
  const S1 = E.copy(S), id = 'pl@' + E.mkey(d('2026-12-12'));
  eq('prog : fait', [E.progMark(S1, t, id, 'ok'), E.progDue(S1, t).length, S1.over[id].ok === t, E.summary(S1, t).rav === rav].join(), 'true,0,true,true');
  /* « C'est fait », puis une mise à jour le même jour : compté une seule fois (dans l'app comme depuis la notification) */
  { const D = E.copy(S); D.anchor = d('2026-12-10'); const td = d('2026-12-12'); E.progMark(D, td, id, 'ok', 5);
    const s0 = E.summary(D, td); eq('prog : solde estimé après validation', s0.now - s0.nowOk, 10000);
    const R = E.fromReply(D, { i: td, at: 9, bal: { b1: 138000 } }); eq('prog : validé, puis soldes saisis : pas retiré deux fois', [R.over[id].i, E.ops(R, td, td + 5).filter(o => o.id === id).length].join(), ',0');
    const U = E.update(D, td, { b1: 148000 }, [id], [], null, 0); eq('prog : décoché à la main : reporté, plus validé', [E.iso(U.over[id].i), U.over[id].ok, U.over[id].okT].join(), '2026-12-13,,'); }
  /* espèces d'un compte de Bourse */
  { const B = E.copy(S), tb = d('2026-12-16'), ib = 'pb@' + E.mkey(d('2026-12-15')), acc = B.invest.accounts[0], o = (x, a, at) => ({ i: d(x), a, at });
    eq('espèces : avant validation, rien', E.invCash(B, tb, acc, []), null); eq('patrimoine : avant validation', E.sentOut(B, tb), 10000);
    E.progMark(B, tb, ib, 'ok', 100);
    eq('espèces : virement validé', E.invCash(B, tb, acc, []), 5000); eq('patrimoine : parti des comptes', E.sentOut(B, tb), 15000);
    eq('espèces : achat', E.invCash(B, tb, acc, [o('2026-12-15', -3200)]), 1800); eq('espèces : vente', E.invCash(B, tb, acc, [o('2026-12-15', -3200), o('2026-12-16', 1000)]), 2800);
    eq('espèces : anciens achats sans effet', E.invCash(B, tb, acc, [o('2026-06-01', -90000)]), 5000); eq('espèces : jamais négatives', E.invCash(B, tb, acc, [o('2026-12-16', -90000)]), 0);
    const A = x => Object.assign({}, acc, x);
    eq('espèces : saisies avant, le même jour', E.invCash(B, tb, A({ cash: 2000, cashI: d('2026-12-16'), cashT: 50 }), []), 7000); eq('espèces : saisies après', E.invCash(B, tb, A({ cash: 2000, cashI: d('2026-12-16'), cashT: 200 }), []), 2000);
    eq('espèces : ordre du jour enregistré après la saisie', E.invCash(B, tb, A({ cash: 2000, cashI: d('2026-12-16'), cashT: 200 }), [o('2026-12-16', -500, 300)]), 1500);
    { const V = E.copy(B); V.monthly.find(r => r.id === 'pb').from = d('2026-12-01'); eq('espèces : versements déclarés', E.invCash(V, tb, A({ dep: 100000 }), [o('2026-06-01', -90000)]), 15000); }
    const M = E.copy(B); M.anchor = tb; eq('patrimoine : après la mise à jour', E.sentOut(M, tb), 0); eq('espèces : après la mise à jour', E.invCash(M, tb, acc, []), 5000);
    E.progMark(B, tb, ib, 'undo'); eq('espèces : validation annulée', E.invCash(B, tb, acc, []), null); }
  /* demain : décalé, garde son jour prévu ; compté une fois */
  const S2 = E.copy(S); E.progMark(S2, t, id, 'later'); const o2 = E.progOcc(S2, t, S2.anchor, t + 5).find(o => o.id === id);
  eq('prog : demain', [E.iso(o2.i), E.iso(o2.late), o2.state, E.progDue(S2, t).length, E.summary(S2, t).rav === rav].join(), '2026-12-15,2026-12-12,next,0,true');
  /* pas ce mois : ni reste à vivre, ni livret ; et retour */
  const S3 = E.copy(S); E.progMark(S3, t, id, 'skip');
  eq('prog : pas ce mois', [E.progOcc(S3, t, S3.anchor, t).find(o => o.id === id).state, E.summary(S3, t).rav - rav, liv() - E.savingAt(S3.savings[0], d('2026-12-20'), E.savingOps(S3, S3.savings[0], d('2026-12-20')))].join(), 'skip,10000,10000');
  E.progMark(S3, t, id, 'undo'); eq('prog : annuler « pas ce mois »', E.progDue(S3, t).map(o => o.id).join(), id);
  /* sauter une échéance à venir ; pas de « fait » en avance */
  const S4 = E.copy(S), idb = 'pb@' + E.mkey(d('2026-12-15'));
  eq('prog : à venir, sauter oui, valider non', [E.progMark(S4, t, idb, 'skip'), E.progMark(S4, t, idb, 'ok')].join(), 'true,false');
  /* une échéance d'avant la dernière saisie : déjà comptée par la mise à jour, plus rien à valider */
  const S5 = E.copy(S); S5.anchor = d('2026-12-13');
  eq('prog : comptée par la mise à jour', [E.progDue(S5, t).length, E.progMark(S5, t, id, 'later')].join(), '0,false');
  /* la notification du jour */
  const S6 = E.copy(S); S6.notif.hour = 8; const N = E.plan(S6, t, c => (c / 100).toFixed(2) + ' €', i => E.iso(i));
  eq('prog : notification le jour du versement', N.find(n => n.d === '2026-12-15').b, 'À faire : PEA, 50.00 €');
  S6.notif.kinds = { prog: false }; eq('prog : notification coupée', /irement/.test(JSON.stringify(E.plan(S6, t, c => String(c), i => E.iso(i)).find(n => n.d === '2026-12-15').r)), false);
  /* le bilan d'un cycle : les versements programmés sont gardés, pas dépensés */
  const B = E.cycleBook(S, d('2026-10-22'), d('2026-11-21'));
  eq('prog : bilan, versements comptés comme virés', [B.moved, B.kept].join(), [15000 + 3000, 80000 - 50000 + 18000].join());
  /* le montant conseillé : la moitié du libre, au plus la médiane gardée */
  const G = E.progSuggest(S, t), free = (E.flux(S, t, 'type').use.find(g => g.k === 'free') || {}).a;
  eq('prog : conseil, deux cycles connus', [G.n, G.kept, G.free === free].join(), [2, 10000 + 18000, true].join());
  eq('prog : conseil arrondi, au plus la moitié du libre et le gardé', G.amt === Math.floor(Math.min(free / 2, 28000) / 1000) * 1000, true);
  eq('prog : conseil en modifiant un versement, compté comme libre', E.progSuggest(S, t, { except: 'pl' }).free, free + 10000);
  const S7 = E.copy(S); S7.pay.list = S7.pay.list.slice(-1); const G7 = E.progSuggest(S7, t);
  eq('prog : conseil sans historique, la moitié du libre', [G7.kept, G7.amt].join(), [null, Math.floor(free / 2 / 1000) * 1000].join());

  /* « après la paie » (ap) : le lendemain de chaque paie, à sa vraie date. Agent de l'État : paie le 22 déc., le 27 janv., le 24 févr. ;
     un jour fixe (le 23) mettait deux versements dans le cycle du 22 déc. au 26 janv., un seul par cycle ici */
  const A = E.copy(S); A.pay = { day: 27, salary: 152000, list: [{ i: d('2026-11-26'), amount: 152000 }], status: 'etat' }; A.settings.workdays = true;
  A.monthly = [{ id: 'ap', day: 23, ap: 1, amount: -11000, label: 'PEA', on: true, from: t, dest: 'i:pea' }];
  eq('prog ap : le lendemain de chaque paie', E.ops(A, t, d('2027-04-30')).filter(o => o.rule === 'ap').map(o => E.iso(o.i).slice(5)).join(' '), '12-23 01-28 02-25 03-30 04-29'); // 29 mars 2027 : lundi de Pâques
  const cyc = (X, a, b) => E.ops(X, a - 1, b).filter(o => o.dest).length;
  eq('prog ap : un versement par cycle', [cyc(A, d('2026-12-22'), d('2027-01-26')), cyc(A, d('2027-01-27'), d('2027-02-23'))].join(), '1,1');
  const F = E.copy(A); delete F.monthly[0].ap; eq('prog jour fixe le 23 : deux dans le cycle de décembre', cyc(F, d('2026-12-22'), d('2027-01-26')), 2);
  eq('prog ap : prochaine échéance', E.iso(E.progPlans(A, t)[0].next), '2026-12-23');
  eq('prog ap : forme suivante, paie confirmée en avance', E.iso(E.shapeNext({ day: 1, every: 1, mk: 0, ap: 1 }, d('2027-01-01'), 1, Object.assign(E.copy(A), { pay: Object.assign({}, A.pay, { list: A.pay.list.concat({ i: d('2027-01-20'), amount: 1 }) }) }))[0]), '2027-01-21');
  /* passer d'un jour fixe à « après la paie » : la nouvelle forme à sa prochaine date, les échéances passées gardées */
  const R = E.copy(F).monthly[0]; E.ruleShape(R, d('2026-12-23'), { day: 23, every: 1, mk: 0, ap: 1 }); eq('prog ap : ruleShape pose la forme', [R.ap, R.per[R.per.length - 1].ap].join(), '1,1');
  E.ruleShape(R, d('2027-02-15'), { day: 15, every: 1, mk: 0 }); eq('prog ap : retour à un jour fixe', [R.ap === undefined, !R.per[R.per.length - 1].ap].join(), 'true,true');
};
