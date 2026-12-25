/* Épargne · graphiques : solde et intérêts cumulés sur un axe des dates commun, intérêts de l'année.
   Dépend de : graphe au doigt (socle/graphe-doigt.js), E.savingAt. */
/* Deux courbes sur un axe des dates commun (1er janv. → 31 déc.) : solde en haut, intérêts cumulés en bas. paid(i, j) : les intérêts déjà entrés dans le
   solde du jour i exclu au jour j ; la mesure entre deux jours les retire de ce qui a été versé */
function dualChart(bal, rows, marks, yy, span, paid) {
  const y = yy || YEAR(), d0 = span ? span.d0 : E.monthDay(y, 0, 1), N = (span ? span.d1 : E.monthDay(y, 11, 31)) - d0 + 1, W = 340, H1 = 110, H2 = 80, G = 18, H = H1 + G + H2 + 14;
  const X = i => (i - d0) / N * W, bmax = Math.max(1, ...bal), imax = Math.max(1, rows[rows.length - 1].cum);
  const Yb = v => 6 + (1 - v / bmax) * (H1 - 6), Yi = v => H1 + G + (1 - v / imax) * (H2 - 4);
  let pb = ''; bal.forEach((v, k) => { pb += (k ? 'H' + (k / N * W).toFixed(1) + 'V' : 'M0 ') + Yb(v).toFixed(1); }); pb += 'H' + W;
  let pi = 'M0 ' + Yi(0).toFixed(1); rows.forEach(q => { pi += 'H' + X(q.s).toFixed(1) + 'V' + Yi(q.cum).toFixed(1); }); pi += 'H' + W;
  const t = T(), now = t >= d0 && t < d0 + N ? X(t) : W;
  const mk = (marks || []).map(m => `<path d="M${X(m.i).toFixed(1)} 2V${H - 14}" stroke="#E0A100" stroke-dasharray="3 3"/><text x="${Math.min(X(m.i) + 3, W - 34).toFixed(1)}" y="${H1 + G - 4}" font-size="10" fill="#8A4B00">${num(m.r)} %</text>`).join('');
  const lab = (txt, yy) => `<text x="2" y="${yy}" font-size="10" fill="#575A63">${txt}</text>`;
  const cumAt = i => { let c = 0; rows.forEach(q => { if (q.s <= i) c = q.cum; }); return c; }, P = bal.map((v, k) => ({ t: d0 + k, v: v / 100 })), id = 'sv' + (marks ? marks.length : 0) + bal.length;
  const mv = (a, b) => { const put = Math.round(bal[b] - bal[a]) - (paid ? paid(P[a].t, P[b].t) : 0), won = Math.round(cumAt(P[b].t) - cumAt(P[a].t)); return { put, won, d: put + won }; };
  const ms = { in: true, base: H1, val: (a, b) => { const d = mv(a, b).d; return { t: signed(d), c: tone(d) }; }, sub: (a, b) => msLen(P[b].t - P[a].t) + (P[b].t > T() ? ', prévu à partir d\'aujourd\'hui' : ''), body: (a, b) => { const x = mv(a, b); return msTwo(x.put, x.put < 0 ? 'retirés' : 'versés', x.won, 'd\'intérêts'); } };
  return scrubWrap(id, `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:${H}px;display:block" role="img" aria-label="Solde et intérêts cumulés sur l'année">
<path d="M${now.toFixed(1)} 0H${W}V${H - 14}H${now.toFixed(1)}Z" fill="#F0F1F4"/>${mk}
<path d="${pb}V${H1}H0Z" fill="#2236D9" fill-opacity=".12"/><path d="${pb}" fill="none" stroke="#2236D9" stroke-width="2"/>${lab('Solde · max ' + money(bmax), 12)}
<path d="M0 ${H1 + G / 2}H${W}" stroke="#E3E4E8"/>
<path d="${pi}" fill="none" stroke="#0F7A36" stroke-width="2"/>${lab('Intérêts cumulés · ' + money(Math.round(imax)), H1 + G + 10)}
${span ? (() => { const out = []; for (let yr = E.parts(d0).y; yr <= E.parts(d0 + N - 1).y; yr++) { const jx = Math.max(0, X(E.monthDay(yr, 0, 1))); if (jx < W - 30) out.push(`<path d="M${jx.toFixed(1)} ${H1 + G / 2 - 3}v6" stroke="#C9CBD2"/><text x="${(jx + 2).toFixed(1)}" y="${H - 2}" font-size="10" fill="#575A63">${yr}</text>`); } return out.join(''); })() : [0, 3, 6, 9].map(m => `<text x="${X(E.monthDay(y, m, 1)).toFixed(1)}" y="${H - 2}" font-size="10" fill="#575A63">${MOIS[m]}</text>`).join('')}<text x="${W}" y="${H - 2}" font-size="10" fill="#575A63" text-anchor="end">31 déc.</text></svg>`, P, { Y: v => Yb(v * 100), step: true, ms, col: '#2236D9', tip: p => `<strong>${money(Math.round(p.v * 100))}</strong><br><span style="opacity:.75">${dm(p.t)}${span ? ' ' + E.parts(p.t).y : ''} · intérêts ${money(Math.round(cumAt(p.t)))}${p.t > T() ? ' · prévu' : ''}</span>` }) + msCard(id);
}
/* les intérêts entrés dans le solde de plusieurs livrets entre deux jours ; L : leurs comptes, lists : leurs opérations (E.savingOps) */
const svPaid = (L, lists) => (i, j) => L.reduce((t, a, k) => t + E.intIn(a, i + 1, j, lists[k]), 0);
function yearBalance(a, list, yy) { const y = yy || YEAR(), d0 = E.monthDay(y, 0, 1), n = E.monthDay(y, 11, 31) - d0 + 1, out = []; for (let k = 0; k < n; k++) out.push(E.savingAt(a, d0 + k, list)); return out; }
function interestChart(a, it, yy) {
  const W = 340, H = 120, max = Math.max(1, it.rows[23].cum), X = k => k / 24 * W, Y = v => H - 16 - v / max * (H - 26);
  let d = 'M0 ' + Y(0); it.rows.forEach((q, k) => { d += 'H' + X(k).toFixed(1) + 'V' + Y(q.cum).toFixed(1); }); d += 'H' + W;
  const y = yy || YEAR(), marks = E.rateList(a).filter(x => E.parts(x.i).y === y).map(x => { const p = E.parts(x.i), k = p.m * 2 + (p.d >= 16 ? 1 : 0); return `<path d="M${X(k).toFixed(1)} 4V${H - 14}" stroke="#E0A100" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/><text x="${Math.min(X(k) + 3, W - 40).toFixed(1)}" y="12" font-size="10" fill="#8A4B00">${num(x.r)} %</text>`; }).join('');
  const now = E.parts(T()), kn = E.parts(T()).y === y ? now.m * 2 + (now.d >= 16 ? 1 : 0) : 24;
  const P = it.rows.map((q, k) => ({ t: q.s, v: q.cum / 100, q: q.gain }));
  return scrubWrap('it' + a.id, `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:${H}px;display:block" role="img" aria-label="Intérêts cumulés sur l'année"><path d="M${X(kn).toFixed(1)} 0H${W}V${H - 14}H${X(kn).toFixed(1)}Z" fill="#F0F1F4"/>${marks}<path d="${d}" fill="none" stroke="#0F7A36" stroke-width="2"/><text x="0" y="${H - 2}" font-size="10" fill="#575A63">janv.</text><text x="${W}" y="${H - 2}" font-size="10" fill="#575A63" text-anchor="end">31 déc.</text></svg>`, P, { fx: k => (k + 1) / 24, Y: v => Y(v * 100), col: '#0F7A36', tip: p => `<strong>${money(Math.round(p.v * 100))}</strong> cumulés<br><span style="opacity:.75">quinzaine du ${dm(p.t)}${p.t > T() ? ' · prévu' : ''}</span>` });
}
