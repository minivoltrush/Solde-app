/* « Votre année », la vie de tous les jours : les cartes que patrimoine/annee.js glisse entre le patrimoine et la fin. Les voyages et projets (en relief,
   puis un par un), les paies et ce qui en est gardé, où est passé l'argent, les plus grosses dépenses, le quotidien semaine après semaine, le solde, l'année
   en dates. Préfixe yl ; dessins à la vraie largeur de l'écran (ylW), hauteurs réduites sur un petit téléphone (ylH) : rien ne défile, rien n'est coupé.
   Dépend de : E.yearSt, yearLogs, yearTrips, yearPays, yearFlow, yearTop, yearWeeks, yearBal, yearDates (calc/annee-vie.js), E.yearOwn (calc/annee.js),
   E.blocks, weekDays, hActLen, dlyDay, hWeekType, hChain (calc/history.js), fluxLayout, fluxSVG, FX, FX_BIG, FX_IN, fxPct (solde/flux.js), VG_TS, vgD
   (previsionnel/recap.js), tripIco, CAPS, dqOn, dqList, wrHid, yrA.
   Règles : une carte n'existe que si elle dit quelque chose ; chaque chiffre est celui de la page qu'il résume ; montants masqués : ni montant ni axe, les
   formes et les pourcentages seuls. Seuls les noms des projets se touchent (leur récap ; « ‹ Votre année » en revient) : ailleurs, un toucher avance. */
const ylW = () => Math.max(232, Math.min(460, innerWidth - 44));
const ylH = h => Math.round(h * Math.max(.5, Math.min(1, (innerHeight - 330) / 420)));
/* « 14 → 20 févr. » */
const ylSpan = (a, b) => { const p = E.parts(a), q = E.parts(b); return (a === b ? dm(a) : (p.m === q.m && p.y === q.y ? (p.d === 1 ? '1er' : p.d) : dm(a)) + ' → ' + dm(b)).replace(/ /g, '\u00a0'); };
const ylPl = (n, a, b) => n + ' ' + (n > 1 ? b || a + 's' : a);
const ylPc = r => Math.round(r * 100) + '\u00a0%';
/* deux colonnes de chiffres : [valeur, ce qu'elle dit] ; les premiers seulement sur un petit écran */
const ylGrid = (L, d) => { const G = L.filter(Boolean); return G.length ? `<div class="yl-g wr-in" style="--d:${d || 600}ms">${G.map(([v, l]) => `<div><b class="num">${v}</b><span>${l}</span></div>`).join('')}</div>` : ''; };
/* une rangée de compteurs : la couverture et la dernière carte */
const ylCount = (L, d) => { const G = L.filter(x => x && x[0]); return G.length ? `<div class="yl-c wr-in" style="--d:${d}ms">${G.map(([n, l]) => `<div><b class="num">${n}</b><span>${l}</span></div>`).join('')}</div>` : ''; };

/* tout ce que ces cartes montrent, calculé une fois à l'ouverture */
function ylData(Y) {
  if (Y.life) return Y.life; const y = Y.y, t = Y.t, st = E.yearSt(S), y0 = E.monthDay(y, 0, 1), y1 = Math.min(t, E.monthDay(y, 11, 31)), W = E.yearLogs(st, y, t);
  const T0 = E.yearTrips(S, y, t), P = E.yearPays(st, y, t), F = E.yearFlow(st, y, t, { abos: featOn('abos') }), B = E.yearBal(st, y, t);
  const CH = hChain().filter(c => c.prev && c.tot != null), a = CH.length ? Math.max(y0, CH[0].prev.l.i) : 0, z = CH.length ? Math.min(y1, CH[CH.length - 1].l.i) : -1;
  const K = S.daily.on && z > a ? E.yearWeeks(weekDays(a, z - a + 1), { act: hActLen(), bud: dlyDay, off: i => !!E.tripAt(S, i) }) : null, WT = K ? hWeekType(CH.filter(c => c.l.i >= y0 && c.l.i <= y1)) : [];
  /* le palier de patrimoine passé pour de bon : fin de mois par fin de mois, jamais redescendu dessous */
  const tot = Y.B.tot, caps = []; if (Y.B.order.length) { const c = CAPS.filter(v => v > tot[0] && v <= tot[Y.last]).pop(); let k = Y.last; while (c && k > 1 && tot[k - 1] >= c) k--; if (c) caps.push({ i: Y.days[k], c }); }
  const D = E.yearDates(st, y, t, T0, B, P, { caps, envies: ((S.envies || {}).past || []).filter(e => e.paid > 0), marks: dqOn() ? dqList() : [], goals: (S.projects || []).filter(p => p.hit).map(p => ({ i: p.hit, name: p.name })),
    opened: (S.savings || []).filter(s => s.start && s.start.i >= y0 && E.yearOwn(S, s, hChain())).map(s => ({ i: s.start.i, l: s.name || (E.SAVING_TYPES[s.type] || {}).label || 'Livret' })), max: innerHeight >= 780 ? 8 : innerHeight >= 700 ? 7 : innerHeight >= 610 ? 6 : 5 });
  const pays = F ? ((F.src.find(g => g.k === 'paie') || { items: [] }).items[0] || {}).n || 0 : 0;
  return Y.life = { W, T: T0, P, F, B, K, k0: a, WT, D, pays };
}
/* y a-t-il quelque chose à raconter, sans rien calculer de lourd : un projet dans l'année, ou quatre semaines de mises à jour */
function ylAny(y) { const t = T(), W = E.yearLogs(S, y, t), a = E.monthDay(y, 0, 1), b = Math.min(t, E.monthDay(y, 11, 31)); return !!(W && W.z.i - W.a.i >= 28) || (S.trips || []).some(x => x.start <= b && x.end >= a && (S.extras || []).some(e => e.trip === x.id && e.i <= t)); }
/* ce qui ne remonte pas au 1er janvier : le dire, une fois par carte (i : le premier jour compté) */
const ylFrom = (V, i, y) => i == null || i <= E.monthDay(y, 0, 1) + 6 ? '' : V.W && !V.W.full && Math.abs(i - V.W.from) <= 3 ? `Depuis le ${vgD(V.W.from)}, votre ${V.W.cut ? 'plus ancienne mise à jour gardée' : 'première mise à jour'}.` : 'Depuis le ' + vgD(i) + '.';

