# Carte du code avant la refonte (étape 1)

État lu : branche `refonte-structure`, version 3.40.3. Aucun code modifié à cette étape.

## Les fichiers

| Fichier | Lignes | Rôle |
|---|---|---|
| `src/engine.js` | 272 | Moteur pur (Node) : reste à vivre, opérations, paies, jours ouvrés, projection, mise à jour des soldes, plan des notifications, épargne réglementée (taux, quinzaines), position d'une ligne de Bourse, import de l'ancien format. |
| `src/history.js` | 119 | Historique des soldes sans interface : chaîne des saisies (`hChain`), heures actives, semaine (`weekStat`), budget de la semaine (`pocket`). Fabrique `makeHistory(E, getS, getT, opt)`. |
| `src/app.js` | 4 013 (680 Ko) | Toute l'interface, dans une seule IIFE : 476 déclarations de premier niveau, dont l'objet `A` (270 actions, 548 lignes), `settings()` (32 Ko, 97 lignes), `histPage()` (26 Ko). |
| `src/style.css` | 411 | Styles. |
| `src/banks.json`, `src/zb.js` | | Banques et logos ; lecteur de la page ZebraDex (injecté par Java). |
| `android/…/*.java` | 960 | Coquille : `MainActivity` (WebView, pont, clé IA, verrou, HTTP), `Notifs` (notification du jour, alertes de cours), `WidgetKit` (dessin des widgets, cours Yahoo), `Widget`, `W*` (fournisseurs de widgets), `ZebraActivity`, récepteurs. |

`build.py` assemble : `dist/solde.html` (tout en un) et `web/` (fichiers séparés, copiés dans les assets par la CI).

## Les fonctionnalités, vues par l'utilisateur, et ce qui les réalise

Lignes de `src/app.js` entre parenthèses.

### Socle (partagé par tous les écrans)
- **État et sauvegarde** : `S`, `ui`, `load`, `save`, `commit`, `noteCycle`, `dailyHistTrack` (29-71). Journal d'audit des soldes bancaires : `audLoad/audSnap/audTrack` (14-22).
- **Formats** : `T`, `fmt`, `money`, `signed`, `tone`, `plain`, `dm`, `parse`, `days`, `num`, `lateTxt` (74-85) ; `MOIS`, `MOIS_L`, `MOIS_C`, `esc`, `$`.
- **Réseau** : `get`, `post`, `window.__httpDone` (88-97) ; sources ouvertes `ecbRate`, `figiIsin`, `loadInflation`, `inflNow/inflSrc` (98-117).
- **Rendu** : `render` (127-147), `segsFix`, `sheetHTML` (table des feuilles, 834), `head`, `field`, `amountBox`, `signChips` ; icônes `ICONS/ICOL/icon` (150-151).
- **Graphiques au doigt** : `SC`, `niceStep`, `scrubChart`, `scrubWrap`, `scrubAt`, `scrubEnd`, écouteurs pointer (576-625) ; courbe de l'accueil `scrub` (3986-3994).
- **Banques** : `BANKS`, `norm`, `bankFind`, `LOGOS`, `logoOf`, `bankBadge`, `bankField`, `pickerHTML`, `pickFilter`, `bankList`, `rememberBank` (2324-2359, 2634).
- **Événements et points d'entrée Android** : écouteurs `click` / `input` / `change` / `keydown` / `focusin` (3886-3983), `window.soldeAction/soldeBack/soldeResume/soldeInsets/soldeSnap/soldeLogoDone/soldeZb` (2330, 2419, 3997-4012), lancement (4009-4012).

### Solde (accueil)
- Écran : `home` (334-372), `chartHTML` (306-332), `homeLinks` (3190), `liveState` « chiffre vivant » (1045).
- Mise à jour des soldes : `updateSheet` (854), actions `openUpdate/saveUpdate/flip` ; moteur `E.due`, `E.update`.
- Opérations : `opSheet` (843), `opFrom`, actions `newExtra/newRule/editRule/editOp/saveOp/deleteOp/tpl` ; `FREQ`, `nextDue` (2841).
- Semaine : `weekLine`, `pkChart`, `pkNotif`, `pkWhen`, `pocketBlock`, `wkAmt/wkMax/wkPreview/wkLive/wkTotText/wkGoText`, `weekSheet`, `weekAutoFreeze`, `weeksBlock` (1076-1198) ; actions `weekOpen/wkStep/weekNav/weekSave/wkLineSet`.
- Et si… ? : `wifItem/wifState/wifRes/wifSheet/wifLive` (1720-1747), actions `wif*`.
- Calendrier : `calendar` (2845), actions `calMode/calMove/calDay`. **Toujours visible** (segment Liste / Mois de « À venir »), alors que CLAUDE.md le dit retiré en v2.
- Fins de cycle : `cyclePts/cycleRows/cyclesView` (2868-2895), surplus `bestLivret`, actions `surplusGo/surplusNo`.
- Ticket du dimanche : `isoWeek`, `recap` (3202-3241).

