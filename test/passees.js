/* Tests de src/calc/passees.js : le jour réel d'une opération passée, dans l'historique, l'épargne, le budget et les cycles. Données inventées. */
module.exports = function (E, eq) {
  const TZ = process.env.TZ; process.env.TZ = 'Europe/Paris';
  const makeHistory = require('../src/calc/history.js'), { d, ts, maj, move, base } = require('./export.js').outils(E), day = i => i == null ? '–' : E.iso(i).slice(5), sum = L => L.reduce((a, b) => a + b, 0);
  let S = null, t = 0, now = 0; const H = makeHistory(E, () => S, () => t, { now: () => now }), at = (st, i, h) => { S = st; t = i; now = ts(i, h, E); H.clear(); return st; };
  const see = (st, i, l) => { at(st, i, 23); return H.hPassed(d('2026-12-01')).filter(o => o.l === l).map(o => 'prévue ' + day(o.p) + ', réelle ' + day(o.i) + ', comptée ' + (o.c ? day(o.c.l.i) : '–')).join(' | '); };
  /* noter une opération après la mise à jour du même jour, comme la feuille « Nouvelle opération » (solde/operations.js) */
  const note = (st, id, a, label, x) => { const n = E.copy(st); n.extras.push(Object.assign({ id, i: n.anchor, amount: a, label, dest: '' }, x)); n.over[id] = { i: n.anchor + 1, late: n.anchor, on: n.anchor }; return n; };
  const one = (id, i, a, label, x) => { const s = base(); s.extras = [Object.assign({ id, i: d(i), amount: a, label, dest: '' }, x)]; return s; }, u23 = d('2026-12-23'), u29 = d('2026-12-29'), u31 = d('2026-12-31');

  /* les quatre lignes signalées : la date était la prévue, parfois dans le futur */
  { let s = note(maj(base(), u29, 13, 0), 'co', -3210, 'Courses'); s = maj(s, u29, 18, 0, ['co']); eq('jour réel : notée après la mise à jour du jour', see(s, u29, 'Courses'), 'prévue 12-29, réelle 12-29, comptée 12-29'); }
  { const s = maj(one('rb', '2026-12-31', 420, 'Remboursement'), u29, 13, 0, ['rb']); eq('jour réel : prévue plus tard, déjà arrivée', see(s, u29, 'Remboursement'), 'prévue 12-31, réelle 12-29, comptée 12-29'); }
  { const b = base(); b.monthly[0].day = 30; const s = maj(b, u29, 13, 0, ['fo@' + E.mkey(u29)]); eq('jour réel : échéance de chaque mois débitée en avance', see(s, u29, 'Forfait'), 'prévue 12-30, réelle 12-29, comptée 12-29'); }
  { const s = maj(maj(one('ti', '2026-12-24', -5000, 'Billets'), u23, 20, 0, ['ti']), d('2026-12-26'), 20, 0); eq('jour réel : comptée la veille', see(s, u29, 'Billets'), 'prévue 12-24, réelle 12-23, comptée 12-23'); }
  /* sinon rien ne change : le jour prévu, ou le lendemain du jour où elle n'était pas encore passée */
  { eq('jour réel : le jour prévu, comptée plus tard', see(maj(one('a', '2026-12-26', -900, 'Pain'), u29, 9, 0), u29, 'Pain'), 'prévue 12-26, réelle 12-26, comptée 12-29');
    let s = maj(maj(one('a', '2026-12-26', -900, 'Pain'), d('2026-12-27'), 9, 0, [], ['a']), u31, 9, 0); eq('jour réel : dite « pas encore passée » le 27', see(s, u31, 'Pain'), 'prévue 12-26, réelle 12-28, comptée 12-31');
    s = maj(note(maj(base(), u23, 9, 0), 'p', -900, 'Pain'), d('2026-12-26'), 9, 0); eq('jour réel : notée le 23 après la mise à jour, vue le 26', see(s, u29, 'Pain'), 'prévue 12-23, réelle 12-23, comptée 12-26');
    s = maj(maj(note(maj(base(), u23, 9, 0), 'p', -900, 'Pain'), d('2026-12-26'), 9, 0, [], ['p']), u29, 9, 0); eq('jour réel : achetée le 23, débitée des jours après', see(s, u29, 'Pain'), 'prévue 12-23, réelle 12-23, comptée 12-29');
    s = maj(base(), u23, 9, 0); s.extras = [{ id: 'v', i: d('2026-12-27'), amount: -900, label: 'Pain', dest: '' }]; s = maj(E.opPass(s, u23, 'v', 1, 0).n, d('2026-12-26'), 9, 0); eq('jour réel : « c\'est passé » d\'un geste, le 23', see(s, u29, 'Pain'), 'prévue 12-27, réelle 12-23, comptée 12-26');
    s = maj(base(), u23, 9, 0); s.extras = [{ id: 'v', i: d('2026-12-25'), amount: -900, label: 'Pain', dest: '' }]; s = E.opPass(s, u23, 'v', 1, -900).n; eq('jour réel : déjà dans le solde du jour', see(s, u23, 'Pain'), 'prévue 12-25, réelle 12-23, comptée 12-23'); }
  { const s = base(); s.pay.list.pop(); const j = E.paydays(s, d('2027-02-01')).map(p => p.i).find(i => i > d('2027-01-01')); let n = maj(s, d('2027-01-19'), 9, 0); n = maj(n, d('2027-01-20'), 9, 0, ['pay@' + j]); at(n, d('2027-01-20'), 23); const p = H.hPassed(d('2027-01-20')).find(o => o.k === 'paie'); eq('jour réel : une paie arrivée en avance', [day(p.p), day(p.i), p.id].join(), '01-22,01-20,'); }
  /* une somme attendue garde son échéance ; un virement est à son jour */
  { let s = maj(base(), u23, 9, 0); s.recv = [{ id: 'r', name: 'Ami', mode: 'sure', a: 2000, due: 'by', dueI: u31, got: { t: ts(d('2026-12-26'), 9, E), a: 2000, i: d('2026-12-26') } }]; s = maj(move(s, d('2026-12-27'), 10, 's:lv', 1000), u29, 9, 0); eq('jour réel : somme reçue, virement', see(s, u29, 'Ami (reçu)') + ' / ' + see(s, u29, 'Mis de côté'), 'prévue 12-31, réelle 12-26, comptée 12-29 / prévue 12-27, réelle 12-27, comptée 12-29'); }

  /* le changer : jamais après la mise à jour qui l'a comptée ; remis au jour d'office, il ne reste rien */
  { const s = maj(maj(one('a', '2026-12-26', -900, 'Pain'), d('2026-12-24'), 9, 0), u29, 9, 0), k = E.realSet(s, 'a', d('2026-12-27'), u29); eq('le changer : un autre jour', see(k, u29, 'Pain'), 'prévue 12-26, réelle 12-27, comptée 12-29');
    eq('le changer : avant la mise à jour d\'avant', see(E.realSet(k, 'a', d('2026-12-22'), u29), u29, 'Pain'), 'prévue 12-26, réelle 12-22, comptée 12-29'); eq('le changer : revenu d\'office', JSON.stringify(E.realSet(k, 'a', d('2026-12-26'), u29).over), JSON.stringify(s.over));
    eq('le changer : pas après la mise à jour, ni inconnue', [E.realSet(s, 'a', d('2026-12-30'), u29), E.realSet(s, 'zz', u23, u29), E.realSet(s, 'a', NaN, u29)].join(), ',,'); eq('le changer : ni la paie', E.realSet(s, 'pay@' + d('2026-12-22'), d('2026-12-21'), u29), null); eq('le changer : le solde et le reste à vivre ne bougent pas', [E.summary(k, u29).rav, H.hChain().length].join(), [E.summary(s, u29).rav, H.hChain().length].join()); }

  /* le jour réel sert partout : livret, épargne du cycle, cash flow, budget */
  { const s = maj(maj(one('a', '2026-12-31', -9000, 'Vers LEP', { dest: 'lv' }), u23, 9, 0), u29, 18, 0, ['a']), B = E.cycleBook(s, d('2026-12-22'), d('2027-01-21'));
    eq('versement en avance : au livret le jour même', E.savingOps(s, s.savings[0], d('2027-01-20')).map(o => day(o.i)).join(), '12-29'); eq('versement en avance : gardé, pas dépensé', B.moved, E.savedTo(s, d('2026-12-22'), u29).a);
    const F = E.fluxPast(s, d('2026-12-22'), d('2027-01-21')); eq('versement en avance : dans l\'épargne du cycle terminé', (F.use.find(g => g.k === 'sav') || {}).a, 9000); }
  { const s = maj(maj(one('a', '2026-12-31', -9000, 'Vers PEA', { dest: 'i:pe' }), u23, 9, 0), u29, 18, 0, ['a']), acc = (h, c) => Object.assign({}, s.invest.accounts[0], { cash: c, cashI: u29, cashT: ts(u29, h, E) }), v = a => E.invCash(s, u31, a, []);
    eq('versement en avance : espèces saisies avant lui, puis après', [v(acc(10, 1000)), v(acc(20, 10000))].join(), '10000,10000'); }
  /* prévue après la paie, débitée avant : au cycle d'avant ; vraiment faite avant la paie mais vue après : le cycle en cours ne la porte pas, et « avant la paie » en tient compte */
  { const s = maj(maj(maj(one('a', '2026-12-23', -12700, 'Table'), d('2026-12-20') + 1, 9, 0, ['a']), d('2026-12-24'), 9, 0), u29, 9, 0), out = (x, a, b) => E.ops(x, d(a) - 1, d(b), true).filter(o => o.id === 'a').length; eq('paie le 22 : débitée le 21, au cycle d\'avant', [out(s, '2026-11-22', '2026-12-21'), out(s, '2026-12-22', '2027-01-21')].join(), '1,0');
    const z = one('a', '2026-12-23', -12700, 'Table'); z.anchor = d('2026-12-20'); z.log[0].i = z.anchor; z.log[0].at = ts(z.anchor, 20, E); const n = maj(z, d('2026-12-24'), 9, 1000), k = E.realSet(n, 'a', d('2026-12-21'), d('2026-12-24')), bud = x => { at(x, d('2026-12-24'), 23); return E.budget(x, t, { real: H.hSince(d('2026-12-22')) }); }, b0 = bud(n), b1 = bud(k), exc = b => (b.B.find(p => p.k === 'exc') || { a: 0 }).a;
    eq('budget : elle passe au cycle d\'avant, le solde d\'avant la paie la porte', [exc(b0) - exc(b1), b0.eve.before - b1.eve.before, b0.eve.ok, b1.eve.ok].join(), '12700,12700,true,true'); }

  /* « Gardé de la paie » : un virement fait après la dernière mise à jour ne compte plus deux fois ; fait juste avant la paie, il va au cycle qui l'a vu partir */
  { const b = base(); b.monthly = []; b.extras = []; b.daily.on = false; const a = d('2026-12-22'), z = d('2027-01-21'), g = x => { const B = E.cycleBook(x, a, z); return [B.kept, B.moved].join(); }; let s = maj(b, u23, 20, 5000); eq('gardé : avant le virement', g(s), '175000,0');
    s = move(s, d('2026-12-26'), 10, 's:lv', 30000); eq('gardé : virement fait, pas encore vu', g(s), '175000,0'); s = maj(s, d('2026-12-27'), 20, 0); eq('gardé : virement vu', g(s), '175000,30000');
    s = maj(move(s, d('2027-01-20'), 10, 's:lv', 20000), d('2027-01-23'), 20, 0); const N = E.cycleBook(s, d('2027-01-22'), d('2027-02-21')); eq('gardé : fait après la dernière mise à jour du cycle', g(s) + ' puis ' + [N.kept, N.moved].join(), '175000,30000 puis 180000,20000'); }

  /* reprise des données d'avant : les mêmes jours que si la nouvelle version les avait posés ; faite une fois, elle ne touche plus à rien */
  { const old = st => { const n = E.copy(st); delete n.realV; Object.keys(n.over).forEach(id => { const w = n.over[id]; delete w.on; delete w.okT; if (w.done) { const l = n.log.find(l => (l.early || []).length && l.pass.some(p => p.o === id)), p = l && l.pass.find(p => p.o === id), x = n.extras.find(x => x.id === id); if (p && x && x.i === l.i) w.i = l.i + 1; else if (p) delete w.i; } }); n.log.forEach(l => (l.pass || []).forEach(p => { delete p.o; delete p.p; })); return n; };
    let s = base(); s.monthly[0].day = 30; s.extras = [{ id: 'rb', i: u31, amount: 420, label: 'Remboursement', dest: '' }, { id: 'e2', i: d('2027-01-02'), amount: 420, label: 'Remboursement', dest: '' }, { id: 'ti', i: d('2026-12-24'), amount: -5000, label: 'Billets', dest: '' }];
    s = maj(s, u23, 20, 0, ['ti']); s = note(s, 'n1', -700, 'Pain'); s = maj(s, d('2026-12-26'), 9, 0, [], [s.monthly[1].id + '@' + E.mkey(u29)]); s = note(maj(s, u29, 13, 0, ['rb', 'fo@' + E.mkey(u29)]), 'co', -3210, 'Courses'); s = maj(s, u29, 18, 0, ['co']); s = maj(s, d('2026-12-30'), 9, 0, ['e2']);
    const O = old(s), R = E.realOld(O), all = x => { at(x, d('2026-12-30'), 23); return H.hPassed(d('2026-12-01')).map(o => [o.l, o.a, day(o.i), day(o.p)].join(' ')).join(' | '); }, want = all(s); eq('reprise : les données d\'avant avaient d\'autres jours', all(O) === want, false);
    eq('reprise : les vrais jours retrouvés', all(R), want); eq('reprise : une seule fois', [E.realOld(R) === R, E.realOld(E.realOld(s)) === s].join(), 'true,true'); eq('reprise : les soldes et le reste à vivre ne bougent pas', JSON.stringify([E.summary(R, t).rav, R.banks, R.anchor]), JSON.stringify([E.summary(O, t).rav, O.banks, O.anchor])); eq('reprise : sans historique', E.realOld(Object.assign(E.blank(t), { realV: undefined })).realV, 1);
    /* une saisie faite sur un PC resté à l'ancienne version */
    const P = old(s); P.realV = 1; eq('reprise : les cochées en avance d\'un PC pas encore à jour', all(E.realOld(P)).split(' | ').filter(x => /Remb|Billets|Forfait/.test(x)).join(), want.split(' | ').filter(x => /Remb|Billets|Forfait/.test(x)).join()); }

  /* au hasard : une opération passée n'est jamais dans le futur ni après sa mise à jour ; d'un cycle à l'autre, ce que les soldes ont vu passer est compté une fois et une seule */
  { let seed = 11, bad = null; const R = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n, P = ['2026-12-22', '2027-01-22', '2027-02-22', '2027-03-22'].map(d);
    for (let n = 0; n < 120 && !bad; n++) {
      let v = base(), i = v.anchor, m = 0; v.pay.list = P.map(p => ({ i: p, amount: 180000 })); v.extras = []; for (let k = 0; k < 14; k++) { const o = { id: 'e' + k, i: v.anchor + 1 + R(90), amount: (R(4) ? -1 : 1) * (100 + R(9000)), label: 'Achat ' + R(5), dest: '' }; if (o.amount < 0 && !R(5)) o.dest = ['lv', 'i:pe'][R(2)]; v.extras.push(o); }
      while (i < d('2027-03-26')) { i += R(9); const D = E.due(v, i).filter(x => x.kind !== 'paie'); v = maj(v, i, Math.min(23, 9 + R(5) + 5 * (m++ % 2)), R(4000), D.filter(x => x.i > i && !R(3)).map(x => x.id), D.filter(x => x.i <= i && !R(5)).map(x => x.id)); if (!R(3)) v = note(v, 'n' + m, -100 - R(5000), 'Note ' + R(3), { dest: R(3) ? '' : 'lv' }); if (!R(3)) v = move(v, i, 23, R(2) ? 's:lv' : 'i:pe', 1000 + R(3000)); i++; }
      at(v, v.anchor, 23); let L = H.hPassed(d('2026-12-01')); const x = L.filter(o => o.c && o.id)[R(8)]; if (x) { const w = E.realSet(v, x.id, x.c.l.i - R(20), x.c.l.i); if (!w) { bad = ['changer', n]; break; } v = w; at(v, v.anchor, 23); L = H.hPassed(d('2026-12-01')); }
      const f = L.find(o => o.i == null || o.i > t || (o.c && o.i > o.c.l.i)); if (f) bad = ['jour', n, f.l, f.i]; const CH = H.hChain().filter(c => c.pass), K = P.map((p, k) => E.cycleBook(v, p, (P[k + 1] || d('2027-04-22')) - 1)).filter(b => b.win);
      K.forEach((b, k) => { const [a, z] = b.win, C = CH.filter(c => c.l.at > a.at && c.l.at <= z.at), O = E.ops(v, a.i, z.i, true, 0, true).concat(v.moves.filter(m => E.logAfter(a, m) && !E.logAfter(z, m)).map(m => ({ amount: -m.amount }))); if (sum(C.map(c => c.ops)) !== sum(O.filter(o => o.amount).map(o => o.amount))) bad = bad || ['cycle ' + k, n, sum(C.map(c => c.ops)), sum(O.map(o => o.amount))];
        if (k && a !== K[k - 1].win[1]) bad = bad || ['bout à bout', n, k]; });
      const tot = K.length && sum(K.map(b => b.kept)) - (K[K.length - 1].end - K[0].before) - sum(K.map(b => b.moved)); if (tot) bad = bad || ['gardé', n, tot];
      const mv = sum(L.filter(o => o.c && o.to && o.c.l.at > K[0].win[0].at && o.c.l.at <= K[K.length - 1].win[1].at).map(o => -o.a)); if (mv !== sum(K.map(b => b.moved))) bad = bad || ['mis de côté', n, mv, sum(K.map(b => b.moved))];
    }
    eq('jour réel : 120 suivis de trois mois au hasard, au centime', bad ? bad.join(' ') : 'ok', 'ok'); }
  if (TZ === undefined) delete process.env.TZ; else process.env.TZ = TZ;
};
