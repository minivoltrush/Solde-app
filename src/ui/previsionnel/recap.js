/* Prévisionnel · le récap d'un voyage ou d'un projet (préfixe vg). Un projet terminé n'a pas d'autre page : le toucher, où que ce soit, ouvre
   son récap (openTrip, vue 'trip'). Avant la fin, le même, provisoire, s'ouvre par un mot gris tout en bas de la page du projet (vgLink, vue
   'trecap'). À la fin, il s'ouvre de lui-même, une fois, à la place de l'accueil (vgCheck : au lancement, au retour dans l'app, après une mise à
   jour des soldes ; tr.seen, le jour où il a été montré ; settings.vgPop, activé d'office). Il se joue alors comme un film, « Revoir » le
   rejoue : chaque dépense, nommée à côté du total, se pose sur son jour (recap-film.js, qui dessine tout ; ici, seulement son horloge et sa fin).
   « Partager » en fait un GIF (recap-partage.js).
   Dépend de : E.tripRecap, tripPeers, tripReady (calc/recap-projet.js), E.blocks (calc/mosaique.js), scrubWrap (socle/graphe-doigt.js), trE
   (projet-jours.js), tripOf, tripIco, tripLeft, tripWhere (voyages.js), blE (solde/bilan.js), bestLivret (epargne/projets.js).
   Règle : les chiffres de la page du projet, et rien d'estimé sans le dire. Partout les mêmes couleurs : ce qui est noté en bleu clair, la vie
   en neutre (blanche sur le bleu, ardoise sur le clair, --vie) ; sans vie comptée, le noté prend le bleu plein. Une dépense s'ouvre d'un toucher
   pour être corrigée. */
const VG_SH = '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M8 7.5 12 3.5l4 4M5 12.5V18a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const VG_H = 150, VG_J = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
/* un voyage, ou un projet chez soi : les mots changent (départ, début) */
const vgAway = tr => !tr.home && !E.tripHome(tr.name, tr.ico);
const vgD = i => { const p = E.parts(i); return (p.d === 1 ? '1er' : p.d) + ' ' + MOIS_L[p.m]; };
/* « du 9 au 14 décembre 2026, 6 jours » */
function vgWhen(tr) {
  const p = E.parts(tr.start), q = E.parts(tr.end), n = tr.end - tr.start + 1;
  return n === 1 ? VG_J[p.wd].toLowerCase() + ' ' + vgD(tr.start) + ' ' + p.y : `du ${p.y !== q.y ? vgD(tr.start) + ' ' + p.y : p.m !== q.m ? vgD(tr.start) : p.d === 1 ? '1er' : p.d} au ${vgD(tr.end)} ${q.y}, ${days(n)}`;
}
/* la vie de ces jours : lue dans les soldes, ou comptée au montant prévu (« Sur mesure ») ; estimée depuis la dernière saisie, tant qu'il est en cours */
const vgLife = (C, est) => est ? 'vie estimée' : C.real ? 'vie courante' : 'vie, au montant prévu', vgUp = x => x[0].toUpperCase() + x.slice(1);
const vgName = (tr, s) => s.i == null ? 'Avant le ' + (vgAway(tr) ? 'départ' : 'début') : VG_J[E.parts(s.i).wd] + ' ' + vgD(s.i);
let vgNow = null; /* ce que la page montre, gardé pour la lecture au doigt et le film */

