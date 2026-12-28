/* Aide · chercher, les gestes courants, et une page par sujet (Réglages › Aide, ui.sub = 'help').
   ui.hpAt : le paragraphe qui répond à la recherche, quand on en vient ; ui.hp : la page ouverte ('d:maj' un geste, 'f:rav' une fonction, 'a:pea' un placement, 'g:hist' un écran guidé, '*' toute l'aide par thème, ''
   l'entrée) ; ui.hq : ce qui est cherché ; ui.hth : le thème déplié. Retour : socle/navigation.js (« s:help:<page> »).
   Dépend de : HELP_DO, HELP_TH (gestes.js), HELP_FEATS (fonctions.js), GUIDES (guides.js), E.finder, E.findMarks (calc/recherche.js), E.SAVING_TYPES.
   Règle : toutes les pages viennent de helpPages(), une seule liste, donc toutes se cherchent, se rangent par thème et se dessinent pareil (helpOne).
   Une image ou une vidéo s'ajoute dans les données de la page (img, vid), rien d'autre à faire ici : voir gestes.js et helpMedia. */
function rateNow(type) { const R = (E.SAVING_TYPES[type] || {}).rates || [], d = E.iso(T()); let r = null; R.forEach(x => { if (x[0] <= d) r = x[1]; }); return r; }
const capOf = type => fmt((E.SAVING_TYPES[type] || {}).cap || 0).replace(',00', '');
const pctOf = type => { const r = rateNow(type); return r == null ? '' : num(r, r % 1 ? (String(r).split('.')[1].length > 1 ? 2 : 1) : 0) + ' %'; };
function helpAssets() {
  return [
    { k: 'cc', t: 'Compte courant', s: 'L\'argent du quotidien, base du reste à vivre', th: 'comptes', kw: 'banque solde découvert', p: ['Solde part de vos soldes bancaires, retire les opérations prévues jusqu\'à la paie et votre dépense du quotidien : c\'est le reste à vivre.', 'Mettez vos soldes à jour 2 ou 3 fois par semaine : les opérations passées sont pointées, les autres restent « à pointer ».', 'Une grosse dépense ou une rentrée à venir s\'ajoute avec le bouton + de l\'accueil.'], go: [['Mes banques', 'sub:banks'], ['Chaque mois', 'sub:monthly']] },
    { k: 'la', t: 'Livret A et LDDS', s: 'Épargne de précaution, disponible à tout moment', th: 'epargne', kw: 'livret ldds épargne taux plafond', p: ['Taux fixé par l\'État, aujourd\'hui ' + pctOf('livretA') + ', révisé en février et en août. Intérêts sans impôt ni prélèvements sociaux.', 'Plafonds de versement : ' + capOf('livretA') + ' pour le Livret A, ' + capOf('ldds') + ' pour le LDDS (intérêts capitalisés en plus).', 'Les intérêts se calculent par quinzaine : un dépôt compte à partir du 1er ou du 16 suivant, un retrait cesse de rapporter à la quinzaine précédente. Solde fait ce calcul.'], go: [['Ajouter un Livret A', 'add:livretA'], ['Ajouter un LDDS', 'add:ldds']] },
    { k: 'lep', t: 'LEP', s: 'Le livret le mieux rémunéré, sous conditions de revenus', th: 'epargne', kw: 'livret populaire revenu fiscal taux', p: ['Réservé aux foyers sous un plafond de revenu fiscal de référence, vérifié chaque année par la banque.', 'Taux aujourd\'hui : ' + pctOf('lep') + '. Plafond : ' + capOf('lep') + '. Intérêts sans impôt ni prélèvements sociaux.', 'À remplir avant le Livret A quand vous y avez droit.'], go: [['Ajouter un LEP', 'add:lep']] },
    { k: 'lj', t: 'Livret Jeune', s: 'De 12 à 25 ans', th: 'epargne', kw: 'jeune étudiant', p: ['Plafond : ' + capOf('jeune') + '. Taux libre fixé par la banque, au moins celui du Livret A.', 'Intérêts sans impôt ni prélèvements sociaux. Il se clôt à la fin de l\'année de vos 25 ans.'], go: [['Ajouter un Livret Jeune', 'add:jeune']] },
    { k: 'log', t: 'CEL et PEL', s: 'Épargne logement', th: 'epargne', kw: 'logement achat maison pel cel', p: ['PEL : taux fixé à l\'ouverture pour toute la durée du plan, versement minimum de ' + fmt(E.SAVING_TYPES.pel.minYear).replace(',00', '') + ' par an, plafond ' + capOf('pel') + '. Un retrait clôt le plan.', 'CEL : taux révisé en même temps que le Livret A (environ deux tiers de celui-ci), plafond ' + capOf('cel') + ', argent disponible.', 'Ouverts depuis 2018, leurs intérêts sont imposés.'], go: [['Ajouter un PEL', 'add:pel'], ['Ajouter un CEL', 'add:cel']] },
    { k: 'cat', t: 'Comptes à terme et livrets bancaires', s: 'Taux libre fixé par la banque', th: 'epargne', kw: 'terme bloqué taux boosté livret bancaire', p: ['Souvent un taux boosté quelques mois, puis bien plus bas : notez la date de fin dans la fiche pour ne pas l\'oublier.', 'Compte à terme : argent bloqué jusqu\'à l\'échéance, taux garanti. Intérêts imposés.'], go: [['Ajouter un compte à terme', 'add:cat'], ['Ajouter un livret bancaire', 'add:livret']] },
    { k: 'av', t: 'Assurance vie', s: 'Fonds en euros garanti et unités de compte', th: 'epargne', kw: 'assurance vie fonds euros contrat succession', p: ['Le fonds en euros garantit le capital et rapporte un taux annoncé chaque année. Les unités de compte (fonds, ETF) ne sont pas garanties mais visent plus long terme.', 'Après 8 ans, les gains retirés bénéficient d\'un abattement annuel : Solde affiche cette horloge.', 'L\'argent reste disponible (rachat). Surveillez les frais sur versements et de gestion : Solde compte les frais de gestion du contrat dans vos frais annuels.'], go: [['Guide d\'ouverture', 'av']] },
    { k: 'pea', t: 'PEA', s: 'Actions et ETF européens, fiscalité douce après 5 ans', th: 'bourse', kw: 'actions etf plan enveloppe ouvrir', p: ['Plafond de ' + fmt(PEA_CAP).replace(',00', '') + ' de versements. Des ETF éligibles suivent aussi des indices mondiaux (S&P 500, MSCI World).', 'Après 5 ans, les gains ne paient plus d\'impôt sur le revenu, seulement les prélèvements sociaux. Avant 5 ans, un retrait clôt le plan dans la plupart des cas.', 'Dans Solde : versements nets, horloge des 5 ans, courbe, frais et performance dans « En chiffres ».'], go: [['Guide d\'ouverture', 'bg:PEA']] },
    { k: 'cto', t: 'Compte-titres', s: 'Tous les marchés, sans plafond', th: 'bourse', kw: 'actions etf cto étranger trade republic degiro ouvrir', p: ['Actions, ETF et obligations du monde entier, sans limite de versement.', 'Dividendes et plus-values sont imposés l\'année où vous les touchez ou les réalisez.', 'Chez un courtier étranger (Trade Republic, Degiro…), le compte se déclare chaque année avec la déclaration de revenus : le guide vous le rappelle.'], go: [['Guide d\'ouverture', 'bg:Compte-titres']] },
    { k: 'per', t: 'PER', s: 'Épargne retraite', th: 'bourse', kw: 'retraite impôt déduire ouvrir', p: ['Les versements se déduisent du revenu imposable, dans une limite annuelle : plus votre taux d\'imposition est élevé, plus c\'est intéressant.', 'L\'argent est bloqué jusqu\'à la retraite, sauf exceptions (achat de la résidence principale, accidents de la vie). À la sortie, il est imposé.'], go: [['Guide d\'ouverture', 'bg:PER']] },
    { k: 'ps', t: 'Parts sociales', s: 'Le capital d\'une banque mutualiste', th: 'epargne', kw: 'banque mutualiste sociétaire', p: ['Crédit Agricole, Banque Populaire, Caisse d\'Épargne, Crédit Mutuel : vous devenez sociétaire.', 'Rémunération votée chaque année en assemblée générale et versée une fois par an. Les parts ne sont pas cotées : remboursées à leur valeur d\'achat, parfois avec un délai.', 'Intérêts imposés.'], go: [['Guide d\'ouverture', 'parts']] }
  ].concat(colOn() ? [{ k: 'col', t: 'Collections', s: 'Cartes et objets, à part du reste', th: 'patri', kw: 'cartes pokémon objets', p: ['Valeur importée de ZebraDex et comparée aux prix Cardmarket et TCGPlayer.', 'Comptée dans le patrimoine, jamais dans le reste à vivre : une valeur estimée n\'est pas de l\'argent disponible.'], go: [['Ouvrir les collections', 'col']] }] : []);
}
/* la ponctuation française ne se retrouve jamais seule au bord d'une ligne */
const fine = s => String(s == null ? '' : s).replace(/« /g, '«\u00a0').replace(/ (?=[»:;?!€%›])/g, '\u00a0');
/* toutes les pages, chacune sous sa clé (id) ; un écran guidé qui n'a pas sa page en a une, tirée de son guide */
function helpPages() {
  const cd = cdOn(), as = (g, L, o) => L.map(x => Object.assign({ id: g + x.k }, x, o)), G = [['hist', 'solde', 'écart dépassement marge journal courbe réel attendu précision'], ['savings', 'epargne', 'livret taux total rendement inflation']];
  return as('d:', HELP_DO.filter(x => cd ? !x.sans : !x.cd).map(x => cd && x.ec ? Object.assign({}, x, { e: [x.ec].concat(x.e.slice(1)) }) : x), { w: 1.3 }).concat(as('f:', HELP_FEATS.filter(x => (!x.pre || (SY_ON && syPre())) && (!x.rb || RB_ON) && (!x.sur || x.sur === (plOn() ? 'play' : 'apk')))),
    G.filter(([k]) => GUIDES[k]).map(([k, th, kw]) => ({ id: 'g:' + k, k, t: GUIDES[k].t, s: GUIDES[k].d, th, kw, gd: k, p: GUIDES[k].steps.map(x => [x.t, x.x]) })), as('a:', helpAssets()));
}
const helpOf = id => helpPages().find(p => p.id === id);
/* l'Aide a été ouverte au moins une fois : le premier pas de « Pour bien démarrer » est fait */
function helpSeen() { if (S && !S.settings.helped) { S.settings.helped = true; save(); } }
/* le guide interactif d'une page, s'il existe avec les réglages d'aujourd'hui : [titre, étapes, action, valeur] */
const helpGuide = k => k === 'tour' ? cdOn() ? null : ['La visite de l\'accueil', TOUR.length, 'replayTour', ''] : GUIDES[k] && !(cdOn() ? GUIDES[k].sans : GUIDES[k].cd) && (!GUIDES[k].on || GUIDES[k].on()) ? ['Montrez-moi sur l\'écran', GUIDES[k].steps.length, 'guideStart', k] : null;
const HQ_I = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.3"/><path d="M15.6 15.6 20 20"/></svg>', HP_P = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M8.2 5.6v12.8a.8.8 0 0 0 1.2.7l10-6.4a.8.8 0 0 0 0-1.4l-10-6.4a.8.8 0 0 0-1.2.7z"/></svg>';
/* un texte de l'Aide ; q : les mots cherchés, montrés en bleu */
function helpTx(x, q) { const s = fine(x); if (!q) return esc(s); let o = '', e = 0; E.findMarks(s, q).forEach(([a, b]) => { o += esc(s.slice(e, a)) + '<mark>' + esc(s.slice(a, b)) + '</mark>'; e = b; }); return o + esc(s.slice(e)); }
/* une ligne qui mène à une page ; q : ce qui est cherché ; r : la réponse trouvée (phrase et paragraphe, où la page s'ouvre) */
function helpRow(p, q, r) {
  const cut = r && r.cut; return `<button class="row hp-r" data-a="helpOpen" data-v="${esc(p.id)}"${r && r.at >= 0 ? ` data-at="${r.at}"` : ''}><span class="grow">${helpTx(p.t, q)}${cut || p.s ? `<span class="sub${cut ? ' hp-c' : ''}">${helpTx(cut || p.s, q)}</span>` : ''}</span><span class="mut" aria-hidden="true">›</span></button>`;
}
/* ---------- l'entrée : la recherche, et les gestes courants dessous ---------- */
let helpIx = null; /* l'index de la recherche, refait quand la liste des pages change (carte à débit différé, options) */
function helpFind(q) { const L = helpPages(), k = L.map(p => p.id).join(); if (!helpIx || helpIx.k !== k) helpIx = { k, F: E.finder(L) }; return helpIx.F.find(q, 12); }
const helpAll = (l, s) => `<button class="row hp-r all" data-a="helpOpen" data-v="*"><span class="grow">${l}<span class="sub">${s}</span></span><span class="mut" aria-hidden="true">›</span></button>`;
function helpBody() {
  const q = (ui.hq || '').trim(); if (q.length < 2) return `<section class="hp-l"><div class="dt-k">Comment faire</div>${helpPages().filter(p => p.top).map(p => helpRow(p)).join('')}</section>
<section class="hp-l">${helpAll('Toute l\'aide', helpPages().length + ' pages, rangées par thème')}<button class="row hp-r all" data-a="${demo ? 'demoQuit' : 'demoStart'}"><span class="grow">${demo ? 'Quitter le mode test' : 'Mode test'}<span class="sub">${demo ? 'Retrouver vos vraies données' : 'Tout essayer sur des données fictives, sans toucher aux vôtres'}</span></span><span class="mut" aria-hidden="true">›</span></button></section>`;
  const R = helpFind(q); return `<section class="hp-l"><div class="dt-k" role="status">${R.length ? R.length + (R.length > 1 ? ' pages' : ' page') : 'Aucune page'}</div>${R.length ? R.map(r => helpRow(r.p, q, r)).join('') : `<div class="hp-no">${esc(fine('Rien sur « ' + q + ' ». Essayez un mot plus simple, comme « virement » ou « livret ».'))}</div>` + helpAll('Toute l\'aide', 'Parcourir les pages par thème')}</section>`;
}
/* pendant qu'on tape : seuls les résultats changent, le clavier reste ouvert */
function helpLive() { const r = document.getElementById('hq-r'), x = document.querySelector('.hq'); if (r) r.innerHTML = helpBody(); if (x) x.classList.toggle('on', !!ui.hq); }
const helpPage = () => `<div class="hq${ui.hq ? ' on' : ''}">${HQ_I}<input id="hq" data-in="hq" value="${esc(ui.hq || '')}" placeholder="Que cherchez-vous ?" aria-label="Chercher dans l'aide" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="60"><button data-a="hqClear" aria-label="Effacer la recherche">×</button></div><div id="hq-r">${helpBody()}</div>`;
/* ---------- une page ---------- */
/* ce qui se regarde, avant ce qui se lit : la vidéo, sinon les images, sinon le guide qui montre sur l'écran lui-même. Fichiers dans src/aide/,
   copiés par build.py (la page n'a aucun réseau) ; pour une vidéo, ouvrir media-src à 'self' dans la CSP */
