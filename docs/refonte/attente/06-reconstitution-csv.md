# 06. Reconstitution de l'historique depuis des relevés CSV (désactivée)

**Tranché par l'auteur le 8 déc. 2026 : Gardée, signalée désactivée dans son en-tête et dans CLAUDE.md (ce65b83).** Les patchs ont été appliqués ou abandonnés, puis retirés.

**Constat.** `RB_ON = false` depuis la 3.26.5. Le code reste : `historique/reconstitution.js` (≈ 39 Ko, 29 fonctions), 13 actions `rb*`, cas `rbBank/rbCol/rbSame/rbOk/rbfile` du gestionnaire `change`, branche `l.rec` de `hChain` et option `rbIsMonthly` de `makeHistory`, affichages `rec` dans l'historique. L'action `rbOpen` répond « Fonction désactivée pour l'instant ».
**Ce n'est pas du code mort** : fonction désactivée mais voulue.

| Option | Correctif |
|---|---|
| A. Garder en l'état | rien |
| B. La supprimer | plan : retirer `reconstitution.js` et sa ligne de build.py ; actions `rb*` ; cas `rb*` du gestionnaire `change` ; dans calc/history.js garder la lecture des saisies `rec` déjà enregistrées (sinon des historiques existants changent) mais retirer `rbIsMonthly` en le remplaçant par une lecture de `l.ops` marquées. Fichiers : src/ui/historique/reconstitution.js, socle/evenements.js, socle/etat.js, calc/history.js, historique/detail.js, historique/historique.js. |
| C. La réactiver | `RB_ON = true` (à tester avec de vrais relevés) |

**Recommandation : A** tant que la réactivation reste envisagée ; B sinon (−39 Ko).
