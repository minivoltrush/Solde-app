/* Bourse · l'ordre programmé : la fiche de l'ordre qui suit un versement vers la Bourse (feuille ui.sheet = 'ord', ui.form.occ : son échéance).
   Avant le jour : le nombre de parts estimé et ce qui peut le changer. Le jour venu : la même fiche, à valider (prix payé facultatif).
   Ouverte depuis la ligne discrète de l'accueil le jour même, « À venir », Budget › Épargne programmée et, dans la Bourse, la ligne
   « Prochain achat » du bloc bleu (ordNext) ou la carte (ordCard).
   Le dessin : le cours du dernier mois, posé sur des bandes ; chaque bande est un nombre de parts, celui que l'argent du versement permet à ce
   cours. À droite, d'aujourd'hui au jour de l'ordre, où le cours peut aller.
   Un compte qui a sa cible (option « cible ») : plusieurs titres à la fois, l'écran de bourse/cible.js remplace cette feuille.
   Dépend de : E.progOrders, ordQty, ordPx, pxMove, ordPlace (calc/ordre.js), clOf (clotures.js), acctCashC (comptes.js), shortName, oid, syncPos
   (lignes.js), scrubWrap (socle/graphe-doigt.js), progEdit, progCard (epargne/programme.js).
   Règles : le calcul fait foi, un toucher suffit ; un prix non saisi est enregistré comme estimé. Suit l'option « prog ». */
