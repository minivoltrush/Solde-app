# Ménage (étape 6)

Méthode : analyse de `web/app.js` assemblé (acorn, hors du dépôt) : noms de premier niveau sans aucune référence, actions de `A` dont le nom n'apparaît nulle part ailleurs (ni `data-a`, ni chaîne, ni `A.nom`, ni Java). Suppression par vagues : une suppression peut rendre d'autres noms orphelins, on recommence jusqu'à zéro. À chaque vague : `build.py`, tests Node, golden identique.

## Supprimé

| Élément | Où | Preuve qu'il ne sert plus |
|---|---|---|
| `gFirst` | aide/guides.js | aucune référence |
| `bankList` | socle/banques.js | aucune référence |
| `colGains`, `colGainsBlock`, `zbItems`, `zbBlocks`, `zbSeries`, `colLines` | patrimoine/collections-ecran.js | aucune référence : restes de l'écran Collection d'avant « Page de la collection resserrée » (3.17.3) |
| `colItemSheet`, `rarOf`, `RAR`, `colChart`, `itemCalc`, `costOf` | collections-ecran.js | orphelins une fois les précédents retirés ; la feuille `colitem` n'était ouverte que par l'action `colItem` |
| `mkSection`, `mkSearch`, `mkFetch` | patrimoine/collections-marche.js | `mkSection` (recherche de prix du marché) n'était affiché que par les fonctions ci-dessus ; les deux autres n'étaient appelés que par ses actions |
| actions `colAll`, `colSort`, `colTab`, `colItem`, `colCostSave`, `colCostDel` | collections-ecran.js | aucun bouton ne les déclenche (leurs boutons étaient dans les fonctions supprimées) |
| actions `mkFind`, `mkPick`, `mkClose`, `mkRefresh`, `mkUnlink`, `mkRef` | collections-marche.js | idem (boutons dans `mkSection`) |
| actions `histDay`, `histDayV` | historique/historique.js | aucun bouton : l'historique utilise `hDayT` et `hZoom`. Le golden appelait `histDay` : il passe par `hDayT`, sortie identique (vérifiée avant suppression) |
| action `formSet_parts` | epargne/parts-sociales.js | corps vide, jamais déclenchée |
| noms `hActHours`, `hPass`, `pkCred`, `pkOpen`, `tripDly` dans la déstructuration de `HX` | socle/etat.js | jamais lus par l'interface (toujours utilisés dans calc/history.js) |
| 22 sélecteurs CSS : `.choice`, `.cell.void`, `.tl`, `.deck`, `.card.back`, `.decide`, `.bar3`, `.dj-g`, `.dj-list`, `.nt-opt`, `.dj-tab(s)`, `.dj-zoom …` | style.css | aucune de ces classes n'apparaît dans le code (recherche du mot entier dans `src/ui` et `src/calc`, classes construites dynamiquement vérifiées : `hw-bar${…}`, `dj-…`) |
| Bandeaux de section (`/* ---------- … ---------- */`) et commentaire orphelin « La chaîne des intervalles… » | fragments | remplacés par l'en-tête de chaque fichier (4.1) |
| Commentaire faux sur `KINDS` (4 contenus annoncés, 9 réels) | calc/engine.js | corrigé : liste complète |
| Cas `salary`, `addPay`, `kind` du gestionnaire `change` | socle/evenements.js | aucun champ ne porte ces `data-ch` (recherche dans src/ui) ; `addPay` aurait d'ailleurs planté (`pay.dates` n'existe plus depuis `normPay`). Retirés au découpage du gestionnaire (décision 9). |

Taille : `collections-ecran.js` passe de 25 à 9,5 Ko, `collections-marche.js` de 8 à 2 Ko.

## Laissé, avec la raison

| Élément | Raison |
|---|---|
| Reconstitution CSV (`rb*`, `RB_ON = false`) | désactivée mais voulue ; gardée et signalée par décision de l'auteur (`attente/06`) |
| `colVal`, `colGain`, `mkList`, `mkPrice`, `MK_REFS` | toujours utilisés : valeur retenue de la collection dans le patrimoine (prix choisi) |

Après les décisions de l'auteur : `WNext.java`, `drawNext`, les hôtes TCGdex et pokemontcg, le calendrier et ses styles `.cell` ont été retirés (attente/02 et 03).
