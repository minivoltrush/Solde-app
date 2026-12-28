/* Android · notifications : plan des 60 prochains jours envoyé au téléphone (fullPlan, syncNotif).
   Dépend de : E.plan (calc/engine.js), E.notifLay (calc/notification.js), budget de la semaine (solde/semaine.js), à recevoir
   (previsionnel/recevoir.js). Java : Notifs.java lit ce plan et le dessine.
   Règle : E.plan donne les sujets de chaque jour (G) ; on y ajoute ici ceux qui dépendent de l'interface (budget de la semaine, semaine à fixer,
   relance à recevoir, ordre de Bourse, fin d'une location de voiture), puis E.notifLay remet tout en page. Aucune phrase n'est collée à une autre. */
const nfAmt = c => fmt(c).replace(',00', ''); /* un montant connu : au centime, sans « ,00 » */
function fullPlan() {
  const plan = E.plan(S, T(), fmt, dm, { mat: matNow(), m0: eur0, m1: nfAmt }), n = S.notif || {}, K = Object.assign({}, E.KINDS, n.kinds), day = p => E.toDay(p.d);
  const rd = S.invest.remindDay; if (rd) plan.forEach(p => { if (Number(p.d.slice(8)) === rd) p.G.push({ o: 2, l: 'À faire', w: 'Investissement du mois', c: 'F', say: 'À faire : votre investissement du mois', t: 'Rappel : investissement du mois' }); });
  /* jour d'un versement vers la Bourse : l'ordre qui le suit, au dernier cours connu */
  if (K.prog) { const O = ordList(T() + 62).filter(x => x.n && (x.state === 'next' || x.state === 'due')); plan.forEach(p => { const d = day(p), L = O.filter(x => x.i === d && d > S.anchor); if (!L.length) return;
    const tx = 'environ ' + L.map(ordSay).join(', '), g = p.G.find(x => x.prog && /^i:|^bourse$/.test(x.dest)); if (g) g.sub = [{ w: 'puis ' + tx }]; else p.G.push({ o: 2, l: 'À faire', w: 'Acheter ' + tx, c: 'F', say: 'À faire : acheter ' + tx }); }); }
  const wd = n.weekly ? 0 : (n.wkDay == null ? 6 : n.wkDay);
  if (K.wk && S.daily && S.daily.on) plan.forEach(p => {
    const d = day(p); if ((d + 3) % 7 !== wd) return; const mon = n.weekly ? d : E.weekMon(d) + 7;
    if ((S.weekDly || {})[mon] || [0, 1, 2, 3, 4, 5, 6].every(k => E.tripAt(S, mon + k))) return;
    /* le bouton « Fixer la semaine » le dit déjà : une ligne seulement si la notification n'a rien d'autre en tête */
    const q = n.weekly ? 'Budget de cette semaine' : 'Budget de la semaine prochaine'; p.bt = 'week';
    p.G.push({ o: 2, l: 'À faire', w: 'Fixer le budget de la semaine', c: 'F', sub: [{ w: tripFrom({ start: mon, end: mon + 6 }) + ', sinon ' + nfAmt(S.daily.amount) + ' par jour' }], say: q + ' à fixer', t: q + ' ?', weak: 1, opt: true, x: 'week' });
  });
  if (K.recv) plan.forEach(p => { const d = day(p); rvPend().filter(r => r.dueI != null && d > r.dueI && (d - r.dueI - 1) % 14 === 0).forEach(r => p.G.push({ o: 3, l: 'Attendu', w: r.name, a: r.mode === 'range' ? '' : (r.mode === 'about' ? '≈ ' : '') + eur0(r.a), sub: [{ w: 'prévu ' + rvDueTxt(r).toLowerCase() + ', toujours rien' }], say: 'Toujours pas reçu : ' + r.name, t: 'À recevoir : toujours rien' })); });
  /* une voiture louée : 3 mois avant la fin du contrat, 1 mois avant, et le jour même */
  if (K.car) plan.forEach(p => caRun().forEach(l => { const k = E.leaseSoon(l, day(p)); if (k == null) return; p.G.push({ o: 3, l: 'Voiture', w: (l.kind === 'loa' ? 'LOA' : 'LLD') + ' finie ' + (k ? 'dans ' + (k > 1 ? k + ' mois' : 'un mois') : 'aujourd\'hui'), sub: [{ w: caName(l) + ', le ' + dm(E.leaseLast(l)) }], say: caSoon(l, k)[0], x: 'savings' }); }));
  /* budget de la semaine : connu seulement pour aujourd'hui (les dépenses des jours suivants ne le sont pas encore) ; le dimanche, le ticket s'y joint */
  const pk = K.pk && S.daily && S.daily.on && hasLog() ? pkLine() : null, p0 = plan[0];
  if (pk && p0) { const rc = p0.G.find(g => g.recap); p0.G = p0.G.filter(g => g !== rc).concat(!rc ? pk : Object.assign({}, pk, pk.n ? { sub: [{ w: 'votre ticket est prêt' }] } : { n: 'ticket prêt' }, { say: pk.say + ', ticket prêt' })); }
  plan.forEach(p => {
    const L = E.notifLay(p.H, p.G); Object.assign(p, L); if (!p.H && !p.x) { const g = p.G.find(y => y.x && (y.t || y.say) === p.t); if (g) p.x = g.x; } delete p.H; delete p.G;
    if (p.x === 'bilan' && !featOn('bilan')) p.x = ''; /* jour de paie : la notification ouvre le bilan du cycle qui vient de finir */
    p.u = vlDay(p.u); /* « 28 novembre », écrit tel quel dans le volet (Volet.java) */
  });
  if (S.settings.hidden) plan.forEach(p => { p.w = 'Touchez pour voir'; p.n.forEach(x => { x.a = '••••'; }); });
  return plan;
}
function syncNotif() {
  if (!BR || !S || demo) return; /* mode test : les notifications restent celles des vraies données */
  try {
    if (BR.setAlerts) BR.setAlerts(JSON.stringify(soList()));
    const n = S.notif, plan = fullPlan();
    if (BR.setReply) BR.setReply(JSON.stringify(replyBanks()));
    if (BR.setQuick) BR.setQuick(JSON.stringify(quickBanks()));
    BR.setPlan(JSON.stringify(plan), n.on, n.hour, n.minute, n.weekly);
  } catch (e) {}
  syncWidgets();
  try { syncVolet(); } catch (e) {} /* en dernier : Volet.java lit le plan et le résumé des widgets */
}
function syncNotifOff() { if (BR) try { if (BR.setAlerts) BR.setAlerts('[]'); BR.setPlan('[]', false, 8, 30, false); if (BR.setVolet) BR.setVolet('{}'); } catch (e) {} }
