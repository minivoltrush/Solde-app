/* Réglages · la liste des réglages, ouverte par le bouton « Réglages de l'app » de Budget ou la roue de l'accueil, d'Épargne et de Bourse (setBtn), et toutes les sous-pages (settings), celles de l'onglet Budget comprises
   (ui.tab = 'settings', ui.sub).
   Dépend de : presque tous les domaines (résumés des catégories, pages Historique, IA, Aide), PAGES, backLink (socle/navigation.js). */
/* interrupteur d'une ligne de réglage (libellé, data-ch, état, sous-titre, attributs) */
const setSw = (label, a, on, sub, extra) => `<label class="row"><span class="grow">${label}${sub ? `<span class="sub">${sub}</span>` : ''}</span><input class="sw" type="checkbox" role="switch" data-ch="${a}" ${on ? 'checked' : ''} ${extra || ''}></label>`;
function settings() {
  /* la liste : ce qui parle de l'app ; ce qui parle de votre argent est dans l'onglet Budget (BUDGET_SUBS, socle/navigation.js) */
  if (!ui.sub) {
    const n = S.notif, kinds = Object.keys(E.KINDS).filter(k => Object.assign({}, E.KINDS, n.kinds)[k] && (k !== 'car' || caRun().length) && (k !== 'recap' || S.settings.ticket)).length;
    const sub = {
      banks: S.banks.length + (S.banks.length > 1 ? ' banques · ' : ' banque · ') + money(E.total(S)),
      sync: () => { const L = syLinked(), ko = L.filter(({ a }) => (syStatus(a) || {}).c === 'ko').length; return !ebHint() ? 'Vos livrets mis à jour depuis la banque' : L.length ? L.length + ' livret' + (L.length > 1 ? 's' : '') + (ko ? ' · ' + ko + ' en échec' : ' · à jour') : 'Application enregistrée · aucun livret'; },
      calc: (S.settings.wkLine === 'ecart' ? 'Semaine : écart au prévu' : 'Semaine : budget disponible') + (S.daily.carry ? ' · reste gardé' : '') + ' · ' + hActW().join(' h–') + ' h',
      notif: n.on ? (n.weekly ? 'Le lundi' : 'Chaque jour') + ' à ' + n.hour + ' h' + (n.minute ? ' ' + String(n.minute).padStart(2, '0') : '') + ' · ' + kinds + ' types' : 'Désactivées',
      display: S.settings.hidden ? 'Montants masqués' : 'Montants visibles',
      ai: aiAvail() ? (aiHint() ? (S.settings.ai !== false && netOk('claude') ? AI_NAME + ' actif · clé sur ce téléphone' : 'Désactivée · clé sur ce téléphone') : 'Votre clé Claude, gardée sur ce téléphone') : 'Dans l\'app Android',
      options: () => { const L = [...['cascade', 'abos', 'flux', 'frise', 'bilan', 'compare', 'dort', 'aside', 'prog', 'envies', 'biens', 'fisc'].map(featOn), S.settings.names, S.settings.crop, S.settings.frais, S.settings.oled, S.settings.live, S.settings.ghost, S.settings.cone, S.settings.wkAmt !== false, S.settings.wkSep, S.settings.surplus, S.settings.marks, loOn(), caOn(), S.settings.inspect, colOn()].concat(BR && BR.setShareIn ? [!!S.settings.share] : []), k = L.filter(Boolean).length; return k ? k + ' activée' + (k > 1 ? 's' : '') + ' sur ' + L.length : 'À activer selon vos envies'; },
      collect: S.collect && S.collect.v ? money(S.collect.v) + (S.collect.src ? ' · ' + S.collect.src : '') : 'Cartes, objets : leur valeur dans le patrimoine',
      data: 'Exporter, importer, export pour une IA', net: () => netSub(), pc: () => mirRowSub(), help: 'Chercher, gestes courants, une page par sujet', log: 'Version ' + LOG[0][0] + ' · ' + LOG.length + ' mises à jour' };
    const on = { sync: syOn(), collect: colOn(), pc: mirAvail() }, beta = { sync: ' · BETA', collect: ' · BETA' };
    const GROUPS = [['Votre argent', ['banks', 'sync', 'calc']], ['L\'app', ['notif', 'display', 'ai', 'options', 'collect']], ['Données et aide', ['data', 'net', 'pc', 'help', 'log']]];
    const row = k => { const x = sub[k]; return `<button class="row" style="min-height:58px;gap:12px" data-a="sub" data-v="${k}">${icon(k)}<span class="grow" style="font-size:15px;font-weight:650">${PAGES[k]}${beta[k] || ''}<span class="sub" style="font-weight:400">${esc(typeof x === 'function' ? x() : x)}</span></span><span class="mut" aria-hidden="true" style="font-size:18px">›</span></button>`; };
    return `<main class="page"><div class="set-t">${backLink()}<button class="link" data-a="hide">${S.settings.hidden ? 'Afficher' : 'Masquer'} les montants</button></div><h1 style="margin-top:-12px">Réglages</h1>${GROUPS.map(([g, ks]) => `<section class="set-g"><h2>${g}</h2><div>${ks.filter(k => on[k] !== false).map(row).join('')}</div></section>`).join('')}<div class="mut" style="font-size:12px">Solde, version ${LOG[0][0]}.</div></main>`;
  }
  if (ui.sub === 'help') { const v = helpView(); if (v) return v; }
  const title = ui.sub === 'data' && ui.ri ? 'Reprendre le passé' : PAGES[ui.sub] + (ui.sub === 'collect' ? ' · BETA' : '');
  const page = { banks: pageBanks, monthly: pageMonthly, pay: pagePay, daily: pageDaily, notif: pageNotif, hour: pageHour, collect: pageCollect, trips: pageTrips, display: pageDisplay, hist: histPage, calc: pageCalc, ai: aiPage, help: helpPage, options: pageOptions, prog: pageProg, sync: pageSync, log: pageLog, net: pageNet, sit: sitPage, data: pageData, pc: pagePC }[ui.sub], body = page ? page() : '';
  const back = ui.sub === 'data' && ui.ri ? '<button class="link" data-a="riClose" style="align-self:flex-start">‹ Sauvegarde et export</button>' : ui.sub === 'monthly' && S.monthly.length ? `<div class="set-t">${backLink()}<button class="btn pri" data-a="newRule">Ajouter</button></div>` : backLink();
  return `<main class="page">${back}<div style="display:flex;align-items:center;gap:12px;margin-top:-12px">${icon(ui.sub === 'hour' ? 'notif' : ui.sub).replace('class="ico"', 'class="ico big"')}<h1>${title}</h1></div>${ui.sub === 'hist' ? `<button class="row" data-a="view" data-v="cycles"><span class="grow" style="font-weight:650">Fins de cycle<span class="sub" style="font-weight:400">prévu contre réel, d'après vos saisies</span></span><span class="mut">›</span></button>` : ''}${body}</main>`;
}
/* sous-page Réglages › Affichage */
function pageDisplay() {
  const sw = setSw;
  return `${sw('Masquer les montants', 'hidden', S.settings.hidden, 'Utile en public. Aussi en haut de la page Réglages.')}${BR && BR.lockAvailable ? sw('Verrouiller l\'app', 'lock', S.settings.lock, BR.lockAvailable() ? 'Empreinte ou code du téléphone à l\'ouverture et après 30 secondes en arrière-plan.' : 'Définissez d\'abord un verrouillage d\'écran sur le téléphone.', BR.lockAvailable() ? '' : 'disabled') : ''}${sw('Logos des banques · BETA', 'logos', S.settings.logos && !netHas('logos'), (netAll() ? 'Rien de nouveau n\'est téléchargé : tout est coupé dans Accès à Internet. ' : '') + 'Le téléphone télécharge l\'icône du site de chaque banque (ou via Google, DuckDuckGo), puis la garde en mémoire. Sans icône nette : pastille aux couleurs de la banque. Désactivé : aucun visuel.', netAll() ? 'disabled' : '')}${sw('Rendement réel des livrets', 'realOn', S.settings.real, 'Vos intérêts face à l\'inflation, dans l\'onglet Épargne.')}${S.settings.real ? `<label class="lab" for="infl">Inflation sur un an (%)<input id="infl" class="in" inputmode="decimal" value="${S.settings.infl == null ? '' : num(S.settings.infl, 1)}" placeholder="${num(inflNow(), 1)} (auto)" data-ch="infl"></label><div class="mut" style="font-size:12px">Vide : chiffre officiel mis à jour chaque semaine (${inflSrc()}, ${num(S.settings.inflAuto ? S.settings.inflAuto.v : INFL, 1)} %).</div>` : ''}<button class="row" data-a="sub" data-v="help"><span class="grow">Visite guidée et aide</span><span class="mut">›</span></button>`;
}
/* sous-page Réglages › Fonctions optionnelles */
/* Modèles de fonctions : Simplifié (l'essentiel), Standard (les réglages d'origine), Avancé (toutes les grandes fonctions de l'app).
   Avancé contient tout, sauf ce qui se choisit une par une (FEAT_HORS) : l'apparence, les BETA, et ce qui est très particulier (carte à débit
   différé, collections, ticket de la semaine). Toute nouvelle fonction se range dans l'une des trois listes ; test/browser.py (modeles) le vérifie.
   Un modèle ne fait jamais disparaître ce qui est rempli (FEAT_KEEP) : une voiture suivie ou un logement loué restent en Standard et en Simplifié. */
