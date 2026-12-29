/* Épargne · les poches d'un livret : une part gardée pour un achat, avec son nom et son prix. La ligne de pastilles sous un livret (page Épargne), la bande
   de cartes dans sa fiche, la fiche d'une poche (ui.sheet = 'pot', ui.pot = son id), la créer ou la modifier ('potnew'), « C'est acheté » ('potbuy'), la
   carte de l'accueil, et le choix de la poche partout où l'on verse sur un livret (potChips).
   ui.form : potnew { id (modification), name, ico, grid (émojis ouverts), a : prix, sav : le livret, in : déjà de côté, own : ce montant a été tapé, tie :
   rattacher les virements qui portent son nom, back : { sheet, form, k } la feuille d'où l'on vient } ; potbuy { id, a : payé, date, take : reprendre la somme
   sur le livret, cc : le compte qui la reçoit, inP et inT : l'achat et le virement déjà dans les soldes ('' : deviné), stop, k : la saisie qui l'a révélé }.
   Dépend de : calc/poches.js (tout le calcul), E.moveIn (calc/epargne.js), bankBadge (socle/banques.js), scrubWrap (socle/graphe-doigt.js), oneIco
   (previsionnel/voyages.js), mixO (solde/composer.js), blE et blDot (solde/bilan.js), FREQ (solde/operations.js), chainOf et hTs (socle/etat.js).
   Règles : une poche ne change ni le solde du livret, ni le reste à vivre, ni un projet d'épargne ; ce qu'elle contient se lit dans les mouvements du
   livret, jamais dans un montant gardé ; ce qu'une feuille annonce est essayé sur une copie de S. Fonction optionnelle « envies » (son nom d'avant) : coupée,
   rien ne s'affiche, tout est gardé. */
const potOn = () => featOn('envies');
/* l'émoji : choisi, sinon deviné d'après le nom */
const POT_ICOS = ['🛍️', '☕', '🚲', '🎧', '📱', '💻', '🎮', '📷', '👟', '👗', '🧥', '⌚', '🛋️', '🛏️', '🧹', '🍳', '🎸', '📚', '🎁', '🧳', '🎟️', '💄', '🌿', '🔧'];
const POT_RE = [[/caf[ée]|expresso|bouilloire/i, '☕'], [/v[ée]lo|trottinette/i, '🚲'], [/casque|[ée]couteur|enceinte|hi-?fi/i, '🎧'], [/t[ée]l[ée]phone|smartphone|tablette/i, '📱'], [/ordi|\bpc\b|[ée]cran|clavier|imprimante/i, '💻'], [/console|\bjeux?\b|manette/i, '🎮'], [/photo|cam[ée]ra|objectif/i, '📷'], [/chaussure|basket|running/i, '👟'], [/robe\b|costume|chemise|v[êe]tement/i, '👗'], [/manteau|veste|doudoune/i, '🧥'], [/montre\b/i, '⌚'], [/canap|fauteuil|\btable\b|chaise|meuble|bureau|lampe/i, '🛋️'], [/\blit\b|matelas|couette/i, '🛏️'], [/aspirateur|lave-|s[èe]che-|m[ée]nage/i, '🧹'], [/\bfour\b|cuisine|robot|cocotte|frigo|po[êe]le/i, '🍳'], [/guitare|piano|musique|instrument/i, '🎸'], [/livre|liseuse|\bbd\b/i, '📚'], [/cadeau|anniversaire|no[ëe]l/i, '🎁'], [/valise|\bsac\b|bagage|week-?end/i, '🧳'], [/concert|billet|festival|spectacle/i, '🎟️'], [/parfum|soin|beaut[ée]/i, '💄'], [/plante|jardin|balcon/i, '🌿'], [/outil|perceuse|r[ée]paration/i, '🔧']];
const potGuess = n => (POT_RE.find(r => r[0].test(n || '')) || [0, POT_ICOS[0]])[1];
const potIco = p => esc(p.ico || potGuess(p.name)), potName = p => `${potIco(p)} ${esc(p.name)}`;
/* montant au centime près, sans « ,00 » ; date, avec l'année si elle est loin */
const potE = v => S.settings.hidden ? '•• €' : fmt(v).replace(/,00(\s?€)$/, '$1');
const potD = i => dm(i) + (Math.abs(i - T()) > 300 ? ' ' + E.parts(i).y : '');
/* la largeur du champ du prix suit ce qui est tapé */
const potCh = v => Math.max(1, Math.min(8, String(v || '').length || 1)) * .92 + .25;
/* un long prix s'écrit plus petit : le nom garde sa place */
const potBig = v => String(v || '').length > 5 ? ' lg' : '';
/* le livret : son nom, « votre Livret A » ou le nom que vous lui avez donné */
const potLab = a => a.name || (E.SAVING_TYPES[a.type] || {}).label || 'Livret', potMy = a => a.name ? esc(a.name) : 'votre ' + esc(potLab(a));
/* les poches ouvertes d'un livret : [{ p, v, flows }], dans l'ordre de création ; list : ses mouvements (E.savingOps), s'ils sont déjà lus */
const potRow = (a, list) => E.potRun(S, a, T(), list).L.filter(x => !x.p.done), potSav = id => (S.savings || []).find(a => a.id === id && E.potCan(a)) || null;
/* le reste à vivre affiché (parts de Composer comprises) d'un autre état que S */
const potRav = st => E.ravMix(st, E.summary(st, T()), mixO()).v;

