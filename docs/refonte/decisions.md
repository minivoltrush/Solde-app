# Décisions prises seul

Format : question ; options ; choix et pourquoi ; coût d'un retour en arrière ; étape et commit.

## D1. Comment assembler l'interface sans bundler ?
- Options : (a) fragments concaténés dans une seule IIFE par `build.py` ; (b) un module par fichier, exports et imports explicites via un espace de noms ; (c) laisser `app.js` entier.
- Choix : (a). Le code assemblé reste identique au code d'origine (preuve octet pour octet ou par blocs), aucune référence croisée n'est réécrite.
- Retour en arrière : concaténer les fichiers dans l'ordre de `build.py` redonne l'ancien `app.js`.
- Étape 4.1, commit « Refonte 4.1 ».

## D2. Où ranger les calculs purs ?
- Options : (a) `src/calc/` nommé par domaine ; (b) un fichier de calcul dans chaque dossier de domaine.
- Choix : (a), pour que le sens unique calcul → interface se voie dans l'arborescence et que Node charge tout `calc/` sans rien de l'interface.
- Retour en arrière : déplacer les fichiers, corriger la liste de `build.py` et les `require` des tests.
- Étape 2, appliqué en 4.1 et 4.2.

## D3. Garder `engine.js` entier ?
- Options : (a) le déplacer tel quel ; (b) le couper en trois (solde, épargne, Bourse).
- Choix : (a). Le coupage touche l'objet `E` utilisé partout et l'API Node des tests ; il est préparé dans `attente/04-couper-engine.md`.
- Retour en arrière : rien à défaire.
- Étape 4.1.

