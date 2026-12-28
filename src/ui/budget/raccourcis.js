/* Budget · « Fonctionnalités », tout en bas de l'onglet : des raccourcis vers ce qui est rangé ailleurs dans l'app, en trois groupes, « Récaps », « Voir
   autrement », « Essayer, préparer », dans les mêmes vignettes que « Regarder de plus près » (apercus.js) ; une grande carte bleue en tête du premier.
   Dépend de : buTile, buList, buAdd, buAll, apSvg, raDash, AP_VD (budget/apercus.js), lkAdd, lkTile, LK (budget/verrou.js), E.summary, wifState
   (solde/etsi.js), E.sprDays (calc/etaler.js), wiNow, wiIco (envies/envies.js), dortData (epargne/dort.js), projInfo (epargne/projets.js), bdNow, bdName, bdLName (epargne/biens.js), E.goodCurve, patriData,
   ntData, ntOn, ntTotal, bkItems (patrimoine/), yrData, ylAny (patrimoine/annee.js), E.tripRecap, vgFilm (previsionnel/recap.js), wrapData
   (bourse/semaine.js), chSum (bourse/chute.js), xrData (bourse/xray.js), tgAccts (bourse/cible.js), flowsOf (bourse/chiffres.js), clOf, clSyms
   (bourse/clotures.js), ageData (historique/age.js), E.ravSteps, ravNow (solde/composer.js), E.cycleCurves, weekDays, blE (solde/bilan.js).
   Règles : un raccourci ouvre l'outil lui-même, jamais une page intermédiaire, et le retour ramène à Budget ; le dessin vient de vraies données, en pointillés
   s'il n'y en a pas encore ; un outil qui n'a encore rien à montrer garde sa carte, vide, en fin de groupe, avec ce qui la remplira (« + » : un toucher ouvre
   de quoi l'ajouter ; sinon, il faut attendre, et elle ouvre l'outil, qui l'explique) ; un outil coupé dans Fonctions optionnelles reste à sa place, gris et
   verrouillé (verrou.js) ; « Votre année » n'est là qu'en décembre et en janvier, avec son récap. Rien ici de ce que la page montre déjà au-dessus. */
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
  const line = x => `<path d="M4 22H${x}" stroke="#D9DBE1" stroke-width="2" stroke-linecap="round"/><circle cx="4" cy="22" r="3.5" fill="${L.length ? '#2236D9' : '#B9BCC5'}"/>`; if (!L.length) return apSvg(line(118) + '<circle cx="131" cy="22" r="12" fill="none" stroke="#B9BCC5" stroke-width="1.2" stroke-dasharray="3 2"/>', 146, 44);
  const t = T(), P = L.slice(0, 3), n = P.length, far = Math.max(1, ...P.map(x => (x.due == null ? t : x.due) - t)), X = P.map(x => x.due == null ? 131 : Math.max(28, (x.due - t) / far * 131)); for (let k = n - 1, m = 131; k >= 0; k--) { X[k] = Math.min(X[k], m); m = X[k] - 32; }
  return apSvg(line(131) + P.map((x, k) => `<circle cx="${X[k].toFixed(1)}" cy="22" r="14" fill="#F4F5F7"/><text x="${X[k].toFixed(1)}" y="28" font-size="17" class="ra-em" text-anchor="middle"${x.due == null ? ' opacity=".45"' : ''}>${wiIco(x.e)}</text>`).join(''), 146, 44);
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
/* un bien (x) : sa silhouette, bleue de ce qui est à vous, hachurée de ce qui est encore dû ; à droite, le chemin de son prêt jusqu'au drapeau, le remboursé en
   bleu ; sans prêt, sa valeur depuis l'achat. Un prêt sans bien (l) : le chemin seul */
