#!/usr/bin/env python3
"""Sécurité de la page, dans Chrome headless (≈ la WebView d'Android). Doit finir par « SÉCURITÉ : tout va bien ».

1. CSP : web/index.html (celle de l'APK, avec sa Content-Security-Policy, build.py) ouverte en file:// ;
   chaque écran visité ne doit provoquer aucune violation (sinon la politique casse l'app).
2. Injection : dist/solde.html (sans CSP, pour ne rien masquer) chargée avec une sauvegarde piégée : chaque texte libre
   de l'état du golden (comptes, échéances, voyages, livrets, lignes, notes…) reçoit du HTML actif. Aucun écran ni
   aucune feuille ouverte ne doit l'exécuter ni l'insérer tel quel : c'est ce que ferait un fichier de sauvegarde reçu
   d'un inconnu, ou un envoi du PC.
3. Mode test (socle/mode-test.js), dans web/index.html : les vraies données ne sont ni lues ni écrites pendant le test, rien ne
   part vers Android (notifications, widgets, saisie depuis la notification, sauvegardes, Miroir, verrou), chaque écran
   s'ouvre sous la CSP, et « Tout effacer » ramène aux vraies données au lieu de les effacer.
4. Reprise par IA : un document piégé, relu puis enregistré, n'exécute rien.
5. Envies (ui/envies/), à date figée : nom, émoji, versement et dépenses à date fixe piégés, chaque feuille, chaque geste et chaque carte de l'accueil.
Les cinq parties tournent en même temps, chacune dans son navigateur. Lancer après python3 build.py.
"""
import json, os, sys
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
# les envies : une file, un versement réduit pour l'une d'elles, une dépense étalée, un achat fait
ETAT['envies'] = {'list': [{'id': 'v1', 'name': 'Machine à café', 'ico': '', 'a': 24900, 'at': 20760, 'was': 20845, 'say': 20845, 'due': 20845, 'way': {'w': 'vers', 'rule': 'mv', 'label': 'Épargne LEP', 'dest': 'l2', 'a': 5000, 'to': 4000, 'set': {}, 'end': 20850}},
                           {'id': 'v2', 'name': 'Vélo', 'ico': '🚲', 'a': 18000, 'at': 20770, 'was': 20876, 'say': 20876, 'due': 20876}], 'log': [{'i': 20760, 'a': 9000, 'k': 'dep'}], 'plan': [],
                  'fix': [{'key': 'mq', 'id': '', 'log': [], 'plan': [], 'rel': 0}], 'past': [{'id': 'v0', 'name': 'Casque', 'ico': '🎧', 'a': 8000, 'paid': 7900, 'i': 20750, 'at': 20700, 'got': 8000, 'log': []}], 'cyc': 20784}
PIEGE = '<img src=x onerror="window.__x=1"><svg onload="window.__x=1"></svg>"\'><b>'
TEXTES = {'name', 'label', 'l', 'note', 'lab'}
VUES = ['abos', 'age', 'bilan', 'blocs', 'cmp', 'collect', 'cycles', 'dort', 'envies', 'fisc', 'flux', 'patri', 'rapport', 'recap', 'trip']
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


def pieger(st):
    """Remplace chaque texte libre par lui-même suivi du piège, partout où ce même texte apparaît (références comprises)."""
    orig = set()
    def collecte(x):
        if isinstance(x, dict):
            for k, v in x.items():
                if k in TEXTES and isinstance(v, str) and v.strip(): orig.add(v)
                collecte(v)
        elif isinstance(x, list):
            for v in x: collecte(v)
    collecte(st)
    def remplace(x):
        if isinstance(x, dict): return {k: remplace(v) for k, v in x.items()}
        if isinstance(x, list): return [remplace(v) for v in x]
        return x + PIEGE if isinstance(x, str) and x in orig else x
    return remplace(st), len(orig)


