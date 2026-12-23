/* Envies · un achat qui peut attendre : la file (vue ui.view = 'envies'), le par jour de chaque paie avec et sans les envies, l'ordre, les dépenses
   à date fixe étalées, ce qui est compté. Ouverte depuis Réglages › Prévisionnel et l'accueil.
   Dépend de : calc/envies.js (tout le calcul), realPace, hSpread, hRate (calc/history.js), matNow (solde/composer.js), pdTot (previsionnel/debiter.js),
   blE et blD (solde/bilan.js), fold (socle/replis.js), scrubWrap (socle/graphe-doigt.js), envies/feuille.js et fiche.js.
   Règle : l'écran n'invente aucun montant. Les options du calcul viennent toutes de wiO, la réserve se tient à jour dans save() (wiKeep), et le
   par jour du cycle en cours est celui de l'accueil. Rien n'est viré : la réserve sort seulement du reste à vivre.
   Fonction optionnelle « envies » : coupée, la réserve n'est plus retirée et rien ne s'affiche ; elle revient telle quelle. */
const wiOn = () => featOn('envies'), wiList = () => (S.envies || {}).list || [];
/* l'émoji : choisi, sinon deviné d'après le nom */
const WI_ICOS = ['🛍️', '☕', '🚲', '🎧', '📱', '💻', '🎮', '📷', '👟', '👗', '🧥', '⌚', '🛋️', '🛏️', '🧹', '🍳', '🎸', '📚', '🎁', '🧳', '🎟️', '💄', '🌿', '🔧'];
const WI_RE = [[/caf[ée]|expresso|bouilloire/i, '☕'], [/v[ée]lo|trottinette/i, '🚲'], [/casque|[ée]couteur|enceinte|hi-?fi/i, '🎧'], [/t[ée]l[ée]phone|smartphone|tablette/i, '📱'], [/ordi|\bpc\b|[ée]cran|clavier|imprimante/i, '💻'], [/console|\bjeux?\b|manette/i, '🎮'], [/photo|cam[ée]ra|objectif/i, '📷'], [/chaussure|basket|running/i, '👟'], [/robe\b|costume|chemise|v[êe]tement/i, '👗'], [/manteau|veste|doudoune/i, '🧥'], [/montre\b/i, '⌚'], [/canap|fauteuil|\btable\b|chaise|meuble|bureau|lampe/i, '🛋️'], [/\blit\b|matelas|couette/i, '🛏️'], [/aspirateur|lave-|s[èe]che-|m[ée]nage/i, '🧹'], [/\bfour\b|cuisine|robot|cocotte|frigo|po[êe]le/i, '🍳'], [/guitare|piano|musique|instrument/i, '🎸'], [/livre|liseuse|\bbd\b/i, '📚'], [/cadeau|anniversaire|no[ëe]l/i, '🎁'], [/valise|\bsac\b|bagage|week-?end/i, '🧳'], [/concert|billet|festival|spectacle/i, '🎟️'], [/parfum|soin|beaut[ée]/i, '💄'], [/plante|jardin|balcon/i, '🌿'], [/outil|perceuse|r[ée]paration/i, '🔧']];
const WI_FX = [[/assur|mutuelle/i, '🛡️'], [/imp[ôo]t|taxe|foncier/i, '🏛️'], [/contr[ôo]le|garage|r[ée]vision|pneu|voiture|moto/i, '🚗'], [/charge|copro|syndic|loyer/i, '🏠'], [/[ée]cole|cantine|scolaire|inscription/i, '🎓'], [/no[ëe]l|cadeau/i, '🎁'], [/vacance|train|avion|billet/i, '🧳']];
const wiGuess = (n, L, d) => (L.find(r => r[0].test(n || '')) || [0, d])[1];
const wiIco = e => esc(e.ico || wiGuess(e.name, WI_RE, WI_ICOS[0]));
/* une dépense à date fixe : le voyage garde son nom et son émoji */
const wiFx = f => { const tr = f.trip && f.kind === 'voyage' ? (S.trips || []).find(x => x.id === f.trip) : null; return { ico: tr ? tripIco(tr) : wiGuess(f.label, WI_FX, '📅'), name: esc(tr ? tr.name : f.label) }; };
/* montant au centime près, sans « ,00 » ; date, avec l'année si elle est loin */
const wiE = v => S.settings.hidden ? '•• €' : fmt(v).replace(/,00(\s?€)$/, '$1');
const wiD = i => dm(i) + (i - T() > 300 ? ' ' + E.parts(i).y : '');
/* un versement réduit pour une envie : par échéance (id) ou, pour la règle, d'ici sa fin ; ce qu'il devait être, et pour qui. null sinon */
const wiProg = id => { if (!wiOn()) return null; const e = wiList().find(x => x.way && x.way.w === 'vers' && (x.way.set || {})[id] !== undefined); return e ? { a: e.way.a, name: e.name } : null; };
const wiRule = id => { if (!wiOn()) return null; const e = wiList().find(x => x.way && x.way.w === 'vers' && x.way.rule === id && x.way.end >= T()); return e ? { to: e.way.to, end: e.way.end, name: e.name } : null; };
/* option coupée : les versements et montants par jour réduits pour une envie retrouvent leur valeur (sur une copie de S) */
function wiOff(n) { ((n.envies || {}).list || []).forEach(e => E.enUndo(n, T(), e)); return n; }
const wiTimes = n => ['', 'une fois', 'deux fois', 'trois fois'][n] || n + ' fois';