const RA_SIL = { house: ['M2 43V20.5L22 3L42 20.5V43Z', '<path d="M18 43V31.5a4 4 0 0 1 8 0V43Z"/>'], apt: ['M5 43V7a3 3 0 0 1 3-3H36a3 3 0 0 1 3 3V43Z', [10, 20.5, 31].map(y => [12, 25].map(x => `<rect x="${x}" y="${y}" width="7" height="6" rx="1.4"/>`).join('')).join('')],
  car: ['M1 37V28.6Q1 25.4 4.2 24.8L10.6 23.6L15.8 14.8Q17 12.8 19.4 12.8H29.6Q31.8 12.8 33.2 14.6L39.8 23.2Q46 24 46 28.6V37Z', '<path d="M15.4 23.4L19 17.2Q19.5 16.4 20.4 16.4H22.6V23.4ZM25.6 16.4H29Q30 16.4 30.6 17.2L35.2 23.4H25.6Z"/>'], other: ['M4 17L12 5H32L40 17L22 43Z', ''] };
function raRoad(x0, p, end) {
  const X = v => (x0 + v * (134 - x0)).toFixed(1), fin = p >= 1;
  return `<path d="M${x0} 37H134" stroke="#B9BCC5" stroke-width="2" stroke-linecap="round" stroke-dasharray=".1 5"/>${p > 0 ? `<path d="M${x0} 37H${X(Math.min(1, p))}" stroke="#2236D9" stroke-width="3" stroke-linecap="round"/>` : ''}<path d="M134 38V14" stroke="${fin ? '#0F7A36' : '#101114'}" stroke-width="1.8" stroke-linecap="round"/><path d="M134 14.5L121 19L134 23.5Z" fill="${fin ? '#0F7A36' : '#101114'}"/>${fin ? '' : `<circle cx="${X(p)}" cy="37" r="4.2" fill="#fff" stroke="#2236D9" stroke-width="2.4"/>`}${end ? `<text x="117" y="23" font-size="10.5" font-weight="650" text-anchor="end" fill="#575A63">${end}</text>` : ''}`;
}
function raBien(x, l) {
  if (!x) return apSvg(raRoad(5, l.amt ? (l.amt - l.due) / l.amt : 0, l.end ? E.parts(l.end).y : ''), 146, 44);
  const g = x.g, k = g.kind === 'home' ? g.ty === 'house' ? 'house' : 'apt' : g.kind === 'car' ? 'car' : 'other', [d, holes] = RA_SIL[k], p = x.v > 0 ? Math.max(0, Math.min(1, x.net / x.v)) : 0, top = { house: 3, apt: 4, car: 12.8, other: 5 }[k], bot = k === 'car' ? 37 : 43, y = bot - p * (bot - top), L = x.L.map(q => q.x).filter(q => q.amt > 0);
  const amt = L.reduce((s, q) => s + q.amt, 0), end = Math.max(0, ...L.map(q => q.end || 0)); let more = '';
  if (amt) more = raRoad(60, (amt - x.due) / amt, end && x.due ? E.parts(end).y : '');
  else { const V = E.goodCurve(S, g, T(), g.kind === 'home' ? (S.ix || {})[E.zoneSer(g)] : null).val, n = V.length, a = V[0][0], w = V[n - 1][0] - a, hi = Math.max(...V.map(q => q[1])), lo = Math.min(...V.map(q => q[1])), X = i => (60 + (i - a) / Math.max(1, w) * 78).toFixed(1), Y = v => (hi === lo ? 23 : 7 + (hi - v) / (hi - lo) * 30).toFixed(1); if (n > 1 && w > 0) more = `<path d="M${V.map(q => X(q[0]) + ' ' + Y(q[1])).join('L')}" fill="none" stroke="#101114" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(V[n - 1][0])}" cy="${Y(V[n - 1][1])}" r="3.4" fill="#101114"/>`; }
  return apSvg(`<defs><pattern id="ra-h" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="#EEF0FD"/><rect width="1.6" height="5" fill="#CDD2F8"/></pattern><clipPath id="ra-s"><path d="${d}"/></clipPath></defs><g clip-path="url(#ra-s)"><rect width="50" height="44" fill="url(#ra-h)"/><rect y="${y.toFixed(1)}" width="50" height="${(44 - y).toFixed(1)}" fill="#2236D9"/></g><path d="${d}" fill="none" stroke="#2236D9" stroke-width="1.6" stroke-linejoin="round"/><g fill="#fff" stroke="#2236D9" stroke-width="${p < 1 ? 1 : 0}">${holes}</g>${k === 'car' ? [12, 35].map(c => `<circle cx="${c}" cy="37" r="5.4" fill="#101114" stroke="#fff" stroke-width="1.8"/><circle cx="${c}" cy="37" r="1.6" fill="#fff"/>`).join('') : ''}${more}`, 146, 44);
}
/* un an de Bourse, sans rien télécharger : ce qui a été mis (gris), ce que ça vaut (trait), et l'écart entre les deux, vert ou rouge ; tant que les
   cours ne sont pas gardés, ce qui a été investi chaque mois */
