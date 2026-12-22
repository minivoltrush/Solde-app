/* Solde · fins de cycle : dernier solde connu avant chaque paie, comparé à la prévision.
   Dépend de : E.cycleEnd, S.history, S.cycles, scrubWrap (socle/graphe-doigt.js), numTable, info (socle/replis.js). */
/* ---------- historique des fins de cycle : dernier solde connu avant chaque paie ----------
   Points : saisies (src 'saisi'), soldes reconstitués depuis des relevés ('rec', écartés sauf si all), jours de l'ancien historique sans saisie ('imp'). */
function cyclePts(all) {
  const L = (S.log || []).filter(l => l.after != null && !l.err && (all || !l.rec)), real = new Set(L.filter(l => !l.rec).map(l => l.i));
  return L.map(l => ({ i: l.i, ts: hTs(l), v: l.after, src: l.rec ? 'rec' : 'saisi' })).concat((S.history || []).filter(h => !real.has(h.i) && !L.some(l => l.i === h.i)).map(h => ({ i: h.i, ts: h.i * 864e5, v: h.v, src: 'imp' }))).sort((a, b) => a.ts - b.ts);
}
function cycleRows(all) {
  const t = T(), conf = S.pay.list.map(p => p.i), guess = [], PT = cyclePts(all);
  if (PT.length) for (let k = E.mkey(PT[0].i); k <= E.mkey(t); k++) { if (conf.some(i => E.mkey(i) === k)) continue; guess.push(E.payOn(S, Math.floor(k / 12), k % 12)); }
  const pays = [...new Set(conf.concat(guess, Object.keys(S.cycles || {}).map(Number)))].filter(i => i <= t).sort((a, b) => a - b);
  const rows = []; let skip = 0;
  pays.forEach((p, n) => {
    const from = n ? pays[n - 1] : p - 40, h = PT.filter(x => x.i < p && x.i >= from).pop();
    if (!h) { skip++; return; }
    const f = S.cycles && S.cycles[p] !== undefined ? S.cycles[p] : null;
    rows.push({ p, v: h.v, at: h.i, f, gap: p - 1 - h.i, conf: conf.includes(p), src: h.src });
  });
  return { rows, skip };
}
/* L'accueil, les jours qui suivent la paie : une ligne sobre, le solde de fin et l'écart à la prévision. Elle part avec × ou une fois le
   bilan ouvert (S.cycSeen, jour de la paie), et ne revient qu'à la paie suivante. */
