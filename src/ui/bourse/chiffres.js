/* Bourse · statistiques du portefeuille et page « Bourse en chiffres » (répartition, rendement interne, historique), sélecteur de titres.
   Dépend de : lignes, comptes, cours, E.position. */
function investStats(full) {
  const H = S.invest.holdings, t = T(), y = YEAR(); let fees = 0, buys = 0, sells = 0, n = 0, first = null, lastBuy = null, realY = 0, realAll = 0; const months = {}, feeAcc = {};
  H.forEach(h => {
    if (h.avId) return;
    const q = S.invest.cache[h.sym], cur = h.unlisted ? h.unlisted.cur : q && q.cur, k0 = h.pruCur === 'EUR' || !cur || cur === 'EUR' ? 1 : null;
    const P = E.position(h, t); realAll += P.realE != null ? P.realE : P.real;
    (h.orders || []).filter(o => o.i).forEach(o => {
      const k = k0 != null ? k0 : o.fx != null ? o.fx : (fx(cur) || 1), amt = o.qty * o.price * k, f = (o.fees || 0) * k, mk = E.mkey(o.i), acc = envName(envOf(h)) || 'Sans compte';
      n++; fees += f; feeAcc[acc] = feeAcc[acc] || { f: 0, a: 0 }; feeAcc[acc].f += f; feeAcc[acc].a += amt;
      if (o.side === 'buy') { buys += amt + f; months[mk] = (months[mk] || 0) + amt + f; if (!lastBuy || o.i > lastBuy.i) lastBuy = { i: o.i, h }; } else { sells += amt - f; months[mk] = (months[mk] || 0) - (amt - f); }
      if (first == null || o.i < first) first = o.i;
    });
    const Py = E.position(Object.assign({}, h, { orders: (h.orders || []).filter(o => E.parts(o.i).y < y) }), t); realY += (P.realE != null ? P.realE : P.real) - (Py.realE != null ? Py.realE : Py.real);
  });
  if (!n) return '';
  const c = v => Math.round(v * 100), pct = buys ? fees / (buys - fees) * 100 : 0, km = E.mkey(t), ks = [...Array(12)].map((_, i) => km - 11 + i), mx = Math.max(1, ...ks.map(k => Math.abs(months[k] || 0)));
  const tile = (label, val, sub, cls) => `<div style="border:1.5px solid #E3E4E8;border-radius:14px;padding:10px 12px;min-width:0"><div class="mut" style="font-size:12px">${label}</div><div class="num ${cls || ''}" style="font-size:24px;line-height:1.15;margin-top:2px">${val}</div><div class="mut" style="font-size:12px;line-height:1.3;margin-top:2px">${sub}</div></div>`;
  const accs = Object.entries(feeAcc).filter(([, x]) => x.f > 0), ago = lastBuy ? t - lastBuy.i : null;
  if (!full) { const F = feesYear(); return `<section><button class="row" data-a="openStats" style="min-height:56px"><span class="grow"><strong style="font-size:18px">En chiffres</strong><span class="sub">frais ${fmt(Math.round(F.tot * 100))} par an · réalisé ${realAll >= 0 ? '+' : '−'}${fmt(Math.abs(c(realAll)))} · investi ${fmt(c(buys - sells))}</span></span><span class="mut" aria-hidden="true">›</span></button></section>`; }
  return `<section><h2>Synthèse</h2><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
${tile('Frais payés', fmt(c(fees)), `${num(pct, 2)} % de vos achats · ${n} ordre${n > 1 ? 's' : ''}${accs.length > 1 ? '<br>' + accs.map(([a, x]) => esc(a) + ' ' + num(x.a ? x.f / x.a * 100 : 0, 2) + ' %').join(' · ') : ''}`)}
${tile('Plus-values réalisées', (realAll >= 0 ? '+' : '−') + fmt(Math.abs(c(realAll))), `dont ${y} : ${realY >= 0 ? '+' : '−'}${fmt(Math.abs(c(realY)))}<br>sur vos ventes`, tone(realAll))}
${tile('Argent investi', fmt(c(buys - sells)), `achats moins ventes, depuis ${MOIS_L[E.parts(first).m]} ${E.parts(first).y}`)}
${tile('Dernier achat', lastBuy ? dm(lastBuy.i) : '–', lastBuy ? (ago === 0 ? 'aujourd\'hui' : ago < 60 ? 'il y a ' + ago + ' jours' : 'il y a ' + Math.round(ago / 30) + ' mois') + '<br>' + esc((lastBuy.h.name || lastBuy.h.sym).split(' ').slice(0, 4).join(' ')) : '')}${divAll().length ? '\n' + tile('Dividendes reçus', '+' + fmt(divAll().reduce((s, d) => s + d.a, 0)), `dont ${y} : +${fmt(divAll().filter(d => E.parts(d.i).y === y).reduce((s, d) => s + d.a, 0))}`, 'up') : ''}
</div>${(() => { const F = feesYear(); if (!(F.tot > 0) && !F.missing) return ''; const row = (l, v, sub) => v > 0 ? `<div style="display:flex;align-items:baseline;gap:8px;min-height:30px"><span>${l}${sub ? `<span class="sub">${sub}</span>` : ''}</span><i style="flex:1;border-bottom:1.5px dotted #B8BAC1"></i><span style="font-weight:650">${fmt(Math.round(v * 100))}</span></div>` : '';
  return `<div style="border:1.5px solid #E3E4E8;border-radius:14px;padding:10px 12px;margin-top:8px"><div class="mut" style="font-size:12px">Frais annuels estimés</div><div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap"><span class="num" style="font-size:28px">${fmt(Math.round(F.tot * 100))}</span><span class="mut">par an · ${num(F.pct, 2)} % du portefeuille</span></div>
${row('Gestion des fonds', F.ter, F.per.length ? F.per.map(x => esc(x.h.sym.split('.')[0]) + ' ' + num(x.r, 2) + ' %').join(' · ') : '')}${row('Contrat d\'assurance vie', F.av)}${row('Courtage', F.court, '12 derniers mois')}${row('Tenue de compte', F.fixed)}
${F.missing ? `<div class="mut" style="font-size:12px;margin-top:4px">${F.missing} ligne${F.missing > 1 ? 's' : ''} sans frais de gestion : ajoutez-les avec « Modifier » sur la ligne.</div>` : ''}</div>`; })()}
<div style="margin-top:14px"><div class="mut" style="font-size:12px;margin-bottom:6px">Investi chaque mois, 12 derniers mois</div><div style="display:flex;align-items:center;gap:3px;height:64px">${ks.map(k => { const v = months[k] || 0, hgt = Math.round(Math.abs(v) / mx * 30); return `<div style="flex:1;height:64px;display:flex;flex-direction:column;justify-content:center" title="${MOIS_L[k % 12]} : ${fmt(c(v))}"><div style="height:30px;display:flex;align-items:flex-end"><span style="display:block;width:100%;height:${v > 0 ? Math.max(2, hgt) : 0}px;background:#2236D9;border-radius:3px 3px 0 0"></span></div><div style="height:2px;background:${v ? '#101114' : '#E3E4E8'}"></div><div style="height:30px"><span style="display:block;width:100%;height:${v < 0 ? Math.max(2, hgt) : 0}px;background:#C8261B;border-radius:0 0 3px 3px"></span></div></div>`; }).join('')}</div>
<div style="display:flex;justify-content:space-between" class="mut"><span style="font-size:11px">${MOIS_C[ks[0] % 12]}</span><span style="font-size:11px">bleu : achats · rouge : ventes</span><span style="font-size:11px">${MOIS_C[km % 12]}</span></div></div></section>`;
}
/* Zones géographiques des titres connus (estimation, l'indice suivi) */
const ZONE_DB = { 'ESE.PA': { 'États-Unis': 1 }, 'ETZ.PA': { 'Europe': 1 }, 'CACC.PA': { 'France': 1 }, 'ANT': { 'États-Unis': 1 }, 'CW8.PA': { 'États-Unis': .72, 'Europe': .15, 'Japon': .05, 'Autres': .08 }, 'EWLD.PA': { 'États-Unis': .72, 'Europe': .15, 'Japon': .05, 'Autres': .08 } };
const ZCOL = { 'États-Unis': '#2236D9', 'Europe': '#0F7A36', 'France': '#0E8A9A', 'Japon': '#C8261B', 'Émergents': '#E0A100', 'Autres': '#9A9CA3', 'Non classé': '#D9DBE1' };
const xirr = E.xirr; /* calc/engine.js */
function flowsOf(hs) {
  const F = []; let val = 0;
  hs.forEach(h => { const q = S.invest.cache[h.sym], cur = h.unlisted ? h.unlisted.cur : q && q.cur, k0 = h.pruCur === 'EUR' || !cur || cur === 'EUR' ? 1 : null;
    (h.orders || []).filter(o => o.i).forEach(o => { const k = k0 != null ? k0 : o.fx != null ? o.fx : (fx(cur) || 1), amt = o.qty * o.price * k, f = (o.fees || 0) * k; F.push({ t: o.i, v: o.side === 'buy' ? -(amt + f) : amt - f }); });
    if (F.length) divOf(h).forEach(d => F.push({ t: d.i, v: d.a / 100 })); /* dividendes reçus (bourse/dividendes.js) */
    const L = lineEur(h, q); if (L && E.position(h, T()).qty > 0) val += L.ve; });
  F.sort((a, b) => a.t - b.t); if (val > 0) F.push({ t: T(), v: val }); return { F, val };
}
function statsView() {
  const t = T(), H = S.invest.holdings.map((h, k) => ({ h, k })).filter(x => !x.h.avId), c = v => Math.round(v * 100), sgn = v => (v >= 0 ? '+' : '−') + fmt(Math.abs(c(v)));
  const pc = (v, d) => (v >= 0 ? '+' : '−') + num(Math.abs(v), d == null ? 1 : d) + ' %';
  const all = flowsOf(H.map(x => x.h)), r = xirr(all.F), span = all.F.length ? t - all.F[0].t : 0;
  const gainTot = all.F.reduce((s, f) => s + f.v, 0); /* valeur + ventes − achats, frais compris */
  /* performance par ligne */
  const lines = H.map(({ h, k }) => { const q = S.invest.cache[h.sym], L = lineEur(h, q), P = E.position(h, t), fo = flowsOf([h]); const real = (P.realE != null ? P.realE : P.real) + divOf(h).reduce((s, d) => s + d.a, 0) / 100, first = (h.orders || []).reduce((m, o) => o.i && (m == null || o.i < m) ? o.i : m, null);
    return { h, k, L, live: P.qty > 0, real, latent: L && L.ge != null && P.qty > 0 ? L.ge : 0, ve: L && P.qty > 0 ? L.ve : 0, r: fo.F.length > 1 && first && t - first > 90 ? xirr(fo.F) : null, first }; });
  const tot = lines.reduce((s, x) => s + x.ve, 0), gl = lines.reduce((s, x) => s + x.latent + x.real, 0);
  const sorted = lines.filter(x => x.live || x.real).sort((a, b) => (b.latent + b.real) - (a.latent + a.real));
  /* exposition */
  const zones = {}; lines.filter(x => x.live).forEach(x => { const z = ZONE_DB[x.h.sym] || { 'Non classé': 1 }; Object.entries(z).forEach(([n, w]) => { zones[n] = (zones[n] || 0) + x.ve * w; }); });
  const cur = {}; lines.filter(x => x.live).forEach(x => { const z = ZONE_DB[x.h.sym]; const n = z ? (z['États-Unis'] >= .5 ? 'Dollar (sous-jacent)' : 'Euro') : (S.invest.cache[x.h.sym] || {}).cur === 'USD' ? 'Dollar (sous-jacent)' : 'Euro'; cur[n] = (cur[n] || 0) + x.ve; });
  const top = lines.filter(x => x.live).sort((a, b) => b.ve - a.ve)[0];
  /* risque : rendement pondéré par le temps, sans l'effet des versements */
  const d = loadPf('1y');
  let risk = '';
  const RK = d && d.pts ? E.pfRisk(d.pts, E.toDay) : null;
  if (RK) {
    const { idx, vol, dd, ddT, best, worst, twr, per } = RK;
    risk = `<section><h2>Performance et risque, 1 an</h2><div class="mut" style="font-size:12.5px;margin-top:-6px">Rendement pondéré par le temps : vos versements ne comptent pas comme un gain.</div>
${scrubChart('tw', idx.map(p => ({ t: p.t, v: p.v })), { H: 130, unit: 'base 100', label: 'Rendement pondéré par le temps', ms: { val: (a, b) => { const r = (idx[b].v / idx[a].v - 1) * 100; return { t: msPct(r), c: tone(Math.round(r * 10)) }; }, sub: (a, b) => 'hors versements, en ' + msLen(idx[b].t - idx[a].t) } })}${msCard('tw')}
<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px">${[['Rendement sur 1 an', pc(twr), tone(twr), 'hors versements'], ['Volatilité', num(vol, 1) + ' %', '', 'annualisée'], ['Pire baisse', pc(dd * 100), 'down', ddT ? 'creux le ' + dm(ddT) : ''], [per === 'semaine' ? 'Meilleure semaine' : 'Meilleur jour', pc(best.r * 100, 2), 'up', dm(best.t) + ' · pire ' + pc(worst.r * 100, 2) + ' le ' + dm(worst.t)]].map(([l, v, cl, sub]) => `<div style="border:1.5px solid #E3E4E8;border-radius:14px;padding:10px 12px"><div class="mut" style="font-size:12px">${l}</div><div class="num ${cl}" style="font-size:24px">${v}</div><div class="mut" style="font-size:12px">${sub}</div></div>`).join('')}</div></section>`;
  } else risk = `<section><h2>Performance et risque, 1 an</h2><div class="mut">${d && d.busy ? 'Chargement des cours…' : BR ? 'Pas assez d\'historique.' : 'Se calcule dans l\'app Android.'}</div></section>`;
  /* habitudes */
  const buys = []; H.forEach(({ h }) => (h.orders || []).forEach(o => { if (o.i && o.side === 'buy') { const q = S.invest.cache[h.sym], cu = h.unlisted ? h.unlisted.cur : q && q.cur, k = h.pruCur === 'EUR' || !cu || cu === 'EUR' ? 1 : o.fx || fx(cu) || 1; buys.push({ t: o.i, a: o.qty * o.price * k, f: (o.fees || 0) * k }); } }));
  const months = new Set(buys.map(b => E.mkey(b.t))); let streak = 0; for (let m = E.mkey(t); months.has(m) || (m === E.mkey(t) && streak === 0 && months.has(m - 1)); m--) { if (months.has(m)) streak++; else if (m !== E.mkey(t)) break; }
  const med = buys.length ? buys.map(b => b.a).sort((a, b) => a - b)[Math.floor(buys.length / 2)] : 0, small = buys.filter(b => b.a < 200), big = buys.filter(b => b.a >= 200);
  const rate = L => { const a = L.reduce((s, b) => s + b.a, 0); return a ? L.reduce((s, b) => s + b.f, 0) / a * 100 : null; };
  const span12 = buys.filter(b => b.t > t - 365), perMonth = span12.reduce((s, b) => s + b.a + b.f, 0) / 12;
  /* fiscalité de l'année */
  const y = YEAR(), fisc = {}; H.forEach(({ h }) => { const P = E.position(h, t), Py = E.position(Object.assign({}, h, { orders: (h.orders || []).filter(o => E.parts(o.i).y < y) }), t), rv = (P.realE != null ? P.realE : P.real) - (Py.realE != null ? Py.realE : Py.real); if (rv) { const e = envName(envOf(h)) || 'Sans compte'; fisc[e] = (fisc[e] || 0) + rv; } });
  /* projection */
  const proj = (yrs, rr) => { let v = all.val; for (let m = 0; m < yrs * 12; m++) v = v * Math.pow(1 + rr, 1 / 12) + perMonth; return v; };
  const card = (l, v, sub, cl) => `<div style="border:1.5px solid #E3E4E8;border-radius:14px;padding:10px 12px;min-width:0"><div class="mut" style="font-size:12px">${l}</div><div class="num ${cl || ''}" style="font-size:26px;line-height:1.15">${v}</div><div class="mut" style="font-size:12px;line-height:1.3">${sub}</div></div>`;
  const bar = (obj, cols) => { const T0 = Object.values(obj).reduce((s, v) => s + v, 0) || 1, E2 = Object.entries(obj).sort((a, b) => b[1] - a[1]); return `<div style="display:flex;height:14px;border-radius:7px;overflow:hidden;gap:2px">${E2.map(([n, v]) => `<span style="flex:${v};background:${cols[n] || '#9A9CA3'}"></span>`).join('')}</div><div style="display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:8px;font-size:12.5px">${E2.map(([n, v]) => `<span><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${cols[n] || '#9A9CA3'};margin-right:5px"></span>${esc(n)} ${num(v / T0 * 100, 0)} %</span>`).join('')}</div>`; };
  return `<main class="page"><div style="display:flex;justify-content:space-between"><button class="link" data-a="closeStats">‹ Bourse</button><button class="link" data-a="exportAi">Exporter pour une IA</button></div><h1 style="margin:0">En chiffres</h1>
<section><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
${card('Rendement annuel (TRI)', r == null ? '–' : pc(r * 100), r == null ? 'pas assez d\'ordres datés' : span < 365 ? 'annualisé, sur ' + Math.round(span / 30) + ' mois : à prendre avec recul' : 'annualisé, versements compris', r == null ? '' : tone(r))}
${card('Gain total', sgn(gainTot), 'latent et réalisé' + (divAll().length ? ', dividendes' : '') + ', frais déduits', tone(gainTot))}
</div><div class="mut" style="font-size:12px;margin-top:6px">Le TRI tient compte de la date de chaque versement : c'est le taux d'un livret qui aurait donné le même résultat.</div></section>
${investStats(true)}
${risk}
<section><h2>Par ligne</h2><div class="mut" style="font-size:12.5px;margin-top:-6px">Classées par gain, avec leur part dans le résultat total.</div>
${sorted.map(x => { const g = x.latent + x.real, share = gl ? g / Math.abs(gl) * 100 : 0, w = tot ? x.ve / tot * 100 : 0; return `<button class="row" data-a="openDetail" data-v="${x.k}" style="min-height:58px;flex-wrap:wrap"><span class="grow">${esc(shortName(x.h))}<span class="sub">${x.live ? 'poids ' + num(w, 0) + ' %' : 'soldé'}${x.r != null ? ' · TRI ' + pc(x.r * 100) : ''}${x.first ? ' · depuis ' + MOIS_C[E.parts(x.first).m] + ' ' + String(E.parts(x.first).y).slice(2) : ''}</span></span><span style="text-align:right"><strong class="${tone(g)}">${sgn(g)}</strong><span class="sub">${num(share, 0)} % du résultat</span></span><span style="flex-basis:100%;height:4px;border-radius:2px;background:#E3E4E8;overflow:hidden;margin-top:4px"><span style="display:block;height:4px;width:${Math.min(100, Math.abs(share)).toFixed(0)}%;background:${g >= 0 ? '#0F7A36' : '#C8261B'}"></span></span></button>`; }).join('')}</section>
<section><h2>Exposition</h2><div class="mut" style="font-size:12.5px;margin-top:-6px">Estimée d'après l'indice de chaque ETF.</div>${bar(zones, ZCOL)}
<div style="margin-top:12px">${bar(cur, { 'Euro': '#0F7A36', 'Dollar (sous-jacent)': '#2236D9' })}</div>
${top ? `<div class="mut" style="font-size:12.5px;margin-top:8px">Plus grosse ligne : ${esc(shortName(top.h))}, ${num(top.ve / tot * 100, 0)} % du portefeuille${top.ve / tot > .5 ? ' : une ligne pèse plus de la moitié.' : '.'}</div>` : ''}${xrOn() ? '<button class="link" data-a="xrOpen" style="align-self:flex-start;font-size:13px;min-height:44px">Ce que vous possédez vraiment ›</button>' : ''}</section>
<section><h2>Habitudes</h2><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
${card('Série en cours', streak + ' mois', 'avec au moins un achat')}${card('Rythme', fmt(c(perMonth)), 'investis par mois, sur 12 mois')}
${card('Ordre médian', fmt(c(med)), buys.length + ' achats au total')}${card('Frais selon la taille', small.length && big.length ? num(rate(small), 2) + ' % · ' + num(rate(big), 2) + ' %' : rate(buys) != null ? num(rate(buys), 2) + ' %' : '–', small.length && big.length ? 'ordres sous 200 € · au-dessus' : 'de frais par ordre')}
</div>${small.length && big.length && rate(small) > rate(big) * 1.3 ? '<div class="mut" style="font-size:12.5px;margin-top:6px">Vos petits ordres coûtent proportionnellement plus cher : regrouper vos achats réduirait les frais.</div>' : ''}</section>
<section><div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">Fiscalité ${y}</h2>${featOn('fisc') ? '<button class="link" data-a="fiscOpen" data-v="stats">Tout voir</button>' : ''}</div>${Object.keys(fisc).length ? Object.entries(fisc).map(([e, v]) => `<div class="row" style="min-height:44px"><span class="grow">${esc(e)}<span class="sub">${e === 'PEA' ? 'rien à déclarer tant que vous ne retirez pas' : e === 'Compte-titres' ? 'plus-values à déclarer au printemps ' + (y + 1) : 'selon l\'enveloppe'}</span></span><strong class="${tone(v)}">${sgn(v)}</strong></div>`).join('') : '<div class="mut">Aucune vente cette année.</div>'}
<div class="mut" style="font-size:12px">Une moins-value sur compte-titres s'impute sur les plus-values des 10 années suivantes.</div></section>
<section><h2>Projection</h2><div class="mut" style="font-size:12.5px;margin-top:-6px">En continuant à ${fmt(c(perMonth))} par mois. Hypothèses, pas des promesses.</div>
${[[10, 'Dans 10 ans'], [20, 'Dans 20 ans']].map(([n, l]) => `<div class="row" style="min-height:48px"><span class="grow">${l}<span class="sub">versé ${fmt(c(all.val + perMonth * 12 * n))}</span></span><span style="text-align:right"><strong>${fmt(c(proj(n, .05)))}</strong><span class="sub">à 5 %/an · ${fmt(c(proj(n, .03)))} à 3 % · ${fmt(c(proj(n, .07)))} à 7 %</span></span></div>`).join('')}</section>
<div class="mut" style="font-size:12px">Hors assurance vie, rangée dans Épargne. Cours Yahoo Finance, différés.</div></main>`;
}
/* Sélecteur de titres : tous les titres connus, y compris soldés, regroupés par compte, avec filtre instantané */
function titlePicker(act) {
  const H = S.invest.holdings, C = S.invest.cache; if (!H.length) return '<div class="mut">Aucun titre pour l\'instant.</div>';
  const R = H.map((h, k) => ({ h, k, q: E.position(h, T()).qty, e: envOf(h) })), held = R.filter(r => r.q > 0).sort((a, b) => ENVS.indexOf(a.e) - ENVS.indexOf(b.e) || String(a.h.bank || '').localeCompare(b.h.bank || '') || String(a.h.name).localeCompare(b.h.name)), gone = R.filter(r => !(r.q > 0));
  const row = r => { const c = C[r.h.sym], col = ENVCOL[r.e] || '#9A9CA3', key = norm([r.h.name, r.h.sym, envName(r.e), r.h.bank].join(' '));
    return `<button class="tl-row" data-a="${act}" data-v="${r.k}" data-tl="${esc(key)}" style="display:flex;align-items:center;gap:10px;width:100%;text-align:left;background:#fff;border:1.5px solid #E3E4E8;border-radius:14px;padding:10px 12px 10px 0;margin-top:6px;font:inherit;color:inherit;overflow:hidden;${r.q > 0 ? '' : 'opacity:.7'}">
<span style="align-self:stretch;width:5px;background:${r.q > 0 ? col : `repeating-linear-gradient(180deg,${col} 0 4px,transparent 4px 7px)`};border-radius:0 3px 3px 0;flex:none"></span>
<span style="width:34px;height:34px;border-radius:10px;background:${col}1A;color:${col};display:grid;place-items:center;font:800 11px Archivo,sans-serif;flex:none;letter-spacing:-.02em">${esc(/^(X:|0P)/.test(r.h.sym) ? String(r.h.name || '?').split(/\s+/).filter(w => /^[A-Za-zÀ-ÿ0-9]/.test(w) && !/^\(/.test(w)).slice(0, 3).map(w => w[0]).join('').toUpperCase() : r.h.sym.split('.')[0].slice(0, 5).toUpperCase())}</span>
<span class="grow" style="min-width:0"><span style="display:block;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(shortName(r.h))}</span><span class="sub">${esc(envName(r.e) || 'Sans compte')}${r.h.bank ? ' · ' + esc(r.h.bank) : ''}</span></span>
<span style="text-align:right;flex:none">${r.q > 0 ? `<strong>${num(r.q, r.q % 1 ? 3 : 0)}</strong><span class="sub">${c && c.price ? num(c.price) + ' ' + esc(c.cur || '') : 'parts'}</span>` : '<span class="sub">soldé</span>'}</span></button>`; };
  let last = '', out = '';
  held.forEach(r => { const g = envKey(r.e, r.h.bank); if (g !== last) { out += `<div class="tl-h mut" style="margin-top:12px;font-size:12px;text-transform:uppercase;letter-spacing:.06em">${esc(envName(r.e) || 'Sans compte')}${r.h.bank ? ' · ' + esc(r.h.bank) : ''}</div>`; last = g; } out += row(r); });
  if (gone.length) out += `<div class="tl-h mut" style="margin-top:14px;font-size:12px;text-transform:uppercase;letter-spacing:.06em">Déjà détenus</div>` + gone.map(row).join('');
  return `${H.length > 5 ? `<input id="tl-q" class="in" data-in="tlq" placeholder="Filtrer : nom, symbole, compte" style="text-align:left" aria-label="Filtrer les titres">` : ''}<div id="tl-list">${out}</div><div id="tl-none" class="mut" style="display:none;margin-top:8px">Aucun titre ne correspond.</div>`;
}
function tlFilter(q) { const n = norm(q); let any = false; document.querySelectorAll('#tl-list .tl-row').forEach(b => { const ok = !n || b.getAttribute('data-tl').includes(n); b.style.display = ok ? '' : 'none'; if (ok) any = true; }); document.querySelectorAll('#tl-list .tl-h').forEach(h => { h.style.display = n ? 'none' : ''; }); const z = document.getElementById('tl-none'); if (z) z.style.display = any ? 'none' : ''; }
function acctField(f) {
  const L = accountsList(), cur = envKey(f.env || '', (f.bank || '').trim()), known = L.some(a => a.k === cur), other = f.acctOther || !L.length || (!known && (f.env || f.bank));
  const envChips = `<div class="mut">Enveloppe</div><div style="display:flex;flex-wrap:wrap;gap:6px">${ENVS.map(k => `<button class="btn" style="min-height:32px;font-size:12px;padding:0 10px;${f.env === k ? `background:${ENVCOL[k]};border-color:${ENVCOL[k]};color:#fff` : ''}" data-a="formSet" data-k="env" data-v="${k}" aria-pressed="${f.env === k}">${k}</button>`).join('')}</div>`;
  return `<div class="mut">Compte</div><div style="display:flex;flex-direction:column;gap:6px">${L.map(a => `<button class="row" data-a="pickAcct" data-v="${esc(a.k)}" aria-pressed="${!other && a.k === cur}" style="min-height:48px;border:1.5px solid ${!other && a.k === cur ? ENVCOL[a.env] || '#101114' : '#E3E4E8'};border-radius:12px;padding:0 10px;gap:10px;${!other && a.k === cur ? `box-shadow:inset 4px 0 0 ${ENVCOL[a.env] || '#101114'}` : ''}">${bankBadge(a.bank, 24)}<span class="grow"><strong>${esc(envName(a.env))}</strong>${a.bank ? `<span class="mut"> · ${esc(a.bank)}</span>` : ''}</span>${!other && a.k === cur ? '<span aria-hidden="true">✓</span>' : ''}</button>`).join('')}
<button class="row" data-a="pickAcct" data-v="" style="min-height:44px;border:1.5px dashed ${other ? '#101114' : '#D9DBE1'};border-radius:12px;padding:0 10px"><span class="grow">Autre compte</span></button></div>${other ? envChips + bankField('Banque ou courtier', 'bank') : ''}`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  closeStats: () => { ui.view = null; window.scrollTo(0, 0); },
  openStats: () => { ui.view = 'stats'; ui.tab = 'invest'; ui.sheet = null; window.scrollTo(0, 0); }
});