### Historique des soldes (Réglages › Historique)
- Calcul : `src/history.js`.
- Écran : `histPage` (1576-1672), `hDetail` (1221), `hOdd`, `hTransfers`, `hRange`, `hPunct`, `hSpark`, `hHm`, `hHours`, `PEN`, `hStatsAdv`, `hRate`, `realPace`, `histCsv` (1200-1710) ; feuille `histEditSheet`.
- Mode inspection : `insOn`, `bankIdOf`, `insMoves`, `insBanks`, `insBlock`, `audRow`, `audSheet`, `insCheck`, `chkSheet`, `rcAmounts/rcCtx/rcRes/rcSheet`, `lBanks` (1480-1558).
- Reconstitution depuis CSV (désactivée, `RB_ON = false`) : `csvRows` … `rbAsk` (1245-1478, 234 lignes), actions `rb*`.
- Actions `hist*`, `hDayT`, `hZoom`, `histOk`, `histMove`, `histCsv`, `paceOpen`.

### Prévisionnel (Réglages › Prévisionnel)
- À recevoir : `rvPend`, `rvMid`, `rvAmt`, `rvLate`, `rvDueTxt`, `rvTot`, `rvFit`, `rvMatch`, `rvRise`, `rvAsk` (1056-1074), `recvSheet` (2935) ; actions `newRecv/openRecv/saveRecv/deleteRecv/recvGot/recvUndo/rvGot/rvNo/goRecv`.
- À débiter : `pdPend`, `pdTot`, `pendSheet` ; actions `newPend/openPend/savePend/pendDone/pendUndo/deletePend`.
- Voyages : `tripOf`, `tripView`, `tripSheet`, `tripOpSheet` (2914-2970) ; actions `*Trip*` ; moteur `tripAt`, `tripRest`, `dailyOf` ; historique `tripDly`.
- Virements entre comptes : `addrList/addrName/addrOf`, `invFlow`, `depOf`, `moveWarn`, `moveSheet`, `moveRows`, `moveJournal` (1787-1842) ; actions `moveNew/moveEdit/moveSave/moveDel/mvRoom/mvAll/histMove`.

### Épargne
- Écran et livret : `YEAR/YEND`, `svYears … svTable`, `accInfo(Y)`, `savings`, `dualChart`, `yearBalance`, `interestChart`, `savingDetail`, `savingSheet`, `sopSheet`, `srateSheet` (375-492).
- Projets : `projInfo … checkProjects` (1750-1785). Carnet à tampons : `passbook` (1007). Rendement réel : `INFL`, `realMatch` (2898).
- Reprise d'historique par relevés (BETA) : `wizDates`, `wizHTML`, `openWizard`, `focusWiz`, `amountCents` (2362-2400).
- Parts sociales : `COOP`, `openParts`, `pwTotal`, `pwLots`, `pwHTML` (2625-2667). Assurance vie : `AV_*`, `avUcOf`, `ucVal`, `openAv`, `avClock`, `envClock`, `avLines`, `avTotals`, `avSplit`, `avLive`, `avHTML` (2672-2739).

### Bourse
- Écran : `invest` (540-574), `sparkline`, `pfChart`, `loadPf` ; fiche `detailSheet`, `loadDetail`, `RANGES` ; feuille `holdingSheet` (877).
- Cours : `quote`, `fx`, `loadFx`, `refresh`, `search` (668-714), `manualQuote`, `isUnlisted`.
- Comptes et enveloppes : `BG`, `ABROAD`, `PEA_CAP`, `envKey`, `accountsList`, `envMeta`, `syncAccounts`, `acctCash`, `cashOfEnv`, `cashAll`, `netDep`, `openBg`, `bgFacts`, `bgHTML`, `envSub` (2743-2838) ; `ENVS/ENVCOL/envOf/envName/envTag` ; `acctSheet` (980).
- Ordres et devises : `lineEur`, `ensureOrderFx`, `syncPos`, `oid`, `dec`, `closeOn`, `orderSheet`, `natOf`, `curLab`, `ordK`, `curField`, `cfHint`, `cfLive`, `toNat`, `pcurOf`, `orderRows` (2979-3057) ; moteur `E.position`.
- Bourse en chiffres : `MOIS_C`, `investStats` (893), `ZONE_DB`, `ZCOL`, `xirr`, `flowsOf`, `statsView`, `titlePicker`, `tlFilter`, `acctField` (2213-2312).
- Frais : `TER_DB`, `terOf`, `feesYear` (926-939). Règles signées : `RULE_KINDS`, `rulesPage`, `ruleText`, `ruleBreaks`, `ruleWarnHTML` ; signature au doigt (618-620). Nom court : `JARGON`, `shortName`.

