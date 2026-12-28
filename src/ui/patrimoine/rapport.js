/* Patrimoine · bilan PDF : les données (rpData) et la mise en page (rpBuild) du document à envoyer.
   Dépend de : patrimoine (patriData, patriSeries), livrets (accInfo), Bourse (lineEur, acctCash, netDep, flowsOf, feesYear, ui.pfs),
   collections, Pdf.pdfDoc (calc/pdf.js) et ses polices (window.PDFF), E.pfRisk, E.envClock, E.savFlows, E.seriesStats, E.monthSteps.
   Deux modèles : « Présentation » (rpBuild, ici) et « Comptable » (rpCompta, rapport-compta.js), mêmes données.
   Règles d'écriture : un document sobre et éditorial, comme l'app. Noir pour le texte, gris pour le secondaire, une couleur par bloc
   (comptes bleu, épargne vert, Bourse ambre, collection rose), vert et rouge seulement pour un signe. Aucune phrase d'explication :
   l'information va dans un tableau, un chiffre clé ou une ligne de repère (date, source). Tout ce qui est estimé le dit dans son
   libellé. Rien ici n'écrit dans S. */
const RP_SEC = [['cpt', 'Comptes courants'], ['liv', 'Épargne'], ['inv', 'Bourse'], ['lines', 'Détail des lignes'], ['risk', 'Performance et risque'], ['flows', 'Mouvements'], ['col', 'Collection'], ['bd', 'Biens et dettes'], ['notes', 'Méthode']];
const RP_PRESETS = { essentiel: { cpt: false, liv: true, inv: true, lines: false, risk: false, flows: false, col: true, bd: true, notes: false }, complet: { cpt: true, liv: true, inv: true, lines: true, risk: true, flows: true, col: true, bd: true, notes: true } };
const RP_RANGES = [['6mo', '6 mois'], ['1y', '1 an'], ['5y', 'Tout']];
/* réglages du bilan, gardés dans S.settings.rpt : préréglage, sections, période des courbes, arrondi, noir et blanc, sous-titre */
function rpOpts() {
  const o = Object.assign({ style: 'pres', preset: 'essentiel', range: '1y', round: false, mono: false, sub: '' }, S.settings.rpt || {});
  o.sec = Object.assign({}, RP_PRESETS[o.preset] || RP_PRESETS.complet, o.preset === 'perso' ? (S.settings.rpt || {}).sec || {} : {});
  return o;
}
const dLong = i => { const p = E.parts(i); return (p.d === 1 ? '1er' : p.d) + ' ' + MOIS_L[p.m] + ' ' + p.y; };
const dShort = i => { const p = E.parts(i); return (p.d === 1 ? '1er' : p.d) + ' ' + MOIS_C[p.m] + ' ' + p.y; };
/* les courbes qu'il faut à la Bourse pour le bilan : la période choisie, 1 an (risque), 1 mois (derniers jours) */
const rpRanges = o => [...new Set([o.range, ptPf(o.range), '1y', '1mo'])];
function rpLoad(o) { if (!S.invest.holdings.length) return; rpRanges(o).forEach(r => loadPf(r)); }
/* le document du modèle choisi : « Présentation » (rpBuild) ou « Comptable » (rpCompta, rapport-compta.js) */
const rpDoc = o => o.style === 'compta' ? rpCompta(o) : rpBuild(o);
const rpBusy = o => !qtCut() && S.invest.holdings.length && rpRanges(o).some(r => !(ui.pfs || {})[r] || ui.pfs[r].busy);