/* « voyages », « projets » ou « voyages et projets », selon ce qu'ils sont */
const ylKind = L => { const a = L.filter(x => vgAway(x.tr)).length, n = L.length; return a === n ? (n > 1 ? 'voyages' : 'voyage') : !a ? (n > 1 ? 'projets' : 'projet') : 'voyages et projets'; };
const ylCounts = V => [[V.T && V.T.L.length, V.T && ylKind(V.T.L)], [V.pays, V.pays > 1 ? 'paies' : 'paie'], [V.W && V.W.n, V.W && V.W.n > 1 ? 'mises à jour' : 'mise à jour']];
/* les faits de la dernière carte et de l'image à partager : jamais un montant */
const ylBest = V => [V.P && V.P.rate > .005 && [ylPc(V.P.rate), 'de mes paies gardés'], V.K && [V.K.ok + '/' + V.K.judged, 'semaines dans le budget'], V.T && (V.T.days ? [V.T.days, V.T.days > 1 ? 'jours loin du quotidien' : 'jour loin du quotidien'] : [V.T.L.length, ylKind(V.T.L)]), V.W && [V.W.n, V.W.n > 1 ? 'mises à jour' : 'mise à jour'], V.pays && [V.pays, V.pays > 1 ? 'paies' : 'paie']].filter(Boolean).slice(0, 3);

/* ---------- les voyages et projets ---------- */
/* Le relief de l'année : chaque projet en escalier, du premier euro au dernier ; sa hauteur suit ce qu'il a coûté, sa largeur le nombre de jours. d : sa
   marche ; o : ce qui a passé son budget ; fut : ses jours à venir ; tick : son budget, quand il ne l'a pas atteint ; top : au-dessus, son étiquette.
   Même tracé à l'écran (ylSky) et sur l'image partagée (patrimoine/annee.js) */