### Patrimoine
- `PGREEN … LETTER`, `pset`, `peaNow`, `patriData`, `cssPat`, `svgPat`, `pmark`, `patriSeries`, `ptSeries`, `patriIsoChart`, `patriChart`, `patri`, `patriSheet` (3060-3189).
- Paliers (« caps symboliques ») : `CAPS`, `capValues`, `checkCaps` (941-960).
- Collections Pokémon (cachées par défaut) : `MK_REFS … mkSection` (2164-2210), `colOn … colCard`, `zb*` (2401-2622).

### Réglages
- `settings` (717-813) : toutes les sous-pages dans une seule fonction (banques, chaque mois, paies, quotidien, calculs, notifications avec aperçu, prévisionnel, collections, affichage, historique, options, règles, journal, données).
- Premier lancement : `onboarding` (819). Feuilles `paySheet`, `bankSheet`, `importSheet`.
- Données : `autoBackup`, `exportData`, `readFile`, `onFilePick` (3794-3916). Journal des versions et mise à jour : `LOG` (154-264, 19 Ko), `REPO`, `checkUpdate`.

### Aide
- Visite : `TOUR`, `coach` (281-303). Guides pas à pas : `gq/gH2/gFirst`, `GUIDES` (1848-1895), `guideEnter`, `guideShow`. Aide : `rateNow`, `capOf`, `pctOf`, `helpAssets`, `HELP_FEATS` (10 Ko), `helpPage` (1923-1969).
- Note : il n'existe pas de constante `HELP` ; CLAUDE.md parle de `HELP`, le code a `HELP_FEATS` et `helpAssets`.

### IA
- Appel : `AI_MODEL`, `aiHint`, `aiAvail`, `aiReady`, `aiAsk`, `aiRaw`, `aiTool`, `aiErrText`, marque `aiMark/claudeLogo/aiIco/aiLoading/aiTag` (1973-2029).
- Quotidien : `dailyStats`, `aiDaily`, `dailyAfterUpdate`, `dailyAiCard`, et le calcul simple `dailyEstimate`, `autoDaily` (2033-2162).
- Bourse : `AI_SONNET`, `yNews`, `aiBLines`, `aiBourse`, `aiBourseCard` (2088-2147). Page IA : `aiPage`.
- Export Markdown : `aiMarkdown` (3808-3861, 13 Ko), `exportAi`.

### Android
- Notifications : `fullPlan` (42-61) part de `E.plan` ; `syncNotif`, `syncNotifOff`. Widgets : `widgetSnap`, `syncWidgets` (962-978).
- Java : `Notifs.fire` lit le plan du jour ; `WidgetKit` dessine à partir de `widgetSnap` et rafraîchit les cours lui-même ; `Widget` (petit widget et liste « À venir ») lit le plan.

## Qui appelle qui

