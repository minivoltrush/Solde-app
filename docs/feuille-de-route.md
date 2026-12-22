# Feuille de route (demandes du 22 décembre 2026)

Pour reprendre sans contexte : prendre le premier lot non coché, le livrer en entier (code, tests, golden, `LOG`, Aide, `CLAUDE.md`, push, vérification de la release), le cocher ici dans le même commit, puis passer au suivant. Un lot = une version. Les demandes sont celles de l'auteur ; « Piste » est une proposition, pas une consigne.

## Téléphone (Solde-app)

- [x] **Lot 1 · 4.3.4 : deux erreurs du rapport pour IA** (`src/ui/ia/export.js`). « Prochaine paie dans 0 j » la veille de la paie, et reste à vivre par jour vide. « Budget de la semaine (quotidien × 7) » affiche un total qui comprend l'enveloppe d'un voyage et le montant propre à la semaine : le libellé est faux.
- [x] **Lot 1 bis (4.3.5) : mise à jour des soldes, cocher une opération** (`solde/mise-a-jour.js`). Mots de l'auteur : « quand on coche une opération ça réécrit le solde soustrait, faut le remodifier si d'autres opérations nan ? ». À vérifier avec plusieurs opérations cochées puis décochées, avant et après une saisie du solde : jamais de solde à retaper. Trouvé : un virement validé par « C'est fait » était décoché d'office à la mise à jour du même jour, donc retiré deux fois ; « net » et « brut » suivent bien plusieurs opérations.
- [x] **Lot 1 ter (4.3.5) : virement programmé vers la Bourse** (`epargne/programme.js`, `calc/programme.js`, `calc/bourse.js`). Mots de l'auteur : « quand on fait le virement du virement programmé (cocher une case) cet argent passe sur le PEA par exemple en solde et puis après ça se soustrait le montant de l'ordre dans le solde ». Virement coché = espèces du compte ; un achat les diminue, une vente les augmente.
- [x] **Lot 1 quater (4.3.5) : retirer le livret à tampons et les règles signées** (« c'est naze ») : options, écrans, Aide, golden, journal ; les données déjà enregistrées ne doivent rien casser.
- [x] **Lot 2 : fin de cycle.** (4.3.6)
  - Bandeau rouge « Cycle terminé » de l'accueil (`solde/accueil.js`, `alerts`) : le masquer facilement, le redessiner, moins « typé IA » (ni filet coloré à gauche ni fond rose).
  - Bilan du cycle (`solde/bilan.js`) : revoir le visuel, lire les graphiques au doigt (`scrubChart`, `socle/graphe-doigt.js`), rester court par défaut et très complet à la demande.
- [x] **Lot 3 : avancer et reculer sur la courbe de l'accueil.** (4.3.11 : glisser à deux doigts, à sa demande.) L'auteur demande une **idée d'abord** (il pensait à deux doigts, sans certitude) : proposer, attendre son accord, puis coder. **En pause (22 décembre)** : flèches ‹ › au-dessus de la courbe proposées, refusées (« trop de place ») ; à revoir plus tard, à sa demande, avec une idée qui n'occupe pas de place à l'écran.
- [x] **Lot 4 : Fonctions optionnelles** (4.3.7) (`pageOptions`, `reglages/reglages.js`). Textes réduits et plus clairs ; fonctions liées réunies ; une phrase concise visible, le détail dans une info-bulle.

## PC (Solde-desktop, dépôt privé)

- [x] **Lot 6 : reporter les changements du téléphone depuis la 4.2.20**, surtout la refonte du budget (téléphone 4.2.24 à 4.3.4 : composer le reste à vivre, bloc de la semaine, page du quotidien, cycles navigables, total du cycle, frais de voyage payés avant le départ, « à confirmer » à part), en gardant à peu près la même structure et en adaptant le nécessaire. Refus précédents de l'auteur (18 décembre) : ni carrousels, ni récaps « Votre semaine en Bourse » et « Votre année ». La synchro bancaire est en pause.
- [x] **Lot 5 : refonte des analyses, sur PC surtout** (précision de l'auteur, 22 décembre : pas sur téléphone). Même charpente d'un écran à l'autre, condensée, d'allure professionnelle : cash flow, abonnements, argent qui dort, comparer les cycles, bilan, statistiques. Briques prêtes côté téléphone : `socle/replis.js` (`fold`, `numTable`, `info`).
- [x] **Lot 7 : Épargne sur PC**, d'après la structure montrée par l'auteur (Finary) ; s'inspirer de l'organisation, sans copier l'habillage ni le logo :
  - vue d'ensemble : courbe du total à gauche, anneau de répartition et sa légende à droite (survoler une part la met en avant : nom, montant, %) ; dessous un tableau triable (nom, type, répartition, valeur, variation), avec recherche, filtres et ligne de total ;
  - fiche d'un livret : nom et état de la dernière mise à jour, onglets Aperçu, Opérations, Paramètres ; grand solde, périodes (1 M, 3 M, 6 M, année, 1 an, tout), grande courbe en marches ; dessous une bande de caractéristiques (type, banque, taux, plafond).

Les lots 2 et 4 se reportent aussi sur PC une fois faits côté téléphone.

## Lots suivants (demandés le 22 décembre, téléphone d'abord, puis PC)

- [x] **Lot 8 : trois raccourcis** (téléphone 4.3.8 et 4.3.9, PC 4.3.3).
  - Bourse : le « + » propose aussi d'ajouter un ordre, pas seulement une ligne ; « faire ça intelligemment ».
  - Bilan du cycle : un bouton, comme dans Chaque mois, vers le schéma des entrées et sorties du cycle terminé (cash flow, `calc/flux.js`, mode à ajouter pour un cycle passé).
  - Patrimoine : un bouton, comme celui du récap de l'année, vers les blocs actuels du patrimoine (mosaïque : surface = montant, montant, nom et part ; briques de `patrimoine/annee.js`), d'après la photo de l'auteur (Finary), sans copier l'habillage.
- [x] **Lot 9 : importer son passé avec l'IA** (téléphone 4.3.10, PC 4.3.4 ; Sauvegarde et export, seulement si une clé Claude est enregistrée). Depuis des images ou du texte : anciens soldes des comptes (3 mois au plus), ancienne épargne (3 ans au plus), Bourse (ordres et composition seulement, Yahoo calcule le reste). Aux frais de l'utilisateur, coût dit avant. Rien d'enregistré sans relecture. Conseils sur quoi donner dans une info-bulle, avec BoursoBank en exemple pour les anciens soldes d'épargne.
- [x] **Lot 10 : bandeau bleu de l'Épargne sur PC** (PC 4.3.4) : remettre en tête le bloc bleu pleine largeur, total, intérêts de l'année en pastille, acquis à ce jour.
