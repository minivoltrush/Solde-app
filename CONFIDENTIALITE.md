# Politique de confidentialité de Solde

*En vigueur le 28 décembre 2026. Elle concerne l'application Android Solde (`io.github.minivoltrush.solde`), publiée par minivoltrush.*

**En bref : Solde n'a ni compte, ni serveur, ni publicité, ni mesure d'audience. Vos données restent sur votre téléphone. L'auteur ne les reçoit jamais et ne peut pas les voir.**

## Ce que l'app enregistre

Ce que vous y saisissez : soldes, paies, dépenses, épargne, titres, biens et prêts, réglages. Tout est gardé dans l'espace privé de l'app, sur le téléphone. L'app ne se connecte pas à votre banque et ne lit ni vos SMS, ni vos notifications, ni vos autres applications.

## Ce qui sort du téléphone

Seules quelques fonctions ont besoin d'Internet. Réglages › Accès à Internet les montre une par une ; chacune se coupe, ou toutes ensemble. À la première ouverture, rien ne part avant votre choix. Les échanges sont chiffrés (HTTPS).

| Fonction | Qui reçoit | Quoi |
|---|---|---|
| Cours de Bourse | Yahoo Finance | le code ou le nom de vos titres, jamais les quantités ni les montants |
| Change, recherche par ISIN | Frankfurter, OpenFIGI | la devise, ou le code du titre cherché |
| Inflation, prix des logements | Insee | rien sur vous |
| Logos des banques *(coupé au départ)* | le site de la banque, sinon Google ou DuckDuckGo | le nom de domaine de la banque cherchée |
| Claude *(coupé au départ)* | Anthropic | ce que la fonction demandée doit lire : montants, libellés, ou l'image que vous choisissez ; avec votre propre clé, que vous pouvez effacer. Une fonction que vous activez peut se relancer seule (l'estimation du quotidien, une fois par jour au plus) |
| Sauvegarde *(à votre demande)* | le fichier que vous choisissez, par exemple dans votre Google Drive | une copie de vos données |
| Copie automatique d'Android | votre compte Google, si la sauvegarde du téléphone est activée | une copie de vos données |
| Nouvelles versions *(hors Play Store)* | GitHub | rien sur vous |
| Collections *(hors Play Store, coupé au départ)* | ZebraDex | votre propre connexion à ce site |

Comme pour toute connexion, le service contacté voit l'adresse IP du téléphone. Chacun applique sa propre politique : [Yahoo](https://legal.yahoo.com/ie/en/yahoo/privacy/index.html), [Anthropic](https://www.anthropic.com/legal/privacy), [Google](https://policies.google.com/privacy?hl=fr).

Le lien avec votre PC, si vous l'activez, passe par votre réseau local, chiffré, et non par Internet.

Aucune donnée n'est vendue, ni utilisée pour de la publicité, un profil ou l'entraînement d'un modèle par l'auteur.

## Autorisations demandées

- **Internet** : les fonctions ci-dessus.
- **Notifications** : le rappel quotidien, si vous l'acceptez.
- **Biométrie** : verrouiller l'app par empreinte ou visage. Android fait la vérification ; l'app n'en reçoit que le résultat.
- **Démarrage du téléphone** : reprogrammer les rappels.

## Durée et suppression

Vos données restent tant que vous les gardez. Pour tout effacer : Réglages d'Android › Applications › Solde › Stockage › Effacer les données, ou désinstallez l'app. Les copies que vous avez faites ailleurs (fichier, Drive, sauvegarde Google) s'effacent là où elles sont.

## Enfants

L'app ne s'adresse pas aux enfants et ne recueille aucune donnée à leur sujet.

## Contact et changements

Une question ou une demande : par l'adresse indiquée sur la fiche de l'app dans le Play Store, ou par un [ticket sur GitHub](https://github.com/minivoltrush/Solde-app/issues) (sans y écrire de donnée personnelle : il est public). Tout changement de cette page y est daté ; son [historique](https://github.com/minivoltrush/Solde-app/commits/main/CONFIDENTIALITE.md) est public.
