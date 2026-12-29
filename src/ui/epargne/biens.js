/* Épargne · biens et dettes : la section d'Épargne, la page d'un bien (ui.bd = { k: 'g', id }), celle d'une dette (k: 'l'), leurs feuilles
   (estimation 'bdest', remboursement 'bdev', échéances d'un bien 'bdrules', échéance d'une dette 'bdlink') et l'indice officiel gardé dans S.ix.
   Dépend de : E.goodsAt, goodCurve, loanAt… (calc/biens.js), get (socle/reseau.js), scrubWrap, info, le guide de création (guide-biens.js).
   Dessin : bleu plein, ce qui est à vous ; hachures bleu pâle, ce qui est encore dû ; noir, ce que coûte un prêt. Le rouge reste aux montants négatifs.
   Règles : l'épargne en haut de l'onglet ne compte ni biens ni dettes ; une échéance liée est celle de Chaque mois, le reste à vivre ne bouge pas ;
   l'app calcule, l'utilisateur saisit une fois. Option « biens » (Réglages › Fonctions optionnelles). */
const BD_L = { immo: 'Prêt immobilier', conso: 'Crédit', etud: 'Prêt étudiant', proche: 'Prêt d\'un proche', autre: 'Dette' };
const bdOn = () => featOn('biens');
const bdHas = () => bdOn() && !!((S.goods || []).length || (S.loans || []).length);
const bdNow = () => E.goodsAt(S, T(), S.ix || {});
const bdMY = i => MOIS_L[E.parts(i).m] + ' ' + E.parts(i).y;
const bdGood = id => (S.goods || []).find(g => g.id === id), bdLoan = id => (S.loans || []).find(l => l.id === id);
const bdName = g => g.name || (g.kind === 'home' ? g.ty === 'house' ? 'Maison' : 'Appartement' : g.kind === 'car' ? 'Voiture' : 'Bien');
const bdLName = l => l.name || (l.kind === 'conso' && (bdGood(l.good) || {}).kind === 'car' ? 'Crédit auto' : BD_L[l.kind] || 'Dette');
const bdPc = v => (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v), 1) + '\u00a0%';
/* ---------- l'indice officiel : une série par zone, relue une fois par semaine, gardée pour la lecture hors connexion ---------- */
let ixBusy = {};
async function loadIx(id, from) {
  const y = Math.max(1990, E.parts(from).y), X = (S.ix || {})[id]; if (ixBusy[id] || (X && Date.now() - X.t < 7 * 864e5 && y >= X.y)) return; ixBusy[id] = true;
  try { const P = E.ixParse(await get('https://bdm.insee.fr/series/sdmx/data/SERIES_BDM/' + id + '?startPeriod=' + y)); if (P) { S.ix = Object.assign({}, S.ix, { [id]: Object.assign({ t: Date.now(), y }, P) }); try { keep(); } catch (e) {} render(); } } catch (e) { /* hors connexion : la dernière valeur connue reste */ }
  setTimeout(() => { delete ixBusy[id]; }, 60000);
}
/* au lancement : les séries des logements enregistrés */
function bdRefresh() { if (bdOn()) (S.goods || []).filter(g => g.kind === 'home').forEach(g => loadIx(E.zoneSer(g), g.i)); }
/* ---------- la section d'Épargne ---------- */
const bdBar = (v, due) => { const p = v > 0 ? Math.max(0, Math.min(100, (v - due) / v * 100)) : 0; return `<span class="bd-bar"><i style="width:${p.toFixed(1)}%"></i></span>`; };
function bdRow(k, id, name, sub, big, cap, bar) { return `<button class="bd-r" data-a="bdOpen" data-v="${k}:${esc(id)}"><span class="bd-rt"><span class="grow"><b>${esc(name)}</b><span class="sub">${sub}</span></span><span class="bd-rv"><span class="num${big < 0 ? ' down' : ''}">${blE(big)}</span><span class="sub">${cap}</span></span></span>${bar}</button>`; }
function bdGoodRow(x) {
  const old = x.g.kind === 'other' && T() - x.val.base.i > 365, val = `vaut ${blE(x.v)}`;
  return bdRow('g', x.g.id, bdName(x.g), x.due ? `${val}, reste ${blE(x.due)} à payer` : old ? 'estimation de plus d\'un an, à revoir' : x.g.kind === 'other' ? 'votre estimation' : 'entièrement à vous', x.net, x.net < 0 ? 'vaut moins que son prêt' : 'à vous', bdBar(x.v, x.due));
}
function bdLoanRow({ l, x }) {
  const p = x.amt ? x.due / x.amt * 100 : 0;
  return bdRow('l', l.id, bdLName(l), x.done ? 'remboursé' : x.free ? `${blE(x.back)} rendus sur ${blE(x.amt)}` : `jusqu'en ${bdMY(x.end)}`, x.done ? 0 : -x.due, x.done ? 'fini' : 'à rendre', `<span class="bd-bar left"><i style="width:${p.toFixed(1)}%"></i></span>`);
}
function bdSection() {
  if (!bdOn()) return '';
  if (!bdHas()) return `<button class="row" data-a="bwOpen" data-v="" style="min-height:52px"><span class="grow">Ajouter un bien ou une dette<span class="sub">Logement, véhicule, prêts : ce qui est vraiment à vous</span></span><span class="mut">›</span></button>${loEntry()}`;
  const D = bdNow();
  return `<section class="bd-sec"><div class="bd-h"><span class="num">Biens et dettes</span><span class="sub"><b class="${D.net < 0 ? 'down' : ''}">${blE(D.net)}</b> ${D.net < 0 ? 'au total' : 'à vous'}</span></div>
${loHas() ? loEntry() : ''}${D.goods.map(bdGoodRow).join('')}${D.loans.map(bdLoanRow).join('')}
<button class="btn bd-add" data-a="bwOpen" data-v="">Ajouter un bien ou une dette</button>
<div class="bd-lg"><span><i></i>à vous</span><span><i class="due"></i>encore dû</span></div>${loHas() ? '' : loEntry()}</section>`;
}
/* ---------- la page d'un bien ---------- */
const lerp = (A2, d) => { if (!A2.length) return 0; if (d <= A2[0][0]) return A2[0][1]; for (let k = 1; k < A2.length; k++) if (d <= A2[k][0]) { const [a, u] = A2[k - 1], [b, v] = A2[k]; return u + (v - u) * (d - a) / Math.max(1, b - a); } return A2[A2.length - 1][1]; };
/* La valeur, la dette dessous, de l'achat à la fin du prêt : ce qui est à vous grandit entre les deux. Sans prêt : la valeur seule, jusqu'à aujourd'hui. */
function bdChart(x) {
  const g = x.g, t = T(), C = E.goodCurve(S, g, t, g.kind === 'home' ? (S.ix || {})[E.zoneSer(g)] : null); if (C.end - C.i0 < 30 || (!C.due.length && C.val.every(p => p[1] === C.val[0][1]))) return '';
  const W = 390, H = 236, has = C.due.length > 0, V = C.val.concat(C.on.slice(1)), top = Math.max(1, ...V.map(p => p[1]), ...C.due.map(p => p[1])) * 1.1, X = d => (d - C.i0) / (C.end - C.i0), px = d => (X(d) * W).toFixed(1), Y = v => H - v / top * H, py = v => Y(v).toFixed(1);
  const val = d => lerp(V, d), due = d => has ? lerp(C.due, d) : 0, P = (L, f) => L.map(d => px(d) + ' ' + py(f(d))).join('L'), low = d => Math.min(val(d), due(d));
  const all = [...new Set(V.concat(C.due).map(p => p[0]))].sort((a, b) => a - b), past = all.filter(d => d <= t), fut = all.filter(d => d >= t), ft = X(t), more = C.end > t;
  const area = (L, col) => L.length > 1 ? `<path d="M${P(L, val)}L${P(L.slice().reverse(), low)}Z" fill="${col}"/>` : '';
  const hat = (id, a, b) => `<pattern id="${id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="${b}"/><rect width="2" height="6" fill="${a}"/></pattern>`;
  const svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" width="100%" height="${H}" role="img" aria-label="${has ? 'Valeur et reste dû, de l\'achat à la fin du prêt' : 'Valeur depuis l\'achat'}"><defs>${hat('bd1', '#B9C0F3', '#EEF0FD')}${hat('bd2', '#8E9AF0', '#5D6CE6')}</defs>${has ? `<path d="M${P(all, due)}L${W} ${H}L0 ${H}Z" fill="url(#bd1)"/>` : ''}${has ? area(past, '#2236D9') + area(fut, 'url(#bd2)') : area(past, '#E4E8FC')}
<path d="M${P(past, val)}" fill="none" stroke="#101114" stroke-width="2.2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>${more ? `<path d="M${P(fut, val)}" fill="none" stroke="#101114" stroke-width="1.6" stroke-dasharray="2 4" vector-effect="non-scaling-stroke"/><path d="M${px(t)} ${py(val(t))}V${H}" stroke="#fff" stroke-width="2" vector-effect="non-scaling-stroke"/>` : ''}</svg>`;
  /* les deux noms : là où la bande est assez haute */
  const at = f => C.i0 + (C.end - C.i0) * f, h1 = f => (val(at(f)) - low(at(f))) / top * H, h2 = f => due(at(f)) / top * H, F1 = [.86, .74, .6, .45, .3, .16].find(f => h1(f) >= 44), F2 = [Math.min(.6, ft + .04), .3, .08].find(f => h2(f) >= 40 && h2(Math.min(1, f + .22)) >= 34);
  const lab = has ? (F1 != null ? `<span class="num bd-lb" style="right:${((1 - F1) * 100 - 6).toFixed(1)}%;top:${((Y(val(at(F1))) + Y(low(at(F1)))) / 2 - 12).toFixed(0)}px;color:#fff">à vous</span>` : '') + (F2 != null ? `<span class="num bd-lb" style="left:${(F2 * 100).toFixed(1)}%;top:${(H - h2(Math.min(1, F2 + .15)) / 2 - 13).toFixed(0)}px;color:#2236D9">encore dû</span>` : '') : '';
  const dot = (v, c) => `<i class="bd-dot" style="left:${(ft * 100).toFixed(2)}%;top:${py(v)}px;border-color:${c}"></i>`, N = 60, Q = []; for (let k = 0; k <= N; k++) Q.push(Math.round(C.i0 + (C.end - C.i0) * k / N)); if (!Q.includes(t)) { Q.push(t); Q.sort((a, b) => a - b); }
  const plot = scrubWrap('bd', svg, Q.map(d => ({ t: d, v: val(d) / 100 })), { Y: (v, k) => Y(val(Q[k])), fx: k => X(Q[k]), col: '#101114', tip: p => { const v = val(p.t), u = due(p.t); return `<strong>${blE(has ? v - u : v)}</strong>${has ? ' <span style="opacity:.7">à vous</span>' : ''}<br><span style="opacity:.75">${p.t === t ? 'aujourd\'hui' : bdMY(p.t)}${has ? ' · reste dû ' + blE(u) : ''}</span>`; } });
  return `<div class="bd-ch">${plot}${lab}${more ? dot(val(t), '#101114') + (has && due(t) > 0 ? dot(due(t), '#2236D9') : '') : ''}</div><div class="bd-ax"><span>${ft > .16 || !more ? E.parts(C.i0).y : ''}</span>${more ? `<b style="left:${Math.max(11, Math.min(89, ft * 100)).toFixed(1)}%">aujourd'hui</b><span>${ft < .82 ? E.parts(C.end).y : ''}</span>` : '<b class="r">aujourd\'hui</b>'}</div>`;
}
/* d'où vient la valeur : la base, ce qui la suit, et ce qui manque */
function bdWhy(x) {
  const g = x.g, B = x.val.base, k = x.val.k, X = g.kind === 'home' ? (S.ix || {})[E.zoneSer(g)] : null, b = s => `<b>${s}</b>`, base = B.own ? `Votre estimation de ${blE(B.v)}, le ${dm(B.i)} ${E.parts(B.i).y}` : `${blE(B.v)} payés en ${bdMY(B.i)}`;
  if (g.kind === 'other') return `Votre estimation du ${dm(B.i)} ${E.parts(B.i).y}.${T() - B.i > 365 ? ' Elle a plus d\'un an : pensez à la revoir.' : ''}`;
  if (g.kind === 'car') return `${base}, puis ${b(num(g.loss != null ? g.loss : 15, 0) + '\u00a0% de moins')} chaque année.`;
  if (!X) return `${base}. L'indice officiel n'est pas encore reçu : la valeur le suivra dès la prochaine connexion.`;
  const near = E.zoneNear(g), q = X.f + X.v.length - 1, y0 = Math.floor(X.f / 4), nq = (q % 4) + 1;
  return `${base}, ${B.own ? 'suivie' : 'suivis'} par l'indice officiel des ${g.ty === 'house' ? 'maisons' : 'appartements'}, ${b(near && g.zone !== 'prov' ? near : E.zoneName(g.zone))} : <span class="bd-nw">${bdPc((k - 1) * 100)}.${info(`Indice Notaires-Insee des logements anciens, publié chaque trimestre ; le dernier connu : ${nq}${nq === 1 ? 'er' : 'e'} trimestre ${Math.floor(q / 4)}. Il suit une zone entière, pas votre rue : un ordre de grandeur, à corriger par une estimation si vous en avez une.${near && g.zone !== 'prov' ? ' Cette zone n\'a pas d\'indice propre pour ce type de logement : celui de sa région est suivi.' : ''}${E.parts(B.i).y < y0 ? ' Pour cette zone, il commence en ' + y0 + '.' : ''}`)}</span>`;
}
/* from : la page du bien d'où l'on a ouvert son prêt, ou l'inverse ; sinon le retour suit le chemin (Épargne, Patrimoine, Budget) */
const bdBack = () => { const f = (ui.bd || {}).from; return f ? `<button class="link" data-a="bdBack" style="align-self:flex-start">‹ ${esc(f.k === 'g' ? bdName(bdGood(f.id) || { kind: 'other' }) : bdLName(bdLoan(f.id) || {}))}</button>` : backLink(); };
const bdTop = (name, ed, id) => `${bdBack()}<div class="bd-t"><h1>${esc(name)}</h1><button class="link" data-a="${ed}" data-v="${esc(id)}">Modifier</button></div>`;
const bdLine = (l, v, sub, a) => `<${a ? 'button' : 'div'} class="bd-l"${a ? ` data-a="${a[0]}" data-v="${esc(a[1])}"` : ''}><span class="grow"><b>${l}</b>${sub ? `<span class="sub">${sub}</span>` : ''}</span><strong>${v}</strong>${a ? '<span class="mut" aria-hidden="true">›</span>' : ''}</${a ? 'button' : 'div'}>`;
function bdGoodPage(x) {
  const g = x.g, t = T(), pc = x.v > 0 ? Math.round(x.net / x.v * 100) : 0, what = { home: 'du logement', car: 'du véhicule', other: 'du bien' }[g.kind], share = g.part > 0 && g.part < 100 ? ` Votre part : ${num(g.part, g.part % 1 ? 1 : 0)}\u00a0%.` : '', gain = x.v - Math.round(g.v * (share ? g.part / 100 : 1)), fee = Math.round((g.fee || 0) * (share ? g.part / 100 : 1));
  const say = x.net < 0 ? `Vaut ${blE(-x.net)} de moins que ce qu'il reste à payer.` : x.due ? `${pc}\u00a0% ${what}. Le reste est encore dû.` : 'Entièrement à vous.', rules = (g.rules || []).map(id => E.ruleOf(S, id)).filter(r => r && E.ruleActive(r));
  const Ls = x.L.filter(y => !y.x.done), end = x.L.filter(y => y.x.done), tot = Ls.reduce((s, y) => s + (y.x.next ? y.x.next.pay : 0), 0) + rules.reduce((s, r) => s + E.ruleMonth(r, t), 0);
  return `<main class="page bd">${bdTop(bdName(g), 'bwEdit', 'g:' + g.id)}
<div><div class="mut">À vous, aujourd'hui</div><div class="num bd-big${x.net < 0 ? ' down' : ''}">${blE(x.net)}</div><div class="mut">${say}${share}</div></div>${bdChart(x)}
<div class="od-cs"><div><span>${g.kind === 'other' ? 'Estimation' : 'Valeur'}</span><strong class="num">${blE(x.v)}</strong></div><div><span>Reste dû</span><strong class="num">${blE(x.due)}</strong></div>${g.kind === 'other' ? `<div><span>Estimé en</span><strong class="num">${MOIS[E.parts(x.val.base.i).m]} ${E.parts(x.val.base.i).y}</strong></div>` : `<div><span>Depuis l'achat</span><strong class="num ${tone(gain)}">${gain > 0 ? '+' : ''}${blE(gain)}</strong></div>`}</div>
${(q => q ? `<section>${q}</section>` : '')(loGoodLine(g))}
<section><div class="dt-k">D'où vient la valeur</div><div class="bd-p">${bdWhy(x)}${fee ? ` Frais d'achat compris (${blE(fee)}) : ${gain - fee > 0 ? '+' : ''}${blE(gain - fee)}.` : ''}</div><button class="link" data-a="bdEst">${g.kind === 'other' ? 'Revoir l\'estimation' : 'Mettre mon estimation'}</button></section>
<section><div class="dt-k">Chaque mois${tot && Ls.length + rules.length > 1 ? `<span>${money(-tot)}</span>` : ''}</div>${Ls.map(({ l, x: y }) => bdLine(esc(bdLName(l)), y.next ? money(-y.next.pay) : blE(-y.due), y.next ? y.next.cap > 0 ? `dont ${money(y.next.cap)} qui restent à vous` : `différé, jusqu'à la première mensualité` : 'reste à rendre', ['bdOpen', 'l:' + l.id])).join('')}${rules.map(r => bdLine(esc(r.label), money(-E.ruleMonth(r, t)), (r.every || 1) > 1 ? `${money(-E.amtAt(r, t))} ${esc(FREQ[r.every] || 'tous les ' + r.every + ' mois')}, ramenés au mois` : '')).join('')}${end.map(({ l }) => bdLine(esc(bdLName(l)), 'fini', 'remboursé en entier', ['bdOpen', 'l:' + l.id])).join('')}${!Ls.length && !rules.length && !end.length ? '<div class="sub">Rien n\'est rattaché à ce bien.</div>' : ''}
<div class="bd-ls">${x.L.length ? '' : `<button class="link" data-a="bwOpen" data-v="l:${esc(g.id)}">Ajouter son prêt</button>`}${E.goodRules(S, g).length ? `<button class="link" data-a="bdRules">${rules.length ? 'Changer les échéances' : 'Rattacher ses charges'}</button>` : ''}</div></section></main>`;
}
/* ---------- la page d'une dette ---------- */
/* où va une mensualité : remboursé (bleu), intérêts (noir), assurance (gris) */
function bdSplit(m) {
  const B = [['s1', 'remboursés', Math.max(0, m.cap)], ['s2', 'intérêts', m.int], ['s3', 'assurance', m.ins]].filter(b => b[2] > 0), tot = B.reduce((s, b) => s + b[2], 0) || 1;
  return `<div class="bd-sp">${B.map(([k, l, v]) => { const p = v / tot * 100; return `<span class="${k}" style="flex:${Math.max(7, p).toFixed(2)} 1 0">${p >= 19 ? `<b class="num">${money(v)}</b><small>${l}</small>` : ''}</span>`; }).join('')}</div><div class="bd-sn">${B.filter(b => b[2] / tot < .19).map(([k, l, v]) => `<span><i class="${k}"></i>${l} ${money(v)}</span>`).join('')}</div>`;
}
function bdYears(x) {
  const Y = E.loanYears(x), n = Y.length; if (n < 2) return ''; const H = 142, W = 354, gap = n > 14 ? 2 : 4, bw = (W - gap * (n - 1)) / n, mx = Math.max(1, ...Y.map(y => y.cap + y.cost)), now = E.parts(T()).y, j = Y.findIndex(y => y.y === now), mid = k => (k * (bw + gap) + bw / 2) / W;
  const svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" width="100%" height="${H}" role="img" aria-label="Remboursé et coût, année par année">${Y.map((y, k) => { const X0 = k * (bw + gap), a = y.cap / mx * H, b = y.cost / mx * H, p = y.y < now ? 1 : y.y === now ? 1 : 0; return `<rect x="${X0.toFixed(1)}" y="${(H - a).toFixed(1)}" width="${bw.toFixed(1)}" height="${a.toFixed(1)}" fill="#2236D9" fill-opacity="${p ? 1 : .38}"/><rect x="${X0.toFixed(1)}" y="${(H - a - b).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0, b - 1.2).toFixed(1)}" fill="#101114" fill-opacity="${p ? .85 : .22}"/>`; }).join('')}</svg>`;
  return `<section><div class="dt-k">Année par année</div>${scrubWrap('bdy', svg, Y.map(y => ({ t: E.monthDay(y.y, 5, 1), v: y.cap })), { fx: mid, tip: (p, k) => `<strong>${Y[k].y}</strong><br><span style="opacity:.8">${blE(Y[k].cap)} remboursés · ${blE(Y[k].cost)} de coût</span>` })}
<div class="bd-ax yr"><span>${j !== 0 && mid(Math.max(0, j)) > .16 || j < 0 ? Y[0].y : ''}</span>${j >= 0 ? `<b style="left:${Math.max(6, Math.min(94, mid(j) * 100)).toFixed(1)}%">${now}</b>` : ''}<span>${j < n - 1 && mid(Math.max(0, j)) < .84 ? Y[n - 1].y : ''}</span></div><div class="bd-lg"><span><i></i>remboursé</span><span><i class="cost"></i>coût : intérêts et assurance</span></div></section>`;
}
function bdRuleLine(l, x) {
  const r = E.ruleOf(S, l.rule), g = loOn() && bdGood(l.good); if (g && g.loc && g.loc.acc === 'sep' && !r) return '<div class="bd-p">Payé par le compte de vos locations : votre reste à vivre n\'y touche pas.</div>'; if (x.done) return r && E.ruleActive(r) ? `<div class="bd-n"><span class="grow">Cette dette est finie, mais « ${esc(r.label)} » est encore dans Chaque mois.</span><button class="btn" data-a="bdStop">L'arrêter</button></div>` : '';
  if (r) return bdLine(esc(r.label), money(E.amtAt(r, T())), x.next && Math.abs(-E.amtAt(r, T()) - x.next.pay) > 100 ? 'son échéance dans Chaque mois ; calculée à ' + money(x.next.pay) : 'son échéance dans Chaque mois', ['bdLink', l.id]);
  return `<button class="bd-l" data-a="bdLink" data-v="${esc(l.id)}"><span class="grow"><b>Pas reliée à Chaque mois</b><span class="sub">${x.free ? 'une échéance régulière la ferait baisser seule' : 'sa mensualité n\'est peut-être pas dans votre reste à vivre'}</span></span><span class="mut" aria-hidden="true">›</span></button>`;
}
/* un prêt entre proches de plus de 5 000 € dans l'année se déclare (formulaire 2062), même sans intérêts */
const bdDecl = l => l.kind === 'proche' && E.loanAmt(l) > 500000 ? '<div class="bd-p">Plus de 5 000 € prêtés par un proche : le prêt se déclare aux impôts, avec les revenus de l\'année (formulaire 2062).</div>' : '';
function bdLoanPage(l) {
  const t = T(), x = E.loanAt(S, l, t), g = bdGood(l.good), topH = bdTop(bdLName(l), 'bwEdit', 'l:' + l.id), share = l.part > 0 && l.part < 100 ? ` Votre part : ${num(l.part, l.part % 1 ? 1 : 0)}\u00a0%.` : '';
  const hero = (lab, v, say) => `<div><div class="mut">${lab}</div><div class="num bd-big">${v}</div><div class="mut">${say}${share}</div></div>`;
  if (x.bad) return `<main class="page bd">${topH}${hero('Emprunté', blE(x.amt), 'La mensualité choisie ne couvre pas les intérêts : le prêt ne finirait jamais. Corrigez-la avec Modifier.')}${bdEvList(l)}</main>`;
  if (x.free) return `<main class="page bd">${topH}${hero(x.done ? 'C\'est fini' : 'Reste à rendre', blE(x.due), x.done ? `${blE(x.amt)} rendus en entier.` : `${blE(x.back)} rendus sur ${blE(x.amt)}.`)}<span class="bd-bar left big"><i style="width:${(x.amt ? x.due / x.amt * 100 : 0).toFixed(1)}%"></i></span>
${x.done ? '' : '<button class="btn pri end" data-a="bdPay">J\'ai remboursé une somme</button>'}<section><div class="dt-k">Remboursé</div>${x.B.length ? x.B.slice().reverse().slice(0, 24).map(b => `<div class="bd-l"><span class="grow"><b>${dm(b.i)} ${E.parts(b.i).y}</b>${b.auto ? '<span class="sub">échéance de Chaque mois</span>' : b.s ? '<span class="sub">rendu avant l\'ajout</span>' : ''}</span><strong>${money(b.a)}</strong>${b.id ? `<button class="link bd-x" data-a="bdBackDel" data-v="${esc(b.id)}" aria-label="Retirer">×</button>` : ''}</div>`).join('') : '<div class="sub">Rien pour l\'instant.</div>'}</section><section>${bdRuleLine(l, x)}</section>${bdDecl(l)}</main>`;
  const m = x.last && !x.last.df && !x.done ? x.last : x.next, rest = x.F.int + x.F.ins, rates = [...new Set(l.lines.map(y => num(y.r).replace(/,?0+$/, '')))].map(r => r + '\u00a0%').join(' et '), df = x.next && x.next.df;
  return `<main class="page bd">${topH}${x.done ? hero('C\'est fini', blE(0), `${blE(x.amt)} remboursés en entier, pour ${blE(x.P.int + x.P.ins)} de coût.`) : hero('Reste à rembourser', blE(x.due), `Fini en ${bdMY(x.end)}. ${df || !x.paid ? `Première ${df ? 'vraie ' : ''}mensualité le ${(r => dm(r.i) + ' ' + E.parts(r.i).y)(x.rows.find(r => !r.df && !r.x))}` : `${x.paid} mensualité${x.paid > 1 ? 's' : ''} payée${x.paid > 1 ? 's' : ''} sur ${x.n}`}, à ${rates}.`)}
${df ? `<div class="bd-p">Différé : ${x.next.pay ? `${money(x.next.pay)} par mois` : 'rien à payer'} d'ici là.${x.grow ? ` Les intérêts s'ajoutent au prêt, ${blE(x.grow)} en tout.` : ''}</div>` : ''}
${m && !m.df ? `<section><div class="dt-k">${m.i <= t ? 'Votre mensualité du' : 'La prochaine, le'} ${dm(m.i)}<span>${money(m.pay)}</span></div>${bdSplit(m)}</section>` : ''}${bdYears(x)}
${x.done ? '' : `<div class="bd-p">Il reste <b>${blE(rest)}</b> de coût d'ici la fin, si rien ne change. Déjà payé : ${blE(x.P.int + x.P.ins)}.</div>`}
<section>${bdRuleLine(l, x)}${g ? bdLine('Paie', esc(bdName(g)), '', ['bdOpen', 'g:' + g.id]) : ''}${x.done ? '' : `<button class="bd-l" data-a="bdEv"><span class="grow"><b>J'ai remboursé en avance</b><span class="sub">une somme en plus, ou une mensualité qui change</span></span><span class="mut" aria-hidden="true">›</span></button>`}</section>${bdEvList(l)}${bdDecl(l)}</main>`;
}
const BD_HOW = { time: 'le prêt finit plus tôt', pay: 'la mensualité baisse', set: 'nouvelle mensualité' };
const bdEvList = l => (l.ev || []).length ? `<section><div class="dt-k">Changements</div>${l.ev.map((e, k) => `<div class="bd-l"><span class="grow"><b>${dm(e.i)} ${E.parts(e.i).y}</b><span class="sub">${BD_HOW[e.how]}${e.how === 'set' ? ' : ' + money(e.m) + ' hors assurance' : ''}</span></span><strong>${e.a ? money(e.a) : ''}</strong><button class="link bd-x" data-a="bdEvDel" data-v="${k}" aria-label="Retirer">×</button></div>`).join('')}</section>` : '';
function bdPage() {
  const B = ui.bd; if (!B) return ''; if (B.k === 'g') { const x = bdNow().goods.find(y => y.g.id === B.id); if (x) return bdGoodPage(x); } else { const l = bdLoan(B.id); if (l) return bdLoanPage(l); }
  ui.bd = null; return '';
}
/* ---------- feuilles ---------- */
const bdErr = f => f.error ? `<div class="warn">${esc(f.error)}</div>` : '';
function bdEstSheet() {
  const f = ui.form, g = bdGood(ui.bd && ui.bd.id); if (!g) { ui.sheet = null; return ''; }
  return head(g.kind === 'other' ? 'Votre estimation' : 'Mettre mon estimation') + `<div class="mut">${g.kind === 'home' ? 'Celle d\'une agence, d\'un notaire ou d\'un bien vendu à côté. L\'indice officiel la suivra à partir de cette date.' : g.kind === 'car' ? 'La cote du jour, ou un prix vu en annonce. La perte par an repart de là.' : 'Ce que vous en tireriez aujourd\'hui.'}${g.part > 0 && g.part < 100 ? ' Pour le bien entier, pas pour votre part.' : ''}</div>${amountBox('bd-v', f.v, 'data-in="form" data-v="v" data-auto aria-label="Estimation"', 'slim')}${field('À la date du', 'bd-d', 'date', 'date', `max="${E.iso(T())}"`)}${bdErr(f)}