const FEAT_STD = ['cascade', 'abos', 'flux', 'frise', 'bilan', 'compare', 'dort', 'aside', 'prog', 'envies', 'biens', 'fisc', 'wrap', 'annee', 'chute', 'vgPop', 'wkAmt'],
  FEAT_ADV = ['loc', 'car', 'cible', 'marks', 'ghost', 'cone', 'wkSep', 'calcBar', 'inspect'];
const FEAT_KEEP = [['prog', 'votre épargne programmée', () => E.progPlans(S, T()).length > 0], ['biens', 'vos biens et dettes', () => bdHas()], ['envies', 'vos poches', () => featIsOn('envies') && (S.pots || []).some(p => !p.done)],
  ['loc', 'vos locations', () => loHas()], ['car', 'votre voiture', () => caHas()], ['cible', 'votre cible en Bourse', () => tgOn() && S.invest.holdings.some(h => h.tgt > 0)], ['marks', 'vos dates marquantes', () => dqOn() && dqList().length > 0]];
const FEAT_MODELS = [
  ['simple', 'Simplifié', 'L\'essentiel, sans analyses ni conseils.'],
  ['std', 'Standard', 'Analyses et conseils compris.'],
  ['adv', 'Avancé', 'Toutes les grandes fonctions. En plus de Standard : locations, voiture et leasing, quoi acheter ce mois-ci, dates marquantes, repères de la courbe, calcul dans un montant et inspection.']];
