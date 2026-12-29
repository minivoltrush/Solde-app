"""Golden : fige ce que l'app affiche et ce qu'elle envoie à Android, sur un état fixe, à une date et une heure fixes.
   python3 build.py && python3 test/golden.py           réécrit les références (test/golden/ref/)
   python3 build.py && python3 test/golden.py --check   compare aux références : « GOLDEN : identique » ou la liste des écarts (code 1)
   Boîte noire : rien n'est lu dans le code de l'app. Les actions sont déclenchées comme un toucher (bouton data-a), les sorties lues
   par le faux AndroidBridge (setPlan, setWidgets, setAlerts, shareFile, saveFile), window.soldeSnap() et localStorage.
   Déterminisme : heure figée (8 déc. 2026, 14 h 30, Paris), Math.random tiré d'une suite fixe, minuteries accélérées 20 fois
   (l'ordre des minuteries est gardé), cours Yahoo et réponses réseau fictifs et constants ; une capture attend que l'écran et l'état ne bougent plus.
   Durée : environ 9 min, en quatre parts parallèles (PARTS), une par cœur."""
import difflib, json, os, re, shutil, subprocess, sys, tempfile
from datetime import datetime
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REF = os.path.join(ROOT, 'test', 'golden', 'ref')
STATE = open(os.path.join(ROOT, 'test', 'golden', 'etat.json'), encoding='utf-8').read()
NOW = datetime(2026, 12, 8, 14, 30, tzinfo=ZoneInfo('Europe/Paris'))

MOCK = r"""(() => {
  let seed = 42; Math.random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const st = window.setTimeout; window.setTimeout = (f, d, ...a) => st(f, (d || 0) / 20, ...a);
  const si = window.setInterval; window.setInterval = (f, d, ...a) => si(f, Math.max(1, (d || 0) / 20), ...a);
  const O = window.__out = { plans: [], widgets: [], alerts: [], files: [], notifs: [], urls: [] };
  const PX = { 'CW8.PA': [612.4, 'EUR', 'Amundi MSCI World UCITS ETF'], 'PAEEM.PA': [25.31, 'EUR', 'Amundi PEA Emergent ESG Transition'], 'AAPL': [231.5, 'USD', 'Apple Inc.'], 'USDEUR=X': [0.92, 'EUR', 'USD/EUR'], '^FCHI': [7412.3, 'EUR', 'CAC 40'], '^GSPC': [6021.4, 'USD', 'S&P 500'] };
  const DV = { 'AAPL': [[28, 0.26], [119, 0.26], [210, 0.25]] }; /* dividendes fictifs : [jours avant aujourd'hui, par titre] */
  /* jour des cours fictifs : lu à chaque requête, une fois l'horloge fixe installée (lu au chargement, il prenait la date réelle) */
  const today0 = () => Math.floor(Date.now() / 864e5);
  const chart = u => { const today = today0(), s = decodeURIComponent((u.match(/chart\/([^?]+)/) || [])[1] || ''), r = (u.match(/range=([^&]+)/) || [])[1] || '1mo', wk = /interval=1wk/.test(u), p = PX[s] || [50, 'EUR', s];
    const n = { '1d': 1, '5d': 5, '1mo': 31, '3mo': 92, '6mo': 183, 'ytd': 341, '1y': 366, '2y': 731, '5y': 1827, 'max': 1827 }[r] || 31, t = [], c = [];
    /* period1 / period2 (clôtures gardées, cours d'un jour) : les jours demandés, sinon la période range */
    const p1 = (u.match(/period1=(-?\d+)/) || [])[1], p2 = (u.match(/period2=(-?\d+)/) || [])[1], a = p1 ? Math.floor(p1 / 86400) : today - n, b = p2 ? Math.min(today, Math.ceil(p2 / 86400) - 1) : today;
    const px = i => i === today ? p[0] : +(p[0] * (1 + 0.02 * Math.sin((i - today) / 9)) * (1 - (today - i) * 0.0002)).toFixed(2), open = i => (i + 4) % 7 !== 0 && (i + 4) % 7 !== 6;
    for (let i = a; i <= b; i += wk ? 7 : 1) { if (!open(i)) continue; t.push(i * 86400 + 57600); c.push(px(i)); }
    const y = []; for (let i = today - 365; i <= today; i++) if (open(i)) y.push(px(i));
    return { chart: { result: [{ meta: { regularMarketPrice: p[0], regularMarketTime: today * 86400 + 57600, gmtoffset: 3600, previousClose: +(p[0] * 0.99).toFixed(2), chartPreviousClose: c[0], fiftyTwoWeekHigh: Math.max(...y), fiftyTwoWeekLow: Math.min(...y), currency: p[1], longName: p[2], instrumentType: 'ETF', fullExchangeName: 'Paris' }, timestamp: t, events: /events=div/.test(u) && DV[s] ? { dividends: Object.fromEntries(DV[s].map(([n, v]) => [today - n, v]).filter(x => x[0] >= a && x[0] <= b).map(([i, v]) => [i * 86400 + 32400, { amount: v, date: i * 86400 + 32400 }])) } : undefined, indicators: { quote: [{ close: c }] } }] } }; };
  const REL = { n: window.__rel0 || 0 };
  const answer = u => { O.urls.push(u.replace(/[?&].*$/, ''));
    if (/\/chart\//.test(u)) return [200, chart(u)];
    if (/\/search\?/.test(u)) return [200, { quotes: [{ symbol: 'CW8.PA', longname: 'Amundi MSCI World UCITS ETF', exchDisp: 'Paris', quoteType: 'ETF' }] }];
    if (/frankfurter/.test(u)) return [200, { date: '2026-12-07', rates: { EUR: 0.92 } }];
    /* prix des logements (fictif) : hausse jusqu'à la mi-2022, repli, puis léger rebond, un point par trimestre depuis l'année demandée */
    if (/insee.*\/0105\d+/.test(u)) { let x = ''; const y0 = Math.max(1994, +(u.match(/startPeriod=(\d+)/) || [])[1]); for (let q = y0 * 4; q <= 2026 * 4 + 2; q++) { const n = q - 2015 * 4, v = n <= 30 ? 100 + 1.2 * n : n <= 38 ? 136 - .8 * (n - 30) : 129.6 + .3 * (n - 38); x += `<Obs TIME_PERIOD="${Math.floor(q / 4)}-Q${q % 4 + 1}" OBS_VALUE="${v.toFixed(1)}"/>`; } return [200, x]; }
    if (/insee/.test(u)) return [200, '<x TIME_PERIOD="2026-10" OBS_VALUE="1.1"/>'];
    /* nouvelle version (fictive) : pas à l'ouverture (la vérification du démarrage reçoit 404), seulement quand on la demande */
    if (/releases\/latest/.test(u)) return REL.n++ ? [200, { name: 'Solde 9.9.9', html_url: 'https://github.com/minivoltrush/Solde-app/releases/tag/latest', assets: [{ browser_download_url: 'https://github.com/minivoltrush/Solde-app/releases/download/latest/solde.apk' }],
      body: 'Nouveautés de la 9.9.9 (20 déc.) :\n\n- Voyage : frais payés en avance, comptés dans le budget.\n- Correctif : un exemple de ligne.\n\n---\n\nAuthenticité : empreinte fictive.' }] : [404, {}];
    return [404, {}]; };
  const reply = (id, u) => { const [c, b] = answer(u); st(() => window.__httpDone(id, c, typeof b === 'string' ? b : JSON.stringify(b)), 1); };
  const AI = '{"content":[{"type":"text","text":"Réponse fictive du golden."}],"stop_reason":"end_turn"}';
  const AIW = "{\"content\": [{\"type\": \"tool_use\", \"name\": \"recap\", \"input\": {\"pourquoi\": \"Semaine portée par les valeurs technologiques américaines ; les marchés européens ont suivi plus mollement.\", \"points\": [{\"ligne\": \"MSCI World\", \"texte\": \"Profite de la hausse de Wall Street.\"}], \"chiffre\": {\"calcul\": \"semaine_eur / budget_quotidien_eur\", \"unite\": \"jours\", \"phrase\": \"de budget quotidien en cinq séances\"}}}], \"stop_reason\": \"tool_use\"}"; /* le récap de la semaine en Bourse : réponse par l'outil recap */
  /* reprise du passé : ce que « Claude » a lu, selon la sorte demandée (comptes : le 2 déc. est la première saisie, LCL 1 630 €, BoursoBank 360 €) */
  const rep = b => { const inp = b.indexOf('"lignes"') >= 0 ? { enveloppe: 'PEA', lignes: [{ nom: 'Amundi MSCI World UCITS ETF', isin: 'LU0000000009', devise: 'EUR', ordres: [{ date: '2026-05-12', sens: 'achat', quantite: 2, prix: 540, frais: 1.9 }, { date: '2025-09-10', sens: 'achat', quantite: 1 }] }, { nom: 'Titre Inconnu <b>', devise: 'EUR', quantite: 12, prix_revient: 20.5, ordres: [] }] }
      : /Livret A/.test(b) ? { comptes: [{ compte: 'Livret A · LCL', nom_lu: 'LIVRET A', soldes: [{ date: '2024-06-30', solde: 7200 }, { date: '2024-12-31', solde: 7900 }], operations: [{ date: '2024-09-03', libelle: 'VIR EPARGNE', montant: 510 }, { date: '2024-12-31', libelle: 'INTERETS', montant: 190, interets: true }, { date: '2020-01-02', libelle: 'VIEUX', montant: 5 }] }] }
      : { comptes: [{ compte: 'LCL', nom_lu: 'Compte de dépôts', soldes: [{ date: '2026-10-31', solde: 1210.4 }, { date: '2026-11-30', solde: 1690 }], operations: [{ date: '2026-11-03', libelle: 'PRLV LOYER', montant: -520 }, { date: '2026-11-12', libelle: 'CB MARCHE', montant: -40.4 }, { date: '2026-11-20', libelle: 'VIR VERS BOURSO', montant: -150 }, { date: '2026-11-27', libelle: 'VIR SALAIRE', montant: 1190 }] },
        { compte: '', nom_lu: 'Compte <i>courant', soldes: [{ date: '2026-11-01', solde: 300 }, { date: '2026-11-28', solde: 380 }], operations: [{ date: '2026-11-21', libelle: 'VIR RECU', montant: 150 }, { date: '2026-11-24', libelle: 'CB COURSES', montant: -60 }] }] };
    return JSON.stringify({ content: [{ type: 'tool_use', name: 'reprise', input: inp }], stop_reason: 'tool_use', usage: { input_tokens: 5200, output_tokens: 900 } }); };
  /* Miroir : un PC appairé et relié, vu à l'instant, dernier envoi 12 min plus tôt (heures lues sur l'horloge fixe) */
  const M = { on: true, paired: true, run: true, code: '', left: 0, n: 1, last: 0, pc: '192.168.42.37', in: false, seen: 0, wait: true, no: 0 };
  const mir = () => { if (M.paired) Object.assign(M, { last: Date.now() - 720000, seen: Date.now() - 1000 }); return JSON.stringify(M); };
  /* Synchro bancaire (fictive) : version de test et application Enable Banking enregistrée si la scène l'a demandé (sessionStorage),
     une banque inventée, un livret et un compte courant, deux opérations nouvelles et une déjà connue */
  const EBD = d => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10);
  const ebAns = (m, p) => {
    if (p === '/application') return [200, { name: 'Solde perso', redirect_urls: ['https://localhost/solde'] }];
    if (/^\/aspsps/.test(p)) return [200, { aspsps: [{ name: 'Caisse Fictive', country: 'FR', beta: true }, { name: 'Banque Exemple', country: 'FR', maximum_consent_validity: 15552000 }] }];
    if (p === '/auth') return [200, { url: 'https://example.com/accord?id=1' }];
    if (p === '/sessions') return [200, { session_id: 'ses-0002', access: { valid_until: '2027-06-06T00:00:00Z' }, accounts: [{ uid: 'acc-courant-1', name: 'COMPTE COURANT', cash_account_type: 'CACC' }, { uid: 'acc-livret-1', name: 'LIVRET', cash_account_type: 'SVGS', account_id: { iban: 'FR7600000000000000000001234' } }, { uid: 'acc-ldd-1', name: 'LDDS', cash_account_type: 'SVGS', account_id: { iban: 'FR7600000000000000000005678' } }] }];
    if (/\/balances$/.test(p)) return [200, { balances: [{ balance_type: 'CLBD', balance_amount: { amount: '3290.00', currency: 'EUR' }, reference_date: EBD(1) }] }];
    if (/\/transactions/.test(p)) return [200, { transactions: [
      { entry_reference: 'r-a', booking_date: '2026-11-25', credit_debit_indicator: 'CRDT', transaction_amount: { amount: '50.00', currency: 'EUR' }, status: 'BOOK', remittance_information: ['VIR LIVRET'] },
      { entry_reference: 'r-d', booking_date: EBD(3), credit_debit_indicator: 'CRDT', transaction_amount: { amount: '50.00', currency: 'EUR' }, status: 'BOOK', remittance_information: ['VIR DEPUIS COMPTE'] },
      { entry_reference: 'r-e', booking_date: EBD(1), credit_debit_indicator: 'DBIT', transaction_amount: { amount: '10.00', currency: 'EUR' }, status: 'BOOK', remittance_information: ['RETRAIT'] }], continuation_key: null }];
    return [404, {}]; };
  /* capture partagée : les soldes lus (fictifs) */
  const CAPR = JSON.stringify({ content: [{ type: 'tool_use', name: 'capture', input: { compte: '', montants: [{ nom: 'Compte courant', montant: 1234.56, genre: 'courant' }, { nom: 'Livret A', montant: 5100, genre: 'epargne' }] } }], usage: { input_tokens: 100, output_tokens: 10 } });
  window.AndroidBridge = {
    canal: () => sessionStorage.getItem('pre') ? 'pre' : sessionStorage.getItem('canal') || '', ebHint: () => sessionStorage.getItem('eb') ? '…4c5d' : '', ebSet: () => '…4c5d', ebClear: () => {},
    ebCall: (m, p, b, id) => { O.urls.push('eb:' + m + ' ' + p.replace(/[?].*$/, '')); const [c, r] = ebAns(m, p); st(() => window.__httpDone(id, c, JSON.stringify(r)), 1); },
    setPlan: (p, on, h, m, w) => O.plans.push({ plan: JSON.parse(p), on, h, m, w }), setWidgets: j => O.widgets.push(JSON.parse(j)), setAlerts: j => O.alerts.push(JSON.parse(j)), alertsHit: () => sessionStorage.getItem('hits') || '{}',
    notifAllowed: () => true, askNotif: () => {}, test: (t, b) => O.notifs.push([t, b]), testDay: j => O.notifs.push(JSON.parse(j)),
    saveFile: (n, t) => { O.files.push([n, t]); return 'Téléchargements'; }, shareFile: (n, t, m) => O.files.push([n, t, m]),
    signer: () => JSON.stringify({ sha: '61:EB:BE:23:87:FE:B4:22:5D:F2:07:2F:2D:E4:99:E4:62:B2:4B:C4:D5:9D:5C:2A:0D:85:A3:EA:8D:F8:8C:9A', ok: true }),
    /* accès à Internet (Net.java) : l'état vient de sessionStorage (net) ; rien d'écrit : aucun choix fait, tout est permis */
    netState: () => sessionStorage.getItem('net') || '{}', netSet: e => { const o = JSON.parse(sessionStorage.getItem('net') || '{}'); sessionStorage.setItem('net', JSON.stringify(Object.assign(o, { set: true, etat: e, at: Date.now() }))); },
    setLock: () => {}, lockAvailable: () => true, logo: () => {}, zbOpen: () => {}, zbRefresh: () => {},
    aiSetKey: k => '…abcd', aiKeyHint: () => '…abcd', aiClear: () => {}, aiAsk: (b, id) => st(() => window.__httpDone(id, 200, b.indexOf('"name":"reprise"') >= 0 ? rep(b) : b.indexOf('"name":"capture"') >= 0 ? CAPR : b.indexOf('"name":"recap"') >= 0 ? AIW : AI), 1),
    /* sauvegardes dans Drive : l'état du lien vient de sessionStorage (BK) ; un fichier relu demande le code « bon » */
    bkState: () => sessionStorage.getItem('bk') || '{"on":false}', bkLink: c => { sessionStorage.setItem('bk', JSON.stringify({ on: true, name: 'solde-sauvegardes.solde', where: 'drive', code: !!c, last: 0, n: 0, from: '', err: '', errAt: 0 })); st(() => window.soldeBk({ op: 'link', err: '' }), 1); },
    bkWrite: (d, t) => { O.files.push(['drive ' + d, t]); const x = JSON.parse(sessionStorage.getItem('bk')); sessionStorage.setItem('bk', JSON.stringify(Object.assign(x, { last: Date.now(), n: 1, from: d, err: '' }))); st(() => window.soldeBk({ op: 'write', err: '' }), 1); },
    bkForget: () => { sessionStorage.removeItem('bk'); st(() => window.soldeBk({ op: 'forget', err: '' }), 1); }, bkHasCode: t => !/^SOLDE-COPIES 1 - /.test(t),
    bkOpen: (t, c) => st(() => window.soldeBk(c === 'bon' ? { op: 'open', err: '', days: ['2026-12-08', '2026-12-07', '2026-12-01', '2026-11-22'] } : { op: 'open', err: 'code' }), 1), bkTake: d => localStorage.getItem('solde.v2'),
    setShareIn: () => {}, sharePull: () => { const v = sessionStorage.getItem('cap') || ''; sessionStorage.removeItem('cap'); return v; },
    setReply: j => { O.reply = JSON.parse(j); }, replyPull: () => '[]', setQuick: j => { O.quick = JSON.parse(j); }, setVolet: j => { O.volet = JSON.parse(j); }, lockShows: () => !!window.__lockShows, canAddTile: () => true, addTile: () => O.notifs.push(['addTile']),
    mirrorState: mir, mirrorPut: () => {}, mirrorTake: () => '', mirrorSet: on => { M.on = on; M.wait = on; return mir(); },
    mirrorPair: o => { Object.assign(M, o ? { code: '482913', left: 120 } : { code: '', left: 0 }); return mir(); },
    mirrorForget: () => { Object.assign(M, { paired: false, on: false, wait: false, seen: 0, last: 0 }); return mir(); },
    get: (u, id) => reply(id, u), post: (u, b, id) => reply(id, u) };
})();"""

# Une app où l'accès à Internet est déjà choisi (tout permis), pour les tests qui posent leurs données sur un téléphone neuf : sans choix, l'app le demande d'abord
# (lu, jamais écrit : une écriture au chargement écrase parfois l'état posé juste avant)
NET_FAIT = "(() => { const g = Storage.prototype.getItem, v = JSON.stringify({ set: true, at: 1, etat: '' }); Storage.prototype.getItem = function (k) { const r = g.call(this, k); return r == null && (k === 'solde.net' || k === 'net') ? v : r; }; })();"
def permis(b):
    nc, np = b.new_context, b.new_page
    def pose(x): x.add_init_script(NET_FAIT); return x
    b.new_context = lambda **k: pose(nc(**k)); b.new_page = lambda **k: pose(np(**k)); return b

# Une scène part de l'état fixe rechargé, déroule ses gestes, puis fige l'écran (et, si demandé, l'état S et l'audit).
# Gestes : ('a', action, v, {data-*}) bouton data-a touché ; ('c', sélecteur) premier élément touché ; ('f', sélecteur, valeur) saisie ;
#          ('ch', sélecteur, valeur|None) changement (case, liste, radio) ; ('fichier', sélecteur, chemin)
A = lambda a, v='', **k: ('a', a, v, k)
BUD = ('monthly', 'pay', 'daily', 'hist', 'trips', 'prog', 'sit')  # les pages de l'onglet Budget ; les autres s'ouvrent depuis Réglages, derrière sa roue
SET = lambda sub: [A('tab', 'budget' if sub in BUD else 'settings'), A('sub', sub)]
# l'onglet Budget sur un état changé ; PLUS : une opération exceptionnelle le 20 décembre, dans le cycle en cours
BU = lambda f: [('etat', f), A('tab', 'budget')]
PLUS = lambda l, a: lambda s: (RICHE(s), s['extras'].append({'id': 'zz', 'i': 20807, 'label': l, 'amount': a}))
# État riche, sans hasard : quatre cycles de saisies (27 août → 7 déc. 2026), paie le 27, loyer le 5, un imprévu le 12 octobre,
# un virement « réveillé » vers le LEP. Pour les vues qui ont besoin d'historique : l'argent qui dort, le bilan d'un cycle rempli.
def RICHE(st):
    from datetime import date, timedelta
    D = lambda d: (d - date(1970, 1, 1)).days
    L, lcl, bo, d, k = [], 90000, 35000, date(2026, 8, 25), 0
    while d < date(2026, 12, 8):
        pl = lcl
        if d.day == 27: lcl += 152000
        if d.day == 5: lcl -= 50000
        lcl -= 900 + (k * 389) % 1700 + (21000 if d == date(2026, 10, 12) else 0)
        if k % 4 != 3 or d.day in (26, 27):
            at = int(datetime(d.year, d.month, d.day, 21, 0, tzinfo=ZoneInfo('Europe/Paris')).timestamp() * 1000)
            L.append({'i': D(d), 'at': at, 'est': lcl + bo, 'after': lcl + bo, 'dly': 1500, 'banks': [{'name': 'LCL', 'before': pl, 'after': lcl}, {'name': 'BoursoBank', 'before': bo, 'after': bo, 'same': 1}], 'done': [], 'late': [], 'early': []})
        d += timedelta(days=1); k += 1
    st['log'], st['anchor'] = L, L[-1]['i']; st['banks'][0]['balance'], st['banks'][1]['balance'] = lcl, bo
    st['history'] = [{'i': x['i'], 'v': x['after']} for x in L][-120:]
    st['moves'] = [{'id': 'w1', 'from': 'cc:b1', 'to': 's:l2', 'amount': 30000, 'i': D(date(2026, 9, 29)), 'lab': "L'argent qui dort", 't': 0, 'wake': True, 'wr': 2.5}]
    st['pay']['list'] = [{'i': D(date(2026, m, 27)), 'amount': 152000} for m in (8, 9, 10, 11)] + [x for x in st['pay']['list'] if x['i'] > D(date(2026, 11, 27))]
    st['cycles'] = {str(D(date(2026, 11, 27))): 230000}
# Deux années : les saisies de l'état riche, et les mêmes un an plus tôt, pour le choix de l'année du journal
def ANNEES(st):
    RICHE(st); st['log'] = [dict(x, i=x['i'] - 364, at=x['at'] - 364 * 86400000) for x in st['log']] + st['log']
# Un historique court : des mises à jour à 21 h depuis la paie du 27 novembre, une par écart au prévu (en centimes, 14 € par jour attendus) ; None : pas de
# saisie ce jour-là. jour : le premier ; exc : le rang d'une dépense exceptionnelle
def CYC(E, jour=28, exc=None):
    def f(st):
        from datetime import date, timedelta
        d0, v, L, w = date(2026, 11, jour - 1), 180000, [], 0
        for k, e in enumerate([0] + E):
            w += 1
            if e is None: continue
            d = d0 + timedelta(days=k); p = v; v += e - (1400 * w if k else 0); w = 0
            at = int(datetime(d.year, d.month, d.day, 21, 0, tzinfo=ZoneInfo('Europe/Paris')).timestamp() * 1000)
            L.append(dict({'i': (d - date(1970, 1, 1)).days, 'at': at, 'est': v, 'after': v, 'dly': 1400, 'banks': [{'name': 'LCL', 'before': p - 35000, 'after': v - 35000}, {'name': 'BoursoBank', 'before': 35000, 'after': 35000, 'same': 1}], 'done': [], 'late': [], 'early': []}, **({'exc': -e} if exc == k - 1 else {})))
        st.update(log=L, anchor=L[-1]['i'], extras=[], recv=[], moves=[], trips=[], history=[{'i': x['i'], 'v': x['after']} for x in L]); st['banks'][0]['balance'], st['banks'][1]['balance'] = v - 35000, 35000
        st['pay']['list'] = [{'i': 20784, 'amount': 152000}] + st['pay']['list']; st['cycles'] = {}
    return f
