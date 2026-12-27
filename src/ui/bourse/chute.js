/* Bourse · « Et si le marché chutait ? » (option settings.chute, activée d'office ; vue ui.view = 'chute', onglet Bourse). Une crise étalée
   dans le temps, puis un rendement au choix : le temps qu'il faudrait pour rattraper la perte, avec et sans versements, côte à côte.
   Quatre réglages, dans ui.ch : p, la baisse en % ; d, sa durée en mois ; r, le rendement ensuite, en % par an ; m, versé par mois, en
   centimes (au départ, les versements programmés vers la Bourse, sinon 100 € ; à 0 €, les deux cas n'en font qu'un, et la page n'en montre
   qu'un). Le rond de la courbe règle p et d d'un seul geste.
   Dans la Bourse, l'entrée est la dernière carte du carrousel, après les lignes (bourseTop, bourse/semaine.js) : jamais sous la courbe ni en haut de
   la page. Un raccourci y mène aussi, tout en bas de Budget (budget/raccourcis.js).
   Dépend de : E.crisis, crPath, crRate, CRISES, CR_SEE (calc/chute.js), E.progPlans (calc/programme.js), lineEur, acctCash (comptes.js), ucVal
   (epargne/assurance-vie.js), projInfo (epargne/projets.js), patriData, ntTotal (patrimoine), blE (solde/bilan.js).
   Règles : la perte se mesure sur tout ce qui a été mis, la valeur du jour et chaque versement depuis ; un versement n'est jamais montré
   comme un gain, ni une valeur qui remonte parce qu'on a ajouté de l'argent. La même baisse pour toutes les lignes ; les espèces, les
   livrets et les comptes ne bougent pas. Une simulation : rien n'est enregistré. Les vraies crises sont des chiffres mesurés (CRISES). */
const CH_D = [1, 2, 3, 6, 9, 12, 18, 24, 30, 36, 48, 60, 72, 84, 96, 120], CH_LIM = { p: [5, 80], d: [1, 120], r: [0, 20], m: [0, 1000000] };
/* le graphe : de +33 % à −92,5 % de ce qui a été mis, sur 10 ans, 20 quand la crise en dure plus de 4 (chSee, en mois, aussi l'horizon du
   tableau) ; aujourd'hui à 9 % de la largeur, l'échelle à sa gauche. Elle ne bouge pas pendant qu'on tire le rond (chFix) : il suit le doigt */
const CH_H = 266, CH_HI = 33, CH_LO = -92.5, CH_X0 = 9, CH_W = 340; let chFix = null;
const chSee = c => chFix || (c.d > 48 ? 2 : 1) * E.CR_SEE, chX = (n, N) => CH_X0 + n / N * (100 - CH_X0), chY = v => (CH_HI - v) / (CH_HI - CH_LO) * CH_H, CH_Y = [-25, -50, -75];
/* ce qui baisse : la valeur des lignes, en centimes ; versé chaque mois vers la Bourse d'après l'épargne programmée */
function chData() {
  const v = Math.round(S.invest.holdings.reduce((s, h) => { const L = h.avId ? null : lineEur(h, S.invest.cache[h.sym]); return s + (L ? L.ve : 0); }, 0) * 100);
  return { v, month: E.progPlans(S, T()).filter(p => p.kind === 'inv').reduce((s, p) => s + p.month, 0) };
}
const chSet = D => Object.assign({ p: 30, d: 12, r: 6, m: D.month || 10000 }, ui.ch), chRun = (D, c) => E.crisis({ v: D.v, month: c.m }, c, chSee(c));
const chOn = () => featOn('chute') && S.invest.holdings.length > 0;
const chWhen = n => { const P = E.parts(T()), m = P.m + n; return MOIS_C[m % 12] + ' ' + (P.y + Math.floor(m / 12)); };
/* 1 an, 18 mois, 4 ans et 2 mois ; court : 30 mois */
const chDur = n => { const y = Math.floor(n / 12), m = n % 12; return n === 12 ? '1 an' : n < 24 ? n + ' mois' : y + ' ans' + (m ? ' et ' + m + ' mois' : ''); };
const chDurC = n => n % 12 ? n + ' mois' : n === 12 ? '1 an' : n / 12 + ' ans', chYear = n => n < 24 ? chDur(n) : Math.round(n / 12) + ' ans';
/* pas de date : le marché ne remonte pas (0 % par an), ou il lui faut plus de 50 ans */
const chDay = (c, n) => n != null ? chWhen(n) : c.r ? 'après ' + (E.parts(T()).y + 50) : 'jamais';
const chPc = v => (v < 0 ? '−' : '+') + Math.abs(Math.round(v)) + '\u00a0%', chGain = v => (v < 0 ? '−' : v > 0 ? '+' : '') + blE(Math.abs(v));
/* la réponse en une ligne, pour la carte du carrousel et le raccourci de Budget (budget/raccourcis.js) : m, ce qui est versé par mois (0 : rien) ; n, les
   mois pour rattraper la perte, null s'il en faut plus de 50 ans */