/* ---------- données ---------- */
function rpData(o) {
  /* le total est celui de l'écran Patrimoine (comptes courants et collection selon ses réglages) ; les sections ne choisissent que les pages */
  const t = T(), D = patriData();
  const Z = patriSeries(D, o.range, o.range === '5y'), n = Z.days.length, livS = Z.days.map((_, k) => Z.liv.reduce((s, l) => s + l[k], 0));
  const blocks = [['cpt', 'Comptes courants', Z.cpt, D.cpt], ['liv', 'Épargne réglementée', livS, D.liv.reduce((s, x) => s + x.v, 0)], ['inv', 'Bourse', Z.pea, D.pea.v], ['col', 'Collection', Z.col, D.col]]
    .filter(b => b[3] > 0 || b[2].some(v => v > 0)).map(([k, l, V, v]) => ({ k, l, V, v }));
  /* base des variations : le premier jour où chaque bloc a déjà une valeur ; avant, un bloc qui apparaît passerait pour un gain */
  const kb = Z.part && D.pea.v > 0 ? null : E.baseDay(blocks);
  blocks.forEach(b => { b.ch = kb == null ? null : b.v - b.V[kb]; });
  const total = blocks.reduce((s, b) => s + b.v, 0), TV = Z.days.map((_, k) => blocks.reduce((s, b) => s + b.V[k], 0)), kz = Math.max(0, Math.min(n - 2, TV.findIndex(v => v > 0)));
  const k30 = Z.days.findIndex(d => d >= t - 30), at30 = k30 >= 0 && kb != null && kb <= k30 ? TV[k30] : null;
  /* livrets : intérêts de l'année, plafond, mouvements */
  const y0 = E.monthDay(E.parts(t).y, 0, 1), liv = D.liv.map(x => Object.assign({}, x, { f30: E.savFlows(x.list, t - 29, t), fY: E.savFlows(x.list, y0, t), f12: E.savFlows(x.list, t - 364, t), clock: x.a.type === 'av' && x.a.av && x.a.av.open ? E.envClock('Assurance vie', x.a.av.open, t, E.parts, E.monthDay) : null }));
  /* Bourse : comptes, lignes, performance */
  const H = qtCut() ? [] : S.invest.holdings.filter(h => !h.avId), live = H.filter(h => E.position(h, t).qty > 0);
  const lines = live.map(h => { const q = S.invest.cache[h.sym] || {}, L = lineEur(h, q), P = E.position(h, t); return { h, q, L, qty: P.qty, ve: L ? Math.round(L.ve * 100) : 0, ge: L && L.ge != null ? Math.round(L.ge * 100) : null, gp: L ? L.gp : null, acc: (S.invest.accounts || []).find(a => a.id === h.acc) }; }).sort((a, b) => b.ve - a.ve);
  const accts = (qtCut() ? [] : S.invest.accounts || []).filter(a => a.env !== 'Assurance vie').map(a => {
    const L = lines.filter(l => l.h.acc === a.id), cash = Math.round(acctCash(a) * 100), v = L.reduce((s, l) => s + l.ve, 0) + cash, known = L.every(l => l.L && l.L.ce != null), c = L.reduce((s, l) => s + (l.L && l.L.ce != null ? Math.round(l.L.ce * 100) : 0), 0) + cash;
    let dep = null; try { dep = Math.round(netDep(a.id) * 100); } catch (e) {}
    return { a, v, cash, g: known && L.length ? v - c : null, dep, n: L.length, clock: E.envClock(a.env, a.open, t, E.parts, E.monthDay), capDep: a.env === 'PEA' ? depOf(a) : null };
  }).filter(x => x.v > 0 || x.n);
  const pf = r => (((ui.pfs || {})[r] || {}).pts || []).map(p => ({ t: E.toDay(p[0]), v: Math.round(p[1] * 100), b: Math.round(p[2] * 100) }));
  /* TRI : seulement après un an d'historique ; plus tôt, un rendement annualisé grossit des variations de quelques mois */
  let tri = null; try { const F = flowsOf(H).F; tri = live.length && F.length && t - F[0].t >= 365 ? xirr(F) : null; } catch (e) {}
  let fees = null; try { fees = live.length ? feesYear() : null; } catch (e) {}
  const invSide = (from, to, sd) => H.reduce((s, h) => s + (h.orders || []).filter(x => x.i >= from && x.i <= to && (sd ? x.side === sd : true)).reduce((a, x) => a + (x.side === 'buy' ? 1 : -1) * (x.qty * x.price + (x.side === 'buy' ? 1 : -1) * (x.fees || 0)) * ordK(h, x), 0), 0);
  const invFlow = (from, to) => invSide(from, to), invBS = (from, to) => ({ buy: Math.round(invSide(from, to, 'buy') * 100), sell: -Math.round(invSide(from, to, 'sell') * 100) });
  const inv = { v: D.pea.v, g: D.pea.g, accts, lines, tri, fees, cur: pf(o.range), m1: pf('1mo'), risk: E.pfRisk(((ui.pfs || {})['1y'] || {}).pts, E.toDay), f30: Math.round(invFlow(t - 29, t) * 100), fY: Math.round(invFlow(y0, t) * 100), f12: Math.round(invFlow(t - 364, t) * 100), bs: { m: invBS(t - 29, t), y: invBS(y0, t), a: invBS(t - 364, t) }, quoteT: Math.min(...live.map(h => (S.invest.cache[h.sym] || {}).t || Infinity)) };
  /* comptes courants : soldes saisis et leur variabilité sur 90 jours */
  const cd = []; for (let d = t - 90; d <= t; d++) cd.push(d);
  const cV = cd.map(d => d >= S.anchor ? E.total(S) : E.stepAt(S.history, d)), first = (S.history[0] || {}).i, cSt = E.seriesStats(cV.filter((_, k) => first != null && cd[k] >= first));
  const sent = E.sentOut(S, t), cpt = { v: E.total(S) - sent, banks: (S.banks || []).map(b => ({ b, v: b.balance || 0 })).concat(sent ? [{ b: { name: 'Virements partis depuis la saisie' }, v: -sent }] : []), days: cd, V: cV, st: cSt, first };
  const C = S.collect, col = D.col ? { v: D.col, G: colGain(C), src: C.src || 'valeur saisie', t: C.t, hist: (C.hist || []).filter(h => h.i >= Z.days[0] && h.v > 0) } : null;
  const plans = typeof E.progPlans === 'function' ? E.progPlans(S, t) : [];
  const bd = bdHas() ? bdNow() : null;   /* les biens et les dettes : à côté du total financier, jamais dans ses variations */
  return { t, D, Z, bd, blocks, total, TV, kb, kz, at30, liv, inv, cpt, col, plans, mSteps: E.monthSteps(Z.days, TV, E.mkey), it: liv.reduce((s, x) => s + x.it.total, 0), itAcq: liv.reduce((s, x) => s + (x.it.acquired || 0), 0) };
}

