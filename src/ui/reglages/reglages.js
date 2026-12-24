/* Réglages · l'écran des réglages et toutes ses sous-pages (settings).
   Dépend de : presque tous les domaines (résumés des catégories, pages Historique, IA, Aide). */
/* interrupteur d'une ligne de réglage (libellé, data-ch, état, sous-titre, attributs) */
const setSw = (label, a, on, sub, extra) => `<label class="row"><span class="grow">${label}${sub ? `<span class="sub">${sub}</span>` : ''}</span><input class="sw" type="checkbox" role="switch" data-ch="${a}" ${on ? 'checked' : ''} ${extra || ''}></label>`;
function settings() {
  const n = S.notif, pays = E.paydays(S, T() + 100).filter(p => p.i > Math.max(T(), S.anchor)).slice(0, 4);
    const cats = [
    ['banks', 'Comptes', S.banks.length + (S.banks.length > 1 ? ' banques · ' : ' banque · ') + money(E.total(S))],
    ['monthly', 'Chaque mois', S.monthly.length ? S.monthly.filter(r => r.on).length + ' opérations et le salaire · ' + signed(Math.round(S.monthly.filter(r => r.on).reduce((t, r) => t + r.amount / (r.every || 1), 0)) + (pays[0] ? pays[0].amount : 0)) + ' par mois' : 'Salaire seul pour l\'instant'],
    ...(featOn('prog') ? [['prog', 'Épargne programmée', (() => { const t = T(), P = E.progPlans(S, t), d = E.progDue(S, t).length; return P.length ? blE(P.reduce((s, p) => s + p.month, 0)) + ' par mois · ' + [...new Set(P.map(p => pgName(p.dest)))].join(', ') + (d ? ' · ' + d + ' à valider' : '') : 'Chaque mois vers un livret ou la Bourse'; })()]] : []),
    ...(syOn() ? [['sync', 'Synchro bancaire · BETA', (() => { const L = syLinked(), ko = L.filter(({ a }) => (syStatus(a) || {}).c === 'ko').length; return !ebHint() ? 'Vos livrets mis à jour depuis la banque' : L.length ? L.length + ' livret' + (L.length > 1 ? 's' : '') + (ko ? ' · ' + ko + ' en échec' : ' · à jour') : 'Application enregistrée · aucun livret'; })()]] : []),
    ['pay', 'Paies', pays.length ? 'Prochaine le ' + dm(pays[0].i) + ' · ' + money(pays[0].amount) : 'À renseigner'],
    ['daily', 'Dépenses du quotidien', S.daily.on ? plain(S.daily.amount) + ' € par jour' + (wdOn() ? ' en moyenne, selon le jour' : '') : 'Non estimées'],
    ['calc', 'Calculs et budgets', (S.settings.wkLine === 'ecart' ? 'Semaine : écart au prévu' : 'Semaine : budget disponible') + (S.daily.carry ? ' · reste gardé' : '') + ' · ' + hActW().join(' h–') + ' h'],
    ['notif', 'Notifications', n.on ? (n.weekly ? 'Le lundi' : 'Chaque jour') + ' à ' + n.hour + ' h' + (n.minute ? ' ' + String(n.minute).padStart(2, '0') : '') + ' · ' + Object.keys(E.KINDS).filter(k => Object.assign({}, E.KINDS, n.kinds)[k]).length + ' types' : 'Désactivées'],
    ['trips', 'Prévisionnel', (() => { const n = (S.trips || []).length, r = rvTot(), a = [n ? n + ' voyage' + (n > 1 ? 's' : '') : '', r.n ? (r.approx ? '≈ ' : '') + money(r.v) + ' à recevoir' : '', pdPend().length ? money(pdTot()) + ' à débiter' : '']; return a.filter(Boolean).join(' · ') || 'Voyages et sommes en attente'; })()],
    ...(colOn() ? [['collect', 'Collections · BETA', S.collect && S.collect.v ? money(S.collect.v) + (S.collect.src ? ' · ' + S.collect.src : '') : 'Cartes, objets : leur valeur dans le patrimoine']] : []),
    ['ai', 'Intelligence artificielle', aiAvail() ? (aiHint() ? (S.settings.ai !== false ? AI_NAME + ' actif · clé sur ce téléphone' : 'Désactivée · clé sur ce téléphone') : 'Votre clé Claude, gardée sur ce téléphone') : 'Dans l\'app Android'],
    ['options', 'Fonctions optionnelles', (() => { const L = [...['cascade', 'abos', 'flux', 'frise', 'bilan', 'compare', 'dort', 'aside', 'prog', 'envies', 'biens', 'fisc'].map(featOn), S.settings.names, S.settings.crop, S.settings.frais, S.settings.oled, S.settings.live, S.settings.ghost, S.settings.cone, S.settings.wkAmt !== false, S.settings.wkSep, S.settings.surplus, S.settings.inspect, colOn()].concat(BR && BR.setShareIn ? [!!S.settings.share] : []), n = L.filter(Boolean).length; return n ? n + ' activée' + (n > 1 ? 's' : '') + ' sur ' + L.length : 'À activer selon vos envies'; })()],
    ['sit', 'Changer de situation', (() => { const X = E.situation(S, T(), S.sit); return X.n ? 'Libre par mois : ' + blE(X.now.free) + ' → ' + blE(X.next.free) : 'Déménagement, autre salaire : votre mois avant et après'; })()],
    ['display', 'Affichage', S.settings.hidden ? 'Montants masqués' : 'Montants visibles'],
    ['data', 'Sauvegarde et export', 'Exporter, importer, export pour une IA'],
    ...(mirAvail() ? [['pc', 'PC', mirRowSub()]] : []),
    ['help', 'Aide et guides', 'Visite, guides d\'ouverture, fiches par placement et par fonction'],
    ['hist', 'Historique des soldes', (S.log || []).length ? ((() => { const n = S.log.filter(l => !l.rec).length; return n + ' mise' + (n > 1 ? 's' : '') + ' à jour'; })() + ' · dernière le ' + dm(S.log[S.log.length - 1].i)) : 'Aucune mise à jour pour l\'instant'],
    ['log', 'Journal des versions', 'Version ' + LOG[0][0] + ' · ' + LOG.length + ' mises à jour']];
  /* ordre : ce qu'on touche souvent d'abord, puis ce qu'on règle de temps en temps, l'app, enfin données et aide */
  const GROUPS = [['Au fil des jours', ['banks', 'sync', 'hist', 'trips']], ['Budget', ['monthly', 'prog', 'pay', 'daily', 'calc']], ['L\'app', ['notif', 'display', 'ai', 'collect']], ['Avancé', ['options', 'sit']], ['Données et aide', ['data', 'pc', 'help', 'log']]];
  const setRow = ([k, l, sub]) => `<button class="row" style="min-height:58px;gap:12px" data-a="sub" data-v="${k}">${icon(k)}<span class="grow" style="font-size:15px;font-weight:650">${l}<span class="sub" style="font-weight:400">${esc(sub)}</span></span><span class="mut" aria-hidden="true" style="font-size:18px">›</span></button>`;
  if (!ui.sub) { ui.pgFrom = ''; return `<main class="page"><h1>Réglages</h1>${GROUPS.map(([g, ks]) => { const R = ks.map(k => cats.find(c => c[0] === k)).filter(Boolean); return R.length ? `<section class="set-g"><h2>${g}</h2><div>${R.map(setRow).join('')}</div></section>` : ''; }).join('')}<div class="mut" style="font-size:12px">Solde, version ${LOG[0][0]}.</div></main>`; }
  const title = ui.sub === 'pc' ? 'PC' : ui.sub === 'sync' ? 'Synchro bancaire' : ui.sub === 'data' && ui.ri ? 'Reprendre le passé' : cats.find(c => c[0] === ui.sub)[1];
  let body = '';
  const page = { banks: pageBanks, monthly: pageMonthly, pay: pagePay, daily: pageDaily, notif: pageNotif, collect: pageCollect, trips: pageTrips, display: pageDisplay, hist: histPage, calc: pageCalc, ai: aiPage, help: helpPage, options: pageOptions, prog: pageProg, sync: pageSync, log: pageLog, sit: sitPage, data: pageData, pc: pagePC }[ui.sub];
  if (page) body = page();
  const back = ui.sub === 'prog' && ui.pgFrom ? `<button class="link" data-a="progBack" style="align-self:flex-start">‹ ${PG_BACK[ui.pgFrom]}</button>` : ui.sub === 'data' && ui.ri ? '<button class="link" data-a="riClose" style="align-self:flex-start">‹ Sauvegarde et export</button>' : '<button class="link" data-a="sub" data-v="" style="align-self:flex-start">‹ Réglages</button>';
  return `<main class="page">${back}<div style="display:flex;align-items:center;gap:12px;margin-top:-12px">${icon(ui.sub).replace('class="ico"', 'class="ico big"')}<h1>${title}</h1></div>${ui.sub === 'hist' ? `<button class="row" data-a="view" data-v="cycles"><span class="grow" style="font-weight:650">Fins de cycle<span class="sub" style="font-weight:400">prévu contre réel, d'après vos saisies</span></span><span class="mut">›</span></button>` : ''}${body}</main>`;
}
/* sous-page Réglages › Affichage */
function pageDisplay() {
  const sw = setSw;
  return `${sw('Masquer les montants', 'hidden', S.settings.hidden, 'Utile en public. Aussi depuis l\'accueil.')}${BR && BR.lockAvailable ? sw('Verrouiller l\'app', 'lock', S.settings.lock, BR.lockAvailable() ? 'Empreinte ou code du téléphone à l\'ouverture et après 30 secondes en arrière-plan.' : 'Définissez d\'abord un verrouillage d\'écran sur le téléphone.', BR.lockAvailable() ? '' : 'disabled') : ''}${sw('Logos des banques · BETA', 'logos', S.settings.logos, 'Le téléphone télécharge l\'icône du site de chaque banque (ou via Google, DuckDuckGo), puis la garde en mémoire. Sans icône nette : pastille aux couleurs de la banque. Désactivé : aucun visuel.')}${sw('Rendement réel des livrets', 'realOn', S.settings.real, 'Vos intérêts face à l\'inflation, dans l\'onglet Épargne.')}${S.settings.real ? `<label class="lab" for="infl">Inflation sur un an (%)<input id="infl" class="in" inputmode="decimal" value="${S.settings.infl == null ? '' : num(S.settings.infl, 1)}" placeholder="${num(inflNow(), 1)} (auto)" data-ch="infl"></label><div class="mut" style="font-size:12px">Vide : chiffre officiel mis à jour chaque semaine (${inflSrc()}, ${num(S.settings.inflAuto ? S.settings.inflAuto.v : INFL, 1)} %).</div>` : ''}<button class="row" data-a="sub" data-v="help"><span class="grow">Visite guidée et aide</span><span class="mut">›</span></button>`;
}
/* sous-page Réglages › Fonctions optionnelles */
/* Modèles de fonctions : Simplifié (l'essentiel), Standard (les réglages d'origine), Avancé (tout, outils compris).
   Ils ne règlent que les fonctions d'usage : ni l'apparence (OLED, chiffre vivant), ni les collections, ni le miroir,
   ni ce qui est en test (BETA). Simplifié garde l'épargne programmée si un versement est en cours, pour que son réglage reste visible,
   les biens et dettes et les envies s'il y en a : leur réserve ne disparaît pas d'un changement de modèle. */