function ylRelief(L, W, H) {
  const N = L.length, gap = N > 9 ? 5 : N > 6 ? 8 : 12, mn = Math.min(N > 7 ? 16 : 38, (W - gap * (N - 1)) / N), av = W - gap * (N - 1) - mn * N, R = L.map(x => Math.sqrt(x.n)), rt = R.reduce((a, b) => a + b, 0), mv = Math.max(...L.map(x => x.v)), k = (H - 1) / Math.max(mv, ...L.map(x => x.budget <= mv * (N > 1 ? 1.15 : 2.5) ? x.budget : 0));
  const Y = v => H - v * k, f = v => v.toFixed(1); let x0 = 0;
  return L.map((x, j) => {
    const w = mn + av * R[j] / rt, m = x.pts.length, sw = w / (m + (x.done ? 0 : x.n - x.k)), a = x0; x0 += w + gap; let d = `M${f(a)} ${H}`, o = '';
    x.pts.forEach((p, i) => { d += `V${f(Y(p))}H${f(a + (i + 1) * sw)}`; if (p > x.budget + 100) o += `M${f(a + i * sw)} ${f(Y(x.budget))}V${f(Y(p))}H${f(a + (i + 1) * sw + .3)}V${f(Y(x.budget))}Z`; });
    const tick = x.v <= x.budget && x.budget * k <= H ? Y(x.budget) : null;
    return { x, a, w, gap, d: d + `V${H}Z`, o, fut: x.done ? null : [a + m * sw, Y(x.v), w - m * sw, x.v * k], tick, y: Y(x.v), top: tick != null && Y(x.v) - tick < 40 ? tick : Y(x.v) };
  });
}
/* les montants au-dessus, seulement s'ils tiennent tous ; les mois, une fois chacun ; seul (solo) : son nom et son montant sont déjà en grand au-dessus */
const ylFit = G => G.length < 8 && !wrHid() && G.every(g => blE(g.x.v).length * 7.2 <= g.w + g.gap + 4);
function ylSky(L, W, H, solo) {
  const G = ylRelief(L, W, H), N = L.length, f = v => v.toFixed(1), D = j => 200 + j * Math.min(170, 1100 / N), fit = !solo && ylFit(G), now = !L[N - 1].done; let lx = -99, lm = '';
  const mo = solo ? `<span style="left:0;transform:none">${dm(L[0].start)}</span>${L[0].n > 1 ? `<span style="right:0;transform:none">${dm(L[0].end)}</span>` : ''}` : G.map((g, j) => {
    const c = g.a + g.w / 2, l = g.x.done ? MOIS_C[E.parts(g.x.start).m] : 'en cours', end = !g.x.done && c + 23 > W; if (l === lm || (!end && c - lx < 30) || (now && j < N - 1 && c + 14 > W - 48 && G[N - 1].w < 60)) return ''; lm = l; lx = c;
    return `<span style="${end ? 'right:0;transform:none' : `left:${f(c / W * 100)}%`}">${l}</span>`; }).join('');
  return `<div class="yl-sky wr-in" style="--d:120ms${solo ? '' : `;padding-top:${fit ? 46 : N > 9 ? 24 : 30}px`}"><div class="yl-sk" style="height:${H}px"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${H}px" role="img" aria-label="${L.map(x => esc(x.name) + (wrHid() ? '' : ' ' + blE(x.v))).join(', ')}">${G.map((g, j) => `<g class="yl-t" style="--d:${D(j)}ms"><path d="${g.d}" fill="#fff"/>${g.o ? `<path d="${g.o}" fill="#FF9C8F"/>` : ''}${g.fut ? `<rect x="${f(g.fut[0])}" y="${f(g.fut[1])}" width="${f(g.fut[2])}" height="${f(g.fut[3])}" fill="#fff" fill-opacity=".22"/>` : ''}</g>${g.tick != null ? `<path class="yl-b" style="--d:${D(j) + 400}ms" d="M${f(g.a)} ${f(g.tick)}H${f(g.a + g.w)}"/>` : ''}`).join('')}</svg>${solo ? '' : G.map((g, j) => `<span class="yl-l" style="left:${f((g.a + g.w / 2) / W * 100)}%;bottom:${f(H - g.top + 5)}px;--d:${D(j) + 350}ms"><i${N > 9 ? ' class="s"' : ''}>${tripIco(g.x.tr)}</i>${fit ? blE(g.x.v) : ''}</span>`).join('')}</div><div class="yl-m">${mo}</div></div>`;
}
const ylGap = x => !x.end0 ? 'connu en partie' : Math.abs(x.gap) < 100 ? 'tout juste votre budget' : wrHid() ? (x.gap < 0 ? 'budget dépassé' : 'budget tenu') : blE(Math.abs(x.gap)) + (x.gap < 0 ? ' au-dessus' : ' sous le budget');
function ylTrips(V, y) {
  const A = V.T, C = []; if (!A) return C; const N = A.L.length, hid = wrHid(), x = A.L[0], ratio = A.per && A.usual ? A.per / A.usual : 0;
  const per = ratio >= 1.05 && [hid ? num(ratio, 1) + ' ×' : blE(A.per), hid ? 'le prix d\'un jour ordinaire' : `par jour, contre ${blE(A.usual)} un jour ordinaire`];
  /* un seul projet : le sien, en grand */
  if (N === 1) {
    C.push({ th: 'blue', id: 'trips', html: `<div class="wr-k wr-in">${vgAway(x.tr) ? 'Votre voyage' : 'Votre projet'} de l'année</div><div class="wr-h wr-in" style="--d:60ms">${tripIco(x.tr)} ${esc(x.name)}</div>${hid ? '' : `<div class="yr-big num wr-in" style="--d:120ms" data-cu="${x.v / 100}" data-f="n0">${yrA(x.v)}</div>`}
${ylSky(A.L, ylW(), ylH(130), true)}${ylGrid([[ylPl(x.n, 'jour'), x.done ? ylSpan(x.start, x.end) : 'en cours'], x.end0 && [Math.abs(x.gap) < 100 || hid ? (x.gap > -100 ? 'Tenu' : 'Dépassé') : blE(Math.abs(x.gap)), hid ? 'le budget prévu' : x.gap < 0 ? `au-dessus du budget de ${blE(x.budget)}` : `sous le budget de ${blE(x.budget)}`], x.done && !x.end0 && ['En partie', 'connu : des jours sans mise à jour'], per])}
<div class="wr-nav wr-in" style="--d:700ms"><button class="wr-ghost" data-a="yrTrip" data-v="${esc(x.id)}">${x.done ? 'Revoir son récap' : 'Voir le projet'}</button></div>` });
    return C;
  }
  const kind = ylKind(A.L), say = `${N} ${kind}${A.days ? `, ${days(A.days)} loin du quotidien` : ''}.`, few = N > 14 ? A.L.slice().sort((a, b) => b.v - a.v).slice(0, 14).sort((a, b) => a.start - b.start) : A.L;
  C.push({ th: 'blue', id: 'trips', html: `<div class="wr-k wr-in">Vos ${kind}</div>${hid ? '' : `<div class="yr-big num wr-in" style="--d:60ms" data-cu="${A.tot / 100}" data-f="n0">${yrA(A.tot)}</div>`}<div class="wr-h wr-in" style="--d:100ms">${say}</div>
${ylSky(few, ylW(), ylH(170))}${few.length < N ? '<div class="wr-note">Dessinés : les 14 plus chers.</div>' : ''}${ylGrid([per, A.judged > 1 && [`${A.held} sur ${A.judged}`, A.held === A.judged ? 'dans leur budget, tous' : 'dans leur budget'], [`${tripIco(A.top.tr)} ${hid ? '' : blE(A.top.v)}`, 'le plus cher : ' + esc(A.top.name)], A.long && [days(A.long.n), 'le plus long : ' + esc(A.long.name)]])}` });
  /* un par un : le nom ouvre le récap */
  const room = Math.max(3, Math.min(8, Math.floor((innerHeight - 262) / 58))), Q = A.L.length > room ? A.L.slice().sort((a, b) => b.v - a.v).slice(0, room).sort((a, b) => a.start - b.start) : A.L, rest = A.L.filter(q => !Q.includes(q)), over = A.judged - A.held;
  C.push({ th: 'white', id: 'each', html: `<div class="wr-k wr-in">Un par un</div><div class="wr-h wr-in" style="--d:60ms">${A.judged < 2 ? 'Ce que chacun a coûté.' : !over ? 'Tous ont tenu dans leur budget.' : !A.held ? 'Tous ont dépassé leur budget.' : over === 1 ? `${esc(A.L.find(q => q.end0 && q.gap <= -100).name)} seul a dépassé son budget.` : `${over} budgets dépassés, ${A.held} tenu${A.held > 1 ? 's' : ''}.`}</div>
<div class="yl-r">${Q.map((q, j) => `<div class="wr-in" style="--d:${100 + j * 70}ms"><button data-a="yrTrip" data-v="${esc(q.id)}"><i>${tripIco(q.tr)}</i><span><b><span>${esc(q.name)}</span><u aria-hidden="true">›</u></b><small>${ylSpan(q.start, q.end)}${q.n > 1 ? ' · ' + days(q.n) : ''}</small></span></button><span class="yl-a">${hid ? '' : `<b>${blE(q.v)}</b>`}<small${q.end0 && q.gap <= -100 ? ' class="ko"' : ''}>${q.done ? ylGap(q) : 'en cours' + (hid ? '' : ', sur ' + blE(q.budget))}</small></span></div>`).join('')}</div>
${rest.length ? `<div class="wr-note">Et ${ylPl(rest.length, 'autre')}${hid ? '' : ', ' + blE(rest.reduce((s, q) => s + q.v, 0)) + ' en tout'}.</div>` : ''}` });
  return C;
}

