/* Bourse · fiche d'une ligne (feuille ui.sheet = 'detail', ui.detail.k : son rang) : ce qu'elle vaut, le cours face au prix payé en moyenne (vert
   au-dessus, rouge en dessous), un rond par achat, l'alerte de prix posée (un trait bleu, sur toutes les périodes ; hors du cadre, son étiquette au
   bord), la fourchette d'un an, ce que chaque achat vaut aujourd'hui.
   Dépend de : E.costSteps, orderGains, yearRange (calc/ligne.js), clôtures gardées (clotures.js), lineEur, shortName (lignes.js), ordList
   (ordre-programme.js), divPart (dividendes.js), raRow (racheter.js), soRow, soOn (prevenir.js), scrubWrap (socle/graphe-doigt.js).
   Règles : la fiche dit où en est la ligne ; symbole, frais, change et modifications sont derrière « ⋯ » (ui.detail.more). Les cours sont dans la
   devise de cotation, la valeur et les gains en euros. */
const LN_R = [['1mo', '1M'], ['6mo', '6M'], ['1y', '1A'], ['5y', '5A'], ['buy', 'Depuis l\'achat']];
/* premier achat daté ; null sans lui (position saisie sans date) */
const lnFirst = h => (h.orders || []).reduce((m, o) => o.side === 'buy' && o.i > 0 && (m === null || o.i < m) ? o.i : m, null);
/* période dessinée ; « Depuis l'achat » : un premier jour, avec un peu de place avant le premier rond */
const lnFrom = (h, r) => { if (r !== 'buy') return r; const f = lnFirst(h); return f - Math.max(4, Math.round((T() - f) * .03)); };
/* la courbe, lue dans les clôtures gardées (clotures.js) ; sans série, la synchronisation la télécharge */
function detailFromStore() {
  const d = ui.detail, h = d && S.invest.holdings[d.k]; if (!h) return;
  if (isUnlisted(h)) { d.P = d.m = null; d.error = ''; d.busy = false; return; }
  const s = clOf(h.sym), off = (ui.clFail || []).includes(h.sym);
  d.m = s ? s.m : null; d.P = s ? clPts(s, lnFrom(h, d.range)).map(p => ({ t: p[0], v: p[1] })) : null;
  d.busy = !s && !off; d.error = !s && off ? (BR ? 'Données indisponibles. Vérifiez la connexion.' : 'Les données se chargent dans l\'app Android.') : '';
}
function loadDetail() {
  detailFromStore(); const d = ui.detail, h = S.invest.holdings[d.k];
  if (h && !isUnlisted(h) && (!clOf(h.sym) || Date.now() - clOf(h.sym).t > CL_GAP)) clSync(false);
}
/* nombre de parts (masqué avec les montants), devise du cours, pourcentage signé */
const lnQty = (v, d) => S.settings.hidden ? '••' : num(v, v % 1 ? d || 3 : 0);
const lnParts = v => lnQty(v) + (v >= 2 || S.settings.hidden ? ' parts' : ' part');
const lnCur = (h, q) => curLab(q ? q.cur : natOf(h));
const lnPc = (v, d) => { const r = Number(v.toFixed(d === undefined ? 1 : d)); return (r > 0 ? '+' : r < 0 ? '−' : '') + num(Math.abs(r), d === undefined ? 1 : d) + ' %'; };
/* le prix payé en moyenne, dans la devise du cours : saisi en euros sur un titre étranger, il est converti au change du jour (le trait coupe alors
   le cours là où le gain en euros s'annule). Rend [{ i, v }], une marche par jour d'ordre ; sans ordre, le prix de revient saisi */
function lnSteps(h, q) {
  const k = h.pruCur === 'EUR' && q && q.cur !== 'EUR' ? 1 / (fx(q.cur) || 1) : 1, L = E.costSteps(h).map(x => ({ i: x.i, v: x.v == null ? null : x.v * k }));
  return L.length ? L : h.pru ? [{ i: 0, v: h.pru * k }] : [];
}
const lnCost = (h, q) => { const L = lnSteps(h, q), x = L[L.length - 1]; return x && x.v ? x.v : null; };
/* repères du temps sous une courbe : le début, puis des jours, des mois ou des années assez espacés, et la fin ; fr(jour) : part de la largeur, first : le
   premier texte, s'il n'est pas celui du premier jour */