const FEAT_STD = ['cascade', 'abos', 'flux', 'frise', 'bilan', 'compare', 'dort', 'aside', 'prog', 'envies', 'biens', 'fisc', 'wrap', 'annee', 'wkAmt'], FEAT_ADV = ['ghost', 'cone', 'wkSep', 'inspect'];
const FEAT_MODELS = [
  ['simple', 'Simplifié', 'L\'essentiel, sans analyses ni conseils.'],
  ['std', 'Standard', 'Analyses et conseils compris.'],
  ['adv', 'Avancé', 'Tout, avec les repères de la courbe et l\'inspection.']];
const featModelOn = m => m === 'adv' ? FEAT_STD.concat(FEAT_ADV) : m === 'std' ? FEAT_STD : ['cascade'].concat(E.progPlans(S, T()).length ? ['prog'] : [], featOn('envies') && wiList().length ? ['envies'] : [], bdHas() ? ['biens'] : []);
const featIsOn = k => FEAT_STD.includes(k) ? featOn(k) : !!S.settings[k];
const featModel = () => (FEAT_MODELS.find(([m]) => { const on = featModelOn(m); return FEAT_STD.concat(FEAT_ADV).every(k => featIsOn(k) === on.includes(k)); }) || [null])[0];
/* ce que Simplifié garde, parce que c'est rempli */
function featKept() { const K = [['prog', 'votre épargne programmée'], ['biens', 'vos biens et dettes'], ['envies', 'vos envies']].filter(([k]) => featIsOn(k)).map(x => x[1]); if (!K.length) return ''; const s = K.length > 1 ? K.slice(0, -1).join(', ') + ' et ' + K[K.length - 1] : K[0]; return ' ' + s[0].toUpperCase() + s.slice(1) + (K.length > 1 || !featIsOn('prog') ? ' restent.' : ' reste.'); }
function featModelsHTML() {
  const cur = featModel(), M = FEAT_MODELS.find(([m]) => m === cur);
  const d = M ? M[2] + (cur !== 'simple' ? '' : featKept()) : 'Personnalisé, d\'après vos choix ci-dessous.';
  return `<section><h2>Modèle${info('Un modèle allume ou coupe les fonctions d\'un seul geste ; chacune se règle ensuite ci-dessous. L\'apparence, les collections et les fonctions en test ne changent pas. Une fonction coupée disparaît entièrement de l\'app.')}</h2><div class="segs" role="group" aria-label="Modèle de fonctions">${FEAT_MODELS.map(([m, l]) => `<button class="seg${cur === m ? ' on' : ''}" data-a="featModel" data-v="${m}" aria-pressed="${cur === m}">${l}</button>`).join('')}</div><div class="mut" style="font-size:13px;margin-top:8px">${esc(d)}</div></section>`;
}
Object.assign(A, {
  /* applique un modèle : chaque fonction d'usage allumée ou coupée, d'un seul geste (Annuler dans le bandeau) */
  featModel: v => {
    const M = FEAT_MODELS.find(([m]) => m === v); if (!M) return true;
    const on = featModelOn(v), n = E.copy(S); let c = 0;
    FEAT_STD.concat(FEAT_ADV).forEach(k => { if (featIsOn(k) !== on.includes(k)) c++; n.settings[k] = on.includes(k); });
    if (!c) return true;
    if (!on.includes('flux') && ui.view === 'flux') ui.view = null;
    commit(n, `Modèle ${M[1]} : ${c} fonction${c > 1 ? 's' : ''} changée${c > 1 ? 's' : ''}`); return true;
  }
});
/* Les fonctions, réunies quand elles vont ensemble : une ligne, une phrase, le détail dans l'info-bulle ; p : [clé, nom court, détail].
   Plusieurs clés : l'interrupteur coupe ou remet le groupe (CHG.featGrp), les pastilles règlent chacune. */