/* cours connu d'un titre : { p : euros, k : change, px : devise de cotation, cur } ; à défaut de cours reçu, la dernière clôture gardée */
function ordQuote(h) {
  const q = S.invest.cache[h.sym], s = isUnlisted(h) ? null : clOf(h.sym), px = q && q.price > 0 ? q.price : s ? s.c[s.c.length - 1] : 0, cur = q && q.cur || s && s.cur || 'EUR', k = fx(cur);
  return px > 0 && k ? { p: px * k, k, px, cur } : null;
}
const ordList = to => featOn('prog') && !qtCut() ? E.progOrders(S, T(), { q: ordQuote, cash: id => { const a = (S.invest.accounts || []).find(x => x.id === id); return a ? acctCashC(a) : null; } }, to) : [];
const ordOf = id => ordList().find(x => x.id === id) || null;
const ordH = x => S.invest.holdings[x.k];
const ordN = (n, frac) => frac ? num(n, 3).replace(/,?0+$/, '') : String(n);
const ordP = (n, frac) => ordN(n, frac) + (n >= 2 ? ' parts' : ' part');
const ordCur = c => curLab(c);
/* un compte qui a sa cible (bourse/cible.js) : les lignes qui reçoivent quelque chose, et leur texte */
const ordMany = x => x.tg.filter(l => l.n > 0).sort((a, b) => b.cost - a.cost);
const ordTx = x => x.tg ? tgAnd(ordMany(x).map(l => ordN(l.n, x.frac) + ' ' + esc(shortName(S.invest.holdings[l.k])))) : '≈ ' + ordP(x.n, x.frac);
const ordSay = x => x.tg ? tgAnd(ordMany(x).map(l => ordP(l.n, x.frac) + ' ' + xrDe(shortName(S.invest.holdings[l.k])))) : ordP(x.n, x.frac) + ' ' + xrDe(shortName(ordH(x)));
/* l'ordre concerne-t-il la ligne k ? */
const ordFor = (x, k) => x.tg ? x.tg.some(l => l.k === k && l.n > 0) : x.k === k;
const ordLong = i => JOURS[(i + 3) % 7] + ' ' + (E.parts(i).d === 1 ? '1er' : E.parts(i).d) + ' ' + MOIS_L[E.parts(i).m];
const ordNot = (x, up) => x.mn ? (up ? 'Moins de ' : 'moins de ') + blE(x.min) + ', le minimum par ordre' : (up ? 'P' : 'p') + 'as encore une part';
/* une ligne : le nombre de parts, le titre, quand et combien. home : le jour même, sur l'accueil */
function ordRow(x, home) {
  const t = T(), nm = esc(shortName(ordH(x))), when = x.day === t ? (home ? 'Ordre du jour' : 'aujourd\'hui') : x.day < t ? 'Ordre du ' + dm(x.day) : ordLong(x.day);
  const sub = x.state === 'todo' ? 'Virement fait, ordre à passer' : x.day > t && x.i <= t ? 'Bourse fermée, ordre le ' + dm(x.day) : when;
  if (x.tg) { const L = ordMany(x), C = partCol(); return `<button class="od-r${home ? ' home' : ''}" data-a="ordOpen" data-v="${esc(x.id)}"><span class="grow">${L.length ? `<span class="od-tg">${L.map(l => `<span><i style="background:${C(l.k, 0)}"></i><b class="num">${ordN(l.n, x.frac)}</b><b>${esc(shortName(S.invest.holdings[l.k]))}</b></span>`).join('')}</span>` : `<b>Versement de ${money(x.a)}</b>`}<span class="sub">${L.length ? sub + ' · ≈\u00a0' + money(x.cost) : x.p ? ordNot(x, true) + ', l\'argent attend' : sub}</span></span><span class="mut" aria-hidden="true">›</span></button>`; }
  return `<button class="od-r${home ? ' home' : ''}" data-a="ordOpen" data-v="${esc(x.id)}">${x.n ? `<span class="num od-rn">${ordN(x.n, x.frac)}</span><span class="grow"><b>${x.n >= 2 ? 'parts' : 'part'} ${esc(xrDe(shortName(ordH(x))))}</b><span class="sub">${sub} · ≈\u00a0${money(x.cost)}</span></span>` : `<span class="grow"><b>${nm}</b><span class="sub">${x.p ? 'Versement de ' + money(x.a) + ' · ' + ordNot(x) : sub + ' · ' + money(x.a)}</span></span>`}<span class="mut" aria-hidden="true">›</span></button>`;
}
/* accueil : les ordres du jour, et ceux des derniers jours restés à passer */
const ordToday = () => ordList(T()).filter(x => x.i <= T() && (x.state === 'due' || x.state === 'todo' && x.day <= T() && (x.n || !x.p))); /* leur cours est relu au lancement (demarrage.js, soldeResume) */
function ordHome() { const L = ordToday(); return L.length ? `<div class="od-home">${L.slice(0, 3).map(x => ordRow(x, true)).join('')}</div>` : ''; }
/* Bourse : le prochain ordre de chaque versement, à la place de la carte des versements programmés */
function ordCard() {
  const P = E.progPlans(S, T()).filter(p => p.kind === 'inv'), O = ordList(), L = P.map(p => ({ p, x: O.find(x => x.rule === p.id && ['todo', 'due', 'next'].includes(x.state)) })); if (!L.some(l => l.x)) return progCard('inv');
  const tot = P.reduce((s, p) => s + p.month, 0);
  return `<div class="od-card"><button class="od-ct" data-a="progOpen"><span class="dt-k">Investissement programmé</span><span class="mut">${blE(tot)} par mois ›</span></button>${L.slice(0, 3).map(({ p, x }) => x ? ordRow(x) : `<button class="od-r" data-a="progEdit" data-v="${esc(p.id)}"><span class="grow"><b>${blE(p.a)} vers ${esc(pgName(p.dest))}</b><span class="sub">Choisissez le titre à acheter</span></span><span class="mut" aria-hidden="true">›</span></button>`).join('')}</div>`;
}
/* Bourse, dans le bloc bleu : le prochain achat en une ligne, qui ouvre sa fiche sans descendre jusqu'à la carte. L'argent d'un versement qui
   n'achète pas encore une part attend : c'est alors le prochain versement. Le jour venu, la carte est en haut de la page et la remplace. */
