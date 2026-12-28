/* Patrimoine · écran : total, répartition, courbe par catégorie (comptes, livrets, Bourse, collection), réglages de la vue.
   Dépend de : livrets, Bourse, collections, S.history. */
const PGREEN = ['#0F7A36', '#5DAE70', '#A3D3AE', '#1F5E35', '#7DBE8C'], PCOL = ['#7B4FD6', '#E0602B', '#12907A', '#C2428A', '#4A8FD9'];
const SWATCH = ['#7B4FD6', '#C2428A', '#E0602B', '#C8261B', '#12907A', '#0F7A36', '#4A8FD9', '#575A63'];
const PBLUE = '#2236D9', PAMBER = '#E0A100', LETTER = { livretA: 'A', ldds: 'D', lep: 'E', jeune: 'J' };
const pset = () => Object.assign({ mode: 'nuances', mark: 'pastille', borders: false, colors: {}, noCpt: false }, S.settings.patri);
function peaNow() { if (qtCut()) return { v: 0, g: null, envs: [] }; /* sans cours, pas de total à moitié : la page dit pourquoi (qtMiss) */ let v = 0, c = 0; const e = {}; S.invest.holdings.forEach(h => { if (h.avId) return; const q = S.invest.cache[h.sym], L = lineEur(h, q); if (!L) return; const env = envOf(h), x = e[env] = e[env] || { v: 0, c: 0, n: 0 }; v += L.ve; x.v += L.ve; x.n++; if (L.ce != null) { c += L.ce; x.c += L.ce; } }); (S.invest.accounts || []).forEach(a => { const cs = acctCash(a); if (!cs) return; const x = e[a.env] = e[a.env] || { v: 0, c: 0, n: 0 }; x.v += cs; v += cs; if (x.c) x.c += cs; if (c) c += cs; }); const envs = ENVS.concat('').filter(k => e[k]).map(k => ({ env: k, v: Math.round(e[k].v * 100), g: e[k].c ? Math.round((e[k].v - e[k].c) * 100) : null, n: e[k].n })); return { v: Math.round(v * 100), g: c ? Math.round((v - c) * 100) : null, envs }; }
function patriData() {
  const p = pset(), liv = (S.savings || []).map(a => Object.assign(accInfo(a), { a })).sort((x, y) => y.v - x.v);
  liv.forEach((x, n) => { x.n = n; x.col = p.mode === 'couleurs' ? (p.colors[x.a.id] || PCOL[n % 5]) : PGREEN[n % 5]; x.letter = (LETTER[x.a.type] || (x.label.replace(/^livret\s+/i, '')[0] || 'L')).toUpperCase(); });
  liv.forEach(x => { if (x.a.type === 'av') { x.v += avUcOf(x.a.id).reduce((t, z) => t + ucVal(z.h), 0); } });
  const C = S.collect; return { p, liv, cpt: p.noCpt ? 0 : E.total(S) - E.sentOut(S, T()), pea: peaNow(), col: colOn() && C && C.on !== false && C.v ? colVal(C) : 0, colCat: C && C.cat || '' };
}
/* motifs : rayures, points, lignes */
function cssPat(col, n) { return [`repeating-linear-gradient(45deg,${col} 0 2.5px,rgba(255,255,255,.55) 2.5px 4px),${col}`, `radial-gradient(rgba(255,255,255,.7) 1px,transparent 1.4px) 0 0/4px 4px,${col}`, `repeating-linear-gradient(0deg,${col} 0 2.5px,rgba(255,255,255,.55) 2.5px 4px),${col}`][n % 3]; }
function svgPat(id, col, n) { return `<pattern id="${id}" width="5" height="5" patternUnits="userSpaceOnUse"${n % 3 === 0 ? ' patternTransform="rotate(45)"' : ''}><rect width="5" height="5" fill="${col}"/>${n % 3 === 1 ? '<circle cx="2.5" cy="2.5" r="1" fill="#fff" fill-opacity=".7"/>' : '<rect width="5" height="1.8" fill="#fff" fill-opacity=".5"/>'}</pattern>`; }
function pmark(col, x, p) {
  if (x && p.mark === 'lettre') return `<span aria-hidden="true" style="width:22px;height:22px;border-radius:7px;background:${col};color:#fff;font-size:11px;font-weight:800;display:grid;place-items:center;flex:none">${esc(x.letter)}</span>`;
  return `<span aria-hidden="true" style="width:12px;height:12px;border-radius:3px;background:${x && p.mark === 'motif' ? cssPat(col, x.n) : col};flex:none"></span>`;
}
/* la Bourse jour par jour sur la période : la courbe de Bourse sur cinq ans, elle, ne garde qu'un point par semaine */
const ptPf = range => range === '5y' ? T() - 1827 : range;
/* une centaine de jours régulièrement espacés de d0 à t. Les jours qui comptent (keep : il y a 30 jours, début du suivi) y sont exacts : chacun
   prend la place du plus proche. Sans cela, un gain « sur 30 jours » changerait avec la période affichée. */
