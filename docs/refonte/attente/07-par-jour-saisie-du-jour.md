# 07. « Par jour, aujourd'hui compris » sauf le jour d'une saisie

**Tranché par l'auteur le 8 déc. 2026 : A : texte « à partir de demain » le jour d'une saisie (ac71b06).** Les patchs ont été appliqués ou abandonnés, puis retirés.

**Constat.** `E.summary` divise le reste à vivre par les jours restants **à partir de demain** quand les soldes ont été saisis aujourd'hui (`first = t + 1` si `t === anchor`), mais l'accueil affiche toujours « Par jour, aujourd'hui compris ». Le texte contredit le chiffre ce jour-là.
**Preuve.** golden `parcours-maj.html` (saisie du jour) : même libellé, diviseur différent (`days = paie − demain`).

| Option | Correctif | Effet |
|---|---|---|
| A. Dire ce que le calcul fait | `07-par-jour-option-a.patch` : « Par jour, à partir de demain » le jour d'une saisie | aucun montant ne change |
| B. Compter aujourd'hui | `07-par-jour-option-b.patch` : diviseur à partir d'aujourd'hui | le par jour baisse le jour d'une saisie ; tests du moteur à mettre à jour (45,72 € → par jour sur 25 jours) |

**Recommandation : A** : après une saisie, le solde saisi tient déjà compte de la journée en cours ; le calcul actuel est cohérent, seul le texte est faux.
