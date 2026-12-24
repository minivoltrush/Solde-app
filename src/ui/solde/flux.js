/* Solde · le cash flow (vue ui.view = 'flux'), ouvert depuis Budget (vignette) et la carte en tête de Chaque mois : où va l'argent.
   Un diagramme de flux : à gauche ce qui rentre, au centre le total, à droite ce qu'il devient ; toucher une famille l'isole et en donne
   le détail. Trois périodes (ui.fxMode) : le mois type (un mois ordinaire, chaque échéance à part, ce qui reste en vide), ce cycle de paie (au réel
   jusqu'à aujourd'hui, prévu ensuite, comme l'onglet Budget), le mois moyen ; et, ouvert depuis le bilan (ui.fxPast, jour de la paie qui clôt), un cycle terminé, au réel. L'image se partage (fluxShare).
   Dépend de : E.flux (calc/flux.js), dlyDay (calc/history.js), blE, blD (solde/bilan.js), FREQ et editRule (solde/operations.js), featOn,
   BR.shareImage (MainActivity).
   Règle : l'app calcule tout, avec le moteur du reste à vivre ; rien ne se saisit ici. Pas de catégories : les familles viennent de la nature
   des opérations (échéance, abonnement, quotidien, voyage, exceptionnel, épargne, investissement). Fonction optionnelle : featOn('flux').
   Un versement programmé (épargne ou Bourse) s'ouvre dans sa feuille (progEdit, epargne/programme.js).
   Dessin : un seul tracé (fluxLayout), rendu en SVG à l'écran et sur un canvas pour l'image partagée. */
const FX = {
  paie: ['Salaire', 'Salaire', '#101114'], reg: ['Rentrées régulières', 'Régulières', '#575A63'], excIn: ['Rentrées ponctuelles', 'Ponctuelles', '#8A8D96'],
  savIn: ['Repris à l\'épargne', 'De l\'épargne', '#12907A'], short: ['Pris sur le solde', 'Sur le solde', '#C8261B'],
  fixe: ['Échéances', 'Échéances', '#575A63'], abo: ['Abonnements', 'Abonnements', '#7B4FD6'], vie: ['Le quotidien', 'Le quotidien', '#2236D9'],
  trip: ['Voyages et projets', 'Projets', '#E0602B'], exc: ['Exceptionnel', 'Exceptionnel', '#E0A100'], sav: ['Épargne', 'Épargne', '#12907A'], inv: ['Investissement', 'Investissement', '#1E6B8F'], rest: ['Reste', 'Reste', '#0F7A36'],
  free: ['Libre', 'Libre', '#8A8D96'] };
/* un groupe du mois type peut être une seule échéance (k 'r:<id>', famille f, libellé l) : sa couleur est celle de sa famille */
const fxF = g => g.f || g.k, fxName = (g, short) => g.l || FX[fxF(g)][short ? 1 : 0];
/* un libellé en une ou deux lignes de w pixels au plus (Archivo 10,5 px : environ 5,2 px par signe), coupé à un espace, la fin tronquée */
function fxLines(s, w) {
  const n = Math.max(4, Math.floor(w / 5.2)), cut = t => t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; if (s.length <= n) return [s];
  const sp = s.lastIndexOf(' ', n); return sp > 2 ? [s.slice(0, sp), cut(s.slice(sp + 1))] : [cut(s)];
}
/* dans une phrase : « le quotidien en prend 38 % » */
const FX_IN = { fixe: 'les échéances', abo: 'les abonnements', vie: 'le quotidien', trip: 'les projets', exc: 'l\'exceptionnel', sav: 'l\'épargne', inv: 'l\'investissement' };
const FX_MODES = [['type', 'Mois type'], ['cycle', 'Ce cycle'], ['month', 'Par mois']];
const FX_WORD = { type: 'rentrent sur un mois type', cycle: 'rentrent sur ce cycle', past: 'rentrés pendant ce cycle', month: 'rentrent par mois', year: 'rentrent sur un an' };
/* le quotidien d'un jour : jour passé, le montant d'alors (semaine fixée, historique des montants) ; jour de voyage, rien (le voyage a son budget) */
const fxDay = t => i => E.tripAt(S, i) ? 0 : i < t ? dlyDay(i) : E.dailyOf(S, i);
/* ce cycle, au réel : ce que le quotidien a vraiment coûté depuis la paie (hSince), si un solde d'avant elle permet de le mesurer ; null sinon */
const fxReal = t => { const X = E.fluxSpan(S, t, 'cycle'); if (cdOn()) return hSince(X.from); return X.pay != null && E.cycleBook(S, X.from, Math.max(t, S.anchor)).before != null ? hSince(X.from) : null; };
function fluxData(mode) { const t = T(), m = mode || ui.fxMode || 'type', o = { abos: featOn('abos'), day: fxDay(t) }; if (!mode && ui.fxPast) return fluxPastOf(ui.fxPast) || E.flux(S, t, 'cycle', o); if (m === 'cycle') o.real = fxReal(t); return E.flux(S, t, m, o); }
/* le cycle clos par la paie du jour p (E.fluxPast) ; null sans saisie pour le mesurer */
const fluxPastOf = p => E.fluxPast(S, E.lastPay(S, p - 1), p - 1, { abos: featOn('abos') });
/* les échéances du mois type regroupées par famille : la petite carte de Chaque mois */
const fluxFold = F => { const fold = L => L.reduce((out, g) => { const f = fxF(g), o = out.find(x => x.k === f); if (o) { o.a += g.a; o.items = o.items.concat(g.items); } else out.push({ k: f, a: g.a, items: g.items.slice() }); return out; }, []); return Object.assign({}, F, { src: fold(F.src), use: fold(F.use) }); };
/* rentrées réelles (sans ce qui est pris sur le solde) : la base des pourcentages */
const fxBase = F => F.tin - ((F.src.find(g => g.k === 'short') || {}).a || 0);
const fxPct = (F, a) => { const b = fxBase(F); return b > 0 ? Math.round(a / b * 100) : null; };
const fxPerDay = (F, a) => F.mode === 'month' ? a * 12 / 365 : a / F.days;

