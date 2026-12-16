# Notes : ce qui est faux, fragile ou incohérent

Relevé pendant la réorganisation, sans rien changer sur le moment. Chaque point renvoie à son traitement.

## Incohérences de règles

| # | Constat | Preuve | Traitement |
|---|---|---|---|
| N1 | Veille du cours : l'app et le widget (Java) donnent deux résultats dans le cas de repli | `test/run.js` « veille : point du jour doublé » (JS) ; relecture de `WidgetKit.quote` | **corrigé** (étape 7, 3.40.4) |
| N2 | « En retard » : trois définitions (accueil, widgetSnap, WidgetKit) | relecture | tranché : widget aligné (3.41) |
| N3 | Budget d'un voyage après la paie non mis de côté tout de suite | `test/invariants.js` | tranché : gardé, règle écrite (3.41) |
| N4 | « Par jour, aujourd'hui compris » faux le jour d'une saisie | relecture de `E.summary` | tranché : texte corrigé (3.41) |
| N5 | Trois calculs de la dépense réelle par jour | relecture | tranché : une seule règle, hRate (3.41) |
| N6 | Calendrier dit retiré, toujours visible | golden | tranché : retiré (3.41) |
| N7 | Widget `WNext` codé, jamais déclaré | manifeste | tranché : supprimé (3.41) |
| N8 | Dépôt des mises à jour au nom ancien (`Test-Repository`) | `reglages/mise-a-jour-app.js` | tranché : corrigé (3.41) |
| N9 | Seuil « dans le prévu » (10 €) écrit en dur à cinq endroits (`ecartWord` et `Math.abs(…) <= 1000`) | grep | non traité : constante nommée à créer au prochain passage sur l'historique |
| N10 | « (date supposée) » retiré du libellé du salaire à six endroits | grep | non traité : une fonction `opLabel` dans le moteur |
| N11 | `CLAUDE.md` parle de `HELP` ; le code a `HELP_FEATS` | relecture | CLAUDE.md mis à jour |

## Modifications de `S` en place (au lieu de copie puis `commit`)

Comptage des affectations directes `S.xxx = …` hors copies, par fichier : socle/evenements.js 13 (gestionnaire `change` : `S.settings.*`, `S.daily.auto`), ia/bourse.js 6, reglages/notifications.js 4, patrimoine/paliers.js 4, aide/visite.js 4, socle/etat.js 3 (`dailyHistTrack`, `weekAutoFreeze`, `noteCycle` dans `save()`), solde/semaine.js 2, patrimoine/patrimoine.js 2, collections 3, ia 5, et une dans 12 autres fichiers. Conséquence : « Annuler » (`prev`) ne couvre pas ces changements, et `save()` écrit dans `S` pendant qu'il l'enregistre. Non traité (comportement d'Annuler à décider).

## `catch` vides et ce qu'ils avalent

39 au total (après le ménage). Les plus significatifs :
- `socle/etat.js` (6) : erreurs de `localStorage`, de l'audit, de `dailyHistTrack`/`weekAutoFreeze`, de `syncAccounts`, `checkCaps`, `checkProjects` dans `save()` : une erreur d'un de ces calculs est silencieuse et l'enregistrement continue.
- `android/notifications.js` (2) : un échec de `setPlan` ou `setAlerts` côté Android est silencieux (plus de notification sans avertissement).
- `android/widgets.js` (1) : un échec de `widgetSnap` laisse le widget à l'ancienne valeur.
- `socle/reseau.js` (2), `bourse/cours.js` (2) : réponse illisible des sources ouvertes → valeur absente.
- `socle/demarrage.js` (3), `reglages/donnees.js` (3), `ia/*` et `patrimoine/*` (9), divers (11).

## Données externes non validées à l'entrée

- **Yahoo** (`E.yahooQuote`) : suppose `indicators.quote[0]` présent ; un symbole sans cotation lève une erreur attrapée par `refresh` (cours « indisponible »). Les prix ne sont pas bornés (un prix 0 donne une variation infinie dans le widget Java : `prev != 0 ? … : 0` le protège, pas le JS).
- **Fichier importé** (`readFile`) : seul `banks` est vérifié ; un fichier « solde v2 » mal formé (ex. `monthly` absent) est accepté puis plante au premier calcul. Pas de validation des types.
- **ZebraDex** (`window.soldeZb`) : le JSON lu sur la page est utilisé tel quel (montants convertis par `zbEur`).
- **Réponses de Claude** (`aiTool`) : le montant proposé est borné par la fourchette (`dailyStats`), le reste est du texte affiché échappé.
- **Formulaires** : `parse` rejette les montants illisibles (NaN) ; les dates `<input type=date>` ne sont pas bornées partout (ordre daté de l'avenir accepté).
- **Actions venues d'Android** : liste blanche dans `MainActivity.runAction` (vérifiée par `test/invariants.js`).

## Fragilités

- `dayPart` et `split` (répartition d'une journée dans l'historique) sont des fermetures dans `histPage` : non testables sous Node. À sortir dans calc/history.js (non fait).
- `histPage`, `statsView`, `aiMarkdown`, `patri`, `settings` › notifications calculent dans la fonction qui affiche.
- Le golden ne couvre pas les gestes au doigt ni le Java (voir golden.md) ; le gestionnaire `change` est couvert depuis la 3.41, sauf fichiers, reconstitution, assurance vie et parts sociales.
- `WidgetKit.CLS` dépend de l'ordre de ses éléments (indice = type de widget).
