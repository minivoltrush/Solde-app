/* Locations · l'ensemble (vue ui.view = 'loc', onglet Épargne) : ce que les logements loués laissent chaque mois, où vont leurs loyers, une ligne chacun (par
   mois, rendement, à vous), puis le chemin vers les prêts, l'impôt et les réglages. ui.loc : '' l'ensemble, 'g:<id>' un logement (logement.js), 'prets' (prets.js),
   'impot' (impot.js), 'set' (reglages.js). Ici aussi, ce que les autres pages en montrent : la ligne d'Épargne, celle de la page d'un bien, le dessin de Budget.
   Dépend de : E.locAt, rentals (calc/locations.js), bdName, bdMY, bdBar, bdGood (epargne/biens.js), blE (solde/bilan.js), lwOpen (guide-locations.js), backLink.
   Dessin : comme Biens et dettes. Bleu plein : le capital remboursé, qui devient à vous ; noir : ce que coûte un prêt ; gris : charges, puis impôt ; vert : ce
   qui reste ; hachures : encore dû. Rouge seulement pour un montant négatif.
   Règles : l'app calcule, rien n'est saisi deux fois (prix, parts et prêts viennent de Biens et dettes) ; tout est à la part de l'utilisateur, en euros
   entiers qui s'additionnent ; un loyer sur un compte à part ne touche pas au reste à vivre. Option « loc », coupée d'office. */