/* ---------- Dans Épargne ---------- */
/* sous un livret, une seule ligne : ce que contiennent ses poches, trois au plus, les vides en dernier */
function potLine(a, list) {
  if (!potOn() || !(S.pots || []).some(p => p.sav === a.id && !p.done)) return ''; const L = potRow(a, list).sort((x, y) => (y.v > 0) - (x.v > 0)); if (!L.length) return '';
  return `<span class="lvp-l">${L.slice(0, 3).map(({ p, v }) => `<span class="lvp-g"><i style="width:${(v / p.a * 100).toFixed(1)}%"></i><b>${potIco(p)} ${blE(v)}</b></span>`).join('')}${L.length > 3 ? `<span class="lvp-m">+${L.length - 3}</span>` : ''}</span>`;
}
/* dans la liste des projets (projets.js) : les mêmes poches, en plus léger : un anneau autour de l'émoji à la place de la grande barre ; quatre, puis « Voir » */
const potRing = (p, f) => { const c = 2 * Math.PI * 16; return `<span class="wl-i" aria-hidden="true"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="16"/>${f > 0 ? `<circle class="on" cx="18" cy="18" r="16" stroke-dasharray="${(Math.min(1, f) * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 18 18)"/>` : ''}</svg><b>${potIco(p)}</b></span>`; };
function potWishes() {
  const L = potOn() ? E.potRank(S, T()) : [], cut = L.length > 5 && !ui.potW; if (!L.length) return '';
  const row = ({ p, acc, v, miss, full, ready }) => `<button class="row wl-r${full ? ' ok' : ''}" data-a="potOpen" data-v="${esc(p.id)}">${potRing(p, v / p.a)}<span class="grow">${esc(p.name)}<span class="sub">${full ? '<b>la somme est là</b>' : ready != null ? 'atteint le ' + potD(ready) : 'il manque ' + potE(miss)} · ${esc(potLab(acc))}</span></span><span class="wl-v"><b>${potE(v)}</b> / ${potE(p.a)}</span></button>`;
  return `<div class="wl"><div class="wl-h"><h3>Achats et envies</h3><span>gardés dans vos livrets</span></div>${(cut ? L.slice(0, 4) : L).map(row).join('')}${L.length > 5 ? `<button class="link" data-a="potAllW" aria-expanded="${!cut}">${cut ? 'Voir les ' + L.length : 'Voir moins'}</button>` : ''}</div>`;
}
/* des poches sans livret (il a été supprimé, ou n'existe pas encore) : elles prendront le prochain ajouté (E.potHost) */
function potLost() {
  const n = potOn() ? (S.pots || []).filter(p => !p.done && !E.potAcc(S, p)).length : 0;
  return n ? `<button class="row" data-a="newSaving" style="min-height:52px"><span class="grow">${n > 1 ? n + ' poches attendent' : 'Une poche attend'} un livret<span class="sub">Ajoutez-en un, ${n > 1 ? 'elles s\'y rangent' : 'elle s\'y range'}</span></span><span class="mut" aria-hidden="true">›</span></button>` : '';
}
/* une poche, en carte : la courbe de ce qu'elle contient, à la hauteur de son prix ; pleine, elle est bleue */
function potTile({ p, v, flows }) {
  const full = v >= p.a, W = 130, H = 44, t = T(), i0 = flows.length ? Math.min(flows[0].i, t) - 6 : t - 60, Y = x => (H - Math.min(1, x / p.a) * H).toFixed(1); let d = `M0 ${H}`;
  flows.forEach(f => { d += `H${((f.i - i0) / (t + 1 - i0) * W).toFixed(1)}V${Y(f.v)}`; }); d += 'H' + W;
  return `<button class="lvp-t${full ? ' ok' : ''}" data-a="potOpen" data-v="${esc(p.id)}"><span class="lvp-e" aria-hidden="true">${potIco(p)}</span><span class="lvp-n">${esc(p.name)}</span><span class="num lvp-v">${potE(v)}</span><span class="lvp-o">${full ? 'la somme est là' : 'sur ' + potE(p.a)}</span>${full ? '' : `<svg viewBox="0 -2 ${W} ${H + 2}" preserveAspectRatio="none" aria-hidden="true"><path class="a" d="${d}V${H}H0Z"/><path class="l" d="${d}"/></svg>`}</button>`;
}
/* dans la fiche d'un livret : ses poches, ce qui reste à côté, puis les achats faits, repliés ; now : la fiche montre une autre période, les poches restent
   celles d'aujourd'hui (et le choix de la période, dessous, ne bouge pas) */
function potBlock(a, list, now) {
  if (!potOn() || !E.potCan(a)) return ''; const R = E.potRun(S, a, T(), list), L = R.L.filter(x => !x.p.done), D = R.L.filter(x => x.p.done).map(x => x.p).sort((x, y) => y.done.i - x.done.i);
  const old = D.length ? `<details class="pv-got lvp-old"><summary>Achetées (${D.length})</summary>${D.map(p => `<button class="row" data-a="potOpen" data-v="${esc(p.id)}" style="min-height:44px"><span class="grow">${potName(p)}<span class="sub">le ${potD(p.done.i)}</span></span><span>${potE(p.done.a)}</span></button>`).join('')}</details>` : '';
  if (!L.length) return `<button class="row lvp-new" data-a="potNew" data-v="${esc(a.id)}" style="min-height:56px"><span class="grow">Garder une part pour un achat<span class="sub">Une poche dans ce livret : un nom, un prix</span></span><span class="mut" aria-hidden="true">›</span></button>${old}`;
  return `<div class="lvp"><div class="lvp-h"><h2>Poches${now ? '<small>aujourd\'hui</small>' : ''}</h2><button class="link" data-a="potNew" data-v="${esc(a.id)}">Nouvelle poche</button></div><div class="lvp-s">${L.map(potTile).join('')}</div><div class="lvp-r"><span>Le reste du livret</span><strong>${potE(R.rest)}</strong></div>${old}</div>`;
}
/* dans la liste des opérations d'un livret : la poche qu'un mouvement a servie */
const potTag = o => { const p = potOn() && o.pot ? E.potFind(S, o.pot) : null; return p ? 'dans ' + potName(p) : ''; };