/* Le tracé : colonnes de nœuds (hauteur proportionnelle au montant), centre empilé, rubans en courbes de Bézier.
   Un petit montant garde une case assez haute pour son libellé (o.slot) : la barre reste à sa vraie taille, centrée dans sa case.
   Beaucoup de cases (le mois type, une par échéance) : le centre grandit (o.grow), pour que les rubans ne s'étirent pas trop. */
const FX_BIG = { W: 354, lx: 80, cx: 150, rx: 228, nw: 7, cw: 9, hc: 230, slot: 34, gap: 8, min: 2, top: 30, bot: 8, grow: 1, lab: 1 };
const FX_MINI = { W: 112, lx: 0, cx: 52, rx: 105, nw: 4, cw: 5, hc: 52, slot: 4, gap: 3, min: 1.5, top: 4, bot: 4 };
function fluxLayout(F, o) {
  const hc = o.grow ? Math.max(o.hc, Math.round(Math.max(F.src.length, F.use.length) * (o.slot + o.gap) * .62)) : o.hc, k = hc / (F.tin || 1);
  /* libellés (grand tracé) : un nom long passe sur deux lignes, sa case grandit d'autant */
  const col = (L, w) => { const items = L.map(g => { const lines = o.lab ? fxLines(fxName(g, 1), w) : null; return { k: g.k, f: fxF(g), l: g.l, a: g.a, lines, h: Math.max(o.min, g.a * k), sl: o.slot + (lines && lines.length > 1 ? 12 : 0) }; });
    return { items, H: items.reduce((s, n) => s + Math.max(n.h, n.sl), 0) + o.gap * Math.max(0, items.length - 1) }; };
  const Lc = col(F.src, o.lx - 6), Rc = col(F.use, o.W - o.rx - o.nw - 6), H = Math.max(Lc.H, Rc.H, hc), cy = o.top + (H - hc) / 2;
  const place = (C, x, side) => { let y = o.top + (H - C.H) / 2; return C.items.map(n => { const s = Math.max(n.h, n.sl), ny = y + (s - n.h) / 2; y += s + o.gap; return { k: n.k, f: n.f, l: n.l, a: n.a, lines: n.lines, side, x, y: ny, h: n.h, sy: ny - (s - n.h) / 2, s }; }); };
  const Ln = place(Lc, o.lx, 'src'), Rn = place(Rc, o.rx, 'use');
  /* un ruban : épaisseur = montant ; centré sur son nœud, empilé sur le centre */
  const rib = (x0, a0, b0, x1, a1, b1) => { const m = (x0 + x1) / 2; return `M${x0.toFixed(1)} ${a0.toFixed(1)}C${m.toFixed(1)} ${a0.toFixed(1)} ${m.toFixed(1)} ${a1.toFixed(1)} ${x1.toFixed(1)} ${a1.toFixed(1)}L${x1.toFixed(1)} ${b1.toFixed(1)}C${m.toFixed(1)} ${b1.toFixed(1)} ${m.toFixed(1)} ${b0.toFixed(1)} ${x0.toFixed(1)} ${b0.toFixed(1)}Z`; };
  const links = []; let c = cy;
  Ln.forEach(n => { const h = n.a * k, y0 = n.y + (n.h - h) / 2; links.push({ k: n.k, f: n.f, side: 'src', d: rib(o.lx + o.nw, y0, y0 + h, o.cx, c, c + h), pts: [o.lx + o.nw, y0, y0 + h, o.cx, c, c + h] }); c += h; });
  c = cy; Rn.forEach(n => { const h = n.a * k, y1 = n.y + (n.h - h) / 2; links.push({ k: n.k, f: n.f, side: 'use', d: rib(o.cx + o.cw, c, c + h, o.rx, y1, y1 + h), pts: [o.cx + o.cw, c, c + h, o.rx, y1, y1 + h] }); c += h; });
  /* le centre : plein pour ce qui est attribué, en creux pour le libre (en bas, il vient en dernier) */
  const fr = links.find(l => l.k === 'free'), fy = fr ? fr.pts[1] : cy + hc;
  return { o, W: o.W, H: o.top + H + o.bot, cy, hc, fy, nodes: Ln.concat(Rn), links };
}
/* SVG à l'écran ; sel : groupe isolé ; mini : la carte de Chaque mois (sans texte ni toucher). Le libre est un vide : contour en pointillés. */
function fluxSVG(F, L, sel, mini) {
  const o = L.o, col = f => FX[f][2], E2 = v => blE(v), sep = mini ? '' : ' stroke="#FDFDFC" stroke-width=".5"';
  const lk = L.links.map(l => { const on = sel === l.k ? ' on' : '', hit = mini ? '' : ` data-a="fxPick" data-v="${l.k}"`;
    return l.k === 'free' ? `<path class="fx-lk fx-free${on}" d="${l.d}" fill="${col('free')}" fill-opacity=".05" stroke="${col('free')}" stroke-opacity=".6" stroke-width="${mini ? .4 : .7}" stroke-dasharray="${mini ? '1.5 1.5' : '3 2.5'}"${hit}/>`
      : `<path class="fx-lk${on}" d="${l.d}" fill="${col(l.f)}" fill-opacity="${l.side === 'src' ? .16 : .24}"${sep}${hit}/>`; }).join('');
  const nd = L.nodes.map(n => n.k === 'free' ? `<rect class="fx-n fx-free${sel === n.k ? ' on' : ''}" x="${n.x + .35}" y="${(n.y + .35).toFixed(1)}" width="${o.nw - .7}" height="${Math.max(0, n.h - .7).toFixed(1)}" rx="${Math.min(2, o.nw / 2)}" fill="none" stroke="${col('free')}" stroke-width=".7" stroke-dasharray="2 1.6"/>`
    : `<rect class="fx-n${sel === n.k ? ' on' : ''}" x="${n.x}" y="${n.y.toFixed(1)}" width="${o.nw}" height="${n.h.toFixed(1)}" rx="${Math.min(2, o.nw / 2)}" fill="${col(n.f)}"/>`).join('');
  const r = mini ? 1.5 : 2.5, fh = L.cy + L.hc - L.fy;
  const ctr = `<rect x="${o.cx}" y="${L.cy.toFixed(1)}" width="${o.cw}" height="${(L.fy - L.cy).toFixed(1)}" rx="${r}" fill="#101114"/>` + (fh > .5 ? `<rect x="${o.cx + .4}" y="${(L.fy + .4).toFixed(1)}" width="${o.cw - .8}" height="${(fh - .8).toFixed(1)}" rx="${r}" fill="none" stroke="#101114" stroke-opacity=".55" stroke-width=".8" stroke-dasharray="${mini ? '1.5 1.5' : '3 2.5'}"/>` : '');
  if (mini) return `<svg class="fx-mini" viewBox="0 0 ${L.W} ${L.H.toFixed(0)}" aria-hidden="true">${lk}${nd}${ctr}</svg>`;
  /* libellés : nom et montant, à l'extérieur des colonnes ; une zone transparente par groupe pour le toucher */
  const lab = L.nodes.map(n => { const left = n.side === 'src', x = left ? n.x - 6 : n.x + o.nw + 6, p = fxPct(F, n.a), on = sel === n.k ? ' on' : '', an = left ? 'end' : 'start', Y = fxLabY(n);
    return `<g class="fx-lb${on}">${n.lines.map((t, j) => `<text x="${x}" y="${Y[j].toFixed(1)}" text-anchor="${an}" class="fx-t">${esc(t)}</text>`).join('')}<text x="${x}" y="${Y[Y.length - 1].toFixed(1)}" text-anchor="${an}" class="fx-v">${E2(n.a)}${!left && p != null ? `<tspan class="fx-p"> · ${p} %</tspan>` : ''}</text></g>
<rect class="fx-hit" x="${left ? 0 : n.x - 4}" y="${n.sy.toFixed(1)}" width="${left ? n.x + o.nw + 4 : L.W - n.x + 4}" height="${n.s.toFixed(1)}" data-a="fxPick" data-v="${n.k}"/>`; }).join('');
  const head = `<text x="${o.cx + o.cw / 2}" y="${(L.cy - 16).toFixed(1)}" text-anchor="middle" class="fx-c">RENTRÉES</text><text x="${o.cx + o.cw / 2}" y="${(L.cy - 4).toFixed(1)}" text-anchor="middle" class="fx-v">${E2(fxBase(F))}</text>`;
  const aria = side => F[side].map(g => fxName(g) + ' ' + blE(g.a)).join(', ');
  return `<svg class="fx-svg${sel ? ' fx-sel' : ''}" viewBox="0 0 ${L.W} ${L.H.toFixed(0)}" role="img" aria-label="Cash flow : ${esc(aria('src'))} ; ${esc(aria('use'))}">${lk}${nd}${ctr}${head}${lab}<rect class="fx-hit" x="${o.cx - 8}" y="${L.cy.toFixed(1)}" width="${o.cw + 16}" height="${L.hc}" data-a="fxPick" data-v=""/></svg>`;
}
/* hauteur des lignes d'un libellé : le nom (une ou deux lignes) puis le montant, centrés sur la barre */
const fxLabY = n => { const mid = n.y + n.h / 2; return n.lines.length > 1 ? [mid - 8, mid + 3.5, mid + 16.5] : [mid - 2, mid + 11]; };
/* la période en mots */
function fluxWhen(F) {
  if (F.mode === 'type') return 'Un mois ordinaire : la paie habituelle, les échéances en cours' + (F.daily ? ' et ' + blD(F.daily) + '\u00a0par\u00a0jour' : '');
  if (F.mode === 'month') return 'Moyenne des 12 prochains mois';
  if (F.mode === 'year') return 'Du ' + dmy(F.from) + ' au ' + dmy(F.to);
  if (F.mode === 'past') return 'Du ' + dm(F.from) + ' au ' + dm(F.to) + ', ' + (F.to - F.from + 1) + ' jours' + (F.last < F.to - 1 ? ', d\'après votre mise à jour du ' + dm(F.last) : ', au réel');
  if (cdOn()) return 'Du ' + dm(F.from) + ' au ' + dm(F.to) + ', les achats d\'un débit de la carte';
  return 'De la paie du ' + dm(F.from) + ' à la veille de la suivante, ' + F.days + ' jours';
}
/* le chapô : les deux familles qui pèsent le plus (les échéances une à une du mois type additionnées), puis le libre, le reste ou ce qui manque */
function fluxLede(F) {
  const fam = {}; F.use.forEach(g => { const f = fxF(g); if (FX_IN[f]) fam[f] = (fam[f] || 0) + g.a; });
  const U = Object.keys(fam).map(f => ({ f, a: fam[f] })).sort((a, b) => b.a - a.a), r = F.use.find(g => g.k === 'rest'), fr = F.use.find(g => g.k === 'free'), sh = F.src.find(g => g.k === 'short');
  const top = U.slice(0, 2).map((g, j) => (j ? FX_IN[g.f] : FX_IN[g.f].replace(/^./, c => c.toUpperCase())) + (j ? ' ' : /^les /.test(FX_IN[g.f]) ? ' en prennent ' : ' en prend ') + `<b>${fxPct(F, g.a)} %</b>`).join(', ');
  const end = F.mode === 'past' && r ? `Votre solde a gagné <b>${blE(r.a)}</b>.` : F.mode === 'past' && sh ? `Votre solde a baissé de <b>${blE(sh.a)}</b>.` : fr ? `<b>${blE(fr.a)}</b> restent libres${fxPct(F, fr.a) != null ? ', ' + fxPct(F, fr.a) + ' %' : ''} : l'imprévu ou l'épargne les rempliront.`
    : r ? `Il reste <b>${blE(r.a)}</b>${fxPct(F, r.a) != null ? ', ' + fxPct(F, r.a) + ' % de ce qui rentre' : ''}.` : sh ? `Les sorties dépassent les rentrées de <b>${blE(sh.a)}</b> : la différence est prise sur votre solde.` : 'Tout ce qui rentre ressort.';
  const kept = (fam.sav || 0) + (fam.inv || 0), sv = kept && !U.slice(0, 2).some(g => g.f === 'sav' || g.f === 'inv') ? `<b>${blE(kept)}</b> partent ${fam.sav && fam.inv ? 'vers l\'épargne et la Bourse' : fam.inv ? 'vers la Bourse' : 'vers l\'épargne'}${fxPct(F, kept) != null ? ', ' + fxPct(F, kept) + ' %' : ''}. ` : '';
  return (top && fxBase(F) > 0 ? top + '. ' : '') + sv + end;
}
/* le détail d'un groupe isolé : son poids, ses opérations, et l'outil qui le règle (une échéance du mois type : sa feuille) */
const FX_GO = { fixe: ['Chaque mois', 'sub', 'monthly'], abo: ['Vos abonnements', 'aboGo', ''], vie: ['Montant par jour', 'sub', 'daily'], trip: ['Voyages et projets', 'sub', 'trips'], exc: ['À venir, sur l\'accueil', 'tab', 'home'], sav: ['Épargne', 'tab', 'savings'], inv: ['Bourse', 'tab', 'invest'], paie: ['Paies', 'sub', 'pay'], reg: ['Chaque mois', 'sub', 'monthly'] };
const fxEvery = x => x.every > 1 ? FREQ[x.every] + ', ' + blE(x.full) : 'chaque mois';
function fluxDetail(F, k) {
  const g = F.src.concat(F.use).find(x => x.k === k); if (!g) return '';
  const f = fxF(g), c = FX[f][2], p = fxPct(F, g.a), pd = fxPerDay(F, g.a), mx = g.items.length ? g.items[0].a : 1, ty = F.mode === 'type', one = /^r:/.test(k) && g.items[0];
  const when = x => ty ? fxEvery(x) : F.mode === 'month' ? (x.n >= .95 ? Math.round(x.n) + ' fois par mois' : 'en moyenne, ' + Math.round(x.n * 12) + ' fois par an') : x.n > 1 ? x.n + ' fois' : 'le ' + dm(x.i);
  const past = F.mode === 'past', rows = past && k === 'vie' ? `<p class="fx-p2">Ce que vos soldes ont perdu en dehors des opérations passées : achats du jour et imprévus compris.</p>`
    : past && k === 'rest' ? '<p class="fx-p2">Ce que votre solde a gagné entre la veille de la paie et la fin du cycle.</p>'
    : past && k === 'short' ? '<p class="fx-p2">Les sorties ont dépassé les rentrées : votre solde a baissé d\'autant.</p>'
    : k === 'vie' && g.plan != null ? `<p class="fx-p2"><b>${blD(g.g)}</b> dépensés depuis ${cdW('la paie, d\'après vos mises à jour', 'le ' + dm(F.from) + ', d\'après vos achats notés')}${S.daily.on && Math.abs(g.g - g.plan) > 1000 ? `, <b class="${g.g > g.plan ? 'down' : 'up'}">${blD(Math.abs(g.g - g.plan))} de ${g.g > g.plan ? 'plus' : 'moins'}</b> que prévu` : ''}.${g.a > g.g ? ` Puis <b>${blD(g.a - g.g)}</b> pour les ${days(g.nx)} qui restent, à votre budget de chaque jour.` : ''}</p>`
    : k === 'vie' ? `<p class="fx-p2">${!S.daily.on ? '' : ty ? `Votre budget de chaque jour, <b>${blD(F.daily)}</b>, sur un mois ordinaire : comme si chaque semaine se passait ainsi, sans voyage ni semaine fixée.`
      : `Votre budget de chaque jour, celui de la courbe : <b>${blD(Math.round(g.a / (g.items[0] && g.items[0].n || 1)))}</b> en moyenne${F.mode === 'month' ? '' : ' sur ' + g.items[0].n + ' jours'}, jours de voyage ou de projet exclus.`}</p>`
    : k === 'free' ? `<p class="fx-p2">Ce qui reste une fois payés les échéances, les abonnements et le quotidien. Un vide, laissé tel quel : l'imprévu ou l'épargne le rempliront, l'app ne devine pas lequel.</p>`
    : k === 'rest' ? `<p class="fx-p2">Ce qui reste une fois tout payé, quotidien compris : de quoi épargner, ou une marge pour l'imprévu.</p>`
    : k === 'short' ? `<p class="fx-p2">${ty ? 'Un mois ordinaire coûte plus que ce qui rentre' : 'Les sorties prévues dépassent ce qui rentre sur la période'} : la différence vient de votre solde.</p>`
    : one ? `<p class="fx-p2">${one.every > 1 ? FREQ[one.every].replace(/^./, s => s.toUpperCase()) + ', <b>' + blE(one.full) + '</b> : ' + blE(one.a) + ' par mois.' : (one.ap ? 'Chaque mois, le lendemain de la paie.' : 'Chaque mois, le ' + one.day + '.')}${one.i != null ? ' Prochaine le ' + dm(one.i).replace(/\.?$/, '.') : ''}</p>`
    : g.items.map(x => `<div class="fx-row st"><span class="grow">${esc(x.label)}<span class="sub">${when(x)}</span><i class="fx-bar" style="width:${(x.a / mx * 100).toFixed(1)}%;background:${c}"></i></span><span class="amt">${blE(x.a)}</span></div>`).join('');
  const pg = featOn('prog') && (f === 'sav' || f === 'inv'), gk = pg ? ['Épargne programmée', 'progOpen', ''] : FX_GO[k];
  const go = one ? `<button class="bl-go" data-a="${pg ? 'progEdit' : 'editRule'}" data-v="${esc(k.slice(2))}">Modifier ›</button>` : gk && (k !== 'abo' || featOn('abos')) ? `<button class="bl-go" data-a="${gk[1]}" data-v="${gk[2]}">${gk[0]} ›</button>` : '';
  const dot = k === 'free' ? `<i class="fx-dot fx-free"></i>` : `<i class="fx-dot" style="background:${c}"></i>`;
  return `<section class="bl-sec fx-det"><div class="fx-dh">${dot}<span class="bl-h" style="margin:0">${esc(fxName(g))}</span><button class="link fx-x" data-a="fxPick" data-v="" aria-label="Revenir à l'ensemble">Tout voir</button></div>
<div class="fx-dn"><span class="num">${blE(g.a)}</span><span class="mut">${p != null && k !== 'short' ? p + ' % de ce qui rentre' + (F.mode === 'past' ? '' : ' · ') : ''}${F.mode === 'past' ? '' : blD(Math.round(pd)) + ' par jour'}</span></div>${rows}${go}</section>`;
}
/* sans groupe isolé : la liste, à toucher */
const FX_ONE = { fixe: 'échéance', sav: 'épargne programmée', inv: 'investissement programmé', reg: 'rentrée' };
function fluxLegend(F) {
  const past = F.mode === 'past', sub = g => past && g.k === 'vie' ? 'dépensé en dehors des opérations' : past && g.k === 'rest' ? 'votre solde a monté d\'autant' : past && g.k === 'short' ? 'votre solde a baissé d\'autant' : g.l ? FX_ONE[g.f] + ', ' + fxEvery(g.items[0]) : g.k === 'vie' ? (F.mode === 'type' ? blD(F.daily) + ' par jour, chaque semaine pareille' : g.plan != null ? blD(g.g) + ' dépensés' + (g.a > g.g ? ', ' + blD(g.a - g.g) + ' à venir' : '') : 'votre budget de chaque jour') : g.k === 'paie' && F.mode === 'type' ? 'la paie habituelle' : g.k === 'free' ? 'pour l\'imprévu ou l\'épargne'
    : g.items.length ? g.items.slice(0, 3).map(x => esc(x.label)).join(', ') + (g.items.length > 3 ? '…' : '') : g.k === 'rest' ? 'une fois tout payé' : g.k === 'short' ? 'les sorties dépassent les rentrées' : '';
  const row = g => { const p = fxPct(F, g.a), dot = g.k === 'free' ? '<i class="fx-dot fx-free"></i>' : `<i class="fx-dot" style="background:${FX[fxF(g)][2]}"></i>`;
    return `<button class="fx-row" data-a="fxPick" data-v="${esc(g.k)}">${dot}<span class="grow">${esc(fxName(g))}<span class="sub">${sub(g)}</span></span><span class="amt">${blE(g.a)}${p != null && g.k !== 'short' ? `<small>${p} %</small>` : ''}</span></button>`; };
  return `<section class="bl-sec"><div class="bl-h">Où il va</div>${F.use.map(row).join('')}</section><section class="bl-sec"><div class="bl-h">D'où il vient</div>${F.src.map(row).join('')}</section>`;
}
function fluxView() {
  const F = fluxData(), past = F.mode === 'past', back = `${backLink()}<div class="bl-nav"><span>${past ? 'Entrées et sorties du cycle' : 'Cash flow'}</span></div>`;
  const seg = past ? '' : `<div class="segs fx-seg" role="tablist">${FX_MODES.map(([m, l]) => `<button class="seg${F.mode === m ? ' on' : ''}" data-a="fxMode" data-v="${m}" aria-pressed="${F.mode === m}">${m === 'cycle' ? cdW(l, 'Ce débit') : l}</button>`).join('')}</div>`;
  if (!F.tin) return `<main class="page" style="gap:0">${back}${seg}<p class="bl-lede" style="margin-top:14px">Rien ne rentre ni ne sort sur cette période. Ajoutez votre paie et ce qui revient chaque mois : l'app vous montrera où va l'argent.</p></main>`;
  const sel = ui.fxSel && F.src.concat(F.use).some(g => g.k === ui.fxSel) ? ui.fxSel : '', anim = ui.fxAnim; ui.fxAnim = false;
  const foot = past ? 'Au réel : les opérations passées pendant le cycle, et pour le quotidien ce que vos mises à jour ont vu partir en dehors d\'elles.'
    : F.mode === 'type' ? 'Un mois ordinaire, sans rien qui bouge : la paie habituelle, les opérations de Chaque mois en cours ramenées au mois (une trimestrielle pour un tiers) et votre budget de chaque jour actuel. Ni voyages, ni opérations exceptionnelles : le libre est là pour eux, ou pour l\'épargne.'
    : F.mode === 'cycle' && cdOn() ? 'Au réel jusqu\'à aujourd\'hui : ce qui est passé, et vos achats le jour où vous les faites, pas le jour du débit. Puis ce qui est prévu jusqu\'au ' + dm(F.to) + '.'
    : F.mode === 'cycle' && F.use.some(g => 'g' in g) ? 'Au réel jusqu\'à aujourd\'hui : ce qui est passé et, pour le quotidien, ce que vos mises à jour ont vu partir. Puis ce qui est prévu jusqu\'à la paie. Les sommes à recevoir n\'y sont qu\'une fois arrivées.'
    : 'Calculé avec les montants du reste à vivre : opérations de Chaque mois, opérations exceptionnelles, voyages et projets, paies et votre budget de chaque jour. Les sommes à recevoir n\'y sont qu\'une fois arrivées.';
  return `<main class="page" style="gap:0">${back}
<section class="bl-hero" style="padding-bottom:8px">${seg}<div class="ab-big"><span class="num bl-big">${blE(fxBase(F))}</span><span>${F.mode === 'cycle' ? cdW(FX_WORD.cycle, 'rentrent sur cette période') : FX_WORD[F.mode]}</span></div><p class="bl-lede">${fluxLede(F)}</p><div class="bl-sub">${fluxWhen(F)}</div></section>
<div class="fx-chart${anim ? ' anim' : ''}">${fluxSVG(F, fluxLayout(F, FX_BIG), sel)}</div>
<div class="bl-sub fx-hint">${sel ? '' : 'Touchez une couleur pour l\'isoler.'}</div>
${sel ? fluxDetail(F, sel) : fluxLegend(F)}
<div class="fx-act"><button class="btn pri" data-a="fluxShare">Partager l'image</button></div>${F.mode === 'type' ? '<button class="link" data-a="sitOpen" style="align-self:flex-start;margin-top:14px">Et si votre situation changeait ?</button>' : ''}
<div class="bl-sub" style="padding:10px 0 24px">${foot}</div></main>`;
}
/* entrée, en tête de Chaque mois : le mois type en petit diagramme, familles regroupées */
function fluxCard() {
  if (!featOn('flux')) return ''; const F = fluxData('type'); if (!F.tin || fxBase(F) <= 0) return '';
  const fr = F.use.find(g => g.k === 'free'), sh = F.src.find(g => g.k === 'short');
  const sub = fr ? blE(fr.a) + ' libres' : sh ? blE(sh.a) + ' de plus que la paie' : '';
  return `<button class="dt-card fx-card" data-a="fluxGo"><span class="grow"><span class="dt-k">Cash flow</span><strong>Où va l'argent</strong><span class="sub">${blE(fxBase(F))} par mois${sub ? ' · ' + sub : ''}</span></span>${fluxSVG(fluxFold(F), fluxLayout(fluxFold(F), FX_MINI), '', true)}<span class="mut" aria-hidden="true">›</span></button>`;
}

