/* Bourse · fiche d'une ligne : cours sur une période (Yahoo), statistiques, ordres, alertes.
   Dépend de : clôtures gardées (bourse/clotures.js), lineEur (bourse/lignes.js), graphe au doigt. */
const RANGES = [['1mo', '1M'], ['6mo', '6M'], ['ytd', 'YTD'], ['1y', '1A'], ['5y', '5A']];
/* la courbe de la fiche, lue dans les clôtures gardées (bourse/clotures.js) ; sans série, la synchronisation la télécharge */
function detailFromStore() {
  const d = ui.detail, h = d && S.invest.holdings[d.k]; if (!h) return;
  if (isUnlisted(h)) { d.data = null; d.error = ''; d.busy = false; return; }
  const s = clOf(h.sym), off = (ui.clFail || []).includes(h.sym);
  d.data = s ? { meta: s.m, pts: clPts(s, d.range).map(p => [p[0] * 86400 + 43200, p[1]]) } : null;
  d.busy = !s && !off; d.error = !s && off ? (BR ? 'Données indisponibles. Vérifiez la connexion.' : 'Les données se chargent dans l\'app Android.') : '';
}
function loadDetail() {
  detailFromStore(); const d = ui.detail, h = S.invest.holdings[d.k];
  if (h && !isUnlisted(h) && (!clOf(h.sym) || Date.now() - clOf(h.sym).t > CL_GAP)) clSync(false);
}
function detailSheet() {
  const d = ui.detail, h = S.invest.holdings[d.k], q = S.invest.cache[h.sym], m = d.data && d.data.meta, pts = d.data ? d.data.pts : [];
  const cur = q ? (q.cur === 'EUR' ? '€' : q.cur) : '';
  let chart = '';
  if (pts.length > 1) {
    const v = pts.map(p => p[1]), mn = Math.min(...v), mx = Math.max(...v), W = 340, H = 150, up = v[v.length - 1] >= v[0];
    const path = pts.map((p, k) => (k ? 'L' : 'M') + (k / (pts.length - 1) * W).toFixed(1) + ' ' + (H - 6 - (p[1] - mn) / ((mx - mn) || 1) * (H - 12)).toFixed(1)).join('');
    const ch = (v[v.length - 1] / v[0] - 1) * 100, f0 = new Date(pts[0][0] * 1000);
    chart = `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span class="mut">Depuis le ${f0.getDate()} ${MOIS[f0.getMonth()]} ${f0.getFullYear()}</span>${unitPill('pfPct', !!S.settings.pfPct, 'Courbes de la Bourse en pourcentage')}<strong class="${up ? 'up' : 'down'}">${ch >= 0 ? '+' : '−'}${num(Math.abs(ch))} %</strong></div>` + scrubChart('dt', pts.map(p => ({ t: Math.floor(p[0] / 86400), v: p[1] })), { H: 150, unit: cur, label: S.settings.pfPct ? 'Variation du cours en pourcentage' : 'Évolution du cours', rel: !!S.settings.pfPct, bl: 'début' }) + `<div class="mut" style="display:flex;justify-content:space-between;font-size:12px"><span>min ${num(mn)} ${cur}</span><span>max ${num(mx)} ${cur}</span></div>`;
  }
  const stat = (l, v) => v == null || v === '' ? '' : `<div class="row" style="min-height:36px"><span class="grow mut">${l}</span><span>${v}</span></div>`;
  const val = q ? q.price * h.qty : null, LE = lineEur(h, q), gain = LE ? LE.ge : null, pcur = h.pruCur === 'EUR' ? '€' : cur;
  return head(esc(h.name || h.sym)) + `<div class="mut" style="display:flex;align-items:center;gap:8px">${bankBadge(h.bank, 22)}${envTag(envOf(h))}${h.bank ? esc(h.bank) + ' · ' : ''}${isUnlisted(h) ? 'non coté' : esc(h.sym)}${m ? ' · ' + esc(m.fullExchangeName || m.exchangeName || '') + ' · ' + esc(m.instrumentType === 'ETF' ? 'ETF' : m.instrumentType === 'EQUITY' ? 'Action' : m.instrumentType || '') : ''}</div>
<div style="display:flex;align-items:baseline;gap:4px 10px;flex-wrap:wrap"><span class="num" style="font-size:44px;white-space:nowrap">${q ? num(q.price) + ' ' + esc(cur) : '–'}</span>${q && q.cur !== 'EUR' && fx(q.cur) ? `<span class="mut" style="white-space:nowrap">≈ ${num(q.price * fx(q.cur))} €</span>` : ''}${q && !q.manual ? `<span class="${tone(q.price - q.prev)}" style="white-space:nowrap">${q.price >= q.prev ? '+' : '−'}${num(Math.abs((q.price / q.prev - 1) * 100))} % aujourd'hui</span>` : ''}</div>
${isUnlisted(h) ? `<div class="mut">Valorisation saisie le ${dm(h.unlisted.i)} ${E.parts(h.unlisted.i).y}. Mettez-la à jour avec « Modifier » quand vous avez un nouveau prix.</div>` : `<div class="segs">${RANGES.map(([k, l]) => `<button class="seg${d.range === k ? ' on' : ''}" data-a="detailRange" data-v="${k}" aria-pressed="${d.range === k}">${l}</button>`).join('')}</div>`}
${isUnlisted(h) ? '' : d.busy ? '<div class="mut" style="height:150px">Chargement…</div>' : d.error ? `<div class="warn">${esc(d.error)}</div>` : chart + ((ui.clFail || []).includes(h.sym) && pts.length && clStale() !== null ? `<div class="mut" style="font-size:12px">Courbe arrêtée au ${dm(Math.floor(pts[pts.length - 1][0] / 86400))}, pas encore actualisée (pas de connexion ?).</div>` : '')}
<div>${terOf(h) != null && val ? stat('Frais de gestion', num(terOf(h), 2) + ' % · ' + fmt(Math.round((LE ? LE.ve : 0) * terOf(h))) + ' par an') : ''}${m ? stat('Plus haut sur 52 semaines', num(m.fiftyTwoWeekHigh) + ' ' + cur) + stat('Plus bas sur 52 semaines', num(m.fiftyTwoWeekLow) + ' ' + cur) + stat('Écart au plus haut', m.fiftyTwoWeekHigh ? num((q.price / m.fiftyTwoWeekHigh - 1) * 100, 1) + ' %' : '') : ''}
${stat('Quantité', num(h.qty, h.qty % 1 ? 3 : 0))}${stat('Valeur', val == null ? '' : q.cur === 'EUR' ? money(Math.round(val * 100)) : num(val) + ' ' + esc(cur) + (fx(q.cur) != null ? ' · ≈ ' + money(Math.round(val * fx(q.cur) * 100)) : ''))}${stat('Prix de revient unitaire', h.pru ? num(h.pru) + ' ' + pcur : 'non renseigné')}${LE && LE.ce != null && pcur !== '€' ? stat('Coût total en euros', money(Math.round(LE.ce * 100)) + (LE.fxKnown ? ((h.orders || []).every(o => o.fxSet) ? ' · montant du relevé' : ' · change du jour d\'achat') : ' · change du jour')) : ''}${LE && LE.gn != null ? `<div class="row" style="min-height:36px"><span class="grow mut">Plus-value en ${esc(cur)}</span><span class="${tone(LE.gn)}">${LE.gn >= 0 ? '+' : '−'}${num(Math.abs(LE.gn))} ${esc(cur)} · ${num(Math.abs(LE.gnp), 1)} %</span></div>` : ''}${gain == null ? '' : `<div class="row" style="min-height:36px"><span class="grow mut">Plus-value en euros${cur !== '€' ? '<span class="sub">change compris</span>' : ''}</span><span class="${tone(gain)}">${gain >= 0 ? '+' : '−'}${fmt(Math.abs(Math.round(gain * 100)))} · ${num(Math.abs(LE.gp), 1)} %</span></div>`}</div>
${(() => { const P = E.position(h), os = (h.orders || []).slice().sort((a, b) => b.i - a.i); return `${P.real ? `<div class="row" style="min-height:36px"><span class="grow mut">Plus-value réalisée</span><span class="${tone(P.real)}">${P.real >= 0 ? '+' : '−'}${num(Math.abs(P.real))} ${esc(pcur)}${pcur !== '€' && LE ? ' · ' + (LE.realE >= 0 ? '+' : '−') + fmt(Math.abs(Math.round(LE.realE * 100))) : ''}</span></div>` : ''}
<div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px"><h2 style="margin:0">Ordres</h2><span style="display:flex;gap:6px"><button class="btn" data-a="newOrder" data-v="${d.k}" data-k="buy">Acheter</button><button class="btn" data-a="newOrder" data-v="${d.k}" data-k="sell">Vendre</button></span></div>
${os.length ? orderRows(os.map(o => ({ o, h, k: d.k }))) : `<div class="mut">Aucun ordre : l'historique suppose la quantité actuelle depuis toujours.</div><button class="btn pri" data-a="datePos" data-v="${d.k}" style="align-self:flex-start">Dater ma position</button>`}`; })()}
${divPart(h, d.k)}<h2 style="margin-top:8px">Alertes de cours</h2><div class="mut">Vérifiées chaque jour à l'heure de la notification.</div>
<label class="lab" for="al-up">Si le cours dépasse (${esc(cur)})<input id="al-up" class="in" inputmode="decimal" placeholder="aucune" value="${h.above ? num(h.above) : ''}" data-ch="alert" data-v="above"></label>
<label class="lab" for="al-dn">Si le cours passe sous (${esc(cur)})<input id="al-dn" class="in" inputmode="decimal" placeholder="aucune" value="${h.below ? num(h.below) : ''}" data-ch="alert" data-v="below"></label>
<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><a class="link" href="https://finance.yahoo.com/quote/${encodeURIComponent(h.sym)}">Voir sur Yahoo Finance</a><button class="btn pri" data-a="editHolding" data-v="${d.k}">Modifier</button></div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  openDetail: v => { ui.detail = { k: Number(v), range: '1mo', data: null, busy: false, error: '' }; ui.sheet = 'detail'; loadDetail(); },
  detailRange: v => { ui.detail.range = v; loadDetail(); }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  alert: (el, k) => { const n = E.copy(S); const v = Number(String(el.value).replace(',', '.')); n.invest.holdings[ui.detail.k][el.dataset.v] = v > 0 ? v : 0; prev = S; S = n; save(); ui.flash = ''; return render(); }
});
