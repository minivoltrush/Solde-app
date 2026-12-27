/* Budget · « Fonctionnalités », tout en bas de l'onglet : des raccourcis vers ce qui est rangé ailleurs dans l'app, en trois groupes, « Récaps », « Voir
   autrement », « Essayer, préparer », dans les mêmes vignettes que « Regarder de plus près » (apercus.js) ; une grande carte bleue en tête du premier.
   Dépend de : buTile, apSvg (budget/apercus.js), E.summary, wifState (solde/etsi.js), etNewOk (solde/etaler.js), E.sprDays (calc/etaler.js), wiOn, wiNow, wiIco
   (envies/envies.js), dortData (epargne/dort.js), projInfo (epargne/projets.js), patriData, ntData, ntOn, ntTotal, bkItems (patrimoine/), yrOn, yrData, ylAny
   (patrimoine/annee.js), E.tripRecap, vgFilm (previsionnel/recap.js), wrapData (bourse/semaine.js), chSum (bourse/chute.js), xrData (bourse/xray.js), tgAccts
   (bourse/cible.js), ageData (historique/age.js), E.ravSteps, ravNow (solde/composer.js), E.cycleCurves, weekDays, blE (solde/bilan.js).
   Règles : un raccourci ouvre l'outil lui-même, jamais une page intermédiaire, et le retour ramène à Budget ; le dessin vient de vraies données, en pointillés
   s'il n'y en a pas encore ; un outil coupé dans Fonctions optionnelles, ou qui n'a rien à montrer, n'y est pas : la dernière ligne nomme ceux qui sont encore à
   activer. Rien ici de ce que la page montre déjà au-dessus. */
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
  return apSvg(line(131) + P.map((x, k) => `<circle cx="${X[k].toFixed(1)}" cy="22" r="14" fill="#F4F5F7"/><text x="${X[k].toFixed(1)}" y="28" font-size="17" class="ra-em" text-anchor="middle"${x.due == null ? ' opacity=".45"' : ''}>${wiIco(x.e)}</text>`).join(''), 146, 44);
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
function raYear(Y, t, big) {
  const V = Y.on && !Y.wait ? Y.B.tot : [], hi = Math.max(1, ...V); if (V.length > 2) { const w = 144 / V.length; return apSvg(V.map((v, k) => { const h = Math.max(2, Math.max(0, v) / hi * 38); return `<rect x="${(k * w).toFixed(1)}" y="${(42 - h).toFixed(1)}" width="${(w - 2.5).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${big ? '#fff' : '#0F7A36'}" fill-opacity="${(.3 + .7 * (k + 1) / V.length).toFixed(2)}"/>`; }).join(''), 146, 44); }
  const m = E.parts(t).y > Y.y ? 11 : E.parts(t).m; return apSvg(MOIS_L.map((_, k) => `<rect x="${(k % 6 * 24.4).toFixed(1)}" y="${k < 6 ? 3 : 24}" width="22" height="17" rx="4" fill="${big ? '#fff' : k <= m ? '#2236D9' : '#E3E4E8'}" fill-opacity="${k <= m ? (.4 + k * .05).toFixed(2) : big ? .2 : 1}"/>`).join(''), 146, 44);
}
/* un projet terminé : une barre par jour, la vie courante en ardoise, le noté dessus en bleu, et le bouton de lecture du film */
function raFilm(C, hi) {
  const P = C.steps, n = P.length, top = Math.max(1, ...P.map(s => s.v)), w = Math.min(26, 106 / n), g = w > 4 ? 2.5 : .6, r = (x, y, h, c, o) => h > .3 ? `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(w - g).toFixed(1)}" height="${h.toFixed(1)}" rx="${Math.min(3, h / 2, w / 4).toFixed(1)}" fill="${c}" fill-opacity="${o}"/>` : '';
  return apSvg(P.map((s, k) => { const a = Math.max(0, s.life + s.est) / top * 40, b = Math.max(0, s.noted) / top * 40; return r(k * w, 43 - a, a, hi ? '#fff' : '#575A63', hi ? .45 : 1) + r(k * w, 43 - a - b, b, hi ? '#fff' : '#2236D9', 1); }).join('') + `<path d="M0 43.4H${(n * w).toFixed(1)}" stroke="${hi ? '#fff' : '#D9DBE1'}" stroke-opacity="${hi ? .4 : 1}" stroke-width="1.2"/><circle cx="130" cy="22" r="13" fill="${hi ? '#fff' : '#2236D9'}"/><path d="M126.4 16v12l9.6-6z" fill="${hi ? '#2236D9' : '#fff'}"/>`, 146, 44);
}
/* la semaine en Bourse : une barre par séance, au-dessus ou au-dessous du zéro */
function raWeek(w) {
  const V = w.days.map(d => d.future ? 0 : d.pct || 0), hi = Math.max(0, ...V), lo = Math.min(0, ...V), k = 38 / Math.max(.01, hi - lo), z = 3 + hi * k;
  return apSvg(`<path d="M0 ${z.toFixed(1)}H144" stroke="#D9DBE1" stroke-width="1.2"/>` + w.days.map((d, j) => { const h = Math.max(1.5, Math.abs(V[j]) * k), x = j * 29 + 3; return d.future ? `<circle cx="${x + 11}" cy="${z.toFixed(1)}" r="2.2" fill="#B9BCC5"/>` : `<rect x="${x}" y="${(V[j] >= 0 ? z - h : z).toFixed(1)}" width="22" height="${h.toFixed(1)}" rx="${Math.min(4, h / 2).toFixed(1)}" fill="${V[j] >= 0 ? '#0F7A36' : '#C8261B'}"/>`; }).join(''), 146, 44);
}
/* un cycle terminé : son solde, jour après jour, jusqu'à la veille de la paie */
function raCyc(c) {
  const P = c.pts, n = c.end - c.start + 1, V = P.map(p => p.v).concat(0), hi = Math.max(...V), lo = Math.min(...V), X = d => (1 + d / n * 138).toFixed(1), Y = v => (4 + (hi - v) / Math.max(1, hi - lo) * 37).toFixed(1), z = P[P.length - 1];
  const d = P.map((p, k) => (k ? 'H' + X(p.d) + 'V' : 'M' + X(p.d) + ' ') + Y(p.v)).join('') + 'H' + X(z.d + 1);
  return apSvg(`<path d="${d}V${Y(0)}H${X(P[0].d)}Z" fill="#2236D9" fill-opacity=".1"/><path d="M1 ${Y(0)}H144" stroke="#D9DBE1" stroke-width="1.2"/><path d="${d}" fill="none" stroke="#2236D9" stroke-width="2" stroke-linejoin="round"/><circle cx="${X(z.d + 1)}" cy="${Y(z.v)}" r="3.4" fill="#2236D9"/>`, 146, 44);
}
/* le ticket : ce que chaque jour de la semaine a coûté, sur un papier dentelé */
function raTick(we) {
  const D = weekDays(we - 6, 7), top = Math.max(1, ...D.map(d => d.spent || 0)); let seed = we, x = 104, code = ''; while (x < 134) { seed = (seed * 1103515245 + 12345) % 2147483648; const w = 1 + seed % 3; code += `<rect x="${x}" y="8" width="${w}" height="24" fill="#101114"/>`; x += w + 1 + (seed >> 4) % 2; }
  return apSvg(`<path d="M2 1H142V38${'l-3.5 4l-3.5 -4'.repeat(20)}Z" fill="#fff" stroke="#B9BCC5" stroke-width="1.2" stroke-linejoin="round"/>${D.map((d, k) => { const h = d.cov > 0 ? Math.max(1.5, Math.max(0, d.spent) / top * 24) : 1.5; return `<rect x="${12 + k * 12}" y="${(32 - h).toFixed(1)}" width="8" height="${h.toFixed(1)}" rx="1" fill="${d.cov > 0 ? '#101114' : '#D9DBE1'}"/>`; }).join('')}${code}`, 146, 44);
}
/* le patrimoine en blocs, le même que sa page */
const raBloc = B => apSvg(B.rects.map(r => `<rect x="${(r.x * 144 + .7).toFixed(1)}" y="${(r.y * 44 + .7).toFixed(1)}" width="${Math.max(.5, r.w * 144 - 1.4).toFixed(1)}" height="${Math.max(.5, r.h * 44 - 1.4).toFixed(1)}" rx="2.5" fill="${BK_G[r.g][1]}"/>`).join(''), 146, 44);
/* le reste à vivre pas à pas : du solde au chiffre affiché ; les huit plus grosses étapes à leur place, les autres réunies avant la fin */
function raCas(X) {
  const R = E.ravSteps(S, T()), L = R.ops.map(e => e.amount).concat(R.saving ? -R.saving : [], R.res ? -R.res : [], R.later ? -R.later : [], X.v - R.rav || []), cut = L.map(Math.abs).sort((a, b) => b - a)[7] || 0, K = L.filter(v => v && Math.abs(v) >= cut).slice(0, 8), rest = X.v - R.base - K.reduce((s, v) => s + v, 0); if (rest) K.push(rest);
  let run = R.base; const B = [[0, run, '#575A63']].concat(K.map(v => { const a = run; run += v; return [a, run, v < 0 ? '#C8261B' : '#0F7A36']; }), [[0, X.v, '#2236D9']]), V = B.flatMap(b => [b[0], b[1]]), hi = Math.max(...V), lo = Math.min(...V), Y = v => 2 + (hi - v) / Math.max(1, hi - lo) * 40, w = 144 / B.length;
  return apSvg(`<path d="M0 ${Y(0).toFixed(1)}H144" stroke="#D9DBE1" stroke-width="1.2"/>` + B.map(([a, b, c], k) => `<rect x="${(k * w).toFixed(1)}" y="${Math.min(Y(a), Y(b)).toFixed(1)}" width="${(w - 2.5).toFixed(1)}" height="${Math.max(1.5, Math.abs(Y(a) - Y(b))).toFixed(1)}" rx="1.5" fill="${c}"/>`).join(''), 146, 44);
}
/* les entreprises derrière les fonds : les douze premières, larges comme leur part */
const raEtf = X => apSvg(E.squarify(X.cos.slice(0, 12).map(c => ({ id: c.id, v: c.v })), 0, 0, 144, 44).map((r, k) => `<rect x="${(r.x + .7).toFixed(1)}" y="${(r.y + .7).toFixed(1)}" width="${Math.max(.5, r.w - 1.4).toFixed(1)}" height="${Math.max(.5, r.h - 1.4).toFixed(1)}" rx="2.5" fill="#2236D9" fill-opacity="${k < 3 ? 1 : k < 7 ? .6 : .32}"/>`).join(''), 146, 44);
/* l'âge de l'argent : du jour où il est arrivé à aujourd'hui, un trait par paie */
function raAge(M) {
  const t = T(), span = Math.max(45, M.age + 12), X = i => Math.max(4, 140 - (t - i) / span * 136).toFixed(1);
  return apSvg(`<path d="M4 22H140" stroke="#E3E4E8" stroke-width="8" stroke-linecap="round"/><path d="M${X(M.from)} 22H140" stroke="#2236D9" stroke-width="8" stroke-linecap="round"/>${M.pays.filter(p => p > t - span && p <= t).map(p => `<path d="M${X(p)} 9V35" stroke="#0F7A36" stroke-width="2" stroke-linecap="round"/>`).join('')}`, 146, 44);
}
/* une crise puis la remontée : ce que vaut la Bourse, comparé à tout ce qu'on y a mis, jusqu'à ce que la perte soit rattrapée */
function raChute(X) {
  const { c, D, n, m } = X, N = Math.max(c.d + 6, Math.min(n == null ? E.CR_SEE : Math.round(n * 1.12), 600)), L = E.crPath({ v: D.v, month: m }, c, N).map(q => q[0] / q[1] - 1), lo = Math.min(...L, -.01), hi = Math.max(...L, .02), Y = v => (3 + (hi - v) / (hi - lo) * 38).toFixed(1), p = (a, b) => L.slice(a, b + 1).map((v, k) => ((a + k) / N * 144).toFixed(1) + ' ' + Y(v)).join('L');
  return apSvg(`<path d="M0 ${Y(0)}H144" stroke="#B9BCC5" stroke-width="1.2" stroke-dasharray="3 2"/><path d="M${p(0, c.d)}" fill="none" stroke="#C8261B" stroke-width="2.2" stroke-linejoin="round"/><path d="M${p(c.d, N)}" fill="none" stroke="#2236D9" stroke-width="2.2" stroke-linejoin="round"/>${n != null ? `<circle cx="${(n / N * 144).toFixed(1)}" cy="${Y(0)}" r="3.4" fill="#0F7A36"/>` : ''}`, 146, 44);
}
/* la cible d'un compte de Bourse : ses lignes aujourd'hui, et dessous la part voulue ; en pointillés tant qu'elle n'est pas fixée */
function raBut(a) {
  const col = partCol(), L = a.L.slice().sort((x, y) => y.qty * (y.p || 0) - x.qty * (x.p || 0)).map((x, n) => [x.qty * (x.p || 0), x.t, col(x.k, n)]);
  return apSvg(raBar(L.map(x => [x[0], x[2]]), 7, 13) + (a.set ? raBar(L.map(x => [x[1], x[2]]), 25, 13) : raDash(0, 25, 144, 13, 4)), 146, 44);
}
/* un projet d'épargne : ce qui est déjà là, sur la longueur de l'objectif */
const raProj = f => apSvg(`<rect x="0" y="14" width="144" height="16" rx="8" fill="#E3E4E8"/>${f > 0 ? `<rect x="0" y="14" width="${Math.max(16, f * 144).toFixed(1)}" height="16" rx="8" fill="${f < 1 ? '#2236D9' : '#0F7A36'}"/>` : ''}`, 146, 44);
/* le bilan en PDF : ses premières pages, les familles du patrimoine sur la deuxième */
function raPdf(D) {
  const V = [[D.cpt, '#7D89EC'], [D.liv.reduce((s, x) => s + x.v, 0), '#0F7A36'], [D.pea.v, PAMBER], [D.col, '#C2428A']].filter(x => x[0] > 0), top = Math.max(1, ...V.map(x => x[0])), pg = (x, g) => `<rect x="${x}" y="1" width="31" height="42" rx="2.5" fill="#fff" stroke="#B9BCC5" stroke-width="1.2"/>${g}`, ln = (x, y, w) => `<rect x="${x}" y="${y}" width="${w}" height="2" rx="1" fill="#D9DBE1"/>`;
  return apSvg(pg(1, '<rect x="5" y="6" width="18" height="4" rx="1" fill="#101114"/><rect x="5" y="13" width="23" height="15" rx="2" fill="#2236D9"/>' + ln(5, 33, 23) + ln(5, 37, 15)) + pg(38, V.map(([v, c], k) => `<rect x="${42 + k * 6}" y="${(36 - Math.max(2, v / top * 26)).toFixed(1)}" width="4.5" height="${Math.max(2, v / top * 26).toFixed(1)}" rx="1" fill="${c}"/>`).join('') + ln(42, 38, 23)) + pg(75, [6, 11, 16, 21, 26, 31, 36].map((y, k) => ln(79, y, k % 3 ? 23 : 14)).join('')) + pg(112, ln(116, 6, 14) + '<circle cx="127.5" cy="24" r="8" fill="none" stroke="#2236D9" stroke-width="4" stroke-dasharray="32 19"/>' + ln(116, 38, 23)), 146, 44);
}
/* le dernier projet terminé dont on connaît la dépense, et son récap */
function raLast(t) {
  for (const tr of (S.trips || []).filter(x => x.end < t).sort((a, b) => b.end - a.end).slice(0, 4)) { const C = E.tripRecap(S, tr, t); if (C.total > 0) return { tr, C, film: C.steps.length > 1 && !vgStill() }; }
  return null;
}
const raCut = (s, n) => esc(s.length > n ? s.slice(0, n - 1) + '…' : s);
const raLow = s => s.charAt(0).toLowerCase() + s.slice(1);
/* ce qui est coupé au départ et montrerait quelque chose : [réglage, nom] */
const raMore = inv => [['xray', 'contenu de vos ETF', inv], ['cible', 'quoi acheter ce mois-ci', inv], ['age', 'âge de votre argent', !cdOn()], ['etale', 'étaler une dépense', !cdOn()]].filter(([k, , ok]) => ok && !S.settings[k]).map(x => x[1]);
function budShort() {
  if (!S.banks.length || !hasLog()) return ''; const t = T(), D = patriData(), inv = S.invest.holdings.some(h => !h.avId), G = [], tile = (L, ...x) => L.push(buTile(...x)); let hero = '';
  /* Récaps : ce qui est passé, à revoir */
  { const L = [], big = (a, v, n, s, g) => { hero = `<button class="bu-c hi" data-a="${a}" data-v="${v}"><span class="bu-ct"><b>${n}</b><span class="sub">${s}</span></span>${g}</button>`; };
    if (yrOn() && E.yearFresh(t)) { let Y = null; try { Y = yrData(E.yearOf(t)); } catch (e) {} if (Y && (Y.on || ylAny(Y.y))) big('yrOpen', Y.y, 'Votre année ' + Y.y, 'le récap, carte par carte', raYear(Y, t, true)); }
    const V = raLast(t); if (V) { const n = tripIco(V.tr) + ' ' + raCut(V.tr.name, 26), s = (V.film ? 'le film de vos dépenses' : 'ce qu\'il a coûté') + ', ' + blE(V.C.total); if (hero) tile(L, 'filmOpen', esc(V.tr.id), n, s, raFilm(V.C)); else big('filmOpen', esc(V.tr.id), n, s, raFilm(V.C, true)); }
    if (featOn('wrap') && inv) { const m = wrapMonNow(), w = wrapData(m); if (w && !w.empty) tile(L, 'wrapOpen', m, 'Votre semaine en Bourse', `<span class="${tone(w.pct)}">${wrPc(w.pct)}</span>, ${esc(raLow(wrRange(w)))}`, raWeek(w)); }
    if (featOn('bilan')) { const c = E.cycleCurves(S, t, 2)[1]; if (c && c.pts.length > 1) tile(L, 'bilanOpen', c.end + 1, 'Bilan du dernier cycle', 'fini à ' + blE(c.pts[c.pts.length - 1].v), raCyc(c)); }
    { const we = t - (t + 4) % 7; if ((S.log.find(l => !l.err) || { i: t }).i <= we) tile(L, 'view', 'recap', 'Ticket de la semaine', 'du ' + dm(we - 6) + ' au ' + dm(we), raTick(we)); }
    G.push(['Récaps', L, hero]); }
  /* Voir autrement : ce qui est là aujourd'hui */
  { const L = [], B = E.blocks(bkItems(D), 144 / 44); if (B.rects.length > 1) tile(L, 'blocsGo', '', 'Votre argent en blocs', `${BK_G[B.groups[0].id][0]} : ${bkPct(B.groups[0].v / B.tot * 100)}`, raBloc(B));
    if (featOn('cascade')) { const X = ravNow(); tile(L, 'ravOpen', '', 'D\'où vient ce chiffre\u00a0?', 'le reste à vivre, ' + blE(X.v), raCas(X)); }
    if (xrOn() && inv) { const X = xrData(); if (X.cos.length) tile(L, 'xrOpen', '', 'Contenu de vos ETF', X.cos.slice(0, 2).map(c => esc(c.l)).join(', ') + '…', raEtf(X)); }
    if (ageOn()) { const M = ageData(); if (M) tile(L, 'ageOpen', '', 'L\'âge de votre argent', esc(ageWord(M)) + ' avant d\'être dépensé', raAge(M)); }
    if (featOn('dort')) { const X = dortData(); if (X) tile(L, 'dortOpen', '', 'L\'argent qui dort', X.dz ? blE(X.dz) + ' sur votre compte' : 'rien de trop sur le compte', raDort(X)); }
    if (D.liv.length || S.invest.holdings.length || D.col || bdHas()) tile(L, 'view', 'patri', 'Patrimoine', money(ntTotal(D)), raPatri(D));
    G.push(['Voir autrement', L]); }
  /* Essayer, préparer : ce qui vient */
  { const L = []; tile(L, 'wifOpen', '', 'Et si…\u00a0?', 'essayer une dépense', raWif());
    { const X = chSum(); if (X) tile(L, 'chOpen', '', 'Et si le marché chutait\u00a0?', raLow(X.txt), raChute(X)); }
    if (tgOn()) { const A = tgAccts(), a = A.find(x => x.set) || A[0]; if (a && a.v > 0) tile(L, 'tgOpen', '', 'Votre cible', a.set ? 'la part voulue de chaque titre' : 'à fixer, titre par titre', raBut(a)); }
    if (wiOn()) { const W = wiNow(), x = W[0]; tile(L, ...(x ? ['sub', 'trips'] : ['wiNew', '']), 'Envies', x ? raCut(x.e.name, 22) + (x.due == null ? '' : x.due <= t ? ', dès maintenant' : ', le\u00a0' + dm(x.due)) : 'un achat qui peut attendre', raWi(W)); }
    if (D.liv.length || projBourse().length) { const P = (S.projects || []).map((p, k) => ({ p, k, f: p.goal > 0 ? projInfo(p, true).cur / p.goal : 0 })).sort((a, b) => (a.f >= 1) - (b.f >= 1) || b.f - a.f)[0]; if (P) tile(L, 'projEdit', P.k, raCut(P.p.name || 'Projet', 26), P.f >= 1 ? 'objectif atteint' : Math.floor(P.f * 100) + ' % de ' + blE(P.p.goal), raProj(Math.max(0, Math.min(1, P.f)))); else tile(L, 'projNew', '', 'Un projet d\'épargne', 'un objectif, et sa date', apSvg(raDash(0, 14, 144, 16, 7), 146, 44)); }
    if (etNewOk()) tile(L, 'etNew', '', 'Étaler une dépense', 'sur plusieurs jours, BETA', raEt());
    { const put = D.liv.reduce((s, x) => s + x.v, 0) + D.pea.v, B = S.banks.filter(b => E.counted(b)), has = D.liv.length || (S.invest.accounts || []).length; if (has || B.length > 1) tile(L, 'moveNew', '', 'Faire un virement', 'entre vos comptes', has ? raMove(E.total(S), put, '#0F7A36') : raMove(B[0].balance, B.slice(1).reduce((s, b) => s + b.balance, 0), '#7D89EC')); }
    if (D.liv.length || S.invest.holdings.length) tile(L, 'rpOpen', '', 'Votre bilan en PDF', 'à garder ou à partager', raPdf(D));
    G.push(['Essayer, préparer', L]); }
  const off = raMore(inv), one = off.join(', ');
  return `<section class="bu-cs ra"><h2>Fonctionnalités</h2>${G.filter(g => g[1].length || g[2]).map(([n, L, h]) => `<h3>${n}</h3>${h || ''}${L.length ? `<div>${L.join('')}</div>` : ''}`).join('')}${one ? `<button class="row ra-m" data-a="sub" data-v="options"><span class="grow">D'autres à activer<span class="sub">${one.charAt(0).toUpperCase() + one.slice(1)}</span></span><span class="mut" aria-hidden="true">›</span></button>` : ''}</section>`;
}
/* actions de cet écran (data-a) : un projet terminé s'ouvre et son film se joue */
Object.assign(A, {
  filmOpen: v => { A.openTrip(v); vgFilm(v); }
});
