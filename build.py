"""Assemblage de Solde : src/ → web/ (embarqué dans l'APK par la CI) et dist/solde.html (fichier unique, police en base64).
   CALC : modules de calcul purs, un <script> chacun, testés sous Node (test/run.js).
   UI : fragments de l'interface, assemblés dans cet ordre en une seule IIFE (web/app.js) ; ils partagent la même portée.
   Règle d'ordre : le socle d'abord (état, formats…), chaque domaine ensuite, les événements puis le démarrage en dernier (il utilise tout le reste)."""
import base64, os, shutil
CALC = ['engine', 'carte', 'epargne', 'synchro', 'bourse', 'abonnements', 'flux', 'budget', 'situation', 'programme', 'voyages', 'recap-projet', 'gif', 'ordre', 'cible', 'ligne', 'biens', 'locations', 'voiture', 'selon-le-jour', 'etaler', 'poches', 'notification', 'fiscal', 'bourse-semaine', 'mosaique', 'annee', 'annee-vie', 'age', 'xray', 'rapport', 'chute', 'reprise', 'recherche', 'calcul', 'echeance', 'bonne-heure', 'dates-marquantes', 'passees', 'demo', 'history', 'previsionnel', 'pdf']
UI = [  # (dossier de src/ui, fichiers dans l'ordre)
  ('socle', ['etat', 'formats', 'acces', 'reseau', 'icones', 'rendu', 'formulaires', 'calculer', 'carrousel', 'graphe-doigt', 'banques', 'actions', 'navigation', 'replis', 'mesure', 'mode-test']),
  ('solde', ['accueil', 'glisser', 'courbe', 'alertes', 'operations', 'mise-a-jour', 'capture', 'semaine', 'etaler', 'etsi', 'quotidien', 'selon-le-jour', 'cycles', 'bilan', 'cascade', 'composer', 'abonnements', 'flux', 'de-cote', 'ticket']),
  ('carte', ['carte', 'achat', 'reglage']),
  ('budget', ['budget', 'apercus', 'raccourcis', 'chaque-mois']),
  ('historique', ['stats', 'detail', 'historique', 'entre-deux', 'banque', 'comparer', 'age', 'reconstitution', 'inspection']),
  ('previsionnel', ['recevoir', 'debiter', 'voyages', 'projet-jours', 'sur-mesure', 'recap', 'recap-film', 'recap-partage', 'courbe', 'page']),
  ('epargne', ['epargne', 'graphiques', 'livret', 'poches', 'interets', 'projets', 'nouveau-projet', 'reprise', 'parts-sociales', 'assurance-vie', 'rendement-reel', 'dort', 'programme', 'synchro', 'biens', 'guide-biens', 'cartes']),
  ('locations', ['guide-locations', 'locations', 'logement', 'prets', 'impot', 'reglages']),
  ('voiture', ['guide-voiture', 'voiture', 'comparaison', 'contrat']),
  ('bourse', ['fiche', 'racheter', 'prevenir', 'bourse', 'cours', 'clotures', 'lignes', 'dividendes', 'chiffres', 'xray', 'frais', 'comptes', 'guide-enveloppes', 'ordres', 'ordre-programme', 'cible', 'chute', 'semaine']),
  ('patrimoine', ['paliers', 'virements', 'collections-marche', 'collections-zebradex', 'collections-ecran', 'patrimoine', 'dates-marquantes', 'net', 'blocs', 'annee', 'annee-vie', 'rapport', 'rapport-compta', 'rapport-page']),
  ('fiscalite', ['fiscalite']),
  ('reglages', ['journal-des-versions', 'mise-a-jour-app', 'reglages', 'acces-internet', 'notifications', 'bonne-heure', 'premier-lancement', 'paies', 'comptes', 'donnees', 'miroir', 'drive', 'situation']),
  ('aide', ['visite', 'film', 'guides', 'guides-pas-a-pas', 'gestes', 'aide', 'fonctions']),
  ('ia', ['ia', 'quotidien', 'page', 'bourse', 'semaine', 'abonnements', 'reprise', 'export']),
  ('android', ['notifications', 'reponse', 'widgets', 'volet']),
  ('socle', ['evenements', 'demarrage']),
]
HEAD = "/* Solde : calculateur de reste à vivre et suivi d'investissements. Données sur l'appareil uniquement. */\n(function () {\n'use strict';\n"
FOOT = "\n})();\n"

