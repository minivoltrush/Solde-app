# 09. Découper le gestionnaire `change` par écran

**Tranché par l'auteur le 8 déc. 2026 : Oui : golden étendu (ee90b44), gestionnaire découpé en table CHG (52f243c).** Les patchs ont été appliqués ou abandonnés, puis retirés.

**Constat.** `socle/evenements.js` porte un seul gestionnaire de 60 cas (`data-ch`) pour tous les écrans ; les actions `A`, elles, vivent déjà avec leur écran.
**Pourquoi pas fait.** Le golden ne joue que 2 de ces 60 cas : un découpage n'y serait pas prouvé. Certains cas partagent une copie `n = E.copy(S)` créée au milieu de la chaîne, d'autres retombent sur le `render()` final.

**Plan.** Une table `CH = {}` dans le socle ; chaque écran ajoute ses cas (`Object.assign(CH, { wkMode: el => …, … })`) ; le gestionnaire garde le cas spécial du virement, cherche `CH[k]`, puis les préfixes (`acctCash:`, `histNote:`, `histExc:`, `histErr:`, `aiF:`). Avant : ajouter au golden une scène par cas (60 scènes, +1 min).
**Recommandation : le faire**, après avoir étendu le golden.
