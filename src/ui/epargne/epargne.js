/* Épargne · écran principal : livrets de l'année, plusieurs années, totaux, barres et tableau des intérêts.
   Dépend de : E.savingOps, E.savingAt, E.interest, E.rateAt (calc/engine.js).
   Règle : l'épargne n'entre jamais dans le reste à vivre. */
const YEAR = () => E.parts(T()).y, YEND = () => E.monthDay(YEAR(), 11, 31);
/* Épargne sur plusieurs années : année affichée (ui.svY : année ou 'all') */
const svYears = () => { const ys = (S.savings || []).map(a => a.start ? E.parts(a.start.i).y : YEAR()), y0 = Math.min(YEAR(), ...ys); const out = []; for (let y = y0; y <= YEAR(); y++) out.push(y); return out; };
/* période : une année, les 3 dernières années ou tout ; ui.svP = 'year' | '3y' | 'all', ui.svY = année choisie */
const svSel = () => { const Y = svYears(), P = ui.svP || 'year'; if (Y.length > 1 && (P === 'all' || (P === '3y' && Y.length > 3))) return P; return ui.svY && Y.includes(ui.svY) ? ui.svY : YEAR(); };
const svRange = () => { const v = svSel(); return v === 'all' || v === '3y'; };
const svY = () => svRange() ? YEAR() : svSel();
const svRangeYears = () => svYears().filter(y => svSel() !== '3y' || y >= YEAR() - 2);
/* année passée dont tous les intérêts ont été comptés (livret sans impôt) : le montant versé remplace le calcul */
const intReal = (a, y, it, list, ty) => { const p = y < YEAR() && !ty.tax ? E.intPaid(a, E.monthDay(y, 0, 1), E.monthDay(y, 11, 31), list) : null; return p && p.full ? Object.assign({}, it, { total: p.a, acquired: p.a }) : it; };
function accInfoY(a, y) { const t = T(), end = E.monthDay(y, 11, 31), list = E.savingOps(S, a, Math.max(YEND(), end)), ty = E.SAVING_TYPES[a.type] || E.SAVING_TYPES.autre, at = Math.min(t, end); return { list, ty, v: E.savingAt(a, at, list), it: intReal(a, y, E.interest(a, y, t, list), list, ty), r: E.rateAt(a, at), label: a.name || ty.label, at, past: y < YEAR() }; }
/* Une ligne par année pour un livret : solde au 31 déc. (ou aujourd'hui), variation nette, intérêts, taux moyen */
function svYearRows(a) { const out = []; svYears().forEach(y => { if (a.start && y < E.parts(a.start.i).y) return; const x = accInfoY(a, y), prev = E.savingAt(a, E.monthDay(y - 1, 11, 31), x.list), avg = x.it.rows.reduce((t, q) => t + q.bal, 0) / 24; out.push({ y, v: x.v, net: x.v - prev - E.intIn(a, E.monthDay(y, 0, 1), x.at, x.list), int: x.it.total, acq: x.it.acquired, rate: avg > 0 ? x.it.total / avg * 100 : null, cur: y === YEAR() }); }); return out; }
/* Solde et intérêts cumulés sur la période choisie (3 ans ou tout), même présentation que l'année */
function svSpanChart(L) {
  const t = T(), first = Math.min(...L.map(a => a.start ? a.start.i : t)), yrs = svRangeYears(), d0 = Math.max(first, E.monthDay(yrs[0], 0, 1)), d1 = YEND(); if (!(d1 - d0 > 40)) return '';
  const lists = L.map(a => accInfoY(a, YEAR()).list), bal = []; for (let d = d0; d <= d1; d++) bal.push(L.reduce((s2, a, k) => s2 + E.savingAt(a, d, lists[k]), 0));
  const rows = []; let cum = 0; yrs.forEach(y => { const its = L.map((a, k) => E.interest(a, y, t, lists[k])); for (let q = 0; q < 24; q++) { const r0 = its[0].rows[q]; if (r0.e < d0) continue; cum += its.reduce((s2, it) => s2 + it.rows[q].int, 0); rows.push({ s: r0.s, cum }); } });
  if (!rows.length) return '';
  return dualChart(bal, rows, [], null, { d0, d1 }, svPaid(L, lists));
}
function svSegs() {
  const Y = svYears(); if (Y.length < 2) return ''; const v = svSel(), P = svRange() ? v : 'year';
  const top = [['year', 'Une année'], ...(Y.length > 3 ? [['3y', '3 ans']] : []), ['all', 'Tout']];
  return `<div class="segs" style="margin-bottom:2px">${top.map(([k, l]) => `<button class="seg${P === k ? ' on' : ''}" data-a="svPeriod" data-v="${k}" aria-pressed="${P === k}">${l}</button>`).join('')}</div>${P === 'year' ? `<div class="hf-row" style="margin:6px 0 2px">${Y.map(y => `<button class="hf${v === y ? ' on' : ''}" data-a="svYear" data-v="${y}">${y}</button>`).join('')}</div>` : ''}`;
}
/* Barres d'intérêts par année */
function svBars(R) { const W = 340, H = 96, max = Math.max(1, ...R.map(r => r.int)), bw = Math.min(46, W / R.length - 12); return `<svg viewBox="0 0 ${W} ${H + 16}" style="width:100%;height:${H + 16}px;display:block" role="img" aria-label="Intérêts par année">${R.map((r, k) => { const x = (k + .5) * W / R.length - bw / 2, h = Math.max(2, r.int / max * (H - 18)); return `<rect x="${x.toFixed(1)}" y="${(H - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="${r.cur ? '#9BD3AE' : '#0F7A36'}"/><text x="${(x + bw / 2).toFixed(1)}" y="${(H - h - 4).toFixed(1)}" font-size="10" text-anchor="middle" fill="#101114">${S.settings.hidden ? '••' : Math.round(r.int / 100).toLocaleString('fr-FR') + ' €'}</text><text x="${(x + bw / 2).toFixed(1)}" y="${H + 12}" font-size="10.5" text-anchor="middle" fill="#575A63">${r.y}</text>`; }).join('')}</svg>`; }
function svTable(R) { return `<div class="sy-row sy-h"><span>Année</span><span>Solde</span><span>Variation</span><span>Intérêts</span><span>Taux moyen</span></div>${R.slice().reverse().map(r => `<div class="sy-row"><span>${r.y}${r.cur ? '<small>en cours</small>' : ''}</span><span>${money(r.v)}${r.cur ? '' : '<small>au 31 déc.</small>'}</span><span class="${r.net ? tone(r.net) : ''}">${signed(r.net)}</span><span class="up">+${money(r.int)}${r.cur ? '<small>estimés</small>' : ''}</span><span>${r.rate != null ? num(r.rate, 2) + ' %' : '–'}</span></div>`).join('')}`; }
function accInfo(a) { const t = T(), list = E.savingOps(S, a, YEND()), ty = E.SAVING_TYPES[a.type] || E.SAVING_TYPES.autre; return { list, ty, v: E.savingAt(a, t, list), it: E.interest(a, YEAR(), t, list), r: E.rateAt(a, t), label: a.name || ty.label }; }
function savings() {
  if (ui.bd) { const p = bdPage(); if (p) return p; }
  const L = S.savings || [], SEL = svSel(), y = svY(), past = !svRange() && y < YEAR(), CC = colOn() && S.collect && S.collect.on !== false && S.collect.cat === 'savings' && S.collect.v ? S.collect : null; let tot = CC ? colVal(CC) : 0, intY = 0, intAcq = 0;
  const rows = L.map((a, k) => { const x = accInfoY(a, y), uc = a.type === 'av' && !past ? avUcOf(a.id).reduce((t, z) => t + ucVal(z.h), 0) : 0; tot += x.v + uc; intY += x.it.total; intAcq += x.it.acquired; return Object.assign(x, { a, k, uc }); });
  const RY = svRangeYears(), ALLR = svRange() ? L.map(a => svYearRows(a).filter(r => RY.includes(r.y))) : null, byY = ALLR ? RY.map(yy => { const rs = ALLR.map(R => R.find(r => r.y === yy)).filter(Boolean); return { y: yy, v: rs.reduce((t, r) => t + r.v, 0), net: rs.reduce((t, r) => t + r.net, 0), int: rs.reduce((t, r) => t + r.int, 0), rate: (() => { const iv = rs.reduce((t, r) => t + (r.rate != null ? r.int : 0), 0), bv = rs.reduce((t, r) => t + (r.rate ? r.int / r.rate * 100 : 0), 0); return bv ? iv / bv * 100 : null; })(), cur: yy === YEAR() }; }).filter(r => r.v || r.int) : null;
  /* sous le total, la même suite quelle que soit la période : les cartes, puis le choix de la période, qui ne bouge pas sous le doigt */
  const seg = svSegs(), under = intCard() + savTop() + (seg ? `<div${svYears().length < 4 ? ' class="sv-per"' : ''}>${seg}</div>` : '');
  if (ALLR) { const intAll = byY.reduce((t, r) => t + (r.cur ? 0 : r.int), 0), intCur = (byY.find(r => r.cur) || {}).int || 0, dep = L.reduce((t, a) => t + (a.start ? a.start.v : 0), 0) + L.reduce((t, a) => { const x = accInfoY(a, YEAR()); return t + x.list.filter(o => o.i <= T() && o.i >= (a.start ? a.start.i : 0)).reduce((u, o) => u + (o.bal != null ? 0 : o.amount), 0); }, 0);
    return `<main class="page">${tabTop('Épargne')}
<div class="bleed blue" style="padding:18px"><div class="mut">${SEL === '3y' ? 'Votre épargne, ' + RY[0] + ' à ' + YEAR() : 'Votre épargne depuis l\'ouverture de vos livrets'}</div><div class="num" style="font-size:64px;margin:4px 0 8px">${money(tot)}</div><span class="badge up">+${S.settings.hidden ? '••' : fmt(intAll + intCur)} d'intérêts depuis ${RY[0]}</span><div class="mut" style="margin-top:10px;font-size:12px">${money(intAll)} déjà versés les années précédentes, ${money(intCur)} estimés pour ${YEAR()}.</div></div>
${under}<section><h2>Solde et intérêts${SEL === '3y' ? ' sur 3 ans' : ' depuis l\'ouverture'}</h2>${svSpanChart(L)}<div class="mut" style="font-size:12px">Même axe des dates, une échelle par courbe. Zone grise : à venir d'ici le 31 décembre.</div></section>
<section><h2>Intérêts par année</h2>${svBars(byY)}</section>
<section><h2>Année par année</h2>${svTable(byY)}<div class="mut" style="font-size:12px">Solde au 31 décembre, variation nette (versements moins retraits), intérêts de l'année et taux moyen obtenu sur le solde réellement placé, quinzaine par quinzaine.</div></section>
<div>${L.map((a, k) => { const R = ALLR[k], tI = R.reduce((t, r) => t + r.int, 0); return `<button class="row" data-a="openSaving" data-v="${k}" style="padding:10px 0;gap:12px">${bankBadge(a.bank)}<span class="grow">${esc(a.name || (E.SAVING_TYPES[a.type] || {}).label || 'Livret')}<span class="sub">depuis ${a.start ? MOIS_L[E.parts(a.start.i).m] + ' ' + E.parts(a.start.i).y : '–'} · ${(() => { const n = YEAR() - (a.start ? E.parts(a.start.i).y : YEAR()) + 1; return n + ' an' + (n > 1 ? 's' : ''); })()}</span></span><span style="text-align:right"><strong>${money(R.length ? R[R.length - 1].v : 0)}</strong><span class="sub up">+${money(tI)} d'intérêts${SEL === '3y' ? ' sur 3 ans' : ''}</span></span></button>`; }).join('')}</div>
${bdSection()}<div class="mut" style="font-size:12px">Touchez un livret pour son historique année par année.</div></main>`; }
  return `<main class="page">${tabTop('Épargne')}
<div class="bleed blue" style="padding:18px"><div class="mut">${past ? 'Votre épargne au 31 décembre ' + y : 'Total de votre épargne'}${CC && !past ? ', collection comprise' : ''}</div><div class="num" style="font-size:64px;margin:4px 0 8px">${money(tot)}</div>
${L.length ? `<span class="badge up">+${S.settings.hidden ? '••' : fmt(intY).replace(' €', ' €')} d'intérêts en ${y}</span><div class="mut" style="margin-top:10px;font-size:12px">${past ? 'Versés le 31 décembre ' + y + '.' : 'Dont ' + money(intAcq) + ' acquis à ce jour, ' + (v => v ? money(v) + ' déjà versés.' : 'versés le 31 décembre.')(rows.reduce((s, x) => s + E.intIn(x.a, E.monthDay(y, 0, 1), x.at, x.list), 0))}</div>` : '<div class="mut">Livret A, LDDS, LEP, Livret Jeune : ajoutez-les avec +.</div>'}</div>
${under}${(() => { const nOps = rows.reduce((t, x) => t + x.list.filter(o => E.parts(o.i).y === y).length, 0); if (rows.length < 1 || nOps < 3) return ''; const bal = rows.map(x => yearBalance(x.a, x.list, y)).reduce((t, b) => t.map((v, k) => v + b[k])); const cum = rows[0].it.rows.map((q, k) => ({ s: q.s, cum: rows.reduce((t, x) => t + x.it.rows[k].cum, 0) })); return `<section><h2>Tous les livrets en ${y}</h2>${dualChart(bal, cum, [], y, null, svPaid(rows.map(x => x.a), rows.map(x => x.list)))}<div class="mut" style="font-size:12px">Même axe des dates, une échelle par courbe. Zone grise : à venir.</div></section>`; })()}
${CC && !past ? colCard(CC) : ''}${S.settings.real && rows.length && !past ? realMatch(rows, tot - (CC ? colVal(CC) : 0)) : ''}
<div>${rows.map(({ a, k, v, it, ty, r, label, uc }) => `<button class="row" data-a="openSaving" data-v="${k}" style="flex-wrap:wrap;padding:10px 0;gap:12px">${bankBadge(a.bank)}<span class="grow">${esc(label)}<span class="sub">${esc(a.bank || 'Banque non renseignée')} · ${uc ? 'fonds € ' + num(r) + ' % + UC' : num(r) + ' %'}${syMini(a)}</span></span><span style="text-align:right"><strong>${money(v + uc)}</strong><span class="sub up">+${money(it.total)} en ${y}</span></span>${ty.cap ? `<span style="flex-basis:100%;display:flex;align-items:center;gap:8px;margin-top:6px"><span style="flex:1;height:6px;border-radius:3px;background:#E3E4E8;overflow:hidden"><span style="display:block;height:6px;width:${Math.min(100, v / ty.cap * 100).toFixed(1)}%;background:${v >= ty.cap ? '#0F7A36' : '#2236D9'}"></span></span><span class="sub" style="white-space:nowrap">${v >= ty.cap ? 'plafond atteint' : money(ty.cap - v) + ' avant le plafond'}</span></span>` : ''}</button>`).join('')}</div>
${past ? '' : bdSection() + projSection()}${moveJournal('', 5) || `<button class="row" data-a="moveNew" data-v="" style="min-height:52px"><span class="grow">Faire un virement<span class="sub">Entre vos comptes courants, livrets et comptes de Bourse</span></span><span class="mut">›</span></button>`}
<div class="mut" style="font-size:12px">Touchez un livret pour ses opérations, ses taux et le détail des intérêts. Barème officiel à jour au 1er août 2026. L'épargne n'entre pas dans le reste à vivre.</div></main>`;
}
/* actions de cet écran (data-a) */
/* la place du haut de la page, en carrousel (socle/carrousel.js) : « Votre année » d'abord en décembre et en janvier (patrimoine/annee.js) ;
   puis un versement à valider passe devant ; sinon l'argent qui dort quand il propose un virement (après la paie, temporaire) ; sinon
   l'épargne programmée */
function savTop() {
  const due = featOn('prog') && E.progDue(S, T()).some(o => o.kind === 'sav'), D = featOn('dort') && !due ? dortData() : null, P = ['prog', progCard('sav')], R = ['dort', dortCard()];
  return carousel('savings', [['annee', yrCard()]].concat(D && D.amt && D.acc ? [R, P] : [P, R]));
}
Object.assign(A, {
  svYear: v => { ui.svY = Number(v); ui.svP = 'year'; },
  svPeriod: v => { ui.svP = v; }
});