function chSum(all) { /* all : même coupée dans Fonctions optionnelles (carte verrouillée de Budget) */
  if (!(all ? S.invest.holdings.length : chOn())) return null; const D = chData(); if (!(D.v > 0)) return null; const c = chSet(D), b = chRun(D, c).back, on = c.m > 0 && (D.month > 0 || !!ui.ch), n = on ? b.w : b.a;
  return { D, c, b, on, n, m: on ? c.m : 0, txt: n != null ? chYear(n) + ' pour s\'en remettre' : c.r ? 'Plus de 50 ans pour s\'en remettre' : 'La perte resterait' };
}
/* la carte du carrousel : la réponse, puis la crise dont on parle */
function chCard() {
  const X = chSum(); if (!X) return ''; const { c, b, on } = X;
  return `<button class="dt-card" data-a="chOpen"><svg class="ch-i" width="44" height="38" viewBox="0 0 44 38" aria-hidden="true"><path d="M2 14l7-3 6 2 5-6" stroke="#0F7A36"/><path d="M20 7l4 10 2-3 4 16" stroke="#C8261B"/><path d="M30 30l12-15" stroke="#2236D9"/></svg><span class="grow"><span class="dt-k">Et si le marché chutait ?</span><strong>${X.txt}</strong><span class="sub">${chPc(-c.p)} en ${chDurC(c.d)}${on && b.a != null ? ' ; ' + chYear(b.a) + ' sans verser' : ''}</span></span><span class="mut" aria-hidden="true">›</span></button>`;
}
/* ---------- la page ---------- */
const chBig = (n, c) => { const u = (v, l) => `${v}<small>${l}</small>`; if (n == null) return `<span class="num">${c.r ? `<small class="a">plus de</small>${u(50, 'ans')}` : 'Jamais'}</span>`; const y = Math.floor(n / 12), m = n % 12; return `<span class="num${y > 9 && m > 9 ? ' l' : ''}">${n < 24 && n !== 12 ? u(n, 'mois') : u(y, y > 1 ? 'ans' : 'an') + (m ? u(m, 'mois') : '')}</span>`; };
/* en versant et sans verser, côte à côte ; à 0 € par mois, un seul temps, et la date où il tombe */
const chHead = (D, c, x) => { const { w, a } = x.back, one = (n, k, l) => `<div>${chBig(n, c)}<span><i class="ch-k${k}"></i>${l}</span></div>`;
  return `<div class="mut ch-t"><span>Pour rattraper la perte, crise comprise</span><span>sur ${blE(D.v)}</span></div><div class="ch-2${c.m ? '' : ' o'}">${c.m ? one(w, '', `en versant ${blE(c.m)}/mois`) + one(a, ' d', 'sans rien verser') : one(a, '', 'sans rien verser') + (a == null ? '' : `<div><span class="num s">${chWhen(a)}</span><span>la perte est rattrapée</span></div>`)}</div>`; };