${(g.est || []).length ? `<div>${g.est.slice().sort((a, b) => b.i - a.i).map(e => `<div class="bd-l"><span class="grow"><b>${dm(e.i)} ${E.parts(e.i).y}</b></span><strong>${blE(e.v)}</strong><button class="link bd-x" data-a="bdEstDel" data-v="${e.i}" aria-label="Retirer">×</button></div>`).join('')}</div>` : ''}<button class="btn pri end" data-a="bdEstSave">Enregistrer</button>`;
}
/* l'effet d'un changement, avant d'enregistrer : nouvelle fin, nouvelle mensualité, coût évité */
function bdEvTry(f, l) { const a = f.a === '' ? 0 : parse(f.a), m = parse(f.m || ''), i = f.date ? E.toDay(f.date) : NaN; if (!isFinite(i) || !(a >= 0) || (f.how === 'set' ? !(m > 0) : !(a > 0))) return null; return Object.assign({}, l, { ev: (l.ev || []).concat({ i, a, how: f.how, m: f.how === 'set' ? m : undefined, k: Number(f.k) || 0 }) }); }
function bdEvEff() {
  const f = ui.form, l = bdLoan(ui.bd && ui.bd.id); if (!l) return ''; const n = bdEvTry(f, l); if (!n) return ''; const t = T(), A2 = E.loanAt(S, l, t), B = E.loanAt(S, n, t); if (B.bad) return '<div class="down">Cette mensualité ne couvre pas les intérêts.</div>';
  const cost = x => x.P.int + x.F.int + x.P.ins + x.F.ins, d = cost(A2) - cost(B), i = E.toDay(f.date), fee = E.loanFee(S, l, parse(f.a || '0') || 0, i, Number(f.k) || 0), nx = x => { const r = x.rows.find(y => y.i > i && !y.x); return r ? x.sh(r.pay) : 0; }, line = (l2, a, b) => `<div class="bd-l"><span class="grow">${l2}</span><strong>${a === b ? b : `<s>${a}</s> ${b}`}</strong></div>`;
  return line('Dernière mensualité', bdMY(A2.end), bdMY(B.end)) + line('Mensualité', money(nx(A2)), nx(B) ? money(nx(B)) : 'plus rien') + `<div class="bd-l"><span class="grow">${d >= 0 ? 'Coût évité' : 'Coût en plus'}${fee ? `<span class="sub">avant l'indemnité de la banque : ${blE(fee)} au plus</span>` : ''}</span><strong class="${tone(d)}">${blE(Math.abs(d))}</strong></div>`;
}
function bdEvSheet() {
  const f = ui.form, l = bdLoan(ui.bd && ui.bd.id); if (!l || !l.lines) { ui.sheet = null; return ''; }
  return head(f.how === 'set' ? 'La mensualité change' : 'Remboursé en avance') + `<div class="segs">${[['time', 'Finir plus tôt'], ['pay', 'Payer moins'], ['set', 'Autre mensualité']].map(([k, n]) => `<button class="seg${f.how === k ? ' on' : ''}" data-a="formSet" data-k="how" data-v="${k}" aria-pressed="${f.how === k}">${n}</button>`).join('')}</div>
