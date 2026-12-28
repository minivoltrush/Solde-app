# Architecture cible (étape 2)

## Principe

Deux mondes, un sens :

1. **`src/calc/` : les calculs.** Fonctions pures, testées sous Node. Elles reçoivent `S` et le jour, rendent des montants (centimes), des jours (entiers depuis 1970) ou des décisions. Elles ne lisent ni l'horloge, ni `ui`, ni le DOM. Chaque fichier est un module autonome (IIFE, `module.exports` sous Node, global dans la page), chargé par son propre `<script>`.
2. **`src/ui/<domaine>/` : l'interface.** Des fragments d'une seule portée : `build.py` les assemble, dans l'ordre de sa liste, à l'intérieur de l'IIFE de `web/app.js`. Ils appellent les calculs, jamais l'inverse.

Dans `ui/`, trois niveaux, toujours dans le même sens : l'écran (fonctions qui rendent du HTML) lit `S` et appelle les calculs ; les actions (`A`) modifient `S` puis demandent le rendu ; le socle (état, formats, rendu, événements) sert tout le monde.

## Arborescence

```
build.py                       liste ordonnée des fichiers (CALC, UI), assemblage de web/ et dist/
src/
  calc/                        pur, Node
    engine.js                  reste à vivre, opérations, paies, projection, saisie de soldes, plan des notifications, maximum de la semaine, avancée du cycle
    epargne.js                 épargne réglementée : barèmes, taux, opérations d'un livret, intérêts par quinzaine (complète E)
    bourse.js                  position d'une ligne, règle de la veille Yahoo, XIRR (complète E)
    history.js                 historique des soldes saisie par saisie, semaine, budget de la semaine, et leurs statistiques
                               (imprévus inhabituels, virements internes, ponctualité, rythme réel, dépense du quotidien)
    notification.js            la notification du jour : titre, ligne repliée, tableau (complète E)
    previsionnel.js            à recevoir et à débiter : montants retenus, rapprochement d'une hausse, retards
    selon-le-jour.js           ce que coûte chaque jour de la semaine, lu dans les mises à jour (complète E)
    flux.js · budget.js        le cash flow, et la paie en cours de l'onglet Budget (complètent E)
  ui/
    socle/        etat.js (S, ui, save, commit, audit) · formats.js · reseau.js · icones.js · rendu.js · formulaires.js
                  graphe-doigt.js · mesure.js · banques.js · actions.js (l'objet A et les actions générales ; chaque écran y ajoute les siennes) · navigation.js (le chemin suivi, les retours) · evenements.js · demarrage.js
    solde/        accueil.js · mise-a-jour.js · operations.js · semaine.js · quotidien.js · selon-le-jour.js · etsi.js · calendrier.js · cycles.js · ticket.js
    budget/       budget.js (l'onglet Budget) · apercus.js (ses lignes et ses vignettes) · raccourcis.js (« Fonctionnalités », en bas) · chaque-mois.js
    historique/   historique.js · entre-deux.js · detail.js · stats.js · inspection.js · reconstitution.js
    previsionnel/ recevoir.js · debiter.js · voyages.js · projet-jours.js · sur-mesure.js · courbe.js · page.js (Budget › Prévisionnel)
    epargne/      epargne.js · graphiques.js · livret.js · poches.js · projets.js · nouveau-projet.js · rendement-reel.js · reprise.js · parts-sociales.js · assurance-vie.js
    bourse/       bourse.js · cours.js · lignes.js · fiche.js · prevenir.js · ordres.js · comptes.js · guide-enveloppes.js · chiffres.js · frais.js
    patrimoine/   patrimoine.js · virements.js · paliers.js · collections-marche.js · collections-zebradex.js · collections-ecran.js
    reglages/     reglages.js · comptes.js · paies.js · notifications.js · donnees.js · premier-lancement.js · mise-a-jour-app.js · journal-des-versions.js (LOG)
    (chaque sous-page de Budget ou de Réglages est une fonction pageXxx dans le fichier de son domaine ; settings() garde l'accueil et la table)
    aide/         visite.js · film.js (l'explication animée) · guides.js (GUIDES) · guides-pas-a-pas.js · aide.js · fonctions.js (HELP_FEATS)
    ia/           ia.js · page.js · quotidien.js · bourse.js · export.js
    android/      notifications.js (fullPlan, syncNotif) · widgets.js (widgetSnap)
  style.css, banks.json, zb.js, archivo.woff2
android/                       inchangé (Java)
test/                          run.js, history.js (+ tests des nouveaux modules calc), golden.py, browser.py, blocs.js
```

