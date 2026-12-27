/* Locations · leurs prêts (ui.loc = 'prets') : ce qui reste dû, ce qu'il vous restera chaque mois quand chacun sera fini, sur quel prêt rendre de l'argent en
   avance, puis le capital et les intérêts de l'année.
   Dépend de : E.locYears, locPrepay, locTax (calc/locations.js), loE, loS, loTop (locations.js), loFit (logement.js), bdName, bdLName (epargne/biens.js).
   Règles : l'impôt est recalculé chaque année, avec moins d'intérêts à déduire ; ce que rapporte un remboursement en avance est net, une fois retirés
   l'indemnité de la banque et l'impôt en plus ; un prêt se corrige sur sa page de Biens et dettes. */
/* la fin d'un prêt sur l'axe des années : 2034,6 */
const loFy = i => { const p = E.parts(i); return p.y + (p.m + p.d / 31) / 12; };
const loRate = l => l.lines ? [...new Set(l.lines.map(y => num(y.r)))].map(r => r + '\u00a0%').join(' et ') : 'sans intérêts';
function loSteps(N, LL) {
  const Y = E.locYears(S, T(), S.ix || {}, N), E1 = LL.filter(q => q.x.end), end = Math.max(...E1.map(q => loFy(q.x.end))), y0 = Y[0].y, last = Y[Y.length - 1], y1 = Math.max(last.y + 1, Math.ceil((end - .1 * y0) / .9)), W = 357, H = 176, X = v => (v - y0) / (y1 - y0) * W;
  const V = Y.map(q => q.left), hi = Math.max(1, ...V), lo = Math.min(0, ...V), top = hi + (hi - lo) * .34, bot = lo ? lo - (hi - lo) * .3 : 0, Z = v => (top - v) / (top - bot) * H, z = Z(0), pts = Y.map((q, k) => `${X(q.y).toFixed(1)} ${Z(q.left).toFixed(1)}L${X(k < Y.length - 1 ? q.y + 1 : y1).toFixed(1)} ${Z(q.left).toFixed(1)}`).join('L'), D = `M0 ${z.toFixed(1)}L${pts}L${W} ${z.toFixed(1)}Z`;
  const svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" width="100%" height="${H}" role="img" aria-label="Ce qu'il vous restera chaque mois, année après année"><defs><pattern id="lop" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#F4F5F7"/><rect width="2" height="6" fill="#D3D5DC"/></pattern><clipPath id="loa"><rect width="${W}" height="${z.toFixed(1)}"/></clipPath><clipPath id="lob"><rect y="${z.toFixed(1)}" width="${W}" height="${(H - z).toFixed(1)}"/></clipPath></defs><path d="${D}" fill="#2236D9" clip-path="url(#loa)"/>${lo ? `<path d="${D}" fill="url(#lop)" clip-path="url(#lob)"/><path d="M0 ${z.toFixed(1)}H${W}" stroke="#101114" stroke-width="1" vector-effect="non-scaling-stroke"/>` : ''}</svg>`;
  /* aujourd'hui, le dernier palier, puis ceux d'entre les deux s'ils tiennent ; chaque étiquette au-dessus des marches qu'elle survole */
  const at = y => Y.find(q => q.y === y) || last, over = (a, b) => Math.max(0, ...Y.filter((q, k) => X(q.y) < b && X(k < Y.length - 1 ? q.y + 1 : y1) > a).map(q => q.left)), nm = L => { const s = bdName(L[0].g); return L.length > 1 ? 'prêts finis' : (s.length > 18 ? s.slice(0, 17) + '…' : s) + ' payé'; }, ends = [...new Set(E1.map(q => E.parts(q.x.end).y))].sort((a, b) => a - b), short = v => loS(v).length;
  const lab = (x, v, s, r) => { const w = Math.max(short(v) * 11.5, s.length * 6.4), a = r ? W - w : x; return { t: `<b class="num${v < 0 ? ' down' : ''}">${loS(v)}</b><br>${esc(s)}`, w, h: 36, r, at: [[a, Math.max(0, Z(over(a, a + w)) - 42)]] }; };
  const L = [lab(0, V[0], 'aujourd\'hui')]; if (ends.length) L.push(lab(0, last.left, ends.length > 1 || E1.length > 1 ? 'tout est payé' : 'prêt fini', true)); ends.slice(0, -1).forEach(e => L.push(lab(X(e + 1), at(e + 1).left, nm(E1.filter(q => E.parts(q.x.end).y === e)))));
  const labs = loFit(L).map(l => `<span class="lo-t${l.r ? ' r' : ''}" style="${l.r ? 'right:0' : `left:${(l.x / W * 100).toFixed(1)}%`};top:${l.y.toFixed(0)}px">${l.t}</span>`).join(''), pc = v => (X(v) / W * 100).toFixed(2);
  return `<section><div class="dt-k">Ce qu'il vous restera chaque mois</div><div class="lo-g">${scrubWrap('lop', svg, Y.map(q => ({ t: E.monthDay(q.y, 5, 1), v: q.left })), { fx: k => X(Y[k].y + .5) / W, tip: (p, k) => `<strong>${loS(Y[k].left)}</strong> <span style="opacity:.75">par mois en ${Y[k].y}</span>` })}${labs}</div>
<div class="lo-ln">${LL.map(({ l, x, g, n }) => { const e = x.end ? loFy(x.end) : null; return `<button data-a="bdOpen" data-v="l:${esc(l.id)}"><span class="h"><b>${esc(n > 1 ? bdLName(l) : bdName(g))}</b> <em>${n > 1 ? esc(bdName(g)) + ', ' : ''}${loRate(l)}</em><strong>${blE(x.due)}</strong></span>${e ? `<span class="tk"><i style="width:${pc(e)}%"></i><small style="left:${pc(e)}%">${E.parts(x.end).y}</small></span>` : `<span class="sub">${x.free ? 'à votre rythme, sans date de fin' : 'la mensualité ne couvre pas les intérêts'}</span>`}</button>`; }).join('')}</div>
<p class="fi-no">Loyers et charges d'aujourd'hui. L'impôt monte quand il y a moins d'intérêts à déduire : le reste baisse un peu entre deux fins de prêt.</p></section>`;
}
/* de l'argent en plus : le prêt où il rapporte le plus */
function loExtra(N) {
  const a = ui.loPre || 1000000, P = E.locPrepay(S, T(), S.ix || {}, a, N); if (!P.length) return ''; const one = P.length === 1, mx = Math.max(1, ...P.map(q => q.net));
  return `<section><div class="dt-k">${blE(a)} de plus ${one ? 'sur ce prêt' : ': sur quel prêt ?'}</div><div class="segs" role="group" aria-label="Somme à rendre en avance">${[500000, 1000000, 2000000, 5000000].map(v => `<button class="seg${v === a ? ' on' : ''}" data-a="locPre" data-v="${v}" aria-pressed="${v === a}">${fmt(v).replace(/,00(\s?€)$/, '$1')}</button>`).join('')}</div>
<div class="lo-av">${P.map((q, i) => `<div${i || q.net <= 0 ? '' : ' class="on"'}><span class="h"><b>${esc(bdName(q.g))}</b><strong>${q.net > 0 ? blE(q.net) + ' gagnés' : 'rien à gagner'}</strong></span><i style="width:${Math.max(1, q.net / mx * 100).toFixed(1)}%"></i><small>${q.r ? `prêt à ${num(q.r)}\u00a0%` : 'prêt sans intérêts'}, ${q.a < a ? `entièrement rendu avec ${blE(q.a)}` : `fini ${q.mo > 1 ? q.mo + ' mois' : 'un mois'} plus tôt`}</small></div>`).join('')}</div>
<p class="fi-no">Les intérêts et l'assurance évités, une fois retirés l'indemnité de la banque et l'impôt en plus.</p></section>`;
}
function loLoans(N) {
  const y = YEAR(), LL = N.A.flatMap(a => a.x.L.map(q => ({ l: q.l, x: q.x, g: a.g, n: a.x.L.filter(z => !z.x.done && z.x.due).length }))).filter(q => !q.x.done && q.x.due).sort((a, b) => (a.x.end || 1e9) - (b.x.end || 1e9)), due = LL.reduce((s, q) => s + q.x.due, 0), pay = N.tot.pay; if (!LL.length) return `<main class="page bd">${loTop('Vos prêts')}<p>Plus aucun prêt à rembourser : vos logements loués sont entièrement à vous.</p></main>`;
  const X = E.locTax(S, y, T(), S.ix || {}), cap = X.A.reduce((s, z) => s + z.cap, 0), cost = X.A.reduce((s, z) => s + z.int + z.ins, 0), real = [X.V, X.M].some(q => q && q.reg === 'reel') || X.C.length, line = (a, s, v) => `<div class="bd-l lo-c"><span class="grow">${a}${s ? `<span class="sub">${s}</span>` : ''}</span><strong>${v}</strong></div>`;
  return `<main class="page bd">${loTop(LL.length > 1 ? 'Vos prêts' : 'Votre prêt')}
<div class="lo-h"><div class="num bd-big">${blE(due)}</div><p>encore dus${LL.length > 1 ? ` sur ${LL.length} prêts` : ''}${pay ? `, ${loE(pay)} par mois` : ''}</p></div>
${LL.some(q => q.x.end) ? loSteps(N, LL) : `<section>${LL.map(q => bdLine(esc(bdName(q.g)), blE(q.x.due), 'à votre rythme', ['bdOpen', 'l:' + q.l.id])).join('')}</section>`}
${loExtra(N)}
${cap || cost ? `<section><div class="dt-k">En ${y}</div>${line('Capital remboursé', 'devient à vous', blE(cap))}${line('Intérêts et assurance', real ? 'se déduisent des loyers, au réel' : 'au forfait, ils ne changent pas l\'impôt', blE(cost))}</section>` : ''}</main>`;
}
/* actions de cette vue (data-a) */
Object.assign(A, { locPre: v => { ui.loPre = Number(v); } });