function lnAxis(x0, x1, fr, end, first) {
  const n = x1 - x0, p0 = E.parts(x0), L = [];
  if (n <= 62) for (let i = x0 + 7; i < x1; i += 7) L.push([fr(i), dm(i)]);
  else if (n > 1000) for (let y = p0.y + 1; E.monthDay(y, 0, 1) < x1; y++) L.push([fr(E.monthDay(y, 0, 1)), String(y)]);
  else for (let m = p0.m + 1, st = n > 540 ? 6 : n > 290 ? 3 : n > 150 ? 2 : 1; ; m++) { const i = E.monthDay(p0.y + Math.floor(m / 12), m % 12, 1); if (i >= x1) break; if ((m + 1) % st === 0) L.push([fr(i), MOIS[m % 12]]); }
  const R = [[0, first || (n <= 62 ? dm(x0) : MOIS[p0.m] + ' ' + p0.y)]], max = end.length > 8 ? .74 : .84; L.forEach(l => { if (l[0] > (R.length > 1 ? R[R.length - 1][0] + .13 : .27) && l[0] < max) R.push(l); });
  return `<div class="ln-ax" data-ax="ln">${R.map(([f, t]) => `<span style="left:${(f * 100).toFixed(1)}%${f ? ';transform:translateX(-50%)' : ''}">${t}</span>`).join('')}<span style="right:0">${end}</span></div>`;
}
/* la mesure entre deux jours : le cours en % (après une baisse, le jour où il est revenu au même prix), puis vos parts, dans la devise du cours */
function lnMs(h, q, P) {
  const u = lnCur(h, q), f = c => S.settings.hidden ? '•••• ' + u : num(c / 100).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ' + u, mv = (a, b) => E.priceMove(P, a, b), own = (h.orders || []).length && !(h.pruCur === 'EUR' && q && q.cur !== 'EUR');
  return { col: (a, b) => P[b].v < P[a].v ? '#C8261B' : '#0F7A36', val: (a, b) => { const r = mv(a, b).pct; return { t: lnPc(r), c: tone(Math.round(r * 10)) }; }, sub: (a, b) => 'le cours, en ' + msLen(P[b].t - P[a].t), body: (a, b) => {
    const m = mv(a, b), x = own ? E.heldMove(h, P[a].t, P[a].v, P[b].t, P[b].v) : null, c = x && Math.round(x.d * 100), back = m.back, y = back && E.parts(back).y !== E.parts(T()).y ? ' ' + E.parts(back).y : '';
    return `<div class="ms-say">De ${num(P[a].v)} à ${num(P[b].v)} ${esc(u)}${P[b].v < P[a].v ? back ? `, puis <b>revenu au même prix le ${dm(back)}${y}</b>` : b < P.length - 1 ? ', <b>pas encore revenu à ce prix</b>' : '' : ''}.</div>${x && (x.q0 || x.q1) ? `<div class="ms-own"><span>Vos parts</span><b class="${tone(c)}">${(c > 0 ? '+' : c < 0 ? '−' : '') + f(Math.abs(c))}</b></div>${msGain(Math.round(x.put * 100), Math.round(x.won * 100), f)}` : ''}`; } };
}
/* où poser l'étiquette d'une alerte pour ne rien cacher : boîtes au-dessus puis au-dessous du trait, du début vers la fin ; la première où ni la courbe,
   ni un achat, ni une autre étiquette ne passe, sinon la moins gênante. y : le trait ; w : largeur (part du dessin) ; edge : -1 en bas du cadre, 1 en
   haut, hors du cadre. yAt(part) : hauteur de la courbe ; dots : [{x, y}] ; taken : [{a, b, t, u}] déjà posées */