/* ---------- le bandeau : le total, puis le relief ---------- */
/* un montant en grand : [signe et euros, centimes] */
const vgCut = v => { const [a, b] = fmt(Math.abs(v)).replace(/\s?€$/, '').split(','); return [(v < 0 ? '−' : '') + a, `,${b} €`]; };
const vgNum = (v, ap) => { if (S.settings.hidden) return '••••'; const [a, b] = vgCut(v); return `${ap ? '<small class="a">≈</small>' : ''}${a}<small>${b}</small>`; };
const vgPanel = (a, n, v) => `<div class="vg-a">${a}</div><div class="num" id="vg-n">${n}</div><div class="vg-v">${v}</div>`;
/* ce que le total dit du budget, au centime : le même reste que l'accueil et le virement proposé (tripLeft) ; des jours manquent encore : aucun verdict */
function vgSay() {
  const { tr, C } = vgNow, g = C.gap, B = trE(tr.budget), abs = trE(Math.abs(g)), end = C.done && !C.miss;
  return Math.abs(g) < 100 && end ? `Tout juste votre budget de ${B}` : g < 0 ? `<b>${abs}</b> au-dessus de votre budget de ${B}` : end ? `<b>${abs}</b> sous votre budget de ${B}` : `Il reste <b>${abs}</b> sur ${B}`;
}
const vgVerdict = () => `<span class="vg-w${vgNow.C.gap < 0 ? ' ko' : ''}">${vgSay()}</span>`;
/* au repos : le total, et ce qu'il dit du budget */
const vgLine = C => C.miss ? `Dépensé, sans ${C.miss > 1 ? 'les ' + C.miss + ' derniers jours' : 'le dernier jour'}` : C.done ? 'Dépensé en tout' : C.now ? `Dépensé jusqu'ici, jour ${C.now} sur ${C.n}` : 'Déjà dépensé';
function vgRest() {
  const { C } = vgNow;
  return vgPanel(vgLine(C), vgNum(C.done ? C.total : C.spent, C.est), vgVerdict());
}
/* une étape lue au doigt : le jour, ce qui était dépensé jusque-là, ce qui s'est ajouté */
function vgRead(k) {
  const { tr, C } = vgNow, s = C.steps[k], life = s.life + s.est, one = s.L.length + (life > 0 ? 1 : 0) < 2, L = s.L.map(e => esc(e.label) + (one ? '' : ' ' + (e.amount > 0 ? '+' : '') + blE(Math.abs(e.amount)))).concat(life > 0 ? [vgLife(C, s.est) + (one ? '' : ' ' + blE(life))] : []);
  document.querySelectorAll('#vg-s .vg-k').forEach(g => g.classList.toggle('on', Number(g.dataset.k) === k));
  return vgPanel(vgName(tr, s) + (s.i == null ? '' : ` · jour ${s.n} sur ${C.n}`), vgNum(s.cum, C.steps.slice(0, k + 1).some(x => x.est > 0)), `<span class="vg-t">${s.fut && !s.v ? 'à venir' : s.unk && !s.v ? 'pas encore lu dans vos soldes' : s.v ? `<b>${s.v < 0 ? '−' : '+'} ${blE(Math.abs(s.v))}</b> ${L.join(', ')}` : 'rien ce jour-là'}</span>`);
}
/* les jours sous le relief : des numéros, le mois à chaque changement quand il y en a plusieurs ; jamais collés à « avant » ni à aujourd'hui */
function vgDays(tr, C) {
  const P = C.steps, N = P.length, many = E.parts(tr.start).m !== E.parts(tr.end).m || tr.end - tr.start > 30, st = Math.max(1, Math.ceil(N / (many ? 6 : 9))), nk = C.done ? -1 : P.findIndex(s => s.i === T()), first = P[0].i == null ? Math.ceil(N * .1) : 0; let m = -1;
  return P.flatMap((s, k) => {
    if (s.i == null) return nk > 0 && nk < first ? [] : [{ at: .5 / N, j: '', d: 'avant' }]; const on = k === nk; if (!on && ((N - 1 - k) % st || (k && k < first) || (nk >= 0 && Math.abs(k - nk) < st * .7))) return [];
    const p = E.parts(s.i), mo = many && p.m !== m; m = p.m;
    return [{ at: (k + .5) / N, c: on ? 'on' : s.fut ? 'f' : '', j: N < 8 ? JC[p.wd] + ' ' : '', d: p.d + (mo && N > 7 ? ' ' + MOIS_C[p.m] : '') }];
  });
}
const vgAxis = (tr, C) => vgDays(tr, C).map(x => `<span${x.c == null ? '' : ` class="${x.c}"`} style="left:${(x.at * 100).toFixed(1)}%">${x.j ? `<i>${x.j}</i>` : ''}${x.d}</span>`).join('');
/* Le relief : une marche par jour, du bas jusqu'à ce qui était dépensé ; en clair ce qui est noté, en plein la vie, hachuré ce qui est estimé, en
   corail ce qui passe le budget ; un remboursement se retire de la vie du même jour. Les plus grosses dépenses portent leur nom, du côté libre : à droite, dans l'ombre des jours suivants, puis à
   gauche, dans le ciel. Une fois terminé, un budget très loin au-dessus n'écrase pas le dessin : il est seulement dit. */
