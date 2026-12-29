#!/usr/bin/env python3
"""Sécurité de la page, dans Chrome headless (≈ la WebView d'Android). Doit finir par « SÉCURITÉ : tout va bien ».

1. CSP : web/index.html (celle de l'APK, avec sa Content-Security-Policy, build.py) ouverte en file:// ;
   chaque écran visité ne doit provoquer aucune violation (sinon la politique casse l'app).
2. Injection : dist/solde.html (sans CSP, pour ne rien masquer) chargée avec une sauvegarde piégée : chaque texte libre
   de l'état du golden (comptes, échéances, voyages, livrets, lignes, notes…) reçoit du HTML actif. Aucun écran ni
   aucune feuille ouverte ne doit l'exécuter ni l'insérer tel quel : c'est ce que ferait un fichier de sauvegarde reçu
   d'un inconnu, ou un envoi du PC. Chaque courbe y est aussi mesurée entre deux jours (socle/mesure.js).
3. Mode test (socle/mode-test.js), dans web/index.html : les vraies données ne sont ni lues ni écrites pendant le test, rien ne
   part vers Android (notifications, widgets, saisie depuis la notification, sauvegardes, Miroir, verrou), chaque écran
   s'ouvre sous la CSP, et « Tout effacer » ramène aux vraies données au lieu de les effacer.
4. Reprise par IA : un document piégé, relu puis enregistré, n'exécute rien.
5. Poches (ui/epargne/poches.js), à date figée : nom, émoji et identifiants piégés, chaque feuille, chaque geste, le guide de la première fois et chaque carte de l'accueil.
6. Biens et dettes (ui/epargne/biens.js, guide-biens.js, ui/patrimoine/net.js) : noms, zone, natures et identifiants piégés, chaque page, chaque feuille,
   chaque étape du guide, le patrimoine net et le bilan ; l'offre lue par Claude revient piégée.
7. Sauvegardes dans Drive (reglages/drive.js) et changement de situation (reglages/situation.js) : nom du fichier, jours et copies piégés, libellés piégés.
8. Projets « Sur mesure » (previsionnel/sur-mesure.js, projet-jours.js, voyages.js) : noms, émoji et réglages piégés, la page, le panneau, la feuille d'une dépense.
9. « Votre année » (patrimoine/annee.js, annee-vie.js) : l'année entière aux textes, émojis et identifiants piégés, chaque carte, le récap d'un projet et le retour, l'image, l'invitation.
10. Vos locations (calc/locations.js, ui/locations/) : noms, travaux et sociétés piégés, puis identifiants, façons de louer, montants et jours faux ; chaque page, chaque feuille, chaque
   étape du guide, l'export pour une IA ; le fichier piégé importé par la vraie porte d'entrée.
Les dix parties tournent en même temps, chacune dans son navigateur. Lancer après python3 build.py.
"""
import json, os, re, sys, time
from concurrent.futures import ProcessPoolExecutor
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OU = ['']
ETAT = json.load(open(os.path.join(ROOT, 'test', 'golden', 'etat.json'), encoding='utf-8'))
ETAT['settings'].update(age=True, xray=True, sync=True, names=True, crop=True, frais=True)  # fonctions en test (BETA), coupées d'office : leurs écrans sont visités aussi
# synchro bancaire (version de test) : textes venus de la banque (nom, libellés) piégés comme les autres ; le nom de la banque reprend
# celui d'un compte, piégé avec lui (« bank » ailleurs est un identifiant, pas un texte)
_B = ETAT['banks'][0]['name']
ETAT['sync'] = {'app': 'Appli de test', 'redir': 'https://localhost/solde', 'ses': [{'id': 'ses-0001', 'bank': _B, 'country': 'FR', 'until': 20800, 'n': 2}]}
_l = next(a for a in ETAT['savings'] if not a.get('parts') and a.get('type') != 'av')
_l.setdefault('ops', []).append({'id': 'yA', 'i': 20780, 'amount': 5000, 'label': 'VIR LIVRET', 'src': 'eb', 'ext': 'r-a'})
_l['ops'].append({'id': 'yB', 'i': 20781, 'amount': -1000, 'label': 'RETRAIT', 'src': 'eb', 'ext': 'r-b', 'ed': 1})
_l['sync'] = {'p': 'eb', 'uid': 'acc-livret-1', 'ses': 'ses-0001', 'bank': _B, 'name': 'LIVRET', 'iban': '…1234', 'until': 20800, 'at': 0,
              'err': {'at': 0, 'm': _B}, 'rep': {'add': 1, 'match': 0, 'same': 0, 'old': 0, 'pend': 0, 'bal': 0, 'gap': 0}, 'del': [], 'm': {}}
# les poches d'un livret : une que chaque mois remplit, une sans livret, une achetée ; et les envies d'une version d'avant la 4.4.5, reprises en poches à l'ouverture
_P = next(a for a in ETAT['savings'] if a.get('type') not in ('pel', 'cat', 'parts', 'av'))
ETAT['pots'] = [{'id': 'k1', 'name': 'PC portable', 'ico': '', 'a': 80000, 'at': 20760, 'sav': _P['id'], 'log': [{'i': 20760, 'a': 9000, 's': _P['id']}]}, {'id': 'k2', 'name': 'Vélo', 'ico': '🚲', 'a': 18000, 'at': 20770, 'sav': None, 'log': []},
                {'id': 'k0', 'name': 'Casque', 'ico': '🎧', 'a': 8000, 'at': 20700, 'sav': _P['id'], 'log': [{'i': 20700, 'a': 8000, 's': _P['id']}], 'done': {'i': 20750, 'a': 7900}}]
ETAT['envies'] = {'list': [{'id': 'v1', 'name': 'Machine à café', 'ico': '', 'a': 24900, 'at': 20760, 'was': 20845, 'say': 20845, 'due': 20845}], 'log': [{'i': 20760, 'a': 9000, 'k': 'dep'}], 'plan': [],
                  'fix': [{'key': 'mq', 'id': '', 'log': [], 'plan': [], 'rel': 0}], 'past': [{'id': 'v0', 'name': 'Sac', 'ico': '🎒', 'a': 8000, 'paid': 7900, 'i': 20750}], 'cyc': 20784}
# un versement vers la Bourse sans titre choisi : la fiche de l'ordre et ses titres proposés
ETAT['monthly'].append({'id': 'mo', 'day': 12, 'amount': -15000, 'label': 'Versement PEA', 'on': True, 'dest': 'bourse', 'destFrom': 20700, 'from': 20700})
for tr in ETAT['trips']: tr['seen'] = 1  # ces écrans prennent la date du jour : un voyage tout juste fini ouvrirait son récap à la place de l'accueil (vu dans projets),
ETAT['yrSeen'] = 9999  # et du 20 décembre à la fin de janvier, la fiche « Votre année » s'ouvrirait par-dessus (vue dans annee)
PIEGE = '<img src=x onerror="window.__x=1"><svg onload="window.__x=1"></svg>"\'><b>'
TEXTES = {'name', 'label', 'l', 'note', 'lab', 'bank', 'text'}; LISTES = {'done', 'late', 'early'}  # les textes libres que E.safeIn (engine.js, FREE) laisse passer tels quels : tous piégés ici
VUES = ['abos', 'age', 'bilan', 'blocs', 'cmp', 'collect', 'cycles', 'dort', 'fisc', 'flux', 'patri', 'rapport', 'recap', 'trecap', 'trip']
LIGNES = r'/^(edit|open)|Open$|Edit$|^hist|^day/'

BRIDGE = """(() => {
  const st = setTimeout, http = (id) => st(() => window.__httpDone && window.__httpDone(id, 404, '{}'), 1);
  const base = { notifAllowed: () => true, lockAvailable: () => false, canAddTile: () => false, replyPull: () => '[]', mirrorState: () => '{}',
    mirrorTake: () => '', aiKeyHint: () => '', saveFile: () => 'Téléchargements', get: (u, id) => http(id), post: (u, b, id) => http(id),
    aiAsk: (b, id) => http(id), signer: () => JSON.stringify({ sha: 'AA:BB', ok: false }),
    canal: () => 'pre', ebHint: () => '…4c5d', ebCall: (m, p, b, id) => http(id) };
  window.AndroidBridge = new Proxy(base, { get: (t, k) => k in t ? t[k] : () => '' });
  window.__csp = [];
  document.addEventListener('securitypolicyviolation', e => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));
})();"""


