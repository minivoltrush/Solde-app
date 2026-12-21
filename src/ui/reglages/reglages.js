/* Réglages · l'écran des réglages et toutes ses sous-pages (settings).
   Dépend de : presque tous les domaines (résumés des catégories, pages Historique, IA, Aide, Règles). */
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
    ['daily', 'Dépenses du quotidien', S.daily.on ? plain(S.daily.amount) + ' € par jour' : 'Non estimées'],
    ['calc', 'Calculs et budgets', (S.settings.wkLine === 'ecart' ? 'Semaine : écart au prévu' : 'Semaine : budget disponible') + (S.daily.carry ? ' · reste gardé' : '') + ' · ' + hActW().join(' h–') + ' h'],
    ['notif', 'Notifications', n.on ? (n.weekly ? 'Le lundi' : 'Chaque jour') + ' à ' + n.hour + ' h' + (n.minute ? ' ' + String(n.minute).padStart(2, '0') : '') + ' · ' + Object.keys(E.KINDS).filter(k => Object.assign({}, E.KINDS, n.kinds)[k]).length + ' types' : 'Désactivées'],
    ['trips', 'Prévisionnel', (() => { const n = (S.trips || []).length, r = rvTot(), a = [n ? n + ' voyage' + (n > 1 ? 's' : '') : '', r.n ? (r.approx ? '≈ ' : '') + money(r.v) + ' à recevoir' : '', pdPend().length ? money(pdTot()) + ' à débiter' : '']; return a.filter(Boolean).join(' · ') || 'Voyages et sommes en attente'; })()],
    ...(colOn() ? [['collect', 'Collections · BETA', S.collect && S.collect.v ? money(S.collect.v) + (S.collect.src ? ' · ' + S.collect.src : '') : 'Cartes, objets : leur valeur dans le patrimoine']] : []),
    ['ai', 'Intelligence artificielle', aiAvail() ? (aiHint() ? (S.settings.ai !== false ? AI_NAME + ' actif · clé sur ce téléphone' : 'Désactivée · clé sur ce téléphone') : 'Votre clé Claude, gardée sur ce téléphone') : 'Dans l\'app Android'],
    ['options', 'Fonctions optionnelles', (() => { const L = [...['cascade', 'abos', 'flux', 'frise', 'bilan', 'compare', 'dort', 'aside', 'prog'].map(featOn), S.settings.oled, S.settings.live, S.settings.passbook, S.settings.ghost, S.settings.cone, S.settings.wkAmt !== false, S.settings.wkSep, S.settings.surplus, S.settings.inspect, S.settings.rulesOn, colOn()], n = L.filter(Boolean).length; return n ? n + ' activée' + (n > 1 ? 's' : '') + ' sur ' + L.length : 'À activer selon vos envies'; })()],
    ['display', 'Affichage', S.settings.hidden ? 'Montants masqués' : 'Montants visibles'],
    ['data', 'Sauvegarde et export', 'Exporter, importer, export pour une IA'],
    ...(mirAvail() ? [['pc', 'PC', mirRowSub()]] : []),
    ['help', 'Aide et guides', 'Visite, guides d\'ouverture, fiches par placement et par fonction'],
    ['hist', 'Historique des soldes', (S.log || []).length ? ((() => { const n = S.log.filter(l => !l.rec).length; return n + ' mise' + (n > 1 ? 's' : '') + ' à jour'; })() + ' · dernière le ' + dm(S.log[S.log.length - 1].i)) : 'Aucune mise à jour pour l\'instant'],
    ['log', 'Journal des versions', 'Version ' + LOG[0][0] + ' · ' + LOG.length + ' mises à jour']];
  /* ordre : ce qu'on touche souvent d'abord, puis ce qu'on règle de temps en temps, l'app, enfin données et aide */
  const GROUPS = [['Au fil des jours', ['banks', 'sync', 'hist', 'trips']], ['Budget', ['monthly', 'prog', 'pay', 'daily', 'calc']], ['L\'app', ['notif', 'display', 'ai', 'options', 'collect']], ['Données et aide', ['data', 'pc', 'help', 'log']]];
  const setRow = ([k, l, sub]) => `<button class="row" style="min-height:58px;gap:12px" data-a="sub" data-v="${k}">${icon(k)}<span class="grow" style="font-size:15px;font-weight:650">${l}<span class="sub" style="font-weight:400">${esc(sub)}</span></span><span class="mut" aria-hidden="true" style="font-size:18px">›</span></button>`;
  if (!ui.sub) { ui.pgFrom = ''; return `<main class="page"><h1>Réglages</h1>${GROUPS.map(([g, ks]) => { const R = ks.map(k => cats.find(c => c[0] === k)).filter(Boolean); return R.length ? `<section class="set-g"><h2>${g}</h2><div>${R.map(setRow).join('')}</div></section>` : ''; }).join('')}<div class="mut" style="font-size:12px">Solde, version ${LOG[0][0]}.</div></main>`; }
  const title = ui.sub === 'rules' ? 'Mes règles' : ui.sub === 'pc' ? 'PC' : ui.sub === 'sync' ? 'Synchro bancaire' : cats.find(c => c[0] === ui.sub)[1];
  let body = '';
  const page = { banks: pageBanks, monthly: pageMonthly, pay: pagePay, daily: pageDaily, notif: pageNotif, collect: pageCollect, trips: pageTrips, display: pageDisplay, hist: histPage, calc: pageCalc, ai: aiPage, help: helpPage, options: pageOptions, prog: pageProg, sync: pageSync, rules: rulesPage, log: pageLog, data: pageData, pc: pagePC }[ui.sub];
  if (page) body = page();
  const back = ui.sub === 'prog' && ui.pgFrom ? `<button class="link" data-a="progBack" style="align-self:flex-start">‹ ${PG_BACK[ui.pgFrom]}</button>` : '<button class="link" data-a="sub" data-v="" style="align-self:flex-start">‹ Réglages</button>';
  return `<main class="page">${back}<div style="display:flex;align-items:center;gap:12px;margin-top:-12px">${icon(ui.sub).replace('class="ico"', 'class="ico big"')}<h1>${title}</h1></div>${ui.sub === 'hist' ? `<button class="row" data-a="view" data-v="cycles"><span class="grow" style="font-weight:650">Fins de cycle<span class="sub" style="font-weight:400">prévu contre réel, d'après vos saisies</span></span><span class="mut">›</span></button>` : ''}${body}</main>`;
}
/* sous-page Réglages › Affichage */
function pageDisplay() {
  const sw = setSw;
  return `${sw('Masquer les montants', 'hidden', S.settings.hidden, 'Utile en public. Aussi depuis l\'accueil.')}${BR && BR.lockAvailable ? sw('Verrouiller l\'app', 'lock', S.settings.lock, BR.lockAvailable() ? 'Empreinte ou code du téléphone à l\'ouverture et après 30 secondes en arrière-plan.' : 'Définissez d\'abord un verrouillage d\'écran sur le téléphone.', BR.lockAvailable() ? '' : 'disabled') : ''}${sw('Logos des banques · BETA', 'logos', S.settings.logos, 'Le téléphone télécharge l\'icône du site de chaque banque (ou via Google, DuckDuckGo), puis la garde en mémoire. Sans icône nette : pastille aux couleurs de la banque. Désactivé : aucun visuel.')}${sw('Rendement réel des livrets', 'realOn', S.settings.real, 'Vos intérêts face à l\'inflation, dans l\'onglet Épargne.')}${S.settings.real ? `<label class="lab" for="infl">Inflation sur un an (%)<input id="infl" class="in" inputmode="decimal" value="${S.settings.infl == null ? '' : num(S.settings.infl, 1)}" placeholder="${num(inflNow(), 1)} (auto)" data-ch="infl"></label><div class="mut" style="font-size:12px">Vide : chiffre officiel mis à jour chaque semaine (${inflSrc()}, ${num(S.settings.inflAuto ? S.settings.inflAuto.v : INFL, 1)} %).</div>` : ''}<button class="row" data-a="sub" data-v="help"><span class="grow">Visite guidée et aide</span><span class="mut">›</span></button>`;
}
/* sous-page Réglages › Fonctions optionnelles */
/* Modèles de fonctions : Simplifié (l'essentiel), Standard (les réglages d'origine), Avancé (tout, outils compris).
   Ils ne règlent que les fonctions d'usage : ni l'apparence (OLED, chiffre vivant, livret à tampons), ni les collections, ni le miroir,
   ni ce qui est en test (BETA). Simplifié garde l'épargne programmée si un versement est en cours, pour que son réglage reste visible. */
