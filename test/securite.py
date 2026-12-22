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
Lancer après python3 build.py.
"""
import json, os, sys
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OU = ['']
ETAT = json.load(open(os.path.join(ROOT, 'test', 'golden', 'etat.json'), encoding='utf-8'))
ETAT['settings'].update(age=True, xray=True, sync=True)  # fonctions en test (BETA), coupées d'office : leurs écrans sont visités aussi
# synchro bancaire (version de test) : textes venus de la banque (nom, libellés) piégés comme les autres ; le nom de la banque reprend
# celui d'un compte, piégé avec lui (« bank » ailleurs est un identifiant, pas un texte)
_B = ETAT['banks'][0]['name']
ETAT['sync'] = {'app': 'Appli de test', 'redir': 'https://localhost/solde', 'ses': [{'id': 'ses-0001', 'bank': _B, 'country': 'FR', 'until': 20800, 'n': 2}]}
_l = next(a for a in ETAT['savings'] if not a.get('parts') and a.get('type') != 'av')
_l.setdefault('ops', []).append({'id': 'yA', 'i': 20780, 'amount': 5000, 'label': 'VIR LIVRET', 'src': 'eb', 'ext': 'r-a'})
_l['ops'].append({'id': 'yB', 'i': 20781, 'amount': -1000, 'label': 'RETRAIT', 'src': 'eb', 'ext': 'r-b', 'ed': 1})
_l['sync'] = {'p': 'eb', 'uid': 'acc-livret-1', 'ses': 'ses-0001', 'bank': _B, 'name': 'LIVRET', 'iban': '…1234', 'until': 20800, 'at': 0,
              'err': {'at': 0, 'm': _B}, 'rep': {'add': 1, 'match': 0, 'same': 0, 'old': 0, 'pend': 0, 'bal': 0, 'gap': 0}, 'del': [], 'm': {}}
PIEGE = '<img src=x onerror="window.__x=1"><svg onload="window.__x=1"></svg>"\'><b>'
TEXTES = {'name', 'label', 'l', 'note', 'lab'}
VUES = ['abos', 'age', 'bilan', 'blocs', 'cmp', 'collect', 'cycles', 'dort', 'flux', 'patri', 'rapport', 'recap', 'trip']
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


def visite(pg, url, etat, verifie):
    """Ouvre chaque onglet, chaque sous-page des réglages, chaque vue et les feuilles qu'ouvrent leurs lignes."""
    pg.goto('about:blank'); pg.goto(url); pg.evaluate('s => { localStorage.clear(); localStorage.setItem("solde.v2", s); }', json.dumps(etat))
    pg.goto(url); pg.wait_for_load_state('load'); pg.wait_for_timeout(300)
    def act(a, v=''):
        pg.evaluate("""([a, v]) => { const b = document.createElement('button'); b.dataset.a = a; if (v) b.dataset.v = v;
          (document.getElementById('app') || document.body).appendChild(b); b.click(); b.remove(); }""", [a, v])
        pg.wait_for_timeout(120)
    n, ou = 0, OU
    def lieu(nom, aller):
        """Un écran : le vérifier, puis ouvrir une à une les feuilles de ses lignes (vrai clic, avec tous leurs data-*)."""
        nonlocal n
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
    act('tab', 'settings')
    for s in pg.evaluate("() => [...new Set([...document.querySelectorAll('#app [data-a=sub]')].map(e => e.dataset.v))]"):
        lieu('réglages › ' + s, lambda s=s: (act('tab', 'settings'), act('sub', s)))
    return n


BRIDGE_LOG = BRIDGE.replace("window.AndroidBridge = new Proxy(base, { get: (t, k) => k in t ? t[k] : () => '' });",
  "window.__calls = []; window.AndroidBridge = new Proxy(base, { get: (t, k) => (...a) => { window.__calls.push(k); return k in t ? t[k](...a) : ''; } });")
INTERDITS = {'setPlan', 'setWidgets', 'setAlerts', 'setReply', 'setQuick', 'setLock', 'mirrorPut', 'mirrorSet', 'mirrorTake', 'mirrorPair', 'mirrorForget', 'replyPull', 'saveFile', 'shareFile', 'sharePdf', 'shareImage', 'ebSet', 'ebClear', 'ebCall'}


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


def main():
    err = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        # 1. la CSP ne casse rien
        pg = b.new_page(viewport={'width': 412, 'height': 900})
        pg.add_init_script(BRIDGE)
        pg.on('pageerror', lambda e: err.append('page (CSP), ' + OU[0] + ' : ' + str(e)))
        def csp(nom):
            v = pg.evaluate('() => window.__csp.splice(0)')
            if v: err.append('CSP, ' + nom + ' : ' + '; '.join(sorted(set(v))))
            if not pg.evaluate("() => (document.getElementById('app') || {}).innerHTML.length > 200"): err.append('CSP, ' + nom + ' : écran vide')
        n1 = visite(pg, 'file://' + os.path.join(ROOT, 'web', 'index.html'), ETAT, csp)
        if not pg.evaluate("() => !!document.querySelector('meta[http-equiv=\"Content-Security-Policy\"]')"): err.append('CSP absente de web/index.html')
        pg.close()
        # 2. une sauvegarde piégée n'exécute rien
        pg = b.new_page(viewport={'width': 412, 'height': 900})
        pg.add_init_script(BRIDGE)
        pg.on('pageerror', lambda e: err.append('page (injection), ' + OU[0] + ' : ' + str(e)))
        pg.on('dialog', lambda d: (err.append('dialogue ouvert : ' + d.message), d.dismiss()))
        etat, nt = pieger(ETAT)
        def inj(nom):
            r = pg.evaluate("""() => ({ x: window.__x === 1 && !(window.__x = 0), img: document.querySelectorAll('#app img[src="x"], #app svg[onload], #app [onerror]').length,
              txt: (document.getElementById('app') || {}).textContent.includes('onerror=') })""")
            if r['x'] or r['img']: err.append('injection exécutée ou insérée : ' + nom + ' ' + json.dumps(r))
        n2 = visite(pg, 'file://' + os.path.join(ROOT, 'dist', 'solde.html'), etat, inj)
        pg.close()
        # 3. le mode test garde les vraies données à l'écart
        n3 = mode_test(b, err)
        b.close()
    err = list(dict.fromkeys(err))
    for e in err: print('ÉCHEC', e)
    print(f'{n1} écrans sous CSP, {n2} écrans avec {nt} textes piégés, {n3} écrans en mode test')
    print('SÉCURITÉ : tout va bien' if not err else f'SÉCURITÉ : {len(err)} échec(s)')
    sys.exit(1 if err else 0)


if __name__ == '__main__':
    main()
