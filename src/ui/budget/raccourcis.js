/* Budget · « Fonctionnalités », tout en bas de l'onglet : des raccourcis vers des outils rangés ailleurs dans l'app (accueil, bouton « + », Prévisionnel,
   Épargne, Patrimoine), dans les mêmes vignettes que « Regarder de plus près » (apercus.js).
   Dépend de : buTile, buTiles, apSvg (budget/apercus.js), E.summary, wifState (solde/etsi.js), etNewOk (solde/etaler.js), E.sprDays (calc/etaler.js), wiOn, wiNow,
   wiIco (envies/envies.js), dortData (epargne/dort.js), patriData, ntData, ntOn, ntTotal (patrimoine/), yrOn, yrData, ylAny (patrimoine/annee.js), blE (solde/bilan.js).
   Règles : un raccourci ouvre l'outil lui-même, jamais une page intermédiaire, et le retour ramène à Budget ; le dessin vient de vraies données, en pointillés
   s'il n'y en a pas encore ; un outil coupé dans Fonctions optionnelles, ou qui n'a rien à montrer, n'y est pas. Rien ici de ce que la page montre déjà au-dessus.
   « Et si le marché chutait ? » n'y est pas exprès : son entrée reste la dernière carte de la Bourse. */
const raDash = (x, y, w, h, r) => `<rect x="${x + .6}" y="${y + .6}" width="${(w - 1.2).toFixed(1)}" height="${(h - 1.2).toFixed(1)}" rx="${r}" fill="none" stroke="#B9BCC5" stroke-width="1.2" stroke-dasharray="3 2"/>`;
/* des parts côte à côte, larges comme leur montant : [montant, couleur] ; to : la valeur que représente toute la largeur */
function raBar(L, y, h, to) {
  const P = L.filter(p => p[0] > 0), sum = to || P.reduce((s, p) => s + p[0], 0), W = 144 - 2 * Math.max(0, P.length - 1); let x = 0;
  return P.map(([v, c]) => { const w = Math.max(2, v / sum * W), r = `<rect x="${x.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="${h}" rx="${Math.min(4, w / 2).toFixed(1)}" fill="${c}"/>`; x += w + 2; return r; }).join('');
}
/* « Et si… ? » : le solde prévu sur deux paies ; en pointillés, l'hypothèse en cours si on en a laissé une */
function raWif() {
  const t = T(), s = E.summary(S, t), x0 = Math.max(t, S.anchor), x1 = s.x2, ok = ui.wif ? wifState() : null, V = [s.P.v].concat(ok && ok.ok.length ? [E.summary(ok.n, t).P.v] : []), A = [0]; for (let i = x0; i <= x1; i++) V.forEach(v => A.push(v[i]));
  const lo = Math.min(...A), hi = Math.max(...A), X = i => (1 + (i - x0) / (x1 - x0 + 1) * 143).toFixed(1), Y = v => (3 + (hi - v) / Math.max(1, hi - lo) * 38).toFixed(1), step = v => { let d = ''; for (let i = x0; i <= x1; i++) d += (d ? 'V' : 'M' + X(i) + ' ') + Y(v[i]) + 'H' + X(i + 1); return d; };
  return apSvg(`<path d="${step(V[0])}V${Y(0)}H1Z" fill="#2236D9" fill-opacity=".1"/><path d="M1 ${Y(0)}H144" stroke="#D9DBE1" stroke-width="1.2"/><path d="${step(V[0])}" fill="none" stroke="#2236D9" stroke-width="2" stroke-linejoin="round"/>${V[1] ? `<path d="${step(V[1])}" fill="none" stroke="#101114" stroke-width="1.4" stroke-dasharray="3 2"/>` : ''}`, 146, 44);
}
/* la dernière dépense étalée : une case par jour, pleine quand le jour est passé ; aucune encore : une semaine vide */
function raEt() {
  const t = T(), x = (S.spr || []).slice().sort((a, b) => b.i - a.i)[0], D = x ? E.sprDays(S, x) : [], n = D.length || 7, w = (144 - 3 * (n - 1)) / n;
  return apSvg(Array.from({ length: n }, (_, k) => { const a = k * (w + 3); return D.length ? `<rect x="${a.toFixed(1)}" y="11" width="${w.toFixed(1)}" height="22" rx="${Math.min(4, w / 2).toFixed(1)}" fill="#2236D9" fill-opacity="${D[k].i <= t ? 1 : .22}"/>` : raDash(a, 11, w, 22, 4); }).join(''), 146, 44);
}
/* les envies, trois au plus, chacune à sa date sur un fil qui part d'aujourd'hui (plus pâle : hors de portée d'ici un an) ; aucune encore : un rond vide */
function raWi(L) {
  const line = x => `<path d="M4 22H${x}" stroke="#D9DBE1" stroke-width="2" stroke-linecap="round"/><circle cx="4" cy="22" r="3.5" fill="#2236D9"/>`; if (!L.length) return apSvg(line(118) + '<circle cx="131" cy="22" r="12" fill="none" stroke="#B9BCC5" stroke-width="1.2" stroke-dasharray="3 2"/>', 146, 44);
  const t = T(), P = L.slice(0, 3), n = P.length, far = Math.max(1, ...P.map(x => (x.due == null ? t : x.due) - t)), X = P.map(x => x.due == null ? 131 : Math.max(28, (x.due - t) / far * 131)); for (let k = n - 1, m = 131; k >= 0; k--) { X[k] = Math.min(X[k], m); m = X[k] - 32; }
  return apSvg(line(131) + P.map((x, k) => `<circle cx="${X[k].toFixed(1)}" cy="22" r="14" fill="#F4F5F7"/><text x="${X[k].toFixed(1)}" y="28" font-size="17" text-anchor="middle"${x.due == null ? ' opacity=".45"' : ''}>${wiIco(x.e)}</text>`).join(''), 146, 44);
}
/* un virement : des comptes vers l'épargne et la Bourse (ou le deuxième compte), des blocs hauts comme leurs montants (racine carrée : le petit se voit) */
function raMove(a, b, c) {
  const top = Math.sqrt(Math.max(a, b, 1)), h = v => Math.max(6, Math.sqrt(Math.max(0, v)) / top * 38), bl = (x, v, f) => `<rect x="${x}" y="${(41 - h(v)).toFixed(1)}" width="38" height="${h(v).toFixed(1)}" rx="${Math.min(5, h(v) / 2).toFixed(1)}" fill="${f}"/>`;
  return apSvg(bl(0, a, '#2236D9') + bl(106, b, c) + '<path d="M48 28H95M88 21.5L95.5 28L88 34.5" fill="none" stroke="#101114" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>', 146, 44);
}
/* l'argent qui dort : le solde des derniers cycles, et dessous ce qui n'a jamais servi ; le matelas en clair */
function raDort(D) {
  const C = D.sl.cycles.slice().reverse(), n = C.reduce((s, c) => s + c.end - c.start + 1, 0), fl = Math.max(0, D.sl.floor), mat = Math.min(D.mat, fl), hi = Math.max(1, D.mat, ...C.map(c => c.max)), Y = v => (43 - Math.max(0, v) / hi * 40).toFixed(1); let o = 0;
  const L = C.map(c => { const X = i => ((o + i - c.start) / n * 144).toFixed(1), d = c.pts.map((p, k) => (k ? 'H' + X(p.i) + 'V' : 'M' + X(p.i) + ' ') + Y(p.v)).join('') + 'H' + X(c.end + 1); o += c.end - c.start + 1; return `<path d="${d}" fill="none" stroke="#575A63" stroke-width="1.4" stroke-linejoin="round"/>`; });
  return apSvg(`<rect x="0" y="${Y(mat)}" width="144" height="${(Y(0) - Y(mat)).toFixed(1)}" fill="#E3E4E8"/>${fl > mat ? `<rect x="0" y="${Y(fl)}" width="144" height="${(Y(mat) - Y(fl)).toFixed(1)}" fill="#2236D9"/>` : ''}${L.join('')}`, 146, 44);
}
/* ce que vous avez, une part par famille ; avec des biens ou des dettes, dessous, ce qui est dû (gris) et ce qui est à vous (bleu) */
function raPatri(D) {
  if (ntOn()) { const N = ntData(D), top = Math.max(N.H, N.O, 1); return apSvg(raBar(N.have.map(x => [x.v, x.c]), 7, 13, top) + raBar([[N.O, '#B9BCC5'], [N.net, '#2236D9']], 25, 13, top), 146, 44); }
  return apSvg(raBar([[D.liv.reduce((s, x) => s + x.v, 0), '#0F7A36'], [D.pea.v, PAMBER], [D.col, '#C2428A'], [D.cpt, '#7D89EC']], 12, 20), 146, 44);
}
/* l'année : le patrimoine fin de mois par fin de mois ; sinon les douze mois, ceux qui sont passés en bleu */
function raYear(Y, t) {
  const V = Y.on && !Y.wait ? Y.B.tot : [], hi = Math.max(1, ...V); if (V.length > 2) { const w = 144 / V.length; return apSvg(V.map((v, k) => { const h = Math.max(2, Math.max(0, v) / hi * 38); return `<rect x="${(k * w).toFixed(1)}" y="${(42 - h).toFixed(1)}" width="${(w - 2.5).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="#0F7A36" fill-opacity="${(.3 + .7 * (k + 1) / V.length).toFixed(2)}"/>`; }).join(''), 146, 44); }
  const m = E.parts(t).y > Y.y ? 11 : E.parts(t).m; return apSvg(MOIS_L.map((_, k) => `<rect x="${(k % 6 * 24.4).toFixed(1)}" y="${k < 6 ? 3 : 24}" width="22" height="17" rx="4" fill="${k <= m ? '#2236D9' : '#E3E4E8'}" fill-opacity="${k <= m ? (.4 + k * .05).toFixed(2) : 1}"/>`).join(''), 146, 44);
}
function budShort() {
  const t = T(), out = [], add = (...x) => out.push(buTile(...x)); if (!S.banks.length || !hasLog()) return '';
  add('wifOpen', '', 'Et si… ?', 'essayer une dépense', raWif());
  if (etNewOk()) add('etNew', '', 'Étaler une dépense', 'sur plusieurs jours, BETA', raEt());
  if (wiOn()) { const L = wiNow(), x = L[0]; add(...(x ? ['sub', 'trips'] : ['wiNew', '']), 'Envies', x ? esc(x.e.name.length > 22 ? x.e.name.slice(0, 21) + '…' : x.e.name) + (x.due == null ? '' : x.due <= t ? ', dès maintenant' : ', le\u00a0' + dm(x.due)) : 'un achat qui peut attendre', raWi(L)); }
  const D = patriData(), put = D.liv.reduce((s, x) => s + x.v, 0) + D.pea.v, B = S.banks.filter(b => E.counted(b)), has = D.liv.length || (S.invest.accounts || []).length;
  if (has || B.length > 1) add('moveNew', '', 'Faire un virement', 'entre vos comptes', has ? raMove(E.total(S), put, '#0F7A36') : raMove(B[0].balance, B.slice(1).reduce((s, b) => s + b.balance, 0), '#7D89EC'));
  if (featOn('dort')) { const X = dortData(); if (X) add('dortOpen', '', 'L\'argent qui dort', X.dz ? blE(X.dz) + ' sur votre compte' : 'rien de trop sur le compte', raDort(X)); }
  if (D.liv.length || S.invest.holdings.length || D.col || bdHas()) add('view', 'patri', 'Patrimoine', money(ntTotal(D)), raPatri(D));
  if (yrOn() && E.yearFresh(t)) { let Y = null; try { Y = yrData(E.yearOf(t)); } catch (e) {} if (Y && (Y.on || ylAny(Y.y))) add('yrOpen', Y.y, 'Votre année ' + Y.y, 'le récap en cartes', raYear(Y, t)); }
  return buTiles('Fonctionnalités', out);
}