def visite(pg, url, etat, verifie, moitie):
    """Ouvre chaque onglet, chaque sous-page des réglages, chaque vue et les feuilles qu'ouvrent leurs lignes ; moitie : 0 ou 1, un écran sur deux."""
    pg.goto('about:blank'); pg.goto(url); pg.evaluate('s => { localStorage.clear(); localStorage.setItem("solde.v2", s); }', json.dumps(etat))
    pg.goto(url); pg.wait_for_load_state('load'); pg.wait_for_timeout(300)
    def act(a, v=''):
        pg.evaluate("""([a, v]) => { const b = document.createElement('button'); b.dataset.a = a; if (v) b.dataset.v = v;
          (document.getElementById('app') || document.body).appendChild(b); b.click(); b.remove(); }""", [a, v])
        pg.wait_for_timeout(120)
    n, rang, ou = 0, 0, OU
    act('tab', 'settings')  # la liste des sous-pages se lit d'abord : une feuille ouverte en route peut la cacher
    subs = pg.evaluate("() => [...new Set([...document.querySelectorAll('#app [data-a=sub]')].map(e => e.dataset.v))]")
    assert len(subs) > 10, 'sous-pages des réglages introuvables'
    def lieu(nom, aller):
        """Un écran : le vérifier, puis ouvrir une à une les feuilles de ses lignes (vrai clic, avec tous leurs data-*)."""
        nonlocal n, rang
        rang += 1
        if rang % 2 != moitie: return
        aller(); ou[0] = nom; n += 1; verifie(nom)
        k = pg.evaluate("() => [...document.querySelectorAll('#app [data-a]')].filter(e => RX.test(e.dataset.a)).length".replace('RX', LIGNES))
        for i in range(min(k, 30)):
            aller()
            a = pg.evaluate("i => { const e = [...document.querySelectorAll('#app [data-a]')].filter(e => RX.test(e.dataset.a))[i]; if (!e) return ''; e.click(); return e.dataset.a + ' ' + (e.dataset.v || ''); }".replace('RX', LIGNES), i)
            pg.wait_for_timeout(120); ou[0] = nom + ' › ' + a; verifie(ou[0]); act('close')
    for t in ['home', 'savings', 'invest', 'settings']:
        lieu(t, lambda t=t: act('tab', t))
    for v in VUES:
        lieu('vue ' + v, lambda v=v: (act('tab', 'home'), act('view', v)))
    for a in ['', 'wiEdit', 'wiMv', 'wiBuy']:
        lieu('envie › ' + a, lambda a=a: (act('tab', 'home'), act('wiOpen', 'v1'), a and act(a, 'v1')))
    for s in subs:
        lieu('réglages › ' + s, lambda s=s: (act('tab', 'settings'), act('sub', s)))
    return n


BRIDGE_LOG = BRIDGE.replace("window.AndroidBridge = new Proxy(base, { get: (t, k) => k in t ? t[k] : () => '' });",
  "window.__calls = []; window.AndroidBridge = new Proxy(base, { get: (t, k) => (...a) => { window.__calls.push(k); return k in t ? t[k](...a) : ''; } });")
INTERDITS = {'setPlan', 'setWidgets', 'setAlerts', 'setReply', 'setQuick', 'setLock', 'mirrorPut', 'mirrorSet', 'mirrorTake', 'mirrorPair', 'mirrorForget', 'replyPull', 'saveFile', 'shareFile', 'sharePdf', 'shareImage', 'ebSet', 'ebClear', 'ebCall', 'setShareIn', 'sharePull'}


def mode_test(b, err):
    """Le mode test : données fictives à part, rien vers Android, retour intact aux vraies données. Rend le nombre d'écrans vus."""
    url = 'file://' + os.path.join(ROOT, 'web', 'index.html')
    pg = b.new_page(viewport={'width': 412, 'height': 900})
    pg.add_init_script(BRIDGE_LOG)
    pg.on('pageerror', lambda e: err.append('page (mode test), ' + OU[0] + ' : ' + str(e)))
    pg.goto(url); pg.evaluate('s => { localStorage.clear(); localStorage.setItem("solde.v2", s); }', json.dumps(ETAT))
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
    for t in ['home', 'savings', 'invest', 'settings']: act('tab', t); vu(t)
    for v in VUES: act('tab', 'home'); act('view', v); vu('vue ' + v)
    act('tab', 'settings')
    for sub in pg.evaluate("() => [...new Set([...document.querySelectorAll('#app [data-a=sub]')].map(e => e.dataset.v))]"):
        act('tab', 'settings'); act('sub', sub); vu('réglages › ' + sub)
    act('tab', 'savings'); act('yrOpen'); pg.wait_for_timeout(200); act('yrShare'); pg.wait_for_timeout(600); act('wrapClose')  # l'image de l'année ne sort pas
    act('tab', 'settings'); act('sub', 'pc'); vu('réglages › pc'); act('mirPair', '1'); act('mirForget')  # le Miroir reste celui des vraies données
    act('tab', 'settings'); act('sub', 'data')
    if 'Quitter le mode test' not in texte() or pg.locator('#app [data-a=export]').count(): err.append('mode test : Sauvegarde et export encore ouverts')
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
        pg.evaluate('s => { localStorage.clear(); localStorage.setItem("solde.v2", s); }', json.dumps(ETAT)); pg.reload(); pg.wait_for_load_state('load'); pg.wait_for_timeout(300)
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
    pg.evaluate('s => { localStorage.clear(); localStorage.setItem("solde.v2", s); }', json.dumps(etat)); pg.reload(); pg.wait_for_load_state('load'); pg.wait_for_timeout(300)
    def vu(nom):
        nonlocal n; n += 1
        if pg.evaluate("() => (window.__x === 1 && !(window.__x = 0)) || document.querySelectorAll('#app img[src=\"x\"], #app svg[onload], #app [onerror]').length > 0"): err.append('injection par une capture : ' + nom)
    pg.evaluate("() => { window.__cap = 'QUJD'; window.soldeShare(); }"); pg.wait_for_timeout(500); vu('capture lue')
    if not pg.locator('[data-ch=capTo]').count() or 'onerror=' not in pg.evaluate("() => document.getElementById('app').textContent"): err.append('capture : le texte lu n\'est pas affiché tel quel')
    if pg.locator('[data-a=saveUpdate]').count():
        pg.locator('[data-a=saveUpdate]').click(); pg.wait_for_timeout(300); vu('capture enregistrée')
        if pg.locator('[data-a=updOk]').count(): pg.locator('[data-a=updOk]').click(); pg.wait_for_timeout(300); vu('capture confirmée')
    pg.close(); return n