/* ---------- Ce que le calcul reçoit ---------- */
/* rythme : le plus cher du budget et du vrai rythme ; à garder et marge : le profil de « Mettre de côté » (partagé) */
function wiO() {
  const t = T(), CH = hChain(), dly = S.daily && S.daily.on ? S.daily.amount : 0, rp = realPace(), sp = hSpread(CH), prof = E.ASIDE[S.settings.asideP] ? S.settings.asideP : 'equi', P = E.ASIDE[prof], m = matNow(), mat = m == null ? 10000 : m;
  const pace = Math.max(dly, rp ? rp.v : 0), I = CH.filter(c => c.tot != null && c.H > 0), len = hActLen();
  return { pace, real: rp ? rp.v : null, dly, prof, mat, z: P.z, sd: sp ? sp.sd : Math.round(pace * .72), pend: pdTot(),
    /* un matelas retiré du reste à vivre (Composer) se garde en entier : le chiffre de l'accueil ne passe pas sous zéro à l'achat */
    floor: (S.settings.mix || {}).mat && m != null ? mat : Math.round(mat * P.f / 1000) * 1000,
    rate: i => { const r = hRate(I, i, t); return r ? { v: r.v, n: r.H / len } : null; } };
}
/* la file et sa comparaison « sans », gardées le temps d'un rendu */
let wiMm = null;
function wiX() { const t = T(); if (!wiMm || wiMm.s !== S || wiMm.t !== t) { const o = wiO(); wiMm = { s: S, t, o, X: E.enPlan(S, t, o) }; } return wiMm; }
/* dans save() : la part de la paie est prise, les dates refaites. Ce qui vient de se passer est gardé pour le message (wiSaid). */
function wiKeep() {
  wiMm = null; if (!S || !S.envies || !wiOn()) return; const V = S.envies;
  if (!(V.list || []).length && !(V.fix || []).length && !(V.past || []).length) { delete S.envies; return; }
  const ev = E.enKeep(S, T(), wiO()); if (ev && ev.part > 0 && ['saveUpdate', 'updOk'].includes(ui.lastAct)) ui.wiPart = ev.part;
}
const wiSaid = msg => { const p = ui.wiPart; ui.wiPart = 0; return p > 0 && !S.settings.hidden ? msg + ' · ' + wiE(p) + ' réservés' : msg; };

