/* Android · résumé envoyé aux widgets (widgetSnap, syncWidgets).
   Dépend de : E.summary, E.cycleProg, patrimoine, Bourse, livrets. Java : WidgetKit.java dessine ce résumé ;
   la liste « prochaines opérations » du widget vient du plan des notifications (E.plan), pas d'ici. */
let lastWidget = '';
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
  (S.savings || []).forEach(a => { const x = accInfo(a); accts.push({ id: 's:' + a.id, name: x.label + (a.bank ? ' · ' + a.bank : ''), col: '#0F7A36', kind: 'livret', v: x.v, b: null, fixed: x.v, lines: [], extra: x.ty.cap ? 'Plafond ' + fmt(x.ty.cap).replace(',00', '') + ' · ' + Math.round(x.v / x.ty.cap * 100) + ' %' : num(x.r) + ' % · +' + fmt(x.it.total) + ' en ' + YEAR() }); });
  const parts = [['Comptes', D.cpt, '#9A9CA3']].concat(D.liv.map(x => [x.label, x.v, x.col]), [['Bourse', D.pea.v, '#2236D9'], ['Collection', D.col, '#C2428A']]).filter(p => p[1] > 0).map(([l, v, c]) => ({ l, v, c }));
  return { wk: wrapSnap(), hide: !!S.settings.wHide, t: Date.now(), rav: { v: X.v, perDay: X.perDay, days: s.days, pay: dm(s.pay.i), prog: E.cycleProg(S, t, s), neg: s.neg != null }, lines, accts, patri: { v: parts.reduce((x, p) => x + p.v, 0), parts }, fees: Math.round(feesYear().tot * 100) };
}
function syncWidgets() { if (!BR || !BR.setWidgets || !S || demo) return; try { const j = JSON.stringify(widgetSnap()); if (j !== lastWidget) { lastWidget = j; BR.setWidgets(j); } } catch (e) {} }
