/* Tests de src/calc/poches.js : les poches d'un livret. Des cas chiffrés à la main, chaque geste (créer, verser, retirer, corriger, acheter, supprimer),
   les envies reprises en poches, puis des états tirés au hasard (suite fixe) où ce qu'une poche contient tient toujours dans son prix et dans le livret. */
module.exports = function (E, eq) {
  const d = x => E.toDay(x), J = x => JSON.stringify(x), t = d('2026-12-10'), eur = v => v / 100;
  /* un livret A ouvert à 1 000 € le 1er novembre ; 100 € par mois le 5, depuis décembre ; un virement de 200 € le 20 novembre, appelé « PC » */
  const base = () => {
    const S = E.blank(t); S.settings.workdays = false; S.anchor = t; S.banks = [{ id: 'b1', name: 'Banque', balance: 90000 }]; S.pay = { day: 28, salary: 200000, list: [{ i: d('2026-11-28'), amount: 200000 }], status: '' }; S.daily = { on: true, amount: 2000 };
    S.savings = [{ id: 'la', type: 'livretA', name: 'Livret A', start: { i: d('2026-11-01'), v: 100000 }, ops: [] }, { id: 'lb', type: 'ldds', name: 'LDDS', start: { i: d('2026-11-01'), v: 30000 }, ops: [] }, { id: 'pe', type: 'pel', name: 'PEL', start: { i: d('2026-11-01'), v: 900000 }, ops: [] }];
    S.monthly = [{ id: 'ep', day: 5, amount: -10000, label: 'Épargne', on: true, from: d('2026-12-01'), dest: 'la' }]; S.moves = [{ id: 'v1', from: 'cc:b1', to: 's:la', amount: 20000, i: d('2026-11-20'), lab: 'Virement PC', t: 1 }]; return S;
  };
  const acc = (S, id) => S.savings.find(a => a.id === (id || 'la')), run = (S, i, id) => E.potRun(S, acc(S, id), i == null ? t : i), vin = (S, i) => run(S, i).L.map(x => eur(x.v)).join(), bal = (S, i, id) => E.savingAt(acc(S, id), i == null ? t : i, E.savingOps(S, acc(S, id), i == null ? t : i));
  const put = (S, x) => { const n = E.copy(S); E.potPut(n, t, Object.assign({ name: x.id, a: 80000, sav: 'la' }, x)); return n; }, S0 = base();
  eq('poches : le livret de départ', [eur(bal(S0)), J(run(S0).L), eur(run(S0).rest)].join(), '1300,[],1300');

  /* ---------- Créer, sans rien changer d'autre ---------- */
  const A = put(S0, { id: 'pc', name: 'PC', v: 30000 });
  eq('créer : ce que l\'on dit déjà de côté', [vin(A), eur(run(A).rest), J(A.pots[0].log), A.pots[0].at === t].join(), '300,1000,[{"i":' + t + ',"a":30000,"s":"la"}],true');
  { const T1 = E.copy(A); T1.moves[0].pot = 'pc'; T1.monthly[0].pots = [{ i: 0, p: 'pc' }]; const same = S => J([E.summary(S, t), E.ravSteps(S, t), bal(S), bal(S, null, 'lb'), E.project(S, t + 90).v, E.interest(acc(S), 2026, t, E.savingOps(S, acc(S), t)), E.total(S)]).replace(/,"pot":"pc"/g, '');
    eq('créer : ni le reste à vivre, ni le livret, ni la projection ne changent', [same(A) === same(S0), same(T1) === same(S0)].join(), 'true,true'); }
  eq('créer : jamais plus que son prix, ni que ce que le livret a de libre', [vin(put(S0, { id: 'x', a: 20000, v: 50000 })), vin(put(S0, { id: 'x', a: 500000, v: 500000 })), vin(put(A, { id: 'x', a: 500000, v: 500000 }))].join(' | '), '200 | 1300 | 300,1000');
  eq('créer : sans livret, elle attend', J([E.potSee(put(S0, { id: 'x', sav: null, v: 5000 }), 'x', t)].map(x => [x.acc, x.v, x.miss, x.ready])), '[[null,0,80000,null]]');

  /* ---------- Les mouvements qui la remplissent ---------- */
  const tag = (S, f) => { const n = E.copy(S); f(n); return n; }, mv = (id, i, amount, o) => Object.assign({ id, from: 'cc:b1', to: 's:la', amount, i: d(i), t: 1 }, o);
  { const B = tag(put(S0, { id: 'pc', a: 80000 }), n => { n.moves[0].pot = 'pc'; n.monthly[0].pots = [{ i: d('2026-12-20'), p: 'pc' }]; n.moves.push(mv('v2', '2026-12-08', 5000, { pot: 'pc' })); n.savings[0].ops.push({ id: 'o1', i: d('2026-12-09'), amount: 2000, label: 'Chèque', pot: 'pc' }); n.extras.push({ id: 'x1', i: d('2026-12-10'), amount: -1000, label: 'Prime', dest: 'la', pot: 'pc' }); });
    eq('verser : virement, opération du livret, exceptionnelle ; le versement du 5 décembre reste au livret', [vin(B), eur(bal(B)), J(run(B).L[0].flows.map(f => [f.k, eur(f.a), f.l]))].join(), '280,1380,[["in",200,"Virement PC"],["in",50,"Virement"],["in",20,"Chèque"],["in",10,"Prime"]]');
    const X = E.potSee(B, 'pc', t); eq('voir : ce qui manque, le jour où la somme est là, les versements d\'ici là', [eur(X.miss), E.iso(X.ready), X.next.length, eur(X.next[0].a), eur(X.next[5].a), J(X.rules.map(r => [r.a, r.every, E.iso(r.next)]))].join(), '520,2027-06-05,6,100,20,[[10000,1,"2027-01-05"]]');
    eq('verser : au-delà du prix, le surplus va au reste', [vin(B, d('2027-07-06')), eur(run(B, d('2027-07-06')).rest), eur(bal(B, d('2027-07-06')))].join(), '800,1280,2080');
    eq('voir : avant et après la somme', J(E.potFull(B, t, t + 200).map(x => [x.p.id, E.iso(x.i)])) + E.potFull(B, t, t + 90).length + E.potFull(B, d('2027-06-05'), d('2027-09-01')).length, '[["pc","2027-06-05"]]00');
    /* la liste sous les projets : le même contenu et la même date que la fiche, les pleines d'abord, puis la plus avancée ; une poche sans livret n'y est pas */
    { const M = tag(put(put(put(B, { id: 'v', name: 'Vélo', a: 40000, sav: 'lb', v: 30000 }), { id: 'c', name: 'Café', a: 5000, sav: 'lb' }), { id: 'z', name: 'Z', a: 1000, v: 1000 }), n => { n.pots.push({ id: 'seule', name: 'Seule', ico: '', a: 9000, at: t, sav: null, log: [] }); n.pots.find(p => p.id === 'z').name = 'Pleine'; }), R = E.potRank(M, t);
      eq('liste : rangée', R.map(x => x.p.id + ':' + eur(x.v)).join(), 'z:10,v:300,pc:280,c:0'); eq('liste : comme la fiche', J(R.map(x => [x.v, x.miss, x.full, x.ready])), J(R.map(x => { const q = E.potSee(M, x.p.id, t); return [q.v, q.miss, q.full, q.ready]; })));
      eq('liste : achetée, elle n\'y est plus', E.potRank(tag(M, n => { E.potBuy(n, t, 'z', t, { a: 1000 }); }), t).map(x => x.p.id).join(), 'v,pc,c'); eq('liste : vide', J(E.potRank(S0, t)), '[]'); }
    eq('verser : sur un autre livret, sans effet', vin(tag(B, n => { n.moves.push(mv('v3', '2026-12-09', 9000, { to: 's:lb', pot: 'pc' })); })), '280'); }
  { const n = tag(put(S0, { id: 'pc' }), n => { n.monthly[0].pots = [{ i: 0, p: 'pc' }]; }), r = n.monthly[0]; E.potAtSet(r, d('2027-02-05'), ''); E.potAtSet(r, d('2027-04-05'), 'pc');
    eq('échéance : changer de poche ne touche pas aux versements passés', [J(r.pots.map(x => [x.i ? E.iso(x.i) : 0, x.p])), vin(n, d('2027-01-31')), vin(n, d('2027-03-31')), vin(n, d('2027-04-30')), E.potLast(r)].join(), '[[0,"pc"],["2027-02-05",""],["2027-04-05","pc"]],200,200,300,pc');
    E.potAtSet(r, d('2027-02-05'), 'pc'); eq('échéance : revenir au choix d\'avant ne laisse rien', J(r.pots), '[{"i":0,"p":"pc"}]'); E.potAtSet(r, 0, ''); eq('échéance : sans poche', r.pots, undefined); }

  /* ---------- Les retraits ---------- */
  const two = put(put(S0, { id: 'a', v: 40000 }), { id: 'b', a: 50000, v: 50000 }); /* 1 300 € : 400 et 500 gardés, 400 libres */
  const out = (S, i, amount, o) => tag(S, n => { n.moves.push(Object.assign({ id: 'r' + n.moves.length, from: 's:la', to: 'cc:b1', amount, i: d(i), t: 1 }, o)); });
  eq('retirer : sur le reste d\'abord', [vin(two), vin(out(two, '2026-12-10', 40000)), eur(run(out(two, '2026-12-10', 40000)).rest)].join(' | '), '400,500 | 400,500 | 0');
  eq('retirer : au-delà du reste, la dernière créée paie, puis celle d\'avant', [vin(out(two, '2026-12-10', 60000)), vin(out(two, '2026-12-10', 110000)), J(run(out(two, '2026-12-10', 60000)).L[1].flows.map(f => [f.k, eur(f.a)]))].join(' | '), '400,300 | 200,0 | [["set",500],["cut",-200]]');
  eq('retirer : dans la poche nommée, le reste du livret ne bouge pas', [vin(out(two, '2026-12-10', 30000, { potF: 'a' })), eur(run(out(two, '2026-12-10', 30000, { potF: 'a' })).rest), vin(out(two, '2026-12-10', 45000, { potF: 'a' })), eur(run(out(two, '2026-12-10', 45000, { potF: 'a' })).rest)].join(' | '), '100,500 | 400 | 0,500 | 350');
  { const n = tag(out(two, '2026-12-10', 60000), n => { n.moves.push(mv('v9', '2026-12-15', 100000)); }); eq('retirer : ce qui a été pris ne revient pas avec un versement ordinaire', vin(n, d('2026-12-20')), '400,300'); }
  { const n = tag(two, n => { n.savings[0].ops.push({ id: 'i', i: d('2026-12-10'), amount: 1500, label: 'Intérêts 2026' }, { id: 'q', i: d('2026-12-11'), bal: 80000, label: 'Relevé' }); }); eq('intérêts : au reste ; relevé plus bas : les poches suivent', [eur(run(n).rest), vin(n, d('2026-12-11')), eur(run(n, d('2026-12-11')).rest)].join(), '415,400,400,0'); }
  { const n = tag(put(S0, { id: 'a', v: 0 }), n => { n.moves.push(mv('old', '2026-10-05', 12000, { pot: 'a' }), mv('big', '2026-10-06', 60000, { pot: 'a' })); }); eq('avant le solde de départ : le livret contient déjà cet argent', [vin(n), eur(bal(n)), vin(n, d('2026-10-05')), vin(tag(n, m => { m.savings[0].start.v = 10000; }))].join(), '720,1300,120,100'); }

  /* ---------- Corriger à la main, changer de livret ---------- */
  { const w = (S, v, x) => put(S, Object.assign({ id: 'a', v }, x)), n1 = w(two, 70000), n2 = w(n1, 0), n3 = w(n2, 20000); eq('corriger : elle contient ce qu\'on écrit, plusieurs fois le même jour', [vin(n1), vin(n2), vin(n3), J(n3.pots[0].log.map(l => eur(l.a)))].join(' | '), '700,500 | 0,500 | 200,500 | [400,300,-700,200]');
    eq('corriger : enregistrer sans rien changer ne laisse pas de trace', J(w(two, 40000)) === J(two), true); eq('renommer, changer le prix : le contenu suit les mouvements', [vin(put(two, { id: 'a', name: 'Autre', v: null })), vin(put(two, { id: 'b', a: 30000 })), vin(put(put(two, { id: 'b', a: 30000 }), { id: 'b', a: 50000 }))].join(' | '), '400,500 | 400,300 | 400,500');
    const z = w(out(put(S0, { id: 'a', a: 60000, v: 50000 }), '2026-12-10', 30000, { potF: 'a' }), 55000, { a: 60000 }); eq('corriger : après un retrait du même jour, au-delà du prix', [vin(z), z.pots[0].log[1].z].join(), '550,1'); }
  { const n = tag(two, n => { n.moves[0].pot = 'a'; n.monthly[0].pots = [{ i: 0, p: 'a' }]; }), m = put(n, { id: 'a', sav: 'lb', v: 25000 }), b = put(m, { id: 'a', sav: 'la', v: 60000 });
    eq('changer de livret : ce qu\'elle contient va avec elle, sans rien compter deux fois', [run(m, t, 'lb').L.map(x => eur(x.v)).join(), run(m).L.map(x => x.p.id).join(), J(E.potRules(m, 'a', t)), vin(b)].join(' | '), '250 | b | [] | 600,500'); }

  /* ---------- Les mouvements déjà faits pour elle ---------- */
  { const n = tag(S0, n => { n.moves.push(mv('w1', '2026-12-02', 30000, { lab: 'pc' }), mv('w2', '2026-12-03', 7000, { lab: 'Virement vers Livret A' }), mv('w3', '2026-12-04', 8000, { lab: 'Vacances' }), mv('w4', '2027-01-04', 8000, { lab: 'PC' })); n.monthly.push({ id: 'mp', day: 2, amount: -4000, label: 'Virement pour PC', on: true, from: d('2026-11-15'), dest: 'la' }); });
    const N = E.potNamed(n, acc(n), 'PC', t); eq('déjà faits : ceux qui portent son nom, et eux seuls', J([N.n, N.a, N.month, N.ids]), '[3,54000,4000,["r:mp","mv:v1","mv:w1"]]');
    const p = put(n, { id: 'k', name: 'PC', a: 400000, ids: N.ids }); eq('déjà faits : la poche n\'est pas le livret (500 € sur 4 000, livret bien plus rempli)', [vin(p), eur(bal(p)), vin(p, d('2027-01-03')), E.potNamed(p, acc(p), 'PC', t).n].join(), '540,1790,580,0');
    eq('déjà faits : un nom ordinaire ou absent ne trouve rien', ['Livret A', '', '💻', 'Épargne', 'Voiture'].map(x => E.potNamed(n, acc(n), x, t).ids.length).join(), '0,0,0,0,0'); eq('déjà faits : « PC portable » retrouve « PC », pas « Vacances d\'été »', [E.potNamed(n, acc(n), 'PC portable', t).n, E.potNamed(n, acc(n), 'Vacances d\'été', t).ids.join()].join(), '3,mv:w3');
    eq('déjà faits : le montant voulu l\'emporte', vin(put(n, { id: 'k', name: 'PC', a: 400000, ids: N.ids, v: 50000 })), '500'); }

  /* ---------- C'est acheté ---------- */
  { const o = { t, now: 1.7e12, last: 1.6e12 }, buy = (S, id, a, back, x) => { const n = E.copy(S), v = E.potIn(n, id, t), b = back ? Math.min(v, a) : 0; if (b) E.moveIn(n, { id: 'ret', from: 's:la', to: 'cc:b1', amount: b, i: t, potF: id }, o); E.potBuy(n, t, id, t, Object.assign({ a, x: { id: 'ach', i: t + 1 } }, x)); return n; }, rav = S => eur(E.summary(S, t).rav), r0 = rav(two);
    const full = buy(two, 'b', 50000, true); eq('acheter : l\'argent de la poche paie, le reste à vivre ne bouge pas', [rav(full) - r0, vin(full), eur(bal(full)), eur(run(full).rest), full.extras.length, J(full.pots[1].done)].join(), `0,400,0,800,400,1,{"i":${t},"a":50000}`);
    eq('acheter : plus cher que la poche, le reste à vivre paie la différence', [rav(buy(two, 'a', 55000, true)) - r0, vin(buy(two, 'a', 55000, true))].join(), '-150,0,500'); eq('acheter : moins cher, ce qui reste revient au livret', [rav(buy(two, 'b', 42000, true)) - r0, eur(run(buy(two, 'b', 42000, true)).rest)].join(), '0,480');
    eq('acheter : sans reprendre l\'argent, il reste sur le livret', [rav(buy(two, 'b', 50000, false)) - r0, eur(bal(buy(two, 'b', 50000, false))), eur(run(buy(two, 'b', 50000, false)).rest)].join(), '-500,1300,900');
    const R = tag(two, n => { n.monthly[0].pots = [{ i: 0, p: 'b' }]; }), go = buy(R, 'b', 50000, true), st = buy(R, 'b', 50000, true, { stop: true }), far = d('2027-03-20'); eq('acheter : ses versements continuent vers le livret, ou s\'arrêtent', [E.ops(go, t, far).filter(x => x.rule === 'ep').length, vin(go, far), E.ops(st, t, far).filter(x => x.rule === 'ep').length, eur(bal(st, far))].join(), '3,400,0,0,800');
    eq('acheter : l\'année le retrouve', J(E.potBought(full)), `[{"i":${t},"name":"b","ico":"","paid":50000}]`); eq('acheter : une poche achetée ne se remplit plus', [E.potList(full, t).length, E.potFull(full, t, t + 400).length, E.potSee(full, 'b', t).full].join(), '1,0,false'); }

  /* ---------- Un virement et les comptes courants ---------- */
  { const o = { t, now: 5e12, last: 4e12 }, go = (i, x) => { const n = E.copy(S0); E.moveIn(n, { id: 'z', from: 'cc:b1', to: 's:la', amount: 1000, i: d(i) }, Object.assign({}, o, x)); return n; }, see = n => { const m = n.moves.find(x => x.id === 'z'); return [n.banks[0].balance, !!m.applied, !!m.prog, m.t === 5e12 ? 'now' : m.t === 4e12 - 1 ? 'avant' : new Date(m.t).getHours()].join(); };
    eq('virement : aujourd\'hui, déjà compté, avant la saisie, à venir', [see(go('2026-12-10')), see(go('2026-12-10', { seen: true })), see(go('2026-12-05')), see(go('2026-12-20'))].join(' | '), '89000,true,false,now | 90000,false,false,avant | 90000,false,false,12 | 90000,false,true,now');
    const a = go('2026-12-10'), b = E.copy(a), c = E.copy(a); eq('virement : retiré, il est rendu au compte ; compté depuis par une saisie, non', [E.moveOut(b, 'z', 4e12), b.banks[0].balance, b.moves.length, E.moveOut(c, 'z', 6e12), c.banks[0].balance].join(), ',90000,1,5000000000000,89000');
    eq('virement : modifié alors qu\'il était dans les soldes, il y reste', see(go('2026-12-10', { at: 4e12 - 1 })), '90000,false,false,avant'); }

  /* ---------- Supprimer, changer de livret, reprendre les envies ---------- */
  { const n = tag(two, n => { n.moves[0].pot = 'a'; n.moves.push(mv('q', '2026-12-10', 1000, { from: 's:lb', potF: 'a', pot: 'b' })); n.monthly[0].pots = [{ i: 0, p: 'a' }, { i: t, p: 'b' }]; n.extras.push({ id: 'x', i: t, amount: -100, label: 'x', dest: 'la', pot: 'a' }); n.savings[0].ops.push({ id: 'o', i: t, amount: 5, label: 'x', pot: 'a' }); }), m = E.copy(n); E.potDrop(m, 'a');
    eq('supprimer : plus aucune trace, l\'argent reste sur le livret', [/"(pot|potF|p)":"a"/.test(J(m)), J(m.monthly[0].pots), bal(m) === bal(n), vin(m)].join(), 'false,[{"i":' + t + ',"p":"b"}],true,500'); E.potDrop(m, 'b'); eq('supprimer la dernière : l\'état d\'avant', [m.pots, m.monthly[0].pots].join(), ','); }
  { const n = tag(S0, () => {}); eq('livret proposé : le plus rempli de ceux dont l\'argent se retire', [E.potHome(n, t), E.potHome(put(n, { id: 'z', sav: 'lb' }), t), E.potHome(Object.assign(E.copy(n), { savings: n.savings.slice(2) }), t), E.potHome(E.blank(t), t)].join(), 'la,lb,,');
    const m = E.copy(two); m.savings.shift(); E.potHost(m, t); eq('livret supprimé : ses poches passent sur un autre, vides', m.pots.map(p => p.sav + E.potIn(m, p.id, t)).join(), 'lb0,lb0'); m.savings = []; E.potHost(m, t); eq('plus de livret : elles attendent', m.pots.map(p => p.sav).join(), ','); m.savings = [E.copy(S0).savings[1]]; E.potHost(m, t); eq('un livret ajouté les reprend', m.pots.map(p => p.sav).join(), 'lb,lb'); }
  { const n = base(); n.settings.mix = { q: true, env: false }; n.envies = { list: [{ id: 'e1', name: 'Vélo', ico: '🚲', a: 90000, at: t - 20, due: t + 40 }, { id: 'e2', name: 'Casque', a: 6000, at: t - 3 }], log: [{ i: t - 10, a: 12000, k: 'dep' }], plan: [{ i: t + 18, a: 5000 }], cyc: t - 12, past: [{ id: 'e0', name: 'Sac', ico: '', a: 5000, paid: 4500, i: t - 60 }] }; E.potSafe(n, t);
    eq('envies reprises en poches vides, achats gardés', [J(n.pots.map(p => [p.id, p.name, p.ico, p.a, p.at - t, p.sav, p.done ? p.done.a : 0])), n.envies, J(n.settings.mix), vin(n)].join('|'), '[["e0","Sac","",5000,-60,"la",4500],["e1","Vélo","🚲",90000,-20,"la",0],["e2","Casque","",6000,-3,"la",0]]||{"q":true}|0,0,0');
    const again = J(n); E.potSafe(n, t); eq('envies : une seule fois', J(n), again); eq('envies : le reste à vivre est celui d\'un état sans envie', E.summary(n, t).rav, E.summary(S0, t).rav); }
  { const bad = [{ pots: 5 }, { pots: [null, 3, { id: 'a' }, { id: 5, a: 100 }, { id: 'b', a: -5 }, { id: 'c', a: NaN }, { id: 'd', a: 100, done: { i: 'x' } }] }, { envies: 'x' }, { envies: { list: 7, past: [{ id: 'e', a: 100, i: 'x', paid: {} }] } }].map(x => { const n = Object.assign(base(), x); E.potSafe(n, t); return n.pots; });
    eq('données abîmées : écartées', J(bad), '[null,null,null,null]'); const k = Object.assign(base(), { pots: [{ id: 'constructor', name: 7, ico: [], a: 100, at: 'x', sav: {}, log: [{ i: 1 }, { i: t, a: 50, s: 'la' }], mute: 'x' }, { id: 'constructor', a: 5 }] }); k.monthly[0].pots = [{ i: 'x' }, { i: 5, p: 'constructor' }]; k.moves[0].pot = '__proto__'; E.potSafe(k, t);
    eq('données abîmées : ce qui se lit est gardé', [J(k.pots), J(k.monthly[0].pots), E.potRun(k, acc(k), t).L.length].join(), `[{"id":"constructor","name":"","ico":"","a":100,"at":${t},"sav":null,"log":[{"i":${t},"a":50,"s":"la"}]}],[{"i":5,"p":"constructor"}],0`); }

  /* ---------- La notification ---------- */
  { const n = tag(put(S0, { id: 'pc', name: 'PC', a: 45000, v: 25000 }), n => { n.monthly[0].pots = [{ i: 0, p: 'pc' }]; n.notif = Object.assign({}, n.notif, { hour: 9, kinds: { rav: false, soon: false, low: false, cycle: false, stale: false, recap: false, prog: false } }); }), P = E.plan(n, t, c => (c / 100).toFixed(2), i => E.iso(i)).filter(x => x.t);
    eq('notification : le jour où le versement finit de la remplir', J(P.map(x => [x.d, x.t])), '[["2027-01-05","La somme est là : PC"]]'); n.notif.kinds.prog = true; const Q = E.plan(n, t, c => (c / 100).toFixed(2), i => E.iso(i)).filter(x => x.t).map(x => x.d + ' ' + x.t + ' / ' + x.b);
    eq('notification : avec le virement à faire', Q[0], '2027-01-05 À faire : virement vers le Livret A, 100.00 / La somme est là : PC'); n.settings.envies = false; eq('notification : fonction coupée', E.plan(n, t, c => c, i => E.iso(i)).some(x => /somme est là/.test(x.t + x.b)), false); }

  /* ---------- Au hasard ---------- */
  let s = 20261228; const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }, ri = (a, b) => a + Math.floor(rnd() * (b - a + 1)), P = ['p1', 'p2', 'p3', ''], one = () => P[ri(0, 3)]; let bad = 0, sets = 0, n2 = 0, cuts = 0;
  for (let q = 0; q < 400; q++) {
    let S = base(); S.moves = []; S.savings[0].start.v = ri(0, 2000) * 100; S.monthly[0].amount = -ri(1, 300) * 100; S.monthly[0].pots = [{ i: 0, p: one() }, { i: t + ri(-40, 90), p: one() }];
    ['p1', 'p2', 'p3'].forEach((id, k) => { E.potPut(S, t - 30 + k * 10, { id, name: id, a: ri(10, 900) * 100, sav: 'la', v: rnd() < .6 ? ri(0, 500) * 100 : null }); });
    for (let k = 0; k < 14; k++) { const i = t - ri(-60, 45), a = ri(1, 600) * 100, r = rnd();
      if (r < .45) S.moves.push({ id: 'v' + k, from: 'cc:b1', to: 's:la', amount: a, i, t: 1, pot: one() }); else if (r < .7) S.moves.push({ id: 'v' + k, from: 's:la', to: 'cc:b1', amount: a, i, t: 1, potF: one() });
      else if (r < .8) S.savings[0].ops.push({ id: 'o' + k, i, bal: ri(0, 3000) * 100, label: '' }); else S.savings[0].ops.push({ id: 'o' + k, i, amount: (rnd() < .6 ? 1 : -1) * a, label: '', pot: one() }); }
    if (rnd() < .3) E.potBuy(S, t, 'p2', t - ri(0, 20), { a: 100 });
    for (const i of [t - 40, t - 5, t, t + 30, t + 200]) { const R = E.potRun(S, acc(S), i), b = bal(S, i); R.L.forEach(x => { n2++; if (x.v < 0 || x.v > x.p.a || (x.p.done && x.p.done.i <= i && x.v)) bad++; let c = 0; x.flows.forEach(f => { c += f.a; if (f.k === 'cut') cuts++; if (c !== f.v || f.v < 0 || f.v > x.p.a) bad++; }); if (c !== x.v) bad++; });
      if (i >= acc(S).start.i && (R.bal !== b || R.sum > Math.max(0, b) || R.rest !== b - R.sum)) bad++; const F = E.potRestOps(R, E.savingOps(S, acc(S), i), t), hasBal = acc(S).ops.some(o => o.bal != null && o.i > t); if (i > t && !hasBal && E.potRun(S, acc(S), t).rest + F.reduce((c, o) => c + o.amount, 0) !== R.rest) bad++; }
    /* corriger n'importe quand : la poche contient ce qu'on écrit, dans la limite de son prix et du livret ; les autres ne bougent pas */
    for (let k = 0; k < 4; k++) { const id = 'p' + ri(1, 3), p = E.potFind(S, id); if (p.done) continue; const R = E.potRun(S, acc(S), t), was = E.potIn(S, id, t), v = ri(0, 700) * 100, n = E.copy(S); E.potPut(n, t, { id, name: id, a: p.a, sav: 'la', v }); sets++;
      if (E.potIn(n, id, t) !== Math.min(v, p.a, Math.max(0, R.rest) + was) || E.potList(n, t).some(x => x.p.id !== id && x.v !== E.potIn(S, x.p.id, t)) || bal(n) !== bal(S)) bad++; S = n; }
  }
  eq('au hasard : prix, livret, sommes et corrections tiennent toujours (' + n2 + ' poches, ' + sets + ' corrections, ' + cuts + ' retraits trop grands)', [bad, sets > 1000, cuts > 300].join(), '0,true,true');
};