function vgShape(tr, C) {
  const P = C.steps, N = P.length, solo = !C.items.some(x => x.life); if (N < 2 || !C.items.length) return null;
  const near = !C.done || C.total >= tr.budget * .4, mx = Math.max(1, near ? tr.budget : 0, ...P.map(s => s.cum)) * (near ? 1.13 : 1.2), sw = 1000 / N, pad = N > 45 ? 0 : N > 14 ? sw * .07 : sw * .045, Y = v => (1 - Math.max(0, v) / mx) * VG_H;
  const box = (k, a, b, c) => { const h = Math.abs(Y(a) - Y(b)); return h > .05 ? [{ x: k * sw + pad, y: Math.min(Y(a), Y(b)), w: sw - 2 * pad, h, c }] : []; };
  const B = P.map((s, k) => { const was = s.cum - s.v, n = Math.max(0, s.noted), top = was + n, ov = near ? Math.max(was, tr.budget) : Infinity;
    return { u: box(k, 0, Math.min(was, s.cum), 'u'), b: s.v < 0 ? box(k, was, s.cum, 'r') : box(k, was, top, solo ? 'v' : 'n').concat(box(k, top, Math.max(top, s.cum - s.est), 'v'), box(k, Math.max(top, s.cum - s.est), s.cum, 'h'), s.cum > ov ? box(k, ov, s.cum, 'o') : []) }; });
  /* une étiquette ne passe pas sur le mot « budget », ni hors du dessin (w : sa place) */
  const yb = near ? Y(tr.budget) - 8 : 7, big = P.map((s, k) => ({ k, s, e: s.L.filter(e => e.amount < 0)[0], l: k / N > .45, y: (Y(s.cum - s.v) + Y(s.cum - s.v + s.noted)) / 2 })).filter(x => x.e && Y(x.s.cum - x.s.v) - Y(x.s.cum - x.s.v + x.s.noted) >= 14 && !((x.l ? x.k / N < .75 : (x.k + 1) / N < .26) && Math.abs(x.y - yb) < 15)).sort((a, b) => a.e.amount - b.e.amount).slice(0, 3);
  return { mx, pad, sw, B, y: near ? Y(tr.budget) : null, tags: big.map(({ k, e, l, y }) => { const at = (l ? N - k : k + 1) / N; return { l, y, s: e.label, a: -e.amount, at, w: Math.min(.46, 1 - at) }; }), miss: C.miss ? { at: (N - C.miss / 2) / N, y: (Y(C.total) + VG_H) / 2 - 12 } : null };
}
function vgRelief(tr, C) {
  const P = C.steps, N = P.length, G = vgShape(tr, C); if (!G) return ''; vgNow.g = G; /* le film finit sur ce dessin-là */
  const box = r => `<rect x="${r.x.toFixed(1)}" y="${r.y.toFixed(1)}" width="${r.w.toFixed(1)}" height="${r.h.toFixed(1)}" ${r.c === 'h' ? 'fill="url(#vg-hc)"' : `class="${r.c}"`}/>`;
  const g = G.B.map((x, k) => `<g class="vg-k" data-k="${k}">${x.u.map(box).join('')}<g class="vg-b">${x.b.map(box).join('')}</g></g>`).join('');
  const tag = ({ s, a, l, y, at, w }) => `<span class="vg-tg${l ? ' l' : ''}" style="top:${y.toFixed(1)}px;${l ? 'right' : 'left'}:${(at * 100).toFixed(1)}%${w < .459 ? `;max-width:${(w * 100).toFixed(1)}%` : ''}"><b>${esc(s)}</b>${blE(a)}</span>`, near = G.y != null;
  const svg = `<svg id="vg-s" viewBox="0 0 1000 ${VG_H}" preserveAspectRatio="none" role="img" aria-label="Ce qui a été dépensé, jour après jour"><defs><pattern id="vg-hc" width="7" height="5" patternUnits="userSpaceOnUse" patternTransform="scale(2.4 1)"><path d="M0 5L7 0" stroke="#fff" stroke-width="1.3"/></pattern></defs>${g}</svg>${near ? `<i class="vg-bl" style="top:${G.y.toFixed(1)}px"></i>` : ''}<span class="vg-bt" style="top:${near ? (G.y - 15).toFixed(1) : 0}px">budget ${blE(tr.budget)}${near ? '' : ', bien plus haut'}</span>${G.tags.map(tag).join('')}${G.miss ? `<span class="vg-un" style="left:${(G.miss.at * 100).toFixed(1)}%;top:${G.miss.y.toFixed(1)}px">?</span>` : ''}`;
  return `<div class="vg-g" id="vg-g">${scrubWrap('trecap', svg, P.map(s => ({ t: s.i == null ? tr.start - 1 : s.i, v: s.cum })), { fx: k => (k + .5) / N, panel: 'vg-p', panelFn: vgRead, rest: () => { document.querySelectorAll('#vg-s .on').forEach(g => g.classList.remove('on')); return vgRest(); } })}</div><div class="vg-ax${N === 7 ? ' n7' : ''}">${vgAxis(tr, C)}</div>`;
}