/* la même, dans le bilan : les entrées et sorties du cycle terminé */
function fluxPastCard(p) {
  if (!featOn('flux')) return ''; const F = fluxPastOf(p); if (!F || !F.tin || fxBase(F) <= 0) return '';
  const r = F.use.find(g => g.k === 'rest'), sh = F.src.find(g => g.k === 'short');
  return `<button class="dt-card fx-card" data-a="fluxPast" data-v="${p}"><span class="grow"><span class="dt-k">Entrées et sorties</span><strong>Où est passé l'argent</strong><span class="sub">${blE(fxBase(F))} rentrés${r ? ' · ' + blE(r.a) + ' restés' : sh ? ' · ' + blE(sh.a) + ' pris sur le solde' : ''}</span></span>${fluxSVG(F, fluxLayout(F, FX_MINI), '', true)}<span class="mut" aria-hidden="true">›</span></button>`;
}
/* L'image à partager : le même tracé sur un canvas, à 1080 px de large, avec la période et le total. Montants masqués si l'app les masque. */
async function fluxImage(F) {
  try { await Promise.all(['400 30px Archivo', '650 30px Archivo', '750 30px Archivo'].map(f => document.fonts.load(f))); } catch (e) {}
  const cv = document.createElement('canvas'), c = cv.getContext('2d'), font = (w, px, cond) => { c.font = `${w} ${px}px Archivo, sans-serif`; try { c.fontStretch = cond ? 'condensed' : 'normal'; } catch (e) {} };
  /* la période, sur autant de lignes qu'il faut */
  const W = 1080, pad = 64, when = []; font(400, 30); fluxWhen(F).split(' ').forEach(w => { const l = when.length ? when[when.length - 1] + ' ' + w : w; if (when.length && c.measureText(l).width <= W - 2 * pad) when[when.length - 1] = l; else when.push(w); });
  const L = fluxLayout(F, FX_BIG), s = (W - 2 * pad) / L.W, head = 330 + 40 * (when.length - 1), foot = 110, H = Math.round(head + L.H * s + foot);
  cv.width = W; cv.height = H;
  c.fillStyle = '#FDFDFC'; c.fillRect(0, 0, W, H);
  font(650, 26); c.fillStyle = '#8A8D96'; c.fillText('CASH FLOW', pad, pad + 20);
  font(750, 120, true); c.fillStyle = '#101114'; c.fillText(blE(fxBase(F)), pad, pad + 150);
  const tw = c.measureText(blE(fxBase(F))).width; font(400, 36); c.fillStyle = '#575A63'; c.fillText(FX_WORD[F.mode], pad + tw + 20, pad + 150);
  font(400, 30); c.fillStyle = '#575A63'; when.forEach((l, j) => c.fillText(l, pad, pad + 210 + 40 * j));
  c.save(); c.translate(pad, head); c.scale(s, s);
  const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`, o = L.o;
  L.links.forEach(l => { const [x0, a0, b0, x1, a1, b1] = l.pts, m = (x0 + x1) / 2; c.beginPath(); c.moveTo(x0, a0); c.bezierCurveTo(m, a0, m, a1, x1, a1); c.lineTo(x1, b1); c.bezierCurveTo(m, b1, m, b0, x0, b0); c.closePath();
    if (l.k === 'free') { c.fillStyle = rgba(FX.free[2], .05); c.fill(); c.setLineDash([3, 2.5]); c.lineWidth = .7; c.strokeStyle = rgba(FX.free[2], .6); c.stroke(); c.setLineDash([]); }
    else { c.fillStyle = rgba(FX[l.f][2], l.side === 'src' ? .16 : .24); c.fill(); c.lineWidth = .5; c.strokeStyle = '#FDFDFC'; c.stroke(); } });
  L.nodes.forEach(n => { if (n.k === 'free') { c.setLineDash([2, 1.6]); c.lineWidth = .7; c.strokeStyle = FX.free[2]; c.strokeRect(n.x + .35, n.y + .35, o.nw - .7, Math.max(0, n.h - .7)); c.setLineDash([]); } else { c.fillStyle = FX[n.f][2]; c.fillRect(n.x, n.y, o.nw, n.h); } });
  c.fillStyle = '#101114'; c.fillRect(o.cx, L.cy, o.cw, L.fy - L.cy);
  if (L.cy + L.hc - L.fy > .5) { c.setLineDash([3, 2.5]); c.lineWidth = .8; c.strokeStyle = 'rgba(16,17,20,.55)'; c.strokeRect(o.cx + .4, L.fy + .4, o.cw - .8, L.cy + L.hc - L.fy - .8); c.setLineDash([]); }
  c.textAlign = 'center'; font(650, 10); c.fillStyle = '#8A8D96'; c.fillText('RENTRÉES', o.cx + o.cw / 2, L.cy - 16); font(700, 12.5); c.fillStyle = '#101114'; c.fillText(blE(fxBase(F)), o.cx + o.cw / 2, L.cy - 4);
  L.nodes.forEach(n => { const left = n.side === 'src', x = left ? n.x - 6 : n.x + o.nw + 6, p = fxPct(F, n.a), Y = fxLabY(n), yv = Y[Y.length - 1]; c.textAlign = left ? 'right' : 'left';
    font(400, 10.5); c.fillStyle = '#575A63'; n.lines.forEach((t, j) => c.fillText(t, x, Y[j])); font(700, 12.5); c.fillStyle = '#101114'; const v = blE(n.a); c.fillText(v, x, yv);
    if (!left && p != null) { const vw = c.measureText(v).width; font(500, 12.5); c.fillStyle = '#8A8D96'; c.fillText(' · ' + p + ' %', x + vw, yv); } });
  c.restore(); c.textAlign = 'left'; font(400, 24); c.fillStyle = '#8A8D96'; c.fillText('Solde · calculé sur le téléphone, le ' + dmy(T()), pad, H - 48);
  return cv.toDataURL('image/png');
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  fluxGo: () => { ui.fxPast = null; ui.view = 'flux'; ui.tab = 'home'; ui.sheet = null; ui.fxSel = ''; ui.fxAnim = true; window.scrollTo(0, 0); },
  fluxPast: v => { ui.fxPast = Number(v); ui.view = 'flux'; ui.tab = 'home'; ui.sheet = null; ui.fxSel = ''; ui.fxAnim = true; window.scrollTo(0, 0); },
  fxMode: v => { if (FX_MODES.some(([m]) => m === v) && (ui.fxMode || 'type') !== v) { ui.fxMode = v; ui.fxSel = ''; ui.fxAnim = true; } },
  fxPick: v => { ui.fxSel = v && ui.fxSel !== v ? v : ''; },
  fluxShare: () => {
    if (demo) { ui.flash = 'Mode test : rien ne sort du téléphone.'; return; }
    const F = fluxData(), name = 'solde-cash-flow-' + (F.mode === 'past' ? 'cycle-' + E.iso(F.from) : E.iso(T())) + '.png';
    fluxImage(F).then(url => {
      if (BR && BR.shareImage) { try { BR.shareImage(name, url.split(',')[1]); ui.flash = 'Image enregistrée dans Images › Solde'; } catch (e) { ui.flash = 'Partage impossible.'; } }
      else { const a = document.createElement('a'); a.href = url; a.download = name; a.click(); ui.flash = 'Image téléchargée'; }
      render();
    }, () => { ui.flash = 'Image impossible à créer.'; render(); });
    return true;
  }
});