- **Sens général** : écran → calculs de `E` et de `HX` → formats. Les actions de `A` modifient `S` (copie puis `commit`, ou en place puis `save`), puis le gestionnaire de clic appelle `render()` sauf si l'action renvoie `true`.
- **Variables partagées** : `S` (état), `ui` (état d'interface, y compris le formulaire `ui.form`), `prev` (pour Annuler), `HX` (mémo de `hChain`), `SC` (graphiques au doigt), `LOGOS`, `waiting/reqId` (requêtes), `aiHintC`, `lastWidget`, `auditBal/auditSrc`.
- **Effets de bord cachés** :
  - `save()` fait bien plus qu'enregistrer : journal d'audit, `dailyHistTrack` (écrit `S.dailyHist`), `weekAutoFreeze` (écrit `S.weekDly`), `noteCycle` (écrit `S.cycles`), `syncAccounts` (écrit `S.invest.accounts`), `checkCaps` (écrit `S.caps`, `ui.flash`, notification Android), `checkProjects`, `localStorage`, puis `syncNotif` (plan, alertes, widgets vers Android).
  - `render()` vide le mémo de l'historique, calcule `liveState` (un `E.summary`), lance la visite et les guides.
  - Des fonctions d'affichage écrivent : `updateSheet` remplit `ui.form.np`, `acctSheet` lance `loadPf`, `savingDetail`/`rcSheet`/`histEditSheet` ferment la feuille (`ui.sheet = null`), `home` peut quitter la vue collection.
  - Écritures directes dans `localStorage` sans passer par `save()` : `loadInflation`, `checkUpdate`, `checkCaps`, `checkProjects`, `refresh`, `autoBackup`, `ensureOrderFx`.
  - `aiTool` écrit `S.settings.aiNoTemp/aiNoThinkOff` et appelle `save()` au milieu d'un appel réseau.
- **Ponts Android** : `BR.setPlan/setAlerts/setWidgets` (syncNotif), `BR.test` (caps, projets), `BR.saveFile/shareFile` (export), `BR.get/post/aiAsk` (réseau), `BR.logo`, `BR.zbOpen/zbRefresh`, `BR.setLock/lockAvailable`, `BR.notifAllowed/askNotif`, `BR.aiSetKey/aiKeyHint/aiClear`.

## Calcul mélangé à l'affichage

- `home` : écart au montant habituel, fin de cycle et surplus, alertes.
- `settings` › chaque mois : totaux mensuels (sorties, rentrées, moyenne par mois des opérations non mensuelles).
- `weekSheet`, `weeksBlock`, `histPage`, `hStatsAdv` : agrégats par jour, par semaine et par mois, séries, statistiques.
- `savings` : agrégats par année et sur 3 ans ; `savingDetail` : versements de l'année du PEL.
- `investStats`, `statsView` (flux, XIRR), `acctSheet`, `patriData`, `capValues`, `widgetSnap`, `recap`, `wifRes`, `realMatch`, `aiMarkdown` : chacun calcule ses montants dans la fonction qui les affiche.

## La même règle écrite plusieurs fois

1. **Variation du jour (veille)** : `quote` (JS) cherche la dernière clôture d'un jour antérieur à la dernière cotation, `WidgetKit.quote` (Java) prend l'avant-dernier point de la série quand Yahoo ne donne pas `previousClose`. Deux résultats différents dans le cas de repli (séance sans clôture, point doublé).
2. **Retard d'une échéance** : `widgetSnap` (`late: o.i < t || o.late != null`), `WidgetKit.late` (`i < aujourd'hui`, ignore le drapeau `late`), `E.plan` (`p: x.i < d`, lu par `Widget.java`), `lateTxt` à l'accueil. Le cas « attendue aujourd'hui » (late = aujourd'hui) est en retard pour le JS et pas pour le widget Java.
3. **Avancée du cycle** : la même formule dans `liveState` et `widgetSnap`.
4. **Lundi de la semaine** : `E.weekMon`, `weekMon` de history.js, et en ligne dans `hStatsAdv` (`t - (t + 3) % 7`) et `histPage` (`Math.floor((i + 3) / 7)`).
5. **Seuil « dans le prévu » (10 €)** : `ecartWord` et en ligne (`Math.abs(x.ord) <= 1000`) dans `weeksBlock`, `hDetail`, `histPage`, `weekSheet`.
6. **Dépense réelle par jour** : trois calculs différents : `dailyEstimate` (intervalles des 21 derniers jours), `hRate` / `realPace` (30 jours, réparti heure par heure), `dailyStats` (28 jours, jours complets, médiane et moyenne réduite).
7. **Soir / matin des notifications** : `(n.hour === undefined ? 20 : n.hour) >= 15` dans `E.plan` et `pkNotif`.
8. **Cours Yahoo** : `quote` (JS), `WidgetKit.quote` et `Notifs.alerts` (Java, prix seul).
9. **Espèces d'un compte de Bourse** : la somme des ordres en euros est écrite deux fois (`acctCash` et `netDep`).
10. **« (date supposée) »** retiré du libellé du salaire à au moins six endroits.

## Ce qui surprend

- `REPO = 'minivoltrush/Test-Repository'` alors que le dépôt s'appelle `Solde-dev` : la vérification de mise à jour compte sur la redirection de GitHub après renommage (non vérifié).
- Le calendrier, donné comme retiré en v2, est en place et visible.
- `WNext.java` existe, mais le manifeste ne le déclare pas.
- `KINDS` dans le moteur a 9 entrées, le commentaire au-dessus en décrit 4.
- `history.js` a deux `weekMon` exportés (le sien et celui du moteur via `E`).
- `S.history` (soldes par jour, 120 au plus) et `S.log` (saisies) coexistent : la courbe de l'accueil lit `history`, l'historique lit `log`.
- Les lignes très longues (347 lignes de plus de 400 caractères) rendent la lecture ligne à ligne difficile ; les gabarits HTML ont été lus en survol, la logique en entier.
- Je n'ai pas lu en détail : le contenu textuel de `HELP_FEATS`, `GUIDES` et `LOG`, ni le dessin des widgets Java (`WidgetKit`, 254 lignes) au-delà des cours et du retard.
