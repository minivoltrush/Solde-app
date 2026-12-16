# Solde : donner au code la forme de l'app

Lis CLAUDE.md en entier avant tout. Écris en français, de façon courte.

## Mode de travail : autonomie complète
Tu travailles seul, du début à la fin, sans poser de question et sans attendre de réponse.
- Chaque fois qu'une question de structure, d'architecture ou de décision se pose, tu ne bloques pas : tu choisis l'option **la plus prudente et la plus facile à défaire**, tu la consignes dans `docs/refonte/decisions.md`, et tu continues.
- Format de chaque décision : la question ; les options (2 ou 3) ; ton choix et pourquoi ; ce que coûterait revenir en arrière ; à quelle étape et dans quel commit.
- Toutes ces décisions sont présentées à l'auteur **une fois l'ensemble du travail terminé**, dans le bilan final. C'est lui qui tranchera ensuite.
- À la fin de cette session, une partie du travail est **faite** (réorganisation, ménage, corrections sans ambiguïté) et l'autre est **prémâchée** : diagnostiquée, avec ses options et un correctif prêt pour chacune, en attente du choix de l'auteur.

### Ce que tu fais seul, ce que tu prépares seulement
Tu fais seul tout ce dont le bon résultat ne fait pas de doute. Tu prépares sans l'appliquer tout ce qui demande une **intention** : un choix sur la façon dont l'app doit fonctionner, se présenter ou s'organiser.

Tu fais seul :
- la réorganisation (étapes 1 à 4) ;
- le ménage du code dont la preuve montre qu'il ne sert à rien (étape 6) ;
- la correction d'un bug quand le bon comportement est **sans ambiguïté** et que la correction reste locale (elle répare, elle ne repense pas) : une erreur ou un plantage, une contradiction avec une règle écrite dans CLAUDE.md ou dans l'Aide (`HELP`), une même règle qui donne deux résultats différents en JS et en Java, un texte qui contredit le chiffre affiché.

Tu prépares seulement (dossier `docs/refonte/attente/`, un fichier par sujet : le constat et sa preuve, les options, tes recommandations, et pour chaque option un correctif prêt à appliquer en `.patch`, ou, pour une refonte trop large pour un patch, le plan détaillé et les fichiers touchés) :
- tout bug dont le bon comportement peut se discuter ;
- toute refonte d'un calcul, même si tu la juges plus juste : formule, ordre des étapes, arrondis, ce qui est compté ou non dans un montant ;
- toute reconsidération de la manière d'aborder une fonctionnalité : une autre logique, un autre modèle, une autre source de données, une autre façon de faire la même chose ;
- tout changement profond d'une fonctionnalité : ce qu'elle fait, pour qui, quand, à partir de quoi ;
- tout changement de ce que l'utilisateur voit (textes, écrans, ergonomie, design) ;
- tout changement du format de `S` ou de `localStorage` ;
- toute suppression d'une fonctionnalité désactivée mais voulue (`RB_ON`, options cachées) ;
- tout choix d'infrastructure ou d'outillage (formateur, nouveaux tests en CI, découpage du CSS, etc.) ;
- tout ce qui touche aux sujets rejetés par l'auteur dans CLAUDE.md : ne les réintroduis jamais, même sous une autre forme.
- Branche de travail : `refonte-structure` (déjà créée, basée sur la dernière prerelease). Commite et pousse régulièrement (`git push origin refonte-structure`), au moins à la fin de chaque étape : le conteneur peut disparaître.
- Ne touche jamais à `main`, ne merge rien, n'ouvre pas de pull request.

## L'intention
Solde est une app personnelle qui va vivre et grandir pendant des années. Son interface tient aujourd'hui dans un seul fichier de 4 000 lignes, `src/app.js`, qui a poussé fonctionnalité après fonctionnalité. Elle marche, et l'auteur y tient.

Ta mission n'est pas de « ranger des fichiers ». Elle est de donner au code une forme qui reflète l'app telle que l'auteur la pense : on doit trouver en trente secondes où vit une fonctionnalité, comprendre la règle qu'elle applique, et pouvoir la modifier sans crainte.

