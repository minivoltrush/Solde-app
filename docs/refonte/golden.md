# Le golden (étape 3)

`python3 build.py && python3 test/golden.py --check` : « GOLDEN : identique (1453 fichiers) » ou les différences. Environ 9 min, en quatre parts parallèles.
Sans `--check`, réécrit `test/golden/ref/` (à ne faire que pour un changement voulu, expliqué dans le commit).
`--only=<motif>` : quelques scènes seulement, dans un dossier temporaire (mise au point).

## Ce qui est figé

- **État** : `test/golden/etat.json`, construit par `test/golden/etat.js` avec le moteur à partir de `test/fixture.json` : deux banques, cinq saisies dont deux le même jour, une opération reportée (Hugo), une note, une dépense exceptionnelle, semaines fixée et « maximum », un voyage avec une dépense, trois sommes à recevoir (environ, fourchette, reçue), deux à débiter, quatre livrets (A, LEP, PEL, livret bancaire à taux saisis), trois lignes de Bourse dont une en dollars, des ordres, deux virements (immédiat, programmé), un projet, une collection, règles signées, inspection et carnet activés.
- **État riche** (`RICHE` dans `golden.py`, étape `('etat', RICHE)`) : quatre cycles de saisies sans hasard, pour les vues qui ont besoin d'historique (l'argent qui dort, un bilan de cycle rempli, la carte d'Épargne).
- **Autres variantes** (même étape `'etat'`) : `FRISE` (prévisionnel chargé : voyages mis de côté à deux paies à venir, somme sans échéance, deux dépenses à débiter) et `SAISI_AUJ` (soldes saisis le jour même : la cascade part du solde saisi, le partage commence demain).
- **Poches d'un livret** (`PO(état)`, `PO1` : la fiche du Livret A) : sur les données du mode test (`E.demo('2026-12-08')`, `AISE` : trois poches) ; `PLEINE` (la somme est là), `IMPREVU` (une dépense au prix d'une poche), `TROIS` (une pleine, une achetée, deux du même émoji), `SANS` (aucune), `ENVIES` (un état d'avant la 4.4.5, repris) ; leurs guides, étape par étape ; le choix « objectif ou achat » et la bascule, dans les deux sens.
- **Copie du Play Store** (`PLAY`, le pont rend `canal() = 'play'`) : journal, Accès à Internet, premier choix, page d'Aide sur l'authenticité.
- **Ordre programmé** (`INV(jour, titre)`, `ORD`) : un versement de 150 € vers la Bourse le 8 (le jour même), le 12 (Bourse fermée) ou le 15 ; un titre à 25 € (5 parts), un à 612 € (pas encore une part), ou aucun choisi.
- **Synchro bancaire** (`SYNCHRO`, après l'étape `PRE` qui fait passer la page pour une version de test) : une banque reliée, le livret boosté synchronisé il y a 2 h, une opération importée et une saisie vue à la banque ; Enable Banking répond par `ebAns` (banques, accord, session à trois comptes, solde, opérations fictives).
- **« Votre année »** (`ANNEE(f, **o)`, `YA(n, f, **o)`) : une année entière fictive (`test/annee-etat.js` : 158 saisies dans l'année, dix cycles, sept voyages et projets dont un en cours et un à venir, deux livrets, deux lignes de Bourse), les treize cartes une à une, montants visibles puis masqués ; `f` modifie l'état (`SANS_EPARGNE`, `RIEN`, `CACHE`, `INVITE`), `o` choisit les projets (`trips`) ou le premier jour suivi (`from`).
- **Accès à Internet** (`NT(état, f)`) : le choix posé (« tout », « attend », ou les services coupés), puis l'app relancée : la page, le premier choix, la Bourse, le Patrimoine et les réglages quand c'est coupé.
- **Date et heure** : mardi 8 décembre 2026, 14 h 30, heure de Paris. `Math.random` tiré d'une suite fixe ; minuteries accélérées 20 fois (ordre gardé).
- **Réseau** : cours Yahoo, change, recherche, inflation et réponse de Claude fictifs et constants ; GitHub répond 404.
- **Biens et dettes** (`BIENS(…)`, `BD`, `BW`) : un appartement et son prêt relié à Chaque mois, une voiture et son crédit, un prêt de famille ; variantes `sous` (la voiture vaut moins que son crédit), `fini`, `montre`, `etud` (différé total), `ev` (remboursement en avance, estimation). L'Insee répond un indice trimestriel fictif.
- **Vos locations** (`LOUE(…)`) : trois appartements au plus, loués vides ou meublés, à son nom, à deux ou par une société, loyer sur le compte courant ou à part.
- **Voiture** (`AUTO(…)`, `AU`, `CG`) : une comparaison (LOA, LLD, crédit, comptant) et une location suivie ; variantes `lie` (loyer relié à Chaque mois), `sous` (moins de kilomètres que le forfait), `tard` (livrée plus tard), `lld`, `nu` (contrat incomplet), `fini`, `rendue`, `achetee`, `signe`, `louer` et `payer` (deux façons seulement), `basse` et `cote` (revente choisie).
- **Sorties** (1453 fichiers) :
  - HTML normalisé (une balise par ligne) de 4 onglets et des Réglages, de l'onglet Budget dans dix états (`BU`, `PLUS` : dépassé, compte neuf, vide, masqué…), 10 vues de l'accueil (dont « Mettre de côté » : ambitieux au-delà de la marge, prudent, rien en prudent, masqué, ramené), 17 sous-pages de Budget et de Réglages et leurs variantes, les retours en arrière, 51 feuilles, le guide « Ajouter une échéance » étape par étape et 6 autres, l'explication animée, la visite, le premier lancement question par question et l'import ;
  - vers Android : le plan des notifications (`android-plan.json`, et masqué), le résumé des widgets (`soldeSnap`), les alertes de cours, le nombre d'appels et les adresses demandées ;
  - l'export Markdown pour une IA ;
  - le bilan de patrimoine (`vue-rapport*`, `change-rp*`) : la vue et l'aperçu SVG de chaque page, en « Essentiel », « Complet » et « Sur mesure », modèles Présentation et Comptable ; le fichier PDF lui-même (en-tête, xref, polices, signets) est vérifié par `test/rapport.js` ;
  - l'état `S` et le journal d'audit après 11 parcours : mise à jour de soldes avec une opération décochée, ajout et modification d'une opération, ajout d'une échéance, voyage, dépense de voyage, somme reçue, semaine fixée, ordre de Bourse, dépense à débiter, virement ;
  - une scène au moins par cas du gestionnaire `change` : écran et état `S` après le changement (`change-*.html`) ;
  - les erreurs JavaScript de la page (`erreurs.txt`, vide aujourd'hui).

## Ce qui n'est pas couvert, et pourquoi

- **Java** (notifications, widgets, clé IA, verrou, ZebraDex, partage du bilan PDF) : pas d'émulateur Android ici. Preuve : compilation de l'APK par la CI et relecture du diff Java.
- **Gestes au doigt** (courbes lues au doigt, frise zoomable glissée, signature) : seuls leurs états de départ sont figés. Exception : la mesure entre deux jours, étape `('mesure', id, f0, f1, levé)` (deux fractions de la largeur ; `levé` à `False` : le doigt encore posé). Le vrai toucher est joué par `test/browser.py` (événements CDP).
- **Cas `change` non joués** : `file`, `rbfile` et `rb*` (fichiers, reconstitution désactivée), `avOpen` et `pwReinvest` (aucune assurance vie ni parts sociales dans l'état).
- **Réponses réelles** de Yahoo, de Claude, d'Enable Banking et des sources ouvertes : remplacées par des réponses fixes ; les cas d'erreur réseau ne sont pas joués.
- **Appels à l'IA réussis** (quotidien par Haiku, commentaires Sonnet) : seule la réponse fictive minimale passe ; le contenu des prompts n'est pas figé.
- **Reconstitution CSV** (désactivée), **reprise de livret par relevés**, **parts sociales et assurance vie** (aucune donnée de ce type dans l'état), **collections ZebraDex** (lecture de page) : non joués.
- **Heure et jour variables** : une seule date. Les cas limites de date (minuit, changement d'heure, fin de mois, 29 février) relèvent des tests Node (étape 5).
- **CSS** : le golden fige le HTML, pas le rendu des styles.