/* les couleurs du dessin : [classe, mot] ; une seule se passe de légende */
const vgKeys = C => { const G = C.items.some(x => x.life) ? [C.count && ['n', 'dépenses notées'], C.steps.some(s => s.life > 0) && ['v', vgLife(C)], C.est && ['h', 'vie estimée']].filter(Boolean) : []; return G.length > 1 ? G : []; };
/* il y a un film à voir, donc à partager */
const vgCan = C => C.steps.length > 2 && C.spent > 0;
/* sous le relief : ses couleurs et « Partager », quand la moitié était partie, et ce qui n'est pas compté */
function vgFacts(tr, C) {
  const G = vgKeys(C), h = C.half, L = [];
  if (C.done && !C.miss && C.steps.length > 2 && C.total > 0) {
    const b = Math.round(C.before / C.total * 100), P = b >= 5 ? `${b} % avant le ${vgAway(tr) ? 'départ' : 'début'}` : '', H = h && h.i != null && h !== C.steps[C.steps.length - 1] ? h.n === 1 ? 'dès le premier jour' : `le ${VG_J[E.parts(h.i).wd].toLowerCase()} ${vgD(h.i)}` : '';
    if (P && H) L.push(`${P}, la moitié ${H}.`); else if (H) L.push(`La moitié était partie ${H}.`); else if (P) L.push(P + '.');
  }
  if (C.only) L.push(C.hab ? 'Votre quotidien a continué à côté, hors de ce total.' : 'Seules les dépenses notées sont comptées.');
  const lg = G.length ? `<div class="vg-lg">${G.map(([k, l]) => `<span><i class="${k}"></i>${l}</span>`).join('')}</div>` : '', fx = L.length ? `<div class="vg-fx">${L.join(' ')}</div>` : '', go = vgCan(C) ? `<button class="vg-sh" data-a="vpOpen">${VG_SH}Partager</button>` : '';
  return go ? `<div class="vg-ba">${lg || fx || '<span></span>'}${go}</div>${lg ? fx : ''}` : lg + fx;
}

