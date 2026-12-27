/* Bourse · « Ce que vous possédez vraiment » (BETA, option settings.xray, coupée d'office) : à travers vos fonds indiciels, les
   entreprises, les pays et les secteurs que vous détenez, en euros. Vue ui.view = 'xray' (onglet Bourse) ; une ligne sur la page Bourse,
   un lien sous l'exposition d'En chiffres.
   Dépend de : E.xray, E.XR_DATE (calc/xray.js), E.squarify (calc/annee.js), lineEur, shortName (bourse/lignes.js), blE, blW (solde/bilan.js).
   Règle : la table est embarquée, des ordres de grandeur des indices ; l'écran le dit, sans réseau. Lignes cotées et non cotées
   détenues aujourd'hui, au cours connu. */
const xrOn = () => S.settings.xray === true;
function xrData() {
  const L = S.invest.holdings.filter(h => !h.avId && E.position(h, T()).qty > 0).map(h => { const q = S.invest.cache[h.sym], e = lineEur(h, q); return e && e.ve > 0 ? { sym: h.sym, name: h.name || h.sym, short: shortName(h), v: Math.round(e.ve * 100) } : null; }).filter(Boolean);
  const X = E.xray(L); X.lines = L; return X;
}
const xrDe = n => (/^[aeiouyéèh]/i.test(n) && !/^HSBC/.test(n) ? 'd\'' : 'de ') + n;
const xrPct = (v, t) => t ? num(v / t * 100, v / t < .1 ? 1 : 0) + ' %' : '–';
/* la phrase d'ouverture : la plus grosse ligne indicielle et ses trois premières entreprises */
function xrLead(X) {
  const R = X.rest.slice().sort((a, b) => (X.lines.find(l => l.sym === b.sym) || {}).v - (X.lines.find(l => l.sym === a.sym) || {}).v)[0];
  if (!R) return X.cos.length ? 'Vos lignes sont des actions détenues en direct : aucun fonds à regarder au travers.' : '';
  const ln = X.lines.find(l => l.sym === R.sym), top = X.cos.map(c => ({ c, w: c.via.find(w => w.sym === R.sym) })).filter(x => x.w).sort((a, b) => b.w.v - a.w.v).slice(0, 3);
  const items = top.map(x => `<b>${blE(x.w.v)}</b> ${esc(xrDe(x.c.l))}`);
  const nm = ln.short.toLowerCase().includes(R.idx.toLowerCase()) ? esc(ln.short) : `${esc(ln.short)} (${esc(R.idx)})`;
  return `Via votre ${nm}, vous possédez ${items.slice(0, -1).join(', ')}${items.length > 1 ? ' et ' : ''}${items[items.length - 1]}.`;
}
/* la mosaïque : les principales entreprises seules, surface ∝ euros ; au-dessus, leur part du portefeuille face au reste des indices
   et aux lignes non reconnues */
