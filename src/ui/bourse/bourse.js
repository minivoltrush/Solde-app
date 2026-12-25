/* Bourse · écran principal : portefeuille par compte, courbe du portefeuille reconstituée jour par jour.
   Ordre de la page : la valeur, l'âge des cours et le prochain achat dans le bloc bleu, puis la courbe et les lignes, le plus haut possible ;
   ensuite l'investissement programmé (remonté devant la courbe le jour où il y a un ordre à passer), la répartition, les ordres, l'analyse.
   Dépend de : cours (bourse/cours.js), lignes et comptes, E.position (calc/engine.js), ordNext et ordToday (ordre-programme.js). */
/* mini-courbe d'une ligne. pru : votre prix d'achat, en pointillés ; au-dessus vert, en dessous rouge. Trop loin de la courbe pour tenir
   dans le cadre sans l'écraser, il n'est pas tracé et la courbe prend la couleur de votre gain. Sans prix d'achat : la tendance (up). */
function sparkline(series, up, pru, id) {
  if (!series || series.length < 2) return '';
  let mn = Math.min(...series), mx = Math.max(...series); const w = 72, h = 26, near = pru > 0 && Math.max(mx, pru) - Math.min(mn, pru) <= (mx - mn) * 2.5;
  if (near) { mn = Math.min(mn, pru); mx = Math.max(mx, pru); } else if (pru > 0) up = series[series.length - 1] >= pru;
  const d = series.map((v, k) => (k ? 'L' : 'M') + (k / (series.length - 1) * w).toFixed(1) + ' ' + (h - 2 - (v - mn) / ((mx - mn) || 1) * (h - 4)).toFixed(1)).join('');
  if (near) {
    const y = h - 2 - (pru - mn) / ((mx - mn) || 1) * (h - 4), part = (q, y0, hh, c) => `<clipPath id="sk${id}${q}"><rect y="${y0.toFixed(1)}" width="${w}" height="${Math.max(0, hh).toFixed(1)}"/></clipPath><g clip-path="url(#sk${id}${q})"><path d="${d}L${w} ${y.toFixed(1)}L0 ${y.toFixed(1)}Z" fill="${c}" fill-opacity=".14"/><path d="${d}" fill="none" stroke="${c}" stroke-width="1.6"/></g>`;
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true">${part('a', 0, y, '#0F7A36')}${part('b', y, h - y, '#C8261B')}<path d="M0 ${y.toFixed(1)}H${w}" stroke="#101114" stroke-dasharray="2 2.5"/></svg>`;
  }
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${d}" fill="none" stroke="${up ? '#0F7A36' : '#C8261B'}" stroke-width="1.6"/></svg>`;
}
/* ce que montre la mini-courbe : les clôtures gardées depuis le premier achat, un mois au moins, un an au plus (60 points), sinon le dernier
   mois reçu avec le cours ; et le prix d'achat dans la devise de cotation */