function lnSpot({ y, w, edge, H, max, yAt, dots, taken }) {
  let best = null; const rows = edge ? [edge < 0 ? H - 22 : 0] : [y - 25, y + 4];
  rows.forEach((t, r) => [0, .16, .32, .48, .64, .8].forEach(a0 => {
    const a = Math.min(a0, max - w), b = a + w, u = t + 21; let s = t < -4 || u > H + 2 ? 500 : 0; for (let k = 0; k <= 16; k++) { const v = yAt(a + (b - a) * k / 16); if (v > t - 3 && v < u + 3) s += 1; }
    dots.forEach(d => { if (d.x > a - .02 && d.x < b + .02 && d.y > t - 6 && d.y < u + 6) s += 6; }); taken.forEach(o => { if (o.a < b + .01 && o.b > a - .01 && o.t < u + 2 && o.u > t - 2) s += 100; });
    if (!best || s < best.s) best = { s, a, b, t, u };
  })); return best;
}
/* Le cours et le prix payé. nx : le prochain ordre programmé (zone hachurée à droite, de largeur fixe) ; first : le premier repère du temps. Rend { html, ch (variation du cours sur
   la période), out (prix payé hors du dessin, qui écraserait la courbe : -1 plus bas, 1 plus haut), buys, sells } */