/* ---------- La fiche d'une poche ---------- */
/* ce qu'elle dit : [en gras, dessous] */
function potSay(X) {
  const r = X.rules, n = X.next.filter(f => f.a > 0).length, miss = potE(X.miss), how = r.length === 1 ? `${potE(r[0].a)} ${r[0].every > 1 ? FREQ[r[0].every] : 'chaque mois'}` : r.length ? r.length + ' versements programmés' : n ? n + (n > 1 ? ' virements prévus' : ' virement prévu') : '';
  if (!X.acc) return ['Elle attend un livret', 'Ajoutez-en un dans Épargne : elle s\'y range.'];
  if (X.full) { let k = X.past.length - 1; while (k > 0 && X.past[k - 1].v >= X.p.a) k--; return ['La somme est là', 'depuis le ' + potD(X.past[k].i)]; }
  if (X.ready != null) return ['La somme sera là le ' + potD(X.ready), how + ' · il manque ' + miss];
  return ['Il manque ' + miss, r.length ? how + ' · pas avant cinq ans à ce rythme' : how || 'Aucun versement prévu vers cette poche'];
}
/* La courbe : ce qu'elle a contenu, en marches jusqu'à aujourd'hui, puis ce que les versements prévus y mettront, en hachures ; en haut, son prix. Elle se lit au doigt. */
function potChart(X) {
  const F = X.past.concat(X.next); if (!F.length) return ''; const t = T(), H = 112, goal = X.p.a, a = Math.min(F[0].i, t), z = X.p.done ? F[F.length - 1].i : Math.max(F[F.length - 1].i, t), pad = Math.max(3, Math.round((z - a) * .04)), i0 = a - pad, N = z + pad - i0 + 1;
  const V = new Array(N).fill(0), by = {}; let v = 0, k = 0; for (let i = 0; i < N; i++) { while (k < F.length && F[k].i <= i0 + i) { v = F[k].v; (by[F[k].i] = by[F[k].i] || []).push(F[k]); k++; } V[i] = v; }
  const W = 340, x = i => ((i - i0) / N * W).toFixed(1), Y = u => 3 + (1 - Math.min(1, u / goal)) * (H - 4), y = u => Y(u).toFixed(1), now = Math.min(t, i0 + N - 1);
  const line = (u, w) => { let d = `M${x(u)} ${y(V[u - i0])}`; for (let i = u + 1; i <= w; i++) if (V[i - i0] !== V[i - 1 - i0]) d += `H${x(i)}V${y(V[i - i0])}`; return d + 'H' + x(w + 1); }, past = line(i0, now), fut = X.next.length ? line(now, i0 + N - 1) : '', q = (now - i0 + .5) / N;
  const tip = p => { const L = by[p.t] || [], s = L.reduce((c, f) => c + f.a, 0); return `<strong>${potE(p.c)}</strong><br><span style="opacity:.75">${dm(p.t)} ${E.parts(p.t).y}${s ? ' · ' + (s > 0 ? '+' : '−') + potE(Math.abs(s)) : ''}${p.t > t ? ', prévu' : ''}</span>`; };
  const svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:${H}px;display:block" role="img" aria-label="Ce que contient la poche, au fil des versements"><defs><pattern id="lvph" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#F1F3FE"/><rect width="1.4" height="6" fill="#BAC2F6"/></pattern></defs>
<line x1="0" x2="${W}" y1="3" y2="3" stroke="#A3A6AE" stroke-dasharray="2 4" vector-effect="non-scaling-stroke"/>${fut ? `<path d="${fut}V${H}H${x(now)}Z" fill="url(#lvph)"/><path d="${fut}" fill="none" stroke="#2236D9" stroke-width="1.6" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>` : ''}
<path d="${past}V${H}H0Z" fill="#DDE2FC"/><path d="${past}" fill="none" stroke="#2236D9" stroke-width="2.4" vector-effect="non-scaling-stroke"/><line x1="0" x2="${W}" y1="${H}" y2="${H}" stroke="#D9DBE1" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>${X.p.done ? '' : `<i class="lvp-dot" style="left:${(q * 100).toFixed(2)}%;top:${y(V[now - i0])}px"></i>`}`;
  /* les dates : la première et la dernière laissent la place à « aujourd'hui » */
  const f0 = (F[0].i - i0) / N, end = X.p.done ? F[F.length - 1].i : X.next.length ? F[F.length - 1].i : null;
  return `<div class="lvp-ch"><span class="lvp-gl">${potE(goal)}</span>${scrubWrap('pot', svg, V.map((c, j) => ({ t: i0 + j, v: c / 100, c })), { Y: (u, j) => Y(V[j]), fx: j => (j + .5) / N, tip, col: '#2236D9' })}<div class="lvp-ax">${X.p.done || q > .42 ? `<span style="left:0">${dm(F[0].i)}</span>` : ''}${X.p.done ? '' : `<span class="n" style="left:clamp(34px,${(q * 100).toFixed(2)}%,calc(100% - 34px))">aujourd'hui</span>`}${end != null && (X.p.done ? f0 < .6 : q < .62) ? `<span style="right:0">${potD(end)}</span>` : ''}</div></div>`;
}
/* un mouvement de la poche ; un virement s'ouvre pour être corrigé */
const POT_K = { set: a => a > 0 ? 'Mis dans la poche' : 'Sorti de la poche', cut: () => 'Le livret est descendu plus bas', end: () => 'Rendu au livret' };
function potFlow(f, k) {
  const l = POT_K[f.k] ? POT_K[f.k](f.a) : /^Virement vers /.test(f.l || '') ? 'Virement' : f.l || (f.a > 0 ? 'Versement' : 'Retrait'), mv = /^mv:/.test(f.id || ''), own = !mv && f.id && !/^l:/.test(f.id), tag = mv || own ? 'button' : 'div';
  return `<${tag} class="row" ${mv ? `data-a="moveEdit" data-v="${esc(f.id.slice(3))}"` : own ? `data-a="potOp" data-v="${esc(f.id)}"` : ''} style="min-height:44px"><span class="d" style="min-width:52px">${dm(f.i)}</span><span class="grow">${esc(l)}</span><strong>${f.a > 0 ? '+' : '−'}${potE(Math.abs(f.a))}</strong></${tag}>`;
}
function potSheet() {
  const X = E.potSee(S, ui.pot, T()); if (!X) { ui.sheet = null; return ''; } const { p, acc } = X, k = acc ? S.savings.indexOf(acc) : -1, F = X.past.slice().reverse(), all = ui.potAll === p.id, [b, sub] = p.done ? [] : potSay(X);
  const where = acc ? `<button class="lvp-in" data-a="openSaving" data-v="${k}">dans ${potMy(acc)}</button>` : '';
  return head(`<span class="lvp-hd"><span aria-hidden="true">${potIco(p)}</span>${esc(p.name)}</span>`) + `<div class="lvp-top"><span class="num">${potE(p.done ? p.done.a : X.v)}</span>${p.done ? `<span class="mut">payé le ${potD(p.done.i)}</span>` : where}</div>
${potChart(X)}${p.done ? '' : `<div class="lvp-w"><b>${b}</b><span>${sub}</span></div>${acc ? `<div class="lvp-k"><button class="btn${X.full ? '' : ' pri'}" data-a="potPay" data-v="${esc(p.id)}">Verser</button><button class="btn${X.full ? ' pri' : ''}" data-a="potBuy" data-v="${esc(p.id)}">C'est acheté</button></div>` : ''}`}
${F.length ? `<h2 style="margin:8px 0 0">Mouvements</h2><div>${(all ? F : F.slice(0, 3)).map(potFlow).join('')}</div>` : ''}
<div class="lvp-ft">${F.length > 3 ? `<button class="link" data-a="potMore" data-v="${esc(p.id)}">${all ? 'Voir moins' : 'Voir les ' + F.length}</button>` : '<span></span>'}${p.done ? '<button class="link" data-a="potDrop">Retirer de la liste</button>' : `<button class="link" data-a="potEdit" data-v="${esc(p.id)}">Modifier la poche</button>`}</div>`;
}

/* ---------- Créer, modifier ---------- */
/* l'état une fois la poche enregistrée (sur une copie), et ce qu'elle contient alors ; free : au plus, ce que le livret a de libre */
function potTry(id) {
  const f = ui.form, t = T(), n = E.copy(S), was = f.id ? E.potFind(S, f.id) : null, acc = potSav(f.sav), a = parse(f.a), name = String(f.name || '').trim();
  const R = acc && E.potRun(S, acc, t), mine = R && f.id ? (R.L.find(x => x.p.id === f.id) || { v: 0 }).v : 0, free = R ? Math.max(0, R.rest + mine) : 0;
  E.potPut(n, t, { id: id || f.id || 'essai', name: name || 'Achat', ico: f.ico || '', a: a > 0 ? a : 1e12, sav: f.sav, ids: f.tie && acc ? E.potNamed(S, acc, name, t).ids : null, v: f.own || (was && was.sav !== f.sav) ? Math.max(0, parse(f.in) || 0) : null });
  return { n, v: E.potIn(n, id || f.id || 'essai', t), free, acc };
}
const potBank = (a, z) => bankBadge(a.bank, z || 20);
function potNewSheet() {
  const f = ui.form, L = (S.savings || []).filter(E.potCan), own = f.ico && !POT_ICOS.includes(f.ico);
  if (!L.length) return head('Nouvelle poche') + pjSwitch() + `<p class="mut lvp-p">Une poche garde une part d'un livret pour un achat. Ajoutez d'abord votre livret : son solde suffit.</p><button class="btn pri wi-go" data-a="newSaving">Ajouter un livret</button>`;
  return head(f.id ? 'Modifier la poche' : 'Nouvelle poche') + pjSwitch() + `<div class="wi-top"><button class="wi-ico" id="pn-e" data-a="potGrid" aria-label="Changer l'émoji" aria-expanded="${!!f.grid}"><span>${potIco(f)}</span></button><input id="pn-n" class="wi-n grow" type="text" maxlength="40" autocomplete="off" placeholder="PC portable" aria-label="Nom" value="${esc(f.name || '')}" data-in="form" data-v="name"${f.id ? '' : ' data-auto'}><label class="wi-pr"><input id="pn-a" class="num${potBig(f.a)}" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Prix" size="1" style="width:${potCh(f.a)}ch" value="${esc(f.a || '')}" data-in="form" data-v="a"><span class="num" aria-hidden="true">€</span></label></div>
${f.grid ? `<div class="ic-g" role="group" aria-label="Émoji">${POT_ICOS.map(e => `<button class="ic-b${e === f.ico ? ' on' : ''}" data-a="potIcon" data-v="${e}" aria-pressed="${e === f.ico}">${e}</button>`).join('')}<input class="ic-b ic-in${own ? ' on' : ''}" aria-label="Un autre émoji" placeholder="autre" value="${own ? esc(f.ico) : ''}" data-ch="potIco"></div>` : ''}
<div class="lvp-q"><div class="lvp-d" id="pn-l"><span>Dans</span>${L.length > 1 ? `<div class="hy" role="group" aria-label="Livret">${L.map(a => `<button class="hf${f.sav === a.id ? ' on' : ''}" data-a="potAcc" data-v="${esc(a.id)}" aria-pressed="${f.sav === a.id}">${potBank(a, 18)}${esc(potLab(a))}</button>`).join('')}</div>` : `<b>${potBank(L[0])}${esc(potLab(L[0]))}</b>`}</div>
<label class="lvp-d" for="pn-i"><span>Déjà de côté</span><span class="lvp-am"><input id="pn-i" class="in" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Déjà de côté" value="${esc(f.in || '')}" data-in="form" data-v="in"><span>€</span></span></label></div>
<div id="pn-h">${potHint()}</div><button class="btn pri wi-go" data-a="potSave">${f.id ? 'Enregistrer' : 'Ajouter'}</button>${f.id ? '<button class="link wi-del" data-a="potDrop">Supprimer la poche</button>' : ''}`;
}
/* sous les champs : ce que le livret a de libre, puis les virements qui portent déjà ce nom */
function potHint() {
  const f = ui.form, D = potTry(); if (!D.acc) return ''; const x = parse(f.in) || 0, a = parse(f.a) || 0, over = x > D.free, N = E.potNamed(S, D.acc, String(f.name || ''), T()), nm = esc(String(f.name || '').trim());
  const free = over ? `<b class="lvp-ko">Au plus ${potE(D.free)}</b> : c'est ce que ${potMy(D.acc)} a de libre` : a > 0 && x > a ? `<b class="lvp-ko">Au plus ${potE(a)}</b> : son prix` : `${potE(D.free)} de libre sur ${potMy(D.acc)}`;
  const tie = N.n || N.month ? `<div class="lvp-f"><span class="grow">${N.n ? `${N.n > 1 ? N.n + ' virements s\'appellent' : 'Un virement s\'appelle'} déjà « ${nm} »` : `Un versement s'appelle déjà « ${nm} »`}${N.month ? `<span class="sub">${N.n ? 'puis ' : ''}${potE(N.month)} par mois</span>` : ''}</span><button class="hf${f.tie ? ' on' : ''}" data-a="potTie" aria-pressed="${!!f.tie}">${f.tie ? 'Comptés' : N.a ? 'Compter ' + potE(N.a) : 'Compter'}</button></div>` : '';
  return `<div class="mut lvp-fr">${free}</div>${tie}`;
}
/* à la frappe : l'émoji et les virements proposés suivent le nom ; les champs ne sont pas redessinés (le clavier reste) */
function potLive(k) {
  const f = ui.form; if (k === 'name') { const i = document.querySelector('#pn-e span'); if (i && !f.ico) i.textContent = potGuess(f.name); if (f.tie) { f.tie = false; if (!f.own) potFill(); } }
  if (k === 'a') { const el = document.getElementById('pn-a'); if (el) { el.style.width = potCh(f.a) + 'ch'; el.classList.toggle('lg', !!potBig(f.a)); } } if (k === 'in') f.own = true;
  document.querySelectorAll('.wi-top .miss').forEach(e => e.classList.remove('miss')); const h = document.getElementById('pn-h'); if (h) h.innerHTML = potHint();
}
/* « déjà de côté », tant qu'on ne l'a pas tapé : ce que disent les virements rattachés */
function potFill() { const f = ui.form, v = potTry().v; f.in = v ? plain(v).replace(',00', '') : ''; const el = document.getElementById('pn-i'); if (el) el.value = f.in; }

/* ---------- C'est acheté ---------- */
const potBanks = () => (S.banks || []).filter(b => !isWallet(b) && E.counted(b));
/* le compte qui reçoit la somme : le dernier qui a servi avec ce livret, sinon le premier */
function potCc(sav) { const s = 's:' + sav, m = (S.moves || []).slice().reverse().find(x => (x.from === s && /^cc:/.test(x.to)) || (x.to === s && /^cc:/.test(x.from))), c = m && (m.from === s ? m.to : m.from), B = potBanks(); return c && B.some(b => 'cc:' + b.id === c) ? c : B[0] ? 'cc:' + B[0].id : ''; }
/* la saisie qui couvre le jour d (la première faite ce jour-là ou après), et un écart « de l'ordre du » prix */
const potSpan = (C, d) => C.find(c => c.tot != null && !c.err && !c.rec && c.prev && c.l.i >= d), potNear = (x, a) => a > 0 && Math.abs(x - a) <= Math.max(1500, a * .15);
/* Ce que l'achat change, essayé sur une copie : { n : l'état d'après, v0 et v1 : le reste à vivre avant et après, m : ce qui revient du livret, inP, inT }.
   Le virement de retour d'abord, puis l'achat : la saisie qui l'a déjà compté montre alors son prix, qui devient une dépense exceptionnelle. */
function potBuyTry() {
  const f = ui.form, t = T(), p = E.potFind(S, f.id), a = Math.max(0, parse(f.a) || 0), d = Math.min(t, f.date ? E.toDay(f.date) || t : t), was = d <= S.anchor, c = was ? potSpan(hChain(), d) : null, gap = c ? -Math.round(c.ord) : 0;
  const inP = was && (f.inP ? f.inP === 'y' : f.k != null || potNear(gap, a) || S.anchor - d >= 3), inT = was && (f.inT ? f.inT === 'y' : inP && !(gap > a / 2)), m = f.take && f.cc ? Math.min(E.potIn(S, f.id, t), a) : 0;
  const n = E.copy(S), now = Date.now(), last = (n.log || []).length ? hTs(n.log[n.log.length - 1]) : 0; if (!(a > 0)) return { p, a, d, was, inP, inT, m, n: null };
  if (m) E.moveIn(n, { id: 'v' + now, from: 's:' + p.sav, to: f.cc, amount: m, i: inT ? d : Math.max(d, S.anchor), lab: 'Achat ' + p.name, potF: p.id }, { t, now, last, seen: inT });
  E.potBuy(n, t, p.id, d, { a, x: inP ? null : { id: 'x' + now, i: Math.max(d, S.anchor + 1) }, stop: !!f.stop });
  if (inP) { const z = potSpan(chainOf(n), d); if (z && !z.exc && -z.ord > a / 2) { const l = n.log[z.k]; l.exc = a; l.wq = 1; } }
  return { p, a, d, was, inP, inT, m, n, v0: potRav(S), v1: potRav(n) };
}
/* l'effet sur le reste à vivre, en deux lignes */
function potBuyFx(D) {
  if (!D.n) return ''; const x = Math.round((D.v1 - D.v0) / 100), pay = D.m ? D.m >= D.a ? 'La poche paie tout l\'achat.' : `La poche paie ${potE(D.m)} sur ${potE(D.a)}.` : D.inP ? 'Déjà compté dans vos soldes.' : '';
  return !x ? `<div class="lvp-ok"><b>Votre reste à vivre ne bouge pas</b><span>${D.m >= D.a && !D.inP ? 'L\'argent était déjà mis de côté.' : pay}</span></div>`
    : `<div class="lvp-ok"><b>Reste à vivre : ${potE(D.v0)} <i aria-hidden="true">→</i> <span${D.v1 < 0 ? ' class="lvp-ko"' : ''}>${potE(D.v1)}</span></b><span>${x > 0 ? 'L\'achat y est déjà ; l\'argent du livret revient.' : pay || 'L\'achat sort de votre compte.'}</span></div>`;
}
function potBuySheet() {
  const f = ui.form, X = E.potSee(S, f.id, T()); if (!X || !X.acc || X.p.done) { ui.sheet = null; return ''; } const { p, acc } = X, D = potBuyTry(), B = potBanks(), v = Math.min(X.v, D.a || X.v), r = X.rules, cn = (B.find(b => 'cc:' + b.id === f.cc) || {}).name || '';
  return head(`<span class="lvp-hd"><span aria-hidden="true">${potIco(p)}</span>${esc(p.name)}</span>`) + `<div class="mut">Prix payé</div>${amountBox('pb-a', f.a, 'data-in="form" data-v="a" aria-label="Prix payé"', 'slim')}
${field('Acheté le', 'pb-d', 'date', 'date', `max="${E.iso(T())}" data-ch="pbDate"`)}
${X.v > 0 && B.length ? `<div class="lvp-tk"><label class="row"><span class="grow"><span id="pb-m">Reprendre ${potE(v)} sur ${acc.name ? esc(acc.name) : 'le ' + esc(potLab(acc))}</span><span class="sub">le virement vers ${B.length > 1 ? 'votre compte' : esc(cn)} est noté en même temps</span></span><input class="sw" type="checkbox" role="switch" data-ch="pbTake" aria-label="Reprendre la somme sur le livret" ${f.take ? 'checked' : ''}></label>${f.take && B.length > 1 ? `<div class="hy lvp-c" role="group" aria-label="Vers">${B.map(b => `<button class="hf${f.cc === 'cc:' + b.id ? ' on' : ''}" data-a="formSet" data-k="cc" data-v="cc:${esc(b.id)}" aria-pressed="${f.cc === 'cc:' + b.id}">${bankBadge(b.name, 18)}${esc(b.name)}</button>`).join('')}</div>` : ''}</div>` : ''}
${D.was ? `<div class="lvp-inn"><span>Déjà dans vos soldes du ${dm(S.anchor)} :</span><span>${[['inP', 'L\'achat', D.inP]].concat(D.m ? [['inT', 'Le virement', D.inT]] : []).map(([k, l, on]) => `<button class="hf${on ? ' on' : ''}" data-a="formSet" data-k="${k}" data-v="${on ? 'n' : 'y'}" aria-pressed="${!!on}">${l}</button>`).join('')}</span></div>` : ''}
${r.length ? `<label class="row" style="min-height:52px"><span class="grow">Arrêter ${r.length > 1 ? 'ses versements' : 'les ' + potE(r[0].a) + ' ' + (r[0].every > 1 ? FREQ[r[0].every] : 'par mois')}<span class="sub">Sinon ils continuent, dans le reste du livret</span></span><input class="sw" type="checkbox" role="switch" data-ch="pbStop" ${f.stop ? 'checked' : ''}></label>` : ''}
<div id="pb-e">${potBuyFx(D)}</div><button class="btn pri wi-go" data-a="potBuyGo">Enregistrer l'achat</button>`;
}
/* le prix à la frappe : seuls la somme reprise et l'effet se redessinent */
function potBuyLive() { const X = E.potSee(S, ui.form.id, T()), D = potBuyTry(), m = document.getElementById('pb-m'), e = document.getElementById('pb-e'); if (e) e.innerHTML = potBuyFx(D); if (m && X && X.acc) m.textContent = `Reprendre ${potE(Math.min(X.v, D.a || X.v))} sur ${X.acc.name || 'le ' + potLab(X.acc)}`; }

/* ---------- Choisir la poche, partout où l'on verse sur un livret ---------- */
/* d : la destination ('s:<id>' ou l'id du livret), val : la poche choisie, k : sa clé dans ui.form ; out : d'où l'argent part (pas de poche à créer) */
function potChips(d, val, k, out) {
  const a = potOn() && potSav(String(d || '').replace(/^s:/, '')); if (!a) return ''; const L = potRow(a); if (out && !L.length) return '';
  const cur = L.some(x => x.p.id === val) ? val : '', c = (v, l, p) => `<button class="hf${cur === v ? ' on' : ''}${p ? ' em' : ''}" data-a="formSet" data-k="${k}" data-v="${esc(v)}" aria-pressed="${cur === v}"${p ? ` aria-label="${esc(p.name)}"` : ''}>${l}</button>`;
  /* une poche se reconnaît à son émoji seul ; son nom s'écrit une fois touchée, ou si l'émoji ne la distingue pas (celui par défaut, ou le même qu'une autre) */
  const em = p => p.ico || (POT_RE.find(r => r[0].test(p.name || '')) || [])[1], solo = p => cur !== p.id && em(p) && L.filter(x => em(x.p) === em(p)).length === 1;
  return `<div class="hy lvp-c" role="group" aria-label="${out ? 'Pris sur' : 'Dans ce livret'}">${c('', out ? 'Le reste du livret' : 'Juste le livret')}${L.map(({ p }) => solo(p) ? c(p.id, potIco(p), p) : c(p.id, potName(p))).join('')}${out ? '' : `<button class="hf add" data-a="potFrom" data-k="${k}" data-v="${esc(a.id)}">+ Poche</button>`}</div>`;
}
/* la poche encore ouverte de ce livret, sinon rien : ce qu'une feuille enregistre */
const potOk = (d, id) => { const p = id && potOn() ? E.potFind(S, id) : null; return p && !p.done && p.sav === String(d || '').replace(/^s:/, '') ? id : ''; };
/* ce qu'une opération ou une nouvelle échéance (rule) garde de la poche choisie ; null : juste le livret */
const potSet = (d, id, rule) => { const p = potOk(d, id); return !p ? null : rule ? { pots: [{ i: 0, p }] } : { pot: p }; };
/* ce que devient une poche une fois m versés (négatif : retirés) : la jauge ; st : l'état sans le mouvement qu'on corrige */
function potFx(id, m, st) {
  const p = E.potFind(S, id); if (!p) return ''; const v = E.potIn(st || S, id, T()), z = Math.max(0, Math.min(p.a, v + m)), w = x => (x / p.a * 100).toFixed(1), over = v + m - p.a;
  return `<div class="lvp-x"><span class="lvp-b"><i style="width:${w(Math.min(v, z))}%"></i><i class="${m < 0 ? 'o' : 'n'}" style="width:${w(Math.abs(z - v))}%"></i></span><span class="lvp-bt"><span>${esc(p.name)}</span><span><strong>${potE(z)}</strong> sur ${potE(p.a)}${over > 0 && v < p.a ? `, ${potE(over)} à côté` : ''}</span></span></div>`;
}

/* ---------- Sur l'accueil ---------- */
/* dépensé sans explication, au prix d'une poche : c'était elle ? (l'écart de la dernière mise à jour, à 15 % près, 15 € au moins) */
function potAsk(P) {
  const c = hChain().filter(z => z.tot != null && !z.err && !z.rec).pop(); if (!c || !c.prev || c.exc || c.l.wq || c.l.i < T() - 7) return '';
  const x = -Math.round(c.ord), L = P.filter(p => p.a >= 3000 && potNear(x, p.a) && p.at <= c.l.i && E.potAcc(S, p)).sort((a, b) => Math.abs(x - a.a) - Math.abs(x - b.a)).slice(0, 3); if (!L.length) return '';
  return `<div class="rv-ask home"><div class="rv-q"><strong>${money(x)} de plus que prévu</strong> dépensés depuis la saisie du ${blDot(dm(c.prev.l.i))} C'était…</div><div class="rv-chips">${L.map(p => `<button class="rv-chip fit" data-a="potWas" data-v="${esc(p.id)}:${c.k}"><span>${potName(p)}</span><span class="rv-chip-a">${potE(p.a)}</span></button>`).join('')}<button class="rv-chip no" data-a="potWasNot" data-v="${c.k}">Rien de tout ça</button></div></div>`;
}
/* la carte du moment ; une seule : c'était l'achat ?, sinon la somme est là, dans les dix jours qui suivent le versement qui l'a remplie */
function potHomeCard() {
  const P = potOn() ? (S.pots || []).filter(p => !p.done) : []; if (!P.length) return ''; const ask = potAsk(P); if (ask) return ask;
  const t = T(), q = E.potFull(S, t - 10, t).filter(x => x.k === 'in' && !(x.p.mute >= x.i) && E.potIn(S, x.p.id, t) >= x.p.a).pop(); if (!q) return ''; const p = q.p;
  return `<section class="al wi-al2" role="status"><div class="al-r"><div class="grow"><div class="al-k">La somme est là</div><div class="num al-n">${potE(p.a)}</div></div><span class="wi-em" aria-hidden="true">${potIco(p)}</span></div><p class="al-t">${esc(p.name)}, dans ${blDot(potMy(E.potAcc(S, p)))}</p><div class="al-b"><button class="btn pri" data-a="potBuy" data-v="${esc(p.id)}">C'est acheté</button><button class="link" data-a="potMute" data-v="${esc(p.id)}:${q.i}">Plus tard</button></div></section>`;
}
/* actions de cet écran (data-a) */
const potNewId = () => { const b = 'k' + Date.now().toString(36); let k = 0; while (E.potFind(S, b + (k || ''))) k++; return b + (k || ''); };
/* « id:nombre » : un id importé peut contenir deux points */
const potCut = v => { const j = v.lastIndexOf(':'); return [v.slice(0, j), Number(v.slice(j + 1))]; };
Object.assign(A, {
  potAllW: () => { ui.potW = !ui.potW; },
  potOpen: v => { if (!E.potFind(S, v)) return; ui.pot = v; ui.potAll = ''; ui.sheet = 'pot'; ui.flash = ''; },
  potMore: v => { ui.potAll = ui.potAll === v ? '' : v; },
  /* depuis Budget ou l'Aide : le livret qui a des poches, sinon la première à créer ; la feuille s'ouvre sur place, la fermer ramène où l'on était */
  potGo: () => { const id = E.potHome(S, T()), k = id && (S.pots || []).some(p => !p.done && p.sav === id) ? S.savings.findIndex(a => a.id === id) : -1; if (k >= 0) A.openSaving(String(k)); else A.potNew(''); },
  /* v : le livret d'où l'on vient ; depuis une nouvelle opération : son nom et son montant */
  potNew: v => { const f = ui.sheet === 'op' && ui.form.mode === 'extra' ? ui.form : {}; ui.form = pjForm({ kind: 'buy', name: f.label || '', a: f.amount || '', sav: potSav(v) ? v : E.potHome(S, T()) || '' }); ui.sheet = 'potnew'; ui.flash = ''; if (ui.form.sav) guideFirst('poche'); },
  /* « + Poche », dans un virement ou une échéance : on y revient avec la poche créée */
  potFrom: (v, el) => { const b = { sheet: ui.sheet, form: ui.form, k: el.dataset.k }; ui.sheet = null; A.potNew(v); ui.form.back = b; },
  potEdit: v => { const p = E.potFind(S, v); if (!p) return; const c = E.potIn(S, v, T()); ui.form = pjForm({ kind: 'buy', id: p.id, name: p.name, ico: p.ico || '', a: plain(p.a).replace(',00', ''), sav: p.sav || E.potHome(S, T()) || '', in: c ? plain(c).replace(',00', '') : '' }); ui.sheet = 'potnew'; },
  potGrid: () => { ui.form.grid = !ui.form.grid; },
  potIcon: v => { ui.form.ico = ui.form.ico === v ? '' : v; ui.form.grid = false; },
  potAcc: v => { const f = ui.form; if (f.sav === v) return; f.sav = v; f.tie = false; if (!f.id && !f.own) f.in = ''; },
  potTie: () => { const f = ui.form; f.tie = !f.tie; if (!f.own) potFill(); },
  potSave: () => {
    const f = ui.form, name = String(f.name || '').trim(), a = parse(f.a), miss = !name ? 'pn-n' : !(a > 0) ? 'pn-a' : ''; if (miss) { if (guideMiss(miss, miss === 'pn-n' ? 'Il manque son nom.' : 'Il manque son prix.')) return; const el = document.getElementById(miss); if (el) { el.focus(); el.classList.add('miss'); } return true; }
    if (!potSav(f.sav)) return; const id = f.id || potNewId(), D = potTry(id), b = f.back; if (f.k !== undefined) D.n.projects.splice(f.k, 1); /* un projet devenu poche : elle le remplace */ prev = S; S = D.n; save(); ui.flash = '';
    if (b) { ui.form = b.form; ui.form[b.k] = id; ui.sheet = b.sheet; } else { ui.pot = id; ui.potAll = ''; ui.sheet = 'pot'; }
  },
  potDrop: () => { const id = ui.sheet === 'pot' ? ui.pot : ui.form.id, p = E.potFind(S, id); if (!p) return; const v = p.done ? 0 : E.potIn(S, id, T()), a = E.potAcc(S, p), n = E.copy(S); E.potDrop(n, id); commit(n, p.done ? p.name + ' : retirée de la liste' : 'Poche supprimée' + (v > 0 && a ? ` : ses ${potE(v)} restent sur le livret` : '')); return true; },
  potPay: v => { const p = E.potFind(S, v), X = p && E.potSee(S, v, T()); if (!X || !X.acc) return; const cc = potCc(p.sav); ui.form = Object.assign(nf(), { from: cc, to: 's:' + p.sav, pot: p.id, amount: '', date: E.iso(T()), lab: '', rule: false, seen: false, back: p.id }); ui.sheet = 'move'; ui.flash = ''; },
  potBuy: v => { const p = E.potFind(S, v); if (!p || p.done || !E.potAcc(S, p)) return; ui.form = Object.assign(nf(), { id: v, a: plain(p.a).replace(',00', ''), date: E.iso(T()), take: true, cc: potCc(p.sav), inP: '', inT: '', stop: false, k: null }); ui.sheet = 'potbuy'; ui.flash = ''; },
  potBuyGo: () => { const D = potBuyTry(); if (!D.n) { const el = document.getElementById('pb-a'); if (el) el.focus(); return true; } auditSrc = 'Achat · ' + D.p.name; commit(D.n, `${D.p.name} : achat enregistré, ${potE(D.a)}`); return true; },
  /* l'écart de la dernière mise à jour, c'était cet achat : la feuille s'ouvre au jour de cette saisie */
  potWas: v => { const [id, k] = potCut(v), l = (S.log || [])[k]; if (!l) return; A.potBuy(id); if (ui.sheet === 'potbuy') { ui.form.date = E.iso(l.i); ui.form.k = k; } },
  potWasNot: v => { const l = (S.log || [])[Number(v)]; if (l) { l.wq = 1; save(); } },
  potMute: v => { const [id, i] = potCut(v), p = E.potFind(S, id); if (p) { p.mute = i; save(); } },
  /* un mouvement saisi dans la fiche du livret */
  potOp: v => { const p = E.potFind(S, ui.pot), k = p ? S.savings.findIndex(a => a.id === p.sav) : -1; if (k < 0 || !S.savings[k].ops.some(o => o.id === v)) return; ui.sk = k; A.editSop(v); }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  potIco: el => { ui.form.ico = oneIco(el.value); ui.form.grid = false; return render(); },
  pbDate: el => { Object.assign(ui.form, { date: el.value, inP: '', inT: '', k: null }); return render(); },
  pbTake: el => { ui.form.take = el.checked; return render(); },
  pbStop: el => { ui.form.stop = el.checked; return render(); }
});
