/* Patrimoine · les blocs (vue ui.view = 'blocs') : ce que vous possédez aujourd'hui, un bloc par compte, livret, enveloppe et collection,
   surface proportionnelle au montant ; la Bourse peut s'ouvrir ligne par ligne (ui.bkBy = 'line'). Toucher un bloc le nomme et le chiffre
   (ui.bkSel), avec le lien vers son écran.
   Dépend de : E.blocks (calc/mosaique.js), patriData (patrimoine.js), lineEur, shortName, acctCash (bourse/), blE (solde/bilan.js).
   Règle : les montants sont ceux de Patrimoine, rien n'est recalculé ; un montant trop petit pour un bloc lisible (BK_MIN pixels de côté) est en
   ligne dessous (bkSmall), à toucher aussi ; un compte à découvert n'a pas de surface, il est dit sous la mosaïque. */
const BK_G = { cpt: ['Comptes', '#2236D9'], liv: ['Livrets', '#0F7A36'], inv: ['Bourse', '#E0A100'], col: ['Collection', '#C2428A'] };
function bkItems(D, by) {
  const L = []; if (!D.p.noCpt) { const sent = E.sentOut(S, T()); S.banks.filter(E.counted).forEach((b, k) => L.push({ id: 'c' + k, g: 'cpt', l: b.name, sub: isWallet(b) ? 'carte prépayée' : 'compte courant', v: (b.balance || 0) - (k ? 0 : sent), a: 'histBank', k: b.name })); }
  D.liv.forEach(x => L.push({ id: 's' + x.a.id, g: 'liv', l: x.label, sub: (x.a.bank ? x.a.bank + ' · ' : '') + num(x.r) + ' %', v: x.v, a: 'openSaving', k: S.savings.indexOf(x.a) }));
  if (by === 'line') {
    S.invest.holdings.forEach((h, k) => { if (h.avId) return; const q = lineEur(h, S.invest.cache[h.sym]); if (q) L.push({ id: 'h' + k, g: 'inv', l: shortName(h), sub: envName(envOf(h)) || 'Bourse', v: Math.round(q.ve * 100), a: 'openDetail', k }); });
    (S.invest.accounts || []).forEach(a => { const c = acctCash(a); if (c) L.push({ id: 'e' + a.id, g: 'inv', l: 'Espèces ' + envName(a.env), sub: a.bank || '', v: Math.round(c * 100), a: 'openAcct', k: a.id }); });
  } else D.pea.envs.forEach(x => { const A2 = (S.invest.accounts || []).filter(a => a.env === x.env); L.push({ id: 'i' + x.env, g: 'inv', l: envName(x.env) || 'Bourse', sub: x.n + ' ligne' + (x.n > 1 ? 's' : ''), v: x.v, a: A2.length === 1 ? 'openAcct' : 'tab', k: A2.length === 1 ? A2[0].id : 'invest' }); });
  if (D.col) L.push({ id: 'col', g: 'col', l: 'Collection', sub: S.collect.src || 'valeur saisie', v: D.col, a: 'openCollect', k: '' });
  return L;
}
const BK_MIN = 26;
const bkPct = p => p < 1 ? 'moins de 1 %' : num(p, p < 10 ? 1 : 0) + ' %';
/* la mosaïque : nom et montant là où ils tiennent (largeur w et hauteur h de la boîte, en pixels), le reste se lit au toucher */
function bkMosaic(B, by, w, h, sel) {
  return `<div class="bk-mos${sel ? ' has' : ''}" style="height:${h}px">${B.rects.map(r => { const o = by[r.id], pw = r.w * w, ph = r.h * h, big = pw > 64 && ph > 53, pct = ph > 69, mid = pw > 44 && ph > 25, rd = Math.min(8, pw / 4, ph / 4).toFixed(1);
    return `<button class="bk-b g-${r.g}${sel === r.id ? ' on' : ''}" data-a="bkPick" data-v="${esc(r.id)}" style="left:${(r.x * 100).toFixed(2)}%;top:${(r.y * 100).toFixed(2)}%;width:${(r.w * 100).toFixed(2)}%;height:${(r.h * 100).toFixed(2)}%" title="${esc(o.l)} : ${blE(o.v)}" aria-label="${esc(o.l)}, ${blE(o.v)}, ${bkPct(r.p)}"><span style="border-radius:${rd}px${!mid ? ';padding:0' : ph > 36 ? '' : ';padding:4px 10px'}">${mid ? `<b>${esc(o.l)}</b>` : ''}${big ? `<em>${blE(o.v)}</em>${pct ? `<small>${bkPct(r.p)}</small>` : ''}` : ''}</span></button>`; }).join('')}</div>`;
}
const bkMini = B => `<svg class="bk-mini" viewBox="0 0 56 44" aria-hidden="true">${B.rects.map(r => `<rect x="${(r.x * 56 + .6).toFixed(1)}" y="${(r.y * 44 + .6).toFixed(1)}" width="${Math.max(.4, r.w * 56 - 1.2).toFixed(1)}" height="${Math.max(.4, r.h * 44 - 1.2).toFixed(1)}" rx="1.5" fill="${BK_G[r.g][1]}"/>`).join('')}</svg>`;
/* l'entrée, sous le total de Patrimoine */
function blocsCard(D) {
  const B = E.blocks(bkItems(D), 56 / 44); if (B.rects.length < 2) return ''; const g = B.groups[0];
  return `<button class="dt-card bk-card" data-a="blocsGo">${bkMini(B)}<span class="grow"><span class="dt-k">En blocs</span><strong>Ce que vous possédez</strong><span class="sub">${BK_G[g.id][0]} : ${bkPct(g.v / B.tot * 100)} du total</span></span><span class="mut" aria-hidden="true">›</span></button>`;
}
/* les montants sans bloc : trop petits, ou à découvert */
function bkSmall(B, ix, neg) {
  if (!B.small.length && !neg.length) return '';
  const row = (o, g, p) => `<button class="row bk-sm" data-a="${o.a}" data-v="${esc(o.k)}"><i style="background:${BK_G[g][1]}"></i><span class="grow">${esc(o.l)}</span><b>${blE(o.v)}</b><span>${p}</span></button>`;
  return `<div class="bk-sl"><div class="dt-k">${B.small.length ? 'Trop petits pour un bloc' : 'À découvert'}</div>${B.small.map(r => row(ix[r.id], r.g, bkPct(r.p))).join('')}${neg.map(o => row(o, o.g, 'à découvert')).join('')}</div>`;
}
function blocsView() {
  const D = patriData(), by = ui.bkBy === 'line' && S.invest.holdings.some(h => !h.avId) ? 'line' : 'acct', L = bkItems(D, by), W = 350, H = 400, B = E.blocks(L, W / H, BK_MIN / H), ix = {}; L.forEach(o => { ix[o.id] = o; });
  const sel = B.rects.find(r => r.id === ui.bkSel) || null, o = sel && ix[sel.id], neg = L.filter(x => x.v < 0), back = '<button class="link" data-a="view" data-v="patri" style="align-self:flex-start">‹ Patrimoine</button>';
  if (!B.rects.length) return `<main class="page">${back}<h1>En blocs</h1><div class="mut">Rien à montrer pour l'instant : ajoutez un compte, un livret ou une ligne de Bourse.</div></main>`;
  const read = o ? `<div class="bk-rd"><i style="background:${BK_G[sel.g][1]}"></i><span class="grow"><b>${esc(o.l)}</b><span class="sub">${esc(o.sub)}</span></span><span class="bk-am"><b>${blE(o.v)}</b><span class="sub">${bkPct(sel.p)}</span></span><button class="btn" data-a="${o.a}" data-v="${esc(o.k)}">Ouvrir</button></div>`
    : `<div class="bk-rd"><span class="grow mut">Touchez un bloc pour le lire.</span></div>`;
  return `<main class="page bk">${back}<div><div class="dt-k">En blocs, au ${dm(T())}</div><div class="num" style="font-size:52px;line-height:1.05">${blE(B.tot)}</div></div>
${S.invest.holdings.some(h => !h.avId) ? `<div class="segs">${[['acct', 'Par compte'], ['line', 'Bourse par ligne']].map(([k, l]) => `<button class="seg${by === k ? ' on' : ''}" data-a="bkBy" data-v="${k}" aria-pressed="${by === k}">${l}</button>`).join('')}</div>` : ''}
${bkMosaic(B, ix, W, H, sel && sel.id)}${read}
<div class="bk-lg">${B.groups.map(g => `<div><i style="background:${BK_G[g.id][1]}"></i><span class="grow">${BK_G[g.id][0]}</span><b>${blE(g.v)}</b><span>${bkPct(g.v / B.tot * 100)}</span></div>`).join('')}</div>${bkSmall(B, ix, neg)}</main>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  blocsGo: () => { ui.view = 'blocs'; ui.tab = 'home'; ui.sheet = null; ui.bkSel = null; window.scrollTo(0, 0); },
  bkBy: v => { ui.bkBy = v; ui.bkSel = null; },
  bkPick: v => { ui.bkSel = ui.bkSel === v ? null : v; }
});