function ptDays(d0, t, keep) {
  const step = Math.max(1, Math.round((t - d0) / 90)), days = [], used = new Set(); for (let d = d0; d < t; d += step) days.push(d); days.push(t);
  [...new Set(keep)].filter(x => x > d0 && x < t && !days.includes(x)).forEach(x => { let b = 0; days.forEach((d, k) => { if (Math.abs(d - x) < Math.abs(days[b] - x)) b = k; });
    if (b && days[b] !== t && !used.has(days[b]) && !keep.includes(days[b])) days[b] = x; else days.push(x); used.add(x); days.sort((a, b) => a - b); });
  return days;
}
/* all : tout ce qui est suivi (cinq ans au plus, comme les clôtures gardées, lues avec '5y') */
function patriSeries(D, range, all) {
  const t = T(), span = all ? null : range === 'ytd' ? Math.max(7, t - E.monthDay(E.parts(t).y, 0, 1)) : { '1mo': 31, '3mo': 92, '6mo': 183, '1y': 365, '3y': 1096, '5y': 1826 }[range];
  let d0 = t - (span || 365 * 5);
  if (!span) { const firsts = [].concat(S.history.length ? [S.history[0].i] : [], D.liv.map(x => x.a.start ? x.a.start.i : t)); d0 = Math.max(d0, Math.min(t - 30, ...firsts)); }
  const ords = S.invest.holdings.flatMap(h => (h.orders || []).map(o => o.i)), ch0 = ((S.collect && S.collect.hist) || [])[0];
  const days = ptDays(d0, t, [t - 30].concat(S.history.length ? S.history[0].i : [], D.liv.map(x => x.a.start ? x.a.start.i : t), ords.length ? Math.min(...ords) : [], ch0 ? ch0.i : []));
  const H = S.history, cpt = d => { if (D.p.noCpt) return 0; let v = 0; for (const h of H) if (h.i <= d) v = h.v; return d >= t ? D.cpt : v; };
  const pfR = (ui.pfs || {})[ptPf(range)] || {}, pf = pfR.pts || [];
  const raw = pf.map(q => [E.toDay(q[0]), q[3] || {}]);
  const envAt = (env, d) => { const now = D.pea.envs.find(x => x.env === env); if (d >= t) return now ? now.v : 0; let v = 0; for (const q of raw) if (q[0] <= d) v = Math.round((q[1][env] || 0) * 100); return v; };
  const peaE = D.pea.envs.map(x => days.map(d => envAt(x.env, d)));
  const CH = (S.collect && S.collect.on !== false && S.collect.hist) || [], colAt = d => { if (!D.col) return 0; if (d >= t) return D.col; let v = 0; for (const h of CH) if (h.i <= d) v = h.v; return v; };
  return { col: days.map(colAt), days, cpt: days.map(d => Math.max(0, cpt(d))), liv: D.liv.map(x => { const U = x.a.type === 'av' ? avUcOf(x.a.id) : []; return days.map(d => E.savingAt(x.a, d, x.list) + U.reduce((t, z) => { const q = S.invest.cache[z.h.sym], fk = q ? fx(q.cur) || 1 : 1, pr = z.h.unlisted ? z.h.unlisted.price : q ? q.price : 0; return t + Math.round(E.position(z.h, d).qty * pr * fk * 100); }, 0)); }), peaE, pea: days.map((_, k) => peaE.reduce((t, a) => t + a[k], 0)), loaded: !!pf.length || !S.invest.holdings.length, part: !!(pfR.failed || []).length };
}
/* série d'une catégorie du patrimoine, par clé : cpt, liv, liv:i, pea, env:i, col */
function ptSeries(D, Z, key) {
  if (!key) return null; const [k, i] = String(key).split(':'), n = Z.days.length, sumL = d => Z.liv.reduce((t, l) => t + l[d], 0);
  if (k === 'cpt' && !D.p.noCpt) return { l: 'Comptes courants', c: PBLUE, v: Z.cpt };
  if (k === 'liv' && i == null && D.liv.length) return { l: 'Épargne réglementée', c: '#0F7A36', v: Z.days.map((_, d) => sumL(d)) };
  if (k === 'liv' && i != null && D.liv[+i]) return { l: D.liv[+i].label, c: D.liv[+i].col, v: Z.liv[+i] };
  if (k === 'pea' && S.invest.holdings.length) return { l: 'Bourse', c: PAMBER, v: Z.pea };
  if (k === 'env' && D.pea.envs[+i]) return { l: envName(D.pea.envs[+i].env), c: ENVCOL[D.pea.envs[+i].env] || '#9A9CA3', v: Z.peaE[+i] };
  if (k === 'col' && D.col) return { l: 'Collection', c: '#C2428A', v: Z.col };
  return null;
}
/* avant le suivi : la zone hachurée, sa limite datée, et ce qui manquait (dit dessous si la zone est étroite) */
function ptUnk(K, Z) {
  if (!K || !K.k) return ''; const w = K.k / (Z.days.length - 1) * 100, i = Z.days[K.k];
  return `<div class="pt-unk" style="width:${w.toFixed(2)}%">${w >= 32 ? `<span>${esc(K.t)}</span>` : ''}<b class="${w > 78 ? 'lft' : ''}">${dqD(i)}</b></div>`;
}
function patriIsoChart(IS, Z, K) {
  const W = 340, H = 180, n = Z.days.length, V = IS.v, lo = Math.min(...V), hi = Math.max(...V), pad = Math.max((hi - lo) * .12, Math.abs(hi) * .01, 100), y0 = Math.max(0, lo - pad), y1 = hi + pad;
  const X = k => k / (n - 1) * W, Y = v => H - (v - y0) / (y1 - y0) * H, ln = V.map((v, k) => X(k).toFixed(1) + ' ' + Y(v).toFixed(1)).join('L'), col = /^#/.test(IS.c) ? IS.c : '#101114';
  const panelFn = k => `<div style="display:flex;justify-content:space-between;align-items:baseline"><strong>${k === n - 1 ? 'Aujourd\'hui' : dm(Z.days[k]) + ' ' + E.parts(Z.days[k]).y}</strong><span class="num" style="font-size:22px">${money(V[k])}</span></div><div class="pt-grid"><span><span class="pt-l"><i style="background:${IS.c}"></i>${esc(IS.l)}</span><span class="pt-d ${tone(V[n - 1] - V[k])}">${k < n - 1 && V[n - 1] !== V[k] ? (V[n - 1] - V[k] >= 0 ? '+' : '−') + money(Math.abs(V[n - 1] - V[k])) + ' depuis' : '&nbsp;'}</span></span></div>`;
  return `<div id="pt-panel" class="pt-panel">${panelFn(n - 1)}</div>` + scrubWrap('pti', `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:${H}px;display:block" role="img" aria-label="${esc(IS.l)} seul"><path d="M${ln}L${W} ${H}L0 ${H}Z" fill="${IS.c}" fill-opacity=".18"/><path d="M${ln}" fill="none" stroke="${col}" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>${ptUnk(K, Z)}`, Z.days.map((t, k) => ({ t, v: V[k] / 100 })), { panel: 'pt-panel', panelFn, Y: (v, k) => Y(V[k]), col, onPick: () => { ui.ptIso = null; render(); }, ms: { val: msEur(V.map(v => ({ v: v / 100 }))), min: K && K.k || 0, col: /^#/.test(IS.c) ? IS.c : '' } }) +
    `<div class="mut" data-ax="pti" style="display:flex;justify-content:space-between;font-size:11px;margin-top:2px"><span>échelle propre : ${money(Math.round(y0))} en bas</span><span>${money(Math.round(y1))} en haut</span></div>`;
}
function patriChart(D, Z, K) {
  const p = D.p, W = 340, H = 180, n = Z.days.length, tot = Z.days.map((_, k) => Z.cpt[k] + Z.liv.reduce((t, l) => t + l[k], 0) + Z.pea[k] + Z.col[k]);
  const mx = Math.max(1, ...tot) * 1.04, X = k => k / (n - 1) * W, Y = v => H - v / mx * H;
  const layers = p.noCpt ? [] : [{ v: Z.cpt, f: PBLUE, g: 0, key: 'cpt' }];
  if (p.mode === 'bloc') layers.push({ v: Z.days.map((_, k) => Z.liv.reduce((t, l) => t + l[k], 0)), f: '#0F7A36', g: 1, key: 'liv' });
  else D.liv.forEach((x, i) => layers.push({ v: Z.liv[i], f: p.mark === 'motif' ? `url(#pp${i})` : x.col, g: 1, key: 'liv:' + i }));
  if (p.mode === 'bloc' || D.pea.envs.length < 2) layers.push({ v: Z.pea, f: PAMBER, g: 2, key: 'pea' }); else D.pea.envs.forEach((x, i) => layers.push({ v: Z.peaE[i], f: ENVCOL[x.env] || '#9A9CA3', g: 2, key: 'env:' + i }));
  if (D.col) { const cg = D.colCat === 'savings' ? 1 : D.colCat === 'invest' ? 2 : 3, at = layers.reduce((x, L, k) => L.g <= cg ? k + 1 : x, 0); layers.splice(at, 0, { v: Z.col, f: '#C2428A', g: cg, key: 'col' }); }
  /* toucher bref sur une couleur : isoler cette catégorie */
  const onPick = (k, py) => { if (py == null) return; const v = (H - py) / H * mx; let a = 0; const L = layers.find(x => (a += x.v[k]) > v && x.v[k] > 0) || layers.filter(x => x.v[k] > 0).pop(); if (L) { ui.ptIso = L.key; render(); } };
  let acc = Z.days.map(() => 0), out = '', tops = [];
  layers.forEach((L, i) => {
    const hi = acc.map((a, k) => a + L.v[k]);
    out += `<path d="M${hi.map((v, k) => X(k).toFixed(1) + ' ' + Y(v).toFixed(1)).join('L')}L${acc.map((v, k) => X(k).toFixed(1) + ' ' + Y(v).toFixed(1)).reverse().join('L')}Z" fill="${L.f}"/>`;
    if (!layers[i + 1] || layers[i + 1].g !== L.g) tops.push({ lo: acc, hi, g: L.g });
    acc = hi;
  });
  const defs = p.mark === 'motif' && p.mode !== 'bloc' ? D.liv.map((x, i) => svgPat('pp' + i, x.col, x.n)).join('') : '';
  let fr = '';
  if (p.borders) {
    const NAMES = ['Comptes', 'Livrets', 'Bourse', 'Collection'];
    tops.forEach(b => {
      const line = 'M' + b.hi.map((v, k) => X(k).toFixed(1) + ' ' + Y(v).toFixed(1)).join('L');
      if (b.g < 3 && tops.some(x => x.g > b.g)) fr += `<path d="${line}" fill="none" stroke="#fff" stroke-width="3.5"/><path d="${line}" fill="none" stroke="#101114" stroke-width="1.2"/>`;
      const h = Y(b.lo[n - 1]) - Y(b.hi[n - 1]);
      if (h > 18) { const cy = (Y(b.lo[n - 1]) + Y(b.hi[n - 1])) / 2, w = NAMES[b.g].length * 6.4 + 12; fr += `<rect x="${(W - 8 - w).toFixed(1)}" y="${(cy - 9).toFixed(1)}" width="${w.toFixed(1)}" height="18" rx="9" fill="#101114" fill-opacity=".72"/><text x="${(W - 8 - w / 2).toFixed(1)}" y="${(cy + 4).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">${NAMES[b.g]}</text>`; }
    });
  }
  const G = [['Comptes', PBLUE, Z.cpt], ['Livrets', '#0F7A36', Z.days.map((_, k) => Z.liv.reduce((t, l) => t + l[k], 0))], ['Bourse', PAMBER, Z.pea], ['Collection', '#C2428A', Z.col]].filter(g => g[2].some(v => v > 0));
  const MS = dqSpots(Z, tot, K), dqN = k => { const L = MS.filter(p => Math.round(p.k) === k).map(p => esc(p.l)); return L.length ? `<span class="dq-n"> · ${L.join(', ')}</span>` : ''; };
  const no = (l, k) => !!K && k < K.k && (l === 'Comptes' ? K.cpt : l === 'Livrets' && K.liv);
  const panelFn = k => `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px"><strong class="dq-t">${k === n - 1 ? 'Aujourd\'hui' : dm(Z.days[k]) + ' ' + E.parts(Z.days[k]).y}${dqN(k)}</strong><span class="num" style="font-size:22px">${money(tot[k])}</span></div><div class="pt-grid">${G.map(([l, c, v]) => `<span><span class="pt-l"><i style="background:${c}"></i>${l}${no(l, k) && !v[k] ? '<span class="mut">pas suivi</span>' : `<strong>${money(v[k])}</strong>`}</span><span class="pt-d ${tone(v[n - 1] - v[k])}">${!no(l, k) && k < n - 1 && v[n - 1] !== v[k] ? (v[n - 1] - v[k] >= 0 ? '+' : '−') + money(Math.abs(v[n - 1] - v[k])) + ' depuis' : '&nbsp;'}</span></span>`).join('')}</div>`;
  return `<div id="pt-panel" class="pt-panel">${panelFn(n - 1)}</div>` + scrubWrap('pt', `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:${H}px;display:block" role="img" aria-label="Patrimoine empilé : comptes, livrets, Bourse"><defs>${defs}</defs>${out}${fr}<path d="M${W - .75} 0V${H}" stroke="#101114" stroke-width="1.5"/></svg>${ptUnk(K, Z)}${dqDots(MS, n, Y)}`, Z.days.map((t, k) => ({ t, v: tot[k] / 100 })), { panel: 'pt-panel', panelFn, Y: (v, k) => Y(tot[k]), col: '#101114', onPick, ms: { veil: true, col: '#101114', val: msEur(tot.map(v => ({ v: v / 100 }))), min: K && K.k || 0, body: (a, b) => msParts(G.map(([l, c, v]) => [l, c, v[b] - v[a]])) } });
}
function patri() {
  qtFresh();
  const D = patriData(), p = D.p, r = ui.patriR || '1y', all = r === 'all', rk = all ? '5y' : r, livT = D.liv.reduce((t, x) => t + x.v, 0), tot = D.cpt + livT + D.pea.v + D.col, parts = fmt(tot).split(',');
  if (ntOn()) return ntPage(D);
  if (S.invest.holdings.length) loadPf(ptPf(rk));
  const Z = patriSeries(D, rk, all);
  const pct = v => tot > 0 ? Math.round(v / tot * 100) : 0;
  const bar = (v, col) => `<span style="display:block;height:5px;border-radius:3px;background:#E3E4E8;margin-top:6px"><span style="display:block;height:5px;border-radius:3px;width:${Math.max(0, Math.min(100, pct(v)))}%;background:${col}"></span></span>`;
  const tapK = k => k ? ` data-a="ptIso" data-v="${k}" data-top="1"${ui.ptIso === k ? ' aria-pressed="true"' : ''}` : '';
  const line = (mark, col, l, sub, v, extra, ind, k) => `<${k ? 'button' : 'div'} class="row${k && ui.ptIso === k ? ' pt-sel' : ''}"${tapK(k)} style="min-height:54px;gap:12px${ind ? ';padding-left:20px' : ''}">${mark}<span class="grow" style="font-size:${ind ? 14 : 15}px;font-weight:650">${esc(l)}<span class="sub" style="font-weight:400">${sub}</span>${bar(v, col)}</span><span style="text-align:right"><strong>${money(v)}</strong><span class="sub">${pct(v)} %</span>${extra || ''}</span></${k ? 'button' : 'div'}>`;
  const hdr = (l, v, k) => `<button class="row${ui.ptIso === k ? ' pt-sel' : ''}"${tapK(k)} style="min-height:44px"><span class="grow" style="font-size:15px;font-weight:650">${l}</span><strong>${money(v)}</strong><span class="mut" style="margin-left:6px;font-size:12px">${pct(v)} %</span></button>`;
  const grp = (col, body) => p.borders ? `<div style="border:1px solid #D9DBE1;border-left:4px solid ${col};border-radius:14px;padding:0 12px;margin-top:10px">${body}</div>` : body;
  const banks = S.banks.map(b => b.name).join(', ');
  const livRows = D.liv.map((x, i) => line(pmark(x.col, x, p), x.col, x.label, esc(x.a.bank || x.ty.label) + ' · ' + num(x.r) + ' %' + (x.ty.cap ? ' · ' + (x.v >= x.ty.cap ? 'plafond atteint' : Math.round(x.v / x.ty.cap * 100) + ' % du plafond') : ''), x.v, '', true, 'liv:' + i)).join('');
  const legend = (p.noCpt ? [] : [['Comptes', PBLUE]]).concat(p.mode === 'bloc' ? [['Livrets', '#0F7A36']] : D.liv.map(x => [x.label, p.mark === 'motif' ? cssPat(x.col, x.n) : x.col]), qtCut() ? [] : p.mode === 'bloc' || D.pea.envs.length < 2 ? [['Bourse', PAMBER]] : D.pea.envs.map(x => [x.env === 'Compte-titres' ? 'CTO' : envName(x.env), ENVCOL[x.env] || '#9A9CA3']), D.col ? [['Collection', '#C2428A']] : []);
  const IS = ptSeries(D, Z, ui.ptIso), isoK = IS ? ui.ptIso : null;
  const pill = (v, l) => `<span class="badge ${v >= 0 ? 'up' : 'down'}">${signed(v)} ${l}</span>`, last = IS ? IS.v[Z.days.length - 1] : tot;
  /* le gain part du premier jour où tout ce qui compte aujourd'hui était déjà suivi (E.baseDay, comme le bilan PDF) ; jamais avec des cours manquants */
  const livB = D.liv.map((x, i) => ({ v: x.v, V: Z.liv[i] })), BK = isoK === 'liv' ? livB : IS ? [{ v: last, V: IS.v }] : [{ v: D.cpt, V: Z.cpt }, ...livB, { v: D.pea.v, V: Z.pea }, { v: D.col, V: Z.col }], sum = k => BK.reduce((t, b) => t + b.V[k], 0);
  const wait = (!IS || /^(pea|env)/.test(isoK)) && (D.pea.v > 0 || qtCut()) && (!Z.loaded || Z.part), kb = wait ? null : E.baseDay(BK), k30 = Z.days.findIndex(d => d >= T() - 30), since = i => 'depuis le ' + dm(i) + (E.parts(i).y === E.parts(T()).y ? '' : ' ' + E.parts(i).y);
  const gains = kb == null ? (wait && !qtCut() ? '<span class="mut" style="font-size:12px">Évolution affichée une fois tous les cours chargés.</span>' : '') : pill(last - sum(kb), kb ? since(Z.days[kb]) : { '1mo': 'sur 1 mois', '3mo': 'sur 3 mois', '6mo': 'sur 6 mois', '1y': 'sur 1 an', '3y': 'sur 3 ans', '5y': 'sur 5 ans', ytd: 'depuis le 1er janvier' }[r] || since(Z.days[0])) + (r === '1mo' || k30 <= kb ? '' : pill(last - sum(k30), 'sur 30 jours'));
  /* début du suivi (E.trackDay) : comptes et livrets seulement, la Bourse est exacte d'après les ordres */
  const TB = [p.noCpt ? null : { l: 'cpt', from: S.history.length ? S.history[0].i : T(), V: Z.cpt, sure: true }].concat(D.liv.map((x, i) => ({ l: 'liv:' + i, from: x.a.start ? x.a.start.i : null, V: Z.liv[i] }))).filter(Boolean), one = isoK && isoK !== 'liv' ? TB.filter(b => b.l === isoK).map(b => Object.assign({}, b, { sure: true })) : isoK ? TB.filter(b => b.l !== 'cpt') : TB;
  const K = E.trackDay(Z.days, Z.days.map((_, k) => IS ? IS.v[k] : sum(k)), one), nL = K.who.filter(w => w !== 'cpt'); K.cpt = K.who.includes('cpt'); K.liv = nL.length > 0;
  K.t = (K.cpt && K.liv ? 'comptes et livrets' : K.cpt ? 'comptes' : nL.length === 1 ? D.liv[+nL[0].slice(4)].label : 'livrets') + ' pas encore suivi' + (!K.cpt && nL.length === 1 ? '' : 's');
  return `<main class="page" style="gap:0">
<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">${backLink()}<span class="grow"></span><button class="btn" data-a="rpOpen" style="min-height:40px">Bilan PDF</button><button class="btn" data-a="patriOpen" aria-label="Personnaliser les couleurs" style="width:40px;padding:0;display:grid;place-items:center"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21a9 9 0 0 1 0 -18c4.97 0 9 3.582 9 8c0 1.06 -.474 2.078 -1.318 2.828c-.844 .75 -1.989 1.172 -3.182 1.172h-2.5a2 2 0 0 0 -1 3.75a1.3 1.3 0 0 1 -1 2.25"/><circle cx="7.5" cy="10.5" r="1" fill="currentColor"/><circle cx="12" cy="7.5" r="1" fill="currentColor"/><circle cx="16.5" cy="10.5" r="1" fill="currentColor"/></svg></button></div>
<div class="mut" style="margin-top:12px;display:flex;justify-content:space-between;align-items:baseline;gap:8px"><span>${IS ? esc(IS.l) : 'Patrimoine'} au ${dm(T())}</span>${IS ? `<button class="link" data-a="ptIso" data-v="">Tout le patrimoine</button>` : `<span style="font-size:12px;text-align:right">${qtAge()}</span>`}</div>
<div class="num" style="white-space:nowrap">${S.settings.hidden ? '<span style="font-size:86px">••••</span>' : (() => { const q = fmt(IS ? last : tot).split(','); return `<span style="font-size:86px">${q[0]}</span><span style="font-size:38px">,${q[1]}</span>`; })()}</div>
<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${gains}</div>${qtMiss()}
${bdHas() && !IS ? ntPills() : ''}${(c => c ? `<div style="margin:16px 0 8px">${c}</div>` : '')(carousel('patri', [['annee', yrCard()], ['blocs', blocsCard(D)]]))}
${featOn('fisc') && fiHas() ? '<button class="row" data-a="fiscOpen" data-v="patri" style="min-height:48px;margin-bottom:8px"><span class="grow" style="font-weight:650">Fiscalité<span class="sub" style="font-weight:400">ce qui est à déclarer, enveloppe par enveloppe</span></span><span class="mut" aria-hidden="true" style="font-size:18px">›</span></button>' : ''}
<div style="margin:16px 0 0">${IS ? patriIsoChart(IS, Z, K) : patriChart(D, Z, K)}</div>
<div class="mut" data-ax="${IS ? '' : 'pt'}" style="display:flex;justify-content:space-between;font-size:12px;margin-top:6px"><span>${dm(Z.days[0])} ${E.parts(Z.days[0]).y}</span><span>aujourd'hui</span></div>${msCard(IS ? 'pti' : 'pt')}${IS ? '' : dqLine(D)}
<div style="display:flex;flex-wrap:wrap;gap:6px 12px;margin-top:8px;font-size:11.5px;color:#575A63">${legend.map(([l, c]) => `<span style="display:inline-flex;align-items:center;gap:5px"><span style="width:10px;height:10px;border-radius:3px;background:${c}"></span>${esc(l)}</span>`).join('')}${K.k && K.k / (Z.days.length - 1) < .32 ? `<span style="display:inline-flex;align-items:center;gap:5px"><span class="pt-unk-k"></span>${esc(K.t)}</span>` : ''}</div>
<div class="segs-wrap" style="margin-top:12px"><div class="segs segs-x">${[['1mo', '1 mois'], ['3mo', '3 mois'], ['6mo', '6 mois'], ['ytd', 'Cette année'], ['1y', '1 an'], ['3y', '3 ans'], ['5y', '5 ans'], ['all', 'Tout']].map(([k, l]) => `<button class="seg${r === k ? ' on' : ''}" data-a="patriR" data-v="${k}" aria-pressed="${r === k}">${l}</button>`).join('')}</div><span class="segs-more" aria-hidden="true">›</span></div>
<h2 style="margin-top:20px">Répartition</h2>
${p.noCpt ? '' : grp(PBLUE, line(pmark(PBLUE, null, p), PBLUE, 'Comptes courants', esc(banks || 'Aucune banque') + (cdDue() ? ' · dont ' + money(cdDue()) + ' à débiter, carte' : ' · disponible'), D.cpt, '', false, 'cpt'))}
${D.liv.length ? grp('#0F7A36', `${hdr('Épargne réglementée', livT, 'liv')}${livRows}`) : ''}
${D.col && D.colCat === 'savings' ? line(pmark('#C2428A', null, p), '#C2428A', 'Collection', 'classée en épargne · ' + esc(S.collect.src || 'valeur saisie'), D.col, (() => { const G = colGain(S.collect); return G ? `<span class="sub ${tone(G.g)}" style="font-weight:650">${signed(G.g)} de plus-value</span>` : ''; })(), true) : ''}
${qtCut() ? '<div class="row" style="min-height:54px"><span class="grow" style="font-weight:650">Bourse<span class="sub" style="font-weight:400">pas comptée, accès aux cours coupé</span></span></div>' : S.invest.holdings.length ? grp(PAMBER, D.pea.envs.length < 2 ? line(pmark(PAMBER, null, p), PAMBER, 'Bourse', (D.pea.envs[0] ? esc(envName(D.pea.envs[0].env)) + ' · ' : '') + S.invest.holdings.length + ' ligne' + (S.invest.holdings.length > 1 ? 's' : ''), D.pea.v, D.pea.g !== null ? `<span class="sub ${tone(D.pea.g)}" style="font-weight:650">${signed(D.pea.g)} latents</span>` : '', false, 'pea')
  : hdr('Bourse', D.pea.v, 'pea') + D.pea.envs.map((x, i) => line(pmark(ENVCOL[x.env] || '#9A9CA3', null, p), ENVCOL[x.env] || '#9A9CA3', envName(x.env), x.n + ' ligne' + (x.n > 1 ? 's' : ''), x.v, x.g !== null ? `<span class="sub ${tone(x.g)}" style="font-weight:650">${signed(x.g)} latents</span>` : '', true, 'env:' + i)).join('')) : ''}
${D.col && !D.colCat ? grp('#C2428A', line(pmark('#C2428A', null, p), '#C2428A', 'Collection', esc(S.collect.src || 'valeur saisie') + ' · ' + (S.collect.t ? 'mise à jour le ' + dm(E.toDay(new Date(S.collect.t).toISOString().slice(0, 10))) : ''), D.col, (() => { const G = colGain(S.collect); return G ? `<span class="sub ${tone(G.g)}" style="font-weight:650">${signed(G.g)} de plus-value</span>` : ''; })(), false, 'col')) : ''}
${D.col && D.colCat === 'invest' ? line(pmark('#C2428A', null, p), '#C2428A', 'Collection', 'classée en Bourse · ' + esc(S.collect.src || 'valeur saisie'), D.col, (() => { const G = colGain(S.collect); return G ? `<span class="sub ${tone(G.g)}" style="font-weight:650">${signed(G.g)} de plus-value</span>` : ''; })(), true) : ''}
<h2 style="margin-top:20px">Disponibilité</h2>
<div class="two"><div><div class="mut">Mobilisable tout de suite</div><div class="num" style="font-size:30px">${money(D.cpt + livT)}</div><div class="sub">${p.noCpt ? 'livrets' : 'comptes et livrets'}</div></div><div><div class="mut">Investi</div><div class="num" style="font-size:30px">${qtCut() ? '–' : money(D.pea.v + (D.colCat === 'invest' ? D.col : 0))}</div><div class="sub">${qtCut() ? 'cours coupés' : 'varie avec les marchés'}</div></div></div>
${(() => { const G = D.col ? colGain(S.collect) : null, B = D.pea.g; if (G == null && B == null) return ''; const tot2 = (G ? G.g : 0) + (B || 0); return `<div style="border:1.5px solid #E3E4E8;border-radius:14px;padding:10px 12px;margin-top:12px"><div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px"><span class="mut">Plus-values latentes</span><strong class="${tone(tot2)}" style="font-size:20px">${signed(tot2)}</strong></div><div class="sub" style="margin-top:2px">${[B != null ? 'Bourse ' + signed(B) : '', G ? 'Collection ' + signed(G.g) + ' (' + (G.p >= 0 ? '+' : '−') + num(Math.abs(G.p), 0) + ' % sur ' + money(G.cost) + ' d\'achat)' : ''].filter(Boolean).join(' · ')}. Comprises dans le patrimoine ; gagnées seulement à la vente.</div></div>`; })()}
<div class="mut" style="font-size:12px;margin-top:16px">${p.noCpt ? 'Comptes courants masqués.' : cdW('Comptes : soldes saisis', 'Comptes : soldes saisis puis calculés') + (S.history.length ? ', suivis depuis le ' + dm(S.history[0].i) + ' ' + E.parts(S.history[0].i).y + '.' : '.')} ${qtCut() ? 'Bourse : pas comptée' : `Bourse : ${S.invest.holdings.some(h => h.orders && h.orders.length) ? 'd\'après vos ordres' : 'quantités actuelles'}${Z.loaded ? '' : ', courbe en chargement'}`}.</div></main>`;
}
function patriSheet() {
  const D = patriData(), p = D.p;
  const seg = (k, opts) => `<div class="segs">${opts.map(([v, l]) => `<button class="seg${p[k] === v ? ' on' : ''}" data-a="patriSet" data-k="${k}" data-v="${v}" aria-pressed="${p[k] === v}">${l}</button>`).join('')}</div>`;
  return `${head('Personnaliser')}
<div class="mut" style="margin-top:12px">Livrets réglementés</div>${seg('mode', [['bloc', 'Un seul bloc'], ['nuances', 'Nuances'], ['couleurs', 'Couleurs']])}
${p.mode === 'bloc' ? '' : `<div class="mut" style="margin-top:12px">Repère</div>${seg('mark', [['pastille', 'Pastille'], ['lettre', 'Lettre'], ['motif', 'Motif']])}`}
${p.mode === 'couleurs' ? D.liv.map(x => `<div class="row" style="gap:10px">${pmark(x.col, x, p)}<span class="grow">${esc(x.label)}</span><span style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">${SWATCH.map(c => `<button data-a="patriCol" data-k="${esc(x.a.id)}" data-v="${c}" aria-label="Couleur" aria-pressed="${x.col === c}" style="width:26px;height:26px;border-radius:13px;border:0;background:${c};box-shadow:${x.col === c ? '0 0 0 2px #fff,0 0 0 4px #101114' : 'none'}"></button>`).join('')}</span></div>`).join('') : ''}
<label class="row" style="margin-top:8px"><span class="grow">Inclure les comptes courants<span class="sub">Sinon, le patrimoine ne compte que l'épargne et la Bourse.</span></span><input class="sw" type="checkbox" role="switch" data-ch="patriCpt" ${p.noCpt ? '' : 'checked'}></label>
<label class="row"><span class="grow">Frontières entre comptes, livrets et Bourse<span class="sub">Trait sur la courbe, noms des blocs et cadres dans la répartition.</span></span><input class="sw" type="checkbox" role="switch" data-ch="patriBorders" ${p.borders ? 'checked' : ''}></label>
<div class="mut" style="font-size:12px">${D.liv.length ? '' : 'Ajoutez des livrets dans l\'onglet Épargne pour les distinguer.'}</div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  patriOpen: () => { ui.sheet = 'patri'; },
  patriR: v => { ui.patriR = v; },
  ptIso: (v, el) => { ui.ptIso = v && ui.ptIso !== v ? v : null; if (ui.ptIso && el && el.dataset.top) window.scrollTo({ top: 0, behavior: 'smooth' }); },
  patriSet: (v, el) => { S.settings.patri = Object.assign(pset(), { [el.dataset.k]: v }); save(); },
  patriCol: (v, el) => { const p = pset(); p.colors = Object.assign({}, p.colors, { [el.dataset.k]: v }); S.settings.patri = p; save(); }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  patriCpt: (el, k) => { S.settings.patri = Object.assign(pset(), { noCpt: !el.checked }); save(); return render(); },
  patriBorders: (el, k) => { S.settings.patri = Object.assign(pset(), { borders: el.checked }); save(); return render(); }
});