`web/` garde ses noms : `engine.js`, `history.js` (copiés), un fichier par nouveau module de calcul, `app.js` (assemblé), `style.css`, `banks.js`, `zb.js`, `index.html`. La CI ne change pas.

## Choix et alternatives écartées

| Choix | Alternative écartée (une ligne) |
|---|---|
| `ui/` assemblé dans une seule IIFE, fragments partageant la portée | Un module par fichier avec exports explicites : réécriture de toutes les références croisées (476 noms), risque élevé pour une app sans relecture humaine. |
| `calc/` séparé de `ui/`, nommé par domaine | Calculs rangés dans chaque dossier de domaine : brouille le sens unique calcul → interface et le chargement Node. |
| `historique/` comme domaine à part entière | Sous `solde/` ou `reglages/` : c'est le plus gros bloc de l'app (20 % du code) et il a sa propre règle (écart). |
| Virements entre comptes dans `patrimoine/` | Dans `previsionnel/` : un virement immédiat n'est pas du prévisionnel, il relie tous les comptes du patrimoine. |
| `A` déclaré vide dans le socle, chaque écran y ajoute ses actions (`Object.assign(A, {…})`) | Un objet `A` par écran et un aiguillage : change le gestionnaire de clic et les noms d'actions. |
| Données lourdes dans leur propre fichier, dans le dossier de leur écran (`journal-des-versions.js`, `fonctions.js`, `guides.js`, `icones.js`) | Un dossier `donnees/` à part : on chercherait le journal des versions loin de son écran. |
| Les nouvelles fonctions de calcul rejoignent `engine.js` et `history.js` plutôt que de nouveaux modules (voir D13) | Un module par sujet (`cycle.js`, `quotidien.js`…) : des fichiers de dix lignes et des dépendances croisées vers `hChain`. |
| `engine.js` déplacé tel quel dans `calc/` | Le couper en `solde.js`, `epargne.js`, `bourse.js` : souhaitable (il mêle trois métiers), mais il est partagé par Node, la page et l'export `E` ; préparé dans `attente/`. |

## Test du futur

1. **Un nouvel écran** (ex. « Budget annuel » dans Épargne) : `src/ui/epargne/budget-annuel.js` (la fonction d'écran et ses actions via `Object.assign(A, …)`), une ligne dans la liste de `build.py`, une entrée dans la table des feuilles de `ui/socle/rendu.js` s'il s'agit d'une feuille, ou un lien dans `ui/epargne/epargne.js`. Si l'écran calcule un montant : `src/calc/…` et son test Node. Trois à quatre fichiers, tous nommés.
2. **Une nouvelle règle de calcul** (ex. « la mise de côté n'est retirée qu'après le 15 ») : `src/calc/engine.js` (`summary`) et `test/run.js`. L'accueil, les notifications et les widgets en héritent sans être touchés.
3. **Un nouveau contenu de notification** (ex. « rappel du loyer ») : la clé dans `KINDS` et un sujet (format en tête de `src/calc/notification.js`) dans `E.plan` (`src/calc/engine.js`) si c'est un calcul du moteur, ou dans `fullPlan` (`src/ui/android/notifications.js`) s'il dépend de l'interface ; la ligne d'aperçu dans `ui/reglages/notifications.js`. Java ne change pas (il affiche ce que le plan donne).

Aucune des trois ne touche « un peu partout ».

## Ce que l'architecture ne règle pas encore

- Le gestionnaire `change` (60 cas) reste dans le socle (`attente/09`).
- Les gabarits géants (`histPage`, `statsView`, `aiMarkdown`, `patri`) mélangent calcul et affichage ; leur découpage complet est préparé, pas fait (voir `bilan.md`).