/* ---------- la suite ---------- */
/* un projet fini, à côté d'autant de jours ordinaires, quand son budget remplaçait le quotidien : en tout et par jour */
function vgMore(C) {
  const u = C.usual, v = C.total, n = C.days; if (!C.done || C.miss || !(u > 0) || !(v > 0)) return ''; const by = (x, l, one) => `<small>${n > 1 ? blE(x / n) + ' par jour' + l : one}</small>`;
  return `<section class="vg-m"><h2>À côté ${n > 1 ? 'de ' + n + ' jours ordinaires' : 'd\'une journée ordinaire'}</h2><div class="vg-mn"><span class="num">${blE(Math.abs(v - u))}</span><span>de ${v >= u ? 'plus' : 'moins'}</span></div>
<div class="vg-mb${v < u ? ' moins' : ''}" aria-hidden="true"><i style="width:${(Math.min(u, v) / Math.max(u, v) * 100).toFixed(1)}%"></i></div><div class="vg-ml"><span>${blE(u)}${by(u, ' d\'habitude', 'd\'habitude')}</span><span>${blE(v)}${by(v, '', 'tout compris')}</span></div></section>`;
}
/* où l'argent est passé : la surface suit le montant ; le libellé est celui des dépenses, jamais une catégorie */
const VG_T = ['#A9B3F3', '#BCC4F6', '#CDD3F9', '#DBDFFA', '#E6E9FC'], VG_TS = ['#2236D9', '#5A69E5', '#A9B3F3', '#C6CDF8', '#DDE1FB'];
function vgBlocks(C) {
  const I = C.items, W = Math.max(284, Math.min(520, innerWidth - 36)), H = I.length > 5 ? 216 : I.length > 2 ? 178 : 104; if (I.length < 2) return '';
  const B = E.blocks(I.map((x, k) => ({ id: k, g: 'x', v: x.a })), W / H, 62 / H), solo = !I.some(x => x.life); let n = 0; const tint = I.map(x => x.life ? 'var(--vie)' : (solo ? VG_TS : VG_T)[Math.min(n++, 4)]);
  const nm = x => x.life ? 'Vie ' + (C.real ? 'courante' : 'prévue') : esc(x.l) + (x.n > 1 ? ` <small>× ${x.n}</small>` : '');
  return `<section><h2>Où est passé l'argent</h2><div class="vg-x" style="height:${H}px">${B.rects.map(r => { const x = I[r.id], w = r.w * W, h = r.h * H, c = tint[r.id]; return `<div class="${c === '#2236D9' || c === '#5A69E5' || c === 'var(--vie)' ? 'v' : ''}${w > 120 && h > 80 ? ' b' : ''}" style="left:${(r.x * 100).toFixed(2)}%;top:${(r.y * 100).toFixed(2)}%;width:${(r.w * 100).toFixed(2)}%;height:${(r.h * 100).toFixed(2)}%;--c:${c}"><div><b>${nm(x)}</b><span>${blE(x.a)}${w > 82 ? `<small>${Math.round(x.a / B.tot * 100)} %</small>` : ''}</span></div></div>`; }).join('')}</div>${B.small.length ? `<p class="vg-et">Et aussi : ${B.small.slice().sort((a, b) => b.v - a.v).map(r => I[r.id]).map(x => `${x.life ? nm(x) : esc(x.l)} ${blE(x.a)}${x.n > 1 ? ` en ${x.n} fois` : ''}`).join(', ')}.</p>` : ''}</section>`;
}
/* le carnet, un jour après l'autre : un rond à la taille de sa dépense, la date (et le total du jour s'il a plusieurs lignes), puis chaque
   dépense, à corriger d'un toucher. Sur un long projet, les jours sans rien de noté se rangent ensemble ; sur plusieurs mois, chaque mois se nomme */
