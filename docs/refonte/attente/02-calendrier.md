# 02. Le calendrier, « retiré en v2 », est toujours là

**Tranché par l'auteur le 8 déc. 2026 : B : calendrier retiré (ac71b06), styles .cell retirés (ce65b83).** Les patchs ont été appliqués ou abandonnés, puis retirés.

**Constat.** CLAUDE.md classe le calendrier parmi les fonctions retirées en v2. Il est pourtant visible : segment « Liste / Mois » au-dessus de « À venir » (accueil), fonction `calendar`, actions `calMode`, `calMove`, `calDay` (src/ui/solde/calendrier.js).
**Preuve.** golden : `ecran-accueil-calendrier.html`.

| Option | Correctif |
|---|---|
| A. Le garder, corriger CLAUDE.md | une ligne de CLAUDE.md (« Rejeté explicitement ») à retirer à la main |
| B. Le retirer | `02-calendrier-option-b.patch` : segment retiré de l'accueil, `calendrier.js` supprimé, liste de build.py. Les styles `.cell…` deviennent inutiles (ménage suivant). Golden : `ecran-accueil-calendrier` change. |

**Recommandation : B** si le retrait était voulu (c'est ce que dit CLAUDE.md) ; sinon A.
