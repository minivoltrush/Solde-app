/* Bourse · la cible : quoi acheter ce mois-ci (option settings.cible, coupée d'office ; vue ui.view = 'cible', onglet Bourse).
   Trois écrans, un compte à la fois : « Cible » (ui.tg.tab = 'but'), la part voulue de chaque ligne, des traits à glisser ; « Quoi acheter »
   ('achat'), la liste d'un versement, programmé ou tapé, puis « C'est acheté » ; « La suite » ('suite'), quand tout sera à sa place.
   ui.tg : { acc, tab, occ (échéance), m (montant tapé), G (parts voulues pas encore enregistrées, par ligne), open (ligne dépliée), got (achats
   qu'on vient d'enregistrer) }. S'ouvre depuis la Répartition de la page Bourse et depuis chaque ordre programmé d'un compte qui a une cible.
   Dépend de : E.tg* (calc/cible.js), E.ordPlace (calc/ordre.js), ordList, ordOf, ordQuote, ordLong, ordP, ordN, ordBase, ordActs
   (ordre-programme.js), clOf, clSync (clotures.js), lineEur, shortName, oid, syncPos (lignes.js), ordK (ordres.js), scrubWrap (graphe-doigt.js).
   Règles : Solde ne recommande aucun titre, il compte les parts de ceux que l'utilisateur a choisis ; rien n'est vendu ; un achat enregistré
   d'un toucher l'est au cours du moment, et se corrige dans son ordre. */
