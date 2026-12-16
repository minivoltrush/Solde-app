# 01. Le budget d'un voyage après la paie n'est pas mis de côté tout de suite

**Tranché par l'auteur le 8 déc. 2026 : A : gardé ; règle écrite dans l'Aide et CLAUDE.md, l'invariant devient attendu (ac71b06).** Les patchs ont été appliqués ou abandonnés, puis retirés.

**Constat.** La réserve d'un voyage entre dans les opérations à `max(début du voyage, lendemain de la saisie)` (`E.ops`, calc/engine.js). Un voyage qui commence après la prochaine paie ne baisse donc pas le reste à vivre d'aujourd'hui : il ne pèse que sur le cycle où il commence.
**Preuve.** `test/invariants.js`, invariant marqué CONNU : « voyage après la paie : budget mis de côté tout de suite » (114 308 au lieu de 84 308 pour un budget de 300 €).
**Pourquoi c'est à trancher.** La règle écrite (« ce qui doit sortir est mis de côté tout de suite ») dit l'option B ; le code actuel répond « chaque cycle paie ses voyages », ce qui se défend aussi.

| Option | Effet | Correctif |
|---|---|---|
| A. Garder | un voyage en février pèse sur le cycle de février | rien ; préciser la règle dans l'Aide et CLAUDE.md, passer l'invariant en « attendu » |
| B. Réserver dès maintenant | tout voyage connu baisse le reste à vivre du cycle en cours | `01-voyage-apres-paie-option-b.patch` (une ligne du moteur), puis `python3 build.py` ; changer `known(…)` en `eq(…)` dans test/invariants.js |

**Recommandation : A**, si l'intention est de lisser l'effort sur le cycle du voyage ; B si l'app doit être strictement prudente. Changer un montant affiché : B, oui (reste à vivre, par jour, courbe).