/* ---------- les paies ---------- */
/* une colonne par paie, remplie de ce qui en a été gardé ; sous la ligne, ce qui a été dépensé de plus qu'elle */
function ylPayBars(P, W, H) {
  const L = P.L, N = L.length, s = W / N, w = Math.min(34, s - 5), hi = Math.max(...L.map(c => Math.max(c.pay, c.kept || 0))), lo = Math.min(0, ...L.map(c => c.kept || 0)), k = (H - (lo < 0 ? 16 : 0)) / (hi - lo), y0 = hi * k, f = v => v.toFixed(1), all = s >= 27;
  return `<svg class="yl-p wr-in" style="--d:120ms" viewBox="0 0 ${W} ${H + 20}" role="img" aria-label="Part gardée de chaque paie : ${L.map(c => vgD(c.i) + ' ' + (c.rate == null ? 'inconnue' : ylPc(c.rate))).join(', ')}">${L.map((c, j) => {
    const x = f(j * s + (s - w) / 2), m = f(j * s + s / 2), kp = c.kept, h = kp == null ? 0 : Math.max(1.5, Math.abs(kp) * k), up = kp >= 0, d = `style="--d:${160 + j * 60}ms"`, lb = kp != null && (all || c === P.best || c === P.worst);
    return `<rect x="${x}" y="${f(y0 - c.pay * k)}" width="${w}" height="${f(c.pay * k)}" rx="4" fill="#E9EAEE"/>${kp == null ? `<text x="${m}" y="${f(y0 - 8)}">?</text>` : `<rect class="yl-t${up ? '' : ' dn'}" ${d} x="${x}" y="${f(up ? y0 - h : y0)}" width="${w}" height="${f(h)}" rx="${Math.min(4, h / 2)}" fill="${up ? '#0F7A36' : '#C8261B'}"/>`}${lb ? `<text class="v${c === P.best || c === P.worst ? ' on' : ''}" style="--d:${460 + j * 60}ms" x="${m}" y="${f(up ? y0 - h - 6 : y0 + h + 13)}">${ylPc(c.rate).replace('-', '−')}</text>` : ''}<text x="${m}" y="${H + 16}">${s >= 29 ? MOIS_C[E.parts(c.i).m] : MOIS_L[E.parts(c.i).m][0].toUpperCase()}</text>`; }).join('')}<path d="M0 ${f(y0)}H${W}" stroke="#101114" stroke-width="1.5"/></svg>`;
}
function ylPays(V, y) {
  const P = V.P; if (!P) return []; const hid = wrHid(), up = P.kept >= 0, b = P.best, w = P.worst, pay = V.F && V.F.src.find(g => g.k === 'paie'), it = pay && pay.items[0], raise = V.D.find(x => x.k === 'pay');
  const say = c => hid ? ylPc(Math.abs(c.rate)) : blE(Math.abs(c.kept));
  return [{ th: 'white', id: 'pays', html: `<div class="wr-k wr-in">Vos paies</div>${`<div class="yr-big num wr-in ${up ? 'pos' : 'neg'}" style="--d:60ms" ${hid ? `data-cu="${P.rate * 100}" data-f="p0">${ylPc(P.rate).replace('-', '−')}` : `data-cu="${Math.abs(P.kept) / 100}" data-f="n0">${yrA(Math.abs(P.kept))}`}</div>`}
<div class="wr-h wr-in" style="--d:100ms">${up ? (hid ? 'de vos paies gardés.' : `gardés, soit ${ylPc(P.rate)} de vos paies.`) : 'dépensés de plus que vos paies.'}</div>${ylPayBars(P, ylW(), ylH(150))}
${ylGrid([[say(b), b.kept < 0 ? `dépensés de plus que la paie du ${vgD(b.i)}, la moins juste` : `gardés de la paie du ${vgD(b.i)}, la meilleure`], w !== b && [say(w), w.kept < 0 ? `dépensés de plus que la paie du ${vgD(w.i)}` : `gardés de celle du ${vgD(w.i)}, la plus juste`], it && it.n > 1 && !hid && [blE(it.a), `reçus en ${it.n} paies`], raise && !hid && [(raise.v > raise.was ? '+' : '−') + blE(Math.abs(raise.v - raise.was)), `par paie depuis le ${vgD(raise.i)}`]])}
<div class="wr-note">Gardé : ce qui n'a pas été dépensé avant la paie suivante, épargne et Bourse comprises. ${P.L[0].i > E.monthDay(y, 1, 5) ? 'Depuis la paie du ' + vgD(P.L[0].i) + '.' : 'La paie en cours n\'y est pas encore.'}</div>` }];
}