def avec_carte(st):
    """L'état avec la carte à débit différé, des achats hier, aujourd'hui et après-demain, des retraits aujourd'hui et demain (libellés piégés ensuite)."""
    st = json.loads(json.dumps(st)); t = int(time.time() // 86400); k = lambda i: (lambda g: g.tm_year * 12 + g.tm_mon - 1)(time.gmtime(i * 86400)); st['settings']['carte'] = True
    st['card'] = {'day': 31, 'cut': 0, 'bank': st['banks'][0]['id'], 'from': t - 20, 'at': (t - 20) * 86400000, 'b0': 227000, 'paid': {}, 'ops': [{'id': 'c%d' % d, 'i': t + d, 'at': (t + d) * 86400000, 'a': 1250 + d, 'l': 'Achat %d' % d, 'x': d % 2, 'k': k(t + d)} for d in (-1, 0, 2)] + [{'id': 'r%d' % d, 'i': t + d, 'at': (t + d) * 86400000, 'a': 6000, 'l': 'Retrait %d' % d, 'x': 1, 'c': 1} for d in (0, 1)]}
    return st


def pieger(st):
    """Remplace chaque texte libre par lui-même suivi du piège, partout où ce même texte apparaît (références comprises)."""
    orig = set()
    def collecte(x):
        if isinstance(x, dict):
            for k, v in x.items():
                if k in TEXTES and isinstance(v, str) and v.strip(): orig.add(v)
                if k in LISTES and isinstance(v, list): orig.update(x for x in v if isinstance(x, str) and x.strip())
                collecte(v)
        elif isinstance(x, list):
            for v in x: collecte(v)
    collecte(st); orig -= {b['id'] for b in st['banks']}  # « bank » est tantôt un nom, tantôt l'identifiant d'un compte : ceux-là sont piégés par la vraie porte d'entrée (partie 9)
    def remplace(x):
        if isinstance(x, dict): return {k: remplace(v) for k, v in x.items()}
        if isinstance(x, list): return [remplace(v) for v in x]
        return x + PIEGE if isinstance(x, str) and x in orig else x
    return remplace(st), len(orig)


# mesurer entre deux jours sur une courbe (socle/mesure.js) : appui long, glisser, lever ; rend vrai si la mesure a donné sa carte ou sa feuille
MESURE = """async c => { const q = () => document.querySelector('.scrub[data-sc="' + CSS.escape(c) + '"]'), f = (t, x) => { const e = q(), r = e.getBoundingClientRect(); e.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, pointerType: 'touch', clientX: r.left + r.width * x, clientY: r.top + r.height / 2 })); };
  f('pointerdown', .15); await new Promise(r => setTimeout(r, 450)); f('pointermove', .5); f('pointermove', .92); f('pointerup', .92); return !!document.querySelector('.ms-cd, .ms-w'); }"""


def pages(pg, act):
    """Toutes les sous-pages : celles que listent l'onglet Budget et les Réglages."""
    out = []
    for t in ('budget', 'settings'): act('tab', t); out += pg.evaluate("() => [...document.querySelectorAll('#app [data-a=sub]')].map(e => e.dataset.v)")
    assert 'monthly' in out and 'notif' in out and len(set(out)) > 14, 'sous-pages introuvables : ' + ', '.join(out)
    return list(dict.fromkeys(out + ['sit']))


def visite(pg, url, etat, verifie, moitie):
    """Ouvre chaque onglet, chaque sous-page des réglages, chaque vue et les feuilles qu'ouvrent leurs lignes ; moitie : 0 à 3, un écran sur quatre."""
    pg.goto('about:blank'); pg.goto(url); pg.evaluate('s => { localStorage.clear(); localStorage.setItem("solde.news", "999"); localStorage.setItem("solde.v2", s); }', json.dumps(etat))
    pg.goto(url); pg.wait_for_load_state('load'); pg.wait_for_timeout(300)
    def act(a, v=''):
        pg.evaluate("""([a, v]) => { const b = document.createElement('button'); b.dataset.a = a; if (v) b.dataset.v = v;
          (document.getElementById('app') || document.body).appendChild(b); b.click(); b.remove(); }""", [a, v])
        pg.wait_for_timeout(120)
    n, rang, ou, vues = 0, 0, OU, set()
    subs = pages(pg, act)  # la liste des sous-pages se lit d'abord : une feuille ouverte en route peut la cacher
    def mesure(nom, rouvrir):
        """Chaque courbe encore jamais vue : la mesurer, puis revérifier l'écran, la feuille et toutes ses lignes. Fermer la mesure peut fermer la feuille : elle se rouvre pour la courbe suivante."""
        for c in pg.evaluate("() => [...document.querySelectorAll('.scrub')].map(e => e.dataset.sc)"):
            if c in vues: continue
            if c not in pg.evaluate("() => [...document.querySelectorAll('.scrub')].map(e => e.dataset.sc)"): rouvrir()
            vues.add(c); ou[0] = nom + ' › mesure ' + c; fait = pg.evaluate(MESURE, c); verifie(ou[0]); act('msAll'); verifie(ou[0]); act('close')
            assert fait or c not in ('hist', 'cmp', 'pt'), 'mesure sans résultat : ' + c
    def lieu(nom, aller):
        """Un écran : le vérifier, puis ouvrir une à une les feuilles de ses lignes (vrai clic, avec tous leurs data-*)."""
        nonlocal n, rang
        rang += 1
        if rang % 4 != moitie: return
        aller(); ou[0] = nom; n += 1; verifie(nom); mesure(nom, aller)
        while pg.evaluate("() => { const e = document.querySelector('#app .fo-h[aria-expanded=false]'); if (e) e.click(); return !!e; }"):  # les sections repliées, une à une
            pg.wait_for_timeout(40); ou[0] = nom + ' › déplié'; verifie(ou[0])
        k = pg.evaluate("() => [...document.querySelectorAll('#app [data-a]')].filter(e => RX.test(e.dataset.a)).length".replace('RX', LIGNES))
        for i in range(min(k, 30)):
            def ouvre(i=i):
                aller(); return pg.evaluate("i => { const e = [...document.querySelectorAll('#app [data-a]')].filter(e => RX.test(e.dataset.a))[i]; if (!e) return ''; e.click(); return e.dataset.a + ' ' + (e.dataset.v || ''); }".replace('RX', LIGNES), i)
            a = ouvre(); pg.wait_for_timeout(120); ou[0] = nom + ' › ' + a; verifie(ou[0]); mesure(ou[0], lambda: (ouvre(), pg.wait_for_timeout(120))); act('close')
    for t in ['home', 'budget', 'savings', 'invest', 'settings']:
        lieu(t, lambda t=t: act('tab', t))
    for v in VUES + (['carte'] if etat.get('card') else []):
        lieu('vue ' + v, lambda v=v: (act('tab', 'home'), act('view', v)))
    for a in ['potOpen', 'potEdit', 'potBuy', 'potPay', 'mixOpen']:
        lieu('poche › ' + a, lambda a=a: (act('tab', 'savings'), act(a, 'k1')))
    for s in subs:
        lieu('réglages › ' + s, lambda s=s: act('sub', s))
    return n


# pendant le mode test, un Drive relié dont la copie du jour n'est pas faite
BRIDGE_LOG = BRIDGE.replace("const base = {", "const base = { bkState: () => JSON.stringify({ on: true, name: 'f.solde', where: 'drive', code: false, last: 1, n: 1, from: '2026-01-01', err: '', errAt: 0 }),").replace("window.AndroidBridge = new Proxy(base, { get: (t, k) => k in t ? t[k] : () => '' });",
  "window.__calls = []; window.AndroidBridge = new Proxy(base, { get: (t, k) => (...a) => { window.__calls.push(k); return k in t ? t[k](...a) : ''; } });")
INTERDITS = {'setPlan', 'setWidgets', 'setAlerts', 'setReply', 'setQuick', 'setVolet', 'setLock', 'mirrorPut', 'mirrorSet', 'mirrorTake', 'mirrorPair', 'mirrorForget', 'replyPull', 'saveFile', 'shareFile', 'sharePdf', 'shareImage', 'ebSet', 'ebClear', 'ebCall', 'setShareIn', 'sharePull', 'bkLink', 'bkWrite', 'bkForget'}


def mode_test(b, err):
    """Le mode test : données fictives à part, rien vers Android, retour intact aux vraies données. Rend le nombre d'écrans vus."""
    url = 'file://' + os.path.join(ROOT, 'web', 'index.html')
    pg = b.new_page(viewport={'width': 412, 'height': 900})
    pg.add_init_script(BRIDGE_LOG)
    pg.on('pageerror', lambda e: err.append('page (mode test), ' + OU[0] + ' : ' + str(e)))
    pg.goto(url); pg.evaluate('s => { localStorage.clear(); localStorage.setItem("solde.news", "999"); localStorage.setItem("solde.v2", s); }', json.dumps(ETAT))
    pg.goto(url); pg.wait_for_load_state('load'); pg.wait_for_timeout(300)
    vrai = pg.evaluate("() => localStorage.getItem('solde.v2')"); cours = pg.evaluate("() => localStorage.getItem('solde.cours')")
    def act(a, v=''):
        pg.evaluate("""([a, v]) => { const b = document.createElement('button'); b.dataset.a = a; if (v) b.dataset.v = v;
          (document.getElementById('app') || document.body).appendChild(b); b.click(); b.remove(); }""", [a, v])
        pg.wait_for_timeout(120)
    act('demoStart'); pg.wait_for_load_state('load'); pg.wait_for_timeout(1800)  # la page se recharge ; widgets envoyés après 1,5 s
    texte = lambda: pg.evaluate("() => document.getElementById('app').textContent")
    act('upMore')  # « À venir » s'arrête à la paie : le concert est dans la suite, dépliée
    if not pg.locator('.demo-band').count() or 'Concert' not in texte(): err.append('mode test : pas de bandeau ou pas de données fictives')
    n = 0
    def vu(nom):
        nonlocal n; n += 1; OU[0] = 'mode test › ' + nom
        v = pg.evaluate('() => window.__csp.splice(0)')
        if v: err.append('CSP, mode test › ' + nom + ' : ' + '; '.join(sorted(set(v))))
        if len(texte()) < 200: err.append('mode test › ' + nom + ' : écran vide')
    for t in ['home', 'budget', 'savings', 'invest', 'settings']: act('tab', t); vu(t)
    for v in VUES: act('tab', 'home'); act('view', v); vu('vue ' + v)
    for sub in pages(pg, act): act('sub', sub); vu('réglages › ' + sub)
    act('tab', 'savings'); act('yrOpen'); pg.wait_for_timeout(200); act('yrShare'); pg.wait_for_timeout(600); act('wrapClose')  # l'image de l'année ne sort pas
    act('tab', 'home'); act('openTrip', 't1'); act('vpOpen'); vu('récap › partager')  # le GIF d'un projet non plus
    if not pg.locator('#vp-b').count(): err.append('mode test : la feuille du partage ne s\'ouvre pas')
    act('vpShare'); pg.wait_for_timeout(500)
    act('tab', 'settings'); act('sub', 'pc'); vu('réglages › pc'); act('mirPair', '1'); act('mirForget')  # le Miroir reste celui des vraies données
    act('tab', 'settings'); act('sub', 'data')
    if 'Quitter le mode test' not in texte() or pg.locator('#app [data-a=export]').count(): err.append('mode test : Sauvegarde et export encore ouverts')
    for a in ['dvNew', 'dvGo', 'dvNow', 'dvStop', 'dvStop']: act(a)  # Drive reste celui des vraies données
    act('tab', 'settings'); act('sub', 'options'); pg.locator('#app input[type=checkbox][data-ch]').first.click(); pg.wait_for_timeout(200)
    pg.evaluate("() => window.soldeAction('update')"); pg.wait_for_timeout(150)
    if 'Mode test' not in texte(): err.append('mode test : une action de notification n\'est pas arrêtée')
    sortis = sorted(set(pg.evaluate('() => window.__calls')) & INTERDITS)
    if sortis: err.append('mode test : envoyé vers Android : ' + ', '.join(sortis))
    if pg.evaluate("() => localStorage.getItem('solde.v2')") != vrai: err.append('mode test : les vraies données ont été modifiées')
    if pg.evaluate("() => localStorage.getItem('solde.cours')") != cours: err.append('mode test : les clôtures gardées des vraies données ont été modifiées')
    if not pg.evaluate("() => !!localStorage.getItem('solde.demo')"): err.append('mode test : données fictives non gardées')
    act('reset'); act('reset'); pg.wait_for_load_state('load'); pg.wait_for_timeout(500)  # « Tout effacer » : quitte le test
    if pg.locator('.demo-band').count() or pg.evaluate("() => localStorage.getItem('solde.demoOn') || !localStorage.getItem('solde.v2')"): err.append('mode test : « Tout effacer » n\'a pas ramené aux vraies données')
    pg.close()
    return n


# tout est coupé (Réglages › Accès à Internet) : aucun écran ne demande quoi que ce soit dehors. SORTIES : les appels du pont qui mènent à Internet
BRIDGE_COUPE = BRIDGE_LOG.replace("const base = { bkState", "const base = { netState: () => JSON.stringify({ set: true, at: 1, etat: 'tout' }), bkState")
GESTES = [('invest', 'refresh', ''), ('invest', 'clForce', ''), ('invest', 'aiBRefresh', ''), ('invest', 'wrapOpen', ''), ('invest', 'rdOpen', ''), ('invest', 'chOpen', ''), ('invest', 'xrOpen', ''), ('invest', 'netOpen', ''), ('settings', 'checkUpd', ''),
          ('settings', 'aiTest', ''), ('budget', 'aiDaily', ''), ('settings', 'zbOpen', ''), ('settings', 'zbRefresh', ''), ('settings', 'dvNow', ''), ('settings', 'dvNew', ''), ('settings', 'dvGo', ''), ('savings', 'yrOpen', ''), ('home', 'rpOpen', '')]
SORTIES = ['get', 'post', 'logo', 'aiAsk', 'zbOpen', 'zbRefresh', 'ebCall', 'bkLink', 'bkWrite']


def coupe(b, err, m):
    """Visite un quart des écrans avec tout coupé, puis les gestes qui demandent quelque chose dehors. Rend le nombre d'écrans vus."""
    pg = b.new_page(viewport={'width': 412, 'height': 900}); pg.add_init_script(BRIDGE_COUPE)
    pg.on('pageerror', lambda e: err.append('page (tout coupé), ' + OU[0] + ' : ' + str(e)))
    def rien(nom):
        L = [x for x in pg.evaluate('() => window.__calls.splice(0)') if x in SORTIES]
        if L: err.append('tout coupé, ' + nom + ' : ' + ', '.join(sorted(set(L))))
    n = visite(pg, 'file://' + os.path.join(ROOT, 'web', 'index.html'), ETAT, rien, m)
    if m == 0:
        for tab, a, v in GESTES:
            OU[0] = 'geste ' + a; pg.evaluate("""([t, a, v]) => { const go = (a, v) => { const b = document.createElement('button'); b.dataset.a = a; if (v) b.dataset.v = v;
              (document.getElementById('app') || document.body).appendChild(b); b.click(); b.remove(); }; go('tab', t); go(a, v); }""", [tab, a, v]); pg.wait_for_timeout(150); rien(OU[0]); n += 1
        pg.wait_for_timeout(2500); rien('au repos')
        if pg.evaluate("() => localStorage.getItem('solde.cours')"): err.append('tout coupé : des clôtures gardées')
    pg.close(); return n


def reprise(b, err):
    """Reprise par IA (ui/ia/reprise.js) : un document piégé fait rendre du HTML actif à Claude ; rien ne s'exécute, à la relecture comme une fois enregistré."""
    P = PIEGE
    op = {'date': '2026-11-20', 'libelle': 'CB' + P, 'montant': -5}
    lu = {'comptes': [{'compte': '', 'nom_lu': P, 'soldes': [{'date': '2026-11-01', 'solde': 10}, {'date': '2026-11-20', 'solde': 5}], 'operations': [op]}],
          'enveloppe': P, 'lignes': [{'nom': 'Titre' + P, 'isin': P, 'symbole': P, 'devise': P, 'quantite': 2, 'ordres': [{'date': '2026-11-20', 'sens': 'achat', 'quantite': 2, 'prix': 4}]}]}
    rep = json.dumps({'content': [{'type': 'tool_use', 'name': 'reprise', 'input': lu}], 'usage': {'input_tokens': 1, 'output_tokens': 1}})
    pg = b.new_page(viewport={'width': 412, 'height': 900})
    pg.add_init_script(BRIDGE.replace("aiKeyHint: () => ''", "aiKeyHint: () => '…abcd'").replace("aiAsk: (b, id) => http(id)", "aiAsk: (b, id) => st(() => window.__httpDone(id, 200, " + json.dumps(rep) + "), 1)"))
    pg.on('pageerror', lambda e: err.append('page (reprise) : ' + str(e)))
    pg.goto('file://' + os.path.join(ROOT, 'dist', 'solde.html')); n = 0
    def act(a, v=''):
        pg.evaluate("([a, v]) => { const b = document.createElement('button'); b.dataset.a = a; if (v) b.dataset.v = v; document.getElementById('app').appendChild(b); b.click(); b.remove(); }", [a, v]); pg.wait_for_timeout(120)
    def vu(nom):
        nonlocal n; n += 1
        if pg.evaluate("() => (window.__x === 1 && !(window.__x = 0)) || document.querySelectorAll('#app img[src=\"x\"], #app svg[onload], #app [onerror]').length > 0"): err.append('injection par un document lu : ' + nom)
    for k in ['cpt', 'liv', 'inv']:
        pg.evaluate('s => { localStorage.clear(); localStorage.setItem("solde.news", "999"); localStorage.setItem("solde.v2", s); }', json.dumps(ETAT)); pg.reload(); pg.wait_for_load_state('load'); pg.wait_for_timeout(300)
        act('tab', 'settings'); act('sub', 'data'); act('riOpen'); act('riKind', k); pg.locator('#ri-t').fill('Document fictif' + PIEGE); vu('reprise ' + k)
        pg.locator('[data-a=riGo]').click(); pg.wait_for_timeout(500); vu('reprise ' + k + ', relecture')
        if 'onerror=' not in pg.evaluate("() => document.getElementById('app').textContent"): err.append('reprise ' + k + ' : le texte lu n\'est pas affiché tel quel')
        if k != 'inv': pg.locator('[data-ch=riName]').select_option(index=1); pg.wait_for_timeout(150)
        for x in pg.evaluate("() => [...document.querySelectorAll('[data-a=riHold]')].map(e => e.dataset.v)"): act('riHold', x)
        if pg.locator('[data-a=riSave]:not([disabled])').count(): act('riSave'); pg.wait_for_timeout(500); vu('reprise ' + k + ', enregistrée')
    pg.close(); return n + capture(b, err)


def capture(b, err):
    """Capture partagée (ui/solde/capture.js) : la lecture revient piégée, les noms de comptes aussi ; rien ne s'exécute, le texte reste du texte."""
    lu = {'compte': PIEGE, 'montants': [{'nom': PIEGE, 'montant': 12.5, 'genre': 'courant'}, {'nom': PIEGE, 'montant': 'x', 'genre': PIEGE}]}
    rep = json.dumps({'content': [{'type': 'tool_use', 'name': 'capture', 'input': lu}], 'usage': {'input_tokens': 1, 'output_tokens': 1}})
    pg = b.new_page(viewport={'width': 412, 'height': 900})
    pg.add_init_script(BRIDGE.replace("aiKeyHint: () => ''", "aiKeyHint: () => '…abcd', setShareIn: () => '', sharePull: () => { const v = window.__cap || ''; window.__cap = ''; return v; }").replace("aiAsk: (b, id) => http(id)", "aiAsk: (b, id) => st(() => window.__httpDone(id, 200, " + json.dumps(rep) + "), 1)"))
    pg.on('pageerror', lambda e: err.append('page (capture) : ' + str(e)))
    pg.goto('file://' + os.path.join(ROOT, 'dist', 'solde.html')); n = 0
    etat = pieger(ETAT)[0]; etat['settings']['share'] = True
    pg.evaluate('s => { localStorage.clear(); localStorage.setItem("solde.news", "999"); localStorage.setItem("solde.v2", s); }', json.dumps(etat)); pg.reload(); pg.wait_for_load_state('load'); pg.wait_for_timeout(300)
    def vu(nom):
        nonlocal n; n += 1
        if pg.evaluate("() => (window.__x === 1 && !(window.__x = 0)) || document.querySelectorAll('#app img[src=\"x\"], #app svg[onload], #app [onerror]').length > 0"): err.append('injection par une capture : ' + nom)
    pg.evaluate("() => { window.__cap = 'QUJD'; window.soldeShare(); }"); pg.wait_for_timeout(500); vu('capture lue')
    if not pg.locator('[data-ch=capTo]').count() or 'onerror=' not in pg.evaluate("() => document.getElementById('app').textContent"): err.append('capture : le texte lu n\'est pas affiché tel quel')
    if pg.locator('[data-a=saveUpdate]').count():
        pg.locator('[data-a=saveUpdate]').click(); pg.wait_for_timeout(300); vu('capture enregistrée')
        if pg.locator('[data-a=updOk]').count(): pg.locator('[data-a=updOk]').click(); pg.wait_for_timeout(300); vu('capture confirmée')
    pg.close(); return n


def poches(b, err):
    """Poches : chaque carte de l'accueil, chaque feuille, chaque geste et le guide de la première fois, sur des états à date figée dont les textes, l'émoji et les identifiants sont piégés."""
    import golden as G
    pg = b.new_page(viewport={'width': 412, 'height': 900}); pg.clock.set_fixed_time(G.NOW); pg.add_init_script(BRIDGE); n = 0
    pg.on('pageerror', lambda e: err.append('page (poches), ' + OU[0] + ' : ' + str(e)))
    url = 'file://' + os.path.join(ROOT, 'dist', 'solde.html')
    def act(a, v='', **d):
        pg.evaluate("([a, v, d]) => { const b = document.createElement('button'); b.dataset.a = a; if (v) b.dataset.v = v; Object.assign(b.dataset, d); (document.getElementById('app') || document.body).appendChild(b); b.click(); b.remove(); }", [a, v, d]); pg.wait_for_timeout(60)
    def vu(nom, txt=''):
        nonlocal n; n += 1; OU[0] = nom
        if pg.evaluate("() => (window.__x === 1 && !(window.__x = 0)) || document.querySelectorAll('img[src=\"x\"], svg[onload], [onerror]').length > 0"): err.append('injection par une poche : ' + nom)
        if txt and txt not in pg.evaluate("() => document.body.textContent"): err.append('poches, ' + nom + ' : « ' + txt + ' » absent')
    K = lambda k: k + PIEGE  # l'identifiant d'une poche, piégé lui aussi
    def depart(nom, f, idp=True):
        st = json.loads(G.STATE); f(st); st = pieger(st)[0]
        for p in st.get('pots') or []: p.update(ico=PIEGE, **({'id': K(p['id'])} if idp else {}))
        if idp:
            for m in st['moves']: m.update({k: K(m[k]) for k in ('pot', 'potF') if m.get(k)})
            for r in st['monthly']: [x.update(p=K(x['p'])) for x in r.get('pots') or [] if x['p']]
        OU[0] = nom; pg.goto(url); pg.evaluate('s => { localStorage.clear(); localStorage.setItem("solde.news", "999"); localStorage.setItem("solde.v2", s); }', json.dumps(st)); pg.reload(); pg.wait_for_load_state('load'); pg.wait_for_timeout(300)
    geste = lambda nom, L: [(act(*x[:2]), vu(nom + ' › ' + x[0], x[2] if len(x) > 2 else '')) for x in L]
    depart('prête', G.PLEINE); vu('prête', 'La somme est là')
    geste('prête', [('tab', 'savings'), ('openSaving', '0', 'la somme est là'), ('potOpen', K('k1'), 'C\'est acheté'), ('potBuy', K('k1'), 'Prix payé'), ('potBuyGo', '', 'achat enregistré'), ('tab', 'savings'), ('openSaving', '0', 'Achetées'), ('potOpen', K('k1'), 'payé le')])
    depart('reconnue', G.IMPREVU); vu('reconnue', 'C\'était…'); pg.locator('[data-a=potWas]').first.click(); pg.wait_for_timeout(100); vu('reconnue › oui', 'Prix payé'); act('potBuyGo'); vu('reconnue › achat', 'achat enregistré')
    depart('en cours', G.TROIS); act('tab', 'savings'); vu('en cours')
    geste('en cours', [('potOpen', K('k4'), 'Il manque'), ('potEdit', K('k4'), 'Déjà de côté'), ('potGrid', ''), ('potSave', ''), ('potPay', K('k4'), 'Nouveau virement')]); pg.fill('#mv-amt', '20'); pg.wait_for_timeout(60); vu('en cours › virement', 'onerror='); act('moveSave'); vu('en cours › viré')
    act('moveNew', 's:l1'); vu('en cours › retrait', 'Le reste du livret'); act('formSet', K('k2'), k='potF'); pg.fill('#mv-amt', '9000'); pg.wait_for_timeout(60); vu('en cours › retrait trop grand', 'ne suffit pas'); act('close')
    geste('en cours', [('openSaving', '0'), ('newSop', '', 'Juste le livret'), ('close', ''), ('progNew', '', 'Juste le livret'), ('close', ''), ('projEdit', '0', 'Sans l\'argent des poches'), ('pjTo', 'buy', 'devient cette poche'), ('pjWhat', '', 'Un achat'), ('pjTo', 'sav', 'Livrets comptés'), ('close', ''), ('potEdit', K('k4')), ('pjTo', 'sav', 'devient ce projet'), ('close', ''), ('projNew', '', 'Un achat'), ('close', ''), ('moveEdit', 'v2', 'Virement'), ('close', '')])
    def neuf(st): G.SANS(st); st['settings'].pop('gd')
    depart('première', neuf); act('tab', 'savings'); act('potNew'); pg.wait_for_timeout(300); vu('guide', 'Son nom'); pg.fill('#pn-n', PIEGE[:40]); act('guideNext'); pg.fill('#pn-a', '80'); vu('guide › nom piégé'); act('guideNext'); act('guideNext'); act('guideNext'); act('potSave'); pg.wait_for_timeout(300); vu('guide › la poche', 'Votre poche'); act('guideEnd'); vu('guide › fini', 'onerror=')
    depart('envies reprises', G.ENVIES); act('tab', 'savings'); vu('envies reprises'); act('openSaving', '0'); vu('envies reprises › livret', 'onerror=')
    for t, v in [('sub', 'trips'), ('sub', 'monthly'), ('sub', 'prog'), ('sub', 'notif'), ('sub', 'options'), ('sub', 'ai')]: act('tab', 'settings'); act(t, v); vu('réglages › ' + v)
    def tout(st): G.RACC(st); [x.update(ico=PIEGE) for x in st['trips']]; [x.update(name=PIEGE) for x in st['goods'] + st['loans']]; st['projects'] = [{'id': 'pj', 'name': PIEGE, 'goal': 900000, 'accts': [a['id'] for a in st['savings']]}]
    def bientot(st): G.NEUF(st); st['trips'] = [{'id': PIEGE, 'name': PIEGE, 'ico': PIEGE, 'start': 20800, 'end': 20803, 'budget': 20000}]
    depart('cartes vides', bientot, False); act('tab', 'budget'); vu('budget › cartes vides', 'à la fin de'); pg.locator('.vd[data-a=openTrip]').click(); pg.wait_for_timeout(80); vu('budget › le film à venir')
    depart('toutes les fonctionnalités', tout, False); act('tab', 'invest'); pg.wait_for_timeout(300); act('tab', 'budget'); vu('budget › toutes les cartes', 'le film de vos dépenses')
    if not pg.locator('.bu-cs.ra [data-a=projEdit]').count() or 'onerror=' not in pg.evaluate("() => document.querySelector('.bu-cs.ra').textContent"): err.append('budget : les noms piégés ne sont pas affichés tels quels')
    act('tab', 'home'); pg.locator('button.dr').click(); pg.wait_for_timeout(100); vu('accueil › avec les projets', 'Voyages et projets compris')
    if 'onerror=' not in pg.evaluate("() => document.querySelector('.dr-x').textContent"): err.append('accueil : le nom piégé d\'un projet n\'est pas affiché tel quel')
    act('tab', 'budget'); pg.locator('[data-a=filmOpen]').click(); pg.wait_for_timeout(200); vu('budget › film'); depart('en cours', G.AISE)
    act('tab', 'budget'); vu('budget', 'Vos poches'); act('tab', 'home'); act('ravOpen'); vu('d\'où vient ce chiffre')
    pg.close(); return n


def projets(b, err, recaps):
    """« Sur mesure » : la page d'un projet, son panneau, la feuille d'une dépense, l'accueil et l'historique, sur un état à date figée dont les textes, l'émoji et les réglages sont piégés."""
    import golden as G
    pg = b.new_page(viewport={'width': 412, 'height': 900}); pg.clock.set_fixed_time(G.NOW); pg.add_init_script(BRIDGE); n = 0
    pg.on('pageerror', lambda e: err.append('page (projets), ' + OU[0] + ' : ' + str(e)))
    url = 'file://' + os.path.join(ROOT, 'dist', 'solde.html')
    def act(a, v='', k=''):
        pg.evaluate("([a, v, k]) => { const b = document.createElement('button'); b.dataset.a = a; if (v) b.dataset.v = v; if (k) b.dataset.k = k; (document.getElementById('app') || document.body).appendChild(b); b.click(); b.remove(); }", [a, v, k]); pg.wait_for_timeout(60)
    def vu(nom, txt=''):
        nonlocal n; n += 1; OU[0] = nom
        if pg.evaluate("() => (window.__x === 1 && !(window.__x = 0)) || document.querySelectorAll('#app img[src=\"x\"], #app svg[onload], #app [onerror]').length > 0"): err.append('injection par un projet : ' + nom)
        if txt and txt not in pg.evaluate("() => document.getElementById('app').textContent.replace(/[\\u00a0\\u202f]/g, ' ')"): err.append('projets, ' + nom + ' : « ' + txt + ' » absent')
    def depart(nom, f, adv=None, **k):
        st = json.loads(G.STATE); f(st); st = pieger(st)[0]; tr = st['trips'][0]; tr.update(ico=PIEGE, **k)
        if adv: tr['adv'].update(adv)
        for e in st['extras']:  # un libellé court passe dans la légende (24 signes au plus) : il est piégé aussi
            if e.get('trip') == 'tn': e['label'] = '<svg onload=1>'
        OU[0] = nom; pg.goto(url); pg.evaluate('s => { localStorage.clear(); localStorage.setItem("solde.news", "999"); localStorage.setItem("solde.v2", s); }', json.dumps(st)); pg.reload(); pg.wait_for_load_state('load'); pg.wait_for_timeout(300)
    geste = lambda nom, L: [(act(x[0], x[1], x[2]), vu(nom + ' › ' + x[0] + ' ' + x[1][:12], x[3] if len(x) > 3 else '')) for x in L]
    if recaps:
        # le récap d'un projet, ouvert tout seul, lu jour par jour, puis ses entrées : nom, émoji et libellés piégés
        LU = "() => { const e = document.querySelector('#vg-g .scrub'); if (!e) return ''; const r = e.getBoundingClientRect(), f = (t, x) => e.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, pointerType: 'touch', clientX: r.left + r.width * x, clientY: r.top + 40 })); f('pointerdown', .01); let t = ''; for (let k = 0; k <= 40; k++) { f('pointermove', k / 40); t += document.getElementById('vg-p').textContent; } f('pointerup', 1); return t; }"
        for nom, k, kw in [('récap', 'lis', {}), ('récap à finir', 'lis', {'fin': '2026-12-04'}), ('récap long', 'long', {}), ('récap chez soi', 'noe', {}), ('récap d\'un jour', 'un', {})]:
            def etat(st): G.RECAP(k, seen=0, **kw)(st); [tr.update(ico=PIEGE) for tr in st['trips']]; st['extras'][-1]['label'] = '<svg onload=1>'
            depart(nom, etat); vu(nom, 'Le récap')
            if nom == 'récap':  # le film nomme chaque dépense sur une fiche : libellé piégé
                try: pg.wait_for_function("() => [...document.querySelectorAll('.vf-t b')].some(b => b.textContent.includes('onerror='))", timeout=9000); vu(nom + ' › film')
                except Exception: err.append('projets, ' + nom + ' : aucune dépense nommée dans le film')
            lu = pg.evaluate(LU); vu(nom + ' › lu au doigt')
            if 'onerror=' not in lu: err.append('projets, ' + nom + ' : rien lu au doigt')
            if nom == 'récap':  # partagé : rien ne s'exécute dans la feuille, et le nom du fichier ne garde que des lettres, des chiffres et des tirets
                pg.evaluate("() => { window.__im = null; window.AndroidBridge.shareImage = (n, d) => { window.__im = [n, d.slice(0, 8)]; }; }"); act('vpOpen'); vu(nom + ' › partager', 'Partager le GIF'); act('vpShare')
                try: pg.wait_for_function('() => window.__im', timeout=20000)
                except Exception: pass
                im = pg.evaluate('() => window.__im'); vu(nom + ' › partagé')
                if not im or not re.fullmatch(r'solde-[a-z0-9-]{1,40}\.gif', im[0]) or not im[1].startswith('R0lGODlh'): err.append('projets, récap : GIF à partager : ' + str(im))
            geste(nom, [('editTripOp', 'op1', ''), ('close', '', ''), ('newTripOp', 'tp', ''), ('close', '', ''), ('editTrip', 'tp', ''), ('close', '', ''), ('openTrip', 't1', '', 'Le récap')]); act('tab', 'home'); vu(nom + ' › accueil'); act('tab', 'settings'); act('sub', 'trips'); vu(nom + ' › prévisionnel', 'Terminé')
        depart('récap provisoire', lambda st: (G.RECAP(end='2026-12-10')(st), [tr.update(ico=PIEGE) for tr in st['trips']])); geste('récap provisoire', [('openTrip', 'tp', '', 'Récap provisoire'), ('vgOpen', '', '', 'Où est passé')]); pg.evaluate(LU); vu('récap provisoire › lu au doigt')
        pg.close(); return n
    PAGE = [('openTrip', 'tn', '', 'Jour par jour'), ('editTripOp', 'xc', '', 'Dans les jours du projet'), ('tripOpSp', 'apart', '', 'pour cette dépense seulement'), ('close', '', ''), ('tmOpen', '', '', 'La vie de tous les jours')]
    depart('réglé', G.MESURE()); vu('accueil'); geste('réglé', PAGE + [('tmTpl', v, '') for v in ('trip', 'home', 'work', 'fete')] + [('tmAdd', 'day', ''), ('tmAdd', 'we', ''), ('tmStep', '100', 'per'), ('tmApply', '', '', 'appliqués'), ('goHist', '', '', 'Historique')])
    act('histSel', '6'); vu('réglé › détail de l\'historique', 'Attendu')
    for t, v in [('sub', 'trips'), ('sub', 'daily')]: act('tab', 'settings'); act(t, v); vu('réglages › ' + v)
    act('tab', 'home'); act('view', 'flux'); vu('cash flow'); act('tab', 'home'); act('ravOpen'); vu('d\'où vient ce chiffre'); act('close'); pg.locator('[data-a=weekOpen]').first.click(); pg.wait_for_timeout(80); vu('semaine')
    # des réglages faux ou piégés, comme en aurait une sauvegarde modifiée à la main : rien ne s'exécute, l'écran s'affiche
    X = {'days': {'20797"><img src=x onerror="window.__x=1">': 500, '20798': PIEGE}, 'we': PIEGE, 'per': PIEGE}
    depart('réglages piégés', G.MESURE(), adv=X, use={'20793': PIEGE, PIEGE: 3}, swept=PIEGE); vu('réglages piégés › accueil'); geste('réglages piégés', PAGE[:1] + [PAGE[-1], ('tmAdd', 'day', ''), ('tmStep', '100', 'per'), ('tmApply', '', '')])
    depart('nature inconnue', G.MESURE(), adv={'life': PIEGE, 'big': PIEGE}); vu('nature inconnue › accueil'); geste('nature inconnue', [('openTrip', 'tn', ''), ('tmOpen', '', '', 'La vie de tous les jours'), ('tmSet', 'share', 'life'), ('tmApply', '', '')])
    depart('fini', G.MESURE(dict(G.FETE, sav=1), seen=1, **G.FINI)); vu('fini › accueil', 'à mettre de côté'); geste('fini', [('openTrip', 'tn', '', 'Non merci'), ('tripSweep', '13400', '')]); vu('fini › virement')
    # le quotidien selon le jour : une répartition fausse ou piégée ne casse rien et n'exécute rien
    for nom, W in [('répartition piégée', {'on': True, 'auto': PIEGE, 'P': [{'i': 20787, 'w': [PIEGE] * 7}, {'i': PIEGE, 'w': PIEGE}, PIEGE, None]}), ('répartition sans liste', {'on': True, 'P': PIEGE}), ('répartition juste', {'on': True, 'auto': True, 'P': [{'i': 20787, 'w': [4, 10, 11, 12, 17, 37, 7]}]})]:
        st = json.loads(G.STATE); G.HAB(W)(st); OU[0] = nom; pg.goto(url); pg.evaluate('s => { localStorage.clear(); localStorage.setItem("solde.news", "999"); localStorage.setItem("solde.v2", s); }', json.dumps(st)); pg.reload(); pg.wait_for_load_state('load'); pg.wait_for_timeout(200); vu(nom + ' › accueil'); act('tab', 'settings'); act('sub', 'daily'); vu(nom + ' › quotidien', 'Selon le jour'); act('sub', 'hist'); vu(nom + ' › historique'); act('tab', 'home'); pg.locator('[data-a=weekOpen]').first.click(); pg.wait_for_timeout(80); vu(nom + ' › semaine')
    pg.close(); return n


def divers(b, err):
    """Dates marquantes, échéance glissée, calcul dans un montant, rachat simulé, heure de la notification : textes piégés et valeurs fausses."""
    import golden as G
    pg = b.new_page(viewport={'width': 412, 'height': 900}); pg.clock.set_fixed_time(G.NOW); pg.add_init_script(G.MOCK); n = 0
    pg.on('pageerror', lambda e: err.append('page (divers), ' + OU[0] + ' : ' + str(e)))
    url = 'file://' + os.path.join(ROOT, 'dist', 'solde.html')
    def act(a, v=''):
        pg.evaluate("([a, v]) => { const b = document.createElement('button'); b.dataset.a = a; if (v) b.dataset.v = v; (document.getElementById('app') || document.body).appendChild(b); b.click(); b.remove(); }", [a, v]); pg.wait_for_timeout(60)
    def vu(nom, txt=''):
        nonlocal n; n += 1; OU[0] = nom
        if pg.evaluate("() => (window.__x === 1 && !(window.__x = 0)) || document.querySelectorAll('img[src=\"x\"], svg[onload], [onerror]').length > 0"): err.append('injection (divers) : ' + nom)
        if txt and txt not in pg.evaluate("() => document.getElementById('app').textContent").replace("\u00a0", " ").replace("\u202f", " "): err.append('divers, ' + nom + ' : « ' + txt + ' » absent')
    def depart(nom, f):
        st = json.loads(G.STATE); f(st); st = pieger(st)[0]
        OU[0] = nom; pg.goto(url); pg.evaluate('s => { localStorage.clear(); localStorage.setItem("solde.news", "999"); localStorage.setItem("solde.v2", s); }', json.dumps(st)); pg.reload(); pg.wait_for_load_state('load'); pg.wait_for_timeout(300)
    geste = lambda nom, L: [(act(*x[:2]), vu(nom + ' › ' + x[0], x[2] if len(x) > 2 else '')) for x in L]
    def dates(L):
        def f(st): G.HAB()(st); st['settings']['marks'] = True; st['marks'] = L; st['invest']['holdings'] = []
        return f
    depart('dates', dates([{'id': 'k1' + PIEGE, 'i': 20716, 'l': 'Travail' + PIEGE}, {'id': 'k2', 'i': 20782, 'l': PIEGE}])); act('view', 'patri'); vu('dates › patrimoine', 'comparaison dès le')
    pg.locator('[data-a=dqOpen]').click(); pg.wait_for_timeout(60); vu('dates › feuille', 'il faut deux mois de recul'); pg.locator('.dq-p .hf').first.click(); pg.wait_for_timeout(60); vu('dates › première', 'Depuis le 20 sept.')
    pg.locator('#dq-n').fill(PIEGE); act('dqSave'); vu('dates › renommée', 'Date marquante enregistrée'); geste('dates', [('dqOpen', 'k2', 'Supprimer'), ('dqDrop', '', 'Date marquante supprimée')])
    def cible(T, mini=None):
        def f(st):
            G.CIB(8, *T)(st); st['invest']['accounts'] = [{'id': 'p' + PIEGE, 'env': 'PEA', 'bank': 'BoursoBank' + PIEGE, 'min': mini}]
            for h in st['invest']['holdings'][:3]: h['acc'] = 'p' + PIEGE; h['name'] = 'Monde' + PIEGE
        return f
    for nom, T, m in [('cible', [30, 45, 25], None), ('cible fausse', [PIEGE, -5, 1e9], PIEGE), ('cible sans parts', [], -4)]:
        depart(nom, cible(T, m)); vu(nom + ' › accueil'); act('tab', 'invest'); vu(nom + ' › Bourse'); act('tgOpen'); vu(nom + ' › page', 'Votre cible')
        for a, v in [('tgLine', '0'), ('tgPut', '0:1'), ('tgTab', 'achat'), ('tgTab', 'suite'), ('tgTab', 'achat'), ('tgDone', ''), ('tab', 'invest'), ('openAcct', 'p' + PIEGE), ('progOpen', ''), ('progEdit', 'mo')]: act(a, v); vu(nom + ' › ' + a + ' ' + v)
    depart('prochain achat', lambda st: (cible([30, 45, 25])(st), st['monthly'][-1].update(day=15))); act('tab', 'invest'); vu('prochain achat › Bourse', 'Prochain achat')
    depart('chute', lambda st: (cible([30, 45, 25])(st), st.update(projects=[{'id': 'c' + PIEGE, 'name': 'Apport' + PIEGE, 'goal': 500000, 'accts': ['i:p' + PIEGE]}, {'id': 'd', 'name': PIEGE, 'goal': 90000, 'accts': [st['savings'][0]['id']]}]))); act('tab', 'invest'); act('chOpen'); vu('chute', 'Ce que ça change'); act('chPick', '2008'); act('chStep', 'm:1'); vu('chute › 2008', 'Apport')
    for nom, L in [('dates fausses', [None, 3, 'x', {'id': PIEGE, 'i': PIEGE, 'l': PIEGE}, {'i': 20716}, {'id': 1, 'i': 99999, 'l': 4}]), ('dates sans liste', PIEGE)]: depart(nom, dates(L)); act('view', 'patri'); vu(nom); act('dqOpen'); vu(nom + ' › feuille')
    depart('glisser', lambda st: (st['settings'].pop('swipe'), st['settings'].update(calcBar=True))); vu('glisser', 'Glisser à droite'); pg.evaluate(G.SW(190)[1]); pg.wait_for_timeout(300); vu('glisser › passée', 'c\'est arrivé'); pg.evaluate(G.SW(-150)[1]); pg.wait_for_timeout(300); vu('glisser › plus tard')
    act('newExtra')
    for t in ['1+1', PIEGE, '5/0', '9' * 60 + '*9', '1+2', '((((']: pg.locator('#f-amount').fill(t); pg.wait_for_timeout(40); vu('calcul › ' + t[:12])
    act('close')
    for k in range(3): act('tab', 'invest'); act('openDetail', str(k)); vu('ligne ' + str(k)); act('raOpen', str(k)); vu('racheter ' + str(k), 'Noter cet achat'); act('raNote'); vu('racheter › ordre ' + str(k), 'Passer un ordre'); act('close')
    # dépense étalée (4.3.57) : son nom et son identifiant piégés, l'accueil, la semaine, l'historique et sa feuille
    depart('étaler', lambda st: (G.ETAL([0, 14, 9000], spr=[5000, 7, PIEGE])(st), st['spr'][0].update(id='c1' + PIEGE))); vu('étaler › accueil', 'étalés, déjà payés'); act('weekOpen', '20794'); vu('étaler › semaine', 'onerror=')
    pg.locator('.sheet [data-a=etVu]').first.click(); pg.wait_for_timeout(60); vu('étaler › où elle en est', 'comptés sur'); vu('étaler › où elle en est, son nom', 'onerror='); pg.locator('.sheet [data-a=etOpen]').first.click(); pg.wait_for_timeout(60); vu('étaler › feuille', 'Ne plus étaler'); pg.locator('[data-in=etal][data-v=l]').fill(PIEGE); pg.locator('#et-a').fill(PIEGE); vu('étaler › montant piégé'); pg.locator('#et-a').fill('40'); act('etSave'); vu('étaler › enregistrée, sa vue', 'comptés sur 40'); act('close'); vu('étaler › enregistrée', 'étalés sur'); act('goHist'); act('histPick', '67'); vu('étaler › historique', 'onerror='); act('close')
    # étalée à la main (4.3.57.1), en attente : nom et identifiant piégés, sa feuille, puis la mise à jour qui l'étale
    depart('étaler, en attente', lambda st: G.ETAL(att=[[0, 5000, PIEGE], [-1, 4000, PIEGE]])(st)); vu('étaler, en attente › accueil', '2 dépenses à étaler'); act('weekOpen', '20794'); vu('étaler, en attente › semaine', 'onerror='); pg.locator('.sheet [data-a=etNew]').first.click(); pg.wait_for_timeout(60); vu('étaler, en attente › feuille', 'Ne plus étaler'); pg.locator('#et-a').fill(PIEGE); vu('étaler, en attente › montant piégé'); pg.locator('#et-a').fill('45'); act('etSave'); vu('étaler, en attente › enregistrée', 'à étaler')
    act('newExtra'); pg.locator('#f-amount').fill('30'); pg.locator('#f-label').fill(PIEGE); act('etNew'); vu('étaler, depuis le +', 'BETA'); act('close')
    depart('étaler, projet piégé', lambda st: G.ETAL([0, 14, 9000], att=[[2, 3000, PIEGE]], fete=PIEGE)(st)); act('etNew'); pg.locator('#et-a').fill('84'); vu('étaler, projet piégé › feuille', 'onerror='); act('etSave'); vu('étaler, projet piégé › enregistrée', 'étalés sur')
    depart('étaler, attente piégée', lambda st: (G.ETAL(att=[[0, 5000, 'x']])(st), st['sprW'][0].update(id='w' + PIEGE), st['sprW'].extend([{'id': PIEGE, 'i': PIEGE, 'a': PIEGE, 'n': PIEGE, 't': PIEGE, 'l': 4}, {'id': 'z'}, {}]))); vu('étaler, attente piégée › accueil', '50 € à étaler'); act('weekOpen', '20794'); vu('étaler, attente piégée › semaine'); act('close')
    depart('étaler, valeurs fausses', lambda st: (G.ETAL([0, 14, 9000], spr=[5000, 7, 'x'])(st), st['spr'].extend([{'id': PIEGE, 'i': PIEGE, 'a': PIEGE, 'n': PIEGE, 'at': PIEGE, 'l': 4}, {'id': 'z'}, {}]))); vu('étaler, valeurs fausses › accueil', 'Reste à vivre'); act('weekOpen', '20794'); vu('étaler, valeurs fausses › semaine')
    depart('heure', G.TARD); vu('heure', 'Passer à'); act('tab', 'settings'); act('sub', 'hour'); vu('heure › page', 'Au bon moment'); act('hourGo'); vu('heure › changée')
    for t in [{'tip': PIEGE}, {'hour': PIEGE, 'minute': PIEGE}]: depart('heure fausse', lambda st: (G.TARD(st), st['notif'].update(t))); act('tab', 'settings'); act('sub', 'hour'); vu('heure fausse › page')
    pg.close(); return n


def biens(b, err):
    """Biens et dettes : chaque page, chaque feuille et chaque étape du guide, sur un état à date figée dont tous les textes sont piégés, natures et identifiants compris."""
    import golden as G
    lu = {'lignes': [{'montant': 170000, 'taux': PIEGE, 'mois': 300, 'premiere': '2021-08-05' + PIEGE, 'differe': PIEGE}, {'montant': PIEGE, 'mois': PIEGE}, {'montant': 5000, 'taux': 1, 'mois': 60, 'premiere': PIEGE}], 'assurance': PIEGE}
    rep = json.dumps({'content': [{'type': 'tool_use', 'name': 'pret', 'input': lu}], 'usage': {'input_tokens': 1, 'output_tokens': 1}})
    pg = b.new_page(viewport={'width': 412, 'height': 900}); pg.clock.set_fixed_time(G.NOW); n = 0
    pg.add_init_script(BRIDGE.replace("aiKeyHint: () => ''", "aiKeyHint: () => '…abcd'").replace("aiAsk: (b, id) => http(id)", "aiAsk: (b, id) => st(() => window.__httpDone(id, 200, " + json.dumps(rep) + "), 1)"))
    pg.on('pageerror', lambda e: err.append('page (biens), ' + OU[0] + ' : ' + str(e)))
    url = 'file://' + os.path.join(ROOT, 'dist', 'solde.html')
    def act(a, v='', k=''):
        pg.evaluate("([a, v, k]) => { const b = document.createElement('button'); b.dataset.a = a; if (v) b.dataset.v = v; if (k) b.dataset.k = k; (document.getElementById('app') || document.body).appendChild(b); b.click(); b.remove(); }", [a, v, k]); pg.wait_for_timeout(60)
    def vu(nom, txt=''):
        nonlocal n; n += 1; OU[0] = nom
        if pg.evaluate("() => (window.__x === 1 && !(window.__x = 0)) || document.querySelectorAll('#app img[src=\"x\"], #app svg[onload], #app [onerror]').length > 0"): err.append('injection par un bien ou une dette : ' + nom)
        if txt and txt not in pg.evaluate("() => document.getElementById('app').textContent"): err.append('biens, ' + nom + ' : « ' + txt + ' » absent')
    def depart(nom, ids=False):
        st = json.loads(G.STATE); G.BIENS('montre', 'etud', 'ev')(st)
        for x in st['goods'] + st['loans']: x['name'] = 'Nom ' + x['id']
        st = pieger(st)[0]
        if ids:  # une sauvegarde fabriquée : identifiants, natures, zone et type détournés
            st['goods'][0].update(zone=PIEGE, ty=PIEGE); st['goods'][2].update(kind=PIEGE, id=PIEGE); st['loans'][1].update(kind=PIEGE, id=PIEGE, rule=PIEGE); st['loans'][2]['back'][1]['id'] = PIEGE
        OU[0] = nom; pg.goto(url); pg.evaluate('s => { localStorage.clear(); localStorage.setItem("solde.news", "999"); localStorage.setItem("solde.v2", s); }', json.dumps(st)); pg.reload(); pg.wait_for_load_state('load'); pg.wait_for_timeout(300); return st
    for ids in (False, True):
        q = ' (sauvegarde fabriquée)' if ids else ''
        st = depart('biens' + q, ids); act('tab', 'savings'); vu('épargne' + q, 'Biens et dettes')
        for x, k in [(g, 'g') for g in st['goods']] + [(l, 'l') for l in st['loans']]:
            v = k + ':' + x['id']; nom = v[:6] + q; act('tab', 'savings'); act('bdOpen', v); vu(nom, x['name'][:6])
            for f in (['bdEst', 'bdRules'] if k == 'g' else ['bdPay', 'bdLink'] if x.get('back') else ['bdEv', 'bdLink']): act(f); vu(nom + ' › ' + f); act('close')
            act('bwEdit', v); vu(nom + ' › modifier'); act('bwSave'); vu(nom + ' › modifier, enregistré'); act('bwClose')
        act('view', 'patri'); vu('patrimoine net' + q, 'Nom'); act('ntSet', '1'); vu('patrimoine sans biens' + q)
        act('rpOpen'); act('rpPreset', 'complet'); vu('bilan' + q); act('rpStyle', 'compta'); vu('bilan comptable' + q)
        act('tab', 'home'); vu('accueil' + q)
    depart('guide'); act('tab', 'savings'); act('bwOpen'); vu('guide', 'Qu\'ajoutez-vous')
    act('bwPick', 'other'); pg.locator('#bw-G-name').fill(PIEGE); pg.locator('#bw-G-v').fill('1200'); vu('guide › autre bien'); act('bwSave'); vu('guide › autre bien, enregistré')
    act('tab', 'savings'); act('bwOpen'); act('bwPick', 'immo'); pg.set_input_files('[data-ch=bwFile]', os.path.join(ROOT, 'docs', 'accueil.png')); pg.wait_for_timeout(400); vu('guide › offre jointe', 'Lire')
    act('bwAsk')
    try: pg.wait_for_function("() => { const e = document.querySelector('#bw-L-0-a'); return e && e.value; }", timeout=6000)
    except Exception: pass
    vu('guide › offre lue')
    if pg.locator('#bw-L-0-a').input_value().replace('\u202f', '').replace(' ', '') != '170000': err.append('biens : le montant de l\'offre n\'est pas repris')
    if pg.locator('#bw-L-0-r').input_value() != '': err.append('biens : un taux illisible est repris de l\'offre')
    act('bwNext'); vu('guide › offre lue, suite'); pg.close(); return n


def exporter(pg, act):
    """L'export pour une IA relit d'abord les cours : il arrive quand il arrive, trois secondes au plus (au-delà, la vérification qui suit échoue)."""
    pg.evaluate("() => { window.__out.files = window.__out.files.filter(f => !f[0].endsWith('.md')); }"); act('exportAi')
    try: pg.wait_for_function("() => window.__out.files.some(f => f[0].endsWith('.md'))", timeout=3000)
    except Exception: pass
    pg.wait_for_timeout(60)


def locations(b, err, m):
    """Vos locations : chaque page, chaque feuille et chaque étape du guide, sur un état à date figée dont tous les textes sont piégés (m = 0) ; puis une sauvegarde fabriquée (identifiants,
    façons de louer, montants et jours faux), chargée telle quelle (m = 1), ou importée (m = 2)."""
    import golden as G
    pg = b.new_page(viewport={'width': 412, 'height': 900}); pg.set_default_timeout(3000); pg.clock.set_fixed_time(G.NOW); pg.add_init_script(G.MOCK); n = 0
    pg.on('pageerror', lambda e: err.append('page (locations), ' + OU[0] + ' : ' + str(e)))
    url = 'file://' + os.path.join(ROOT, 'dist', 'solde.html')
    def act(a, v='', k=''):
        pg.evaluate("([a, v, k]) => { const b = document.createElement('button'); b.dataset.a = a; if (v) b.dataset.v = v; if (k) b.dataset.k = k; (document.getElementById('app') || document.body).appendChild(b); b.click(); b.remove(); }", [a, v, k]); pg.wait_for_timeout(50)
    lu = lambda: pg.evaluate("() => document.getElementById('app').textContent")
    def vu(nom, txt=''):
        nonlocal n; n += 1; OU[0] = nom
        if pg.evaluate("() => (window.__x === 1 && !(window.__x = 0)) || document.querySelectorAll('img[src=\"x\"], svg[onload], [onerror]').length > 0"): err.append('injection par une location : ' + nom)
        t = lu()
        if txt and txt not in t: err.append('locations, ' + nom + ' : « ' + txt + ' » absent')
        if re.search('NaN|undefined|Infinity|\\[object', t): err.append('locations, ' + nom + ' : ' + re.search('.{0,60}(NaN|undefined|Infinity|\\[object).{0,30}', t, re.S).group(0))
    def etat(*k):
        st = json.loads(G.STATE); G.LOUE(*k)(st); st = pieger(st)[0]; st['yrSeen'] = 9999; [tr.update(seen=1) for tr in st['trips']]; return st
    def charge(nom, st):
        OU[0] = nom; pg.goto(url); pg.evaluate('s => { localStorage.clear(); localStorage.setItem("solde.news", "999"); localStorage.setItem("solde.v2", s); }', json.dumps(st)); pg.goto(url); pg.wait_for_timeout(300)
    def tour(q, st):
        act('tab', 'savings'); vu('épargne' + q, 'Vos locations'); act('tab', 'budget'); vu('budget' + q); act('fiscOpen'); vu('fiscalité' + q)
        for s in ('mo', 're', 'own'): act('locOpen'); act('locSeg', s); vu('ensemble ' + s + q, 'Vos locations')
        for g in st['goods']:
            act('locOpen', 'g:' + g['id']); vu('logement' + q); act('tab', 'savings'); act('bdOpen', 'g:' + g['id']); vu('bien' + q)
            for a in ('locSet', 'locRent', 'locWk', 'locEnd', 'locBack'):
                if 'loc' in g: act('locOpen', 'g:' + g['id']); act(a); vu('logement › ' + a + q); act('close')
            for s in ('lrent', 'lcost', 'lown', 'lacc'):
                if 'loc' in g: act('locOpen', 'g:' + g['id']); act('lwEdit', s + ':' + g['id']); vu('logement › ' + s + q); act('bwSave'); vu('logement › ' + s + ', enregistré' + q); act('bwClose')
        for v in ('prets', 'impot', 'set'): act('locOpen', v); vu(v + q)
        act('locOpen', 'impot'); act('locTY', '2025'); vu('impôt 2025' + q)
        act('locOpen', 'set'); act('locDef'); vu('déficits' + q); act('close')
        for c in (st['loc'].get('cos') or []): act('locCo', c.get('id', '')); vu('société' + q); act('close')
        exporter(pg, act); f = pg.evaluate("() => (window.__out.files.filter(f => f[0].endsWith('.md')).pop() || ['', ''])[1]"); vu('export' + q)
        if 'Logements loués' not in f: err.append('locations : absentes de l\'export pour une IA' + q)
    if not m:
        st = etat('lie', 'co', 'passe', 'def'); charge('locations', st); tour('', st)
        if 'onerror=' not in (act('locOpen', 'g:gB') or lu()): err.append('locations : le nom piégé d\'un logement ne s\'affiche pas tel quel')
        # le guide, avec des noms piégés tapés à la main
        f = lambda k, v: pg.locator('#bw-' + k).fill(v)
        act('lwOpen'); f('G-name', PIEGE); f('G-v', '96000'); f('G-i', '2022-05-10'); act('lwSet', 'n', 'has'); vu('guide › logement'); act('bwNext')
        if pg.locator('#bw-zone').count(): pg.evaluate("() => { const e = document.querySelector('#bw-zone'); e.value = 'ara'; e.dispatchEvent(new Event('change', { bubbles: true })); }"); pg.wait_for_timeout(300); act('bwNext')
        act('lwSet', 'co', 'own'); act('lwSet', '+', 'co'); f('R-cn', PIEGE); f('R-cp', '60'); vu('guide › société', 'Son nom'); act('bwNext'); f('R-r', '610'); vu('guide › loyer', 'Loyer par mois'); act('bwNext'); vu('guide › coûts', 'Taxe foncière'); act('bwNext'); vu('guide › compte', 'Où arrive'); act('bwNext'); vu('guide › impôt'); act('bwNext'); vu('guide › fin', 'par mois'); act('bwSave'); vu('guide › enregistré', 'onerror=')
        act('locWk'); pg.locator('#lo-a').fill('120'); pg.locator('#lo-n').fill(PIEGE); act('locWkSave'); vu('travaux piégés', 'onerror='); pg.close(); return n
    # une sauvegarde fabriquée : tout ce que l'app écrit d'elle-même est faux
    st = etat('lie', 'co', 'passe', 'def'); a, c, e = st['goods']; X = lambda *k: {x: PIEGE for x in k}
    a.update(id='gA' + PIEGE, ty=PIEGE, zone=PIEGE); a['loc'].update(ty=PIEGE, acc=PIEGE, rule=PIEGE, co=PIEGE, day=PIEGE, off=[PIEGE, 24318], k=X('tf', 'cop', 'rec', 'as', 'cfe', 'gest', 'oth'), wk=[{'id': PIEGE, 'i': PIEGE, 'a': PIEGE, 'n': PIEGE}, {}], mob=X('a', 'i'), land=PIEGE)
    c['loc'].update(co='c1' + PIEGE, hist=[X('ty', 'to'), {'ty': 'vide', 'to': 20600}], L=[X('i', 'r', 'c'), {'i': 18698, 'r': 85000, 'c': 6500}, {}]); e['loc'].update({'from': PIEGE, 'to': PIEGE, 'L': PIEGE, 'hist': PIEGE, 'wk': PIEGE, 'off': PIEGE, 'k': PIEGE})
    st['loc'].update(y0=PIEGE, v=PIEGE, m=PIEGE, cpt=PIEGE, cos=[{'id': 'c1' + PIEGE, 'name': PIEGE, 'ty': PIEGE, 'part': PIEGE, 'cpt': PIEGE}, {}, {'id': 'c2'}], **{'def': X('y', 'v', 'm', 'am')}); st['settings']['tmi'] = PIEGE
    if m == 1: charge('locations, sauvegarde fabriquée', st); e.pop('loc'); tour(' (sauvegarde fabriquée)', st); act('tab', 'home'); vu('accueil (sauvegarde fabriquée)', 'Reste à vivre'); pg.close(); return n
    st.update(app='solde', v=2); OU[0] = 'locations, import'; pg.goto(url); pg.evaluate("() => { localStorage.clear(); localStorage.setItem('solde.news', '999'); }"); pg.goto(url); pg.wait_for_timeout(200)
    pg.locator('input[type=file]').first.set_input_files({'name': 'sauvegarde.json', 'mimeType': 'application/json', 'buffer': json.dumps(st).encode()}); pg.wait_for_timeout(300); act('confirmImport'); pg.wait_for_timeout(300); vu('import › accueil', 'Reste à vivre')
    lus = pg.evaluate("() => JSON.parse(localStorage.getItem('solde.v2'))"); tour(' (import)', lus); pg.close(); return n


def voitures(b, err, m):
    """La voiture : chaque page, chaque façon dépliée, chaque feuille et chaque étape du guide, à date figée, tous les textes piégés, dans les différents états d'une location (m = 0) ;
    puis une sauvegarde fabriquée (identifiants, montants, durées, jours et choix faux), chargée telle quelle (m = 1), ou importée (m = 2)."""
    import golden as G
    pg = b.new_page(viewport={'width': 412, 'height': 900}); pg.set_default_timeout(3000); pg.clock.set_fixed_time(G.NOW); pg.add_init_script(G.MOCK); n = 0
    pg.on('pageerror', lambda e: err.append('page (voiture), ' + OU[0] + ' : ' + str(e)))
    url = 'file://' + os.path.join(ROOT, 'dist', 'solde.html')
    def act(a, v='', k=''):
        pg.evaluate("([a, v, k]) => { const b = document.createElement('button'); b.dataset.a = a; if (v) b.dataset.v = v; if (k) b.dataset.k = k; (document.getElementById('app') || document.body).appendChild(b); b.click(); b.remove(); }", [a, v, k]); pg.wait_for_timeout(40)
    def vu(nom, txt=''):
        nonlocal n; n += 1; OU[0] = nom
        if pg.evaluate("() => (window.__x === 1 && !(window.__x = 0)) || document.querySelectorAll('img[src=\"x\"], svg[onload], [onerror]').length > 0"): err.append('injection par une voiture : ' + nom)
        t = pg.evaluate("() => document.getElementById('app').textContent")
        if txt and txt not in t: err.append('voiture, ' + nom + ' : « ' + txt + ' » absent')
        if re.search('NaN|undefined|Infinity|\\[object', t): err.append('voiture, ' + nom + ' : ' + re.search('.{0,60}(NaN|undefined|Infinity|\\[object).{0,30}', t, re.S).group(0))
    def etat(*k): st = json.loads(G.STATE); G.AUTO(*k)(st); st = pieger(st)[0]; st['yrSeen'] = 9999; [tr.update(seen=1) for tr in st['trips']]; return st
    def charge(nom, st):
        OU[0] = nom; pg.goto(url); pg.evaluate('s => { localStorage.clear(); localStorage.setItem("solde.news", "999"); localStorage.setItem("solde.v2", s); }', json.dumps(st)); pg.goto(url); pg.wait_for_timeout(300)
    def tour(q, st):
        act('tab', 'savings'); vu('épargne' + q, 'Voiture'); act('tab', 'budget'); vu('budget' + q); act('carOpen'); vu('accueil' + q, 'Comparer une voiture'); act('tab', 'home')
        def etapes(L, i):
            for s in L: act('cgEdit', s + ':' + i); vu('modifier › ' + s + q); act('bwSave'); vu('modifier › ' + s + ', enregistré' + q); act('bwClose')
        ids = lambda k: [x['id'] for x in st['car'][k] if isinstance(x, dict) and isinstance(x.get('id'), str)]
        for i in ids('C'):
            act('carOpen', 'c:' + i); vu('comparaison' + q)
            if not pg.locator('main.ca .ca-b').count(): continue  # écartée au chargement
            for k in ('cash', 'cr', 'buy', 'back', 'lld'): act('carWay', k); vu('comparaison › ' + k + q)
            for a in ('carPl', 'carSigned'): act('carOpen', 'c:' + i); act(a, i); vu('comparaison › ' + a + q); act('close')
            etapes(('ccar', 'cways', 'ccr', 'cloa', 'clld'), i)
        for i in ids('L'):
            act('carOpen', 'l:' + i); vu('location' + q)
            if not pg.locator('main.ca .lo-h').count(): continue
            for a in ('carKm', 'carVal', 'carEnd'): act('carOpen', 'l:' + i); act(a, i); vu('location › ' + a + q); act('close')
            etapes(('ckind', 'cdeal', 'cdate', 'crule'), i)
        exporter(pg, act); f = pg.evaluate("() => (window.__out.files.filter(f => f[0].endsWith('.md')).pop() || ['', ''])[1]"); vu('export' + q)
        if 'Voiture' not in f: err.append('voiture : absente de l\'export pour une IA' + q)
    if not m:
        for k in (('lie', 'signe'), ('achetee', 'cote'), ('rendue', 'basse'), ('lld', 'louer'), ('nu', 'payer')): st = etat(*k); charge('voiture, ' + ' '.join(k), st); tour(' (' + ' '.join(k) + ')', st)
        charge('voiture', etat('lie')); act('carOpen', 'l:lA'); vu('location au nom piégé', 'onerror='); act('editRule', 'lv'); vu('son échéance', 'Fin du contrat'); act('close')
        # le guide, avec des noms piégés tapés à la main : comparer, puis signer ; suivre une location
        f = lambda k, v: pg.locator('#bw-' + k).fill(v)
        act('cgOpen'); vu('guide', 'Votre voiture'); act('cgSet', 'cmp', 'mode'); f('C-name', PIEGE); f('C-v', '24000'); f('C-km', '14000'); vu('guide › prix'); act('bwNext'); vu('guide › façons', 'Que comparer'); act('bwNext'); vu('guide › crédit', 'Le crédit'); act('bwNext'); f('loa-a', '289'); f('loa-n', '37'); f('loa-o', '12900'); vu('guide › LOA'); act('bwNext'); f('lld-a', '319'); f('lld-n', '37'); vu('guide › LLD'); act('bwSave'); vu('guide › comparée', 'onerror=')
        i = pg.evaluate("() => JSON.parse(localStorage.getItem('solde.v2')).car.C.pop().id"); act('carSigned', i); vu('guide › signer', 'Laquelle'); act('carSign', 'cash'); vu('guide › signée comptant', 'Votre véhicule'); act('bwSave'); vu('guide › signée, dans les biens', 'onerror=')
        act('cgOpen', 'own'); f('C-name', PIEGE); act('bwNext'); f('loa-a', '389'); f('loa-n', '49'); act('bwNext'); vu('guide › livraison'); act('bwNext'); vu('guide › loyer', 'Chaque mois'); act('cgAll'); vu('guide › échéances'); act('bwSave'); vu('guide › suivie', 'onerror='); pg.close(); return n
    # une sauvegarde fabriquée : tout ce que l'app écrit d'elle-même est faux
    st = etat('lie', 'signe'); c, l = st['car']['C'][0], st['car']['L'][0]; X = lambda *k: {x: PIEGE for x in k}; W = X('f', 'dep', 'o', 'fee', 'km', 'kp', 'svc')
    faux = dict(c, id='c2', occ=PIEGE, km=PIEGE, pl=PIEGE, H=PIEGE, res=X('n', 'v'), sg=X('k', 'id'), k={'cash': PIEGE, 'cr': {'ap': PIEGE, 'r': 5, 'n': 48, 'avg': PIEGE}, 'loa': dict(W, a=28900, n=37), 'lld': PIEGE, PIEGE: PIEGE})
    st['car']['C'] = [dict(c, id='cA' + PIEGE, sg={'k': PIEGE, 'id': 'lA'}), faux, dict(c, id='c3', v=PIEGE), dict(c, id='c4', k=PIEGE), dict(c, id=PIEGE, k={'loa': dict(W, a=PIEGE, n=PIEGE), 'cash': True}, res=PIEGE), PIEGE, {}, None]
    st['car']['L'] = [dict(l, id='lA' + PIEGE, rule=PIEGE, k0=PIEGE, v=PIEGE, res=PIEGE, occ=PIEGE, odo=[PIEGE, X('i', 'k'), {'i': 20600, 'k': PIEGE}, {'i': 20700, 'k': 21000}], **W), dict(l, id='l2', out=dict(X('p', 'g'), i=20700, how='buy')), dict(l, id='l3', out=PIEGE, odo=PIEGE), dict(l, id='l4', kind=PIEGE), dict(l, id='l5', i=PIEGE), dict(l, id='l6', i=9e14), PIEGE, {}, None]
    if m == 1: charge('voiture, sauvegarde fabriquée', st); tour(' (sauvegarde fabriquée)', st); act('tab', 'home'); vu('accueil (sauvegarde fabriquée)', 'Reste à vivre'); st['car'] = PIEGE; charge('voiture, illisible', st); act('tab', 'savings'); vu('épargne (illisible)', 'louer ou acheter')
    # sa carte, seule sous les projets, écrit le nom de la voiture : du texte, rien d'autre
    if m == 1:
        st = etat('lie'); st['settings'].update(car=True, loc=False, biens=False); st['car']['C'] = []; st['car']['L'] = [dict(st['car']['L'][0], name='Citadine' + PIEGE)]; charge('voiture, carte seule', st); act('tab', 'savings'); vu('épargne, carte de la voiture')
        if 'Citadine<' not in pg.evaluate("() => (document.querySelector('.ax-1') || {}).textContent || ''"): err.append('voiture : le nom piégé n\'est pas écrit tel quel dans sa carte')
        pg.close(); return n
    st.update(app='solde', v=2); OU[0] = 'voiture, import'; pg.goto(url); pg.evaluate("() => { localStorage.clear(); localStorage.setItem('solde.news', '999'); }"); pg.goto(url); pg.wait_for_timeout(200)
    pg.locator('input[type=file]').first.set_input_files({'name': 'sauvegarde.json', 'mimeType': 'application/json', 'buffer': json.dumps(st).encode()}); pg.wait_for_timeout(300); act('confirmImport'); pg.wait_for_timeout(300); vu('import › accueil', 'Reste à vivre')
    lus = pg.evaluate("() => JSON.parse(localStorage.getItem('solde.v2'))"); tour(' (import)', lus); pg.close(); return n


def annee(b, err, m):
    """« Votre année » (ui/patrimoine/annee.js, annee-vie.js), à date figée : l'année entière aux noms, émojis et identifiants piégés, chaque carte, montants visibles ou masqués ; le récap
    d'un projet ouvert depuis sa ligne et le retour ; l'image à partager (m = 0) ; la même par un fichier importé, puis une sauvegarde aux valeurs fausses (m = 1)."""
    import golden as G
    pg = b.new_page(viewport={'width': 412, 'height': 900}); pg.set_default_timeout(3000); pg.clock.set_fixed_time(G.NOW); pg.add_init_script(G.MOCK); n = 0
    pg.on('pageerror', lambda e: err.append('page (année), ' + OU[0] + ' : ' + str(e)))
    url = 'file://' + os.path.join(ROOT, 'dist', 'solde.html')
    def act(a, v=''):
        pg.evaluate("([a, v]) => { const b = document.createElement('button'); b.dataset.a = a; if (v) b.dataset.v = v; (document.getElementById('app') || document.body).appendChild(b); b.click(); b.remove(); }", [a, v]); pg.wait_for_timeout(50)
    def vu(nom):
        nonlocal n; n += 1; OU[0] = nom
        if pg.evaluate("() => (window.__x === 1 && !(window.__x = 0)) || document.querySelectorAll('img[src=\"x\"], svg[onload], [onerror]').length > 0"): err.append('injection par « Votre année » : ' + nom)
    def depart(nom, st):
        OU[0] = nom; pg.goto(url); pg.evaluate('s => { localStorage.clear(); localStorage.setItem("solde.news", "999"); localStorage.setItem("solde.v2", s); }', json.dumps(st)); pg.goto(url); pg.wait_for_timeout(300); act('tab', 'invest')
    def etat(f=None, **o):
        st = {}; G.ANNEE(f, **o)(st); st['settings']['marks'] = True; st['marks'] = [{'id': 'k1' + PIEGE, 'i': 20716, 'l': 'Travail' + PIEGE}]; st = pieger(st)[0]
        for e in st['extras']: e.update(trip=e['trip'] + PIEGE) if e.get('trip') else None
        for tr in st['trips']: tr.update(id=tr['id'] + PIEGE, ico=PIEGE)
        for p in st['pots']: p['ico'] = PIEGE
        for a in st['savings']: a['id'] += PIEGE
        for h in st['invest']['holdings']: h['env'] = PIEGE
        return st
    def cartes(nom):
        act('yrOpen', '2026'); k = pg.locator('.wr-segs i').count(); L = []
        for j in range(k):
            if j: act('wrapGo', '1')
            vu(f'{nom} › carte {j + 1}'); L += [pg.locator('.wr-k').first.inner_text().lower()] if 'onerror=' in pg.evaluate("() => document.getElementById('wrap').textContent") else []
        return k, L
    if not m:
        depart('année', etat()); k, L = cartes('année')
        if k != 13 or len(L) < 7: err.append(f'année : {k} cartes, textes piégés affichés tels quels sur {len(L)} seulement ({", ".join(L)})')
        pg.evaluate("() => { window.__im = null; window.AndroidBridge.shareImage = (n, d) => { window.__im = d; }; }"); act('wrapImgAmt'); act('yrShare'); pg.wait_for_timeout(600); vu('année › image')
        if not pg.evaluate('() => !!window.__im'): err.append('année : pas d\'image à partager')
        act('wrapClose'); act('yrOpen', '2026'); [act('wrapGo', '1') for _ in range(5)]; pg.locator('[data-a=yrTrip]').first.click(); pg.wait_for_timeout(100); vu('année › récap d\'un projet')
        if 'Le récap' not in pg.evaluate("() => document.getElementById('app').textContent"): err.append('année : le récap du projet ne s\'ouvre pas')
        act('navBack'); vu('année › retour'); act('wrapClose'); act('view', 'patri'); vu('année › Patrimoine'); act('tab', 'savings'); vu('année › Épargne')
        depart('année masquée', etat(G.CACHE)); cartes('année masquée'); depart('année, un projet', etat(trips=[1])); cartes('année, un projet')
        st = etat(G.SANS_EPARGNE); st['yrSeen'] = 0; [tr.update(seen=1) for tr in st['trips']]; pg.clock.set_fixed_time(G.datetime(2026, 12, 26, 14, 30, tzinfo=G.ZoneInfo('Europe/Paris'))); depart('année, invitation', st); vu('année, invitation'); pg.clock.set_fixed_time(G.NOW)
        pg.close(); return n
    # par la vraie porte d'entrée (un fichier importé), avec des identifiants, des jours et des types piégés partout : les anciennes pages non plus n'en écrivent rien
    pg.goto('about:blank'); st = etat(); ids = set()
    def cherche(x):
        if isinstance(x, dict): [ids.add(v) for k, v in x.items() if k == 'id' and isinstance(v, str)]; [cherche(v) for v in x.values()]
        elif isinstance(x, list): [cherche(v) for v in x]
    cherche(st); Q = lambda s: (lambda a, b: a + PIEGE + b if a in ids and PIEGE not in a else s)(*((s.split('@')[0], s[len(s.split('@')[0]):]))) if ':' not in s else s.split(':', 1)[0] + ':' + Q(s.split(':', 1)[1])
    R = lambda x: {Q(k): R(v) for k, v in x.items()} if isinstance(x, dict) else [R(v) for v in x] if isinstance(x, list) else Q(x) if isinstance(x, str) else x
    st = R(st); st.update(app='solde', v=2, recv=[{'id': 'r1' + PIEGE, 'name': 'Prime', 'mode': 'sure', 'a': 5000, 'due': 'none', 'bank': 'b1' + PIEGE, 'got': None}], pend=[{'id': 'p1' + PIEGE, 'name': 'Courses', 'a': 900, 'i': PIEGE, 'bank': 'b1' + PIEGE, 'done': None}]); st['pay']['status'] = PIEGE; st['savings'][1]['type'] = 'ldds' + PIEGE; OU[0] = 'année, import'
    pg.goto(url); pg.evaluate("() => { localStorage.clear(); localStorage.setItem('solde.news', '999'); }"); pg.goto(url); pg.wait_for_timeout(200)
    pg.locator('input[type=file]').first.set_input_files({'name': 'sauvegarde.json', 'mimeType': 'application/json', 'buffer': json.dumps(st).encode()}); pg.wait_for_timeout(300); act('confirmImport'); pg.wait_for_timeout(300); vu('import › accueil')
    if 'À venir' not in pg.evaluate("() => document.getElementById('app').textContent"): err.append('année : la sauvegarde piégée ne s\'importe pas')
    for nom, a, v in [('Budget', 'tab', 'budget'), ('Prévisionnel', 'sub', 'trips'), ('Chaque mois', 'sub', 'monthly'), ('Paies', 'sub', 'pay'), ('Historique', 'sub', 'hist'), ('Épargne', 'tab', 'savings'), ('un livret', 'openSaving', '0'), ('Bourse', 'tab', 'invest'), ('Patrimoine', 'view', 'patri'), ('fiscalité', 'fiscOpen', ''), ('cash flow', 'view', 'flux'), ('mise à jour', 'openUpdate', '')]: act(a, v); vu('import › ' + nom)
    act('close'); k, L = cartes('import')
    if k < 12: err.append(f'année : {k} cartes après l\'import piégé')
    # des valeurs fausses, comme en aurait une sauvegarde modifiée à la main : rien ne s'exécute, le récap s'ouvre
    st = etat(); st['trips'][0].update(budget=PIEGE); st['trips'][1].update(use=PIEGE); st['pots'] = [{'id': PIEGE, 'name': PIEGE, 'sav': PIEGE, 'done': {'i': PIEGE, 'a': PIEGE}}, {'id': 'e', 'name': PIEGE, 'ico': 5, 'a': PIEGE, 'done': {'i': 20700, 'a': 100}}]; st['projects'] = [{'id': PIEGE, 'name': PIEGE, 'goal': PIEGE, 'accts': PIEGE, 'hit': PIEGE}, {'id': 'g', 'name': PIEGE, 'goal': 5, 'accts': [], 'hit': 20700}]; st['history'] = [{'i': 20400, 'v': PIEGE}] + st['history']
    depart('année, valeurs fausses', st)
    if not cartes('année, valeurs fausses')[0]: err.append('année : des valeurs fausses empêchent le récap')
    pg.close(); return n


def drive(b, err):
    """Un fichier de sauvegardes venu d'ailleurs : nom, jours et contenu piégés ; puis la page Changer de situation avec des libellés piégés."""
    pg = b.new_page(viewport={'width': 412, 'height': 900}); n = 0; st = pieger(ETAT)[0]
    st['extras'].append({'id': 'zz' + PIEGE, 'i': 20791, 'amount': -500, 'label': 'Achat noté' + PIEGE}); st['log'][4]['pass'].insert(0, {'l': 'Achat noté' + PIEGE, 'a': -500, 'k': 'exceptionnel', 'o': 'zz' + PIEGE, 'p': 20791})  # une opération dont la date réelle se corrige
    st['sit'] = {'ch': {'pay': 210000, 'vie': PIEGE}, 'add': [{'id': PIEGE, 'l': 'Parking' + PIEGE, 'a': -5000}, {'id': 'n2', 'l': PIEGE, 'a': 900}], 'cost': 90000}
    pg.add_init_script(BRIDGE.replace("const base = {", "window.__w = 0; const base = { bkState: () => JSON.stringify({ on: true, name: " + json.dumps('copies' + PIEGE) + ", where: " + json.dumps(PIEGE) + ", code: false, last: 86400000, n: 3, from: " + json.dumps(PIEGE)
      + ", err: 'acces', errAt: 0 }), bkWrite: () => { window.__w++; }, bkHasCode: () => false, bkOpen: () => st(() => window.soldeBk({ op: 'open', err: '', days: ['2026-12-01', " + json.dumps(PIEGE) + "] }), 1), bkTake: d => localStorage.getItem('piege'),"))
    pg.on('pageerror', lambda e: err.append('page (drive), ' + OU[0] + ' : ' + str(e))); url = 'file://' + os.path.join(ROOT, 'dist', 'solde.html')
    def act(a, v=''):
        pg.evaluate("([a, v]) => { const b = document.createElement('button'); b.dataset.a = a; if (v) b.dataset.v = v; (document.getElementById('app') || document.body).appendChild(b); b.click(); b.remove(); }", [a, v]); pg.wait_for_timeout(80)
    def vu(nom, txt=''):
        nonlocal n; n += 1; OU[0] = nom
        if pg.evaluate("() => (window.__x === 1 && !(window.__x = 0)) || document.querySelectorAll('#app img[src=\"x\"], #app svg[onload], #app [onerror]').length > 0"): err.append('injection par une sauvegarde : ' + nom)
        if txt and txt not in pg.evaluate("() => document.getElementById('app').textContent"): err.append('drive, ' + nom + ' : « ' + txt + ' » absent')
    def fichier(nom):
        # comme au doigt : on touche le champ, la page se redessine pendant qu'Android montre ses fichiers, puis le fichier choisi arrive
        el = pg.query_selector('[data-ch=file]'); el.dispatch_event('click'); pg.evaluate("() => window.soldeBk({ op: 'forget' })"); el.set_input_files(os.path.join(ROOT, 'test', 'sauvegarde', 'exemple.solde'))
        try: pg.wait_for_selector('[data-a=dvPick]', timeout=5000)  # le fichier se lit : plus long quand la machine est chargée
        except Exception: pass
        vu(nom + ' › copies', 'Quelle copie'); act('dvPick', '2026-12-01'); vu(nom + ' › remplacer', 'Remplacer' if nom == 'réglages' else '')
    pg.goto(url); pg.evaluate("([s, p]) => { localStorage.clear(); localStorage.setItem('solde.news', '999'); localStorage.setItem('piege', p); localStorage.setItem('solde.v2', s); }", [json.dumps(st), json.dumps(st)]); pg.reload(); pg.wait_for_load_state('load'); pg.wait_for_timeout(400)
    vu('accueil, copie ancienne', 'Dernière copie'); act('dvSee'); vu('réglages, relié', 'copies'); act('dvNew'); vu('emplacement', 'Drive'); act('close'); fichier('réglages'); act('close')
    act('sitOpen'); vu('situation', 'Parking'); act('close'); act('histEdit', '4'); vu('saisie › dates réelles', 'Date réelle des opérations'); vu('saisie › opération piégée', 'Achat noté'); pg.fill('.he-d input >> nth=0', ''); act('histEditSave'); vu('saisie › date refusée', 'choisissez un jour'); act('close'); act('sitOpen')
    for v in ['pay', 'vie', 'n2', PIEGE, '$cost']: act('sitEdit', v); vu('situation › ligne'); act('close')
    act('tab', 'settings'); act('sub', 'help'); pg.locator('#hq').fill(PIEGE); vu('aide › recherche piégée'); act('sub', 'options'); pg.locator('#fq').fill(PIEGE); vu('fonctions › recherche piégée'); act('tab', 'budget'); act('sitOpen')
    act('sitAdd', 'out'); pg.locator('#si-l').fill(PIEGE); pg.locator('#si-a').fill('12'); act('sitSave'); vu('situation › charge piégée')
    if pg.evaluate('() => window.__w'): err.append('drive : une copie écrite alors que l\'accès est perdu')
    pg.evaluate("() => localStorage.removeItem('solde.v2')"); pg.reload(); pg.wait_for_timeout(300); fichier('premier lancement'); pg.close(); return n


def partie(km):
    """Une des dix parties (indépendantes, chacune son navigateur ; les deux premières en quatre parts). Rend (partie, écrans, échecs)."""
    k, m = km; err = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        sys.path.insert(0, os.path.join(ROOT, 'test'))
        import golden as G
        G.permis(b)
        if k == 1:  # la CSP ne casse rien
            pg = b.new_page(viewport={'width': 412, 'height': 900})
            pg.add_init_script(BRIDGE)
            pg.on('pageerror', lambda e: err.append('page (CSP), ' + OU[0] + ' : ' + str(e)))
            def csp(nom):
                v = pg.evaluate('() => window.__csp.splice(0)')
                if v: err.append('CSP, ' + nom + ' : ' + '; '.join(sorted(set(v))))
                if not pg.evaluate("() => (document.getElementById('app') || {}).innerHTML.length > 200"): err.append('CSP, ' + nom + ' : écran vide')
            n = visite(pg, 'file://' + os.path.join(ROOT, 'web', 'index.html'), ETAT, csp, m)
            if not pg.evaluate("() => !!document.querySelector('meta[http-equiv=\"Content-Security-Policy\"]')"): err.append('CSP absente de web/index.html')
        elif k in (2, 9):  # une sauvegarde piégée n'exécute rien ; 9 : avec la carte à débit différé
            pg = b.new_page(viewport={'width': 412, 'height': 900})
            pg.add_init_script(BRIDGE)
            pg.on('pageerror', lambda e: err.append('page (injection), ' + OU[0] + ' : ' + str(e)))
            pg.on('dialog', lambda d: (err.append('dialogue ouvert : ' + d.message), d.dismiss()))
            etat = pieger(avec_carte(ETAT) if k == 9 else ETAT)[0]
            # 4.3.11 : émoji d'un projet, devise d'un dividende reçu, intérêts du livret à période fausse
            etat['trips'][0]['ico'] = PIEGE; etat['savings'][3]['ip'] = 'm'; etat['savings'][0]['ops'] = etat['savings'][0].get('ops', []) + [{'id': 'oi', 'i': 20780, 'amount': 100, 'label': 'Intérêts' + PIEGE, 'int': [20636, 20788]}]
            H2 = etat['invest']['holdings'][2]; etat['invest']['divs'] = [{'id': 'dv' + PIEGE, 'sym': H2['sym'], 'acc': H2.get('acc', ''), 'i': 20790, 'ex': 20780, 'a': 120, 'q': 5, 'u': .26, 'cur': PIEGE}]
            def inj(nom):
                r = pg.evaluate("""() => ({ x: window.__x === 1 && !(window.__x = 0), img: document.querySelectorAll('#app img[src="x"], #app svg[onload], #app [onerror]').length,
                  txt: (document.getElementById('app') || {}).textContent.includes('onerror=') })""")
                if r['x'] or r['img']: err.append('injection exécutée ou insérée : ' + nom + ' ' + json.dumps(r))
            n = visite(pg, 'file://' + os.path.join(ROOT, 'dist', 'solde.html'), etat, inj, m)
        elif k == 3: n = mode_test(b, err)  # les vraies données restent à l'écart
        elif k == 14: n = coupe(b, err, m)  # tout coupé : rien ne part
        elif k == 4: n = reprise(b, err)
        elif k == 5: n = poches(b, err)
        elif k == 10: n = divers(b, err)
        elif k == 11: n = annee(b, err, m)
        elif k == 6: n = biens(b, err)
        elif k == 12: n = locations(b, err, m)
        elif k == 13: n = voitures(b, err, m)
        elif k == 8: n = projets(b, err, m)
        else: n = drive(b, err)
        b.close()
    return k, n, list(dict.fromkeys(err))


def main():
    # les parties attendent bien plus qu'elles ne calculent (≈ 1 min de processeur en tout) : douze à la fois, les plus longues d'abord
    with ProcessPoolExecutor(12) as ex: R = list(ex.map(partie, [(k, m) for m in range(4) for k in (1, 2, 9, 14)] + [(10, 0), (12, 0), (12, 1), (12, 2), (13, 0), (13, 1), (13, 2), (6, 0), (3, 0), (8, 0), (8, 1), (11, 0), (11, 1), (4, 0), (5, 0), (7, 0)]))
    err = [e for _, _, L in R for e in L]; n = lambda k: sum(x for j, x, _ in R if j == k)
    for e in err: print('ÉCHEC', e)
    print(f'{n(1)} écrans sous CSP, {n(2)} écrans avec {pieger(ETAT)[1]} textes piégés, {n(3)} écrans en mode test, {n(14)} écrans avec tout coupé, {n(4)} écrans de reprise et de capture avec un document piégé, {n(10)} de dates, de gestes et de calculs piégés, {n(11)} de « Votre année » piégée, {n(5)} écrans de poches piégées, {n(6)} de biens et dettes piégés, {n(12)} de locations piégées, {n(13)} de voitures piégées, {n(7)} de sauvegardes et de situation piégées, {n(8)} de projets piégés, {n(9)} avec la carte à débit différé piégée')
    print('SÉCURITÉ : tout va bien' if not err else f'SÉCURITÉ : {len(err)} échec(s)')
    sys.exit(1 if err else 0)


if __name__ == '__main__':
    main()
