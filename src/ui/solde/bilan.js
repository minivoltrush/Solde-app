/* Solde · le bilan d'un cycle (vue ui.view = 'bilan', ui.bilan = jour de la paie qui le clôt).
   Dépend de : E.cycleBook, E.cycleCurves, E.summary (calc/engine.js), hCycleStats, hChain (calc/history.js), Fins de cycle (cycles.js),
   scrubWrap (socle/graphe-doigt.js), fold, numTable, info (socle/replis.js), fluxPastCard (flux.js), dortBilan (epargne/dort.js).
   Règles (voir l'Aide) :
   - replié, le bilan tient sur un écran : le chiffre et son verdict, la courbe, puis une ligne par sujet avec son chiffre ;
   - déplié d'un toucher, un sujet est complet : une phrase, un graphique qui se lit au doigt, le tableau de ce qui le compose ;
   - un sujet n'apparaît que s'il dit quelque chose ; peu de saisies, peu de lignes ;
   - arrondis à l'euro dans les phrases, au centime dans les tableaux et pour un montant par jour ;
   - vouvoiement, phrases courtes et neutres : un cycle difficile est « plus serré », sans reproche ;
   - la fin regarde le cycle qui commence. */
const blE = v => S.settings.hidden ? '•• €' : fmt(Math.sign(v) * Math.round(Math.abs(v) / 100) * 100).replace(/,00(\s?€)$/, '$1');
const blD = v => S.settings.hidden ? '•• €' : fmt(Math.round(v));
const blDot = x => /\.$/.test(x) ? x : x + '.';
const blW = (k, w) => `<section class="bl-sec"><div class="bl-h">${k}</div>${w}</section>`;
/* un graphique du bilan : svg étiré sur la largeur, lu au doigt ; la lecture s'écrit dans la ligne posée au-dessus (id-rd) */
function blChart(id, H, inner, P, fx, rd, rest) {
  return `<div id="${id}-rd" class="bl-rd">${rest || rd(P.length - 1)}</div>` + scrubWrap(id, `<svg viewBox="0 0 320 ${H}" preserveAspectRatio="none" style="width:100%;height:${H}px;display:block" aria-hidden="true">${inner}</svg>`, P, { fx, panel: id + '-rd', panelFn: rd, rest: rest ? () => rest : null });
}
const blLine = (d, col, w, more) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linejoin="round" vector-effect="non-scaling-stroke" ${more || ''}/>`;
const blHor = (y, more) => `<line x1="0" x2="320" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#D9DBE1" vector-effect="non-scaling-stroke" ${more || ''}/>`;
/* échelle verticale commune : rend Y(v) */
const blY = (vs, H, p) => { const mn = Math.min(...vs), mx = Math.max(...vs); return v => p + (mx === mn ? .5 : (mx - v) / (mx - mn)) * (H - 2 * p); };
const blAx = (a, b) => `<div class="bl-ax"><span>${dm(a)}</span><span>${dm(Math.round((a + b) / 2))}</span><span>${dm(b)}</span></div>`;
/* la courbe du cycle, en marches ; ops : { jour: [opérations passées] } */
function blCurve(P, f, ops, start, end) {
  if (P.length < 2) return ''; const H = 128, n = Math.max(1, end - start + 1), vs = P.map(p => p.v).concat(f != null ? [f] : [], Math.min(...P.map(p => p.v)) < 0 ? [0] : []), Y = blY(vs, H, 8), X = d => d / n * 320;
  const d = P.map((p, k) => (k ? `H${X(p.d).toFixed(1)}V` : 'M' + X(p.d).toFixed(1) + ' ') + Y(p.v).toFixed(1)).join('') + 'H' + X(P[P.length - 1].d + 1).toFixed(1);
  const rd = k => { const p = P[k], L = (ops[p.i] || []).slice().sort((a, b) => Math.abs(b.a) - Math.abs(a.a)); return `<span>${dm(p.i)}${L.length ? ' · ' + esc(L[0].l.replace(' (date supposée)', '')) + ' ' + signed(L[0].a) + (L.length > 1 ? ' +' + (L.length - 1) : '') : ''}</span><b>${blD(p.v)}</b>`; };
  const mn = P.reduce((a, p) => p.v < a.v ? p : a), mx = P.reduce((a, p) => p.v > a.v ? p : a);
  return blChart('blc', H, `<path d="${d}V${H}H0Z" fill="#2236D9" fill-opacity=".07"/>${f != null ? blHor(Y(f), 'style="stroke:#8A8D96" stroke-dasharray="4 4"') : ''}${blLine(d, '#2236D9', 2.2)}`, P.map(p => ({ t: p.i, v: p.v / 100 })), k => (P[k].d + .5) / n, rd, `<span>Plus haut ${blE(mx.v)} · plus bas ${blE(mn.v)}, le ${dm(mn.i)}</span>`) + blAx(start, end) + (f != null ? '<div class="bl-leg"><span><i style="background:#2236D9"></i>votre solde</span><span><i class="dash"></i>fin prévue au départ</span></div>' : '');
}
/* barres : une par semaine ou par cycle ; B = [{ v, ref, on, neg, l }] */
function blBars(id, B, rd, rest) {
  const H = 72, n = B.length, hi = Math.max(...B.map(b => Math.max(b.v || 0, b.ref || 0)), 1), lo = Math.min(0, ...B.map(b => b.v || 0)), Y = v => 4 + (hi - v) / (hi - lo) * (H - 8), w = 320 / n, y0 = Y(0);
  return blChart(id, H, blHor(y0) + B.map((b, k) => `${b.v == null ? '' : `<rect x="${(k * w + w * .16).toFixed(1)}" y="${Math.min(Y(b.v), y0).toFixed(1)}" width="${(w * .68).toFixed(1)}" height="${Math.max(1.5, Math.abs(Y(b.v) - y0)).toFixed(1)}" fill="${b.col}"/>`}${b.ref != null ? `<path d="M${(k * w + w * .08).toFixed(1)} ${Y(b.ref).toFixed(1)}h${(w * .84).toFixed(1)}" stroke="#101114" stroke-width="1.8" vector-effect="non-scaling-stroke"/>` : ''}`).join(''), B.map(b => ({ t: b.t, v: b.v || 0 })), k => (k + .5) / n, rd, rest) + `<div class="bl-ax">${B.map(b => `<span style="flex:1;text-align:center">${b.l}</span>`).join('')}</div>`;
}
function bilanView() {
  const t = T(), p = ui.bilan || E.lastPay(S, t), end = p - 1, start = E.lastPay(S, end), K = E.cycleCurves(S, t, 13), closes = K.slice(1).map(k => k.end + 1), ix = closes.indexOf(p);
  const B = E.cycleBook(S, start, end), CH = hChain(), st = hCycleStats(start, end, CH), f = S.cycles && S.cycles[p] !== undefined ? S.cycles[p] : null, b = s => `<b>${s}</b>`, sg = v => (v > 0 ? '+' : v < 0 ? '−' : '') + blE(Math.abs(v)), tn = v => Math.abs(v) < 1000 ? '' : tone(v);
  const nav = `<div class="bl-nav"><button class="bl-arr" data-a="bilanOpen" data-v="${start}" aria-label="Cycle d'avant" ${ix < 0 || ix >= closes.length - 1 ? 'disabled' : ''}>‹</button><span>Cycle du ${dm(start)} au ${dm(end)}${E.parts(end).y !== E.parts(t).y ? ' ' + E.parts(end).y : ''}</span><button class="bl-arr" data-a="bilanOpen" data-v="${ix > 0 ? closes[ix - 1] : ''}" aria-label="Cycle suivant" ${ix > 0 ? '' : 'disabled'}>›</button></div>`;
  const top = (navPrev().k === 'v:cycles' ? backLink() : `<div class="set-t">${backLink()}<button class="link" data-a="navUp" data-v="v:cycles">Fins de cycle</button></div>`) + nav;
  if (B.end == null) return `<main class="page bl">${top}<h1 class="bl-t">Le bilan</h1><p class="bl-lede">Aucune mise à jour pendant ce cycle : il n'y a rien à raconter. Une saisie la veille de la paie suffit pour le prochain bilan.</p></main>`;
  const C = CH.filter(c => c.l && c.l.after != null && !c.err && c.l.i >= start && c.l.i <= end), OPS = C.flatMap(c => (c.pass || []).filter(o => o.a).map(o => ({ i: c.l.i, l: o.l, a: o.a, k: o.k }))), byDay = {}; OPS.forEach(o => { (byDay[o.i] = byDay[o.i] || []).push(o); });
  /* le chiffre et son verdict, la courbe du cycle */
  const df = f != null ? B.end - f : null, late = B.endI < end - 1;
  const lede = df == null ? 'en fin de cycle.' : Math.abs(df) <= 1000 ? 'en fin de cycle, comme prévu au départ.' : df > 0 ? `en fin de cycle, ${b(blE(df) + ' de mieux')} que prévu au départ.` : `en fin de cycle, ${b(blE(-df) + ' de moins')} que prévu au départ : un cycle plus serré.`;
  const kk = K.findIndex(k => k.start === start), Pc = kk >= 0 ? K[kk].pts.filter(x => !x.est) : [], prev = kk >= 0 ? K[kk + 1] : null, Pp = prev ? prev.pts.filter(x => !x.est) : [];
  const head = `<div class="bl-hero"><div class="num bl-big ${B.end < 0 ? 'down' : ''}">${blE(B.end)}</div><p class="bl-lede">${lede}</p>${late ? `<div class="bl-sub">${blDot("D'après votre dernière mise à jour du cycle, le " + dm(B.endI))}</div>` : ''}${blCurve(Pc, f, byDay, start, end)}</div>`;
  const thin = B.n < 3, F = [], add = (id, ...a) => F.push([id, a]);
  /* le quotidien, semaine par semaine */
  if (!thin && st.spend != null && st.plan) {
    const d = st.spend - st.plan, W = st.weeks, over = w => w.ord < -1000, wk = w => `<span>Semaine du ${dm(Math.max(w.a, start))} · prévu ${blE(w.prev)}</span><span><b>${blE(w.spent)}</b> <span class="${tn(w.ord)}">${sg(w.ord)}</span></span>`;
    add('bl-j', 'Le quotidien', blD(st.spend) + '<small> / jour</small>', `prévu ${blD(st.plan)}, sur ${days(st.days)}`, () => `<p class="bl-s">${Math.abs(d) < 50 ? 'Comme prévu, en moyenne.' : `${b(blD(Math.abs(d)) + (d < 0 ? ' de moins' : ' de plus'))} par jour que prévu, en moyenne.`}${st.trips ? ` Sans ${st.trips > 1 ? 'les ' + st.trips + ' jours' : 'le jour'} en projet, qui ${st.trips > 1 ? 'ont' : 'a'} ${st.trips > 1 ? 'leur' : 'son'} propre budget ; les semaines, elles, comptent tout.` : ''}</p>${W.length > 1 ? blBars('blw', W.map(w => ({ t: w.a, v: w.spent, ref: w.prev, col: over(w) ? '#C8261B' : '#2236D9', l: dm(Math.max(w.a, start)) })), k => wk(W[k]), st.worst ? wk(st.worst) : null) : ''}${W.length ? numTable(['Semaine du', 'Prévu', 'Dépensé', 'Écart'], W.map(w => [dm(Math.max(w.a, start)), blD(w.prev), blD(w.spent), `<span class="${tn(w.ord)}">${signed(w.ord)}</span>`]), W.length > 1 ? ['Total', blD(W.reduce((a, w) => a + w.prev, 0)), blD(W.reduce((a, w) => a + w.spent, 0)), signed(W.reduce((a, w) => a + w.ord, 0))] : null) : ''}`, d < -50 ? 'up' : d > 50 ? 'down' : '');
  }
  /* l'écart au prévu, cumulé au fil du cycle (le fantôme, s'il est activé) */
  if (!thin && st.ecart != null && st.G.length > 1) {
    const w = ecartWord(st.ecart), G = [{ i: start, v: 0 }].concat(st.G);
    add('bl-e', 'Écart au prévu', sg(st.ecart), st.big ? `le plus gros : ${sg(st.big.ord)} le ${dm(st.big.i)}` : 'cumulé sur le cycle', () => {
      const H = 88, Y = blY(G.map(g => g.v).concat(0), H, 6), X = i => (i - start) / Math.max(1, end - start) * 320, d = G.map((g, k) => (k ? 'H' + X(g.i).toFixed(1) + 'V' : 'M' + X(g.i).toFixed(1) + ' ') + Y(g.v).toFixed(1)).join('') + 'H320', col = Math.abs(st.ecart) <= 1000 ? '#575A63' : st.ecart > 0 ? '#0F7A36' : '#C8261B';
      const E5 = C.filter(c => c.ord != null && c.tot != null && Math.abs(c.ord) > 1000).sort((a, b) => Math.abs(b.ord) - Math.abs(a.ord)).slice(0, 5);
      return `<p class="bl-s">${w === 'dans le prévu' ? `Vous restez ${b('dans le prévu')}, à 10 € près.` : w === 'marge' ? `Une ${b('marge de ' + blE(st.ecart))} sur le quotidien${st.trips ? ' et les projets' : ''}.` : `Un ${b('dépassement de ' + blE(-st.ecart))} sur le quotidien${st.trips ? ' et les projets' : ''}.`}${S.settings.ghost && w !== 'dans le prévu' ? ` Votre fantôme finit ${blE(Math.abs(st.ecart))} ${st.ecart > 0 ? 'derrière' : 'devant'} vous.` : ''}</p>${blChart('blg', H, blHor(Y(0)) + blLine(d, col, 2), G.map(g => ({ t: g.i, v: g.v / 100 })), k => X(G[k].i) / 320, k => `<span>${dm(G[k].i)}</span><b>${signed(G[k].v)}</b>`)}${blAx(start, end)}${E5.length ? numTable(['Plus gros écarts', 'Écart'], E5.map(c => ({ c: [dm(c.l.i) + (c.l.note ? ' · ' + esc(c.l.note) : ''), `<span class="${tn(c.ord)}">${signed(c.ord)}</span>`], a: 'bilanPick', v: c.k }))) : ''}`; }, tn(st.ecart));
  }
  /* ce que vous avez gardé de la paie (et sur les 6 derniers cycles) */
  if (B.rate != null) {
    const R0 = K.slice(Math.max(0, kk), Math.max(0, kk) + 6).reverse().map(k => Object.assign(E.cycleBook(S, k.start, k.end), { start: k.start, last: k.end })), R = R0.slice(Math.max(0, R0.findIndex(r => r.rate != null))), ok = R.filter(r => r.rate != null), avg = ok.length >= 3 ? Math.round(ok.reduce((a, r) => a + r.rate, 0) / ok.length * 100) : null, pct = r => Math.round(r.rate * 100) + ' %';
    add('bl-k', 'Gardé de la paie', pct(B), blE(B.kept) + (avg != null ? ` · ${avg} % en moyenne` : ''), () => `<p class="bl-s">${B.kept > 0 ? `${b(blE(B.kept))} gardés${B.moved > 0 ? `, dont ${blE(B.moved)} mis de côté` : ''}.` : `Ce cycle a dépensé ${b(blE(-B.kept) + ' de plus')} que la paie${B.moved > 0 ? `, en comptant ${blE(B.moved)} mis de côté` : ''}.`}</p>${ok.length > 1 ? blBars('blr', R.map(r => ({ t: r.start, v: r.rate, col: r.rate < 0 ? '#C8261B' : r.start === start ? '#2236D9' : '#B9BDEB', l: MOIS[E.parts(r.last).m] })), k => `<span>Cycle du ${dm(R[k].start)} au ${dm(R[k].last)}</span><span>${R[k].rate == null ? 'pas de saisie' : `<b>${pct(R[k])}</b> · ${blE(R[k].kept)}`}</span>`, null) : ''}${numTable(['Le compte', 'Montant'], [['Solde avant la paie', blD(B.before)], ['Paie', blD(B.pay)], ['Solde en fin de cycle', blD(B.end)], ['Mis de côté', blD(B.moved)]], ['Gardé (fin + mis de côté − avant)', blD(B.kept)])}`, B.kept < 0 ? 'down' : '');
  }
  /* les opérations passées, telles que les mises à jour les ont comptées */
  if (OPS.length) { const inn = OPS.filter(o => o.a > 0).reduce((a, o) => a + o.a, 0), out = OPS.filter(o => o.a < 0).reduce((a, o) => a + o.a, 0), L = OPS.slice().sort((a, b) => a.i - b.i || b.a - a.a);
    add('bl-o', 'Opérations passées', sg(inn + out), `${OPS.length} opération${OPS.length > 1 ? 's' : ''} · entrées ${blE(inn)} · sorties ${blE(-out)}${st.late ? ` · ${st.late} en retard` : ''}`, () => numTable(['Comptées le', 'Montant'], L.map(o => [`${dm(o.i)} · ${esc(o.l.replace(' (date supposée)', ''))}`, `<span class="${tone(o.a)}">${signed(o.a)}</span>`]), ['Total', signed(inn + out)])); }
  /* l'argent qui dort : le plus bas du cycle, au regard du matelas (epargne/dort.js) */
  if (!thin) { const d = dortBilan(Pc, p === E.lastPay(S, t)); if (d) add('bl-d', 'L\'argent qui dort', d.val, d.sub, d.body); }
  /* contre le cycle d'avant, depuis la paie */
  if (!thin && Pc.length > 1 && Pp.length > 1) {
    const ev = P => P.map(x => ({ d: x.d, v: x.v - P[0].v })), A1 = ev(Pc), B1 = ev(Pp), dv = A1[A1.length - 1].v - B1[B1.length - 1].v;
    add('bl-v', 'Contre le cycle d\'avant', sg(dv), 'solde depuis la paie', () => {
      const H = 100, n = Math.max(A1[A1.length - 1].d, B1[B1.length - 1].d, 1), Y = blY(A1.concat(B1).map(x => x.v).concat(0), H, 6), ln = P => P.map((x, k) => (k ? 'L' : 'M') + (x.d / n * 320).toFixed(1) + ' ' + Y(x.v).toFixed(1)).join(''), at = (P, d) => { const x = P.filter(q => q.d <= d).pop(); return x ? x.v : 0; }, D = [...Array(n + 1)].map((_, d) => d);
      const B0 = E.cycleBook(S, prev.start, prev.end), s0 = hCycleStats(prev.start, prev.end, CH), rw = (l, x, y, u) => x == null || y == null ? null : [l, u(y), u(x), (z => `${z > 0 ? '+' : z < 0 ? '−' : ''}${u(Math.abs(z))}`)(x - y)], pc = v => Math.round(v * 100) + ' %';
      return `<p class="bl-s">${Math.abs(dv) <= 1000 ? 'Comme le cycle d\'avant, à 10 € près.' : `${b(blE(Math.abs(dv)) + (dv > 0 ? ' de mieux' : ' de moins bien'))} que le cycle d'avant.`}</p>${blChart('blv', H, blHor(Y(0)) + blLine(ln(B1), '#9A9CA3', 1.6) + blLine(ln(A1), '#2236D9', 2), D.map(d => ({ t: start + d, v: at(A1, d) / 100 })), k => k / n, d => `<span>Jour ${d + 1} · avant ${signed(at(B1, d))}</span><b>${signed(at(A1, d))}</b>`)}<div class="bl-leg"><span><i style="background:#2236D9"></i>ce cycle</span><span><i style="background:#9A9CA3"></i>le cycle d'avant</span></div>${numTable(['', 'Avant', 'Ce cycle', 'Écart'], [rw('Fin de cycle', B.end, B0.end, blE), rw('Par jour', st.spend, s0.spend, blD), rw('Gardé de la paie', B.rate, B0.rate, pc), rw('Écart au prévu', st.ecart, s0.ecart, v => (v < 0 ? '−' : '') + blE(Math.abs(v)))].filter(Boolean))}${featOn('compare') ? '<button class="bl-go" data-a="view" data-v="cmp">Comparer tous les cycles <span aria-hidden="true">›</span></button>' : ''}`; }, tn(dv));
  }
  /* les banques : de la veille de la paie à la fin du cycle */
  const L = (S.log || []).filter(l => !l.err && l.after != null), names = [...new Set(L.filter(l => l.i >= start && l.i <= end).flatMap(l => (l.banks || []).filter(x => !x.same).map(x => x.name)))];
  const bk = names.map(n => { const val = l => { const x = (l.banks || []).find(y => y.name === n); return x ? x.after : null; }, pre = L.filter(l => l.i < start && val(l) != null).pop(), inC = L.filter(l => l.i >= start && l.i <= end && val(l) != null), a0 = pre ? val(pre) : val(inC[0]), a1 = val(inC[inC.length - 1]); return { n, a0, a1, dv: a1 - a0, inC, val }; });
  if (bk.length) { const dv = bk.reduce((a, x) => a + x.dv, 0); add('bl-b', 'Vos banques', sg(dv), bk.length > 1 ? bk.length + ' comptes' : esc(bk[0].n), () => bk.map(x => `<button class="row bl-bk" data-a="histBank" data-v="${esc(x.n)}">${bankBadge(x.n, 24)}<span class="grow">${esc(x.n)}<span class="sub">${blE(x.a0)} → ${blE(x.a1)}</span></span>${x.inC.length > 1 ? hSpark(x.inC.map(l => ({ t: l.i, v: x.val(l) })), x.dv < 0 ? '#C8261B' : '#0F7A36') : ''}<strong class="${tn(x.dv)}">${sg(x.dv)}</strong></button>`).join(''), tn(dv)); }
  /* les mises à jour du cycle, chacune mène à l'historique */
  if (C.length) add('bl-m', 'Mises à jour', String(C.length), C.length > 1 ? (x => `une tous les ${num(x, 1).replace(',0', '')} jour${x >= 2 ? 's' : ''}`)((end - start + 1) / C.length) : '', () => numTable(['Le', 'Solde', 'Écart'], C.slice().reverse().map(c => ({ c: [dm(c.l.i) + (hHm(c.l) ? ' ' + hHm(c.l) : ''), blD(c.l.after), c.ord != null ? `<span class="${tn(c.ord)}">${signed(c.ord)}</span>` : '–'], a: 'bilanPick', v: c.k }))));
  const ids = F.map(x => x[0]), folds = F.length ? foldHead('Le détail', ids) + F.map(([id, a]) => fold(id, ...a)).join('') : '';
  /* le cycle qui commence (seulement pour le dernier cycle terminé) */
  let nxt = '';
  if (p === E.lastPay(S, t)) {
    const s = E.summary(S, t), big = E.ops(S, Math.max(t, S.anchor), s.pay.i).find(o => o.amount <= -10000 && o.kind !== 'voyage'), mon = E.weekMon(t);
    const X = ravNow(s), s1 = X.perDay != null ? `${b(blE(X.v))} à vivre jusqu'au ${dm(s.pay.i)}, soit ${b(blD(X.perDay) + ' par jour')}${X.parts.q.on ? ' en plus du quotidien' : ''}.` : `${b(blE(X.v))} à vivre jusqu'au ${dm(s.pay.i)}.`;
    const s2 = [s.low ? blDot(`Point bas prévu : ${blE(s.low.v)} le ${dm(s.low.i)}`) : '', big ? blDot(`Prochaine grosse opération : ${esc(big.label.replace(' (date supposée)', ''))} (${blE(big.amount)}), le ${dm(big.i)}`) : ''].filter(Boolean).join(' ');
    nxt = `<section class="bl-nx"><div class="bl-h">Le cycle qui commence</div><p class="bl-s">${s1}</p>${s2 ? `<div class="bl-sub">${s2}</div>` : ''}<div class="bl-act">${S.daily && S.daily.on ? `<button class="btn pri" data-a="weekOpen" data-v="${mon}">Fixer la semaine</button>` : ''}<button class="btn" data-a="view" data-v="">Voir l'accueil</button></div></section>`;
  }
  return `<main class="page bl">${top}${head}${thin ? '<div class="bl-sub" style="margin-bottom:6px">Peu de mises à jour pendant ce cycle : le bilan s\'en tient à l\'essentiel.</div>' : ''}${fluxPastCard(p)}${folds}${nxt}</main>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  bilanOpen: v => { if (!v) return true; { const p = Number(v), lp = E.lastPay(S, T()); if (p === lp && S.cycSeen !== p && !cycSurplus(p, E.cycleEnd(S, p))) { S.cycSeen = p; save(); } } ui.bilan = Number(v); ui.view = 'bilan'; ui.tab = 'home'; ui.sheet = null; window.scrollTo(0, 0); },
  bilanPick: v => { ui.view = null; ui.tab = 'settings'; ui.sub = 'hist'; ui.hview = ''; A.histPick(v); return true; }
});
