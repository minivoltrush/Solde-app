/* Tests de src/calc/synchro.js : la synchronisation bancaire d'un livret (Enable Banking). Lecture des réponses de l'API, fusion
   avec les saisies à la main et les opérations venues de Chaque mois, doublons, suppressions et modifications respectées, solde de la banque.
   Données fictives. */
module.exports = function (E, eq) {
  const d = x => E.toDay(x), t = d('2026-12-20'), S = E.blank(t);
  S.savings = [{ id: 'la', type: 'livretA', name: 'Livret A', start: { i: d('2026-01-01'), v: 500000 }, rates: [],
    ops: [{ id: 'o1', i: d('2026-11-03'), amount: 20000, label: 'Versement' }, { id: 'o2', i: d('2026-12-10'), amount: 15000, label: '' }] }];
  S.monthly = [{ id: 'pl', day: 12, amount: -10000, label: 'Livret A', on: true, from: 0, dest: 'la' }];
  const tx = (ref, date, ind, amt, extra) => Object.assign({ entry_reference: ref, booking_date: date, credit_debit_indicator: ind, transaction_amount: { amount: amt, currency: 'EUR' }, status: 'BOOK' }, extra);
  const J = { transactions: [
    tx('r1', '2026-11-04', 'CRDT', '200.00', { remittance_information: ['VIR  DEPUIS', 'COMPTE'] }),
    tx('r5', '2026-11-12', 'CRDT', '100.00'),
    tx('r2', '2026-12-13', 'CRDT', '100.00'),
    tx('r3', '2026-12-15', 'DBIT', '50.00', { remittance_information: ['RETRAIT'] }),
    tx('r4', '2026-12-16', 'CRDT', '30.00', { status: 'PDNG' }),
    tx(null, '2026-12-18', 'CRDT', '10.00', { remittance_information: ['VIR'] }),
    tx(null, '2026-12-18', 'CRDT', '10.00', { remittance_information: ['VIR'] }),
    tx('r0', '2025-12-20', 'CRDT', '99.00'),
    tx('rx', '2026-12-17', 'CRDT', '5.00', { transaction_amount: { amount: '5.00', currency: 'USD' } })] };
  const R = E.ebTx(J);
  eq('synchro : opérations lues (en attente et autre devise écartées)', R.txs.length + ':' + R.pend, '7:1');
  eq('synchro : montant signé, libellé nettoyé', R.txs[0].amount + ' ' + R.txs[0].label + ' / ' + R.txs[3].amount + ' ' + R.txs[3].label, '20000 VIR DEPUIS COMPTE / -5000 RETRAIT');
  eq('synchro : deux opérations identiques sans référence, deux empreintes', R.txs[4].ext !== R.txs[5].ext && /^h/.test(R.txs[4].ext), true);
  eq('synchro : empreintes stables d\'une lecture à l\'autre', E.ebTx(J).txs.map(x => x.ext).join(), R.txs.map(x => x.ext).join());
  /* solde : le comptable d'abord, au plus aujourd'hui, signe de l'indicateur */
  const B = E.ebBalance({ balances: [{ balance_type: 'ITAV', balance_amount: { amount: '1.00', currency: 'EUR' }, reference_date: '2026-12-20' }, { balance_type: 'CLBD', balance_amount: { amount: '6500.00', currency: 'EUR' }, reference_date: '2026-12-19' }] }, t);
  eq('synchro : solde comptable préféré', B.v + ' ' + E.iso(B.i) + ' ' + B.ty, '650000 2026-12-19 CLBD');
  eq('synchro : solde daté plus tard ramené à aujourd\'hui, débiteur négatif', JSON.stringify(E.ebBalance({ balances: [{ balance_type: 'XYZ', balance_amount: { amount: '12', currency: 'EUR' }, credit_debit_indicator: 'DBIT', reference_date: '2027-01-05' }] }, t)), JSON.stringify({ v: -1200, i: t, ty: 'XYZ' }));
  eq('synchro : sans solde', E.ebBalance({ balances: [] }, t), null);
  /* comptes d'une session */
  const AC = E.ebAccounts({ accounts: [{ uid: 'u-1', name: 'LIVRET A', cash_account_type: 'SVGS', account_id: { iban: 'FR76 0000 0000 0000 0000 0001 234' } }, { uid: 'u-2', name: 'Compte courant', cash_account_type: 'CACC' }, { uid: 'u-3', product: 'Livret Développement Durable' }, 'u-4'] });
  eq('synchro : comptes, épargne repérée', AC.map(a => a.uid + ':' + a.savings).join(), 'u-1:true,u-2:false,u-3:true,u-4:false');
  eq('synchro : fin de l\'IBAN seulement', AC[0].iban, '…1234');
  eq('synchro : type deviné', ['LIVRET A', 'LDDS', 'Livret d\'épargne populaire', 'Livret Jeune', 'PEL 2019', 'Compte sur livret'].map(E.syncGuessType).join(), 'livretA,ldds,lep,jeune,pel,livret');

  /* fusion : saisie confirmée, opération de Chaque mois confirmée, retrait et virements ajoutés, avant le départ ignoré */
  const data = { txs: R.txs, pend: R.pend, bal: B }, M = E.syncMerge(S, S.savings[0], data, t), a = M.acc;
  eq('synchro : compte rendu', [M.rep.add, M.rep.match, M.rep.old, M.rep.pend, M.rep.same].join(), '3,3,1,1,0');
  eq('synchro : la saisie à la main prend la référence', a.ops.find(o => o.id === 'o1').ext, 'r1');
  const L0 = E.savingOps(S, S.savings[0], t).filter(o => o.auto);
  eq('synchro : opérations de Chaque mois confirmées', Object.keys(a.sync.m).sort().map(k => k + '>' + E.iso(L0.find(o => o.id === a.sync.m[k]).i)).join(), 'r2>2026-12-12,r5>2026-11-12');
  eq('synchro : importées marquées', a.ops.filter(o => o.src === 'eb' && o.bal == null).map(o => E.iso(o.i) + ' ' + o.amount).join(), '2026-12-15 -5000,2026-12-18 1000,2026-12-18 1000');
  eq('synchro : saisie absente de la banque gardée', !!a.ops.find(o => o.id === 'o2' && !o.ext), true);
  eq('synchro : le livret d\'origine n\'est pas modifié', S.savings[0].ops.length + ':' + !!S.savings[0].sync, '2:false');
  /* solde : calcul 6 520 €, banque 6 500 € : écart, relevé de la banque */
  const L = E.savingOps(S, a, t);
  eq('synchro : écart avec la banque', M.rep.gap, -2000);
  eq('synchro : relevé de la banque ajouté', a.ops.filter(o => o.src === 'eb' && o.bal != null).map(o => E.iso(o.i) + ' ' + o.bal).join(), '2026-12-19 650000');
  eq('synchro : le livret suit la banque', E.savingAt(a, d('2026-12-19'), L), 650000);
  /* deuxième synchro, mêmes réponses : rien de neuf, un seul relevé par jour */
  const M2 = E.syncMerge(S, a, data, t);
  eq('synchro : relue, rien de neuf', [M2.rep.add, M2.rep.match, M2.rep.same].join(), '0,0,6');
  eq('synchro : un seul relevé de la banque par jour', M2.acc.ops.filter(o => o.src === 'eb' && o.bal != null).length + ':' + M2.acc.ops.length, '1:6');
  /* la banque d'accord avec le calcul : pas de relevé */
  const M3 = E.syncMerge(S, S.savings[0], Object.assign({}, data, { bal: { v: 652000, i: d('2026-12-19') } }), t);
  eq('synchro : sans écart, aucun relevé', M3.rep.gap + ':' + M3.acc.ops.filter(o => o.bal != null).length, '0:0');
  /* suppression d'une opération importée : jamais recréée ; modification : jamais réécrite */
  const del = E.syncEdited(a, a.ops.find(o => o.ext === 'r3').id, null);
  eq('synchro : supprimée, notée', del.sync.del.join(), 'r3');
  eq('synchro : supprimée, pas réimportée', E.syncMerge(S, del, data, t).acc.ops.some(o => o.ext === 'r3'), false);
  const id3 = a.ops.find(o => o.ext === 'r3').id, ed = E.syncEdited(a, id3, { id: id3, i: d('2026-12-15'), amount: -4000, label: 'Retrait corrigé' });
  const e3 = ed.ops.find(o => o.id === id3);
  eq('synchro : modifiée, origine gardée', [e3.src, e3.ext, e3.ed, e3.amount].join(), 'eb,r3,1,-4000');
  eq('synchro : modifiée, pas réécrite', E.syncMerge(S, ed, data, t).acc.ops.find(o => o.id === id3).amount, -4000);
  const edm = E.syncEdited(a, 'o1', { id: 'o1', i: d('2026-11-03'), amount: 20000, label: 'Mon versement' }).ops.find(o => o.id === 'o1');
  eq('synchro : saisie confirmée modifiée, reste une saisie', [edm.src || '', edm.ext, edm.ed || 0].join(), ',r1,0');
  /* un relevé saisi à la main fait foi : rien d'importé avant lui */
  const S4 = E.copy(S); S4.savings[0].ops.push({ id: 'rv', i: d('2026-12-01'), bal: 640000, label: '' });
  eq('synchro : dernier relevé saisi', E.iso(E.syncCut(S4.savings[0])), '2026-12-01');
  const M4 = E.syncMerge(S4, S4.savings[0], data, t);
  eq('synchro : avant le relevé saisi, rien', [M4.rep.add, M4.rep.match, M4.rep.old].join(), '3,1,3');
  /* livret créé depuis la banque : solde de départ tel que les opérations mènent au solde, aucun écart */
  const st0 = E.syncStart(data, d('2026-09-21'));
  eq('synchro : solde de départ', E.iso(st0.i) + ' ' + st0.v, '2026-11-03 613000');
  const S5 = E.blank(t), nw = { id: 'n1', type: 'livretA', name: 'Livret A', start: st0, ops: [], rates: [], sync: { p: 'eb', uid: 'u-1' } }; S5.savings = [nw];
  const M5 = E.syncMerge(S5, nw, data, t);
  eq('synchro : livret neuf, tout importé, aucun écart', [M5.rep.add, M5.rep.match, M5.rep.gap].join(), '6,0,0');
  eq('synchro : sans solde, pas de départ', E.syncStart({ txs: R.txs, bal: null }, t), null);
  /* état affiché */
  const now = Date.UTC(2026, 11, 20, 12), sa = x => E.syncState({ sync: Object.assign({ uid: 'u' }, x) }, now, t);
  eq('synchro : états', [sa({}), sa({ at: now - 36e5 }), sa({ at: now - 3 * 864e5 }), sa({ at: now - 36e5, err: { at: now } }), sa({ at: now, until: t - 1 }), E.syncState({}, now, t)].join(), 'new,ok,old,err,exp,');
};