def envies(b, err):
    """Envies : chaque carte de l'accueil, chaque feuille et chaque geste, sur des états à date figée dont les textes et l'émoji sont piégés."""
    import golden as G
    pg = b.new_page(viewport={'width': 412, 'height': 900}); pg.clock.set_fixed_time(G.NOW); pg.add_init_script(BRIDGE); n = 0
    pg.on('pageerror', lambda e: err.append('page (envies), ' + OU[0] + ' : ' + str(e)))
    url = 'file://' + os.path.join(ROOT, 'dist', 'solde.html')
    def act(a, v=''):
        pg.evaluate("([a, v]) => { const b = document.createElement('button'); b.dataset.a = a; if (v) b.dataset.v = v; (document.getElementById('app') || document.body).appendChild(b); b.click(); b.remove(); }", [a, v]); pg.wait_for_timeout(60)
    def vu(nom, txt=''):
        nonlocal n; n += 1; OU[0] = nom
        if pg.evaluate("() => (window.__x === 1 && !(window.__x = 0)) || document.querySelectorAll('#app img[src=\"x\"], #app svg[onload], #app [onerror]').length > 0"): err.append('injection par une envie : ' + nom)
        if txt and txt not in pg.evaluate("() => document.getElementById('app').textContent"): err.append('envies, ' + nom + ' : « ' + txt + ' » absent')
    def depart(nom, f):
        st = json.loads(G.STATE); f(st); st = pieger(st)[0]
        for e in st['envies']['list']: e['ico'] = PIEGE
        OU[0] = nom; pg.goto(url); pg.evaluate('s => { localStorage.clear(); localStorage.setItem("solde.v2", s); }', json.dumps(st)); pg.reload(); pg.wait_for_load_state('load'); pg.wait_for_timeout(300)
    geste = lambda nom, L: [(act(*x[:2]), vu(nom + ' › ' + x[0], x[2] if len(x) > 2 else '')) for x in L]
    depart('prête', G.ENVIE(G.AISE, 9000, 9000)); vu('prête', 'La somme est là')
    geste('prête', [('wiView', '', 'la somme est là'), ('wiOpen', 'v1', 'Mouvements de la réserve'), ('wiBuy', 'v1', 'Prix payé'), ('wiBuyGo', '', 'réserve libérée'), ('fold', 'wi-p')])
    depart('dérape', G.ENVIE(G.AISE, 80000, 60000)); vu('dérape', 'Il manque, pour garder la réserve')
    geste('dérape', [('wiOpen', 'v1', 'Dépassement ce cycle'), ('wiCutOpen', '', 'Ce que l\'app ne touche pas'), ('wiCutGo', 'a', 'repris dans la réserve')])
    depart('reconnue', G.ENVIE(G.AISE, 18000, 6000, 21000)); vu('reconnue', 'C\'était…'); pg.locator('[data-a=wiWas]').first.click(); pg.wait_for_timeout(100); vu('reconnue › oui', 'achat reconnu')
    depart('attente', G.ENVIE(G.SERRE, 24900, 0)); vu('attente')
    geste('attente', [('wiOpen', 'v1'), ('wiEdit', 'v1', 'Modifier l\'envie'), ('wiWhy', '', 'Dépense par jour'), ('wiWay', 'jour', 'Par jour'), ('wiWay', 'vers', 'Montant viré'), ('wiSave', '', 'Envie modifiée'), ('wiMv', 'v1', 'Ajuster la réserve'), ('wiMvStep', '1000'), ('wiMvGo', '', 'réservés'), ('wiEdit', 'v1'), ('wiDrop', '', 'Abandonner cette envie'), ('close', '')])
    act('wiView'); pg.locator('[data-ch^=wiFix]').first.evaluate("e => { e.checked = true; e.dispatchEvent(new Event('change', { bubbles: true })); }"); pg.wait_for_timeout(100); vu('dépense étalée', 'Dépense étalée')
    for t, v in [('sub', 'trips'), ('sub', 'monthly'), ('sub', 'prog'), ('sub', 'notif'), ('sub', 'options'), ('sub', 'ai')]: act('tab', 'settings'); act(t, v); vu('réglages › ' + v)
    act('tab', 'savings'); vu('épargne'); act('tab', 'home'); act('ravOpen'); vu('d\'où vient ce chiffre', 'Réservé')
    pg.close(); return n