const tgOn = () => S.settings.cible === true;
/* la couleur d'une ligne (rang dans holdings), la même dans la Répartition et ici : de la plus grosse à la plus petite */
const PART_PAL = ['#2236D9', '#0F7A36', '#E0A100', '#C8261B', '#7B3FB8', '#0E8A9A', '#575A63'];
function partCol() {
  const M = {}, V = S.invest.holdings.map((h, k) => ({ k, v: h.avId ? 0 : (lineEur(h, S.invest.cache[h.sym]) || {}).ve || 0 })).filter(x => x.v > 0).sort((a, b) => b.v - a.v); V.forEach((x, n) => { M[x.k] = PART_PAL[n % 7]; });
  return (k, n) => M[k] || PART_PAL[(V.length + n) % 7];
}
const tgSum = L => L.reduce((s, x) => s + x, 0), tgPt = v => num(Math.abs(v), 1), tgSg = v => (Math.abs(v) < .05 ? '' : v > 0 ? '+' : '−') + tgPt(v), tgPts = v => tgPt(v) + (Math.abs(v) < 1.95 ? ' point' : ' points');
/* les comptes qui peuvent avoir une cible : au moins deux lignes cotées, du plus gros au plus petit */
function tgAccts() {
  const t = T(), ids = [...new Set(S.invest.holdings.filter(h => !h.avId && !isUnlisted(h)).map(h => h.acc || ''))];
  const A = ids.map(id => { const L = E.tgLines(S, t, id, ordQuote), a = (S.invest.accounts || []).find(x => x.id === id); return { id, L, v: tgSum(L.map(x => x.qty * (x.p || 0))), set: tgSum(L.map(x => x.t)) === 100, env: a ? envName(envOf(a)) : 'Vos lignes', bank: a ? a.bank || '' : '' }; }).filter(a => a.L.length > 1).sort((a, b) => b.v - a.v);
  A.forEach(a => { a.name = a.env + (a.bank && A.some(b => b !== a && b.env === a.env) ? ' ' + a.bank : ''); }); return A;
}
/* ce que montre l'écran : le compte choisi, ses lignes de la plus grosse à la plus petite, avec leur part voulue (enregistrée, en cours de réglage ou proposée) */
function tgData() {
  const u = ui.tg = ui.tg || {}, A = tgAccts(); if (!A.length) return null; const a = A.find(x => x.id === u.acc) || A.find(x => x.set) || A[0], col = partCol(), val = x => x.qty * (x.p || 0); u.acc = a.id;
  const all = a.L.slice().sort((x, y) => val(y) - val(x) || y.t - x.t || x.k - y.k).map((x, n) => Object.assign({}, x, { h: S.invest.holdings[x.k], nm: shortName(S.invest.holdings[x.k]), c: col(x.k, n) })), was = tgSum(all.map(x => x.t));
  let G = u.G ? all.map(x => u.G[x.k] || 0) : null; if (!G || tgSum(G) !== 100) G = a.set ? all.map(x => x.t) : was ? E.tgFix(all.map(x => x.t)) : E.tgStart(all);
  all.forEach((x, j) => { x.t = G[j]; }); return { a, A, all, G, was, set: a.set, ok: all.every(x => x.p > 0), L: all.filter(x => x.t > 0) };
}
/* L'échéance dont parle l'écran : celle d'où l'on vient, sinon celle à faire, sinon les achats des derniers jours, sinon la prochaine. act : une à venir seulement */
function tgOcc(D, act) {
  const O = ordList().filter(x => x.acc === D.a.id && (x.tg || x.state === 'placed' && !act)), to = x => x.state === 'due' || x.state === 'todo';
  return O.find(x => x.id === ui.tg.occ) || O.find(to) || (act ? null : O.filter(x => x.state === 'placed' && x.ords.some(y => y.q.i >= T() - 3)).pop()) || O.find(x => x.state === 'next') || null;
}
/* sans versement programmé : le montant du dernier jour d'achat sur ce compte, à 50 € près */
function tgLast(D) {
  const O = D.all.reduce((L, x) => L.concat((x.h.orders || []).filter(o => o.side === 'buy' && !o.init && o.i).map(o => ({ i: o.i, a: (o.qty * o.price + (o.fees || 0)) * ordK(x.h, o) }))), []), d = Math.max(0, ...O.map(o => o.i)), s = tgSum(O.filter(o => o.i === d).map(o => o.a)); return s ? Math.max(1, Math.round(s / 50)) * 5000 : 10000;
}
/* la liste d'un versement : b, les achats (null si un cours manque) ; own : un montant tapé, qui ne touche pas aux espèces déjà là */
function tgShop(D, act) {
  const x = tgOcc(D, act), by = {}; D.all.forEach(l => { by[l.k] = l; }); const L = x && x.tg ? x.tg.map(l => Object.assign({}, by[l.k], l)) : D.L, base = x ? x.m : tgLast(D), m = ui.tg.m != null ? Math.max(0, parse(ui.tg.m)) : base, own = !x || m !== base, c = own ? 0 : x.c;
  return { x, L, m, c, own, base, b: L.length && L.every(l => l.p > 0) ? E.tgBuy(L, m, c) : null };
}
/* la cible du compte d'un versement (dest), ou null : ses parts voulues, et rien d'autre, disent quoi acheter */
const tgOwn = dest => { const a = E.tgAcc(S, T(), dest, ordQuote); return a == null ? null : E.tgOf(S, T(), a, ordQuote); };
/* « 24 Monde et 8 Europe 600 » */
const tgAnd = L => L.length > 1 ? L.slice(0, -1).join(', ') + ' et ' + L[L.length - 1] : L[0] || '';
const tgHas = (L, b) => L.map((l, j) => ({ l, n: b.n[j], cost: b.costs[j] })).filter(x => x.n > 0).sort((x, y) => y.cost - x.cost);
const tgFrac = L => L.some(l => l.frac);
/* ---- Cible ---- */
/* les traits : entre deux lignes voisines de la barre */
function tgCuts(D) { const V = D.G.map((t, j) => j).filter(j => D.G[j] > 0); let s = 0; return V.slice(0, -1).map((j, n) => { const from = s; s += D.G[j]; return { a: j, b: V[n + 1], from, x: s }; }); }
/* au-dessus de la barre : le nom et la part, à l'aplomb de chaque ligne ; sans les noms s'ils ne tiennent pas, sans rien au-delà de six lignes */
function tgLabels(D) {
  const L = D.L, n = L.length, W = Math.min(window.innerWidth || 390, 480) - 36, fit = nm => { const w = L.map(x => Math.max(nm ? x.nm.length * 6.9 : 0, String(x.t).length * 14 + 24)); let s = 0; const at = L.map((x, j) => { const v = s / 100 * W; s += x.t; return j && j === n - 1 ? W - w[j] : v; }), X = at.slice(); for (let j = n - 2; j > 0; j--) X[j] = Math.min(X[j], X[j + 1] - w[j] - 8); for (let j = 1; j < n; j++) X[j] = Math.max(X[j], X[j - 1] + w[j - 1] + 8); return X.every((v, j) => Math.abs(v - at[j]) <= 26 && v + w[j] <= W + 1) ? X : null; };
  const nm = n < 6 ? fit(true) : null, X = nm || (n < 9 ? fit(false) : null); if (!X) return n > 14 ? '' : `<p>${L.map(x => `<b class="num" style="width:${x.t}%">${x.t < 3 ? '' : x.t}</b>`).join('')}</p>`; return L.map((x, j) => `<span style="${j && j === n - 1 ? 'right:0;text-align:right' : `left:${(X[j] / W * 100).toFixed(2)}%`}">${nm ? `<em>${esc(x.nm)}</em>` : ''}<b class="num">${x.t}\u00a0%</b></span>`).join('');
}
const tgSegs = (L, w) => L.map((x, j) => `<i style="width:${w(x, j).toFixed(2)}%;background:${x.c}"></i>`).join('');
const tgDash = D => tgCuts(D).map(c => `<i style="left:${c.x}%"></i>`).join('');
/* chaque ligne : ce qu'elle pèse, son retard ou son avance ; dépliée, sa part voulue au point près */
function tgRows(D) {
  const g = D.ok && E.tgGap(D.L), tol = D.ok && E.tgTol(D.L), V = D.ok ? tgSum(D.L.map(x => x.qty * x.p)) : 0;
  return D.all.map(x => {
    const j = D.L.indexOf(x), v = x.p ? Math.round(x.qty * x.p * 100) : null, on = ui.tg.open === x.k, late = j >= 0 && g && g[j] < -tol[j], st = j < 0 ? 'hors cible' : !g ? 'cours pas encore chargé' : late ? 'en retard de ' + tgPts(g[j]) : g[j] > tol[j] ? 'en avance de ' + tgPts(g[j]) : 'à sa place';
    return `<button class="tg-r" data-a="tgLine" data-v="${x.k}" aria-expanded="${on}"><i style="background:${j < 0 ? '#C9CCD3' : x.c}"></i><span class="grow"><b>${esc(x.nm)}</b><span class="sub">${x.qty ? ordP(x.qty, x.qty % 1 !== 0) + (v != null ? ' · ' + money(v) : '') : 'pas encore de part'}</span></span><span class="tg-e">${j < 0 ? '' : `<b>${V ? num(x.qty * x.p / V * 100, 1) + '\u00a0%' : ''}</b>`}<span class="sub${late ? ' on' : ''}">${st}</span></span></button>${on ? `<div class="tg-st"><span class="grow">Part voulue</span><button data-a="tgPut" data-v="${x.k}:-1" aria-label="Un point de moins"${x.t ? '' : ' disabled'}>−</button><b class="num" role="status">${x.t}\u00a0%</b><button data-a="tgPut" data-v="${x.k}:1" aria-label="Un point de plus"${x.t < 100 ? '' : ' disabled'}>+</button></div>` : ''}`;
  }).join('');
}
/* la conséquence, tout de suite : ce que le prochain versement achèterait avec cette cible */
function tgSay(D) {
  if (!D.ok || !D.L.length) return ''; const x = ordList().find(y => y.acc === D.a.id && ['todo', 'due', 'next'].includes(y.state)), a = x ? x.m : tgLast(D), b = E.tgBuy(D.L, a, x ? x.c : 0), L = tgHas(D.L, b);
  return `Avec ${blE(a)}${x ? ', le ' + dm(x.day) : ''} : ${L.length ? '<b>' + tgAnd(L.map(y => ordN(y.n, tgFrac(D.L)) + ' ' + esc(y.l.nm))) + '</b>' : b.why.includes('mini') ? 'pas encore un ordre de ' + blE(D.L[0].min) : 'pas encore une part'}`;
}
function tgBut(D) {
  const cuts = tgCuts(D), V = D.ok ? tgSum(D.L.map(x => x.qty * x.p)) : 0;
  return `<div><h1>Votre cible</h1><div class="tg-s">${esc(D.a.name)}${D.ok ? ' · ' + money(Math.round(D.a.v * 100)) : ''}</div></div>
${D.set ? '' : `<p class="tg-p">${D.was ? 'Une ligne a quitté ce compte : votre cible ne fait plus 100 %. Voici de quoi la refaire.' : 'Choisissez la part de chaque ligne. À chaque versement, Solde compte les parts à acheter pour vous en rapprocher, sans rien vendre.'}</p>`}
<div><div class="tg-k">Ce que vous voulez</div><div class="tg-lb" id="tg-lb">${tgLabels(D)}</div>
<div class="tg-bar" id="tg-bar"><div class="tg-sg" id="tg-sg">${tgSegs(D.L, x => x.t)}</div>${cuts.map((c, n) => `<span class="tg-h" role="slider" tabindex="0" data-b="${n}" aria-label="${esc(D.all[c.a].nm)}, face à ${esc(D.all[c.b].nm)}" aria-valuemin="0" aria-valuemax="${D.G[c.a] + D.G[c.b]}" aria-valuenow="${D.G[c.a]}" aria-valuetext="${D.G[c.a]} %" style="left:${c.x}%"><svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M4 2v8M8 2v8"/></svg></span>`).join('')}</div>
${V ? `<div class="tg-ds" id="tg-ds">${tgDash(D)}</div><div class="tg-low" id="tg-low">${tgSegs(D.L, x => x.qty * x.p / V * 100)}</div><div class="tg-k" style="margin:9px 0 0">Ce que vous avez</div>` : ''}
<p class="tg-p" style="margin-top:14px">Glissez un trait : la cible change, les titres à acheter suivent. Touchez une ligne pour régler au point près.</p><p class="tg-y" id="tg-sy" role="status">${tgSay(D)}</p></div>
<div id="tg-rs" class="tg-rs">${tgRows(D)}</div>
${D.a.id ? ordMinRow(D.a.id) : ''}
${D.set ? '' : '<button class="btn pri big tg-go" data-a="tgSet">Choisir cette cible</button>'}
<div class="tg-f">C'est votre choix, pas un conseil : Solde ne recommande aucun titre.${D.set ? '<br><button class="link" data-a="tgOff">Retirer la cible</button>' : ''}</div>`;
}
/* pendant le geste : la barre, les parts, les retards et les achats suivent, sans redessiner l'écran */
function tgLive() {
  const D = tgData(), $i = id => document.getElementById(id), bar = $i('tg-bar'); if (!bar) return; const V = D.ok ? tgSum(D.L.map(x => x.qty * x.p)) : 0, C = tgCuts(D);
  $i('tg-lb').innerHTML = tgLabels(D); $i('tg-sg').innerHTML = tgSegs(D.L, x => x.t); $i('tg-rs').innerHTML = tgRows(D); $i('tg-sy').innerHTML = tgSay(D); if ($i('tg-ds')) $i('tg-ds').innerHTML = tgDash(D); if ($i('tg-low') && V) $i('tg-low').innerHTML = tgSegs(D.L, x => x.qty * x.p / V * 100);
  bar.querySelectorAll('.tg-h').forEach((h, n) => { const c = C[n]; if (!c) return; h.style.left = c.x + '%'; h.setAttribute('aria-valuenow', D.G[c.a]); h.setAttribute('aria-valuetext', D.G[c.a] + ' %'); });
}
/* de nouvelles parts voulues : enregistrées aussitôt si le compte a déjà sa cible, sinon gardées jusqu'à « Choisir cette cible » */
function tgKeep(D, G, now) {
  if (D.set && now) { D.all.forEach((x, j) => { if (G[j]) x.h.tgt = G[j]; else delete x.h.tgt; }); ui.tg.G = null; save(); return; }
  ui.tg.G = {}; D.all.forEach((x, j) => { ui.tg.G[x.k] = G[j]; });
}
/* ---- Quoi acheter ---- */
const TG_WHY = { avance: () => 'déjà en avance', frais: () => 'l\'ordre serait trop petit pour ses frais', mini: l => 'l\'ordre ferait moins de ' + blE(l.min) + ', le minimum', cher: l => 'une part coûte ' + num(l.p) + ' €, l\'argent attend', apres: () => 'les autres sont plus en retard' };
/* l'écart de chaque ligne à sa part, en points : rond vide avant, plein après ; le trait est la cible */
function tgDots(L, g0, g1) {
  const M = Math.max(2.5, ...g0.concat(g1 || []).map(Math.abs)), k = 24 / M, X = v => 62 + v * k; /* la cible à 62 % : les noms tiennent à gauche */
  return `<div class="tg-dt">${L.map((l, j) => { const a = X(g0[j]), b = g1 ? X(g1[j]) : a, right = g0[j] >= 0, e = right ? Math.max(a, b) : Math.min(a, b); return `<div><b>${esc(l.nm)}</b>${g1 ? `<i class="ln" style="left:${Math.min(a, b).toFixed(1)}%;width:${Math.abs(a - b).toFixed(1)}%;background:${l.c}"></i><i class="o" style="left:${a.toFixed(1)}%;border-color:${l.c}"></i>` : ''}<i class="p" style="left:${b.toFixed(1)}%;background:${l.c}"></i><span class="${right ? 'r' : 'l'}" style="${right ? 'left:' + e.toFixed(1) : 'right:' + (100 - e).toFixed(1)}%">${tgSg(g0[j])}</span></div>`; }).join('')}</div>
<div class="tg-lg2">${g1 ? '<span><i class="o"></i>avant</span><span><i class="p"></i>après ces achats</span>' : '<span><i class="p"></i>aujourd\'hui</span>'}<span><i class="v"></i>la cible</span></div>`;
}
const tgLnE = D => `<div class="tg-k tg-kr"><span>Écart à votre cible</span><span>en points</span></div>`;
/* sous le montant : les parts, ce qu'il reste, l'écart avant et après, et le geste */
function tgList(D, B) {
  const { x, L, b, m, own } = B, fr = tgFrac(L); if (!b) return '<div class="mut">Les cours ne sont pas encore chargés : la liste s\'affiche ensuite.</div><button class="btn" data-a="refresh" style="align-self:flex-start">Actualiser</button>';
  const any = b.n.some(v => v > 0), R = L.map((l, j) => ({ l, n: b.n[j], cost: b.costs[j], why: b.why[j] })).sort((p, q) => q.cost - p.cost), nb = R.filter(r => r.n > 0).length;
  const row = r => `<button class="tg-b" data-a="openDetail" data-v="${r.l.k}"><span class="num tg-n${r.n ? '' : ' z'}${fr ? ' f' : ''}">${ordN(r.n, fr)}</span><span class="grow"><b>${r.n ? (r.n >= 2 ? 'parts ' : 'part ') + esc(xrDe(r.l.nm)) : esc(r.l.nm)}</b><span class="sub">${r.n ? money(r.cost - r.l.f) + ' · la part à ' + num(r.l.p) + ' €' : 'rien cette fois : ' + TG_WHY[r.why](r.l)}</span></span></button>`;
  const P = any ? null : E.tgPath(L, [m, x ? x.a : m], B.c, 24), w = P ? P.findIndex(p => p.n.some(v => v > 0)) : 0;
  return `<div>${R.map(row).join('')}<div class="tg-l"><span>${any ? 'Reste en espèces' + (b.fees ? ', ' + money(b.fees) + ' de frais comptés' : '') : 'En espèces, pour la prochaine fois'}</span><b>${money(b.left)}</b></div>${b.cost > m ? `<div class="tg-l"><span>Pris sur les espèces du compte, pour compléter une part</span><b>${money(b.cost - m)}</b></div>` : ''}</div>
${any ? '' : `<p class="tg-p">${b.why.includes('mini') ? 'Pas encore de quoi passer un ordre de ' + blE(L[0].min) + '.' : 'Pas encore une part à acheter.'}${w > 0 ? ` À ce rythme, ${w === 1 ? 'ce sera la prochaine fois' : 'dans ' + w + ' versements'}.` : ''}</p>`}
<div>${tgLnE(D)}${tgDots(L, E.tgGap(L), any ? E.tgGap(L, b.n) : null)}</div>
<div class="tg-ac">${x ? ordActs(x, any, 'tgDone', 'C\'est acheté', { page: true, early: own && any, nb }) : `<button class="btn pri big" data-a="tgDone"${any ? '' : ' disabled'}>C'est acheté</button><div class="mut od-n">${nb > 1 ? 'Les ' + nb + ' ordres sont enregistrés' : 'L\'ordre est enregistré'} au cours du moment ; le prix payé se corrige ensuite.</div>`}</div>`;
}
/* d'où vient le montant */
function tgFrom(B) {
  const { x, m, own, base } = B; if (!x) return ui.tg.m != null ? 'le montant à investir' : 'le montant de votre dernier jour d\'achat';
  if (own) return m > base ? blE(m - base) + ' de plus que votre versement' : blE(base - m) + ' de moins que votre versement';
  return x.m < x.a ? 'ce qu\'il reste de votre versement de ' + blE(x.a) : 'votre versement programmé';
}
/* après « C'est acheté » : les ordres enregistrés, à corriger d'un toucher si le prix payé était autre */
function tgGot(D, O, x) {
  const t = T(), Y = O.slice().sort((a, b) => b.q.qty * b.q.price - a.q.qty * a.q.price), g = D.ok && D.L.length ? E.tgGap(D.L) : null, nx = tgOcc(D, true), when = Math.max(...O.map(o => o.q.i));
  return `<div><div class="tg-k">${when === t ? 'Aujourd\'hui' : esc(ordLong(when))} · ${esc(D.a.name)}</div><h1>C'est acheté</h1></div>
<div>${Y.map(({ k, q }) => { const h = S.invest.holdings[k], fr = q.qty % 1 !== 0, e = Math.round(q.qty * q.price * ordK(h, q) * 100); return `<button class="tg-b" data-a="editOrder" data-v="${k}" data-k="${esc(q.id)}"><span class="num tg-n${fr ? ' f' : ''}">${ordN(q.qty, fr)}</span><span class="grow"><b>${q.qty >= 2 ? 'parts ' : 'part '}${esc(xrDe(shortName(h)))}</b><span class="sub">${money(e)} · ${num(q.price)} ${esc(h.pruCur === 'EUR' ? '€' : curLab(natOf(h)))} la part</span></span><span class="mut" aria-hidden="true">›</span></button>`; }).join('')}</div>
${O.some(o => o.q.guess) ? '<p class="tg-p">Enregistré au cours du moment. Un prix différent chez votre courtier ? Touchez l\'ordre pour le corriger.</p>' : ''}
${g ? `<div>${tgLnE(D)}${tgDots(D.L, g, null)}</div>` : ''}
${nx ? `<button class="row" data-a="tgNext" data-v="${esc(nx.id)}" style="min-height:56px"><span class="grow">Le prochain, ${esc(ordLong(nx.day))}<span class="sub">${blE(nx.a)}${nx.n ? ' : ' + tgAnd(nx.tg.filter(l => l.n > 0).sort((a, b) => b.cost - a.cost).map(l => ordN(l.n, nx.frac) + ' ' + esc(shortName(S.invest.holdings[l.k])))) : ''}</span></span><span class="mut" aria-hidden="true">›</span></button>` : ''}`;
}
function tgAchat(D) {
  const got = ui.tg.got ? S.invest.holdings.reduce((L, h, k) => L.concat((h.orders || []).filter(q => ui.tg.got.includes(q.id)).map(q => ({ k, q }))), []) : []; if (got.length) return tgGot(D, got, null);
  const B = tgShop(D), { x } = B, t = T(); if (x && x.state === 'placed') return tgGot(D, x.ords, x);
  const d = x ? x.day : t, inD = d - t, txt = plain(B.m).replace(/,00$/, ''), v = ui.tg.m != null ? ui.tg.m : txt;
  return `<div><div class="tg-k">${x && inD ? esc(ordLong(d)) + (inD > 1 ? ', dans ' + days(inD) : inD === 1 ? ', demain' : '') : 'Aujourd\'hui, ' + esc(ordLong(t))} · ${esc(D.a.name)}</div><h1>Quoi acheter</h1></div>
<div><div class="tg-m"><button data-a="tgStep" data-v="-1" aria-label="Moins">−</button><label class="so-v num"><span><b id="tg-w" aria-hidden="true">${esc(v) || '0'}</b><input id="tg-m" type="text" inputmode="decimal" autocomplete="off" value="${esc(v)}" data-in="tgm" aria-label="Montant à investir"></span> €</label><button data-a="tgStep" data-v="1" aria-label="Plus">+</button></div><div class="mut tg-mc" id="tg-mc">${tgFrom(B)}</div></div>
${x && x.day > x.i && x.i >= t - 1 ? `<div class="mut">Bourse fermée le ${dm(x.i)} : les ordres passent au ${dm(x.day)}.</div>` : ''}<div id="tg-sh" class="tg-sh">${tgList(D, B)}</div>`;
}
/* pendant la frappe du montant : la liste suit, le champ reste */
function tgIn(v) { ui.tg.m = v; const D = tgData(), B = D && tgShop(D), $i = id => document.getElementById(id); if (!B || !$i('tg-sh')) return; $i('tg-w').textContent = v || '0'; $i('tg-mc').textContent = tgFrom(B); $i('tg-sh').innerHTML = tgList(D, B); }
/* ---- La suite ---- */
const TG_NB = ['', 'Un', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept', 'Huit', 'Neuf', 'Dix', 'Onze', 'Douze'];
/* les versements à venir : montant et dates ; un seul versement programmé donne ses vraies dates, plusieurs leur total du mois, aucun le montant tapé */
function tgPlan(D, B, N) {
  const t = T(), P = E.progPlans(S, t).filter(p => p.kind === 'inv' && E.tgAcc(S, t, p.dest, ordQuote) === D.a.id), i0 = B.x ? B.x.i : t;
  if (P.length === 1) { const r = S.monthly.find(q => q.id === P[0].id), g = E.segs(r).slice(-1)[0]; return { a: P[0].a, every: P[0].every, dates: [i0].concat(E.shapeNext(g, i0, N - 1, S)) }; }
  const p0 = E.parts(i0); return { a: P.length ? tgSum(P.map(p => p.month)) : B.m, every: 1, dates: Array.from({ length: N }, (_, k) => k ? E.monthDay(p0.y, p0.m + k, p0.d) : i0) };
}
/* l'écart de chaque ligne sur un an, depuis que toutes sont là, puis avec les versements à venir : lu au doigt, la légende suit */
function tgChart(D, L, PA, PF, dates, tol) {
  const t = T(), H = 226, P = PA.slice(0, -1).concat({ i: t, g: E.tgGap(L), now: true }).concat(PF.map((p, k) => ({ i: Math.max(t + 1, dates[k]), g: p.gap, f: true }))), n0 = P.findIndex(p => p.now), x0 = P[0].i, x1 = P[P.length - 1].i, M = Math.max(2.5, tol * 1.3, ...P.reduce((z, p) => z.concat(p.g.map(Math.abs)), [])) * 1.12, X = i => (i - x0) / Math.max(1, x1 - x0) * 1000, Y = v => H / 2 - v / M * (H / 2 - 7), f1 = v => v.toFixed(1);
  const path = (j, a, b) => 'M' + P.slice(a, b + 1).map(p => f1(X(p.i)) + ' ' + f1(Y(p.g[j]))).join('L'), lg = k => { const p = P[k], y = E.parts(p.i); return `<b>${p.now ? 'Aujourd\'hui' : p.f ? 'Le ' + dm(p.i) : dm(p.i) + ' ' + y.y}</b>${L.map((l, j) => `<span><i style="background:${l.c}"></i>${esc(l.nm)} <strong>${tgSg(p.g[j])}</strong></span>`).join('')}`; };
  const svg = `<svg viewBox="0 0 1000 ${H}" preserveAspectRatio="none" width="100%" height="${H}" role="img" aria-label="Écart de chaque ligne à sa part voulue, en points, ${n0 ? 'sur un an puis ' : ''}avec vos prochains versements"><rect x="0" y="${f1(Y(tol))}" width="1000" height="${f1(Y(-tol) - Y(tol))}" fill="#F0F1F4"/><path d="M0 ${f1(Y(0))}H1000M${f1(X(t))} 0V${H}" stroke="#101114" stroke-width="1.4" vector-effect="non-scaling-stroke"/>${L.map((l, j) => `${n0 ? `<path d="${path(j, 0, n0)}" fill="none" stroke="${l.c}" stroke-width="2.6" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>` : ''}<path d="${path(j, n0, P.length - 1)}" fill="none" stroke="${l.c}" stroke-width="2.4" stroke-dasharray="1 6" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`).join('')}</svg>${L.map((l, j) => `<i class="tg-nd" style="left:${(X(t) / 10).toFixed(2)}%;top:${f1(Y(P[n0].g[j]))}px;background:${l.c}"></i>`).join('')}`;
  const ax = i => MOIS[E.parts(i).m] + (E.parts(i).y !== E.parts(t).y && i < t ? ' ' + E.parts(i).y : ''), at = X(t) / 10;
  return `<div class="tg-lg" id="tg-lg">${lg(n0)}</div><div class="tg-ch">${scrubWrap('tgc', svg, P.map(p => ({ t: p.i })), { fx: k => X(P[k].i) / 1000, panel: 'tg-lg', panelFn: lg, rest: () => lg(n0) })}</div>
<div class="tg-ax">${n0 && at > 22 ? `<span style="left:18px">${ax(x0)}</span>` : ''}<b style="${at < 14 ? 'left:18px' : `left:${at.toFixed(1)}%;transform:translateX(-50%)`}">aujourd'hui</b><span style="right:18px">${ax(x1)}</span></div><div class="tg-f" style="margin-top:8px">En gris, à ${tol > 1 ? num(tol, 1) + ' points près, une demi-part' : '1 point près'} : à sa place. En pointillé, avec vos prochains versements.</div>`;
}
function tgSuite(D) {
  const B = tgShop(D, true), { L } = B, t = T(), top = `<div class="tg-k">${esc(D.a.name)} · votre cible</div>`; if (!B.b) return `<div>${top}<h1>La suite</h1></div><div class="mut">Les cours ne sont pas encore chargés.</div>`;
  if (!(B.m > 0)) return `<div>${top}<h1>La suite</h1></div><div class="mut">Indiquez d'abord un montant dans « Quoi acheter ».</div>`;
  const N = 60, R = tgPlan(D, B, N), PF = E.tgPath(L, [B.m, R.a], B.c, N), now = E.tgOk(L), k = PF.findIndex(p => p.ok), g = E.tgGap(L), tolL = E.tgTol(L), tol = Math.max(...tolL), mo = R.every === 1;
  const up = L.map((l, j) => ({ l, g: g[j], o: tolL[j] })).filter(x => x.g > x.o).sort((a, b) => b.g - a.g)[0], dn = L.map((l, j) => ({ l, g: g[j], o: tolL[j] })).filter(x => x.g < -x.o).sort((a, b) => a.g - b.g)[0], p1 = k >= 0 ? E.parts(R.dates[k]) : null, long = p1 && R.dates[k] - t > 330;
  const h1 = now ? 'Tout est à sa place' : k < 0 ? 'Loin de votre cible' : (k === 0 ? 'De retour dès ces achats' : 'De retour en ' + MOIS_L[p1.m] + (long ? ' ' + p1.y : '')) + ',<br>sans rien vendre';
  const who = up && dn ? `${esc(up.l.nm)} a pris de l'avance, ${esc(dn.l.nm)} du retard.` : up ? `${esc(up.l.nm)} a pris de l'avance.` : dn ? `${esc(dn.l.nm)} a pris du retard.` : '';
  const how = now ? 'Vos prochains achats la gardent en place.' : k < 0 ? `À ${blE(R.a)} ${mo ? 'par mois' : 'par versement'} et sans rien vendre, ${N} versements n'y suffisent pas. Une cible plus proche de ce que vous avez, ou des versements plus gros, raccourcissent ce délai.` : k === 0 ? 'Un seul versement suffit à tout remettre en place.' : `${TG_NB[k + 1] || k + 1} ${mo ? 'mois d\'achats' : 'versements'} suffisent à tout remettre en place.`;
  const C = L.map(l => { const s = clOf(l.sym), f = s && fx(s.cur); return s && f ? { s, f } : null; }), px = (j, i) => { if (i >= t) return L[j].p; const c = C[j]; if (!c) return null; let a = 0, b = c.s.d.length; while (a < b) { const m = (a + b) >> 1; if (c.s.d[m] <= i) a = m + 1; else b = m; } return a ? c.s.c[a - 1] * c.f : null; };
  if (C.some(c => !c) && !(ui.clFail || []).length && !clRun) setTimeout(() => clSync(false), 0);
  const PA = E.tgPast(S, D.L.map(l => Object.assign({}, l)), px, Array.from({ length: 53 }, (_, q) => t - 364 + 7 * q)), nf = Math.min(N, Math.max(6, k + 3), 24), fr = tgFrac(L), n5 = Math.min(5, L.length), show = PF.slice(0, Math.max(5, Math.min(8, k + 1)));
  const cell = (p, l, j) => `<span>${p.n[j] ? ordN(p.n[j], fr) : '–'}<i style="background:${l.c}"></i></span>`;
  return `<div>${top}<h1>${h1}</h1><p class="tg-p">${now ? 'Chaque ligne est à ' + (tol > 1 ? 'une demi-part' : 'un point') + ' près de sa part voulue. ' : who + ' '}${how}</p></div>
<div>${tgChart(D, L, PA.length > 3 ? PA : [{}], PF.slice(0, nf), R.dates, tol)}</div>
<div><div class="tg-k">Vos prochains achats, ${blE(R.a)} ${mo ? 'par mois' : 'à chaque versement'}</div><div class="tg-tb${L.length > 3 ? ' s' : ''}">${show.map((p, q) => { const d = E.parts(R.dates[q]), nm = mo ? MOIS_L[d.m] : dm(R.dates[q]); return `<div><b class="grow${q ? '' : ' on'}">${nm.charAt(0).toUpperCase() + nm.slice(1)}</b>${L.length <= 5 ? L.map((l, j) => cell(p, l, j)).join('') : `<em>${L.map((l, j) => p.n[j] ? cell(p, l, j) : '').join('') || '–'}</em>`}</div>`; }).join('')}</div>
<div class="tg-f">En parts, aux cours d'aujourd'hui. Le calcul se refait à chaque versement avec les vrais.</div></div>`;
}
function tgView() {
  const D = tgData(), u = ui.tg, tab = D.set ? u.tab || 'but' : 'but';
  return `<main class="page tg">${backLink()}
${D.A.length > 1 ? `<div class="tr-ms" role="group" aria-label="Compte">${D.A.map(a => `<button class="${a.id === D.a.id ? 'on' : ''}" data-a="tgAcc" data-v="${esc(a.id)}" aria-pressed="${a.id === D.a.id}">${esc(a.name)}</button>`).join('')}</div>` : ''}
${D.set ? `<div class="segs">${[['but', 'Cible'], ['achat', 'Quoi acheter'], ['suite', 'La suite']].map(([k, l]) => `<button class="seg${tab === k ? ' on' : ''}" data-a="tgTab" data-v="${k}" aria-pressed="${tab === k}">${l}</button>`).join('')}</div>` : ''}
${tab === 'achat' ? tgAchat(D) : tab === 'suite' ? tgSuite(D) : tgBut(D)}</main>`;
}
/* page Bourse, sous la Répartition : l'entrée, et la ligne la plus en retard sur sa part */
function tgRow() {
  if (!tgOn()) return ''; const A = tgAccts(); if (!A.length) return ''; const a = A.find(x => x.set), L = a && a.L.every(x => x.t === 0 || x.p > 0) ? a.L.filter(x => x.t > 0) : [], g = L.length ? E.tgGap(L) : [], tol = L.length ? E.tgTol(L) : [], j = g.indexOf(Math.min(...g));
  const sub = !a ? 'Choisissez la part de chaque ligne : Solde dit quoi acheter' : !L.length ? '' : E.tgOk(L) ? esc(a.name) + ' : chaque ligne est à sa place' : g[j] < -tol[j] ? esc(a.name) + ' : ' + esc(shortName(S.invest.holdings[L[j].k])) + ' en retard de ' + tgPts(g[j]) : esc(a.name) + ' : une ligne a pris de l\'avance';
  return `<button class="row" data-a="tgOpen" style="min-height:56px;margin-top:10px"><span class="grow">${a ? 'Votre cible' : 'Fixer une cible'}<span class="sub">${sub}</span></span><span class="mut" aria-hidden="true">›</span></button>`;
}
/* actions de cet écran (data-a) */
const tgGo = (acc, tab, occ) => { ui.tg = { acc, tab, occ: occ || null }; ui.view = 'cible'; ui.tab = 'invest'; ui.sheet = null; ui.flash = ''; window.scrollTo(0, 0); refresh(false); /* cours du moment */ };
Object.assign(A, {
  tgOpen: v => { const x = v ? ordOf(v) : null; tgGo(x ? x.acc : undefined, x ? 'achat' : 'but', x && x.id); },
  tgTab: v => { Object.assign(ui.tg, { tab: v, got: null, open: null, G: null }); window.scrollTo(0, 0); },
  tgAcc: v => { ui.tg = { acc: v, tab: ui.tg.tab }; },
  tgNext: v => { Object.assign(ui.tg, { occ: v, got: null, m: null }); window.scrollTo(0, 0); },
  tgLine: v => { ui.tg.open = ui.tg.open === Number(v) ? null : Number(v); },
  tgPut: v => { const [k, d] = v.split(':').map(Number), D = tgData(), j = D.all.findIndex(x => x.k === k); if (j < 0) return; tgKeep(D, E.tgPut(D.G, j, D.G[j] === 0 && d > 0 ? 5 : D.G[j] + d), true); },
  tgSet: () => { const D = tgData(), n = E.copy(S); D.all.forEach((x, j) => { if (D.G[j]) n.invest.holdings[x.k].tgt = D.G[j]; else delete n.invest.holdings[x.k].tgt; }); Object.assign(ui.tg, { G: null, open: null, tab: 'achat' }); commit(n, 'Cible enregistrée'); window.scrollTo(0, 0); return true; },
  tgOff: () => { const D = tgData(), n = E.copy(S); D.all.forEach(x => { delete n.invest.holdings[x.k].tgt; }); Object.assign(ui.tg, { G: null, open: null, tab: 'but' }); commit(n, 'Cible retirée'); return true; },
  tgStep: v => { const B = tgShop(tgData()), s = B.m + Number(v) < 10000 ? 1000 : 5000, m = Number(v) > 0 ? Math.floor(B.m / s + 1) * s : Math.max(0, Math.ceil(B.m / s - 1) * s); ui.tg.m = m === B.base && B.x ? null : plain(m).replace(/,00$/, ''); },
  /* tout d'un toucher : chaque achat rejoint sa ligne au cours du moment, le virement à valider l'est aussi */
  tgDone: () => {
    const D = tgData(), B = tgShop(D), { x, L, b } = B, t = T(), at = Date.now(), n = E.copy(S); if (!b) return;
    const V = tgHas(L, b).map(({ l, n: q }) => { const h = S.invest.holdings[l.k], Q = ordQuote(h), k = h.pruCur === 'EUR' ? 1 : Q.k; return { k: l.k, id: oid(), i: t, qty: q, price: Math.round(l.p / k * 1e4) / 1e4, fees: Math.round(l.f / k) / 100, guess: true, at, base: ordBase(h) }; });
    if (!V.length || !E.ordPlace(n, t, x || {}, V)) return; V.forEach(o => syncPos(n.invest.holdings[o.k])); ui.pfs = {}; Object.assign(ui.tg, { got: V.map(o => o.id), m: null, occ: null });
    commit(n, (V.length > 1 ? V.length + ' ordres enregistrés' : 'Ordre enregistré') + ' au cours du moment'); window.scrollTo(0, 0); refresh(false); return true;
  }
});
/* un trait se prend au doigt (le plus proche, à 34 px près) ou aux flèches du clavier ; le changement est gardé au lâcher */
let tgDrag = null;
const tgAt = (e, x) => { const r = e.getBoundingClientRect(); return (x - r.left) / r.width * 100; };
function tgTo(b, v) { const D = tgData(), c = tgCuts(D)[b]; if (!c) return; const G = E.tgCut(D.G, c.a, c.b, v - c.from); if (G.join() === D.G.join()) return; tgKeep(D, G, false); tgLive(); if (navigator.vibrate) try { navigator.vibrate(6); } catch (e) {} }
function tgDrop() { const D = tgData(); if (D.set && ui.tg.G) tgKeep(D, D.G, true); render(); }
document.addEventListener('pointerdown', ev => { const e = ui.view === 'cible' && ui.tg && ev.target.closest && ev.target.closest('#tg-bar'); if (!e || ui.sheet) return; const x = tgAt(e, ev.clientX), C = tgCuts(tgData()), w = e.getBoundingClientRect().width; let b = -1, d = 34 / w * 100; C.forEach((c, n) => { const z = Math.abs(c.x - x); if (z <= d) { d = z; b = n; } }); if (b < 0) return; tgDrag = { id: ev.pointerId, b, d: x - C[b].x }; const h = e.querySelector(`.tg-h[data-b="${b}"]`); if (h) h.classList.add('on'); });
document.addEventListener('pointermove', ev => { if (!tgDrag || ev.pointerId !== tgDrag.id) return; const e = document.getElementById('tg-bar'); if (e) tgTo(tgDrag.b, tgAt(e, ev.clientX) - tgDrag.d); });
['pointerup', 'pointercancel'].forEach(k => document.addEventListener(k, ev => { if (!tgDrag || ev.pointerId !== tgDrag.id) return; tgDrag = null; if (ui.view === 'cible') tgDrop(); }));
document.addEventListener('keydown', ev => { const h = ui.view === 'cible' && ev.target && ev.target.classList && ev.target.classList.contains('tg-h') ? ev.target : null, s = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[ev.key]; if (!h || !s) return; ev.preventDefault(); const b = +h.dataset.b, c = tgCuts(tgData())[b]; if (!c) return; tgTo(b, c.x + s); tgDrop(); const f = document.querySelector(`.tg-h[data-b="${b}"]`); if (f) f.focus(); });
