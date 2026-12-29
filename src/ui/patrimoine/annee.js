/* « Votre année » : le récap de l'année en cartes plein écran (le moteur de #wrap, bourse/semaine.js, avec ui.wrap = { yr, k, amt, mk }).
   D'abord le patrimoine : le chiffre, l'année rejouée mois par mois en mosaïque (calc/annee.js : un bloc par placement, sa surface suit son montant, la
   mosaïque grandit avec le patrimoine ; rejouée d'elle-même à l'ouverture, puis au doigt), d'où vient la hausse, ce qui a le plus bougé. Puis la vie de
   tous les jours (patrimoine/annee-vie.js). Sa carte est en tête de Patrimoine et d'Épargne en décembre et en janvier ; la feuille d'invitation vient une
   fois par an (du 20 décembre à fin janvier) ; l'image se partage.
   Règles : tout est calculé sur le téléphone, rien n'est demandé à Claude ; les comptes courants ne sont pas dans le patrimoine de l'année (leur solde
   suit la paie : demandé par l'auteur) ; ce qui existait avant d'être ajouté à Solde n'est pas un gain (E.yearOwn, E.yearCash) ; sans livret ni Bourse, les
   cartes du patrimoine n'y sont pas ; montants masqués : pourcentages seuls ; l'image se partage montants masqués d'office ; option « annee »
   (featOn), coupée : tout disparaît.
   Dépend de : E.yearOf, yearFresh, yearDays, yearOwn, yearLiv, yearCash, yearInv, yearMarket, yearBook, yearRise, mosaic, yearInterest, intPaid, dietz ;
   ylData, ylCards, ylCounts, ylAny (annee-vie.js) ; patriData, PAMBER, PGREEN (patrimoine.js), avUcOf, avUcAt, acctOrds, hChain, clLoad, clSync, fx, envOf,
   ENVCOL, wrE0, wrPc, wrHid, wrBars, wrapDraw, carousel. */
