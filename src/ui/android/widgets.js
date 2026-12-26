/* Android · résumé envoyé aux widgets (widgetSnap, syncWidgets).
   Dépend de : E.summary, E.cycleProg, patrimoine, Bourse, livrets. Java : WidgetKit.java dessine ce résumé ;
   la liste « prochaines opérations » du widget vient du plan des notifications (E.plan), pas d'ici. */
let lastWidget = '';
/* « À dépenser cette semaine » (solde/semaine.js, wkAvail), et ce qu'il devient sans ouvrir l'app : chaque matin, au début des heures actives,
   le montant du jour s'ajoute ; la semaine suivante repart de zéro. tl [{ at (ms), v, w (semaine 0 ou 1), nx : prochain ajout }] : le widget
   prend la dernière étape passée (WidgetKit.drawWeek) ; aucune règle de calcul en Java. null si le montant par jour est coupé ou sans saisie.
   Carte à débit différé : un achat prévu (pl) est gardé dès maintenant (kept), et la date dite est celle du dernier achat noté. */
function weekSnap() {
  const CD = cdOn(), L = (S.log || []).filter(l => !l.err && l.after != null), l = L[L.length - 1]; if (!S.daily || !S.daily.on || (!l && !CD)) return null;
  const t = T(), mon = E.weekMon(t), CH = hChain(), P = [pocket(mon, CH), pocket(mon + 7, CH)], W = wkAvail(mon, CH, P[0]), R = pkRav(CH), at = i => dayTs(i) + hActW()[0] * 3600000;
  let av = W.av, cap = R.stale || R.trip ? null : R.rav - R.F;
  /* k : rang du dernier jour déjà crédité. kept : le plus bas niveau du budget d'ici la fin de sa semaine, achats prévus retirés à leur jour */
  const days = P[0].days.concat(P[1].days), kept = k => { let x = av, m = av; for (let j = k + 1; j < (k < 7 ? 7 : 14); j++) { x += days[j].cr - days[j].pl; m = Math.min(m, x); } return m; };
  const val = k => Math.round(av < 0 ? av : Math.max(0, Math.min(kept(k), cap == null ? Infinity : cap))), nxt = i => { const d = days.find(x => x.i >= i && x.cr > 0 && !(x.i <= t && x.open)); return d ? { cr: d.cr - d.sh, at: at(d.i) } : null; };
  const tl = [{ at: 0, v: val(t - mon - (days[t - mon].open ? 0 : 1)), w: 0, nx: nxt(t) }];
  days.forEach((d, k) => { if (k === 7) { av = 0; tl.push({ at: dayTs(d.i), v: 0, w: 1, nx: nxt(d.i) }); } if (d.open || d.i < t) return;
    av += d.cr - d.pl; if (cap != null) { if (d.i >= R.pay) cap = null; else if (d.i > t) cap = R.rav - E.cardRest(S, d.i + 1, R.pay - 1).a; } tl.push({ at: at(d.i), v: val(k), w: k < 7 ? 0 : 1, nx: nxt(d.i + 1) }); });
  return { tl, end: dayTs(mon + 14), mon: dayTs(mon), sv: dm(CD ? E.cardLast(S, t) : l.i), svT: CD ? at(E.cardLast(S, t)) + 43200000 : Math.round(hTs(l)), wk: P.map((p, k) => ({ c: p.days.map(d => [d.cr, Math.max(0, Math.round(d.sp))].concat(d.pl || [])), sp: p.days.reduce((x, d) => x + Math.max(0, Math.round(d.sp)), 0), bud: p.days.reduce((x, d) => x + d.cr, 0) + (k ? 0 : Math.max(0, p.carry)) })) };
}
/* « La courbe » : le solde de chaque jour jusqu'à la veille de la paie (E.curveSeries). x0 et end : minuit du premier jour et du lendemain du
   dernier, pour que le widget fasse avancer « aujourd'hui » sans ouvrir l'app (WidgetKit.drawCurve). */