function lineSpark(h, q, k) {
  const O = (h.orders || []).filter(o => o.side === 'buy').map(o => o.i), t = T(), from = Math.max(t - 366, Math.min(t - 31, ...O)), s = isUnlisted(h) ? null : clOf(h.sym), C = s ? s.c.filter((_, n) => s.d[n] >= from) : [], st = Math.ceil(C.length / 60);
  const V = C.length > 1 ? C.filter((_, n) => (C.length - 1 - n) % st === 0) : q.series, fk = h.pruCur === 'EUR' && q.cur !== 'EUR' ? fx(q.cur) : 1;
  return sparkline(V, V && q.price >= V[0], fk ? (h.pru || E.position(h).pru) / fk : 0, k);
}
function invest() {
  if (ui.view === 'stats') return statsView();
  if (ui.view === 'xray') { if (!xrOn()) ui.view = null; else return xrView(); }
  if (ui.view === 'cible') { if (!tgOn() || !tgAccts().length) ui.view = null; else return tgView(); }
  const H = S.invest.holdings, C = S.invest.cache;
  const CI = colOn() && S.collect && S.collect.on !== false && S.collect.cat === 'invest' && S.collect.v ? S.collect : null;
  /* la collection classée en Bourse : valeur retenue (colVal, comme le patrimoine) ; sa plus-value seulement si son prix d'achat est connu */
  const CG = CI ? colGain(CI) : null, CV = CI ? colVal(CI) / 100 : 0;
  let value = CV, cost = 0, dayCh = 0, other = 0, oldest = null;
  const rows = H.map((h, k) => {
    if (h.avId) return null;
    const q = C[h.sym];
    if (!q) return { h, k, q: null };
    if (!oldest || q.t < oldest) oldest = q.t;
    const v = q.price * h.qty, g = h.pru ? (q.price - h.pru) * h.qty : null, dc = (q.price - q.prev) * h.qty;
    const L = lineEur(h, q), fk = fx(q.cur), ve = L ? L.ve : null;
    if (L) { value += ve; if (L.ce != null) cost += L.ce; dayCh += dc * fk; } else other++;
    return { h, k, q, v, ve, ce: L ? L.ce : null, ge: L ? L.ge : null, g, dc, pct: q.prev ? (q.price / q.prev - 1) * 100 : 0, gp: L ? L.gp : null };
  }).filter(Boolean);
  const cashT = cashAll(); value += cashT; if (cost) cost += cashT + (CG ? CG.cost / 100 : 0);
  const gain = value - cost - (cost && CI && !CG ? CV : 0);
  const live = rows.filter(r => E.position(r.h, T()).qty > 0), sold = rows.filter(r => !(E.position(r.h, T()).qty > 0));
  const ago = oldest ? Math.max(0, Math.round((Date.now() - oldest) / 60000)) : null;
  const lineRow = r => `<button class="row" data-a="openDetail" data-v="${r.k}"><span class="grow">${esc(shortName(r.h))}<span class="sub">${envTag(envOf(r.h))}${isUnlisted(r.h) ? 'non coté' : esc(r.h.sym)} · ${lnQty(r.h.qty)} × ${r.q ? num(r.q.price) + ' ' + esc(r.q.cur === 'EUR' ? '€' : r.q.cur) : '–'}</span></span>${r.q ? lineSpark(r.h, r.q, r.k) : ''}<span style="text-align:right;min-width:92px">${r.q ? `<strong>${S.settings.hidden ? '••••' : num(r.v) + ' ' + esc(r.q.cur === 'EUR' ? '€' : r.q.cur)}</strong>${r.q.cur !== 'EUR' && r.ve != null ? `<span class="sub">≈ ${money(Math.round(r.ve * 100))}</span>` : ''}<span class="sub ${tone(r.pct)}">${r.pct >= 0 ? '+' : '−'}${num(Math.abs(r.pct))} % jour</span>${r.ge != null ? `<span class="sub ${tone(r.ge)}">${r.ge >= 0 ? '+' : '−'}${S.settings.hidden ? '••' : num(Math.abs(r.ge))} € · ${num(Math.abs(r.gp), 1)} %</span>` : ''}` : '<span class="sub">pas de cours</span>'}</span></button>`;
  /* l'âge des cours, à droite du titre ; ce qui manque pour qu'ils soient exacts, sous les chiffres */
  const age = ui.invBusy ? 'mise à jour…' : ago === null ? (rows.length ? 'cours non chargés' : '') : ui.invOff ? 'cours ' + qtWhen(oldest) : 'cours d\'il y a ' + (ago < 60 ? Math.max(1, ago) + ' min' : Math.round(ago / 60) + ' h');
  const say = (ui.invOff && ago !== null && !ui.invBusy ? 'Cours pas encore actualisés (pas de connexion ?). ' : '') + (other ? 'Taux de change indisponible pour certaines lignes : non comptées.' : '');
  /* un ordre à passer aujourd'hui : sa carte devant la courbe ; sinon une ligne dans le bloc bleu, la carte après les lignes */
  const now = featOn('prog') && ordToday().length > 0, next = now ? '' : ordNext(), none = !live.length && !(S.invest.accounts || []).some(a => a.env !== 'Assurance vie');
  const prog = featOn('prog') ? bourseTop(now) : wrapCard() + (() => { const v = E.ops(S, S.anchor, T() + 62).filter(e => e.dest === 'bourse'); return v.length ? `<section><h2>Versements prévus</h2>${v.map(e => `<div class="row" style="min-height:36px"><span class="d">${dm(e.i)}</span><span class="grow">${esc(e.label)}</span><span class="pos">${money(-e.amount)}</span></div>`).join('')}<div class="mut" style="font-size:12px">Depuis vos opérations dirigées vers la Bourse. Indicatif.</div></section>` : ''; })();
  const guide = `<button data-a="bgOpenNew" class="wz-entry"${none ? ' style="margin:8px 0"' : ''}><span class="wz-ico" aria-hidden="true">+</span><span class="grow" style="text-align:left">Ajouter un compte avec le guide<span class="sub">PEA, compte-titres, PER, assurance vie</span></span><span class="mut" aria-hidden="true">›</span></button>`;
  return `<main class="page">${tabTop('Investissement')}
<div class="bleed blue" style="padding:18px${next ? ' 18px 5px' : ''}"><div class="mut" style="display:flex;justify-content:space-between;align-items:baseline;gap:10px"><span>Valeur du portefeuille</span><span style="font-size:12px;text-align:right">${age}</span></div><div class="num" style="font-size:64px;margin:4px 0 8px">${money(Math.round(value * 100))}</div>
${cost ? `<span class="badge ${gain >= 0 ? 'up' : 'down'}">${gnE(gain)} · ${num(Math.abs(gain / (cost - cashT) * 100), 1)} %</span> ` : ''}${H.length && value ? `<span class="badge ${dayCh >= 0 ? 'up' : 'down'}">Jour ${gnE(dayCh)}</span>` : ''}${say ? `<div class="mut" style="margin-top:12px;font-size:12px">${say}</div>` : ''}${next}</div>
${ui.invError ? `<div class="warn">${esc(ui.invError)}</div>` : ''}
${divCard()}${now ? prog : ''}
${rows.length ? `<section><div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">Évolution</h2><div class="segs" style="border:0">${[['1mo', '1M'], ['6mo', '6M'], ['ytd', 'YTD'], ['1y', '1A'], ['5y', '5A']].map(([k, l]) => `<button class="seg${(ui.pfRange || '6mo') === k ? ' on' : ''}" data-a="pfRange" data-v="${k}" style="padding:0 8px">${l}</button>`).join('')}</div></div>${pfChart()}</section>` : ''}
<section style="gap:6px"><div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">Lignes</h2><button class="btn" data-a="refresh">Actualiser</button></div>${none ? guide : ''}
<div>${live.length ? (() => { const acc = r => envOf(r.h) + '|' + (r.h.bank || ''), keys = [...new Set(live.map(acc))], sorted = live.slice().sort((a, b) => ENVS.indexOf(envOf(a.h)) - ENVS.indexOf(envOf(b.h)) || String(a.h.bank || '').localeCompare(b.h.bank || '')); const metaOn = true; return sorted.map((r, n, arr) => { if ((keys.length < 2 && !metaOn) || (n && acc(arr[n - 1]) === acc(r))) return lineRow(r); const e = envOf(r.h), cs = cashOfEnv(e, r.h.bank), grp = arr.filter(x => acc(x) === acc(r)), v = grp.reduce((t, x) => t + (x.ve || 0), 0) + cs, c0 = grp.reduce((t, x) => t + (x.ce || 0), 0), c = c0 ? c0 + cs : 0, g = c ? v - c : null; return `<button ${r.h.acc ? `data-a="openAcct" data-v="${esc(r.h.acc)}"` : 'disabled'} style="display:flex;width:100%;text-align:left;background:none;border:0;border-bottom:2px solid ${ENVCOL[e] || '#9A9CA3'};font:inherit;color:inherit;align-items:center;gap:10px;margin-top:${n ? 16 : 4}px;padding:6px 0">${bankBadge(r.h.bank, 26)}<span class="grow"><strong>${esc(envName(e))}</strong>${r.h.bank ? `<span class="mut"> · ${esc(r.h.bank)}</span>` : ''}${envSub(e, r.h.bank) ? `<span class="sub">${esc(envSub(e, r.h.bank))}${cs ? ' · <span class="cash">' + money(Math.round(cs * 100)) + ' d\'espèces</span>' : ''}</span>` : cs ? `<span class="sub"><span class="cash">${money(Math.round(cs * 100))} d'espèces</span></span>` : BG[e] ? '<span class="sub">compléter le compte ›</span>' : ''}</span><span style="text-align:right"><strong>${money(Math.round(v * 100))}</strong>${c ? `<span class="sub ${tone(v - c)}">${gnE(v - c)} · ${num(Math.abs((v - c) / (c - cs) * 100), 1)} %</span>` : ''}</span></button>` + lineRow(r); }).join(''); })() : '<div class="mut">Ajoutez un ETF ou une action avec +. Cherchez par nom, symbole ou ISIN.</div>'}${(S.invest.accounts || []).filter(a => a.env !== 'Assurance vie' && !live.some(r => r.h.acc === a.id)).map(a => { const e = a.env, b = a.bank || ''; return `<button data-a="openAcct" data-v="${esc(a.id)}" style="display:flex;width:100%;text-align:left;background:none;border:0;border-bottom:2px solid ${ENVCOL[e] || '#9A9CA3'};font:inherit;color:inherit;align-items:center;gap:10px;margin-top:16px;padding:6px 0">${bankBadge(b, 26)}<span class="grow"><strong>${esc(envName(e))}</strong>${b ? `<span class="mut"> · ${esc(b)}</span>` : ''}${envSub(e, b) ? `<span class="sub">${esc(envSub(e, b))}</span>` : ''}</span></button><button class="row" data-a="envAdd" data-v="${esc(e)}" data-k="${esc(b)}" style="min-height:44px"><span class="grow mut">Aucune ligne pour l'instant</span><span class="link">Ajouter</span></button>`; }).join('')}${CI ? colHead(CI, true) : ''}${sold.length ? `<button class="link" data-a="toggleSold" style="margin-top:14px;align-self:flex-start">${ui.showSold ? 'Masquer' : 'Voir'} les titres soldés (${sold.length})</button>${ui.showSold ? sold.map(r => { const p = E.position(r.h, T()), re = p.realE != null ? p.realE : p.real; return `<button class="row" data-a="openDetail" data-v="${r.k}" style="opacity:.75"><span class="grow">${esc(r.h.name || r.h.sym)}<span class="sub">${envTag(envOf(r.h))}${isUnlisted(r.h) ? 'non coté' : esc(r.h.sym)} · soldé le ${dm((r.h.orders || []).reduce((m, o) => Math.max(m, o.i), 0))}</span></span><span style="text-align:right"><span class="sub">réalisé</span><strong class="${tone(re)}">${gnE(re)}</strong></span></button>`; }).join('') : ''}` : ''}</div></section>
${now ? '' : prog}
${(() => { const PAL = PART_PAL, vs = rows.filter(r => r.ve != null && r.ve > 0).sort((a, b) => b.ve - a.ve); if (vs.length < 2 || !value) return ''; return `<section><h2>Répartition</h2><div style="display:flex;height:14px;border-radius:7px;overflow:hidden">${vs.map((r, n) => `<span style="width:${(r.ve / value * 100).toFixed(2)}%;background:${PAL[n % 7]}"></span>`).join('')}</div><div style="display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:8px;font-size:12.5px">${vs.map((r, n) => `<span><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${PAL[n % 7]};margin-right:5px"></span>${esc(shortName(r.h))} ${num(r.ve / value * 100, 0)} %</span>`).join('')}</div>${tgRow()}</section>`; })()}
${(() => { const all = []; H.forEach((h, k) => { if (!h.avId) (h.orders || []).forEach(o => all.push({ o, h, k })); }); all.sort((a, b) => b.o.i - a.o.i); const shown = ui.allOrders ? all : all.slice(0, 4); return H.length ? `<section><div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">Ordres</h2><button class="btn pri" data-a="newOrder" data-v="">Passer un ordre</button></div>${all.length ? orderRows(shown) + (all.length > 4 ? `<button class="link" data-a="allOrders" style="align-self:flex-start;margin-top:6px">${ui.allOrders ? 'Réduire' : 'Voir les ' + all.length + ' ordres'}</button>` : '') : '<div class="mut">Ajoutez vos achats et ventes datés : la courbe et les plus-values deviennent exactes. Prix inconnu ? Laissez-le vide, l\'app prend le cours de clôture du jour.</div>'}</section>` : ''; })()}
${aiBourseCard()}
${xrRow()}${investStats()}
${none ? '' : guide}
<div class="mut" style="font-size:12px">Cours issus de Yahoo Finance, source non officielle, à titre d'information, différés${rows.some(r => r.q && r.q.cur !== 'EUR') ? ' ; lignes hors euro converties au taux du jour' : ''}. Le portefeuille n'entre pas dans le reste à vivre.</div>
${H.some(h => !isUnlisted(h) && !h.avId) ? `<button class="link mut" data-a="clForce" style="align-self:flex-start;font-size:12px;min-height:44px;font-weight:500"${ui.invBusy ? ' disabled' : ''}>Forcer la mise à jour des cours</button>` : ''}</main>`;
}
function pfChart() {
  const rg = ui.pfRange || '6mo', d = loadPf(rg);
  if (d.busy) return '<div class="mut" style="height:150px">Chargement…</div>';
  const warn = d.failed && d.failed.length ? `<div class="warn" style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span>Courbe incomplète : ${esc(d.failed.join(', '))} n'a pas chargé.</span><button class="btn" data-a="pfRetry">Réessayer</button></div>` : '';
  if (!d.pts || d.pts.length < 2) return warn + `<div class="mut" style="height:40px">${BR ? 'Pas assez de données.' : 'La courbe se charge dans l\'app Android.'}</div>`;
  const envs = [...new Set(d.pts.flatMap(p => Object.keys(p[3] || {})))].filter(e => e && d.pts.some(p => (p[3] || {})[e] > 0)), fe = envs.includes(ui.pfEnv) ? ui.pfEnv : '';
  const dated = S.invest.holdings.some(h => h.orders && h.orders.length);
  let P = d.pts.map(p => ({ t: E.toDay(p[0]), v: fe ? (p[3] || {})[fe] || 0 : p[1], b: dated ? (fe ? ((p[4] || {})[fe] || 0) : p[2]) : null }));
  const k0 = P.findIndex(p => p.v > 0); if (k0 > 0) P = P.slice(k0); if (P.length < 2) return warn + '<div class="mut">Pas encore de valeur sur cette période.</div>';
  const last = P[P.length - 1], chP = P[0].v ? (last.v / P[0].v - 1) * 100 : 0, up = last.v >= (dated ? last.b : P[0].v);
  const chips = envs.length > 1 ? `<div style="display:flex;gap:6px;flex-wrap:wrap">${[''].concat(envs).map(e => `<button class="btn" data-a="pfEnv" data-v="${esc(e)}" style="min-height:30px;font-size:12px;padding:0 10px;${fe === e ? `background:${e ? ENVCOL[e] : '#101114'};border-color:${e ? ENVCOL[e] : '#101114'};color:#fff` : ''}">${e ? esc(envName(e)) : 'Tout'}</button>`).join('')}</div>` : '<span></span>';
  /* le gain se lit en haut de la page, une seule fois : sous la courbe, la légende donne le versé ; des ventes le réduisent (E.investedE), la légende le dit */
  const pct = !!S.settings.pfPct, out = dated && S.invest.holdings.some(h => !h.avId && (!fe || envOf(h) === fe) && (h.orders || []).some(o => o.side === 'sell')), leg = x => `<div class="mut pf-leg">${x}</div>`;
  return warn + `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">${chips}${unitPill('pfPct', pct, 'Courbes de la Bourse en pourcentage')}</div>` + scrubChart('pf', P, { H: 150, up: pct ? undefined : up, label: pct ? 'Gain en pourcentage' : 'Évolution du portefeuille', rel: pct, ms: pfMs(P) }) + msCard('pf') + clNote() + leg(!dated ? `<span><b class="${tone(chP)}">${chP >= 0 ? '+' : '−'}${num(Math.abs(chP))} %</b> sur la période, avec vos quantités actuelles : ajoutez vos ordres datés pour une courbe exacte.</span>` :
    pct ? `<span>La plus-value en % de ce que vous avez versé à chaque date${out ? ', ventes comprises' : ''} ; ligne 0 % : le versé.</span>` : `<span>Trait plein : la valeur</span><span>pointillés : le versé${out ? ', ventes déduites' : ''}, <b>${money(Math.round(last.b * 100))}</b></span>`);
}
/* la mesure d'une courbe d'argent placé (P : { t, v, b versé ou null }, en euros) : sa variation, dont ce qui a été versé et ce que les cours ont apporté */
function pfMs(P) {
  const D = (a, b) => { const d = Math.round((P[b].v - P[a].v) * 100), put = P[a].b == null || P[b].b == null ? null : Math.round((P[b].b - P[a].b) * 100); return { d, put, won: put == null ? d : d - put }; };
  return { val: msEur(P), col: (a, b) => D(a, b).won < 0 ? '#C8261B' : '#0F7A36', body: (a, b) => { const x = D(a, b); return x.put == null ? '' : msGain(x.put, x.won); } };
}
/* courbe du portefeuille sur une période, lue dans les clôtures gardées (bourse/clotures.js) : tout de suite, sans réseau ;
   refaite quand elles se complètent (clSync vide ui.pfs). Sans série pour un titre, la synchronisation est lancée et la courbe attend. */
function loadPf(range) {
  ui.pfs = ui.pfs || {}; if (ui.pfs[range]) return ui.pfs[range];
  const syms = clSyms(), miss = syms.filter(s => !clOf(s) && !(ui.clFail || []).includes(s));
  if (miss.length) { clSync(false); return ui.pfs[range] = { range, busy: true }; }
  if (!clRun && syms.some(s => clOf(s) && Date.now() - clOf(s).t > 3600000 && !(ui.clFail || []).includes(s))) setTimeout(() => clSync(false), 0);
  const t = T(), from = pfFrom(range, t), series = [], failed = [];
  for (const h of S.invest.holdings) {
    if (isUnlisted(h) || h.avId) continue;
    const s = clOf(h.sym); if (!s) { failed.push(h.sym); continue; }
    const fk = fx(s.cur); if (fk == null) { failed.push(h.sym + ' (change)'); continue; }
    /* avant sa première clôture de la période, un titre vaut sa dernière clôture d'avant (ou la première de la période) */
    const k0 = s.d.findIndex(d => d >= from), k = k0 < 0 ? s.d.length : k0;
    series.push({ h, fk, env: envOf(h), s, k, last: s.c[k ? k - 1 : 0] });
  }
  let days = [...new Set(series.flatMap(x => x.s.d.slice(x.k)))].sort((a, b) => a - b);
  if (range === '5y') days = days.filter((d, k) => k === days.length - 1 || E.weekMon(days[k + 1]) !== E.weekMon(d));
  const out = [], man = S.invest.holdings.filter(h => isUnlisted(h) && !h.avId && fx(h.unlisted.cur || 'EUR') != null), inc = series.map(x => x.h).concat(man);
  const fkOf = h => { const q = S.invest.cache[h.sym]; return q ? fx(q.cur) : 1; };
  days.forEach(di => {
    const e = {}; let v = 0;
    series.forEach(x => { while (x.k < x.s.d.length && x.s.d[x.k] <= di) { x.last = x.s.c[x.k]; x.k++; } const val = x.last * E.position(x.h, di).qty * x.fk; v += val; e[x.env] = (e[x.env] || 0) + val; });
    man.forEach(h => { const val = E.position(h, di).qty * h.unlisted.price * fx(h.unlisted.cur || 'EUR'), en = envOf(h); v += val; e[en] = (e[en] || 0) + val; });
    const ie = {}, av = {}, ai = {}; inc.forEach(h => { const en = envOf(h), iv = E.position(h, di, fkOf(h)).investedE; ie[en] = (ie[en] || 0) + iv; if (h.acc) ai[h.acc] = (ai[h.acc] || 0) + iv; });
    series.forEach(x => { if (x.h.acc) av[x.h.acc] = (av[x.h.acc] || 0) + x.last * E.position(x.h, di).qty * x.fk; }); man.forEach(h => { if (h.acc) av[h.acc] = (av[h.acc] || 0) + E.position(h, di).qty * h.unlisted.price * fx(h.unlisted.cur || 'EUR'); });
    out.push([E.iso(di), v, inc.reduce((tt, h) => tt + E.position(h, di, fkOf(h)).investedE, 0), e, ie, av, ai]);
  });
  return ui.pfs[range] = { range, busy: false, pts: out, failed };
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  toggleSold: () => { ui.showSold = !ui.showSold; },
  pfRange: v => { ui.pfRange = v; },
  pfEnv: v => { ui.pfEnv = v; },
  pfRetry: () => { ui.clFail = []; ui.pfs = {}; },
  refresh: () => { refresh(true); return true; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  pfPct: el => { S.settings.pfPct = el.checked; save(); return render(); }
});
