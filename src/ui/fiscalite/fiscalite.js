/* Fiscalité · ce que les placements ont rapporté dans une année, ce qui est à déclarer (les cases), enveloppe par enveloppe, les frais payés,
   le calendrier (vue ui.view = 'fisc'). Toute l'année depuis l'accueil ; au printemps, l'entrée devient une carte dépliée (fiscHome).
   Dépend de : E.fiscal, E.pfuOrBar, E.fiscYear, E.fiscSpring (calc/fiscal.js), lineEur, acctCash, netDep, depOf (bourse/, patrimoine/virements.js),
   feesYear (bourse/frais.js), fold, numTable, info (socle/replis.js), blE (solde/bilan.js).
   Règle : un montant nul est dit, jamais caché (c'est la réponse) ; l'app estime d'après les saisies, l'IFU de la banque fait foi, et la page
   le dit. Aucune date inventée : celles d'une campagne ne sont affichées que si elles sont connues (FI_CAL). */
const FI_CAL = { 2026: { open: '9 avril', lim: '21 mai, 28 mai ou 4 juin', avis: '24 au 31 juillet', solde: '25 septembre', o: [3, 9], l: [5, 4] } };
const fiHas = () => (S.savings || []).length > 0 || S.invest.holdings.length > 0 || (S.invest.accounts || []).length > 0;
/* gain d'un compte : valeur moins versements ; sans versements connus, lignes et ventes seules, dividendes ajoutés, sans les espèces */
function fiVal(a) {
  let v = 0; for (const h of S.invest.holdings) { if (h.acc !== a.id || !(E.position(h, T()).qty > 0)) continue; const L = lineEur(h, S.invest.cache[h.sym]); if (!L) return null; v += L.ve; }
  return Math.round((v + (depOf(a) > 0 ? acctCash(a) : 0)) * 100);
}
const fiDep = a => depOf(a) > 0 ? depOf(a) : Math.round(netDep(a.id) * 100) - divAll().filter(d => d.acc === a.id).reduce((s, d) => s + d.a, 0);
const fiData = (y, full) => E.fiscal(S, y, T(), { env: envOf, fx: h => fx(natOf(h)), val: full ? fiVal : null, dep: full ? fiDep : null });
/* années à montrer : celle à déclarer et celle en cours, plus les précédentes s'il s'y est passé quelque chose (quatre au plus) */
function fiYears() {
  const y = YEAR(), F = (S.savings || []).filter(a => a.start && a.start.i).map(a => a.start.i).concat(S.invest.holdings.reduce((L, h) => L.concat((h.orders || []).filter(o => o.i).map(o => o.i)), [])), y0 = F.length ? E.parts(Math.min(...F)).y : y;
  const L = []; for (let k = Math.max(y0, y - 3); k <= y; k++) L.push(k); if (!L.includes(E.fiscYear(T()))) L.unshift(E.fiscYear(T())); return L;
}
const fiSav = x => S.savings[x.k], fiSavN = x => intLab(fiSav(x));
const fiLine = d => shortName(divH(d));
/* ce qui reste à vérifier : cases non nulles, et le compte à l'étranger */
const fiBoxes = F => [
  ['2TR', 'Intérêts imposables', 'livrets bancaires, comptes à terme, épargne logement', F.box['2TR']],
  ['2DC', 'Dividendes', 'avant impôt', F.box['2DC']],
  ['2BH', 'Déjà soumis aux prélèvements sociaux', 'évite de les payer deux fois', F.box['2BH']],
  ['2CK', 'Acompte d\'impôt déjà versé', '12,8 % pris par la banque, rendus en crédit d\'impôt', F.box['2CK']],
  F.box['3VH'] ? ['3VH', 'Moins-value de l\'année', 'à déduire de vos gains pendant dix ans', F.box['3VH']] : ['3VG', 'Plus-values', 'ventes du compte-titres, pertes déduites', F.box['3VG']]
].concat((S.invest.accounts || []).some(a => a.env === 'PER') ? [['6NS', 'Versements sur votre PER', 'à déduire de votre revenu', F.box['6NS']]] : []);
const fiNone = F => !F.taxable && !F.box['3VH'] && !F.per && !F.abroad && !F.early;
const fiE = c => blE(c);
/* le détail d'une case : d'où vient le montant */
function fiFrom(k, F) {
  const row = (l, s, v) => `<div class="fi-sr"><span class="grow">${l}${s ? `<span class="sub">${s}</span>` : ''}</span><b>${v}</b></div>`, Ti = F.int.filter(x => x.kind === 'tax'), Tp = F.int.filter(x => x.kind === 'parts'), Td = F.div.filter(x => !x.free), V = F.sell.filter(x => !x.free);
  const T1 = Ti.map(x => row(esc(fiSavN(x)), x.real ? 'comptés dans votre solde' : 'calculés par l\'app', money(x.gross))).join(''), T2 = Td.map(x => row(esc(fiLine(x)), x.n + ' dividende' + (x.n > 1 ? 's' : '') + (x.abroad ? ' · courtier étranger, rien de prélevé' : ''), money(x.g))).join('') + Tp.map(x => row(esc(fiSavN(x)), 'parts sociales, comme un dividende', money(x.gross))).join('');
  const no = t => `<p class="fi-no">${t}</p>`;
  if (k === '2TR') return T1 || no('Aucun livret imposable n\'a rapporté cette année-là. Livret A, LDDS et LEP ne se déclarent pas.');
  if (k === '2DC') return (T2 ? T2 + '<p class="fi-no">Selon le titre, votre banque peut les mettre en 2TS : suivez votre IFU. L\'impôt retenu à l\'étranger est en 2AB.</p>' : no('Aucun dividende reçu hors PEA. Ceux d\'un PEA ne se déclarent pas.'));
  if (k === '2BH') return F.box['2BH'] ? no('Intérêts et dividendes dont une banque française a déjà retenu les prélèvements sociaux : 2TR et 2DC réunis, sans le courtier étranger.') : no('Rien : aucun revenu imposable versé par une banque française.');
  if (k === '2CK') return F.box['2CK'] ? no(`12,8 % de ${money(F.box['2BH'])}. L'impôt calculé en tient compte ; le trop-versé est rendu.`) : no('Rien n\'a été pris d\'avance sur votre impôt.');
  if (k === '6NS') return no(F.per ? 'Montant noté sur votre compte PER. Il se corrige dans la fiche du compte.' : 'Aucun versement noté cette année-là, dans la fiche de votre PER.');
  return V.length ? V.map(s => row(esc(shortName(S.invest.holdings[s.k])), `${num(s.qty, s.qty % 1 ? 3 : 0)} vendu${s.qty >= 2 ? 's' : ''} le ${dm(s.i)} · ${money(s.sold)}`, `<span class="${tone(s.pv)}">${signed(s.pv)}</span>`)).join('') + (F.pv.used ? row('Pertes des années d\'avant', 'déduites', '−' + money(F.pv.used)) : '') : no('Aucune vente sur un compte-titres. Une vente dans un PEA ne se déclare pas.');
}
const fiCode = k => `<span class="fi-code" aria-hidden="true">${[...k].map(c => `<i>${c}</i>`).join('')}</span>`;
const fiStat = (k, l, s, v) => `<div class="fi-bx st">${fiCode(k)}<span class="grow">${l}${s ? `<span class="sub">${s}</span>` : ''}</span><b class="${/\d/.test(v) ? 'num' : 'w'}">${v}</b></div>`;
function fiForm(F) {
  return `<div class="fi-form">${fiBoxes(F).map(([k, l, s, v]) => { const on = ui.fiBox === k; return `<button class="fi-bx${v ? '' : ' z'}${on ? ' on' : ''}" data-a="fiBox" data-v="${k}" aria-expanded="${on}" aria-label="Case ${k}, ${l} : ${fiE(v)}">${fiCode(k)}<span class="grow">${l}<span class="sub">${s}</span></span><b class="num">${fiE(v)}</b></button>${on ? `<div class="fi-src">${fiFrom(k, F)}</div>` : ''}`; }).join('')}
${F.early ? fiStat('3VT', 'Retrait d\'un PEA avant 5 ans', 'le gain imposable est sur votre IFU', 'À vérifier') : ''}${F.abroad ? fiStat('8UU', 'Compte ouvert à l\'étranger', 'à cocher chaque année, avec le formulaire 3916', 'À cocher') : ''}</div>`;
}
/* la barre : ce que l'année a rapporté, par sort fiscal */
const fiShel = F => { const has = e => F.envs.some(x => x.env === e), L = [has('PEA') && 'PEA', has('PER') && 'PER', F.int.some(x => x.kind === 'av') && 'assurance vie'].filter(Boolean); return L.length ? 'dans ' + (L.length > 1 ? L.slice(0, -1).join(', ') + ' et ' + L[L.length - 1] : 'votre ' + L[0]) : 'PEA, PER, assurance vie'; };
function fiBar(F) {
  const L = [['Exonéré', F.free, '#0F7A36', 'livrets réglementés'], ['À l\'abri', F.kept, '#98A3EE', fiShel(F)], ['Imposable', F.taxable, '#2236D9', 'à déclarer']], tot = L.reduce((s, x) => s + Math.max(0, x[1]), 0);
  return `<div class="fi-bar" role="img" aria-label="${L.map(x => x[0] + ' : ' + money(x[1])).join(', ')}">${tot ? L.filter(x => x[1] > 0).map(x => `<i style="flex:${Math.max(x[1], tot * .012).toFixed(0)};background:${x[2]}"></i>`).join('') : '<i class="v"></i>'}</div>
<div class="fi-lg">${L.map(x => `<div><span><i style="background:${x[2]}"></i>${x[0]}</span><b class="num">${money(x[1])}</b><small>${x[3]}</small></div>`).join('')}</div>`;
}
function fiHero(F) {
  const none = fiNone(F), all = F.free + F.kept + F.taxable;
  const big = none ? 'Rien à déclarer' : F.taxable ? money(F.taxable) : F.box['3VH'] ? 'Une perte à déclarer' : F.per ? money(F.per) : F.early ? 'Un retrait à vérifier' : 'Un compte à déclarer';
  const txt = none ? (all > 0 ? `Vos placements ont rapporté <b>${money(all)}</b>${F.over ? '' : ', estimation sur l\'année'}. Aucun impôt dessus : exonérés, ou à l'abri dans une enveloppe.` : 'Aucun revenu de placement imposable cette année-là.')
    : F.taxable ? `imposables. ${F.taken ? `Déjà prélevé par vos banques : <b>${money(F.taken)}</b>.` : 'Rien n\'a été prélevé d\'avance.'} ${F.due ? `Reste à payer au forfait, environ <b>${money(F.due)}</b>.` : 'Rien de plus à payer au forfait.'}`
      : F.box['3VH'] ? `<b>${money(F.box['3VH'])}</b> de moins-value, à déduire de vos gains des dix prochaines années : elle ne compte que si elle est déclarée.` : F.per ? 'versés sur votre PER, à déduire de votre revenu.' : F.early ? 'Un PEA de moins de 5 ans a été retiré : son gain est sur votre IFU.' : 'Un compte à l\'étranger se déclare chaque année, même sans gain.';
  return `<div class="fi-hero"><div class="fi-k">Placements · revenus ${F.y}${F.over ? '' : ' à ce jour'}</div><div class="num fi-big">${big}</div><p class="fi-t">${txt}</p>${fiBar(F)}</div>`;
}
/* enveloppe par enveloppe : une ligne chacune, l'impôt de l'année à droite, même nul */
const fiPill = (c, t) => `<em class="fi-p ${c}">${t}</em>`;
function fiEnvs(F) {
  const kv = L => `<div class="fi-kv">${L.filter(Boolean).map(([l, v, s]) => `<div><span>${l}${s ? `<small>${s}</small>` : ''}</span><b>${v}</b></div>`).join('')}</div>`, out = [], ids = [];
  const add = (id, t, sub, val, body) => { ids.push(id); out.push(fold(id, t, val, sub, body)); };
  F.envs.filter(e => e.env !== 'Assurance vie').forEach(e => {
    const D = F.div.filter(d => d.acc === e.id), V = F.sell.filter(s => s.acc === e.id), free = e.env === 'PEA' || e.env === 'PER', dv = D.reduce((s, d) => s + (free ? d.a : d.g), 0), pv = V.reduce((s, x) => s + x.pv, 0), tk = free ? 0 : D.filter(d => !d.abroad).reduce((s, d) => s + d.g - d.a, 0), c = e.clock, f = F.fees.find(x => x.id === e.id);
    const age = c ? Math.max(0, Math.min(1, 1 - (c.at - T()) / (365.25 * c.years))) : 0;
    add('fi-' + e.id, `${envTag(e.env)}${e.bank ? esc(e.bank) : esc(envName(e.env))}`, free ? fiPill('b', 'À l\'abri') + (e.env === 'PER' ? ' jusqu\'à la retraite' : c ? c.done ? ' plus de 5 ans' : ' 5 ans le ' + dmy(c.at) : ' tant que rien n\'en sort') : fiPill('i', 'Imposé') + (e.abroad ? ' par vous : courtier étranger' : ' à la source, puis déclaré'), fiE(tk),
      () => kv([['Dividendes ' + F.y, money(dv)], ['Ventes ' + F.y, signed(pv), V.length ? V.length + ' vente' + (V.length > 1 ? 's' : '') : 'aucune vente'], ['Impôt prélevé', money(tk)], f && ['Frais payés', money(f.tot)], e.out > 0 && ['Retiré dans l\'année', money(e.out), e.env === 'PEA' ? 'votre banque retient ce qui est dû' : '']])
        + (c && e.env === 'PEA' ? `<div class="fi-age"><i style="width:${(age * 100).toFixed(1)}%"></i></div><p class="fi-no">${c.done ? 'Plus de 5 ans : un retrait ne paie plus d\'impôt sur le revenu, seulement les prélèvements sociaux.' : `Avant le ${dmy(c.at)}, un retrait ferme en principe le plan et ses gains sont imposés.`}</p>` : '')
        + (e.exit ? `<div class="fi-ex"><span>Si vous retiriez tout aujourd'hui<small>${num(e.exit.rate * 100, 1)} % de ${signed(e.gain)} de gains</small></span><b class="num">≈ ${money(e.exit.a)}</b></div>` : '')
        + (!free && !e.abroad ? '<p class="fi-no">Votre banque retient l\'impôt sur les dividendes. Sur une vente, elle ne retient rien : c\'est la déclaration qui le calcule.</p>' : '')
        + `<button class="link" data-a="openAcct" data-v="${esc(e.id)}">Ouvrir le compte</button>`);
  });
  const G = F.int.filter(x => x.kind === 'free');
  if (G.length) add('fi-free', 'Livrets réglementés', fiPill('g', 'Exonéré') + ' ni impôt, ni prélèvements', fiE(0), () => kv(G.map(x => [esc(fiSavN(x)), '+' + money(x.gross), x.real ? 'intérêts versés' : 'intérêts calculés'])) + '<p class="fi-no">Livret A, LDDS, LEP, Livret Jeune : rien à déclarer, jamais.</p>');
  F.int.filter(x => x.kind !== 'free').forEach(x => { const a = fiSav(x), ty = E.SAVING_TYPES[a.type] || {}, c = x.kind === 'av' ? E.envClock('Assurance vie', (a.av && a.av.open) || a.start.i, T(), E.parts, E.monthDay) : null;
    add('fi-s' + x.id, esc(fiSavN(x)), x.kind === 'av' ? fiPill('b', 'À l\'abri') + (c ? c.done ? ' plus de 8 ans' : ' 8 ans le ' + dmy(c.at) : '') : x.kind === 'old' ? fiPill('b', 'Ouvert avant 2018') + ' prélèvements sociaux seuls' : fiPill('i', 'Imposé') + ' à la source, puis déclaré', fiE(x.tax),
      () => kv([['Intérêts bruts', money(x.gross), x.real ? 'comptés dans votre solde' : 'calculés par l\'app'], x.ir && ['Acompte d\'impôt', '−' + money(x.ir), '12,8 %'], ['Prélèvements sociaux', '−' + money(x.ps), num(x.ps / Math.max(1, x.gross) * 100, 1) + ' %'], ['Il vous reste', '+' + money(x.net)]])
        + (x.kind === 'av' ? '<p class="fi-no">Rien à déclarer sans retrait. Après 8 ans, 4 600 € de gains par an sortent sans impôt sur le revenu (9 200 € pour un couple).</p>' : x.kind === 'old' ? '<p class="fi-no">Pas d\'impôt sur le revenu : pour toujours sur un CEL, jusqu\'à ses 12 ans pour un PEL. Rien à déclarer.</p>' : '')
        + `<button class="link" data-a="openSaving" data-v="${x.k}">Ouvrir ${ty.label ? 'le livret' : ''}</button>`); });
  return out.length ? foldHead('Enveloppe par enveloppe', ids) + `<div class="mut" style="font-size:12.5px;margin:-6px 0 6px">À droite, ce qui a été prélevé en ${F.y}.</div>` + out.join('') : '';
}
function fiFees(F) {
  const nm = f => { const a = (S.invest.accounts || []).find(x => x.id === f.id) || { env: f.env }; return `${envTag(a.env)}${esc(a.bank || envName(a.env))}`; }, L = F.fees.filter(f => f.env !== 'Assurance vie'), Y = F.y === YEAR() ? feesYear() : null; if (!L.length) return '';
  return `<section class="fi-s"><div class="bl-h">Frais payés en ${F.y}</div><div class="fi-fh"><b class="num">${money(F.feeTot)}</b><span>${F.feeTot ? 'courtage et tenue de compte' : 'ni courtage, ni tenue de compte'}</span></div>
${numTable(['Compte', 'Courtage', 'Tenue', 'Total'], L.map(f => [`${nm(f)}<span class="sub">${f.n ? f.n + ' ordre' + (f.n > 1 ? 's' : '') : 'aucun ordre'}</span>`, money(f.court), money(f.keep), `<strong>${money(f.tot)}</strong>`]), L.length > 1 ? ['Ensemble', money(L.reduce((s, f) => s + f.court, 0)), money(L.reduce((s, f) => s + f.keep, 0)), money(F.feeTot)] : null)}
<p class="fi-no">Le courtage est déjà déduit de vos plus-values.${Y && Y.ter ? ` En plus, environ <b>${money(Math.round(Y.ter * 100))}</b> par an de gestion des fonds, déjà compris dans leurs cours.` : ''}</p>${S.invest.holdings.length ? '<button class="link" data-a="openStats">La Bourse en chiffres</button>' : ''}</section>`;
}
/* forfait ou barème : seulement s'il y a quelque chose à imposer ; la tranche se choisit d'un toucher et se retient */
function fiPfu(F) {
  if (!F.taxable) return ''; const tmi = S.settings.tmi, P = tmi != null ? E.pfuOrBar(F, tmi / 100) : null, mx = P ? Math.max(P.pfu, P.bar, 1) : 1, w = v => Math.max(1.5, v / mx * 100).toFixed(1);
  return `<section class="fi-s"><div class="bl-h">Forfait ou barème ?${info('Par défaut, l\'impôt est de 12,8 % sur vos revenus de placement. La case 2OP les soumet plutôt au barème, à votre tranche, dividendes comptés pour 60 %. L\'option vaut pour tous vos placements de l\'année. Les prélèvements sociaux ne changent pas.')}</div><div class="mut" style="font-size:13px;margin-bottom:8px">Votre tranche d'imposition, sur votre dernier avis :</div>
<div class="segs" role="group" aria-label="Tranche d'imposition">${[0, 11, 30, 41, 45].map(k => `<button class="seg${tmi === k ? ' on' : ''}" data-a="fiTmi" data-v="${k}" aria-pressed="${tmi === k}">${k} %</button>`).join('')}</div>
${P ? `<div class="fi-vs"><div><span>Forfait</span><i style="width:${w(P.pfu)}%"${P.gain <= 0 ? ' class="on"' : ''}></i><b>${money(P.pfu)}</b></div><div><span>Barème</span><i style="width:${w(P.bar)}%"${P.gain > 0 ? ' class="on"' : ''}></i><b>${money(P.bar)}</b></div></div><p class="fi-t">${Math.abs(P.gain) < 100 ? 'Aucune vraie différence : laissez la case 2OP vide.' : P.gain > 0 ? `Le barème vous ferait gagner environ <b>${money(P.gain)}</b> : cochez la case <b>2OP</b>, puis comparez le total affiché par le site des impôts.` : `Le forfait est plus doux, d'environ <b>${money(-P.gain)}</b> : laissez la case <b>2OP</b> vide.`}</p>` : ''}</section>`;
}
/* le calendrier de la déclaration de l'année y, au printemps y + 1 */
function fiCal(F) {
  const Y = F.y + 1, c = FI_CAL[Y], p = E.parts(T()), d = (m, j) => E.monthDay(Y, m, j), L = [
    [d(1, 1), d(2, 31), 'Février et mars', 'Votre banque publie l\'IFU, l\'imprimé fiscal de l\'année.'],
    [d(...(c ? c.o : [3, 1])), d(3, 30), c ? c.open : 'Avril', 'La déclaration ouvre en ligne, préremplie. Comparez-la à vos cases.'],
    [d(4, 1), d(...(c ? c.l : [5, 10])), c ? c.lim : 'Fin mai, début juin', 'Date limite, selon votre département.'],
    [d(6, 20), d(7, 5), c ? c.avis : 'Fin juillet', 'Votre avis d\'impôt arrive.'],
    [d(8, 20), d(8, 30), c ? c.solde : 'Fin septembre', 'Le solde est prélevé, ou le trop-versé déjà rendu.']];
  if (F.taxable) L.push([d(9, 1), d(10, 29), 'Avant le 30 novembre', 'Revenu fiscal sous 25 000 € seul, 50 000 € en couple (50 000 et 75 000 € pour les dividendes) ? Demandez à votre banque de ne plus prendre les 12,8 % d\'avance l\'année suivante.']);
  const t = T(), cur = L.findIndex(x => t <= x[1]);
  return `<section class="fi-s"><div class="bl-h">Le calendrier ${Y}</div><ol class="fi-cal">${L.map((x, k) => `<li class="${k < cur || cur < 0 ? 'ok' : k === cur && t >= x[0] ? 'cur' : ''}"><b>${x[2]}</b><span>${x[3]}</span></li>`).join('')}</ol>${c ? '' : `<p class="fi-no">Les dates exactes ${Y} sont publiées au printemps sur impots.gouv.fr.</p>`}</section>`;
}
function fiscView() {
  const L = fiYears(), y = L.includes(ui.fiY) ? ui.fiY : E.fiscYear(T()), F = fiData(y, true), W = y === YEAR() ? divDue() : [];
  return `<main class="page fi" style="gap:0"><button class="link" data-a="fiscBack" style="align-self:flex-start">‹ ${{ stats: 'En chiffres', patri: 'Patrimoine' }[ui.fiFrom] || 'Solde'}</button><h1 style="margin:8px 0 12px">Fiscalité</h1>
${L.length > 1 ? `<div class="segs" role="group" aria-label="Année">${L.map(k => `<button class="seg${k === y ? ' on' : ''}" data-a="fiY" data-v="${k}" aria-pressed="${k === y}">${k}</button>`).join('')}</div>` : ''}
${fiHero(F)}
${W.length ? `<button class="row fi-wt" data-a="tab" data-v="invest"><span class="grow">${W.length} dividende${W.length > 1 ? 's' : ''} à confirmer<span class="sub">pas encore compté${W.length > 1 ? 's' : ''} ici</span></span><strong class="up">+${money(W.reduce((s, d) => s + d.a, 0))}</strong><span class="mut" aria-hidden="true">›</span></button>` : ''}
<section class="fi-s"><div class="bl-h">Les cases de votre déclaration</div>${fiForm(F)}<p class="fi-no">En euros, comme sur le formulaire. Avec une banque française, elles sont préremplies : vérifiez qu'elles concordent. Touchez une case pour voir d'où vient son montant.</p></section>
${fiPfu(F)}
<section class="fi-s">${fiEnvs(F)}</section>
${fiFees(F)}
${fiCal(F)}
${loHas() ? `<section class="fi-s"><button class="row" data-a="locOpen" data-v="impot" style="min-height:52px"><span class="grow">L'impôt sur vos loyers<span class="sub">forfait ou réel, et ses propres cases</span></span><span class="mut" aria-hidden="true">›</span></button></section>` : ''}
<p class="fi-ft">Estimation d'après vos saisies, au taux de ${num((0.128 + (F.y >= 2026 ? .186 : .172)) * 100, 1).replace(',0', '')} % (${F.y}). Seuls vos placements sont pris en compte${loHas() ? ', les loyers ont leur page' : ''}. L'IFU de votre banque et impots.gouv.fr font foi.</p></main>`;
}
/* L'accueil : une ligne toute l'année ; au printemps, une carte dépliée avec les cases à vérifier et l'échéance. Repliée, elle le reste (S.fisFold). */
function fiscHome() {
  if (!featOn('fisc') || !fiHas()) return ''; const t = T(), y = E.fiscYear(t), F = fiData(y), none = fiNone(F), B = fiBoxes(F).filter(b => b[3]), n = B.length + (F.abroad ? 1 : 0) + (F.early ? 1 : 0), st = none ? 'rien à déclarer' : n + ' case' + (n > 1 ? 's' : '') + ' à vérifier';
  if (!E.fiscSpring(t)) return `<button class="row" data-a="fiscOpen" style="min-height:52px"><span class="grow" style="font-weight:650">Fiscalité<span class="sub" style="font-weight:400">placements ${y} · ${st}</span></span>${F.taxable ? `<strong>${money(F.taxable)}</strong>` : ''}<span class="mut" aria-hidden="true" style="font-size:18px">›</span></button>`;
  const on = S.fisFold !== y, c = FI_CAL[y + 1], a = E.monthDay(y + 1, 3, 1), b = E.monthDay(y + 1, 5, 10);
  return `<div class="fi-hc${on ? ' on' : ''}"><button class="fi-hh" data-a="fiscFold" aria-expanded="${on}"><span class="grow"><span class="fi-k">Déclaration de revenus ${y}</span><b>${none ? 'Rien à déclarer' : st[0].toUpperCase() + st.slice(1)}</b></span><i class="fo-c" aria-hidden="true"></i></button>
<div class="fi-run" aria-hidden="true"><i style="width:${((t - a) / (b - a) * 100).toFixed(1)}%"></i></div><div class="fi-rl"><span>avril</span><span>${c ? 'limite : ' + c.lim : 'date limite fin mai ou début juin'}</span></div>
${on ? `<div class="fi-hb">${none ? `<p class="fi-t">Vos placements ${y} sont exonérés ou à l'abri. Vérifiez seulement que ces cases sont vides.</p>` : B.map(([k, l, , v]) => fiStat(k, l, '', fiE(v))).join('') + (F.early ? fiStat('3VT', 'Retrait d\'un PEA avant 5 ans', '', 'À vérifier') : '') + (F.abroad ? fiStat('8UU', 'Compte ouvert à l\'étranger', '', 'À cocher') : '')}<button class="btn pri" data-a="fiscOpen">Ouvrir la fiscalité</button></div>` : ''}</div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  fiscOpen: v => { ui.tab = 'home'; ui.view = 'fisc'; ui.sheet = null; ui.fiFrom = v || ''; ui.fiY = null; ui.fiBox = null; window.scrollTo(0, 0); },
  fiscBack: () => { if (ui.fiFrom === 'stats') { A.openStats(); return; } ui.view = ui.fiFrom === 'patri' ? 'patri' : null; window.scrollTo(0, 0); },
  fiscFold: () => { const y = E.fiscYear(T()); if (S.fisFold === y) delete S.fisFold; else S.fisFold = y; save(); },
  fiY: v => { ui.fiY = Number(v); ui.fiBox = null; },
  fiBox: v => { ui.fiBox = ui.fiBox === v ? null : v; },
  fiTmi: v => { const k = Number(v); if (S.settings.tmi === k) delete S.settings.tmi; else S.settings.tmi = k; save(); }
});