/* ---------- où est passé l'argent ---------- */
function ylFlux(V, y) {
  const F = V.F; if (!F || !(fxBase(F) > 0) || F.use.length < 2) return []; const W = Math.min(354, ylW()), h = innerHeight, sm = h < 720, o = Object.assign({}, FX_BIG, { W, lx: W < 340 ? 74 : 80, cx: Math.round(W * .42), rx: Math.round(W * .645), hc: ylH(230), slot: sm ? 30 : 34, gap: sm ? 4 : 8, grow: 0 });
  const U = F.use.filter(g => FX_IN[g.k]).sort((a, b) => b.a - a.a), sav = (F.use.find(g => g.k === 'sav') || { a: 0 }).a + (F.use.find(g => g.k === 'inv') || { a: 0 }).a, cap = s => s.replace(/^./, c => c.toUpperCase()), pc = g => fxPct(F, g.a) + '\u00a0%', r = F.use.find(g => g.k === 'rest'), sh = F.src.find(g => g.k === 'short');
  const h1 = U.length > 1 ? `${cap(FX_IN[U[0].k])} ${/^les /.test(FX_IN[U[0].k]) ? 'prennent' : 'prend'} ${pc(U[0])}, ${FX_IN[U[1].k]} ${pc(U[1])}.` : 'De la paie à ce qu\'elle devient.', hid = wrHid();
  const p = [sav ? `${hid ? fxPct(F, sav) + '\u00a0%' : blE(sav) + ', ' + fxPct(F, sav) + '\u00a0%,'} sont partis vers l'épargne${F.use.some(g => g.k === 'inv') ? ' et la Bourse' : ''}.` : '', hid ? '' : r ? `Votre solde a gagné ${blE(r.a)}.` : sh ? `Votre solde a baissé de ${blE(sh.a)}.` : ''].filter(Boolean).join(' ');
  return [{ th: 'white', id: 'flux', html: `<div class="wr-k wr-in">Où est passé l'argent</div><div class="wr-h wr-in" style="--d:60ms">${h1}</div>${p ? `<div class="yl-x wr-in" style="--d:120ms">${p}</div>` : ''}<div class="yl-f wr-in" style="--d:180ms">${fluxSVG(F, fluxLayout(F, o), '', false)}</div>
<div class="wr-note">${ylFrom(V, F.full ? null : F.from, y) || 'D\'une mise à jour à l\'autre, du ' + vgD(F.from) + ' au ' + vgD(F.last) + ', au réel.'}</div>` }];
}
/* les plus grosses, chacune sous son nom : la surface suit le montant, comme dans le récap d'un projet */
function ylTop(V, y) {
  const A = E.yearTop(V.F, 14); if (A.length < 3) return []; const hid = wrHid(), W = ylW(), H = Math.max(200, Math.min(W, innerHeight - (innerHeight < 700 ? 300 : 350))), a = A[0], apart = A.length > 4 && a.a > A.reduce((s, x) => s + x.a, 0) * .4, L = apart ? A.slice(1) : A;
  const B = E.blocks(L.map((x, k) => ({ id: k, g: 'x', v: x.a })), W / H, 58 / H), all = fxPct(V.F, a.a), tr = id => (S.trips || []).find(q => q.id === id);
  const many = x => x.k === 'trip' ? (tr(x.id) ? tripIco(tr(x.id)) : '') : x.n > 1 ? x.n + ' fois' : '';
  return [{ th: 'white', id: 'top', html: `<div class="wr-k wr-in">Vos plus grosses dépenses</div><div class="wr-h wr-in" style="--d:60ms">${esc(a.l)}, en tête${all ? ` : ${all}\u00a0% de ce qui est rentré` : ''}.</div>${apart ? `<div class="yl-x wr-in" style="--d:110ms">${[hid ? '' : blE(a.a), a.n > 1 ? `en ${a.n} fois` : ''].filter(Boolean).join(' ').replace(/^./, c => c.toUpperCase()).replace(/.$/, '$&. ')}Viennent ensuite :</div>` : ''}
<div class="vg-x yl-x9 wr-in" style="--d:140ms;height:${Math.round(H)}px">${B.rects.map(r => { const x = L[r.id], w = r.w * W, h = r.h * H, c = VG_TS[Math.min(r.id, 4)]; return `<div class="${r.id < 2 ? 'v' : ''}${w > 120 && h > 80 ? ' b' : h < 68 ? ' s' : ''}" style="left:${(r.x * 100).toFixed(2)}%;top:${(r.y * 100).toFixed(2)}%;width:${(r.w * 100).toFixed(2)}%;height:${(r.h * 100).toFixed(2)}%;--c:${c}"><div><b>${esc(x.l)}</b><span>${hid ? '' : blE(x.a)}${w > 84 || hid ? `<small>${many(x)}</small>` : ''}</span></div></div>`; }).join('')}</div>
<div class="wr-note">Échéances additionnées, projets entiers, achats exceptionnels. Sans le quotidien ni l'épargne. ${ylFrom(V, V.F.full ? null : V.F.from, y)}</div>` }];
}