function helpMedia(p) {
  const G = p.gd && helpGuide(p.gd), src = f => 'aide/' + encodeURIComponent(f), im = x => `<figure class="hp-m"><img src="${src(x.src)}" alt="${esc(x.alt || '')}" loading="lazy">${x.l ? `<figcaption>${esc(x.l)}</figcaption>` : ''}</figure>`;
  return (p.vid ? `<figure class="hp-m"><video src="${src(p.vid.src)}"${p.vid.img ? ` poster="${src(p.vid.img)}"` : ''} controls playsinline preload="none" aria-label="${esc(p.vid.l || p.t)}"></video></figure>` : '') + (p.img || []).map(im).join('')
    + (G ? `<button class="row hp-g" data-a="${G[2]}" data-v="${G[3]}"><span class="hp-gi">${HP_P}</span><span class="grow">${G[0]}<span class="sub">${G[1]} étapes, sur vos écrans</span></span><span class="mut" aria-hidden="true">›</span></button>` : '');
}
function helpOne(p) {
  const at = ui.hpAt, go = (p.go || []).filter(([, v]) => (v !== 'tour' || !cdOn()) && !(p.gd === 'tour' && v === 'tour')), sees = (p.see || []).map(helpOf).filter(Boolean);
  const near = sees.concat(helpPages().filter(x => x.th === p.th && x.id !== p.id && !sees.some(y => y.id === x.id))).slice(0, Math.max(3, sees.length));
  return `<main class="page hp">${backLink()}<div class="hp-h"><h1>${esc(fine(p.t))}</h1>${p.s ? `<p>${esc(fine(p.s))}</p>` : ''}</div>${helpMedia(p)}${p.e ? `<ol class="hp-e">${p.e.map((x, k) => `<li><i class="num" aria-hidden="true">${k + 1}</i><span>${esc(fine(x))}</span></li>`).join('')}</ol>` : ''}${p.p ? `<div class="hp-p">${p.p.map((x, k) => { const [h, t] = Array.isArray(x) ? x : ['', x], q = at && at.k === k ? at.q : '', id = q ? ' id="hp-at"' : ''; return h ? `<h2${id}>${helpTx(h, q)}</h2><p>${helpTx(t, q)}</p>` : `<p${id}>${helpTx(t, q)}</p>`; }).join('')}</div>` : ''}${go.length ? `<div class="hp-go">${go.map(([l, v], n) => `<button class="btn${n ? '' : ' pri'}" data-a="helpGo" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div>` : ''}
${near.length ? `<section class="hp-l"><div class="dt-k">Voir aussi</div>${near.map(x => helpRow(x)).join('')}</section>` : ''}${p.id.startsWith('a:') ? '<div class="mut" style="font-size:12px">Repères généraux, à vérifier selon votre situation ; les taux et plafonds affichés sont ceux connus de l\'app.</div>' : ''}</main>`;
}
/* toute l'aide, rangée : un thème par ligne, déplié d'un toucher ; ses gestes d'abord */
function helpThemes() {
  const P = helpPages();
  return `<main class="page hp">${backLink()}<div class="hp-h"><h1>Toute l'aide</h1><p>${P.length} pages, rangées par thème</p></div><section class="hp-l">${HELP_TH.map(([k, t, s]) => { const L = P.filter(p => p.th === k), on = ui.hth === k; return `<button class="row hp-r th" data-a="helpTh" data-v="${k}" aria-expanded="${on}"><span class="grow">${t}<span class="sub">${s}</span></span><span class="mut">${L.length}</span><span class="mut help-chev" aria-hidden="true">›</span></button>${on ? `<div class="hp-in">${L.map(p => helpRow(p)).join('')}</div>` : ''}`; }).join('')}</section></main>`;
}
/* une page ouverte par une adresse qui n'existe plus (option coupée) : l'entrée */
const helpView = () => { if (!ui.hp) return ''; if (ui.hp === '*') return helpThemes(); const p = helpOf(ui.hp); return p ? helpOne(p) : ''; };
const helpName = k => k === '*' ? 'Toute l\'aide' : (helpOf(k) || {}).t || PAGES.help;
/* actions de cet écran (data-a) */
Object.assign(A, {
  /* depuis un résultat, la page s'ouvre au paragraphe qui répond */
  helpOpen: (v, el) => { const k = el && el.dataset.at; ui.tab = 'settings'; ui.view = null; ui.sheet = null; ui.sub = 'help'; ui.hp = v; helpSeen(); ui.hpAt = k ? { k: Number(k), q: ui.hq } : null; render(); const t = document.getElementById('hp-at'); if (t) t.scrollIntoView(); else window.scrollTo(0, 0); return true; },
  helpTh: v => { ui.hth = ui.hth === v ? '' : v; },
  hqClear: () => { ui.hq = ''; render(); const el = document.getElementById('hq'); if (el) el.focus(); return true; },
  helpGo: v => { const [k, x] = v.split(':'), y = v.slice(k.length + 1);
    if (k === 'sub') return A.sub(y);
    if (k === 'view') { ui.tab = 'home'; ui.sub = ''; ui.view = y; window.scrollTo(0, 0); return; }
    if (k === 'demo') return demo ? A.demoQuit() : A.demoStart();
    if (k === 'tab') return A.tab(y);
    /* les gestes courants : sur l'accueil, la feuille ouverte */
    if (['upd', 'extra', 'buy', 'cash'].includes(k)) { ui.tab = 'home'; ui.view = null; ui.sub = ''; window.scrollTo(0, 0); if (k === 'upd') return A.openUpdate(); if (k === 'extra') return A.newExtra(); A.buyNew(); if (k === 'cash') A.buyKind('c'); return; }
    if (k === 'rule') { A.sub('monthly'); return A.newRule(); }
    if (k === 'trip') { A.sub('trips'); return A.newTrip(); }
    if (k === 'first') return A.showGuide();
    if (k === 'add') { ui.tab = 'savings'; ui.sub = ''; A.newSaving(); ui.form.type = y; return; }
    if (k === 'bg') { openBg(null); A.bgKind(y); return; }
    if (k === 'av') { openAv(null); return; }
    if (k === 'parts') { openParts(null); return; }
    if (k === 'move') return A.moveNew('');
    if (k === 'prog') return A.progOpen();
    if (k === 'carte') return A.cardSetOpen();
    if (k === 'rapport') return A.rpOpen();
    if (k === 'wif') { ui.tab = 'home'; ui.view = null; ui.sub = ''; return A.wifOpen(); }
    if (k === 'pot') { ui.tab = 'savings'; ui.sub = ''; ui.view = null; return A.potNew(''); }
    if (k === 'proj') { ui.tab = 'savings'; ui.sub = ''; ui.view = null; return A.projNew(); }
    if (k === 'chute') { ui.sub = ''; return A.chOpen(); }
    if (k === 'car') { ui.tab = 'savings'; ui.sub = ''; ui.view = null; if (caHas()) return A.carOpen(''); return A.cgOpen(''); }
    if (k === 'loc') { ui.tab = 'savings'; ui.sub = ''; ui.view = null; if (loHas()) return A.locOpen(''); return A.lwOpen(''); }
    if (k === 'tour') return A.replayTour();
    if (k === 'film') return A.filmShow();
    if (k === 'col') return A.openCollect(); }
});