<div><div class="mut">Somme remboursée en plus${f.how === 'set' ? ', s\'il y en a une' : ''}${l.part > 0 && l.part < 100 ? ', pour le prêt entier' : ''}</div>${amountBox('bd-a', f.a, 'data-in="form" data-v="a" data-auto aria-label="Somme remboursée"', 'slim')}</div>${f.how === 'set' ? `<div><div class="mut">Nouvelle mensualité, hors assurance</div>${amountBox('bd-m', f.m, 'data-in="form" data-v="m" aria-label="Nouvelle mensualité"', 'slim')}</div>` : ''}
${l.lines.length > 1 ? `<div class="segs">${l.lines.map((y, k) => `<button class="seg${(Number(f.k) || 0) === k ? ' on' : ''}" data-a="formSet" data-k="k" data-v="${k}">${blE(y.a)} à ${num(y.r).replace(/,?0+$/, '')} %</button>`).join('')}</div>` : ''}${field('Le', 'bd-d', 'date', 'date')}<div id="bd-eff">${bdEvEff()}</div>${bdErr(f)}<button class="btn pri end" data-a="bdEvSave">Enregistrer</button>`;
}
function bdPaySheet() { const f = ui.form; return head('Une somme rendue') + amountBox('bd-a', f.a, 'data-in="form" data-v="a" data-auto aria-label="Somme rendue"', 'slim') + field('Le', 'bd-d', 'date', 'date', `max="${E.iso(T())}"`) + '<div class="mut">Le reste dû baisse d\'autant. Votre reste à vivre ne change pas\u00a0: la somme sort de vos soldes à la prochaine mise à jour.</div>' + bdErr(f) + '<button class="btn pri end" data-a="bdPaySave">Enregistrer</button>'; }
function bdRulesSheet() {
  const g = bdGood(ui.bd && ui.bd.id); if (!g) { ui.sheet = null; return ''; }
  return head('Ses charges') + `<div class="mut">Les échéances de Chaque mois qui vont avec ce bien. Elles restent comptées une seule fois.</div><div>${E.goodRules(S, g).map(r => `<label class="row"><span class="grow">${esc(r.label)}<span class="sub">${money(-E.ruleMonth(E.ruleOf(S, r.id), T()))} par mois</span></span><input class="sw" type="checkbox" role="switch" data-ch="bdRule" data-v="${esc(r.id)}" ${r.on ? 'checked' : ''}></label>`).join('')}</div>`;
}
function bdLinkSheet() {
  const l = bdLoan(ui.bd && ui.bd.id); if (!l) { ui.sheet = null; return ''; } const x = E.loanAt(S, l, T()), pay = x.next ? x.next.pay : 0, R = E.ruleFor(S, pay, x.next ? E.parts(x.next.i).d : 1, T(), l.id);
  return head('Son échéance') + `<div class="mut">${pay ? `Calculée à ${money(pay)}, le ${E.parts(x.next.i).d} du mois.` : 'Une échéance régulière qui rembourse cette dette.'}</div><div>${R.map(r => `<button class="bd-l${l.rule === r.id ? ' on' : ''}" data-a="bdLinkTo" data-v="${esc(r.id)}"><span class="grow"><b>${esc(r.label)}</b><span class="sub">${r.exact && pay ? 'même montant, au centime' : 'le ' + r.day + ' du mois'}</span></span><strong>${money(-r.a)}</strong></button>`).join('') || '<div class="sub">Aucune échéance sortante libre dans Chaque mois.</div>'}</div><div class="bd-ls">${pay ? `<button class="link" data-a="bdLinkTo" data-v="+">L'ajouter à Chaque mois</button>` : ''}${l.rule ? '<button class="link" data-a="bdLinkTo" data-v="">Ne plus relier</button>' : ''}</div>`;
}
/* une échéance de Chaque mois pour cette dette : celle qui existe, ou une nouvelle ('+') ; elle n'est plus un abonnement */
function bdSetRule(n, l, id, x) {
  if (id === '+' && x.next) { let k = Date.now(); while (n.monthly.some(y => y.id === 'm' + k)) k++; const r = { id: 'm' + k, day: E.parts(x.next.i).d, amount: -x.next.pay, label: bdLName(l), on: true, from: T(), dest: '', destFrom: T(), every: 1, mk: 0 }; n.monthly.push(r); id = r.id; }
  l.rule = id === '+' ? '' : id; const r = n.monthly.find(y => y.id === l.rule); if (r) r.abo = false; (n.goods || []).forEach(g => { if (g.rules) g.rules = g.rules.filter(y => y !== l.rule); });
}
const bdForm = (sheet, o) => { ui.form = Object.assign(nf(), { date: E.iso(T()) }, o); ui.sheet = sheet; };
/* actions de cet écran (data-a) */
Object.assign(A, {
  bdOpen: v => { const [k, id] = [v[0], v.slice(2)], cur = ui.bd; ui.bd = { k, id, from: cur ? (k === 'g' && cur.from && cur.from.k === 'g' && cur.from.id === id ? cur.from.from : { k: cur.k, id: cur.id, from: cur.from }) : null }; ui.tab = 'savings'; ui.view = null; ui.sheet = null; window.scrollTo(0, 0); },
  bdBack: () => { const f = ui.bd && ui.bd.from; if (f && (f.k === 'g' ? bdGood(f.id) : bdLoan(f.id))) { ui.bd = f; window.scrollTo(0, 0); } else navBack(); },
  bdEst: () => { const x = bdNow().goods.find(y => y.g.id === ui.bd.id); bdForm('bdest', { v: x ? bwTxt(x.val.v) : '' }); },
  bdEstSave: () => { const f = ui.form, v = parse(f.v), i = f.date ? E.toDay(f.date) : NaN; if (!(v >= 0)) { f.error = 'Indiquez un montant.'; return; } if (!(i <= T())) { f.error = 'Date passée ou du jour.'; return; } const n = E.copy(S), g = n.goods.find(x => x.id === ui.bd.id); if (i < g.i) { f.error = 'Date antérieure à l\'achat.'; return; } g.est = (g.est || []).filter(e => e.i !== i).concat({ i, v }).sort((a, b) => a.i - b.i); commit(n, 'Estimation enregistrée'); return true; },
  bdEstDel: v => { const n = E.copy(S), g = n.goods.find(x => x.id === ui.bd.id); g.est = g.est.filter(e => e.i !== Number(v)); commit(n, g.est.length || g.kind === 'other' ? 'Estimation retirée' : g.kind === 'home' ? 'Retour à l\'indice officiel' : 'Retour au prix d\'achat'); return true; },
  bdEv: () => bdForm('bdev', { a: '', m: '', how: 'time', k: '0' }),
  bdEvSave: () => { const f = ui.form, l = bdLoan(ui.bd.id), t = T(), N = bdEvTry(f, l); if (!N) { f.error = f.how === 'set' && !(parse(f.m || '') > 0) ? 'Indiquez la nouvelle mensualité.' : f.date ? 'Indiquez la somme remboursée.' : 'Indiquez une date.'; return; } const before = E.loanAt(S, l, t), x = E.loanAt(S, N, t); if (x.bad) { f.error = 'Cette mensualité ne couvre pas les intérêts.'; return; }
    const n = E.copy(S), k = n.loans.findIndex(y => y.id === l.id); N.ev.sort((a, b) => a.i - b.i); n.loans[k] = E.copy(N); const r = n.monthly.find(y => y.id === l.rule), nx = x.rows.find(y => y.i > Math.max(t, E.toDay(f.date)) && !y.x), a = nx ? x.sh(nx.pay) : 0; let msg = 'Prêt recalculé';
    /* la mensualité change : l'échéance liée la suit, à partir de la suivante, si elle suivait déjà le calcul */
    if (r && a && before.next && -E.amtAt(r, t) === before.next.pay && a !== before.next.pay) { E.amtSet(r, nx.i, -a); msg = 'Prêt recalculé, ' + money(a) + ' dans Chaque mois'; } commit(n, msg); return true; },
  bdEvDel: v => { const n = E.copy(S), l = n.loans.find(x => x.id === ui.bd.id); l.ev.splice(Number(v), 1); commit(n, 'Changement retiré'); return true; },
  bdPay: () => bdForm('bdpay', { a: '' }),
  bdPaySave: () => { const f = ui.form, a = parse(f.a), i = f.date ? E.toDay(f.date) : NaN; if (!(a > 0)) { f.error = 'Indiquez un montant.'; return; } if (!(i <= T())) { f.error = 'Date passée ou du jour.'; return; } const n = E.copy(S), l = n.loans.find(x => x.id === ui.bd.id); l.back = (l.back || []).concat({ id: 'b' + Date.now(), i, a }).sort((x, y) => x.i - y.i); commit(n, 'Remboursement enregistré'); return true; },
  bdBackDel: v => { const n = E.copy(S), l = n.loans.find(x => x.id === ui.bd.id); l.back = l.back.filter(b => b.id !== v); commit(n, 'Remboursement retiré'); return true; },
  bdRules: () => { ui.sheet = 'bdrules'; },
  bdLink: () => { ui.sheet = 'bdlink'; },
  bdLinkTo: v => { const n = E.copy(S), l = n.loans.find(x => x.id === ui.bd.id); bdSetRule(n, l, v, E.loanAt(S, l, T())); commit(n, v === '+' ? 'Ajoutée à Chaque mois' : v ? 'Échéance reliée' : 'Échéance détachée'); return true; },
  bdStop: () => { const n = E.copy(S), l = n.loans.find(x => x.id === ui.bd.id), r = n.monthly.find(y => y.id === l.rule); if (r) E.ruleStop(r, T()); commit(n, 'Échéance arrêtée'); return true; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  bdRule: el => { const n = E.copy(S), g = n.goods.find(x => x.id === ui.bd.id), id = el.dataset.v; g.rules = (g.rules || []).filter(r => r !== id).concat(el.checked ? [id] : []); const r = n.monthly.find(y => y.id === id); if (r && el.checked) r.abo = false; prev = S; S = n; save(); return render(); }
});
