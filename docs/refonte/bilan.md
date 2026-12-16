# Bilan de la refonte de structure

Branche `refonte-structure`, version 3.40.4 (versionCode 117), APK de test : release `test-refonte-structure` (CI verte).

## 1. Fait, prouvé, pas prouvé

**Fait**
- Carte du code (`carte.md`), architecture (`architecture.md`), golden (`test/golden.py`, 136 références figées sur la 3.40.3 avant toute modification, commit seul).
- `src/app.js` (4 013 lignes, 680 Ko) découpé en 74 fragments dans `src/ui/<domaine>/`, assemblés par `build.py` ; `engine.js` et `history.js` dans `src/calc/`.
- Les 270 actions de `A` rangées avec leur écran ; les 16 sous-pages de `settings()` (32 Ko) devenues des fonctions dans leur domaine.
- Calculs sortis de l'interface : `calc/previsionnel.js` ; statistiques de l'historique dans `history.js` ; `cycleProg`, `weekMax`, `xirr`, `yahooQuote` dans le moteur. Trois règles écrites deux fois n'existent plus qu'une fois (avancée du cycle, maximum de la semaine, veille Yahoo JS/Java).
- Ménage (code mort de l'écran Collection, actions sans bouton, CSS) ; une correction (veille du cours dans le widget).

**Prouvé, et par quoi**
- Déplacement mécanique : `test/blocs.js` → « mêmes blocs, ordre différent (476 instructions) » ; `web/engine.js`, `history.js`, `index.html` identiques octet pour octet.
- Actions : `test/actions.js` → 270 actions au texte identique une à une.
- Chaque commit : `build.py`, `node test/run.js`, `test/browser.py`, `test/golden.py --check` verts. Golden déterministe (deux vérifications identiques à vide).
- Java : syntaxe vérifiée par `javac`, compilation de l'APK par la CI (succès).

**Pas prouvé**
- Le Java à l'exécution (pas d'émulateur) : la nouvelle règle de la veille dans le widget est relue et compilée, pas exécutée.
- Ce que le golden ne couvre pas (`golden.md`) : gestes au doigt, 58 cas sur 60 du gestionnaire `change`, CSS, réponses réelles de Yahoo et de Claude, parts sociales, assurance vie, ZebraDex.
- Le ménage CSS (22 sélecteurs) : prouvé par recherche dans le code, pas par le rendu.

## 2. Arborescence finale

```
src/calc/      engine.js 27 Ko · history.js 18 Ko · previsionnel.js 2 Ko
src/ui/socle/        11 fichiers  49 Ko   état, formats, réseau, icônes, rendu, formulaires, graphe au doigt, banques, actions, événements, démarrage
src/ui/solde/         9 fichiers  78 Ko   accueil, mise à jour, opérations, semaine, quotidien, Et si, calendrier, cycles, ticket
src/ui/historique/    5 fichiers  98 Ko   historique, détail, statistiques, inspection, reconstitution (désactivée, 42 Ko)
src/ui/previsionnel/  4 fichiers  27 Ko   à recevoir, à débiter, voyages, page
src/ui/epargne/       9 fichiers  85 Ko   épargne, graphiques, livret, carnet, projets, reprise, parts sociales, assurance vie, rendement réel
src/ui/bourse/       10 fichiers 106 Ko   Bourse, cours, lignes, fiche, ordres, comptes, guide des enveloppes, chiffres, frais, règles signées
src/ui/patrimoine/    6 fichiers  59 Ko   patrimoine, virements, paliers, collections (marché, ZebraDex, écran)
src/ui/reglages/      8 fichiers  55 Ko   réglages, comptes, paies, notifications, données, premier lancement, mises à jour, journal des versions
src/ui/aide/          5 fichiers  36 Ko   visite, guides, moteur des guides, aide, fiches (HELP_FEATS)
src/ui/ia/            5 fichiers  45 Ko   appel, page, quotidien, Bourse, export
src/ui/android/       2 fichiers   6 Ko   notifications (fullPlan), widgets (widgetSnap)
```
Plus gros fichiers : `historique/reconstitution.js` 42 Ko (désactivé), `historique/historique.js` 30 Ko, `patrimoine/patrimoine.js` 24 Ko, `bourse/chiffres.js` 24 Ko, `solde/semaine.js` 22 Ko, `reglages/journal-des-versions.js` 20 Ko (données). Taille totale de l'interface : 644 Ko contre 664 Ko pour l'ancien `app.js` (code mort retiré, en-têtes de fichiers ajoutés).

