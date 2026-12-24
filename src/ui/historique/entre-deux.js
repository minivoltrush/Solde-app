/* Historique · ce qui s'est passé entre deux jours : la feuille ouverte par une mesure sur la courbe des soldes (socle/mesure.js), et le journal
   limité à ces jours.
   Dépend de : hBetween, hBefore (calc/history.js), msOf, msLen (socle/mesure.js), PG_COL (epargne/programme.js), hHm (detail.js).
   Règle : rien n'est estimé ici. Le solde de départ, les opérations, le quotidien et le solde de fin tombent juste au centime (hBetween, testé) ;
   un écart ne s'explique pas à la main, il est dans le quotidien. */
/* la mesure posée sur la courbe des soldes, avec les deux mises à jour qu'elle relie ; null sans mesure */
const edOf = () => { const m = msOf('hist'); return m && m.k0 != null ? m : null; };
/* « en 14 jours », ou en heures dans la même journée */
function edLen(a, b) { if (b.i > a.i) return days(b.i - a.i); const mn = Math.max(1, Math.round((hTs(b) - hTs(a)) / 60000)), h = Math.floor(mn / 60); return h ? h + ' h' + (mn % 60 ? ' ' + String(mn % 60).padStart(2, '0') : '') : mn + ' min'; }
const edTitle = (a, b) => b.i > a.i ? msDates(a.i, b.i) : 'Le ' + dm(b.i) + (hHm(a) && hHm(b) ? ', de ' + hHm(a) + ' à ' + hHm(b) : '');
/* ce que la courbe des soldes sait mesurer : Vc, la mise à jour de chaque point */
function edMs(Vc) {
  return { val: (a, b) => ({ t: signed(Vc[b].l.after - Vc[a].l.after), c: '', n: 'en ' + edLen(Vc[a].l, Vc[b].l) }), title: (a, b) => edTitle(Vc[a].l, Vc[b].l), sub: (a, b) => edLen(Vc[a].l, Vc[b].l),
    body: () => '<button class="link" data-a="msOpen">Voir ce qui s\'est passé</button>', done: m => { m.k0 = Vc[m.a].k; m.k1 = Vc[m.b].k; ui.sheet = 'mesure'; } };
}
/* couleur d'une opération : celle de sa famille dans le cash flow (ce que l'app sait déjà d'elle, sans catégorie) */
function edCol(o, M) {
  if (o.a > 0) return '#0F7A36'; const mv = o.k === 'move' && (S.moves || []).find(m => m.t > hTs(M.a) && m.t <= hTs(M.b) && (m.lab || 'Virement') === o.l); if (mv) return PG_COL[/^i:/.test(mv.to) ? 'inv' : 'sav'];
  const e = o.x && (S.extras || []).find(x => x.id === o.x); if (e) return e.trip ? '#E0602B' : '#E0A100';
  const r = (S.monthly || []).find(x => x.label === o.l); return r && r.dest ? PG_COL[E.progKind(r.dest)] : r && E.isAbo(r) ? '#7B4FD6' : '#575A63';
}
/* la cascade : du solde de départ au solde de fin, les rentrées, les plus grosses sorties, les autres ensemble, puis le quotidien */
function edCascade(M, all) {
  const IN = M.ops.filter(o => o.a > 0), OUT = M.ops.filter(o => o.a < 0), few = (L, n) => all || L.length <= n + 1 ? [L, []] : [L.slice(0, n), L.slice(n)], [i1, i2] = few(IN, 2), [o1, o2] = few(OUT, 4), sum = L => L.reduce((t, o) => t + o.a, 0), nb = L => L.reduce((t, o) => t + o.n, 0);
  const R = [], op = o => R.push({ l: esc(o.l), n: o.n > 1 ? `<em>×${o.n}</em>` : '', d: o.a, c: edCol(o, M) }), more = (L, w) => { if (L.length) R.push({ l: `${nb(L)} autres${w}`, d: sum(L), c: L[0].a > 0 ? '#0F7A36' : '#575A63', more: true }); };
  i1.forEach(op); more(i2, ' rentrées'); if (M.rise) R.push({ l: 'Rentrée probable', d: M.rise, c: '#5DAE70' }); o1.forEach(op); more(o2, '');
  if (M.exc) R.push({ l: 'Exceptionnel', d: -M.exc, c: '#E0A100' }); if (M.gap) R.push({ l: 'Sans détail', d: M.gap, c: '#9A9CA3' }); R.push({ l: 'Quotidien', d: -M.spend, c: '#2236D9', q: true });
  let run = M.v0; R.forEach(r => { r.p = run; run += r.d; r.v = run; });
  const V = R.flatMap(r => [r.p, r.v]).concat(0), lo = Math.min(...V), sp = Math.max(...V) - lo || 1, x = v => (v - lo) / sp * 100, bar = (a, b, c) => `<i class="b" style="left:${x(Math.min(a, b)).toFixed(2)}%;width:${(Math.abs(b - a) / sp * 100).toFixed(2)}%;background:${c}"></i>`, zero = lo < 0 ? `<i class="z" style="left:${x(0).toFixed(2)}%"></i>` : '';
  const bal = (l, v, on) => `<div class="ms-r t"><span class="l">${dm(l.i)}</span><span class="g">${zero}${bar(0, v, v < 0 ? '#C8261B' : '#101114')}${on ? `<i class="k" style="left:${x(v).toFixed(2)}%"></i>` : ''}</span><b>${money(v)}</b></div>`;
  return `<div class="ms-w">${bal(M.a, M.v0, true)}${R.map(r => `<${r.more ? 'button data-a="msAll"' : 'div'} class="ms-r${r.q ? ' q' : ''}"><span class="l"><span>${r.l}</span>${r.n || ''}${r.more ? '<svg viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg>' : ''}</span><span class="g">${zero}${bar(r.p, r.v, r.c)}<i class="k" style="left:${x(r.v).toFixed(2)}%"></i></span><span>${r.d ? signed(r.d) : money(0)}</span></${r.more ? 'button' : 'div'}>`).join('')}${bal(M.b, M.v1)}</div>`;
}
/* la même période au cycle de paie d'avant : opérations, quotidien, et le total sorti du compte */
function edBefore(M, B) {
  const tot = X => X.out + X.exc + X.spend, V = [[M.in + M.rise, B.in + B.rise, 'Rentrées'], [M.out + M.exc, B.out + B.exc, 'Opérations'], [M.spend, B.spend, 'Quotidien']].filter(v => v[2] !== 'Rentrées' || v[0] || v[1]), mx = Math.max(1, ...V.flatMap(v => [v[0], v[1]])), w = v => (Math.max(0, v) / mx * 100).toFixed(1), d = tot(M) - tot(B);
  return `<div class="ms-h2"><h2>Contre le cycle d'avant</h2><span class="mut">${dm(B.i0)} → ${dm(B.i1)}</span></div>${V.map(([a, b, l]) => `<div class="ms-v"><div><span>${l}</span><span class="mut">${money(b)} → <b>${money(a)}</b></span></div><i style="width:${w(a)}%${l === 'Rentrées' ? ';background:#0F7A36' : ''}"></i><i class="o" style="width:${w(b)}%"></i></div>`).join('')}
<div class="ms-tt"><span>${M.in || B.in ? 'Sorti du compte, au total' : 'Au total'}</span><b class="${Math.abs(d) <= 1000 ? '' : d < 0 ? 'up' : 'down'}">${Math.abs(d) <= 1000 ? 'pareil, à 10 € près' : money(Math.abs(d)) + (d < 0 ? ' de moins' : ' de plus')}</b></div>`;
}
function mesureSheet() {
  const m = edOf(), M = m && hBetween(m.k0, m.k1); if (!M) { ui.sheet = null; return ''; }
  const B = M.gap ? null : hBefore(m.k0, m.k1), dq = M.plan == null ? null : M.spend - M.plan, big = signed(M.d), k = big.lastIndexOf(','), n = M.nOps;
  const say = `${n ? n + ' opération' + (n > 1 ? 's' : '') + ', et vos' : 'Aucune opération, seulement vos'} dépenses ${M.days ? 'de tous les jours' : 'du jour'}`;
  return head(edTitle(M.a, M.b)) + `<div><div class="num ms-n">${k < 0 ? big : big.slice(0, k) + '<small>' + big.slice(k) + '</small>'}</div><div class="mut">${say}</div></div>
${edCascade(M, ui.msAll)}
${dq == null ? '' : `<div class="ms-q"><b>${Math.abs(dq) <= 1000 ? 'Quotidien : comme prévu, à 10 € près' : `Quotidien : ${money(Math.abs(dq))} de ${dq > 0 ? 'plus' : 'moins'} que prévu`}</b><span>${money(M.spend)} dépensés, ${money(M.plan)} prévus.${M.trip ? ' Les jours d\'un projet comptent avec leur propre budget.' : ''}</span></div>`}
${B ? edBefore(M, B) : ''}`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  msOpen: () => { ui.msAll = false; ui.sheet = 'mesure'; },
  msAll: () => { ui.msAll = true; }
});