const loOn = () => featVal('loc') && featOn('biens'), loHas = () => loOn() && E.rentals(S).length > 0;
const loNow = () => E.locAt(S, T(), S.ix || {});
/* euros entiers, avec ou sans signe */
const loE = v => blE(v * 100), loS = v => (v > 0 ? '+' : '') + loE(v), loPc = (v, d) => (v < 0 ? '−' : '') + num(Math.abs(v) * 100, d == null ? 1 : d) + '\u00a0%';
const loList = L => L.length > 1 ? L.slice(0, -1).join(', ') + ' et ' + L[L.length - 1] : L[0] || '';
const LO_C = [['cap', 'Capital remboursé', 'xc'], ['cost', 'Intérêts et assurance', 'xi'], ['ch', 'Charges', 'xh'], ['tax', 'Impôt', 'xt'], ['left', 'Il vous reste', 'xl']];
/* où va un loyer : m en euros entiers. Des sorties plus grandes que lui remplissent la barre, et un trait dit où il s'arrête. */
function loBar(m, cl) {
  const inn = m.rent + Math.max(0, -m.tax), P = LO_C.map(([k, l, c]) => [c, Math.max(0, m[k])]).filter(p => p[1] > 0), out = P.reduce((s, p) => s + p[1], 0);
  return `<div class="lo-bar${cl ? ' ' + cl : ''}" aria-hidden="true">${P.map(p => `<i class="${p[0]}" style="flex:${p[1]}"></i>`).join('')}${m.left < 0 && out > inn ? `<u style="left:${(inn / out * 100).toFixed(1)}%"></u>` : ''}</div>`;
}
const loSplit = m => loBar(m) + `<div class="lo-lg">${LO_C.filter(([k]) => m[k] || k === 'left').map(([k, l, c]) => { const neg = m[k] < 0; return `<div${k === 'left' ? ' class="b"' : ''}><i class="${neg ? 'no' : c}"></i><span>${neg ? k === 'left' ? 'Vous ajoutez' : 'Impôt en moins' : l}</span><b${neg && k === 'left' ? ' class="down"' : ''}>${neg && k === 'tax' ? '+' : ''}${loE(Math.abs(m[k]))}</b></div>`; }).join('')}</div>${m.left < 0 ? '<p class="fi-no">Le trait marque la fin du loyer.</p>' : ''}`;
/* ce qui n'a pas été saisi et existe presque toujours */
function loMiss(g, grp) { const k = g.loc.k || {}, L = []; if (k.tf == null) L.push('la taxe foncière'); if (k.cop == null && g.ty !== 'house') L.push('les charges de copropriété'); if (k.as == null) L.push('l\'assurance'); if (E.tyAt(g.loc, T()) === 'meu' && k.cfe == null) L.push('la CFE'); return L; }
/* la tranche d'imposition, un choix commun à l'app (S.settings.tmi) ; bornes du barème 2026, par part */
const LO_TMI = { 0: 'jusqu\'à 11 600 €', 11: 'de 11 600 à 29 579 €', 30: 'de 29 579 à 84 577 €', 41: 'de 84 577 à 181 917 €', 45: 'au-delà de 181 917 €' };
const loTmi = (cur, a) => `<div class="segs lo-tm" role="group" aria-label="Tranche d'imposition">${[0, 11, 30, 41, 45].map(k => `<button class="seg${cur === k ? ' on' : ''}" data-a="${a}" data-v="${k}" aria-pressed="${cur === k}">${k} %</button>`).join('')}</div><p class="mut lo-tx">${cur != null ? `Revenu imposable ${LO_TMI[cur]} par part (barème 2026).` : 'Une part par adulte, une demi-part pour chacun des deux premiers enfants.'}</p>`;
const loRegs = v => [['auto', 'Je ne sais pas', 'l\'app prend le moins cher des deux'], ['micro', 'Au forfait', `${v ? '30' : '50'}\u00a0% des loyers ne sont pas imposés`], ['reel', 'Au réel', v ? 'charges et intérêts déduits, un par un' : 'charges, intérêts et usure du logement déduits']];
/* l'échéance du loyer suit un nouveau calcul, à partir du jour i, si elle suivait l'ancien (was) */
function loFollow(n, g, was, i) { const r = n.monthly.find(x => x.id === g.loc.rule), a = E.rentIn(g, Math.max(i, T())); if (r && E.ruleActive(r) && E.amtAt(r, T()) === was && a !== was) { E.amtSet(r, i, a); return a; } return 0; }
const loTop = (h, a, v, l) => `${backLink()}<div class="bd-t"><h1>${h}</h1>${a ? `<button class="link" data-a="${a}" data-v="${esc(v || '')}">${l}</button>` : ''}</div>`;
const loGo = (v, l, sub) => `<button class="bd-l" data-a="locOpen" data-v="${esc(v)}"><span class="grow"><b>${l}</b><span class="sub">${sub}</span></span><span class="mut" aria-hidden="true">›</span></button>`;
const loHow = ty => ty === 'meu' ? 'meublé' : 'vide', loTy = a => loHow(E.tyAt(a.g.loc, T())), loCo = a => a.co ? esc(a.co.name) : '';
/* une ligne par logement, selon ce qu'on regarde */
function loRow(a, seg, best) {
  const m = a.m.e, end = a.end ? `prêt fini en ${E.parts(a.end).y}` : a.x.due ? 'une dette en cours' : 'sans prêt', sub = `Loué ${loTy(a)}${a.co ? ', ' + loCo(a) : ''} · ${end}`;
  const X = seg === 're' ? [`<span class="num${a.apres < 0 ? ' down' : ''}">${loPc(a.apres)}</span>`, 'par an, après impôt', `Brut ${loPc(a.brut)} · net ${loPc(a.nette)}`, `<span class="lo-b1"><i style="width:${Math.max(1, a.apres / best * 100).toFixed(1)}%"></i></span>`]
    : seg === 'own' ? [`<span class="num${a.x.net < 0 ? ' down' : ''}">${blE(a.x.net)}</span>`, a.x.due ? 'à vous' : 'entièrement à vous', a.x.due ? `Vaut ${blE(a.x.v)}, reste ${blE(a.x.due)} à payer` : `Vaut ${blE(a.x.v)}`, bdBar(a.x.v, a.x.due)]
      : [`<span class="num ${tone(m.left)}">${loS(m.left)}</span>`, `sur ${loE(m.rent)} de loyer`, sub, loBar(m, 'sm')];
  return `<button class="bd-r" data-a="locOpen" data-v="g:${esc(a.g.id)}"><span class="bd-rt"><span class="grow"><b>${esc(bdName(a.g))}</b><span class="sub">${X[2]}</span></span><span class="bd-rv">${X[0]}<span class="sub">${X[1]}</span></span></span>${X[3]}</button>`;
}
function loHome(N) {
  const n = N.A.length, m = N.tot, y = E.parts(T()).y, W = n > 1 ? `vos ${n} logements` : 'votre logement', best = n ? Math.max(.0001, ...N.A.map(a => a.apres)) : 1, seg = ui.loSeg || 'mo', old = N.old.length ? `<section><div class="dt-k">Plus loués</div>${N.old.map(g => loGo('g:' + g.id, esc(bdName(g)), `jusqu'au ${dm(g.loc.to)} ${E.parts(g.loc.to).y}`)).join('')}</section>` : '';
  if (!n) return `<main class="page bd">${loTop('Vos locations')}${N.has ? '<p>Aucun logement loué en ce moment.</p>' : lwHiText()}<button class="btn pri end" data-a="lwOpen" data-v="">${N.has ? 'Ajouter un logement' : 'Commencer'}</button>${old}</main>`;
  const M = N.A.filter(a => loMiss(a.g, a.grp).length), LL = N.A.flatMap(a => a.x.L).filter(q => !q.x.done && q.x.due), ends = N.A.map(a => a.end).filter(Boolean), Tx = E.locTax(S, y, T(), S.ix || {}), sum = f => N.A.reduce((s, a) => s + f(a), 0);
  const tots = { own: [['Valeur', blE(N.val)], ['Encore dû', blE(N.due)], ['À vous', blE(N.net)]], re: [['Brut', loPc(sum(a => a.z.r) / Math.max(1, sum(a => a.x.g.v * (a.g.part || 100) / 100)))], ['Net', loPc(sum(a => a.z.rec - a.z.cT) / Math.max(1, N.full))], ['Après impôt', loPc(sum(a => a.z.rec - a.z.cT - a.z.tax) / Math.max(1, N.full))]] }[seg];
  return `<main class="page bd">${loTop('Vos locations', 'lwOpen', '', 'Ajouter')}
<div class="lo-h"><div class="num bd-big ${tone(m.left)}">${loS(m.left)}</div><p>par mois, une fois payés ${m.pay ? LL.length > 1 ? 'les prêts, ' : 'le prêt, ' : ''}les charges et l'impôt${N.inCo ? `, dont ${loE(N.inCo)} dans ${N.A.filter(a => a.grp === 'C').map(a => a.co).filter((c, k, L) => L.indexOf(c) === k).length > 1 ? 'vos sociétés' : 'la société'}` : ''}</p></div>
${M.length ? `<button class="bd-n lo-ms" data-a="${M.length > 1 ? 'locOpen' : 'lwEdit'}" data-v="${M.length > 1 ? 'g:' + esc(M[0].g.id) : 'lcost:' + esc(M[0].g.id)}"><span class="grow"><b>Des charges à compléter</b><span class="sub">${M.map(a => esc(bdName(a.g))).join(', ')} : ${loList([...new Set(M.flatMap(a => loMiss(a.g, a.grp)))])}</span></span><span class="mut" aria-hidden="true">›</span></button>` : ''}
<section><div class="dt-k">Où ${m.rent > 0 ? `vont les ${loE(m.rent)} de loyers` : 'va l\'argent'}</div>${loSplit(m)}${m.cap > 0 ? `<p><b>${loE(m.cap)} remboursent ${LL.length > 1 ? 'vos prêts' : 'votre prêt'}</b> : cette part du loyer devient à vous.</p>` : ''}</section>
<section><div class="dt-k">${W[0].toUpperCase() + W.slice(1)}</div><div class="segs">${[['mo', 'Par mois'], ['re', 'Rendement'], ['own', 'À vous']].map(([k, l]) => `<button class="seg${seg === k ? ' on' : ''}" data-a="locSeg" data-v="${k}" aria-pressed="${seg === k}">${l}</button>`).join('')}</div>${N.A.slice().sort((a, b) => seg === 're' ? b.apres - a.apres : seg === 'own' ? b.x.net - a.x.net : b.m.e.left - a.m.e.left).map(a => loRow(a, seg, best)).join('')}
${tots && n > 1 ? `<div class="od-cs lo-cs">${tots.map(([l, v]) => `<div><span>${l}</span><strong class="num">${v}</strong></div>`).join('')}</div>` : ''}${seg === 'own' ? '<div class="bd-lg"><span><i></i>à vous</span><span><i class="due"></i>encore dû</span></div>' : ''}</section>
<section>${LL.length ? loGo('prets', LL.length > 1 ? 'Vos prêts' : 'Le prêt', `${loE(m.pay)} par mois${ends.length ? `, ${LL.length > 1 ? 'le dernier fini' : 'fini'} en ${E.parts(Math.max(...ends)).y}` : ''}`) : ''}${loGo('impot', 'L\'impôt sur les loyers', Tx.tax < 0 ? `${blE(-Tx.tax)} d'impôt en moins pour ${y}` : `${blE(Tx.tax)} pour ${y}, et les cases à remplir`)}${loGo('set', 'Réglages', 'tranche, déclaration, sociétés, déficits')}</section>
${N.pro ? `<p class="fi-no">Plus de 23 000 € de loyers meublés par an : si c'est aussi plus que vos autres revenus du travail, vous êtes loueur professionnel, avec d'autres règles d'impôt. L'app calcule comme si vous ne l'étiez pas.</p>` : ''}${old}</main>`;
}
const lwHiText = () => '<p>Pour chaque logement loué : ce qu\'il vous laisse par mois une fois tout payé, ce qu\'il rapporte vraiment, ses prêts, et l\'impôt à déclarer.</p>';
/* la vue entière */
function locView() {
  const N = loNow(), v = ui.loc || ''; if (v.startsWith('g:')) { const p = loOne(N, v.slice(2)); if (p) return p; ui.loc = ''; } if (N.A && N.A.length) { if (v === 'prets') return loLoans(N); if (v === 'impot') return loTax(N); } if (v === 'impot' && N.has) return loTax(N); if (v === 'set' && N.has) return loSet(N);
  ui.loc = ''; return loHome(N);
}
/* ---------- ce que les autres pages en montrent ---------- */
/* Épargne, au-dessus des biens : les locations, ou de quoi commencer */
function loEntry() {
  if (!loOn()) return ''; if (!E.rentals(S).length) return `<button class="row" data-a="lwOpen" data-v="" style="min-height:52px"><span class="grow">Vous louez un logement ?<span class="sub">Ce qu'il vous laisse, ses prêts et son impôt</span></span><span class="mut" aria-hidden="true">›</span></button>`;
  const N = loNow(), n = N.A.length; return `<button class="row lo-en" data-a="locOpen" data-v=""><span class="grow">Vos locations<span class="sub">${n ? `${n} logement${n > 1 ? 's' : ''}, ${loE(N.tot.rent)} de loyers` : 'aucune en ce moment'}</span></span>${n ? `<span class="lo-er"><strong class="${tone(N.tot.left)}">${loS(N.tot.left)}</strong><span class="sub">par mois</span></span>` : ''}<span class="mut" aria-hidden="true">›</span></button>`;
}
/* la page d'un bien : loué, ou pas encore */
function loGoodLine(g) {
  if (!loOn() || g.kind !== 'home') return ''; if (!g.loc) return `<button class="bd-l" data-a="lwOpen" data-v="${esc(g.id)}"><span class="grow"><b>Il est loué ?</b><span class="sub">ce qu'il vous laisse, une fois tout payé</span></span><span class="mut" aria-hidden="true">›</span></button>`;
  const a = loNow().A.find(x => x.g.id === g.id); return bdLine('Sa location', a ? `<span class="${tone(a.m.e.left)}">${loS(a.m.e.left)}</span>` : 'arrêtée', a ? `${loE(a.m.e.rent)} de loyer, une fois tout payé` : '', ['locOpen', 'g:' + g.id]);
}
/* Budget › Fonctionnalités : une barre par logement, son loyer coupé en parts */
function raLoc(N) {
  const L = N ? N.A.slice().sort((a, b) => b.m.e.rent - a.m.e.rent).slice(0, 3) : [], C = { xc: '#2236D9', xi: '#101114', xh: '#8A8D96', xt: '#C9CBD2', xl: '#0F7A36' }, n = L.length, h = n > 2 ? 11 : n > 1 ? 15 : 22, top = Math.max(1, ...L.map(a => a.m.e.rent)), y0 = (44 - n * h - (n - 1) * 4) / 2; if (!n) return apSvg(raDash(0, 5, 144, 15, 5) + raDash(0, 24, 96, 15, 5), 146, 44);
  return apSvg(L.map((a, k) => { const m = a.m.e, P = LO_C.map(([q, , c]) => [Math.max(0, m[q]), C[c]]).filter(p => p[0] > 0), s = P.reduce((t, p) => t + p[0], 0) || 1, w = m.rent / top * 144; return raBar(P.map(p => [p[0] / s * w, p[1]]), y0 + k * (h + 4), h, 144); }).join(''), 146, 44);
}
/* actions de cette vue (data-a) */
Object.assign(A, {
  locOpen: v => { ui.tab = 'savings'; ui.view = 'loc'; ui.loc = v || ''; ui.bd = null; ui.sheet = null; ui.flash = ''; window.scrollTo(0, 0); bdRefresh(); },
  locSeg: v => { ui.loSeg = v; }
});