const featModelOn = m => m === 'adv' ? FEAT_STD.concat(FEAT_ADV) : [...new Set((m === 'std' ? FEAT_STD : ['cascade']).concat(FEAT_KEEP.filter(([, , has]) => has()).map(([k]) => k)))];
/* le réglage lui-même, pas featOn : la carte à débit différé met des fonctions en veille sans y toucher */
const featIsOn = k => FEAT_STD.includes(k) ? S.settings[k] !== false : !!S.settings[k];
const featModel = () => (FEAT_MODELS.find(([m]) => { const on = featModelOn(m); return FEAT_STD.concat(FEAT_ADV).every(k => featIsOn(k) === on.includes(k)); }) || [null])[0];
/* ce que Simplifié et Standard gardent en plus, parce que c'est rempli */
function featKept(m) {
  const K = FEAT_KEEP.filter(([k]) => featIsOn(k) && (m === 'simple' || !FEAT_STD.includes(k))).map(x => x[1]); if (!K.length) return '';
  const s = K.length > 1 ? K.slice(0, -1).join(', ') + ' et ' + K[K.length - 1] : K[0]; return ' ' + s[0].toUpperCase() + s.slice(1) + (K.length > 1 || !/^votre/.test(s) ? ' restent.' : ' reste.');
}
function featModelsHTML() {
  const cur = featModel(), M = FEAT_MODELS.find(([m]) => m === cur);
  const d = M ? M[2] + (cur === 'adv' ? '' : featKept(cur)) : 'Personnalisé, d\'après vos choix ci-dessous.';
  return `<section><h2>Modèle${info('Un modèle allume ou coupe les fonctions d\'un seul geste ; chacune se règle ensuite ci-dessous. L\'apparence, les fonctions en test, les collections, le ticket de la semaine et la carte à débit différé se choisissent une par une : aucun modèle n\'y touche. Ce que vous avez déjà rempli ne disparaît jamais. Une fonction coupée disparaît de l\'app, sa carte en bas de Budget comprise ; elle se rallume ici.')}</h2><div class="segs" role="group" aria-label="Modèle de fonctions">${FEAT_MODELS.map(([m, l]) => `<button class="seg${cur === m ? ' on' : ''}" data-a="featModel" data-v="${m}" aria-pressed="${cur === m}">${l}</button>`).join('')}</div><div class="mut" style="font-size:13px;margin-top:8px">${esc(d)}</div></section>`;
}
Object.assign(A, {
  /* applique un modèle : chaque fonction d'usage allumée ou coupée, d'un seul geste (Annuler dans le bandeau) */
  featModel: v => {
    const M = FEAT_MODELS.find(([m]) => m === v); if (!M) return true;
    const on = featModelOn(v), n = E.copy(S); let c = 0;
    FEAT_STD.concat(FEAT_ADV).forEach(k => { if (featIsOn(k) !== on.includes(k)) c++; n.settings[k] = on.includes(k); });
    if (!c) return true;
    if (!on.includes('flux') && ui.view === 'flux') ui.view = null;
    commit(n, `Modèle ${M[1]} : ${c} fonction${c > 1 ? 's' : ''} changée${c > 1 ? 's' : ''}`); syncWidgets(); return true;
  }
});
/* Les fonctions, réunies quand elles vont ensemble : une ligne, une phrase, le détail dans l'info-bulle ; p : [clé, nom court, détail].
   Plusieurs clés : l'interrupteur coupe ou remet le groupe (CHG.featGrp), les pastilles règlent chacune. */