# Des habitudes, sans hasard : trois mises à jour par semaine (mardi, vendredi, dimanche ; une semaine sur deux mercredi, samedi, dimanche) du 1er juillet au 6 déc. 2026, un samedi qui coûte bien plus
# qu'un lundi (98 € la semaine : 14 € par jour en moyenne), pour le quotidien « selon le jour » ; W : la répartition déjà choisie
def HAB(W=None, **D):
    def f(st):
        from datetime import date, timedelta
        N = lambda d: (d - date(1970, 1, 1)).days
        P, L, v, d, k = [400, 1000, 1100, 1200, 1700, 3700, 700], [], 500000, date(2026, 7, 1), 0
        while d < date(2026, 12, 7):
            v -= P[d.weekday()] + (k * 389) % 700 - 350
            if d.weekday() in ((1, 4, 6) if N(d - timedelta(days=d.weekday())) // 7 % 2 else (2, 5, 6)):
                at = int(datetime(d.year, d.month, d.day, 21, 30, tzinfo=ZoneInfo('Europe/Paris')).timestamp() * 1000)
                L.append({'i': N(d), 'at': at, 'est': v, 'after': v, 'dly': 1400, 'banks': [{'name': 'LCL', 'before': v - 35000, 'after': v - 35000}, {'name': 'BoursoBank', 'before': 35000, 'after': 35000, 'same': 1}], 'done': [], 'late': [], 'early': []})
            d += timedelta(days=1); k += 1
        st['log'], st['anchor'] = L, L[-1]['i']; st['banks'][0]['balance'], st['banks'][1]['balance'] = v - 35000, 35000
        st['monthly'], st['extras'], st['weekDly'], st['moves'], st['trips'], st['recv'], st['pend'] = [], [], {}, [], [], [], []; st['pay']['list'] = [x for x in st['pay']['list'] if x['i'] > 20795]
        st['history'] = [{'i': x['i'], 'v': x['after']} for x in L]; st['dailyHist'] = [{'i': N(date(2026, 7, 1)), 'a': 1400}]
        if W: st['daily']['wd'] = W
        st['daily'].update(D)
    return f
QS = [('etat', HAB())] + SET('daily') + [A('wdSet', '1')]
WDK = lambda d, *K: [('js', "(() => { const e = document.querySelector('.wd-h[data-d=\"%d\"]'); ['%s'].forEach(k => { const h = document.querySelector('.wd-h[data-d=\"%d\"]'); h.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); }); })()" % (d, "','".join(K), d))]
# Paie reçue le 5 déc., trois jours avant : la ligne « Cycle terminé » de l'accueil.
def PAIE_RECUE(st):
    st['pay']['list'] = sorted([p for p in st['pay']['list'] if abs(p['i'] - 20792) > 12] + [{'i': 20792, 'amount': 152000}], key=lambda p: p['i']); st['cycles'] = {'20792': 60000}
# Prévisionnel chargé, pour la frise : deux voyages dans des cycles à venir (mis de côté à la paie du 22 déc. et du 27 janv.),
# une somme à recevoir sans échéance, deux dépenses à débiter (réunies sur la ligne d'aujourd'hui).
# doigts posés sur la courbe du prévisionnel (abscisses depuis son bord gauche)
FINGERS = "(() => { const g = () => document.getElementById('pv-ch'), l = g().getBoundingClientRect(), f = (t, id, x, p) => g().dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: id, isPrimary: p, clientX: l.left + x, clientY: l.top + 60, pointerType: 'touch' })); %s; })()"
def FRISE(st):
    from datetime import date
    D = lambda d: (d - date(1970, 1, 1)).days
    st['trips'] += [{'id': 't2', 'name': 'Rome', 'start': D(date(2027, 1, 8)), 'end': D(date(2027, 1, 11)), 'budget': 35000},
                    {'id': 't3', 'name': 'Week-end à Annecy', 'start': D(date(2027, 2, 12)), 'end': D(date(2027, 2, 14)), 'budget': 18000}]
    st['recv'].append({'id': 'r4', 'name': 'Dépôt de garantie', 'mode': 'sure', 'a': 80000, 'due': 'none', 'dueI': None, 'bank': '', 'got': None})
    st['pend'].append({'id': 'p3', 'name': 'Chèque piscine', 'a': 2500, 'i': D(date(2026, 12, 4)), 'bank': '', 'done': None})
# Soldes saisis le jour même (8 déc.) : la cascade part du solde saisi, le partage par jour commence demain.
def MATELAS(st):  # matelas choisi très haut : rien sans risque en Prudent, la carte reste et propose un autre profil
    st['settings']['mat'] = 180000
def PROJETS(st):  # un projet en retard sur sa date, un sans date, un déjà atteint
    jour = lambda y, m, d: (datetime(y, m, d) - datetime(1970, 1, 1)).days
    st['monthly'].append({'id': 'pj', 'day': 10, 'amount': -25000, 'label': 'Épargne LEP', 'on': True, 'from': jour(2026, 8, 1), 'dest': st['savings'][1]['id']})
    st['projects'] = [{'id': 'p1', 'name': 'Voiture', 'goal': 2000000, 'accts': ['l1', 'l2'], 'date': jour(2027, 1, 31)}, {'id': 'p2', 'name': 'Travaux', 'goal': 900000, 'accts': ['l2'], 'date': None}, {'id': 'p3', 'name': 'Vélo', 'goal': 100000, 'accts': ['l1'], 'date': None}]
def A_VALIDER(st):  # le versement vers le LEP tombe le 6, après la dernière saisie (le 5) : à valider
    for m in st['monthly']:
        if m['id'] == 'mv': m['day'] = 6

def INV(jour, sym='PAEEM.PA'):  # un versement de 150 € vers la Bourse : l'ordre qui le suit, le jour même (8 déc.) ou avant
    def f(st):
        r = {'id': 'mo', 'day': jour, 'amount': -15000, 'label': 'Versement PEA', 'on': True, 'dest': 'bourse', 'destFrom': 20788, 'from': 20788}
        if sym: r['sym'] = sym
        st['monthly'].append(r)
    return f
def CIB(jour, *G):  # la cible : trois lignes sur un PEA (la troisième ajoutée ici), G : leurs parts voulues, 300 € programmés le jour dit
    def f(st):
        INV(jour, '')(st); st['monthly'][-1]['amount'] = -30000; st['settings']['cible'] = True; H = st['invest']['holdings']
        H.insert(2, dict(H[1], sym='OR.PA', name='Europe 600', qty=12, orders=[{'id': 'cb1', 'i': 20600, 'side': 'buy', 'qty': 12, 'price': 44.5, 'fees': 1}]))
        for h, g in zip(H, G): h['tgt'] = g
    return f
ORD = lambda jour, sym='PAEEM.PA': [('etat', INV(jour, sym)), A('ordOpen', 'mo@24323')]
# La fiche d'une ligne de Bourse : FI(k) l'ouvre ; LIGNES : la deuxième a neuf achats, un ordre programmé le 15 et un prix payé au-dessus du cours,
# puis une ligne sans ordre daté, une entièrement vendue, une société non cotée
FI = lambda k, *g: [A('tab', 'invest'), A('openDetail', str(k))] + list(g)
def LIGNES(st):
    INV(15)(st); H = st['invest']['holdings']
    H[1]['orders'] += [{'id': 'lg%d' % k, 'i': 20520 + 30 * k, 'side': 'buy', 'qty': 6 + k % 3, 'price': round(24.6 + k * .31, 2), 'fees': 1} for k in range(8)]; H[1]['qty'] = sum(o['qty'] for o in H[1]['orders'])
    H += [{'sym': 'SANS.PA', 'name': 'Sans date', 'env': 'CTO', 'bank': 'Autre', 'qty': 4, 'pru': 30, 'orders': []},
          {'sym': 'VENDU.PA', 'name': 'Tout vendu', 'env': 'PEA', 'bank': 'BoursoBank', 'qty': 0, 'pru': 0, 'orders': [{'id': 'v1', 'i': 20500, 'side': 'buy', 'qty': 2, 'price': 40, 'fees': 1}, {'id': 'v2', 'i': 20600, 'side': 'sell', 'qty': 2, 'price': 48, 'fees': 1}]},
          {'sym': 'X:START', 'name': 'Jeune pousse', 'env': 'PEA', 'bank': 'BoursoBank', 'qty': 12, 'pru': 0, 'unlisted': {'price': 31, 'cur': 'EUR', 'i': 20700}, 'orders': [{'id': 'jp', 'i': 20500, 'side': 'buy', 'qty': 12, 'price': 25, 'fees': 0}]}]
def ALERTES(st): st['invest']['holdings'][0].update(below=560, above=640)  # sous et au-dessus du cours, dans l'échelle
def LOIN(st): st['invest']['holdings'][0].update(below=250, above=0)  # trop loin : l'étiquette au bord
def UNEFOIS(st): st['invest']['holdings'][0].update(below=560, below1=True)

def SANS_PROG(st):  # aucun versement programmé : l'invitation et le conseil
    st['monthly'] = [m for m in st['monthly'] if not m.get('dest')]

def SOUS_ZERO(st):  # un seul compte, presque vide : passage sous zéro dans le cycle, livret A assez garni pour le couvrir
    st['banks'] = st['banks'][:1]; st['banks'][0]['balance'] = 20000
def SOLDES_ANCIENS(st):
    from datetime import date
    st['anchor'] = (date(2026, 11, 26) - date(1970, 1, 1)).days
def FISC_NUL(st):  # livrets réglementés et PEA seulement : rien à déclarer
    st['savings'] = st['savings'][:2]; st['invest']['holdings'] = [h for h in st['invest']['holdings'] if h['sym'] != 'AAPL']
def SAISI_AUJ(st):
    from datetime import date
    st['anchor'] = (date(2026, 12, 8) - date(1970, 1, 1)).days

def INTERETS(st):  # livret boosté : intérêts versés chaque mois, ceux des mois finis manquent
    st['savings'][3]['ip'] = 'm'
def SYNCHRO(st):  # version de test, synchro activée, une banque reliée, le livret boosté synchronisé il y a 2 heures
    from datetime import date
    D = lambda d: (d - date(1970, 1, 1)).days
    st['settings']['sync'] = True
    st['sync'] = {'app': 'Solde perso', 'redir': 'https://localhost/solde', 'ses': [{'id': 'ses-0001', 'bank': 'Banque Exemple', 'country': 'FR', 'until': D(date(2027, 6, 6)), 'n': 2}]}
    a = st['savings'][3]
    a['ops'] = [{'id': 'm9', 'i': D(date(2026, 10, 2)), 'amount': 20000, 'label': 'Versement', 'ext': 'r-c'},
                {'id': 'yA', 'i': D(date(2026, 11, 25)), 'amount': 5000, 'label': 'VIR LIVRET', 'src': 'eb', 'ext': 'r-a'}]
    a['sync'] = {'p': 'eb', 'uid': 'acc-livret-1', 'ses': 'ses-0001', 'bank': 'Banque Exemple', 'name': 'LIVRET', 'iban': '…1234', 'until': D(date(2027, 6, 6)),
                 'at': int(NOW.timestamp() * 1000) - 2 * 3600000, 'err': None, 'rep': {'add': 1, 'match': 1, 'same': 0, 'old': 0, 'pend': 0, 'bal': 325000, 'gap': 0}, 'bi': D(date(2026, 12, 6)), 'bv': 325000, 'del': [], 'm': {}}
# Les poches d'un livret : celles des données fictives du mode test (calc/demo.js) ; k1 « PC portable » : 300 € sur 800, remplie chaque mois, et
# k2 « Week-end à deux » : 80 € sur 250, sur le Livret A (l1) ; k3 « Vélo » : 200 € sur 450, sur le LEP (l2). Les guides de première fois sont vus.
DEMO = []
def AISE(st):
    if not DEMO: DEMO.append(subprocess.check_output(['node', '-e', "process.env.TZ='Europe/Paris'; const E = require('./src/calc/engine.js'); process.stdout.write(JSON.stringify(E.demo(E.toDay('2026-12-08'))))"], cwd=ROOT, text=True))
    st.clear(); st.update(json.loads(DEMO[0])); st['settings']['gd'] = {'poche': 1, 'projet': 1}; st['log'][-1]['rq'] = 1  # « C'était… ? » déjà répondu
def PLEINE(st): AISE(st); st['pots'][0]['a'] = 30000  # le dernier versement, le 29 novembre, a rempli la première
def IMPREVU(st):  # 250 € de plus que prévu à la dernière saisie : le prix de « Week-end à deux »
    AISE(st); b, l = st['banks'][0], st['log'][-1]; b['balance'] -= 25000; l['after'] -= 25000
    for x in l['banks']:
        if x['name'] == b['name']: x['after'] -= 25000
def SANS(st): AISE(st); st['pots'] = []; [r.pop('pots', None) for r in st['monthly']]; [m.pop('pot', None) for m in st['moves']]  # des livrets, aucune poche
def TROIS(st):  # la première est pleine, une autre achetée, une quatrième et une cinquième, dont deux du même émoji
    PLEINE(st); st['pots'] += [{'id': 'k0', 'name': 'Casque', 'ico': '🎧', 'a': 12000, 'at': 20700, 'sav': 'l1', 'log': [{'i': 20700, 'a': 12000, 's': 'l1'}], 'done': {'i': 20770, 'a': 11490}},
      {'id': 'k4', 'name': 'Écran', 'ico': '💻', 'a': 18000, 'at': 20790, 'sav': 'l1', 'log': [{'i': 20790, 'a': 4000, 's': 'l1'}]}, {'id': 'k5', 'name': 'Aspirateur', 'ico': '', 'a': 22000, 'at': 20791, 'sav': 'l1', 'log': []}]
def SEPT(st): TROIS(st); st['pots'] += [{'id': 'k%d' % (6 + k), 'name': n, 'ico': '', 'a': a, 'at': 20791, 'sav': 'l%d' % s, 'log': [{'i': 20791, 'a': v, 's': 'l%d' % s}] if v else []} for k, (n, a, s, v) in enumerate([('Veste de demi-saison en laine', 26000, 1, 0), ('Concert', 9000, 2, 6000), ('Guitare folk d\'occasion pour débuter', 1234550, 2, 0)])]  # huit ouvertes, noms et prix longs
PO = lambda f=AISE: [('etat', f), A('tab', 'savings')]
PO1 = lambda f=AISE: PO(f) + [A('openSaving', '0')]
def ENVIES(st):  # l'état d'une version d'avant la 4.4.5 : trois envies, dont une achetée, et leur réserve ; reprises en poches à l'ouverture
    SANS(st); st.pop('pots'); st['envies'] = {'list': [{'id': 'v1', 'name': 'Machine à café', 'ico': '', 'a': 24900, 'at': 20760, 'due': 20845}, {'id': 'v2', 'name': 'Vélo', 'ico': '🚲', 'a': 18000, 'at': 20770}], 'log': [{'i': 20785, 'a': 9000, 'k': 'dep'}], 'plan': [], 'past': [{'id': 'v0', 'name': 'Casque', 'ico': '🎧', 'a': 8000, 'paid': 7900, 'i': 20750}], 'cyc': 20785}
# Biens et dettes (fictifs) : un appartement et son prêt relié à Chaque mois, une voiture et son crédit, un prêt de famille.
# BIENS(…) : les biens gardés ; 'sous' : la voiture vaut moins que son crédit ; 'fini' : le crédit auto vient de finir, son échéance reste.
def BIENS(*k):
    def f(st):
        from datetime import date
        D = lambda *d: (date(*d) - date(1970, 1, 1)).days
        ix = [100 + 1.2 * n if n <= 30 else 136 - .8 * (n - 30) if n <= 38 else 129.6 + .3 * (n - 38) for n in range(24, 47)]
        st['ix'] = {x: {'t': int(NOW.timestamp() * 1000), 'y': 2021, 'f': 2021 * 4, 'v': [round(v, 1) for v in ix]} for x in ('010567129', '010567133')}
        st['monthly'] += [{'id': 'bi', 'day': 5, 'amount': -72639, 'label': 'Crédit immobilier', 'on': True, 'from': D(2021, 8, 1), 'abo': False}, {'id': 'ba', 'day': 5, 'amount': -26933, 'label': 'Crédit voiture', 'on': True, 'from': D(2025, 4, 1), 'abo': False},
            {'id': 'bc', 'day': 12, 'amount': -9400, 'label': 'Charges de copropriété', 'on': True, 'from': D(2021, 8, 1)}, {'id': 'bt', 'day': 15, 'amount': -85800, 'label': 'Taxe foncière', 'on': True, 'from': D(2021, 8, 1), 'every': 12, 'mk': 2026 * 12 + 9}]
        st['goods'] = [{'id': 'g1', 'kind': 'home', 'name': '', 'ty': 'apt', 'zone': 'ara', 'i': D(2021, 6, 14), 'v': 18600000, 'fee': 1460000, 'part': 100, 'rules': ['bc', 'bt']}, {'id': 'g2', 'kind': 'car', 'name': '', 'i': D(2025, 3, 10), 'v': 2100000 if 'sous' in k else 1450000, 'loss': 30 if 'sous' in k else 15, 'part': 100}]
        st['loans'] = [{'id': 'l1', 'kind': 'immo', 'name': '', 'good': 'g1', 'part': 100, 'rule': 'bi', 'ins': 4250, 'lines': [{'a': 17000000, 'r': 1.55, 'n': 300, 'i': D(2021, 8, 5)}]},
            {'id': 'l2', 'kind': 'conso', 'name': '', 'good': 'g2', 'part': 100, 'rule': 'ba', 'ins': 0, 'lines': [{'a': 1900000 if 'sous' in k else 900000, 'r': 4.9, 'n': 20 if 'fini' in k else 72 if 'sous' in k else 36, 'i': D(2025, 4, 5)}]},
            {'id': 'l3', 'kind': 'proche', 'name': 'Prêt de famille', 'good': '', 'part': 100, 'rule': '', 'a': 300000, 'i': D(2026, 9, 1), 'back': [{'id': 'b0', 'i': D(2026, 9, 1), 'a': 60000, 's': True}, {'id': 'b1', 'i': D(2026, 10, 3), 'a': 60000}]}]
        if 'montre' in k: st['goods'].append({'id': 'g3', 'kind': 'other', 'name': 'Montre ancienne', 'i': D(2025, 2, 1), 'v': 240000, 'part': 100})
        if 'etud' in k: st['loans'].append({'id': 'l4', 'kind': 'etud', 'name': '', 'good': '', 'part': 100, 'rule': '', 'ins': 600, 'lines': [{'a': 1500000, 'r': 2.4, 'n': 60, 'i': D(2027, 10, 5), 'df': 24, 'dt': 'tot'}]})
        if 'ev' in k: st['loans'][0]['ev'] = [{'i': D(2025, 5, 20), 'a': 1000000, 'how': 'pay'}]; st['goods'][0]['est'] = [{'i': D(2025, 9, 1), 'v': 19500000}]
    return f
# Vos locations (fictives) : un studio et un T3 loués meublés, un T2 loué vide, chacun avec son prêt, au réel. LOUE(…) : 'lie', le T2 relié à Chaque mois ;
# 'co', le T2 par une SCI, le T3 par une société, sur leurs comptes ; 'deux', le studio à moitié ; 'manque', rien de saisi sur les charges ; 'un', le T2 seul, sans
# prêt ; 'fini', le T2 plus loué ; 'arret', plus aucun ; 'passe', le T2 meublé depuis juillet ; 'prevu', à partir du 1er janvier ; 'auto', ni tranche ni façon de
# déclarer ; 'def', des déficits d'avant ; 'libre', le T2 pas encore loué ; 'coupe', l'option coupée.
def LOUE(*k):
    def f(st):
        from datetime import date
        D = lambda *d: (date(*d) - date(1970, 1, 1)).days
        BIENS()(st); st['monthly'] = st['monthly'][:-4]
        H = lambda i, n, v, fee, d, ty, r, c, kk, **o: {'id': i, 'kind': 'home', 'ty': 'apt', 'zone': 'ara', 'name': n, 'i': d, 'v': v * 100, 'fee': fee * 100, 'part': 100, 'est': [], 'loc': {'ty': ty, 'from': d, 'L': [{'i': d, 'r': r * 100, 'c': c * 100}], 'day': 5, 'off': [], 'acc': 'cur', 'rule': '', 'co': '', 'k': {} if 'manque' in k else {a: b * 100 for a, b in zip(('tf', 'cop', 'rec', 'as', 'cfe'), kk)}, 'wk': []} | o}
        P = lambda i, g, a, r, n, d, ins: {'id': i, 'kind': 'immo', 'name': '', 'good': g, 'part': 100, 'rule': '', 'ins': ins, 'lines': [{'a': a * 100, 'r': r, 'n': n, 'i': d}]}
        st['goods'] = [H('gA', 'Studio des Lilas', 82000, 6500, D(2018, 6, 15), 'meu', 540, 45, (620, 760, 480, 90, 215)), H('gB', 'T2 du Port', 148000, 11500, D(2021, 3, 12), 'vide', 850, 65, (940, 1250, 720, 110), wk=[{'id': 'w1', 'i': D(2026, 5, 12), 'a': 190000, 'n': 'Chaudière'}]),
            H('gC', 'T3 République', 189000, 14700, D(2023, 9, 20), 'meu', 1180, 90, (1180, 1620, 960, 140, 260), mob={'a': 600000, 'i': D(2023, 9, 20)})]
        st['loans'] = [P('lA', 'gA', 52000, 1.65, 180, D(2018, 7, 5), 800), P('lB', 'gB', 96000, 1.2, 240, D(2021, 4, 5), 1500), P('lC', 'gC', 140000, 3.8, 300, D(2023, 10, 5), 2700)]
        st['loc'] = {'y0': 2026, 'v': 'reel', 'm': 'reel', 'cpt': 42000, 'cos': []}; st['settings'].update(loc=True, tmi=30); A2, B2, C2 = st['goods']; b = B2['loc']
        if 'lie' in k: b.update(rule='lr', off=[2026 * 12 + 6]); st['loans'][1]['rule'] = 'lp'; st['monthly'] += [{'id': 'lr', 'day': 5, 'amount': 91500, 'label': 'Loyer T2 du Port', 'on': True, 'from': D(2021, 4, 1), 'abo': False}, {'id': 'lp', 'day': 5, 'amount': -46512, 'label': 'Prêt T2 du Port', 'on': True, 'from': D(2021, 4, 1), 'abo': False}]
        if 'co' in k:
            st['loc']['cos'] = [{'id': 'c1', 'name': 'SCI des quais', 'ty': 'ir', 'part': 50, 'cpt': 0}, {'id': 'c2', 'name': 'Société des Tilleuls', 'ty': 'is', 'part': 60, 'cpt': 90000}]
            for g, l, c, p in ((B2, 1, 'c1', 50), (C2, 2, 'c2', 60)): g['part'] = st['loans'][l]['part'] = p; g['loc'].update(co=c, acc='sep')
        if 'deux' in k: A2['part'] = st['loans'][0]['part'] = 50
        if 'fini' in k: b['to'] = D(2026, 11, 30)
        if 'arret' in k: [g['loc'].update(to=D(2026, 10, 31)) for g in st['goods']]
        if 'passe' in k: b.update(ty='meu', hist=[{'ty': 'vide', 'to': D(2026, 6, 30)}])
        if 'prevu' in k: b.update(ty='meu', hist=[{'ty': 'vide', 'to': D(2026, 12, 31)}])
        if 'auto' in k: st['loc'].update(v='auto', m='auto'); st['settings'].pop('tmi')
        if 'def' in k: st['loc']['def'] = {'y': 2026, 'v': 300000, 'm': 450000, 'am': 1200000}
        if 'libre' in k: B2.pop('loc')
        if 'un' in k: st['goods'], st['loans'] = [B2], []
        if 'coupe' in k: st['settings']['loc'] = False
        if 'neuf' in k: c = C2['loc']; d = D(2026, 3, 1); c.update({'from': d, 'L': [dict(c['L'][0], i=d)]}); c['mob']['i'] = d; st['goods'], st['loans'] = [C2], [st['loans'][2]]; st['loc']['m'] = 'auto'  # habité, puis loué meublé depuis mars
    return f
# Voiture (fictive) : une citadine comparée de quatre façons, une familiale louée en LOA qui roule trop. AUTO(…) : 'lie', son loyer dans Chaque mois ; 'sous', dans le
# forfait, avec dépôt et remise en état ; 'tard', livrée en février ; 'lld', une LLD sans prix ni relevé ; 'nu', ni forfait, ni option, ni prix ; 'fini', contrat terminé ;
# 'rendue' ou 'achetee' ; 'signe', la comparaison devenue cette location ; 'cmp' ou 'seul', l'une sans l'autre ; 'louer' ou 'payer', deux façons seulement ; 'basse', une
# revente basse ; 'cote', votre estimation, gardée six ans.
def AUTO(*k):
    def f(st):
        from datetime import date
        D = lambda *d: (date(*d) - date(1970, 1, 1)).days
        W = {'cash': True, 'cr': {'ap': 400000, 'r': 6.42, 'n': 48, 'avg': True}, 'loa': {'f': 300000, 'a': 28900, 'n': 37, 'o': 1290000, 'km': 12000}, 'lld': {'f': 200000, 'a': 31900, 'n': 37, 'km': 15000, 'svc': 40000}}
        c = {'id': 'cA', 'name': 'Citadine', 'v': 2400000, 'occ': False, 'km': 14000, 'k': {q: W[q] for q in (('loa', 'lld') if 'louer' in k else ('cash', 'cr') if 'payer' in k else W)}}
        l = {'id': 'lA', 'kind': 'loa', 'name': 'Familiale', 'i': D(2025, 3, 20), 'f': 400000, 'a': 38900, 'n': 49, 'o': 1650000, 'km': 15000, 'v': 3400000, 'occ': False, 'k0': 15, 'odo': [{'i': D(2025, 9, 10), 'k': 9800}, {'i': D(2026, 12, 1), 'k': 33400}], 'rule': ''}
        if 'sous' in k: l.update(dep=60000, fee=30000, odo=[{'i': D(2025, 9, 10), 'k': 6100}, {'i': D(2026, 12, 1), 'k': 22900}])
        if 'tard' in k: l.update(i=D(2027, 2, 10), odo=[])
        if 'lld' in k: l.update(kind='lld', name='', odo=[])
        if 'fini' in k or 'rendue' in k or 'achetee' in k: l.update(i=D(2022, 10, 20), odo=[{'i': D(2026, 11, 10), 'k': 60100}])
        for q in ('o', 'v') if 'lld' in k else ('km', 'o', 'v') if 'nu' in k else (): l.pop(q)
        if 'lie' in k: l['rule'] = 'lv'; a = D(2025, 3, 21); st['monthly'].append({'id': 'lv', 'day': 20, 'amount': -38900, 'label': 'LOA Familiale', 'on': False, 'from': a, 'dest': '', 'destFrom': a, 'every': 1, 'mk': 0, 'abo': False, 'per': [{'from': a, 'to': D(2026, 10, 20) if 'fini' in k else D(2029, 3, 20), 'day': 20, 'every': 1, 'mk': 0}]})
        if 'rendue' in k: l['out'] = {'i': D(2026, 11, 21), 'how': 'back'}
        if 'achetee' in k: l['out'] = {'i': D(2026, 11, 21), 'how': 'buy', 'p': 1650000, 'g': 'gV'}; st.setdefault('goods', []).append({'id': 'gV', 'kind': 'car', 'name': 'Familiale', 'i': D(2026, 11, 21), 'v': 1650000, 'part': 100, 'loss': 15, 'est': [{'i': D(2026, 11, 21), 'v': 1670000}]}); st['settings']['biens'] = True
        if 'signe' in k: c['sg'] = {'k': 'loa', 'id': 'lA'}
        if 'basse' in k: c['res'] = {'n': 37, 'v': 900000}
        if 'cote' in k: c.update(res={'n': 72, 'v': 1150000}, H=72)
        st['car'] = {'C': [] if 'seul' in k else [c], 'L': [] if 'cmp' in k else [l]}; st['settings']['car'] = True
    return f
# projet chez soi : Noël en cours, et une saisie de ce midi où 160 € sont sortis (un cadeau pas encore noté)
def NOEL(s):
  L = s['log'][-1]; n = json.loads(json.dumps(L)); d = 20795
  for k in ('exc', 'ex', 'note', 'ok'): n.pop(k, None)
  for b in n['banks']: b['before'] = b['after']
  n['banks'][0]['after'] -= 16000; n.update(i=d, at=1796727600000, before=L['after'], after=L['after'] - 16000, done=[], late=[], early=[]); n['pass'] = []
  s['log'].append(n); s['banks'][0]['balance'] = n['banks'][0]['after']; s['anchor'] = d
  s['trips'] = [{'id': 'tn', 'name': 'Noël', 'ico': '🎄', 'start': d - 7, 'end': d + 18, 'budget': 25000}]; s['extras'] = [e for e in s['extras'] if not e.get('trip')]
# « Sur mesure » : Noël du 1er au 12 déc., 400 €, une saisie par jour depuis le 5 ; 15 € par jour pour vivre, 140 € de cadeaux débités le 6, répartis
FETE = {'life': 'own', 'big': 'split', 'real': 1, 'per': 1500}
def MESURE(adv=FETE, **k):
  def f(s):
    L = s['log'][-1]; s['trips'] = [dict({'id': 'tn', 'name': 'Noël', 'ico': '🎄', 'start': 20788, 'end': 20799, 'budget': 40000}, **({'adv': adv} if adv else {}), **k)]; s['yrSeen'] = 2026
    s['extras'] = [e for e in s['extras'] if not e.get('trip')] + [{'id': 'xc', 'i': 20793, 'amount': -14000, 'label': 'Cadeaux', 'trip': 'tn', 'dest': ''}]
    for d, out, at in [(20793, 15200, 1796583600000), (20794, 1900, 1796670000000), (20795, 600, 1796727600000)]:
      n = {'i': d, 'at': at, 'est': L['after'], 'dly': 1400, 'banks': [{'name': b['name'], 'before': b['after'], 'after': b['after'] - (0 if j else out)} for j, b in enumerate(L['banks'])], 'done': [], 'late': [], 'early': [], 'adj': 0, 'pass': [{'l': 'Cadeaux', 'a': -14000, 'k': 'exceptionnel', 'x': 'xc'}] if d == 20793 else [], 'before': L['after'], 'after': L['after'] - out}
      s['log'].append(n); L = n
    s['banks'][0]['balance'] = L['banks'][0]['after']; s['anchor'] = 20795
  return f
MES = lambda adv=FETE, **k: [('etat', MESURE(adv, **k))]
TR = lambda adv=FETE, **k: MES(adv, **k) + [A('openTrip', 'tn')]
FINI = dict(start=20786, end=20794)  # terminé hier, une saisie depuis
# Récap d'un projet (4.3.47), sur les données du mode test : des jours vécus par le moteur depuis le 28 nov., une saisie chaque soir jusqu'à fin.
# RECAP() : Lisbonne, du 2 au 6 déc., terminé depuis deux jours ; 'noe' : un projet chez soi ; 'long' : dix semaines de travaux ; 'un' : une journée.
# seen=0 : récap jamais montré ; plus : d'autres dépenses ; le reste change le projet (budget, dates, adv)
RDATA = {
  'lis': (dict(name='Lisbonne', start='2026-12-02', end='2026-12-06', budget=700), [['2026-11-18', 128, "Billets d'avion"], ['2026-12-02', 246, 'Hôtel'], ['2026-12-03', 24, 'Musée'], ['2026-12-04', 52, 'Restaurant'], ['2026-12-06', 35, 'Souvenirs']]),
  'noe': (dict(name='Noël en avance', ico='🎄', start='2026-11-21', end='2026-12-06', budget=300, home=1), [['2026-11-22', 34, 'Décoration'], ['2026-11-25', 62, 'Cadeau A'], ['2026-12-01', 48, 'Cadeau B'], ['2026-12-05', 29, 'Livres'], ['2026-12-06', 71, 'Repas']]),
  'long': (dict(name='Travaux de la salle de bain', ico='🛠️', start='2026-09-28', end='2026-12-04', budget=15000, home=1), [['2026-09-29', 3800, 'Acompte plombier'], ['2026-10-12', 1245, 'Carrelage'], ['2026-10-27', 569, 'Robinetterie'], ['2026-11-12', 890, 'Douche'], ['2026-11-21', 6100, 'Solde plombier'], ['2026-12-01', 78, 'Miroir'], ['2026-12-02', -90, 'Remboursement robinet']]),
  'rien': (dict(name='Trois jours au calme', ico='🛋️', start='2026-12-03', end='2026-12-05', budget=100, home=1), []),
  'un': (dict(name='Mariage à Tours', ico='💍', start='2026-12-05', end='2026-12-05', budget=260), [['2026-11-14', 95, 'Costume'], ['2026-12-05', 60, 'Cadeau commun']]),
}
RJS = """process.env.TZ = 'Europe/Paris'; const E = require('./src/calc/engine.js'), o = JSON.parse(process.argv[1]), D = E.toDay, c = x => Math.round(x * 100), a = D('2026-11-28'), z = D(o.fin), bal = {};
let s = E.demo(a); s.trips.push(...o.trips.map(t => Object.assign(t, { start: D(t.start), end: D(t.end), budget: c(t.budget) }))); s.banks.forEach(b => { if (b.kind !== 'wallet') bal[b.id] = b.balance; });
const X = o.ops.map((e, k) => ({ id: 'op' + k, i: D(e[0]), amount: -c(e[1]), label: e[2], trip: e[3], dest: '' }));
X.filter(e => e.i < a).forEach(e => { const k = s.log.findIndex(l => !l.err && l.after != null && l.i >= e.i); s = E.tripPut(s, e, k < 0 ? -1 : k, null); });
for (let i = a, n = 0; i <= z; i++, n++) { s.extras.push(...X.filter(e => e.i === i)); E.ops(s, i - 1, i).forEach(p => { if (p.kind !== 'voyage' && p.amount) bal.b1 += p.amount; }); bal.b1 -= c([13, 18, 9, 16, 22.54, 30.22, 19.55, 42.99, 26.1, 12.18, 15][n % 11]); s = E.update(s, i, Object.assign({}, bal), [], [], null, i * 864e5 + 72e6); }
s.extras.push(...X.filter(e => e.i > z)); Object.assign(s, { yrSeen: 2026 }); Object.assign(s.settings, { guide: false, tour: 1, swipe: 1 }); s.invest.wrapSeen = 99999; process.stdout.write(JSON.stringify(s));"""
# La dépense réelle par jour (4.4.9.5) : le cas de test/reel.js, sa dernière mise à jour hier soir ; o : ses variantes, per : la période choisie
LJS = "process.env.TZ = 'Europe/Paris'; const E = require('./src/calc/engine.js'), X = require('./test/reel.js').outils(E); let S; const H = require('./src/calc/history.js')(E, () => S, () => X.D(29), { now: () => X.ts(X.D(29), 22) }); S = X.cas(Object.assign({ dec: 22 }, JSON.parse(process.argv[1]))); E.tripUsed(S, H.tripUse()); S.trips.forEach(x => { x.seen = 1; }); S.yrSeen = 2026; Object.assign(S.settings, { guide: false, tour: 1, swipe: 1 }); process.stdout.write(JSON.stringify(S));"
def REEL(**o):
    def f(st): st.clear(); st.update(json.loads(subprocess.check_output(['node', '-e', LJS, json.dumps(o)], cwd=ROOT, text=True))); st['settings'].update({'paceD': o['per']} if 'per' in o else {})
    return f
# Dépense étalée (4.3.57), sur les données du mode test : ETAL([jour après le 8 déc., heure, dépensé]…, spr=[montant, jours, nom, combien de mises à jour avant la dernière])
EJS = """process.env.TZ = 'Europe/Paris'; const E = require('./src/calc/engine.js'), o = JSON.parse(process.argv[1]), t = E.toDay('2026-12-08'); let s = E.demo(t); const b = s.banks.filter(E.counted)[0].id;
for (const [k, h, out] of o.L) { const d = t + k, ops = E.ops(s, s.anchor, d).reduce((a, x) => a + (x.kind === 'voyage' ? 0 : x.amount), 0); s = E.update(s, d, { [b]: s.banks.find(x => x.id === b).balance + ops - out }, [], [], null, d * 864e5 + (h - 1) * 36e5); }
if (o.spr) { const l = s.log[s.log.length - 1 - (o.spr[3] || 0)]; s.spr = [{ id: 'c1', i: l.i, a: o.spr[0], n: o.spr[1], at: l.at, l: o.spr[2] }]; }
Object.assign(s, { yrSeen: 2026 }); Object.assign(s.settings, { guide: false, tour: 1, swipe: 1, etale: true }); s.invest.wrapSeen = 99999; process.stdout.write(JSON.stringify(s));"""
def ETAL(*L, spr=None, att=None, fete=None, **o):
    def f(st): st.clear(); st.update(json.loads(subprocess.check_output(['node', '-e', EJS, json.dumps({'L': L, 'spr': spr})], cwd=ROOT, text=True))); st['settings'].update(o); st.update({'trips': st.get('trips', []) + [{'id': 'fe', 'name': fete, 'ico': '🎁', 'start': 20793, 'end': 20796, 'budget': 16000}]} if fete else {}); st.update({'sprW': [dict({'id': 'w%d' % k, 'i': 20795 + d, 'a': a, 'n': 7, 't': 1796730000000}, **({'l': l} if l else {})) for k, (d, a, l) in enumerate(att)]} if att else {})
    return f
def RECAP(k='lis', seen=1, fin='2026-12-07', plus=(), **tr):
    t, ops = RDATA[k]; ops = [e + ['tp'] for e in ops + list(plus)]; L = [dict(t, id='tp', **({'seen': 20794} if seen else {}))]; L[0].update(tr)
    if k == 'noe': L.append(dict(id='tq', name='Anniversaire', ico='🎂', start='2026-10-17', end='2026-10-17', budget=120, home=1)); ops.append(['2026-10-17', 86, 'Gâteau', 'tq'])
    def f(st): st.clear(); st.update(json.loads(subprocess.check_output(['node', '-e', RJS, json.dumps({'trips': L, 'ops': ops, 'fin': fin})], cwd=ROOT, text=True)))
    return f
RC = lambda *a, **k: [('etat', RECAP(*a, **k)), A('openTrip', 'tp')]
VP = [A('vpOpen'), ('w', '#vp-c[width]')]  # la feuille « Partager l'animation », son aperçu dessiné
# ANNEE() : l'année entière de test/annee-etat.js (fictive), vue le 8 déc., pour « Votre année » ; o : from (suivi commencé en route), trips (les projets gardés, par
# rang) ; f : une retouche de l'état. YA(n) : le récap ouvert à la carte n
AJS = """process.env.TZ = 'Europe/Paris'; const E = require('./src/calc/engine.js'), t = E.toDay('2026-12-08'), S = require('./test/annee-etat.js')(E, t, JSON.parse(process.argv[1]));
E.tripUsed(S, require('./src/calc/history.js')(E, () => S, () => t, { now: () => new Date('2026-12-08T14:30:00').getTime() }).tripUse()); process.stdout.write(JSON.stringify(S));"""
AN = {}
def ANNEE(f=None, **o):
    def g(st):
        k = json.dumps(o)
        if k not in AN: AN[k] = subprocess.check_output(['node', '-e', AJS, k], cwd=ROOT, text=True)
        st.clear(); st.update(json.loads(AN[k])); f and f(st)
    return g
def INVITE(st): st.update(yrSeen=0); [tr.update(seen=1) for tr in st['trips']]  # le récap d'un projet tout juste fini passerait devant
def RACC(st):  # Budget › Fonctionnalités : toutes les cartes (biens, trois logements loués, une voiture en LOA, trois poches, une dépense étalée, un voyage terminé, les fonctions coupées au départ) ; celles de la Bourse attendent les cours : RACB
    RICHE(st); BIENS()(st); X = json.loads(STATE); LOUE()(X); st['goods'] += X['goods']; st['loans'] += X['loans']; st['loc'] = X['loc']; AUTO()(st); st['settings'].update(ticket=True, etale=True, xray=True, age=True, cible=True, loc=True, tmi=30); L = st['log'][-1]; st['spr'] = [{'id': 'p1', 'i': L['i'] - 2, 'a': 4200, 'n': 7, 'l': 'Courses', 'at': L['at']}]
    st['trips'].append({'id': 'tl', 'name': 'Lille', 'ico': '🚄', 'start': 20782, 'end': 20785, 'budget': 30000, 'seen': 20786}); st['extras'] += [{'id': 'xl%d' % k, 'i': i, 'amount': -a, 'label': l, 'trip': 'tl', 'dest': ''} for k, (i, a, l) in enumerate([(20776, 5800, 'Train'), (20782, 7400, 'Chambre'), (20784, 3150, 'Restaurant')])]
    st['settings']['gd'] = {'poche': 1, 'projet': 1}; st['pots'] = [{'id': 'v1', 'name': 'Vélo électrique pliant et léger', 'ico': '', 'a': 89000, 'at': L['i'] - 9, 'sav': 'l1', 'log': [{'i': L['i'] - 9, 'a': 31000, 's': 'l1'}]}, {'id': 'v2', 'name': 'Casque', 'ico': '', 'a': 6000, 'at': L['i'] - 5, 'sav': 'l1', 'log': [{'i': L['i'] - 5, 'a': 6000, 's': 'l1'}]}, {'id': 'v3', 'name': 'Canapé', 'ico': '', 'a': 9900000, 'at': L['i'] - 2, 'sav': 'l1', 'log': []}]
def NEUF(st):  # un compte et une seule mise à jour, rien d'autre : toutes les cartes de Budget sont là, vides ; les fonctions BETA allumées
    L = st['log'][-1]; st.update(monthly=[], extras=[], trips=[], savings=[], moves=[], projects=[], recv=[], pend=[], spr=[], goods=[], loans=[], sit=None); st.pop('collect', None); st['invest'].update(holdings=[], accounts=[]); st['pay'].update(list=[], salary=0, status=''); st['daily'].update(on=False)
    st['log'] = [{k: v for k, v in L.items() if k != 'pass'} | {'done': [], 'late': [], 'early': []}]; st['settings'].update(ticket=True, xray=True, age=True, cible=True, etale=True, loc=True, car=True)
def RACO(st): RACC(st); st['settings'].update({k: False for k in ['ticket', 'xray', 'age', 'cible', 'etale', 'annee', 'wrap', 'bilan', 'cascade', 'dort', 'chute', 'envies', 'biens', 'loc', 'car', 'flux', 'abos', 'compare']})  # toutes les fonctions à interrupteur coupées : leurs cartes ne sont plus là
RACB = lambda f=RACC: [('etat', f), A('tab', 'invest'), A('tab', 'budget')]
def SANS_EPARGNE(st): st.update(savings=[], moves=[], projects=[]); st['invest'].update(holdings=[]); st['monthly'] = [m for m in st['monthly'] if not m.get('dest')]
def RIEN(st): SANS_EPARGNE(st); st.update(log=[], history=[], trips=[], extras=[])
CACHE = lambda st: st['settings'].update(hidden=True)
YA = lambda n, f=None, **o: [('etat', ANNEE(f, **o)), A('tab', 'invest'), A('yrOpen', '2026')] + [A('wrapGo', '1')] * n
# Carte à débit différé (fictive) : suivie depuis la mise à jour du 5 déc., débitée à la fin du mois ; 182,40 € au départ, quatre achats notés, un prévu vendredi
def CARTE(st, **k):
    O = lambda n, i, a, l, x=0, **z: dict({'id': 'c%d' % n, 'i': i, 'at': i * 86400000 + 43200000, 'a': a, 'l': l, 'x': x, 'k': 24323}, **z)
    st['settings']['carte'] = True
    st['card'] = dict({'day': 31, 'cut': 0, 'bank': 'b1', 'from': 20792, 'at': 1796493600000, 'b0': 227000, 'paid': {}, 'ops': [O(0, 20792, 18240, 'Déjà sur la carte', 1, init=1), O(1, 20793, 2350, 'Supermarché'), O(2, 20794, 640, 'Boulangerie'), O(3, 20794, 4500, 'Cadeau', 1), O(4, 20795, 1180, ''), O(5, 20798, 3500, 'Restaurant')]}, **k)
CDT = [('etat', CARTE)]
# Chaque mois : loyer en retard, échéance reportée de deux mois, dernière échéance, arrêt prévu plus tard, trois le même jour, une rentrée, jours ouvrés
def CMOIS(st):
    st['settings']['workdays'] = True; st['over'].update({'m6@24323': {'i': 20793, 'late': 20792}, 'mq@24320': {'i': 20806}})
    P = lambda k, to: next(m.update(on=False, per=[{'from': 0, 'to': to, 'day': m['day'], 'every': 1, 'mk': 0}]) for m in st['monthly'] if m['id'] == k)
    P('m8', 20803); P('m9', 20868); st['monthly'] += [{'id': 'z%d' % n, 'day': 12, 'amount': a, 'label': l, 'on': True, 'from': 20454} for n, (l, a) in enumerate([('Cantine du mois et garderie du soir', -9400), ('Eau', -2100), ('Bourse d\'études', 30000)])]
VU = lambda f: lambda s: (f(s), [t.update(seen=1) for t in s['trips']])  # récaps déjà montrés : la scène teste l'accueil, pas leur ouverture
def CARTE10(st):  # débit le 10, achats du mois d'avant : deux débits attendent
    CARTE(st, day=10, cut=31); [o.update(k=24324) for o in st['card']['ops'][1:]]
def CDPREV(st):  # quotidien déjà retiré du reste à vivre (Composer), achats comptés jusqu'au 25, un week-end les 12 et 13
    CARTE(st, cut=25); st['settings']['mix'] = {'q': True}; st['trips'].append({'id': 'wk', 'name': 'Week-end à Lyon', 'start': 20799, 'end': 20800, 'budget': 16000, 'use': {}})
PREV = lambda d, a: [A('buyNew'), A('formSet', 'x', k='day'), ('f', '#buy-d', d), ('f', '#buy-a', a)]
RET = [A('buyNew'), A('buyKind', 'c'), ('f', '#buy-a', '100'), A('formSet', 'd', k='day')]  # un retrait prévu demain
BD = lambda *k: [('etat', BIENS(*k)), A('tab', 'savings')]
BW = lambda t: [A('tab', 'savings'), A('bwOpen'), A('bwPick', t)]
LO = lambda v='', *k: [('etat', LOUE(*k)), A('locOpen', v)]
LOA = lambda k: [('etat', lambda st: st['settings'].update(loc=True))] if k else []  # l'option allumée, rien de loué
# le guide, écran par écran : un nouveau logement et son prêt ; own : à qui il est ; LG(n) s'arrête au n-ième écran
def LG(n, own='me', ty='vide', acc='cur', **o):
    W = lambda k, v: A('lwSet', v, k=k); F = lambda k, v: ('f', '#bw-' + k, v); co = own not in ('me', 'few')
    S = [[], [F('G-name', 'Studio de la gare'), F('G-v', '96000'), F('G-i', '2022-05-10'), F('G-fee', '7800'), ('ch', '#bw-zone', 'ara'), ('js', 'new Promise(r => setTimeout(r, 300))')],
         [W('own', 'co' if co else own)] + ([F('R-part', '50')] if own == 'few' else [F('R-cn', 'SCI de la gare'), F('R-cp', '60'), W('ct', own)] if co else []), [F('L-0-a', '80000'), F('L-0-r', '1,8'), F('L-0-n', '20'), F('L-0-i', '2022-06-05'), F('D-ins', '12')],
         [W('ty', ty), F('R-r', '610'), F('R-c', '40')], [F('R-tf', '780'), F('R-as', '95'), F('R-cop', '820')], [W('acc', acc)]] + ([] if own == 'is' else [[A('lwTmi', '30')]])
    return LOA(1) + [A('tab', 'savings'), A('lwOpen')] + [x for p in S[:n] for x in p + [A('bwNext')]]
AU = lambda v='', *k: [('etat', AUTO(*k)), A('carOpen', v)]
CARO = [('etat', lambda s: s['settings'].update(car=True))]  # l'option allumée, aucune voiture
# le guide de la voiture, écran par écran : comparer ('cmp'), ou suivre une location ('own') ; CG(n) s'arrête au n-ième écran, vide
def CG(n, v='cmp'):
    F = lambda *L: [('f', '#bw-' + k, x) for k, x in L]
    S = {'cmp': [F(('C-name', 'Citadine'), ('C-v', '24000'), ('C-km', '14000')), [], F(('cr-ap', '4000')), F(('loa-f', '3000'), ('loa-a', '289'), ('loa-n', '37'), ('loa-o', '12900'), ('loa-km', '12000')), F(('lld-f', '2000'), ('lld-a', '319'), ('lld-n', '37'), ('lld-km', '15000'))],
         'own': [F(('C-name', 'Familiale'), ('C-v', '34000')), F(('loa-f', '4000'), ('loa-a', '389'), ('loa-n', '49'), ('loa-o', '16500'), ('loa-km', '15000')), F(('F-i', '2025-03-20'), ('F-k0', '15'), ('F-k', '33400'))]}[v]
    return CARO + [A('tab', 'savings'), A('cgOpen')] + ([A('cgSet', v, k='mode')] if n else []) + [x for p in S[:max(0, n - 1)] for x in p + [A('bwNext')]]
CGL = [('f', '#bw-lld-a', '319'), ('f', '#bw-lld-n', '37'), ('f', '#bw-lld-km', '15000')]
CGT = CG(3, 'own') + [('f', '#bw-F-i', '2027-02-10'), ('ch', '#bw-F-i', '2027-02-10')]  # livrée plus tard
def LOYER(st): st['settings'].update(car=True); st['monthly'].append({'id': 'zv', 'day': 20, 'amount': -38900, 'label': 'Prélèvement auto', 'on': True, 'from': 20168})  # le loyer déjà noté dans Chaque mois
CGR = [('etat', LOYER)] + CG(4, 'own')[1:]
CSL = lambda k, v: ('js', "(() => { const e = document.getElementById('ca-r-%s'); e.value = %d; ['input', 'change'].forEach(t => e.dispatchEvent(new Event(t, { bubbles: true }))); })()" % (k, v))  # un curseur glissé, puis lâché
BWG = BW('home') + [('f', '#bw-G-v', '186000'), ('f', '#bw-G-i', '2021-06-14'), ('f', '#bw-G-fee', '14600'), ('ch', '#bw-zone', 'ara'), ('js', 'new Promise(r => setTimeout(r, 300))')]
BWP = lambda a, r, n, i, ins='': [('f', '#bw-L-0-a', a), ('f', '#bw-L-0-r', r), ('f', '#bw-L-0-n', n), ('f', '#bw-L-0-i', i)] + ([('f', '#bw-D-ins', ins)] if ins else [])
BWL = BWG + [A('bwNext')] + BWP('170000', '1,55', '25', '2021-08-05', '42,50')
CH = lambda k, v='', val='', chk=None: ('chs', k, v, val, chk)
PLAY = [('js', "sessionStorage.setItem('canal', 'play')")]  # la copie du Play Store
PRE = ('js', "sessionStorage.setItem('pre', '1'); sessionStorage.setItem('eb', '1')")

# Glisser une échéance d'À venir de dx pixels (droite : passée, gauche : plus tard) ; up=False : le doigt encore posé
SW = lambda dx, up=True: ('js', """(() => { const l = document.querySelector('#c-list .row[data-a=editOp]'); l.scrollIntoView({ block: 'center' }); const r = l.getBoundingClientRect(), y = r.y + 24, go = (t, x) => (document.elementFromPoint(200, y) || document.body).dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, clientX: x, clientY: y }));
  go('pointerdown', 200); [.3, .6, 1].forEach(f => go('pointermove', 200 + %d * f)); if (%d) go('pointerup', 200 + %d); })()""" % (dx, up, dx))
def TARD(st): RICHE(st); st['notif'].update(hour=8)  # la notification à 8 h, les mises à jour vers 21 h
# Dates marquantes : des soldes suivis depuis le 1er juillet ; un travail le 20 septembre, un vélo le 25 novembre (trop récent pour comparer)
def DATES(*L):
    def f(st): HAB()(st); st['settings']['marks'] = True; st['marks'] = [x for x in [{'id': 'k1', 'i': 20716, 'l': 'Nouveau travail'}, {'id': 'k2', 'i': 20782, 'l': 'Vélo'}, {'id': 'k3', 'i': 20200, 'l': 'Déménagement'}] if x['id'] in L]
    return [('etat', f), A('view', 'patri')]
def RI(k, lu=0):  # reprendre le passé : écran de choix, puis (lu) ce que le faux Claude a recopié
  return [A('tab', 'settings'), A('sub', 'data'), A('riOpen'), A('riKind', k), ('f', '#ri-t', 'Lignes fictives collées pour le golden')] + ([A('riGo'), ('js', 'new Promise(r => setTimeout(r, 300))')] if lu else [])
def BK(last=0, **k):  # Drive relié ; last : jours depuis la dernière copie
  x = dict(on=True, name='solde-sauvegardes.solde', where='drive', code=True, last=int(NOW.timestamp() * 1000) - last * 86400000 - 19000000, n=12, **{'from': '2026-10-18'}, err='', errAt=int(NOW.timestamp() * 1000)); x.update(k)
  return [('js', "sessionStorage.setItem('bk', " + json.dumps(json.dumps(x)) + ")")]
# accès à Internet : l'état du choix (NT : « tout », « attend », ou les services coupés), puis l'app relancée
NT = lambda etat, f=lambda s: None: [('js', "sessionStorage.setItem('net', '" + json.dumps({'set': True, 'at': int(NOW.timestamp() * 1000), 'etat': etat, 'vu': {'cours': int(NOW.timestamp() * 1000) - 240000, 'drive': int(NOW.timestamp() * 1000) - 9e7}}) + "')"), ('etat', f)]
AIK = lambda s: s['settings'].update(ai=True, aiBourse=True)
BKF = SET('data') + [('fichier', '[data-ch=file]', 'test/sauvegarde/exemple.solde'), ('w', '#bk-o')]
SIT = [('etat', lambda s: s.update(sit={'ch': {'vie': 1200, 'pay': 210000}, 'add': [{'id': 'n1', 'l': 'Assurance habitation', 'a': -1800}, {'id': 'n2', 'l': 'Loyer en plus', 'a': -23000}], 'cost': 160000}))]
# mesurer entre deux jours : appui long sur une courbe à f0 de sa largeur, puis glisser jusqu'à f1 ; levé : le doigt se relève
MES2 = lambda id, f0, f1, leve=True: ('mesure', id, f0, f1, leve)
HM = SET('hist') + [MES2('hist', .3, .95)]
SCENES = [
  # 4.3.40 : calculer dans un montant, glisser une échéance, la notification au bon moment, dates marquantes, racheter pour voir
  ('calcul', [('etat', lambda s: s['settings'].update(calcBar=True)), A('newExtra'), ('f', '#f-amount', '100+49,90')]), ('calcul-suspens', [('etat', lambda s: s['settings'].update(calcBar=True)), A('newExtra'), ('f', '#f-amount', '100+')]), ('calcul-impossible', [('etat', lambda s: s['settings'].update(calcBar=True)), A('newExtra'), ('f', '#f-amount', '5/0')]), ('calcul-garde', [('etat', lambda s: s['settings'].update(calcBar=True)), A('newExtra'), ('f', '#f-amount', '100+49,90'), ('c', '#calc .cl-r')]), ('calcul-sans-touches', [A('newExtra'), ('f', '#f-amount', '100+49,90')]),
  ('glisser-indice', [('etat', lambda s: s['settings'].pop('swipe'))]), ('glisser-tirer', [SW(70, False)]), ('glisser-passee', [SW(190)]), ('glisser-pas-encore', [SW(190), SW(190)]), ('glisser-plus-tard', [SW(-150)]), ('glisser-reportee', [SW(-150), ('c', '[data-a=swLater]')]), ('glisser-passee-maj', [SW(190), A('openUpdate')]),
  ('heure', [('etat', TARD)] + SET('hour')), ('heure-trop-tot', SET('hour')), ('heure-carte', [('etat', TARD)]), ('heure-oui', [('etat', TARD), A('hourGo')]), ('heure-non', [('etat', TARD), A('hourKeep')]), ('heure-reglages', [('etat', TARD)] + SET('notif')),
  ('dates', DATES('k1')), ('dates-aucune', DATES()), ('dates-recente', DATES('k1', 'k2')), ('dates-avant-suivi', DATES('k3') + [A('patriR', 'all')]), ('dates-masque', DATES('k1') + [A('hide')]), ('dates-feuille', DATES('k1', 'k2') + [A('dqOpen', 'k1')]), ('dates-feuille-recente', DATES('k1', 'k2') + [A('dqOpen', 'k2')]), ('dates-feuille-avant', DATES('k3') + [A('dqOpen', 'k3')]), ('dates-nouvelle', DATES() + [A('dqOpen')]), ('dates-sans-nom', DATES() + [A('dqOpen'), A('dqSave')]),
  ('racheter', FI(0, A('raOpen', '0'))), ('racheter-glisser', FI(1, A('raOpen', '1'), ('js', "(() => { const e = document.getElementById('ra-r'); e.value = 700; e.dispatchEvent(new Event('input', { bubbles: true })); })()"))), ('racheter-dollars', FI(2, A('raOpen', '2'))), ('racheter-retour', FI(0, A('raOpen', '0'), A('raBack'))), ('racheter-noter', FI(1, A('raOpen', '1'), A('raNote'))),
  ('carte-accueil', CDT), ('carte-accueil-masque', CDT + [A('hide')]), ('carte-page', CDT + [A('view', 'carte')]), ('carte-deux-debits', [('etat', CARTE10)]), ('carte-debit', [('etat', VU(CARTE)), ('jour', 2026, 12, 31)]), ('carte-oubli', CDT + [('jour', 2027, 1, 14)]),
  ('carte-noter', CDT + [A('buyNew')]), ('carte-noter-demain', CDT + [A('buyNew'), A('formSet', 'd', k='day')]), ('carte-noter-janvier', CDT + [A('buyNew'), A('formSet', 'x', k='day'), ('f', '#buy-d', '2027-01-04')]), ('carte-corriger', CDT + [A('buyEdit', 'c3')]),
  ('carte-retrait', CDT + RET), ('carte-retrait-ecrit', CDT + [A('buyNew'), A('formSet', 'd', k='day'), ('f', '#buy-a', '100'), ('f', '[data-in=form][data-v=label]', 'retrait')]), ('carte-retrait-accueil', CDT + RET + [A('buySave')]), ('carte-retrait-page', CDT + RET + [A('buySave'), A('view', 'carte')]), ('carte-retrait-maj', CDT + RET + [A('buySave'), A('openUpdate')]),
  ('carte-rav-apres', [('etat', CDPREV)] + PREV('2026-12-28', '30') + [A('buySave'), A('ravOpen')]), ('carte-mix-apres', [('etat', CDPREV)] + PREV('2026-12-28', '30') + [A('buySave'), A('mixOpen')]),
  # un achat prévu que le reste à vivre ne paie pas : un voyage ce jour-là, le quotidien déjà retiré (Composer), le débit suivant
  ('carte-prevu-voyage', [('etat', CDPREV)] + PREV('2026-12-12', '45')), ('carte-prevu-quotidien', [('etat', CDPREV)] + PREV('2026-12-11', '20')), ('carte-prevu-depasse', [('etat', CDPREV)] + PREV('2026-12-11', '150')),
  ('carte-prevu-apres', [('etat', CDPREV)] + PREV('2026-12-28', '30')), ('carte-accueil-apres', [('etat', CDPREV)] + PREV('2026-12-28', '30') + [A('buySave')]), ('carte-page-apres', [('etat', CDPREV)] + PREV('2026-12-28', '30') + [A('buySave'), A('view', 'carte')]), ('carte-total', CDT + [A('cardTot', '24323')]),
  ('carte-activer', [A('cardSetOpen')]), ('carte-activer-le-5', [A('cardSetOpen'), A('formSet', 'x', k='m'), A('formSet', 'e', k='c')]), ('carte-regler', CDT + [A('cardSetOpen')]), ('carte-arreter', CDT + [A('cardSetOpen'), A('formSet', '1', k='stop')]),
  ('carte-semaine', CDT + [('c', '[data-a=weekOpen]')]), ('carte-budget', CDT + [A('tab', 'budget')]), ('carte-rav', CDT + [A('ravOpen')]), ('carte-mix', CDT + [A('mixOpen')]), ('carte-maj', CDT + [A('openUpdate')]), ('carte-ticket', CDT + [A('view', 'recap')]), ('carte-visite', CDT + [A('guideStart', 'carte')]),
] + [('carte-reglages-' + s, CDT + SET(s)) for s in ['daily', 'notif', 'options', 'hist', 'trips', 'help']] + [
  ('feuille-mesure', HM), ('feuille-mesure-tout', SET('hist') + [A('histRange', 'all'), MES2('hist', .05, .9), A('msAll')]), ('feuille-mesure-masque', [A('hide')] + HM), ('feuille-mesure-projet', MES() + HM), ('reglages-hist-mesure', HM + [A('close')]), ('reglages-hist-mesure-pct', SET('hist') + [CH('histPct', chk=True), MES2('hist', .3, .95), A('close')]),
  ('mesure-en-cours', [A('tab', 'invest'), A('openDetail', '0'), MES2('ln', .2, .6, False)]), ('mesure-ligne', [A('tab', 'invest'), A('openDetail', '0'), MES2('ln', .2, .9)]), ('mesure-portefeuille', [A('tab', 'invest'), MES2('pf', .2, .9)]), ('mesure-compte', [A('tab', 'invest'), ('c', '[data-a=openAcct]'), MES2('ac', .2, .9)]),
  ('mesure-patrimoine', [A('view', 'patri'), MES2('pt', .3, .95)]), ('mesure-patrimoine-part', [A('view', 'patri'), A('ptIso', 'liv'), MES2('pti', .2, .9)]), ('mesure-epargne', [A('tab', 'savings'), MES2('sv', .3, .7)]), ('mesure-livret', [A('tab', 'savings'), A('openSaving', '0'), MES2('sv', .3, .95)]),
  ('mesure-cycles', [('etat', RICHE), A('view', 'cmp'), MES2('cmp', .1, .5)]), ('mesure-banque', SET('hist') + [A('histBank', 'LCL'), MES2('hbank', .2, .9)]),
  ('acces-page', NT('') + BK(1) + SET('net')), ('acces-un-coupe', NT('change,insee') + SET('net')), ('acces-tout-coupe', NT('tout') + SET('net')), ('acces-prevenu', NT('') + SET('net') + [CH('netAll', chk=True)]), ('acces-choix', NT('attend')),
  ('acces-choix-utile', NT('attend') + [A('netPick', 'use'), A('netGo')]), ('acces-choix-vide', NT('attend') + [A('netGo')]), ('acces-reglages', NT('tout') + [A('tab', 'settings')]), ('acces-bourse', NT('cours') + [A('tab', 'invest')]),
  ('acces-bourse-permis', NT('tout') + [A('tab', 'invest'), A('netCours')]), ('acces-patrimoine', NT('cours') + [A('view', 'patri')]), ('acces-blocs', NT('cours') + [A('view', 'blocs')]), ('acces-epargne', NT('cours') + [A('tab', 'savings')]),
  ('acces-bilan', NT('cours') + [A('view', 'rapport')]), ('acces-budget', NT('cours') + [A('tab', 'budget')]), ('acces-ia', NT('tout', AIK) + SET('ai')), ('acces-donnees', NT('tout') + SET('data')), ('acces-journal', NT('tout') + SET('log')),
  ('play-journal', PLAY + SET('log')), ('play-acces', PLAY + NT('') + SET('net')), ('play-choix', PLAY + NT('attend')), ('play-aide', PLAY + SET('help') + [A('helpOpen', 'f:auth')]),
  ('acces-options', NT('tout') + SET('options')), ('acces-notif', NT('cours') + SET('notif')),
  ('drive-relier', SET('data') + [A('dvNew')]), ('drive-relie', SET('data') + [A('dvNew'), ('f', '#bk-c', 'bon code'), A('dvGo'), ('js', 'new Promise(r => setTimeout(r, 300))')]), ('drive-code-court', SET('data') + [A('dvNew'), ('f', '#bk-c', 'abc'), A('dvGo')]), ('drive-copies', BK(0) + SET('data')), ('drive-arreter', BK(0) + SET('data') + [A('dvStop')]), ('drive-telephone', BK(1, where='tel', code=False) + SET('data')), ('drive-perdu', BK(20, err='acces') + SET('data')), ('accueil-drive-ancien', BK(20, err='acces') + [A('tab', 'home')]),
  ('drive-code', BKF), ('drive-mauvais-code', BKF + [('f', '#bk-o', 'non'), A('dvUnlock'), ('w', '.warn')]), ('drive-choisir', BKF + [('f', '#bk-o', 'bon'), A('dvUnlock'), ('w', '[data-a=dvPick]')]), ('drive-reprendre', BKF + [('f', '#bk-o', 'bon'), A('dvUnlock'), ('w', '[data-a=dvPick]'), A('dvPick', '2026-12-07')]),
  ('situation', SET('sit')), ('situation-change', SIT + SET('sit')), ('situation-manque', [('etat', lambda s: s.update(sit={'ch': {'pay': 60000}, 'add': [], 'cost': 90000}))] + SET('sit')), ('situation-masque', SIT + SET('sit') + [A('hide')]), ('situation-ligne', SIT + SET('sit') + [A('sitEdit', 'pay')]), ('situation-quotidien', SIT + SET('sit') + [A('sitEdit', 'vie')]), ('situation-charge', SET('sit') + [A('sitAdd', 'out'), ('f', '#si-l', 'Assurance auto'), ('f', '#si-a', '45')]), ('situation-charge-faite', SET('sit') + [A('sitAdd', 'out'), ('f', '#si-l', 'Assurance auto'), ('f', '#si-a', '45'), A('sitSave')]), ('situation-depart', SIT + SET('sit') + [A('sitEdit', '$cost')]), ('situation-reglages', SIT + [A('tab', 'settings')]),
  ('epargne-biens', BD()), ('epargne-biens-masque', BD() + [A('hide')]), ('epargne-biens-divers', BD('sous', 'montre', 'etud')), ('bien-logement', BD() + [A('bdOpen', 'g:g1')]), ('bien-logement-estime', BD('ev') + [A('bdOpen', 'g:g1')]), ('bien-voiture', BD() + [A('bdOpen', 'g:g2')]), ('bien-voiture-sous', BD('sous') + [A('bdOpen', 'g:g2')]), ('bien-autre', BD('montre') + [A('bdOpen', 'g:g3')]),
  ('dette-pret', BD() + [A('bdOpen', 'l:l1')]), ('dette-pret-change', BD('ev') + [A('bdOpen', 'l:l1')]), ('dette-credit', BD() + [A('bdOpen', 'l:l2')]), ('dette-finie', BD('fini') + [A('bdOpen', 'l:l2')]), ('dette-proche', BD() + [A('bdOpen', 'l:l3')]), ('dette-etudiant', BD('etud') + [A('bdOpen', 'l:l4')]),
  ('feuille-bien-estimation', BD('ev') + [A('bdOpen', 'g:g1'), A('bdEst')]), ('feuille-bien-charges', BD() + [A('bdOpen', 'g:g1'), A('bdRules')]), ('feuille-dette-avance', BD() + [A('bdOpen', 'l:l1'), A('bdEv'), ('f', '#bd-a', '10000')]), ('feuille-dette-mensualite', BD() + [A('bdOpen', 'l:l1'), A('bdEv'), A('formSet', 'set', k='how'), ('f', '#bd-m', '900')]), ('feuille-dette-rendu', BD() + [A('bdOpen', 'l:l3'), A('bdPay'), ('f', '#bd-a', '200')]), ('feuille-dette-echeance', BD() + [A('bdOpen', 'l:l1'), A('bdLink')]),
  ('guide-biens', [A('tab', 'savings'), A('bwOpen')]), ('guide-biens-logement', BWG), ('guide-biens-vehicule', BW('car') + [('f', '#bw-G-v', '14500'), ('f', '#bw-G-i', '2025-03-10')]), ('guide-biens-autre', BW('other')), ('guide-biens-pret', BWL), ('guide-biens-pret-lignes', BWL + [A('bwMore'), A('bwLineAdd')]), ('guide-biens-echeance', BWL + [A('bwNext')]), ('guide-biens-reconnue', [('etat', lambda s: BIENS()(s) or s.update(goods=[], loans=[]))] + BWL + [A('bwNext')]),
  ('guide-biens-etudiant', BW('etud') + BWP('15000', '2,4', '5', '2027-10-05') + [('f', '#bw-L-0-df', '24')]), ('guide-biens-proche', BW('proche')), ('guide-biens-proche-suite', BW('proche') + [('f', '#bw-D-a', '3000'), ('f', '#bw-D-back', '600'), A('bwNext')]), ('guide-biens-erreur', BW('immo') + [A('bwNext')]), ('guide-biens-fini', BWL + [A('bwNext'), A('bwSave')]), ('guide-biens-modifier', BD() + [A('bdOpen', 'l:l1'), A('bwEdit', 'l:l1')]), ('guide-biens-offre', BWL + [('fichier', '[data-ch=bwFile]', 'docs/accueil.png'), ('w', '[data-a=bwAsk]')]),
  ('patrimoine-net', [('etat', BIENS('montre')), A('view', 'patri')]), ('patrimoine-net-sans', [('etat', BIENS()), A('view', 'patri'), A('ntSet', '1')]), ('loc-ensemble', LO()), ('loc-ensemble-rendement', LO() + [A('locSeg', 're')]), ('loc-ensemble-a-vous', LO('', 'co') + [A('locSeg', 'own')]), ('loc-ensemble-masque', LO() + [A('hide')]), ('loc-ensemble-manque', LO('', 'manque', 'deux')), ('loc-ensemble-un', LO('', 'un')), ('loc-ensemble-societe', LO('', 'co', 'deux')), ('loc-ensemble-arretees', LO('', 'arret')), ('loc-ensemble-plus-loue', LO('', 'fini')), ('loc-ensemble-rien', LOA(1) + [A('locOpen')]),
  ('loc-epargne', [('etat', LOUE()), A('tab', 'savings')]), ('loc-epargne-rien', LOA(1) + [A('tab', 'savings')]), ('loc-bien', [('etat', LOUE('lie')), A('tab', 'savings'), A('bdOpen', 'g:gB')]), ('loc-bien-libre', [('etat', LOUE('libre')), A('tab', 'savings'), A('bdOpen', 'g:gB')]), ('loc-budget', [('etat', LOUE()), A('tab', 'budget')]), ('loc-fisc', [('etat', LOUE()), A('fiscOpen')]),
  ('loc-logement', LO('g:gC')), ('loc-logement-relie', LO('g:gB', 'lie')), ('loc-logement-arrete', LO('g:gB', 'fini')), ('loc-logement-sci', LO('g:gB', 'co')), ('loc-logement-societe', LO('g:gC', 'co')), ('loc-logement-moitie', LO('g:gA', 'deux')), ('loc-logement-passe', LO('g:gB', 'passe')), ('loc-logement-prevu', LO('g:gB', 'prevu')), ('loc-logement-manque', LO('g:gA', 'manque')), ('loc-logement-2025', LO('g:gB', 'lie') + [A('locY', '2025')]),
  ('loc-modifier', LO('g:gB', 'prevu') + [A('locSet')]), ('loc-loyer', LO('g:gB') + [A('locRent')]), ('loc-loyer-erreur', LO('g:gB') + [A('locRent'), ('f', '#lo-r', ''), A('locRentSave')]), ('loc-travaux', LO('g:gB') + [A('locWk')]), ('loc-fin', LO('g:gB') + [A('locEnd')]), ('loc-fin-prevue', [('etat', lambda s: (LOUE()(s), s['goods'][1]['loc'].update(to=20853))), A('locOpen', 'g:gB'), A('locEnd')]), ('loc-reloue', LO('g:gB', 'fini') + [A('locBack')]), ('loc-retirer', LO('g:gB', 'lie') + [A('locSet'), A('locDel')]),
  ('loc-prets', LO('prets')), ('loc-prets-5000', LO('prets') + [A('locPre', '500000')]), ('loc-prets-aucun', LO('prets', 'un')), ('loc-impot', LO('impot')), ('loc-impot-2025', LO('impot') + [A('locTY', '2025')]), ('loc-impot-societes', LO('impot', 'co')), ('loc-impot-auto', LO('impot', 'auto')), ('loc-impot-deficits', LO('impot', 'def')), ('loc-impot-passe', LO('impot', 'passe')), ('loc-impot-un', LO('impot', 'un')), ('loc-impot-premiere-annee', LO('impot', 'neuf')), ('loc-premiere-annee', LO('g:gC', 'neuf')),
  ('loc-reglages', LO('set', 'co', 'def')), ('loc-reglages-auto', LO('set', 'auto')), ('loc-societe', LO('set', 'co') + [A('locCo', 'c1')]), ('loc-societe-nouvelle', LO('set') + [A('locCo')]), ('loc-deficits', LO('set', 'def') + [A('locDef')]),
  ('guide-loc', LG(0)), ('guide-loc-logement', LG(1)), ('guide-loc-lequel', [('etat', lambda s: (LOUE('libre')(s), s['goods'].pop(0), s['goods'].pop(1))), A('lwOpen'), A('bwNext')]), ('guide-loc-lequel-pris', [('etat', LOUE('libre')), A('lwOpen'), A('lwSet', 'gB', k='gid')]), ('guide-loc-pret-question', [('etat', lambda s: (LOUE('libre')(s), s['loans'].pop(1))), A('lwOpen', 'gB')]), ('guide-loc-a-qui', LG(2)), ('guide-loc-a-plusieurs', LG(2) + [A('lwSet', 'few', k='own')]), ('guide-loc-societe', LG(2) + [A('lwSet', 'co', k='own')]), ('guide-loc-societe-connue', [('etat', LOUE('co')), A('lwOpen'), ('f', '#bw-G-name', 'Studio'), ('f', '#bw-G-v', '90000'), ('f', '#bw-G-i', '2024-02-01'), ('ch', '#bw-zone', 'ara'), ('js', 'new Promise(r => setTimeout(r, 300))'), A('lwSet', 'n', k='has'), A('bwNext'), A('lwSet', 'co', k='own')]),
  ('guide-loc-pret', LG(3)), ('guide-loc-loyer', LG(4)), ('guide-loc-loyer-sci-meuble', LG(4, 'ir') + [A('lwSet', 'meu', k='ty')]), ('guide-loc-couts', LG(5)), ('guide-loc-couts-meuble', LG(5, 'me', 'meu')), ('guide-loc-compte', LG(6)), ('guide-loc-compte-a-part', LG(6, 'is')), ('guide-loc-impot', LG(7)), ('guide-loc-fin', LG(8)), ('guide-loc-fin-sci', LG(8, 'ir', 'vide', 'sep')), ('guide-loc-fin-societe', LG(7, 'is', 'meu', 'sep')), ('guide-loc-fin-famille', LG(8, 'fam', 'meu', 'sep')), ('guide-loc-impot-famille', LG(7, 'fam', 'meu', 'sep')), ('guide-loc-fin-moitie', LG(8, 'few', 'meu')), ('guide-loc-erreur', LG(4) + [A('bwNext')]),
  ('loc-modifier-cout', LO('g:gC') + [A('lwEdit', 'lcost:gC')]), ('loc-modifier-meuble', LO('impot') + [A('lwMeu', 'gB')]), ('loc-modifier-a-qui', LO('g:gB', 'co') + [A('lwEdit', 'lown:gB')]), ('loc-modifier-compte', LO('g:gB', 'lie') + [A('lwEdit', 'lacc:gB')]), ('loc-modifier-compte-a-part', LO('g:gB', 'lie') + [A('lwEdit', 'lacc:gB'), A('lwSet', 'sep', k='acc')]), ('aide-loc', SET('help') + [A('helpOpen', 'f:loc')]), ('aide-louer', SET('help') + [A('helpOpen', 'd:louer')]),
  ('voiture', AU()), ('voiture-masque', [('etat', lambda s: (AUTO()(s), CACHE(s))), A('carOpen')]), ('voiture-rien', CARO + [A('carOpen')]), ('voiture-terminees', AU('', 'signe', 'rendue')), ('voiture-epargne', [('etat', AUTO()), A('tab', 'savings')]), ('voiture-epargne-rien', CARO + [A('tab', 'savings')]), ('voiture-epargne-finie', [('etat', AUTO('seul', 'fini')), A('tab', 'savings')]), ('voiture-budget', [('etat', AUTO('seul')), A('tab', 'budget')]), ('voiture-budget-comparee', [('etat', AUTO('cmp')), A('tab', 'budget')]), ('voiture-notifications', [('etat', AUTO())] + SET('notif')),
  ('voiture-comparaison', AU('c:cA')), ('voiture-comparaison-masquee', [('etat', lambda s: (AUTO()(s), CACHE(s))), A('carOpen', 'c:cA'), A('carWay', 'cr')]), ('voiture-comparaison-louer', AU('c:cA', 'louer')), ('voiture-comparaison-payer', AU('c:cA', 'payer')), ('voiture-comparaison-basse', AU('c:cA', 'basse') + [A('carWay', 'back')]), ('voiture-comparaison-cote', AU('c:cA', 'cote') + [A('carWay', 'lld')]), ('voiture-comparaison-signee', AU('c:cA', 'signe')), ('voiture-supprimer', AU('c:cA') + [A('carDel', 'cA')]),
] + [('voiture-comparaison-' + n, AU('c:cA') + [A('carWay', k)]) for n, k in [('comptant', 'cash'), ('credit', 'cr'), ('loa', 'buy'), ('lld', 'lld')]] + [
  ('voiture-location', AU('l:lA', 'lie')), ('voiture-location-masquee', [('etat', lambda s: (AUTO()(s), CACHE(s))), A('carOpen', 'l:lA')]), ('voiture-location-rendue', AU('l:lA', 'rendue')), ('voiture-location-achetee', AU('l:lA', 'achetee')),
] + [('voiture-location-' + k, AU('l:lA', k)) for k in ['sous', 'tard', 'lld', 'nu', 'fini']] + [
  ('voiture-compteur', AU('l:lA') + [A('carKm', 'lA')]), ('voiture-compteur-erreur', AU('l:lA') + [A('carKm', 'lA'), ('f', '#ca-k', '100'), A('carKmSave')]), ('voiture-valeur', AU('l:lA') + [A('carVal', 'lA')]), ('voiture-fin', AU('l:lA', 'lie') + [A('carEnd', 'lA')]), ('voiture-fin-achetee', AU('l:lA') + [A('carEnd', 'lA'), A('formSet', 'buy', k='how')]), ('voiture-fin-lld', AU('l:lA', 'lld') + [A('carEnd', 'lA')]), ('voiture-taux', AU('c:cA') + [A('carPl', 'cA')]), ('voiture-signer', AU('c:cA') + [A('carSigned', 'cA')]),
  ('voiture-operation', [('etat', AUTO('lie'))] + SET('monthly') + [A('editRule', 'lv')]), ('voiture-chaque-mois', [('etat', AUTO('lie'))] + SET('monthly')), ('aide-voiture', SET('help') + [A('helpOpen', 'f:car')]), ('aide-comparer-voiture', SET('help') + [A('helpOpen', 'd:voiture')]),
] + [('voiture-modifier-' + s[1:], AU('c:cA') + [A('cgEdit', s + ':cA')]) for s in ['ccar', 'cways', 'ccr', 'cloa', 'clld']] + [('voiture-modifier-' + s[1:], AU('l:lA', 'lie') + [A('cgEdit', s + ':lA')]) for s in ['ckind', 'cdeal', 'cdate', 'crule']] + [
  ('guide-voiture', CG(0)), ('guide-voiture-prix', CG(1)), ('guide-voiture-prix-erreur', CG(1) + [A('bwNext')]), ('guide-voiture-facons', CG(2)), ('guide-voiture-credit', CG(3)), ('guide-voiture-loa', CG(4)), ('guide-voiture-loa-plus', CG(4) + [A('cgMore', 'loa'), A('cgUnit', 'loa')]), ('guide-voiture-lld', CG(5) + CGL),
  ('guide-voiture-contrat', CG(1, 'own')), ('guide-voiture-loyers', CG(2, 'own')), ('guide-voiture-livraison', CG(3, 'own')), ('guide-voiture-livraison-tard', CGT), ('guide-voiture-loyer', CG(4, 'own')), ('guide-voiture-loyer-tard', CGT + [A('bwNext')]), ('guide-voiture-loyer-reconnu', CGR), ('guide-voiture-loyer-autres', CGR + [A('cgAll')]),
  ('patrimoine-net-negatif', [('etat', lambda s: BIENS('sous')(s) or s.update(goods=s['goods'][1:], savings=[])), A('view', 'patri')]), ('accueil-biens', [('etat', BIENS())]), ('vue-rapport-biens', [('etat', BIENS('montre')), A('rpOpen'), A('rpPreset', 'complet')]), ('vue-rapport-compta-biens', [('etat', BIENS('montre')), A('rpOpen'), A('rpStyle', 'compta'), A('rpPreset', 'complet')]),
  ('accueil', []), ('accueil-masque', [A('hide')]), ('accueil-calendrier', [A('calMode', '1')]), ('accueil-deux-paies', [A('range', 'deux')]),
  ('accueil-a-valider', [('etat', A_VALIDER)]),
  ('accueil-de-cote', [('etat', RICHE), A('asideProf', 'ambi'), A('asideStep', '5000')]), ('accueil-de-cote-prudent', [A('asideProf', 'prudent'), A('asideStep', '-5000')]), ('accueil-de-cote-rien', [('etat', MATELAS), A('asideProf', 'prudent')]), ('accueil-de-cote-masque', [('c', '[data-a="asideNo"]')]), ('accueil-de-cote-ramene', [('c', '[data-a="asideNo"]'), ('c', '[data-a="asideShow"]')]),
  ('reglages-prog-a-valider', [('etat', A_VALIDER), A('progOpen', 'savings')]), ('reglages-prog-fait', [('etat', A_VALIDER), A('progOpen', ''), ('c', '[data-a="progOk"]')]), ('reglages-prog-saute', [('etat', A_VALIDER), A('progOpen', ''), ('c', '[data-a="progSkip"]')]), ('reglages-prog-vide', [('etat', SANS_PROG), A('progOpen', '')]),
  ('accueil-ordre', [('etat', INV(8))]), ('bourse-ordre', [('etat', INV(15)), A('tab', 'invest')]), ('bourse-ordre-jour', [('etat', INV(8)), A('tab', 'invest')]), ('bourse-masquee', [('etat', INV(15)), A('hide'), A('tab', 'invest')]), ('bourse-stats-masquees', [A('hide'), A('tab', 'invest'), A('openStats')]), ('bourse-sans-prog', [('etat', lambda s: s['settings'].update(prog=False)), A('tab', 'invest')]), ('bourse-vide', [('etat', lambda s: s['invest'].update(holdings=[], accounts=[])), A('tab', 'invest')]), ('reglages-prog-ordre', [('etat', INV(15)), A('progOpen', '')]), ('feuille-ordre-avant', ORD(15)), ('feuille-ordre-jour', ORD(8)), ('feuille-ordre-plus', ORD(8) + [A('ordNb', '1'), ('f', '#od-price', '25,40')]), ('feuille-ordre-devine', ORD(15, '')), ('feuille-ordre-manque', ORD(12, 'CW8.PA')), ('feuille-ordre-virement', ORD(8) + [A('ordPaid')]),
  ('feuille-prog-bourse', [('etat', INV(15)), A('progEdit', 'mo')]), ('feuille-prog-nouveau', [A('progNew')]), ('feuille-prog-modifier', [A('progEdit', 'mv')]),
  ('epargne-poches', PO()), ('epargne-poches-masque', PO() + [A('hide')]), ('epargne-poches-plus', PO(TROIS)), ('epargne-envies-toutes', PO(SEPT) + [A('potAllW')]), ('epargne-envies-huit', PO(SEPT)), ('epargne-cartes', PO(lambda s: (AISE(s), s['settings'].update(loc=True, car=True)))), ('epargne-cartes-remplies', [('etat', lambda s: (LOUE()(s), AUTO()(s))), A('tab', 'savings')]), ('epargne-cartes-tout', PO(lambda s: (AISE(s), s['settings'].update(loc=True, car=True))) + [A('svPeriod', 'all')]), ('epargne-envies-seules', PO(lambda s: (AISE(s), s.update(projects=[])))), ('livret-poches', PO1()), ('livret-poches-pleine', PO1(TROIS)), ('livret-poches-achetees', PO1(TROIS) + [('c', '.lvp-old summary')]), ('livret-sans-poche', PO1(SANS)), ('livret-poches-coupees', PO1(lambda s: (AISE(s), s['settings'].update(envies=False)))),
  ('feuille-poche', PO() + [A('potOpen', 'k1')]), ('feuille-poche-sans-versement', PO() + [A('potOpen', 'k2')]), ('feuille-poche-pleine', PO(TROIS) + [A('potOpen', 'k1')]), ('feuille-poche-achetee', PO(TROIS) + [A('potOpen', 'k0')]), ('feuille-poche-vide', PO(TROIS) + [A('potOpen', 'k5')]), ('feuille-poche-sans-livret', PO(lambda s: (AISE(s), s['pots'][0].update(sav=None))) + [A('potOpen', 'k1')]), ('feuille-poche-masque', PO() + [A('hide'), A('potOpen', 'k1')]),
  ('feuille-poche-nouvelle', PO(SANS) + [A('potNew')]), ('feuille-poche-nouvelle-remplie', PO() + [A('potNew'), ('f', '#pn-n', 'Casque'), ('f', '#pn-a', '120'), ('f', '#pn-i', '40')]), ('feuille-poche-nouvelle-trop', PO() + [A('potNew'), ('f', '#pn-n', 'Casque'), ('f', '#pn-a', '12000,50'), ('f', '#pn-i', '9000')]), ('feuille-poche-nouvelle-nom', PO(lambda s: (SANS(s), s['moves'][0].update(lab='Virement vélo'))) + [A('potNew'), A('potAcc', 'l1'), ('f', '#pn-n', 'Vélo'), ('f', '#pn-a', '900'), ('c', '[data-a=potTie]')]), ('feuille-poche-nouvelle-emoji', PO() + [A('potNew'), A('potGrid')]), ('feuille-poche-nouvelle-sans-livret', PO(lambda s: (SANS(s), s.update(savings=[], moves=[], projects=[]))) + [A('potNew')]), ('feuille-poche-modifier', PO() + [A('potEdit', 'k1')]),
  ('feuille-poche-achat', PO() + [A('potBuy', 'k1')]), ('feuille-poche-achat-pleine', PO(PLEINE) + [A('potBuy', 'k1')]), ('feuille-poche-achat-avant', PO() + [A('potBuy', 'k1'), CH('pbDate', val='2026-12-05')]), ('feuille-virement-poche', PO() + [A('potPay', 'k1'), ('f', '#mv-amt', '150')]), ('feuille-virement-poches', PO(TROIS) + [A('moveNew'), ('ch', '#mv-to', 's:l1'), ('f', '#mv-amt', '50')]), ('feuille-virement-poche-retrait', PO() + [A('moveNew', 's:l1'), ('ch', '#mv-to', 'cc:b1'), A('formSet', 'k2', k='potF'), ('f', '#mv-amt', '60')]),
  ('feuille-operation-poche', PO1() + [A('newSop')]), ('feuille-programme-poche', PO() + [A('progNew')]), ('feuille-projet-poches', PO() + [A('projEdit', '0')]), ('feuille-projet-sans-poches', PO() + [A('projEdit', '0'), CH('pjPots', chk=True)]), ('accueil-poche-prete', [('etat', PLEINE)]), ('accueil-poche-reconnue', [('etat', IMPREVU)]), ('epargne-envies-reprises', PO(ENVIES)),
  ('recap-bourse-semaine-avant', [A('tab', 'invest'), A('wrapOpen'), A('wrapWeek', '-1')]),
] + [('recap-bourse-' + str(n), [A('tab', 'invest'), A('wrapOpen')] + [A('wrapGo', '1')] * n) for n in range(7)] + [
] + [('annee-' + str(n), [A('tab', 'invest'), A('yrOpen', '2026')] + [A('wrapGo', '1')] * n) for n in range(6)] + [
] + [('annee-pleine-%02d' % n, YA(n)) for n in range(13)] + [('annee-pleine-masque-%02d' % n, YA(n, CACHE)) for n in range(13)] + [('annee-suivi-aout-%02d' % n, YA(n, **{'from': '2026-08-13'})) for n in (4, 5, 6, 7, 9, 10, 11)] + [
  ('annee-un-projet', YA(4, trips=[0])), ('annee-un-projet-maison', YA(4, trips=[4])), ('annee-un-projet-en-cours', YA(4, trips=[5])), ('annee-un-projet-en-partie', YA(4, trips=[3], **{'from': '2026-08-13'})), ('annee-sans-projet', YA(4, trips=[])), ('annee-sans-epargne', YA(0, SANS_EPARGNE)), ('annee-sans-epargne-fin', YA(9, SANS_EPARGNE)), ('annee-rien', YA(0, RIEN)),
  ('annee-carte', [('etat', ANNEE()), A('view', 'patri')]), ('annee-carte-sans-epargne', [('etat', ANNEE(SANS_EPARGNE)), A('tab', 'savings')]), ('annee-projet', YA(5) + [A('yrTrip', 'p2')]), ('annee-projet-retour', YA(5) + [A('yrTrip', 'p2'), A('navBack')]), ('annee-projet-detour', YA(5) + [A('yrTrip', 'p2'), A('tab', 'budget'), A('openTrip', 'p2')]),
  ('annee-invitation', [('etat', ANNEE(INVITE)), ('jour', 2026, 12, 26)]), ('annee-invitation-sans-epargne', [('etat', ANNEE(lambda s: (SANS_EPARGNE(s), INVITE(s)))), ('jour', 2026, 12, 26)]),
  ('annee-janvier', [('etat', ANNEE()), ('jour', 2027, 1, 5), A('yrOpen')]), ('annee-janvier-projets', [('etat', ANNEE()), ('jour', 2027, 1, 5), A('yrOpen')] + [A('wrapGo', '1')] * 4),
  ('age', [('etat', lambda s: s['settings'].update(age=True)), A('ageOpen')]),
  ('etaler-accueil', [('etat', ETAL([0, 14, 9000]))]), ('etaler-accueil-hier', [('etat', ETAL([0, 14, 9000])), ('jour', 2026, 12, 9)]), ('etaler-accueil-trois-jours', [('etat', ETAL([0, 14, 9000])), ('jour', 2026, 12, 11)]), ('etaler-accueil-coupe', [('etat', ETAL([0, 14, 9000], etale=False))]), ('etaler-accueil-masque', [('etat', ETAL([0, 14, 9000])), A('hide')]),
  ('etaler-feuille', [('etat', ETAL([0, 14, 9000])), A('etOpen', '67')]), ('etaler-feuille-trop', [('etat', ETAL([0, 14, 9000])), A('etOpen', '67'), ('f', '#et-a', '200')]), ('etaler-feuille-masque', [('etat', ETAL([0, 14, 9000])), A('hide'), A('etOpen', '67')]), ('etaler-feuille-modifier', [('etat', ETAL([0, 14, 9000], spr=[8400, 3, 'Courses'])), A('etOpen', '67', k='c1')]),
  ('etaler-fait', [('etat', ETAL([0, 14, 9000], spr=[8400, 7, 'Courses']))]), ('etaler-semaine-a-faire', [('etat', ETAL([0, 14, 9000])), A('weekOpen', '20794')]), ('etaler-semaine', [('etat', ETAL([0, 14, 9000], spr=[8400, 14, 'Courses'])), A('weekOpen', '20794')]), ('etaler-semaine-suivante', [('etat', ETAL([0, 14, 9000], spr=[8400, 14, 'Courses'])), A('weekOpen', '20794'), A('weekNav', '1')]),
  ('etaler-quotidien', [('etat', ETAL([0, 14, 9000], spr=[8400, 7, 'Courses']))] + SET('daily')), ('etaler-historique', [('etat', ETAL([0, 14, 9000], spr=[8400, 7, None])), A('goHist'), A('histPick', '67')]), ('etaler-historique-suite', [('etat', ETAL([0, 14, 9000], [2, 13, 1500], spr=[8400, 7, 'Courses', 1])), ('jour', 2026, 12, 10), A('goHist'), A('histPick', '68')]),
  ('etaler-main', [('etat', ETAL()), A('newExtra'), ('c', '.sheet [data-a=etNew]'), ('f', '#et-a', '84')]), ('etaler-main-vue', [('etat', ETAL([0, 14, 9000])), A('etNew')]), ('etaler-main-trop-tard', [('etat', ETAL([0, 14, 1500])), A('etNew'), A('etDay', '20789'), ('f', '#et-a', '300')]), ('etaler-plus', [('etat', ETAL()), A('newExtra')]),
  ('etaler-attente', [('etat', ETAL(att=[[0, 8400, 'Courses']]))]), ('etaler-maj', [('etat', ETAL(att=[[0, 8400, 'Courses']])), A('openUpdate')]), ('etaler-maj-vue', [('etat', ETAL(att=[[0, 8400, 'Courses']])), A('openUpdate'), ('f', '.sheet input[id^=u-]', '522,49')]), ('etaler-maj-pas-vue', [('etat', ETAL(att=[[0, 8400, 'Courses']])), A('openUpdate'), ('f', '.sheet input[id^=u-]', '606,49')]), ('etaler-attente-deux', [('etat', ETAL(att=[[0, 8400, 'Courses'], [-1, 6000, None]])), A('weekOpen', '20794')]), ('etaler-attente-perdue', [('etat', ETAL([0, 14, 1500], att=[[-6, 8400, 'Courses']]))]), ('etaler-attente-masque', [('etat', ETAL(att=[[0, 8400, 'Courses']])), A('hide'), A('etNew', k='w0')]),
  # où en est une dépense étalée (4.4.9.1) : à peine étalée, en cours, dépassée, finie, plus chère que le budget, après un projet, montants masqués, à côté d'une autre
  ('etaler-vue', [('etat', ETAL([0, 14, 9000], spr=[8400, 7, 'Courses'])), A('etVu', 'c1')]), ('etaler-vue-en-cours', [('etat', ETAL([0, 14, 9000], [1, 21, 900], [2, 13, 300], spr=[8400, 7, 'Courses', 2])), ('jour', 2026, 12, 10), A('etVu', 'c1')]),
  ('etaler-vue-depassee', [('etat', ETAL([0, 14, 9000], [1, 21, 4200], [2, 13, 900], spr=[8400, 14, 'Courses', 2])), ('jour', 2026, 12, 10), A('etVu', 'c1')]), ('etaler-vue-finie', [('etat', ETAL([0, 14, 9000], [2, 21, 600], [4, 21, 400], [7, 20, 700], spr=[8400, 7, 'Courses', 3])), ('jour', 2026, 12, 16), A('etVu', 'c1')]),
  ('etaler-vue-chere', [('etat', ETAL([0, 14, 9000], [1, 21, 300], spr=[8400, 3, None, 1])), ('jour', 2026, 12, 9), A('etVu', 'c1')]), ('etaler-vue-projet', [('etat', ETAL([0, 14, 9000], spr=[8400, 7, 'Courses'], fete='Noël')), A('etVu', 'c1')]), ('etaler-vue-masque', [('etat', ETAL([0, 14, 9000], [1, 21, 900], spr=[8400, 7, 'Courses', 1])), ('jour', 2026, 12, 9), A('hide'), A('etVu', 'c1')]),
  ('etaler-vue-deux', [('etat', lambda s: (ETAL([0, 14, 9000], [1, 21, 900], [2, 13, 300], spr=[6000, 7, 'Courses', 2])(s), s['spr'].append({'id': 'c2', 'i': 20795, 'a': 2500, 'n': 5, 'at': s['spr'][0]['at'], 'l': 'Plein'}))), ('jour', 2026, 12, 10), A('etVu', 'c1')]),
  ('etaler-projet', [('etat', ETAL([0, 14, 9000], fete='Noël')), A('etNew'), ('f', '#et-a', '84')]), ('etaler-projet-fait', [('etat', ETAL([0, 14, 9000], spr=[8400, 7, 'Courses'], fete='Noël')), A('weekOpen', '20794')]), ('etaler-demain', [('etat', ETAL()), A('etNew'), A('etDay', '20796'), ('f', '#et-a', '84')]), ('etaler-prevue', [('etat', ETAL(att=[[1, 8400, 'Courses'], [6, 6000, 'Plein']])), A('weekOpen', '20794')]),
  ('etaler-journee', [('etat', ETAL([0, 10, 400], [0, 14, 9000], spr=[8400, 7, 'Courses'])), A('goHist'), A('histPick', '68')]), ('etaler-trois-jours-apres', [('etat', ETAL([0, 14, 9000], [2, 13, 1500], spr=[8400, 7, 'Courses', 1])), ('jour', 2026, 12, 11)]),
  ('age-historique', [('etat', lambda s: s['settings'].update(age=True))] + SET('hist')),
  ('vue-flux-passe', [('etat', RICHE), A('bilanOpen', '20784'), A('fluxPast', '20784'), A('fxPick', 'vie')]), ('vue-blocs', [A('blocsGo')]), ('vue-blocs-ligne', [A('blocsGo'), A('bkBy', 'line'), A('bkPick', 'h0')]), ('reprise', RI('cpt')), ('reprise-comptes', RI('cpt', 1)), ('reprise-livrets', RI('liv', 1)), ('reprise-bourse', RI('inv', 1)), ('feuille-bourse-ajouter', [A('tab', 'invest'), A('bourseAdd')]),
  ('cible-premiere', [('etat', CIB(15)), A('tab', 'invest'), A('tgOpen')]), ('cible', [('etat', CIB(15, 50, 30, 20)), A('tab', 'invest'), A('tgOpen')]), ('cible-ligne', [('etat', CIB(15, 50, 30, 20)), A('tgOpen'), A('tgLine', '1'), A('tgPut', '1:1')]), ('cible-ligne-partie', [('etat', CIB(15, 50, 30)), A('tgOpen')]),
  ('cible-achat', [('etat', CIB(15, 50, 30, 20)), A('ordOpen', 'mo@24323')]), ('cible-achat-jour', [('etat', CIB(8, 30, 45, 25)), A('ordOpen', 'mo@24323')]), ('cible-achat-petit', [('etat', CIB(8, 30, 45, 25)), A('ordOpen', 'mo@24323'), ('f', '#tg-m', '60')]), ('cible-suite', [('etat', CIB(15, 30, 45, 25)), A('tgOpen'), A('tgTab', 'suite')]),
  ('bourse-cible', [('etat', CIB(15, 30, 45, 25)), A('tab', 'invest')]), ('accueil-cible', [('etat', CIB(8, 30, 45, 25))]), ('reglages-prog-cible', [('etat', CIB(15, 30, 45, 25)), A('progOpen', '')]), ('feuille-prog-cible', [('etat', CIB(15, 30, 45, 25)), A('progEdit', 'mo')]), ('feuille-ordre-minimum', [('etat', lambda s: (INV(15)(s), s['monthly'][-1].update(amount=-6000))), A('ordOpen', 'mo@24323')]),
  ('xray', [('etat', lambda s: s['settings'].update(xray=True)), A('tab', 'invest'), A('xrOpen')]),
  ('chute', [A('tab', 'invest'), A('chOpen')]), ('chute-2000', [A('tab', 'invest'), A('chOpen'), A('chPick', '2000')]), ('chute-reglee', [A('tab', 'invest'), A('chOpen'), A('chStep', 'd:1'), A('chStep', 'p:1'), A('chStep', 'r:1'), A('chStep', 'm:1')]), ('chute-sans-fin', [A('tab', 'invest'), A('chOpen'), A('chPick', '2000')] + [A('chStep', 'r:-1')] * 5), ('chute-masque', [A('tab', 'invest'), A('chOpen'), A('hide')]), ('chute-zero', [A('tab', 'invest'), A('chOpen')] + [A('chStep', 'm:-1')] * 9), ('chute-longue', [A('tab', 'invest'), A('chOpen')] + [A('chStep', 'd:1')] * 7 + [A('chStep', 'p:1')] * 6),
  ('chute-programmee', [('etat', INV(8, 'CW8.PA')), A('tab', 'invest'), A('chOpen')]), ('chute-sans-ligne', [('etat', lambda s: s['invest'].update(holdings=[], accounts=[])), A('tab', 'invest'), A('chOpen')]),
  ('xray-masque', [('etat', lambda s: s['settings'].update(xray=True, hidden=True)), A('tab', 'invest'), A('xrOpen')]),
  ('annee-mosaique-avril', [A('tab', 'invest'), A('yrOpen', '2026'), A('wrapGo', '1'), ('f', '#yr-range', '4')]),
  ('annee-masque', [('etat', lambda s: s['settings'].update(hidden=True)), A('tab', 'invest'), A('yrOpen', '2026'), A('wrapGo', '1'), A('wrapGo', '1')]),
  ('annee-montants-image', [A('tab', 'invest'), A('yrOpen', '2026')] + [A('wrapGo', '1')] * 5 + [A('wrapImgAmt')]),
  ('mode-test-accueil', [A('demoStart'), ('recharge',)]), ('mode-test-historique', [A('demoStart'), ('recharge',), A('tab', 'budget'), A('sub', 'hist')]),
  ('mode-test-sauvegarde', [A('demoStart'), ('recharge',), A('tab', 'settings'), A('sub', 'data')]), ('mode-test-aide', [A('demoStart'), ('recharge',), A('tab', 'settings'), A('sub', 'help')]),
  ('accueil-tour', [A('replayTour')]), ('accueil-tour-3', [A('replayTour'), A('tourNext'), A('tourNext')]), ('accueil-guide', [A('showGuide')]),
  ('vue-patrimoine', [A('view', 'patri')]), ('vue-patrimoine-1a', [A('view', 'patri'), A('patriR', '1y')]), ('vue-patrimoine-3a', [A('view', 'patri'), A('patriR', '3y')]), ('vue-patrimoine-5a', [A('view', 'patri'), A('patriR', '5y')]), ('vue-patrimoine-tout', [A('view', 'patri'), A('patriR', 'all')]), ('vue-ticket', [A('view', 'recap')]), ('vue-cycles', [A('view', 'cycles')]), ('vue-comparer', [A('view', 'cmp')]), ('vue-abos', [A('aboGo')]), ('vue-flux', [A('fluxGo')]), ('vue-flux-mois', [A('fluxGo'), A('fxMode', 'month')]), ('vue-flux-cycle', [A('fluxGo'), A('fxMode', 'cycle')]), ('vue-flux-choix', [A('fluxGo'), A('fxMode', 'cycle'), A('fxPick', 'fixe')]), ('vue-flux-libre', [A('fluxGo'), A('fxPick', 'free')]), ('vue-flux-regle', [A('fluxGo'), A('fxPick', 'r:m6')]), ('vue-abos-sans', [A('aboGo'), A('aboTog', 'm8'), A('aboTog', 'm7')]), ('feuille-abo', [A('aboGo'), A('aboOpen', 'm8')]), ('vue-abos-ecartees', [A('aboGo'), A('aboOutGo')]), ('feuille-abo-riche', [('etat', RICHE), A('aboGo'), A('aboOpen', 'm8')]), ('vue-bilan', [A('bilanOpen', '20784')]), ('vue-bilan-riche', [('etat', RICHE), A('bilanOpen', '20784')]), ('vue-bilan-deplie', [('etat', RICHE), A('bilanOpen', '20784'), A('foldAll', 'bl-j,bl-e,bl-k,bl-o,bl-d,bl-v,bl-b,bl-m', k='1')]), ('vue-cycles-riche', [('etat', RICHE), A('view', 'cycles')]), ('accueil-fin-de-cycle', [('etat', PAIE_RECUE)]), ('accueil-fin-masquee', [('etat', PAIE_RECUE), A('cycHide', '20792')]), ('vue-dort', [('etat', RICHE), A('dortOpen')]), ('vue-dort-vide', [A('dortOpen')]), ('epargne-dort', [('etat', RICHE), A('tab', 'savings')]),
  ('vue-collection', [A('openCollect')]), ('vue-voyage', [A('openTrip', 't1')]),
  ('projet-mesure', TR()), ('projet-mesure-masque', TR() + [A('hide')]), ('projet-mesure-partage', TR({'life': 'share', 'big': 'apart', 'real': 1, 'keep': 4000})), ('projet-mesure-reporte', TR(dict(FETE, big='day', carry=1, we=2000, days={'20795': 3000}))), ('projet-mesure-habituel', TR({'life': 'hab', 'big': 'apart'}, home=1)),
  ('projet-pars', TR(None)), ('projet-court', TR(budget=25000)), ('projet-depasse', TR(dict(FETE, days={'20795': 300}))), ('projet-fini', TR(dict(FETE, sav=1), **FINI)), ('projet-avant', TR(start=20805, end=20808)), ('projet-un-jour', TR(start=20795, end=20795)),
  ('recap', RC()), ('recap-partage', RC() + VP), ('recap-partage-part', RC() + VP + [A('vpPc', '1')]), ('recap-partage-masque', RC() + [A('hide')] + VP), ('recap-ouvert', [('etat', RECAP(seen=0))]), ('recap-accueil', [('etat', RECAP())]), ('recap-previsionnel', [('etat', RECAP())] + SET('trips')), ('recap-masque', RC() + [A('hide')]), ('recap-lecture', RC() + [MES2('trecap', .2, .45, False)]), ('recap-depasse', RC(budget=480)), ('recap-loin', RC(budget=3000)),
  ('recap-manque', RC(fin='2026-12-04')), ('recap-manque-lecture', RC(fin='2026-12-04') + [MES2('trecap', .5, .95, False)]), ('recap-rendu', RC(plus=[['2026-12-05', 18, 'restaurant'], ['2026-12-06', -40, 'Caution rendue']])), ('recap-prevu', RC(adv={'life': 'own', 'per': 3000, 'big': 'apart'})), ('recap-note', RC(adv={'life': 'share', 'big': 'apart'})),
  ('recap-chez-soi', RC('noe')), ('recap-long', RC('long')), ('recap-un-jour', RC('un')), ('recap-vide', RC('rien')), ('recap-tout-avant', RC(start='2026-12-07', end='2026-12-07')), ('recap-en-cours', RC(end='2026-12-10')), ('recap-provisoire', RC(end='2026-12-10') + [A('vgOpen')]), ('recap-avant', RC(start='2026-12-12', end='2026-12-16') + [A('vgOpen')]),
  ('accueil-projet', MES()), ('accueil-projet-fini', MES(dict(FETE, sav=1), seen=1, **FINI)), ('semaine-projet', MES() + [('c', '[data-a=weekOpen]')]), ('reglages-quotidien-projet', MES() + SET('daily')), ('reglages-trips-projet', MES() + SET('trips')), ('historique-projet', MES() + SET('hist') + [A('histSel', '6')]),
  ('sur-mesure', [('etat', NOEL), A('openTrip', 'tn'), A('tripMode', '2')]), ('sur-mesure-voyage', [A('openTrip', 't1'), A('tripMode', '2')]), ('sur-mesure-regle', TR(dict(FETE, big='day', carry=1, we=2000, days={'20797': 3000})) + [A('tmOpen')]), ('sur-mesure-partage', TR({'life': 'share', 'big': 'day', 'real': 1, 'keep': 4000, 'sav': 1}) + [A('tmOpen')]),
  ('sur-mesure-court', TR(budget=25000) + [A('tmOpen')]), ('sur-mesure-masque', TR() + [A('tmOpen'), A('hide')]), ('feuille-voyage-op-mesure', TR() + [A('editTripOp', 'xc')]), ('feuille-voyage-op-a-part', TR() + [A('newTripOp', 'tn'), ('f', '#f-amount', '60'), ('f', '#f-label', 'Repas'), A('tripOpSp', 'day')]),
  ('quotidien-reel', [('etat', REEL())] + SET('daily')), ('quotidien-reel-projets', [('etat', REEL())] + SET('daily') + [A('realTrips')]), ('quotidien-reel-paie', [('etat', REEL(etale=1, exc=1, gros=1, per='pay'))] + SET('daily')), ('quotidien-reel-paie-stats', [('etat', REEL(per='pay'))] + SET('hist') + [A('histView', 'stats')]),
  ('quotidien-reel-masque', [('etat', REEL()), A('hide')] + SET('daily')), ('quotidien-reel-budget', [('etat', REEL()), A('tab', 'budget')]), ('quotidien-reel-accueil', [('etat', REEL()), A('drTrips')]),
  ('quotidien-propose', [('etat', HAB())] + SET('daily')), ('quotidien-selon', QS), ('quotidien-selon-accueil', QS + [A('tab', 'home')]), ('quotidien-selon-semaine', QS + [A('tab', 'home'), ('c', '[data-a=weekOpen]')]),
  ('quotidien-selon-masque', [('etat', HAB()), A('hide')] + SET('daily') + [A('wdSet', '1')]), ('quotidien-selon-peu', SET('daily') + [A('wdSet', '1')]), ('quotidien-selon-historique', QS + SET('hist')), ('quotidien-selon-stats', [('etat', HAB())] + SET('hist') + [A('histView', 'stats')]),
  ('quotidien-selon-main', QS + WDK(5, 'PageDown', 'PageDown')), ('quotidien-selon-bilan', QS + [A('ravOpen')]),
  ('vue-rapport', [A('rpOpen')]), ('vue-rapport-complet', [A('rpOpen'), A('rpPreset', 'complet')]), ('vue-rapport-perso', [A('rpOpen'), A('rpSec', 'notes'), A('rpRange', '6mo')]),
  ('vue-rapport-compta', [A('rpOpen'), A('rpStyle', 'compta')]), ('vue-rapport-compta-complet', [A('rpOpen'), A('rpStyle', 'compta'), A('rpPreset', 'complet'), A('rpRange', '6mo')]),
  ('fisc', [A('fiscOpen')]), ('fisc-detail', [A('fiscOpen', 'stats'), A('fiBox', '2TR'), A('fiTmi', '11'), ('c', '[data-a=foldAll]')]), ('fisc-2025', [A('fiscOpen'), A('fiY', '2025')]), ('fisc-rien', [('etat', FISC_NUL), A('fiscOpen')]), ('fisc-masque', [A('hide'), A('fiscOpen')]),
  ('accueil-detaille-masque', [('etat', lambda s: s['settings'].update(names=True, crop=True, frais=True)), A('hide')]), ('accueil-detaille-deux-paies', [('etat', lambda s: s['settings'].update(names=True, crop=True)), A('range', 'deux')]), ('accueil-detaille-ancien', [('etat', lambda s: (s['settings'].update(names=True, crop=True, frais=True), s.update(anchor=s['anchor'] - 8)))]),
  ('accueil-regle-depasse', [('etat', lambda s: s['daily'].update(amount=9000))]), ('accueil-regle-masque', [A('hide')]),
  ('vue-comparer-cycles', [('etat', RICHE), A('view', 'cmp')]), ('vue-comparer-soldes', [('etat', RICHE), A('view', 'cmp'), A('cmpMode', 'bal'), A('cmpTog', '2')]),
  ('feuille-capture', [('etat', lambda s: s['settings'].update(share=True)), ('js', "sessionStorage.setItem('cap', 'QUJD'); window.soldeShare()")]), ('feuille-capture-masquee', [('etat', lambda s: s['settings'].update(share=True, hidden=True)), ('js', "sessionStorage.setItem('cap', 'QUJD'); window.soldeShare()")]),
  ('accueil-mix-quotidien', [('etat', lambda s: s['settings'].update(mix={'q': True}, names=True))]), ('epargne-projets-dates', [('etat', PROJETS), A('tab', 'savings')]),
  ('accueil-dimanche', [('jour', 2026, 12, 13)]), ('accueil-dimanche-ticket', [('etat', lambda s: s['settings'].update(ticket=True)), ('jour', 2026, 12, 13)]), ('notif-ticket', [('etat', lambda s: s['settings'].update(ticket=True))] + SET('notif')),
  ('accueil-printemps', [('jour', 2027, 4, 28)]), ('accueil-printemps-replie', [('jour', 2027, 4, 28), A('fiscFold')]), ('fisc-printemps', [('jour', 2027, 4, 28), A('fiscOpen')]),
  ('accueil-sous-zero', [('etat', SOUS_ZERO)]), ('accueil-sous-zero-voir', [('etat', SOUS_ZERO), ('c', '[data-a=alSee]')]), ('feuille-sous-zero-virer', [('etat', SOUS_ZERO), ('c', '[data-a=alMove]')]), ('accueil-soldes-anciens', [('etat', SOLDES_ANCIENS)]),
  ('epargne', [A('tab', 'savings')]), ('epargne-tout', [A('tab', 'savings'), A('svPeriod', 'all')]), ('epargne-2025', [A('tab', 'savings'), A('svYear', '2025')]),
  ('bourse', [A('tab', 'invest')]), ('bourse-stats', [A('tab', 'invest'), A('openStats')]),
  ('reglages', [A('tab', 'settings')]), ('budget', [A('tab', 'budget')]), ('budget-riche', BU(RICHE)), ('budget-masque', [('etat', RICHE), A('hide'), A('tab', 'budget')]), ('budget-mois-type', BU(lambda s: s.update(log=[], history=[]))),
  ('budget-vide', BU(lambda s: s.update(log=[], history=[], monthly=[], extras=[], trips=[], recv=[], pend=[], savings=[], sit=None, pay={'day': 28, 'salary': 0, 'list': [], 'status': ''}, daily={'on': False, 'amount': 0}))),
  ('budget-depasse', BU(PLUS('Réparation de la voiture', -190000))), ('budget-rentree', BU(PLUS('Remboursement', 5000))), ('budget-projet', MES() + [A('tab', 'budget')]), ('budget-composer', BU(lambda s: (RICHE(s), s['settings'].update(mix={'q': True, 'mat': True})))),
  ('chaque-mois', [('etat', CMOIS)] + SET('monthly') + [A('fold', 'cm-off')]), ('chaque-mois-carte', CDT + SET('monthly')), ('chaque-mois-masque', [A('hide')] + SET('monthly')), ('chaque-mois-lecture', [('etat', CMOIS)] + SET('monthly') + [('mesure', 'cm', .27, .27, 0)]),
  ('chaque-mois-vide', [('etat', lambda s: s.update(monthly=[], pay={'day': 28, 'salary': 0, 'list': [], 'status': ''}))] + SET('monthly')),
  ('budget-sans-options', BU(lambda s: (RICHE(s), s['settings'].update(abos=False, flux=False, compare=False, prog=False)))), ('budget-raccourcis', RACB()), ('budget-raccourcis-vides', BU(NEUF)), ('budget-raccourcis-vides-coupees', BU(lambda s: (NEUF(s), s['settings'].update({k: False for k in ['xray', 'age', 'cible', 'etale', 'wrap', 'bilan', 'dort', 'chute', 'envies', 'biens', 'flux', 'abos', 'compare']})))), ('budget-raccourcis-vides-bourse', BU(lambda s: (NEUF(s), json.loads(STATE)['invest'] and s.update(invest=json.loads(STATE)['invest']), s['invest'].update(cache={})))),
  ('accueil-avec-projets', [('etat', RACC), ('c', 'button.dr')]), ('accueil-hors-projets', [('etat', RACC), ('c', 'button.dr'), ('c', 'button.dr')]), ('accueil-avec-projets-masque', [('etat', lambda s: (RACC(s), CACHE(s))), ('c', 'button.dr')]), ('budget-raccourcis-ete', RACB(lambda s: (RACC(s), s['settings'].update(annee=False)))), ('budget-raccourcis-masque', RACB(lambda s: (RACC(s), CACHE(s)))), ('budget-raccourcis-film', RACB() + [('c', '[data-a=filmOpen]')]), ('budget-raccourcis-coupees', RACB(RACO)), ('budget-raccourcis-simple', RACB(RACO) + [A('tab', 'settings'), A('sub', 'options'), A('featModel', 'simple'), A('tab', 'budget')]), ('budget-raccourcis-pdf', RACB() + [('c', '.ra [data-a=rpOpen]')]), ('budget-raccourcis-ticket', RACB() + [('c', '.ra [data-v=recap]')]), ('budget-raccourcis-peu', BU(lambda s: (RACC(s), s.update(savings=[], goods=[], loans=[]), s['invest'].update(holdings=[], accounts=[]), s['settings'].update(envies=False, dort=False, annee=False, etale=False, bilan=False, cascade=False, age=False), s.update(trips=[])))), ('budget-poste', BU(PLUS('Réparation de la voiture', -9000)) + [A('buGo', 'exc')]),
  ('parcours-retour', SET('monthly') + [A('fluxGo'), A('sitOpen'), A('navBack'), A('navBack')]), ('parcours-retour-aide', SET('help') + [A('sub', 'pay')]), ('parcours-retour-bilan', SET('hist') + [A('view', 'cycles'), A('bilanOpen', '20784')]),
] + [('reglages-' + s, SET(s)) for s in ['banks', 'monthly', 'prog', 'pay', 'daily', 'calc', 'notif', 'trips', 'collect', 'ai', 'options', 'display', 'data', 'pc', 'help', 'hist', 'log']] + [
  ('reglages-daily-anticiper', SET('daily') + [A('envStep', '20801:100'), A('envStep', '20801:100')]), ('reglages-daily-cycle-suivant', SET('daily') + [A('cycNav', '1'), A('envStep', '20829:100')]), ('reglages-pc-appairage', SET('pc') + [A('mirPair', '1')]), ('reglages-pc-oublie', SET('pc') + [A('mirForget')]),
  ('reglages-notif-low', SET('notif') + [A('kindOpt', 'low')]), ('reglages-notif-saisie', SET('notif') + [A('replyTog')]), ('reglages-notif-tuile', SET('notif') + [A('addTile')]), ('feuille-hist-banque', SET('hist') + [A('histBank', 'LCL')]), ('feuille-hist-banque-tout', SET('hist') + [A('histBank', 'BoursoBank'), A('hbRange', 'all')]), ('feuille-banque-historique', SET('banks') + [A('editBank', 'b1'), A('histBank', 'LCL')]), ('reglages-hist-stats', SET('hist') + [A('histView', 'stats')]),
  ('feuille-rav', [A('ravOpen')]), ('feuille-rav-masque', [A('hide'), A('ravOpen')]), ('feuille-rav-riche', [('etat', RICHE), A('ravOpen')]),
  ('feuille-rav-saisi-auj', [('etat', SAISI_AUJ), A('ravOpen')]), ('feuille-mix', [A('mixOpen')]), ('feuille-mix-masque', [A('hide'), A('mixOpen')]), ('reglages-trips-frise', [('etat', FRISE)] + SET('trips')), ('reglages-trips-lecture', [('etat', FRISE)] + SET('trips') + [('js', FINGERS % "f('pointerdown',1,130,true);f('pointerup',1,130,true)")]), ('reglages-trips-decale', [('etat', FRISE)] + SET('trips') + [('js', FINGERS % "f('pointerdown',1,200,true);f('pointerdown',2,300,false);f('pointermove',1,20,true);f('pointermove',2,120,false);f('pointerup',1,20,true);f('pointerup',2,120,false)")]),
  ('reglages-hist-tout', SET('hist') + [A('histRange', 'all')]), ('reglages-hist-jour', SET('hist') + [A('hDayT', '20790')]),
  ('reglages-hist-jour-zoom', SET('hist') + [A('hDayT', '20790'), A('histSel', '3')]),
  ('hist-marge', [('etat', CYC([300, 1200, -400, None, None, 3600, 900, 800]))] + SET('hist')), ('hist-exceptionnel', [('etat', CYC([-400, -9000, 300, None, -200, 500], exc=1))] + SET('hist')), ('hist-une', [('etat', CYC([]))] + SET('hist')), ('hist-deux', [('etat', CYC([-5200]))] + SET('hist')),
  ('hist-tri', [('etat', ANNEES)] + SET('hist') + [A('histTri')]), ('hist-tri-ferme', [('etat', RICHE)] + SET('hist') + [A('histFilter', 'big'), ('c', '[data-a=histTri]')]), ('hist-semaine', [('etat', RICHE)] + SET('hist') + [A('histRange', 'w')]), ('hist-mesure', [('etat', RICHE)] + SET('hist') + [MES2('hist', .6, .95), A('close')]), ('hist-carte', CDT + SET('hist')),
  ('journal-paies', [('etat', RICHE)] + SET('hist')), ('journal-paie-ouverte', [('etat', RICHE)] + SET('hist') + [A('histCyc', '20753')]), ('journal-paie-repliee', [('etat', RICHE)] + SET('hist') + [('c', '.hj[aria-expanded=true]')]),
  ('journal-paie-entiere', [('etat', RICHE)] + SET('hist') + [('c', '.hj-more')]), ('journal-annee', [('etat', ANNEES)] + SET('hist') + [A('histYear', '2025')]), ('journal-filtre', [('etat', RICHE)] + SET('hist') + [A('histFilter', 'big')]),
  ('journal-inhabituels', [('etat', RICHE)] + SET('hist') + [('c', '[data-a=histOdd]')]), ('journal-masque', [('etat', RICHE), A('hide')] + SET('hist')),
  ('aide-recherche', SET('help') + [('f', '#hq', 'virement')]), ('aide-recherche-phrase', SET('help') + [('f', '#hq', 'dividendes')]), ('aide-recherche-rien', SET('help') + [('f', '#hq', 'xyzzy')]),
  ('aide-reponse', SET('help') + [('f', '#hq', 'annulée puis rendue'), ('c', '#hq-r .hp-r')]), ('aide-tout', SET('help') + [A('helpOpen', '*'), A('helpTh', 'mois')]), ('aide-geste', SET('help') + [A('helpOpen', 'd:maj')]),
  ('aide-fonction', SET('help') + [A('helpOpen', 'f:month')]), ('aide-guide', SET('help') + [A('helpOpen', 'g:hist')]), ('aide-placement', SET('help') + [A('helpOpen', 'a:la')]),
  ('aide-retour', SET('help') + [('f', '#hq', 'salaire'), ('c', '#hq-r .hp-r'), A('helpGo', 'sub:pay'), A('navBack'), A('navBack')]), ('carte-aide-geste', CDT + SET('help') + [A('helpOpen', 'd:retrait')]),
  ('feuille-op-nouvelle', [A('newExtra')]), ('feuille-op-x9', [A('editOp', 'x9')]), ('feuille-regle-nouvelle', [A('newRule')]), ('feuille-regle-exemple', [A('newRule'), A('formSet', '12', k='day'), A('tpl', 'Taxe foncière')]), ('feuille-regle-rentree', [A('newRule'), A('formSet', 'in', k='sign')]), ('feuille-regle-incomplete', [A('newRule'), ('f', '#f-amount', '50'), ('f', '#f-label', 'Eau'), A('saveOp')]),
  ('feuille-regle-jour', SET('monthly') + [A('editRule', 'mq'), A('formSet', '1', k='dayOpen'), A('formSet', '31', k='day')]), ('feuille-regle-apres-paie', [('etat', lambda s: s['monthly'][0].update(ap=1))] + SET('monthly') + [A('editRule', 'm0')]),
  ('feuille-regle-mq', SET('monthly') + [A('editRule', 'mq')]),
  ('feuille-nouvelle-version', SET('log') + [A('checkUpd')]), ('feuille-nouveautes', [('js', "localStorage.setItem('solde.news', '4.3.20')"), ('etat', lambda st: None)]), ('reglages-log-nouveautes', [('js', "localStorage.setItem('solde.news', '4.3.20')"), ('etat', lambda st: None), A('newsLog')]), ('feuille-maj', [A('openUpdate')]), ('feuille-maj-a-part', [A('openUpdate'), A('updSep')]), ('feuille-maj-verif', [A('openUpdate'), ('f', '#u-b1', '192'), A('saveUpdate')]),
  ('feuille-maj-net', [A('openUpdate'), ('f', '#u-b1', '1850,40')]), ('feuille-maj-net-decoche', [A('openUpdate'), ('f', '#u-b1', '1850,40'), ('ch', '[data-ch=late]', None)]),
  ('feuille-regle-arreter', SET('monthly') + [A('editRule', 'mv'), A('formSet', 'stop', k='act')]), ('feuille-regle-rendue', SET('monthly') + [A('editRule', 'm6'), A('ruleRefund')]), ('feuille-regle-supprimer', SET('monthly') + [A('editRule', 'mv'), A('formSet', 'del', k='act')]), ('feuille-porte-monnaie', SET('banks') + [A('addWallet')]), ('feuille-banque', SET('banks') + [A('editBank', 'b1')]), ('feuille-paie', SET('pay') + [('c', '[data-a=editPay]')]),
  ('feuille-paie-passee', SET('pay') + [A('addPastPay')]), ('reglages-pay-etat', SET('pay') + [A('payStatus', 'etat')]),
  ('feuille-semaine', [('c', '[data-a=weekOpen]')]), ('feuille-semaine-prec', [('c', '[data-a=weekOpen]'), A('weekNav', '-1')]),
  ('feuille-recv-nouvelle', [A('newRecv')]), ('feuille-recv-r1', [A('openRecv', 'r1')]), ('feuille-recv-r2', [A('openRecv', 'r2')]), ('feuille-recv-r3', [A('openRecv', 'r3')]),
  ('feuille-pend-nouvelle', [A('newPend')]), ('feuille-pend-p1', [A('openPend', 'p1')]),
  ('feuille-voyage-nouveau', [A('newTrip')]), ('feuille-voyage-t1', [A('editTrip', 't1')]), ('feuille-voyage-op', [A('newTripOp', 't1')]), ('feuille-voyage-op-x10', [A('editTripOp', 'x10')]),
  ('feuille-etsi', [A('wifOpen')]), ('feuille-projet-choix', [A('tab', 'savings'), A('projNew')]), ('feuille-projet-nouveau', [A('tab', 'savings'), A('projNew'), A('pjTo', 'sav')]), ('feuille-projet-difference', PO() + [A('potNew'), A('pjWhat')]), ('feuille-projet-en-poche', PO() + [A('projEdit', '0'), A('pjTo', 'buy')]), ('feuille-poche-en-projet', PO() + [A('potEdit', 'k1'), A('pjTo', 'sav')]), ('feuille-projet-0', [A('tab', 'savings'), A('projEdit', '0')]), ('epargne-projet-bourse', [A('tab', 'invest'), A('tab', 'savings'), A('projNew'), A('pjTo', 'sav'), ('f', '#pj-name', 'De côté'), ('f', '#pj-goal', '5000'), A('projAcc', 'l4'), ('c', '[data-a=projAcc][data-v^="i:"]'), A('projSave')]),
  ('feuille-virement', [A('moveNew')]), ('feuille-virement-v1', [A('moveEdit', 'v1')]),
  ('feuille-hist-modifier', SET('hist') + [A('histEdit', '3')]), ('feuille-hist-date-reelle', SET('hist') + [A('histEdit', '4')]), ('feuille-coherence', SET('hist') + [A('chkOpen')]), ('feuille-audit', SET('hist') + [A('audOpen')]),
  ('feuille-rapprochement', SET('hist') + [A('rcOpen', '3|LCL')]), ('feuille-patrimoine', [A('view', 'patri'), A('patriOpen')]),
  ('feuille-livret-0', [A('tab', 'savings'), A('openSaving', '0')]), ('feuille-livret-2', [A('tab', 'savings'), A('openSaving', '2')]), ('feuille-livret-3', [A('tab', 'savings'), A('openSaving', '3')]),
  ('feuille-livret-nouveau', [A('tab', 'savings'), A('newSaving')]), ('feuille-livret-op', [A('tab', 'savings'), A('openSaving', '0'), A('newSop')]),
  ('epargne-interets', [('etat', INTERETS), A('tab', 'savings')]), ('feuille-livret-interets', [('etat', INTERETS), A('tab', 'savings'), A('openSaving', '3')]), ('feuille-livret-op-interets', [('etat', INTERETS), A('tab', 'savings'), A('openSaving', '3'), A('newSop'), A('formSet', 'int', k='sign')]),
  ('feuille-dividende', [A('tab', 'invest'), ('c', '[data-a=divOpen]')]), ('feuille-ligne-dividendes', [A('tab', 'invest'), ('w', '[data-a=divAll]'), A('openDetail', '2')]), ('accueil-apres-paie', [A('upMore')]),
  ('feuille-livret-depart', [A('tab', 'savings'), A('openSaving', '0'), A('editStart')]), ('feuille-livret-taux', [A('tab', 'savings'), A('openSaving', '3'), A('newRate')]),
  ('feuille-livret-modifier', [A('tab', 'savings'), A('openSaving', '1'), A('editSaving')]),
  ('reglages-options-avance', SET('options') + [A('featModel', 'adv')]), ('reglages-options-garde', [('etat', RACC)] + SET('options') + [A('featModel', 'adv'), A('featModel', 'std')]), ('reglages-options-bulle', SET('options') + [('c', '.ft .ib')]), ('reglages-options-recherche', SET('options') + [('f', '#fq', 'fantome')]), ('reglages-options-recherche-rien', SET('options') + [('f', '#fq', 'xyzzy')]), ('reglages-synchro', [PRE, ('etat', SYNCHRO)] + SET('sync')), ('reglages-options-test', [PRE, ('etat', SYNCHRO)] + SET('options')), ('epargne-synchro', [PRE, ('etat', SYNCHRO), A('tab', 'savings')]),
  ('feuille-livret-synchro', [PRE, ('etat', SYNCHRO), A('tab', 'savings'), A('openSaving', '3')]), ('feuille-livret-synchro-op', [PRE, ('etat', SYNCHRO), A('tab', 'savings'), A('openSaving', '3'), A('editSop', 'yA')]),
  ('feuille-synchro-banques', [PRE, ('etat', SYNCHRO), A('syLinkOpen')]), ('feuille-synchro-accord', [PRE, ('etat', SYNCHRO), A('syLinkOpen'), A('syBank', 'Banque Exemple')]),
  ('feuille-synchro-comptes', [PRE, ('etat', SYNCHRO), A('syLinkOpen'), A('syBank', 'Banque Exemple'), ('f', '#sy-ret', 'https://localhost/solde?code=c0de1234'), A('syCode')]),
  ('feuille-ligne-nouvelle', [A('tab', 'invest'), A('newHolding')]), ('feuille-ligne-detail', [A('tab', 'invest'), A('openDetail', '0')]),
  ('ligne-1m', FI(0, A('detailRange', '1mo'))), ('ligne-5a', FI(0, A('detailRange', '5y'))), ('ligne-plus', FI(0, A('lnMore'))), ('ligne-devise', FI(2, A('lnMore'))),
  ('ligne-alertes', [('etat', ALERTES)] + FI(0, A('detailRange', '1y'))), ('ligne-alertes-1m', [('etat', ALERTES)] + FI(0, A('detailRange', '1mo'))), ('ligne-alerte-loin', [('etat', LOIN)] + FI(0, A('detailRange', '1mo'))), ('ligne-alerte-touchee', [('etat', ALERTES)] + FI(0, ('c', '.ln-al'))),
  ('ligne-achats', [('etat', LIGNES)] + FI(1)), ('ligne-achats-tous', [('etat', LIGNES)] + FI(1, A('lnAll'))), ('ligne-sans-ordre', [('etat', LIGNES)] + FI(3)), ('ligne-vendue', [('etat', LIGNES)] + FI(4)), ('ligne-non-cotee', [('etat', LIGNES)] + FI(5)), ('ligne-masquee', [A('hide')] + FI(0)),
  ('alerte-dessus', FI(0, A('soOpen', '0', k='above'))), ('alerte-dessous', FI(0, A('soOpen', '0', k='below'))), ('alerte-basse', FI(0, A('soOpen', '0', k='below'), ('f', '#so-v', '500'))), ('alerte-refusee', FI(0, A('soOpen', '0', k='below'), ('f', '#so-v', '700'))),
  ('feuille-ligne-modifier', [A('tab', 'invest'), A('editHolding', '0')]), ('feuille-ordre', [A('tab', 'invest'), A('newOrder', '0')]),
  ('feuille-ordre-o2', [A('tab', 'invest'), A('editOrder', '0', k='o2')]), ('feuille-compte', [A('tab', 'invest'), ('c', '[data-a=openAcct]')]),
  ('guide-bourse', [A('tab', 'invest'), A('bgOpenNew')]),
] + [('guide-' + g, [A('guideStart', g)]) for g in ['update', 'hist', 'savings', 'invest', 'patri']] + [
  ('guide-update-2', [A('guideStart', 'update'), A('guideNext')]),
] + [('guide-echeance-%d' % (k + 1), [('etat', NEUF), A('guideStart', 'echeance')] + x) for k, x in enumerate((lambda N, o, l, a, d, s: [[], [o], [o, l], [o, l, a, N], [o, l, a, N, d], [o, l, a, N, d, s], [o, l, a, N, d, s, N], [o, l, a, N, d, s, N, N], [o, l, A('guideEnd')], [N, N, N, N], [N, N, N, N, N]])(A('guideNext'), A('newExtra'), A('tpl', 'Loyer'), ('f', '#f-amount', '740'), A('formSet', '15', k='day'), A('saveOp')))] + [
  ('guide-aide-1', [('etat', NEUF), A('guideStart', 'aide')]), ('guide-aide-2', [('etat', NEUF), A('guideStart', 'aide'), A('guideNext')]), ('guide-aide-3', [('etat', NEUF), A('guideStart', 'aide'), A('guideNext'), A('guideNext')]), ('guide-aide-fait', [('etat', NEUF), A('guideStart', 'aide'), A('guideNext'), A('guideNext'), A('guideNext'), A('tab', 'home')]),
  ('guide-echeance-mois', [('etat', NEUF), A('guideStart', 'echeance'), A('newExtra'), A('tpl', 'Taxe foncière'), ('f', '#f-amount', '900'), A('guideNext'), A('formSet', '15', k='day')]), ('guide-echeance-rejoue', [A('guideStart', 'echeance')]), ('explication', [A('filmShow')]), ('explication-3', [A('filmShow'), A('filmTo', '2')]), ('feuille-op-vers-mois', [A('newExtra'), ('f', '#f-amount', '12,5'), ('f', '#f-label', 'Presse'), A('opKind', 'rule')]), ('feuille-op-retour', [A('newExtra'), ('f', '#f-label', 'Presse'), A('opKind', 'rule'), A('opKind', 'extra')]),
] + [('guide-poche-%d' % (k + 1), [('etat', SANS), A('guideStart', 'poche')] + x) for k, x in enumerate((lambda N, n, a, i: [[], [N], [N, N], [N, N, N], [N, N, N, n, N], [N, N, N, n, N, a, N], [N, N, N, n, N, a, N, N], [N, N, N, n, N, a, N, N, i, N], [N, N, N, n, N, a, N, N, i, N, A('potSave')]])(A('guideNext'), ('f', '#pn-n', 'PC portable'), ('f', '#pn-a', '800'), ('f', '#pn-i', '300')))] + [
  ('guide-poche-premiere-fois', [('etat', lambda s: (SANS(s), s['settings'].pop('gd'))), A('tab', 'savings'), A('potNew')]), ('guide-poche-manque', [('etat', lambda s: (SANS(s), s['settings'].pop('gd'))), A('tab', 'savings'), A('potNew'), A('potSave')]),
  ('guide-projet', [('etat', lambda s: (AISE(s), s.update(projects=[]))), A('guideStart', 'projet')]), ('guide-projet-2', [('etat', lambda s: (AISE(s), s.update(projects=[]))), A('guideStart', 'projet'), A('guideNext')]), ('guide-projet-3', [('etat', lambda s: (AISE(s), s.update(projects=[]))), A('guideStart', 'projet'), A('guideNext'), A('guideNext')]), ('guide-projet-premiere-fois', [('etat', lambda s: (AISE(s), s.update(projects=[]), s['settings'].pop('gd'))), A('tab', 'savings'), A('projNew'), A('pjTo', 'sav')]),
]
# Parcours : l'état S (et le journal d'audit) est figé à la fin, en plus de l'écran.
# Gestionnaire « change » (data-ch) : un cas par scène, sur un champ créé pour l'occasion (CH : clé, data-v, valeur ou case cochée)
CHANGES = [
  ('ticket', SET('options') + [CH('ticket', chk=True)]), ('carte', SET('options') + [CH('carte', chk=True)]), ('carte-couper', CDT + SET('options') + [CH('carte', chk=False)]), ('buyDaily', CDT + [A('buyNew'), CH('buyDaily', chk=False)]), ('ruleCard', CDT + SET('monthly') + [A('editRule', 'm8'), CH('ruleCard', chk=True)]),
  ('wdAuto', QS + [CH('wdAuto', chk=False)]),
  ('car', SET('options') + [CH('car', chk=True)]), ('car-couper', AU() + [CH('car', chk=False)]), ('caSet', AU('c:cA') + [CSL('H', 3)]), ('caSet-valeur', AU('c:cA') + [CSL('V', 90)]), ('cgDate', CGT), ('cgFirst', CGT + [A('bwNext'), ('ch', '[data-ch=cgFirst]', None)]),
  ('loc', SET('options') + [CH('loc', chk=True)]), ('loc-couper', LO() + [CH('loc', chk=False)]), ('loc-biens-coupes', LO() + [CH('biens', chk=False)]), ('lwPick', LO('g:gB', 'lie') + [A('lwEdit', 'lacc:gB'), ('ch', '#lw-rr', '+')]), ('lwPick-pret', LO('g:gB', 'lie') + [A('lwEdit', 'lacc:gB'), ('ch', '#lw-lrlB', '')]), ('lwStop', LO('g:gB', 'lie') + [A('lwEdit', 'lacc:gB'), A('lwSet', 'sep', k='acc'), ('ch', '[data-ch=lwStop]', None)]),
  ('lwPre', LO('g:gB') + [A('lwEdit', 'lrent:gB'), A('lwSet', 'meu', k='ty'), ('ch', '[data-ch=lwPre]', None)]), ('loAdd', LO('g:gB') + [A('locWk'), ('ch', '[data-ch=loAdd]', None)]), ('loCpt', LO('set') + [('ch', '#lo-cpt', '600')]), ('loCpt-faux', LO('set') + [('ch', '#lo-cpt', 'abc')]),
  ('biens', BD() + [CH('biens', chk=False)]), ('bdRule', BD() + [A('bdOpen', 'g:g1'), A('bdRules'), CH('bdRule', 'bt', chk=False)]), ('bwZone', BW('home') + [CH('bwZone', val='d75')]), ('bwGood', BD() + [A('bwEdit', 'l:l3'), CH('bwGood', val='g2')]),
  ('envies', PO() + [CH('envies', chk=False)]), ('potIco', PO() + [A('potEdit', 'k1'), CH('potIco', val='🎻')]), ('pbDate', PO() + [A('potBuy', 'k1'), CH('pbDate', val='2026-12-01')]), ('pbTake', PO() + [A('potBuy', 'k1'), CH('pbTake', chk=False)]), ('pbStop', PO() + [A('potBuy', 'k1'), CH('pbStop', chk=True)]), ('pjPots', PO() + [A('projEdit', '0'), CH('pjPots', chk=True), A('projSave')]),
  ('cascade', [CH('cascade', chk=False)]), ('abos', SET('monthly') + [CH('abos', chk=False)]), ('flux', SET('monthly') + [CH('flux', chk=False)]), ('frise', SET('trips') + [CH('frise', chk=False)]), ('vgPop', SET('options') + [CH('vgPop', chk=False)]), ('fisc', [CH('fisc', chk=False)]), ('bilan', [A('view', 'cycles'), CH('bilan', chk=False)]),
  ('compare', SET('hist') + [CH('compare', chk=False)]), ('dort', [A('tab', 'savings'), CH('dort', chk=False)]), ('aside', [CH('aside', chk=False)]), ('prog', [CH('prog', chk=False)]), ('mirror', SET('pc') + [CH('mirror', chk=False)]),
  ('names', [CH('names', chk=True)]), ('marks', [CH('marks', chk=True)]), ('volet', SET('notif') + [CH('volet', chk=True)]), ('share', [CH('share', chk=True)]), ('crop', [CH('crop', chk=True)]), ('frais', [CH('frais', chk=True)]), ('ghost', [CH('ghost', chk=True)]), ('wkAmt', [CH('wkAmt', chk=False)]), ('wkSep', [CH('wkSep', chk=True)]), ('cone', [CH('cone', chk=True)]), ('pkCarry', [CH('pkCarry', chk=True)]), ('mixQ', [A('mixOpen'), CH('mixQ', chk=True)]), ('mixPd', [A('mixOpen'), CH('mixPd', chk=True)]), ('mixMat', [A('mixOpen'), CH('mixMat', chk=True)]), ('workdays', [CH('workdays', chk=True)]),
  ('live', [CH('live', chk=True)]), ('surplus', [CH('surplus', chk=False)]),
  ('inspect', [CH('inspect', chk=False)]), ('aiOn', [CH('aiOn', chk=False)]), ('aiF', [CH('aiF:daily', chk=False)]), ('oled', [CH('oled', chk=True)]),
  ('featCol', [CH('featCol', chk=False)]), ('colOn', [CH('colOn', chk=False)]), ('patriCpt', [CH('patriCpt', chk=False)]), ('patriBorders', [CH('patriBorders', chk=True)]),
  ('etJour', [('etat', ETAL()), A('etNew'), CH('etJour', val='2026-12-14')]), ('etale', SET('options') + [CH('etale', chk=True)]), ('age', SET('hist') + [CH('age', chk=True)]), ('xray', [A('tab', 'invest'), CH('xray', chk=True)]), ('cible', [A('tab', 'invest'), CH('cible', chk=True)]), ('calcBar', SET('options') + [CH('calcBar', chk=True)]), ('chute', [A('tab', 'invest'), A('chOpen'), CH('chute', chk=False)]), ('wrap', [A('tab', 'invest'), CH('wrap', chk=False)]), ('annee', [A('view', 'patri'), CH('annee', chk=False)]), ('wrapPop', [CH('wrapPop', chk=False)]), ('wrapN', SET('notif') + [CH('wrapN', chk=False)]),
  ('capsOn', [CH('capsOn', chk=True)]), ('wHide', [CH('wHide', chk=True)]), ('recapSpend', [CH('recapSpend', chk=True)]), ('lock', [CH('lock', chk=True)]),
  ('netAll', SET('net') + [CH('netAll', chk=True)]), ('netAll-lever', NT('tout,insee') + SET('net') + [CH('netAll', chk=False)]), ('net-cours', SET('net') + [CH('net:cours', chk=False)]), ('net-logos', NT('logos') + SET('net') + [CH('net:logos', chk=True)]),
  ('net-claude', SET('net') + [CH('net:claude', chk=False)]), ('logos', [CH('logos', chk=True)]), ('realOn', [CH('realOn', chk=True)]), ('infl-vide', [CH('infl', val='')]), ('infl', [CH('infl', val='2,5')]), ('infl-hors', [CH('infl', val='80')]),
  ('payDay', [CH('payDay', val='28')]), ('payDay-faux', [CH('payDay', val='40')]),
  ('dailyAuto', [CH('dailyAuto', chk=True)]), ('dailyOn', [CH('dailyOn', chk=False)]), ('dailyAmt', [CH('dailyAmt', val='15,50')]), ('paceD', [CH('paceD', val='14')]), ('saving', [CH('saving', val='20')]),
  ('remindDay', [CH('remindDay', val='5')]), ('autoBackup', [CH('autoBackup', chk=False)]), ('hidden', [CH('hidden', chk=True)]), ('notifOn', [CH('notifOn', chk=False)]),
  ('notifTime', [CH('notifTime', val='08:30')]), ('notifTime-vide', [CH('notifTime', val='')]), ('notifLow', [CH('notifLow', val='100')]),
  ('histNote', [CH('histNote:3', val='Cadeau')]), ('histExc', [CH('histExc:3', val='12')]), ('histErr', [CH('histErr:3', chk=True)]),
  ('histPct', SET('hist') + [CH('histPct', chk=True)]), ('walletIn', SET('banks') + [A('addWallet'), CH('walletIn', chk=False)]), ('pfPct', [A('tab', 'invest'), CH('pfPct', chk=True)]),
  ('pfPct-compte', [A('tab', 'invest'), CH('pfPct', chk=True), ('c', '[data-a=openAcct]')]), ('pfPct-fiche', [A('tab', 'invest'), CH('pfPct', chk=True), A('openDetail', '0')]), ('hAct0', [CH('hAct0', val='9')]), ('hAct1', [CH('hAct1', val='7')]), ('inconnu', [CH('zzz', val='1')]),
  ('acctMin', [A('tab', 'invest'), ('c', '[data-a=openAcct]'), ('ch', '[data-ch^=acctMin]', '50')]),
  ('acctCash', [A('tab', 'invest'), ('c', '[data-a=openAcct]'), ('ch', '[data-ch^=acctCash]', '123,45')]),
  ('soOnce', FI(0, A('soOpen', '0', k='below'), CH('soOnce', chk=False), A('soSave'))),
  ('wkMode', [('c', '[data-a=weekOpen]'), CH('wkMode', val='auto')]), ('wkAll', [('c', '[data-a=weekOpen]'), CH('wkMode', val='auto'), CH('wkAll', chk=True)]),
  ('late', [A('openUpdate'), ('ch', '[data-ch=late]', None)]), ('passed', [A('openUpdate'), ('ch', '[data-ch=passed]', None)]),
  ('tripIco', [A('newTrip'), CH('tripIco', val='🎄🎁')]), ('tmSw', TR() + [A('tmOpen'), CH('tmSw', 'real', chk=False)]), ('tmDay', TR(dict(FETE, days={'20797': 3000})) + [A('tmOpen'), ('ch', '.tr-sel', '20798')]), ('mvRule', [A('moveNew'), CH('mvRule', chk=True)]), ('featGrp', SET('options') + [CH('featGrp', v='0.1', chk=False)]), ('sync', [PRE, ('etat', SYNCHRO)] + SET('options') + [CH('sync', chk=False)]), ('mvSeen', [A('moveEdit', 'v1'), CH('mvSeen', chk=True)]),
  ('virement-champ', [A('moveNew'), ('chs-in', 'lab', 'Essai')]),
  ('obNotif', [CH('obNotif', chk=False)]),
  ('bgOpen', [A('tab', 'invest'), A('bgOpenNew'), CH('bgOpen', val='2025-01-01')]), ('bgRetire', [A('tab', 'invest'), A('bgOpenNew'), CH('bgRetire', val='a2040')]),
  ('bgAbroad', [A('tab', 'invest'), A('bgOpenNew'), CH('bgAbroad', chk=True)]), ('bgAttach', [A('tab', 'invest'), A('bgOpenNew'), CH('bgAttach', chk=True)]),
  ('rpSub', [A('rpOpen'), CH('rpSub', val='Pour Papa et Maman')]), ('rpRound', [A('rpOpen'), CH('rpRound', chk=True)]), ('rpMono', [A('rpOpen'), CH('rpMono', chk=True)]),
]
JOURNEYS = [
  ('parcours-carte-activer', [A('cardSetOpen'), A('cardGo')]), ('parcours-carte-retrait', CDT + RET + [A('buySave')]), ('parcours-carte-achat', CDT + [A('buyNew'), ('f', '#buy-a', '12,50'), A('buySave')]), ('parcours-carte-achat-voyage', [('etat', CDPREV)] + PREV('2026-12-12', '45') + [A('buySave')]), ('parcours-carte-achat-prevu', CDT + [A('buyNew'), ('f', '#buy-a', '30'), A('formSet', 'x', k='day'), A('buySave')]),
  ('parcours-carte-maj', CDT + [A('openUpdate'), A('saveUpdate')]), ('parcours-carte-maj-solde', CDT + [A('openUpdate'), ('f', '#u-b1', '1850'), A('saveUpdate')]), ('parcours-carte-oui', [('etat', VU(CARTE)), ('jour', 2026, 12, 31), A('cardYes', '24323')]),
  ('parcours-carte-total', CDT + [A('cardTot', '24323'), ('f', '#cd-t', '350'), A('cardTotGo')]), ('parcours-carte-arret', CDT + [A('cardOff')]), ('parcours-carte-regle', CDT + SET('monthly') + [A('editRule', 'm8'), CH('ruleCard', chk=True), A('saveOp')]),
  ('parcours-loc', LG(8) + [A('bwSave')]), ('parcours-loc-autre', LG(8) + [A('lwMore')]), ('parcours-loc-sci', LG(8, 'ir', 'vide', 'sep') + [A('bwSave')]), ('parcours-loc-societe', LG(7, 'is', 'meu', 'cur') + [A('bwSave')]), ('parcours-loc-moitie', LG(8, 'few', 'meu') + [A('bwSave')]),
  ('parcours-loc-existant', [('etat', BIENS()), A('tab', 'savings'), A('bdOpen', 'g:g1'), A('lwOpen', 'g1'), A('bwNext'), A('bwNext'), ('f', '#bw-R-r', '880'), A('bwNext'), A('bwNext'), A('bwNext'), A('lwTmi', '11'), A('bwNext'), A('bwSave')]),
  ('parcours-loc-loyer', LO('g:gB', 'lie') + [A('locRent'), ('f', '#lo-r', '900'), A('locRentSave')]), ('parcours-loc-mois', LO('g:gB', 'lie') + [A('locOff', str(2026 * 12 + 11)), A('locOff', str(2026 * 12 + 6))]), ('parcours-loc-travaux', LO('g:gB') + [A('locWk'), ('f', '#lo-a', '350'), ('f', '#lo-n', 'Peinture'), ('f', '#lo-d', '2026-11-20'), A('locWkSave')]),
  ('parcours-loc-fin', LO('g:gB', 'lie') + [A('locEnd'), ('f', '#lo-d', '2027-01-31'), A('locEndSave'), A('locEnd'), ('f', '#lo-d', '2026-12-31'), A('locEndSave')]), ('parcours-loc-reste', LO('g:gB', 'lie') + [A('locEnd'), ('f', '#lo-d', '2027-01-31'), A('locEndSave'), A('locEnd'), A('locEndDel')]), ('parcours-loc-reloue', LO('g:gB', 'lie') + [A('locEnd'), ('f', '#lo-d', '2026-10-31'), A('locEndSave'), A('locBack'), ('f', '#lo-d', '2027-01-01'), A('locBackSave')]), ('parcours-loc-retirer', LO('g:gB', 'lie') + [A('locSet'), A('locDel'), A('locDel')]),
  ('parcours-loc-meuble', LO('impot', 'lie') + [A('lwMeu', 'gB'), ('f', '#bw-R-chd', '2026-09-01'), A('bwSave')]), ('parcours-loc-a-part', LO('g:gB', 'lie') + [A('lwEdit', 'lacc:gB'), A('lwSet', 'sep', k='acc'), A('bwSave')]), ('parcours-loc-relier', LO('g:gB') + [A('lwEdit', 'lacc:gB'), ('ch', '#lw-rr', '+'), ('ch', '#lw-lrlB', '+'), A('bwSave')]),
  ('parcours-loc-part', LO('set', 'co') + [A('locCo', 'c1'), ('f', '#lo-p', '75'), A('locCoSave')]), ('parcours-loc-deficits', LO('set') + [A('locDef'), ('f', '#lo-v', '1200'), A('locDefSave')]), 
  ('parcours-voiture', CG(5) + CGL + [A('bwSave')]), ('parcours-voiture-loa', AU('c:cA', 'cmp') + [A('carSigned', 'cA'), A('carSign', 'loa'), ('f', '#bw-F-i', '2026-12-01'), A('bwNext'), A('bwSave')]), ('parcours-voiture-comptant', AU('c:cA', 'cmp') + [A('carSigned', 'cA'), A('carSign', 'cash'), A('bwSave')]), ('parcours-voiture-credit', AU('c:cA', 'cmp') + [A('carSigned', 'cA'), A('carSign', 'cr'), A('bwNext'), A('bwNext'), A('bwSave')]),
  ('parcours-voiture-suivre', CG(4, 'own') + [A('bwSave')]), ('parcours-voiture-tard', CGT + [A('bwNext'), A('bwSave')]), ('parcours-voiture-reconnue', CGR + [A('bwSave')]), ('parcours-voiture-facon', AU('c:cA', 'payer') + [A('cgEdit', 'cways:cA'), A('cgSet', 'lld', k='on'), A('bwNext')] + CGL + [A('bwSave')]), ('parcours-voiture-taux', AU('c:cA') + [A('carPl', 'cA'), ('f', '#ca-pl', '3'), A('carPlSave')]),
  ('parcours-voiture-loyer', AU('l:lA', 'lie') + [A('cgEdit', 'cdeal:lA'), ('f', '#bw-loa-a', '399'), A('bwSave')]), ('parcours-voiture-delier', AU('l:lA', 'lie') + [A('cgEdit', 'crule:lA'), A('cgSet', '', k='rule'), A('bwSave')]), ('parcours-voiture-jour', [('etat', AUTO('lie'))] + SET('monthly') + [A('editRule', 'lv'), A('formSet', '1', k='dayOpen'), A('formSet', '3', k='day'), A('saveOp')]), ('parcours-voiture-compteur', AU('l:lA') + [A('carKm', 'lA'), ('f', '#ca-k', '33650'), A('carKmSave')]), ('parcours-voiture-valeur', AU('l:lA') + [A('carVal', 'lA'), ('f', '#ca-v', '15000'), A('carValSave')]),
  ('parcours-voiture-rendue', AU('l:lA', 'lie') + [A('carEnd', 'lA'), A('carEndSave')]), ('parcours-voiture-achetee', AU('l:lA', 'lie', 'fini') + [A('carEnd', 'lA'), A('formSet', 'buy', k='how'), A('carEndSave')]), ('parcours-voiture-reprise', AU('l:lA', 'achetee') + [A('carBack', 'lA')]), ('parcours-voiture-retirer', AU('l:lA', 'lie') + [A('carDel', 'lA'), A('carDel', 'lA')]), ('parcours-voiture-supprimer', AU('c:cA') + [A('carDel', 'cA'), A('carDel', 'cA')]),
  ('parcours-loc-bien-efface', LO('', 'lie') + [A('bdOpen', 'g:gB'), A('bwEdit', 'g:gB'), A('bwDel')]),
  ('parcours-etaler', [('etat', ETAL([0, 14, 9000])), ('c', '.et-q'), ('f', '[data-in=etal][data-v=l]', 'Plein'), ('js', "(() => { const e = document.getElementById('et-r'); e.value = 10; e.dispatchEvent(new Event('input', { bubbles: true })); })()"), ('c', '#et-ok')]),
  ('parcours-etaler-vue', [('etat', ETAL([0, 14, 9000], spr=[8400, 7, 'Courses'])), A('weekOpen', '20794'), ('c', '.sheet [data-a=etVu]'), ('c', '.sheet [data-a=etOpen]'), ('f', '#et-a', '70'), ('c', '#et-ok')]), ('parcours-etaler-main', [('etat', ETAL()), A('newExtra'), ('f', '#f-amount', '84'), ('c', '.sheet [data-a=etNew]'), ('c', '#et-ok')]), ('parcours-etaler-attendue', [('etat', ETAL(att=[[0, 8400, 'Courses']])), A('openUpdate'), ('f', '.sheet input[id^=u-]', '522,49'), ('c', '[data-a=saveUpdate]')]),
  ('parcours-etaler-deux', [('etat', ETAL([0, 14, 9000], spr=[5000, 7, 'Courses'])), A('etOpen', '67'), ('f', '#et-a', '30'), ('c', '#et-ok')]), ('parcours-etaler-arret', [('etat', ETAL([0, 14, 9000], spr=[8400, 7, 'Courses'])), A('etOpen', '67', k='c1'), A('etDel')]),
  ('parcours-alerte', FI(0, A('soOpen', '0', k='below'), ('f', '#so-v', '575,5'), A('soSave'))), ('parcours-alerte-retiree', FI(0, A('soOpen', '0', k='above'), A('soDel'))),
  ('parcours-alerte-sonnee', [('etat', UNEFOIS), ('js', "sessionStorage.setItem('hits', JSON.stringify({ 'CW8.PA|below|560|1': { in: true, d: '2026-12-08', p: 558.4 } }))"), ('jour', 2026, 12, 9)] + FI(0)),
  ('parcours-cible-achete', [('etat', CIB(8, 30, 45, 25)), A('ordOpen', 'mo@24323'), ('c', '[data-a=tgDone]')]), ('parcours-cible-choisie', [('etat', CIB(15)), A('tgOpen'), A('tgPut', '0:-5'), ('c', '[data-a=tgSet]')]), ('parcours-cible-retiree', [('etat', CIB(15, 50, 30, 20)), A('tgOpen'), ('c', '[data-a=tgOff]')]),
  ('parcours-ordre-programme', ORD(8) + [('f', '#od-price', '25,28'), ('f', '#od-fees', '1,5'), A('ordOk')]), ('parcours-ordre-programme-plus-tard', ORD(8) + [A('ordPaid'), ('c', '[data-a=ordOpen]'), A('ordNo')]),
  ('parcours-poche', PO() + [A('potNew'), ('f', '#pn-n', 'Casque'), ('f', '#pn-a', '120'), ('f', '#pn-i', '40'), A('potSave')]), ('parcours-poche-nom', PO(lambda s: (SANS(s), s['moves'][0].update(lab='Virement vélo'))) + [A('potNew'), A('potAcc', 'l1'), ('f', '#pn-n', 'Vélo'), ('f', '#pn-a', '900'), ('c', '[data-a=potTie]'), A('potSave')]), ('parcours-poche-corrigee', PO() + [A('potEdit', 'k1'), ('f', '#pn-a', '900'), ('f', '#pn-i', '350'), A('potSave')]), ('parcours-poche-deplacee', PO() + [A('potEdit', 'k1'), A('potAcc', 'l2'), A('potSave')]), ('parcours-poche-supprimee', PO() + [A('potEdit', 'k1'), A('potDrop')]), ('parcours-projet-achat', PO() + [A('projNew'), A('pjTo', 'buy'), ('f', '#pn-n', 'Casque'), ('f', '#pn-a', '120'), A('potSave')]), ('parcours-projet-en-poche', PO() + [A('projEdit', '0'), A('pjTo', 'buy'), A('potSave')]), ('parcours-poche-en-projet', PO() + [A('potEdit', 'k1'), A('pjTo', 'sav'), A('projSave')]),
  ('parcours-poche-achetee', PO() + [A('potBuy', 'k1'), ('f', '#pb-a', '749'), A('potBuyGo')]), ('parcours-poche-achetee-arret', PO(PLEINE) + [A('potBuy', 'k1'), CH('pbStop', chk=True), A('potBuyGo')]), ('parcours-poche-achetee-sans-reprise', PO() + [A('potBuy', 'k1'), CH('pbTake', chk=False), A('potBuyGo')]), ('parcours-poche-reconnue', [('etat', IMPREVU), ('c', '[data-a=potWas]'), A('potBuyGo')]), ('parcours-poche-pas-elle', [('etat', IMPREVU), ('c', '[data-a=potWasNot]')]), ('parcours-poche-plus-tard', [('etat', PLEINE), ('c', '[data-a=potMute]')]),
  ('parcours-poche-versement', PO() + [A('potPay', 'k1'), ('f', '#mv-amt', '150'), A('moveSave')]), ('parcours-poche-mensuel', PO() + [A('potPay', 'k2'), ('f', '#mv-amt', '20'), CH('mvRule', chk=True), A('moveSave')]), ('parcours-poche-retrait', PO() + [A('moveNew', 's:l1'), ('ch', '#mv-to', 'cc:b1'), A('formSet', 'k2', k='potF'), ('f', '#mv-amt', '60'), A('moveSave')]), ('parcours-poche-depuis-virement', PO(SANS) + [A('moveNew'), ('ch', '#mv-to', 's:l1'), ('f', '#mv-amt', '50'), ('c', '[data-a=potFrom]'), ('f', '#pn-n', 'Vélo'), ('f', '#pn-a', '180'), A('potSave'), A('moveSave')]), ('parcours-poche-operation', PO1() + [A('newSop'), ('f', '#so-amt', '70'), A('formSet', 'k2', k='pot'), A('saveSop')]),
  ('parcours-envies-reprises', PO(ENVIES)), ('parcours-guide-poche', [('etat', lambda s: (SANS(s), s['settings'].pop('gd'))), A('tab', 'savings'), A('potNew'), ('f', '#pn-n', 'PC portable'), A('guideNext'), ('f', '#pn-a', '800'), A('guideNext'), A('guideNext'), ('f', '#pn-i', '300'), A('guideNext'), ('c', '[data-a=potSave]')]),
  ('parcours-reprise-comptes', RI('cpt', 1) + [('ch', '[data-ch=riName]', 'BoursoBank'), A('riSave'), ('js', 'new Promise(r => setTimeout(r, 300))')]),
  ('parcours-reprise-bourse', RI('inv', 1) + [('ch', '[data-ch=riPick][data-v="1"]', ''), A('riSave'), ('js', 'new Promise(r => setTimeout(r, 400))')]),
  ('parcours-maj', [A('openUpdate'), ('f', '#u-b1', '1850,40'), ('f', '#u-b2', '348,90'), ('ch', '[data-ch=late]', None), A('saveUpdate')]),
  ('parcours-maj-a-part', [A('openUpdate'), A('updSep'), ('f', '#sep-amt', '25'), ('f', '.upd-sep-l', 'Cartes'), ('f', '#u-b1', '1825,40'), A('saveUpdate'), A('updOk')]),
  ('parcours-op-ajout', [A('newExtra'), ('f', '#f-amount', '45'), ('f', '#f-label', 'Pharmacie'), ('f', '#f-date', '2026-12-10'), A('saveOp')]),
  ('parcours-op-modif', [A('editOp', 'x9'), ('f', '#f-amount', '150'), A('saveOp')]),
  ('parcours-regle-montant', SET('monthly') + [A('editRule', 'mq'), ('f', '#f-amount', '12,49'), ('c', '.sheet .seg[data-k=effN]:nth-child(2)'), A('saveOp'), A('editRule', 'mq')]),
  ('parcours-regle-arret', SET('monthly') + [A('editRule', 'mv'), A('formSet', 'stop', k='act'), A('formSet', '1', k='stopN'), A('ruleStopGo')]),
  ('parcours-abo-remettre', [A('aboGo'), A('aboSet', 'm6:1'), A('aboOpen', 'm9'), A('aboSet', 'm9:0')]),
  ('parcours-regle-rendue', SET('monthly') + [A('editRule', 'm6'), A('ruleRefund'), ('f', '#rp-i', '2026-12-20'), A('ruleRefundGo'), A('tab', 'home')]),
  ('parcours-regle-ajout', [A('newRule'), ('f', '#f-amount', '12,99'), ('f', '#f-label', 'Musique'), A('formSet', '16', k='day'), A('saveOp')]), ('parcours-regle-exemple', [A('newRule'), A('formSet', '12', k='day'), A('ruleEv', '3'), A('tpl', 'Taxe foncière'), A('formSet', '24325', k='mk'), ('f', '#f-amount', '210'), A('saveOp')]),
  ('parcours-regle-mois', [('etat', lambda s: s['monthly'].append({'id': 'tr', 'day': 31, 'amount': -9000, 'label': 'Charges', 'on': True, 'from': 20000, 'every': 3, 'mk': 24314}))] + SET('monthly') + [A('editRule', 'tr'), A('formSet', '24324', k='mk'), A('formSet', '24323', k='mk'), ('f', '#f-label', 'Charges, eau'), A('saveOp')]), ('parcours-regle-jour', SET('monthly') + [A('editRule', 'mq'), A('formSet', '1', k='dayOpen'), A('formSet', '3', k='day'), A('saveOp')]),
  ('parcours-voyage', [A('newTrip'), ('f', '#t-name', 'Rome'), ('f', '#t-start', '2027-01-08'), ('f', '#t-end', '2027-01-11'), ('f', '#t-budget', '350'), A('saveTrip')]),
  ('parcours-voyage-emoji', [A('newTrip'), ('f', '#t-name', 'Noël'), A('formSet', '🎄', k='ico'), ('f', '#t-start', '2026-12-20'), ('f', '#t-end', '2026-12-26'), ('f', '#t-budget', '250'), A('saveTrip'), A('tab', 'home')]),
  ('parcours-interets', [('etat', INTERETS), A('tab', 'savings'), A('intAll'), A('openSaving', '3')]),
  ('parcours-interets-saisis', [('etat', INTERETS), A('tab', 'savings'), A('openSaving', '3'), ('c', '.sheet [data-a=intOpen]'), ('f', '#so-amt', '4,20'), A('saveSop')]),
  ('parcours-interets-ecartes', [('etat', INTERETS), A('tab', 'savings'), A('openSaving', '3'), ('c', '.sheet [data-a=intOpen]'), A('intNo')]),
  ('parcours-dividendes', [A('tab', 'invest'), ('w', '[data-a=divAll]'), A('divAll'), A('openStats')]),
  ('parcours-dividende-ecarte', [A('tab', 'invest'), ('c', '[data-a=divOpen]'), A('divNo')]),
  ('parcours-voyage-op', [A('newTripOp', 't1'), ('f', '#f-amount', '80'), ('f', '#f-label', 'Musée'), ('f', '#f-date', '2026-12-19'), A('saveTripOp')]),
  ('parcours-projet-reste', [A('openTrip', 't1'), A('tripMode', '1')]),
  ('parcours-projet-noel', [A('newTrip'), ('f', '#t-name', 'Noël')]),
  ('parcours-projet-retrouvee', [('etat', NOEL), A('openTrip', 'tn'), A('newTripOp', 'tn'), ('f', '#f-amount', '140')]),
  ('parcours-projet-retrouvee-histo', [('etat', NOEL), A('newTripOp', 'tn'), ('f', '#f-amount', '140'), ('f', '#f-label', 'Cadeau'), A('saveTripOp')] + SET('hist')),
  ('parcours-projet-maj', [('etat', NOEL), A('newTripOp', 'tn'), ('f', '#f-amount', '60'), ('f', '#f-label', 'Repas'), A('formSet', 'wait', k='st'), A('saveTripOp'), A('openUpdate'), ('f', '#u-b1', '1700')]),
  ('parcours-mesure', [('etat', NOEL), A('openTrip', 'tn'), A('tripMode', '2'), A('tmStep', '-100', k='per'), A('tmAdd', 'we'), A('tmAdd', 'day'), A('tmSet', 'day', k='big'), CH('tmSw', 'carry', chk=True), CH('tmSw', 'sav', chk=True), A('tmApply')]),
  ('parcours-mesure-clavier', [('etat', NOEL), A('openTrip', 'tn'), A('tripMode', '2'), ('f', '#tm-per', '7,50'), A('tmDay', '20797'), ('f', '#tm-d20797', '40'), A('tmApply'), A('tab', 'home')]),
  ('parcours-mesure-modele', TR() + [A('tmOpen'), A('tmTpl', 'trip'), A('tmAdd', 'keep'), A('tmStep', '100', k='keep'), A('tmApply')]), ('parcours-mesure-simple', TR() + [A('tripMode', '1'), A('tripMode', '2')]),
  ('parcours-selon', QS), ('parcours-selon-main', QS + WDK(5, 'PageDown', 'PageDown', 'ArrowUp') + WDK(0, 'ArrowUp')), ('parcours-selon-remis', QS + [A('wdReset')]), ('parcours-selon-pareil', QS + [A('wdSet', '0')]),
  ('parcours-selon-lundi', [('etat', HAB({'on': True, 'auto': True, 'P': [{'i': 20787, 'w': [400, 1000, 1100, 1200, 1700, 3700, 700]}]})), ('jour', 2026, 12, 15)]),
  ('parcours-mesure-budget', TR(budget=25000) + [('c', '.tr-up')]), ('parcours-mesure-budget-panneau', TR(budget=25000) + [A('tmOpen'), ('c', '#tm-pv .tr-up'), A('tmApply')]),
  ('parcours-mesure-nouveau', [A('newTrip'), ('f', '#t-name', 'Travaux'), ('f', '#t-budget', '600'), A('formSet', '2', k='home'), A('saveTrip')]),
  ('parcours-mesure-exception', TR() + [A('newTripOp', 'tn'), ('f', '#f-amount', '60'), ('f', '#f-label', 'Repas'), A('tripOpSp', 'apart'), A('saveTripOp')]),
  ('parcours-mesure-maj', MES() + [A('newTripOp', 'tn'), ('f', '#f-amount', '30'), ('f', '#f-label', 'Repas'), A('saveTripOp'), ('jour', 2026, 12, 9), A('openUpdate'), ('f', '#u-b1', '1707'), ('f', '#u-b2', '350'), A('saveUpdate'), A('openTrip', 'tn')]),
  ('parcours-mesure-epargne', TR(dict(FETE, sav=1), **FINI) + [('c', '.vg-do .btn.pri'), A('moveSave'), A('openTrip', 'tn')]), ('parcours-mesure-non-merci', TR(dict(FETE, sav=1), **FINI) + [A('tripSweepNo')]),
  ('parcours-recap-maj', [('etat', RECAP(seen=0, fin='2026-12-04')), A('openUpdate'), ('f', '#u-b1', '351,20'), A('saveUpdate')]), ('parcours-recap-corrige', RC() + [A('editTripOp', 'op1'), ('f', '#f-amount', '255'), A('saveTripOp')]), ('parcours-recap-prolonge', RC() + [A('editTrip', 'tp'), ('f', '#t-end', '2026-12-10'), A('saveTrip')]),
  ('parcours-voyage-avance', [A('openTrip', 't1'), A('newTripOp', 't1'), ('f', '#f-amount', '120'), ('f', '#f-label', 'Billets'), A('saveTripOp')]),
  ('parcours-voyage-avance-maj', [A('newTripOp', 't1'), ('f', '#f-amount', '120'), ('f', '#f-label', 'Billets'), ('f', '#f-date', '2026-12-01'), A('saveTripOp'), A('openUpdate')]),
  ('parcours-synchro', [PRE, ('etat', SYNCHRO), A('tab', 'savings'), A('openSaving', '3'), A('syRun', 'l4')]),
  ('parcours-synchro-relier', [PRE, ('etat', SYNCHRO), A('syLinkOpen'), A('syBank', 'Banque Exemple'), ('f', '#sy-ret', 'https://localhost/solde?code=c0de1234'), A('syCode'), ('ch', '[data-ch="syPick:acc-ldd-1"]', 'new'), A('syLinkDo')]),
  ('parcours-dates', DATES() + [A('dqOpen'), A('formSet', 'Gros achat', k='name'), ('f', '#dq-d', '2026-09-20'), A('dqSave')]), ('parcours-dates-retirer', DATES('k1') + [A('dqOpen', 'k1'), A('dqDrop')]), ('parcours-calcul', [A('newExtra'), ('f', '#f-label', 'Cadeau'), ('f', '#f-amount', '3×12,50'), A('saveOp')]),
  ('parcours-glisser', [SW(190), ('jour', 2026, 12, 9), A('openUpdate'), ('f', '#u-b1', '2330'), A('saveUpdate')]),
  ('parcours-recu', [A('openRecv', 'r1'), A('formSet', '1', k='gotOpen'), ('f', '#r-ga', '45'), ('f', '#r-gd', '2026-12-08'), A('recvGot')]),
  ('parcours-semaine', [('c', '[data-a=weekOpen]'), ('ch', 'input[name=wkm][value=perso]', None), A('wkStep', '50'), A('weekSave')]),
  ('parcours-ordre', [A('tab', 'invest'), A('newOrder', '1'), ('f', '#o-qty', '10'), ('f', '#o-price', '25,10'), ('f', '#o-fees', '1'), A('saveOrder')]),
  ('parcours-pend', [A('newPend'), ('f', '#p-name', 'Courses'), ('f', '#p-a', '62,30'), A('savePend')]),
  ('parcours-virement', [A('moveNew'), ('f', '#mv-amt', '100'), A('moveSave')]),
  ('parcours-porte-monnaie', SET('banks') + [A('addWallet'), ('f', '#b-name', 'Agape'), ('f', '#b-bal', '12'), A('saveBank'), ('c', '[data-a=editBank]:has-text("Agape")'),
                              ('c', '[data-a=moveNew][data-dir=to]'), ('f', '#mv-amt', '30'), A('moveSave'), A('tab', 'home'), A('openUpdate'),
                              ('c', '.wl-chip'), ('f', '#u-b1', '1890'), ('f', '[id^=u-b17]', '27,50'), A('saveUpdate'), A('updOk')]),
]

# Quatre parts en parallèle (une scène sur quatre chacune, dans son propre navigateur) : chaque scène repart de l'état fixe, elles sont indépendantes.
PARTS = 4
PART = next((int(a[7:]) for a in sys.argv if a.startswith('--part=')), None)
def mine(L): return [x for i, x in enumerate(L) if PART is None or i % PARTS == PART]

def run_all(out):
    os.makedirs(out, exist_ok=True)
    P = [subprocess.Popen([sys.executable, os.path.abspath(__file__), '--part=%d' % k, '--out=' + out] + (['--only=' + ONLY] if ONLY else [])) for k in range(PARTS)]
    if any([p.wait() for p in P]): sys.exit('GOLDEN : une part a échoué, rien à comparer')
    E = [os.path.join(out, 'erreurs-%d.txt' % k) for k in range(PARTS)]
    open(os.path.join(out, 'erreurs.txt'), 'w', encoding='utf-8').write(''.join(open(f, encoding='utf-8').read() for f in E))
    for f in E: os.remove(f)

def run(out):
    os.makedirs(out, exist_ok=True); errs = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='fr-FR', timezone_id='Europe/Paris', has_touch=True, reduced_motion='reduce')  # sans le décompte animé des chiffres du récap
        ctx.clock.set_fixed_time(NOW); ctx.add_init_script(MOCK)  # dans cet ordre : l'horloge figée remplace setTimeout, le faux pont l'accélère ensuite
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errs.append(cur[0] + ' : ' + str(e).split('\n')[0]))
        cur = ['chargement']
        URL = 'file://' + os.path.join(ROOT, 'dist', 'solde.html')

        def settle():  # avant une capture : trois lectures égales de suite (écran et état), pour que cours, avis IA et inflation soient toujours arrivés
            for _ in range(40):
                pg.wait_for_timeout(40)
                if pg.evaluate("() => { const x = document.body.innerHTML + JSON.stringify(localStorage); window.__same = x === window.__last ? window.__same + 1 : 0; window.__last = x; return window.__same >= 3; }"): return

        VIDE = 'file://' + os.path.join(ROOT, 'test', 'vide.html')

        def coupe():  # l'inflation est coupée (accès à Internet) : rien n'est demandé, rien à attendre
            return pg.evaluate("() => /tout|attend|insee/.test((JSON.parse(sessionStorage.getItem('net') || '{}')).etat || '')")

        def ready():  # travail de démarrage de l'app fini (inflation, projets, récaps : demarrage.js) : toujours avant le premier geste
            pg.wait_for_load_state('load')
            try: coupe() or pg.wait_for_function("() => Object.keys(localStorage).some(k => { try { return JSON.parse(localStorage[k]).settings.inflAuto } catch (e) { return false } })", timeout=3000)
            except Exception: errs.append(cur[0] + ' : démarrage inachevé')
            settle()

        def load(state=STATE):
            ctx.clock.set_fixed_time(NOW)
            # solde.news : installation à jour, pas de feuille « Nouveautés » (posé avec l'état, jamais dans MOCK : une écriture au chargement écrase parfois l'état)
            for essai in range(3):  # l'état doit être en place au chargement ; sinon on recharge
                pg.goto(VIDE)  # page vide, même origine : l'état se pose sans charger l'app
                pg.evaluate("s => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('solde.news', '999'); if (s) localStorage.setItem('solde.v2', s); }", state)
                pg.goto(URL); ready() if state else pg.wait_for_timeout(250)
                if (state is None) == (pg.locator('nav.tabs').count() == 0): return
            raise RuntimeError('état non chargé')

        def step(s):
            k = s[0]
            if k == 'a':
                pg.evaluate("([a, v, k]) => { const x = document.createElement('button'); x.dataset.a = a; x.dataset.v = v; Object.entries(k).forEach(([n, w]) => { x.dataset[n] = w; }); document.body.appendChild(x); x.click(); x.remove(); }", [s[1], s[2], s[3]])
            elif k == 'c': pg.locator(s[1]).first.click()
            elif k == 'w': pg.locator(s[1]).first.wait_for()  # attend un élément venu d'un téléchargement
            elif k == 'f': pg.locator(s[1]).first.fill(s[2])
            elif k == 'ch':
                el = pg.locator(s[1]).first
                if s[2] is None: el.evaluate("e => { e.checked = !e.checked; e.dispatchEvent(new Event('change', { bubbles: true })); }")
                else: el.evaluate("(e, v) => { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }", s[2])
            elif k == 'mesure':  # courbe dont le nom commence par s[1], la dernière affichée (une feuille passe devant la page)
                P = """([id, f, t]) => { const e = [...document.querySelectorAll('.scrub')].filter(x => x.dataset.sc.startsWith(id)).pop(), r = e.getBoundingClientRect(); e.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, pointerType: 'touch', clientX: r.left + r.width * f, clientY: r.top + r.height / 2 })); }"""
                pg.evaluate(P, [s[1], s[2], 'pointerdown']); pg.wait_for_timeout(80); pg.evaluate(P, [s[1], (s[2] + s[3]) / 2, 'pointermove']); pg.evaluate(P, [s[1], s[3], 'pointermove'])
                if s[4]: pg.evaluate(P, [s[1], s[3], 'pointerup'])
            elif k == 'fichier': pg.set_input_files(s[1], s[2])
            elif k == 'js': pg.evaluate(s[1])
            elif k == 'recharge': pg.wait_for_timeout(250); pg.wait_for_load_state('load'); pg.wait_for_timeout(300)  # la page s'est rechargée (mode test)
            elif k == 'jour':  # un autre jour que celui du golden (remis au chargement suivant), puis recharge
                ctx.clock.set_fixed_time(datetime(*s[1:], 14, 30, tzinfo=ZoneInfo('Europe/Paris'))); pg.reload(); ready()
            elif k == 'etat':  # remplace l'état chargé par une variante (s[1] modifie une copie de l'état fixe), puis recharge
                st = json.loads(STATE); s[1](st)
                pg.evaluate("s => localStorage.setItem('solde.v2', s)", json.dumps(st)); pg.reload(); ready()
            elif k in ('chs', 'chs-in'):  # champ éphémère : data-ch (ou data-in=form pour un virement), valeur ou case, puis « change »
                pg.evaluate("""([k, ch, v, val, chk]) => { const x = document.createElement('input'); if (k === 'chs-in') { x.dataset.in = 'form'; x.dataset.v = ch; x.value = v; }
                  else { x.dataset.ch = ch; if (v) x.dataset.v = v; if (chk === null) x.value = val; else { x.type = 'checkbox'; x.checked = chk; } }
                  document.body.appendChild(x); x.dispatchEvent(new Event('change', { bubbles: true })); x.remove(); }""", [k] + list(s[1:]) + ([None] * (5 - len(s))))
            pg.wait_for_timeout(150 if (k == 'a' and s[1] in ('tab', 'openDetail', 'rpOpen', 'wrapOpen', 'wrapWeek', 'yrOpen', 'syLinkOpen', 'syBank', 'syCode', 'syRun', 'syLinkDo')) or k in ('chs', 'chs-in') else 60)  # actualisation des cours, commentaire IA : finis avant le geste suivant  # l'actualisation des cours (onglet Bourse) doit finir avant le geste suivant

        def html():
            h = pg.evaluate("() => { const c = document.body.cloneNode(true); c.querySelectorAll('script').forEach(x => x.remove()); return c.innerHTML; }")
            h = re.sub(r'(class="(?:scrim|sheet)[^"]*?) enter"', r'\1"', h).replace('<div id="wiz" style="animation:none"', '<div id="wiz" style=""').replace('class="tip glass still"', 'class="tip glass"')  # animations d'entrée : selon l'instant, sans intérêt
            return re.sub(r'>\s*<', '>\n<', h).strip() + '\n'

        def write(name, text):
            open(os.path.join(out, name), 'w', encoding='utf-8').write(text)

        def outputs(): return pg.evaluate("window.__out")
        def state(): return pg.evaluate("[localStorage.getItem('solde.v2'), localStorage.getItem('solde.audit')]")

        if not PART:
            # ce qui part vers Android au lancement
            load(); cur[0] = 'lancement'; pg.wait_for_timeout(200)
            O = outputs(); last = O['plans'][-1] if O['plans'] else None
            write('android-plan.json', json.dumps(last, ensure_ascii=False, indent=1) + '\n')
            write('android-widgets.json', json.dumps(pg.evaluate("JSON.parse(window.soldeSnap())"), ensure_ascii=False, indent=1) + '\n')
            write('android-alertes.json', json.dumps(O['alerts'][-1:] , ensure_ascii=False, indent=1) + '\n')
            write('android-appels.json', json.dumps({'plans': len(O['plans']), 'widgets': len(O['widgets']), 'notifs': O['notifs'], 'reply': O.get('reply'), 'quick': O.get('quick'), 'urls': sorted(set(O['urls']))}, ensure_ascii=False, indent=1) + '\n')
            write('etat-lancement.json', json.dumps(json.loads(state()[0]), ensure_ascii=False, indent=1) + '\n')
            step(A('hide')); pg.wait_for_timeout(100)
            write('android-plan-masque.json', json.dumps(outputs()['plans'][-1], ensure_ascii=False, indent=1) + '\n')
            st = json.loads(STATE); CARTE(st); load(json.dumps(st)); cur[0] = 'carte, Android'; pg.wait_for_timeout(200); O = outputs()
            write('android-carte.json', json.dumps({'plan': O['plans'][-1], 'widgets': json.loads(pg.evaluate("window.soldeSnap()")), 'reply': O.get('reply'), 'quick': O.get('quick')}, ensure_ascii=False, indent=1) + '\n')
            # export Markdown pour une IA
            load(); cur[0] = 'export IA'; step(A('exportAi')); pg.wait_for_timeout(400)
            F = [f for f in outputs()['files'] if f[0].endswith('.md')]
            write('export-ia.md', F[-1][1] if F else '(aucun export)\n')
            st = json.loads(STATE); LOUE('co', 'deux')(st); AUTO('lie')(st); load(json.dumps(st)); cur[0] = 'export IA, suivis'; step(A('exportAi')); pg.wait_for_timeout(400); F = [f for f in outputs()['files'] if f[0].endswith('.md')]
            write('export-ia-suivis.md', F[-1][1] if F else '(aucun export)\n')
        # écrans, sous-pages et feuilles
        for name, steps in mine(SCENES):
            if ONLY and not re.search(ONLY, name): continue
            load(); cur[0] = name
            try:
                for s in steps: step(s)
                settle(); write('ecran-' + name + '.html', html())
            except Exception as e: write('ecran-' + name + '.html', 'ERREUR DU GOLDEN : ' + str(e).split('\n')[0] + '\n')
        # parcours : écran et état après
        for name, steps in mine(JOURNEYS):
            if ONLY and not re.search(ONLY, name): continue
            load(); cur[0] = name
            try:
                for s in steps: step(s)
                settle(); st, au = state()
                write(name + '.html', html()); write(name + '-etat.json', json.dumps(json.loads(st), ensure_ascii=False, indent=1) + '\n')
                write(name + '-audit.json', json.dumps(json.loads(au or '[]'), ensure_ascii=False, indent=1) + '\n')
            except Exception as e: write(name + '.html', 'ERREUR DU GOLDEN : ' + str(e).split('\n')[0] + '\n')
        # gestionnaire « change » : écran et état après chaque cas
        for name, steps in mine(CHANGES):
            if ONLY and not re.search(ONLY, 'change-' + name): continue
            load(); cur[0] = 'change-' + name
            try:
                for s in steps: step(s)
                settle(); st, au = state()
                write('change-' + name + '.html', html() + '\n<!-- ÉTAT -->\n' + json.dumps(json.loads(st), ensure_ascii=False, indent=1) + '\n')
            except Exception as e: write('change-' + name + '.html', 'ERREUR DU GOLDEN : ' + str(e).split('\n')[0] + '\n')
        if not PART:
            # premier lancement : visite d'accueil, puis import d'un fichier
            load(None); cur[0] = 'premier lancement'; write('ecran-premier-lancement.html', html())
            [step(A('filmTo', '3')), write('ecran-premier-lancement-explication.html', html())]; step(A('obNext')); write('ecran-premier-lancement-soldes.html', html()); step(('f', '#obb0', '1640')); step(A('obNext')); step(('f', '#ob-pay', '2026-12-28')); step(('f', '#ob-sal', '1980')); write('ecran-premier-lancement-paie.html', html()); step(A('obNext')); write('ecran-premier-lancement-jour.html', html()); step(A('obNext')); step(A('obNext')); write('ecran-premier-lancement-choix.html', html()); step(A('netPick', 'use')); step(A('obNext')); settle(); write('ecran-premier-lancement-2.html', html())
            load(None); step(A('obNext')); step(('f', '#obb0', '1640')); step(A('obNext')); step(('f', '#ob-pay', '2026-12-28')); [step(A('obNext')) for _ in range(2)]; step(A('netPick', 'cut')); write('ecran-premier-lancement-coupe.html', html())
            load(None); step(('fichier', 'input[type=file]', os.path.join(ROOT, 'test', 'fixture.json'))); pg.wait_for_timeout(200); write('ecran-import.html', html())
        b.close()
    write('erreurs.txt' if PART is None else 'erreurs-%d.txt' % PART, '\n'.join(errs) + ('\n' if errs else ''))

