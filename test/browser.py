import os, json, time
from playwright.sync_api import sync_playwright
url='file://'+os.path.abspath('dist/solde.html'); errs=[]; os.makedirs('shots',exist_ok=True)
# séries datées des 7 derniers jours : les clôtures gardées ne retiennent que les 5 dernières années
CHART={"chart":{"result":[{"meta":{"regularMarketPrice":612.4,"currency":"EUR","longName":"Amundi MSCI World UCITS ETF","chartPreviousClose":590,"fiftyTwoWeekHigh":620,"fiftyTwoWeekLow":480,"fullExchangeName":"Paris","instrumentType":"ETF"},"timestamp":[(int(time.time()//86400)-6+k)*86400+43200 for k in range(7)],"indicators":{"quote":[{"close":[595,600,598,605,608,610,612.4]}]}}]}}
SEARCH={"quotes":[{"symbol":"CW8.PA","longname":"Amundi MSCI World UCITS ETF","exchDisp":"Paris","quoteType":"ETF"}]}
MOCK="""window.__plans=[];window.AndroidBridge={setPlan:(p,on,h,m,w)=>window.__plans.push({n:JSON.parse(p).length,on}),notifAllowed:()=>true,askNotif:()=>{},test:()=>{},saveFile:()=>'Téléchargements',
get:(u,id)=>setTimeout(()=>window.__httpDone(id,200,JSON.stringify(u.includes('/search')?%s:%s)),30)};""" % (json.dumps(SEARCH),json.dumps(CHART))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for mode in ['web','android']:
        ctx=b.new_context(viewport={'width':375,'height':812},device_scale_factor=2,has_touch=True)
        ctx.add_init_script("try { localStorage.getItem('solde.news') || localStorage.setItem('solde.news', '999'); } catch (e) {}")  # installation à jour : pas de feuille « Nouveautés »
        if mode=='android': ctx.add_init_script(MOCK)
        pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(mode+': '+str(e)))
        pg.goto(url)
        if mode=='web':
            pg.screenshot(path='shots/0-depart.png',full_page=True)
            pg.set_input_files('input[type=file]','test/fixture_full.json' if os.path.exists('test/fixture_full.json') else 'test/fixture.json'); pg.click('.sheet >> text=Commencer'); pg.wait_for_timeout(300)
            t=pg.inner_text('body').replace(' ',' '); print('import: rav', '1 143,08' in t, '| 45,72', '45,72' in t, '| point bas 818,08', '818,08' in t)
            pg.screenshot(path='shots/1-solde.png',full_page=True)
            pg.click('.fab'); pg.wait_for_timeout(400); pg.screenshot(path='shots/e.png'); pg.fill('#f-amount','200'); pg.click('.seg.g'); pg.fill('#f-label','Remboursement ami'); pg.fill('#f-date','2026-12-02'); pg.click('text=Enregistrer'); pg.wait_for_timeout(200)
            print('rentrée ajoutée, rav 1 343,08:', '1 343,08' in pg.inner_text('body').replace(' ',' '))
            pg.click('text=Mettre à jour'); pg.wait_for_timeout(400); pg.fill('#u-b1','1600'); pg.click('[data-v=u-b2]'); print('delta:', pg.inner_text('#d-b1'), '| négatif:', pg.input_value('#u-b2')); pg.fill('#u-b2',''); pg.screenshot(path='shots/f.png'); pg.click('.sheet [data-a=saveUpdate]'); pg.wait_for_timeout(200)
            if pg.locator('.upd-chk').count(): print('vérification du solde :', pg.inner_text('.upd-chk strong')); pg.click('[data-a=updOk]'); pg.wait_for_timeout(200)  # garde-fou de la 4.1.22
            print('maj : solde', '1 600,51' in pg.inner_text('body').replace(' ',' '))
            pg.click('.tab >> text=Réglages'); pg.wait_for_timeout(150); pg.click('text=Paies'); pg.click('text=supposée'); pg.wait_for_timeout(300); pg.fill('#p-amt','1500'); pg.click('.sheet >> text=Enregistrer'); pg.wait_for_timeout(200); print('paie modifiée:', '1 500,00' in pg.inner_text('body').replace('\u202f',' '))
            pg.click('.tab >> text=Bourse'); pg.wait_for_timeout(150)
        else:
            pg.screenshot(path='shots/a.png'); pg.click('text=Commencer'); pg.fill('#obb0','1000.5'); pg.screenshot(path='shots/b.png'); pg.click('text=Continuer'); pg.fill('#ob-pay',(__import__('datetime').date.today()+__import__('datetime').timedelta(days=10)).isoformat()); pg.fill('#ob-sal','1520,00'); pg.click('text=Continuer'); pg.screenshot(path='shots/c.png'); pg.click('text=Terminer'); pg.wait_for_timeout(300); pg.screenshot(path='shots/g.png'); print('visite:', pg.inner_text('#coach .tip')[:40].replace('\n',' ')); [pg.click('#coach >> text=Suivant') or pg.wait_for_timeout(120) for _ in range(7)]; pg.screenshot(path='shots/h.png'); pg.click('#coach >> text=Ajouter mon loyer'); pg.wait_for_timeout(300); print('loyer prérempli:', pg.input_value('#f-label'), pg.input_value('#f-day')); pg.screenshot(path='shots/i.png'); pg.fill('#f-amount','1500'); pg.click('.sheet >> text=Enregistrer'); pg.wait_for_timeout(200); pg.screenshot(path='shots/j.png'); pg.click('text=‹ Réglages'); pg.screenshot(path='shots/k.png'); pg.click('.tab >> text=Solde'); pg.wait_for_timeout(100); pg.screenshot(path='shots/d.png',full_page=True); print('point->virgule:', '1 000,50' in pg.inner_text('body').replace('\u202f',' '))
            t=pg.inner_text('body').replace(' ',' '); print('départ manuel: 1 000 € ->', 'Reste à vivre' in t)
            pg.click('.tab >> text=Réglages'); pg.click('text=Notifications'); pg.check('[data-ch=notifOn]'); pg.wait_for_timeout(200)
            print('plan envoyé au téléphone:', pg.evaluate('window.__plans.slice(-1)[0]'))
            pg.click('.tab >> text=Bourse'); pg.click('.fab'); pg.wait_for_timeout(300); pg.fill('#q','msci world'); pg.click('text=Chercher'); pg.wait_for_timeout(300)
            pg.click('text=CW8.PA'); pg.fill('#h-qty','3'); pg.fill('#h-pru','500'); pg.click('text=Enregistrer'); pg.wait_for_timeout(600)
            t=pg.inner_text('body').replace(' ',' '); print('portefeuille 1 837,20 €:', '1 837,20' in t, '| +22,5 %:', '22,5 %' in t)
            pg.click('button.row[data-a=openDetail]:has-text("MSCI World")'); pg.wait_for_timeout(400); f=pg.inner_text('.sheet').replace('\u202f',' '); print('fiche:', 'Vos achats, aujourd\'hui' in f, '| période', 'cours, +2,9 %' in f, '| gain', '+337,20 €' in f); pg.screenshot(path='shots/l.png')
        print(mode,'scroll', pg.evaluate('document.documentElement.scrollWidth'))
        ctx.close()
    # mosaïque du patrimoine : de très petits montants à côté de gros, aucun bloc ne déborde ni n'en couvre un autre (4.3.9)
    ctx=b.new_context(viewport={'width':375,'height':812},has_touch=True); pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append('blocs: '+str(e))); pg.goto(url)
    pg.set_input_files('input[type=file]','test/fixture.json'); pg.click('.sheet >> text=Commencer'); pg.wait_for_timeout(300)
    pg.evaluate("localStorage.setItem('solde.news','999')")
    st=json.loads(pg.evaluate("localStorage.getItem('solde.v2')")); st['banks']=[{'name':n,'balance':v} for n,v in [('Banque A',170000),('Banque B',900),('Banque C',500)]]
    st['savings']=[{'id':'z%d'%k,'type':t,'rate':1.7,'bank':'Banque A','start':{'i':st['anchor']-30,'v':v},'ops':[]} for k,(t,v) in enumerate([('lep',180000),('jeune',150000),('a',1200)])]
    ctx.add_init_script("localStorage.setItem('solde.v2',"+json.dumps(json.dumps(st))+")"); pg.goto(url); pg.wait_for_timeout(500)
    pg.evaluate("()=>{const x=document.createElement('button');x.dataset.a='blocsGo';document.body.appendChild(x);x.click();x.remove()}"); pg.wait_for_timeout(300)
    r=pg.evaluate("""()=>{const M=document.querySelector('.bk-mos').getBoundingClientRect(),R=[...document.querySelectorAll('.bk-b>span')].map(e=>e.getBoundingClientRect()),e=.6;
      const out=R.filter(r=>r.left<M.left-e||r.top<M.top-e||r.right>M.right+e||r.bottom>M.bottom+e).length;
      const hit=R.filter((a,i)=>R.some((c,j)=>j>i&&a.left<c.right-e&&c.left<a.right-e&&a.top<c.bottom-e&&c.top<a.bottom-e)).length;
      return {n:R.length,out,hit,petits:document.querySelectorAll('.bk-sm').length}}""")
    print('blocs :', r); pg.screenshot(path='shots/blocs.png',full_page=True)
    if r['out'] or r['hit'] or not r['petits']: errs.append('blocs : '+str(r))
    ctx.close()
    # envies (4.3.19) : petit écran, grand prix ; rien ne déborde, et le reste à vivre baisse de ce qui est réservé, rien d'autre
    import sys; sys.path.insert(0,'test'); import golden as G
    ctx=b.new_context(viewport={'width':320,'height':640},has_touch=True,locale='fr-FR',timezone_id='Europe/Paris'); ctx.clock.set_fixed_time(G.NOW); pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append('envies: '+str(e))); st=json.loads(G.STATE); G.ENVIE(G.AISE,248000,9000)(st); st['envies']['log']=[]
    pg.goto(url); pg.evaluate("s=>localStorage.setItem('solde.v2',s)",json.dumps(st)); pg.goto(url); pg.wait_for_timeout(400)
    act=lambda a,v='':(pg.evaluate("([a,v])=>{const x=document.createElement('button');x.dataset.a=a;x.dataset.v=v;document.body.appendChild(x);x.click();x.remove()}",[a,v]),pg.wait_for_timeout(120))
    large=lambda n:(lambda w:errs.append('envies : %s déborde (%d px)'%(n,w)) if w>320 else None)(pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,...[...document.querySelectorAll('.pv-fz *, .sheet *, .wi-al2 *')].filter(e=>!e.closest('svg')&&!e.closest('.segs')&&!e.closest('.rv-chips')).map(e=>Math.ceil(e.getBoundingClientRect().right)))"))
    rav=lambda:pg.evaluate("()=>{const s=JSON.parse(localStorage.getItem('solde.v2')),n=Engine.summary(s,Engine.toDay('2026-12-08'));return [n.rav,n.now,n.low.v,Engine.held(s,Engine.toDay('2026-12-08'))]}")
    r0=rav(); act('wiOpen','v1'); act('wiSave'); act('mixOpen'); large('composer'); st=json.loads(pg.evaluate("()=>localStorage.getItem('solde.v2')")); st['envies']['log']=[{'i':20790,'a':5000,'k':'dep'}]; pg.evaluate("s=>localStorage.setItem('solde.v2',s)",json.dumps(st)); pg.goto(url); pg.wait_for_timeout(300); r1=rav()
    act('mixOpen'); pg.locator('[data-ch=mixEnv]').click(); pg.wait_for_timeout(150); r2=rav(); print('envies : 50 € mis de côté,', r0, '->', r1, ', interrupteur coupé ->', r2)
    if r1!=[r0[0]-5000,r0[1],r0[2],5000] or r2!=[r0[0],r0[1],r0[2],0]: errs.append('envies : réserve '+str([r0,r1,r2]))
    for n,L in [('accueil',[('tab','home')]),('prévisionnel',[('tab','settings'),('sub','trips')]),('feuille',[('wiOpen','v1')]),('achat',[('close',''),('wiBuy','v1')]),('nouvelle',[('close',''),('wiNew','')])]:
        for x in L: act(*x)
        large(n)
    ctx.close()
    b.close()
print('ERREURS:', errs or 'aucune')