## 3. Tests

- Avant : 125 tests Node, `browser.py`.
- Après : **201 tests Node** (moteur 99 dont veille Yahoo, cycle, semaine et XIRR ; historique 60 ; prévisionnel 18 ; invariants 24, dont trois sur 200 états aléatoires chacun), `browser.py`, **golden de 136 sorties**. 1 invariant connu en échec, affiché à part (`attente/01`).

## 4. Ce qui est fait

**Ménage** (`menage.md`, preuves détaillées) : 14 fonctions et 12 actions de l'ancien écran Collection (orphelines depuis la 3.17.3), `histDay`/`histDayV`, `formSet_parts`, `bankList`, `gFirst`, 5 noms inutilisés de la déstructuration de `HX`, 22 sélecteurs CSS, bandeaux de section, commentaire faux de `KINDS`.

**Corrections appliquées**
1. Veille du cours dans le widget alignée sur l'app (Java `WidgetKit.quote` → règle de `E.yahooQuote`). **Change un montant affiché** : la variation du jour des widgets, dans le seul cas de repli (Yahoo sans clôture précédente : séance sans clôture ou point doublé). Journal : « Widgets : variation du jour calculée comme dans l'app. »

## 5. Ce qui est prémâché (`attente/`), à trancher d'un mot

1. **Voyage après la paie** : budget réservé dès maintenant (B) ou au cycle du voyage (A) ? Recommandation : **A** (garder) ; patch B prêt.
2. **Calendrier** : le retirer comme le dit CLAUDE.md (B) ou corriger CLAUDE.md (A) ? Recommandation : **B** ; patch prêt.
3. **Widget « À venir »** : le déclarer (A) ou le supprimer (B) ? Recommandation : **A** ; deux patchs prêts.
4. **Couper `engine.js`** en solde / épargne / Bourse : recommandation **oui**, au prochain chantier ; plan prêt.
5. **Retard dans le widget** : aligner Java sur l'app (A), retard = décochée partout (B), rien (C) ? Recommandation : **A** ; patch prêt.
6. **Reconstitution CSV** : garder désactivée (A), supprimer (B), réactiver (C) ? Recommandation : **A** ; plan de suppression prêt.
7. **« Par jour, aujourd'hui compris » le jour d'une saisie** : corriger le texte (A) ou le calcul (B) ? Recommandation : **A** ; deux patchs prêts.
8. **Trois calculs de la dépense réelle par jour** : un calcul de base (A), trois noms (B), rien (C) ? Recommandation : **A** ; plan prêt.
9. **Gestionnaire `change` par écran** : recommandation **oui**, après extension du golden ; plan prêt.
10. **Dépôt des mises à jour** (`Test-Repository` → `Solde-dev`) : recommandation **oui** ; patch prêt.

Tous les patchs passent `git apply --check` sur la branche ; après application : `python3 build.py`, puis les tests.

## 6. Décisions prises seul (`decisions.md`)