Ce code est écrit et maintenu avec une IA, pas relu ligne à ligne par un humain. **Ce qui compte, c'est la structure, l'organisation et la clarté des responsabilités**, pas l'élégance de chaque ligne.

Prends le temps de bien faire. Une architecture juste vaut mieux qu'une réorganisation rapide.

## La règle qui passe avant tout
**Pendant la réorganisation (étapes 1 à 5), l'app ne change pas, en rien.** Mêmes écrans, mêmes textes, mêmes calculs au centime, mêmes notifications, mêmes widgets, même format de `S` et de `localStorage`.
- Aucune amélioration au passage, aucune correction de bug pendant la réorganisation.
- Ce que tu trouves de faux, de fragile ou d'incohérent, tu le notes dans `docs/refonte/notes.md` avec la preuve. Les corrections viennent après, à l'étape 7, une fois la réorganisation prouvée.
- Si une étape exige de changer un comportement, tu ne la fais pas : tu la consignes comme décision en attente et tu passes à la suite.
- « Je pense que c'est équivalent » ne suffit jamais : chaque étape se **prouve** (voir plus bas).

## Étape 1 : comprendre avant de couper (aucun code modifié)
Lis tout `src/` et `android/`, pas en diagonale. Puis écris `docs/refonte/carte.md` :
- chaque fonctionnalité, vue par l'utilisateur, et les fonctions qui la réalisent ;
- qui appelle qui : les dépendances réelles entre blocs, les variables partagées (`S`, `ui`, caches), les effets de bord cachés (`save`, `render`, `HX.clear`, ponts Android) ;
- où un calcul est mélangé à de l'affichage ;
- les endroits où la même règle métier est écrite deux fois (JS et Java compris : widgets, notifications) ;
- ce qui te surprend, ce que tu ne comprends pas. Dis-le franchement plutôt que de deviner.

## Étape 2 : proposer l'architecture, et la défendre
À partir de la carte, écris l'arborescence cible dans `docs/refonte/architecture.md`. Principes à tenir :
- **découpage par domaine fonctionnel**, comme l'auteur voit l'app (Solde, Épargne, Bourse, Patrimoine, Prévisionnel, Réglages, Aide, IA, Android), pas par type technique ;
- **les calculs ne vivent jamais dans l'interface** : toute fonction qui produit un montant, une date ou une décision est pure (elle reçoit `S` et le jour), vit à part comme `engine.js` et `history.js`, et se teste sous Node ;
- **une règle métier, un seul endroit** ;
- un fichier fait un seul métier, son nom dit ce qu'il contient, et il s'ouvre par 2 à 4 lignes : son rôle, ses dépendances, la règle qu'il applique ;
- les actions `A` vivent avec leur écran ;
- pas de framework, pas de bundler, pas de dépendance nouvelle : `build.py` assemble les fichiers dans un ordre déclaré dans une seule liste lisible.

Ne suis pas cette liste aveuglément : si le code réel suggère un meilleur découpage, retiens-le et explique pourquoi. Pour chaque choix discutable, donne l'alternative écartée en une ligne, et consigne-le dans `decisions.md`.

Puis fais le test du futur : pour trois évolutions plausibles (un nouvel écran, une nouvelle règle de calcul, un nouveau contenu de notification), montre quels fichiers on toucherait. Si la réponse est « un peu partout », l'architecture n'est pas bonne : reprends-la avant de continuer.

## Consignes de code