function vgBook(tr, C) {
  const G = [], solo = !C.items.some(x => x.life), many = E.parts(tr.start).m !== E.parts(tr.end).m || tr.end - tr.start > 30, bare = s => !s.L.length && s.on;
  C.steps.forEach(s => { if (!s.v && !s.L.length && (C.only || !C.done || s.fut)) return; const p = G[G.length - 1]; if ((C.n > 12 || s.unk) && bare(s) && p && bare(p[0]) && p[0].unk === s.unk && E.parts(p[0].i).m === E.parts(s.i).m) p.push(s); else G.push([s]); });
  const mx = Math.max(1, ...C.steps.map(s => s.v)), sum = (Q, k) => Q.reduce((x, y) => x + y[k], 0); let m = -1;
  const line = (e, early) => { const w = [early ? dm(e.i) : '', E.tripState(S, e, T()).s === 'wait' ? tripWhere(e) : ''].filter(Boolean).join(', '); return `<button class="vg-e" data-a="editTripOp" data-v="${esc(e.id)}"><span>${esc(e.label)}${w ? ` <small>${w}</small>` : ''}</span><span${e.amount > 0 ? ' class="up"' : ''}>${e.amount > 0 ? '+' : ''}${trE(Math.abs(e.amount))}</span></button>`; };
  const day = Q => { const s = Q[0], z = Q[Q.length - 1], v = sum(Q, 'v'), est = sum(Q, 'est'), life = sum(Q, 'life') + est, one = Q.length === 1, r = v > 0 ? Math.max(8, Math.sqrt(v / Q.length / mx) * 34) : 7, nt = solo ? 0 : v > 0 ? Math.max(0, Math.min(100, (v - life) / v * 100)) : 0;
    const L = s.L.map(e => line(e, s.i == null)).concat(life > 0 ? [`<div class="vg-e l"><span>${vgUp(vgLife(C, est))}</span><span>${trE(life)}</span></div>`] : []), tag = one && C.top === s ? 'le plus cher' : one && C.low === s ? 'le plus calme' : '', o = s.on ? null : E.tripAt(S, s.i);
    if (s.unk) L.push('<div class="vg-e l"><span>Vie courante</span><span>?</span></div>');
    if (o) L.push(`<div class="vg-e l"><span>Jour compté dans ${tripIco(o)} ${esc(o.name)}</span></div>`);
    const p = s.i == null ? null : E.parts(s.i), mo = many && p && p.m !== m ? `<div class="vg-mo">${vgUp(MOIS_L[p.m])}</div>` : ''; if (p) m = p.m;
    return `${mo}<div class="vg-d${s.fut ? ' f' : ''}"><span class="vg-o"><i style="width:${r.toFixed(1)}px;height:${r.toFixed(1)}px;--p:${nt.toFixed(0)}%"${v > 0 ? '' : ' class="z"'}></i></span><div class="vg-dt"><b>${!p ? 'Avant' : one ? JC[p.wd] + ' ' + (p.d === 1 ? '1er' : p.d) : p.d + ' → ' + E.parts(z.i).d}</b>${L.length > 1 && v ? `<span class="num">${trE(v)}</span>` : ''}${tag ? `<small>${tag}</small>` : ''}</div><div class="vg-dl">${L.join('') || '<div class="vg-e l"><span>Rien</span></div>'}</div></div>`; };
  return `<section${solo ? ' class="vg-seul"' : ''}><div class="vg-bh"><h2>Jour par jour</h2><button class="btn" data-a="newTripOp" data-v="${esc(tr.id)}">Ajouter</button></div>${G.length ? G.map(day).join('') : '<div class="mut">Rien de noté, rien de dépensé.</div>'}</section>`;
}
/* les autres projets terminés de même nature : par jour quand ils remplacent le quotidien, en tout sinon ; chacun ouvre son récap */
function vgPeers(tr, C) {
  if (!C.done || C.miss) return ''; const A = E.tripPeers(S, tr, T()), me = A.find(x => x.id === tr.id); if (!me || A.length < 2) return '';
  const val = x => C.hab ? x.v : x.per, L = A.filter(x => x.id !== tr.id).slice(0, 5).concat(me).sort((a, b) => val(b) - val(a)), mx = Math.max(...L.map(val));
  return `<section><h2>À côté de vos autres ${C.hab ? 'projets, en tout' : 'voyages et projets, par jour'}</h2>${L.map(x => { const p = E.parts(x.tr.end), on = x.id === tr.id, tag = on ? 'div' : 'button'; return `<${tag} class="vg-q${on ? ' on' : ''}"${on ? '' : ` data-a="openTrip" data-v="${esc(x.id)}"`}><span class="grow"><span class="vg-qn"><b>${tripIco(x.tr)} ${esc(x.tr.name)}</b><small>${MOIS_C[p.m]} ${p.y}${C.hab ? '' : ' · ' + days(x.n)}</small></span><i style="width:${(val(x) / mx * 100).toFixed(1)}%"></i></span><strong>${blE(val(x))}</strong></${tag}>`; }).join('')}</section>`;
}
/* sous le bandeau : ce qu'il reste à faire, des soldes à mettre à jour ou un reste à mettre de côté */
function vgTodo(tr, C, t) {
  if (C.miss) return `<div class="vg-do"><span>Vos soldes datent du ${vgD(S.anchor)}\u00a0: mettez-les à jour pour finir ce récap.</span><button class="btn pri" data-a="openUpdate">Mettre à jour</button></div>`;
  const put = tripLeft(tr, E.tripRun(S, tr, t), t), best = put ? bestLivret(put) : null;
  return best ? `<div class="vg-do"><button class="btn pri" data-a="tripSweep" data-v="${put}">Mettre ${trE(put)} sur ${esc(addrName('s:' + best.id))}</button><button class="link" data-a="tripSweepNo">Non merci</button></div>` : '';
}
/* la page ; tr : le projet, terminé ou en cours */
function vgView(tr) {
  const t = T(), C = E.tripRecap(S, tr, t), big = Math.max(C.total, C.spent) >= 1e6; vgNow = { tr, C }; if (vgF && vgF.id !== tr.id) vgF = null;
  return `<main class="page vg${vgF ? ' play' : ''}"><div class="vg-top">${backLink()}<button class="btn" data-a="editTrip" data-v="${esc(tr.id)}">Modifier</button></div>
<div class="bleed blue vg-c"><div class="vg-h"><div><div class="vg-kk">${C.done ? 'Le récap' : 'Récap provisoire'}</div><h1>${esc(tr.name)}</h1><div class="mut">${vgWhen(tr)}</div></div><span class="vg-i" aria-hidden="true">${tripIco(tr)}</span></div>
<div class="vg-r${big ? ' big' : ''}"><div id="vg-p" class="vg-p">${vgRest()}</div>${vgCan(C) && !vgStill() ? '<button class="vg-re" data-a="vgPlay"><svg width="11" height="12" viewBox="0 0 11 12" aria-hidden="true"><path d="M1 1l9 5-9 5z" fill="currentColor"/></svg>Revoir</button>' : ''}</div>${vgRelief(tr, C)}${vgFacts(tr, C)}${vgTodo(tr, C, t)}</div>
${vgMore(C)}${vgBlocks(C)}${vgBook(tr, C)}${vgPeers(tr, C)}</main>`;
}
/* avant la fin : un mot gris tout en bas de la page du projet, dès qu'il y a quelque chose à relire */
const vgLink = (tr, t) => E.tripRecap(S, tr, t).spent > 0 ? '<button class="vg-lk" data-a="vgOpen">Récap provisoire</button>' : '';