/* ---------- mise en page ---------- */
function rpBuild(o, R) {
  R = R || rpData(o);
  const doc = Pdf.pdfDoc(window.PDFF), W = doc.W, H = doc.H, X0 = 50, X1 = W - 50, CW = X1 - X0, TOP = 78, BOT = H - 58;
  const INK = '#101114', G1 = '#575A63', G2 = '#8A8D96', RULE = '#E3E4E8', RULE2 = '#D9DBE1', SURF = '#F4F5F7', UP = o.mono ? INK : '#0F7A36', DOWN = o.mono ? INK : '#C8261B', ACC = o.mono ? INK : '#2236D9';
  const COL = o.mono ? { cpt: '#101114', liv: '#575A63', inv: '#8A8D96', col: '#C4C6CC' } : { cpt: '#2236D9', liv: '#0F7A36', inv: '#D69C00', col: '#C2428A' };
  const SHADES = o.mono ? ['#575A63', '#8A8D96', '#B4B6BD', '#D2D4D9', '#3A3C42'] : ['#0F7A36', '#4E9E64', '#8CC79B', '#1F5E35', '#B9DDC2'];
  const LSH = o.mono ? ['#101114', '#575A63', '#8A8D96', '#B4B6BD', '#D2D4D9'] : ['#D69C00', '#2236D9', '#0E8A9A', '#7B4FD6', '#C2428A', '#575A63'];
  const M = c => o.round ? fmt(Math.round(c / 100) * 100).replace(',00', '') : fmt(c), SG = c => (c > 0 ? '+' : '') + M(c), PC = (v, d) => v == null || !isFinite(v) ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v), d == null ? 1 : d) + ' %';
  const tc = v => v > 0 ? UP : v < 0 ? DOWN : G1, rgLab = { '6mo': 'sur 6 mois', '1y': 'sur 1 an', '5y': 'depuis le ' + dShort(R.Z.days[0]) }[o.range];
  /* variations du total : sur la période, ou depuis que tous les blocs sont suivis (rpData, kb) ; aucune si trop récent */
  const vLab = R.kb == null ? null : R.kb === 0 ? rgLab : 'depuis le ' + dShort(R.Z.days[R.kb]);
  let pg = null, y = 0, secN = 0;
  const newPage = () => { pg = doc.page(); y = TOP; if (doc.pages.length > 1) { pg.text(X0, 46, 'BILAN DE PATRIMOINE', { f: 'sb', s: 6.8, c: G2, ls: .7 }); pg.text(X1, 46, 'Situation au ' + dLong(R.t), { s: 7, c: G2, a: 'r' }); pg.line(X0, 54, X1, 54, { c: RULE, lw: .6 }); } };
  const need = h => { if (!pg || y + h > BOT) newPage(); };
  const cap = (x, yy, s, st) => pg.text(x, yy, String(s).toUpperCase(), Object.assign({ f: 'sb', s: 6.8, c: G2, ls: .7 }, st || {}));
  const para = (s, st) => { st = st || {}; const size = st.s || 8.5, lh = size * 1.45, L = doc.wrap(s, st.f || 'r', size, st.w || CW); need(L.length * lh); L.forEach(l => { pg.text(st.x || X0, y + size, l, { f: st.f || 'r', s: size, c: st.c || G1 }); y += lh; }); return L.length * lh; };
  const label = (s, gap) => { need(34); y += gap == null ? 14 : gap; cap(X0, y, s); y += 10; };
  /* une section ouvre une page, sauf si la place restante suffit à sa hauteur estimée (est) */
  function section(title, sub, est) {
    if (!pg || BOT - y < (est || 1e4) + 40) newPage(); else y += 36; secN++;
    pg.text(X0, y + 8, String(secN).padStart(2, '0'), { f: 'sb', s: 8, c: ACC, ls: .5 }); pg.mark(title, y);
    pg.text(X0, y + 34, title, { f: 'num', s: 26, c: INK }); y += 44;
    if (sub) { pg.text(X0, y + 6, doc.fit(sub, 'r', 8.5, CW), { s: 8.5, c: G1 }); y += 12; }
    y += 6; pg.line(X0, y, X1, y, { c: INK, lw: .8 }); y += 6;
  }
  /* rangée de chiffres clés : libellé en capitales, valeur en grand, précision dessous ; filets verticaux entre les cases */
  function kpis(K) {
    const n = K.length, w = CW / n, h = 56; need(h + 8); y += 8;
    K.forEach((k, i) => { const x = X0 + i * w + (i ? 12 : 0); if (i) pg.line(X0 + i * w, y + 2, X0 + i * w, y + h - 4, { c: RULE, lw: .6 }); cap(x, y + 9, k.l);
      pg.text(x, y + 33, doc.fit(k.v, 'num', 19, w - 16), { f: 'num', s: 19, c: k.c || INK }); if (k.s) pg.text(x, y + 47, doc.fit(k.s, 'r', 7.5, w - 16), { s: 7.5, c: k.sc || G1 }); });
    y += h;
  }
  /* tableau : colonnes { l, w (poids), a: 'l'|'r' }, cellules texte ou { t, c, f, dot, bar } ; en-tête répété après un saut de page */
  function table(cols, rows, opt) {
    opt = opt || {}; const tw = cols.reduce((s, c) => s + c.w, 0), ws = cols.map(c => c.w / tw * CW), xs = ws.map((_, i) => X0 + ws.slice(0, i).reduce((s, v) => s + v, 0)), rh = opt.rh || 19;
    const hdr = () => { cols.forEach((c, i) => cap(c.a === 'r' ? xs[i] + ws[i] : xs[i] + (i ? 6 : 0), y + 9, c.l, { a: c.a === 'r' ? 'r' : 'l', s: 6.3 })); y += 14; pg.line(X0, y, X1, y, { c: RULE2, lw: .6 }); };
    need(14 + rh * Math.min(rows.length, 2) + 4); y += 4; hdr();
    const cell = (v, i, f, yy) => { const c = cols[i], o2 = v != null && typeof v === 'object' ? v : { t: v }, x = c.a === 'r' ? xs[i] + ws[i] : xs[i] + (i ? 6 : 0); let left = x;
      if (o2.dot) { pg.rect(x, yy - 6.4, 7, 7, { fill: o2.dot, r: 1.6 }); left += 12; }
      if (o2.bar != null) { const bw = Math.min(46, ws[i] * .42), bx = xs[i] + ws[i] - bw; pg.rect(bx, yy - 5, bw, 3.2, { fill: RULE, r: 1.6 }); pg.rect(bx, yy - 5, Math.max(1.6, bw * Math.min(1, o2.bar)), 3.2, { fill: o2.barC || ACC, r: 1.6 }); }
      const room = (o2.bar != null ? ws[i] - Math.min(46, ws[i] * .42) - 8 : ws[i] - 8) - (left - x);
      const txt = doc.fit(o2.t == null ? '' : String(o2.t), o2.f || f, 8.3, room); pg.text(o2.bar != null && c.a === 'r' ? xs[i] + ws[i] - Math.min(46, ws[i] * .42) - 6 : left, yy, txt, { f: o2.f || f, s: 8.3, c: o2.c || INK, a: c.a === 'r' ? 'r' : 'l' });
      if (o2.sub) pg.text(c.a === 'r' ? x : left, yy + 9, doc.fit(o2.sub, 'r', 6.8, room), { s: 6.8, c: o2.subC || G2, a: c.a === 'r' ? 'r' : 'l' }); };
    rows.forEach(r => { const h2 = r.some(v => v && typeof v === 'object' && v.sub) ? rh + 8 : rh; if (y + h2 > BOT) { newPage(); hdr(); } r.forEach((v, i) => cell(v, i, 'r', y + 12.5)); y += h2; pg.line(X0, y, X1, y, { c: RULE, lw: .45 }); });
    if (opt.total) { need(rh + 2); pg.line(X0, y, X1, y, { c: INK, lw: .7 }); opt.total.forEach((v, i) => cell(v, i, 'sb', y + 13)); y += rh + 2; }
  }
  /* barre empilée d'une répartition */
  function stackBar(parts, h) {
    const tot = parts.reduce((s, p) => s + Math.max(0, p.v), 0); if (!tot) return; need(h + 6); let x = X0;
    parts.forEach((p, i) => { const w = Math.max(0, p.v) / tot * CW; if (w < .2) return; pg.rect(x, y, Math.max(.6, w - (i < parts.length - 1 ? 1.5 : 0)), h, { fill: p.c, r: Math.min(2, w / 2) }); x += w; });
    y += h + 6;
  }
  /* graduations « rondes » d'un axe */
  const niceStep = span => { const raw = span / 4, p = Math.pow(10, Math.floor(Math.log10(raw || 1))), m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };
  const axisM = c => { const e = Math.round(c / 100); return Math.abs(e) >= 10000 ? num(e / 1000, Math.abs(e) % 1000 ? 1 : 0).replace(',0', '') + ' k€' : e.toLocaleString('fr-FR').replace(/ | /g, ' ') + ' €'; };
  /* courbe : days, séries { v (centimes), c, area, dash, lw } ; stack : empilées depuis 0 ; base : plancher de l'axe */
  function chart(x, yy, w, h, days, series, opt) {
    opt = opt || {}; const n = days.length; if (n < 2) { pg.rect(x, yy, w, h, { fill: SURF, r: 4 }); pg.text(x + w / 2, yy + h / 2 + 3, opt.empty || 'Courbe indisponible', { s: 8, c: G2, a: 'c' }); return; }
    let lay = series; if (opt.stack) { let acc = days.map(() => 0); lay = series.map(s => { const lo = acc, hi = acc.map((a, k) => a + s.v[k]); acc = hi; return Object.assign({}, s, { lo, hi }); }); }
    const all = lay.flatMap(s => s.hi || s.v).filter(v => v != null); let lo = opt.stack || opt.zero ? 0 : Math.min(...all), hi = Math.max(...all); if (hi === lo) { hi += 100; lo = Math.max(0, lo - 100); }
    const st = niceStep(hi - lo); let a0 = Math.floor(lo / st) * st, a1 = Math.ceil(hi / st) * st; if (opt.stack || opt.zero) a0 = Math.min(0, a0);
    const lw0 = Math.max(...[a0, a1].map(v => doc.width(axisM(v), 'r', 6.5))) + 6, px = x + lw0, pw = w - lw0, X = k => px + k / (n - 1) * pw, Y = v => yy + h - (v - a0) / (a1 - a0) * h;
    for (let v = a0; v <= a1 + st / 2; v += st) { pg.line(px, Y(v), px + pw, Y(v), { c: v === 0 ? RULE2 : '#EEEFF2', lw: v === 0 ? .7 : .5 }); pg.text(px - 6, Y(v) + 2.3, axisM(v), { s: 6.5, c: G2, a: 'r' }); }
    lay.forEach(s => {
      const top = s.hi || s.v, pts = top.map((v, k) => [X(k), Y(v)]);
      if (s.area || opt.stack) { const bot = s.lo ? s.lo.map((v, k) => [X(k), Y(v)]).reverse() : [[X(n - 1), Y(Math.max(a0, 0))], [X(0), Y(Math.max(a0, 0))]]; pg.path([['M', ...pts[0]], ...pts.slice(1).map(p => ['L', ...p]), ...bot.map(p => ['L', ...p]), ['Z']], { fill: s.c, op: s.op || (opt.stack ? .22 : .1) }); }
      pg.path([['M', ...pts[0]], ...pts.slice(1).map(p => ['L', ...p])], { stroke: s.c, lw: s.lw || 1.1, dash: s.dash, join: 'round', cap: 'round' });
    });
    if (opt.total) { const pts = opt.total.map((v, k) => [X(k), Y(v)]); pg.path([['M', ...pts[0]], ...pts.slice(1).map(p => ['L', ...p])], { stroke: INK, lw: 1.3, join: 'round', cap: 'round' }); }
    /* dates : début, milieu, fin */
    const ticks = n > 2 ? [0, Math.round((n - 1) / 3), Math.round((n - 1) * 2 / 3), n - 1] : [0, n - 1], span = days[n - 1] - days[0];
    ticks.forEach((k, j) => { const lab = span > 120 ? MOIS_C[E.parts(days[k]).m] + ' ' + E.parts(days[k]).y : dm(days[k]); pg.text(X(k), yy + h + 10, lab, { s: 6.5, c: G2, a: j === 0 ? 'l' : j === ticks.length - 1 ? 'r' : 'c' }); });
  }
  const legend = (items, yy) => { let x = X0; items.forEach(([l, c, dash]) => { if (dash) pg.line(x, yy - 2.6, x + 10, yy - 2.6, { c, lw: 1.1, dash: [2, 1.5] }); else pg.rect(x, yy - 6, 7, 7, { fill: c, r: 1.6 }); pg.text(x + 12, yy, l, { s: 7.5, c: G1 }); x += 12 + doc.width(l, 'r', 7.5) + 14; }); };

  /* ===== page 1 : la synthèse ===== */
  newPage();
  cap(X0, 64, 'Solde · bilan de patrimoine', { c: ACC });
  pg.text(X0, 100, doc.fit(o.title || 'Bilan de patrimoine', 'num', 34, CW), { f: 'num', s: 34 });
  pg.text(X0, 118, 'Situation au ' + dLong(R.t) + (qtCut() ? ' · Bourse non comptée' : '') + (o.sub ? ' · ' + o.sub : ''), { s: 10.5, c: G1 }); pg.mark('Synthèse', 64);
  y = 132; pg.line(X0, y, X1, y, { c: INK, lw: .8 });
  /* le total et ses variations */
  y += 22; cap(X0, y, R.bd ? 'Patrimoine financier' : 'Patrimoine total'); pg.text(X0, y + 44, M(R.total), { f: 'num', s: 48 });
  const vx = X0 + CW * .58, base = vLab ? R.TV[R.kb] : 0, vr = (R.at30 != null ? [['Sur 30 jours', R.total - R.at30]] : []).concat(vLab ? [[vLab[0].toUpperCase() + vLab.slice(1), R.total - base]] : []);
  if (vLab && base > 0) vr.push(['En pourcentage', null, PC((R.total / base - 1) * 100), tc(R.total - base)]);
  vr.forEach(([l, v, txt, col], i) => { const yy = y + 14 + i * 20; pg.text(vx, yy, l, { s: 8.5, c: G1 }); pg.text(X1, yy, txt || SG(v), { f: 'sb', s: 9.5, c: col || tc(v), a: 'r' }); if (i < vr.length - 1) pg.line(vx, yy + 6, X1, yy + 6, { c: RULE, lw: .45 }); });
  y += 66;
  if (R.bd) { const N = [['Biens', M(R.bd.have)], ['Dettes', M(-R.bd.owe)], ['Patrimoine net', M(R.total + R.bd.net)]], w = CW / 3; pg.rect(X0, y, CW, 40, { fill: SURF, r: 5 }); N.forEach(([l, v], i) => { cap(X0 + i * w + 12, y + 14, l); pg.text(X0 + i * w + 12, y + 31, v, { f: 'num', s: 15, c: i === 1 && R.bd.owe ? DOWN : INK }); }); y += 48; }
  /* répartition */
  label('Répartition', 10); stackBar(R.blocks.map(b => ({ v: b.v, c: COL[b.k] })), 9);
  const vc = v => v == null ? { t: '–', c: G2 } : { t: SG(v), c: tc(v) };
  /* sans base commune (un bloc sans historique), pas de colonne de variation plutôt qu'une colonne de tirets */
  const vCol = vLab ? [{ l: R.kb === 0 ? rgLab.replace(/^sur/, 'Sur') : 'Depuis le ' + dm(R.Z.days[R.kb]), w: 2.6, a: 'r' }] : [];
  table([{ l: 'Bloc', w: 4 }, { l: 'Montant', w: 2.2, a: 'r' }, { l: 'Part', w: 1.2, a: 'r' }].concat(vCol),
    R.blocks.map(b => [{ t: b.l, dot: COL[b.k] }, M(b.v), R.total ? num(b.v / R.total * 100, 1) + ' %' : '–'].concat(vLab ? [vc(b.ch)] : [])), { total: ['Total', M(R.total), '100 %'].concat(vLab ? [vc(R.total - base)] : []), rh: 18 });
  /* évolution */
  const kz = R.kz, cut = V => V.slice(kz);
  label('Évolution ' + (kz ? 'depuis le ' + dShort(R.Z.days[kz]) : rgLab), 16); need(176);
  chart(X0, y + 4, CW, 124, cut(R.Z.days), R.blocks.map(b => ({ v: cut(b.V), c: COL[b.k] })), { stack: true, total: cut(R.TV), empty: 'Pas encore assez d\'historique' }); y += 142;
  legend(R.blocks.map(b => [b.l, COL[b.k]]).concat([['Total', INK, true]]), y + 12); y += 18;
  /* chiffres clés */
  const livT = R.liv.reduce((s, x) => s + x.v, 0), invT = R.inv.v + (R.D.colCat === 'invest' ? R.D.col : 0), lat = (R.inv.g || 0) + (R.col && R.col.G ? R.col.G.g : 0);
  /* seulement les chiffres qui existent : sans Bourse ni livret, une case à 0 € ne dit rien */
  const KP = [{ l: 'Disponible', v: M(R.D.cpt + livT), s: R.D.p.noCpt ? 'livrets' : R.liv.length ? 'comptes et livrets' : 'comptes courants' }];
  if (invT > 0) KP.push({ l: 'Investi', v: M(invT), s: 'varie avec les marchés' });
  if ((R.inv.v > 0 && R.inv.g != null) || (R.col && R.col.G)) KP.push({ l: 'Plus-values latentes', v: SG(lat), c: tc(lat), s: 'gagnées à la vente seulement' });
  if (R.liv.length) KP.push({ l: 'Intérêts ' + E.parts(R.t).y, v: M(R.it), s: 'estimés, versés le 31 décembre' });
  if (KP.length > 1) kpis(KP);
  /* échéances et repères : un tableau, pas de phrases */
  const RQ = [];
  R.inv.accts.filter(x => x.clock && !x.clock.done).forEach(x => RQ.push({ i: x.clock.at, r: [{ t: envName(x.a.env), sub: x.a.bank || '' }, 'Fiscalité : ' + x.clock.years + ' ans', dShort(x.clock.at), '–'] }));
  R.liv.filter(x => x.clock && !x.clock.done).forEach(x => RQ.push({ i: x.clock.at, r: [{ t: x.label, sub: x.a.bank || '' }, 'Fiscalité : 8 ans', dShort(x.clock.at), '–'] }));
  if (R.it > 0) { const d31 = E.monthDay(E.parts(R.t).y, 11, 31); RQ.push({ i: d31, r: ['Intérêts des livrets', 'Versement, estimé', dShort(d31), { t: M(R.it), sub: 'dont ' + M(R.itAcq) + ' acquis' }] }); }
  R.plans.forEach(p => RQ.push({ i: p.next != null ? p.next : 1e9, r: [{ t: p.label, sub: p.kind === 'inv' ? 'Bourse' : 'Épargne' }, 'Versement programmé, ' + (p.every > 1 ? 'tous les ' + p.every + ' mois' : 'mensuel'), p.next != null ? dShort(p.next) : '–', M(p.a)] }));
  RQ.sort((a, b) => a.i - b.i);
  R.liv.filter(x => x.ty.cap && x.v >= x.ty.cap).forEach(x => RQ.push({ r: [{ t: x.label, sub: x.a.bank || '' }, 'Plafond atteint', '–', M(x.ty.cap)] }));
  if (RQ.length) { label('Échéances et repères', 16); table([{ l: 'Objet', w: 4.4 }, { l: 'Nature', w: 3 }, { l: 'Date', w: 1.8, a: 'r' }, { l: 'Montant', w: 2.2, a: 'r' }], RQ.map(q => q.r)); }

  /* ===== comptes courants ===== */
  if (o.sec.cpt && R.cpt.banks.length) {
    section('Comptes courants', 'Soldes au ' + dShort(S.anchor) + (R.D.p.noCpt ? ' · hors total, comme sur l\'écran Patrimoine' : ''), 280 + 19 * R.cpt.banks.length);
    const st = R.cpt.st; kpis([{ l: 'Solde total', v: M(R.cpt.v) }, { l: 'Moyenne', v: st ? M(Math.round(st.mean)) : '–', s: R.cpt.first != null && R.cpt.first > R.t - 90 ? 'depuis le ' + dShort(R.cpt.first) : 'sur 90 jours' }, { l: 'Écart type', v: st && st.n > 10 ? M(Math.round(st.sd)) : '–' }, { l: 'Plus bas', v: st ? M(st.min) : '–' }, { l: 'Plus haut', v: st ? M(st.max) : '–' }]);
    table([{ l: 'Compte', w: 5 }, { l: 'Nature', w: 3 }, { l: 'Solde', w: 2.4, a: 'r' }, { l: 'Part', w: 1.4, a: 'r' }],
      R.cpt.banks.map(x => [{ t: x.b.name, dot: COL.cpt }, x.b.kind === 'wallet' ? 'Carte prépayée' + (x.b.out ? ', hors budget' : '') : 'Compte courant', M(x.v), x.b.out || !R.cpt.v ? '–' : num(x.v / R.cpt.v * 100, 1) + ' %']), { total: ['Total', '', M(R.cpt.v), '100 %'] });
    label(R.cpt.first != null && R.cpt.first > R.t - 90 ? 'Solde des comptes depuis le ' + dShort(R.cpt.first) : 'Solde des comptes sur 90 jours', 16); need(140);
    const k0 = R.cpt.first != null ? Math.max(0, R.cpt.days.findIndex(d => d >= R.cpt.first)) : 0;
    chart(X0, y + 4, CW, 104, R.cpt.days.slice(k0), [{ v: R.cpt.V.slice(k0), c: COL.cpt, area: true }], { empty: 'Pas encore de soldes saisis' }); y += 122;
  }

  /* ===== épargne ===== */
  if (o.sec.liv && R.liv.length) {
    section('Épargne', 'Soldes au ' + dShort(R.t) + ' · intérêts versés le 31 décembre', 345 + 27 * R.liv.length + (o.sec.flows ? 80 + 19 * R.liv.length : 0));
    const wr = livT ? R.liv.reduce((s, x) => s + x.v * (x.r || 0), 0) / livT : 0, fl12 = R.liv.reduce((s, x) => s + x.f12.net, 0);
    kpis([{ l: 'Total', v: M(livT) }, { l: 'Intérêts ' + E.parts(R.t).y, v: M(R.it), s: 'estimés, dont ' + M(R.itAcq) + ' acquis' }, { l: 'Taux moyen', v: num(wr, 2) + ' %', s: 'pondéré par les soldes' }, { l: 'Versé net, 12 mois', v: SG(fl12), c: tc(fl12), s: 'versements moins retraits' }]);
    table([{ l: 'Produit', w: 4.2 }, { l: 'Taux', w: 1.3, a: 'r' }, { l: 'Solde', w: 2.2, a: 'r' }, { l: 'Plafond', w: 2.7, a: 'r' }, { l: 'Intérêts ' + E.parts(R.t).y, w: 2, a: 'r' }],
      R.liv.map((x, i) => [{ t: x.label, dot: SHADES[i % SHADES.length], sub: (x.a.bank || x.ty.label) + (x.clock ? ' · ' + (x.clock.done ? 'plus de 8 ans' : '8 ans le ' + dShort(x.clock.at)) : '') }, x.a.type === 'av' ? 'fonds €' : num(x.r || 0, 2) + ' %', M(x.v),
        x.ty.cap ? { t: M(x.ty.cap).replace(',00', ''), bar: x.v / x.ty.cap, barC: x.v >= x.ty.cap ? (o.mono ? INK : '#0F7A36') : SHADES[i % SHADES.length] } : '–', M(x.it.total)]),
      { total: ['Total', num(wr, 2) + ' %', M(livT), '', M(R.it)] });
    label('Évolution ' + rgLab, 16); need(150);
    chart(X0, y + 4, CW, 112, R.Z.days, R.liv.map((x, i) => ({ v: R.Z.liv[i], c: SHADES[i % SHADES.length] })), { stack: true, empty: 'Pas encore assez d\'historique' }); y += 130;
    legend(R.liv.map((x, i) => [x.label, SHADES[i % SHADES.length]]), y + 12); y += 16;
    if (o.sec.flows) {
      label('Mouvements', 18);
      table([{ l: 'Produit', w: 4.2 }, { l: '30 derniers jours', w: 2.4, a: 'r' }, { l: 'Depuis le 1er janvier', w: 2.6, a: 'r' }, { l: '12 mois', w: 2.2, a: 'r' }],
        R.liv.map((x, i) => [{ t: x.label, dot: SHADES[i % SHADES.length] }, ...[x.f30, x.fY, x.f12].map(f => f.n ? { t: SG(f.net), c: tc(f.net) } : { t: '–', c: G2 })]),
        { total: ['Total', ...['f30', 'fY', 'f12'].map(k => { const v = R.liv.reduce((s, x) => s + x[k].net, 0); return { t: SG(v), c: tc(v) }; })] });
    }
  }

  /* ===== Bourse ===== */
  const IV = R.inv;
  if (o.sec.inv && (IV.accts.length || IV.lines.length)) {
    section('Bourse', IV.quoteT < Infinity ? 'Cours du ' + dShort(E.toDay(new Date(IV.quoteT).toISOString().slice(0, 10))) + ' · plus-values latentes, acquises à la vente' : '');
    const ver = IV.v - (IV.g || 0);
    const KB = [{ l: 'Valeur', v: M(IV.v) }, { l: 'Coût d\'achat', v: IV.g != null ? M(ver) : '–', s: 'frais compris' },
      { l: 'Plus-value latente', v: IV.g != null ? SG(IV.g) : '–', c: tc(IV.g), s: IV.g != null && ver > 0 ? PC(IV.g / ver * 100) + ' sur le coût' : '' }, { l: 'Rendement annuel', v: IV.tri != null ? PC(IV.tri * 100) : '–', c: IV.tri != null ? tc(IV.tri) : INK, s: 'TRI' }];
    if (IV.fees && IV.fees.tot) KB.push({ l: 'Frais annuels', v: M(Math.round(IV.fees.tot * 100)), s: num(IV.fees.pct, 2) + ' % · estimés' });
    kpis(KB);
    table([{ l: 'Compte', w: 3.2 }, { l: 'Ouvert le', w: 1.8 }, { l: 'Fiscalité', w: 2.3 }, { l: 'Versé', w: 2, a: 'r' }, { l: 'Valeur', w: 2, a: 'r' }, { l: 'Plus-value', w: 2, a: 'r' }],
      IV.accts.map(x => [{ t: envName(x.a.env), dot: ENVCOL[x.a.env] && !o.mono ? ENVCOL[x.a.env] : COL.inv, sub: (x.a.bank || '') + (x.n ? ' · ' + x.n + ' ligne' + (x.n > 1 ? 's' : '') : '') }, x.a.open ? dShort(x.a.open) : '–',
        x.clock ? { t: x.clock.done ? x.clock.years + ' ans passés' : x.clock.years + ' ans le ' + dShort(x.clock.at), c: x.clock.done ? UP : INK } : x.a.env === 'PER' && x.a.retire ? 'bloqué jusqu\'en ' + x.a.retire : '–', x.capDep != null ? { t: M(x.capDep), sub: 'plafond ' + M(PEA_CAP).replace(',00', '') } : x.dep != null ? M(x.dep) : '–', M(x.v), x.g != null ? { t: SG(x.g), c: tc(x.g) } : '–']),
      { total: ['Total', '', '', '', M(IV.v), IV.g != null ? { t: SG(IV.g), c: tc(IV.g) } : ''] });
    /* courbes : la période, puis les 30 derniers jours */
    label('Évolution ' + rgLab + ' · 30 derniers jours', 16); need(150);
    const wA = CW * .62 - 10, cur = IV.cur, m1 = IV.m1;
    chart(X0, y + 4, wA, 112, cur.map(p => p.t), [{ v: cur.map(p => p.v), c: COL.inv, area: true }, { v: cur.map(p => p.b), c: G1, dash: [3, 2], lw: .9 }], { empty: BR ? (rpBusy(o) ? 'Cours en cours de lecture' : 'Cours indisponibles') : 'Courbe disponible dans l\'app Android' });
    chart(X0 + CW * .62 + 10, y + 4, CW * .38 - 10, 112, m1.map(p => p.t), [{ v: m1.map(p => p.v), c: COL.inv, area: true }], { empty: BR ? (rpBusy(o) ? 'Cours en cours de lecture' : 'Cours indisponibles') : 'Indisponible' }); y += 130;
    legend([['Valeur', COL.inv], ['Versé', G1, true]], y + 12); if (m1.length > 1) { const d = m1[m1.length - 1].v - m1[0].v; pg.text(X1, y + 12, '30 jours : ' + SG(d) + ' (' + PC(m1[0].v ? d / m1[0].v * 100 : 0) + ')', { s: 7.5, c: tc(d), a: 'r' }); } y += 16;
    if (o.sec.flows) { label('Versements', 18); table([{ l: 'Période', w: 4 }, { l: 'Achats moins ventes', w: 3, a: 'r' }], [['30 derniers jours', SG(IV.f30)], ['Depuis le 1er janvier', SG(IV.fY)], ['12 derniers mois', SG(IV.f12)]], { rh: 17 }); }
    if (o.sec.lines && IV.lines.length) {
      label('Composition', 18); const tv = IV.lines.reduce((s, l) => s + l.ve, 0);
      stackBar(IV.lines.map((l, i) => ({ v: l.ve, c: LSH[i % LSH.length] })), 7);
      table([{ l: 'Ligne', w: 4.4 }, { l: 'Qté', w: 1, a: 'r' }, { l: 'Prix moyen', w: 1.8, a: 'r' }, { l: 'Cours', w: 1.7, a: 'r' }, { l: 'Valeur', w: 2, a: 'r' }, { l: 'Poids', w: 1.2, a: 'r' }, { l: 'Plus-value', w: 2.1, a: 'r' }],
        IV.lines.map((l, i) => { const cu = l.q.cur || 'EUR', sym = cu === 'EUR' ? ' €' : ' ' + cu; return [{ t: shortName(l.h), dot: LSH[i % LSH.length], sub: (isUnlisted(l.h) ? 'non coté' : l.h.sym) + (l.acc ? ' · ' + envName(l.acc.env) : '') }, num(l.qty, l.qty % 1 ? 3 : 0), l.h.pru ? num(l.h.pru, 2) + (l.h.pruCur === 'EUR' ? ' €' : sym) : '–', l.q.price != null ? num(l.q.price, 2) + sym : '–', M(l.ve), tv ? num(l.ve / tv * 100, 1) + ' %' : '–', l.ge != null ? { t: SG(l.ge), c: tc(l.ge), sub: PC(l.gp) } : '–']; }));
    }
    if (o.sec.risk) {
      label('Performance et risque sur un an, hors versements', 18);
      const K = IV.risk;
      if (K) {
        kpis([{ l: 'Rendement', v: PC(K.twr), c: tc(K.twr), s: 'pondéré par le temps' }, { l: 'Volatilité', v: num(K.vol, 1) + ' %', s: 'annualisée' }, { l: 'Pire baisse', v: PC(K.dd * 100), c: K.dd < 0 ? DOWN : INK, s: K.ddT ? 'creux le ' + dShort(K.ddT) : 'aucune' }, { l: 'Meilleur jour', v: PC(K.best.r * 100, 2), c: UP, s: 'pire : ' + PC(K.worst.r * 100, 2) + ' le ' + dm(K.worst.t) }]);
        need(130); y += 6; chart(X0, y + 4, CW, 92, K.idx.map(p => p.t), [{ v: K.idx.map(p => Math.round(p.v * 100)), c: ACC }], {}); y += 108;
      } else para(BR ? (rpBusy(o) ? 'Les cours d\'un an sont en cours de lecture.' : 'Pas assez de cours sur un an pour mesurer le risque.') : 'Calculé dans l\'app Android, qui lit les cours.', { s: 8 });
    }
  }

  /* ===== collection ===== */
  if (o.sec.col && R.col) {
    section('Collection', (R.col.src === 'ZebraDex' ? 'ZebraDex' : 'Valeur saisie') + (R.col.t ? ' · relevé le ' + dShort(E.toDay(new Date(R.col.t).toISOString().slice(0, 10))) : '') + ' · valeur de marché estimée', R.col.hist.length > 1 ? 250 : 130);
    const G = R.col.G; kpis([{ l: 'Valeur', v: M(R.col.v) }, { l: 'Prix d\'achat', v: G ? M(G.cost) : '–' }, { l: 'Plus-value latente', v: G ? SG(G.g) : '–', c: G ? tc(G.g) : INK, s: G ? PC(G.p, 0) + ' sur l\'achat' : '' }, { l: 'Part du patrimoine', v: R.total ? num(R.col.v / R.total * 100, 1) + ' %' : '–' }]);
    const Hc = R.col.hist; if (Hc.length > 1) { label('Valeur ' + rgLab, 16); need(130); const dd = [], vv = []; for (let d = Hc[0].i; d <= R.t; d++) { dd.push(d); vv.push(E.stepAt(Hc, d)); } vv[vv.length - 1] = R.col.v; chart(X0, y + 4, CW, 96, dd, [{ v: vv, c: COL.col, area: true }], {}); y += 112; }
  }

  /* ===== biens et dettes ===== */
  if (o.sec.bd && R.bd) {
    const B = R.bd, G = B.goods, src = x => x.val.base.own ? 'Estimation du ' + dShort(x.val.base.i) : (x.g.kind === 'other' ? 'Estimation du ' : 'Acheté le ') + dShort(x.val.base.i);
    section('Biens et dettes', 'À côté du patrimoine financier · valeurs estimées', 150 + 27 * (G.length + B.all.length));
    kpis([{ l: 'Biens', v: M(B.have) }, { l: 'Dettes', v: M(-B.owe), c: B.owe ? DOWN : INK }, { l: 'Net', v: M(B.net), c: B.net < 0 ? DOWN : INK }, { l: 'Patrimoine net', v: M(R.total + B.net), s: 'financier compris' }]);
    if (G.length) { label('Biens', 16); table([{ l: 'Bien', w: 4 }, { l: 'Valeur', w: 2, a: 'r' }, { l: 'Reste dû', w: 2, a: 'r' }, { l: 'Net', w: 2, a: 'r' }], G.map(x => [{ t: bdName(x.g), sub: src(x) }, M(x.v), x.due ? M(-x.due) : '–', { t: M(x.net), c: x.net < 0 ? DOWN : INK, f: 'sb' }])); }
    if (B.all.length) { label('Dettes', 16); table([{ l: 'Dette', w: 4 }, { l: 'Emprunté', w: 2, a: 'r' }, { l: 'Mensualité', w: 2, a: 'r' }, { l: 'Fin', w: 2, a: 'r' }, { l: 'Reste dû', w: 2, a: 'r' }], B.all.map(({ l, x }) => [{ t: bdLName(l), sub: l.lines ? l.lines.map(z => num(z.r) + ' %').join(' et ') : 'sans intérêts' }, M(x.amt), x.next ? M(x.next.pay) : '–', x.free || !x.end ? '–' : bdMY(x.end), { t: M(x.due), f: 'sb' }]), { total: ['Total', '', '', '', M(B.owe)] }); }
  }

  /* ===== méthode : un tableau bref, sans phrases ===== */
  if (o.sec.notes) {
    const qd = R.inv.quoteT < Infinity ? dShort(E.toDay(new Date(R.inv.quoteT).toISOString().slice(0, 10))) : '–';
    const N = [[R.cpt.banks.length && !R.D.p.noCpt, 'Comptes courants', 'Saisie dans Solde', dShort(S.anchor), 'Solde de la dernière saisie'],
      [R.liv.length, 'Livrets', 'Saisie, virements programmés', dShort(R.t), 'Intérêts par quinzaines, taux en vigueur'],
      [R.inv.accts.length || R.inv.lines.length, 'Bourse', 'Ordres saisis, Yahoo Finance', qd, 'Prix de revient frais compris, change BCE'],
      [R.col, 'Collection', R.col ? (R.col.src === 'ZebraDex' ? 'ZebraDex' : 'Saisie') : '', R.col && R.col.t ? dShort(E.toDay(new Date(R.col.t).toISOString().slice(0, 10))) : '–', 'Valeur de marché estimée'],
      [R.bd && R.bd.goods.length, 'Biens', 'Prix d\'achat ou estimation', dShort(R.t), 'Logement : indice Notaires-Insee'],
      [R.inv.accts.some(x => x.clock) || R.liv.some(x => x.clock), 'Fiscalité', 'Date d\'ouverture saisie', '–', 'Montants bruts, avant impôts']].filter(r => r[0]);
    section('Méthode et sources', '', 70 + 19 * N.length);
    table([{ l: 'Bloc', w: 2.6 }, { l: 'Source', w: 3.6 }, { l: 'Date', w: 1.8 }, { l: 'Calcul', w: 4.4 }], N.map(r => r.slice(1).map((v, k) => k ? v : { t: v, f: 'sb' })));
  }

  /* pieds de page : mention et numéro, une fois toutes les pages connues */
  doc.pages.forEach((P, k) => { P.line(X0, H - 40, X1, H - 40, { c: RULE, lw: .5 }); P.text(X0, H - 28, 'Établi avec Solde le ' + dLong(R.t) + ' · données saisies · montants indicatifs', { s: 6.8, c: G2 }); P.text(X1, H - 28, (k + 1) + ' / ' + doc.pages.length, { f: 'sb', s: 6.8, c: G1, a: 'r' }); });
  return doc;
}
