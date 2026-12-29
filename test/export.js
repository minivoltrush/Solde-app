/* Tests de ce que l'export pour analyse détaille (src/ui/ia/export.js) : les opérations passées une par une (hPassed, calc/history.js), l'argent
   épargné depuis la paie (E.savedTo, calc/programme.js) et ce qui reste à venir (E.ahead, calc/engine.js). Données inventées. */
const ts = (i, h, E) => new Date(E.iso(i) + 'T' + String(h).padStart(2, '0') + ':00:00').getTime(), sum = L => L.reduce((a, b) => a + b, 0);
/* mises à jour, virements et compte de départ inventés ; cas : deux opérations et deux virements ponctuels dans le même cycle (lu aussi par test/browser.py) */
const outils = E => {
  const d = x => E.toDay(x), at = (i, h) => ts(i, h, E);
  /* une mise à jour : les opérations du jour cochées passent, le reste du solde bouge de out */
  const maj = (s, i, h, out, early, late) => { const o = E.due(s, i).filter(x => (x.i <= i && !(late || []).includes(x.id)) || (early || []).includes(x.id)); return E.update(s, i, { b1: s.banks[0].balance + sum(o.map(x => x.amount)) - (out || 0) }, late || [], early || [], null, at(i, h)); };
  const move = (s, i, h, to, a, from) => { const n = E.copy(s), L = n.log[n.log.length - 1]; E.moveIn(n, { id: 'v' + (n.moves || []).length, from: from || 'cc:b1', to, amount: a, i, lab: 'Mis de côté' }, { t: i, now: at(i, h), last: L.at }); return n; };
  const base = () => { const s = E.blank(d('2026-12-21')); s.settings.workdays = false; s.banks = [{ id: 'b1', name: 'Banque', balance: 30000 }]; s.anchor = d('2026-12-21'); s.daily = { on: true, amount: 1500, auto: false };
    s.pay = { day: 22, salary: 180000, list: [{ i: d('2026-11-22'), amount: 180000 }, { i: d('2026-12-22'), amount: 180000 }, { i: d('2027-01-22'), amount: 180000 }], status: '' };
    s.savings = [{ id: 'lv', type: 'lep', name: 'LEP', start: { i: d('2026-01-01'), v: 100000 }, ops: [] }]; s.invest.accounts = [{ id: 'pe', env: 'PEA', bank: 'Courtier', cash: 1200, cashI: d('2026-12-21'), cashT: at(d('2026-12-21'), 19) }];
    s.invest.holdings = [{ id: 'h', sym: 'ESSAI.PA', name: 'Titre d\'essai', acc: 'pe', env: 'PEA', bank: 'Courtier', qty: 2, pru: 65.85, orders: [{ id: 'o1', i: d('2026-12-24'), at: at(d('2026-12-24'), 15), side: 'buy', qty: 1, price: 74.5, fees: 1 }, { id: 'o2', i: d('2026-12-28'), at: at(d('2026-12-28'), 10), side: 'buy', qty: 1, price: 57.2, fees: 1 }] }];
    s.monthly = [{ id: 'fo', day: 29, amount: -1250, label: 'Forfait', on: true, from: 0 }, { id: 'pg', day: 24, amount: -8000, label: 'Versement PEA', on: true, from: d('2026-12-01'), dest: 'i:pe', destFrom: d('2026-12-01') }];
    s.extras = [{ id: 'rb', i: d('2026-12-29'), amount: 420, label: 'Remboursement train' }]; s.log = [{ i: s.anchor, at: at(s.anchor, 20), after: 30000, banks: [], done: [], pass: [] }]; return s; };
  const cas = () => { let s = maj(base(), d('2026-12-23'), 20, 1000); s = maj(s, d('2026-12-26'), 20, 4000); s = move(s, d('2026-12-27'), 10, 'i:pe', 6000); s = move(s, d('2026-12-27'), 11, 's:lv', 9000); s = maj(s, d('2026-12-29'), 13, 3000); s.weekDly = { [d('2026-12-28')]: { m: 'perso', a: 1700, at: d('2026-12-28') } }; return s; };
  return { d, ts, maj, move, base, cas };
};
module.exports = function (E, eq) {
  const TZ = process.env.TZ; process.env.TZ = 'Europe/Paris';
  const makeHistory = require('../src/calc/history.js'), { d, maj, move, base, cas } = outils(E);
  let S = null, t = 0, now = 0; const H = makeHistory(E, () => S, () => t, { now: () => now }), at = (st, i, h) => { S = st; t = i; now = ts(i, h, E); H.clear(); return st; };
  const say = L => L.map(o => [o.i != null ? E.iso(o.i).slice(5) : '–', o.l, o.a, o.k, o.to, o.c ? E.iso(o.c.l.i).slice(5) : 'pas encore'].join(' ')).join(' | ');
  /* le cas signalé : deux opérations à la même mise à jour, l'historique n'en donnait que le net */
  const s = cas(); at(s, d('2026-12-29'), 14); const P = H.hPassed(d('2026-12-22')), der = P.filter(o => o.c && o.c.l.i === d('2026-12-29') && o.k !== 'move');
  eq('export : deux opérations du même jour, deux lignes', say(der), '12-29 Remboursement train 420 exceptionnel  12-29 | 12-29 Forfait -1250 mensuel  12-29');
  eq('export : tout le cycle, une par une', say(P.filter(o => !der.includes(o))), '12-22 Salaire 180000 paie  12-23 | 12-24 Versement PEA -8000 mensuel i:pe 12-26 | 12-27 Mis de côté -6000 move i:pe 12-29 | 12-27 Mis de côté -9000 move s:lv 12-29');
  eq('export : la somme des lignes fait la colonne de l\'historique', H.hChain().filter(c => c.pass && sum(P.filter(o => o.c === c).map(o => o.a)) !== c.ops).length, 0);

  /* l'épargne depuis la paie : total, par destination, part ponctuelle ; le reste à vivre par jour sans elle */
  { const V = E.savedTo(s, d('2026-12-22'), d('2026-12-29'));
    eq('épargné : total et part ponctuelle', [V.a, V.once, V.due].join(), '23000,15000,0');
    eq('épargné : par destination, le mensuel en premier', V.L.map(o => o.to + ' ' + o.a + ' ' + o.rule).join(' | '), 'i:pe 8000 true | s:lv 9000 false | i:pe 6000 false');
    eq('épargné : le bilan du cycle compte pareil', E.cycleBook(s, d('2026-12-22'), d('2027-01-21')).moved, V.a);
    const sans = E.copy(s); sans.banks[0].balance += V.once; const a = E.summary(s, d('2026-12-29')), b = E.summary(sans, d('2026-12-29')); eq('épargné : le par jour sans l\'épargne ponctuelle', Math.round((a.rav + V.once) / (a.days - a.tripD)), b.perDay);
    eq('épargné : avant la paie, rien', E.savedTo(s, d('2026-12-01'), d('2026-12-21')).a, 0);
    /* un retrait compte en moins ; entre deux comptes courants, rien */
    const r = E.copy(s); r.moves.push({ id: 'r', from: 's:lv', to: 'cc:b1', amount: 2500, i: d('2026-12-28'), t: 1 }, { id: 'c', from: 'cc:b1', to: 'cc:b2', amount: 9900, i: d('2026-12-28'), t: 1 });
    const W = E.savedTo(r, d('2026-12-22'), d('2026-12-29')); eq('épargné : retrait en moins, rien entre comptes courants', [W.a, W.once].join(), '20500,12500'); }
  /* les espèces du PEA, terme à terme : le montant saisi, plus les virements, moins les ordres ; les ordres seuls ne disent pas ce qui a été versé */
  { const a = s.invest.accounts[0], O = [-7550, -5820].map((a, k) => ({ i: d(['2026-12-24', '2026-12-28'][k]), at: ts(d(['2026-12-24', '2026-12-28'][k]), 15, E), a })), X = E.invCashWhy(s, d('2026-12-29'), a, O);
    eq('espèces : terme à terme', [X.k, X.from, X.in, X.ord, X.div, X.more, X.v].join(), 'set,1200,14000,-13370,0,0,1830'); eq('espèces : même total', E.invCash(s, d('2026-12-29'), a, O), X.v);
    const again = Object.assign({}, a, { cash: 1500, cashI: d('2026-12-27'), cashT: ts(d('2026-12-27'), 20, E) }), Y = E.invCashWhy(s, d('2026-12-29'), again, O); eq('espèces : ressaisies plus tard, le calcul repart de là', [E.iso(Y.i), Y.from, Y.in, Y.ord, Y.v].join(), '2026-12-27,1500,0,-5820,0'); eq('espèces : achat payé avec un argent non suivi', Y.more, 4320);
    const N = E.invCashWhy(s, d('2026-12-29'), { id: 'pe', env: 'PEA' }, O); eq('espèces : rien de saisi, depuis le premier virement', [N.k, E.iso(N.i), N.v - N.from - N.in - N.ord - N.div === N.more].join(), 'none,2026-12-27,true');
    eq('espèces : pas suivies', E.invCashWhy(base(), d('2026-12-10'), { id: 'zz' }, []), null); }
  /* un montant propre à une semaine passe avant le montant par défaut, dans la semaine comme dans la projection, jusqu'au dimanche */
  { const q = d('2026-12-29'), low = x => E.summary(x, q).low.v, no = Object.assign({}, s, { weekDly: {} }); at(s, q, 14); eq('quotidien : la semaine à son montant', H.weekParts(d('2026-12-28')).map(p => p.n + '×' + p.a).join(), '7×1700');
    eq('quotidien : le suivant au montant par défaut', [E.dailyOf(s, d('2027-01-03')), E.dailyOf(s, d('2027-01-04'))].join(), '1700,1500'); eq('quotidien : le point bas suit la semaine, le reste à vivre non', [low(no) - low(s), E.summary(no, q).rav - E.summary(s, q).rav].join(), '1000,0'); }
  /* le versement du jour n'est épargné qu'une fois validé, ou compté par une mise à jour ; celui d'une échéance annulée, jamais */
  { const u = maj(base(), d('2026-12-23'), 20, 0), q = d('2026-12-25'), see = x => (V => [V.a, V.due].join())(E.savedTo(x, d('2026-12-22'), q)), ok = E.copy(u), no = E.copy(u), id = E.progOcc(u, q, u.anchor, q)[0].id;
    E.progMark(ok, q, id, 'ok'); E.progMark(no, q, id, 'skip'); eq('épargné : à valider, validé, sauté', [see(u), see(ok), see(no)].join(' '), '0,8000 8000,0 0,0');
    const e = maj(u, d('2026-12-23'), 21, 0, [id]); eq('épargné : débité en avance', E.savedTo(e, d('2026-12-22'), d('2026-12-23')).a, 8000);
    at(u, q, 9); eq('export : arrivée depuis la mise à jour, dite « pas encore »', say(H.hPassed(d('2026-12-22')).slice(-1)), '12-24 Versement PEA -8000 mensuel i:pe pas encore'); }
  /* programmé d'avance, un virement reste marqué ainsi une fois passé : épargné quand même, dans l'export comme dans le bilan du cycle */
  { let v = maj(base(), d('2026-12-23'), 20, 0); v = E.copy(v); E.moveIn(v, { id: 'av', from: 'cc:b1', to: 's:lv', amount: 5000, i: d('2026-12-27'), lab: 'Virement' }, { t: v.anchor, now: ts(v.anchor, 21, E), last: 0 });
    eq('virement programmé : à venir, pas encore épargné', E.savedTo(v, d('2026-12-25'), d('2026-12-26')).a, 0);
    v = maj(v, d('2026-12-28'), 20, 0); at(v, d('2026-12-28'), 21); eq('virement programmé : passé, épargné', [E.savedTo(v, d('2026-12-22'), d('2026-12-28')).a, E.cycleBook(v, d('2026-12-22'), d('2027-01-21')).moved].join(), '13000,13000');
    eq('virement programmé : son compte et son jour', say(H.hPassed(d('2026-12-22')).filter(o => o.k === 'move')), '12-27 Virement -5000 move s:lv 12-28'); }
  /* une dépense de projet : listée, avec son projet ; une opération effacée depuis garde sa ligne et son jour */
  { let v = base(); v.trips = [{ id: 'tr', name: 'Fête', start: d('2026-12-24'), end: d('2026-12-26'), budget: 20000 }]; v.extras.push({ id: 'ca', i: d('2026-12-25'), amount: -3300, label: 'Cadeau', trip: 'tr' });
    v = maj(maj(v, d('2026-12-23'), 20, 0), d('2026-12-29'), 20, 6000); v.monthly = v.monthly.filter(r => r.id !== 'fo'); at(v, d('2026-12-29'), 21); const L = H.hPassed(d('2026-12-22'));
    eq('export : dépense de projet', L.filter(o => o.trip).map(o => [E.iso(o.i).slice(5), o.l, o.a, o.trip].join()).join(), '12-25,Cadeau,-3300,tr'); eq('export : opération effacée depuis', L.filter(o => o.l === 'Forfait').map(o => o.i + ' ' + o.a).join(), d('2026-12-29') + ' -1250');
    eq('export : la somme, projet compris', H.hChain().filter(c => c.pass && sum(L.filter(o => o.c === c).map(o => o.a)) !== c.ops).length, 0); }

  /* au hasard : chaque opération est dans une liste et une seule ; solde estimé + à venir jusqu'à la veille de la paie − réservé = reste à vivre */
  { let seed = 7, bad = null; const R = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    for (let n = 0; n < 150 && !bad; n++) {
      let v = base(); v.saving = R(3) * 1000; v.trips = []; if (R(2)) v.trips = [{ id: 'tr', name: 'Fête', start: d('2026-12-24') + R(9), end: d('2026-12-24') + 9 + R(6), budget: 20000, home: R(2) ? true : undefined }];
      for (let k = 0; k < 6; k++) v.extras.push({ id: 'e' + k, i: d('2026-12-22') + R(26), amount: (R(4) ? -1 : 1) * (100 + R(9000)), label: 'Achat ' + R(3), trip: v.trips.length && !R(3) ? 'tr' : '' });
      let i = v.anchor; for (let k = 0; k < 4; k++) { i += 1 + R(4); const D = E.due(v, i); v = maj(v, i, 9 + R(12), R(4000), D.filter(x => x.i > i && !R(4)).map(x => x.id), D.filter(x => x.i <= i && !R(5)).map(x => x.id)); if (!R(3)) v = move(v, i, 22, R(2) ? 's:lv' : 'i:pe', 1000 + R(3000)); }
      const q = i + R(5); at(v, q, 23); const z = E.summary(v, q), A = E.ahead(v, q, 45), L = H.hPassed(d('2026-12-22')), CH = H.hChain();
      const rav = z.nowOk + sum(A.filter(o => o.i <= z.to).map(o => o.amount)) - z.saving; if (rav !== z.rav) bad = ['reste à vivre', n, rav, z.rav];
      const c = CH.find(x => x.pass && sum(L.filter(o => o.c === x).map(o => o.a)) !== x.ops); if (c) bad = ['somme', n, E.iso(c.l.i)];
      v.extras.forEach(x => { const k = A.filter(o => o.id === x.id).length + L.filter(o => o.i != null && o.l === x.label && o.a === x.amount).length, all = v.extras.filter(y => y.label === x.label && y.amount === x.amount).length; if (k !== (all > 1 ? k : 1)) bad = ['dans une seule liste', n, x.label, x.amount, E.iso(x.i), k]; });
      const V = E.savedTo(v, d('2026-12-22'), q); if (V.a !== sum(V.L.map(o => o.a)) || V.a !== -sum(L.filter(o => o.to && !(o.c === null && o.k === 'mensuel')).map(o => o.a))) bad = ['épargné', n, V.a, V.due];
    }
    eq('export : 150 états au hasard, au centime', bad ? bad.join(' ') : 'ok', 'ok'); }
  if (TZ === undefined) delete process.env.TZ; else process.env.TZ = TZ;
};
module.exports.cas = E => outils(E).cas(); module.exports.outils = outils;
