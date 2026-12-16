# 10. Vérification des mises à jour sur un dépôt au nom ancien

**Tranché par l'auteur le 8 déc. 2026 : Oui : minivoltrush/Solde-dev (ac71b06).** Les patchs ont été appliqués ou abandonnés, puis retirés.

**Constat.** `REPO = 'minivoltrush/Test-Repository'` (reglages/mise-a-jour-app.js) alors que le dépôt s'appelle `Solde-dev`. Cela fonctionne tant que GitHub redirige l'ancien nom ; si un dépôt reprend ce nom, la vérification lirait ses releases.

| Option | Correctif |
|---|---|
| A. Pointer sur Solde-dev | `10-depot-mises-a-jour.patch` (une ligne) |
| B. Garder | |

**Recommandation : A.**
