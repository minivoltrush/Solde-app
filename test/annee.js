/* Tests de src/calc/annee.js : « Votre année ». Année affichée et instantanés, livrets, Bourse par enveloppe (clôtures, versements, gain hors versements), bilan (variation, meilleur mois, ordre fixe), mosaïque
   (surfaces exactes, aucun recouvrement, boîte proportionnelle au patrimoine), intérêts, et d'où vient la hausse (comptes ajoutés en route, espèces, dividendes, unités de compte). Les comptes courants n'en sont pas. */
module.exports = function (E, eq) {
  const d = x => E.toDay(x), iso = i => E.iso(i), r2 = v => v == null ? null : Math.round(v * 100) / 100;

  // l'année du récap et ses instantanés
  eq('année : en décembre, l\'année en cours', E.yearOf(d('2026-12-08')), 2026);
  eq('année : en janvier, l\'année finie', E.yearOf(d('2027-01-10')), 2026);
  eq('année : en juin, l\'année en cours', E.yearOf(d('2026-06-15')), 2026);
  eq('année : mise en avant en décembre et janvier', [d('2026-12-01'), d('2027-01-31'), d('2027-02-01'), d('2026-11-30')].map(E.yearFresh).join(), 'true,true,false,false');
  const D1 = E.yearDays(2026, d('2026-12-08'));
  eq('année : instantanés jusqu\'à aujourd\'hui', [D1.length, iso(D1[0]), iso(D1[1]), iso(D1[2]), iso(D1[11]), iso(D1[12])].join(), '13,2025-12-31,2026-01-31,2026-02-28,2026-11-30,2026-12-08');
  const D2 = E.yearDays(2026, d('2027-01-10'));
  eq('année finie : douze fins de mois', [D2.length, iso(D2[12])].join(), '13,2026-12-31');
  eq('année : un jour de fin de mois', E.yearDays(2026, d('2026-05-31')).map(iso).slice(-2).join(), '2026-04-30,2026-05-31');
  eq('année : le 1er janvier', E.yearDays(2026, d('2026-01-01')).map(iso).join(), '2025-12-31,2026-01-01');

  const t = d('2026-12-08'), S = E.blank(t);

  // livrets : solde au jour, ouverture en cours d'année
  S.savings = [{ id: 'a', type: 'livretA', name: 'Livret A', start: { i: d('2025-06-01'), v: 500000 }, ops: [{ id: 'o1', i: d('2026-04-15'), amount: 100000 }, { id: 'o2', i: d('2026-09-02'), amount: -30000 }] },
    { id: 'b', type: 'ldds', name: '', start: { i: d('2026-06-10'), v: 200000 }, ops: [] }];
  const LV = E.yearLiv(S, D1, t), la = LV[0], lb = LV[1];
  eq('livrets : versement et retrait', [la.v[0], la.v[3], la.v[4], la.v[8], la.v[9]].join(), '500000,500000,600000,600000,570000');
  eq('livrets : ouvert en juin', [lb.v[5], lb.v[6], lb.l].join(), '0,200000,LDDS');
  eq('livrets : unités de compte ajoutées', E.yearLiv(S, D1, t, (a, i) => a.id === 'b' ? 100 : 0)[1].v[12], 200100);

  // Bourse : 10 parts achetées le 5 février à 100, 5 de plus le 1er juin à 120 ; clôtures 100 → 130 ; une ligne en dollars sans ordres
  const ser = (from, to, f, cur) => { const s = { d: [], c: [], cur: cur || 'EUR' }; for (let i = from; i <= to; i++) { if ((i + 3) % 7 > 4) continue; s.d.push(i); s.c.push(f(i)); } return s; };
  const j0 = d('2025-12-01'), CL = { ETF: ser(j0, t, i => i < d('2026-06-01') ? 100 : i < d('2026-10-01') ? 120 : 130), US: ser(j0, t, () => 50, 'USD') };
  S.invest.holdings = [
    { sym: 'ETF', env: 'PEA', orders: [{ i: d('2026-02-05'), side: 'buy', qty: 10, price: 100 }, { i: d('2026-06-01'), side: 'buy', qty: 5, price: 120 }] },
    { sym: 'US', env: 'CTO', qty: 4, pru: 40, pruCur: 'USD' },
    { sym: 'UC', avId: 'z', qty: 3, unlisted: { price: 10 } }
  ];
  const fx = c => c === 'USD' ? 0.9 : c === 'EUR' ? 1 : null, envOf = h => h.env === 'CTO' ? 'Compte-titres' : h.env;
  const IV = E.yearInv(S, D1, CL, fx, envOf, () => 0), pea = IV.items.find(x => x.env === 'PEA'), cto = IV.items.find(x => x.env === 'Compte-titres');
  eq('Bourse : enveloppes (UC d\'assurance vie à part)', IV.items.map(x => x.id).sort().join(), 'e:Compte-titres,e:PEA');
  eq('Bourse : PEA mois par mois', [pea.v[0], pea.v[1], pea.v[2], pea.v[5], pea.v[6], pea.v[10], pea.v[12]].join(), '0,0,100000,100000,180000,195000,195000');
  eq('Bourse : ligne en dollars, change du jour', cto.v[0], 18000);
  eq('Bourse : versements de l\'année', IV.flows.map(f => iso(f.i) + ' ' + f.a).join(), '2026-02-05 100000,2026-06-01 60000');
  eq('Bourse : versé net au bout', IV.inv[12] - IV.inv[0], 160000);
  const G = E.dietz(pea.v[0] + cto.v[0], pea.v[12] + cto.v[12], IV.flows, D1[0], D1[12]);
  eq('Bourse : gain hors versements', G.gain, 35000);
  eq('Dietz : versement à mi-chemin', JSON.stringify(Object.assign({}, E.dietz(100000, 130000, [{ i: 50, a: 20000 }], 0, 100), { pct: r2(E.dietz(100000, 130000, [{ i: 50, a: 20000 }], 0, 100).pct) })), '{"gain":10000,"net":20000,"pct":9.09}');
  eq('Dietz : rien au départ, tout versé au dernier jour', E.dietz(0, 5000, [{ i: 100, a: 5000 }], 0, 100).pct, null);

  // bilan : variation, meilleur mois, ordre fixe (familles, puis le plus gros au bout)
  const items = LV.concat(IV.items), B = E.yearBook(items, D1);
  eq('bilan : départ et arrivée', [B.start, B.end].join(), [500000 + 18000, 570000 + 200000 + 195000 + 18000].join());
  eq('bilan : meilleur mois (juin : ouverture du LDDS et achat)', iso(B.best.i), '2026-06-30');
  eq('bilan : ordre des familles', B.groups.join(), 'liv,inv');
  eq('bilan : ordre des comptes', B.order.map(x => x.id).join(), 's:a,s:b,e:PEA,e:Compte-titres');
  eq('bilan : ce qui a le plus bougé', B.grow.slice(0, 2).map(x => x.id + ' ' + x.d).join(), 's:b 200000,e:PEA 195000');

  // squarified : l'exemple de l'article (6, 6, 4, 3, 2, 2, 1 dans 6 × 4)
  const Q = E.squarify([6, 6, 4, 3, 2, 2, 1].map((v, k) => ({ id: k, v })), 0, 0, 6, 4);
  eq('mosaïque : première colonne', Q.slice(0, 2).map(r => [r.x, r.y, r.w, r.h].map(r2).join(' ')).join(' | '), '0 0 3 2 | 0 2 3 2');
  eq('mosaïque : surfaces exactes', Q.map(r => r2(r.w * r.h)).join(), '6,6,4,3,2,2,1');
  const inside = R => R.every(r => r.x >= -1e-9 && r.y >= -1e-9 && r.x + r.w <= 1 + 1e-9 && r.y + r.h <= 1 + 1e-9);
  const apart = R => R.every((a, i) => R.every((b, j) => i >= j || a.x + a.w <= b.x + 1e-9 || b.x + b.w <= a.x + 1e-9 || a.y + a.h <= b.y + 1e-9 || b.y + b.h <= a.y + 1e-9));
  const M = E.mosaic(B, 12, 1.3), sumV = items.reduce((s, x) => s + Math.max(0, x.v[12]), 0);
  eq('mosaïque : dans la boîte, sans recouvrement', inside(M.rects) && apart(M.rects), true);
  eq('mosaïque : surface de chaque compte', M.rects.every(r => Math.abs(r.w * r.h - Math.max(0, items.find(x => x.id === r.id).v[12]) / sumV) < 1e-9), true);
  eq('mosaïque : familles groupées', M.rects.map(r => r.g).join(), 'liv,liv,inv,inv');
  const M0 = E.mosaic(B, 0, 1.3);
  eq('mosaïque : boîte proportionnelle au patrimoine', r2(M0.scale * M0.scale), r2(B.pos[0] / B.max));
  eq('mosaïque : un compte vide n\'a pas de bloc', M0.rects.some(r => r.id === 's:b'), false);
  eq('mosaïque : vide', E.mosaic(E.yearBook([], D1), 0, 1).rects.length, 0);

  // intérêts : Livret A à 1,5 % (taux du moment), versés le 31 décembre
  const I = E.yearInterest(S, 2026, t);
  eq('intérêts : un par livret', I.by.length, 2);
  eq('intérêts : acquis ≤ total', I.acq <= I.total && I.total > 0, true);

  // rien n'était suivi avant : l'année part du premier jour connu
  eq('année : depuis le premier jour connu', E.yearDays(2026, t, d('2026-05-12')).map(iso).join(), '2026-05-12,2026-05-31,2026-06-30,2026-07-31,2026-08-31,2026-09-30,2026-10-31,2026-11-30,2026-12-08');
  eq('année : connu depuis l\'an dernier, le 1er janvier', iso(E.yearDays(2026, t, d('2025-03-01'))[0]), '2025-12-31');
  eq('année : connu depuis aujourd\'hui, deux instantanés quand même', E.yearDays(2026, t, t).map(iso).join(), '2026-12-07,2026-12-08');

  // un livret ajouté à Solde en juin avec 2 000 € : s'il existait déjà, il n'a rien fait gagner ; ouvert avec votre argent, c'est un versement
  const own = (b, X, CH) => E.yearOwn(X || S, b, CH), known = (b, X, CH) => E.yearLiv(X || S, D1, t, null, { own: a => own(a, X, CH) }).find(x => x.id === 's:' + b.id), lA = S.savings[0], lB = S.savings[1];
  eq('livret ajouté : il existait, sa valeur d\'avant est la même', [own(lB), known(lB).v[0], known(lB).v[12], known(lB).back, iso(known(lB).from)].join(), 'false,200000,200000,true,2026-06-10');
  eq('livret suivi depuis l\'an dernier : rien à reprendre', [known(lA).from, known(lA).back].join(), ',');
  { const X = E.copy(S); X.savings[0].ops.push({ id: 'o3', i: d('2026-06-09'), amount: -200000 }); eq('livret ouvert avec l\'argent d\'un autre', [own(lB, X), known(lB, X).v[0]].join(), 'true,0'); }
  { const X = E.copy(S); X.extras = [{ id: 'v', i: d('2026-06-10'), amount: -200000, label: 'Ouverture du LDDS' }]; eq('livret ouvert : une opération le dit', own(lB, X), true); }
  { const CH = tot => [{ tot, prev: { l: { i: d('2026-06-08') } }, l: { i: d('2026-06-12') } }]; eq('livret ouvert : le compte courant a baissé d\'autant, sans explication', [-203500, -120000, -3000, 200000].map(v => own(lB, S, CH(v))).join(), 'true,false,false,false');
    eq('livret ouvert : une baisse deux mois plus tard n\'a rien à voir', own(lB, S, [{ tot: -200000, prev: { l: { i: d('2026-08-08') } }, l: { i: d('2026-08-12') } }]), false); }
  { const X = E.copy(S); X.savings[1].start.v = 0; eq('livret parti de zéro', [own(X.savings[1], X), known(X.savings[1], X).v[0]].join(), 'true,0'); }

  // d'où vient la hausse : la somme fait la variation au centime
  { const X = E.copy(S), CM = Object.assign({}, CL); X.savings[0].ops.push({ id: 'i1', i: d('2025-12-31'), amount: 9000, label: 'Intérêts 2025' }, { id: 'i2', i: d('2026-01-01'), amount: 1234, label: 'Intérêts versés' });
    X.savings.push({ id: 'c', type: 'av', name: 'Contrat', start: { i: d('2025-02-01'), v: 100000 }, ops: [{ id: 'z', i: d('2026-03-03'), amount: -50000 }] }); X.invest.holdings[2] = { sym: 'UC', avId: 'c', unlisted: { price: 10 }, orders: [{ i: d('2026-03-03'), side: 'buy', qty: 60, price: 8 }] };
    const A = { id: 'p', env: 'PEA' }, U = { id: 'u', env: 'Compte-titres' }; X.invest.accounts = [A, U]; X.invest.holdings[0].acc = 'p'; X.invest.holdings[1].acc = 'u';
    A.cash = 5000; A.cashI = d('2026-07-01'); U.dep = 30000; X.invest.divs = [{ id: 'd1', acc: 'p', sym: 'ETF', i: d('2026-04-01'), a: 700 }, { id: 'd2', acc: 'p', sym: 'ETF', i: d('2026-09-01'), a: 900 }, { id: 'd3', acc: 'u', sym: 'US', i: d('2026-05-01'), a: 400 }, { id: 'd4', acc: '', sym: 'US', i: d('2026-05-01'), a: 9999 }];
    X.moves = [{ id: 'm', from: 'cc:b', to: 'i:p', amount: 20000, i: d('2026-08-10'), t: 1 }];
    const ords = a => X.invest.holdings.filter(h => h.acc === a.id).flatMap(h => (h.orders || []).map(o => ({ i: o.i, at: 0, a: -Math.round(o.qty * o.price * 100) }))), C = E.yearCash(X, D1, t, ords), cp = C.find(x => x.acc === 'p'), cu = C.find(x => x.acc === 'u');
    eq('espèces : saisies en juillet, tenues pour égales avant, au dividende près', [cp.v[0], cp.v[4], cp.v[6], cp.v[8], cp.v[9]].join(), '4300,5000,5000,25000,25900');
    eq('espèces : versements déclarés sans date, tenues pour égales, au dividende près', [cu.v[0], cu.v[5], cu.v[12]].join(), '30000,30400,30400');
    const put = (a, i) => a.id === 'c' ? Math.round(E.position(X.invest.holdings[2], i, 1).investedE * 100) : 0, uc = (a, i) => a.id === 'c' ? Math.round(E.position(X.invest.holdings[2], i, 1).qty * 1000) : 0;
    const LX = E.yearLiv(X, D1, t, uc, { own: a => E.yearOwn(X, a), put }), VX = E.yearInv(X, D1, CM, fx, envOf, () => 0, C), all = E.yearMarket(X, LX.concat(VX.items, [{ id: 'col', g: 'col', l: 'Collection', v: D1.map((_, k) => 1000 + k * 10) }]), D1), BX = E.yearBook(all, D1), R = E.yearRise(BX), pe = all.find(x => x.env === 'PEA'), ct = all.find(x => x.env === 'Compte-titres');
    eq('hausse : la somme fait la variation', R.start + R.liv + R.inv + R.int + R.mk + R.col, R.end); eq('hausse : vos versements, puis le reste', [R.put + R.own === R.end - R.start, R.put === R.liv + R.inv].join(), 'true,true');
    eq('hausse : les intérêts versés cette année seulement', R.int, 1234);
    eq('hausse : la Bourse sans les versements, dividendes compris', [pe.mk, pe.div, ct.mk, ct.div].join(), [195000 - 160000 + 1600, 1600, 400, 400].join());
    eq('hausse : les espèces font partie du compte', [VX.items.find(x => x.env === 'PEA').v[12], VX.lines[12]].join(), [195000 + 25900, 195000 + 18000].join());
    eq('hausse : unités de compte, payées 480 €, valant 600 €', all.find(x => x.id === 's:c').mk, 12000);
    eq('hausse : livrets, versé moins retiré', R.liv, 100000 - 30000 - 50000 + 48000); eq('hausse : Bourse, ordres et virement', R.inv, 160000 + 20000); eq('hausse : collection', R.col, 120); }
};