const cycSurplus = (p, c) => S.settings.surplus && c && c.diff >= 1000 && !(S.surplusDone || {})[p] ? Math.floor(c.diff / 1000) * 1000 : 0;
function cycHome(p, c, more) {
  const d = c.diff, bl = featOn('bilan'), txt = d == null ? 'en fin de cycle' : Math.abs(d) < 100 ? 'comme prévu' : `<span class="${tone(d)}">${signed(d)}</span> sur la prévision`;
  return `<div class="cy"><div class="cy-r"><${bl ? `button class="cy-m" data-a="bilanOpen" data-v="${p}"` : 'div class="cy-m"'}><span class="bl-h" style="margin:0">Cycle terminé le ${dm(p - 1)}</span><span class="cy-l"><b class="num">${money(c.v)}</b><span>${txt}</span>${bl ? '<u>Bilan</u>' : ''}</span></${bl ? 'button' : 'div'}><button class="cy-x" data-a="cycHide" data-v="${p}" aria-label="Masquer la fin de cycle">×</button></div>${more || ''}</div>`;
}
/* un écart en barre : à gauche de l'axe, moins que prévu ; à droite, plus. big : le plus grand écart du tableau. À 10 € près, dans le prévu. */
function cyBar(d, big) {
  const c = Math.abs(d) < 1000 ? 'z' : d < 0 ? 'm' : 'p', txt = c === 'z' ? 'dans le prévu' : (d < 0 ? '−' : '+') + (S.settings.hidden ? '••' : eur0(Math.abs(d)));
  return `<span class="cb ${c}"><i style="width:${(Math.abs(d) / big * 46).toFixed(1)}%"></i><b>${txt}</b></span>`;
}
function cyclesView() {
  const { rows, skip } = cycleRows(), bl = featOn('bilan'), R = rows.slice(-12), n = R.length;
  const why = 'Seuls vos soldes réellement saisis sont montrés, jamais d\'estimation. Le prévu est celui noté par l\'app au début de chaque cycle. Pour un chiffre plus juste, mettez vos soldes à jour la veille de la paie.' + (skip ? ' ' + skip + ' cycle' + (skip > 1 ? 's' : '') + ' sans saisie, non affiché' + (skip > 1 ? 's' : '') + '.' : '');
  const top = `<main class="page"><button class="link" data-a="view" data-v="" style="align-self:flex-start">‹ Solde</button><h1>Fins de cycle</h1>`;
  if (!n) return `${top}<div class="mut">Pas encore de fin de cycle avec un solde saisi.</div></main>`;
  /* barres : le solde de fin ; trait : le prévu. Au doigt, le cycle se lit au-dessus ; un toucher bref ouvre son bilan */
  const H = 120, all = R.flatMap(r => [r.v, r.f || 0]).concat(0), hi = Math.max(...all, 1), lo = Math.min(...all, 0), Y = v => 6 + (hi - v) / (hi - lo) * (H - 12), slot = 1 / Math.max(n, 6), x = k => (k + .5) * slot;
  const bars = R.map((r, k) => { const y0 = Y(0), y = Y(r.v), a = k * slot * 340, w = slot * 340; return `<rect x="${(a + w * .18).toFixed(1)}" y="${Math.min(y, y0).toFixed(1)}" width="${(w * .64).toFixed(1)}" height="${Math.max(1.5, Math.abs(y - y0)).toFixed(1)}" fill="${r.v >= 0 ? '#2236D9' : '#C8261B'}" fill-opacity="${k === n - 1 ? 1 : .42}"/>${r.f !== null ? `<path d="M${(a + w * .08).toFixed(1)} ${Y(r.f).toFixed(1)}h${(w * .84).toFixed(1)}" stroke="#101114" stroke-width="2" vector-effect="non-scaling-stroke"/>` : ''}`; }).join('');
  const rd = k => { const r = R[k]; return `<span>Paie du ${dm(r.p)} ${E.parts(r.p).y}${r.f !== null ? ' · prévu ' + money(r.f) : ''}</span><span><b>${money(r.v)}</b>${r.f !== null ? ` <span class="${tone(r.v - r.f)}">${signed(r.v - r.f)}</span>` : ''}</span>`; };
  const chart = scrubWrap('cyc', `<svg viewBox="0 0 340 ${H}" preserveAspectRatio="none" style="width:100%;height:${H}px;display:block" role="img" aria-label="Solde à la fin de chaque cycle"><path d="M0 ${Y(0).toFixed(1)}H340" stroke="#D9DBE1" vector-effect="non-scaling-stroke"/>${bars}</svg>`, R.map(r => ({ t: r.p, v: r.v / 100 })), { fx: x, panel: 'cyc-rd', panelFn: rd, onPick: bl ? k => { A.bilanOpen(R[k].p); render(); } : null });
  const ok = R.filter(r => r.f !== null), avg = Math.round(R.reduce((a, r) => a + r.v, 0) / n), big = Math.max(1, ...ok.map(r => Math.abs(r.v - r.f)));
  return `${top}<section><div id="cyc-rd" class="bl-rd" style="margin-top:0">${rd(n - 1)}</div>${chart}<div style="display:flex;font-size:11px;color:#8A8D96;margin-top:4px">${R.map(r => `<span style="width:${(slot * 100).toFixed(2)}%;text-align:center">${MOIS[E.parts(r.p).m]}</span>`).join('')}</div>
<div class="bl-leg"><span><i style="background:#2236D9"></i>solde avant la paie</span>${ok.length ? '<span><i style="background:#101114;height:2px"></i>prévu au départ</span>' : ''}${info(why)}</div></section>
<section id="cy-t">${numTable(['Paie du', 'Fin', 'Écart au prévu'], R.slice().reverse().map(r => { const c = [`${dm(r.p)} ${E.parts(r.p).y}${r.gap > 0 ? `<span class="sub">saisi ${r.gap} j avant</span>` : ''}`, `<strong class="${tone(r.v)}">${money(r.v)}</strong>`, r.f !== null ? cyBar(r.v - r.f, big) : '–']; return bl ? { c, a: 'bilanOpen', v: r.p } : { c }; }), n > 1 ? ['Moyenne', money(avg), ok.length ? cyBar(Math.round(ok.reduce((a, r) => a + r.v - r.f, 0) / ok.length), big) : '–'] : null)}${bl ? '<div class="mut" style="font-size:12px;margin-top:8px">Touchez un cycle pour son bilan.</div>' : ''}</section>
${featOn('compare') ? '<button class="row" data-a="view" data-v="cmp" style="min-height:52px"><span class="grow">Comparer les cycles<span class="sub">Les courbes superposées, jour après jour</span></span><span class="mut">›</span></button>' : ''}</main>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  cycHide: v => { const n = E.copy(S); n.cycSeen = Number(v); commit(n, 'Masqué. Le bilan reste dans Réglages › Historique › Fins de cycle'); return true; },
  surplusGo: v => { const L = E.cycleEnd(S, Number(v)), sp = L && L.diff ? Math.floor(L.diff / 1000) * 1000 : 0, best = bestLivret(sp), cc = (S.banks || [])[0]; ui.form = Object.assign(nf(), { from: cc ? 'cc:' + cc.id : '', to: best ? 's:' + best.id : '', amount: plain(sp), date: E.iso(T()), lab: 'Surplus du cycle', rule: false, seen: false, surplusFor: Number(v) }); ui.sheet = 'move'; },
  surplusNo: v => { S.surplusDone = Object.assign({}, S.surplusDone, { [v]: true }); save(); }
});
