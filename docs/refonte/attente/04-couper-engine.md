# 04. Couper calc/engine.js en trois métiers

**Tranché par l'auteur le 8 déc. 2026 : Oui : engine.js, epargne.js, bourse.js (1d969e2).** Les patchs ont été appliqués ou abandonnés, puis retirés.

**Constat.** `engine.js` (≈ 330 lignes) mêle le reste à vivre (opérations, paies, projection, saisie, plan), l'épargne réglementée (barèmes, taux, quinzaines) et la Bourse (position, XIRR, cours Yahoo). Un fichier, trois métiers.
**Pourquoi pas fait.** L'objet `E` est partagé par la page (window.Engine), Node (tests) et toute l'interface ; le couper change l'API publique. Rien de faux aujourd'hui.

**Plan (pas de patch : refonte d'organisation, à faire d'un bloc).**
1. `calc/epargne.js` : `LA`, `SAVING_TYPES`, `PEL_RATES`, `pelRate`, `openOf`, `rateList`, `rateAt`, `savingOps`, `savingAt`, `interest`, `migrateSaving` (dépend de `ops` : reçoit `E`).
2. `calc/bourse.js` : `position`, `xirr`, `yahooQuote`.
3. `engine.js` garde le reste à vivre et réunit l'API : `Object.assign(api, Epargne(api), Bourse)` pour que `E.xxx` ne change nulle part.
4. Fichiers touchés : src/calc/*, build.py (`CALC`), test/run.js (require). Preuve : golden identique, tests inchangés.

**Recommandation : le faire**, au prochain chantier sur l'épargne ou la Bourse.
