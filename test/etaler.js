/* Tests de src/calc/etaler.js : étaler une dépense (ici des courses). Parts au centime, historique, budget de la semaine, prévision ; tout ce qui suit l'argent
   (budget de la paie, mesure entre deux jours, âge de l'argent) ne bouge pas ; option coupée, rien ne change. */
module.exports = function (E, eq) {
  const TZ = process.env.TZ; process.env.TZ = 'Europe/Paris';
  const makeHistory = require('../src/calc/history.js'), d = x => E.toDay(x), ts = (i, h) => new Date(E.iso(i) + 'T' + String(h).padStart(2, '0') + ':00:00').getTime(), J = JSON.stringify;
  let S = null, today = 0, nowTs = 0; const H = makeHistory(E, () => S, () => today, { now: () => nowTs }), run = (st, t, h, f) => { S = st; today = t; nowTs = ts(t, h); H.clear(); return f(); };
  /* 20 € par jour, paie le 28, un loyer le 5 ; compte à 1 500 € le soir de D0 */
  const D0 = d('2026-11-29'), base = () => { const s = E.blank(D0); s.settings.workdays = false; s.settings.hAct = [8, 22]; s.settings.etale = true; s.banks = [{ id: 'b1', name: 'LCL', balance: 150000 }]; s.anchor = D0; s.daily = { on: true, amount: 2000 };
    s.pay = { day: 28, salary: 200000, list: [{ i: d('2026-11-28'), amount: 200000 }], status: '' }; s.monthly = [{ id: 'lo', day: 5, amount: -60000, label: 'Loyer', on: true, from: 0 }];
    s.log = [{ i: D0 - 3, at: ts(D0 - 3, 22), after: 20000, banks: [{ name: 'LCL', before: 20000, after: 20000 }], done: [], pass: [] }, { i: D0, at: ts(D0, 22), after: 150000, banks: [{ name: 'LCL', before: 20000, after: 150000 }], done: [], pass: [{ l: 'Salaire', a: 200000, k: 'paie' }], note: '' }]; return s; };
  /* mises à jour L : [[jour, heure, dépensé depuis la précédente]] ; les opérations passent à leur jour */
  const go = (s, L) => { L.forEach(([i, h, out]) => { const o = E.ops(s, s.anchor, i).filter(x => x.kind !== 'voyage').reduce((t, x) => t + x.amount, 0); s = E.update(s, i, { b1: E.total(s) + o - out }, [], [], null, ts(i, h)); }); return s; };
  const put = (s, i, h, a, n, at) => { const x = E.copy(s); x.spr = (x.spr || []).concat({ id: 's' + (x.spr || []).length, i, a, n, at: at || ts(i, h) }); return x; }, off = s => { const x = E.copy(s); x.settings.etale = false; return x; };
  const D1 = D0 + 1;

  /* les parts */
  { const s = put(base(), D1, 22, 8400, 7), P = x => E.sprDays(s, x).map(y => y.a), t = L => L.reduce((a, b) => a + b, 0);
    eq('étaler : 84 € sur 7 jours, 12 € par jour', P(s.spr[0]).join(), '1200,1200,1200,1200,1200,1200,1200');
    eq('étaler : la somme des parts fait le montant au centime, de 2 à 14 jours', [2, 3, 5, 6, 7, 9, 11, 13, 14].filter(n => t(P({ id: 'z', i: D1, a: 10001, n, at: 0 })) !== 10001).length, 0);
    eq('étaler : la part de chaque jour, rien avant ni après', [D0, D1, D1 + 6, D1 + 7, D1 + 400].map(i => E.sprAt(s, i)).join(), '0,1200,1200,0,0');
    eq('étaler : ce que le jour coûtera encore', [D1 + 1, D1 + 6, D1 + 7].map(i => E.dayCash(s, i)).join(), '800,800,2000');
    eq('étaler : en cours, jusqu\'au dernier jour', [D1, D1 + 6, D1 + 7].map(i => E.sprLive(s, i).length).join(), '1,1,0');
    const s2 = put(s, D1 + 2, 22, 30000, 2); eq('étaler : une part plus grosse que le jour ne rend rien', [E.sprAt(s2, D1 + 2), E.dayCash(s2, D1 + 2)].join(), '16200,0'); }
  /* un projet qui remplace le quotidien : ses jours n'en prennent pas, la suite se décale */
  { const s = put(base(), D1, 22, 8400, 7); s.trips = [{ id: 'v', name: 'Week-end', start: D1 + 2, end: D1 + 3, budget: 20000 }];
    eq('étaler : les jours d\'un projet sautés', E.sprDays(s, s.spr[0]).map(x => x.i - D1).join(), '0,1,4,5,6,7,8'); eq('étaler : rien ces jours-là', [E.sprAt(s, D1 + 2), E.sprAt(s, D1 + 8), E.dayCash(s, D1 + 2)].join(), '0,1200,0'); }
  /* payée pendant un projet : elle sort de son budget et s'étale à partir du premier jour d'après ; une fois le projet fini, rien n'a été créé ni perdu */
  [['un voyage', {}], ['une fête sur mesure', { adv: { life: 'own', per: 1500, big: 'split', real: 1 } }]].forEach(([nom, o]) => {
    const P0 = D1 + 3, P1 = D1 + 6, buy = D1 + 5, b = base(); b.trips = [Object.assign({ id: 'v', name: 'Fête', start: P0, end: P1, budget: 20000 }, o)];
    const set = (s, i, h) => run(s, i, h, () => { E.tripUsed(S, H.tripUse()); return S; }), step = (s, L) => { L.forEach(([i, h, out]) => { s = set(go(s, [[i, h, out]]), i, h); }); return s; };
    const a = step(b, [[D1, 22, 1500], [D1 + 1, 22, 2000], [D1 + 2, 22, 2000], [P0, 22, 4000], [P0 + 1, 22, 3000], [buy, 14, 9900]]), s = set(put(a, buy, 14, 8400, 7), buy, 14), rest = x => E.tripRest(x, x.trips[0]), rav = (x, i, h) => run(x, i, h, () => H.pkRav().rav);
    eq('étaler, ' + nom + ' : à partir du lendemain du projet', E.sprDays(s, s.spr[0]).map(x => x.i - P1).join(), '1,2,3,4,5,6,7'); eq('étaler, ' + nom + ' : le budget du projet retrouve ce montant', rest(s) - rest(a), 8400);
    eq('étaler, ' + nom + ' : le reste à vivre le garde de côté, au centime', rav(a, buy, 14) - rav(s, buy, 14), 8400);
    const L = [[P1, 22, 3000], [P1 + 1, 22, 800], [P1 + 2, 22, 800]], a2 = step(a, L), s2 = step(s, L); eq('étaler, ' + nom + ' : une fois fini, le même reste à vivre', rav(a2, P1 + 2, 22), rav(s2, P1 + 2, 22));
    eq('étaler, ' + nom + ' : les jours d\'après dans le prévu', run(s2, P1 + 2, 22, () => H.hChain()).slice(-2).map(c => c.ord).join(), '0,0');
    const s3 = step(s2, [3, 4, 5, 6, 7].map(k => [P1 + k, 22, 800])); eq('étaler, ' + nom + ' : à la fin, la somme fait zéro', run(s3, P1 + 7, 22, () => H.hChain()).reduce((t, c) => t + (c.spr || 0), 0), 0); });
  /* le montant proposé ramène la mise à jour au prévu */
  eq('étaler : montant proposé', [E.sprGuess(7000, 9000, 1, 7), E.sprGuess(7000, 9000, 1, 14), E.sprGuess(9500, 9000, 1, 2), E.sprGuess(300, 200, .5, 7)].join(), '8200,7500,9000,200');

  /* à la main : quelle mise à jour l'a vue partir */
  { const c = (i, i0, room, ord) => ({ i: D1 + i, i0: D1 + i0, room, ord }), P = (C, a, i) => E.sprPick({ i: D1 + (i || 0), a: a || 8400 }, C);
    eq('à la main : celle qui couvre le jour', P([c(0, -1, 9000, -7000), c(1, 0, 900, 0)]), 0); eq('à la main : pas une d\'avant', P([c(-1, -2, 9000, -7000)]), -1);
    eq('à la main : débitée deux jours plus tard', P([c(0, -1, 500, 0), c(1, 0, 900, 0), c(2, 1, 9100, -7000)]), 2); eq('à la main : pas au-delà de cinq jours', [P([c(5, 4, 9000, -7000)]), P([c(6, 5, 9000, -7000)])].join(), '0,-1');
    eq('à la main : une saisie rare qui couvre le jour, même longtemps après', P([c(12, -1, 30000, -5000)]), 0); eq('à la main : pas assez dépensé', [P([c(0, -1, 8349, -7000)]), P([c(0, -1, 8350, -7000)])].join(), '-1,0');
    eq('à la main : plusieurs, celle qui dépasse le plus', [P([c(0, -1, 9000, -300), c(1, 0, 9000, -7000), c(2, 1, 9000, -7000)]), P([])].join(), '1,-1');
    eq('à la main : une mise à jour à venir peut encore la montrer', [E.sprHope({ i: D1 }, D1 - 1, D1 + 40), E.sprHope({ i: D1 }, D1, D1 + 9), E.sprHope({ i: D1 }, D1 + 1, D1 + 5), E.sprHope({ i: D1 }, D1 + 1, D1 + 6)].join(), 'true,true,true,false');
    const s = put(base(), D1, 22, 8400, 7), w = E.copy(s); w.sprW = [{ id: 'w', i: D1, a: 5000, n: 7, t: 1 }]; eq('à la main : une dépense qui attend ne change aucun calcul', [E.sprAt(w, D1), J(E.summary(w, D1)) === J(E.summary(s, D1))].join(), '1200,true'); }

  /* l'historique : 90 € le jour des courses (dont 84 €), puis 8 € par jour ; une saisie chaque soir */
  const L7 = [[D1, 22, 9000]].concat([1, 2, 3, 4, 5, 6].map(k => [D1 + k, 22, 800])), raw = go(base(), L7), S7 = put(raw, D1, 22, 8400, 7);
  const ch = (s, t, h) => run(s, t || D1 + 6, h || 22, () => H.hChain()), ord = s => ch(s).filter(c => c.tot != null).slice(1).map(c => c.ord).join();
  eq('étaler : sans étaler, un dépassement puis six marges', ord(raw), '-7000,1200,1200,1200,1200,1200,1200');
  eq('étaler : étalées, chaque jour est dans le prévu', ord(S7), '200,0,0,0,0,0,0');
  eq('étaler : variation réelle = opérations + courses + quotidien + écart', ch(S7).filter(c => c.tot != null && c.real !== c.ops + (c.spr || 0) + c.daily + c.tot).length, 0);
  eq('étaler : sur toute la durée, rien n\'est ajouté ni retiré', ch(S7).reduce((t, c) => t + (c.spr || 0), 0), 0);
  eq('étaler : la vraie dépense reste lisible', ch(S7).filter(c => c.tot != null).slice(1).map(H.hCash).join(), '9000,800,800,800,800,800,800');
  /* où elle en est (hSprSee) : ce qu'elle a pris, ce qui reste, et les autres dépenses, dont l'écart au prévu est celui de l'historique */
  { const see = (s, t, h, k) => run(s, t, h, () => H.hSprSee(S.spr[k || 0])), f = (s, t, h) => { const V = see(s, t, h); return [V.k, V.got, V.left, V.day, V.sp, V.pr].join(); };
    const jusque = n => put(go(base(), L7.slice(0, n)), D1, 22, 8400, 7);
    eq('où elle en est : le premier soir', f(jusque(1), D1, 22), '1,1200,7200,800,600,800'); eq('où elle en est : le troisième soir', f(jusque(3), D1 + 2, 22), '3,3600,4800,800,2200,2400');
    eq('où elle en est : avant les heures actives, le jour n\'est pas commencé', [f(jusque(3), D1 + 3, 6), f(jusque(3), D1 + 3, 9)].join(' '), '3,3600,4800,800,2200,2400 4,4800,3600,800,2200,2400');
    eq('où elle en est : finie', f(S7, D1 + 9, 22), '7,8400,0,,5400,5600'); eq('où elle en est : elle a pris et prendra, au centime', [2, 5, 9, 14].filter(n => { const V = see(put(go(base(), L7.slice(0, 4)), D1, 22, 10001, n), D1 + 3, 22); return V.got + V.left !== 10001 || V.L.length !== n; }).length, 0);
    /* une dépense débitée deux jours plus tard, des saisies à toute heure, une autre dépense étalée, une semaine à un autre montant : même écart que l'historique */
    const ecart = (s, t, h) => { const V = see(s, t, h), z = V.L[V.L.length - 1].i, C = ch(s, t, h).filter(c => c.tot != null && c.prev && c.l.i >= D1); return Math.abs(V.pr - V.sp - C.reduce((x, c) => x + c.ord, 0)) <= C.length && z >= t; };
    const tard = put(go(base(), [[D1, 22, 1500], [D1 + 1, 22, 1000], [D1 + 2, 22, 9300], [D1 + 3, 22, 700]]), D1, 22, 8400, 7, ts(D1 + 2, 22)), heures = put(go(base(), [[D1, 18, 8900], [D1 + 1, 11, 700], [D1 + 2, 9, 1000], [D1 + 4, 20, 2600]]), D1, 18, 8400, 7);
    eq('où elle en est : même écart que l\'historique', [ecart(S7, D1 + 6, 22), ecart(tard, D1 + 3, 22), ecart(heures, D1 + 4, 20), ecart(put(S7, D1, 22, 500, 7), D1 + 6, 22)].join(), 'true,true,true,true');
    eq('où elle en est : l\'autre dépense étalée laisse moins', see(put(jusque(3), D1, 22, 2100, 7), D1 + 2, 22).day, 500); eq('où elle en est : plus chère que le budget', see(put(go(base(), L7.slice(0, 1)), D1, 22, 8400, 3), D1, 22).day, -800);
    /* un remboursement ne rend pas les autres dépenses négatives ; un projet saute ses jours */
    { const V = see(put(go(base(), [[D1, 22, 9000], [D1 + 1, 22, -30000]]), D1, 22, 8400, 7), D1 + 1, 22); eq('où elle en est : une rentrée inattendue compte le prévu', [V.sp, V.pr].join(), '1400,1600'); }
    { const s = jusque(1); s.trips = [{ id: 'v', name: 'Week-end', start: D1 + 1, end: D1 + 3, budget: 20000 }]; const V = see(s, D1 + 4, 22); eq('où elle en est : les jours d\'un projet sautés', [V.k, V.got, V.L.map(x => x.i - D1).join('.')].join(), '2,2400,0.4.5.6.7.8.9'); } }
  eq('étaler : option coupée, l\'historique d\'avant', J(ch(off(S7))), J(ch(raw)));
  /* saisies à d'autres heures : les parts suivent les heures actives, leur total reste juste */
  { const s = put(go(base(), [[D1, 18, 8900], [D1 + 1, 11, 700], [D1 + 2, 9, 1000], [D1 + 9, 20, 9000]]), D1, 18, 8400, 7), C = ch(s, D1 + 9, 20).filter(c => c.spr);
    eq('étaler : au fil des heures', C.map(c => c.spr).join(), [Math.round(1200 * 10 / 14) - 8400, Math.round(1200 * (1 + 3 / 14)) - Math.round(1200 * 10 / 14), Math.round(1200 * (2 + 1 / 14)) - Math.round(1200 * (1 + 3 / 14)), 8400 - Math.round(1200 * (2 + 1 / 14))].join()); eq('étaler : au fil des heures, total nul', C.reduce((t, c) => t + c.spr, 0), 0); }
  /* courses faites deux jours avant la mise à jour qui les voit ; une mise à jour plus tôt le même jour garde son écart */
  { const s = put(go(base(), [[D1, 12, 500], [D1 + 2, 22, 12000]]), D1, 0, 8400, 7, ts(D1 + 2, 22)), C = ch(s, D1 + 2, 22).filter(c => c.tot != null).slice(1);
    eq('étaler : vues plus tard, comptées depuis leur jour', C.map(c => c.spr).join(), '0,-4800'); }
  /* mise à jour marquée en erreur : la suivante voit l'argent partir */
  { const s = E.copy(S7); s.log[2].err = true; const C = ch(s).filter(c => c.tot != null).slice(1); eq('étaler : saisie en erreur, reprises à la suivante', [C[0].spr, C[0].ord, C.reduce((t, c) => t + c.spr, 0)].join(), '-6000,200,0'); }
  /* le même jour des courses et des semaines après : une saisie rare */
  { const s = put(go(base(), [[D1, 22, 9000], [D1 + 30, 22, 50000]]), D1, 22, 8400, 7), C = ch(s, D1 + 30, 22).filter(c => c.spr); eq('étaler : tout est repris par une saisie tardive', C.map(c => c.spr).join(), '-7200,7200'); }

  /* le soir des courses : la semaine, la réserve, la prévision */
  { const a = go(base(), [[D1, 18, 9000]]), s = put(a, D1, 18, 8400, 7), none = go(base(), [[D1, 18, 600 + Math.round(1200 * 10 / 14)]]), R = x => run(x, D1, 18, () => H.pkRav()), P = x => run(x, D1, 18, () => H.pocket(E.weekMon(D1)));
    const p = P(s), q = P(a), day = p.days.find(x => x.i === D1), nx = p.days.find(x => x.i === D1 + 1);
    eq('étaler : sans étaler, le budget de la semaine est dépassé', q.now < -6000, true); eq('étaler : étalées, il reste 2 € ce soir', [p.now, day.cr].join(), '200,2000');
    eq('étaler : demain n\'ajoute que 8 €', [p.next.cr, nx.pl, nx.sh].join(), '800,1200,1200');
    eq('étaler : le reste à vivre ne bouge pas', R(s).rav, R(a).rav);
    eq('étaler : la marge du reste à vivre est celle d\'un jour ordinaire', R(s).G, R(none).G); eq('étaler : sans étaler, elle baisserait de ce qui nourrit la semaine', R(none).G - R(a).G, 7000);
    eq('étaler : la réserve des jours suivants baisse des parts', R(a).F - R(s).F, 7200);
    const e = x => E.summary(x, D1).eve.v; eq('étaler : la veille de la paie, les jours suivants sont déjà nourris', e(s) - e(a), 7200);
    const M = x => { const y = E.ravSteps(x, D1 + 3); return y.saisi + y.before.reduce((t, o) => t + o.amount, 0) - y.dly - y.base; }; eq('étaler : la cascade tombe juste', [M(s), M(a)].join(), '0,0');
    eq('étaler : trois jours après, 8 € par jour estimés', E.summary(s, D1 + 3).now - E.summary(a, D1 + 3).now, 2400);
    const U = x => run(x, D1 + 1, 15, () => H.pkUnk(E.weekMon(D1)).by[D1 + 1]); eq('étaler : à confirmer, le reste du jour seulement', [U(a), U(s)].join(), '1000,400');
    const N = run(s, D1 + 1, 15, () => H.pocket(E.weekMon(D1))); eq('étaler : le lendemain sans saisie, la part est déjà comptée', [N.now, N.days.find(x => x.i === D1 + 1).sp].join(), '1000,1200');
    const mx = Math.max(...run(s, D1, 18, () => [H.pocket(E.weekMon(D1) + 7)])[0].days.map(x => x.pl)); eq('étaler : les dimanche et lundi d\'après n\'ont plus de part', mx, 0); }
  /* la durée se mesure en semaines : sur 14 jours, la semaine suivante en porte sa moitié */
  { const s = put(go(base(), [[D1, 22, 14000]]), D1, 22, 14000, 14); eq('étaler : deux semaines', [run(s, D1, 22, () => H.pocket(E.weekMon(D1))).end, run(s, D1, 22, () => H.pocket(E.weekMon(D1) + 7)).end].join(), '7000,7000'); }
  eq('étaler : la semaine finit pareil, étalées ou non, si elles y tiennent', run(S7, D1 + 6, 22, () => H.pocket(E.weekMon(D1)).end) === run(raw, D1 + 6, 22, () => H.pocket(E.weekMon(D1)).end), true);

  /* tout ce qui suit l'argent ne bouge pas */
  { const K = [[1, S7, raw], [2, put(go(base(), L7.slice(0, 3)), D1, 22, 8400, 7), go(base(), L7.slice(0, 3))], [3, put(put(go(base(), L7), D0 - 1, 22, 9000, 10, ts(D0, 22)), D1, 22, 8400, 14), go(base(), L7)]];
    K.forEach(([n, a, b]) => { const t = a.anchor, bud = s => run(s, t, 22, () => { const X = E.fluxSpan(s, t, 'cycle'); return E.budget(s, t, { day: i => i < t ? H.dlyDay(i) : E.dailyOf(s, i), real: H.hSince(X.from) }); }), A = bud(a), B = bud(b), vie = x => x.B.find(y => y.k === 'vie');
      eq('étaler : budget de la paie, la même somme déjà dépensée (' + n + ')', Math.abs(vie(A).g - vie(B).g - (n === 3 ? 3000 : 0)) <= 1, true); /* 3 : 90 € de courses payés le jour de la paie, entre deux saisies qui l'entourent : entiers dans ce cycle, au lieu de deux jours sur trois */
      if (n < 3) eq('étaler : budget de la paie, « avant » plus le libre font la veille de la paie (' + n + ')', [A.eve.before, A.eve.ok].join(), [B.eve.before, B.eve.ok].join());
      const btw = s => run(s, t, 22, () => J(H.hBetween(1, s.log.length - 1, null))), cut = x => { const y = JSON.parse(x); delete y.L; return J(y); }; eq('étaler : mesure entre deux jours, les vraies dépenses (' + n + ')', cut(btw(a)), cut(btw(b)));
      const age = s => run(s, t, 22, () => J(E.ageRun(s, H.hChain()).spends)); eq('étaler : âge de l\'argent (' + n + ')', age(a), age(b)); }); }

  /* option coupée, ou carte à débit différé : comme si la liste était vide */
  { const s = put(go(base(), [[D1, 18, 9000]]), D1, 18, 8400, 7), a = E.copy(s); delete a.spr; const all = x => run(x, D1 + 1, 15, () => J([E.summary(x, D1 + 1), H.pocket(E.weekMon(D1)), H.pkRav(), H.pkUnk(E.weekMon(D1)), E.ravSteps(x, D1 + 1)]));
    eq('étaler : option coupée, rien ne change', all(off(s)), all(off(a))); eq('étaler : aucune dépense étalée, rien ne change', all(a).replace(/"etale":true/g, ''), all(off(a)).replace(/"etale":false/g, ''));
    const c = E.copy(s); c.settings.carte = true; c.card = { on: true, from: D1, at: ts(D1, 18), day: 30, deb: 5, ops: [] }; if (E.cardOn(c)) eq('étaler : en veille avec la carte', E.sprOn(c), false); }
  process.env.TZ = TZ || ''; if (!TZ) delete process.env.TZ;
};