### Ce qui est exigé : structure, organisation, clarté
- **Un fichier, un métier.** Si tu ne peux pas décrire un fichier en une phrase sans « et », il faut le couper. Vise 150 à 500 lignes.
- **Une fonction, une tâche.** Elle calcule, ou elle affiche, ou elle enregistre, jamais deux des trois.
- **Trois niveaux, toujours dans le même sens** : le calcul (pur) ne connaît pas l'interface ; l'interface appelle le calcul ; les actions modifient l'état puis demandent le rendu. Aucune dépendance en sens inverse, aucune dépendance circulaire entre fichiers.
- **Fonctions pures pour tout calcul** : elles reçoivent `S` et le jour, ne lisent ni l'horloge, ni `ui`, ni le DOM, ne modifient pas leurs arguments.
- **Une règle métier, un seul endroit.** Quand elle doit exister aussi en Java (cours Yahoo, retard d'une échéance), le commentaire de chaque côté renvoie à l'autre.
- **Les gabarits HTML** : une fonction par bloc d'écran, assemblées par la fonction de l'écran, plutôt qu'un gabarit géant.
- **Les grosses données** (`LOG`, `HELP`, guides, barèmes) vivent dans leurs propres fichiers, séparées du code qui les affiche.
- **Chaque fichier s'ouvre par son en-tête** (rôle, dépendances, règle appliquée), et chaque fonction de calcul par une ligne : ce qu'elle renvoie, dans quelle unité (centimes ou euros, jour entier ou millisecondes).
- **Les commentaires disent pourquoi** : la règle métier, le piège évité, le cas limite.
- **Pas de code mort ni de code commenté** laissé en place : il est listé à l'étape de ménage.

### Ce qui est libre : le style ligne à ligne
Tu n'as pas à rendre chaque ligne parfaite pour un lecteur humain.
- Le style dense existant peut rester : noms courts (`S`, `ui`, `E`, `A`, `T()`, variables d'une lettre dans une petite portée), plusieurs instructions sur une ligne, lignes longues.
- Pas de campagne de renommage ni de reformatage général : chaque ligne réécrite sans nécessité est un risque pour rien.
- Reformate ou renomme seulement là où ça sert la structure : une fonction qu'on coupe en deux, un nom qui trompe sur ce qu'il contient, un nombre magique qui cache une règle métier (un seuil, un délai) et mérite une constante nommée.
- Dans le doute, choisis la structure la plus claire, pas la ligne la plus jolie.

### À noter sans changer (dans `notes.md`)
- Les endroits qui modifient `S` en place au lieu de passer par copie puis `commit`.
- Les `catch` vides, avec ce qu'ils avalent.
- Les données externes non validées à l'entrée (formulaire, Yahoo, fichier importé, action venue d'Android).

## Étape 3 : le filet de sécurité
Avant de déplacer une ligne, `test/golden.py` (Playwright, Chrome `/usr/bin/google-chrome`, état fixe, date et heure figées, faux `AndroidBridge` avec cours fictifs) fige :
- le HTML normalisé de chaque écran, sous-page et feuille ;
- ce qui part vers Android : `fullPlan`, `widgetSnap`, l'export Markdown IA ;
- l'état `S` après des parcours scriptés : mise à jour de soldes avec une opération décochée, ajout et modification d'opération, voyage, somme reçue, semaine fixée, ordre de Bourse.

Deux lancements donnent des fichiers identiques. Écris précisément ce qui n'est **pas** couvert, et pourquoi. Le Java n'est pas couvert par le golden : pour lui, la preuve est la compilation de l'APK et une relecture ligne à ligne du diff. Les références golden sont produites sur le code **avant** toute modification et commitées seules.

## Étape 4 : déplacer, puis séparer
1. **Déplacement mécanique** : couper, coller, rien d'autre. Preuve : le `web/app.js` assemblé est identique octet pour octet à l'ancien, ou ne diffère que par l'ordre des blocs, avec le diff justifié. Golden identique.
2. **Sortie des calculs** vers les modules purs, une fonction à la fois : extraction, test Node (un cas réel, un cas limite), golden identique, commit. Un commit par module.
3. **Découpage des fonctions qui mélangent** calcul, affichage et enregistrement, et des gabarits géants, un fichier à la fois. Un découpage qui change une sortie est une erreur, pas une amélioration : annule-le.

À chaque commit, tout est vert : `python3 build.py`, `node test/run.js`, `python3 test/browser.py`, `python3 test/golden.py --check`. Sinon, pas de commit.

## Étape 5 : éprouver la logique
Écris `docs/refonte/logique.md` : pour chaque fonctionnalité, la règle en une phrase, ses invariants, le test qui vérifie chacun. Au minimum :
- le reste à vivre ne dépend ni de `pend`, ni de `recv` non reçu, ni de `over.late`, ni du budget de la semaine ;
- « ce qui doit sortir est mis de côté tout de suite, ce qui doit rentrer ne compte qu'une fois arrivé », vérifié aussi sur des états aléatoires ;
- écart = variation réelle − opérations passées − quotidien attendu ; les parts d'une journée font la journée ;
- opération reportée : comptée au lendemain, retard affiché seulement après un décochage ;
- variation du jour = cours / clôture précédente de Yahoo, identique dans l'app et le widget ;
- voyage : quotidien suspendu, budget réparti, réserve exclue des opérations attendues ;
- paie réelle retenue, paie supposée après la dernière saisie ;
- la clé API ne revient jamais au WebView ; toute action reçue passe par la liste blanche de `runAction`.

Puis relis ton propre travail à contre-pied : cherche activement le cas qui casse chaque invariant (minuit, changement d'heure, fin de mois, 29 février, première utilisation sans saisie, montants masqués, solde négatif, deux saisies le même jour). Un invariant qui échoue est noté dans `notes.md` avec le test qui le montre (marqué comme connu pour l'instant). Il sera traité à l'étape 7.

## Étape 6 : ménage
Code mort, doublons, actions jamais appelées, classes Java absentes du manifeste (`WNext.java`), styles CSS jamais utilisés.
- Pour chaque élément, la preuve qu'il ne sert plus (recherche des `data-a`, `data-ch`, appels, références dans le manifeste), puis la suppression, un commit par élément ou par petit groupe, golden et tests verts.
- Exception : une fonctionnalité **désactivée mais voulue** (`RB_ON` et la reconstitution CSV, une option cachée) n'est pas du code mort. Elle va dans `attente/`.
- Liste tout dans `docs/refonte/menage.md` : supprimé, avec la preuve ; ou laissé, avec la raison.

## Étape 7 : corrections
Reprends `notes.md` et les invariants en échec, un point à la fois.
- **Sans ambiguïté** (voir « Ce que tu fais seul ») : un test qui échoue d'abord, la correction, le test qui passe, un commit par correction. Si le golden change, la différence est **attendue et expliquée** dans le message de commit, et le golden est mis à jour dans le même commit. Signale à part toute correction qui change un montant affiché.
- **Demande une intention** : rien n'est appliqué. Un fichier dans `attente/`, avec le constat, la preuve, les options et un `.patch` par option, vérifié pour s'appliquer proprement sur la branche à la fin du travail.
- Chaque correction faite donne une ligne très courte dans `LOG` (une ligne chacune, sans explication, comme le veut CLAUDE.md). Les explications, s'il en faut, vont dans `HELP`.

## Pour finir
- `CLAUDE.md` décrit la nouvelle carte : où ajouter un écran, un calcul, une action, une notification, un test.
- Prerelease : ajoute `refonte-structure` à `on.push.branches` dans `.github/workflows/apk.yml`, sur cette branche seulement, pour que l'APK de test se publie (`test-refonte-structure`). Vérifie que le build GitHub Actions passe.
- Version incrémentée (`versionCode` et `versionName`) ; dans `LOG`, la ligne « Code réorganisé, sans changement visible. », suivie des lignes des corrections faites.
- Écris `docs/refonte/bilan.md`, puis termine par le même bilan en message final :
  1. ce qui est fait, ce qui est prouvé (et par quoi), ce qui ne l'est pas ;
  2. l'arborescence finale et la taille des fichiers ;
  3. le nombre de tests avant et après ;
  4. **ce qui est fait** : le ménage (avec ses preuves), les corrections appliquées (en distinguant celles qui changent un montant) ;
  5. **ce qui est prémâché** : chaque sujet de `attente/`, numéroté, avec ta recommandation, pour que l'auteur tranche d'un mot ;
  6. **toutes les décisions prises seul**, regroupées et numérotées, chacune avec le choix fait et l'alternative ;
  7. les fragilités notées et non traitées.

## La manière
- Ne dis jamais « vérifié » pour ce que tu n'as pas exécuté.
- Dans le doute entre deux découpages, choisis celui dont les responsabilités sont les plus nettes, et consigne le doute.