/* ---------- le quotidien, semaine après semaine ---------- */
/* une barre par semaine, à la dépense moyenne d'un jour ; en corail au-delà du budget (le trait) ; un projet laisse sa place à son émoji */
function ylWeekBars(V, W, H, y) {
  const Q = V.K.weeks, N = Q.length, s = W / N, w = Math.max(1.6, Math.min(16, s - (s > 5 ? 1.8 : 1))), J = Q.filter(q => q.ok != null), pd = q => q.sp / q.n, bd = q => q.bud / q.n, mx = Math.max(...J.map(q => Math.max(pd(q), bd(q)))), k = H / mx, f = v => v.toFixed(1); let line = '', on = false;
  const bars = Q.map((q, j) => { if (q.ok == null) { on = false; return ''; } const a = j * s, v = Math.max(0, pd(q)), b = bd(q), x = f(a + (s - w) / 2), d = `style="--d:${140 + j * 14}ms"`; line += `${on ? 'L' : 'M'}${f(a)} ${f(H - b * k)}H${f(a + s)}`; on = true;
    return `<g class="yl-t" ${d}><rect x="${x}" y="${f(H - Math.min(v, b) * k)}" width="${f(w)}" height="${f(Math.max(1, Math.min(v, b) * k))}" fill="#fff" rx="${Math.min(1.5, w / 3)}"/>${v > b ? `<rect x="${x}" y="${f(H - v * k)}" width="${f(w)}" height="${f((v - b) * k)}" fill="#FF9C8F" rx="${Math.min(1.5, w / 3)}"/>` : ''}</g>`; }).join('');
  const at = i => (i - Q[0].a) / 7 * s, mo = [], A = []; (V.T ? V.T.L : []).filter(x => x.away && x.done).sort((a, b) => b.n - a.n).forEach(x => { const c = Math.max(8, Math.min(W - 8, at((x.start + x.end + 1) / 2))); if (A.every(q => Math.abs(q.c - c) >= 19)) A.push({ x, c }); });
  for (let m = 0; m < 12; m++) { const a = Math.max(Q[0].a, E.monthDay(y, m, 1)), b = Math.min(Q[N - 1].a + 7, E.monthDay(y, m + 1, 1)); if (b - a > 13) mo.push([MOIS_L[m][0].toUpperCase(), (at(a) + at(b)) / 2]); }
  return `<div class="yl-w wr-in" style="--d:120ms">${A.map(q => `<i style="left:${f(q.c / W * 100)}%">${tripIco(q.x.tr)}</i>`).join('')}<svg viewBox="0 0 ${W} ${H + 18}" role="img" aria-label="${N} semaines, ${V.K.ok} dans le budget sur ${V.K.judged}">${bars}<path d="${line}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1.3" stroke-dasharray="3 3"/>${mo.map(([l, x]) => `<text x="${f(x)}" y="${H + 15}">${l}</text>`).join('')}</svg></div>`;
}
function ylWeeks(V, y) {
  const K = V.K; if (!K) return []; const hid = wrHid(), d = K.per - K.plan, near = Math.abs(d) < 50, WT = V.WT, J = WT.filter(v => v != null).length === 7 ? WT.indexOf(Math.max(...WT)) : -1, all = K.ok === K.judged, wk = q => 'semaine du ' + ylSpan(q.a, q.a + 6);
  const h1 = `${K.ok} semaine${K.ok > 1 ? 's' : ''} sur ${K.judged} dans votre budget.`;
  return [{ th: 'blue', id: 'weeks', html: `<div class="wr-k wr-in">Votre quotidien</div>${hid ? `<div class="yr-big num wr-in" style="--d:60ms" data-cu="${K.ok / K.judged * 100}" data-f="p0">${ylPc(K.ok / K.judged)}</div>` : `<div class="yr-big num wr-in" style="--d:60ms" data-cu="${K.per / 100}" data-f="n2">${fmt(K.per)}</div>`}<div class="wr-h wr-in" style="--d:100ms">${hid ? h1 : 'pour une journée ordinaire.'}</div>
${ylWeekBars(V, ylW(), ylH(140), y)}${ylGrid([hid ? null : [`${K.ok} sur ${K.judged}`, 'semaines dans votre budget'], hid ? null : near ? [fmt(K.plan), 'votre budget par jour, ' + (d > 0 ? 'à peu près tenu' : 'tenu')] : [fmt(Math.abs(d)), `par jour de ${d > 0 ? 'plus' : 'moins'} que votre budget`], K.low && [hid ? ylPc(K.low.sp / K.low.bud) : blE(K.low.sp), `${hid ? 'du budget, ' : ''}la plus légère, ${wk(K.low)}`], K.top && [hid ? ylPc(K.top.sp / K.top.bud) : blE(K.top.sp), `${hid ? 'du budget, ' : ''}la plus chère, ${wk(K.top)}`]])}
<div class="wr-note">${[J >= 0 ? `Votre jour le plus cher : le ${VG_J[J].toLowerCase()}.` : '', ylFrom(V, V.k0, y) || 'Hors échéances et projets.'].filter(Boolean).join(' ')}</div>` }];
}