function raStat(H, first) {
  const t = T(), a = Math.max(first, t - 365), fk = h => { const q = S.invest.cache[h.sym]; return h.unlisted ? fx(h.unlisted.cur || 'EUR') : q ? fx(q.cur) : 1; }, put = i => H.reduce((s, h) => s + E.position(h, i, fk(h)).investedE, 0);
  if (t - a >= 20 && H.every(h => fk(h) != null && (isUnlisted(h) || clOf(h.sym)))) {
    const N = 40, P = Array.from({ length: N + 1 }, (_, k) => { const i = Math.round(a + (t - a) * k / N); return { b: put(i), v: H.reduce((s, h) => { const q = E.position(h, i).qty; if (!q) return s; if (isUnlisted(h)) return s + q * h.unlisted.price * fk(h); const c = clOf(h.sym); let j = c.d.findIndex(d => d > i); j = j < 0 ? c.d.length - 1 : Math.max(0, j - 1); return s + q * c.c[j] * fk(h); }, 0) }; }), all = P.flatMap(p => [p.b, p.v]), hi = Math.max(...all), lo = Math.min(...all), low = Math.max(0, lo - (hi - lo) * .35), X = k => (k / N * 139).toFixed(1), Y = v => (4 + (hi - v) / Math.max(1, hi - low) * 39).toFixed(1);
    const line = f => P.map((p, k) => X(k) + ' ' + Y(f(p))).join('L'), back = P.map((p, k) => X(N - k) + ' ' + Y(P[N - k].b)).join('L'), z = P[N], up = z.v >= z.b;
    return apSvg(`<path d="M${line(p => p.b)}V43.4H0Z" fill="#E3E4E8"/><path d="M${line(p => Math.max(p.v, p.b))}L${back}Z" fill="#0F7A36" fill-opacity=".3"/><path d="M${line(p => Math.min(p.v, p.b))}L${back}Z" fill="#C8261B" fill-opacity=".3"/><path d="M${line(p => p.v)}" fill="none" stroke="${up ? '#0F7A36' : '#C8261B'}" stroke-width="2" stroke-linejoin="round"/><circle cx="${X(N)}" cy="${Y(z.v)}" r="3.6" fill="${up ? '#0F7A36' : '#C8261B'}"/>`, 146, 44);
  }
  const p = E.parts(t), E1 = Array.from({ length: 13 }, (_, k) => k === 12 ? t : E.monthDay(p.y + Math.floor((p.m - 11 + k) / 12), ((p.m - 11 + k) % 12 + 12) % 12, 1) - 1).map(put), V = E1.slice(1).map((v, k) => v - E1[k]), hi = Math.max(0, ...V), lo = Math.min(0, ...V), Y = v => 3 + (hi - v) / Math.max(1, hi - lo) * 38;
  return apSvg(`<path d="M0 ${Y(0).toFixed(1)}H144" stroke="#D9DBE1" stroke-width="1.2"/>` + V.map((v, k) => v ? `<rect x="${k * 12 + 1}" y="${Math.min(Y(v), Y(0)).toFixed(1)}" width="9.5" height="${Math.max(1.5, Math.abs(Y(v) - Y(0))).toFixed(1)}" rx="2" fill="${v > 0 ? '#2236D9' : '#C8261B'}"/>` : '').join(''), 146, 44);
}
/* un voyage ou un projet : son émoji sur la route, vers le départ (le rond vide) puis, une fois parti, vers la fin ; aucun encore : la route en pointillés */
function raVoy(tr, t) {
  const on = tr && tr.start <= t, s = !tr ? .5 : Math.max(.13, Math.min(.87, on ? (t - tr.start + .5) / (tr.end - tr.start + 1) : 1 - (tr.start - t) / 60)), P = [[9, 38], [73, -16], [137, 38]], mix = (a, b) => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s], q = mix(P[0], P[1]), z = mix(q, mix(P[1], P[2])), f = a => a.map(v => v.toFixed(1)).join(' ');
  return apSvg(`<path d="M9 38Q73 -16 137 38" fill="none" stroke="#B9BCC5" stroke-width="2" stroke-linecap="round" stroke-dasharray=".1 5.4"/>${tr ? `<path d="M9 38Q${f(q)} ${f(z)}" fill="none" stroke="#2236D9" stroke-width="2.6" stroke-linecap="round"/>` : ''}<circle cx="9" cy="38" r="4" fill="${tr ? '#2236D9' : '#B9BCC5'}"/><circle cx="137" cy="38" r="4.2" fill="#fff" stroke="${tr ? '#101114' : '#B9BCC5'}" stroke-width="2.2"/><circle cx="${z[0].toFixed(1)}" cy="${(z[1] + .5).toFixed(1)}" r="11" fill="#fff" stroke="#E3E4E8" stroke-width="1.2"/><text x="${z[0].toFixed(1)}" y="${(z[1] + 5.3).toFixed(1)}" font-size="13.5" class="ra-em" text-anchor="middle"${tr ? '' : ' opacity=".6"'}>${tripIco(tr)}</text>`, 146, 44);
}
/* le dernier projet terminé dont on connaît la dépense, et son récap */
function raLast(t) {
  for (const tr of (S.trips || []).filter(x => x.end < t).sort((a, b) => b.end - a.end).slice(0, 4)) { const C = E.tripRecap(S, tr, t); if (C.total > 0) return { tr, C, film: C.steps.length > 1 && !vgStill() }; }
  return null;
}
const raCut = (s, n) => esc(s.length > n ? s.slice(0, n - 1) + '…' : s);
const raLow = s => s.charAt(0).toLowerCase() + s.slice(1);
/* le bien (ou le prêt) de la carte : celui où il reste le plus à rembourser, sinon le plus gros */
function raGood() {
  const D = bdNow(), x = D.goods.slice().sort((a, b) => b.due - a.due || b.v - a.v)[0]; if (x) { const p = x.v > 0 ? x.net / x.v : 0; return { v: 'g:' + esc(x.g.id), n: raCut(bdName(x.g), 26), s: !x.due ? 'entièrement à vous' : x.net < 0 ? 'vaut moins que son prêt' : Math.floor(p * 100) + ' % à vous', g: raBien(x) }; }
  const l = D.loans.slice().sort((a, b) => b.x.due - a.x.due)[0]; return l && { v: 'l:' + esc(l.l.id), n: raCut(bdLName(l.l), 26), s: l.x.due ? Math.floor((l.x.amt - l.x.due) / Math.max(1, l.x.amt) * 100) + ' % remboursés' : 'remboursé', g: raBien(null, l.x) };
}
function budShort() {
  if (!S.banks.length || !hasLog()) return ''; const t = T(), D = patriData(), H = S.invest.holdings.filter(h => !h.avId), inv = H.length > 0, G = [], off = [], tile = (L, a, v, n, s, g, vd) => buAdd(L, buTile(a, v, n, s, g, '', vd), vd), opt = (L, k, f) => lkAdd(L, k, f, off); let hero = '';
  const next = (S.trips || []).filter(x => x.end >= t).sort((a, b) => a.start - b.start)[0], line = '+ ajouter un titre', soon = 'dès que les cours seront là', liv = '+ ajouter un livret', sans = { wrap: ['helpOpen', 'wrap'], xray: ['xrOpen', ''], chute: ['chOpen', ''], cible: ['helpOpen', 'cible'] }, bou = k => !netOk('cours') ? ['tab', 'invest', LK[k][0], LK[k][1], AP_VD[k](), 'accès aux cours coupé'] : inv ? [...sans[k], LK[k][0], LK[k][1], AP_VD[k](), soon] : ['newHolding', '', LK[k][0], LK[k][1], AP_VD[k](), line];
  /* Récaps : ce qui est passé, à revoir */
  { const L = buList(), big = (a, v, n, s, g, k) => { hero = `<button class="bu-c hi"${k ? ` data-lk="${k}"` : ''} data-a="${a}" data-v="${v}"><span class="bu-ct"><b>${n}</b><span class="sub">${s}</span></span>${k ? `<span class="lk-d">${g}</span>` : g}</button>`; };
    if (E.yearFresh(t)) { const on = yrOn(); if (!on && lkQuiet()) off.push('annee'); else { let Y = null; try { Y = yrData(E.yearOf(t)); } catch (e) {} if (Y && (Y.on || ylAny(Y.y))) { if (on) big('yrOpen', Y.y, 'Votre année ' + Y.y, LK.annee[1], raYear(Y, t, true), 'annee'); else hero = lkTile('annee', 'Votre année ' + Y.y, raYear(Y, t), true); } } }
    const V = raLast(t); if (V) { const n = tripIco(V.tr) + ' ' + raCut(V.tr.name, 26), s = (V.film ? 'le film de vos dépenses' : 'ce qu\'il a coûté') + ', ' + blE(V.C.total); if (hero) tile(L, 'filmOpen', esc(V.tr.id), n, s, raFilm(V.C)); else big('filmOpen', esc(V.tr.id), n, s, raFilm(V.C, true)); }
    else tile(L, next ? 'openTrip' : 'newTrip', next ? esc(next.id) : '', 'Le film d\'un voyage', 'vos dépenses en images', AP_VD.film(), next ? 'à la fin de «\u00a0' + raCut(next.name, 16) + '\u00a0»' : '+ prévoir un voyage');
    opt(L, 'wrap', () => { const m = inv ? wrapMonNow() : 0, w = inv && wrapData(m); return w && !w.empty ? ['wrapOpen', m, LK.wrap[0], `<span class="${tone(w.pct)}">${wrPc(w.pct)}</span>, ${esc(raLow(wrRange(w)))}`, raWeek(w)] : bou('wrap'); });
    opt(L, 'bilan', () => { const c = E.cycleCurves(S, t, 2)[1]; return c && c.pts.length > 1 ? ['bilanOpen', c.end + 1, LK.bilan[0], 'fini à ' + blE(c.pts[c.pts.length - 1].v), raCyc(c)] : ['helpOpen', 'bilan', LK.bilan[0], LK.bilan[1], AP_VD.bilan(), 'à la fin de celui-ci']; });
    { const we = t - (t + 4) % 7; if ((S.log.find(l => !l.err) || { i: t }).i <= we) tile(L, 'view', 'recap', 'Ticket de la semaine', 'du ' + dm(we - 6) + ' au ' + dm(we), raTick(we)); else tile(L, 'helpOpen', 'notif', 'Ticket de la semaine', 'ce que chaque jour a coûté', AP_VD.ticket(), 'à partir du ' + dm(we + 7)); }
    G.push(['Récaps', L, hero]); }
  /* Voir autrement : ce qui est là aujourd'hui */
  { const L = buList(), B = E.blocks(bkItems(D), 144 / 44); if (B.rects.length > 1) tile(L, 'blocsGo', '', 'Votre argent en blocs', `${BK_G[B.groups[0].id][0]} : ${bkPct(B.groups[0].v / B.tot * 100)}`, raBloc(B)); else tile(L, 'newSaving', '', 'Votre argent en blocs', 'chaque part à sa taille', AP_VD.blocs(), liv);
    opt(L, 'biens', on => { const X = raGood(); return X ? ['bdOpen', X.v, on ? X.n : LK.biens[0], X.s, X.g] : ['bwOpen', '', LK.biens[0], 'logement, voiture, prêt', AP_VD.biens(), '+ ajouter un bien ou un prêt']; });
    opt(L, 'loc', () => { const N = E.rentals(S).length && featOn('biens') ? loNow() : null; return N && N.A.length ? ['locOpen', '', LK.loc[0], `<span class="${tone(N.tot.left)}">${loS(N.tot.left)}</span> par mois`, raLoc(N)] : N ? ['locOpen', '', LK.loc[0], LK.loc[1], raLoc(null), 'aucune en ce moment'] : ['lwOpen', '', LK.loc[0], LK.loc[1], raLoc(null), '+ ajouter un logement loué']; });
    opt(L, 'car', caTile);
    opt(L, 'cascade', () => { const X = ravNow(); return ['ravOpen', '', LK.cascade[0], 'le reste à vivre, ' + blE(X.v), raCas(X)]; });
    { const O = H.flatMap(h => (h.orders || []).map(o => o.i)).filter(Boolean), a = O.length ? Math.min(...O) : 0; if (inv && !netOk('cours')) tile(L, 'tab', 'invest', 'La Bourse en chiffres', 'gains, frais et habitudes', AP_VD.stats(), 'accès aux cours coupé'); else if (a) { const r = !netOk('cours') ? null : t - a >= 365 ? E.xirr(flowsOf(H).F) : null; tile(L, 'openStats', '', 'La Bourse en chiffres', r == null ? 'gains, frais et habitudes' : `<span class="${tone(r)}">${wrPc(r * 100)}</span> par an`, raStat(H, a)); } else tile(L, 'bourseAdd', '', 'La Bourse en chiffres', 'gains, frais et habitudes', AP_VD.stats(), '+ ajouter un achat'); }
    opt(L, 'xray', () => { const X = inv && xrData(); return !netOk('cours') ? bou('xray') : X && X.cos.length ? ['xrOpen', '', LK.xray[0], X.cos.slice(0, 2).map(c => esc(c.l)).join(', ') + '…', raEtf(X)] : X && X.tot ? ['xrOpen', '', LK.xray[0], LK.xray[1], AP_VD.xray(), 'aucun fonds reconnu'] : bou('xray'); });
    opt(L, 'age', () => { const M = ageData(); return M ? ['ageOpen', '', LK.age[0], esc(ageWord(M)) + ' avant d\'être dépensé', raAge(M)] : ['ageOpen', '', LK.age[0], LK.age[1], AP_VD.age(), 'après quelques mises à jour']; });
    opt(L, 'dort', () => { const X = dortData(); return X ? ['dortOpen', '', LK.dort[0], X.dz ? blE(X.dz) + ' sur votre compte' : 'rien de trop sur le compte', raDort(X)] : ['dortOpen', '', LK.dort[0], LK.dort[1], AP_VD.dort(), 'après deux cycles suivis']; });
    if (D.liv.length || S.invest.holdings.length || D.col || bdHas()) tile(L, 'view', 'patri', 'Patrimoine', money(ntTotal(D)), raPatri(D)); else tile(L, 'newSaving', '', 'Patrimoine', 'tout ce que vous avez', AP_VD.patri(), liv);
    G.push(['Voir autrement', L]); }
  /* Essayer, préparer : ce qui vient */
  { const L = buList(); tile(L, 'wifOpen', '', 'Et si…\u00a0?', 'essayer une dépense', raWif());
    opt(L, 'chute', () => { const X = netOk('cours') && chSum(true); return X ? ['chOpen', '', LK.chute[0], raLow(X.txt), raChute(X)] : bou('chute'); });
    { const tr = next; if (tr) tile(L, 'openTrip', esc(tr.id), tripIco(tr) + ' ' + raCut(tr.name, 26), tr.start > t ? (tr.start === t + 1 ? 'demain' : 'dans ' + days(tr.start - t)) + ', ' + blE(tr.budget) : tr.end === t ? 'dernier jour' : 'jour ' + (t - tr.start + 1) + ' sur ' + (tr.end - tr.start + 1), raVoy(tr, t)); else tile(L, 'newTrip', '', 'Un voyage, un projet', 'un budget rien que pour lui', raVoy(null, t), '+ en prévoir un'); }
    opt(L, 'cible', () => { const A = tgAccts(), a = A.find(x => x.set) || A[0]; return !netOk('cours') ? bou('cible') : a && a.v > 0 ? ['tgOpen', '', LK.cible[0], a.set ? 'la part voulue de chaque titre' : 'à fixer, titre par titre', raBut(a)] : inv && !a ? ['newHolding', '', LK.cible[0], LK.cible[1], AP_VD.cible(), '+ ajouter un deuxième titre'] : bou('cible'); });
    opt(L, 'envies', () => { const W = wiNow(), x = W[0]; return [...(x ? ['sub', 'trips'] : ['wiNew', '']), LK.envies[0], x ? raCut(x.e.name, 22) + (x.due == null ? '' : x.due <= t ? ', dès maintenant' : ', le\u00a0' + dm(x.due)) : LK.envies[1], raWi(W), x ? '' : '+ en noter une']; });
    { const ok = D.liv.length || projBourse().length, P = !ok ? null : (S.projects || []).map((p, k) => ({ p, k, f: p.goal > 0 ? projInfo(p, true).cur / p.goal : 0 })).sort((a, b) => (a.f >= 1) - (b.f >= 1) || b.f - a.f)[0]; if (P) tile(L, 'projEdit', P.k, raCut(P.p.name || 'Projet', 26), P.f >= 1 ? 'objectif atteint' : Math.floor(P.f * 100) + ' % de ' + blE(P.p.goal), raProj(Math.max(0, Math.min(1, P.f)))); else tile(L, ok ? 'projNew' : 'newSaving', '', 'Un projet d\'épargne', 'un objectif, et sa date', apSvg(raDash(0, 14, 144, 16, 7), 146, 44), ok ? '+ en créer un' : liv); }
    opt(L, 'etale', () => { const on = S.daily && S.daily.on; return [...(on ? ['etNew', ''] : ['sub', 'daily']), LK.etale[0], LK.etale[1], raEt(), !on ? '+ régler le quotidien' : (S.spr || []).length ? '' : '+ en étaler une']; });
    tile(L, 'rpOpen', '', 'Votre bilan en PDF', 'à garder ou à partager', raPdf(D));
    G.push(['Essayer, préparer', L]); }
  const N = off.slice(0, 4).map(k => k === 'biens' ? 'biens et dettes' : raLow(LK[k][0].replace(/\u00a0\?$/, ''))), one = N.join(', ') + (off.length > 4 ? '…' : '');
  return `<section class="bu-cs ra"><h2>Fonctionnalités</h2>${G.map(([n, L, h]) => `<h3>${n}</h3>${h || ''}<div>${buAll(L)}</div>`).join('')}${one ? `<button class="row ra-m" data-a="sub" data-v="options"><span class="grow">D'autres à activer<span class="sub">${one.charAt(0).toUpperCase() + one.slice(1)}</span></span><span class="mut" aria-hidden="true">›</span></button>` : ''}</section>`;
}
/* actions de cet écran (data-a) : un projet terminé s'ouvre et son film se joue */
Object.assign(A, {
  filmOpen: v => { A.openTrip(v); vgFilm(v); }
});
