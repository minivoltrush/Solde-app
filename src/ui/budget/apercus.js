/* Budget · sous les bandes : une ligne par page qui règle le budget (Chaque mois, Paies, Dépenses du quotidien, Historique des soldes, Prévisionnel,
   Épargne programmée), avec son petit graphique ou son montant ; puis les vignettes « Regarder de plus près » (Cash flow, Abonnements, Comparer
   les cycles, Changer de situation).
   Dépend de : E.budgetDays (calc/budget.js), weekDays, hChain, ecartWord, realPace (calc/history.js), E.cycleCurves, E.situation, fluxSVG (solde/flux.js),
   aboData (solde/abonnements.js), rvTot, pdTot (previsionnel/), pgName (epargne/programme.js), blE (solde/bilan.js).
   Règle : un aperçu montre de vraies données, jamais un exemple ; ce qui n'a rien à montrer n'y est pas ; coupée dans Fonctions optionnelles, une ligne
   n'y est pas et une vignette reste à sa place, grise et verrouillée (verrou.js). */
const AP_W = 92, AP_H = 32, apSvg = (x, w, h) => `<svg class="bu-g1" preserveAspectRatio="xMinYMid" viewBox="0 0 ${w || AP_W} ${h || AP_H}" width="${w || AP_W}" height="${h || AP_H}" aria-hidden="true">${x}</svg>`;
const apNum = (v, u, c) => `<span class="bu-v"><b class="num${c ? ' ' + c : ''}">${v}</b><span>${u}</span></span>`;
/* Chaque mois : les sorties du cycle, un trait par jour ; grises, déjà parties ; bleues, à venir ; rouges, en retard, comme sur sa page (racine carrée : les petites se voient) */
function apRules(X) {
  const D = E.budgetDays(S, T(), X.from, X.to); if (!D.length) return ''; const mx = Math.max(...D.map(d => d.a)), n = Math.max(1, X.to - X.from), h = v => 3 + Math.sqrt(v / mx) * (AP_H - 6);
  return apSvg(`<path d="M0 ${AP_H - .7}H${AP_W}" stroke="#D9DBE1" stroke-width="1.4"/>` + D.map(d => { const x = (4 + (d.i - X.from) / n * (AP_W - 8) - 1.7).toFixed(1), a = h(d.a), g = d.g ? d.g >= d.a ? a : h(d.g) : 0; return `<rect x="${x}" y="${(AP_H - 1.4 - a).toFixed(1)}" width="3.4" height="${a.toFixed(1)}" rx="1.5" fill="${g === a ? '#B9BCC5' : d.L.some(x => x.late) ? '#C8261B' : '#2236D9'}"/>${g && g < a ? `<rect x="${x}" y="${(AP_H - 1.4 - g).toFixed(1)}" width="3.4" height="${g.toFixed(1)}" rx="1.5" fill="#B9BCC5"/>` : ''}`; }).join(''));
}
/* Dépenses du quotidien : les 14 derniers jours, dépensé en bleu, au-delà du montant du jour en rouge ; gris, pas encore dans vos soldes */
function apDaily() {
  const t = T(), L = weekDays(t - 14, 14), P = L.map(d => pkCred(d.i)); if (!L.some(d => d.cov > 0)) return ''; const mx = Math.max(1, ...L.map((d, k) => Math.max(d.spent, P[k]))), bw = AP_W / 14, k = (AP_H - 2) / mx;
  const bar = (d, j) => { const x = (j * bw + .8).toFixed(1), w = (bw - 1.6).toFixed(1), r = (y, h, c) => h > .4 ? `<rect x="${x}" y="${y.toFixed(1)}" width="${w}" height="${h.toFixed(1)}" rx="1.4" fill="${c}"/>` : ''; if (!(d.cov > 0)) return r(AP_H - P[j] * k, P[j] * k, '#E3E4E8'); const a = Math.max(0, d.spent), b = Math.min(a, P[j]); return r(AP_H - b * k, b * k, '#2236D9') + (a > b + 50 ? r(AP_H - a * k, (a - b) * k - 1, '#D3514A') : ''); };
  return apSvg(L.map(bar).join('') + `<path d="${P.map((v, j) => !v ? '' : (j && P[j - 1] === v ? '' : 'M' + (j * bw).toFixed(1) + ' ' + (AP_H - v * k).toFixed(1)) + 'H' + ((j + 1) * bw).toFixed(1)).join('')}" fill="none" stroke="#101114" stroke-width="1.1" stroke-dasharray="2.5 2.5"/>`);
}
/* Historique : le solde saisi, sur les 60 derniers jours */
function apHist() {
  const L = (S.log || []).filter(l => !l.err && l.after != null && l.i >= T() - 60); if (L.length < 2) return '';
  const a = L[0].i, n = Math.max(1, L[L.length - 1].i - a), hi = Math.max(...L.map(l => l.after)), lo = Math.min(0, ...L.map(l => l.after)), P = L.map(l => [1 + (l.i - a) / n * (AP_W - 6), 4 + (hi - l.after) / Math.max(1, hi - lo) * (AP_H - 8)]), d = 'M' + P.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L'), z = P[P.length - 1];
  return apSvg(`<path d="${d}L${z[0].toFixed(1)} ${AP_H}L1 ${AP_H}Z" fill="#0F7A36" fill-opacity=".12"/><path d="${d}" fill="none" stroke="#0F7A36" stroke-width="1.8" stroke-linejoin="round"/><circle cx="${z[0].toFixed(1)}" cy="${z[1].toFixed(1)}" r="2.8" fill="#0F7A36"/>`);
}
function budRows(B) {
  const t = T(), X = E.fluxSpan(S, t, 'cycle'), row = (k, sub, right) => `<button class="row bu-r" data-a="sub" data-v="${k}">${icon(k)}<span class="grow">${PAGES[k]}<span class="sub">${sub}</span></span>${right || '<span class="mut" aria-hidden="true">›</span>'}</button>`, out = [];
  { const L = S.monthly.filter(r => E.ruleActive(r)), n = L.length && E.ops(S, Math.max(t - 1, S.anchor), t + 62, false, t).find(o => o.kind === 'mensuel');
    out.push(row('monthly', L.length ? L.length + ' opération' + (L.length > 1 ? 's' : '') + (n ? ', ' + dWhen(n.i) + ' :<br>' + esc(n.label) : '') : 'Loyer, abonnements, remboursements', apRules(X))); }
  { const p = E.paydays(S, t + 100).find(x => x.i > Math.max(t, S.anchor)); out.push(row('pay', p && p.amount ? `la prochaine ${dWhen(p.i)}${p.assumed ? ',<br>date supposée' : ''}` : 'À renseigner', p && p.amount ? apNum(blE(p.amount), 'dans ' + days(p.i - t)) : '')); }
  { const P = realPace(); out.push(row('daily', S.daily.on ? `${money(S.daily.amount)} par jour${wdOn() ? ' en moyenne' : ''}${P ? ',<br>en vrai ' + money(P.vd) : ''}` : 'Non estimées', S.daily.on ? apDaily() : '')); }
  if (cdOn()) { const p = cdWait().pop(); out.push(`<button class="row bu-r" data-a="view" data-v="carte">${icon('carte')}<span class="grow">${VIEWS.carte}<span class="sub">${cdSub(p)},<br>débitée ${dWhen(p.d)}</span></span>${apNum(blE(p.a), 'à débiter')}</button>`); }
  else { const c = hChain().filter(z => z.tot != null && !z.err && !z.rec).pop(), w = c && ecartWord(c.ord), n = (S.log || []).filter(l => !l.rec).length;
    out.push(row('hist', c ? `${dWhen(c.l.i)}, <b class="${w === 'dans le prévu' ? '' : tone(c.ord)}">${w === 'dans le prévu' ? w : money(Math.abs(Math.round(c.ord))) + ' de ' + w}</b>` : n ? 'une mise à jour, ' + dWhen(S.log[S.log.length - 1].i) : 'Aucune mise à jour pour l\'instant', apHist())); }
  { const tr = (S.trips || []).filter(x => x.end >= t).sort((a, b) => a.start - b.start)[0], r = rvTot(), pd = pdPend().length ? pdTot() : 0, wait = [r.n ? (r.approx ? '≈ ' : '') + blE(r.v) + ' à recevoir' : '', pd ? blE(pd) + ' à débiter' : ''].filter(Boolean).join(', '), w = wiOn() ? wiList().length : 0;
    out.push(row('trips', [tr ? tripIco(tr) + ' ' + esc(tr.name) + ', ' + tripFrom(tr) : '', wait, !tr && w ? w + ' envie' + (w > 1 ? 's' : '') : ''].filter(Boolean).join('<br>') || 'Voyages, projets, sommes en attente', tr ? apNum(blE(tr.budget), tr.start > t ? 'dans ' + days(tr.start - t) : 'en cours') : '')); }
  if (featOn('prog')) { const P = E.progPlans(S, t), d = E.progDue(S, t).length; out.push(row('prog', P.length ? esc(budAnd([...new Set(P.map(p => pgName(p.dest)))])) + (d ? ` · <b class="pg-warn">${d} à valider</b>` : '') : 'Un versement par mois, compté d\'avance', P.length ? apNum(blE(P.reduce((s, p) => s + p.month, 0)), 'par mois') : '')); }
  return out.join('');
}
/* Vignettes : dessins de 146 × 44 ; seule sur sa ligne, une vignette met le sien à droite */
const AP_FX = { W: 146, lx: 0, cx: 44, rx: 141, nw: 5, cw: 6, hc: 30, slot: 2, gap: 2.6, min: 1.5, top: 1, bot: 1 };
/* le solde du cycle en cours (bleu) et des deux d'avant (gris), depuis la première saisie de chacun */
function apCmp() {
  const K = E.cycleCurves(S, T(), 3).map(c => ({ n: c.end - c.start, P: c.pts.filter(p => !p.est) })), C = K.filter((c, j) => c.P.length > (j ? 1 : 0)); if (C.length < 2 || !K[0].P.length) return '';
  const ev = c => c.P.map(p => [p.d, p.v - c.P[0].v]), V = C.flatMap(ev).map(p => p[1]), hi = Math.max(...V), lo = Math.min(...V), n = Math.max(...C.map(c => c.n), 1), X = d => (1 + d / n * 140).toFixed(1), Y = v => (4 + (hi - v) / Math.max(1, hi - lo) * 36).toFixed(1);
  const line = (c, col, w) => { const E1 = ev(c); return `<path d="M${X(E1[0][0])} ${Y(E1[0][1])}${E1.slice(1).map(p => `H${X(p[0])}V${Y(p[1])}`).join('')}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linejoin="round"/>`; }, z = ev(K[0]).pop();
  return apSvg([K[2], K[1]].map((c, j) => c && c.P.length > 1 ? line(c, ['#D9DBE1', '#A6A9B2'][j], 2) : '').join('') + line(K[0], '#2236D9', 2.6) + `<circle cx="${X(z[0])}" cy="${Y(z[1])}" r="3.4" fill="#2236D9"/>`, 146, 44);
}
/* aujourd'hui, puis la situation essayée : ce qui sort en plein, le libre en pointillés */
function apSit() {
  const Z = E.situation(S, T(), S.sit), top = Math.max(Z.now.in, Z.now.out, Z.next.in, Z.next.out, 1), bar = (X, y, c, on) => { const w = X.out / top * 144, f = Math.max(0, X.free) / top * 144; return (on ? `<rect x="0" y="${y}" width="${Math.max(3, w).toFixed(1)}" height="11" rx="4" fill="${c}"/>` : `<rect x=".6" y="${y + .6}" width="${Math.max(3, w - 1.2).toFixed(1)}" height="9.8" rx="4" fill="none" stroke="${c}" stroke-width="1.2" stroke-dasharray="3 2"/>`) + (f > 6 ? `<rect x="${(w + 2.6).toFixed(1)}" y="${y + .6}" width="${(f - 3.2).toFixed(1)}" height="9.8" rx="4" fill="none" stroke="${c}" stroke-width="1.2" stroke-dasharray="3 2" stroke-opacity=".6"/>` : ''); };
  return { Z, g: apSvg(bar(Z.now, 8, '#575A63', true) + bar(Z.next, 25, '#2236D9', Z.n > 0), 146, 44) };
}
/* une vignette, et une rangée de vignettes sous son titre (aussi pour raccourcis.js) ; k : la clé de sa fonction optionnelle (verrou.js) */
const buTile = (a, v, t, sub, g, k) => `<button class="bu-c"${k ? ` data-lk="${k}"` : ''} data-a="${a}" data-v="${v}"><span class="bu-ct"><b>${t}</b><span class="sub">${sub}</span></span>${k ? `<span class="lk-d">${g}</span>` : g}</button>`;
const buTiles = (t, L) => L.length ? `<section class="bu-cs"><h2>${t}</h2><div>${L.join('')}</div></section>` : '';
function budTiles() {
  const out = [];
  lkAdd(out, 'flux', () => { const F = fluxData('type'); if (!(F.tin && fxBase(F) > 0)) return null; const G = fluxFold(F); return ['fluxGo', '', 'Cash flow', 'où part la paie', fluxSVG(G, fluxLayout(G, AP_FX), '', true)]; });
  lkAdd(out, 'abos', () => { const D = aboData(); if (!D || D.empty) return null; const mx = D.L[0].year || 1, gap = 2 * (D.L.length - 1); let x = 0; return ['aboGo', '', 'Abonnements', blE(D.tot / 12) + ' par mois', apSvg(D.L.map(a => { const w = Math.max(2, a.year / D.tot * (144 - gap)), r = `<rect x="${x.toFixed(1)}" y="12" width="${w.toFixed(1)}" height="20" rx="${Math.min(4, w / 2).toFixed(1)}" fill="#7B4FD6" fill-opacity="${(.35 + .6 * a.year / mx).toFixed(2)}"/>`; x += w + 2; return r; }).join(''), 146, 44)]; });
  lkAdd(out, 'compare', () => { const g = apCmp(); return g && ['view', 'cmp', 'Comparer les cycles', 'celui-ci et ceux d\'avant', g]; });
  { const { Z, g } = apSit(); if (Z.now.in || Z.now.out) out.push(buTile('sitOpen', '', 'Changer de situation', Z.n ? 'libre : ' + blE(Z.now.free) + ' → ' + blE(Z.next.free) : 'autre loyer, autre salaire', g)); }
  return buTiles('Regarder de plus près', out);
}