function xrMosaic(X) {
  const AR = 1.4, C = X.cos.slice(0, 12), cv = C.reduce((s, c) => s + c.v, 0), rest = X.tot - cv - X.unknown.reduce((s, u) => s + u.v, 0), unk = X.tot - cv - rest;
  const n = X.rest.reduce((s, r) => Math.max(s, r.n), 0), P = v => (v / X.tot * 100).toFixed(2) + '%';
  const split = `<div class="xr-split" role="img" aria-label="Ces ${C.length} entreprises : ${xrPct(cv, X.tot)} du portefeuille"><i class="co" style="width:${P(cv)}"></i><i class="rest" style="width:${P(rest)}"></i>${unk > 0 ? `<i class="unk" style="width:${P(unk)}"></i>` : ''}</div>
<div class="xr-leg"><span><i class="co"></i>ces ${C.length} entreprises · ${xrPct(cv, X.tot)}</span>${rest > 0 ? `<span><i class="rest"></i>le reste${n ? ', ' + num(n, 0) + ' entreprises et plus' : ''} · ${xrPct(rest, X.tot)}</span>` : ''}${unk > 0 ? `<span><i class="unk"></i>non reconnu · ${xrPct(unk, X.tot)}</span>` : ''}</div>`;
  if (!C.length) return split;
  const by = {}; C.forEach(c => { by[c.id] = c; });
  return `<div class="xr-mos" style="aspect-ratio:${AR}">${E.squarify(C.map(c => ({ id: c.id, v: c.v })), 0, 0, AR, 1).map((r, k) => { const o = by[r.id], w = r.w / AR * 100, h = r.h * 100, big = w > 20 && h > 15, mid = w > 12 && h > 9;
    return `<div class="xr-b${k < 3 ? '' : k < 7 ? ' b2' : ' b3'}" style="left:${(r.x / AR * 100).toFixed(2)}%;top:${(r.y * 100).toFixed(2)}%;width:${w.toFixed(2)}%;height:${h.toFixed(2)}%" title="${esc(o.l)} : ${blE(o.v)}">${mid ? `<span class="xr-n">${esc(o.l)}</span>` : ''}${big ? `<span class="xr-v">${blE(o.v)}</span>` : ''}</div>`; }).join('')}</div>${split}`;
}
/* une liste en barres (pays, secteurs) : 7 rangs, le reste dans « Autres », « Non classé » à la fin */
function xrBars(L, tot) {
  const nc = L.find(x => x.l === 'Non classé'), body = L.filter(x => x !== nc), top = body.slice(0, 7), more = body.slice(7).reduce((s, x) => s + x.v, 0);
  const R = top.map(x => x.l === 'Autres' && more ? { l: 'Autres', v: x.v + more } : x); if (more && !top.some(x => x.l === 'Autres')) R.push({ l: 'Autres', v: more }); if (nc) R.push(nc);
  const mx = Math.max(...R.map(x => x.v), 1);
  return R.map(x => `<div class="xr-r"><span class="xr-l">${esc(x.l)}</span><span class="xr-t"><i style="width:${(x.v / mx * 100).toFixed(1)}%"${x.l === 'Non classé' || x.l === 'Autres' ? ' class="gr"' : ''}></i></span><span class="xr-p">${xrPct(x.v, tot)}</span><span class="xr-e">${blE(x.v)}</span></div>`).join('');
}
function xrView() {
  const X = xrData(), back = backLink() + '<h1>Ce que vous possédez vraiment <span class="beta">BETA</span></h1>';
  if (!X.tot && S.invest.holdings.length) return `<main class="page">${back}<div class="mut">Vos lignes de Bourse n'ont pas encore de cours : revenez ici une fois connecté.</div></main>`;
  if (!X.tot) return `<main class="page">${back}<div class="mut">Ajoutez une ligne de Bourse, un ETF qui suit le MSCI World par exemple : vous verrez ici les entreprises, les pays et les secteurs qu'il contient, en euros.</div></main>`;
  const ov = X.overlap.slice(0, 6), wh = w => w.direct ? 'en direct' : w.idx;
  return `<main class="page">${back}
<p class="xr-lead">${xrLead(X)}</p>
<section>${xrMosaic(X)}<div class="mut" style="font-size:12.5px;margin-top:6px">Chaque bloc pèse ce que vous détenez de l'entreprise, toutes lignes confondues.</div></section>
${ov.length ? `<section><h2>Plusieurs fois dans votre portefeuille</h2>${ov.map(c => `<div class="row" style="min-height:52px"><span class="grow">${esc(c.l)}<span class="sub">${c.via.map(w => esc(wh(w))).join(' · ')}</span></span><strong>${blE(c.v)}</strong></div>`).join('')}<div class="mut" style="font-size:12.5px;margin-top:4px">Vos fonds se recouvrent : une même entreprise y revient, son poids s'additionne.</div></section>` : ''}
<section><h2>Pays</h2>${xrBars(X.pays, X.tot)}</section>
<section><h2>Secteurs</h2>${xrBars(X.sect, X.tot)}</section>
${X.idx.length ? `<section><h2>Indices suivis</h2>${X.idx.map(i => { const I = E.XR_IDX[i.k], t10 = Object.values(I.top).reduce((s, p) => s + p, 0); return `<div class="row" style="min-height:52px"><span class="grow">${esc(i.l)}<span class="sub">environ ${num(I.n, 0)} entreprises · les 10 premières : ${num(t10, 0)} %</span></span><strong>${blE(i.v)}</strong></div>`; }).join('')}</section>` : ''}
${X.unknown.length ? `<section><h2>Non reconnues</h2><div class="mut" style="font-size:13px">${X.unknown.map(u => esc(u.name)).join(', ')} : comptées en « Non classé ». Seuls les ETF des grands indices (MSCI World, S&amp;P 500, Nasdaq-100, émergents, STOXX Europe 600, CAC 40) et une quarantaine de grandes actions sont connus.</div></section>` : ''}
${blW('D\'où viennent ces chiffres', `<div class="bl-sub">Une table embarquée dans l'app, sans connexion : les ordres de grandeur des indices (${E.XR_DATE}), leurs 10 premières entreprises, leurs pays et leurs secteurs. Ce n'est pas la composition exacte de votre fonds : un ETF éligible au PEA suit son indice par un contrat d'échange, un fonds ESG en écarte une partie, et les poids bougent chaque jour. Pour le détail, la fiche de l'émetteur fait foi. La table se met à jour avec les versions de l'app.</div>`)}</main>`;
}
/* la ligne de la page Bourse */
function xrRow() {
  if (!xrOn() || !S.invest.holdings.some(h => !h.avId)) return '';
  const X = xrData(), top = X.cos.slice(0, 3).map(c => c.l);
  return `<button class="row" data-a="xrOpen" style="min-height:56px;gap:12px"><span class="hd-ico" aria-hidden="true">◫</span><span class="grow">Ce que vous possédez vraiment <span class="beta">BETA</span><span class="sub">${top.length ? esc(top.join(', ')) + '… à travers vos lignes' : 'Les entreprises de vos fonds, en euros'}</span></span><span class="mut">›</span></button>`;
}
Object.assign(A, {
  xrOpen: () => { ui.view = 'xray'; ui.tab = 'invest'; ui.sheet = null; window.scrollTo(0, 0); }
});
