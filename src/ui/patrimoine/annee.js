/* « Votre année » : le récap de l'année en cartes plein écran (le moteur de #wrap, bourse/semaine.js, avec ui.wrap = { yr, k, amt, mk }),
   le patrimoine rejoué mois par mois en mosaïque (calc/annee.js : un bloc par compte, sa surface suit son montant, la mosaïque grandit avec
   le patrimoine ; rejouée d'elle-même à l'ouverture, puis au doigt), sa carte en tête de Patrimoine et d'Épargne en décembre et en janvier,
   la feuille d'invitation une fois par an (du 20 décembre à fin janvier) et l'image à partager.
   Règles : tout est calculé sur le téléphone (soldes saisis, livrets, ordres et clôtures), rien n'est demandé à Claude ; montants masqués :
   pourcentages seuls ; l'image se partage montants masqués d'office ; option « annee » (featOn), coupée : tout disparaît.
   Dépend de : E.yearOf, yearFresh, yearDays, yearBanks, yearLiv, yearInv, yearBook, mosaic, yearCycles, yearInterest, yearSaved, dietz ;
   patriData, PBLUE, PAMBER, PGREEN (patrimoine.js), avUcOf, clLoad, clSync, fx, envOf, ENVCOL, wrE0, wrPc, wrHid, wrBars, wrapDraw, carousel. */
