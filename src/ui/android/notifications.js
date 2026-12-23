/* Android · notifications : plan des 60 prochains jours envoyé au téléphone (fullPlan, syncNotif).
   Dépend de : E.plan (calc/engine.js), budget de la semaine (solde/semaine.js), à recevoir (previsionnel/recevoir.js). Java : Notifs.java lit ce plan.
   Règle : E.plan rédige le reste à vivre ; on y ajoute l'invite de la semaine, la relance à recevoir, le ticket et le masquage des montants. */
function fullPlan() {
  const plan = E.plan(S, T(), fmt, dm, { mat: matNow() }), rd = S.invest.remindDay;
  if (rd) plan.forEach(p => { if (Number(p.d.slice(8)) === rd) { if (!p.t) p.t = 'Rappel : investissement du mois'; else p.b += ' Rappel : votre investissement du mois.'; } });
  plan.forEach(p => { if (p.t === 'Votre ticket de la semaine est prêt') p.x = 'recap'; });
  /* jour de paie : la notification ouvre le bilan du cycle qui vient de finir */
  if (featOn('bilan')) plan.forEach(p => { if (/^Paie aujourd'hui : fin de cycle/.test(p.t) && !p.x) p.x = 'bilan'; });
  const n = S.notif || {}, K = Object.assign({}, E.KINDS, n.kinds);
  /* jour d'un versement vers la Bourse : l'ordre qui le suit, au dernier cours connu */
  if (K.prog) { const O = ordList(T() + 62).filter(x => x.n && (x.state === 'next' || x.state === 'due')); plan.forEach(p => { const d = E.toDay(p.d), L = O.filter(x => x.i === d && d > S.anchor); if (!L.length || !p.t) return; const tx = ' Puis l\'ordre : environ ' + L.map(x => ordP(x.n, x.frac) + ' de ' + shortName(ordH(x))).join(', ') + '.', b = p.b.replace(/Validez-les? dans Solde une fois faits?\./, m => m + tx); p.b = b === p.b ? p.b + tx : b; }); }
  const wd = n.weekly ? 0 : (n.wkDay == null ? 6 : n.wkDay);
  if (K.wk && S.daily && S.daily.on) plan.forEach(p => {
    const d = E.toDay(p.d); if ((d + 3) % 7 !== wd) return; const mon = n.weekly ? d : E.weekMon(d) + 7;
    if ((S.weekDly || {})[mon] || [0, 1, 2, 3, 4, 5, 6].every(k => E.tripAt(S, mon + k))) return;
    const q = n.weekly ? 'Budget de cette semaine' : 'Budget de la semaine prochaine', txt = 'Par jour du ' + dm(mon) + ' au ' + dm(mon + 6) + ' : ' + fmt(S.daily.amount) + ' par défaut, à fixer si besoin.';
    if (!p.t) { p.t = q + ' ?'; p.b = txt + (p.b ? ' ' + p.b : ''); p.x = 'week'; } else p.b += ' ' + q + ' à fixer.';
    p.bt = 'week';
  });
  if (K.recv) plan.forEach(p => { const d = E.toDay(p.d), L = rvPend().filter(r => r.dueI != null && d > r.dueI && (d - r.dueI - 1) % 14 === 0); if (!L.length) return; const txt = L.map(r => r.name + ' : prévu ' + rvDueTxt(r).toLowerCase() + ', toujours rien').join(' · ') + '.';
    if (!p.t) { p.t = 'À recevoir : toujours rien'; p.b = txt + (p.b ? ' ' + p.b : ''); } else p.b += ' ' + txt; });
  /* poche : connue seulement pour aujourd'hui (les dépenses des jours suivants ne le sont pas encore) */
  const pkN = K.pk && S.daily && S.daily.on && (S.log || []).length ? pkNotif() : null;
  if (pkN) plan.forEach(p => { if (p.d !== E.iso(T())) return; if (!p.t) { p.t = pkN; } else p.b = (p.b ? p.b + ' ' : '') + pkN + '.'; });
  if (S.settings.hidden) plan.forEach(p => { p.w = 'Touchez pour voir'; p.n.forEach(x => { x.a = '••••'; }); });
  return plan;
}
function syncNotif() {
  if (!BR || !S || demo) return; /* mode test : les notifications restent celles des vraies données */
  try {
    if (BR.setAlerts) BR.setAlerts(JSON.stringify(S.invest.holdings.filter(h => h.above || h.below).map(h => ({ sym: h.sym, name: h.name || h.sym, above: h.above || 0, below: h.below || 0 }))));
    const n = S.notif, plan = fullPlan();
    if (BR.setReply) BR.setReply(JSON.stringify(replyBanks()));
    if (BR.setQuick) BR.setQuick(JSON.stringify(quickBanks()));
    BR.setPlan(JSON.stringify(plan), n.on, n.hour, n.minute, n.weekly);
  } catch (e) {}
  syncWidgets();
}
function syncNotifOff() { if (BR) try { BR.setPlan('[]', false, 8, 30, false); } catch (e) {} }
