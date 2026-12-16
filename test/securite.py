#!/usr/bin/env python3
"""Sécurité de la page, dans Chrome headless (≈ la WebView d'Android). Doit finir par « SÉCURITÉ : tout va bien ».

1. CSP : web/index.html (celle de l'APK, avec sa Content-Security-Policy, build.py) ouverte en file:// ;
   chaque écran visité ne doit provoquer aucune violation (sinon la politique casse l'app).
2. Injection : dist/solde.html (sans CSP, pour ne rien masquer) chargée avec une sauvegarde piégée : chaque texte libre
   de l'état du golden (comptes, échéances, voyages, livrets, lignes, notes…) reçoit du HTML actif. Aucun écran ni
   aucune feuille ouverte ne doit l'exécuter ni l'insérer tel quel : c'est ce que ferait un fichier de sauvegarde reçu
   d'un inconnu, ou un envoi du PC.
Lancer après python3 build.py.
"""
import json, os, sys
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OU = ['']
ETAT = json.load(open(os.path.join(ROOT, 'test', 'golden', 'etat.json'), encoding='utf-8'))
PIEGE = '<img src=x onerror="window.__x=1"><svg onload="window.__x=1"></svg>"\'><b>'
TEXTES = {'name', 'label', 'l', 'note', 'lab'}
VUES = ['abos', 'bilan', 'cmp', 'collect', 'cycles', 'dort', 'flux', 'patri', 'rapport', 'recap', 'trip']
LIGNES = r'/^(edit|open)|Open$|Edit$|^hist|^day/'

BRIDGE = """(() => {
  const st = setTimeout, http = (id) => st(() => window.__httpDone && window.__httpDone(id, 404, '{}'), 1);
  const base = { notifAllowed: () => true, lockAvailable: () => false, canAddTile: () => false, replyPull: () => '[]', mirrorState: () => '{}',
    mirrorTake: () => '', aiKeyHint: () => '', saveFile: () => 'Téléchargements', get: (u, id) => http(id), post: (u, b, id) => http(id),
    aiAsk: (b, id) => http(id), signer: () => JSON.stringify({ sha: 'AA:BB', ok: false }) };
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
        pg.close(); b.close()
    err = list(dict.fromkeys(err))
    for e in err: print('ÉCHEC', e)
    print(f'{n1} écrans sous CSP, {n2} écrans avec {nt} textes piégés')
    print('SÉCURITÉ : tout va bien' if not err else f'SÉCURITÉ : {len(err)} échec(s)')
    sys.exit(1 if err else 0)


if __name__ == '__main__':
    main()