const FEAT_STD = ['cascade', 'abos', 'flux', 'frise', 'bilan', 'compare', 'dort', 'aside', 'prog', 'wrap', 'annee', 'wkAmt'], FEAT_ADV = ['ghost', 'cone', 'wkSep', 'inspect', 'rulesOn'];
const FEAT_MODELS = [
  ['simple', 'Simplifié', 'L\'essentiel : le reste à vivre et son calcul, la courbe, les opérations, l\'épargne et la Bourse. Analyses et conseils coupés.'],
  ['std', 'Standard', 'Les réglages d\'origine : analyses et conseils en plus, sans les outils de pointe.'],
  ['adv', 'Avancé', 'Tout : en plus, le fantôme, le cône d\'incertitude, la séparation des semaines, le mode inspection et vos règles signées.']];
const featModelOn = m => m === 'adv' ? FEAT_STD.concat(FEAT_ADV) : m === 'std' ? FEAT_STD : ['cascade'].concat(E.progPlans(S, T()).length ? ['prog'] : []);
const featIsOn = k => FEAT_STD.includes(k) ? featOn(k) : !!S.settings[k];
const featModel = () => (FEAT_MODELS.find(([m]) => { const on = featModelOn(m); return FEAT_STD.concat(FEAT_ADV).every(k => featIsOn(k) === on.includes(k)); }) || [null])[0];
function featModelsHTML() {
  const cur = featModel(), M = FEAT_MODELS.find(([m]) => m === cur);
  const d = M ? M[2] + (cur === 'simple' && featIsOn('prog') ? ' Votre épargne programmée reste.' : '') : 'Personnalisé : vos choix ci-dessous ne suivent aucun modèle.';
  return `<section><h2>Modèle</h2><div class="segs" role="group" aria-label="Modèle de fonctions">${FEAT_MODELS.map(([m, l]) => `<button class="seg${cur === m ? ' on' : ''}" data-a="featModel" data-v="${m}" aria-pressed="${cur === m}">${l}</button>`).join('')}</div><div class="mut" style="font-size:13px;margin-top:8px">${esc(d)} L'apparence et les collections ne changent pas.</div></section>`;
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
function pageOptions() {
  const opt = (k, l, sub, on) => `<label class="row" style="gap:10px;min-height:64px"><span class="grow">${l}<span class="sub">${sub}</span></span><input class="sw" type="checkbox" role="switch" data-ch="${k}" ${on ? 'checked' : ''}></label>`;
    return `<div class="mut">Gardez ce qui vous sert, coupez ce qui vous encombre : une fonction coupée disparaît entièrement de l'app. Les plus utiles sont activées d'office.</div>
${featModelsHTML()}
<section><h2>Comprendre les chiffres</h2>${opt('cascade', 'D\'où vient ce chiffre ?', 'Touchez le reste à vivre de l\'accueil : le calcul pas à pas, en cascade, puis une case par jour jusqu\'à la paie. Activé d\'office.', featOn('cascade'))}${opt('abos', 'Analyse des abonnements', 'En tête de Réglages › Chaque mois : vos abonnements comparés entre eux (loyer et charges écartés), ce que chacun coûte sur un an et ce que changerait son absence. Avec l\'IA, l\'avis de Claude. Activée d\'office.', featOn('abos'))}${opt('flux', 'Cash flow', 'En tête de Réglages › Chaque mois : où va l\'argent, du salaire au quotidien, en un diagramme de flux à toucher. Le mois type, ce cycle ou le mois moyen ; l\'image se partage. Activé d\'office.', featOn('flux'))}${opt('frise', 'La frise du prévisionnel', 'En tête de Réglages › Prévisionnel : chaque somme en attente à sa date, et le moment où elle compte. Activée d\'office.', featOn('frise'))}</section>
<section><h2>Cycles de paie</h2>${opt('bilan', 'Le bilan du cycle', 'À la paie : ce que le cycle a coûté, semaine par semaine, et ce qu\'il a laissé. Ouvert depuis l\'accueil, la notification du jour de paie et les fins de cycle. Activé d\'office.', featOn('bilan'))}${opt('compare', 'Comparer les cycles', 'Ce cycle contre les précédents, courbes superposées jour après jour, depuis l\'historique, les fins de cycle et le bilan. Activé d\'office.', featOn('compare'))}</section>
<section><h2>Apparence</h2>${opt('oled', 'Mode sombre OLED', 'Fond noir intégral : économise la batterie des écrans OLED, confortable le soir.', S.settings.oled)}${opt('live', 'Chiffre vivant', 'Le reste à vivre s\'affiche large après la paie et s\'affine jusqu\'à la suivante ; le bleu de l\'app se ternit au fil du cycle et vire à l\'orage au point bas.', S.settings.live)}${opt('passbook', 'Livret à tampons', 'Vos livrets en carnet d\'épargne d\'autrefois : lignes réglées, solde à chaque opération et tampon des intérêts au 31 décembre.', S.settings.passbook)}</section>
<section><h2>Courbe de l'accueil</h2>${opt('ghost', 'Le fantôme', 'Une ligne en pointillés : vous, si chaque jour depuis la paie avait coûté exactement le montant prévu. L\'étiquette de la courbe dit votre avance ou votre retard, d\'après vos saisies.', S.settings.ghost)}${opt('cone', 'Le cône d\'incertitude', 'La partie à venir de la courbe s\'entoure d\'une bande : là où votre solde sera 9 fois sur 10, d\'après vos écarts passés. Plus vous êtes régulier, plus elle est fine. Il faut au moins 6 mises à jour.', S.settings.cone)}${opt('wkAmt', 'Budget de chaque semaine', 'En bas de la courbe, le budget de chaque semaine ; celui de la semaine en cours en gras. Activé d\'office.', S.settings.wkAmt !== false)}${opt('wkSep', 'Séparation des semaines', 'Un trait pointillé vertical à chaque lundi : gris au-dessus de la courbe, blanc dans le bleu. On voit d\'un coup d\'œil où commence chaque semaine.', S.settings.wkSep)}</section>
<section><h2>Épargne</h2>${opt('aside', 'Mettre de côté', 'Sous le montant par jour de l\'accueil : ce qui peut partir sur un livret, une fois, sans que le compte descende trop bas d\'ici la paie suivante, la courbe avant et après, un profil prudent, équilibré ou ambitieux. Activé d\'office.', featOn('aside'))}${opt('prog', 'Épargne programmée', 'Un versement chaque mois vers un livret ou la Bourse, réglé dans Réglages (ou depuis Épargne et Bourse), compté dès aujourd\'hui et validé d\'un toucher le jour venu, rappelé dans la notification. Activé d\'office.', featOn('prog'))}${opt('dort', 'L\'argent qui dort', 'Ce que votre compte n\'utilise jamais, et où le placer : une carte dans l\'onglet Épargne, une ligne sur l\'accueil après la paie, une section du bilan. Activé d\'office.', featOn('dort'))}${opt('surplus', 'Épargner le surplus · BETA', 'Quand un cycle se termine au-dessus de la prévision, l\'app propose de virer la différence vers votre livret le mieux rémunéré qui n\'est pas plein.', S.settings.surplus)}</section>
<section><h2>Outils</h2>${opt('inspect', 'Mode inspection', 'Pour comprendre un écart : écart par compte dans chaque saisie, journal des modifications de soldes, vérification de cohérence et rapprochement d\'un compte avec les opérations de la banque.', S.settings.inspect)}</section>
<section><h2>Patrimoine</h2>${opt('annee', 'Votre année', 'En décembre et en janvier : le récap de l\'année en cartes, votre patrimoine rejoué mois par mois en mosaïque, ce qui a le plus bougé, ce que votre argent a rapporté, hors comptes courants. Une carte en tête de Patrimoine et d\'Épargne. Activé d\'office.', featOn('annee'))}</section>
<section><h2>Investissement</h2>${opt('wrap', 'Votre semaine en Bourse', 'Le vendredi après la clôture de Paris : le récap de la semaine en cartes, jour par jour, vos lignes, le marché, 52 semaines de recul. Une carte en tête de Bourse. Activé d\'office.', featOn('wrap'))}${featOn('wrap') ? opt('wrapPop', 'Ouvrir le récap tout seul', 'Une fois par semaine, à la première ouverture de l\'app du vendredi soir au lundi.', S.settings.wrapPop !== false) : ''}${opt('rulesOn', 'Mes règles signées', 'Écrivez vos règles d\'investisseur et signez-les du doigt. Un ordre qui en enfreint une vous montre votre signature.', S.settings.rulesOn)}${S.settings.rulesOn ? '<button class="row" data-a="sub" data-v="rules" style="min-height:52px"><span class="grow">Mes règles<span class="sub">' + ((S.rules || []).length ? (S.rules || []).length + ' règle' + ((S.rules || []).length > 1 ? 's' : '') + (S.ruleSig ? ' · signées' : ' · non signées') : 'Aucune pour l\'instant') + '</span></span><span class="mut">›</span></button>' : ''}</section>
<section><h2>En test</h2><div class="mut" style="font-size:13px;margin-bottom:4px">Des fonctions encore en rodage, coupées d'office et hors des modèles : leurs chiffres peuvent changer d'une version à l'autre.</div>${opt('age', 'L\'âge de votre argent <span class="beta">BETA</span>', 'Combien de jours votre argent reste sur vos comptes avant d\'être dépensé, d\'après vos mises à jour : à 30 jours, vous dépensez la paie précédente. Dans l\'historique des soldes.', S.settings.age === true)}${opt('xray', 'Ce que vous possédez vraiment <span class="beta">BETA</span>', 'À travers vos ETF : les entreprises, les pays et les secteurs que vous détenez, en euros, d\'après une table des grands indices embarquée dans l\'app (ordres de grandeur). Sur la page Bourse.', S.settings.xray === true)}${SY_ON ? (syPre() ? opt('sync', 'Synchro bancaire <span class="beta">BETA</span>', 'Versions de test seulement. Vos livrets mis à jour depuis la banque par Enable Banking : opérations importées et signalées, solde de la banque. Vos saisies à la main restent. Réglages › Synchro bancaire.', S.settings.sync === true) : '') : `<label class="row" style="gap:10px;min-height:64px;opacity:.5"><span class="grow">Synchro bancaire <span class="beta">BETA</span><span class="sub">En pause : vos livrets mis à jour depuis la banque, plus tard.</span></span><input class="sw" type="checkbox" role="switch" disabled aria-disabled="true"></label>`}</section>
<section><h2>Collections</h2>${opt('featCol', 'Collections Pokémon · ZebraDex', 'Valeur de vos cartes et scellés, importée de ZebraDex. Les versions propres aux collections finissent par P dans le journal.', colOn())}</section>`;
}
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  live: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  passbook: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  rulesOn: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  surplus: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  ghost: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  cone: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  wkAmt: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  wkSep: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  inspect: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  /* en test (BETA), coupées d'office : allumées seulement par true */
  age: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  xray: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  /* activées d'office (featOn) : coupées par false */
  cascade: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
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
