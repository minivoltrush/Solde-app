"""Captures d'écran et animations du README (docs/), sur des données et des cours fictifs.
   python3 build.py && python3 test/screens.py        (--no-gif : les seules captures ; --gif=courbe,semaine : ces seules animations)"""
import json, os, shutil, subprocess, sys, tempfile
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'docs')
os.makedirs(OUT, exist_ok=True)
GIF = next((a[6:].split(',') for a in sys.argv if a.startswith('--gif=')), None)  # les captures ne sont pas refaites
# cours fictifs : le faux AndroidBridge répond aux requêtes Yahoo par une série calculée
MOCK = r"""(() => {
  try { localStorage.getItem('solde.news') || localStorage.setItem('solde.news', '999'); } catch (e) {}
  const N = { 'DEMO-MONDE.PA': ['ETF Monde', 560], 'DEMO-US.PA': ['ETF États-Unis', 45], 'DEMO-EM.PA': ['ETF Pays émergents', 24] };
  const px = (s, d) => { const [, b] = N[s] || ['', 50]; return +(b * (1 + d * 0.0003) * (1 + 0.03 * Math.sin(d / 37 + b) + 0.01 * Math.sin(d / 5))).toFixed(2); };
  const chart = u => { const s = decodeURIComponent((u.match(/chart\/([^?]+)/) || [])[1] || ''), r = (u.match(/range=([^&]+)/) || [])[1] || '1mo', wk = /interval=1wk/.test(u);
    const days = { '1mo': 31, '3mo': 92, '6mo': 183, '1y': 366, '2y': 731, '5y': 1827, 'max': 1827, 'ytd': new Date().getMonth() * 31 + new Date().getDate() }[r] || 31, today = Math.floor(Date.now() / 864e5), t = [], c = [];
    const p1 = (u.match(/period1=(-?\d+)/) || [])[1], p2 = (u.match(/period2=(-?\d+)/) || [])[1], a = p1 ? Math.floor(p1 / 86400) : today - days, b = p2 ? Math.min(today, Math.ceil(p2 / 86400) - 1) : today;
    for (let i = a; i <= b; i += wk ? 7 : 1) { t.push(i * 86400 + 57600); c.push(px(s, i - today)); }
    return { chart: { result: [{ meta: { regularMarketPrice: c[c.length - 1], chartPreviousClose: c[c.length - 2], fiftyTwoWeekHigh: Math.max(...c), fiftyTwoWeekLow: Math.min(...c), currency: 'EUR', longName: (N[s] || [s])[0], instrumentType: 'ETF', fullExchangeName: 'Paris' }, timestamp: t, indicators: { quote: [{ close: c }] } }] } }; };
  window.AndroidBridge = { setPlan: () => {}, setWidgets: () => {}, setAlerts: () => {}, notifAllowed: () => true, askNotif: () => {}, saveFile: () => '', lockAvailable: () => false,
    get: (u, id) => setTimeout(() => window.__httpDone(id, /\/chart\//.test(u) ? 200 : 404, JSON.stringify(/\/chart\//.test(u) ? chart(u) : {})), 20) };
})();"""
# doigt visible dans les animations : un rond suit le pointeur pendant l'appui
FINGER = r"""addEventListener('DOMContentLoaded', () => { const f = document.createElement('i'); f.style.cssText = 'position:fixed;z-index:99999;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:rgba(16,17,20,.28);border:2px solid rgba(255,255,255,.9);pointer-events:none;display:none;transition:transform .12s';
  document.body.appendChild(f); const mv = e => { f.style.left = e.clientX + 'px'; f.style.top = e.clientY + 'px'; };
  addEventListener('pointerdown', e => { mv(e); f.style.display = 'block'; f.style.transform = 'scale(.85)'; }, true); addEventListener('pointermove', mv, true);
  addEventListener('pointerup', () => { f.style.transform = 'scale(1)'; setTimeout(() => { f.style.display = 'none'; }, 180); }, true); });"""