function ordNext() {
  const P = featOn('prog') ? E.progPlans(S, T()).filter(p => p.kind === 'inv') : []; if (!P.length) return '';
  const t = T(), x = ordList().filter(o => o.state === 'next' || o.state === 'todo' && o.day > t && (o.n || !o.p)).sort((a, b) => a.day - b.day)[0], go = (a, v, l, b) => `<button class="od-nx" data-a="${a}"${v ? ` data-v="${esc(v)}"` : ''}><span class="grow"><span>${l}</span><b>${b}</b></span><span aria-hidden="true">›</span></button>`;
  if (!x) return go('progOpen', '', 'Investissement programmé', blE(P.reduce((s, p) => s + p.month, 0)) + ' par mois');
  const n = x.tg ? ordMany(x).length : x.n ? 1 : 0, what = n > 1 ? ordTx(x) : n ? esc(ordSay(x)) : x.tg || x.p ? '' : esc(shortName(ordH(x)));
  return what ? go('ordOpen', x.id, 'Prochain achat, ' + ordLong(x.day) + ' · ' + (n ? '≈\u00a0' + money(x.cost) : money(x.a)), what) : go('ordOpen', x.id, 'Prochain versement, ' + ordLong(x.i), money(x.a) + ' · ' + ordNot(x));
}
/* Le cours sur ses bandes : une bande par nombre de parts, celle de l'ordre en bleu ; x : l'ordre, n : ses parts */
function ordChart(x, n) {
  const h = ordH(x), Q = ordQuote(h), t = T(), D = Math.max(x.day, t), s = isUnlisted(h) ? null : clOf(h.sym), q = S.invest.cache[h.sym]; if (!Q || !x.n || x.mn) return null; /* le minimum par ordre décide du nombre de parts : le cours n'y dit plus rien */
  let P = s ? s.d.map((d, j) => ({ t: d, v: s.c[j] })).filter(p => p.t >= t - 45 && p.t < t) : ((q && q.series) || []).slice(0, -1).map((v, j, L) => ({ t: t - Math.round((L.length - j) * 31 / L.length), v }));
  if (P.length < 4) return null; P = P.concat({ t, v: Q.px });
  const C = s ? s.c : P.map(p => p.v); let days = 0; for (let i = t + 1; i <= D; i++) if (E.ordDay(h.sym, i) === i) days++;
  const mv = days ? E.pxMove(C, days) : 0, at = (f, sg) => Q.px * Math.exp(sg * (mv || 0) * Math.sqrt(f)), W0 = P[0].t, W1 = Math.max(D, t), X = i => (i - W0) / Math.max(1, W1 - W0) * 100;
  const lim = m => E.ordPx(x.m, x.c, x.f, m, x.frac) / Q.k, V = P.map(p => p.v).concat(at(1, 1), at(1, -1)), st0 = x.frac ? niceStep(x.n / 25) : 1;
  let lo = Math.min(...V), hi = Math.max(...V); { const g = (hi - lo) * .12 || hi * .02; lo -= g; hi += g; }
  /* la limite la plus proche reste dans le cadre quand elle n'est pas loin : on voit à quoi tient le nombre de parts */
  { const up = lim(x.n), dn = lim(x.n + st0), sp = hi - lo; if (up > hi && up - Q.px <= Q.px - dn && up - hi < sp * .5) hi = up + sp * .08; else if (dn < lo && lo - dn < sp * .5) lo = dn - sp * .08; }
  const qt = v => E.ordQty(x.m, x.c, v * Q.k, x.f, x.frac, x.min), n0 = qt(hi), n1 = qt(lo), H = 178, Y = v => (hi - v) / (hi - lo) * H;
  let st = st0; for (const k of [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 1e4, 1e5]) { if (!x.frac) st = k; if (x.frac || (n1 - n0) / k <= 5) break; }
  const B = []; for (let k = Math.floor(n0 / st + 1e-9); k <= Math.floor(n1 / st + 1e-9) && B.length < 40; k++) { const a = Math.max(0, Y(Math.min(hi, k > 0 ? lim(k * st) : hi))), b = Math.min(H, Y(Math.max(lo, lim((k + 1) * st)))); if (b - a > .5) B.push({ v: k * st, a, b, on: x.n >= k * st - 1e-9 && x.n < (k + 1) * st - 1e-9 }); }
  /* fractions de part : le nombre glisse avec le cours, de simples repères remplacent les bandes */
  const G = []; if (x.frac) { B.length = 0; for (let k = Math.ceil(n0 / st - 1e-9); k * st <= n1 && G.length < 8; k++) { const v = lim(k * st), y = Y(v); if (k > 0 && Math.abs(y - Y(Q.px)) > 20) G.push({ v, y, n: k * st }); } }
  const pt = p => X(p.t).toFixed(2) + ' ' + Y(p.v).toFixed(1), cone = mv && W1 > t ? [0, .1, .25, .5, .75, 1] : [], cx = f => X(t + (W1 - t) * f).toFixed(2);
  const svg = `<svg viewBox="0 0 100 ${H}" preserveAspectRatio="none" width="100%" height="${H}" role="img" aria-label="Le cours de ${esc(shortName(h))} depuis le ${dm(W0)} et le nombre de parts qu'il permet">${cone.length ? `<path d="M${cone.map(f => cx(f) + ' ' + Y(at(f, 1)).toFixed(1)).join('L')}L${cone.slice().reverse().map(f => cx(f) + ' ' + Y(at(f, -1)).toFixed(1)).join('L')}Z" fill="#2236D9" fill-opacity=".16"/>` : ''}${W1 > t ? `<path d="M${cx(0)} ${Y(Q.px).toFixed(1)}H100" stroke="#2236D9" stroke-width="1.5" stroke-dasharray="2 4" vector-effect="non-scaling-stroke"/>` : ''}<path d="M${P.map(pt).join('L')}" fill="none" stroke="#2236D9" stroke-width="2.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg><i class="od-now" style="left:${X(t).toFixed(2)}%;top:${Y(Q.px).toFixed(1)}px"></i>`;
  const cu = ordCur(Q.cur), on = B.find(b => b.on), edge = (v, y) => y > 9 && y < H - 9 ? `<span class="od-px" style="top:${y.toFixed(1)}px">${num(v)} ${esc(cu)}</span>` : '';
  const plot = s ? scrubWrap('od', svg, P, { unit: cu, Y: v => Y(v), fx: j => X(P[j].t) / 100, col: '#2236D9', tip: p => `<strong>${num(p.v)} ${esc(cu)}</strong> <span style="opacity:.7">${ordP(qt(p.v), x.frac)}</span><br><span style="opacity:.75">${p.t === t ? 'maintenant' : dm(p.t)}</span>` }) : svg;
  const html = `<div class="od-ch"><div class="od-bs" style="height:${H}px" aria-hidden="true">${B.map((b, j) => `<i class="${b.on ? 'on' : ''}${j ? ' l' : ''}" style="top:${b.a.toFixed(1)}px;height:${(b.b - b.a).toFixed(1)}px">${b.b - b.a >= (b.on ? 20 : 17) ? `<b class="num">${b.on && st <= 1 ? ordP(x.n, x.frac) : ordN(b.v, x.frac) + (st > 1 ? '+' : '')}</b>` : ''}</i>`).join('')}${G.map(g => `<i class="l" style="top:${g.y.toFixed(1)}px;height:0"><b class="num">${ordN(g.n, true)}</b></i>`).join('')}${x.frac ? `<i class="on" style="top:${Y(Q.px).toFixed(1)}px;height:0"><b class="num">${ordN(x.n, true)}</b></i>` : ''}</div><div class="od-pl" style="height:${H}px">${plot}${on ? edge(lim(on.v), on.a) + edge(lim(on.v + st), on.b) : G.map(g => edge(g.v, g.y)).join('')}</div>
<div class="od-ax"><span>${dm(W0)}</span>${W1 > t ? `<span class="n" style="right:${(100 - X(t)).toFixed(1)}%">aujourd'hui</span><b>${dm(W1)}</b>` : '<span>aujourd\'hui</span>'}</div></div>`;
  return { html, r: mv && W1 > t ? [qt(at(1, 1)), qt(at(1, -1))] : null };
}
/* ce que la feuille retient : les parts choisies, le prix et les frais saisis (sinon estimés), ce que ça coûte et ce qu'il reste (centimes) */
function ordCalc(x) {
  const f = ui.form, h = ordH(x), Q = ordQuote(h), k = Q ? Q.k : 1, inE = h.pruCur === 'EUR', kp = inE ? 1 : k, tp = f.price ? dec(f.price) : 0, p = tp > 0 ? tp * kp : x.p || 0, tf = String(f.fees || '').trim() ? dec(f.fees) : NaN, fee = tf >= 0 ? Math.round(tf * kp * 100) : x.f;
  const n = f.n != null ? f.n : tp > 0 && (x.frac || !x.p) ? E.ordQty(x.m, x.frac && !x.min ? 0 : x.c, p, fee, x.frac, x.min) : x.n || 0, cost = n ? Math.round(n * p * 100) + fee : 0;
  return { n, p, px: kp ? p / kp : p, fee, cost, left: x.m + x.c - cost, typed: tp > 0, k: kp, cu: inE ? '€' : ordCur(Q ? Q.cur : natOf(h)) };
}
/* l'argent : ce que l'ordre prend du versement et des espèces, ce qu'il en reste */
function ordMoney(x) {
  const c = ordCalc(x), one = E.ordLeast(c.p, c.fee, x.frac, x.min);
  if (!c.n && c.p && (!x.frac || x.min)) return `<div class="od-bar" aria-hidden="true"><i style="width:${Math.min(100, (x.m + x.c) / one * 100).toFixed(1)}%"></i></div><div class="od-bl"><span>${money(x.m + x.c)} réunis</span><b>sur ${money(one)}, frais compris</b></div>`;
  const all = Math.max(1, x.m + x.c, c.cost), src = x.m < x.a ? 'Sur le compte ' + money(x.m) : 'Versement ' + money(x.a) + (x.c ? ' et ' + money(x.c) + ' d\'espèces' : '');
  return `<div class="od-bar" aria-hidden="true"><i style="width:${(Math.min(c.cost, x.m + x.c) / all * 100).toFixed(1)}%"></i>${c.left < 0 ? `<i class="no" style="width:${(-c.left / all * 100).toFixed(1)}%"></i>` : ''}</div><div class="od-bl"><span>${src}</span><b${c.left < 0 ? ' class="down"' : ''}>${c.left < 0 ? 'il manque ' + money(-c.left) : 'reste ' + money(c.left)}</b></div>`;
}
/* pendant la saisie du prix ou des frais : le total et l'argent, l'écran entier si le nombre de parts change */
function ordLive() { const x = ordOf(ui.form.occ); if (!x) return; const g = document.getElementById('od-n'); if ((g ? g.textContent : '') !== (ordCalc(x).n ? ordN(ordCalc(x).n, x.frac) : '')) return render(); const a = document.getElementById('od-tot'), b = document.getElementById('od-mon'); if (a) a.textContent = money(ordCalc(x).cost); if (b) b.innerHTML = ordMoney(x); }
function ordSheet() {
  const f = ui.form, x = ordOf(f.occ), t = T(); if (!x) return head('Ordre programmé') + '<div class="mut">Ce versement n\'a plus d\'ordre à passer.</div><button class="btn pri" data-a="close" style="align-self:flex-start">Fermer</button>';
  const h = ordH(x), nm = shortName(h), full = h.name && h.name !== nm ? h.name : '', act = x.state === 'due' || x.state === 'todo', c = ordCalc(x), Q = ordQuote(h), acc = (S.invest.accounts || []).find(a => a.id === h.acc), bank = (acc && acc.bank) || h.bank || '', cu = c.cu;
  const inD = x.day - t, when = ordLong(x.day) + (inD > 1 ? ', dans ' + days(inD) : inD === 1 ? ', demain' : inD === 0 ? ', aujourd\'hui' : '');
  const G = x.n && c.n === x.n ? ordChart(x, c.n) : ordChart(x, x.n), up = x.n ? E.ordPx(x.m, x.c, x.f, x.n, x.frac) / (Q ? Q.k : 1) : 0, dn = x.n ? E.ordPx(x.m, x.c, x.f, x.n + 1, x.frac) / (Q ? Q.k : 1) : 0, qc = Q ? ordCur(Q.cur) : '€';
  const wait = E.ordWait(x), rule = (S.monthly || []).find(r => r.id === x.rule), W = wait && rule ? E.shapeNext(E.segs(rule).slice(-1)[0], x.i, wait, S) : [];
  /* une phrase : à quoi tient le nombre de parts, et où il peut aller d'ici là */
  const say = !x.p ? 'Le cours n\'est pas encore chargé.' + (act ? ' Avec le prix payé, le nombre de parts s\'affiche.' : ' Le nombre de parts s\'affichera ensuite.') : !x.n ? `${x.mn ? `Votre banque demande au moins ${blE(x.min)} par ordre : l'argent attend.` : 'Une part vaut plus que ce versement.'}${W.length ? ' À ce rythme, ' + (x.mn ? 'le prochain ordre ' : 'la première part ') + (wait > 11 ? 'dans ' + wait + ' mois.' : 'vers le ' + dm(W[W.length - 1]).replace(/\.?$/, '.')) : ''}` :
    x.mn ? `Votre banque demande au moins ${blE(x.min)} par ordre : les espèces du compte complètent ce versement.` : x.frac ? 'Votre courtier achète des fractions de part : tout le versement est investi.' : `Au-dessus de <b>${num(up)} ${esc(qc)}</b>, une part de moins ; sous <b>${num(dn)} ${esc(qc)}</b>, une de plus.`;
  const rg = G && G.r && !x.frac ? (G.r[0] === G.r[1] ? ` D'ici le ${dm(x.day)}, le nombre ne devrait pas changer.` : ` D'ici le ${dm(x.day)}, sans doute entre ${G.r[0]} et ${G.r[1]}.`) : '';
  const P0 = E.position(h, t), P1 = c.n && c.p ? E.position(Object.assign({}, h, { orders: ordBase(h).concat({ i: t, side: 'buy', qty: c.n, price: c.px, fees: c.fee / 100 / (c.k || 1) }) })) : null, pq = v => num(v, v % 1 ? 3 : 0).replace(/(,\d*?)0+$/, '$1').replace(/,$/, '');
  const cell = (l, v) => `<div><span>${l}</span>${v}</div>`, inp = (id, k, l, ph) => `<label class="od-in"><input id="${id}" type="text" inputmode="decimal" value="${esc(f[k] || '')}" placeholder="${ph}" data-in="form" data-v="${k}" aria-label="${l}"><em>${esc(cu)}</em></label>`;
  const date = act && x.day < t ? `<label class="lab" for="od-date">Passé le<input id="od-date" class="in" type="date" min="${E.iso(x.i - 4)}" max="${E.iso(t)}" value="${esc(f.date)}" data-in="form" data-v="date"></label>` : '';
  return head('Ordre programmé') + `<div class="od-top"><div class="grow"><div class="mut">Achat, ${when}</div><div class="od-big">${x.n || c.n ? `<span class="num" id="od-n">${ordN(c.n, x.frac)}</span><span class="num od-u">${c.n >= 2 ? 'parts' : 'part'}</span>` : `<span class="num" style="font-size:44px">${x.p ? (x.mn ? 'Pas encore assez' : 'Pas encore une part') : money(x.a)}</span>`}</div></div>${act && x.p && !x.frac && (x.n || c.n) ? `<div class="od-pm"><button data-a="ordNb" data-v="-1" aria-label="Une part de moins"${c.n > 0 ? '' : ' disabled'}>−</button><button data-a="ordNb" data-v="1" aria-label="Une part de plus">+</button></div>` : ''}</div>
