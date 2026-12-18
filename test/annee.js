/* Tests de src/calc/annee.js : « Votre année ». Année affichée et instantanés, comptes courants (premier relevé reporté, estimé),
   livrets, Bourse par enveloppe (clôtures, versements, gain hors versements), bilan (variation, meilleur mois, ordre fixe), mosaïque
   (surfaces exactes, aucun recouvrement, boîte proportionnelle au patrimoine), cycles de l'année et intérêts. */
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

  // comptes courants : dernière saisie, solde d'aujourd'hui au bout, premier relevé reporté avant lui (estimé)
  const t = d('2026-12-08'), S = E.blank(t);
  S.banks = [{ name: 'B1', balance: 150000 }, { name: 'B2', balance: 20000 }, { name: 'Cantine', balance: 3000, kind: 'wallet', out: true }];
  S.log = [
    { i: d('2026-03-10'), at: 1, banks: [{ name: 'B1', before: 0, after: 100000 }] },
    { i: d('2026-03-10'), at: 2, banks: [{ name: 'B1', before: 100000, after: 110000 }, { name: 'B2', before: 0, after: 5000 }] },
    { i: d('2026-07-02'), at: 3, banks: [{ name: 'B1', before: 110000, after: 90000 }, { name: 'B2', before: 5000, after: 8000 }] },
    { i: d('2026-08-01'), at: 4, err: true, banks: [{ name: 'B1', before: 90000, after: 1 }] }
  ];
  const BK = E.yearBanks(S, D1, t), b1 = BK.find(x => x.id === 'b:B1');
  eq('comptes : hors budget écartée', BK.map(x => x.id).join(), 'b:B1,b:B2');
  eq('comptes : B1 mois par mois', b1.v.join(), '110000,110000,110000,110000,110000,110000,110000,90000,90000,90000,90000,90000,150000');
  eq('comptes : avant le premier relevé, estimé', b1.est.slice(0, 4).join(), 'true,true,true,false');
  eq('comptes : saisie en erreur ignorée', b1.v[8], 90000);

  // livrets : solde au jour, ouverture en cours d'année
  S.savings = [{ id: 'a', type: 'livretA', name: 'Livret A', start: { i: d('2025-06-01'), v: 500000 }, ops: [{ id: 'o1', i: d('2026-04-15'), amount: 100000 }, { id: 'o2', i: d('2026-09-02'), amount: -30000 }] },
    { id: 'b', type: 'ldds', name: '', start: { i: d('2026-06-10'), v: 200000 }, ops: [] }];
  const LV = E.yearLiv(S, D1, t), la = LV[0], lb = LV[1];
  eq('livrets : versement et retrait', [la.v[0], la.v[3], la.v[4], la.v[8], la.v[9]].join(), '500000,500000,600000,600000,570000');
  eq('livrets : ouvert en juin', [lb.v[5], lb.v[6], lb.l].join(), '0,200000,LDDS');
  eq('livrets : unités de compte ajoutées', E.yearLiv(S, D1, t, (a, i) => a.id === 'b' ? 100 : 0)[1].v[12], 200100);
  eq('livrets : versé net de l\'année', E.yearSaved(S, 2026, t), 70000);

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
  const items = BK.concat(LV, IV.items), B = E.yearBook(items, D1);
  eq('bilan : départ et arrivée', [B.start, B.end].join(), [110000 + 5000 + 500000 + 18000, 150000 + 20000 + 570000 + 200000 + 195000 + 18000].join());
  eq('bilan : comptes estimés au départ', [B.est, iso(D1[B.from])].join(), 'true,2026-03-31');
  eq('bilan : meilleur mois (juin : ouverture du LDDS et achat)', iso(B.best.i), '2026-06-30');
  eq('bilan : ordre des familles', B.groups.join(), 'liv,inv,cpt');
  eq('bilan : ordre des comptes', B.order.map(x => x.id).join(), 's:a,s:b,e:PEA,e:Compte-titres,b:B1,b:B2');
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
  eq('mosaïque : familles groupées', M.rects.map(r => r.g).join(), 'liv,liv,inv,inv,cpt,cpt');
  const M0 = E.mosaic(B, 0, 1.3);
  eq('mosaïque : boîte proportionnelle au patrimoine', r2(M0.scale * M0.scale), r2(B.pos[0] / B.max));
  eq('mosaïque : un compte vide n\'a pas de bloc', M0.rects.some(r => r.id === 's:b'), false);
  eq('mosaïque : vide', E.mosaic(E.yearBook([], D1), 0, 1).rects.length, 0);

  // cycles de l'année : paies le 27 (liste), saisies avant et en fin de chaque cycle
  const C = E.blank(t); C.banks = [{ name: 'B1', balance: 100000 }]; C.pay = { day: 27, salary: 200000, list: [] };
  for (let m = 0; m < 12; m++) C.pay.list.push({ i: E.monthDay(2026, m, 27), amount: 200000 });
  C.pay.list.unshift({ i: d('2025-12-27'), amount: 200000 });
  C.log = []; for (let m = 0; m < 12; m++) { const p = E.monthDay(2026, m, 27); C.log.push({ i: p - 2, at: m * 2, banks: [], after: 50000 + m * 1000 }); C.log.push({ i: p - 1, at: m * 2 + 1, banks: [], after: 60000 + m * 1000 }); }
  const CY = E.yearCycles(C, 2026, t);
  eq('cycles : ceux de l\'année, finis', [CY.length, iso(CY[0].start), iso(CY[CY.length - 1].start)].join(), '10,2026-01-27,2026-10-27');
  eq('cycles : gardé (fin − avant la paie)', CY[0].kept, 60000 + 1000 - 60000);
  eq('cycles : sans saisie, rien de gardé', E.yearCycles(E.blank(t), 2026, t).filter(c => c.kept != null).length, 0);

  // intérêts : Livret A à 1,5 % (taux du moment), versés le 31 décembre
  const I = E.yearInterest(S, 2026, t);
  eq('intérêts : un par livret', I.by.length, 2);
  eq('intérêts : acquis ≤ total', I.acq <= I.total && I.total > 0, true);
};
