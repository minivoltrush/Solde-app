/* Aide · guides pas à pas des écrans les plus riches (GUIDES). Données et gestes de chaque étape.
   cd : seulement avec la carte à débit différé ; sans : sans elle (il n'y a plus de solde à recopier) ; on() : seulement si c'est vrai ; first : il part tout
   seul la première fois (guideFirst), à l'étape marquée « first ». Étapes utilisables (use, tap, f, done) : voir guides-pas-a-pas.js.
   Dépend de : ui, les écrans guidés. */
/* ---------- Guides interactifs : visites pas à pas des écrans les plus riches ----------
   Chaque étape vise un élément de l'écran (sélecteur ou fonction) ; une étape dont l'élément n'existe pas est sautée. */
const gq = s => typeof s === 'function' ? s() : document.querySelector(s);
const gH2 = (txt, root) => { const h = [...(root || document).querySelectorAll('h2')].find(x => x.textContent.trim().startsWith(txt)); return h ? (h.closest('section') || h) : null; };
const gLab = id => { const i = document.getElementById(id); return i && i.closest('label'); };
/* le livret proposé d'office pour une poche : son rang */
const gdPot = () => String((S.savings || []).findIndex(a => a.id === E.potHome(S, T())));
/* la dernière échéance ajoutée pendant le guide, et ce qu'elle change : le grand chiffre avant, puis après */
const gdRav = () => ravNow(E.summary(S, T())).v;
/* l'échéance du guide peut-elle s'enregistrer ? « Suivant » l'enregistre alors ; sinon il passe à la suite, sans rien ajouter */
const gdPret = () => ui.sheet === 'op' && parse(ui.form.amount) > 0 && !!String(ui.form.label || '').trim() && !!formShape(ui.form);
function gdEffet() {
  const r = S.monthly[S.monthly.length - 1], a = ui.guide.rav, b = gdRav(); if (!r || a == null || S.monthly.length <= ui.guide.n) return 'Toute échéance ajoutée en est retirée d\'avance. Plus vous en notez, plus ce chiffre est juste.';
  return a === b ? r.label + ' tombe après votre paie\u00a0: cette échéance comptera à ce moment-là.' : 'Avant\u00a0: ' + money(a) + '. Avec cette échéance\u00a0: ' + money(b) + '. Chacune que vous ajoutez rend ce chiffre plus juste.';
}
const GUIDES = {
  /* premier pas de « Pour bien démarrer » (accueil) : le chemin vers l'Aide, montré plutôt que dit */
  aide: { t: 'Où est l\'aide', d: 'La roue, puis « Aide »', doux: 1, go: () => { ui.tab = 'home'; ui.view = null; ui.sub = ''; ui.sheet = null; ui.flash = ''; window.scrollTo(0, 0); },
    steps: [
      { s: '.tb-set', use: 1, prep: () => { GUIDES.aide.go(); }, done: () => ui.tab === 'settings', t: 'La roue ouvre les réglages', x: 'Elle est en haut à droite, dans chaque onglet. Touchez-la.' },
      { s: 'main [data-a=sub][data-v=help]', use: 1, prep: () => { if (ui.tab !== 'settings' || ui.sub) A.tab('settings'); }, done: () => ui.sub === 'help', t: 'L\'aide est ici', x: 'En bas de cette page. Touchez-la.' },
      { s: '.hq', prep: () => { if (ui.sub !== 'help' || ui.hp) A.sub('help'); }, ok: 'Compris', t: 'Tapez un mot, elle répond', x: '« livret », « voyage », « loyer »… Plus bas, tous les sujets\u00a0; beaucoup vous montrent le geste sur l\'écran.' }] },
  /* part à la fin du premier lancement (premier-lancement.js), et reste dans l'Aide : ajouter une échéance à sa vraie place, voir ce qu'elle change, savoir où elle est.
     « Suivant » est à chaque étape, remplie ou non : on peut le parcourir juste pour voir */
  echeance: { t: 'Ajouter une échéance', d: 'Loyer, abonnement : où, comment, et ce que ça change', sans: 1, doux: 1, later: 'Plus tard', ph: ['Où l\'ajouter', 'La remplir', 'Ce que ça change'], go: () => { ui.tab = 'home'; ui.view = null; ui.sub = ''; ui.sheet = null; ui.flash = ''; window.scrollTo(0, 0); }, end: () => { if (ui.sheet === 'op') ui.sheet = null; /* « Plus tard », en route : retour à l'écran, la feuille ne reste pas à moitié remplie */ },
    steps: [
      { p: 0, s: '.fab[data-a=newExtra]', use: 1, prep: () => { ui.sheet = null; ui.tab = 'home'; ui.view = null; ui.sub = ''; }, done: () => ui.sheet === 'op', t: 'Ajoutons une échéance', x: 'Loyer, abonnement, assurance\u00a0: ce qui part chaque mois s\'ajoute avec +.' },
      { p: 1, s: '.sheet .op-q', id: 'f-label', use: 1, pick: 'tpl', prep: () => { if (ui.sheet !== 'op' || ui.form.id) A.newRule(); A.opKind('rule'); ui.guide.rav = gdRav(); ui.guide.n = S.monthly.length; }, t: 'C\'est quoi ?', x: 'Touchez un exemple, ou écrivez son nom.' },
      { p: 1, s: '.sheet .amount', f: '#f-amount', use: 1, t: 'Combien ?', x: 'À peu près suffit, ça se corrige.' },
      { p: 1, s: '.sheet .dg', id: 'day', use: 1, pick: 'day', t: 'Quel jour ?', x: 'Celui où elle quitte votre compte.' },
      { p: 1, s: '.sheet .dg[aria-label^="Mois de"]', id: 'mk', use: 1, pick: 'mk', t: 'Quel mois ?', x: 'Elle ne tombe pas tous les mois. La prochaine, c\'est quand ?' },
      { p: 1, s: '.sheet [data-a=saveOp]', use: 1, done: () => ui.sheet !== 'op', nx: () => { if (gdPret()) A.saveOp(); }, t: 'Enregistrez', x: 'Elle sera comptée à chaque fois, sans rien refaire.', y: () => gdPret() ? 'Elle sera comptée à chaque fois, sans rien refaire.' : 'Ce bouton l\'ajoute. Juste pour voir\u00a0? «\u00a0Suivant\u00a0» continue sans rien ajouter.' },
      { p: 2, s: '#c-rav', prep: () => { GUIDES.echeance.go(); ui.guide.lo = ui.guide.k; }, t: 'Votre reste à vivre', x: 'Plus vous notez d\'échéances, plus ce chiffre est juste.', y: gdEffet },
      { p: 2, s: '.bu-r[data-v=monthly]', prep: () => { ui.sheet = null; ui.tab = 'budget'; ui.view = null; ui.sub = ''; }, t: 'Toutes sont rangées ici', x: 'Budget, puis « Chaque mois » : pour les voir, en changer une ou l\'arrêter.' },
      { p: 2, s: 'button[data-a=openUpdate]', prep: () => { GUIDES.echeance.go(); }, ok: 'C\'est parti', t: 'Et ensuite ?', x: 'Deux ou trois fois par semaine, recopiez ici le solde de votre banque. Solde en déduit vos vraies dépenses par jour.' }] },
  carte: { t: 'Carte à débit différé', d: 'Noter ses achats, le reste suit', cd: 1, go: () => { ui.tab = 'home'; ui.view = null; ui.sub = ''; ui.sheet = null; window.scrollTo(0, 0); },
    steps: [
      { s: '.cd-t [data-a=buyNew]', t: 'Noter un achat', x: 'Après chaque paiement par carte, touchez ce bouton et tapez le montant. C\'est tout. Un achat prévu dans quelques jours se note de la même façon : choisissez son jour.' },
      { s: '.cd-l', t: 'Ce qui sera débité', x: 'Le total de vos achats, et le jour où votre banque le prélèvera. Touchez cette ligne pour revoir vos achats ou en corriger un.' },
      { s: '[data-a=weekOpen]', t: 'À dépenser cette semaine', x: 'Ce qu\'il reste de votre budget de la semaine. Chaque achat noté s\'en retire.' },
      { s: '#c-rav', t: 'Votre reste à vivre', x: 'Ce que vous pouvez encore dépenser avant le débit. Vos achats et vos opérations prévues sont déjà retirés.' },
      { s: '.cd-t [data-a=openUpdate]', t: 'Mettre à jour', x: 'De temps en temps : cochez ce qui est passé sur le compte, puis enregistrez. Il n\'y a aucun solde à taper.' }] },
  update: { t: 'Mettre à jour ses soldes', sans: 1, d: 'Le geste qui garde tout juste', go: () => { ui.tab = 'home'; ui.view = null; ui.sub = ''; ui.sheet = null; window.scrollTo(0, 0); }, end: () => { if (ui.sheet === 'update') ui.sheet = null; },
    steps: [
      { s: 'button[data-a=openUpdate]', t: 'Mettre à jour', x: 'Quand vous consultez vos banques, recopiez ici leurs soldes. Tout le reste se recalcule à partir de ces vrais chiffres.' },
      { s: () => { const i = document.querySelector('.sheet input[data-in=bal]'); return i ? i.closest('div[style*="padding:8px 0 4px"]') || i : null; }, t: 'Un solde par banque', x: 'Le solde affiché par votre banque, maintenant. L\'écart avec l\'estimation de l\'app s\'affiche à côté.', prep: () => { A.openUpdate(); } },
      { s: () => { const b = [...document.querySelectorAll('.sheet strong')].find(x => /passées \?/.test(x.textContent)); return b; }, t: 'Opérations passées ?', x: 'Décochez ce qui n\'apparaît pas encore sur votre compte : l\'opération sera comptée quand elle passera, sans faux écart.' },
      { s: () => [...document.querySelectorAll('.sheet strong')].find(x => /en avance/.test(x.textContent)), t: 'Passées en avance', x: 'Cochez une opération déjà débitée avant sa date, pour ne pas la compter deux fois.' },
      { s: '.sheet [data-a=saveUpdate]', t: 'Enregistrer', x: 'Chaque mise à jour devient un point de l\'historique des soldes. Deux ou trois par semaine suffisent pour que l\'app apprenne votre vraie dépense.' }] },
  hist: { t: 'Historique des soldes', sans: 1, d: 'Réel contre attendu, écarts, statistiques', go: () => { ui.tab = 'settings'; ui.sub = 'hist'; ui.view = null; ui.hview = ''; ui.hf = 'all'; ui.hfb = ''; ui.hsel = null; ui.hy = null; ui.hopen = ui.hall = null; window.scrollTo(0, 0); }, end: () => { ui.hview = ''; },
    steps: [
      { s: () => gH2('Réel et attendu'), prep: () => { ui.hview = ''; }, t: 'L\'idée générale', x: 'Chaque mise à jour est un relevé. Entre deux relevés, l\'app compare ce qui s\'est passé à ce qui était attendu. La courbe montre votre solde réel, le trait gris ce qui était attendu, en € ou en %. Glissez le doigt pour lire, touchez un point pour l\'ouvrir.' },
      { s: '.hx-3', t: 'En trois chiffres', x: 'Pour la période choisie : la part des jours à 10 € près et l\'écart moyen par jour de saisie. Puis votre rythme de mises à jour.', prep: () => { ui.hsel = null; } },
      { s: '.hl button.row', t: 'Le journal', x: 'Rangé par paie, une ligne par mise à jour. Le montant à droite est l\'écart depuis la précédente\u00a0: gris sous 10 € (dans le prévu), rouge pour un dépassement, vert pour une marge.', prep: () => { ui.hsel = null; } },
      { s: '.hl-calc-box', t: 'Le calcul', x: 'Variation réelle, moins les opérations passées (loyer, abonnements…), moins le quotidien attendu, réparti sur vos heures actives : la nuit ne coûte rien. Ce qui reste, c\'est l\'écart : un dépassement s\'il est négatif, une marge s\'il est positif.', prep: () => { const c = hChain().filter(x => x.tot != null).pop(); ui.hsel = c ? c.k : null; } },
      { s: '.hl.open .ed-btn', t: 'Le crayon', x: 'Une note, une dépense exceptionnelle (visible, mais hors calcul de votre quotidien) ou une erreur de saisie : tout se règle ici, rarement.' },
      { s: '[data-a=histTri]', t: 'Filtrer', x: 'Une année, les écarts inhabituels ou de plus de 20 €, les notes, et l\'export vers un tableur.', prep: () => { ui.hsel = null; } },
      { s: '[data-a=histView][data-v=stats]', t: 'Statistiques détaillées', x: 'Les statistiques plus fines sont rangées ici : dépense réelle, semaines, mois, régularité, banques, ponctualité.', prep: () => { ui.hview = ''; } },
      { s: () => gH2('Statistiques'), prep: () => { ui.hview = 'stats'; }, t: 'Statistiques', x: 'Votre vraie dépense par jour sur 30 jours, sa tendance, sa régularité, l\'historique semaine par semaine et le bilan par mois.' },
      { s: '#h-pace', t: 'À votre rythme réel', x: 'Ce qu\'il vous resterait la veille de la paie en continuant comme ces 21 derniers jours. Un bouton aligne la dépense prévue sur la réalité.' },
      { s: () => gH2('Régularité'), t: 'Régularité', x: 'Un carré par jour sur 12 semaines : vert dans le prévu (à 10 € près), rouge un dépassement, bleu une marge. Touchez un carré pour ouvrir le jour.' },
      { s: () => gH2('Ponctualité'), t: 'Ponctualité', x: 'Les prélèvements qui passent souvent plus tard ou plus tôt que prévu, avec une proposition de nouvelle date.' },
      { s: () => gH2('Méthode'), prep: () => { ui.hview = ''; }, t: 'La méthode', x: 'La formule en une phrase, et vos heures actives : réglez-les si vos journées commencent ou finissent autrement.' }] },
  savings: { t: 'Épargne', d: 'Livrets, intérêts, rendement réel', go: () => { ui.tab = 'savings'; ui.view = null; ui.sub = ''; ui.sheet = null; window.scrollTo(0, 0); }, end: () => { if (ui.sheet === 'sdetail') ui.sheet = null; },
    steps: [
      { s: '.bleed.blue', t: 'Votre épargne', x: 'Le total de vos livrets, les intérêts de l\'année et ce qui est déjà acquis. L\'épargne n\'entre jamais dans le reste à vivre.' },
      { s: () => gH2('Tous les livrets'), t: 'L\'année en courbe', x: 'Le solde cumulé de vos livrets et, dessous, les intérêts qui s\'accumulent quinzaine par quinzaine. Glissez le doigt pour lire une date.' },
      { s: () => gH2('Rendement réel'), t: 'Rendement réel', x: 'Vos taux face à l\'inflation (chiffre officiel mis à jour chaque semaine) : ce que votre épargne gagne vraiment en pouvoir d\'achat.' },
      { s: () => gH2('Mouvements') || document.querySelector('main [data-a=moveNew]'), t: 'Virements', x: 'Vos virements entre comptes courants, livrets et comptes de Bourse : immédiats ou programmés, jamais comptés comme une dépense. L\'app prévient si un livret est plein ou si un retrait pose problème.' },
      { s: 'button.row[data-a=openSaving]', t: 'Un livret', x: 'Chaque ligne : solde, taux, plafond et intérêts de l\'année. Touchez-la pour le détail.' },
      { s: () => gH2('Taux', document.querySelector('.sheet')), t: 'Le détail', x: 'Plus haut, ses opérations. Ici, son taux, mis à jour avec l\'app quand il change ; dessous, les intérêts quinzaine par quinzaine, comptés comme votre banque.', prep: () => { if ((S.savings || []).length) A.openSaving(0); } }] },
  poche: { t: 'Une poche', d: 'Garder une part d\'un livret pour un achat', sans: 1, first: 1, on: () => potOn() && !!E.potHome(S, T()), go: () => { ui.tab = 'savings'; ui.view = null; ui.sub = ''; ui.bd = null; ui.sheet = null; window.scrollTo(0, 0); },
    steps: [
      { s: () => document.querySelector(`button.row[data-a=openSaving][data-v="${gdPot()}"]`), use: 1, prep: () => { ui.sheet = null; }, done: () => ui.sheet === 'sdetail', t: 'Tout part d\'un livret', x: 'Une poche est une part de ce livret, gardée pour un achat. Touchez votre livret.' },
      { s: '.sheet [data-a=potNew]', use: 1, prep: () => { if (ui.sheet !== 'sdetail') A.openSaving(gdPot()); }, done: () => ui.sheet === 'potnew', t: 'Créer une poche', x: 'Touchez ici. Un livret peut en avoir plusieurs, une par achat.' },
      { s: '.sheet .pk-s', use: 1, prep: () => { if (ui.sheet !== 'potnew') A.potNew(''); }, t: 'Un achat, ou un objectif ?', x: 'Une poche ne garde qu\'une part du livret, pour une chose à acheter. Pour faire grandir toute une somme, touchez « Objectif d\'épargne ».' },
      { s: '#pn-n', f: '#pn-n', use: 1, first: 1, prep: () => { if (ui.sheet !== 'potnew') A.potNew(''); }, t: 'Son nom', x: 'Écrivez ce que vous voulez acheter, par exemple « PC » ou « Vélo ». L\'émoji suit le nom ; touchez-le ensuite pour en changer.' },
      { s: '.sheet .wi-pr', f: '#pn-a', use: 1, t: 'Son prix', x: 'Même approximatif : la poche est pleine quand elle y arrive. Il se corrige plus tard.' },
      { s: '#pn-l', use: 1, t: 'Son livret', x: 'L\'argent reste sur ce livret, avec ses intérêts. La poche dit seulement à quoi il servira.' },
      { s: () => { const i = document.getElementById('pn-i'); return i && i.closest('.lvp-d'); }, id: 'pn-i', f: '#pn-i', use: 1, t: 'Déjà de côté ?', x: 'Une part du livret est déjà pour cet achat ? Écrivez combien. Sinon, laissez vide.' },
      { s: '.sheet [data-a=potSave]', use: 1, tap: 1, done: () => ui.sheet !== 'potnew', t: 'Ajouter', x: 'Touchez ce bouton : la poche est créée.' },
      { s: '.sheet .lvp-w', prep: () => { ui.guide.lo = ui.guide.k; }, t: 'Votre poche', x: 'Ce qu\'il manque encore, et le jour où la somme sera là quand des versements sont prévus.' },
      { s: '.sheet [data-a=potPay]', t: 'La remplir', x: '« Verser » y met de l\'argent. Dans tout virement vers ce livret, vous choisissez aussi : juste le livret, ou une de ses poches.' },
      { s: '.sheet [data-a=potBuy]', t: 'Le jour de l\'achat', x: '« C\'est acheté » ferme la poche et note le retour de l\'argent sur votre compte.' }] },
  projet: { t: 'Un projet d\'épargne', d: 'Un objectif, suivi sur vos livrets', first: 1, on: () => (S.savings || []).length > 0, go: () => { ui.tab = 'savings'; ui.view = null; ui.sub = ''; ui.bd = null; ui.sheet = null; window.scrollTo(0, 0); },
    steps: [
      { s: 'main [data-a=projNew]', use: 1, prep: () => { ui.sheet = null; }, done: () => ui.sheet === 'pjkind' || ui.sheet === 'proj', t: 'Tout projet commence ici', x: 'Une somme à faire grandir, ou une chose à acheter. Touchez ici.' },
      { s: '.sheet .pk-c[data-v=sav]', use: 1, prep: () => { if (ui.sheet === 'proj') ui.sheet = 'pjkind'; else if (ui.sheet !== 'pjkind') A.projNew(); }, done: () => ui.sheet === 'proj', t: 'Un objectif d\'épargne', x: 'Il compte tout l\'argent des livrets choisis ; un achat n\'en garde qu\'une part. Touchez cette carte.' },
      { s: () => gLab('pj-name'), f: '#pj-name', use: 1, first: 1, prep: () => { if (ui.sheet === 'proj') return; if (ui.sheet !== 'pjkind') A.projNew(); A.pjTo('sav'); }, t: 'Son nom', x: 'Écrivez à quoi servira cet argent.' },
      { s: () => { const i = document.getElementById('pj-goal'); return i && i.closest('.amount'); }, f: '#pj-goal', use: 1, t: 'L\'objectif', x: 'La somme à atteindre.' },
      { s: () => { const b = document.querySelector('.sheet [data-a=projAcc]'); return b && b.parentElement; }, id: 'pj-accts', use: 1, t: 'Les livrets comptés', x: 'Touchez ceux dont l\'argent compte pour ce projet. Un livret compte en entier, et peut servir à plusieurs projets.' },
      { s: () => gLab('pj-date'), id: 'pj-date', use: 1, t: 'Une date, si vous en avez une', x: 'Avec une date, l\'app calcule ce qu\'il faut verser chaque mois. Sans date, elle dit quand vos versements prévus l\'atteindront.' },
      { s: '.sheet [data-a=projSave]', use: 1, tap: 1, done: () => ui.sheet !== 'proj', t: 'Enregistrer', x: 'Touchez ce bouton : le projet est créé.' },
      { s: () => [...document.querySelectorAll('main .prj')].pop(), prep: () => { ui.guide.lo = ui.guide.k; }, t: 'Votre projet', x: 'La barre montre ce qui est déjà là, puis un trait par versement prévu. Pour le modifier, touchez-le.' }] },
  invest: { t: 'Bourse', d: 'Comptes, lignes, ordres, analyses', go: () => { ui.tab = 'invest'; ui.view = null; ui.sub = ''; ui.sheet = null; window.scrollTo(0, 0); },
    steps: [
      { s: '.bleed.blue', t: 'Votre portefeuille', x: 'La valeur de tous vos comptes, la plus-value depuis l\'achat et la variation du jour. Cours différés d\'environ 15 minutes.' },
      { s: '.od-nx', t: 'Prochain achat', x: 'Ce que votre prochain versement vers la Bourse achètera, et quand. Touchez pour le détail ou pour le changer. Le jour venu, l\'ordre à valider prend sa place, en haut de la page.' },
      { s: () => gH2('Évolution'), t: 'Évolution', x: 'La valeur dans le temps, d\'après vos ordres datés, face à ce que vous avez versé, en pointillés. Choisissez la période et filtrez par compte.' },
      { s: 'button[data-a=openAcct]', t: 'Un compte', x: 'Chaque enveloppe (PEA, compte-titres, PER…) avec sa banque, ses règles (horloge des 5 ans, versements, espèces) et sa plus-value. Touchez-la pour sa fiche.' },
      { s: 'button.row[data-a=openDetail]', t: 'Une ligne', x: 'Un titre : quantité, cours, plus-value et variation du jour. Touchez-le pour sa courbe, ce que chaque achat a rapporté, et une alerte de cours.' },
      { s: () => gH2('Répartition'), t: 'Répartition', x: 'Le poids de chaque ligne dans le portefeuille.' },
      { s: () => gH2('Ordres'), t: 'Ordres', x: 'Chaque achat ou vente avec ses frais : c\'est la base du prix de revient, de la plus-value et des versements par compte.' },
      { s: '.ai-card', t: 'Claude', x: 'Si l\'IA est active : l\'évolution de vos lignes expliquée, ou un avis sur votre répartition.' },
      { s: '[data-a=openStats]', t: 'En chiffres', x: 'La page d\'analyse : performance réelle (TRI), frais annuels, exposition, fiscalité et projection.' },
      { s: '.wz-entry[data-a=bgOpenNew]', t: 'Ouvrir un compte', x: 'Le guide pas à pas : choisir le courtier, puis tout renseigner d\'un coup.' }] },
  patri: { t: 'Patrimoine', d: 'Tout ce que vous possédez', go: () => { ui.tab = 'home'; ui.view = 'patri'; ui.sub = ''; ui.sheet = null; window.scrollTo(0, 0); },
    steps: [
      { s: 'main .num', t: 'Votre patrimoine', x: 'Comptes, livrets, Bourse et collection additionnés, avec la variation sur la période et sur 30 jours. À droite, l\'âge des cours de la Bourse.' },
      { s: 'main .scrub', t: 'La courbe', x: 'Chaque couleur est un type de placement. Glissez le doigt pour lire la composition à une date ; touchez une couleur, ou une ligne de la répartition, pour l\'isoler.' },
      { s: () => gH2('Répartition'), t: 'Répartition', x: 'Le détail par compte, livret et enveloppe, avec les plus-values latentes.' },
      { s: () => gH2('Disponibilité'), t: 'Disponibilité', x: 'Ce qui est mobilisable tout de suite contre ce qui est investi, et les plus-values comprises dans le total.' },
      { s: '[data-a=patriOpen]', t: 'Vos couleurs', x: 'Couleurs, repères et inclusion des comptes courants : la présentation se règle ici.' }] }
};
