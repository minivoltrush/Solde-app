/* Tests de src/calc/bourse-semaine.js : « Votre semaine en Bourse ». Semaine affichée selon le jour et l'heure, gain de chaque séance
   (un achat n'est pas un gain), rendement pondéré par le temps, change et son effet, indices, 52 semaines (série, plus fort depuis,
   semaine type, plus haut, depuis janvier), gestes, et le chiffre marquant refait par l'app (wrapCalc). */
module.exports = function (E, eq) {
  const d = x => E.toDay(x), mon = d('2026-12-07'), fri = mon + 4, r2 = v => v == null ? null : Math.round(v * 100) / 100;
  /* série de jours ouvrés de from à to, cours donné par f(jour) (null : pas de séance) */
  const ser = (from, to, f, cur) => { const s = { d: [], c: [], cur: cur || 'EUR' }; for (let i = from; i <= to; i++) { if ((i + 3) % 7 > 4) continue; const v = f(i); if (v != null) { s.d.push(i); s.c.push(v); } } return s; };
  const wk = (P, base) => i => i < mon - 2 ? base : P[i - mon] != null ? P[i - mon] : base; /* jours de la semaine : P[0] lundi … P[4] vendredi */

  // semaine affichée : la précédente jusqu'au vendredi 17 h 35, puis celle en cours jusqu'au dimanche
  eq('wrap : vendredi avant la clôture', E.wrapMon(fri, false), mon - 7);
  eq('wrap : vendredi après la clôture', E.wrapMon(fri, true), mon);
  eq('wrap : samedi', E.wrapMon(fri + 1, false), mon);
  eq('wrap : dimanche', E.wrapMon(fri + 2, false), mon);
  eq('wrap : lundi suivant', E.wrapMon(mon + 7, false), mon);
  eq('wrap : mercredi', E.wrapMon(mon + 2, true), mon - 7);
  eq('change : paires', JSON.stringify([E.fxPair('EUR'), E.fxPair('USD'), E.fxPair('GBp')]), '[null,["USDEUR=X",1],["GBPEUR=X",0.01]]');

  // une ligne en euros sans ordres : 10 titres, 100 → 101, 102, 100, 103, 104
  const S = E.blank(fri); S.daily = { on: true, amount: 2000 };
  S.invest.holdings = [{ sym: 'AAA.PA', name: 'Monde', qty: 10, pru: 80 }];
  const CL = { 'AAA.PA': ser(mon - 400, fri, wk([101, 102, 100, 103, 104], 100)) };
  let w = E.bourseWeek(S, fri, CL, { after: true });
  eq('semaine : lundi', w.mon, mon);
  eq('semaine : gain', r2(w.eur), 40);
  eq('semaine : %', r2(w.pct), 4);
  eq('semaine : jours', w.days.map(y => r2(y.g)).join(), '10,10,-20,30,10');
  eq('semaine : cumul du vendredi', r2(w.days[4].cum), 4);
  eq('semaine : meilleur et pire jour', [w.best.d - mon, w.worst.d - mon].join(), '3,2');
  eq('semaine : ligne', JSON.stringify(w.lines.map(y => [y.sym, r2(y.eur), r2(y.pct), r2(y.val), r2(y.w)])), '[["AAA.PA",40,4,1040,100]]');
  eq('semaine : budget quotidien', r2(w.budget), 2);
  eq('semaine : pas de change', w.fx, null);
  eq('semaine : jeudi, la semaine d\'avant', E.bourseWeek(S, fri - 1, CL, {}).mon, mon - 7);
  eq('semaine : vendredi à midi, jours à venir', E.bourseWeek(S, mon + 2, CL, { mon }).days.filter(y => y.future).length, 2);

  // un achat le mercredi (10 titres à 100,50 €, 1 € de frais, clôture 100) : pas un gain, seulement l'écart à la clôture
  const S2 = E.copy(S); S2.invest.holdings = [{ sym: 'AAA.PA', name: 'Monde', qty: 0, orders: [{ id: 'o1', i: mon - 200, side: 'buy', qty: 10, price: 90, fees: 0 }, { id: 'o2', i: mon + 2, side: 'buy', qty: 10, price: 100.5, fees: 1 }] }];
  w = E.bourseWeek(S2, fri, CL, { after: true });
  eq('achat : gains des jours', w.days.map(y => r2(y.g)).join(), '10,10,-26,60,20');
  eq('achat : gain de la semaine', r2(w.eur), 74);
  const twr = (1 + 10 / 1000) * (1 + 10 / 1010) * (1 - 26 / 2026) * (1 + 60 / 2000) * (1 + 20 / 2060) - 1;
  eq('achat : rendement pondéré par le temps', r2(w.pct), r2(twr * 100));
  eq('achat : geste', JSON.stringify(w.orders.map(o => [o.side, o.qty, r2(o.eur)])), '[["buy",10,1006]]');
  // une vente le jeudi de 5 titres à 103,50 € (clôture 103), 1 € de frais
  S2.invest.holdings[0].orders.push({ id: 'o3', i: mon + 3, side: 'sell', qty: 5, price: 103.5, fees: 1 });
  w = E.bourseWeek(S2, fri, CL, { after: true });
  eq('vente : gain du jeudi', r2(w.days[3].g), r2(60 + 5 * 0.5 - 1));
  eq('vente : gain du vendredi', r2(w.days[4].g), 15);

  // une ligne en dollars, avec la série du change : gain en euros et effet du change
  const S3 = E.copy(S); S3.invest.holdings.push({ sym: 'BBB', name: 'Tech', qty: 2, pru: 150 });
  const CL3 = Object.assign({}, CL, { BBB: ser(mon - 400, fri, wk([200, 200, 210, 210, 205], 200), 'USD'), 'USDEUR=X': ser(mon - 400, fri, wk([0.90, 0.91, 0.91, 0.92, 0.92], 0.90)),
    '^FCHI': ser(mon - 400, fri, wk([7050, 7080, 7000, 7100, 7140], 7000)), '^GSPC': ser(mon - 400, mon - 3, () => 6000) });
  w = E.bourseWeek(S3, fri, CL3, { after: true, idx: [['^FCHI', 'CAC 40'], ['^GSPC', 'S&P 500']] });
  eq('dollars : gain de la semaine', r2(w.eur), 57.2);
  eq('dollars : effet du change', r2(w.fx), 8.2);
  eq('dollars : jours', w.days.map(y => r2(y.g)).join(), '10,14,-1.8,34.2,0.8');
  eq('dollars : podium', w.lines.map(y => y.sym + ' ' + r2(y.eur)).join(), 'AAA.PA 40,BBB 17.2');
  eq('dollars : cours de la ligne, en dollars', r2(w.lines[1].pct), 2.5);
  eq('indices : série arrêtée écartée', JSON.stringify(w.idx.map(x => [x.label, r2(x.pct)])), '[["CAC 40",2]]');
  // sans série de change : le taux du jour, pas d'effet du change
  delete CL3['USDEUR=X']; w = E.bourseWeek(S3, fri, CL3, { after: true, fx: c => c === 'USD' ? 0.9 : null });
  eq('sans série de change : taux du jour', r2(w.eur), r2(40 + 2 * 5 * 0.9));
  eq('sans série de change : effet inconnu', w.fx, null);
  eq('sans aucun taux : ligne écartée', E.bourseWeek(S3, fri, CL3, { after: true }).lines.length, 1);

  // jour férié d'une place : pas de séance, la veille vaut jusqu'au lendemain
  const CLh = { 'AAA.PA': ser(mon - 400, fri, i => i === mon + 2 ? null : wk([101, 102, 100, 103, 104], 100)(i)) };
  w = E.bourseWeek(S, fri, CLh, { after: true });
  eq('férié : jour fermé', w.days[2].open, false);
  eq('férié : gains', w.days.map(y => r2(y.g)).join(), '10,10,0,10,10');

  // 52 semaines : une variation par semaine, le lundi ; la semaine du récap +3 %, une de +3,5 % il y a 11 semaines, trois hausses avant
  const from = mon - 51 * 7, R = []; for (let j = 0; j < 52; j++) R.push(j % 2 ? -1 : 1);
  R[40] = 3.5; R[49] = 0.5; R[50] = 0.2; R[51] = 3;
  const lvl = [100]; R.forEach(x => lvl.push(lvl[lvl.length - 1] * (1 + x / 100)));
  const CLy = { 'AAA.PA': ser(mon - 400, fri, i => i < from ? 100 : lvl[Math.floor((i - from) / 7) + 1]) };
  w = E.bourseWeek(S, fri, CLy, { after: true });
  eq('recul : 52 semaines', w.weeks.length, 52);
  eq('recul : semaine', r2(w.pct), 3);
  eq('recul : série de hausses', w.streak, 4);
  eq('recul : plus forte depuis', w.since, 11);
  eq('recul : semaine agitée', w.mood, 'agitée');
  eq('recul : semaine type', r2(w.med), 1);
  let hi = 100; lvl.forEach(v => { hi = Math.max(hi, v); });
  eq('recul : écart au plus haut', r2(w.dist), r2((lvl[52] / hi - 1) * 100));
  const y0 = d('2026-01-01'); let yt = 1; R.forEach((x, j) => { if (from + j * 7 >= y0) yt *= 1 + x / 100; });
  eq('recul : depuis janvier', r2(w.ytd), r2((yt - 1) * 100));

  // gestes : investissement programmé et cap fiscal à venir
  const S4 = E.copy(S); S4.monthly = [{ id: 'pp', day: 15, amount: -11000, label: 'PEA', on: true, from: 0, dest: 'i:a1' }];
  S4.invest.accounts = [{ id: 'a1', env: 'PEA', bank: 'Banque', open: E.monthDay(2021, 11, 20) }];
  w = E.bourseWeek(S4, fri, CL, { after: true });
  eq('gestes : prochain investissement', w.prog && [w.prog.a, E.iso(w.prog.next)].join(), '11000,2026-12-15');
  eq('gestes : cap des 5 ans', JSON.stringify(w.fisc.map(x => [x.env, E.iso(x.at), x.done])), '[["PEA","2026-12-20",false]]');
  // pas de ligne détenue cette semaine
  eq('vide', E.bourseWeek(E.blank(fri), fri, CL, { after: true }).empty, true);

  // les faits et le chiffre marquant refait par l'app
  w = E.bourseWeek(S3, fri, Object.assign({}, CL3, { 'USDEUR=X': ser(mon - 400, fri, wk([0.90, 0.91, 0.91, 0.92, 0.92], 0.90)) }), { after: true, idx: [['^FCHI', 'CAC 40']] });
  const { F, names } = E.wrapFacts(w);
  eq('faits : semaine', [F.semaine_eur, F.effet_change_eur, F.cac40_pct, F.budget_quotidien_eur, names.ligne1, F.ligne1_eur].join(), '57.2,8.2,2,20,Monde,40');
  eq('chiffre : jours de budget', r2(E.wrapCalc('semaine_eur / budget_quotidien_eur', F)), 2.86);
  eq('chiffre : × et ÷', r2(E.wrapCalc('(ligne1_eur + ligne2_eur) × 2 ÷ 4', F)), 28.6);
  eq('chiffre : signe moins', E.wrapCalc('−semaine_eur', F), -57.2);
  eq('chiffre : sans fait refusé', E.wrapCalc('40 / 2', F), null);
  eq('chiffre : nombre inventé refusé', E.wrapCalc('semaine_eur / 3.5', F), null);
  eq('chiffre : nom inconnu refusé', E.wrapCalc('alert(semaine_eur)', F), null);
  eq('chiffre : propriété héritée refusée', E.wrapCalc('constructor + semaine_eur', F), null);
  eq('chiffre : calcul incomplet refusé', E.wrapCalc('semaine_eur /', F), null);
  eq('chiffre : division par zéro refusée', E.wrapCalc('semaine_eur / (cac40_pct - 2)', F), null);
};