const FEATS = [
  ['Analyses', [
    ['Calcul du reste à vivre', 'Le « ? » de l\'accueil, pas à pas', [['cascade', '', 'Le « ? » à côté du reste à vivre ouvre le calcul en cascade, puis une case par jour jusqu\'à la paie.']]],
    ['Dépenses fixes', 'Vos abonnements et où va l\'argent', [
      ['abos', 'Abonnements', 'ce que chacun coûte sur un an, et ce que changerait son absence. Loyer et charges écartés.'],
      ['flux', 'Cash flow', 'de la paie au quotidien en un diagramme : mois type, ce cycle ou mois moyen.']], 'En bas de Budget › Chaque mois.'],
    ['Cycles de paie', 'Le bilan de chaque cycle, et leur comparaison', [
      ['bilan', 'Bilan', 'ce que le cycle a coûté et laissé, à la paie et dans Fins de cycle.'],
      ['compare', 'Comparaison', 'les courbes de vos cycles superposées, jour après jour.']]],
    ['Fiscalité', 'Ce qui est à déclarer, et les frais payés', [['fisc', '', 'Une ligne sur l\'accueil toute l\'année, dépliée au printemps : les cases de la déclaration, chaque enveloppe, les frais et le calendrier.']]],
    ['Frise du prévisionnel', 'La courbe à venir, et chaque somme à sa date', [['frise', '', 'En tête de Budget › Prévisionnel : la courbe du solde prévu, puis les sommes en attente et le moment où chacune compte.']]],
    ['Récap de fin de projet', 'S\'ouvre seul quand un voyage ou un projet se termine', [['vgPop', '', 'Une fois, à la première ouverture de l\'app après la fin : ce qu\'il a coûté, jour par jour. Coupé, le récap reste là : touchez le projet terminé, sur l\'accueil ou dans Budget › Prévisionnel.']]]]],
  ['Courbe de l\'accueil', [
    ['Semaines', 'Leur budget et leurs limites sur la courbe', [
      ['wkAmt', 'Budget', 'le budget de chaque semaine en bas de la courbe, celui en cours en gras.'],
      ['wkSep', 'Séparations', 'un pointillé à chaque lundi.']]],
    ['Repères', 'Votre avance, et la marge d\'erreur', [
      ['ghost', 'Fantôme', 'votre courbe si chaque jour depuis la paie avait coûté le montant prévu ; l\'étiquette dit votre avance ou votre retard.'],
      ['cone', 'Cône', 'la bande où votre solde sera 9 fois sur 10, d\'après vos écarts passés. Il faut 6 mises à jour.']]]]],
  ['Épargne et Bourse', [
    ['Conseils d\'épargne', 'Combien mettre de côté, et quand', [
      ['aside', 'Mettre de côté', 'sur l\'accueil, ce qui peut partir sur un livret sans descendre trop bas d\'ici la paie suivante.'],
      ['dort', 'Argent qui dort', 'ce que votre compte n\'utilise jamais, et où le placer.'],
      ['surplus', 'Surplus <span class="beta">BETA</span>', 'un cycle fini au-dessus de la prévision : la différence est proposée vers votre meilleur livret.']]],
    ['Épargne programmée', 'Un versement par mois, validé d\'un toucher', [['prog', '', 'Vers un livret ou la Bourse. Réglé dans Budget, compté dès aujourd\'hui, rappelé dans la notification le jour venu.']]],
    ['Poches d\'un livret', 'Une part gardée pour un achat', [['envies', '', 'Un nom, un prix : en versant sur un livret, vous dites si l\'argent va dans une poche, et l\'app dit quand la somme sera là. L\'argent reste sur le livret, et rien d\'autre ne change : ni son solde, ni votre reste à vivre. Dans la fiche d\'un livret.']]],
    ['Quoi acheter ce mois-ci', 'Combien de parts de chaque titre, selon votre cible', [['cible', '', 'Vous fixez la part voulue de chaque ligne d\'un compte ; à chaque versement, Solde compte les parts à acheter pour vous en rapprocher, sans rien vendre. Solde ne recommande aucun titre. En bas de la Bourse, sous Répartition.']]],
    ['Et si le marché chutait ?', 'Une crise étalée, et le temps pour rattraper la perte', [['chute', '', 'Dans la Bourse, la dernière des cartes à faire glisser, après vos lignes. Vous réglez la force de la crise, sa durée et le rendement ensuite : le temps pour rattraper la perte, en versant et sans rien verser. Rien n\'est enregistré.']]],
    ['Biens et dettes', 'Logement, véhicule, prêts : votre patrimoine net', [['biens', '', 'En bas de l\'Épargne : la valeur d\'un bien, ce qu\'il reste à payer, et ce qui est vraiment à vous. Chaque prêt se calcule seul, relié à son échéance de Chaque mois.']]],
    ['Vos locations', 'Des logements loués : loyers, prêts, impôt', [['loc', '', 'Pour chaque logement que vous louez, vide ou meublé, à votre nom, à plusieurs ou par une société : ce qu\'il vous laisse par mois une fois tout payé, sa rentabilité après impôt, ses prêts, et les cases à remplir. Un guide pose les questions une par une. Dans l\'Épargne, avec Biens et dettes.']]],
    ['Voiture et leasing', 'LOA, LLD, crédit ou comptant, comparés et suivis', [['car', '', 'Avant de signer : ce que chaque façon de payer une voiture vous coûte par mois, une fois tout compté. Après : les loyers qui restent, les kilomètres et la fin du contrat. Un guide pose les questions une par une. Dans l\'Épargne.']]],
    ['Dates marquantes', 'Un point sur la courbe du patrimoine', [['marks', '', 'Nouveau travail, déménagement, gros achat : un point discret sur la courbe, et votre rythme avant et depuis. Se note sous la courbe, dans Patrimoine.']]],
    ['Récaps en cartes', 'Votre semaine en Bourse, votre année', [
      ['wrap', 'Semaine', 'le vendredi après la clôture de Paris, en tête de Bourse.'],
      ['wrapPop', 'Ouverture automatique', 'le récap de la semaine s\'ouvre seul une fois, du vendredi soir au lundi.', 'wrap'],
      ['annee', 'Année', 'en décembre et janvier, dans Épargne et Patrimoine : patrimoine, voyages et projets, paies, dépenses, quotidien.']]]]],
  ['Apparence et outils', [
    ['Accueil détaillé', 'La courbe et le chiffre en disent plus', [
      ['names', 'Noms', 'les plus grosses opérations à venir, nommées au-dessus de la courbe.'],
      ['crop', 'Zoom', 'la paie sort du cadre quand elle écrase la courbe : les derniers jours du cycle redeviennent lisibles.'],
      ['frais', 'Fraîcheur', 'quatre jours après la dernière saisie, le reste à vivre perd ses centimes ; après une semaine, il devient hachuré.']], 'Sur l\'accueil.'],
    ['Mode sombre OLED', 'Fond noir intégral', [['oled', '', 'Économise la batterie des écrans OLED et repose les yeux le soir.']]],
    ['Chiffre vivant', 'Il s\'affine au fil du cycle', [['live', '', 'Le reste à vivre est large après la paie, puis s\'affine jusqu\'à la suivante ; le bleu de l\'app se ternit et vire à l\'orage au point bas.']]],
    ['Calculer dans un montant', 'Les touches + − × ÷ au-dessus du clavier', [['calcBar', '', 'Quand vous remplissez un montant : tapez 100 + 49,90, le résultat s\'affiche à côté et prend la place du calcul.']]],
    ['Mode inspection', 'Pour comprendre un écart', [['inspect', '', 'Écart par compte dans chaque saisie, journal des modifications de soldes, vérification de cohérence et rapprochement avec les opérations de la banque.']]],
    ['Ticket de la semaine', 'Votre semaine façon ticket de caisse', [['ticket', '', 'Ce qui est passé, vos soldes, et ce qui arrive la semaine suivante. Sur l\'accueil le dimanche et le lundi, dans la notification du dimanche, et en bas de Budget.']]],
    ['Collections Pokémon', 'Cartes et scellés, depuis ZebraDex', [['featCol', '', 'La valeur de vos cartes et scellés, importée de ZebraDex. Les versions propres aux collections finissent par P dans le journal.']]]]],
  ['En test', [
    ['Âge de votre argent <span class="beta">BETA</span>', 'Combien de jours il reste avant d\'être dépensé', [['age', '', 'D\'après vos mises à jour : à 30 jours, vous dépensez la paie précédente. Dans l\'historique des soldes.']]],
    ['Contenu de vos ETF <span class="beta">BETA</span>', 'Entreprises, pays et secteurs, en euros', [['xray', '', 'D\'après une table des grands indices embarquée dans l\'app : des ordres de grandeur. Sur la page Bourse.']]],
    ['Étaler une dépense <span class="beta">BETA</span>', 'Payée un jour, comptée sur plusieurs', [['etale', '', 'Grosses courses, plein, coiffeur : la dépense compte un peu chaque jour, sur une semaine, jusqu\'à deux. Depuis le bouton +, ou sous le budget de la semaine après une mise à jour qui dépasse. Vos soldes et le reste à vivre ne changent pas.']]],
    ['Capture de votre banque <span class="beta">BETA</span>', 'Partagée à Solde, elle prépare la mise à jour', [['share', '', 'Dans l\'app de votre banque, faites une capture d\'écran, puis « Partager » › Solde : Claude y lit le solde avec votre clé (l\'image part chez Anthropic) et la mise à jour s\'ouvre préremplie. Certaines banques interdisent les captures.']]]]],
  ['Cas particulier', [
    ['Carte à débit différé', 'Vos achats prélevés en une fois, chaque mois', [['carte', '', 'Vous notez vos achats au fil des jours. Leur total devient un seul prélèvement, à sa date, et le reste à vivre en tient compte tout de suite. Aucun solde à saisir.\nFins de cycle, poches des livrets et conseils d\'épargne se mettent en veille tant qu\'elle est active : ils comparent des soldes, qui ne suivent plus vos achats.']]]]]
];
const FEAT_OFF = ['carte', 'names', 'crop', 'frais', 'wkSep', 'ghost', 'cone', 'surplus', 'oled', 'live', 'inspect', 'age', 'xray', 'etale', 'sync', 'share', 'marks', 'cible', 'calcBar', 'loc', 'car', 'ticket'];   /* coupées tant qu'on ne les allume pas ; les autres : allumées sauf false */
const featVal = k => k === 'featCol' ? !!colOn() : FEAT_OFF.includes(k) ? !!S.settings[k] : S.settings[k] !== false;
/* Chercher une fonction : le moteur de l'Aide (calc/recherche.js) sur les lignes ci-dessus. Les mots que l'on taperait et que la ligne n'emploie
   pas viennent de la page d'Aide de la fonction (HELP_FEATS, kw), sinon d'ici. */