function chSvg(D, c, x) {
  const N = chSee(c), L = E.crPath({ v: D.v, month: c.m }, c, N), X = n => (chX(n, N) * CH_W / 100).toFixed(1), Y = v => chY(v).toFixed(1), z = Y(0), at = (f, a, b) => L.slice(a, b + 1).map((q, k) => X(a + k) + ' ' + Y(f(q) * 100 - 100)).join('L');
  const me = at(q => q[0] / q[1], 0, N), mk = q => q[2], ln = (d, s, x) => `<path d="M${d}" fill="none" stroke="${s}" ${x} stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`, area = `M${me}L${CH_W} ${z}L${X(0)} ${z}Z`, fall = ln(at(mk, 0, c.d), '#C8261B', 'stroke-width="2.4"'), mine = ln(me, '#2236D9', 'stroke-width="2.6"');
  return `<svg viewBox="0 0 ${CH_W} ${CH_H}" preserveAspectRatio="none" role="img" aria-label="Gain ou perte sur ${N / 12} ans${c.m ? ', avec et sans versements' : ', sans versement'}"><clipPath id="ch-up"><rect width="${CH_W}" height="${z}"/></clipPath><clipPath id="ch-dn"><rect y="${z}" width="${CH_W}" height="${CH_H}"/></clipPath><rect x="${X(0)}" width="${(X(c.d) - X(0)).toFixed(1)}" height="${CH_H}" fill="#F4F5F7"/>${CH_Y.map(v => `<line x1="${X(0)}" x2="${CH_W}" y1="${Y(v)}" y2="${Y(v)}" stroke="#E3E4E8" stroke-dasharray="2 4" vector-effect="non-scaling-stroke"/>`).join('')}<path d="${area}" fill="#0F7A36" fill-opacity=".1" clip-path="url(#ch-up)"/><path d="${area}" fill="#C8261B" fill-opacity=".1" clip-path="url(#ch-dn)"/><line x1="${X(0)}" x2="${CH_W}" y1="${z}" y2="${z}" stroke="#101114" vector-effect="non-scaling-stroke"/>${c.m ? ln(at(mk, c.d, Math.min(x.back.a || N, N)), '#8A8D96', 'stroke-width="2" stroke-dasharray="5 4"') + fall + mine : mine + fall}</svg>`;
}
/* le jour où chaque cas a rattrapé sa perte : au-dessus de la ligne en versant, en dessous sans verser ; hors du cadre, au bout de sa courbe */
function chMarks(D, c, x) {
  const N = chSee(c), e = E.crPath({ v: D.v, month: c.m }, c, N)[N], ew = (e[0] / e[1] - 1) * 100, z = chY(0), one = (n, v, up) => {
    if (n != null && n <= N) { const X = chX(n, N); return `<i class="ch-d${up ? '' : ' g'}" style="left:${X.toFixed(1)}%;top:${z.toFixed(1)}px"></i><span class="ch-m${up ? ' u' : ''}" style="${up ? `right:${(100 - X).toFixed(1)}%;top:${(z - 9).toFixed(1)}px` : X > 78 ? `right:0;top:${(z + 11).toFixed(1)}px` : `left:${(X - 2).toFixed(1)}%;top:${(z + 11).toFixed(1)}px`}">${chWhen(n)}</span>`; }
    const y = Math.max(16, chY(v)), over = up || y - chY(ew) > 50; return `<span class="ch-m${up ? ' u' : over ? ' u g' : ''}" style="right:0;top:${(over ? y - 7 : y + 20).toFixed(1)}px">${chDay(c, n)}${n == null && !c.r ? '' : ' ›'}</span>`;
  };
  return one(x.back.w, ew, true) + (c.m ? one(x.back.a, (e[2] - 1) * 100, false) : '');
}
function chAxis(c) { const N = chSee(c), P = E.parts(T()), L = [], st = N > E.CR_SEE ? 4 : 2; for (let y = P.y + 1; L.length < 5; y++) { const n = (y - P.y) * 12 - P.m; if (n > N * .96) break; if (chX(n, N) > 24 && (!L.length || y - L[L.length - 1][0] === st)) L.push([y, chX(n, N)]); } return `<b>aujourd'hui</b>${L.map(([y, x]) => `<span style="left:${x.toFixed(1)}%">${y}</span>`).join('')}`; }
/* les quatre réglages : ils se lisent comme une phrase */
const CH_T = [['p', 'Le marché perd', 'Chute moins forte', 'Chute plus forte', c => c.p + '\u00a0%'], ['d', 'étalés sur', 'Crise plus courte', 'Crise plus longue', c => chDurC(c.d).replace(/ (\D+)$/, '<small>$1</small>')], ['r', 'puis gagne, par an', 'Rendement plus faible', 'Rendement plus fort', c => c.r + '\u00a0%'], ['m', 'Vous versez, par mois', 'Verser moins', 'Verser plus', c => blE(c.m)]];
const chTiles = c => CH_T.map(([k, l, a, b, v]) => `<div class="ch-c" role="group" aria-label="${l}"><span>${l}</span><div><button class="wk-pm" id="ch-v-${k}-" data-a="chStep" data-v="${k}:-1" aria-label="${a}"${c[k] <= CH_LIM[k][0] ? ' disabled' : ''}>−</button><b class="num${v(c).length > 6 && k === 'm' ? ' l' : ''}" id="ch-v-${k}" aria-live="polite">${v(c)}</b><button class="wk-pm" id="ch-v-${k}+" data-a="chStep" data-v="${k}:1" aria-label="${b}"${c[k] >= CH_LIM[k][1] ? ' disabled' : ''}>+</button></div></div>`).join('');
const chIs = c => E.CRISES.find(x => x.p === c.p && x.d === c.d);
const chPills = c => E.CRISES.map(x => { const on = chIs(c) === x; return `<button data-a="chPick" data-v="${x.k}" aria-pressed="${on}"${on ? ' class="on"' : ''}><b>${x.k}</b>${chPc(-x.p)}</button>`; }).join('');
/* le vrai chiffre à côté de l'hypothèse */
function chSay(c) {
  const x = chIs(c), a = E.CRISES[0]; if (!x) return `Pour choisir le rendement : après la crise de ${a.k}, la plus longue, l'indice Monde a repris environ ${Math.round(E.crRate(a))} % par an.`;
  return `En vrai, l'indice Monde a perdu ${x.p} % en ${chDur(x.d)}, puis a mis ${chDur(x.b)} à remonter${x.b >= 24 ? `, soit environ ${Math.round(E.crRate(x))} % par an` : ''}.`;
}
function chTable(D, c, x, A) {
  const col = v => v < 0 ? ' class="down"' : ' class="up"', gain = (v, w) => `<b${col(v)}>${chGain(v)}</b><small>${chGain(w)}</small>`, part = (v, put) => chPc(Math.min(0, (v - A.uc * c.p / 100) / (A.was + put) * 100)), low = (v, p) => `<b class="down">${chGain(v)}</b><small>${chPc(p)}</small>`;
  const row = (l, s, a, b) => `<tr><th scope="row">${l}${s ? `<small>${s}</small>` : ''}</th>${c.m ? `<td>${a}</td>` : ''}<td>${b}</td></tr>`;
  return `<table class="ch-tb"><thead><tr><td></td>${c.m ? '<th scope="col">En versant</th>' : ''}<th scope="col">Sans verser</th></tr></thead><tbody>${row('Au plus bas', chWhen(c.d), low(x.low.w, x.low.wp), low(x.low.a, x.low.ap))}${A.was > 0 ? row('Votre patrimoine', 'au plus bas', `<b>${part(x.low.w, c.m * c.d)}</b>`, `<b>${part(x.low.a, 0)}</b>`) : ''}${row('Perte rattrapée', '', `<b>${chDay(c, x.back.w)}</b>`, `<b>${chDay(c, x.back.a)}</b>`)}${row(`Dans ${chSee(c) / 12} ans`, 'et sans la crise', gain(x.end.w, x.end.w0), gain(x.end.a, x.end.a0))}</tbody></table>`;
}
/* pourquoi l'écart entre les deux colonnes, et quand il est mince ; sans versement, ce que changeraient ceux déjà programmés */
function chWhy(D, c, x) {
  const { w, a } = x.back, base = `<b>Un versement n'est jamais compté comme un gain.</b> La perte se mesure sur vos ${blE(D.v)} et sur tout ce que vous ajoutez.`;
  if (!c.m) { const p = c.r && D.month > 0 ? E.crisis({ v: D.v, month: D.month }, c).back.w : null; return `Sans versement, votre portefeuille suit le marché : ${c.r ? 'la perte est rattrapée quand il retrouve son niveau d\'aujourd\'hui' : 'tant qu\'il ne remonte pas, la perte reste'}.${p != null && (a == null || p < a) ? ` Avec vos ${blE(D.month)} par mois programmés, ce serait en ${chWhen(p)}.` : ''}`; }
  return base + (!c.r ? ' Si le marché ne remonte pas, verser ne la rattrape pas non plus.' : w == null ? '' : a != null && a - w <= a * .15 ? ` À côté de votre portefeuille, ${blE(c.m)} par mois pèsent peu : ${a > w ? 'la date n\'avance que ' + (a - w === 12 ? 'd\'un an' : 'de ' + chDur(a - w)) : 'la date ne bouge pas'}.` : ` En ${chWhen(w)}, vos achats à bas prix l'ont rattrapée, alors que le marché est encore ${Math.round(x.mk)} % sous son niveau d'aujourd'hui.`);
}
const chAll = () => ({ was: ntTotal(patriData()), uc: S.invest.holdings.reduce((s, h) => s + (h.avId ? ucVal(h) : 0), 0) });
/* les projets d'épargne : ceux qui comptent sur la Bourse un par un, les autres ensemble */
function chProj() {
  const L = (S.projects || []).map(p => { const x = projInfo(p); return { nm: p.name || 'Projet', goal: p.goal, cur: x.cur, on: x.L.length + x.B.length > 0, m: x.bv - x.B.reduce((s, a) => s + Math.round(acctCash(a) * 100), 0) }; }).filter(x => x.on && x.goal > 0);
  return { hit: L.filter(x => x.m > 0).slice(0, 4), safe: L.filter(x => !(x.m > 0)) };
}
const chRow = (l, s, v, w) => `<div class="ch-r"><span class="grow"><b>${l}</b><span class="sub">${s}</span></span><span class="ch-v">${v}<small>${w}</small></span></div>`;
function chRows(c, P) {
  return P.hit.map(x => { const v = x.cur - Math.round(x.m * c.p / 100), ok = v >= x.goal; return chRow(`Projet «&nbsp;${esc(x.nm)}&nbsp;»`, 'en partie en Bourse, au plus bas', ok ? 'Toujours atteint' : blE(v), ok ? blE(v) + ' pour ' + blE(x.goal) : (x.cur >= x.goal ? 'pour ' + blE(x.goal) : 'au lieu de ' + blE(x.cur))); }).join('') +
    (P.safe.length ? chRow(P.safe.length > 1 ? P.safe.length + ' projets' : `Projet «&nbsp;${esc(P.safe[0].nm)}&nbsp;»`, P.safe.length > 1 ? 'leur argent est sur vos livrets' : 'son argent est sur vos livrets', P.safe.length > 1 ? 'Pas touchés' : 'Pas touché', P.safe.length > 1 ? P.safe.slice(0, 2).map(x => esc(x.nm)).join(', ') + (P.safe.length > 2 ? '…' : '') : 'objectif : ' + blE(P.safe[0].goal)) : '');
}
/* le rond : son étiquette, sous lui ; à côté quand il est tout en bas, vers la gauche quand il est à droite */
const chHandL = c => `${chPc(-c.p)} en ${chDurC(c.d)}`, chHandK = c => (c.p > 64 ? ' lo' : '') + (chX(c.d, chSee(c)) > 58 ? ' r' : '');
let chNow = null; /* ce que la page montre, gardé le temps d'un geste */
function chView() {
  const D = chData(), back = `${backLink()}<h1>Et si le marché chutait&nbsp;?</h1>`;
  if (!(D.v > 0)) return `<main class="page">${back}<div class="mut">Vos lignes de Bourse n'ont pas encore de cours : revenez ici une fois connecté.</div></main>`;
  const c = chSet(D), x = chRun(D, c), A = chAll(), P = chProj(); chNow = { D, A, P };
  return `<main class="page ch">${back}
<div class="bleed blue" id="ch-top" style="padding:16px 18px">${chHead(D, c, x)}</div>
<section><div class="mut ch-t"><span>Gain ou perte, sur tout ce que vous avez mis</span></div>
<div class="ch-g" id="ch-g"><div id="ch-svg">${chSvg(D, c, x)}</div>${[0].concat(CH_Y).map(v => `<span class="ch-y" style="top:${chY(v).toFixed(1)}px">${v ? chPc(v) : '0\u00a0%'}</span>`).join('')}<div id="ch-mk">${chMarks(D, c, x)}</div>
<div class="ch-h${chHandK(c)}" id="ch-h" role="slider" tabindex="0" aria-label="La crise, à glisser : vers le bas, plus forte ; vers la droite, plus longue" aria-valuemin="${CH_LIM.p[0]}" aria-valuemax="${CH_LIM.p[1]}" aria-valuenow="${c.p}" aria-valuetext="${chHandL(c)}" style="left:${chX(c.d, chSee(c)).toFixed(1)}%;top:${chY(-c.p).toFixed(1)}px"><svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path d="M11 2v18M2 11h18M8 5l3-3 3 3M8 17l3 3 3-3M5 8l-3 3 3 3M17 8l3 3-3 3"/></svg><span id="ch-hl">${chHandL(c)}</span></div></div>
<div class="ch-ax" id="ch-ax">${chAxis(c)}</div><div class="mut" style="font-size:12.5px;margin-top:4px">Tirez le rond pour changer la force et la durée de la crise.</div>
<div class="ch-cs">${chTiles(c)}</div>
<div class="ch-l">Une vraie crise, comme en</div><div class="ch-p" id="ch-p" role="group" aria-label="Une vraie crise">${chPills(c)}</div><p class="ch-s" id="ch-s">${chSay(c)}</p></section>
<section><h2>Ce que ça change pour vous</h2><div id="ch-tb">${chTable(D, c, x, A)}</div><p class="ch-s" id="ch-w">${chWhy(D, c, x)}</p><div id="ch-r">${chRows(c, P)}</div></section>
<div class="mut" style="font-size:12px">La même baisse pour toutes vos lignes, étalée régulièrement, puis le même rendement chaque année : la réalité est plus heurtée. Vos espèces ne bougent pas. Indice Monde : MSCI World en euros, hors dividendes. Une simulation, pas une prévision ni un conseil.</div></main>`;
}
/* un réglage change, au doigt, au bouton ou au clavier : tout se redessine, le rond et les boutons restent en place */
function chTo(o) {
  if (!chNow) return; const was = chSet(chNow.D), c = Object.assign({}, was); Object.keys(o).forEach(k => { c[k] = Math.max(CH_LIM[k][0], Math.min(CH_LIM[k][1], Math.round(o[k]))); });
  if (Object.keys(c).some(k => c[k] !== was[k])) { ui.ch = c; chDraw(c); }
}
function chDraw(c) {
  const { D, A, P } = chNow, x = chRun(D, c), $i = id => document.getElementById(id), h = $i('ch-h'); if (!h) return;
  h.className = 'ch-h' + chHandK(c); h.style.left = chX(c.d, chSee(c)).toFixed(1) + '%'; h.style.top = chY(-c.p).toFixed(1) + 'px'; h.setAttribute('aria-valuenow', c.p); h.setAttribute('aria-valuetext', chHandL(c)); $i('ch-hl').textContent = chHandL(c);
  CH_T.forEach(([k, , , , v]) => { const e = $i('ch-v-' + k); e.innerHTML = v(c); e.classList.toggle('l', k === 'm' && v(c).length > 6); $i('ch-v-' + k + '-').disabled = c[k] <= CH_LIM[k][0]; $i('ch-v-' + k + '+').disabled = c[k] >= CH_LIM[k][1]; });
  $i('ch-top').innerHTML = chHead(D, c, x); $i('ch-svg').innerHTML = chSvg(D, c, x); $i('ch-mk').innerHTML = chMarks(D, c, x); $i('ch-ax').innerHTML = chAxis(c); $i('ch-p').innerHTML = chPills(c); $i('ch-s').textContent = chSay(c); $i('ch-tb').innerHTML = chTable(D, c, x, A); $i('ch-w').innerHTML = chWhy(D, c, x); $i('ch-r').innerHTML = chRows(c, P);
}
/* le réglage d'après ou d'avant : par 5 points, à la durée voisine, par point de rendement ; les versements par 25 € sous 100 €, puis 50, 100
   à partir de 1 000 € et 500 à partir de 5 000 */
