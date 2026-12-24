/* Historique · comparer les cycles (vue ui.view = 'cmp') : le cycle en cours et les précédents superposés, alignés sur le jour du cycle.
   Courbes cumulables (pastilles), en évolution depuis la paie ou en solde ; avance en vert et retard en rouge sur le premier cycle choisi (E.curveGap) ; lecture au doigt ; bilan « au même jour ».
   Dépend de : E.cycleCurves, E.curveGap (calc/engine.js), scrubWrap (socle/graphe-doigt.js). Ouverte depuis l'historique des soldes et les fins de cycle.
   Règle : le cycle en cours est réel jusqu'à la dernière saisie, prévu ensuite (pointillés) ; un cycle sans saisie n'est pas proposé. */
const CMP_S = [[0, 'Ce cycle', '#2236D9'], [1, 'Cycle précédent', '#101114'], [2, 'Il y a 2 cycles', '#8A8D96'], [3, 'Il y a 3 cycles', '#B9BBC2'], [12, 'Il y a un an', '#0F7A36']];
function cmpView() {
  const t = T(), C = ui.cmp = ui.cmp || { on: { 1: true }, mode: 'evo' }, K = E.cycleCurves(S, t, 13), evo = C.mode !== 'bal';
  const back = `<button class="link" data-a="goHist" style="align-self:flex-start">‹ Historique des soldes</button><h1>Comparer les cycles</h1>`;
  const avail = CMP_S.filter(([k]) => K[k] && K[k].pts.length > (k ? 1 : 0)), cur = K[0];
  if (!cur.pts.length || avail.length < 2) return `<main class="page">${back}<div class="mut">Il faut au moins une mise à jour dans ce cycle et dans un cycle précédent pour comparer.</div></main>`;
  /* séries choisies : le cycle en cours toujours, les autres au choix ; en évolution, chaque point moins le premier du cycle */
  const sel = avail.filter(([k]) => !k || C.on[k]), base = k => K[k].pts[0].v, val = (k, p) => evo ? p.v - base(k) : p.v;
  const at = (k, d) => { const P = K[k].pts; let x = null; for (const p of P) { if (p.d <= d) x = p; else break; } return x && x.d === d ? x : x && d > P[P.length - 1].d ? null : x; };
  const maxD = Math.max(...sel.map(([k]) => K[k].end - K[k].start)), dT = t - cur.start;
  const vs = sel.flatMap(([k]) => K[k].pts.map(p => val(k, p))).concat(evo ? [0] : []), mn0 = Math.min(...vs), mx0 = Math.max(...vs), pad = (mx0 - mn0) * .08 || 1000, mn = mn0 - pad, mx = mx0 + pad;
  const W = 340, H = 200, X = d => d / Math.max(1, maxD) * W, Y = v => 6 + (mx - v) / (mx - mn) * (H - 12);
  const line = (P, k) => P.map((p, j) => (j ? 'L' : 'M') + X(p.d).toFixed(1) + ' ' + Y(val(k, p)).toFixed(1)).join('');
  const step = niceStep((mx - mn) / 4), ticks = []; for (let v = Math.ceil(mn / step) * step; v <= mx; v += step) ticks.push(v);
  /* les anciens cycles dessous, le cycle en cours par-dessus : réel en trait plein, prévu en pointillés */
  const paths = sel.slice().reverse().map(([k, , col]) => { if (k) return `<path d="${line(K[k].pts, k)}" fill="none" stroke="${col}" stroke-width="${k === 1 ? 1.8 : 1.5}" stroke-opacity="${k === 1 ? .8 : 1}" ${k === 12 ? 'stroke-dasharray="5 3"' : ''} stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
    const R = cur.pts.filter(p => !p.est), F = cur.pts.filter(p => p.est), F2 = R.length && F.length ? [R[R.length - 1]].concat(F) : F;
    return `${F2.length > 1 ? `<path d="${line(F2, 0)}" fill="none" stroke="${col}" stroke-width="2" stroke-dasharray="3 4" stroke-opacity=".75" vector-effect="non-scaling-stroke"/>` : ''}${R.length > 1 ? `<path d="${line(R, 0)}" fill="none" stroke="${col}" stroke-width="2.6" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>` : ''}${R.length ? `<circle cx="${X(R[R.length - 1].d).toFixed(1)}" cy="${Y(val(0, R[R.length - 1])).toFixed(1)}" r="3.5" fill="${col}"/>` : ''}`; }).join('');
  /* avance ou retard sur le premier cycle choisi : la surface entre les deux courbes, plus pâle dans la partie prévue */
  const ref = sel.find(([k]) => k), gap = ref ? E.curveGap(cur.pts.map(p => ({ d: p.d, v: val(0, p), est: p.est })), K[ref[0]].pts.map(p => ({ d: p.d, v: val(ref[0], p) }))) : [];
  const xy = (d, v) => X(d).toFixed(1) + ' ' + Y(v).toFixed(1), fills = gap.map(g => `<path d="M${g.pts.map(q => xy(q[0], q[1])).join('L')}L${g.pts.slice().reverse().map(q => xy(q[0], q[2])).join('L')}Z" fill="${g.up ? '#0F7A36' : '#C8261B'}" fill-opacity="${g.est ? .11 : .28}"/>`).join('');
  const key = (c, l) => `<span><i style="background:${c}"></i>${l}</span>`, legend = gap.length ? `<div class="cmp-k">${key('rgba(15,122,54,.38)', 'au-dessus ' + ({ 1: 'du cycle précédent', 12: 'd\'il y a un an' }[ref[0]] || 'd\'il y a ' + ref[0] + ' cycles'))}${key('rgba(200,38,27,.38)', 'en dessous')}${gap.some(g => g.est) ? '<span>plus pâle : prévu</span>' : ''}</div>` : '';
  const svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:${H}px;display:block" role="img" aria-label="Solde des cycles superposés, jour après jour">
${ticks.map(v => `<line x1="0" x2="${W}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="${evo && Math.abs(v) < step / 2 ? '#C9CBD2' : '#EEEFF2'}" stroke-width="1" ${evo && Math.abs(v) < step / 2 ? '' : 'stroke-dasharray="3 4"'} vector-effect="non-scaling-stroke"/>`).join('')}
${dT >= 0 && dT <= maxD ? `<line x1="${X(dT).toFixed(1)}" x2="${X(dT).toFixed(1)}" y1="0" y2="${H}" stroke="#2236D9" stroke-opacity=".25" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/>` : ''}${fills}${paths}</svg>
${ticks.map(v => `<span aria-hidden="true" class="cmp-ax" style="top:${(Y(v) - 15).toFixed(0)}px">${evo && v > 0 ? '+' : v < 0 ? '−' : ''}${S.settings.hidden ? '••' : Math.abs(Math.round(v / 100) || 0).toLocaleString('fr-FR') + ' €'}</span>`).join('')}`;
  /* lecture au doigt : un point par jour du cycle ; la bulle donne chaque cycle choisi ce jour-là et son écart au cycle en cours */
  const PD = Array.from({ length: maxD + 1 }, (_, d) => ({ t: cur.start + d, v: 0 }));
  const sg = v => (v > 0 ? '+' : v < 0 ? '−' : '') + (S.settings.hidden ? '••' : fmt(Math.abs(v)).replace(/,00\s?€$/, ' €'));
  const tip = (p, d) => { const c0 = at(0, d), v0 = c0 ? val(0, c0) : null; return `<span style="opacity:.75">${d + 1}${d ? 'e' : 'er'} jour du cycle · ${dm(cur.start + d)}</span>` + sel.map(([k, l, col]) => { const x = at(k, d); if (!x) return ''; const v = val(k, x), dv = k && v0 != null ? v0 - v : null; return `<br><span style="color:${k ? col === '#101114' ? '#fff' : col : '#9FB0FF'}">●</span> ${l} <strong>${evo ? sg(v) : money(v)}</strong>${!k && x.est ? ' <span style="opacity:.6">prévu</span>' : ''}${dv != null && Math.abs(dv) >= 100 ? ` <span style="color:${dv > 0 ? '#9FE0B4' : '#FF9A8F'}">ce cycle ${sg(dv)}</span>` : ''}`; }).join(''); };
  /* mesure entre deux jours du cycle : ce que chaque cycle choisi a gagné ou perdu entre les deux, et l'écart avec celui-ci */
  const nth = d => d + 1 + (d ? 'e' : 'er'), mv = (k, a, b) => { const x = at(k, a), y = at(k, b); return x && y ? { d: y.v - x.v, est: !k && y.est } : null; };
  const ms = { hollow: true, veil: true, tag: d => nth(d) + ' jour', title: (a, b) => `Du ${nth(a)} au ${nth(b)} jour`, sub: (a, b) => (m => m ? 'ce cycle' + (m.est ? ', prévu à partir d\'aujourd\'hui' : '') : 'ce cycle, pas encore de solde')(mv(0, a, b)), val: (a, b) => { const m = mv(0, a, b); return m ? { t: signed(m.d), c: tone(m.d) } : { t: '–', c: '' }; },
    body: (a, b) => { const m = mv(0, a, b); return sel.filter(([k]) => k).map(([k, l, col]) => { const x = mv(k, a, b); if (!x) return ''; const e = m ? m.d - x.d : null; return `<div class="ms-l"><i style="background:${col}"></i><span>${l}<span class="sub">${signed(x.d)}</span></span>${e == null ? '' : `<b class="${Math.abs(e) <= 1000 ? '' : tone(e)}">${Math.abs(e) <= 1000 ? 'pareil' : 'ce cycle ' + signed(e)}</b>`}</div>`; }).join(''); } };
  const chart = scrubWrap('cmp', `<div style="position:relative">${svg}</div>`, PD, { fx: d => d / Math.max(1, maxD), tip, ms });
  /* pastilles cumulables : le cycle en cours est fixe */
  const chips = avail.map(([k, l, col]) => `<button class="hf cmp-c${!k || C.on[k] ? ' on' : ''}" data-a="cmpTog" data-v="${k}" aria-pressed="${!k || !!C.on[k]}" ${k ? '' : 'disabled'}><i style="background:${col}"></i>${l}</button>`).join('');
  const segs = `<div class="segs">${[['evo', 'Depuis la paie'], ['bal', 'Solde']].map(([v, l]) => `<button class="seg${(evo ? 'evo' : 'bal') === v ? ' on' : ''}" data-a="cmpMode" data-v="${v}" aria-pressed="${(evo ? 'evo' : 'bal') === v}">${l}</button>`).join('')}</div>`;
  /* au même jour du cycle (aujourd'hui) et en fin de cycle */
  const r0 = at(0, dT), rows = sel.filter(([k]) => k).map(([k, l, col]) => { const x = at(k, dT), last = K[k].pts[K[k].pts.length - 1], e0 = cur.pts[cur.pts.length - 1]; if (!x || !r0) return '';
    const dv = val(0, r0) - val(k, x), de = val(0, e0) - val(k, last);
    return `<div class="row cmp-r"><i style="background:${col}"></i><span class="grow">${l}<span class="sub">${dm(K[k].start)} – ${dm(K[k].end)} · fin du cycle ${evo ? sg(val(k, last)) : money(last.v)}${S.settings.hidden ? '' : `, ce cycle ${de >= 0 ? 'devant' : 'derrière'} de ${fmt(Math.abs(de)).replace(/,00\s?€$/, ' €')} à la fin (prévu)`}</span></span><span class="badge ${Math.abs(dv) < 1000 ? '' : dv > 0 ? 'up' : 'down'}" style="${Math.abs(dv) < 1000 ? 'background:#EEEFF2;color:#575A63' : ''}">${sg(dv)}</span></div>`; }).join('');
  const p1 = C.on[1] && avail.some(([k]) => k === 1) ? at(1, dT) : null, head1 = r0 && p1 ? (() => { const dv = val(0, r0) - val(1, p1); return Math.abs(dv) < 1000 ? `Au ${dT + 1}${dT ? 'e' : 'er'} jour, ce cycle est au niveau du précédent, à 10 € près.` : `Au ${dT + 1}${dT ? 'e' : 'er'} jour, ce cycle est <strong class="${dv > 0 ? 'up' : 'down'}">${S.settings.hidden ? '••' : fmt(Math.abs(dv)).replace(/,\d\d\s?€$/, ' €')}</strong> ${dv > 0 ? 'au-dessus' : 'en dessous'} du précédent${evo ? ', depuis la paie' : ''}.`; })() : '';
  return `<main class="page">${back}
${head1 ? `<div class="cmp-h">${head1}</div>` : ''}
${segs}<div class="cmp-chips">${chips}</div>
<section>${chart}<div class="mut" data-ax="cmp" style="display:flex;justify-content:space-between;font-size:11px;margin-top:3px"><span>jour de paie</span><span>${Math.round(maxD / 2) + 1}e jour</span><span>veille de paie</span></div>${msCard('cmp')}
${legend}<div class="sub" style="margin-top:6px">${evo ? 'Chaque courbe part de 0 à la première mise à jour du cycle : on compare ce qui a été dépensé ou reçu depuis.' : 'Le solde de chaque cycle, jour par jour.'} Ce cycle est en bleu, réel jusqu'à la dernière mise à jour, prévu ensuite en pointillés. Glissez le doigt pour lire un jour.</div></section>
${rows ? `<section><h2>Au même jour, le ${dT + 1}${dT ? 'e' : 'er'}</h2>${rows}</section>` : ''}
</main>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  cmpTog: v => { const C = ui.cmp = ui.cmp || { on: { 1: true }, mode: 'evo' }; C.on[v] = !C.on[v]; },
  cmpMode: v => { const C = ui.cmp = ui.cmp || { on: { 1: true }, mode: 'evo' }; C.mode = v; }
});