/* ---------- La file ---------- */
/* le par jour de chaque paie : avec les envies, sans elles, et ce qui arrive ce cycle-là. Le cycle en cours : les chiffres de l'accueil. */
function wiRows() {
  const { X, o } = wiX(), t = T(), bare = E.enBare(S, t), PB = E.enPlace(bare, t, o), s = E.summary(S, t), sb = E.summary(bare, t), lastK = Math.max(4, ...X.Q.filter(q => q.k != null).map(q => q.k), ...X.PL.fix.filter(z => z.op).map(z => z.m)), n = Math.min(X.C.length, lastK + 2);
  return X.C.slice(0, n).map((c, k) => { const had = k ? X.R[k - 1] : X.H; return { k, i: c.i, x1: c.x1, a: k ? E.enDay(X.PL, X.C, k, X.R[k]) : s.perDay, b: k ? E.enDay(PB, PB.C, k, 0) : sb.perDay, r: X.R[k], part: k ? X.R[k] - had : 0, got: X.Q.filter(q => q.k === k && !q.full).map(q => q.e), full: k ? [] : X.Q.filter(q => q.full).map(q => q.e), fix: X.PL.fix.filter(z => z.op && z.m === k).map(z => z.f.key) }; });
}
function wiChart(R, o, F) {
  const W = 357, H = 150, top0 = 30, n = R.length, st = W / n, bw = Math.min(42, st * .74), ok = R.filter(r => r.a != null), mx = Math.max(o.pace, ...ok.map(r => Math.max(r.a, r.b == null ? 0 : r.b))) * 1.02 || 1, y = v => H + top0 - Math.max(0, v) / mx * H, big = st >= 44, base = H + top0;
  const ic = r => r.full.concat(r.got).map(wiIco).concat(r.fix.map(k => { const f = F.find(x => x.key === k); return f ? wiFx(f).ico : ''; })).filter(Boolean);
  const svg = `<svg viewBox="0 0 ${W} ${base + 22}" class="wi-svg" role="img" aria-label="Par jour à chaque paie, avec et sans les envies"><defs><pattern id="wi-h" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="6" fill="#C8261B" fill-opacity=".28"/></pattern></defs>
<rect x="0" y="${y(o.pace).toFixed(1)}" width="${W}" height="${(base - y(o.pace)).toFixed(1)}" fill="url(#wi-h)"/>${R.map((r, k) => {
    const x = k * st + (st - bw) / 2, m = x + bw / 2, a = r.a, b = r.b, low = a != null && a < 0, L = ic(r), lab = a == null ? 'paie' : S.settings.hidden ? '••' : Math.round(a / 100) + (big ? ' €' : ''), yt = Math.min(y(a || 0), b != null && b > (a || 0) ? y(b) : 1e9), inB = a != null && !low && base - y(a) > 24;
    return `${b != null && a != null && b > a + 20 ? `<rect x="${x.toFixed(1)}" y="${y(b).toFixed(1)}" width="${bw.toFixed(1)}" height="${(base - y(b)).toFixed(1)}" rx="5" fill="#FDFDFC" stroke="#B9BBC2" stroke-dasharray="3 3"/>` : ''}${a != null ? `<rect x="${x.toFixed(1)}" y="${y(a).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(2, base - y(a)).toFixed(1)}" rx="${low ? 1 : 5}" fill="${low ? '#C8261B' : '#2236D9'}"/>` : ''}<text x="${m.toFixed(1)}" y="${(inB ? y(a) + 17 : yt - 6).toFixed(1)}" text-anchor="middle" font-size="${big ? 12.5 : 11.5}" font-weight="700" fill="${inB ? '#fff' : low ? '#C8261B' : '#575A63'}">${lab}</text>${L.length ? `<text x="${m.toFixed(1)}" y="${(yt - (inB ? 7 : 22)).toFixed(1)}" text-anchor="middle" font-size="${L.length > 1 ? 14 : 19}" class="wi-e">${L.slice(0, 2).join('')}</text>` : ''}<text x="${m.toFixed(1)}" y="${base + 16}" text-anchor="middle" font-size="11.5" fill="#575A63">${k ? MOIS[E.parts(r.i).m] : 'auj.'}</text>`;
  }).join('')}</svg>`;
  return scrubWrap('wi', svg, R.map(r => ({ t: r.i, v: r.a || 0 })), { fx: k => (k + .5) / n, panel: 'wi-pn', panelFn: k => wiPanel(R[k], F), rest: () => wiSay(R, wiX()) })
    + `<div class="wi-k"><span><i class="a"></i>par jour, avec les envies</span>${ok.some(r => r.b != null && r.b > r.a + 20) ? '<span><i class="b"></i>sans elles</span>' : ''}<span><i class="c"></i>sous ${o.real != null && o.real >= o.dly ? 'votre rythme réel' : 'votre budget'}, ${wiE(o.pace)}</span></div>`;
}
/* lecture au doigt : un cycle, à la place de la phrase */
function wiPanel(r, F) {
  const ev = r.got.concat(r.full).map(e => `${wiIco(e)} ${esc(e.name)}`).concat(r.fix.map(k => { const f = F.find(x => x.key === k); return f ? `${wiFx(f).ico} ${wiFx(f).name}` : ''; })).filter(Boolean);
  return `<span class="wi-pd">${r.k ? dm(r.i) : 'Aujourd\'hui'} → ${dm(r.x1)}</span> <b>${r.a == null ? 'paie demain' : blE(r.a) + ' par jour'}</b>${r.b != null && r.a != null && r.b > r.a + 20 ? ', ' + blE(r.b) + ' sans' : ''}<br><span class="wi-ps">${[r.part > 0 ? wiE(r.part) + ' mis de côté à cette paie' : '', r.r > 0 && !ev.length ? wiE(r.r) + ' réservés' : '', ev.length ? ev.join(', ') : ''].filter(Boolean).join(' · ') || 'rien à réserver'}</span>`;
}
/* la phrase au-dessus du graphique : ce que la file laisse par jour, au plus serré */
function wiSay(R, M) {
  const { X, o } = M, b = x => `<b>${x}</b>`, no = X.Q.find(q => q.k == null), ok = R.filter(r => r.a != null), lo = ok.reduce((m, r) => !m || r.a < m.a ? r : m, null), who = o.real != null && o.real >= o.dly ? 'ce que vous dépensez vraiment' : 'votre budget';
  if (no) return `Au rythme actuel, ${b(esc(no.e.name))} ne passe pas dans l'année. Touchez-la pour voir comment y arriver.`;
  if (!lo) return 'La paie arrive demain.';
  if (lo.a >= o.pace) return `Tout tient : par jour, vous restez à ${b(blE(lo.a))} au moins, au-dessus de ${who}.`;
  return `Le plus serré : ${b(blE(lo.a))} par jour ${lo.k ? 'à partir du ' + dm(lo.i) : 'd\'ici la paie'}, moins que ${who} (${wiE(o.pace)}).`;
}
/* ce que la façon choisie change, en trois mots */
function wiWayTxt(e) { const w = e.way; if (!w || (w.end != null && w.end < T())) return ''; const n = w.w === 'vers' ? Object.keys(w.set || {}).length : 0; return w.w === 'vers' ? `${esc(w.label)} à ${wiE(w.to)}, ${wiTimes(n)}` : w.w === 'jour' ? `${wiE(w.to)} par jour jusqu'au ${dm(w.end + 1)}` : `${wiE(w.to)} par jour tenus`; }
const wiWhen = q => q.full ? 'la somme est là' : q.k == null ? 'pas à ce rythme' : 'le ' + wiD(q.e.due != null ? q.e.due : wiX().X.C[q.k].i);
function wiRow(q, j, n) {
  const e = q.e, prevE = j ? wiX().X.Q[j - 1].e : null, sub = [wiWhen(q), q.got ? wiE(q.got) + ' de côté' : prevE && q.k != null ? 'après ' + esc(prevE.name) : '', wiWayTxt(e)].filter(Boolean).join(' · ');
  return `<div class="wi-r" data-id="${esc(e.id)}">${n > 1 ? `<button class="wi-gr" aria-label="Déplacer ${esc(e.name)}" data-a="wiNop"><i></i><i></i><i></i></button>` : ''}<button class="wi-rb" data-a="wiOpen" data-v="${esc(e.id)}"><span class="wi-ri" aria-hidden="true">${wiIco(e)}</span><span class="grow"><span class="wi-rt"><span>${esc(e.name)}</span><b>${wiE(e.a)}</b></span><span class="wi-bar"><i style="width:${(q.got / e.a * 100).toFixed(1)}%"></i></span><span class="sub">${sub}</span></span></button></div>`;
}
/* une dépense à date fixe, étalée ou pas d'un toucher */
function wiFixRow(f) {
  const x = wiFx(f), every = { 2: 'tous les deux mois', 3: 'chaque trimestre', 6: 'chaque semestre', 12: 'chaque année' }[f.every];
  return `<label class="wi-r fx"><span class="wi-ri" aria-hidden="true">${x.ico}</span><span class="grow"><span class="wi-rt"><span>${x.name}</span><b>${wiE(f.a)}</b></span>${f.on ? `<span class="wi-bar g"><i style="width:${Math.min(100, f.got / f.a * 100).toFixed(1)}%"></i></span>` : ''}<span class="sub">le ${wiD(f.i)}${f.on && every ? ', ' + every : ''} · ${f.on ? (f.got ? wiE(f.got) + ' de côté' : 'étalée') : 'étaler : ' + wiE(f.share) + ' par paie'}</span></span><input class="sw" type="checkbox" role="switch" data-ch="wiFix:${esc(f.key)}" aria-label="Étaler ${x.name}" ${f.on ? 'checked' : ''}></label>`;
}
/* ce qui entre dans le calcul, avec les vrais chiffres ; le profil règle ce qui reste sur le compte et la marge */
function wiCount(o, PL) {
  const V = E.progPlans(S, T()), last = Math.min(4, PL.C.length - 1), mg = k => eurUp(PL.mg[k]), H = wiE, prof = AD_PROF.map(p => `<button class="seg${o.prof === p[0] ? ' on' : ''}" data-a="wiProf" data-v="${p[0]}" aria-pressed="${o.prof === p[0]}">${p[1]}</button>`).join('');
  const L = [['Dépense par jour', H(o.pace), o.real == null ? 'votre budget : pas encore assez de saisies pour votre vrai rythme' : o.real >= o.dly ? `votre vrai rythme sur 30 jours${o.dly ? ' ; budget ' + H(o.dly) : ''}` : `votre budget ; en vrai ${H(o.real)}`],
    ['À garder sur le compte', H(Math.max(o.floor, S.saving || 0)), o.floor < o.mat ? (o.floor ? 'une part du matelas de ' + H(o.mat) : 'rien avec ce profil') : 'le matelas entier'],
    ['Marge pour l\'imprévu', o.z ? H(mg(1)) : H(0), o.z ? `à la prochaine paie, ${H(mg(last))} à la ${last + 1}e : plus c'est loin, plus la date est prudente` : 'aucune avec ce profil : la date peut reculer'],
    ['Virements programmés', V.length ? H(V.reduce((x, p) => x + p.month, 0)) : 'aucun', V.length ? V.map(p => esc(p.label) + ' ' + H(p.a)).join(', ') : ''],
    ['Échéances et voyages', 'à leur date', 'tout ce que l\'app connaît sur douze mois']];
  if (o.pend) L.push(['Déjà payé, pas débité', H(o.pend), 'retiré tout de suite']);
  return `<div class="wi-ct">${L.map(([l, v, s]) => `<div><span class="grow">${l}${s ? `<span class="sub">${s}</span>` : ''}</span><b>${v}</b></div>`).join('')}</div><div class="segs" style="margin-top:12px">${prof}</div><div class="mut" style="font-size:12.5px;line-height:1.4;margin-top:8px">${AD_PROF.find(p => p[0] === o.prof)[2]} Le même réglage que « Mettre de côté ».</div>`;
}
const eurUp = v => Math.ceil(v / 100) * 100;
/* rien ne se date sans dépense par jour ni salaire : dire quoi régler */
function wiNeed() {
  if (!S.daily || !S.daily.on || !(S.daily.amount > 0)) return ['Sans montant par jour, l\'app ne peut pas dire quand un achat passe.', 'Le régler', 'daily'];
  if (!(S.pay.salary > 0) && !(S.pay.list || []).some(p => p.amount > 0)) return ['Sans votre salaire, l\'app ne peut pas dire quand un achat passe.', 'L\'indiquer', 'pay'];
  return null;
}
const wiNeedHTML = N => `<div class="warn" style="display:flex;align-items:center;gap:10px"><span class="grow">${N[0]}</span><button class="btn" data-a="wiSet" data-v="${N[2]}">${N[1]}</button></div>`;
function enviesView() {
  const t = T(), V = S.envies || {}, L = wiList(), M = wiX(), { X, o } = M, F = E.enFixes(S, t, X.PL), past = (V.past || []).slice().reverse(), need = wiNeed(), on = L.length || F.some(f => f.on), back = `<button class="link" data-a="wiBack" style="align-self:flex-start">‹ ${ui.wiFrom && ui.wiFrom.tab === 'settings' ? 'Prévisionnel' : 'Solde'}</button>`;
  const total = E.held(S, t), R = on && !need ? wiRows() : null;
  const add = `<button class="btn${L.length ? '' : ' pri big'}" data-a="wiNew"${L.length ? '' : ' style="width:100%;margin-top:4px"'}>${L.length ? 'Ajouter' : 'Ajouter une envie'}</button>`;
  return `<main class="page wi" style="gap:0">${back}<div class="wi-h1"><h1>Mes envies</h1>${L.length ? add : ''}</div>
${need ? wiNeedHTML(need) : ''}${on && R ? `<p class="wi-say" id="wi-pn">${wiSay(R, M)}</p>${t - S.anchor > 3 ? `<button class="wi-old" data-a="openUpdate">Soldes saisis il y a ${days(t - S.anchor)} : mettez-les à jour pour des dates justes.</button>` : ''}${wiChart(R, o, F)}` : ''}
${L.length ? `<div class="wi-q">${X.Q.map((q, j) => wiRow(q, j, L.length)).join('')}</div><div class="mut wi-ft">${L.length > 1 ? 'Glissez ≡ pour changer l\'ordre : les dates se recalculent. ' : ''}${total ? `${wiE(total)} réservés en tout, toujours sur votre compte : rien n'est viré.` : ''}</div>`
    : `<p class="wi-say">Une machine à café, un vélo : un achat qui peut attendre. L'app dit à quelle paie il passe sans risque, et met de côté une part à chaque paie, sans rien virer.</p>${add}`}
${F.length ? `<div class="fz-h" style="margin-top:26px">À date fixe</div>${F.map(wiFixRow).join('')}<div class="mut wi-ft">Étalée, une dépense se réserve un peu à chaque paie au lieu de peser d'un coup sur la dernière.</div>` : ''}
<div style="margin-top:22px">${fold('wi-c', 'Ce qui est compté', '', AD_PROF.find(p => p[0] === o.prof)[1].toLowerCase() + ', ' + wiE(o.pace) + ' par jour', () => wiCount(o, X.PL))}
${past.length ? fold('wi-p', 'Achetées', String(past.length), '', () => numTable(['Achat', 'Prix', 'Le'], past.map(e => [`${wiIco(e)} ${esc(e.name)}`, wiE(e.paid), wiD(e.i) + (E.parts(e.i).y !== E.parts(t).y ? ' ' + E.parts(e.i).y : '')]))) : ''}</div></main>`;
}

/* changer l'ordre : la poignée ≡ suit le doigt, les autres lignes s'écartent ; au lâcher, la file est recalculée */
let wiDrag = null;
document.addEventListener('pointerdown', ev => {
  const g = ev.target.closest && ev.target.closest('.wi-gr'); if (!g) return; const row = g.closest('.wi-r'), L = [...document.querySelectorAll('.wi-q .wi-r')], k = L.indexOf(row); if (L.length < 2 || k < 0) return;
  ev.preventDefault(); try { g.setPointerCapture(ev.pointerId); } catch (e) {} wiDrag = { L, k, to: k, y: ev.clientY, h: row.offsetHeight, row }; row.classList.add('mv');
});
document.addEventListener('pointermove', ev => {
  const D = wiDrag; if (!D) return; const dy = ev.clientY - D.y; D.row.style.transform = `translateY(${dy}px)`; D.to = Math.max(0, Math.min(D.L.length - 1, D.k + Math.round(dy / D.h)));
  D.L.forEach((r, j) => { if (r !== D.row) r.style.transform = j > D.k && j <= D.to ? `translateY(${-D.h}px)` : j < D.k && j >= D.to ? `translateY(${D.h}px)` : ''; });
});
['pointerup', 'pointercancel'].forEach(k => document.addEventListener(k, () => {
  const D = wiDrag; if (!D) return; wiDrag = null; if (k === 'pointercancel' || D.to === D.k) { D.L.forEach(r => { r.style.transform = ''; r.classList.remove('mv'); }); return; }
  const ids = D.L.map(r => r.dataset.id), x = ids.splice(D.k, 1)[0]; ids.splice(D.to, 0, x); wiSort(ids);
}));
function wiSort(ids) { const n = E.copy(S); E.enOrder(n, T(), ids, wiO()); commit(n, 'Ordre changé, dates recalculées'); }
/* actions de cet écran (data-a) */
Object.assign(A, {
  wiView: () => { ui.wiFrom = { tab: ui.tab, sub: ui.sub, view: ui.view && !['envies', 'envie'].includes(ui.view) ? ui.view : null }; ui.view = 'envies'; ui.tab = 'home'; ui.sheet = null; window.scrollTo(0, 0); },
  wiBack: () => { const f = ui.wiFrom || {}; ui.wiFrom = null; ui.view = f.view || null; ui.tab = f.tab || 'home'; ui.sub = f.sub || ''; window.scrollTo(0, 0); },
  wiNop: () => true,
  wiSet: v => { ui.sheet = null; ui.view = null; ui.tab = 'settings'; ui.sub = v; window.scrollTo(0, 0); },
  wiProf: v => { S.settings.asideP = AD_PROF.some(p => p[0] === v) ? v : 'equi'; ui.asideAmt = null; save(); if (ui.sheet === 'envie') { ui.form.cut = null; ui.form.to = null; } }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  'wiFix:': (el, k) => { const n = E.copy(S); E.enFix(n, T(), k.slice(6), el.checked, wiO()); commit(n, el.checked ? 'Dépense étalée' : 'Dépense comptée d\'un coup'); }
});