/* ---------- le solde ---------- */
function ylBalance(V, y) {
  const B = V.B; if (!B || B.pts.length < 8 || B.to - B.from < 28) return []; const hid = wrHid(), W = ylW(), H = ylH(210), P = B.pts, a = P[0].i, z = Math.max(a + 1, P[P.length - 1].i), hi = B.hi.v, lo = B.lo.v, X = i => (i - a) / (z - a) * W, Yv = v => 22 + (hi - v) / Math.max(1, hi - lo) * (H - 46), f = v => v.toFixed(1);
  const d = P.map((p, k) => k ? `H${f(X(p.i))}V${f(Yv(p.v))}` : `M0 ${f(Yv(p.v))}`).join(''), m = B.hi.i, part = p => p.i === B.hi.i ? 'hi' : 'lo', spot = (p, up) => { const x = X(p.i), an = x < 40 ? 'start' : x > W - 40 ? 'end' : 'middle'; return `<circle cx="${f(x)}" cy="${f(Yv(p.v))}" r="4.5" fill="${up ? '#0F7A36' : '#C8261B'}" stroke="#FDFDFC" stroke-width="2"/>${hid ? '' : `<text class="n" x="${f(an === 'middle' ? x : an === 'start' ? 0 : W)}" y="${f(Yv(p.v) + (up ? -10 : 19))}" text-anchor="${an}">${blE(p.v)}</text>`}`; };
  const mo = []; for (let k = 0; k < 12; k++) { const u = Math.max(a, E.monthDay(y, k, 1)), v = Math.min(z, E.monthDay(y, k + 1, 1)); if (v - u > 13) mo.push(`<text x="${f((X(u) + X(v)) / 2)}" y="${H + 15}">${MOIS_L[k][0].toUpperCase()}</text>`); }
  const M = i => { const p = E.parts(i); return (p.d <= 10 ? 'début ' : p.d <= 20 ? 'mi-' : 'fin ') + MOIS_L[p.m]; }, e = B.every ? Math.round(B.every) : 0;
  return [{ th: 'white', id: 'bal', html: `<div class="wr-k wr-in">Votre solde</div><div class="wr-h wr-in" style="--d:60ms">Au plus haut ${M(B.hi.i)}, au plus bas ${M(B.lo.i)}.</div>
<svg class="yl-s wr-in" style="--d:140ms" viewBox="0 0 ${W} ${H + 18}" role="img" aria-label="Votre solde, du ${vgD(a)} au ${vgD(z)}"><path d="${d}V${H}H0Z" fill="#2236D9" fill-opacity=".09"/>${B.neg ? `<path d="M0 ${f(Yv(0))}H${W}" stroke="#101114" stroke-width="1" stroke-dasharray="3 3"/>` : ''}<path class="wr-path" pathLength="1" d="${d}" style="stroke:#2236D9;stroke-width:2"/>${spot(B.lo, false)}${spot(B.hi, true)}${mo.join('')}</svg>
${ylGrid([!hid && [blE(B.avg), 'votre solde moyen'], !hid && V.P && [blE(V.P.left), 'ce qu\'il restait avant chaque paie, en moyenne'], [V.W.n, `mises à jour${e ? ', ' + (e < 2 ? 'presque chaque jour' : 'une tous les ' + e + ' jours') : ''}`], B.neg ? [ylPl(B.negD, 'jour'), 'sous zéro' + (B.neg > 1 ? ', en ' + B.neg + ' fois' : '')] : ['Jamais', 'sous zéro']])}
${B.full ? '' : `<div class="wr-note">${ylFrom(V, B.from, y)}</div>`}` }];
}

