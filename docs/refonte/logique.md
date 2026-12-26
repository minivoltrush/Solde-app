# La logique, règle par règle (étape 5)

Pour chaque fonctionnalité : la règle en une phrase, ses invariants et le test qui les vérifie. `node test/run.js` les exécute tous (201 aujourd'hui) ; un invariant connu en échec est affiché « CONNU » sans faire échouer la suite.

| Fonctionnalité | Règle | Invariant | Test |
|---|---|---|---|
| Reste à vivre | solde estimé + opérations jusqu'à la veille de la paie − mise de côté | égalité exacte sur 200 états aléatoires | invariants.js « reste à vivre = soldes + opérations… » |
| | ne dépend que des opérations prévues | indépendant de `pend`, `recv` non reçu, `over.late`, budget de la semaine (`daily.carry`) — 200 états | invariants.js « rav indépendant… » |
| Prévisionnel | ce qui doit sortir est mis de côté tout de suite, ce qui doit rentrer ne compte qu'une fois arrivé | une dépense prévue avant la paie baisse le reste à vivre d'autant ; une somme à recevoir, même échue, n'y entre jamais — 200 états | invariants.js « prévisionnel… » |
| | | voyage avant la paie : budget réservé ; **voyage après la paie : CONNU en échec** | invariants.js, `attente/01` |
| Par jour | reste à vivre / jours restants hors voyage | jours de voyage exclus | invariants.js « voyage : jours de voyage hors par jour » ; run.js « par jour » |
| Opération reportée | décochée : comptée au lendemain, date attendue gardée pour l'affichage | comptée à J+1 ; retard = date attendue ; sans décochage aucun retard ; reste à vivre identique avec ou sans l'affichage | invariants.js « reportée… » ; run.js « retard : … » |
| Paie | paie réelle saisie retenue ; au-delà, jour habituel après la dernière connue, en jours ouvrés si l'option est cochée | 29 février, 30 avril, dimanche avancé au vendredi | invariants.js « paie… » ; run.js « paie supposée » |
| Saisie de soldes | deux saisies le même jour : la seconde repart du solde de la première | estimation = solde saisi, ancre inchangée | invariants.js « deux saisies… » |
| Historique | écart = variation réelle − opérations passées − quotidien attendu | égalité pour chaque saisie de l'état du golden | history.js « i: écart = … » |
| | quotidien attendu au prorata des heures actives | nuit sans quotidien ; minuit sans heure active ; heure d'été et d'hiver : 14 h par journée | history.js « h: nuit… », « i: minuit… », « i: heure d'été », « h: heure d'hiver » |
| | une heure pèse le montant prévu de son jour, projet compris (`hWSplit`) | tout dépensé comme prévu : aucun écart nulle part, quel que soit le rythme des mises à jour | sur-mesure.js « tout comme prévu » |
| | les parts d'une journée font la journée (`hDays`) | somme des parts par jour = dépense des intervalles | history.js « i: parts des jours… » |
| | salaire non coché reconnu à 4 jours près | | history.js « h: salaire reconnu », « h: paie trop loin » |
| Voyage (« Je pars ») | quotidien suspendu, budget réparti par jour, réserve exclue des opérations attendues ; une dépense notée est une opération (« Je reste » : le quotidien continue) | `dailyOf` = 0 pendant le séjour ; quotidien du voyage = budget / jours | invariants.js « voyage : quotidien suspendu » ; history.js « h: quotidien du voyage » |
| Voyage ou projet, « Sur mesure » | un seul calcul (`tripRun`) : dépenses notées, vie lue dans les saisies, vie estimée et vie à venir, chacune à sa place ; un réglage sans effet est coupé et dit pourquoi | notées + vie + estimée + à venir + libre = budget, au centime ; dépenser dans le montant du jour ne bouge pas le reste à vivre ; la semaine et la page disent le même chiffre | sur-mesure.js |
| Quotidien habituel (vrai quotidien, rythme, semaine type, ajustement) | jours d'un voyage, ou d'un projet qui a son propre montant, écartés, avec les intervalles qui en touchent un | une fête plus chère ne change pas l'estimation des jours ordinaires, quel que soit le rythme des mises à jour | sur-mesure.js « quotidien habituel » |
| Quotidien selon le jour | la semaine garde son total, partagé selon ce que chaque jour coûte d'habitude ; relu chaque lundi avec ce qu'on savait ce lundi-là | somme des sept jours = 7 × la moyenne, au centime ; écart de chaque mise à jour recalculé = historique refait ; coupé, tout redevient identique ; le reste à vivre du jour d'une mise à jour ne bouge pas | selon-le-jour.js |
| Semaine | budget crédité chaque matin, dépense réelle retirée ; rien avant la première saisie | | history.js « b: … », « i: sans saisie… » |
| | toute dépense compte sur un jour et un seul ; la nuit est au jour qui finit | somme des jours = somme des semaines = tout ce qui a été dépensé ; le projet compte ce que la semaine lui compte ; rien ne bouge à minuit | regles-semaine.js |
| | un jour de projet fini vaut ce qu'il a coûté, son reste retourne au projet | marge ≤ à dépenser ; prévu à ce jour ≤ budget de la semaine ; à dépenser = jours ordinaires + ce que la page du projet laisse aujourd'hui | regles-semaine.js |
| | l'écart d'un jour ne dépend ni du nombre de saisies, ni du jour où la banque débite | une saisie par jour ou plusieurs, débit le jour même ou plus tard : même écart ; dépenser ce que l'app laisse : aucun écart | regles-semaine.js |
| | ce qui est annoncé est ce qui s'affichera | demain, chaque jour, dimanche soir, widget et accueil, jour et nuit | regles-semaine.js ; browser.py « le budget de la semaine » |
| | un soir passé garde le chiffre affiché ce soir-là, sauf achat noté à l'avance pour un jour suivant | relu n'importe quel jour suivant, tous types de projet | regles-semaine.js |
| | les montants d'une bulle de la semaine s'additionnent | départ + part − dépense = le soir, jours passés, sans saisie et à venir | browser.py « le budget de la semaine » |
| | maximum = par jour sans le montant fixé de la semaine | | run.js « semaine : … » |
| À recevoir / à débiter | montant retenu, rapprochement d'une hausse, retard | | previsionnel.js (18 tests) |
| Variation du jour | cours / clôture précédente de Yahoo, la même dans l'app et le widget | séance sans clôture sautée, point doublé ignoré | run.js « veille : … » (JS) ; **Java** : même règle depuis la 3.40.4, preuve par relecture et compilation (CI), pas de test exécuté |
| Notifications | 60 jours de plan ; le masquage est fait par l'interface | | invariants.js « plan : 60 jours » ; golden `android-plan.json`, `android-plan-masque.json` |
| Sécurité Android | la clé API ne revient jamais au WebView ; toute action passe par la liste blanche de `runAction` | seules `aiKeyHint`, `aiSetKey`, `saveFile` renvoient du texte, et les deux premières seulement les 4 derniers caractères ; `soldeAction` ne traite que des actions de la liste | invariants.js « clé : … », « actions : … » (lecture du code Java) |
| Première utilisation | un état sans saisie se calcule sans erreur | | invariants.js « première utilisation » ; history.js « i: sans saisie… » ; golden `ecran-premier-lancement*` |
| Montants masqués | aucun montant dans le plan envoyé au téléphone | | golden `android-plan-masque.json` |
| Solde négatif | le passage sous zéro est signalé | | invariants.js « solde négatif » |

## Relecture à contre-pied

Cas cherchés pour casser chaque invariant : minuit (aucune heure active), changement d'heure (été et hiver), fin de mois (paie le 31), 29 février, première utilisation sans saisie, montants masqués, solde négatif, deux saisies le même jour, voyage avant et après la paie, 200 états aléatoires (paie du 1 au 31, opérations trimestrielles et annuelles, jours ouvrés, mise de côté).

Un seul invariant tombe : le budget d'un voyage après la paie (`attente/01`). Deux contradictions de texte ou de règle ont été trouvées en relisant plutôt qu'en testant : le « par jour » le jour d'une saisie (`attente/07`) et la définition du retard dans le widget (`attente/05`).