/* ---------- le film ---------- */
let vgF = null;
const vgStill = () => { try { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
/* prêt à jouer : le prochain dessin de la page part de zéro (classe play), chaque image y pose les jours déjà montés ; app verrouillée ou
   quittée au milieu, il attend le retour à l'écran */
function vgFilm(id) { if (!vgStill()) { vgF = { id }; requestAnimationFrame(vgTick); } }
function vgTick(now) {
  const f = vgF; if (!f) return;
  if (!document.getElementById('vg-n') || !vgNow || vgNow.tr.id !== f.id || document.querySelectorAll('#vg-s .vg-k').length < 2) { f.no = (f.no || 0) + 1; if (f.no > 30) return vgEnd(); return requestAnimationFrame(vgTick); }
  if (f.C !== vgNow.C) { f.C = vgNow.C; f.F = vfOpen(); } if (!f.F || vfTick(f, now)) return vgEnd(); requestAnimationFrame(vgTick);
}
/* fin du film, ou un doigt posé dessus : tout est là */
function vgEnd() {
  vgF = null; const m = document.querySelector('.page.vg.play'), p = document.getElementById('vg-p'), o = document.getElementById('vf'); if (o) o.remove(); if (!m || !p) return;
  m.style.removeProperty('--k'); m.style.removeProperty('--m'); m.classList.remove('play'); m.classList.add('end'); setTimeout(() => m.classList.remove('end'), 700); document.querySelectorAll('#vg-s .vg-k').forEach(g => { g.style.opacity = ''; }); p.innerHTML = vgRest();
}
/* ce doigt-là ne fait rien d'autre : dessous attendaient, invisibles, « Revoir » ou « Mettre 44 € sur… » */
let vgTap = 0;
document.addEventListener('pointerdown', ev => { vgTap = 0; if (vgF && ev.target.closest && ev.target.closest('.vg-c')) { vgTap = ev.timeStamp || 1; vgEnd(); } }, true);
document.addEventListener('click', ev => { const t = vgTap; if (!ev.isTrusted) return; vgTap = 0; if (t && ev.timeStamp - t < 1500) { ev.stopImmediatePropagation(); ev.preventDefault(); } }, true);

/* ---------- l'ouverture d'elle-même ---------- */
/* le récap ouvert de lui-même est encore à l'écran : les autres feuilles automatiques (année, semaine en Bourse, nouvelle version) attendent */
const vgTop = () => !!ui.vgAuto && ui.view === 'trip' && ui.tripId === ui.vgAuto.id;
/* un projet terminé montré par un toucher n'a plus à s'ouvrir seul */
const vgSeen = id => { const tr = tripOf(id), t = T(); if (tr && !tr.seen && t > tr.end && t <= tr.end + 14) { tr.seen = t; keep(); } };
/* un projet vient de finir : son récap prend la place de l'accueil, une seule fois, jamais par-dessus autre chose. Vrai s'il s'ouvre ; à
   l'appelant de redessiner */
function vgCheck() {
  if (!S || !featOn('vgPop') || !navCalme()) return false;
  const tr = E.tripReady(S, T()); if (!tr) return false;
  vgSeen(tr.id); ui.tripId = tr.id; ui.view = 'trip'; ui.navY = 0; ui.vgAuto = { id: tr.id, at: Date.now() }; vgFilm(tr.id); return true;
}
/* une action d'Android arrive juste après l'ouverture de l'app (notification, widget) : elle passe d'abord, le récap reviendra */
function vgLater() { const a = ui.vgAuto, tr = vgTop() && Date.now() - a.at < 4000 && tripOf(a.id); if (tr) { delete tr.seen; keep(); vgF = null; ui.view = null; } ui.vgAuto = null; }
/* le récap à l'écran s'il attend une saisie, puis, elle enregistrée : le voilà exact, rejoué ; sinon c'est peut-être l'heure d'un autre */
const vgWait = () => ui.view === 'trip' && vgNow && vgNow.tr.id === ui.tripId && vgNow.C.miss ? ui.tripId : null;
function vgAfter(id) { if (id && ui.view === 'trip' && ui.tripId === id) { vgFilm(id); ui.navY = 0; render(); } else if (vgCheck()) render(); }
/* actions de cet écran (data-a) */
Object.assign(A, {
  vgOpen: () => { ui.view = 'trecap'; ui.tab = 'home'; ui.sheet = null; window.scrollTo(0, 0); },
  vgPlay: () => { vgFilm(ui.tripId); }
});