const FEAT_KW = { cascade: 'détail explication pourquoi addition point d\'interrogation', compare: 'comparer superposer mois précédent', frise: 'futur chronologie dates calendrier', vgPop: 'vacances résumé film', wkAmt: 'hebdomadaire montant', wkSep: 'trait ligne', ghost: 'retard comparaison', cone: 'incertitude probabilité',
  dort: 'livret placer réveiller inutilisé', surplus: 'excédent reste', wrapPop: 'popup fenêtre', names: 'étiquette libellé', crop: 'agrandir échelle', frais: 'ancien vieux flou', oled: 'dark nuit thème écran', live: 'animation couleur épaisseur', calcBar: 'calculatrice addition soustraction signe', featCol: 'pokemon carte booster display jeu', age: 'ancienneté durée' };
const featTxt = l => l.replace(/ <.*/, ''), featHere = g => g[2][0][0] === 'share' ? !!(BR && BR.setShareIn) : g[2][0][0] !== 'featCol' || !plOn();
let featIx = null; /* l'index, fait une fois : les lignes ne changent pas en cours de route */
function featFind(q) {
  if (!featIx) featIx = E.finder([].concat(...FEATS.map(([, L], a) => L.map((g, b) => ({ g, gi: a + '.' + b, t: featTxt(g[0]), s: g[1], kw: g[2].map(([k]) => FEAT_KW[k] || (HELP_FEATS.find(x => x.k === k) || {}).kw || '').join(' '), p: g[2].map(([, n, d]) => n ? [featTxt(n), d] : d) })))).concat({ sync: 1, t: 'Synchro bancaire', s: 'En pause', kw: 'banque connexion automatique relevé' }));
  return featIx.find(q, 40).filter(r => r.p.sync || featHere(r.p.g));
}
/* une ligne : titre et info-bulle, phrase, interrupteur ; dessous, les pastilles du groupe s'il est allumé. hit : trouvée par la recherche, {
   q : ce qui est cherché, montré en bleu, cut : la phrase qui y répond, à la place du sous-titre } */
