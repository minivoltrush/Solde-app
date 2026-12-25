/* Prévisionnel · la courbe en tête de Budget › Prévisionnel : le solde prévu cycle par cycle, et dessous, à leur date, les voyages et projets,
   les envies puis les sommes attendues. Le jour d'une envie, la courbe baisse de son prix ; en pointillés, ce qu'elle serait sans. Un doigt lit un jour, deux font défiler (panChart, socle/graphe-doigt.js). Un repère touché ouvre sa feuille.
   Dépend de : E.project, E.paydays (calc/engine.js), rvPend, rvLate (recevoir.js), tripIco (voyages.js), wiIco, wiBuys (envies/envies.js).
   Règle : le solde vient du moteur ; une somme à recevoir se place sous la courbe, jamais dedans. */
/* fenêtre : d'aujourd'hui à la fin du dernier voyage connu, ou un peu après la dernière envie (62 à 100 jours), décalée de ui.pvPan jours, vers l'avant seulement */
const PV_PAN = 180;
function pvWin(t) {
  const last = Math.max(0, ...(S.trips || []).filter(tr => tr.end >= t).map(tr => tr.end - t + 6).concat(wiBuys(t).map(x => x.i - t + 16)).filter(n => n <= 100)), n = Math.max(62, last);
  const pan = Math.max(0, Math.min(PV_PAN, ui.pvPan || 0));
  return { x0: t + pan, x1: t + pan + n - 1, pan };
}
function pvCourbe() { return S.banks.length ? `<div class="fz-h">Solde prévu</div><div class="pv-cw">${pvCourbeIn()}</div>` : ''; }
function pvCourbeIn() {
  const t = Math.max(T(), S.anchor), { x0, x1, pan } = pvWin(t), PJ = E.project(S, x1 + 45, t), P0 = PJ.v, WB = wiBuys(t), P = {}, W = 354, H = 132, N = x1 - x0 + 1;
  const pays = E.paydays(S, x1 + 45).filter(p => p.i > t).map(p => p.i), X = i => (i - x0) / N * W, pc = i => ((i - x0) / N * 100).toFixed(2);
  Object.keys(P0).forEach(i => { P[i] = P0[i] - WB.reduce((s, x) => s + (x.i <= i ? x.a : 0), 0); }); const w0 = WB.length ? Math.max(Math.min(...WB.map(x => x.i)), x0) : null, less = w0 != null && w0 <= x1;
  const vals = [0]; for (let i = x0; i <= x1; i++) vals.push(P[i], P0[i]);
  const mn = Math.min(...vals), mx = Math.max(...vals) || 1, Y = v => H - 4 - (v - mn) / (mx - mn || 1) * (H - 30);
  const line = (u, w, V = P) => { let d = ''; for (let i = u; i <= w; i++) d += (i === u ? 'M' + X(i).toFixed(1) + ' ' : 'V') + Y(V[i]).toFixed(1) + 'H' + X(i + 1).toFixed(1); return d; };
  /* un bleu par cycle, plus clair à mesure qu'on s'éloigne ; dedans, le solde prévu la veille de la paie qui le ferme */
  const cyc = [t, ...pays].map((u, k, L) => ({ k, u: Math.max(u, x0), w: Math.min((L[k + 1] || x1 + 1) - 1, x1), end: L[k + 1] ? L[k + 1] - 1 : null })).filter(c => c.u <= c.w);
  const op = k => k === 0 ? 1 : k === 1 ? .55 : k % 2 ? .4 : .28;
  const seen = pays.filter(i => i > x0 && i <= x1), at = (i, w) => `clamp(${w}px,${pc(i)}%,calc(100% - ${w}px))`;
  const hov = ui.pvHov != null && ui.pvHov >= x0 && ui.pvHov <= x1 ? ui.pvHov : null, hx = hov == null ? 0 : (hov - x0 + .5) / N * 100;
  const day = hov == null ? [] : (PJ.byDay[hov] || []).concat(WB.filter(x => x.i === hov).map(x => ({ label: x.e.name, amount: -x.a })));
  const tip = hov == null ? 'Le montant : la veille de chaque paie. Un doigt lit un jour, deux font défiler.' : day.length ? day.map(e => e.label + ' ' + signed(e.amount)).join(', ') : 'Aucune opération prévue.';
  /* repères sous la courbe : placés d'après leur date et rangés sur la première ligne libre, tous ensemble, pour que rien ne saute en défilant */
  const M = [], DX = W / N;
  (S.trips || []).filter(tr => tr.end >= t).sort((a, b) => a.start - b.start).forEach(tr => { const u = Math.max(tr.start, t); M.push({ x: (u - t) * DX, w: Math.max(30, (tr.end - u + 1) * DX), tr }); });
  WB.forEach(x => M.push({ x: (x.i - t) * DX, w: 30, tr: { wi: x.e, i: x.i } })); M.sort((a, b) => a.x - b.x);
  rvPend().filter(r => r.dueI != null).map(r => ({ r, i: Math.max(r.dueI, t) })).sort((a, b) => a.i - b.i).forEach(({ r, i }) => M.push({ x: (i - t) * DX, w: Math.min(190, 26 + 7 * r.name.length), r }));
  const lanes = kind => { const E1 = []; M.filter(m => m[kind] && m.x < (N + PV_PAN) * DX).forEach(m => { let l = E1.findIndex(e => e + 4 <= m.x); if (l < 0) l = E1.length; E1[l] = m.x + m.w; m.l = l; }); return E1.length; };
  const nT = lanes('tr'), nR = lanes('r'), LH = 30, off = pan * DX, box = m => `left:${((m.x - off) / W * 100).toFixed(2)}%;width:${(m.w / W * 100).toFixed(2)}%;top:${(m.r ? nT + m.l : m.l) * LH}px`;
  const marks = M.filter(m => m.l != null && m.x + m.w > off && m.x < off + W).map(m => m.tr && m.tr.wi ? `<button class="pv-m tr wi" data-a="wiOpen" data-v="${esc(m.tr.wi.id)}" style="${box(m)}" aria-label="${esc(m.tr.wi.name)}, le ${dm(m.tr.i)}"><i aria-hidden="true">${wiIco(m.tr.wi)}</i></button>` : m.tr ? `<button class="pv-m tr" data-a="openTrip" data-v="${esc(m.tr.id)}" style="${box(m)}" aria-label="${esc(m.tr.name)}, du ${dm(m.tr.start)} au ${dm(m.tr.end)}"><i aria-hidden="true">${tripIco(m.tr)}</i></button>`
    : `<button class="pv-m rv${rvLate(m.r) ? ' late' : ''}" data-a="openRecv" data-v="${esc(m.r.id)}" style="${box(m)}"><i aria-hidden="true"></i><span>${esc(m.r.name)}</span></button>`).join('');
  /* mois : au premier du mois, sauf trop près des bords */
  const mo = []; for (let i = x0 + 1; i <= x1; i++) { const p = E.parts(i); if (p.d === 1 && X(i) > (pan ? 104 : 84) && X(i) < W - 24) mo.push(`<span style="left:${pc(i)}%">${MOIS_L[p.m]}</span>`); }
  return `<div class="pv-ch" id="pv-ch" data-x0="${x0}" data-x1="${x1}"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Solde prévu du ${dm(x0)} au ${dm(x1)}">
${cyc.map(c => `<path d="${line(c.u, c.w)}V${H}H${X(c.u).toFixed(1)}Z" fill="#2236D9" fill-opacity="${op(c.k)}"/>`).join('')}${less ? `<path d="${line(w0, x1, P0)}" fill="none" stroke="#2236D9" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/>` : ''}
${mn < 0 ? `<path d="M0 ${Y(0).toFixed(1)}H${W}" stroke="#C8261B" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>` : ''}
${seen.map(i => `<path d="M${X(i).toFixed(1)} 16V${H}" stroke="#101114" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/>`).join('')}</svg>
${seen.map(i => `<span class="pv-pay" style="left:${at(i, 40)}">paie ${dm(i)}</span>`).join('')}
${cyc.map(c => { const v = c.end == null ? null : P[c.end], w = X(c.w + 1) - X(c.u); return v == null || w < 56 ? '' : `<span class="pv-ev${c.k ? ' d' : ''}${v < 0 ? ' ng' : ''}" style="left:${pc(c.u)}%">${S.settings.hidden ? '••••' : (v < 0 ? '−' : '') + Math.abs(Math.round(v / 100)).toLocaleString('fr-FR')} €</span>`; }).join('')}
${hov == null ? '' : `<i class="pv-cur" style="left:${hx.toFixed(2)}%"></i><i class="pv-dot" style="left:${hx.toFixed(2)}%;top:${Y(P[hov]).toFixed(1)}px"></i><div class="pv-tip" style="left:clamp(48px,${hx.toFixed(2)}%,calc(100% - 48px))"><b class="num">${money(P[hov])}</b><span>${dm(hov)}</span></div>`}</div>
${nT + nR ? `<div class="pv-ms" style="height:${(nT + nR) * LH}px">${marks}</div>` : ''}
<div class="pv-ax"><span class="s">${pan ? dmy(x0) : 'aujourd\'hui'}</span>${mo.join('')}</div>
<div class="pv-tp" aria-live="polite"><span>${esc(tip)}</span>${pan ? '<button class="pv-now" data-a="pvNow">‹ Aujourd\'hui</button>' : ''}</div>`;
}
panChart('pv-ch', { draw: pvCourbeIn, pan: () => ui.pvPan || 0, setPan: n => { ui.pvPan = n; ui.pvPan = pvWin(Math.max(T(), S.anchor)).pan; return ui.pvPan; }, hov: () => ui.pvHov, setHov: i => { ui.pvHov = i; } });
Object.assign(A, { pvNow: () => { ui.pvPan = 0; ui.pvHov = null; } });