const FEATS = [
  ['Analyses', [
    ['Calcul du reste à vivre', 'Le « ? » de l\'accueil, pas à pas', [['cascade', '', 'Le « ? » à côté du reste à vivre ouvre le calcul en cascade, puis une case par jour jusqu\'à la paie.']]],
    ['Dépenses fixes', 'Vos abonnements et où va l\'argent', [
      ['abos', 'Abonnements', 'ce que chacun coûte sur un an, et ce que changerait son absence. Loyer et charges écartés.'],
      ['flux', 'Cash flow', 'de la paie au quotidien en un diagramme : mois type, ce cycle ou mois moyen.']], 'En tête de Réglages › Chaque mois.'],
    ['Cycles de paie', 'Le bilan de chaque cycle, et leur comparaison', [
      ['bilan', 'Bilan', 'ce que le cycle a coûté et laissé, à la paie et dans Fins de cycle.'],
      ['compare', 'Comparaison', 'les courbes de vos cycles superposées, jour après jour.']]],
    ['Fiscalité', 'Ce qui est à déclarer, et les frais payés', [['fisc', '', 'Une ligne sur l\'accueil toute l\'année, dépliée au printemps : les cases de la déclaration, chaque enveloppe, les frais et le calendrier.']]],
    ['Frise du prévisionnel', 'La courbe à venir, et chaque somme à sa date', [['frise', '', 'En tête de Réglages › Prévisionnel : la courbe du solde prévu, puis les sommes en attente et le moment où chacune compte.']]]]],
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
    ['Épargne programmée', 'Un versement par mois, validé d\'un toucher', [['prog', '', 'Vers un livret ou la Bourse. Réglé dans Réglages, compté dès aujourd\'hui, rappelé dans la notification le jour venu.']]],
    ['Biens et dettes', 'Logement, véhicule, prêts : votre patrimoine net', [['biens', '', 'En bas de l\'Épargne : la valeur d\'un bien, ce qu\'il reste à payer, et ce qui est vraiment à vous. Chaque prêt se calcule seul, relié à son échéance de Chaque mois.']]],
    ['Envies', 'Un achat qui peut attendre', [['envies', '', 'Un nom, un prix : l\'app dit à quelle paie l\'achat passe, et peut en mettre une part de côté d\'ici là. Dans Réglages › Prévisionnel.']]],
    ['Récaps en cartes', 'Votre semaine en Bourse, votre année', [
      ['wrap', 'Semaine', 'le vendredi après la clôture de Paris, en tête de Bourse.'],
      ['wrapPop', 'Ouverture automatique', 'le récap de la semaine s\'ouvre seul une fois, du vendredi soir au lundi.', 'wrap'],
      ['annee', 'Année', 'en décembre et janvier, en tête de Patrimoine et d\'Épargne ; hors comptes courants.']]]]],
  ['Apparence et outils', [
    ['Accueil détaillé', 'La courbe et le chiffre en disent plus', [
      ['names', 'Noms', 'les plus grosses opérations à venir, nommées au-dessus de la courbe.'],
      ['crop', 'Zoom', 'la paie sort du cadre quand elle écrase la courbe : les derniers jours du cycle redeviennent lisibles.'],
      ['frais', 'Fraîcheur', 'quatre jours après la dernière saisie, le reste à vivre perd ses centimes ; après une semaine, il devient hachuré.']], 'Sur l\'accueil.'],
    ['Mode sombre OLED', 'Fond noir intégral', [['oled', '', 'Économise la batterie des écrans OLED et repose les yeux le soir.']]],
    ['Chiffre vivant', 'Il s\'affine au fil du cycle', [['live', '', 'Le reste à vivre est large après la paie, puis s\'affine jusqu\'à la suivante ; le bleu de l\'app se ternit et vire à l\'orage au point bas.']]],
    ['Mode inspection', 'Pour comprendre un écart', [['inspect', '', 'Écart par compte dans chaque saisie, journal des modifications de soldes, vérification de cohérence et rapprochement avec les opérations de la banque.']]],
    ['Collections Pokémon', 'Cartes et scellés, depuis ZebraDex', [['featCol', '', 'La valeur de vos cartes et scellés, importée de ZebraDex. Les versions propres aux collections finissent par P dans le journal.']]]]],
  ['En test', [
    ['Âge de votre argent <span class="beta">BETA</span>', 'Combien de jours il reste avant d\'être dépensé', [['age', '', 'D\'après vos mises à jour : à 30 jours, vous dépensez la paie précédente. Dans l\'historique des soldes.']]],
    ['Contenu de vos ETF <span class="beta">BETA</span>', 'Entreprises, pays et secteurs, en euros', [['xray', '', 'D\'après une table des grands indices embarquée dans l\'app : des ordres de grandeur. Sur la page Bourse.']]],
    ['Capture de votre banque <span class="beta">BETA</span>', 'Partagée à Solde, elle prépare la mise à jour', [['share', '', 'Dans l\'app de votre banque, faites une capture d\'écran, puis « Partager » › Solde : Claude y lit le solde avec votre clé (l\'image part chez Anthropic) et la mise à jour s\'ouvre préremplie. Certaines banques interdisent les captures.']]]]]
];
const FEAT_OFF = ['names', 'crop', 'frais', 'wkSep', 'ghost', 'cone', 'surplus', 'oled', 'live', 'inspect', 'age', 'xray', 'sync', 'share'];   /* coupées tant qu'on ne les allume pas ; les autres : allumées sauf false */
const featVal = k => k === 'featCol' ? !!colOn() : FEAT_OFF.includes(k) ? !!S.settings[k] : featOn(k);
/* une ligne : titre et info-bulle, phrase, interrupteur ; dessous, les pastilles du groupe s'il est allumé */
function featRow([l, sub, P, where], gi) {
  const one = P.length === 1, on = P.some(([k]) => featVal(k)), txt = one ? P[0][2] : P.map(([, n, d]) => n.replace(/ <.*/, '') + ' : ' + d).join('\n') + (where ? '\n' + where : '');
  const sw = `<input class="sw" type="checkbox" role="switch" aria-label="${l.replace(/ <.*/, '')}" ${one ? `data-ch="${P[0][0]}"` : `data-ch="featGrp" data-v="${gi}"`} ${on ? 'checked' : ''}>`;
  return `<div class="ft"><div class="ft-r"><span class="grow"><span class="ft-t">${l}${info(txt)}</span><span class="sub">${sub}</span></span><label class="ft-s">${sw}</label></div>${!one && on ? `<div class="ft-p">${P.filter(p => !p[3] || featVal(p[3])).map(([k, n]) => `<label class="ft-c${featVal(k) ? ' on' : ''}"><input type="checkbox" data-ch="${k}" ${featVal(k) ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div>` : ''}</div>`;
}
function pageOptions() {
  const sync = SY_ON ? (syPre() ? featRow(['Synchro bancaire <span class="beta">BETA</span>', 'Vos livrets mis à jour depuis la banque', [['sync', '', 'Versions de test seulement, par Enable Banking : opérations importées et signalées, solde de la banque. Vos saisies à la main restent. Réglages › Synchro bancaire.']]], '') : '')
    : '<div class="ft" style="opacity:.5"><div class="ft-r"><span class="grow"><span class="ft-t">Synchro bancaire <span class="beta">BETA</span></span><span class="sub">En pause</span></span><label class="ft-s"><input class="sw" type="checkbox" role="switch" aria-label="Synchro bancaire" disabled></label></div></div>';
  return `${featModelsHTML()}${FEATS.map(([t, L], a) => `<section><h2>${t}${t === 'En test' ? info('Des fonctions encore en rodage, hors des modèles : leurs chiffres peuvent changer d\'une version à l\'autre.') : ''}</h2>${L.map((g, b) => g[2][0][0] === 'share' && !(BR && BR.setShareIn) ? '' : featRow(g, a + '.' + b)).join('')}${t === 'En test' ? sync : ''}</section>`).join('')}`;
}
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  /* un groupe entier : coupé, tout s'éteint ; remis, ses fonctions d'office (toutes s'il n'en a pas) */
  featGrp: el => { const [a, b] = el.dataset.v.split('.'), P = FEATS[a][1][b][2].map(p => p[0]), def = P.filter(k => !FEAT_OFF.includes(k)), up = def.length ? def : P; P.forEach(k => { S.settings[k] = el.checked && up.includes(k); }); if (!featOn('flux') && ui.view === 'flux') ui.view = null; save(); syncWidgets(); return render(); },
  live: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  surplus: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  names: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  crop: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  frais: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  ghost: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  cone: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  wkAmt: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  wkSep: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  inspect: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  /* en test (BETA), coupées d'office : allumées seulement par true */
  age: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  xray: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  share: (el, k) => { S.settings[k] = el.checked; save(); syncShare(); return render(); },
  /* activées d'office (featOn) : coupées par false */
  cascade: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  fisc: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  frise: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  bilan: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  compare: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  dort: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  aside: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  wrap: (el, k) => { S.settings[k] = el.checked; save(); syncWidgets(); return render(); },
  wrapPop: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  annee: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  wrapN: (el, k) => { S.settings[k] = el.checked; save(); syncWidgets(); return render(); },
  prog: (el, k) => { S.settings[k] = el.checked; if (!el.checked && ui.sub === 'prog') ui.sub = ''; save(); return render(); },
  envies: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  biens: (el, k) => { S.settings[k] = el.checked; if (!el.checked) ui.bd = null; save(); syncWidgets(); return render(); },
  abos: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  flux: (el, k) => { S.settings[k] = el.checked; if (!el.checked && ui.view === 'flux') ui.view = null; save(); return render(); },
  oled: (el, k) => { S.settings.oled = el.checked; save(); return render(); },
  featCol: (el, k) => { const n = E.copy(S); n.settings.featCol = el.checked; return commit(n, el.checked ? 'Collections activées' : 'Collections masquées'); },
  lock: (el, k) => { const n = E.copy(S); n.settings.lock = el.checked; if (BR && BR.setLock && !demo) BR.setLock(el.checked); return commit(n, el.checked ? 'Verrou activé' : 'Verrou désactivé'); },
  logos: (el, k) => { const n = E.copy(S); n.settings.logos = el.checked; return commit(n, el.checked ? 'Logos activés' : 'Pastilles de couleur'); },
  realOn: (el, k) => { const n = E.copy(S); n.settings.real = el.checked; return commit(n, el.checked ? 'Rendement réel affiché dans Épargne' : 'Rendement réel masqué'); },
  infl: (el, k) => { const n = E.copy(S); if (!String(el.value).trim()) { delete n.settings.infl; return commit(n, 'Inflation automatique'); } const v = dec(el.value); if (v > -20 && v < 50) { n.settings.infl = v; return commit(n, 'Inflation : ' + num(v, 1) + ' %'); } return false; /* valeur refusée : on redessine seulement */ },
  hidden: (el, k) => { const n = E.copy(S); n.settings.hidden = el.checked; return commit(n); }
});