def read(p, mode='r'): return open(p, mode, **({} if 'b' in mode else {'encoding': 'utf-8'})).read()
def app_js():
    parts = [read('src/ui/%s/%s.js' % (d, f)).rstrip('\n') for d, fs in UI for f in fs]
    return HEAD + '\n'.join(parts) + FOOT

src = 'src'; css = read(f'{src}/style.css'); calc = {n: read(f'{src}/calc/{n}.js') for n in CALC}; app = app_js()
banks = 'window.BANKS=' + read(f'{src}/banks.json').strip() + ';'
font = base64.b64encode(read(f'{src}/archivo.woff2', 'rb')).decode()
# polices du bilan PDF (tools/polices-pdf.py) : métriques et fichiers TrueType en base64, lus par src/calc/pdf.js
pdff = 'window.PDFF=' + read(f'{src}/pdf/polices.json').strip()[:-1] + ',"data":{' + ','.join('"%s":"%s"' % (k, base64.b64encode(read(f'{src}/pdf/archivo-{k}.ttf', 'rb')).decode()) for k in ['r', 'sb', 'num']) + '}};'

def page(css_tag, scripts): return f'<!DOCTYPE html>\n<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#FDFDFC"><title>Solde</title>{css_tag}</head>\n<body><div id="app"></div>{scripts}</body></html>\n'
os.makedirs('dist', exist_ok=True); os.makedirs('web', exist_ok=True)
open('dist/solde.html', 'w', encoding='utf-8').write(page('<style>' + css.replace('url(archivo.woff2)', 'url(data:font/woff2;base64,' + font + ')') + '</style>', '<script>' + banks + pdff + ''.join(calc[n] for n in CALC) + '</script><script>' + app + '</script>'))
for n in CALC: open(f'web/{n}.js', 'w', encoding='utf-8').write(calc[n])
open('web/app.js', 'w', encoding='utf-8').write(app)
for f in ['style.css', 'archivo.woff2', 'archivo-OFL.txt', 'zb.js']: shutil.copy(f'{src}/{f}', 'web/' + f)
# images et vidéos de l'Aide (src/aide/, citées par img et vid dans src/ui/aide/) : rien pour l'instant
if os.path.isdir(f'{src}/aide'): shutil.copytree(f'{src}/aide', 'web/aide', dirs_exist_ok=True)
open('web/banks.js', 'w', encoding='utf-8').write(banks)
open('web/pdff.js', 'w', encoding='utf-8').write(pdff)
# Politique de contenu de l'APK : la page n'a aucun accès réseau (tout passe par le pont Java, qui filtre les hôtes),
# n'exécute que ses propres fichiers, et n'affiche que des images locales ou en data: (logos). Une sauvegarde piégée
# ne peut donc rien charger ni rien envoyer. Vérifiée par test/securite.py (aucune violation sur les écrans visités).
CSP = ("default-src 'none'; script-src 'self' file:; style-src 'self' file: 'unsafe-inline'; img-src 'self' file: data: blob:; "
       "font-src 'self' file: data:; connect-src 'none'; media-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'")
open('web/index.html', 'w', encoding='utf-8').write(page(f'<meta http-equiv="Content-Security-Policy" content="{CSP}"><link rel="stylesheet" href="style.css">', ''.join(f'<script src="{n}.js"></script>' for n in ['banks', 'pdff'] + CALC + ['app'])))
print('ok')