/* ---------- l'année en dates ---------- */
function ylDates(V, y) {
  const L = V.D; if (L.length < 3) return []; const hid = wrHid(), m = v => hid ? '' : blE(v), C = { trip: '#E0602B', hi: '#0F7A36', lo: '#C8261B', goal: '#0F7A36', cap: '#0F7A36', pay: '#0F7A36', in: '#0F7A36', open: '#2236D9', first: '#2236D9', mark: '#2236D9', env: '#E0A100', out: '#E0A100' };
  const say = x => ({
    first: () => ['Votre première mise à jour', m(x.v)], trip: () => [`${tripIco(x.x.tr)} ${esc(x.x.name)}`, [x.x.n > 1 ? days(x.x.n) : '', m(x.x.v)].filter(Boolean).join(', ')],
    lo: () => ['Votre solde au plus bas', m(x.v)], hi: () => ['Votre solde au plus haut', m(x.v)], goal: () => ['Objectif atteint', esc(x.l)], cap: () => ['Votre patrimoine passe un palier', hid ? '' : m(x.v)], open: () => ['Un nouveau livret', esc(x.l)],
    env: () => [`${x.ico ? esc(x.ico) + ' ' : ''}${esc(x.l)}`, 'une envie achetée' + (hid ? '' : ', ' + m(x.v))], mark: () => [esc(x.l), 'votre date marquante'], out: () => [esc(x.l), 'achat exceptionnel' + (hid ? '' : ', ' + m(x.v))], in: () => [esc(x.l), hid ? '' : '+' + m(x.v)],
    pay: () => [x.v > x.was ? 'Votre paie augmente' : 'Votre paie baisse', hid ? '' : `${m(x.v)}, ${m(Math.abs(x.v - x.was))} de ${x.v > x.was ? 'plus' : 'moins'}`]
  })[x.k]();
  return [{ th: 'white', id: 'dates', html: `<div class="wr-k wr-in">L'année en dates</div><div class="yl-d">${L.map((x, j) => { const [a, b] = say(x), p = E.parts(x.i); return `<div class="wr-in" style="--d:${60 + j * 80}ms"><time>${x.mo ? MOIS_C[p.m] : dm(x.i)}</time><i style="--c:${C[x.k]}"></i><span><b>${a}</b>${b ? `<small>${b}</small>` : ''}</span></div>`; }).join('')}</div>` }];
}
/* toutes les cartes de la vie de tous les jours, dans l'ordre */
function ylCards(Y) { const V = ylData(Y), y = Y.y; return [].concat(ylTrips(V, y), ylPays(V, y), ylFlux(V, y), ylTop(V, y), ylWeeks(V, y), ylBalance(V, y), ylDates(V, y)); }
/* actions de ces cartes (data-a) */
Object.assign(A, {
  /* un projet, depuis sa carte : la page d'où l'on vient retient le récap de l'année (navigation.js), « ‹ Votre année » y revient */
  yrTrip: v => { const N = ui.nav || [], w = ui.wrap; if (!w || !tripOf(v)) return true; if (N.length) N[N.length - 1].wr = { yr: w.yr, k: w.k, amt: w.amt, mk: w.mk }; ui.wrap = null; wrapDraw(); A.openTrip(v); }
});