<div class="od-t"><b>${esc(nm)}</b><div class="mut">${envTag(envOf(h))}${bank ? esc(bank) + ' · ' : ''}${isUnlisted(h) ? 'non coté' : esc(h.sym)}</div>${full ? `<div class="mut" style="font-size:12px">${esc(full)}</div>` : ''}</div>
${x.guess ? `<div class="od-g"><span class="mut">Le bon titre ?</span>${x.opt.slice(0, 5).map(k => `<button class="pg-ch sm${k === x.k ? ' on' : ''}" data-a="ordSym" data-v="${esc(S.invest.holdings[k].sym)}" aria-pressed="${k === x.k}"><span>${esc(shortName(S.invest.holdings[k]))}</span></button>`).join('')}</div>` : ''}
${x.day > x.i && x.i >= t - 1 ? `<div class="mut">Bourse fermée le ${dm(x.i)} : l'ordre passe au ${dm(x.day)}</div>` : ''}${G ? G.html : ''}<p class="od-say">${say}${rg}</p>
<div class="od-cs">${act ? cell('Prix payé', inp('od-price', 'price', 'Prix payé par part', Q ? num(c.typed && Q ? Q.px : c.px) : '')) + cell('Frais', inp('od-fees', 'fees', 'Frais de l\'ordre', num(x.f / 100 / (c.k || 1)))) : cell(isUnlisted(h) ? 'Dernier prix' : 'Cours actuel', `<strong class="num">${Q ? num(Q.px) + ' ' + esc(qc) : '–'}</strong>`) + cell('Frais', `<strong class="num">${money(c.fee)}</strong>`)}${!x.n && !c.n && x.p ? cell('Il manque', `<strong class="num">${money(Math.max(0, x.least - x.m - x.c))}</strong>`) : cell('Total', `<strong class="num" id="od-tot">${c.p ? money(c.cost) : '–'}</strong>`)}</div>
<div id="od-mon">${ordMoney(x)}</div>
${P1 ? `<div class="od-af"><span>Après l'ordre</span><b>${pq(P0.qty)} → ${pq(P1.qty)} parts</b><b>${P0.qty && P0.pru ? 'prix de revient ' + num(P0.pru) + ' → ' + num(P1.pru) + ' ' + esc(cu) : ''}</b></div>` : ''}
${date}${f.error ? `<div class="warn">${esc(f.error)}</div>` : ''}
${ordActs(x, c.n, 'ordOk', 'Ordre passé', {})}`;
}
/* les gestes d'une échéance : enregistrer l'achat (go, nommé word ; n : il y a quelque chose à acheter), valider le virement, reporter.
   o.page : l'écran de la cible (nb ordres à la fois ; early : un montant tapé s'achète sans attendre le jour) */
function ordActs(x, n, go, word, o) {
  const act = x.state === 'due' || x.state === 'todo', first = x.state === 'due' && (x.day > T() || !n) /* le virement d'abord : la Bourse est fermée, ou pas encore une part */, v = o.page ? ` data-v="${esc(x.id)}"` : '', s = o.nb > 1 ? 's' : '', lk = (a, l) => `<button class="link" data-a="${a}"${v}>${l}</button>`, main = (a, l, off) => `<button class="btn pri big" data-a="${a}"${v}${off ? ' disabled' : ''}>${l}</button>`;
  const est = o.page ? (o.nb > 1 ? 'Les ' + o.nb + ' ordres sont enregistrés' : 'L\'ordre est enregistré') + ' au cours du moment ; le prix payé se corrige ensuite.' : '', note = t => t ? `<div class="mut od-n">${t}</div>` : '';
  if (!act) return `${o.early ? main(go, word) + note(est) : ''}<div class="od-ls"><span class="mut">Modifier</span><button class="link" data-a="editOp" data-v="${esc(x.id)}">ce mois-ci</button><button class="link" data-a="progEdit" data-v="${esc(x.rule)}">tous les mois</button>${lk('ordSkip', 'Pas ce mois')}</div>${o.page && n && !o.early ? `<div class="od-ls">${lk(go, `Ordre${s} déjà passé${s}`)}</div>` : ''}`;
  return `${first ? main('ordPaid', 'Virement fait') : main(go, word, !n)}${x.state === 'due' ? `${first ? '' : note(`Le virement de ${money(x.a)} est validé en même temps.${est ? ' ' + est : ''}`)}<div class="od-ls">${!first ? lk('ordPaid', `Virement fait, ordre${s} plus tard`) : n ? lk(go, `Ordre${s} déjà passé${s}`) : ''}${lk('ordLater', 'Demain')}${lk('ordSkip', 'Pas ce mois')}</div>` : `${n ? note(est) : ''}<div class="od-ls">${lk('ordNo', 'Pas d\'ordre cette fois')}</div>`}`;
}
/* les ordres d'une ligne ; une position saisie sans ordre en devient le premier, sans date */
const ordBase = h => h.orders && h.orders.length ? h.orders : h.qty > 0 ? [{ id: oid(), i: 0, side: 'buy', qty: h.qty, price: h.pru || 0, init: true }] : [];
/* dans la feuille d'un versement : ce qu'un montant m achète chaque mois, au cours du jour, sans espèces */
function ordHint(m, sym, dest) {
  const G = tgOwn(dest); if (G) { const Y = G.every(l => l.p > 0) ? tgHas(G, E.tgBuy(G, m, 0)) : []; return `<div><span>Chaque fois, au cours du jour</span><b>${Y.length ? tgAnd(Y.map(y => ordN(y.n, tgFrac(G)) + ' ' + esc(shortName(S.invest.holdings[y.l.k])))) : 'moins d\'une part'}</b></div>`; }
  const L = E.ordLine(S, T(), { sym, dest }), h = L && S.invest.holdings[L.k], q = h && ordQuote(h); if (!q || (!sym && L.guess)) return '';
  const O = (h.orders || []).filter(o => o.side === 'buy' && !o.init).sort((a, b) => a.i - b.i).pop(), frac = !!(O && O.qty % 1), min = E.ordMin(S, h.acc), fe = O && O.fees ? Math.round(O.fees * ordK(h, O) * 100) : 0, n = E.ordQty(m, 0, q.p, fe, frac, min);
  return `<div><span>Chaque ordre, au cours du jour</span><b>${n ? '≈ ' + ordP(n, frac) : E.ordQty(m, 0, q.p, fe, frac) ? 'sous le minimum de ' + blE(min) : 'moins d\'une part'}</b></div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  ordOpen: v => { const x = ordOf(v); if (!x) return; if (x.tg || tgOn() && x.state === 'placed' && x.ords.length > 1) return A.tgOpen(v); if (x.state === 'placed') return A.editOrder(x.k, { dataset: { k: x.ord.id } }); ui.form = Object.assign(nf(), { occ: v, n: null, price: '', fees: '', date: E.iso(Math.min(T(), x.day)) }); ui.sheet = 'ord'; ui.flash = ''; refresh(false); /* cours du moment */ },
  ordNb: v => { const x = ordOf(ui.form.occ); if (!x) return; const n = Math.max(0, ordCalc(x).n + Number(v)); ui.form.n = n === x.n ? null : n; },
  ordSym: v => { const x = ordOf(ui.form.occ); if (!x) return; const n = E.copy(S), r = n.monthly.find(q => q.id === x.rule); if (!r) return; r.sym = v; prev = S; S = n; save(); ui.form.n = null; ui.form.price = ''; ui.form.fees = ''; },
  ordOk: () => {
    const f = ui.form, x = ordOf(f.occ), t = T(); if (!x || (x.state !== 'due' && x.state !== 'todo')) return; const c = ordCalc(x), h0 = ordH(x), i = f.date ? E.toDay(f.date) : t;
    if (f.price && !(dec(f.price) > 0)) { f.error = 'Prix invalide.'; return; } if (String(f.fees || '').trim() && !(dec(f.fees) >= 0)) { f.error = 'Frais invalides.'; return; }
    if (!(c.n > 0) || !(c.px > 0)) { f.error = 'Indiquez le nombre de parts et le prix.'; return; } if (!(i <= t)) { f.error = 'La date ne peut pas être dans le futur.'; return; }
    const n = E.copy(S); if (!E.ordPlace(n, t, x, { id: oid(), i, qty: c.n, price: Math.round(c.px * 1e4) / 1e4, fees: Math.round(c.fee / (c.k || 1)) / 100, guess: !c.typed, at: Date.now() }, ordBase(h0))) return;
    syncPos(n.invest.holdings[x.k]); ui.pfs = {}; commit(n, ordP(c.n, x.frac) + ' de ' + shortName(h0) + (c.n >= 2 ? ' enregistrées' : ' enregistrée') + (c.typed ? '' : ' au cours du jour')); refresh(false); return true;
  },
  ordPaid: v => { const x = ordOf(v || ui.form.occ), n = E.copy(S); if (!x || !E.progMark(n, T(), x.id, 'ok', Date.now())) return; commit(n, 'Virement validé' + (x.n ? ', ordre à passer' : '')); return true; },
  ordLater: v => { ui.sheet = null; return A.progLater(v || ui.form.occ); },
  ordSkip: v => { ui.sheet = null; return A.progSkip(v || ui.form.occ); },
  ordNo: v => { const x = ordOf(v || ui.form.occ); if (!x) return; const n = E.copy(S); n.over[x.id] = Object.assign({}, n.over[x.id], { ord: 'no' }); commit(n, 'Pas d\'ordre cette fois : l\'argent reste en espèces'); return true; }
});