1. Assemblage : fragments dans une seule IIFE par `build.py` — plutôt que des modules avec exports.
2. Calculs dans `src/calc/` — plutôt que dans chaque dossier de domaine.
3. `engine.js` déplacé tel quel — sa coupe est préparée (`attente/04`).
4. Historique comme domaine à part — plutôt que sous Solde ou Réglages.
5. Virements dans Patrimoine — plutôt que Prévisionnel.
6. Actions par `Object.assign(A, …)` dans chaque écran — plutôt qu'un aiguillage par préfixe.
7. Données lourdes dans le dossier de leur écran — plutôt qu'un dossier `donnees/`.
8. Nouveaux calculs : reçoivent `S` et le jour, l'interface garde des enveloppes du même nom — plutôt que réécrire les appels.
9. Golden en boîte noire (boutons, faux pont Android) — plutôt qu'exposer l'intérieur de l'app.
10. Minuteries accélérées 20 fois dans le golden — plutôt que temps réel ou horloge simulée.
11. Preuve du déplacement par acorn installé à part — plutôt qu'une dépendance ou aucune preuve outillée.
12. Gestionnaire `change` laissé entier — faute de couverture golden.
13. Statistiques dans `history.js`, petites règles dans `engine.js` — plutôt qu'un module par sujet.
14. Version 3.40.4 — plutôt que 3.41.
15. Ménage CSS par recherche dans le code — sans preuve de rendu.
16. Collections : retrait de toute la cascade inatteignable — plutôt que les seuls noms orphelins.
17. Golden : attente après un changement d'onglet — plutôt que masquer la classe d'animation.

## 7. Fragilités notées, non traitées (`notes.md`)

- 39 `catch` vides, dont ceux de `save()` (un calcul en erreur est silencieux) et de l'envoi du plan à Android.
- `S` modifié en place à une soixantaine d'endroits (gestionnaire `change`, IA, paliers, visite, `save()` lui-même) : « Annuler » ne les couvre pas.
- Import d'un fichier : seul `banks` est vérifié.
- Seuil « dans le prévu » (10 €) et retrait de « (date supposée) » écrits en dur à plusieurs endroits.
- `dayPart` et `split` (répartition d'une journée) enfermés dans `histPage`, non testables sous Node ; `histPage`, `statsView`, `aiMarkdown`, `patri` calculent encore dans la fonction qui affiche.
- `WidgetKit.CLS` dépend de l'ordre de ses éléments.

## Suite : décisions de l'auteur appliquées (8 déc. 2026, version 3.41)

| # | Décision | Fait |
|---|---|---|
| 1 | A, garder | règle écrite dans l'Aide et CLAUDE.md ; l'invariant devient attendu |
| 2 | retirer le calendrier | segment Liste / Mois, `calendrier.js`, actions et styles retirés |
| 3 | supprimer `WNext` | classe, `drawNext`, hôtes TCGdex et pokemontcg retirés ; case 4 de `WidgetKit.CLS` vide |
| 4 | couper `engine.js` | `engine.js` 200 lignes, `epargne.js` 80, `bourse.js` 49 ; `E` garde ses 40 clés |
| 5 | aligner le retard du widget | le widget « prochaines opérations » marque « à pointer » une opération passée ou décochée, à sa date attendue (règle dans `E.plan`) |
| 6 | garder la reconstitution, la signaler | en-tête « fonction désactivée, gardée volontairement » et section de CLAUDE.md |
| 7 | texte | « Par jour, à partir de demain » le jour d'une saisie |
| 8 | une seule règle de dépense réelle | `dailyEstimate` lit `hRate` sur 21 jours ; change le montant proposé quand un intervalle déborde de la fenêtre |
| 9 | découper `change` | golden étendu d'abord (59 scènes, 195 sorties), puis table `CHG` : 59 cas dans 21 fichiers ; `salary`, `addPay`, `kind` (sans émetteur) retirés |
| 10 | bon dépôt | `minivoltrush/Solde-dev` |

Changent un montant ou un texte affiché : 2 (accueil sans calendrier), 5 (widget), 7 (libellé), 8 (montant par jour proposé). Journal 3.41 : 5 lignes. Tests : 204 réussis ; golden : 195 sorties, identique à chaque commit (ou réécrit pour une différence voulue, décrite dans le commit). Java : syntaxe vérifiée par `javac`, compilation par la CI.
