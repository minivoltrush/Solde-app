/* Tests de src/calc/recap-projet.js : le récap d'un voyage ou d'un projet dit les mêmes chiffres que sa page, au centime. */
module.exports = function (E, eq) {
  const d = E.toDay, J = JSON.stringify;
  const base = (tr, X, use, anchor) => { const S = E.blank(d('2026-11-01')); S.settings.workdays = false; S.banks = [{ id: 'b', name: 'Banque', balance: 100000 }]; S.anchor = d(anchor || '2026-12-15'); S.daily = { on: true, amount: 1600 };
    S.dailyHist = [{ i: 0, a: 1400 }, { i: d('2026-12-10'), a: 1600 }]; S.pay = { day: 28, salary: 200000, status: '', list: [] }; S.log = [{ i: d('2026-11-01'), after: 100000, banks: [], done: [], pass: [] }];
    S.trips = [Object.assign({ id: 'l', name: 'Lisbonne', start: d('2026-12-09'), end: d('2026-12-14'), budget: 70000, use: Object.fromEntries(Object.entries(use || {}).map(([k, v]) => [d('2026-12-' + k), v])) }, tr || {})];
    S.extras = X.map(([j, a, l, o], k) => Object.assign({ id: 'x' + k, i: d(j), amount: a, label: l, trip: 'l', dest: '' }, o || {})); return S; };
  const X = [['2026-11-18', -12800, 'Billets d\'avion'], ['2026-12-09', -24600, 'Hôtel'], ['2026-12-10', -2400, 'Musée'], ['2026-12-11', -5200, 'Restaurant'], ['2026-12-13', -3500, 'Souvenirs']], use = { '09': 2254, 10: 3022, 11: 1955, 12: 4299, 13: 2610, 14: 1218 };
  const S = base(null, X, use), t = d('2026-12-16'), C = E.tripRecap(S, S.trips[0], t), R = E.tripRun(S, S.trips[0], t);
  /* un voyage terminé, tout vérifié */
  eq('récap : le total de la page du projet', [C.total, C.spent, C.gap].join(), [48500 + 15358, 48500 + 15358, R.rest].join());
  eq('récap : avant, puis un jour après l\'autre', C.steps.map(s => (s.i == null ? 'avant' : E.parts(s.i).d) + ' ' + s.v).join(), 'avant 12800,9 26854,10 5422,11 7155,12 4299,13 6110,14 1218');
  eq('récap : ce qui était dépensé jusque-là', C.steps.map(s => s.cum).join(), '12800,39654,45076,52231,56530,62640,63858');
  eq('récap : payé avant, jour le plus cher, le plus calme', [C.before, E.iso(C.top.i), E.iso(C.low.i)].join(), '12800,2026-12-09,2026-12-14');
  eq('récap : du plus gros au plus petit, la vie à sa place', C.items.map(x => (x.life ? 'vie' : x.l) + ' ' + x.a).join(), 'Hôtel 24600,vie 15358,Billets d\'avion 12800,Restaurant 5200,Souvenirs 3500,Musée 2400');
  eq('récap : les postes font le total', C.items.reduce((s, x) => s + x.a, 0), C.total);
  eq('récap : ces jours chez soi, au budget en vigueur chaque jour', [C.usual, C.days].join(), [1400 + 5 * 1600, 6].join());
  eq('récap : la semaine réglée à part, et sans quotidien', [(s => { s.weekDly = { [E.weekMon(d('2026-12-09'))]: { m: 'perso', a: 2000 } }; return E.tripRecap(s, s.trips[0], t).usual; })(E.copy(S)), (s => { s.daily.on = false; return E.tripRecap(s, s.trips[0], t).usual; })(E.copy(S))].join(), [5 * 2000 + 1600, ''].join());
  eq('récap : la plus grosse dépense, combien, et la moitié', [C.one.label, C.count, E.iso(C.half.i), C.done, C.now, C.n].join(), 'Hôtel,5,2026-12-09,true,6,6');
  /* même libellé, un seul poste ; un remboursement s'en retire, ou baisse seulement le total */
  { const s = base(null, X.concat([['2026-12-12', -1800, ' restaurant '], ['2026-12-13', 4600, 'hotel'], ['2026-12-14', 1000, 'Caution']]), use), c = E.tripRecap(s, s.trips[0], t);
    eq('récap : un poste par libellé, remboursement retiré', c.items.filter(x => x.n > 1).map(x => x.l + ' ' + x.a + ' ' + x.n).join(), 'Hôtel 20000 2,Restaurant 7000 2');
    eq('récap : un remboursement seul n\'est pas un poste', [c.items.some(x => x.l === 'Caution'), c.total, c.steps[c.steps.length - 1].cum].join(), ['false', C.total + 1800 - 5600, C.total + 1800 - 5600].join()); }
  /* « payé d'avance » d'avant la 4.3.27, et une dépense restée après la fin quand le voyage a été raccourci */
  { const s = base(null, [['2026-12-10', -9000, 'Train', { pre: 1 }], ['2026-12-20', -700, 'Taxi']], use), c = E.tripRecap(s, s.trips[0], d('2026-12-22')); eq('récap : payé d\'avance, et daté d\'après la fin', [c.before, c.steps[0].i, c.steps[6].L.map(e => e.label).join(), c.steps[6].cum === c.total].join(), '9000,,Taxi,true'); }
  /* chez soi : seulement ce qui est noté ; un jour sans rien n'est ni le plus calme ni compté */
  { const s = base({ home: 1, name: 'Noël' }, X), c = E.tripRecap(s, s.trips[0], t); eq('récap : chez soi, le quotidien à part', [c.hab, c.only, c.usual, c.total, c.items.some(x => x.life), E.iso(c.top.i), c.low].join(), 'true,true,,48500,false,2026-12-09,'); }
  /* « Sur mesure » : la vie au montant prévu, même sans saisie ; ou rien que ce qui est noté */
  { const s = base({ adv: { life: 'own', per: 3000, big: 'apart' } }, X, null, '2026-12-11'), c = E.tripRecap(s, s.trips[0], t); eq('récap : au montant prévu', [c.real, c.only, c.miss, c.total, c.items.find(x => x.life).a, c.usual > 0].join(), ['false', 'false', 0, 48500 + 6 * 3000, 18000, 'true'].join()); }
  { const s = base({ adv: { life: 'share', big: 'apart' } }, X), c = E.tripRecap(s, s.trips[0], t); eq('récap : seulement ce qui est noté', [c.only, c.hab, c.total, c.usual, c.miss].join(), 'true,false,48500,,0'); }
  /* en cours : les jours à venir ne sont pas encore dépensés, une dépense déjà notée pour plus tard non plus */
  { const s = base(null, X, { '09': 2254, 10: 3022, 11: 1955 }, '2026-12-11'), c = E.tripRecap(s, s.trips[0], d('2026-12-12')); eq('récap : en cours', [c.done, c.now, c.steps.map(z => +z.fut).join(''), c.spent, c.total - c.spent, c.days].join(), ['false', 4, '0000011', 45000 + 7231, 3500, 4].join()); }
  { const s = base({ start: d('2026-12-20'), end: d('2026-12-22') }, [X[0]]), c = E.tripRecap(s, s.trips[0], t); eq('récap : avant le départ', [c.now, c.spent, c.steps.length, c.usual].join(), '0,12800,4,'); }
  /* terminé, les derniers jours sans saisie : rien d'inventé, ils manquent ; un budget déjà épuisé n'y change rien. En cours, ils sont estimés */
  { const s = base(null, X, { '09': 2254, 10: 3022, 11: 1955, 12: 4299 }, '2026-12-12'), c = E.tripRecap(s, s.trips[0], t), r = E.tripRun(s, s.trips[0], t), k = E.tripRecap(s, s.trips[0], d('2026-12-14')), q = E.tripRun(s, s.trips[0], d('2026-12-14')); s.trips[0].budget = 100; const z = E.tripRecap(s, s.trips[0], t);
    eq('récap : terminé, des jours manquent', [c.miss, c.est, c.total === r.out + r.lived, r.est > 0, c.steps.filter(y => y.unk).map(y => E.parts(y.i).d).join('+'), c.low, c.items.find(x => x.life).a].join(), '2,0,true,true,13+14,,11530');
    eq('récap : même budget épuisé, et en cours estimés', [z.miss, k.miss, k.est, k.total === q.out + q.lived + q.est, k.steps.filter(y => y.est > 0).map(y => E.parts(y.i).d).join('+')].join(), '2,0,1,true,13'); }
  /* un seul jour, et rien du tout */
  { const s = base({ start: d('2026-12-13'), end: d('2026-12-13') }, [X[4]], { 13: 900 }), c = E.tripRecap(s, s.trips[0], t); eq('récap : un seul jour', [c.steps.length, c.total, c.top, c.low].join(), '1,4400,,'); }
  { const s = base({ home: 1 }, []), c = E.tripRecap(s, s.trips[0], t); eq('récap : rien de dépensé', [c.total, c.items.length, c.half, c.one, c.count].join(), '0,0,,,0'); }
  /* les autres voyages : terminés, de même nature, avec une dépense ; le plus récent d'abord */
  { const s = E.copy(S); s.trips.push({ id: 'a', name: 'Rome', start: d('2026-05-01'), end: d('2026-05-04'), budget: 50000 }, { id: 'n', name: 'Noël', home: 1, start: d('2025-12-01'), end: d('2025-12-25'), budget: 30000 }, { id: 'v', name: 'Vide', start: d('2026-03-01'), end: d('2026-03-02'), budget: 100 }, { id: 'f', name: 'Lyon', start: d('2027-01-08'), end: d('2027-01-10'), budget: 25000 });
    s.extras.push({ id: 'p', i: d('2026-05-01'), amount: -40001, label: 'Tout', trip: 'a' }, { id: 'q', i: d('2025-12-10'), amount: -9000, label: 'Cadeau', trip: 'n' }, { id: 'r', i: d('2026-12-01'), amount: -9000, label: 'Train', trip: 'f' });
    eq('récap : les autres voyages', E.tripPeers(s, s.trips[0], t).map(x => [x.id, x.v, x.n, x.per].join(' ')).join(), 'l 63858 6 10643,a 40001 4 10000'); eq('récap : les autres projets chez soi', E.tripPeers(s, s.trips[2], t).map(x => x.id).join(), 'n'); }
  /* celui qui s'ouvre tout seul */
  { const on = (f, day) => { const s = E.copy(S); f(s); const x = E.tripReady(s, d(day)); return x && x.id; }, no = () => {};
    eq('récap ouvert seul : le dernier jour non, le lendemain oui, deux semaines, plus après', ['2026-12-14', '2026-12-15', '2026-12-28', '2026-12-29'].map(j => on(no, j)).join(), ',l,l,');
    eq('récap ouvert seul : une fois', on(s => { s.trips[0].seen = d('2026-12-15'); }, '2026-12-16'), null);
    eq('récap ouvert seul : tout estimé, il attend', [on(s => { s.extras = []; s.trips[0].use = {}; s.anchor = d('2026-12-08'); }, '2026-12-16'), on(s => { s.trips[0].use = {}; s.anchor = d('2026-12-08'); }, '2026-12-16')].join(), ',l');
    eq('récap ouvert seul : le dernier terminé d\'abord', on(s => { s.trips.push({ id: 'z', name: 'Noël', home: 1, start: d('2026-12-01'), end: d('2026-12-15'), budget: 100 }); s.extras.push({ id: 'k', i: d('2026-12-02'), amount: -100, label: 'x', trip: 'z' }); }, '2026-12-16'), 'z'); }
  /* partout : les étapes font le total, et jamais un jour perdu */
  { let ko = 0, n = 0, z = 7; const rnd = m => { z = (z * 1103515245 + 12345) % 2147483648; return z % m; }, A = [null, { life: 'own', per: 3000, big: 'split', real: 1 }, { life: 'own', per: 2000, big: 'day', carry: 1, real: 1 }, { life: 'share', big: 'apart', keep: 4000 }, { life: 'share', big: 'day', real: 1 }, { life: 'hab', big: 'apart' }];
    for (let k = 0; k < 600; k++) { const a = d('2026-12-01') + rnd(12), len = 1 + rnd(20), an = d('2026-11-28') + rnd(40), now = an + rnd(6), u = {}; for (let i = a; i < a + len && i <= an; i++) u[i] = rnd(6000);
      const s = base({ start: a, end: a + len - 1, use: u, adv: A[rnd(6)] || undefined, home: rnd(4) ? undefined : 1 }, []); s.anchor = an; for (let j = rnd(8); j > 0; j--) s.extras.push({ id: 'e' + j, i: a - 3 + rnd(len + 5), amount: rnd(5) ? -rnd(30000) - 1 : rnd(4000) + 1, label: 'L' + rnd(4), trip: 'l' });
      const c = E.tripRecap(s, s.trips[0], now), r = E.tripRun(s, s.trips[0], now), end = now > a + len - 1, T = r.out + r.lived + (end && r.real ? 0 : r.est); n++; if (end && c.total !== E.tripCost(r)) ko++;
      if (c.total !== T || c.steps.reduce((x, y) => x + y.v, 0) !== T || (!end && c.gap !== r.rest) || c.miss !== (end && r.real ? r.days.filter(y => y.on && y.i > an).length : 0) || c.steps.filter(y => y.i != null).length !== len || c.steps.some(y => y.fut !== (y.i != null && y.i > now)) || c.steps.reduce((x, y) => x + y.L.length, 0) !== s.extras.length) ko++; }
    eq('récap : ' + n + ' projets, étapes et total d\'accord', [n, ko].join(), '600,0'); }
  /* le film : la case de chaque jour est celle que la page du projet lui donne, et ce qu'on y voit fait le dépensé */
  { let g = 11, n = 0, ko = 0, own = 0, cut = 0; const rnd = k => { g = (g * 48271) % 2147483647; return Math.floor(g / 64) % k; };
    for (let z = 0; z < 3000; z++) { const a = d('2026-11-24') + rnd(30), len = 1 + rnd(16), now = a - 1 + rnd(len + 4), u = {}; for (let i = a; i < Math.min(now, a + len); i++) u[E.iso(i)] = rnd(6000);
      const life = ['share', 'own', 'share', undefined][rnd(4)], big = ['day', 'split', 'apart'][rnd(3)], s = base({ start: a, end: a + len - 1, budget: 5000 + rnd(90000), use: u, adv: life ? { life, per: 1000 + rnd(5000), big, carry: rnd(3) ? 1 : 0, real: 1 } : undefined, home: rnd(4) ? undefined : 1 }, []); s.anchor = now - 1;
      for (let j = rnd(8); j > 0; j--) s.extras.push({ id: 'e' + j, i: a - 3 + rnd(len + 4), amount: rnd(7) ? -rnd(20000) - 1 : rnd(3000), label: 'L' + rnd(3), trip: 'l', dest: '', big: rnd(4) ? undefined : ['day', 'split', 'apart'][rnd(3)] });
      if (rnd(5) === 0) s.trips.push({ id: 'm', name: 'Autre', start: a + rnd(len), end: a + len + 3, budget: 9000, home: 1 });
      const tr = s.trips[0], C = E.tripRecap(s, tr, now), F = E.tripFilm(s, tr, now, C); if (!F) continue; const R = E.tripRun(s, tr, now); n++; if (F.own) own++;
      const ids = F.parts.reduce((x, p) => { x[p.k] = (x[p.k] || 0) + p.a; return x; }, {}), seen = F.early + F.split + C.steps.reduce((x, y, k) => y.i == null || y.fut ? x : x + y.v - (ids[k] || 0), 0);
      if (Math.abs(seen - C.spent) > 1) { ko++; cut++; } F.days.forEach(f => { const y = R.days.find(q => q.i === C.steps[f.k].i); if ((C.done || y.i < now) && Math.abs(f.box[0] - y.plan) > 1.5 && !F.parts.some(p => C.steps[p.k].i > y.i) && !s.extras.some(e => e.i > tr.end)) ko++; if (f.next && f.next.length !== f.box.length - 1) ko++; }); }
    eq('récap : le film et la page du projet d\'accord', [n > 1500, own > 300, cut, ko].join(), 'true,true,0,0'); }
  { const s = base({ budget: 60000, adv: { life: 'share', big: 'day', real: 1 } }, [['2026-12-10', -2400, 'Musée']], use), F = E.tripFilm(s, s.trips[0], t, E.tripRecap(s, s.trips[0], t));
    eq('récap : le film, prévu puis ce que laisse chaque jour', [F.box.map(Math.round), F.days.map(x => Math.round(x.left)), Math.round(F.days[0].next[0])].join(' '), '10000,10000,10000,10000,10000,10000 7746,6127,11126,12491,20425,42242 11549'); }
};