const YR_M = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const YR_W = 340, YR_H = 284, YR_AR = YR_W / YR_H;
const yrOn = () => featOn('annee');
const yrE = c => wrE0(c / 100).replace(/ /g, '\u00a0'), yrA = c => yrE(c).replace(/^\+/, '');
const yrWait = () => qtCut() ? 'Bourse non comptée : accès aux cours coupé.' : 'Bourse : cours en chargement.';
const yrFam = g => ({ liv: ['Épargne', '#0F7A36'], inv: ['Bourse', PAMBER], col: ['Collection', '#C2428A'] })[g];
/* encre lisible sur la couleur d'un bloc */
const yrInk = c => { const n = parseInt(String(c).slice(1), 16); if (!(n >= 0)) return '#fff'; const L = (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; return L > 0.62 ? '#101114' : '#fff'; };

/* les valeurs de l'année : livrets (unités de compte comprises), Bourse par enveloppe (espèces comprises, au cours du jour au bout), collection.
   L'année part du 1er janvier dès qu'une chose était connue avant lui (ou ne valait rien : un livret ouvert avec votre argent, une ligne achetée) ; sinon,
   du premier jour connu */
function yrData(y) {
  const t = T(), y0 = E.monthDay(y, 0, 1) - 1, D = patriData(), cache = S.invest.cache || {}, L0 = S.savings || [], HC = hChain(), own = a => E.yearOwn(S, a, HC), CH = (S.collect && S.collect.on !== false && S.collect.hist) || [];
  const from = S.invest.holdings.some(h => !h.avId) || L0.some(a => !a.start || a.start.i <= y0 || own(a)) ? null : Math.min(...L0.map(a => a.start.i), ...(D.col && CH.length ? [CH[0].i] : []), t);
  const days = E.yearDays(y, t, from), last = days.length - 1, today = days[last] >= t;
  let IV = { items: [], flows: [], inv: days.map(() => 0), lines: days.map(() => 0) };
  try { IV = E.yearInv(S, days, clLoad(), c => fx(c), envOf, h => (cache[h.sym] || {}).price || 0, E.yearCash(S, days, t, acctOrds)); } catch (e) {}
  if (today) { D.pea.envs.forEach(e => { let x = IV.items.find(z => z.env === e.env); if (!x) IV.items.push(x = { id: 'e:' + e.env, g: 'inv', l: e.env, env: e.env, v: days.map(() => 0), c: days.map(() => 0), put: 0 }); x.v[last] = e.v; }); IV.lines[last] = IV.items.reduce((s, x) => s + x.v[last] - x.c[last], 0); }
  E.yearMarket(S, IV.items, days);
  IV.items.forEach(x => { x.l = x.env === 'Compte-titres' ? 'Compte-titres' : envName(x.env); x.col = ENVCOL[x.env] || '#9A9CA3'; });
  const put = (a, d) => a.type !== 'av' ? 0 : avUcOf(a.id).reduce((s, z) => { const q = cache[z.h.sym]; return s + Math.round(E.position(z.h, d, q ? fx(q.cur) || 1 : 1).investedE * 100); }, 0);
  const liv = E.yearLiv(S, days, t, avUcAt, { own, put }); liv.forEach((x, k) => { const L = D.liv.find(z => 's:' + z.a.id === x.id); x.col = L ? L.col : PGREEN[k % PGREEN.length]; x.l = L ? L.label : x.l; });
  const col = D.col ? [{ id: 'col', g: 'col', l: 'Collection', col: '#C2428A', v: days.map(d => d >= t || !CH.length ? D.col : Math.max(0, E.yearStepAt(CH, Math.max(d, CH[0].i)))) }] : [];
  /* clôtures manquantes (premier lancement, hors ligne) : la Bourse d'avant aujourd'hui n'est pas connue ; elle attend, plutôt qu'un faux
     chiffre (sa valeur entière comptée comme gain de l'année) */
  const invOk = clSyms().every(s => clOf(s)), cut = qtCut(), wait = !cut && !invOk && IV.items.some(x => x.v.some(v => v > 0));
  const items = liv.concat(invOk ? IV.items : [], col), B = E.yearBook(items, days);
  return { y, t, days, last, today, items, B, IV, wait, cut, on: B.order.length > 0 };
}
/* ce qui ne sert qu'aux cartes : d'où vient la hausse (R), le rendement de la Bourse hors versements, dividendes compris (pct), les intérêts de l'année pas
   encore comptés dans les livrets (due) */
function yrMore(Y) {
  if (Y.more) return Y.more; const inv = Y.items.filter(x => x.g === 'inv'), div = inv.reduce((s, x) => s + (x.div || 0), 0), IV = Y.IV, y0 = E.monthDay(Y.y, 0, 1), y1 = E.monthDay(Y.y, 11, 31);
  const G = inv.length ? E.dietz(IV.lines[0], IV.lines[Y.last] + div, IV.flows, Y.days[0], Y.days[Y.last]) : null, I = (S.savings || []).length ? E.yearInterest(S, Y.y, Y.t) : { by: [] };
  return Y.more = { R: E.yearRise(Y.B), pct: G && G.pct != null ? G.pct : null, uc: Y.items.filter(x => x.g === 'liv').reduce((s, x) => s + x.mk, 0),
    due: (S.savings || []).reduce((s, a) => { const q = I.by.find(x => x.id === 's:' + a.id); return s + (q && E.intFreq(a) !== 'n' ? Math.max(0, Math.round(q.total) - E.intPaid(a, y0, y1, E.savingOps(S, a, y1)).a) : 0); }, 0) };
}
const yrMonth = (Y, k) => YR_M[E.parts(Y.days[k]).m];
const yrJan = Y => Y.days[0] < E.monthDay(Y.y, 0, 1), yrWhen = (Y, k) => k === 0 ? (yrJan(Y) ? '1er janvier' : vgD(Y.days[0])) : k === Y.last ? (Y.today ? 'Aujourd\'hui, ' + dm(Y.t) : '31 décembre') : 'Fin ' + yrMonth(Y, k);
const yrWho = x => x.g === 'col' ? 'Votre collection' : x.g === 'inv' ? ({ 'PEA': 'Votre PEA', 'Compte-titres': 'Votre compte-titres', 'Assurance vie': 'Votre assurance vie', 'PER': 'Votre PER' }[x.env] || 'Votre Bourse') : 'Votre ' + esc(x.l);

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
function yrCls(Y, x, r, k, s) { const pw = r.w * YR_W * s, ph = r.h * YR_H * s; return 'yr-b' + (r.off ? ' off' : '') + (pw < 58 || ph < 30 ? ' bare' : ph < 48 ? ' slim' : ''); }
const yrAmt = (x, k) => wrHid() ? '' : yrA(x.v[k]);
function yrMosaic(Y, k) {
  const R = yrRects(Y, k);
  return `<div class="yr-box" id="yr-box" style="width:${(R.scale * 100).toFixed(2)}%;height:${(R.scale * 100).toFixed(2)}%">${Y.B.order.map(x => { const r = R.at[x.id]; return `<div class="${yrCls(Y, x, r, k, R.scale)}" data-id="${esc(x.id)}" style="${yrPos(r)};--c:${x.col};color:${yrInk(x.col)}"><b>${esc(x.l)}</b><span>${yrAmt(x, k)}</span></div>`; }).join('')}</div>`;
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
  return `<svg class="${cls}" viewBox="0 0 ${W} ${H}" aria-hidden="true">${Y.B.order.map(x => { const r = R.at[x.id]; return r.off ? '' : `<rect x="${(r.x * W + 1).toFixed(1)}" y="${(r.y * H + 1).toFixed(1)}" width="${Math.max(0, r.w * W - 2).toFixed(1)}" height="${Math.max(0, r.h * H - 2).toFixed(1)}" rx="3" fill="${x.col}"/>`; }).join('')}</svg>`;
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
/* ---------- les cartes ---------- */
/* d'où vient la hausse : ce que vous avez versé (R.put), ce que vos placements ont ajouté (R.own). Deux blocs à l'échelle quand les deux montent ; quand
   l'un reprend ce que l'autre a mis, un seul, hachuré sur la part reprise. Bleu : vous ; vert : vos placements, comme les barres dessous */
function yrShare(R) {
  const { put, own } = R, top = Math.max(put, own); if (!(top > 0) || !put || !own) return ''; const both = put > 0 && own > 0, pc = v => (v / (both ? put + own : top) * 100).toFixed(2) + '%';
  const lab = (l, v, c) => `<div><span><i style="background:${c}"></i>${l}</span>${wrHid() ? '' : `<b class="num">${v < 0 ? '−' : ''}${yrA(Math.abs(v))}</b>`}</div>`, me = ['Vous', put, YR_ME], pl = ['Vos placements', own, YR_PL], A = both || put > 0 ? [me, pl] : [pl, me];
  return `<div class="yr-sh wr-in" style="--d:140ms"><div class="yr-sl">${A.map(x => lab(...x)).join('')}</div><div class="yr-sb">${both ? A.map(x => `<i style="width:${pc(x[1])};background:${x[2]}"></i>`).join('') : `<i style="width:100%;background:${A[0][2]}"><u style="width:${pc(Math.min(top, -A[1][1]))}"></u></i>`}</div></div>`;
}
const YR_ME = '#2236D9', YR_PL = '#0F7A36';
function yrRiseCard(Y) {
  const M = yrMore(Y), R = M.R, B = Y.B, hid = wrHid(), { put, own } = R, bo = R.mk - M.uc, F = [], pp = put > 0 && own > 0 ? Math.round(put / (put + own) * 100) : 0;
  const add = (l, s2, v, c) => { if (v) F.push([l, s2, v, hid ? '' : yrE(v), '', v > 0 ? c : '']); };
  add('Vos livrets', R.liv > 0 ? 'versé, moins retiré' : 'retiré, moins versé', R.liv, YR_ME); add('Votre Bourse', R.inv > 0 ? 'investi, moins retiré' : 'retiré, moins investi', R.inv, YR_ME); add('Intérêts', 'versés par vos livrets', R.int);
  add(bo < 0 ? 'Perte de la Bourse' : 'Gain de la Bourse', M.pct != null ? wrPc(M.pct) + ' hors versements' : 'hors versements', bo); add('Unités de compte', 'assurance vie, hors versements', M.uc); add('Collection', 'sa valeur', R.col);
  if (!F.length && !M.due) return []; const min = v => yrA(Math.abs(v));
  const h = put > 0 && own > 0 ? `${pp}\u00a0% viennent de vous, ${100 - pp}\u00a0% de vos placements.` : put > 0 && own < 0 ? (hid ? 'Vous avez versé, vos placements ont reculé.' : `Vous avez ajouté ${min(put)}, vos placements ont perdu ${min(own)}.`)
    : put < 0 && own > 0 ? (hid ? 'Vous avez retiré, vos placements ont grandi.' : `Vous avez retiré ${min(put)}, vos placements ont ajouté ${min(own)}.`) : put > 0 ? 'Tout vient de vos versements.' : own > 0 ? 'Tout vient de vos placements.'
    : put < 0 ? (own < 0 ? 'Vous avez retiré, et vos placements ont reculé.' : hid ? 'Vous avez retiré plus que versé.' : `Vous avez retiré ${min(put)} de plus que versé.`) : own < 0 ? 'Vos placements ont reculé.' : 'Rien n\'a encore bougé.';
  const due = !M.due || hid ? '' : Y.today && Y.t < E.monthDay(Y.y, 11, 31) ? `Et vers le 31 décembre, environ ${yrA(M.due)} d'intérêts.` : `Intérêts de ${Y.y} pas encore comptés dans vos livrets : environ ${yrA(M.due)}.`;
  return [{ th: 'white', id: 'rise', html: `<div class="wr-k wr-in">D'où vient la ${B.delta < 0 ? 'baisse' : 'hausse'}</div><div class="wr-h wr-in" style="--d:60ms">${h}</div>${yrShare(R)}<div>${wrBars(F, 'wr-pod')}</div>
${due || Y.wait || Y.cut ? `<div class="wr-note">${[due, Y.wait || Y.cut ? yrWait() : ''].filter(Boolean).join(' ')}</div>` : ''}` }];
}
function yrCards(Y) {
  const life = ylCards(Y); if (!Y.on && !life.length) return yrEmpty(Y.y);
  const C = [], B = Y.B, hid = wrHid(), y = Y.y, V = ylData(Y), k = ui.wrap && ui.wrap.mk != null ? Math.min(ui.wrap.mk, Y.last) : Y.last, jan = yrJan(Y), day0 = jan ? '1er janvier' : vgD(Y.days[0]);
  const fam = B.groups.map(g => g === 'inv' ? 'Bourse' : yrFam(g)[0].toLowerCase()), scope = (fam.length > 1 ? fam.slice(0, -1).join(', ') + ' et ' + fam[fam.length - 1] : fam[0] || 'patrimoine'), up = B.delta >= 0;
  /* 1. le chiffre de l'année ; sans livret ni Bourse, ce dont elle est faite */
  if (!Y.on) C.push({ th: 'blue', id: 'cover', html: `<div class="wr-k wr-in">Votre année</div><div class="yr-big num wr-in" style="--d:60ms;font-size:118px">${y}</div><div class="wr-h wr-in" style="--d:140ms">Ce que vos mises à jour en racontent.</div>${ylCount(ylCounts(V), 260)}<div class="wr-note wr-in" style="--d:400ms">${wrDot(Y.today ? 'Du 1er janvier au ' + dm(Y.t) : 'Du 1er janvier au 31 décembre')}</div>` });
  else {
    const h1 = hid ? (B.pct != null ? `Votre patrimoine a ${up ? 'progressé' : 'reculé'} de ${num(Math.abs(B.pct), 1)}\u00a0%.` : 'Votre patrimoine, mois par mois.') : `Votre patrimoine est passé de ${yrA(B.start)} à ${yrA(B.end)}.`;
    C.push({ th: 'blue', id: 'cover', html: `<div class="wr-k wr-in">Votre année ${y}</div>
<div class="yr-big num wr-in" style="--d:60ms" ${hid ? `data-cu="${B.pct || 0}" data-f="pct"` : `data-cu="${B.delta / 100}" data-f="eur0"`}>${hid ? (B.pct != null ? wrPc(B.pct) : '—') : yrE(B.delta)}</div>
${!hid && B.pct != null ? `<div class="wr-eur wr-in" style="--d:120ms">${wrPc(B.pct)}</div>` : ''}${yrCurve(Y)}
<div class="wr-h wr-in" style="--d:500ms">${h1}</div>${ylCount(ylCounts(V), 560)}
<div class="wr-note wr-in" style="--d:640ms">${wrDot(scope[0].toUpperCase() + scope.slice(1) + ', du ' + day0 + ' ' + (Y.today ? 'au ' + dm(Y.t) : 'au 31 décembre'))} Hors comptes courants.${Y.wait || Y.cut ? ' ' + yrWait() : ''}</div>` });
    /* 2. l'année rejouée */
    C.push({ th: 'dark', id: 'mo', html: `<div class="wr-k">Rejouer l'année</div>
<div class="yr-hd"><span id="yr-when">${yrWhen(Y, k)}</span><strong id="yr-tot" class="num">${hid ? (B.tot[0] > 0 ? wrPc((B.tot[k] / B.tot[0] - 1) * 100) : '') : yrA(B.tot[k])}</strong></div>
<div class="yr-mo" role="img" aria-label="La mosaïque de votre patrimoine, un bloc par placement : ${B.order.filter(x => x.v[Y.last] > 0).map(x => esc(x.l) + (hid ? '' : ' ' + yrA(x.v[Y.last]))).join(', ')}">${yrMosaic(Y, k)}</div>
<div class="yr-ctl"><button class="yr-play" data-a="yrPlay" aria-label="Rejouer l'année">▶</button><input id="yr-range" class="yr-range" type="range" min="0" max="${Y.last}" step="1" value="${k}" aria-label="Mois affiché"></div>
<div class="yr-leg">${B.groups.map(g => `<span><i style="background:${yrFam(g)[1]}"></i>${yrFam(g)[0]}</span>`).join('')}</div>
<div class="wr-note">Un bloc par placement, sa surface suit son montant ; la mosaïque grandit avec votre patrimoine. Glissez pour revoir un mois.</div>` });
    /* 3. d'où vient la hausse */
    C.push(...yrRiseCard(Y));
    /* 4. ce qui a le plus bougé */
    const G = B.grow.slice(0, 5).sort((a, b) => b.d - a.d), lead = B.grow.find(x => x.d > 0);
    if (G.length) {
      const v0 = x => (Y.items.find(z => z.id === x.id) || { v: [0] }).v[0];
      const bm = B.best && B.best.d > 0 ? B.best : null, wm = B.worst && B.worst.d < 0 ? B.worst : null;
      C.push({ th: 'white', id: 'grow', html: `<div class="wr-k wr-in">Ce qui a le plus bougé</div><div class="wr-h wr-in" style="--d:60ms">${lead ? `${yrWho(Y.items.find(z => z.id === lead.id) || lead)} a le plus grandi${hid ? '' : ' : ' + yrE(lead.d)}.` : 'Une année de recul.'}</div>
<div>${wrBars(G.map(x => [esc(x.l), yrFam(x.g)[0], x.d, hid ? (v0(x) > 0 ? wrPc(x.d / v0(x) * 100) : 'nouveau') : yrE(x.d)]), 'wr-pod')}</div>
<div class="wr-facts wr-in" style="--d:600ms">${bm ? `<div>Meilleur mois : ${YR_M[E.parts(bm.i).m]}${hid ? '' : `<span>${yrE(bm.d)} pour tout le patrimoine</span>`}</div>` : ''}${wm ? `<div>Mois le plus dur : ${YR_M[E.parts(wm.i).m]}${hid ? '' : `<span>${yrE(wm.d)}</span>`}</div>` : ''}</div>` });
    }
  }
  /* 5. la vie de tous les jours (annee-vie.js) */
  C.push(...life);
  /* 6. partager */
  C.push({ th: 'dark', id: 'share', html: `<div class="wr-k wr-in">Mon année</div><div class="yr-big num wr-in" style="--d:60ms">${!Y.on ? y : B.pct != null ? wrPc(B.pct) : hid ? '—' : yrE(B.delta)}</div><div class="wr-h wr-in" style="--d:120ms">${!Y.on ? 'Vue par Solde.' : up ? `En ${y}, mon patrimoine a grandi.` : `En ${y}, mon patrimoine a reculé.`}</div>
${Y.on ? yrMini(Y, 'yr-fin wr-in') : ''}${ylCount(ylBest(V), 180)}
<div class="wr-acts wr-in" style="--d:240ms"><button class="wr-btn" data-a="yrShare">Partager mon année</button><button class="wr-sw" data-a="wrapImgAmt" aria-pressed="${ui.wrap && ui.wrap.amt ? 'true' : 'false'}">Montants dans l'image : ${ui.wrap && ui.wrap.amt ? 'visibles' : 'masqués'}</button></div>
<div class="wr-nav wr-in" style="--d:300ms"><button class="wr-ghost" data-a="yrReplay">${Y.on ? 'Revoir la mosaïque' : 'Revoir depuis le début'}</button></div>
<div class="wr-note">Calculé sur le téléphone : mises à jour, livrets, ordres et clôtures.${Y.on ? ' Patrimoine hors comptes courants. Pas un conseil en investissement.' : ''}</div>` });
  return C;
}
/* une seule carte quand l'année n'a rien à montrer */
const yrEmpty = y => [{ th: 'blue', html: `<div class="wr-k">Votre année ${y}</div><div class="wr-h">Rien à raconter pour l'instant.</div><div class="wr-note">Mettez vos soldes à jour, notez un voyage, ajoutez un livret : l'année se dessinera d'elle-même.</div>` }];
const yrRange = Y => Y.today ? '1er janv. – ' + dm(Y.t) + ' ' + Y.y : 'Année ' + Y.y;

/* ouvrir : les clôtures se complètent en arrière-plan, puis la carte est redessinée */
function yrOpen(y) {
  if (!S || !yrOn()) return;
  const t = T(), yy = y != null && isFinite(y) ? Number(y) : E.yearOf(t);
  ui.wrap = { yr: yy, k: 0, amt: false, mk: null }; YR = null;
  if (yy === E.yearOf(t) && (S.yrSeen || 0) < yy && E.yearFresh(t)) { S.yrSeen = yy; save(); }
  wrapDraw(true);
  if (typeof clSync === 'function' && clSyms().length) clSync(false).then(() => {
    if (!ui.wrap || ui.wrap.yr !== yy) return; const c = YR && yrCards(YR)[ui.wrap.k]; YR = yrData(yy);
    const k = c ? yrCards(YR).findIndex(x => x.id === c.id) : -1; if (k >= 0) ui.wrap.k = k; wrapDraw(false); /* la même carte sous les yeux, même si d'autres s'ajoutent */
  }, () => {});
}
/* douze mois en petit : l'année sans livret ni Bourse */
const yrCal = (y, t, cls) => { const m = E.parts(t).y > y ? 11 : E.parts(t).m; return `<svg class="${cls}" viewBox="0 0 120 100" aria-hidden="true">${MOIS_L.map((_, k) => `<rect x="${k % 4 * 30 + 3}" y="${Math.floor(k / 4) * 33 + 3}" width="24" height="27" rx="5" fill="${k <= m ? '#2236D9' : '#E3E4E8'}" fill-opacity="${k <= m ? (.4 + k * .05).toFixed(2) : 1}"/>`).join('')}</svg>`; };
/* ce que le récap raconte, en une ligne */
const yrSub = y => (S.trips || []).some(x => E.parts(x.start).y === y) ? 'Voyages et projets, paies, quotidien\u00a0: le récap en cartes' : 'Paies, quotidien, patrimoine : le récap en cartes';
/* la carte de Patrimoine et d'Épargne, en décembre et en janvier */
function yrCard() {
  const t = T(); if (!S || !yrOn() || !E.yearFresh(t)) return '';
  let Y; try { Y = yrData(E.yearOf(t)); if (!Y.on && !ylAny(Y.y)) return ''; } catch (e) { return ''; }
  const B = Y.B, hid = wrHid(), v = !Y.on || Y.wait ? 'Le récap est prêt' : `${B.pct != null ? `<span class="${tone(B.delta)}">${wrPc(B.pct)}</span>` : ''}${hid ? '' : (B.pct != null ? ' · ' : '') + yrE(B.delta)}`;
  return `<button class="dt-card wr-card yr-card" data-a="yrOpen" data-v="${Y.y}">${Y.on ? yrMini(Y, 'yr-mini') : yrCal(Y.y, t, 'yr-mini')}<span class="grow"><span class="dt-k">Votre année ${Y.y}</span><strong>${v}</strong><span class="sub">${yrSub(Y.y)}</span></span><span class="mut" aria-hidden="true">›</span></button>`;
}
/* la feuille d'invitation : une fois par an, du 20 décembre à la fin de janvier, sur l'accueil (navCalme) */
function yrCheck() {
  if (!S || !yrOn() || !navCalme()) return;
  const t = T(), p = E.parts(t), y = E.yearOf(t); if (!(p.m === 11 && p.d >= 20 || p.m === 0) || (S.yrSeen || 0) >= y) return;
  try { if (!yrData(y).on && !ylAny(y)) return; } catch (e) { return; }
  S.yrSeen = y; save(); ui.sheet = 'yrPop'; render();
}
function yrPopSheet() {
  const t = T(), y = E.yearOf(t), Y = yrData(y), B = Y.B;
  return head('Votre année ' + y) + `<div class="yr-pop">${Y.on ? yrMini(Y, 'yr-pm') : yrCal(y, t, 'yr-pm')}<div>${Y.on && !Y.wait ? `<div class="num" style="font-size:40px">${B.pct != null ? `<span class="${tone(B.delta)}">${wrPc(B.pct)}</span>` : wrHid() ? '' : yrE(B.delta)}</div>` : ''}<div class="mut" style="font-size:14px">${Y.on ? 'Votre patrimoine rejoué mois par mois, puis vos' : 'Vos'} ${/^Voy/.test(yrSub(y)) ? 'voyages et projets, vos paies' : 'paies'}, votre quotidien et les dates qui ont compté.</div></div></div>
<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px"><button class="btn pri" data-a="yrOpen" data-v="${y}">Voir mon année</button><button class="btn" data-a="close">Plus tard</button></div>
<div class="mut" style="font-size:12.5px;margin-top:10px">Elle reste dans Patrimoine et Épargne jusqu'à la fin de janvier.</div>`;
}

/* ---------- l'image à partager : 1080 × 1350 ; le pourcentage et la mosaïque, le relief des voyages et projets, trois faits ; montants masqués d'office,
   et jamais le nom d'un projet ---------- */
async function yrImage(Y, amt) {
  try { await Promise.all(['400 30px Archivo', '650 30px Archivo', '750 30px Archivo'].map(f => document.fonts.load(f))); } catch (e) {}
  const cv = document.createElement('canvas'), c = cv.getContext('2d'), W = 1080, H = 1350, pad = 84, bw = W - 2 * pad, B = Y.B, V = ylData(Y), L = V.T ? V.T.L.slice().sort((a, b) => b.v - a.v).slice(0, 14).sort((a, b) => a.start - b.start) : [], best = ylBest(V), show = amt && !wrHid();
  const font = (wt, px, cond) => { c.font = `${wt} ${px}px Archivo, sans-serif`; try { c.fontStretch = cond ? 'condensed' : 'normal'; } catch (e) {} }, cut = (s, w) => { while (s.length > 2 && c.measureText(s).width > w) s = s.slice(0, -2) + '…'; return s; }, dim = (a, f) => { c.globalAlpha = a; f(); c.globalAlpha = 1; };
  cv.width = W; cv.height = H; c.fillStyle = '#101114'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff';
  font(650, 30); dim(.75, () => c.fillText('MON ANNÉE' + (Y.on ? ' ' + Y.y : ''), pad, 130));
  font(400, 38); const to = Y.today ? 'au ' + dm(Y.t) : 'au 31 décembre'; c.fillText(Y.on ? `Patrimoine, du ${yrJan(Y) ? '1er janvier' : vgD(Y.days[0])} ${to}` : 'Du 1er janvier ' + to, pad, 182);
  font(750, 210, true); c.fillText(!Y.on ? String(Y.y) : B.pct != null ? wrPc(B.pct) : '', pad - 6, 380);
  let top = 430; if (Y.on && show) { font(650, 50); c.fillText(yrE(B.delta) + '  ·  ' + yrA(B.end), pad, 468); top = 508; }
  const foot = H - 58, facts = best.length ? foot - 150 : foot - 40, sky = L.length ? (Y.on ? 170 : 420) : 0, low = sky ? facts - 74 : facts - 20; /* de bas en haut : la signature, les faits, le relief */
  /* la mosaïque de la fin de l'année */
  if (Y.on) {
    const bh = Math.min((sky ? low - sky - (show ? 122 : 88) : low) - top - 62, bw / YR_AR), R = yrRects(Y, Y.last), gap = 7;
    B.order.forEach(x => {
      const r = R.at[x.id]; if (r.off) return; const X = pad + r.x * bw + gap / 2, Yy = top + r.y * bh + gap / 2, w = r.w * bw - gap, h = r.h * bh - gap; if (w <= 0 || h <= 0) return;
      c.fillStyle = x.col; c.beginPath(); if (c.roundRect) c.roundRect(X, Yy, w, h, 14); else c.rect(X, Yy, w, h); c.fill();
      if (w > 150 && h > 70) { c.fillStyle = yrInk(x.col); font(650, 32); c.fillText(cut(x.l, w - 36), X + 18, Yy + 46); if (show && h > 120) { font(400, 30); dim(.85, () => c.fillText(yrA(x.v[Y.last]), X + 18, Yy + 88)); } }
    });
    font(400, 28); let lx = pad; B.groups.forEach(g => { const [l, col] = yrFam(g); c.fillStyle = col; c.fillRect(lx, top + bh + 24, 24, 24); c.fillStyle = '#fff'; dim(.8, () => c.fillText(l, lx + 36, top + bh + 46)); lx += 36 + c.measureText(l).width + 42; });
  }
  /* les voyages et projets, un émoji chacun */
  if (sky) {
    const y0 = low - sky, G = ylRelief(L, bw / 3, sky / 3), fit = show && L.length < 8; c.save(); c.translate(pad, y0); c.scale(3, 3);
    G.forEach(g => { c.fillStyle = '#fff'; c.fill(new Path2D(g.d)); if (g.o) { c.fillStyle = '#FF9C8F'; c.fill(new Path2D(g.o)); } if (g.fut) { c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(...g.fut); } }); c.restore();
    c.textAlign = 'center'; G.forEach(g => { const x = pad + (g.a + g.w / 2) * 3, y = y0 + g.y * 3; c.fillStyle = '#fff'; font(400, L.length > 9 ? 34 : 42); c.fillText((g.x.tr && g.x.tr.ico) || TRIP_ICO, x, y - (fit ? 48 : 14)); if (fit) { font(650, 27); c.fillText(blE(g.x.v), x, y - 12); } }); c.textAlign = 'left';
    c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(pad, low, bw, 3); c.fillStyle = '#fff'; font(650, 32); c.fillText(`${V.T.L.length} ${ylKind(V.T.L)}`, pad, low + 48);
  }
  best.forEach(([n, l], j) => { const w = bw / best.length, x = pad + j * w; c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(x, facts, w - 28, 2); c.fillStyle = '#fff'; font(750, 62, true); c.fillText(String(n), x, facts + 66); font(400, 24); dim(.8, () => c.fillText(cut(l, w - 28), x, facts + 102)); });
  font(400, 26); dim(.6, () => c.fillText('Solde · calculé sur le téléphone', pad, foot));
  return cv.toDataURL('image/png');
}

/* actions de cet écran (data-a) */
Object.assign(A, {
  yrOpen: v => { ui.sheet = null; render(); yrOpen(v === '' || v == null ? null : Number(v)); return true; },
  yrPlay: () => { if (!YR) return true; yrPlay(ui.wrap.mk != null && ui.wrap.mk < YR.last ? ui.wrap.mk : 0); return true; },
  yrReplay: () => { if (!ui.wrap || !YR) return true; ui.wrap.k = YR.on ? 1 : 0; ui.wrap.mk = 0; wrapDraw(true); return true; },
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
