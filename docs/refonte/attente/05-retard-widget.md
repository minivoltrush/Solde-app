# 05. « En retard » : l'app et le widget ne disent pas toujours la même chose

**Tranché par l'auteur le 8 déc. 2026 : Oui : le seul widget qui affiche le retard (prochaines opérations) suit la règle « passée ou décochée », calculée dans E.plan (ac71b06).** Les patchs ont été appliqués ou abandonnés, puis retirés.

**Constat.** Trois définitions :
- accueil : en retard seulement une opération **décochée** à la mise à jour (`o.late`), « attendue aujourd'hui » le jour même ;
- `widgetSnap` (envoyé au widget) : `late = date passée non pointée OU décochée` ;
- `WidgetKit.late` (Java) : `date < aujourd'hui` seulement, **le drapeau envoyé est ignoré** quand la date est connue ; une opération décochée attendue aujourd'hui n'y est pas en retard.
Le widget compte aussi « à pointer » les opérations passées depuis la saisie, sans décochage : c'est voulu (3.40), mais contredit la règle « le retard ne s'affiche qu'après un décochage ».

| Option | Correctif |
|---|---|
| A. Aligner Java sur widgetSnap (date passée ou décochée) | `05-retard-widget.patch` (une ligne Java) |
| B. Une seule règle partout : retard = décochée | widgetSnap (`late: o.late != null`) et Java ; « à pointer » disparaît du widget |
| C. Ne rien changer | |

**Recommandation : A** : garde « à pointer » (utile sur le widget) et supprime la seule contradiction franche (décochée aujourd'hui).
