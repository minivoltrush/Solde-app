/* Voiture · une comparaison (ui.car = 'c:<id>') : la façon la moins chère, toutes les façons côte à côte, puis deux curseurs (combien de temps vous la gardez,
   à combien elle se revend), le coût selon la durée, ce que chacune fait à votre budget, et chaque supposition, modifiable. Une façon touchée montre ses postes.
   Dépend de : E.carCmp, carLine, carRate, carVal (calc/voiture.js), E.flux (calc/flux.js), patriData, fxDay, scrubWrap, bdLine, caH, caHs, caPl, caDur (voiture.js),
   cgEdit, cgSign (guide-voiture.js), bwNewL (epargne/guide-biens.js).
   Règles : le même calcul pour toutes, sans avis ; tout ce qui est supposé se voit et se change ; les curseurs redessinent sans enregistrer (ui.caT), et la valeur
   n'est gardée qu'au doigt levé. */
const CA_W = { cash: ['Comptant', 'en la payant comptant', 'Le comptant'], cr: ['Crédit', 'avec le crédit', 'Le crédit'], buy: ['LOA, puis achetée', 'avec la LOA, en l\'achetant à la fin', 'La LOA, puis l\'achat,'], back: ['LOA, puis rendue', 'avec la LOA, en la rendant', 'La LOA'], lld: ['LLD', 'avec la LLD', 'La LLD'] };
const CA_G = { cash: 'comptant', cr: 'à crédit', buy: 'en LOA', back: 'en LOA', loa: 'en LOA', lld: 'en LLD' };
const CA_I = [['price', 'Prix'], ['ap', 'Apport'], ['first', 'Premier loyer'], ['pays', 'Mensualités'], ['rents', 'Loyers'], ['opt', 'Option d\'achat'], ['left', 'Reste du crédit, à solder'], ['fine', 'Indemnité de la banque'], ['over', 'Kilomètres en trop'], ['fee', 'Remise en état'], ['svc', 'Entretien compris dans le loyer'], ['back', 'Revente'], ['lost', 'Ce que cet argent aurait rapporté']];
/* la comparaison avec les curseurs en cours de réglage */
const caM = x => ui.caT ? Object.assign({}, x, ui.caT) : x, caR = x => E.carCmp(x, caH(x), caPl(x));
/* le pas du curseur de revente, et ses bornes : d'un dixième du prix au prix */
const caStep = x => x.v > 3000000 ? 50000 : x.v > 1500000 ? 25000 : 10000, caLo = x => Math.ceil(x.v * .1 / caStep(x)), caTop = x => Math.max(caLo(x) + 1, Math.floor(x.v / caStep(x)));
const caE = v => Math.round(v / 100);
function caHero(R) {
  const w = R.A[0], z = R.A[1], g = z ? caE(z.pm) - caE(w.pm) : 0; return `<div class="lo-h"><div class="num bd-big">${blE(w.pm)}</div><p>par mois, tout compté, <b>${CA_W[w.k][1]}</b>${z ? ' : le moins cher' : ''} sur ${caDur(R.H)}.${!z ? '' : g < 10 ? ` ${CA_W[z.k][2]} revient presque au même${g ? `, ${blE(g * 100)} de plus par mois` : ''}.` : ` ${CA_W[z.k][2]} revient à ${blE(g * 100)} de plus par mois.`}</p></div>`;
}
/* le premier jour, puis chaque mois */
const caPays = w => { const a = w.up ? `${blE(w.up)} le premier jour` : ''; return !w.mo ? a : `${a ? a + ', puis ' : ''}${w.nb} fois ${blE(w.mo)}`; };
function caBars(x, R) {
  const wear = Math.max(0, R.wear), low = R.A.some(w => w.cost < wear), top = Math.max(1, ...(low ? [wear] : []), ...R.A.map(w => w.cost)), pc = v => (Math.max(0, v) / top * 100).toFixed(2) + '%';
  return `<div class="ca-b">${R.A.map((w, j) => { const a = Math.min(w.cost, wear), on = ui.caW === w.k; return `<div class="${j ? '' : 'on'}"><button data-a="carWay" data-v="${w.k}" aria-expanded="${on}"><span class="h"><b>${CA_W[w.k][0]}</b><strong>${blE(w.pm)}</strong><span class="ch${on ? ' o' : ''}" aria-hidden="true">›</span></span><span class="tk"><i style="width:${pc(a)}"></i>${w.cost > a ? `<i class="xi" style="width:${pc(w.cost - a)}"></i>` : ''}${w.cost < wear ? `<u style="left:${pc(wear)}"></u>` : ''}</span><span class="sub">${caPays(w)}</span></button>${on ? caItems(x, R, w) : ''}</div>`; }).join('')}</div>
<div class="ca-l"><span><i class="xc"></i>ce qu'elle perd en valeur, ${blE(R.wear)}</span>${R.A.some(w => w.cost > wear) ? '<span><i class="xi"></i>ce que coûte cette façon de payer</span>' : ''}${low ? '<span><u></u>avant ce trait : vous payez moins que ce qu\'elle perd</span>' : ''}</div>`;
}
/* les postes d'une façon, qui s'additionnent */
function caItems(x, R, w) {
  const c = w.c, pl = caPl(x), kp = c && c.kp != null ? c.kp : E.CAR_KP, S1 = { pays: w.loan ? `${w.loan.nb} fois ${money(w.mo)}` : '', rents: c ? w.ren === 1 ? `${w.nb} fois ${money(c.a)}` : 'le même contrat, renouvelé' : '', first: w.ren > 1 ? 'à chaque contrat' : '', over: w.over ? `${caKm(w.over.k)} ${w.ren > 1 ? 'par contrat' : 'au-delà du forfait'}, à ${num(kp / 100, kp % 1 ? 3 : 2)}\u00a0€${c.kp == null ? ', prix supposé' : ''}` : '', svc: 'à votre charge avec les autres', fine: 'pour finir le crédit avant l\'heure', left: `après ${caDur(R.H)}`, back: x.res ? 'd\'après votre estimation' : 'estimation de l\'app', lost: `placé à ${num(pl).replace(/,?0+$/, '')}\u00a0%` };
  const r = w.k === 'buy' || w.k === 'back' ? E.carRate(x.k.loa, x.v) : null, z = w.alt;
  return `<div class="ca-i">${CA_I.filter(([k]) => w.L[k]).map(([k, l]) => `<div class="bd-l"><span class="grow">${l}${S1[k] ? `<span class="sub">${S1[k]}</span>` : ''}</span><strong>${blE(w.L[k])}</strong></div>`).join('')}<div class="bd-l tot"><span class="grow"><b>En tout</b><span class="sub">soit ${blE(w.pm)} par mois pendant ${caDur(R.H)}</span></span><strong>${blE(w.cost)}</strong></div>
${z ? `<p>${z.k === 'buy' ? 'L\'acheter à la fin' : 'La rendre, puis en relouer une,'} coûterait ${blE(z.pm)} par mois.</p>` : ''}${r != null && r > 0 ? `<p>Achetée à la fin, cette LOA revient à un crédit à <b>${num(r, 1)}\u00a0%</b>${x.k.cr ? `, contre ${num(x.k.cr.r).replace(/,?0+$/, '')}\u00a0% pour le crédit comparé` : ` ; la moyenne des LOA est à ${num(E.CAR_LOA)}\u00a0%`}.</p>` : ''}${w.dep ? `<p>Le dépôt de ${blE(w.dep)} vous est rendu : il ne compte que pour ce qu'il aurait rapporté.</p>` : ''}</div>`;
}
/* la revente en dessous de laquelle louer aurait coûté moins cher */
function caEven(x, R) {
  if (R.even == null) return ''; const lo = caLo(x) * caStep(x), e = Math.round(R.even / 5000) * 5000; if (e <= lo) return `Même revendue ${blE(lo)}, l'acheter coûte moins cher que la louer.`; if (e >= x.v) return 'Même revendue à son prix, la louer coûte moins cher.';
  return R.own.cost <= R.rent.cost ? `Revendue moins de <b>${blE(e)}</b>, la louer aurait coûté moins cher.` : `Revendue plus de <b>${blE(e)}</b>, l'acheter aurait coûté moins cher.`;
}
const caMark = (x, R) => { const a = caLo(x) * caStep(x), b = caTop(x) * caStep(x); return R.even == null || R.even <= a || R.even >= b ? null : (R.even - a) / (b - a); };
const caTip = (R, m) => `<div class="ca-k" id="ca-k"${m == null ? ' hidden' : ''} style="--m:${(m || 0).toFixed(4)}"><i></i><span class="${m > .84 ? 'r' : m < .16 ? 'l' : ''}">${blE(Math.round((R.even || 0) / 5000) * 5000)}</span></div>`;
const caIn = (k, v, a, b, txt, lab) => `<input id="ca-r-${k}" class="ra-r" type="range" min="${a}" max="${b}" step="1" value="${v}" style="--f:${((v - a) / Math.max(1, b - a) * 100).toFixed(1)}%" data-in="car" data-ch="caSet" data-v="${k}" aria-label="${lab}" aria-valuetext="${txt}">`;
function caSets(x, R) {
  const L = caHs(x), k = L.indexOf(R.H), v = Math.max(caLo(x), Math.min(caTop(x), Math.round(R.val / caStep(x)))), m = caMark(x, R), own = x.k.cash || x.k.cr || x.k.loa && x.k.loa.o != null;
  return `<section class="ca-s"><div class="ca-q"><span>Vous la gardez</span><b class="num" id="ca-h">${caDur(R.H)}</b></div>${L.length > 1 ? caIn('H', k, 0, L.length - 1, caDur(R.H), 'Combien de temps vous la gardez') + `<div class="et-t"><span>${caDur(L[0])}${x.k.loa || x.k.lld ? ', fin du contrat' : ''}</span><span></span><span>10 ans</span></div>` : ''}
${own ? `<div class="ca-q"><span>Elle vaudrait alors</span><b class="num" id="ca-v">${blE(R.val)}</b></div><div class="ca-r">${caIn('V', v, caLo(x), caTop(x), blE(R.val), 'Sa valeur de revente')}${caTip(R, m)}</div><p class="ca-e" id="ca-e">${caEven(x, R)}</p>${x.res ? '<button class="link" data-a="carEst">Reprendre l\'estimation de l\'app</button>' : `<p class="mut">Estimation : ${x.occ ? '15\u00a0% perdus par an' : '20\u00a0% perdus la première année, puis 15\u00a0% par an'}. Une cote ou une annonce sera plus juste.</p>`}` : ''}</section>`;
}
/* acheter et louer, au mois, selon la durée : la meilleure façon de chaque côté */
function caChart(x, R) {
  const L = E.carLine(x, caPl(x)), P = L.P.filter(p => p.own != null && p.rent != null), n = P.length; if (n < 3) return '';
  const W = 354, H = 132, V = P.flatMap(p => [p.own, p.rent]), hi = Math.max(...V), lo = Math.min(...V), h0 = P[0].H, d = 120 - h0, X = h => (h - h0) / d * W, Y = v => 26 + (hi - v) / Math.max(1, hi - lo) * (H - 52), z = P[n - 1], up = z.own >= z.rent, ln = k => 'M' + P.map(p => X(p.H).toFixed(1) + ' ' + Y(p[k]).toFixed(1)).join('L');
  const c = L.cross, q = c ? P.find(p => p.H === c) : null, at = P.find(p => p.H >= R.H) || z, dot = (h, v, col) => `<i class="bd-dot" style="left:${(X(h) / W * 100).toFixed(2)}%;top:${Y(v).toFixed(1)}px;border-color:${col}"></i>`, lab = (k, l, top) => `<span class="lo-t r" style="right:18px;top:${(Y(z[k]) + (top ? -22 : 5)).toFixed(1)}px"><b class="num">${blE(z[k])}</b> ${l}</span>`;
  const say = c === 0 ? 'L\'acheter coûte moins cher, quelle que soit la durée.' : c == null ? 'La louer coûte moins cher, même sur 10 ans.' : `Gardée ${caDur(c)} ou plus, l'acheter coûte moins cher que la louer.`, yr = [4, 6, 8].filter(y => X(y * 12) > 62);
  const svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" width="100%" height="${H}" role="img" aria-label="Coût par mois selon la durée. ${say}">${q ? `<path d="M${X(q.H).toFixed(1)} ${Y(q.own).toFixed(1)}V${H}" stroke="#B9BCC5" stroke-width="1.2" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>` : ''}<path d="${ln('rent')}" fill="none" stroke="#101114" stroke-width="2.2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/><path d="${ln('own')}" fill="none" stroke="#2236D9" stroke-width="2.6" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
  return `<section><div class="dt-k">Et si vous la gardez plus longtemps ?</div><p><b>${say}</b></p><div class="ca-g">${scrubWrap('car', svg + dot(at.H, at.rent, '#101114') + dot(at.H, at.own, '#2236D9') + lab('own', 'acheter', up) + lab('rent', 'louer', !up), P.map(p => ({ t: p.H * 31, v: p.own / 100 })), { fx: k => X(P[k].H) / W, tip: (p, k) => `<strong>${caDur(P[k].H)}</strong><br>acheter ${blE(P[k].own)}<br>louer ${blE(P[k].rent)} <span style="opacity:.75">par mois</span>` })}</div>
<div class="ca-x"><span style="left:0">${caDur(h0)}</span>${yr.map(y => `<span style="left:${(X(y * 12) / W * 100).toFixed(1)}%" class="c">${y} ans</span>`).join('')}<span style="right:0">10 ans</span></div><p class="mut">Louer : le même contrat, renouvelé au même prix.</p></section>`;
}
/* ce que chaque façon demande : le premier jour, chaque mois, et ce qu'un mois ordinaire laisserait encore */
function caBudget(x) {
  const F = E.flux(S, T(), 'type', { abos: featOn('abos'), day: fxDay(T()) }), g = (L, k) => (L.find(q => q.k === k) || {}).a || 0; if (!g(F.src, 'paie')) return ''; const free = g(F.use, 'free') - g(F.src, 'short'), liv = patriData().liv.reduce((s, q) => s + q.v, 0);
  const W = ['cash', 'cr', 'loa', 'lld'].filter(k => x.k[k]).map(k => { const c = x.k[k]; if (k === 'cash') return ['Comptant', x.v, 0]; if (k === 'cr') return ['Crédit', c.ap || 0, E.carPay(x.v - (c.ap || 0), c.r, c.n)]; return [k === 'loa' ? 'LOA' : 'LLD', E.carRents(c).f + (c.dep || 0), c.a]; });
  return `<section><div class="dt-k">Dans votre budget</div><p>Un mois ordinaire vous laisse <b class="${free < 0 ? 'down' : ''}">${blE(free)}</b>${liv > 0 ? `, et vos livrets ont <b>${blE(liv)}</b>` : ''}.</p><table class="ca-t"><thead><tr><th></th><th>Premier jour</th><th>Par mois</th><th>Il resterait</th></tr></thead><tbody>${W.map(([l, a, m]) => `<tr><th>${l}</th><td${a > liv && liv > 0 ? ' class="down"' : ''}>${a ? blE(a) : '–'}</td><td>${m ? blE(m) : '–'}</td><td class="b${free - m < 0 ? ' down' : ''}">${blE(free - m)}</td></tr>`).join('')}</tbody></table>${W.some(q => q[1] > liv) && liv > 0 ? '<p class="mut">En rouge : plus que vos livrets, ou plus que ce qu\'un mois vous laisse.</p>' : ''}</section>`;
}
const caDeal = (c, loa) => [caDur(c.n), c.f != null ? `${blE(c.f)} d'abord` : '', loa ? c.o != null ? `option ${blE(c.o)}` : 'option d\'achat à compléter' : '', c.km != null ? caKm(c.km) + '\u00a0par\u00a0an' : 'sans forfait de kilomètres'].filter(Boolean).join(', ');
function caSay(x) {
  const k = x.k, e = s => ['cgEdit', s + ':' + x.id], pl = caPl(x), pc = v => num(v).replace(/,?0+$/, '') + '\u00a0%';
  return `<section><div class="dt-k">Ce que l'app a retenu<button class="link" data-a="cgEdit" data-v="cways:${esc(x.id)}">Autres façons</button></div>${bdLine('La voiture', blE(x.v), `${x.occ ? 'd\'occasion' : 'neuve'}, ${x.km == null ? 'kilomètres non précisés' : 'vous roulez ' + caKm(x.km) + '\u00a0par\u00a0an'}`, e('ccar'))}${k.cr ? bdLine('Crédit', pc(k.cr.r), `${caDur(k.cr.n)}, ${k.cr.ap ? blE(k.cr.ap) + ' d\'apport' : 'sans apport'}${k.cr.avg ? ' ; taux moyen, faute d\'offre' : ''}`, e('ccr')) : ''}${k.loa ? bdLine('LOA', blE(k.loa.a), caDeal(k.loa, true), e('cloa')) : ''}${k.lld ? bdLine('LLD', blE(k.lld.a), caDeal(k.lld), e('clld')) : ''}${bdLine('Votre argent placé', pc(pl), x.pl == null ? 'ce qu\'il rapporterait sur un livret A' : 'le taux que vous avez choisi', ['carPl', x.id])}
<p class="fi-no">Carburant, assurance, entretien et carte grise sont les mêmes partout : ils ne sont pas comptés, sauf compris dans un loyer.</p></section>`;
}
function caCmp(x0) {
  const x = caM(x0), R = caR(x), s = caSg(x), own = s && (s.k === 'cash' || s.k === 'cr'); return `<main class="page bd ca">${loTop(esc(caName(x)))}<div id="ca-a">${caHero(R)}${caBars(x, R)}</div>${caSets(x, R)}<div id="ca-b">${caChart(x, R)}</div>${s ? '' : caBudget(x)}${caSay(x)}
${s ? `<section><div class="dt-k">C'est signé</div>${bdLine('Signée ' + CA_G[s.k], '', own ? 'la voir dans Biens et dettes' : 'la suivre', own ? ['bdOpen', 'g:' + s.id] : ['carOpen', 'l:' + s.id])}</section>` : `<button class="btn pri end" data-a="carSigned" data-v="${esc(x.id)}">C'est signé : la suivre</button>`}${caBye(x)}</main>`;
}
/* supprimer : un deuxième toucher le confirme */
const caBye = x => `<button class="link ca-del${ui.caDel === x.id ? ' down' : ''}" data-a="carDel" data-v="${esc(x.id)}">${ui.caDel === x.id ? 'Toucher encore pour supprimer' : x.k ? 'Supprimer cette comparaison' : 'Ne plus suivre cette location'}</button>`;
/* un curseur bouge : seuls les chiffres se redessinent, le curseur reste sous le doigt */
function caLive(el) {
  const x0 = caX((ui.car || '').slice(2)); if (!x0 || !x0.k) return; const M = ui.caT = ui.caT || {}, v = Number(el.value), put = (id, h) => { const e = document.getElementById(id); if (e) e.innerHTML = h; }, slide = (e, w, a, b, txt) => { if (!e) return; if (e !== el) e.value = w; e.style.setProperty('--f', ((w - a) / Math.max(1, b - a) * 100).toFixed(1) + '%'); e.setAttribute('aria-valuetext', txt); };
  if (el.dataset.v === 'H') M.H = caHs(x0)[v]; else M.res = { n: caH(caM(x0)), v: v * caStep(x0) }; const x = caM(x0), R = caR(x), L = caHs(x), m = caMark(x, R), k = document.getElementById('ca-k');
  slide(document.getElementById('ca-r-H'), L.indexOf(R.H), 0, L.length - 1, caDur(R.H)); slide(document.getElementById('ca-r-V'), Math.round(R.val / caStep(x)), caLo(x), caTop(x), blE(R.val)); put('ca-h', caDur(R.H)); put('ca-v', blE(R.val)); put('ca-e', caEven(x, R)); put('ca-a', caHero(R) + caBars(x, R)); put('ca-b', caChart(x, R)); if (k) k.outerHTML = caTip(R, m);
}
/* écrire dans une comparaison ou une location, sans message */
const caWrite = (id, f) => { const n = E.copy(S), x = n.car.C.concat(n.car.L).find(q => q.id === id); if (!x) return; f(x, n); prev = S; S = n; save(); };
/* ---------- les feuilles ---------- */
function caPlSheet() { const f = ui.form; return head('Votre argent placé') + `<div class="mut">Ce qu'il rapporterait par an s'il n'allait pas dans la voiture\u00a0: un livret A, un autre livret, un placement. Plus ce taux est haut, plus payer d'avance coûte cher.</div>${amountBox('ca-pl', f.pl, 'data-in="form" data-v="pl" data-auto aria-label="Taux par an"', 'slim').replace(/€<\/span>/, '%</span>')}${bdErr(f)}<div class="bd-ls"><button class="link" data-a="carPlA">Reprendre le livret A, ${num(E.rateAt({ type: 'livretA' }, T())).replace(/,?0+$/, '')}\u00a0%</button></div><button class="btn pri end" data-a="carPlSave">Enregistrer</button>`; }
function caSignSheet() {
  const x = caX(ui.form.id); if (!x || !x.k) { ui.sheet = null; return ''; } const k = x.k, go = (v, l, s) => `<button class="bd-l" data-a="carSign" data-v="${v}"><span class="grow"><b>${l}</b><span class="sub">${s}</span></span><span class="mut" aria-hidden="true">›</span></button>`;
  return head('Laquelle avez-vous signée\u00a0?') + `<div>${k.cash ? go('cash', 'Comptant', 'elle rejoint vos biens, à sa valeur') : ''}${k.cr ? go('cr', 'Crédit', 'la voiture et son crédit, dans Biens et dettes') : ''}${k.loa ? go('loa', 'LOA', 'ses loyers, ses kilomètres, sa fin de contrat') : ''}${k.lld ? go('lld', 'LLD', 'ses loyers, ses kilomètres, sa fin de contrat') : ''}</div><div class="mut">Tout est déjà rempli : il ne reste que les dates. La comparaison est gardée.</div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  carWay: v => { ui.caW = ui.caW === v ? '' : v; },
  carEst: () => { ui.caT = null; caWrite(ui.car.slice(2), x => { delete x.res; }); },
  carPl: v => bdForm('carpl', { id: v, pl: bwNum(caPl(caX(v))) }),
  carPlSave: () => { const f = ui.form, r = dec(f.pl); if (!(r >= 0 && r <= 30)) { f.error = 'Un taux entre 0 et 30 %.'; return; } ui.sheet = null; caWrite(f.id, x => { x.pl = r; }); },
  carPlA: () => { ui.sheet = null; caWrite(ui.form.id, x => { delete x.pl; }); },
  carSigned: v => { bdForm('carsign', { id: v }); },
  carSign: v => {
    const x = caX(ui.form.id), k = x.k; if (v === 'loa' || v === 'lld') return cgSign(x.id, v);
    const W = { step: 'good', G: { kind: 'car', name: x.name || '', ty: 'apt', v: bwTxt(x.v), i: E.iso(T()), fee: '', part: '100', zone: '', loss: '15' }, D: null, has: v === 'cr' ? 'y' : 'n', rule: null, all: false, err: '', from: x.id };
    /* le TAEG ramené au taux annuel dont une offre se sert pour ses mensualités */
    if (v === 'cr') { const p = E.parts(T()); W.D = bwNewL('conso'); Object.assign(W.D.L[0], { a: bwTxt(x.v - (k.cr.ap || 0)), r: bwNum(Math.round((Math.pow(1 + k.cr.r / 100, 1 / 12) - 1) * 120000) / 100), n: String(k.cr.n), u: 'm', i: E.iso(E.monthDay(p.y, p.m + 1, p.d)) }); } ui.bw = W; ui.sheet = null;
  },
  carDel: v => { if (ui.caDel !== v) { ui.caDel = v; return; } const n = E.copy(S), x = caX(v), own = !x.k, l = own && n.car.L.find(q => q.id === v), r = own && E.ruleOf(n, l.rule); if (own && !l.out) E.leaseRule(n, l, true); n.car.C = n.car.C.filter(q => q.id !== v); n.car.L = n.car.L.filter(q => q.id !== v); ui.caDel = ''; A.navUp('v:car'); commit(n, own ? 'Location retirée' + (r && !l.out ? `, « ${r.label} » reste dans Chaque mois` : '') : 'Comparaison supprimée'); return true; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  caSet: () => { const M = ui.caT; ui.caT = null; if (M) caWrite(ui.car.slice(2), x => { Object.assign(x, M); }); return render(); }
});