function featRow([l0, sub0, P0, where], gi, hit) {
  const l = hit ? helpTx(featTxt(l0), hit.q) + l0.slice(featTxt(l0).length) : l0, sub = hit ? helpTx(hit.cut || sub0, hit.q) : sub0;
  /* en veille avec la carte à débit différé : la ligne le dit, le réglage reste */
  const zz = cdOn(), P = zz ? P0.filter(([k]) => !CD_OFF.has(k)) : P0; if (!P.length) return `<div class="ft" style="opacity:.5"><div class="ft-r"><span class="grow"><span class="ft-t">${l}</span><span class="sub">En veille avec la carte à débit différé</span></span></div></div>`;
  const one = P0.length === 1, on = P.some(([k]) => featVal(k)), txt = one ? P[0][2] : P.map(([, n, d]) => n.replace(/ <.*/, '') + ' : ' + d).join('\n') + (where ? '\n' + where : '');
  const sw = `<input class="sw" type="checkbox" role="switch" aria-label="${featTxt(l0)}" ${one ? `data-ch="${P[0][0]}"` : `data-ch="featGrp" data-v="${gi}"`} ${on ? 'checked' : ''}>`;
  return `<div class="ft"><div class="ft-r"><span class="grow"><span class="ft-t">${l}${info(txt)}</span><span class="sub">${sub}</span></span><label class="ft-s">${sw}</label></div>${!one && on ? `<div class="ft-p">${P.filter(p => !p[3] || featVal(p[3])).map(([k, n]) => `<label class="ft-c${featVal(k) ? ' on' : ''}"><input type="checkbox" data-ch="${k}" ${featVal(k) ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div>` : ''}</div>`;
}
const featSync = () => SY_ON ? (syPre() ? featRow(['Synchro bancaire <span class="beta">BETA</span>', 'Vos livrets mis à jour depuis la banque', [['sync', '', 'Versions de test seulement, par Enable Banking : opérations importées et signalées, solde de la banque. Vos saisies à la main restent. Réglages › Synchro bancaire.']]], '') : '')
    : '<div class="ft" style="opacity:.5"><div class="ft-r"><span class="grow"><span class="ft-t">Synchro bancaire <span class="beta">BETA</span></span><span class="sub">En pause</span></span><label class="ft-s"><input class="sw" type="checkbox" role="switch" aria-label="Synchro bancaire" disabled></label></div></div>';
/* la page : la recherche en tête ; vide, le modèle puis toutes les fonctions */
function featBody() {
  const q = (ui.fq || '').trim();
  if (q.length < 2) return `${featModelsHTML()}${FEATS.map(([t, L], a) => `<section><h2>${t}${t === 'En test' ? info('Des fonctions encore en rodage, hors des modèles : leurs chiffres peuvent changer d\'une version à l\'autre.') : ''}</h2>${L.map((g, b) => featHere(g) ? featRow(g, a + '.' + b) : '').join('')}${t === 'En test' ? featSync() : ''}</section>`).join('')}`;
  const R = featFind(q), H = R.map(r => r.p.sync ? featSync() : featRow(r.p.g, r.p.gi, { q, cut: r.cut })).filter(Boolean);
  return `<section class="fq-l"><div class="dt-k" role="status">${H.length ? H.length + (H.length > 1 ? ' fonctions' : ' fonction') : 'Aucune fonction'}</div>${H.join('') || `<div class="hp-no">${esc(fine('Rien sur « ' + q + ' » parmi les fonctions optionnelles. L\'Aide couvre toute l\'app.'))}</div><button class="btn" data-a="fqHelp">Chercher dans l'Aide</button>`}</section>`;
}
const pageOptions = () => `<div class="hq${ui.fq ? ' on' : ''}">${HQ_I}<input id="fq" data-in="fq" value="${esc(ui.fq || '')}" placeholder="Chercher une fonction" aria-label="Chercher une fonction" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="60"><button data-a="fqClear" aria-label="Effacer la recherche">×</button></div><div id="fq-r">${featBody()}</div>`;
/* pendant qu'on tape : seule la liste change, le clavier reste ouvert */
function featLive() { const r = document.getElementById('fq-r'), x = document.querySelector('.hq'); if (r) r.innerHTML = featBody(); if (x) x.classList.toggle('on', !!ui.fq); }
Object.assign(A, {
  fqClear: () => { ui.fq = ''; render(); const el = document.getElementById('fq'); if (el) el.focus(); return true; },
  fqHelp: () => { const q = ui.fq; A.sub('help'); ui.hq = q; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  /* un groupe entier : coupé, tout s'éteint ; remis, ses fonctions d'office (toutes s'il n'en a pas) */
  featGrp: el => { const [a, b] = el.dataset.v.split('.'), P = FEATS[a][1][b][2].map(p => p[0]), def = P.filter(k => !FEAT_OFF.includes(k)), up = def.length ? def : P; P.filter(k => !(cdOn() && CD_OFF.has(k))).forEach(k => { S.settings[k] = el.checked && up.includes(k); }); if (!featOn('flux') && ui.view === 'flux') ui.view = null; save(); syncWidgets(); return render(); },
  live: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  surplus: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  names: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  crop: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  frais: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  ghost: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  cone: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  wkAmt: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  wkSep: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  marks: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  calcBar: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  cible: (el, k) => { S.settings[k] = el.checked; if (!el.checked && ui.view === 'cible') ui.view = null; save(); return render(); },
  inspect: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  /* en test (BETA), coupées d'office : allumées seulement par true */
  age: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  xray: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  share: (el, k) => { S.settings[k] = el.checked; save(); syncShare(); return render(); },
  /* activées d'office (featOn) : coupées par false */
  cascade: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  fisc: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  frise: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  vgPop: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  bilan: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  compare: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  dort: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  aside: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  chute: (el, k) => { S.settings[k] = el.checked; if (!el.checked && ui.view === 'chute') ui.view = null; save(); return render(); },
  wrap: (el, k) => { S.settings[k] = el.checked; save(); syncWidgets(); return render(); },
  wrapPop: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  annee: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  wrapN: (el, k) => { S.settings[k] = el.checked; save(); syncWidgets(); return render(); },
  prog: (el, k) => { S.settings[k] = el.checked; if (!el.checked && ui.tab === 'settings' && ui.sub === 'prog') ui.tab = 'budget'; save(); return render(); },
  envies: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  /* les locations sont des biens : les allumer remet Biens et dettes, couper celui-ci les coupe */
  loc: (el, k) => { S.settings[k] = el.checked; if (el.checked) S.settings.biens = true; else if (ui.view === 'loc') ui.view = null; save(); syncWidgets(); return render(); },
  ticket: (el, k) => { S.settings[k] = el.checked; if (!el.checked && ui.view === 'recap') ui.view = null; save(); return render(); },
  car: (el, k) => { S.settings[k] = el.checked; if (!el.checked && ui.view === 'car') ui.view = null; save(); syncWidgets(); return render(); },
  biens: (el, k) => { S.settings[k] = el.checked; if (!el.checked) { ui.bd = null; if (S.settings.loc) S.settings.loc = false; if (ui.view === 'loc') ui.view = null; } save(); syncWidgets(); return render(); },
  abos: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  flux: (el, k) => { S.settings[k] = el.checked; if (!el.checked && ui.view === 'flux') ui.view = null; save(); return render(); },
  oled: (el, k) => { S.settings.oled = el.checked; save(); return render(); },
  featCol: (el, k) => { const n = E.copy(S); n.settings.featCol = el.checked; return commit(n, el.checked ? 'Collections activées' : 'Collections masquées'); },
  lock: (el, k) => { const n = E.copy(S); n.settings.lock = el.checked; if (BR && BR.setLock && !demo) BR.setLock(el.checked); return commit(n, el.checked ? 'Verrou activé' : 'Verrou désactivé'); },
  logos: (el, k) => { if (!netJoin('logos', el.checked)) return render(); const n = E.copy(S); n.settings.logos = el.checked; return commit(n, el.checked ? 'Logos activés' : 'Pastilles de couleur'); },
  realOn: (el, k) => { const n = E.copy(S); n.settings.real = el.checked; return commit(n, el.checked ? 'Rendement réel affiché dans Épargne' : 'Rendement réel masqué'); },
  infl: (el, k) => { const n = E.copy(S); if (!String(el.value).trim()) { delete n.settings.infl; return commit(n, 'Inflation automatique'); } const v = dec(el.value); if (v > -20 && v < 50) { n.settings.infl = v; return commit(n, 'Inflation : ' + num(v, 1) + ' %'); } return false; /* valeur refusée : on redessine seulement */ },
  hidden: (el, k) => { const n = E.copy(S); n.settings.hidden = el.checked; return commit(n); }
});