function curveSnap(s) {
  const K = E.curveSeries(S, s); if (K.x1 <= K.x0) return null;
  return { p: K.p, x0: dayTs(K.x0), end: dayTs(K.x1 + 1), low: K.low, lv: s.low.v, ld: dm(s.low.i), from: dm(K.x0), to: dm(K.x1) };
}
function widgetSnap() {
  const t = T(), s = E.summary(S, t), X = ravNow(s), D = patriData();
  const lines = S.invest.holdings.map(h => { const q = S.invest.cache[h.sym], L = lineEur(h, q), qty = E.position(h, t).qty; if (!q || !(qty > 0)) return null; const e = envOf(h);
    return { id: h.sym, name: shortName(h), env: envName(e) || '', col: ENVCOL[e] || '#9A9CA3', bank: h.bank || '', qty, price: q.price, prev: q.prev, cur: q.cur || 'EUR', fx: fx(q.cur) || 1, manual: !!q.manual || isUnlisted(h), ve: L ? L.ve : null, ce: L ? L.ce : null, series: (q.series || []).slice(-30), t: q.t }; }).filter(Boolean);
  const accts = [], groups = {};
  lines.forEach(l => { const k = envKey(envOf(S.invest.holdings.find(h => h.sym === l.id)), l.bank); (groups[k] = groups[k] || []).push(l); });
  Object.entries(groups).forEach(([k, L]) => { const [e, b] = k.split('|'), m = envMeta(e, b), av = e === 'Assurance vie' ? (S.savings || []).find(a => a.type === 'av' && (a.bank || '') === b) : null, euro = av ? accInfo(av).v / 100 : 0;
    let extra = ''; if (m && m.open && (e === 'PEA' || e === 'PER')) { const y = (t - m.open) / 365.25; extra = e === 'PEA' ? (y >= 5 ? 'Plus de 5 ans' : '5 ans le ' + dm(m.open) + ' ' + (E.parts(m.open).y + 5)) : m.retire ? 'Bloqué jusqu\'en ' + m.retire : ''; }
    if (av && av.av && av.av.open) { const y = (t - av.av.open) / 365.25; extra = y >= 8 ? 'Contrat de plus de 8 ans' : '8 ans le ' + dm(av.av.open) + ' ' + (E.parts(av.av.open).y + 8); }
    accts.push({ id: 'b:' + k, name: (envName(e) || 'Bourse') + (b ? ' · ' + b : ''), col: ENVCOL[e] || '#9A9CA3', kind: 'bourse', v: Math.round((L.reduce((x, l) => x + (l.ve || 0), 0) + euro + cashOfEnv(e, b)) * 100), b: L.every(l => l.ce != null) ? Math.round((L.reduce((x, l) => x + l.ce, 0) + euro + cashOfEnv(e, b)) * 100) : null, fixed: Math.round((L.filter(l => l.manual).reduce((x, l) => x + (l.ve || 0), 0) + euro) * 100), lines: L.filter(l => !l.manual).map(l => ({ id: l.id, qty: l.qty, cur: l.cur })), extra }); });
  (S.savings || []).forEach(a => { const x = accInfo(a); accts.push({ id: 's:' + a.id, name: x.label + (a.bank ? ' · ' + a.bank : ''), col: '#0F7A36', kind: 'livret', v: x.v, b: null, fixed: x.v, lines: [], fill: x.ty.cap ? Math.round(x.v / x.ty.cap * 1000) / 1000 : undefined, extra: x.ty.cap ? 'Plafond ' + fmt(x.ty.cap).replace(',00', '') + ' · ' + Math.round(x.v / x.ty.cap * 100) + ' %' : num(x.r) + ' % · +' + fmt(x.it.total) + ' en ' + YEAR() }); });
  const parts = [['Comptes', D.cpt, '#9A9CA3']].concat(D.liv.map(x => [x.label, x.v, x.col]), [['Bourse', D.pea.v, '#2236D9'], ['Collection', D.col, '#C2428A'], ['Biens, moins les dettes', ntOn() ? bdNow().net : 0, '#35506B']]).filter(p => p[1] > 0).map(([l, v, c]) => ({ l, v, c }));
  return { wk: wrapSnap(), week: weekSnap(), curve: curveSnap(s), hide: !!S.settings.wHide, card: cdOn() || undefined, t: Date.now(), rav: { v: X.v, perDay: X.perDay, days: s.days, pay: dm(s.last), prog: E.cycleProg(S, t, s), neg: s.neg != null }, lines, accts, patri: { v: ntOn() && bdNow().net < 0 ? ntTotal(D) : parts.reduce((x, p) => x + p.v, 0), parts }, fees: Math.round(feesYear().tot * 100) };
}
function syncWidgets() { if (!BR || !BR.setWidgets || !S || demo) return; try { const j = JSON.stringify(widgetSnap()); if (j !== lastWidget) { lastWidget = j; BR.setWidgets(j); } } catch (e) {} }
