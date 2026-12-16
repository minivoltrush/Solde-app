# 03. Le widget « À venir » (WNext) n'est pas déclaré

**Tranché par l'auteur le 8 déc. 2026 : B : WNext et drawNext supprimés, hôtes TCGdex et pokemontcg retirés (ac71b06).** Les patchs ont été appliqués ou abandonnés, puis retirés.

**Constat.** `WNext.java` et son dessin `WidgetKit.drawNext` (jours de retard en rouge, « N à pointer ») existent, mais le manifeste ne déclare pas `WNext` : Android ne peut pas le proposer. Le widget « Solde · prochaines opérations » visible est l'ancien (`Widget.java`, lu dans le plan des notifications). Le journal 3.40 annonce « Widget À venir : jours de retard en rouge ».
Les hôtes `api.tcgdex.net` et `api.pokemontcg.io` restent autorisés dans `MainActivity.allowed()` alors que plus rien ne les appelle (ménage).

| Option | Correctif |
|---|---|
| A. Le déclarer | `03-widget-a-venir-option-a.patch` : receiver dans le manifeste, `res/xml/w_next.xml` (4 × 2), description. À tester sur le téléphone. |
| B. Le supprimer | `03-widget-a-venir-option-b.patch` : `WNext.java` supprimé, case 4 de `WidgetKit.CLS` vidée (l'indice des autres widgets ne bouge pas), hôtes TCGdex et pokemontcg retirés. `drawNext` reste, injoignable, à retirer ensuite. |

**Recommandation : A** : le code est fini et le journal l'annonce. Les deux options touchent le Java : preuve par la CI et un essai sur le téléphone.
