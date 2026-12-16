/* Solde · fins de cycle : dernier solde connu avant chaque paie, comparé à la prévision.
   Dépend de : E.cycleEnd, S.history, S.cycles. */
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
function cyclesView() {
  const { rows, skip } = cycleRows(), bl = featOn('bilan');
  const R = rows.slice(-12), mx = Math.max(1, ...R.map(r => Math.abs(r.v)), ...R.filter(r => r.f !== null).map(r => Math.abs(r.f))), W = 340, H = 150, bw = W / Math.max(R.length, 1);
  const zero = R.some(r => r.v < 0 || (r.f || 0) < 0) ? H / 2 : H - 16, Y = v => zero - v / mx * (zero - 8);
  const bars = R.map((r, k) => `<rect x="${(k * bw + bw * .2).toFixed(1)}" y="${Math.min(Y(r.v), zero).toFixed(1)}" width="${(bw * .6).toFixed(1)}" height="${Math.abs(Y(r.v) - zero).toFixed(1)}" rx="3" fill="${r.v >= 0 ? '#2236D9' : '#C8261B'}"/>${r.f !== null ? `<path d="M${(k * bw + bw * .1).toFixed(1)} ${Y(r.f).toFixed(1)}h${(bw * .8).toFixed(1)}" stroke="#101114" stroke-width="2.5" stroke-dasharray="4 2"/>` : ''}<text x="${(k * bw + bw / 2).toFixed(1)}" y="${H - 2}" font-size="10" fill="#575A63" text-anchor="middle">${MOIS[E.parts(r.p).m]}</text>`).join('');
  return `<main class="page"><button class="link" data-a="view" data-v="" style="align-self:flex-start">‹ Solde</button><h1>Fins de cycle</h1>${featOn('compare') ? '<button class="row" data-a="view" data-v="cmp" style="min-height:52px"><span class="grow">Comparer les cycles<span class="sub">Les courbes superposées, jour après jour</span></span><span class="mut">›</span></button>' : ''}
${R.length ? `<section><svg viewBox="0 0 ${W} ${H}" style="width:100%;height:${H}px;display:block" role="img" aria-label="Solde à la fin de chaque cycle"><path d="M0 ${zero}H${W}" stroke="#D9DBE1"/>${bars}</svg>
<div class="mut" style="font-size:12px;display:flex;gap:14px;margin-top:6px"><span><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:#2236D9;margin-right:4px"></span>solde saisi avant la paie</span><span>- - - prévu au début du cycle</span></div></section>
<div>${R.slice().reverse().map(r => `<${bl ? `button class="row" data-a="bilanOpen" data-v="${r.p}"` : 'div class="row"'} style="min-height:58px;gap:10px"${bl ? ` aria-label="Bilan du cycle qui finit le ${dm(r.p - 1)}"` : ''}><span class="grow">Paie du ${dm(r.p)} ${E.parts(r.p).y}<span class="sub">saisi le ${dm(r.at)}${r.gap > 0 ? ', ' + days(r.gap) + ' avant la veille de paie' : ', la veille de paie'}${r.f !== null ? ' · prévu ' + money(r.f) : ' · pas de prévision notée'}</span></span><span style="text-align:right"><strong class="${tone(r.v)}">${money(r.v)}</strong>${r.f !== null ? `<span class="sub ${tone(r.v - r.f)}">${signed(r.v - r.f)}</span>` : ''}</span>${bl ? '<span class="mut" aria-hidden="true">›</span></button>' : '</div>'}`).join('')}</div>${bl ? '<div class="mut" style="font-size:12px">Touchez un cycle pour son bilan.</div>' : ''}` : '<div class="mut">Pas encore de fin de cycle avec un solde saisi.</div>'}
<div class="mut" style="font-size:12px">Seuls vos soldes réellement saisis sont montrés, jamais d'estimation. La prévision est celle notée par l'app au début de chaque cycle.${skip ? ' ' + skip + ' cycle' + (skip > 1 ? 's' : '') + ' sans saisie, non affiché' + (skip > 1 ? 's' : '') + '.' : ''} Pour un chiffre plus juste, mettez vos soldes à jour la veille de la paie.</div></main>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  surplusGo: v => { const L = E.cycleEnd(S, Number(v)), sp = L && L.diff ? Math.floor(L.diff / 1000) * 1000 : 0, best = bestLivret(sp), cc = (S.banks || [])[0]; ui.form = Object.assign(nf(), { from: cc ? 'cc:' + cc.id : '', to: best ? 's:' + best.id : '', amount: plain(sp), date: E.iso(T()), lab: 'Surplus du cycle', rule: false, seen: false, surplusFor: Number(v) }); ui.sheet = 'move'; },
  surplusNo: v => { S.surplusDone = Object.assign({}, S.surplusDone, { [v]: true }); save(); }
});