LABELS = ['Électricité', 'Mutuelle', 'Assurance habitation', 'Virement colocataire', 'Virement colocataire', 'Allocation logement', 'Loyer',
          'Stockage en ligne', 'Musique', 'Téléphone', 'Assurance auto', 'Internet']

def act(pg, a, v=''):
    pg.evaluate("([a,v])=>{const x=document.createElement('button');x.dataset.a=a;x.dataset.v=v;document.body.appendChild(x);x.click();x.remove()}", [a, v])
    pg.wait_for_timeout(350)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome') if os.path.exists('/usr/bin/google-chrome') else p.chromium.launch()
    pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    pg.goto('file://' + os.path.join(ROOT, 'dist', 'solde.html')); pg.wait_for_timeout(400)
    pg.set_input_files('input[type=file]', os.path.join(ROOT, 'test', 'fixture.json')); pg.click('.sheet >> text=Commencer'); pg.wait_for_timeout(400)
    S = json.loads(pg.evaluate("localStorage.getItem('solde.v2')"))
    d = lambda s: pg.evaluate("Math.round(Date.parse('%sT00:00:00Z')/864e5)" % s)
    ts = lambda s, h: pg.evaluate("new Date('%sT%02d:00:00').getTime()" % (s, h))
    T = pg.evaluate("Math.floor((Date.now()-new Date().getTimezoneOffset()*6e4)/864e5)")
    iso = lambda i: pg.evaluate("i=>new Date(i*864e5).toISOString().slice(0,10)", i)
    for m, l in zip(sorted(S['monthly'], key=lambda m: m['day']), LABELS): m['label'] = l
    for k, bk in enumerate(S['banks']): bk['name'] = ['Compte courant', 'Compte en ligne'][k % 2]
    # saisies des 12 derniers jours : environ 14 € par jour, quelques écarts
    bal, log, hist = 98000, [], []
    for k in range(12, 0, -1):
        day = iso(T - k); bal -= [1300, 1500, 900, 2600, 1200, 1400, 700, 3100, 1300, 1100, 1600, 1250][k % 12]
        log.append({'i': T - k, 'at': ts(day, 21), 'est': bal, 'after': bal, 'dly': 1400, 'banks': [{'name': 'Compte courant', 'before': bal, 'after': bal}], 'done': [], 'late': [], 'early': [], 'pass': []})
        hist.append({'i': T - k, 'v': bal})
    S['log'], S['history'], S['anchor'] = log, [{'i': T - 120 + 30 * j, 'v': v} for j, v in enumerate([140000, 60000, 180000, 90000])] + hist, T - 1
    S['banks'][0]['balance'] = bal; S['banks'] = S['banks'][:1]
    S['daily'].update({'on': True, 'amount': 1400, 'auto': False, 'ai': False})
    S['savings'] = [{'id': 'l1', 'type': 'lep', 'name': 'LEP', 'bank': 'Banque en ligne', 'start': {'i': T - 200, 'v': 120000}, 'ops': [{'id': 'a', 'i': T - 60, 'amount': 24000, 'label': 'Versement'}]},
                    {'id': 'l2', 'type': 'livretA', 'name': 'Livret A', 'bank': 'Banque en ligne', 'start': {'i': T - 150, 'v': 210000}, 'ops': []}]
    hold = lambda sym, name, buys: {'sym': sym, 'name': name, 'env': 'PEA', 'bank': 'Courtier en ligne', 'above': 0, 'below': 0, 'qty': sum(q for _, q, _ in buys), 'pru': 0,
                                     'orders': [{'id': 'o%d%s' % (k, sym[5:7]), 'i': T - j, 'side': 'buy', 'qty': q, 'price': pr, 'fees': 1.5} for k, (j, q, pr) in enumerate(buys)]}
    S['invest']['holdings'] = [hold('DEMO-MONDE.PA', 'ETF Monde', [(620, 2, 470.0), (400, 1, 505.0), (150, 1, 540.0)]),
                               hold('DEMO-US.PA', 'ETF États-Unis', [(500, 20, 37.0), (90, 10, 41.5)]),
                               hold('DEMO-EM.PA', 'ETF Pays émergents', [(300, 25, 22.0)])]
    for h in S['invest']['holdings']: h['pru'] = round(sum(o['qty'] * o['price'] + o['fees'] for o in h['orders']) / h['qty'], 4)
    S['recv'] = [{'id': 'r1', 'name': 'Remboursement mutuelle', 'mode': 'about', 'a': 4500, 'due': 'none', 'dueI': None, 'bank': '', 'got': None}]
    S['pend'] = [{'id': 'd1', 'name': 'Restaurant', 'a': 3800, 'i': T - 2, 'bank': '', 'done': None}]
    S.setdefault('settings', {})['tour'] = 1
    S['settings']['caps'] = False
    S['yrSeen'] = S['invest']['wrapSeen'] = 99999  # ni « Votre année », ni le récap de la semaine par-dessus les captures
    pg.add_init_script(MOCK)
    pg.evaluate("s=>{localStorage.setItem('solde.v2',s);location.reload()}", json.dumps(S)); pg.wait_for_timeout(1500)
    pg.add_style_tag(content='.flash{display:none!important}')
    pg.evaluate("document.querySelectorAll('[data-a=obHide],[data-a=tourEnd]').forEach(b=>b.click())"); pg.wait_for_timeout(200)
    if GIF is None:
        pg.screenshot(path=os.path.join(OUT, 'accueil.png'))
        act(pg, 'tab', 'budget'); pg.screenshot(path=os.path.join(OUT, 'budget.png'))
        act(pg, 'sub', 'hist'); pg.screenshot(path=os.path.join(OUT, 'historique.png'))
        act(pg, 'tab', 'budget'); act(pg, 'sub', 'trips'); pg.screenshot(path=os.path.join(OUT, 'previsionnel.png'))
        act(pg, 'tab', 'savings'); pg.wait_for_timeout(500); pg.screenshot(path=os.path.join(OUT, 'epargne.png'))
        act(pg, 'tab', 'invest'); pg.wait_for_timeout(2500); pg.screenshot(path=os.path.join(OUT, 'bourse.png'))
        act(pg, 'view', 'patri'); act(pg, 'patriR', '6mo'); pg.wait_for_timeout(1500); pg.screenshot(path=os.path.join(OUT, 'patrimoine.png'))
    STATE = json.dumps(S)

    def glide(pg, sel, y=.5, a=.05, b2=.95, steps=40, back=True):
        bb = pg.locator(sel).first.bounding_box(); yy = bb['y'] + bb['height'] * y
        pg.mouse.move(bb['x'] + bb['width'] * a, yy); pg.mouse.down()
        for k in range(steps + 1): pg.mouse.move(bb['x'] + bb['width'] * (a + (b2 - a) * k / steps), yy); pg.wait_for_timeout(45)
        if back:
            for k in range(steps // 2 + 1): pg.mouse.move(bb['x'] + bb['width'] * (b2 - (b2 - a) * .5 * k / (steps // 2)), yy); pg.wait_for_timeout(45)
        pg.wait_for_timeout(500); pg.mouse.up()

    def tap(pg, sel, wait=900):
        bb = pg.locator(sel).first.bounding_box(); pg.mouse.click(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); pg.wait_for_timeout(wait)

    def rec(name, fn):
        """Images de l'écran pendant le geste (screencast Chrome), puis GIF avec ffmpeg, en gardant le rythme réel."""
        import base64
        tmp = tempfile.mkdtemp()
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=1)
        ctx.add_init_script(MOCK); ctx.add_init_script(FINGER)
        ctx.add_init_script("if (!sessionStorage.demo) { localStorage.setItem('solde.v2', %s); sessionStorage.demo = 1; }" % json.dumps(STATE))
        pg = ctx.new_page(); pg.goto('file://' + os.path.join(ROOT, 'dist', 'solde.html')); pg.wait_for_timeout(1500)
        pg.add_style_tag(content='.flash{display:none!important}')
        cdp = ctx.new_cdp_session(pg); frames = []
        def on_frame(ev):
            k = len(frames); fn_ = os.path.join(tmp, '%05d.png' % k); open(fn_, 'wb').write(base64.b64decode(ev['data']))
            frames.append((fn_, ev['metadata']['timestamp'])); cdp.send('Page.screencastFrameAck', {'sessionId': ev['sessionId']})
        cdp.on('Page.screencastFrame', on_frame)
        cdp.send('Page.startScreencast', {'format': 'png', 'maxWidth': 390, 'maxHeight': 844, 'everyNthFrame': 1})
        pg.wait_for_timeout(400); fn(pg); pg.wait_for_timeout(900)
        cdp.send('Page.stopScreencast'); ctx.close()
        lst = os.path.join(tmp, 'list.txt')
        with open(lst, 'w') as L:
            for k, (f, t) in enumerate(frames):
                dur = (frames[k + 1][1] - t) if k + 1 < len(frames) else 1.2
                L.write("file '%s'\nduration %.3f\n" % (f, max(0.02, min(dur, 3))))
            L.write("file '%s'\n" % frames[-1][0])
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lst, '-vf',
                        'fps=12,scale=300:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=4',
                        os.path.join(OUT, name + '.gif')], check=True)
        shutil.rmtree(tmp, ignore_errors=True)

    if '--no-gif' not in sys.argv and shutil.which('ffmpeg'):
        def g_courbe(pg):
            pg.wait_for_timeout(600); glide(pg, '#chart', .6, .08, .97, 50)
        def g_maj(pg):
            act(pg, 'openUpdate'); pg.wait_for_timeout(600)
            pg.locator('.sheet input.big').first.click(); pg.keyboard.type('786,20', delay=110); pg.wait_for_timeout(500)
            tap(pg, '[data-a=saveUpdate]', 1200); act(pg, 'tab', 'budget'); act(pg, 'sub', 'hist'); pg.wait_for_timeout(500)
            pg.evaluate("document.querySelector('.hl:last-of-type') && document.querySelectorAll('[data-a=histSel]')[0].scrollIntoView({block:'center'})"); pg.wait_for_timeout(500)
            tap(pg, '[data-a=histSel]', 1800)
        def g_semaine(pg):
            tap(pg, '.wb', 900); glide(pg, '.scrub[data-sc=pk]', .5, .05, .95, 40)
        def g_patri(pg):
            act(pg, 'view', 'patri'); act(pg, 'patriR', '6mo'); pg.wait_for_timeout(1200)
            sc = '.scrub[data-sc=pt]'; bb = pg.locator(sc).bounding_box()
            pg.mouse.click(bb['x'] + bb['width'] * .8, bb['y'] + 25); pg.wait_for_timeout(1300)
            glide(pg, '.scrub[data-sc=pti]', .5, .2, .9, 30, False); pg.wait_for_timeout(400)
            tap(pg, '[data-a=ptIso][data-v=""]', 1200)
        def g_bourse(pg):
            act(pg, 'tab', 'invest'); pg.wait_for_timeout(1800)
            for l in ['1M', '1A', '5A']: tap(pg, '[data-a=pfRange] >> text="%s"' % l, 1100)
            pg.evaluate("document.querySelector('[data-a=openDetail]').scrollIntoView({block:'center'})"); pg.wait_for_timeout(500)
            tap(pg, '[data-a=openDetail]', 3200)
        for n, f in [('courbe', g_courbe), ('mise-a-jour', g_maj), ('semaine', g_semaine), ('patrimoine', g_patri), ('bourse', g_bourse)]:
            if GIF is None or n in GIF: rec(n, f)
    b.close()
print('docs/ : captures et animations')
