# 08. Trois calculs de la « dépense réelle par jour »

**Tranché par l'auteur le 8 déc. 2026 : A : une seule règle, hRate ; dailyEstimate la lit sur 21 jours (f39eb18).** Les patchs ont été appliqués ou abandonnés, puis retirés.

**Constat** (calc/history.js) :
- `dailyEstimate` (ajustement automatique sans IA) : intervalles des 21 derniers jours, total / heures actives, arrondi à 50 c ;
- `hRate` / `realPace` (« À votre rythme réel », statistiques) : 30 jours, chaque intervalle réparti heure par heure ;
- `dailyStats` (IA) : 28 jours complets, médiane, moyenne réduite, 7 derniers jours.
Le même mot « dépense réelle par jour » donne trois chiffres différents selon l'écran.

| Option | Plan |
|---|---|
| A. Un seul calcul de base (`hRate` sur N jours), les autres en dérivent | `dailyEstimate = hRate(21 j)` arrondi ; `dailyStats` garde ses jours complets pour l'IA mais lit la même répartition |
| B. Garder trois calculs, les nommer différemment à l'écran | textes seulement |
| C. Ne rien changer | |

**Recommandation : A**, en vérifiant sur l'historique réel que l'ajustement automatique ne saute pas. Change des montants affichés (montant par jour proposé).
