# Solde

App Android : **combien je peux dépenser jusqu'à ma prochaine paie**, et où en est mon patrimoine.
Une app d'information avant tout : tout reste sur le téléphone, sans compte ni serveur.

<p>
<img src="docs/accueil.png" width="200" alt="Accueil : reste à vivre et courbe jusqu'à la paie">
<img src="docs/budget.png" width="200" alt="Budget : ce que devient la paie, poste par poste">
<img src="docs/historique.png" width="200" alt="Historique des soldes : réel et attendu">
<img src="docs/previsionnel.png" width="200" alt="Prévisionnel : à recevoir, à débiter, voyages">
</p>
<p>
<img src="docs/epargne.png" width="200" alt="Épargne : livrets, intérêts et plafonds">
<img src="docs/bourse.png" width="200" alt="Bourse : portefeuille, évolution et lignes">
<img src="docs/patrimoine.png" width="200" alt="Patrimoine : comptes, livrets et Bourse">
</p>

<sub>Captures et animations sur des données et des cours fictifs (`python3 test/screens.py`).</sub>

## En mouvement

| | |
| :---: | :---: |
| <img src="docs/courbe.gif" width="230" alt="Glisser sur la courbe jusqu'à la paie"> | <img src="docs/mise-a-jour.gif" width="230" alt="Mettre à jour un solde et lire l'écart"> |
| **La courbe jusqu'à la paie** : le doigt lit le solde prévu jour par jour, jusqu'au point bas. | **Mise à jour des soldes** : un montant saisi, et l'historique explique l'écart avec le prévu. |
| <img src="docs/semaine.gif" width="230" alt="Budget de la semaine, jour par jour"> | <img src="docs/patrimoine.gif" width="230" alt="Isoler une catégorie du patrimoine"> |
| **Budget de la semaine** : crédité chaque matin, la dépense réelle en sort, jour par jour. | **Patrimoine** : toucher une couleur isole le LEP, à sa propre échelle, puis retour à la vue empilée. |
| <img src="docs/bourse.gif" width="230" alt="Bourse : périodes et détail d'une ligne"> | |
| **Bourse** : évolution sur 1 mois, 1 an, 5 ans, puis le détail d'une ligne avec ses ordres. | |

## Ce qu'elle fait

- **Reste à vivre** jusqu'à la paie, et par jour : solde saisi, opérations mensuelles et exceptionnelles, dépense quotidienne prévue. La courbe montre le point bas et la veille de paie.
- **Budget** : ce que devient chaque paie, poste par poste (parti, à venir), et ce qui en reste libre.
- **Mise à jour des soldes** en quelques secondes. L'app compare au solde attendu et explique l'écart : dépassement, marge ou « dans le prévu ».
- **Budget de la semaine** : le montant du jour crédité chaque matin, la dépense réelle déduite.
- **Prévisionnel** : voyages (budget réservé), sommes à recevoir (comptées une fois arrivées), dépenses pas encore débitées.
- **Notifications** quotidiennes et **widgets** Android.
- **Épargne** : livrets réglementés (Livret A, LEP, LDDS…) au barème officiel, intérêts de l'année calculés par quinzaine, place restante avant le plafond, projets : un objectif d'épargne avec sa date, ou un achat (une « poche », la part d'un livret gardée pour lui), virements entre comptes, rendement réel face à l'inflation.
- **Bourse** : PEA, compte-titres, PER et assurance vie ; ETF et actions avec cours Yahoo Finance, ordres d'achat et de vente, PRU, plus-values latentes, rendement annualisé, frais (TER, courtage), alertes de cours et courbe « valeur contre versé ».
- **Biens et dettes** : un logement (indice officiel des prix de sa zone), un véhicule, des prêts calculés au centime ; ce qui est vraiment à vous.
- **Patrimoine** : comptes, livrets et Bourse empilés dans le temps, lecture au doigt, une catégorie isolée d'un toucher.
- **IA facultative** (Claude, avec votre propre clé, chiffrée sur le téléphone) pour ajuster la dépense quotidienne.
- **Aide** : une recherche, les gestes courants étape par étape, une page par sujet.
- **Mode test** : six mois de données fictives pour tout essayer avant de saisir les siennes (premier lancement, ou Réglages › Aide). Vos données n'y sont jamais mêlées.

## Installer, et vérifier que c'est la bonne

L'APK se télécharge dans la release [`latest`](../../releases/tag/latest). Il n'est publié que là, compilé et signé par GitHub Actions depuis ce dépôt.

Empreinte SHA-256 du certificat de signature de l'auteur :

```
61:EB:BE:23:87:FE:B4:22:5D:F2:07:2F:2D:E4:99:E4:62:B2:4B:C4:D5:9D:5C:2A:0D:85:A3:EA:8D:F8:8C:9A
```

- L'app l'affiche dans **Réglages › Journal des versions**, avec « Copie officielle » si c'est bien celle-ci.
- Les notes de chaque release la redonnent, avec le SHA-256 du fichier APK.
- Une autre empreinte : la copie ne vient pas de ce dépôt. Ne l'installez pas et ne lui confiez pas vos données. Android refuse de toute façon qu'elle remplace une app déjà installée.

## Sécurité et vie privée

- Tout reste sur le téléphone : pas de compte, pas de serveur, aucune donnée envoyée à l'auteur. Si vous le choisissez, une copie de vos sauvegardes va dans votre propre Google Drive, chiffrée si vous lui donnez un code.
- La page de l'app n'a aucun accès au réseau (Content-Security-Policy). Les cours de Bourse et Claude passent par le code Android, limité à quelques adresses.
- **Vous choisissez ce que l'app contacte** : au premier lancement, puis dans Réglages › Accès à Internet, service par service, avec un interrupteur « Tout couper » qui vaut aussi pour les widgets et les copies en ligne.
- La clé API Claude, si vous en mettez une, est chiffrée par le Keystore Android et ne revient jamais à la page.
- Aucune permission sensible : pas d'accès aux notifications, aux SMS ni aux autres apps.
- Une faille ? Signalez-la en privé : onglet **Security › Report a vulnerability** du dépôt, pas dans une issue publique.
- Le détail est dans la [politique de confidentialité](CONFIDENTIALITE.md).

## Développement

| Fichier | Rôle |
| --- | --- |
| `src/calc/` | Calculs purs, testés sous Node : reste à vivre, projection, paies, historique, épargne, Bourse |
| `src/ui/<domaine>/`, `src/style.css` | Interface (WebView), un dossier par domaine |
| `android/` | Coquille Java : WebView, notifications, widgets, Keystore |
| `CLAUDE.md`, `docs/refonte/` | Règles du projet, architecture et décisions |

```
python3 build.py        # src/ → web/ (embarqué dans l'APK) et dist/solde.html
node test/run.js        # tests du moteur et de l'historique
python3 test/browser.py # rendu dans Chrome headless
python3 test/securite.py # CSP et sauvegarde piégée
```

Chaque push sur `main` compile l'APK (GitHub Actions), le signe avec la clé gardée dans les secrets du dépôt, vérifie son empreinte et le publie dans la release [`latest`](../../releases/tag/latest), avec les nouveautés de la version. Une copie du dépôt compile un APK non signé.

## Licence

Code : tous droits réservés, consultable ici. Police [Archivo](https://github.com/Omnibus-Type/Archivo) : SIL Open Font License 1.1, voir `src/archivo-OFL.txt`.