ONLY = next((a[7:] for a in sys.argv if a.startswith('--only=')), None)
if __name__ == '__main__':
    inconnu = [x for x in sys.argv[1:] if x != '--check' and not x.startswith(('--part=', '--only=', '--out='))]
    if inconnu: sys.exit('golden.py : option inconnue ' + ' '.join(inconnu) + ' (--check, --only=<motif>) ; sans option, les références sont réécrites')
    if PART is not None: run(next(a[6:] for a in sys.argv if a.startswith('--out='))); sys.exit(0)
    if ONLY:  # mise au point : quelques scènes, dans un dossier temporaire
        tmp = tempfile.mkdtemp(); run_all(tmp); print('GOLDEN (--only) : ' + tmp); sys.exit(0)
    if '--check' not in sys.argv:
        if os.path.exists(REF): shutil.rmtree(REF)
        run_all(REF); print('GOLDEN : références écrites dans test/golden/ref/ (%d fichiers)' % len(os.listdir(REF))); sys.exit(0)
    tmp = tempfile.mkdtemp(); run_all(tmp)
    a, b = set(os.listdir(REF)), set(os.listdir(tmp)); bad = sorted(a ^ b)
    for f in sorted(a & b):
        x, y = open(os.path.join(REF, f), encoding='utf-8').read(), open(os.path.join(tmp, f), encoding='utf-8').read()
        if x != y:
            bad.append(f); d = list(difflib.unified_diff(x.splitlines(), y.splitlines(), 'ref/' + f, 'nouveau/' + f, n=1, lineterm=''))
            print('\n'.join(d[:40]) + ('\n  … (%d lignes de diff)' % len(d) if len(d) > 40 else ''))
    if bad: print('GOLDEN : %d fichier(s) différent(s) : %s' % (len(bad), ', '.join(bad))); print('  (sortie complète : %s)' % tmp); sys.exit(1)
    shutil.rmtree(tmp); print('GOLDEN : identique (%d fichiers)' % len(a))