## D4. L'historique des soldes est-il un domaine ?
- Options : (a) dossier `historique/` ; (b) sous `solde/` ; (c) sous `reglages/` (où il s'affiche).
- Choix : (a). C'est le plus gros ensemble de l'app avec sa propre règle (l'écart) ; l'auteur le pense comme une fonctionnalité, pas comme un réglage.
- Retour en arrière : déplacer cinq fichiers, une ligne de `build.py` chacun.
- Étape 4.1.

## D5. Où vont les virements entre comptes ?
- Options : (a) `patrimoine/` ; (b) `previsionnel/` ; (c) un domaine `virements/`.
- Choix : (a). Un virement relie comptes courants, livrets et Bourse : c'est le patrimoine qui bouge. Seuls les virements programmés touchent au prévisionnel.
- Retour en arrière : déplacer un fichier.
- Étape 4.1.

## D6. Comment répartir les actions `A` par écran ?
- Options : (a) `const A = {}` dans le socle, puis `Object.assign(A, {…})` dans chaque fichier d'écran ; (b) un objet par écran et un aiguillage par préfixe ; (c) garder `A` entier.
- Choix : (a). Le gestionnaire de clic, les noms d'actions et les `data-a` ne changent pas.
- Retour en arrière : regrouper les blocs dans un seul objet.
- Étape 4.3.

## D7. Où vivent les grosses données (`LOG`, `HELP_FEATS`, `GUIDES`, `ICONS`) ?
- Options : (a) un fichier de données dans le dossier de leur écran ; (b) un dossier `donnees/`.
- Choix : (a), pour qu'on trouve le journal des versions à côté de son écran.
- Retour en arrière : déplacer quatre fichiers.
- Étape 4.1.

## D8. Les nouveaux modules de calcul reçoivent-ils `S` ou le lisent-ils ?
- Options : (a) ils reçoivent `S` et le jour en arguments ; l'interface garde des enveloppes du même nom (`rvTot()` appelle `R.rvTot(S, T())`) ; (b) fabrique à la `makeHistory(E, getS, getT)` ; (c) réécrire tous les appels.
- Choix : (a). Fonctions vraiment pures et testables, et aucun appel de l'interface à réécrire. `history.js` garde sa fabrique (déjà testée).
- Retour en arrière : remettre le corps dans l'enveloppe.
- Étape 4.2.

## D9. Le golden lit-il l'intérieur de l'app ?
- Options : (a) boîte noire : boutons `data-a` cliqués, sorties lues par le faux pont Android, `soldeSnap`, `localStorage` ; (b) exposer `A`, `ui`, `fullPlan` par une copie modifiée de `dist/`.
- Choix : (a). Le golden reste valable quoi qu'on déplace, puisqu'il ne dépend d'aucun nom interne.
- Retour en arrière : sans objet.
- Étape 3.

## D10. Minuteries accélérées dans le golden
- Options : (a) toutes les minuteries divisées par 20 (ordre gardé) ; (b) attendre en temps réel (1,5 s par scène au lancement) ; (c) horloge simulée de Playwright.
- Choix : (a) : 136 sorties en environ 2 minutes, ordre des minuteries inchangé. L'horloge simulée faisait aussi avancer `Date.now()`.
- Retour en arrière : retirer deux lignes du faux pont.
- Étape 3.

## D11. Outil de preuve du déplacement
- Options : (a) `test/blocs.js` et `test/actions.js`, qui utilisent acorn installé à part (hors dépendances de l'app) ; (b) une preuve sans analyseur (comparaison de lignes) ; (c) pas d'outil, le golden seul.
- Choix : (a). Une comparaison par jetons ignore commentaires et blancs et dit exactement « mêmes blocs, ordre différent ». Aucune dépendance ajoutée à l'app ni au build.
- Retour en arrière : supprimer deux fichiers de test.
- Étape 4.1.

## D12. Le gestionnaire `change` reste entier
- Options : (a) le découper par écran maintenant ; (b) le garder et préparer le découpage.
- Choix : (b). Le golden ne joue que 2 de ses 60 cas : un découpage n'y serait pas prouvé. Plan dans `attente/09`.
- Retour en arrière : sans objet.
- Étape 4.3.

## D13. Où vont les calculs sortis de l'interface ?
- Options : (a) dans `history.js` et `engine.js`, à côté des fonctions qu'ils utilisent ; (b) un nouveau module par sujet ; (c) un module `stats.js`.
- Choix : (a) pour les statistiques de l'historique (elles lisent `hChain`, `weekDays`, `hSpend`) et pour `cycleProg`, `weekMax`, `xirr`, `yahooQuote` (le moteur porte déjà la position Bourse) ; (b) pour le prévisionnel, sans dépendance. Le coût : `engine.js` grossit (330 lignes) ; sa coupe est préparée (`attente/04`).
- Retour en arrière : déplacer les fonctions, garder les mêmes noms dans `E`.
- Étape 4.2.

## D14. Version de la livraison
- Options : (a) 3.40.4 (versionCode 117) ; (b) 3.41.
- Choix : (a) : aucune fonction nouvelle, une correction.
- Retour en arrière : renuméroter.
- Étape 7.

## D15. Ménage du CSS sans golden
- Options : (a) retirer les sélecteurs dont aucune classe n'apparaît dans le code ; (b) ne rien retirer du CSS.
- Choix : (a), limité aux sélecteurs dont une classe est absente de tout le code JS (recherche du mot entier, classes dynamiques vérifiées une à une). Le golden fige le HTML, pas les styles : le risque est un style perdu sur un élément construit d'une façon non repérée.
- Retour en arrière : `git revert` du commit de ménage (CSS seul).
- Étape 6.

## D16. Collections : jusqu'où retirer ?
- Options : (a) retirer tout ce qui n'est plus atteignable (fonctions, actions sans bouton, cascade) ; (b) ne retirer que les noms sans aucune référence.
- Choix : (a), en gardant tout ce qui sert encore à la valeur de la collection dans le patrimoine (`colVal`, `colGain`, `mkPrice`). Le journal 3.17.3 (« Page de la collection resserrée ») confirme que ces écrans ont été retirés volontairement.
- Retour en arrière : `git revert` du commit de ménage.
- Étape 6.

## D17. Golden : attente après un changement d'onglet
- Options : (a) attendre 150 ms après `tab` (l'actualisation des cours se termine) ; (b) ignorer la classe d'animation `enter` dans la normalisation.
- Choix : (a) : ne masque rien de ce que l'app affiche.
- Retour en arrière : une ligne.
- Étape 4.2.
