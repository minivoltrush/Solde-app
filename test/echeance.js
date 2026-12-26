/* Une opération d'À venir réglée d'un geste (calc/echeance.js) : passée, pas passée, plus tard ; la paie déplacée. */
module.exports = (E, eq) => {
  const d = x => E.toDay(x), t = d('2026-12-14'), S = E.blank(t), rav = (s, i) => E.summary(s, i == null ? t : i).rav, at = (s, id) => E.ops(s, s.anchor, t + 60, false, t).filter(o => o.id === id).map(o => E.iso(o.i) + ':' + o.amount).join();
  S.settings.workdays = false; S.anchor = d('2026-12-10'); S.banks = [{ id: 'b1', name: 'LCL', balance: 150000 }]; S.daily = { on: true, amount: 1500 };
  S.pay = { day: 22, salary: 200000, list: [{ i: d('2026-11-22'), amount: 200000 }], status: '' };
  S.monthly = [{ id: 'el', day: 18, amount: -6000, label: 'Électricité', on: true, from: 0 }, { id: 'lo', day: 12, amount: -60000, label: 'Loyer', on: true, from: 0 }, { id: 'sp', day: 28, amount: -2990, label: 'Sport', on: true, from: 0 }];
  S.extras = [{ id: 'x1', i: d('2026-12-19'), amount: -5200, label: 'Concert' }, { id: 'x2', i: d('2026-12-20'), amount: 8000, label: 'Remboursement' }];
  S.log = [{ i: d('2026-12-10'), at: 1, after: 150000, banks: [], pass: [] }];
  const k = E.mkey(t), el = 'el@' + k, lo = 'lo@' + k, sp = 'sp@' + k, R0 = rav(S);
  /* passée en avance : comptée aujourd'hui, le reste à vivre ne bouge pas, le solde estimé si */
  const A = E.opPass(S, t, 'x1', 9), s0 = E.summary(S, t), s1 = E.summary(A.n, t);
  eq('échéance : passée en avance', [A.how, at(A.n, 'x1'), rav(A.n) === R0, s0.nowOk - s1.nowOk].join('|'), 'now|2026-12-14:-5200|true|5200'); eq('échéance : l\'état d\'avant n\'a pas bougé', at(S, 'x1'), '2026-12-19:-5200');
  { const U = E.opUnpass(A.n, t, 'x1'); eq('échéance : finalement pas passée', [at(U, 'x1'), JSON.stringify(U.over)].join('|'), '2026-12-19:-5200|{}'); }
  /* la mise à jour suivante la compte passée, une fois ; l'historique ne voit pas de dépassement */
  { const n = E.update(A.n, t, { b1: 80000 }, [], [], null, 20), l = n.log[n.log.length - 1]; eq('échéance : comptée par la mise à jour', [l.pass.map(o => o.l).join('+'), at(n, 'x1'), E.ops(n, t, t + 60, false, t).some(o => o.id === 'x1')].join('|'), 'Loyer+Concert||false'); }
  { const n = E.fromReply(A.n, { i: t, at: 30, bal: { b1: 80000 } }), l = n.log[n.log.length - 1]; eq('échéance : depuis la notification aussi', l.pass.some(o => o.l === 'Concert'), true); }
  /* déjà due : validée sans changer de date ; après la paie : elle entre dans ce cycle */
  eq('échéance : due, validée à sa date', (r => [r.how, at(r.n, lo), rav(r.n) === R0].join('|'))(E.opPass(S, t, lo, 9)), 'now|2026-12-12:-60000|true');
  eq('échéance : d\'après la paie, elle sort de ce cycle-ci', rav(E.opPass(S, t, sp, 9).n), R0 - 2990);
  /* soldes déjà saisis aujourd'hui : l'argent y manque, elle était dedans */
  const T1 = E.update(S, t, { b1: 80000 }, [], [], null, 20), R1 = rav(T1);
  { const r = E.opPass(T1, t, 'x1', 25, -5000), l = r.n.log[r.n.log.length - 1]; eq('échéance : déjà dans la saisie du jour', [r.how, l.pass.map(o => o.l).join('+'), l.early.join(), rav(r.n) - R1, r.n.over.x1.done].join('|'), 'seen|Loyer+Concert|Concert -52.00|5200|true'); }
  { const r = E.opPass(T1, t, 'x1', 25, -1200), u = E.update(r.n, t, { b1: 74800 }, [], ['x1'], null, 26); eq('échéance : pas dans la saisie du jour, comptée ensuite', [r.how, at(r.n, 'x1'), rav(r.n) - R1, u.log[u.log.length - 1].pass.map(o => o.l).join()].join('|'), 'now|2026-12-15:-5200|0|Concert'); eq('échéance : notification le même jour', E.fromReply(r.n, { i: t, at: 30, bal: { b1: 74800 } }).log.slice(-1)[0].pass.map(o => o.l).join(), 'Concert'); }
  eq('échéance : une rentrée arrivée', E.opPass(T1, t, 'x2', 25, 7800).how, 'seen'); eq('échéance : une rentrée, dépensé en trop', E.opPass(T1, t, 'x2', 25, -7800).how, 'now'); eq('échéance : écart inconnu', E.opPass(T1, t, 'x1', 25, null).how, 'now');
  /* décochée à la mise à jour du jour, puis vue */
  { const n = E.update(S, d('2026-12-18'), { b1: 70000 }, [el], [], null, 40), r = E.opPass(n, d('2026-12-18'), el, 41, -6100), l = r.n.log[r.n.log.length - 1]; eq('échéance : décochée puis passée', [r.how, l.late.length, l.done.includes('Électricité'), l.pass.some(o => o.l === 'Électricité')].join('|'), 'seen|0|true|true'); }
  /* plus tard : cette fois seulement */
  { const n = E.opLater(S, t, el, d('2026-12-21')); eq('échéance : plus tard', [at(n, el), at(n, 'el@' + (k + 1))].join('|'), '2026-12-21:-6000|2027-01-18:-6000'); eq('échéance : au-delà de la paie, elle quitte ce cycle', rav(E.opLater(S, t, el, d('2026-12-23'))) - R0, 6000); }
  eq('échéance : une dépense exceptionnelle change de date', (n => n.extras[0].i === d('2026-12-20') && !n.over.x1)(E.opLater(A.n, t, 'x1', d('2026-12-20'))), true);
  eq('échéance : jamais avant la dernière saisie', E.opLater(S, t, el, d('2026-12-10')), null); eq('échéance : inconnue', [E.opPass(S, t, 'zz', 1), E.opLater(S, t, 'zz', t + 3), E.opUnpass(S, t, el)].join(), ',,');
  /* la paie : le calendrier suit, et la première ne disparaît pas quand on déplace la deuxième */
  const pay = 'pay@' + d('2026-12-22'), P = n => E.paydays(n, d('2027-01-30')).filter(p => p.i > t).slice(0, 2).map(p => E.iso(p.i) + ':' + p.amount).join();
  eq('échéance : une paie n\'est pas « passée » d\'un geste', E.opPass(S, t, pay, 1), null);
  { const n = E.opLater(S, t, pay, d('2026-12-24')); eq('échéance : la paie attendue plus tard', [P(n), E.iso(E.summary(n, t).to), E.summary(n, t).days - E.summary(S, t).days].join('|'), '2026-12-24:200000,2027-01-22:200000|2026-12-23|2'); }
  { const n = E.payMove(S, d('2027-01-22'), d('2027-01-25'), 210000); eq('échéance : la deuxième paie déplacée, la première gardée', P(n), '2026-12-22:200000,2027-01-25:210000'); }
  /* repoussée de plus d'un mois, ou en retard depuis longtemps : elle compte jusqu'à son nouveau jour, chaque jour, puis une seule fois */
  { const b = E.blank(d('2026-10-01')); b.anchor = d('2026-10-01'); b.settings.workdays = false; b.banks = [{ id: 'b1', name: 'B', balance: 200000 }]; b.pay = { day: 28, salary: 200000, list: [], status: '' }; b.daily = { on: false, amount: 0 }; b.monthly = [{ id: 'tx', day: 15, amount: -90000, label: 'Taxe', on: true, from: 0, every: 12, mk: 9 }];
    const tx = 'tx@' + E.mkey(d('2026-10-15')), n = E.opLater(b, d('2026-10-01'), tx, d('2026-12-20')), seen = []; for (let i = d('2026-11-28'); i < d('2026-12-20'); i++) { const z = Object.assign(E.copy(n), { anchor: i }); if (at(z, tx) !== '2026-12-20:-90000' || E.summary(z, i).rav !== 110000) seen.push(E.iso(i)); }
    eq('échéance : repoussée de deux mois, elle compte jusqu\'au bout', seen.join(), ''); eq('échéance : proposée à la mise à jour, le jour venu', E.due(Object.assign(E.copy(n), { anchor: d('2026-12-18') }), d('2026-12-20')).map(o => o.id).join(), tx);
    { const u = E.update(Object.assign(E.copy(n), { anchor: d('2026-12-18') }), d('2026-12-20'), { b1: 110000 }, [], [], null, 5); eq('échéance : comptée une seule fois', [u.log[u.log.length - 1].done.join(), E.ops(u, u.anchor, d('2027-09-30'), false, u.anchor).some(o => o.rule === 'tx'), E.ops(u, d('2026-10-01'), d('2027-09-30'), true, u.anchor).filter(o => o.rule === 'tx').length].join('|'), 'Taxe|false|1'); }
    { const z = E.copy(n); z.settings.carte = true; z.card = { day: 4, from: d('2026-10-01'), ops: [], paid: {} }; z.monthly[0].card = d('2026-10-01'); eq('échéance : repoussée et payée avec la carte', E.cardRules(z, d('2026-12-10'), d('2026-12-31')).map(o => E.iso(o.i) + ' ' + o.a).join(), '2026-12-20 90000'); } }
  /* avancée d'un mois sur l'autre : retirée du reste à vivre tout de suite, et plus attendue en janvier */
  { const b = E.blank(d('2026-12-08')), k = 'lo@' + E.mkey(d('2027-01-05')); b.anchor = d('2026-12-08'); b.settings.workdays = false; b.banks = [{ id: 'b1', name: 'B', balance: 200000 }]; b.pay = { day: 28, salary: 200000, list: [], status: '' }; b.daily = { on: false, amount: 0 }; b.monthly = [{ id: 'lo', day: 5, amount: -74000, label: 'Loyer', on: true, from: 0 }];
    const n = E.copy(b); n.over[k] = { i: d('2026-12-15') }; const dit = z => [E.summary(z, z.anchor).rav, E.ops(z, z.anchor, d('2027-02-28'), false, z.anchor).filter(o => o.rule === 'lo').map(o => E.iso(o.i)).join('+')].join('|');
    eq('échéance : avancée au mois d\'avant', [dit(b), dit(n)].join(' ; '), '200000|2027-01-05+2027-02-05 ; 126000|2026-12-15+2027-02-05');
    const u = E.update(n, d('2026-12-15'), { b1: 126000 }, [], [], null, 5); eq('échéance : avancée, comptée une fois à la mise à jour', [u.log[u.log.length - 1].done.join(), u.log[u.log.length - 1].est + u.log[u.log.length - 1].adj, dit(u)].join('|'), 'Loyer|126000|126000|2027-02-05'); }
  /* les opérations d'une période ne dépendent ni du jour d'où l'on regarde, ni de celui jusqu'où */
  { let seed = 7, bad = []; const R = () => { seed = seed + 0x6D2B79F5 | 0; let q = Math.imul(seed ^ seed >>> 15, 1 | seed); q = q + Math.imul(q ^ q >>> 7, 61 | q) ^ q; return ((q ^ q >>> 14) >>> 0) / 4294967296; }, I = (x, y) => x + Math.floor(R() * (y - x + 1)); let far = 0, soon = 0;
    for (let j = 0; j < 400; j++) { const a = d('2026-06-01') + I(0, 300), b = E.blank(a - 200); b.anchor = a - 200; b.settings.workdays = R() < .5; b.pay = { day: I(1, 31), salary: 100000, list: [], status: '' }; b.monthly = Array.from({ length: I(1, 5) }, (_, x) => ({ id: 'r' + x, day: I(1, 31), amount: -I(100, 9000), label: 'Op ' + x, on: true, from: 0, every: [1, 1, 3, 12][I(0, 3)], mk: I(0, 11) }));
      E.ops(b, a - 180, a + 260, true).forEach(o => { if (o.kind === 'mensuel' && R() < .3) { const i = o.i + (o.i > a ? -I(1, 200) : I(1, 170)); b.over[o.id] = { i }; if (i > a + 1 && i <= a + 90) { if (o.i < a - 62) far++; if (o.i > a + 125) soon++; } } });
      const L = (x, y) => E.ops(b, x, y, true).filter(o => o.i > a && o.i <= a + 90).map(o => o.i + ':' + o.id).sort().join(), v = L(a, a + 90); if (v !== L(a - 190, a + 90) || v !== L(a, a + 400) || v !== L(a - 190, a + 400)) bad.push(E.iso(a)); }
    eq('échéance : la même liste d\'où que l\'on regarde', bad.slice(0, 3).join(), ''); eq('échéance : le hasard en a repoussé et avancé loin', far > 100 && soon > 100, true); }
};