function chNext(c, k, s) {
  if (k === 'p') return s > 0 ? Math.floor(c.p / 5) * 5 + 5 : Math.ceil(c.p / 5) * 5 - 5; if (k === 'r') return c.r + s;
  if (k === 'd') return s > 0 ? CH_D.find(n => n > c.d) || c.d : CH_D.filter(n => n < c.d).pop() || c.d;
  const m = s < 0 ? c.m - 1 : c.m, q = m < 1e4 ? 2500 : m < 1e5 ? 5000 : m < 5e5 ? 1e4 : 5e4; return s > 0 ? Math.floor(c.m / q) * q + q : Math.ceil(c.m / q) * q - q;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  chOpen: () => { ui.view = 'chute'; ui.tab = 'invest'; ui.sheet = null; window.scrollTo(0, 0); },
  chStep: v => { const [k, s] = v.split(':'); if (chNow && CH_LIM[k]) chTo({ [k]: chNext(chSet(chNow.D), k, Number(s)) }); return true; },
  chPick: v => { const x = E.CRISES.find(k => String(k.k) === v); if (x) chTo({ p: x.p, d: x.d }); return true; }
});
/* le rond se prend au doigt, dans les deux sens, ou aux flèches du clavier, par années entières au-delà de 3 ans ; relâché, le graphe passe de 10 à 20 ans s'il le faut */
let chDrag = null;
document.addEventListener('pointerdown', ev => { const e = ui.view === 'chute' && chNow && ev.target.closest && ev.target.closest('#ch-h'); if (!e) return; const c = chSet(chNow.D); chFix = chSee(c); chDrag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, p: c.p, d: c.d, w: document.getElementById('ch-g').clientWidth * (100 - CH_X0) / 100 }; });
document.addEventListener('pointermove', ev => { const g = chDrag; if (!g || ev.pointerId !== g.id || !chNow) return; const d = Math.min(chFix * .8, g.d + (ev.clientX - g.x) / g.w * chFix); chTo({ p: g.p + (ev.clientY - g.y) / CH_H * (CH_HI - CH_LO), d: d > 36 ? Math.round(d / 12) * 12 : d }); });
['pointerup', 'pointercancel'].forEach(k => document.addEventListener(k, () => { if (!chDrag) return; const N = chFix, c = chSet(chNow.D); chDrag = chFix = null; if (chSee(c) !== N) chDraw(c); }));
document.addEventListener('keydown', ev => { if (ui.view !== 'chute' || !chNow || !ev.target || ev.target.id !== 'ch-h') return; const n = { ArrowDown: ['p', 1], ArrowUp: ['p', -1], ArrowRight: ['d', 1], ArrowLeft: ['d', -1] }[ev.key]; if (!n) return; ev.preventDefault(); const c = chSet(chNow.D), [k, s] = n; chTo({ [k]: k === 'd' && c.d + s > 36 ? chNext(c, k, s) : c[k] + s }); });
