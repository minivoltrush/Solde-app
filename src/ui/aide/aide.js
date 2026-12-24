/* Aide · page d'aide : visite, guides d'ouverture, fiches par placement.
   Dépend de : E.SAVING_TYPES, HELP_FEATS (aide/fonctions.js). */
function rateNow(type) { const R = (E.SAVING_TYPES[type] || {}).rates || [], d = E.iso(T()); let r = null; R.forEach(x => { if (x[0] <= d) r = x[1]; }); return r; }
const capOf = type => fmt((E.SAVING_TYPES[type] || {}).cap || 0).replace(',00', '');
const pctOf = type => { const r = rateNow(type); return r == null ? '' : num(r, r % 1 ? (String(r).split('.')[1].length > 1 ? 2 : 1) : 0) + ' %'; };
function helpAssets() {
  return [
    { k: 'cc', t: 'Compte courant', s: 'L\'argent du quotidien, base du reste à vivre', p: ['Solde part de vos soldes bancaires, retire les opérations prévues jusqu\'à la paie et votre dépense du quotidien : c\'est le reste à vivre.', 'Mettez vos soldes à jour 2 ou 3 fois par semaine : les opérations passées sont pointées, les autres restent « à pointer ».', 'Une grosse dépense ou une rentrée à venir s\'ajoute avec le bouton + de l\'accueil.'], go: [['Mes banques', 'sub:banks'], ['Opérations mensuelles', 'sub:monthly']] },
    { k: 'la', t: 'Livret A et LDDS', s: 'Épargne de précaution, disponible à tout moment', p: ['Taux fixé par l\'État, aujourd\'hui ' + pctOf('livretA') + ', révisé en février et en août. Intérêts sans impôt ni prélèvements sociaux.', 'Plafonds de versement : ' + capOf('livretA') + ' pour le Livret A, ' + capOf('ldds') + ' pour le LDDS (intérêts capitalisés en plus).', 'Les intérêts se calculent par quinzaine : un dépôt compte à partir du 1er ou du 16 suivant, un retrait cesse de rapporter à la quinzaine précédente. Solde fait ce calcul.'], go: [['Ajouter un Livret A', 'add:livretA'], ['Ajouter un LDDS', 'add:ldds']] },
    { k: 'lep', t: 'LEP', s: 'Le livret le mieux rémunéré, sous conditions de revenus', p: ['Réservé aux foyers sous un plafond de revenu fiscal de référence, vérifié chaque année par la banque.', 'Taux aujourd\'hui : ' + pctOf('lep') + '. Plafond : ' + capOf('lep') + '. Intérêts sans impôt ni prélèvements sociaux.', 'À remplir avant le Livret A quand vous y avez droit.'], go: [['Ajouter un LEP', 'add:lep']] },
    { k: 'lj', t: 'Livret Jeune', s: 'De 12 à 25 ans', p: ['Plafond : ' + capOf('jeune') + '. Taux libre fixé par la banque, au moins celui du Livret A.', 'Intérêts sans impôt ni prélèvements sociaux. Il se clôt à la fin de l\'année de vos 25 ans.'], go: [['Ajouter un Livret Jeune', 'add:jeune']] },
    { k: 'log', t: 'CEL et PEL', s: 'Épargne logement', p: ['PEL : taux fixé à l\'ouverture pour toute la durée du plan, versement minimum de ' + fmt(E.SAVING_TYPES.pel.minYear).replace(',00', '') + ' par an, plafond ' + capOf('pel') + '. Un retrait clôt le plan.', 'CEL : taux révisé en même temps que le Livret A (environ deux tiers de celui-ci), plafond ' + capOf('cel') + ', argent disponible.', 'Ouverts depuis 2018, leurs intérêts sont imposés.'], go: [['Ajouter un PEL', 'add:pel'], ['Ajouter un CEL', 'add:cel']] },
    { k: 'cat', t: 'Comptes à terme et livrets bancaires', s: 'Taux libre fixé par la banque', p: ['Souvent un taux boosté quelques mois, puis bien plus bas : notez la date de fin dans la fiche pour ne pas l\'oublier.', 'Compte à terme : argent bloqué jusqu\'à l\'échéance, taux garanti. Intérêts imposés.'], go: [['Ajouter un compte à terme', 'add:cat'], ['Ajouter un livret bancaire', 'add:livret']] },
    { k: 'av', t: 'Assurance vie', s: 'Fonds en euros garanti et unités de compte', p: ['Le fonds en euros garantit le capital et rapporte un taux annoncé chaque année. Les unités de compte (fonds, ETF) ne sont pas garanties mais visent plus long terme.', 'Après 8 ans, les gains retirés bénéficient d\'un abattement annuel : Solde affiche cette horloge.', 'L\'argent reste disponible (rachat). Surveillez les frais sur versements et de gestion : Solde compte les frais de gestion du contrat dans vos frais annuels.'], go: [['Guide d\'ouverture', 'av']] },
    { k: 'pea', t: 'PEA', s: 'Actions et ETF européens, fiscalité douce après 5 ans', p: ['Plafond de ' + fmt(PEA_CAP).replace(',00', '') + ' de versements. Des ETF éligibles suivent aussi des indices mondiaux (S&P 500, MSCI World).', 'Après 5 ans, les gains ne paient plus d\'impôt sur le revenu, seulement les prélèvements sociaux. Avant 5 ans, un retrait clôt le plan dans la plupart des cas.', 'Dans Solde : versements nets, horloge des 5 ans, courbe, frais et performance dans « En chiffres ».'], go: [['Guide d\'ouverture', 'bg:PEA']] },
    { k: 'cto', t: 'Compte-titres', s: 'Tous les marchés, sans plafond', p: ['Actions, ETF et obligations du monde entier, sans limite de versement.', 'Dividendes et plus-values sont imposés l\'année où vous les touchez ou les réalisez.', 'Chez un courtier étranger (Trade Republic, Degiro…), le compte se déclare chaque année avec la déclaration de revenus : le guide vous le rappelle.'], go: [['Guide d\'ouverture', 'bg:Compte-titres']] },
    { k: 'per', t: 'PER', s: 'Épargne retraite', p: ['Les versements se déduisent du revenu imposable, dans une limite annuelle : plus votre taux d\'imposition est élevé, plus c\'est intéressant.', 'L\'argent est bloqué jusqu\'à la retraite, sauf exceptions (achat de la résidence principale, accidents de la vie). À la sortie, il est imposé.'], go: [['Guide d\'ouverture', 'bg:PER']] },
    { k: 'ps', t: 'Parts sociales', s: 'Le capital d\'une banque mutualiste', p: ['Crédit Agricole, Banque Populaire, Caisse d\'Épargne, Crédit Mutuel : vous devenez sociétaire.', 'Rémunération votée chaque année en assemblée générale et versée une fois par an. Les parts ne sont pas cotées : remboursées à leur valeur d\'achat, parfois avec un délai.', 'Intérêts imposés.'], go: [['Guide d\'ouverture', 'parts']] }
  ].concat(colOn() ? [{ k: 'col', t: 'Collections', s: 'Cartes et objets, à part du reste', p: ['Valeur importée de ZebraDex et comparée aux prix Cardmarket et TCGPlayer.', 'Comptée dans le patrimoine, jamais dans le reste à vivre : une valeur estimée n\'est pas de l\'argent disponible.'], go: [['Ouvrir les collections', 'col']] }] : []);
}
function helpPage() {
  const item = (x, grp) => { const open = ui.help === grp + x.k; return `<div class="help-it${open ? ' open' : ''}"><button class="row" data-a="helpOpen" data-v="${grp + x.k}" aria-expanded="${open}" style="min-height:58px"><span class="grow">${esc(x.t)}${x.s ? `<span class="sub">${esc(x.s)}</span>` : ''}</span><span class="mut help-chev">›</span></button>${open ? `<div class="help-body"><ul>${x.p.map(t => `<li>${esc(t)}</li>`).join('')}</ul><div style="display:flex;gap:8px;flex-wrap:wrap">${(x.go || []).map(([l, v], n) => `<button class="btn${n ? '' : ' pri'}" data-a="helpGo" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div></div>` : ''}</div>`; };
  return demoHelp() + `<section><h2>Guides interactifs</h2><div class="mut" style="font-size:12.5px">L'app vous montre chaque élément de l'écran, étape par étape.</div>${cdOn() ? '' : '<button class="row" data-a="replayTour" style="min-height:56px;gap:12px"><span class="g-ico">▶</span><span class="grow">Accueil et reste à vivre<span class="sub">8 étapes</span></span><span class="mut">›</span></button>'}${Object.entries(GUIDES).filter(([, G]) => cdOn() ? !G.sans : !G.cd).map(([k, G]) => `<button class="row" data-a="guideStart" data-v="${k}" style="min-height:56px;gap:12px"><span class="g-ico">▶</span><span class="grow">${esc(G.t)}<span class="sub">${esc(G.d)} · ${G.steps.length} étapes</span></span><span class="mut">›</span></button>`).join('')}<button class="row" data-a="showGuide" style="min-height:52px"><span class="grow">Réafficher « Pour bien démarrer »<span class="sub">Les premiers réglages, sur l'accueil</span></span><span class="mut">›</span></button></section>
<section><h2>Guides d'ouverture</h2><div class="mut" style="font-size:12.5px">Pas à pas : choisir la banque ou le courtier, puis tout renseigner d'un coup.</div><div class="help-chips">${[['PEA', 'bg:PEA'], ['Compte-titres', 'bg:Compte-titres'], ['PER', 'bg:PER'], ['Assurance vie', 'av'], ['Parts sociales', 'parts']].map(([l, v]) => `<button class="btn" data-a="helpGo" data-v="${v}">${l}</button>`).join('')}</div></section>
<section><h2>Par placement</h2>${helpAssets().map(x => item(x, 'a:')).join('')}</section>
<section><h2>Fonctionnalités</h2>${HELP_FEATS.filter(x => !x.pre || (SY_ON && syPre())).map(x => item(x, 'f:')).join('')}</section>
<div class="mut" style="font-size:12px">Repères généraux, à vérifier selon votre situation ; les taux et plafonds affichés sont ceux connus de l'app.</div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  helpOpen: v => { ui.help = ui.help === v ? '' : v; },
  helpGo: v => { const [k, x] = v.split(':'), y = v.slice(k.length + 1);
    if (k === 'sub') return A.sub(y);
    if (k === 'view') { ui.tab = 'home'; ui.sub = ''; ui.view = y; window.scrollTo(0, 0); return; }
    if (k === 'demo') return demo ? A.demoQuit() : A.demoStart();
    if (k === 'tab') return A.tab(y);
    if (k === 'add') { ui.tab = 'savings'; ui.sub = ''; A.newSaving(); ui.form.type = y; return; }
    if (k === 'bg') { openBg(null); A.bgKind(y); return; }
    if (k === 'av') { openAv(null); return; }
    if (k === 'parts') { openParts(null); return; }
    if (k === 'move') return A.moveNew('');
    if (k === 'prog') return A.progOpen();
    if (k === 'carte') return A.cardSetOpen();
    if (k === 'rapport') return A.rpOpen('help');
    if (k === 'wif') { ui.tab = 'home'; ui.view = null; ui.sub = ''; return A.wifOpen(); }
    if (k === 'proj') { ui.tab = 'savings'; ui.sub = ''; ui.view = null; return A.projNew(); }
    if (k === 'tour') return A.replayTour();
    if (k === 'col') return A.openCollect(); }
});