const YR_M = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const YR_BLUE = ['#2236D9', '#5B6CF0', '#9AA5F5', '#16238F'], YR_W = 340, YR_H = 284, YR_AR = YR_W / YR_H;
const yrOn = () => featOn('annee');
const yrE = c => wrE0(c / 100).replace(/ /g, '\u00a0'), yrA = c => yrE(c).replace(/^\+/, '');
const yrFam = g => ({ cpt: ['Comptes courants', PBLUE], liv: ['Épargne', '#0F7A36'], inv: ['Bourse', PAMBER], col: ['Collection', '#C2428A'] })[g];
/* encre lisible sur la couleur d'un bloc */
const yrInk = c => { const n = parseInt(String(c).slice(1), 16); if (!(n >= 0)) return '#fff'; const L = (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; return L > 0.62 ? '#101114' : '#fff'; };

/* les valeurs de l'année : comptes, livrets (unités de compte comprises), Bourse par enveloppe (au cours du jour au bout), collection */
function yrData(y) {
  const t = T(), days = E.yearDays(y, t), last = days.length - 1, today = days[last] >= t, D = patriData(), cache = S.invest.cache || {};
  const uc = (a, d) => a.type !== 'av' ? 0 : avUcOf(a.id).reduce((s, z) => { const q = cache[z.h.sym], fk = q ? fx(q.cur) || 1 : 1, pr = z.h.unlisted ? z.h.unlisted.price : q ? q.price : 0; return s + Math.round(E.position(z.h, d).qty * pr * fk * 100); }, 0);
  let IV = { items: [], flows: [], inv: days.map(() => 0) };
  try { IV = E.yearInv(S, days, clLoad(), c => fx(c), envOf, h => (cache[h.sym] || {}).price || 0); } catch (e) {}
  if (today) D.pea.envs.forEach(e => { let x = IV.items.find(z => z.env === e.env); if (!x) IV.items.push(x = { id: 'e:' + e.env, g: 'inv', l: e.env, env: e.env, v: days.map(() => 0), est: days.map(() => false) }); x.v[last] = e.v; });
  IV.items.forEach(x => { x.l = x.env === 'Compte-titres' ? 'Compte-titres' : envName(x.env); x.c = ENVCOL[x.env] || '#9A9CA3'; });
  const cpt = D.p.noCpt ? [] : E.yearBanks(S, days, t); cpt.forEach((x, k) => { x.c = YR_BLUE[k % YR_BLUE.length]; });
  const liv = E.yearLiv(S, days, t, uc); liv.forEach((x, k) => { const L = D.liv.find(z => 's:' + z.a.id === x.id); x.c = L ? L.col : PGREEN[k % PGREEN.length]; x.l = L ? L.label : x.l; });
  const CH = (S.collect && S.collect.on !== false && S.collect.hist) || [], col = D.col ? [{ id: 'col', g: 'col', l: 'Collection', c: '#C2428A', v: days.map(d => { if (d >= t) return D.col; let v = 0; for (const h of CH) if (h.i <= d) v = h.v; return v; }), est: days.map(() => false) }] : [];
  /* clôtures manquantes (premier lancement, hors ligne) : la Bourse d'avant aujourd'hui n'est pas connue ; elle attend, plutôt qu'un faux
     chiffre (sa valeur entière comptée comme gain de l'année) */
  const invOk = clSyms().every(s => clOf(s)), wait = !invOk && IV.items.some(x => x.v.some(v => v > 0));
  const items = cpt.concat(liv, invOk ? IV.items : [], col), B = E.yearBook(items, days), L = (S.log || []).filter(l => !l.err).map(l => l.i);
  return { y, t, days, last, today, items, B, IV, wait, first: L.length ? Math.min(...L) : null };
}
/* ce qui ne sert qu'aux cartes : intérêts, Bourse hors versements, versé sur les livrets, cycles de l'année */
function yrMore(Y) {
  if (Y.more) return Y.more;
  const inv = Y.items.filter(x => x.g === 'inv'), sum = k => inv.reduce((s, x) => s + x.v[k], 0);
  return Y.more = { I: (S.savings || []).length ? E.yearInterest(S, Y.y, Y.t) : null, G: inv.length ? E.dietz(sum(0), sum(Y.last), Y.IV.flows, Y.days[0], Y.days[Y.last]) : null, wait: Y.wait,
    saved: (S.savings || []).length ? E.yearSaved(S, Y.y, Y.t) : 0, C: E.yearCycles(S, Y.y, Y.t).filter(c => c.rate != null && c.pay) };
}
const yrMonth = (Y, k) => YR_M[E.parts(Y.days[k]).m];
const yrWhen = (Y, k) => k === 0 ? '1er janvier' : k === Y.last ? (Y.today ? 'Aujourd\'hui, ' + dm(Y.t) : '31 décembre') : 'Fin ' + yrMonth(Y, k);
const yrWho = x => x.g === 'cpt' ? 'Votre compte ' + esc(x.l) : x.g === 'col' ? 'Votre collection' : x.g === 'inv' ? ({ 'PEA': 'Votre PEA', 'Compte-titres': 'Votre compte-titres', 'Assurance vie': 'Votre assurance vie', 'PER': 'Votre PER' }[x.env] || 'Votre Bourse') : 'Votre ' + esc(x.l);

/* ---------- la mosaïque ---------- */
/* la place de chaque bloc à l'instantané k ; un compte absent se tient, réduit à rien, au centre de sa place la plus proche */
function yrRects(Y, k) {
  const M = E.mosaic(Y.B, k, YR_AR), at = {}, near = {};
  M.rects.forEach(r => { at[r.id] = r; });
  Y.B.order.forEach(x => {
    if (at[x.id]) return;
    for (let j = 1; j <= Y.last; j++) for (const kk of [k + j, k - j]) { if (near[x.id] || kk < 0 || kk > Y.last || !(x.v[kk] > 0)) continue; const r = E.mosaic(Y.B, kk, YR_AR).rects.find(z => z.id === x.id); if (r) near[x.id] = { x: r.x + r.w / 2, y: r.y + r.h / 2, w: 0, h: 0, off: true }; }
    at[x.id] = near[x.id] || { x: 0.5, y: 0.5, w: 0, h: 0, off: true };
  });
  return { at, scale: M.scale };
}
const yrPos = r => `left:${(r.x * 100).toFixed(3)}%;top:${(r.y * 100).toFixed(3)}%;width:${(r.w * 100).toFixed(3)}%;height:${(r.h * 100).toFixed(3)}%`;
function yrCls(Y, x, r, k, s) { const pw = r.w * YR_W * s, ph = r.h * YR_H * s; return 'yr-b' + (r.off ? ' off' : '') + (x.est[k] ? ' est' : '') + (pw < 58 || ph < 30 ? ' bare' : ph < 48 ? ' slim' : ''); }
const yrAmt = (x, k) => wrHid() ? '' : yrA(x.v[k]);
function yrMosaic(Y, k) {
  const R = yrRects(Y, k);
  return `<div class="yr-box" id="yr-box" style="width:${(R.scale * 100).toFixed(2)}%;height:${(R.scale * 100).toFixed(2)}%">${Y.B.order.map(x => { const r = R.at[x.id]; return `<div class="${yrCls(Y, x, r, k, R.scale)}" data-id="${esc(x.id)}" style="${yrPos(r)};--c:${x.c};color:${yrInk(x.c)}"><b>${esc(x.l)}</b><span>${yrAmt(x, k)}</span></div>`; }).join('')}</div>`;
}
/* repeint la mosaïque à l'instantané k, sans refaire la carte : les blocs glissent (transitions CSS) */
let YR = null, yrTimer = null;
function yrPaint(k) {
  const box = document.getElementById('yr-box'), Y = YR; if (!box || !Y) return;
  const R = yrRects(Y, k); box.style.width = box.style.height = (R.scale * 100).toFixed(2) + '%';
  box.querySelectorAll('.yr-b').forEach(el => { const x = Y.B.order.find(z => z.id === el.dataset.id); if (!x) return; const r = R.at[x.id]; el.className = yrCls(Y, x, r, k, R.scale); el.style.left = (r.x * 100).toFixed(3) + '%'; el.style.top = (r.y * 100).toFixed(3) + '%'; el.style.width = (r.w * 100).toFixed(3) + '%'; el.style.height = (r.h * 100).toFixed(3) + '%'; const sp = el.querySelector('span'); if (sp) sp.textContent = yrAmt(x, k); });
  const w = document.getElementById('yr-when'), tt = document.getElementById('yr-tot'), rg = document.getElementById('yr-range');
  if (w) w.textContent = yrWhen(Y, k); if (tt) tt.textContent = wrHid() ? (Y.B.tot[0] > 0 ? wrPc((Y.B.tot[k] / Y.B.tot[0] - 1) * 100) : '') : yrA(Y.B.tot[k]); if (rg && Number(rg.value) !== k) rg.value = k;
}
const yrStill = () => { try { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
function yrPlay(from) {
  clearInterval(yrTimer); yrTimer = null; if (!ui.wrap || !YR) return;
  let k = from; ui.wrap.mk = k; yrPaint(k);
  yrTimer = setInterval(() => { if (!ui.wrap || !document.getElementById('yr-box')) { clearInterval(yrTimer); yrTimer = null; return; } k++; if (k > YR.last) { clearInterval(yrTimer); yrTimer = null; return; } ui.wrap.mk = k; yrPaint(k); }, 650);
}
/* après le dessin d'une carte de l'année : la mosaïque se rejoue d'elle-même la première fois (sauf mouvements réduits) */
function yrMount(anim) {
  clearInterval(yrTimer); yrTimer = null;
  if (!document.getElementById('yr-box') || !anim || yrStill() || ui.wrap.mk !== 0) return;
  setTimeout(() => { if (ui.wrap && ui.wrap.mk === 0 && document.getElementById('yr-box')) yrPlay(0); }, 450);
}
document.addEventListener('input', ev => { if (ev.target.id !== 'yr-range' || !ui.wrap || !YR) return; clearInterval(yrTimer); yrTimer = null; ui.wrap.mk = Number(ev.target.value); yrPaint(ui.wrap.mk); });
/* la mosaïque de la fin de l'année en petit (cartes, feuille, dernière carte) */
function yrMini(Y, cls) {
  const R = yrRects(Y, Y.last), W = 120, H = 100;
  return `<svg class="${cls}" viewBox="0 0 ${W} ${H}" aria-hidden="true">${Y.B.order.map(x => { const r = R.at[x.id]; return r.off ? '' : `<rect x="${(r.x * W + 1).toFixed(1)}" y="${(r.y * H + 1).toFixed(1)}" width="${Math.max(0, r.w * W - 2).toFixed(1)}" height="${Math.max(0, r.h * H - 2).toFixed(1)}" rx="3" fill="${x.c}"/>`; }).join('')}</svg>`;
}
/* la courbe du patrimoine, fin de mois par fin de mois */
function yrCurve(Y) {
  const V = Y.B.tot, W = 300, H = 96, d0 = Y.days[0], sp = Math.max(1, Y.days[Y.last] - d0), lo = Math.min(...V), hi = Math.max(...V), r = hi - lo || 1;
  const X = k => 10 + (Y.days[k] - d0) / sp * (W - 20), Yv = v => 8 + (hi - v) / r * (H - 16), d = V.map((v, k) => (k ? 'L' : 'M') + X(k).toFixed(1) + ' ' + Yv(v).toFixed(1)).join('');
  return `<svg class="wr-curve wr-in" style="--d:160ms" viewBox="0 0 ${W} ${H + 20}" role="img" aria-label="Patrimoine en fin de mois : ${V.map((v, k) => yrWhen(Y, k) + ' ' + (wrHid() ? '' : yrA(v))).join(', ')}">
<line class="wr-zero" x1="4" x2="${W - 4}" y1="${Yv(V[0]).toFixed(1)}" y2="${Yv(V[0]).toFixed(1)}"/><path class="wr-path" pathLength="1" d="${d}"/>
${V.map((v, k) => `<circle class="wr-dot" cx="${X(k).toFixed(1)}" cy="${Yv(v).toFixed(1)}" r="${k === Y.last ? 5 : 2.6}" style="--d:${300 + k * 60}ms"/>`).join('')}
${Y.days.map((dd, k) => k && dd - Y.days[k - 1] >= 10 ? `<text x="${((X(k) + X(k - 1)) / 2).toFixed(1)}" y="${H + 16}">${yrMonth(Y, k)[0].toUpperCase()}</text>` : '').join('')}</svg>`;
}
/* colonnes de part et d'autre de zéro (part de la paie gardée, cycle par cycle) */
function yrCols(R) {
  const mp = Math.max(0, ...R.map(r => r.v)), mn = Math.max(0, ...R.map(r => -r.v)), tot = mp + mn, B = 140, top = 22, y0 = top + (tot ? B * mp / tot : B / 2), hh = tot ? y0 + (mn ? B * mn / tot + 22 : 4) : top + B + 22;
  return `<div class="wr-days yr-cols" style="--z:${y0.toFixed(1)}px;height:${hh.toFixed(0)}px" role="img" aria-label="${R.map(r => r.a + ' ' + r.t).join(', ')}">${R.map((r, j) => {
    const h = tot ? Math.max(2, Math.abs(r.v) / tot * B) : 2, up = r.v >= 0;
    return `<div class="wr-day"><i class="${up ? 'up' : 'dn'}${r.on ? ' me' : ''}" style="top:${(up ? y0 - h : y0).toFixed(1)}px;height:${h.toFixed(1)}px;--d:${120 + j * 70}ms"></i><b class="wr-in" style="top:${(up ? y0 - h - 18 : y0 + h + 3).toFixed(1)}px;--d:${280 + j * 70}ms">${r.t}</b></div>`;
  }).join('')}</div><div class="wr-dl">${R.map(r => `<span>${r.l}</span>`).join('')}</div>`;
}

/* ---------- les cartes ---------- */
function yrCards(Y) {
  const C = [], B = Y.B, hid = wrHid(), y = Y.y, M = yrMore(Y), k = ui.wrap && ui.wrap.mk != null ? Math.min(ui.wrap.mk, Y.last) : Y.last;
  const fam = B.groups.map(g => yrFam(g)[0].toLowerCase()), scope = (fam.length > 1 ? fam.slice(0, -1).join(', ') + ' et ' + fam[fam.length - 1] : fam[0] || 'patrimoine');
  /* 1. le chiffre de l'année */
  const up = B.delta >= 0, h1 = hid ? (B.pct != null ? `Votre patrimoine a ${up ? 'progressé' : 'reculé'} de ${num(Math.abs(B.pct), 1)}\u00a0%.` : 'Votre patrimoine, mois par mois.') : `Votre patrimoine est passé de ${yrA(B.start)} à ${yrA(B.end)}.`;
  C.push({ th: 'blue', html: `<div class="wr-k wr-in">Votre année ${y}</div>
<div class="yr-big num wr-in" style="--d:60ms" ${hid ? `data-cu="${B.pct || 0}" data-f="pct"` : `data-cu="${B.delta / 100}" data-f="eur0"`}>${hid ? (B.pct != null ? wrPc(B.pct) : '—') : yrE(B.delta)}</div>
${!hid && B.pct != null ? `<div class="wr-eur wr-in" style="--d:120ms">${wrPc(B.pct)}</div>` : ''}${yrCurve(Y)}
<div class="wr-h wr-in" style="--d:500ms">${h1}</div>
<div class="wr-note wr-in" style="--d:600ms">${wrDot(scope[0].toUpperCase() + scope.slice(1) + ', du 1er janvier ' + (Y.today ? 'au ' + dm(Y.t) : 'au 31 décembre'))}${B.est && Y.first != null ? ` Comptes courants : premier relevé le ${dm(Y.first)}, reporté avant.` : ''}${Y.wait ? ' Bourse : cours en chargement.' : ''}</div>` });
  /* 2. l'année rejouée */
  C.push({ th: 'dark', id: 'mo', html: `<div class="wr-k">Rejouer l'année</div>
<div class="yr-hd"><span id="yr-when">${yrWhen(Y, k)}</span><strong id="yr-tot" class="num">${hid ? (B.tot[0] > 0 ? wrPc((B.tot[k] / B.tot[0] - 1) * 100) : '') : yrA(B.tot[k])}</strong></div>
<div class="yr-mo" role="img" aria-label="La mosaïque de votre patrimoine, un bloc par compte : ${B.order.filter(x => x.v[Y.last] > 0).map(x => esc(x.l) + (hid ? '' : ' ' + yrA(x.v[Y.last]))).join(', ')}">${yrMosaic(Y, k)}</div>
<div class="yr-ctl"><button class="yr-play" data-a="yrPlay" aria-label="Rejouer l'année">▶</button><input id="yr-range" class="yr-range" type="range" min="0" max="${Y.last}" step="1" value="${k}" aria-label="Mois affiché"></div>
<div class="yr-leg">${B.groups.map(g => `<span><i style="background:${yrFam(g)[1]}"></i>${yrFam(g)[0]}</span>`).join('')}</div>
<div class="wr-note">Un bloc par compte, sa surface suit son montant ; la mosaïque grandit avec votre patrimoine. Glissez pour revoir un mois.${B.est ? ' Hachuré : avant le premier relevé.' : ''}</div>` });
  /* 3. ce qui a le plus bougé */
  const G = B.grow.slice(0, 5).sort((a, b) => b.d - a.d), lead = B.grow.find(x => x.d > 0);
  if (G.length) {
    const v0 = x => (Y.items.find(z => z.id === x.id) || { v: [0] }).v[0];
    const bm = B.best && B.best.d > 0 ? B.best : null, wm = B.worst && B.worst.d < 0 ? B.worst : null;
    C.push({ th: 'white', html: `<div class="wr-k wr-in">Ce qui a le plus bougé</div><div class="wr-h wr-in" style="--d:60ms">${lead ? `${yrWho(Y.items.find(z => z.id === lead.id) || lead)} a le plus grandi${hid ? '' : ' : ' + yrE(lead.d)}.` : 'Une année de recul.'}</div>
<div>${wrBars(G.map(x => [esc(x.l), yrFam(x.g)[0] + (x.from > 0 ? ' · depuis fin ' + yrMonth(Y, x.from) : ''), x.d, hid ? (v0(x) > 0 ? wrPc(x.d / v0(x) * 100) : 'nouveau') : yrE(x.d)]), 'wr-pod')}</div>
<div class="wr-facts wr-in" style="--d:600ms">${bm ? `<div>Meilleur mois : ${YR_M[E.parts(bm.i).m]}${hid ? '' : `<span>${yrE(bm.d)} pour tout le patrimoine</span>`}</div>` : ''}${wm ? `<div>Mois le plus dur : ${YR_M[E.parts(wm.i).m]}${hid ? '' : `<span>${yrE(wm.d)}</span>`}</div>` : ''}</div>` });
  }
  /* 4. ce que votre argent a rapporté : intérêts des livrets, Bourse hors versements */
  if (M.I || M.G || M.wait) {
    const I = M.I ? M.I.total : 0, g = M.G ? M.G.gain : 0, tt = I + g, end = Y.today && Y.t < E.monthDay(y, 11, 31), R = [];
    if (M.I) R.push(['Intérêts', 'livrets, ' + (end ? 'attendus' : 'versés') + ' le 31 déc.', I, hid ? '' : yrE(I)]);
    if (M.G) R.push(['Bourse', 'hors versements' + (M.G.pct != null ? ' · ' + wrPc(M.G.pct) : ''), g, hid ? (M.G.pct != null ? wrPc(M.G.pct) : '') : yrE(g)]);
    if (M.wait) R.push(['Bourse', 'cours en chargement…', 0, '']);
    const F = []; if (M.I && M.saved) F.push([`Versé sur vos livrets : ${hid ? '••' : yrE(M.saved)}`, 'net des retraits']); if (M.G && M.G.net) F.push([`Investi en Bourse : ${hid ? '••' : yrE(M.G.net)}`, 'achats moins ventes']);
    C.push({ th: 'white', html: `<div class="wr-k wr-in">Ce que votre argent a rapporté</div>
${hid ? '' : `<div class="yr-big num wr-in ${tt >= 0 ? 'pos' : 'neg'}" style="--d:60ms" data-cu="${tt / 100}" data-f="eur0">${yrE(tt)}</div>`}
<div class="wr-h wr-in" style="--d:120ms">${hid ? 'Vos placements, cette année.' : tt >= 0 ? `Vos placements vous ont rapporté ${yrA(tt)}.` : `Vos placements ont perdu ${yrA(-tt)}.`}</div>
<div>${wrBars(R, 'wr-pod wr-mk')}</div>${F.length ? `<div class="wr-facts wr-in" style="--d:500ms">${F.map(([a, b]) => `<div>${a}<span>${b}</span></div>`).join('')}</div>` : ''}
<div class="wr-note">Intérêts : règle des quinzaines, au taux de chaque livret. Bourse : vos ordres et les clôtures, versements déduits.</div>` });
  }
  /* 5. vos cycles de paie */
  if (M.C.length >= 2) {
    const R = M.C, best = R.reduce((a, b) => b.rate > a.rate ? b : a), worst = R.reduce((a, b) => b.rate < a.rate ? b : a), avg = Math.round(R.reduce((s, r) => s + r.rate, 0) / R.length * 100), kept = R.reduce((s, r) => s + r.kept, 0), mo = c => YR_M[E.parts(c.start).m];
    C.push({ th: 'white', html: `<div class="wr-k wr-in">Vos cycles de paie</div><div class="wr-h wr-in" style="--d:60ms">${best.rate > 0 ? `Votre meilleur cycle : ${mo(best)}, ${Math.round(best.rate * 100)}\u00a0% de la paie gardés.` : `${R.length} cycles serrés.`}</div>
${yrCols(R.map(c => ({ v: c.rate, t: Math.round(c.rate * 100) + '\u00a0%', l: mo(c)[0].toUpperCase(), a: mo(c), on: c === best })))}
<div class="wr-facts wr-in" style="--d:600ms"><div>${hid ? `${R.length} cycles` : `${yrE(kept)} gardés sur l'année`}<span>${R.length} cycles, ${avg}\u00a0% de la paie en moyenne</span></div>${worst !== best ? `<div>Le plus dur : ${mo(worst)}<span>${Math.round(worst.rate * 100)}\u00a0% de la paie${worst.rate < 0 ? ' : plus dépensé que reçu' : ''}</span></div>` : ''}</div>
<div class="wr-note">Part de la paie gardée : ce que le compte a gagné d'une paie à la suivante, mise de côté sur l'épargne comprise.</div>` });
  }
  /* 6. partager */
  C.push({ th: 'dark', html: `<div class="wr-k wr-in">Mon année ${y}</div><div class="yr-big num wr-in" style="--d:60ms">${B.pct != null ? wrPc(B.pct) : hid ? '—' : yrE(B.delta)}</div><div class="wr-h wr-in" style="--d:120ms">${up ? 'Mon patrimoine a grandi.' : 'Mon patrimoine a reculé.'}</div>
${yrMini(Y, 'yr-fin wr-in')}
<div class="wr-acts wr-in" style="--d:200ms"><button class="wr-btn" data-a="yrShare">Partager mon année</button><button class="wr-sw" data-a="wrapImgAmt" aria-pressed="${ui.wrap && ui.wrap.amt ? 'true' : 'false'}">Montants dans l'image : ${ui.wrap && ui.wrap.amt ? 'visibles' : 'masqués'}</button></div>
<div class="wr-nav wr-in" style="--d:260ms"><button class="wr-ghost" data-a="yrReplay">Revoir la mosaïque</button></div>
<div class="wr-note">Calculé sur le téléphone : soldes saisis, livrets, ordres et clôtures. Pas un conseil en investissement.</div>` });
  return C;
}
/* une seule carte quand l'année n'a rien à montrer */
const yrEmpty = y => [{ th: 'blue', html: `<div class="wr-k">Votre année ${y}</div><div class="wr-h">Rien à rejouer pour l'instant.</div><div class="wr-note">Saisissez vos soldes, vos livrets ou vos lignes de Bourse : l'année se dessinera d'elle-même.</div>` }];
const yrRange = Y => Y.today ? '1er janv. – ' + dm(Y.t) + ' ' + Y.y : 'Année ' + Y.y;

/* ouvrir : les clôtures se complètent en arrière-plan, puis la carte est redessinée */
function yrOpen(y) {
  if (!S || !yrOn()) return;
  const t = T(), yy = y != null && isFinite(y) ? Number(y) : E.yearOf(t);
  ui.wrap = { yr: yy, k: 0, amt: false, mk: null }; YR = null;
  if (yy === E.yearOf(t) && (S.yrSeen || 0) < yy && E.yearFresh(t)) { S.yrSeen = yy; save(); }
  wrapDraw(true);
  if (typeof clSync === 'function' && clSyms().length) clSync(false).then(() => { if (ui.wrap && ui.wrap.yr === yy) { YR = null; wrapDraw(false); } }, () => {});
}
/* la carte de Patrimoine et d'Épargne, en décembre et en janvier */
function yrCard() {
  const t = T(); if (!S || !yrOn() || !E.yearFresh(t)) return '';
  let Y; try { Y = yrData(E.yearOf(t)); } catch (e) { return ''; } if (!Y.B.order.length) return '';
  const B = Y.B, hid = wrHid();
  return `<button class="dt-card wr-card yr-card" data-a="yrOpen" data-v="${Y.y}">${yrMini(Y, 'yr-mini')}<span class="grow"><span class="dt-k">Votre année ${Y.y}</span><strong>${B.pct != null ? `<span class="${tone(B.delta)}">${wrPc(B.pct)}</span>` : ''}${hid ? '' : (B.pct != null ? ' · ' : '') + yrE(B.delta)}</strong><span class="sub">Votre patrimoine rejoué, mois par mois</span></span><span class="mut" aria-hidden="true">›</span></button>`;
}
/* la feuille d'invitation : une fois par an, du 20 décembre à la fin de janvier */
function yrCheck() {
  if (!S || !yrOn() || ui.sheet || ui.wrap || ui.wiz || ui.bg || ui.av || ui.pw || ui.picker || ui.guide) return;
  const t = T(), p = E.parts(t), y = E.yearOf(t); if (!(p.m === 11 && p.d >= 20 || p.m === 0) || (S.yrSeen || 0) >= y) return;
  let Y; try { Y = yrData(y); } catch (e) { return; } if (!Y.B.order.length) return;
  S.yrSeen = y; save(); ui.sheet = 'yrPop'; render();
}
function yrPopSheet() {
  const y = E.yearOf(T()), Y = yrData(y), B = Y.B;
  return head('Votre année ' + y) + `<div class="yr-pop">${yrMini(Y, 'yr-pm')}<div><div class="num" style="font-size:40px">${B.pct != null ? `<span class="${tone(B.delta)}">${wrPc(B.pct)}</span>` : wrHid() ? '' : yrE(B.delta)}</div><div class="mut" style="font-size:14px">Votre patrimoine, rejoué mois par mois, et ce que l'année a donné.</div></div></div>
<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px"><button class="btn pri" data-a="yrOpen" data-v="${y}">Voir mon année</button><button class="btn" data-a="close">Plus tard</button></div>
<div class="mut" style="font-size:12.5px;margin-top:10px">Elle reste dans Patrimoine et Épargne jusqu'à la fin de janvier.</div>`;
}

/* ---------- l'image à partager : 1080 × 1350, le pourcentage et la mosaïque ; montants masqués d'office ---------- */
async function yrImage(Y, amt) {
  try { await Promise.all(['400 30px Archivo', '650 30px Archivo', '750 30px Archivo'].map(f => document.fonts.load(f))); } catch (e) {}
  const cv = document.createElement('canvas'), c = cv.getContext('2d'), W = 1080, H = 1350, pad = 84, B = Y.B, font = (wt, px, cond) => { c.font = `${wt} ${px}px Archivo, sans-serif`; try { c.fontStretch = cond ? 'condensed' : 'normal'; } catch (e) {} };
  cv.width = W; cv.height = H; c.fillStyle = '#101114'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff';
  font(650, 30); c.globalAlpha = .75; c.fillText('MON ANNÉE ' + Y.y, pad, 150); c.globalAlpha = 1;
  font(400, 40); c.fillText(Y.today ? 'Patrimoine, du 1er janvier au ' + dm(Y.t) : 'Patrimoine, du 1er janvier au 31 décembre', pad, 206);
  font(750, 230, true); c.fillText(B.pct != null ? wrPc(B.pct) : '', pad - 6, 430);
  let top = 500; if (amt && !wrHid()) { font(650, 54); c.fillText(yrE(B.delta) + '  ·  ' + yrA(B.end), pad, 510); top = 560; }
  /* la mosaïque de la fin de l'année, en grand */
  const bw = W - 2 * pad, bh = Math.min(H - top - 190, bw / YR_AR), R = yrRects(Y, Y.last), gap = 7;
  B.order.forEach(x => {
    const r = R.at[x.id]; if (r.off) return; const X = pad + r.x * bw + gap / 2, Yy = top + r.y * bh + gap / 2, w = r.w * bw - gap, h = r.h * bh - gap; if (w <= 0 || h <= 0) return;
    c.fillStyle = x.c; c.beginPath(); if (c.roundRect) c.roundRect(X, Yy, w, h, 14); else c.rect(X, Yy, w, h); c.fill();
    if (w > 150 && h > 70) { c.fillStyle = yrInk(x.c); font(650, 32); let s = x.l; while (s.length > 2 && c.measureText(s).width > w - 36) s = s.slice(0, -2) + '…'; c.fillText(s, X + 18, Yy + 46); if (amt && !wrHid() && h > 120) { font(400, 30); c.globalAlpha = .85; c.fillText(yrA(x.v[Y.last]), X + 18, Yy + 88); c.globalAlpha = 1; } }
  });
  font(400, 30); c.fillStyle = '#fff'; c.globalAlpha = .8; let lx = pad; B.groups.forEach(g => { const [l, col] = yrFam(g); c.fillStyle = col; c.fillRect(lx, top + bh + 50, 26, 26); c.fillStyle = '#fff'; c.fillText(l, lx + 38, top + bh + 74); lx += 38 + c.measureText(l).width + 44; }); c.globalAlpha = 1;
  font(400, 26); c.globalAlpha = .6; c.fillText('Solde · calculé sur le téléphone', pad, H - 70); c.globalAlpha = 1;
  return cv.toDataURL('image/png');
}

/* actions de cet écran (data-a) */
Object.assign(A, {
  yrOpen: v => { ui.sheet = null; render(); yrOpen(v === '' || v == null ? null : Number(v)); return true; },
  yrPlay: () => { if (!YR) return true; yrPlay(ui.wrap.mk != null && ui.wrap.mk < YR.last ? ui.wrap.mk : 0); return true; },
  yrReplay: () => { if (!ui.wrap || !YR) return true; ui.wrap.k = 1; ui.wrap.mk = 0; wrapDraw(true); return true; },
  yrShare: () => {
    const Y = YR; if (!Y) return true;
    if (demo) { ui.flash = 'Mode test : rien ne sort du téléphone.'; render(); return true; }
    const name = 'solde-annee-' + Y.y + '.png';
    yrImage(Y, ui.wrap.amt).then(url => {
      if (BR && BR.shareImage) { try { BR.shareImage(name, url.split(',')[1]); ui.flash = 'Image enregistrée dans Images › Solde'; } catch (e) { ui.flash = 'Partage impossible.'; } }
      else { const a = document.createElement('a'); a.href = url; a.download = name; a.click(); ui.flash = 'Image téléchargée'; }
      render();
    }, () => { ui.flash = 'Image impossible à créer.'; render(); });
    return true;
  }
});