function lnChart(h, q, P, nx, first) {
  const H = 196, W = 1000, x0 = P[0].t, x1 = P[P.length - 1].t, fb = nx ? .08 : 0, fr = i => Math.max(0, Math.min(1, (i - x0) / ((x1 - x0) || 1))) * (1 - fb), f1 = x => x.toFixed(1), X = i => f1(fr(i) * W), u = lnCur(h, q), eurIn = h.pruCur === 'EUR' && q && q.cur !== 'EUR';
  const st = lnSteps(h, q), seg = st.map((x, k) => ({ a: Math.max(x0, x.i), b: Math.min(x1, k + 1 < st.length ? st[k + 1].i : x1), v: x.v })).filter(x => x.v != null && x.b > x.a);
  /* échelle : les cours, et le prix payé s'il ne les écrase pas */
  const V = P.map(p => p.v), a0 = Math.min(...V), b0 = Math.max(...V), cv = seg.map(x => x.v), a1 = Math.min(a0, ...cv), b1 = Math.max(b0, ...cv), ref = Math.max(b0 - a0, b0 * .01), fit = b1 - a1 <= 2.4 * ref; let mn = fit ? a1 : a0, mx = fit ? b1 : b0;
  /* l'alerte entre dans l'échelle tant que la courbe garde au moins un tiers de la hauteur */
  const al = SO_S.filter(s => h[s] > 0).map(s => ({ s, v: h[s] })).sort((a, b) => Math.abs(a.v - V[V.length - 1]) - Math.abs(b.v - V[V.length - 1]));
  al.forEach(x => { const lo = Math.min(mn, x.v), hi = Math.max(mx, x.v); x.edge = hi - lo <= 3 * ref ? 0 : x.v < mn ? -1 : 1; if (!x.edge) { mn = lo; mx = hi; } });
  const padT = 34, padB = 10, Y = x => padT + (1 - (x - mn) / ((mx - mn) || 1)) * (H - padT - padB), Yc = x => f1(Math.max(0, Math.min(H, Y(x))));
  const cur = P.map((p, k) => (k ? 'L' : 'M') + X(p.t) + ' ' + f1(Y(p.v))).join(''), line = seg.map((x, k) => (k && seg[k - 1].b === x.a ? 'V' : `M${X(x.a)} `) + Yc(x.v) + 'H' + X(x.b)).join('');
  const over = seg.map(x => `M${X(x.a)} 0H${X(x.b)}V${Yc(x.v)}H${X(x.a)}Z`).join(''), under = seg.map(x => `M${X(x.a)} ${Yc(x.v)}H${X(x.b)}V${H}H${X(x.a)}Z`).join('');
  /* un rond par achat, à son prix (sur la courbe s'il a été saisi en euros) ; sa surface dit l'argent mis ; trop serrés, ils se réunissent */
  const near = i => P.reduce((r, p) => p.t <= i ? p.v : r, P[0].v), dots = [], O = (h.orders || []).filter(o => o.i >= x0 && o.i <= x1).slice().sort((a, b) => a.i - b.i);
  O.forEach(o => {
    const m = o.qty * o.price, buy = o.side === 'buy', x = fr(o.i), y = eurIn ? near(o.i) : o.price, l = dots[dots.length - 1];
    if (l && l.buy === buy && (x - l.x) * 350 < 9) { const t = l.m + m; l.x += (x - l.x) * m / t; l.y += (y - l.y) * m / t; l.m = t; } else dots.push({ x, y, m, buy });
  });
  const B = dots.filter(x => x.buy).map(x => x.m), top = Math.max(1e-9, ...B), rm = B.length > 14 ? 6.5 : top > 2.5 * Math.min(...B) ? 9.4 : 5.6;
  const dot = x => { const r = x.buy ? Math.round(6.4 + (2 * rm - 6.4) * Math.sqrt(x.m / top)) : 9; return `<i class="${x.buy ? 'ln-b' : 'ln-s'}" style="left:${f1(x.x * 100)}%;top:${f1(Math.max(4, Math.min(H - 4, Y(x.y))))}px;width:${r}px;height:${r}px"></i>`; };
  /* l'étiquette du cours : au-dessus de la fin de la courbe, sinon en dessous */
  const px = q ? q.price : V[V.length - 1], near2 = fr(x1) - .22, end = P.filter(p => fr(p.t) > near2).map(p => Y(p.v)).concat(dots.filter(x => x.x > near2).map(x => Y(x.y) - 6)), hi = Math.min(...end), ty = hi - 33 >= -6 ? hi - 33 : Math.min(H - 26, Math.max(...end) + 12);
  const cw = Math.max(240, innerWidth - 36), wd = s => (16 + s.length * 7.2) / cw, now = num(px) + ' ' + u, taken = [{ a: 1 - fb - wd(now), b: 1 - fb, t: ty, u: ty + 26 }], yAt = f => { const g = f / (1 - fb) * (x1 - x0) + x0; let k = 1; while (k < P.length - 1 && P[k].t < g) k++; const a = P[k - 1], b = P[k]; return g > x1 ? -99 : Y(a.v + (b.v - a.v) * Math.max(0, Math.min(1, (g - a.t) / ((b.t - a.t) || 1)))); };
  const flag = x => { const t = num(x.v) + ' ' + u, B = lnSpot({ y: Y(x.v), w: wd(t) + (x.edge ? 34 : 20) / cw, edge: x.edge, H, max: 1, yAt, dots: dots.map(d => ({ x: d.x, y: Y(d.y) })), taken }); taken.push(B); return `<button class="ln-al" data-a="soOpen" data-v="${ui.detail.k}" data-k="${x.s}" aria-label="Alerte ${soAt[x.s]}${t}, la modifier" style="left:${f1(B.a * 100)}%;top:${f1(B.t)}px">${LN_BELL}${num(x.v)} ${esc(u)}${x.edge ? x.edge < 0 ? ' ↓' : ' ↑' : ''}</button>`; }, flags = al.map(flag).join('');
  const svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${H}px" role="img" aria-label="Le cours et le prix payé en moyenne">${seg.length ? `<defs><clipPath id="ln-u"><path d="${over}"/></clipPath><clipPath id="ln-d"><path d="${under}"/></clipPath></defs><path d="${cur}V${H}H${X(x0)}Z" fill="#0F7A36" fill-opacity=".16" clip-path="url(#ln-u)" data-z="up"/><path d="${cur}V0H${X(x0)}Z" fill="#C8261B" fill-opacity=".15" clip-path="url(#ln-d)" data-z="dn"/>` : ''}<path d="${cur}" fill="none" stroke="#101114" stroke-width="1.8" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>${line && fit ? `<path d="${line}" fill="none" stroke="#2236D9" stroke-width="1.6" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>` : ''}${al.filter(x => !x.edge).map(x => `<path d="M0 ${f1(Y(x.v))}H${W}" fill="none" stroke="#2236D9" stroke-width="1.6" vector-effect="non-scaling-stroke" data-z="al"/>`).join('')}</svg>`;
  const at = i => st.reduce((r, x) => x.i <= i ? x.v : r, null);
  const tip = (p, k) => { const c = at(p.t), n = O.filter(o => o.i > (k ? P[k - 1].t : 0) && o.i <= p.t).reduce((t, o) => t + (o.side === 'buy' ? o.qty : -o.qty), 0), s = Math.abs(n) >= 2 ? 's' : ''; return `<strong>${num(p.v)} ${esc(u)}</strong>${c ? ` <span style="opacity:.7">${lnPc((p.v / c - 1) * 100)} sur votre prix</span>` : ''}<br><span style="opacity:.75">${dm(p.t)} ${E.parts(p.t).y}${n ? ` · ${lnQty(Math.abs(n))} part${s} ${n > 0 ? 'achetée' : 'vendue'}${s}` : ''}</span>`; };
  const html = scrubWrap('ln', `${svg}${nx ? `<i class="ln-hz" style="width:${fb * 100}%"></i><i class="ln-nx" style="left:${f1((1 - fb / 2) * 100)}%;top:${f1(Math.max(8, Y(px)))}px"></i>` : ''}${dots.map(dot).join('')}<b class="ln-now" style="right:${fb * 100}%;top:${f1(ty)}px">${num(px)} ${esc(u)}</b>${flags}`, P, { Y, fx: k => fr(P[k].t), col: '#101114', tip, ms: lnMs(h, q, P) });
  return { html: `<div class="ln-ch">${html}</div>${lnAxis(x0, x1, fr, nx ? MOIS[E.parts(nx.day).m] : 'aujourd\'hui', first)}`, ch: (V[V.length - 1] / V[0] - 1) * 100, out: fit || !cv.length ? 0 : cv[cv.length - 1] < a0 ? -1 : 1, buys: dots.filter(x => x.buy).length, sells: dots.filter(x => !x.buy).length, al };
}
/* la fourchette d'un an : où est le cours, où est le prix payé */
function lnYear(h, q) {
  const s = clOf(h.sym), t = T(), R = q && s ? E.yearRange(s, t, q.price) : null; if (!R || R.hi.v <= R.lo.v) return '';
  const u = esc(lnCur(h, q)), px = q.price, c = lnCost(h, q), g = v => (v - R.lo.v) / (R.hi.v - R.lo.v) * 100, a = g(px), b = c == null ? -1 : g(c), inn = b >= 0 && b <= 100, up = inn && (b < 24 || b > 76), p = v => `<b>${num(v)} ${u}</b>`;
  const say = px >= R.hi.v ? 'à son plus haut' : px <= R.lo.v ? 'à son plus bas' : a >= 50 ? `à ${num((1 - px / R.hi.v) * 100, 1)} % de son plus haut` : `à ${num((px / R.lo.v - 1) * 100, 1)} % de son plus bas`, day = i => i === t ? 'aujourd\'hui' : dm(i), far = c == null || inn ? '' : `<br><em>payé ${num(c)} ${u}</em>`;
  return `<div class="ln-h"><h2>${s.d[0] > t - 330 ? 'Depuis le ' + dm(s.d[0]) : 'Sur un an'}</h2><span class="mut">${say}</span></div>
<div class="ln-y${up ? ' up' : ''}"><div class="ln-yb"><i class="f" style="width:${a.toFixed(1)}%"></i>${inn ? `<i class="c" style="left:${b.toFixed(1)}%"></i>` : ''}<i class="n" style="left:${a.toFixed(1)}%"></i></div>${inn ? `<span class="ln-yc" style="${up ? (b < 50 ? 'left:0' : 'right:0') : `left:${b.toFixed(1)}%;transform:translateX(-50%)`}">${p(c)}${up ? ' ' : '<br>'}payé</span>` : ''}<span class="ln-yl">${p(R.lo.v)}<br>${day(R.lo.i)}${b < 0 ? far : ''}</span><span class="ln-yr">${p(R.hi.v)}<br>${day(R.hi.i)}${b > 100 ? far : ''}</span></div>`;
}
/* chaque achat, aujourd'hui ; chaque vente, ce qu'elle a rapporté. Repliés : les trois derniers ordres et le premier */
function lnOrders(h, q, d) {
  const k = q ? fx(q.cur) : null, L = E.orderGains(h, k ? q.price : null, k || 1).reverse(), n = L.length, u = esc(pcurOf(h)), hid = S.settings.hidden;
  if (!n) return `<div class="ln-h"><h2>Vos achats</h2></div><div class="mut">Aucun ordre : l'historique suppose la quantité actuelle depuis toujours.</div><button class="btn pri" data-a="datePos" data-v="${d.k}" style="align-self:flex-start">Dater ma position</button>`;
  const sold = L.some(x => !x.buy), what = sold ? 'ordres' : 'achats', shown = d.all || n <= 5 ? L : L.slice(0, 3).concat(L[n - 1]), left = x => x.rest > 1e-6, top = Math.max(1e-9, ...L.filter(x => x.buy && x.pct != null && left(x)).map(x => Math.abs(x.pct))), y0 = E.parts(T()).y;
  const right = x => { const c = tone(Math.round(x.gain * 100)); return x.buy ? `<b class="${c}">${hid ? lnPc(x.pct) : signed(Math.round(x.gain * 100))}</b><span><i class="${c}" style="width:${Math.max(3, Math.abs(x.pct) / top * 54).toFixed(0)}px"></i>${hid ? '' : lnPc(x.pct)}</span>` : `<b class="${c}">${signed(Math.round(x.gain * 100))}</b><span>${x.gain < 0 ? 'perdus' : 'gagnés'}</span>`; };
  const sub = x => { const o = x.o; return (x.buy ? money(Math.round(x.cost * 100)) + (o.fees ? ' frais compris' : '') + (x.rest >= o.qty - 1e-6 ? '' : left(x) ? ', il en reste ' + lnQty(x.rest, 1) : ', tout vendu') : money(Math.round(x.got * 100)) + ' encaissés') + (o.guess ? ' · prix estimé' : '') + (o.i ? '' : ' · date à préciser'); };
  const row = x => { const o = x.o, p = o.i ? E.parts(o.i) : null; return `<button class="row ln-o" data-a="editOrder" data-v="${d.k}" data-k="${esc(o.id)}"><span class="d">${p ? dm(o.i) + (p.y !== y0 ? '<br>' + p.y : '') : '?'}</span><span class="grow">${x.buy ? '' : 'Vente de '}${lnParts(o.qty)} à ${o.pIn != null ? num(o.pIn) + ' €' : num(o.price) + ' ' + u}<span class="sub">${sub(x)}</span></span><span class="ln-r">${x.gain == null || (x.buy && !left(x)) ? '' : right(x)}</span></button>`; };
  return `<div class="ln-h"><h2>Vos ${what}, aujourd'hui${sold ? ' ' + info('Une vente retire la même part de chaque achat : c\'est la règle du prix moyen. La somme des gains est celle de la ligne.') : ''}</h2><span class="mut">${money(Math.round(L.reduce((t, x) => t + (x.buy ? x.cost / x.o.qty * x.rest : 0), 0) * 100))} ${sold ? 'investis' : 'versés'}</span></div><div>${shown.map(row).join('')}</div>${n > 5 ? `<button class="link" data-a="lnAll" style="align-self:flex-start">${d.all ? 'Voir moins' : `Voir les ${n} ${what}`}</button>` : ''}`;
}
/* derrière « ⋯ » : ce que la fiche ne montre pas d'office, et ses modifications */
function lnMore(h, q, d) {
  const L = lineEur(h, q), m = d.m, c = lnCur(h, q), pc = pcurOf(h), P = E.position(h), row = (l, v) => v ? `<div class="row" style="min-height:38px"><span class="grow mut">${l}</span><span style="text-align:right">${v}</span></div>` : '', kd = lnKind(h, m);
  return `<div class="ln-m" id="ln-more">${row('Titre', h.name && h.name !== shortName(h) ? esc(h.name) : '')}${isUnlisted(h) ? '' : row('Symbole', [h.sym, m && m.fullExchangeName, kd].filter(Boolean).map(esc).join(' · '))}${row('Frais de gestion', terOf(h) != null ? num(terOf(h), 2) + ' %' + (L ? ' · ' + money(Math.round(L.ve * terOf(h))) + ' par an' : '') : '')}${row('Prix de revient', P.pru ? num(P.pru, 4).replace(/0{1,2}$/, '') + ' ' + esc(pc) : 'non renseigné')}
${L && L.ce != null && pc !== '€' ? row('Coût en euros', money(Math.round(L.ce * 100)) + `<span class="sub">${!L.fxKnown ? 'change du jour' : (h.orders || []).every(o => o.fxSet) ? 'montant du relevé' : 'change du jour d\'achat'}</span>`) : ''}${L && L.gn != null && c !== '€' ? row('Gain sans le change', `<span class="${tone(L.gn)}">${S.settings.hidden ? '' : (L.gn >= 0 ? '+' : '−') + num(Math.abs(L.gn)) + ' ' + esc(c) + ' · '}${lnPc(L.gnp)}</span>`) : ''}${P.real && L ? row('Gagné sur vos ventes', `<span class="${tone(L.realE)}">${signed(Math.round(L.realE * 100))}</span>`) : ''}
<div class="ln-ml"><button class="btn" data-a="editHolding" data-v="${d.k}">Modifier</button>${h.avId ? '' : `<button class="btn" data-a="divNew" data-v="${d.k}">Ajouter un dividende</button>`}${isUnlisted(h) ? '' : `<a class="link" href="https://finance.yahoo.com/quote/${encodeURIComponent(h.sym)}">Yahoo Finance</a>`}</div></div>`;
}
const LN_BELL = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/></svg>';
const lnKind = (h, m) => isUnlisted(h) ? 'non coté' : !m ? '' : m.instrumentType === 'ETF' ? 'ETF' : m.instrumentType === 'EQUITY' ? 'action' : '';
/* un montant en grand, centimes en petit */
const lnBig = c => { const s = money(c), k = s.lastIndexOf(','); return k < 0 ? s : s.slice(0, k) + '<small>' + s.slice(k) + '</small>'; };
function detailSheet() {
  const d = ui.detail, h = S.invest.holdings[d.k], q = S.invest.cache[h.sym], un = isUnlisted(h), P = d.P || [], L = lineEur(h, q), qty = E.position(h).qty, env = envOf(h), u = esc(lnCur(h, q)), c = lnCost(h, q);
  const where = [env === 'Compte-titres' ? 'CTO' : env, h.bank].filter(Boolean).join(' '), g = L && L.ge != null ? Math.round(L.ge * 100) : null, day = q && !q.manual && q.prev ? (q.price / q.prev - 1) * 100 : null, foreign = q && q.cur !== 'EUR' && !un;
  const nx = !un && P.length > 1 && !h.avId ? ordList().find(x => ordFor(x, d.k) && x.day >= T() && ['next', 'due', 'todo'].includes(x.state)) : null, f = lnFirst(h), C = P.length > 1 ? lnChart(h, q, P, nx, d.range === 'buy' ? dm(f) + ' ' + E.parts(f).y : '') : null;
  const lg = C ? `<div class="ln-lg"><span><i class="l"></i>cours, ${lnPc(C.ch)}</span>${c ? `<span><i class="c"></i>prix payé en moyenne, ${num(c)} ${u}${C.out ? C.out < 0 ? ', plus bas' : ', plus haut' : ''}</span>` : ''}${C.buys ? `<span><i class="b"></i>un achat</span>` : ''}${C.sells ? '<span><i class="s"></i>une vente</span>' : ''}${C.al.length ? `<span><i class="a"></i>${C.al.length > 1 ? 'vos alertes' : 'votre alerte' + (C.al[0].edge ? C.al[0].edge < 0 ? ', plus bas' : ', plus haut' : '')}</span>` : ''}${nx ? `<span><i class="x"></i>le prochain, ${dm(nx.day)}</span>` : ''}</div>` : '';
  const late = P.length && (ui.clFail || []).includes(h.sym) && clStale() !== null ? `<div class="mut" style="font-size:12px">Courbe arrêtée au ${dm(P[P.length - 1].t)}, pas encore actualisée (pas de connexion ?).</div>` : '';
  const gone = !qty && L && (h.orders || []).length ? Math.round(L.realE * 100) : null; /* tout est vendu : ce que la ligne a rapporté */
  const pill = gone != null ? `<span class="mut">${gone < 0 ? 'perdus' : 'gagnés'} sur vos ventes, tout est vendu</span>` : g == null || L.gp == null ? `<span class="mut">${L ? 'prix payé non renseigné' : q ? 'taux de change pas encore reçu' : 'cours pas encore reçu'}</span>` : `<b class="${tone(g)}">${S.settings.hidden ? '' : signed(g) + ' · '}${lnPc(L.gp)}</b>`;
  return `<div><div class="ln-t"><strong>${esc(shortName(h))}</strong><button class="link" data-a="close">Fermer</button></div><div class="mut">${[qty ? lnParts(qty) : 'plus aucune part', where, lnKind(h, d.m)].filter(Boolean).map(esc).join(' · ')}</div></div>
<div><div class="num ln-v">${gone != null ? (gone > 0 ? '+' : '') + lnBig(gone) : L ? lnBig(Math.round(L.ve * 100)) : '–'}</div><div class="ln-g">${pill}${day == null ? '' : `<span class="mut">${lnPc(day)} aujourd'hui</span>`}${foreign ? `<span class="mut">cours ${num(q.price)} ${u}${fx(q.cur) ? ', ≈ ' + num(q.price * fx(q.cur)) + ' €' : ''}</span>` : ''}</div></div>
${un ? `<div class="mut">Une part vaut ${num(h.unlisted.price)} ${u}, prix saisi le ${dm(h.unlisted.i)} ${E.parts(h.unlisted.i).y}. <button class="link" data-a="editHolding" data-v="${d.k}">Le mettre à jour</button></div>` : `<div class="segs ln-rg">${LN_R.filter(([k]) => k !== 'buy' || lnFirst(h) != null).map(([k, l]) => `<button class="seg${d.range === k ? ' on' : ''}" data-a="detailRange" data-v="${k}" aria-pressed="${d.range === k}">${l}</button>`).join('')}</div>
${C ? `<div>${C.html}${msCard('ln') || lg}</div>${late}` : d.busy ? '<div class="mut" style="height:196px">Chargement…</div>' : d.error ? `<div class="warn">${esc(d.error)}</div>` : '<div class="mut">Pas encore assez de cours sur cette période.</div>'}${lnYear(h, q)}`}
${lnOrders(h, q, d)}${raRow(h, q, d.k)}${divPart(h, d.k)}${un ? '' : soRow(h, d.k)}${d.more ? lnMore(h, q, d) : ''}
<div class="ln-bar"><button class="btn pri" data-a="newOrder" data-v="${d.k}" data-k="buy">Acheter</button><button class="btn" data-a="newOrder" data-v="${d.k}" data-k="sell">Vendre</button>${un ? '' : `<button class="btn ln-i${soOn(h) ? ' on' : ''}" data-a="soOpen" data-v="${d.k}" aria-label="Me prévenir quand le cours passe un prix">${LN_BELL}</button>`}<button class="btn ln-i" data-a="lnMore" aria-expanded="${!!d.more}" aria-label="Détails, modifier, dividende, Yahoo Finance">⋯</button></div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  openDetail: v => { const h = S.invest.holdings[Number(v)], f = h && lnFirst(h); ui.detail = { k: Number(v), range: f == null ? '1y' : T() - f < 14 ? '1mo' : 'buy', P: null, m: null, busy: false, error: '' }; ui.sheet = 'detail'; loadDetail(); },
  detailRange: v => { ui.detail.range = v; loadDetail(); },
  lnAll: () => { ui.detail.all = !ui.detail.all; },
  lnMore: () => { const d = ui.detail; d.more = !d.more; render(); const e = d.more && document.getElementById('ln-more'); if (e) e.scrollIntoView({ block: 'end', behavior: 'smooth' }); return true; }
});