def partie(km):
    """Une des cinq parties (indépendantes, chacune son navigateur ; les deux premières en deux moitiés). Rend (partie, écrans, échecs)."""
    k, m = km; err = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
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
        elif k == 2:  # une sauvegarde piégée n'exécute rien
            pg = b.new_page(viewport={'width': 412, 'height': 900})
            pg.add_init_script(BRIDGE)
            pg.on('pageerror', lambda e: err.append('page (injection), ' + OU[0] + ' : ' + str(e)))
            pg.on('dialog', lambda d: (err.append('dialogue ouvert : ' + d.message), d.dismiss()))
            etat = pieger(ETAT)[0]
            # 4.3.11 : émoji d'un projet, devise d'un dividende reçu, intérêts du livret à période fausse
            etat['trips'][0]['ico'] = PIEGE; etat['savings'][3]['ip'] = 'm'; etat['savings'][0]['ops'] = etat['savings'][0].get('ops', []) + [{'id': 'oi', 'i': 20780, 'amount': 100, 'label': 'Intérêts' + PIEGE, 'int': [20636, 20788]}]
            H2 = etat['invest']['holdings'][2]; etat['invest']['divs'] = [{'id': 'dv' + PIEGE, 'sym': H2['sym'], 'acc': H2.get('acc', ''), 'i': 20790, 'ex': 20780, 'a': 120, 'q': 5, 'u': .26, 'cur': PIEGE}]
            def inj(nom):
                r = pg.evaluate("""() => ({ x: window.__x === 1 && !(window.__x = 0), img: document.querySelectorAll('#app img[src="x"], #app svg[onload], #app [onerror]').length,
                  txt: (document.getElementById('app') || {}).textContent.includes('onerror=') })""")
                if r['x'] or r['img']: err.append('injection exécutée ou insérée : ' + nom + ' ' + json.dumps(r))
            n = visite(pg, 'file://' + os.path.join(ROOT, 'dist', 'solde.html'), etat, inj, m)
        elif k == 3: n = mode_test(b, err)  # les vraies données restent à l'écart
        elif k == 4: n = reprise(b, err)
        else: n = envies(b, err)
        b.close()
    return k, n, list(dict.fromkeys(err))


def main():
    with ProcessPoolExecutor(6) as ex: R = list(ex.map(partie, [(1, 0), (1, 1), (2, 0), (2, 1), (3, 0), (4, 0), (5, 0)]))
    err = [e for _, _, L in R for e in L]; n = lambda k: sum(x for j, x, _ in R if j == k)
    for e in err: print('ÉCHEC', e)
    print(f'{n(1)} écrans sous CSP, {n(2)} écrans avec {pieger(ETAT)[1]} textes piégés, {n(3)} écrans en mode test, {n(4)} écrans de reprise et de capture avec un document piégé, {n(5)} écrans d\'envies piégées')
    print('SÉCURITÉ : tout va bien' if not err else f'SÉCURITÉ : {len(err)} échec(s)')
    sys.exit(1 if err else 0)


if __name__ == '__main__':
    main()
