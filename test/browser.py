"""L'interface dans Chrome headless : premiers pas, puis chaque écran où un défaut a déjà été vu. Doit finir par « ERREURS: aucune ».
   python3 test/browser.py               tout, les parties en parallèle (indépendantes, chacune son navigateur)
   python3 test/browser.py poches aide   ces parties seulement"""
import contextlib, io, json, os, re, subprocess, sys, time, traceback
from concurrent.futures import ProcessPoolExecutor
from playwright.sync_api import sync_playwright
sys.path.insert(0,'test'); import golden as G
url='file://'+os.path.abspath('dist/solde.html'); errs=[]; os.makedirs('shots',exist_ok=True)
# séries datées des 7 derniers jours : les clôtures gardées ne retiennent que les 5 dernières années
CHART={"chart":{"result":[{"meta":{"regularMarketPrice":612.4,"currency":"EUR","longName":"Amundi MSCI World UCITS ETF","chartPreviousClose":590,"fiftyTwoWeekHigh":620,"fiftyTwoWeekLow":480,"fullExchangeName":"Paris","instrumentType":"ETF"},"timestamp":[(int(time.time()//86400)-6+k)*86400+43200 for k in range(7)],"indicators":{"quote":[{"close":[595,600,598,605,608,610,612.4]}]}}]}}
SEARCH={"quotes":[{"symbol":"CW8.PA","longname":"Amundi MSCI World UCITS ETF","exchDisp":"Paris","quoteType":"ETF"}]}
MOCK="""window.__plans=[];window.AndroidBridge={setPlan:(p,on,h,m,w)=>window.__plans.push({n:JSON.parse(p).length,on}),notifAllowed:()=>true,askNotif:()=>{},test:()=>{},saveFile:()=>'Téléchargements',
get:(u,id)=>setTimeout(()=>window.__httpDone(id,200,JSON.stringify(u.includes('/search')?%s:%s)),30)};""" % (json.dumps(SEARCH),json.dumps(CHART))
# un geste comme au doigt : un bouton data-a ; un toucher envoyé à Chrome ; le texte de ce que montre un sélecteur
def ACT(pg,a,v=''): pg.evaluate("([a,v])=>{const x=document.createElement('button');x.dataset.a=a;x.dataset.v=v;document.body.appendChild(x);x.click();x.remove()}",[a,v]); pg.wait_for_timeout(120)
def DOIGT(pg,cdp,t,*p): cdp.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':[{'x':x,'y':y,'id':n} for n,(x,y) in enumerate(p)]}); pg.wait_for_timeout(20)
def TXT(pg,s): return pg.evaluate("s=>[...document.querySelectorAll(s)].map(e=>e.innerText.replace(/\\s+/g,' ')).join('|')",s)

def depart(b):
    global errs
    for mode in ['web','android']:
        ctx=b.new_context(viewport={'width':375,'height':812},device_scale_factor=2,has_touch=True)
        ctx.add_init_script("try { localStorage.getItem('solde.news') || localStorage.setItem('solde.news', '999'); } catch (e) {}")  # installation à jour : pas de feuille « Nouveautés »
        if mode=='android': ctx.add_init_script(MOCK)
        pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(mode+': '+str(e)))
        pg.goto(url)
        if mode=='web':
            pg.screenshot(path='shots/0-depart.png',full_page=True)
            pg.set_input_files('input[type=file]','test/fixture_full.json' if os.path.exists('test/fixture_full.json') else 'test/fixture.json'); pg.click('.sheet >> text=Commencer'); pg.wait_for_timeout(300)
            # sauvegarde reprise sur un téléphone neuf : l'accès à Internet se choisit avant tout le reste
            assert 'Accès à Internet' in pg.inner_text('body') and not pg.locator('nav.tabs').count(); pg.click('text=Autoriser ce que'); pg.click('[data-a=netGo]'); pg.wait_for_timeout(300)
            t=pg.inner_text('body').replace(' ',' '); print('import: rav', '1 143,08' in t, '| 45,72', '45,72' in t, '| point bas 818,08', '818,08' in t)
            pg.screenshot(path='shots/1-solde.png',full_page=True)
            pg.click('.fab'); pg.wait_for_timeout(400); pg.screenshot(path='shots/e.png'); pg.fill('#f-amount','200'); pg.click('.seg.g'); pg.fill('#f-label','Remboursement ami'); pg.fill('#f-date','2026-12-02'); pg.click('text=Enregistrer'); pg.wait_for_timeout(200)
            print('rentrée ajoutée, rav 1 343,08:', '1 343,08' in pg.inner_text('body').replace(' ',' '))
            pg.click('text=Mettre à jour'); pg.wait_for_timeout(400); pg.fill('#u-b1','1600'); pg.click('[data-v=u-b2]'); print('delta:', pg.inner_text('#d-b1'), '| négatif:', pg.input_value('#u-b2')); pg.fill('#u-b2',''); pg.screenshot(path='shots/f.png'); pg.click('.sheet [data-a=saveUpdate]'); pg.wait_for_timeout(200)
            if pg.locator('.upd-chk').count(): print('vérification du solde :', pg.inner_text('.upd-chk strong')); pg.click('[data-a=updOk]'); pg.wait_for_timeout(200)  # garde-fou de la 4.1.22
            print('maj : solde', '1 600,51' in pg.inner_text('body').replace(' ',' '))
            pg.click('.tab >> text=Budget'); pg.wait_for_timeout(150); pg.click('.bu-r >> text=Paies'); pg.click('text=supposée'); pg.wait_for_timeout(300); pg.fill('#p-amt','1500'); pg.click('.sheet >> text=Enregistrer'); pg.wait_for_timeout(200); print('paie modifiée:', '1 500,00' in pg.inner_text('body').replace('\u202f',' '))
            pg.click('.tab >> text=Bourse'); pg.wait_for_timeout(150)
        else:
            JR=lambda n:__import__('datetime').date.today()+__import__('datetime').timedelta(days=n)
            pg.screenshot(path='shots/a.png'); pg.click('text=Commencer'); pg.fill('#obb0','1000.5'); pg.screenshot(path='shots/b.png'); pg.click('text=Continuer'); pg.fill('#ob-pay',JR(10).isoformat()); pg.fill('#ob-sal','1520,00'); pg.click('text=Continuer'); pg.click('text=Continuer'); pg.click('text=Terminer'); print('sans choix, on ne passe pas :', 'Choisissez l\'un des deux' in pg.inner_text('body')); pg.screenshot(path='shots/c.png')
            pg.click('text=Autoriser ce que'); pg.click('text=Terminer'); pg.wait_for_timeout(300); pg.screenshot(path='shots/g.png'); print('guide :', pg.inner_text('#gcoach .tip')[:44].replace('\n',' ')); pg.click('.fab'); pg.wait_for_timeout(500); pg.click('.tr-ch >> text=Loyer'); pg.wait_for_timeout(150); pg.fill('#f-amount','1500'); pg.screenshot(path='shots/h.png'); pg.click('#gcoach >> text=Suivant'); print('loyer prérempli:', pg.input_value('#f-label'), '| jour choisi d\'office :', pg.locator('.dg-d.on').count()); pg.click('.dg-d >> nth=%d'%(JR(3).day-1)); pg.screenshot(path='shots/i.png'); pg.click('.sheet >> text=Enregistrer'); pg.wait_for_timeout(700); pg.screenshot(path='shots/j.png'); print('avant, après :', re.sub(r'\s+',' ',pg.inner_text('#gcoach .tip'))[45:125]); pg.click('#gcoach >> text=Suivant'); pg.wait_for_timeout(100); pg.screenshot(path='shots/k.png'); pg.click('#gcoach >> text=Suivant'); pg.click('#gcoach >> text=C\'est parti'); pg.wait_for_timeout(100); pg.screenshot(path='shots/d.png',full_page=True); print('point->virgule:', '1 000,50' in pg.inner_text('body').replace('\u202f',' '))
            t=pg.inner_text('body').replace(' ',' '); print('départ manuel: 1 000 € ->', 'Reste à vivre' in t)
            pg.click('.tab >> text=Budget'); pg.click('.tb-set'); pg.click('text=Notifications'); pg.check('[data-ch=notifOn]'); pg.wait_for_timeout(200)
            print('plan envoyé au téléphone:', pg.evaluate('window.__plans.slice(-1)[0]'))
            pg.click('.tab >> text=Bourse'); pg.click('.fab'); pg.wait_for_timeout(300); pg.fill('#q','msci world'); pg.click('text=Chercher'); pg.wait_for_timeout(300)
            pg.click('text=CW8.PA'); pg.fill('#h-qty','3'); pg.fill('#h-pru','500'); pg.click('text=Enregistrer'); pg.wait_for_timeout(600)
            t=pg.inner_text('body').replace(' ',' '); print('portefeuille 1 837,20 €:', '1 837,20' in t, '| +22,5 %:', '22,5 %' in t)
            pg.click('button.row[data-a=openDetail]:has-text("MSCI World")'); pg.wait_for_timeout(400); f=pg.inner_text('.sheet').replace('\u202f',' '); print('fiche:', 'Vos achats, aujourd\'hui' in f, '| période', 'cours, +2,9 %' in f, '| gain', '+337,20 €' in f); pg.screenshot(path='shots/l.png')
        print(mode,'scroll', pg.evaluate('document.documentElement.scrollWidth'))
        ctx.close()

def parcours(b,l,h):
    global errs
    # premier lancement (4.4.8) : l'explication avance seule et s'arrête en partant ; quatre questions sans aucun chiffre calculé, le bouton au-dessus du clavier ; puis une vraie échéance ajoutée à sa vraie place
    vf=lambda n,c:None if c else errs.append('découverte : '+n); J=lambda n:G.NOW.strftime('%Y-%m-')+'%02d'%n
    ctx=b.new_context(viewport={'width':l,'height':h},has_touch=True,is_mobile=True,locale='fr-FR',timezone_id='Europe/Paris'); ctx.clock.set_fixed_time(G.NOW); ctx.add_init_script(MOCK+"try{localStorage.setItem('solde.news','999')}catch(e){}"); pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append('découverte: '+str(e))); W='%d px'%l
    T=lambda s:(pg.locator(s).first.tap(),pg.wait_for_timeout(130)); bulle=lambda: re.sub(r'\s+',' ',TXT(pg,'#gcoach .tip')); S=lambda: json.loads(pg.evaluate("localStorage.getItem('solde.v2')||'null'")); large=lambda n: vf('%s déborde à %s'%(n,W),pg.evaluate('document.documentElement.scrollWidth')<=l)
    vu=lambda s: pg.evaluate("s=>{const e=document.querySelector(s),r=e&&e.getBoundingClientRect();if(!r)return false;const k=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--kb'))||0,y=document.getElementById('gcoach'),z=y&&!y.classList.contains('use')&&!y.contains(e),x=z?e:document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return r.top>=0&&r.bottom<=innerHeight-k+1&&(x===e||e.contains(x)||x.contains(e))}",s)
    def quest():  # les quatre questions, et ce qui les arrête
        T('[data-a=obNext]'); vf('le film tourne encore',not pg.locator('#fm').count()); pg.locator('#obb0').tap(); pg.evaluate('soldeInsets(24,20,%d)'%(h*2//5)); pg.wait_for_timeout(600); vf('Continuer sous le clavier à '+W,vu('[data-a=obNext]')); vf('montant sous le clavier à '+W,vu('#obb0')); pg.fill('#obb0','1640'); pg.keyboard.press('Enter'); pg.wait_for_timeout(120); pg.evaluate('soldeInsets(0,0,0)')
        vf('« Entrée » ne continue pas',pg.locator('#ob-pay').count()); T('[data-a=obNext]'); vf('paie oubliée, rien dit','Indiquez la date' in pg.inner_text('main')); pg.fill('#ob-pay',J(28)); pg.fill('#ob-sal','1980'); T('[data-a=obNext]'); large('question 3'); T('[data-a=obDay][data-v="20"]'); vf('montant touché, pas repris',pg.input_value('#ob-d')=='20')
        T('[data-a=obBack]'); vf('le retour perd la saisie',pg.input_value('#ob-sal')=='1980'); T('[data-a=obNext]'); vf('le montant par jour ne se dit pas provisoire','Juste indicatif' in pg.inner_text('main')); vf('un chiffre par jour déjà calculé',not re.search(r'par jour.{0,40}\d+,\d\d',pg.inner_text('main'))); T('[data-a=obNext]'); large('question 4'); T('[data-a=obNext]'); vf('passé sans choisir l\'accès',"Choisissez l'un des deux" in pg.inner_text('main') and not S()); T('[data-a=netPick][data-v=use]'); T('[data-a=obNext]'); pg.wait_for_timeout(300)
    suiv=lambda: T('#gcoach [data-a=guideNext]')
    def remplir(nom,somme,jour):  # du + à Enregistrer, en touchant ce qui est éclairé : la feuille s'ouvre droit sur « Chaque mois »
        vf('+ caché par la bulle à '+W,vu('.fab')); T('.fab'); pg.wait_for_timeout(450); vf('la feuille ne s\'ouvre pas sur « Chaque mois » : '+bulle(),"C'est quoi" in bulle() and 'Chaque mois' in TXT(pg,'.op-k .on')); suiv(); suiv(); suiv(); vf('rien de rempli, mauvais mot : '+bulle(),'sans rien ajouter' in bulle())
        T('.sheet [data-a=saveOp]'); vf('Enregistrer à vide, rien dit : '+bulle(),'Indiquez un montant' in bulle()); vf('le montant ne prend pas le clavier',pg.evaluate("document.activeElement.id")=='f-amount'); pg.evaluate('soldeInsets(0,0,%d)'%(h*2//5)); pg.wait_for_timeout(200); vf('Suivant sous le clavier à '+W,vu('#gcoach [data-a=guideNext]')); pg.keyboard.type(somme); pg.keyboard.press('Enter'); pg.evaluate('soldeInsets(0,0,0)'); pg.wait_for_timeout(200)
        T('.dg-d >> nth=%d'%(jour-1)); T('.sheet [data-a=saveOp]'); vf('nom oublié, rien dit : '+bulle(),'Indiquez un libellé' in bulle())
        if nom is None: T('.tr-ch:has-text("Loyer")')
        else: pg.fill('#f-label',nom); suiv()
        suiv(); suiv(); vf('Enregistrer caché à '+W+' : '+bulle(),vu('.sheet [data-a=saveOp]') and 'à chaque fois' in bulle()); T('.sheet [data-a=saveOp]'); pg.wait_for_timeout(500)
    pg.goto(url); pg.wait_for_timeout(300); large('accueil'); vf('Commencer hors de l\'écran à '+W,vu('[data-a=obNext]')); vf('l\'explication ne part pas de la première image',pg.locator('#fm[data-k="0"]').count()); T('[data-a=filmTo][data-v="3"]'); vf('une image touchée ne s\'ouvre pas','recopiez' in pg.inner_text('.fm')); large('explication')
    quest(); st=S(); vf('réponses mal gardées',st['banks'][0]['balance']==164000 and st['daily']=={'on':True,'amount':2000} and st['pay']['day']==28 and not st['monthly']); vf('le guide ne s\'ouvre pas : '+bulle(),'Ajoutons une échéance' in bulle())
    remplir(None,'740',15); st=S(); vf('échéance mal gardée %s'%st['monthly'],len(st['monthly'])==1 and (st['monthly'][0]['label'],st['monthly'][0]['amount'],st['monthly'][0]['day'])==('Loyer',-74000,15)); t=bulle(); vf('avant et après : '+t,re.search(r'Avant\s: 1.640,00 €\. Avec cette échéance\s: 900,00 €',t))
    T('#gcoach [data-a=guideNext]'); pg.wait_for_timeout(200); vf('où elles sont rangées : '+bulle(),'rangées ici' in bulle() and vu('.bu-r[data-v=monthly]')); T('#gcoach [data-a=guideNext]'); pg.wait_for_timeout(200); vf('la fin : '+bulle(),"C'est parti" in bulle() and vu('button[data-a=openUpdate]')); T('#gcoach [data-a=guideNext]'); vf('accueil : le quotidien ne se dit pas provisoire','Indicatif au départ' in pg.inner_text('main')); vf('le guide reste ouvert',not pg.locator('#gcoach').count() and len(S()['monthly'])==1); large('Solde')
    # revu depuis l'Aide, avec un nom écrit et une échéance d'après la paie ; puis quitté en route, sans rien laisser
    ACT(pg,'guideStart','echeance'); remplir('Box','30',29); vf('après la paie : '+bulle(),'Box tombe après votre paie' in bulle()); T('#gcoach [data-a=guideEnd]'); vf('Box perdue',len(S()['monthly'])==2)
    ACT(pg,'guideStart','echeance'); T('.fab'); pg.wait_for_timeout(450); suiv(); T('#gcoach [data-a=guidePrev]'); vf('Précédent ne revient pas : '+bulle(),"C'est quoi" in bulle()); T('#gcoach [data-a=guideEnd]'); vf('« Plus tard » laisse le guide ou la feuille',not pg.locator('#gcoach').count() and not pg.locator('.sheet').count()); vf('« Plus tard » a ajouté quelque chose',len(S()['monthly'])==2)
    # juste pour voir : « Suivant » est à chaque étape, va jusqu'au bout sans rien remplir, et n'ajoute rien ; rempli, il enregistre
    ACT(pg,'guideStart','echeance'); vus=[]
    while pg.locator('#gcoach [data-a=guideNext]').count() and len(vus)<12: vus.append(bulle()); suiv(); pg.wait_for_timeout(350)
    vf('« Suivant » ne va pas au bout (%d étapes) : %s'%(len(vus),vus[-1:]),len(vus)==8 and "C'est parti" in vus[-1] and 'retirée d\'avance' in vus[5] and not pg.locator('#gcoach').count()); vf('juste pour voir, et pourtant ajoutée',len(S()['monthly'])==2)
    ACT(pg,'guideStart','echeance'); suiv(); pg.wait_for_timeout(450); T('.tr-ch:has-text("Mobile")'); pg.keyboard.type('15'); suiv(); T('.dg-d >> nth=19'); suiv(); pg.wait_for_timeout(400); vf('rempli puis « Suivant », pas enregistré : '+bulle(),S()['monthly'][-1]['label']=='Mobile' and 'Avec cette échéance' in bulle()); T('#gcoach [data-a=guideEnd]')
    # où est l'aide : premier pas de « Pour bien démarrer », montré en trois touchers, coché ensuite ; le pas mène alors droit à l'Aide
    ACT(pg,'tab','home'); pas=lambda: TXT(pg,'#c-guide .row').split('|')[0]; vf('l\'aide n\'est pas le premier pas : '+pas(),pas().startswith('1') and 'où est l\'aide' in pas()); T('#c-guide .row'); vf('le guide de l\'aide ne part pas : '+bulle(),'La roue' in bulle() and vu('.tb-set'))
    T('.tb-set'); pg.wait_for_timeout(200); vf('la ligne Aide n\'est pas montrée : '+bulle(),"L'aide est ici" in bulle() and vu('main [data-v=help]')); T('main [data-v=help]'); pg.wait_for_timeout(200); vf('l\'Aide ne s\'ouvre pas : '+bulle(),'Tapez un mot' in bulle() and vu('.hq')); T('#gcoach [data-a=guideNext]'); vf('« Compris » ne laisse pas dans l\'Aide',not pg.locator('#gcoach').count() and pg.locator('#hq').count()==1)
    ACT(pg,'tab','home'); vf('le pas n\'est pas coché : '+pas(),pas().startswith('✓')); T('#c-guide .row'); vf('coché, il ne mène pas à l\'Aide',pg.locator('#hq').count()==1 and not pg.locator('#gcoach').count())
    # une fois par an (« Taxe foncière ») : le mois se demande aussi, éclairé, puis on enregistre
    ACT(pg,'guideStart','echeance'); T('.fab'); pg.wait_for_timeout(450); pg.locator('.tr-ch:has-text("Taxe foncière")').scroll_into_view_if_needed(); T('.tr-ch:has-text("Taxe foncière")'); pg.keyboard.type('900'); T('#gcoach [data-a=guideNext]'); T('.dg-d >> nth=14'); vf('annuelle, le mois n\'est pas demandé : '+bulle(),'Quel mois' in bulle()); suiv(); T('.sheet [data-a=saveOp]'); vf('mois oublié, rien dit : '+bulle(),'Choisissez le mois' in bulle()); T('.dg[aria-label^="Mois de"] .dg-d >> nth=2'); vf('annuelle, Enregistrer caché : '+bulle(),vu('.sheet [data-a=saveOp]')); T('.sheet [data-a=saveOp]'); pg.wait_for_timeout(400); m=S()['monthly'][-1]; vf('annuelle mal gardée : %s'%m,(m['label'],m['every'],m['day'])==('Taxe foncière',12,15)); T('#gcoach [data-a=guideEnd]')
    # la feuille +, sans guide : ce qui est tapé reste en passant d'« Une fois » à « Chaque mois »
    T('.fab'); pg.wait_for_timeout(450); pg.fill('#f-amount','12,5'); pg.fill('#f-label','Presse'); T('.op-k [data-v=rule]'); vf('« Chaque mois » perd la saisie',pg.input_value('#f-amount')=='12,5' and pg.input_value('#f-label')=='Presse'); T('.op-k [data-v=extra]'); vf('« Une fois » perd la date',pg.input_value('#f-date') and pg.input_value('#f-label')=='Presse'); ACT(pg,'close')
    ACT(pg,'filmShow'); pg.wait_for_timeout(300); vf('l\'explication ne se revoit pas','recopiez' in pg.inner_text('.sheet') or pg.locator('.sheet #fm').count()); large('explication revue'); ACT(pg,'close'); vf('le film tourne encore',not pg.locator('#fm').count())
    # « Plus tard » dès la première bulle : l'accueil est là, la carte de départ y ramène
    pg.evaluate("localStorage.removeItem('solde.v2')"); pg.goto(url); pg.wait_for_timeout(300); quest(); T('#gcoach [data-a=guideEnd]'); vf('« Plus tard » : pas l\'accueil','Reste à vivre' in pg.inner_text('main') and not pg.locator('#gcoach').count()); ACT(pg,'tab','home'); vf('la carte ne ramène pas au guide',pg.locator('[data-a=guideStart][data-v=echeance]').count()); T('[data-a=guideStart][data-v=echeance]'); vf('la carte n\'ouvre pas le guide','Ajoutons une échéance' in bulle()); ctx.close()
    print('parcours de découverte à %d px : vérifié'%l)
def decouverte(b): parcours(b,320,568)
def decouverte360(b): parcours(b,360,760)
def decouverte412(b): parcours(b,412,915)

def acces(b):
    global errs
    # accès à Internet (4.4.4) : ce que chaque choix laisse partir, compté sur le pont ; la Bourse coupée le dit, ses lignes reviennent avec les cours
    vf=lambda n,c:None if c else errs.append('accès : '+n)
    for l in (320,412):
        ctx=b.new_context(viewport={'width':l,'height':760},has_touch=True,locale='fr-FR',timezone_id='Europe/Paris'); ctx.clock.set_fixed_time(G.NOW); ctx.add_init_script(G.MOCK); pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append('accès: '+str(e)))
        U=lambda: pg.evaluate("window.__out.urls.splice(0).filter(u=>typeof u==='string')"); act=lambda a,v='':ACT(pg,a,v); C=lambda k,on: (pg.evaluate("([k,on])=>{const e=document.querySelector('[data-ch=\"'+k+'\"]');if(e.checked!==on)e.click()}",[k,on]), pg.wait_for_timeout(200))
        def va(etat):
            pg.goto(url); pg.evaluate("([s,e])=>{localStorage.clear();localStorage.setItem('solde.news','999');localStorage.setItem('solde.v2',s);sessionStorage.setItem('net',JSON.stringify({set:true,at:1,etat:e}))}",[G.STATE,etat]); pg.goto(url); pg.wait_for_timeout(400)
        def large(n): vf('%s déborde à %d px'%(n,l), pg.evaluate('document.documentElement.scrollWidth')<=l)
        va(''); act('tab','invest'); act('refresh'); vf('tout permis, aucun cours demandé', any('yahoo' in u for u in U()))
        va('tout'); act('tab','invest'); act('refresh'); act('checkUpd'); large('Bourse coupée'); u=U(); vf('tout coupé, mais demandé : %s'%u[:3], not u); vf('la Bourse coupée ne le dit pas','Cours indisponibles' in pg.inner_text('main'))
        vf('lignes perdues', pg.evaluate("JSON.parse(localStorage.getItem('solde.v2')).invest.holdings.length")==len(json.loads(G.STATE)['invest']['holdings']))
        pg.click('[data-a=netCours]'); pg.wait_for_timeout(500); u=U(); vf('cours autorisés, pas relus', any('yahoo' in x for x in u)); vf('cours autorisés : autre chose est parti (%s)'%u, all('yahoo' in x for x in u)); vf('la Bourse ne revient pas','Valeur du portefeuille' in pg.inner_text('main'))
        act('netOpen'); large('page'); C('net:cours',False); U(); act('tab','invest'); act('refresh'); vf('cours coupés seuls, mais demandés', not any('yahoo' in x for x in U()))
        act('netOpen'); C('net:maj',True); act('sub','log'); act('checkUpd'); vf('nouvelles versions permises, pas demandées', any('github' in x for x in U()))
        for v in ('patri','blocs','rapport'): act('tab','home'); act('view',v); large(v); vf(v+' ne dit pas que la Bourse manque', re.search('cours coupés|coupé l.accès aux cours', pg.inner_text('main')))
        ctx.close()
    print('accès à Internet : vérifié')

def play(b):
    global errs
    # la copie du Play Store (4.4.6) : lui seul la met à jour (rien n'est demandé à GitHub, aucun lien vers ses versions), pas de collections, même avec des données qui en ont ; la copie ordinaire, elle, garde tout
    ctx=b.new_context(viewport={'width':320,'height':760},has_touch=True,locale='fr-FR',timezone_id='Europe/Paris'); ctx.clock.set_fixed_time(G.NOW); ctx.add_init_script(G.MOCK); pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append('play: '+str(e)))
    U=lambda: pg.evaluate("window.__out.urls.splice(0).filter(u=>typeof u==='string')"); act=lambda a,v='':ACT(pg,a,v); st=json.loads(G.STATE); st['settings'].update(featCol=True,lastCheck=0); st['collect']={'v':125000,'t':1796115600000,'hist':[{'i':20788,'v':125000}],'on':True,'src':'manuel','cat':''}
    for canal in ('play',''):
        P=canal=='play'; vf=lambda n,c:None if c else errs.append('Play Store ('+(canal or 'copie ordinaire')+') : '+n)
        pg.goto(url); pg.evaluate("([s,c])=>{localStorage.clear();localStorage.setItem('solde.news','999');localStorage.setItem('solde.v2',s);sessionStorage.setItem('canal',c);sessionStorage.setItem('net',JSON.stringify({set:true,at:1,etat:''}))}",[json.dumps(st),canal]); pg.goto(url); pg.wait_for_timeout(400); act('checkUpd'); pg.wait_for_timeout(150)
        vf('GitHub '+('est' if P else 'n\'est pas')+' interrogé',any('github' in u for u in U())!=P); vu={}
        for nom,go in [('accueil',[('tab','home')]),('épargne',[('tab','savings')]),('bourse',[('tab','invest')]),('patrimoine',[('tab','home'),('view','patri')]),('réglages',[('tab','settings')]),('accès',[('sub','net')]),('options',[('sub','options')]),('journal',[('sub','log')]),('aide',[('sub','help'),('helpOpen','f:auth')])]:
            for a,v in go: act(a,v)
            vu[nom]=pg.inner_text('#app')+' '+' '.join(pg.evaluate("[...document.querySelectorAll('#app a[href]')].map(e=>e.getAttribute('href'))")); vf(nom+' déborde',pg.evaluate('document.documentElement.scrollWidth')<=320)
        T=' '.join(vu.values()); vf('collections '+('visibles' if P else 'absentes'),bool(re.search('Pokémon|ZebraDex|Collection de cartes',T))!=P); vf('un lien vers les versions de GitHub' if P else 'plus de lien vers GitHub',('/releases' in T or 'APK' in T)!=P)
        vf('le journal dit mal d\'où viennent les versions',('Play Store' in vu['journal'].split('4.4')[0])==P); vf('l\'aide aussi',('vient du Play Store' in vu['aide'])==P); vf('politique de confidentialité introuvable','CONFIDENTIALITE.md' in vu['accès']); vf('« Nouvelles versions » dans les accès',('Nouvelles versions' in vu['accès'])!=P)
    ctx.close(); print('copie du Play Store : vérifiée')

def blocs(b):
    global errs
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

def poches(b):
    global errs
    # les poches d'un livret (4.4.5), à 320 px : rien ne déborde ; ni le livret, ni le reste à vivre, ni le patrimoine ne changent quand on en crée, corrige ou supprime une ; un versement la remplit
    ctx=b.new_context(viewport={'width':320,'height':640},has_touch=True,locale='fr-FR',timezone_id='Europe/Paris'); ctx.clock.set_fixed_time(G.NOW); ctx.add_init_script(G.MOCK); pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append('poches: '+str(e))); act=lambda a,v='':ACT(pg,a,v)
    def pose(f): st=json.loads(G.STATE); f(st); pg.goto(url); pg.evaluate("s=>{localStorage.clear();localStorage.setItem('solde.news','999');localStorage.setItem('solde.v2',s)}",json.dumps(st)); pg.goto(url); pg.wait_for_timeout(350)
    dit=lambda x: errs.append('poches : '+x); tape=lambda q,v: (pg.fill(q,v),pg.wait_for_timeout(40))
    large=lambda n:(lambda w:dit('%s déborde (%d px)'%(n,w)) if w>320 else None)(pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,...[...document.querySelectorAll('.sheet *, .lvp-l *, .wl *, .ax *, .wi-al2 *')].filter(e=>!e.closest('svg')&&!e.closest('.hy,.lvp-s,.rv-chips,.segs-x')).map(e=>Math.ceil(e.getBoundingClientRect().right)))"))
    lu=lambda: pg.evaluate("()=>{const s=JSON.parse(localStorage.getItem('solde.v2')),t=Engine.toDay('2026-12-08');return {rav:Engine.summary(s,t).rav,sav:s.savings.map(a=>Engine.savingAt(a,t,Engine.savingOps(s,a,t))),p:Object.fromEntries((s.pots||[]).map(p=>[p.name,Engine.potIn(s,p.id,t)]))}}")
    # sous les projets (4.4.9) : quatre, puis toutes ; l'une ouvre sa fiche ; l'option coupée, plus rien
    n=lambda: pg.locator('.wl-r').count(); pose(G.SEPT); act('tab','savings'); large('Achats et envies'); L=[n()]; pg.click('[data-a=potAllW]'); large('toutes'); L+=[n()]; pg.click('[data-a=potAllW]'); L+=[n()]; pg.click('.wl-r'); L+=[pg.locator('.sheet .lvp-top').count()]; act('close'); pose(lambda s:(G.SEPT(s),s['settings'].update(envies=False))); act('tab','savings'); L+=[n()]
    if L!=[4,8,4,1,0]: dit('sous les projets : '+str(L))
    # après eux, les cartes bien, location et voiture : une par option allumée, chacune ouvre son guide
    m=lambda: pg.evaluate("()=>{const a=[...document.querySelectorAll('.ax-c')],p=document.querySelector('.wl');return [a.length,a.every(e=>e.scrollWidth<=e.clientWidth+1&&p.getBoundingClientRect().bottom<=e.getBoundingClientRect().top)]}"); C=[]
    for o in [{},{'loc':True},{'loc':True,'car':True},{'biens':False,'car':True},{'biens':False}]: pose(lambda s:(G.TROIS(s),s['settings'].update(o))); act('tab','savings'); large('cartes '+str(o)); C+=[m()]
    if C!=[[1,True],[2,True],[3,True],[1,True],[0,True]]: dit('les cartes sous les projets : '+str(C))
    pose(lambda s:(G.TROIS(s),s['settings'].update(loc=True,car=True)))
    for a in ['bwOpen','lwOpen','cgOpen']:
        act('tab','savings'); pg.click('.ax-c[data-a=%s]'%a); pg.wait_for_timeout(150)
        if not pg.locator('.bw .bw-h').is_visible(): dit('la carte %s n\'ouvre rien'%a)
        pg.goto(url); pg.wait_for_timeout(300)
    pose(G.TROIS); r0=lu(); act('tab','savings'); large('Épargne')
    if pg.evaluate("()=>[...document.querySelectorAll('.lvp-l')].some(e=>e.getBoundingClientRect().height>40)"): dit('la ligne d\'un livret passe sur deux lignes')
    for n,L in [('livret',[('openSaving','0')]),('poche',[('potOpen','k1')]),('poche achetée',[('potOpen','k0')]),('poche corrigée',[('potEdit','k4')]),('achat',[('potBuy','k1')]),('versement',[('potPay','k4')]),('projet',[('close',''),('projEdit','0')])]:
        for x in L: act(*x)
        large(n)
    act('close'); act('potNew'); tape('#pn-n','Un nom de poche bien trop long'); tape('#pn-a','12345,50'); tape('#pn-i','60'); large('nouvelle'); act('potSave'); r1=lu(); act('potEdit',pg.evaluate("()=>JSON.parse(localStorage.getItem('solde.v2')).pots.pop().id")); tape('#pn-i','90'); act('potSave'); r2=lu(); act('potDrop'); r3=lu()
    if not (r1['p'].get('Un nom de poche bien trop long')==6000 and r2['p'].get('Un nom de poche bien trop long')==9000 and r3['p']==r0['p'] and all(x['rav']==r0['rav'] and x['sav']==r0['sav'] for x in (r1,r2,r3))): dit('créer, corriger, supprimer : '+str([r0,r1,r2,r3]))
    act('potPay','k4'); tape('#mv-amt','150'); large('virement'); act('moveSave'); r4=lu(); print('poches : 150 € virés vers une poche de 180 € qui en avait 40,', r0['p'], '->', r4['p'], ', reste à vivre', r0['rav'], '->', r4['rav'])
    if not (r4['p']['Écran']==18000 and r4['sav'][0]==r0['sav'][0]+15000 and r4['rav']==r0['rav']-15000 and pg.locator('.sheet .lvp-top').count()): dit('le versement : '+str([r0,r4]))
    # le choix d'une poche dans un virement : son émoji seul, son nom une fois touchée, ou si deux poches ont le même
    act('moveNew'); pg.select_option('#mv-to','s:l1'); pg.wait_for_timeout(60); T=lambda: pg.evaluate("()=>[...document.querySelectorAll('.sheet .lvp-c .hf')].map(e=>e.textContent)"); a0=T(); pg.locator('.sheet [aria-label=Aspirateur]').click(); pg.wait_for_timeout(60); a1=T()
    if a0!=['Juste le livret','💻 PC portable','🧳','💻 Écran','🧹','+ Poche'] or a1[4]!='🧹 Aspirateur': dit('les pastilles du virement : '+str([a0,a1]))
    ctx.close()

def premiere(b):
    global errs
    # la première poche (4.4.5), avec un vrai doigt et le clavier posé sur la page : le guide s'ouvre seul, chaque champ montré reste visible et se remplit, le reste de la page ne répond pas, et il ne revient pas
    ctx=b.new_context(viewport={'width':360,'height':740},has_touch=True,is_mobile=True,locale='fr-FR',timezone_id='Europe/Paris'); ctx.clock.set_fixed_time(G.NOW); pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append('guide: '+str(e))); act=lambda a,v='':ACT(pg,a,v); dit=lambda x: errs.append('guide : '+x)
    def pose(f): st=json.loads(G.STATE); f(st); st['settings'].pop('gd',None); pg.goto(url); pg.evaluate("s=>{localStorage.clear();localStorage.setItem('solde.news','999');localStorage.setItem('solde.v2',s)}",json.dumps(st)); pg.goto(url); pg.wait_for_timeout(400)
    clavier=lambda h: (pg.evaluate("h=>window.soldeInsets(24,0,h)",h), pg.wait_for_timeout(320)); lit=lambda k: json.loads(pg.evaluate("()=>localStorage.getItem('solde.v2')")).get(k); suite=lambda: (pg.locator('#gcoach [data-a=guideNext]').tap(), pg.wait_for_timeout(320))
    def champ(q,v,h=300):  # le champ montré a la main, il est au-dessus du clavier, la bulle ne le couvre pas, et on y écrit
        clavier(h); r=pg.evaluate("([q,h])=>{const e=document.querySelector(q),b=e&&e.getBoundingClientRect(),c=document.querySelector('#gcoach .gc-b, #gcoach .coach, #gcoach [role=dialog]'),g=c&&c.getBoundingClientRect();return e?{main:document.activeElement===e,vu:b.top>=0&&b.bottom<=innerHeight-h,libre:document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)===e,bulle:!g||(g.top>=0&&g.bottom<=innerHeight-h+1)}:null}",[q,h])
        if not r or not all(r.values()): dit('%s : %s'%(q,r))
        pg.keyboard.type(v)
    pose(G.SANS); act('tab','savings'); pg.locator('main button.row[data-a=openSaving]').first.tap(); pg.wait_for_timeout(250); pg.locator('.sheet [data-a=potNew]').first.tap(); pg.wait_for_timeout(500)
    if not pg.locator('#gcoach').count(): dit('la première poche ne l\'ouvre pas')
    champ('#pn-n','PC portable'); q=pg.locator('.sheet .link').first.bounding_box(); pg.touchscreen.tap(q['x']+q['width']/2,q['y']+q['height']/2); pg.wait_for_timeout(120)
    if not pg.locator('#pn-n').count(): dit('le reste de la page répond encore')
    suite(); champ('#pn-a','800'); suite(); clavier(0); suite(); champ('#pn-i','300'); suite(); clavier(0); pg.locator('.sheet [data-a=potSave]').tap(); pg.wait_for_timeout(500)
    P=lit('pots') or []; print('première poche guidée :', [(p['name'],p['a']) for p in P], lit('settings').get('gd'))
    if len(P)!=1 or (P[0]['name'],P[0]['a'])!=('PC portable',80000): dit('la poche n\'est pas celle qu\'on a tapée : '+str(P))
    for _ in range(3): suite() if pg.locator('#gcoach [data-a=guideNext]').count() else dit('il s\'arrête avant la fin')
    if pg.locator('#gcoach').count(): dit('il ne se ferme pas à la fin')
    act('close'); act('potNew'); pg.wait_for_timeout(400)
    if pg.locator('#gcoach').count(): dit('il revient à la seconde poche')
    # passé d'un toucher, ou par le bouton retour : la feuille reste, et il ne revient pas ; pareil pour un projet
    pose(G.SANS); act('tab','savings'); act('potNew'); pg.wait_for_timeout(400); pg.evaluate("()=>window.soldeBack()"); pg.wait_for_timeout(200); a=[pg.locator('#gcoach').count(),pg.locator('#pn-n').count()]; act('close'); act('potNew'); pg.wait_for_timeout(300); a+=[pg.locator('#gcoach').count()]
    pose(lambda s:(G.SANS(s),s.update(projects=[]))); act('tab','savings'); act('projNew'); pg.wait_for_timeout(200); a+=[pg.locator('#gcoach').count()]; pg.locator('.sheet .pk-c[data-v=sav]').tap(); pg.wait_for_timeout(400); a+=[pg.locator('#gcoach').count()]; pg.locator('#gcoach [data-a=guideEnd]').first.tap(); pg.wait_for_timeout(200); a+=[pg.locator('#gcoach').count(),pg.locator('#pj-name').count()]
    if a!=[0,1,0,0,1,0,1]: dit('le passer : '+str(a))
    # basculer pendant un guide ouvre celui de l'autre, au premier champ ; et le guide d'un objectif passe par la carte du choix
    ou=lambda: pg.evaluate("()=>{const e=document.querySelector('#gcoach .tip');return e?e.textContent.slice(0,40):''}")
    def attend(t):  # la bulle se pose quand la feuille a fini de glisser
        try: pg.wait_for_function("t=>(document.querySelector('#gcoach .tip')||{textContent:''}).textContent.includes(t)",arg=t,timeout=3000)
        except Exception: pass
    pose(lambda s:(G.SANS(s),s.update(projects=[]))); act('guideStart','poche'); pg.wait_for_selector('#gcoach .tip'); pg.wait_for_timeout(500); suite(); suite(); pg.wait_for_selector('.sheet .pk-s [data-v=sav]'); attend('3 sur 11'); b0=ou(); pg.locator('.sheet .pk-s [data-v=sav]').tap(); pg.wait_for_timeout(500); b1=ou(); act('guideEnd'); act('close')
    act('guideStart','projet'); pg.wait_for_timeout(400); pg.locator('main [data-a=projNew]').tap(); pg.wait_for_timeout(700); b2=ou(); pg.locator('.sheet .pk-c[data-v=sav]').tap(); pg.wait_for_timeout(700); b3=ou()
    if not (b0.startswith('Une poche · 3 sur 11') and b1.startswith('Un projet d\'épargne · 1 sur') and b2.startswith('Un projet d\'épargne · 2 sur 8') and b3.startswith('Un projet d\'épargne · 3 sur 8')): dit('objectif ou achat : '+str([b0,b1,b2,b3]))
    ctx.close()

def objectif(b):
    global errs
    # objectif ou achat (4.4.6), à 320 px : le choix, la bascule qui garde ce qui est écrit, un projet devenu poche et l'inverse ; ni livret, ni reste à vivre ne bougent, et rien ne change sans « Enregistrer »
    ctx=b.new_context(viewport={'width':320,'height':640},has_touch=True,locale='fr-FR',timezone_id='Europe/Paris'); ctx.clock.set_fixed_time(G.NOW); ctx.add_init_script(G.MOCK); pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append('objectif: '+str(e))); act=lambda a,v='':ACT(pg,a,v); dit=lambda x: errs.append('objectif : '+x)
    def pose(f): st=json.loads(G.STATE); f(st); st['settings']['gd']={'poche':1,'projet':1}; pg.goto(url); pg.evaluate("s=>{localStorage.clear();localStorage.setItem('solde.news','999');localStorage.setItem('solde.v2',s)}",json.dumps(st)); pg.goto(url); pg.wait_for_timeout(350)
    lu=lambda: pg.evaluate("()=>{const s=JSON.parse(localStorage.getItem('solde.v2')),t=Engine.toDay('2026-12-08');return {rav:Engine.summary(s,t).rav,sav:s.savings.map(a=>Engine.savingAt(a,t,Engine.savingOps(s,a,t))),pots:(s.pots||[]).filter(p=>!p.done).map(p=>[p.name,p.a,p.sav]),proj:(s.projects||[]).map(p=>[p.name,p.goal,p.accts])}}")
    large=lambda n:(lambda w:dit('%s déborde (%d px)'%(n,w)) if w>320 else None)(pg.evaluate("()=>Math.max(...[...document.querySelectorAll('.sheet *')].filter(e=>!e.closest('.hy')).map(e=>Math.ceil(e.getBoundingClientRect().right)))"))
    champs=lambda: pg.evaluate("()=>['pj-name','pj-goal','pn-n','pn-a'].map(i=>(document.getElementById(i)||{}).value||'').join('|')"); tap=lambda q:(pg.locator(q).first.tap(),pg.wait_for_timeout(80)); meme=lambda a,b:a['rav']==b['rav'] and a['sav']==b['sav']
    pose(G.TROIS); r0=lu(); act('tab','savings'); act('projNew'); large('le choix'); tap('.sheet .pk-c[data-v=sav]'); pg.fill('#pj-name','PC de bureau'); pg.fill('#pj-goal','900,50'); large('objectif'); c=[champs()]; tap('.sheet .pk-s [data-v=buy]'); large('achat'); c+=[champs()]; pg.fill('#pn-a','950'); tap('[data-a=pjWhat]'); large('la différence'); tap('.sheet .pk-c[data-v=sav]'); c+=[champs()]; tap('.sheet .pk-s [data-v=buy]'); r1=lu(); act('potSave'); r2=lu()
    if c!=['PC de bureau|900,50||','||PC de bureau|900,50','PC de bureau|950||']: dit('ce qui est écrit ne suit pas : '+str(c))
    if r1!=r0 or not meme(r0,r2) or r2['pots'][-1][:2]!=['PC de bureau',95000] or r2['proj']!=r0['proj']: dit('créer un achat depuis « Nouveau projet » : '+str([r0,r1,r2]))
    act('close'); act('projEdit','0'); n=r0['proj'][0]; tap('.sheet .pk-s [data-v=buy]'); large('projet en poche'); say=pg.inner_text('.sheet .pk-w'); act('close'); r3=lu(); act('projEdit','0'); tap('.sheet .pk-s [data-v=buy]'); act('potSave'); r4=lu()
    if r3!=r2 or not meme(r0,r4) or r4['proj']!=r2['proj'][1:] or r4['pots'][-1][:2]!=n[:2] or n[0] not in say: dit('un projet devenu poche : '+str([say,r2,r3,r4]))
    act('close'); act('potEdit','k1'); p=[x for x in r0['pots'] if x[0]=='PC portable'][0]; tap('.sheet .pk-s [data-v=sav]'); large('poche en projet'); say=pg.inner_text('.sheet .pk-w'); act('projSave'); r5=lu()
    if not meme(r0,r5) or r5['proj'][-1]!=[p[0],p[1],[p[2]]] or p in r5['pots'] or 'restent sur le livret' not in say: dit('une poche devenue projet : '+str([say,r5]))
    act('moveNew'); pg.select_option('#mv-to','s:l1'); pg.wait_for_timeout(60); tap('[data-a=potFrom]'); a=[pg.locator('#pn-n').count(),pg.locator('.pk-s').count()]
    pose(lambda s:(G.TROIS(s),s['settings'].update(envies=False))); act('tab','savings'); act('projNew'); a+=[pg.locator('#pj-name').count(),pg.locator('.pk-s').count(),pg.locator('.pk-c').count()]
    if a!=[1,0,1,0,0]: dit('depuis un virement, ou sans les poches : '+str(a))
    print('objectif ou achat : un projet et une poche échangés, reste à vivre',r0['rav'],'->',r5['rav']); ctx.close()

def raccourcis(b):
    global errs
    act=lambda a,v='':ACT(pg,a,v)
    # Budget › Fonctionnalités (4.4.1), à 320 px, cours compris : chaque raccourci ouvre quelque chose, et le retour ramène à Budget, à la même hauteur ; le film d'un projet se joue
    ctx=b.new_context(viewport={'width':320,'height':640},locale='fr-FR',timezone_id='Europe/Paris'); ctx.clock.set_fixed_time(G.NOW); ctx.add_init_script(G.MOCK); pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append('raccourcis: '+str(e)))
    st=json.loads(G.STATE); G.RACC(st); pg.goto(url); pg.evaluate("s=>{localStorage.setItem('solde.news','999');localStorage.setItem('solde.v2',s)}",json.dumps(st)); pg.goto(url); pg.wait_for_timeout(300); act('tab','invest'); pg.wait_for_timeout(500)
    r=pg.evaluate("""async()=>{const go=(a,v)=>{const x=document.createElement('button');x.dataset.a=a;x.dataset.v=v||'';document.body.appendChild(x);x.click();x.remove()},V=()=>[...document.querySelectorAll('.bu-cs.ra .bu-c')],out=[],noms=[];
      go('tab','budget');if(document.documentElement.scrollWidth>innerWidth)out.push('la page déborde');const n=V().length;
      for(let k=0;k<n;k++){go('tab','budget');const c=V()[k],nom=c.querySelector('b').textContent;noms.push(nom);if(/NaN|undefined|null/.test(c.outerHTML))out.push(nom+' : dessin ou texte faux');if([...c.querySelectorAll('b,.sub')].some(e=>e.scrollWidth>e.clientWidth+1))out.push(nom+' : un texte déborde');
        c.scrollIntoView();const y=scrollY,av=document.querySelector('main').outerHTML;c.click();await new Promise(r=>setTimeout(r,40));
        const page=document.querySelector('main').outerHTML!==av,par=!!document.querySelector('.sheet,#wrap');if(!page&&!par)out.push(nom+' ne mène nulle part');if(c.dataset.a==='filmOpen'&&!document.querySelector('.page.vg.play'))out.push(nom+' : le film ne se joue pas');
        const l=document.querySelector('main [data-a=navBack]');if(page&&!/Budget/.test((l||{}).textContent))out.push(nom+' : le retour ne dit pas Budget');if(page&&l&&k%2)l.click();else window.soldeBack();await new Promise(r=>setTimeout(r,40));
        if((document.querySelector('main h1')||{}).textContent!=='Budget'||document.querySelector('.sheet,#wrap')||Math.abs(scrollY-y)>2)out.push(nom+' : le retour ne ramène pas à Budget ('+scrollY+', '+y+')')}
      go('tab','budget');return {noms,out}}"""); print('raccourcis de Budget :', ', '.join(r['noms'])); errs+=['raccourcis : '+x for x in r['out']]
    if len(r['noms'])!=23: errs.append('raccourcis : 23 attendus, '+str(len(r['noms'])))
    # presque rien d'enregistré (4.4.1.3) : chaque carte est encore là, vide, dit ce qui la remplira, ouvre quelque chose et ramène à Budget ; aucun montant, aucun mot coupé ; coupée, elle est vide sous son cadenas
    st=json.loads(G.STATE); G.NEUF(st); pg.evaluate("s=>{localStorage.clear();localStorage.setItem('solde.news','999');localStorage.setItem('solde.v2',s)}",json.dumps(st)); pg.goto(url); pg.wait_for_timeout(300)
    r=pg.evaluate("""async()=>{const go=(a,v)=>{const x=document.createElement('button');x.dataset.a=a;x.dataset.v=v||'';document.body.appendChild(x);x.click();x.remove()},V=()=>[...document.querySelectorAll('.bu-cs .bu-c.vd')],out=[],noms=[];
      go('tab','budget');if(document.documentElement.scrollWidth>innerWidth)out.push('la page déborde');const n=V().length,tout=document.querySelectorAll('.bu-cs .bu-c').length;
      for(let k=0;k<n;k++){go('tab','budget');const c=V()[k],nom=c.querySelector('b').textContent,aide=c.querySelector('.vd-a');noms.push(nom);if(!aide||!aide.textContent||!c.querySelector('svg'))out.push(nom+' : ni dessin, ni ce qui la remplira');if(/NaN|undefined|null|€|%"?</.test(c.outerHTML))out.push(nom+' : dessin ou texte faux');if([...c.querySelectorAll('b,.sub')].some(e=>e.scrollWidth>e.clientWidth+1))out.push(nom+' : un texte déborde');
        c.scrollIntoView();const y=scrollY,av=document.querySelector('main').outerHTML;c.click();await new Promise(r=>setTimeout(r,40));const page=document.querySelector('main').outerHTML!==av,par=!!document.querySelector('.sheet,#wrap,.bw');if(!page&&!par)out.push(nom+' ne mène nulle part');if(/NaN|undefined/.test(document.body.innerText))out.push(nom+' : écran faux');
        const l=document.querySelector('main [data-a=navBack]');if(page&&!/Budget/.test((l||{}).textContent))out.push(nom+' : le retour ne dit pas Budget');window.soldeBack();await new Promise(r=>setTimeout(r,40));
        if((document.querySelector('main h1')||{}).textContent!=='Budget'||document.querySelector('.sheet,#wrap,.bw')||Math.abs(scrollY-y)>2)out.push(nom+' : le retour ne ramène pas à Budget')}
      return {noms,out,tout}}"""); print('cartes vides :', ', '.join(r['noms'])); errs+=['carte vide : '+x for x in r['out']]
    if len(r['noms'])!=21 or r['tout']!=26: errs.append('cartes vides : 21 sur 26 attendues, %d sur %d'%(len(r['noms']),r['tout']))
    # l'accueil : la dépense par jour est hors projets, un toucher ajoute la même avec eux, un second la retire, et l'accueil rouvre sans eux
    st=json.loads(G.STATE); G.RACC(st); pg.evaluate("s=>{localStorage.clear();localStorage.setItem('solde.news','999');localStorage.setItem('solde.v2',s)}",json.dumps(st)); pg.goto(url); pg.wait_for_timeout(300); av=lambda: pg.evaluate("()=>[document.querySelector('.dr-r').textContent,document.querySelectorAll('.dr-p').length,(document.querySelector('.dr-x')||{textContent:''}).textContent,document.documentElement.scrollWidth<=innerWidth]"); a0=av(); y0=pg.evaluate("()=>{document.querySelector('.dr').scrollIntoView({block:'center'});return scrollY}")
    pg.locator('button.dr').click(); pg.wait_for_timeout(60); a1=av(); y1=pg.evaluate('()=>scrollY'); act('tab','budget'); act('tab','home'); a2=av(); pg.locator('button.dr').click(); pg.locator('button.dr').click(); a3=av()
    if not (a0[1:]==[1,'',True] and 'hors projets' in a0[0] and a1[0]==a0[0] and a1[1]==2 and 'Lille' in a1[2] and a1[3] and abs(y1-y0)<3 and a2==a0 and a3==a0): errs.append('accueil, dépense par jour avec les projets : '+str([a0,a1,a2,a3,y0,y1]))
    ctx.close()

def coupees(b):
    global errs
    # Budget sans les fonctions coupées (4.4.5) : aucune trace d'elles, une ligne mène au réglage, et chacune revient dès qu'on l'active ; Simplifié ; les cours coupés (accès à Internet) retirent les cartes de la Bourse
    ctx=b.new_context(viewport={'width':320,'height':640},locale='fr-FR',timezone_id='Europe/Paris'); ctx.clock.set_fixed_time(G.NOW); ctx.add_init_script(G.MOCK); pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append('fonctions coupées: '+str(e))); act=lambda a,v='':ACT(pg,a,v); dit=lambda x: errs.append('fonctions coupées : '+x)
    noms=lambda: pg.evaluate("()=>[...document.querySelectorAll('.bu-cs .bu-c b')].map(e=>e.textContent)")
    def pose(f,net=''): st=json.loads(G.STATE); f(st); pg.goto(url); pg.evaluate("([s,n])=>{localStorage.clear();sessionStorage.clear();localStorage.setItem('solde.news','999');if(n)sessionStorage.setItem('net',JSON.stringify({set:true,etat:n}));localStorage.setItem('solde.v2',s)}",[json.dumps(st),net]); pg.goto(url); pg.wait_for_timeout(300); act('tab','invest'); pg.wait_for_timeout(400); act('tab','budget')
    pose(G.RACC); tout=noms(); pose(G.RACO); peu=noms(); print('Budget :', len(tout), 'cartes,', len(peu), 'sans les fonctions coupées :', ', '.join(peu))
    if len(peu)>=len(tout) or set(peu)-set(tout) or pg.locator('.lk,.lk-i,.lk-h').count() or pg.evaluate("()=>document.documentElement.scrollWidth>innerWidth"): dit('des cartes coupées restent : '+str(peu))
    y=pg.evaluate("()=>{document.querySelector('main [data-v=options]').scrollIntoView({block:'center'});return scrollY}"); pg.locator('main [data-v=options]').click(); pg.wait_for_timeout(80); h=pg.inner_text('main h1'); pg.evaluate('()=>window.soldeBack()'); pg.wait_for_timeout(80)
    if h!='Fonctions optionnelles' or pg.inner_text('main h1')!='Budget' or abs(pg.evaluate('()=>scrollY')-y)>2: dit('la ligne du bas : '+h)
    act('tab','settings'); act('sub','options'); avant=len(peu)
    for k in ['ticket','xray','age','cible','dort','chute','biens','loc','car','flux','abos','compare','bilan','cascade','envies','wrap','annee']: pg.evaluate("k=>{const e=document.createElement('input');e.type='checkbox';e.checked=true;e.dataset.ch=k;document.querySelector('main').appendChild(e);e.dispatchEvent(new Event('change',{bubbles:true}));e.remove()}",k); pg.wait_for_timeout(20)
    act('tab','budget'); plus=noms()
    if sorted(plus)!=sorted(x for x in tout if x in plus) or len(plus)<len(tout)-1: dit('réactivées, il en manque : '+str(sorted(set(tout)-set(plus))))
    act('tab','settings'); act('sub','options'); act('featModel','simple'); act('tab','budget'); simple=noms()
    if len(simple)>=len(tout) or pg.locator('.lk').count(): dit('Simplifié : '+str(simple))
    pose(G.RACC,'cours'); L=noms(); print('cours coupés, il manque :', ', '.join(sorted(set(tout)-set(L))))
    if any(x in L for x in ['La Bourse en chiffres','Votre semaine en Bourse']): dit('les cartes de la Bourse sont là sans les cours')
    ctx.close()

def modeles(b):
    global errs
    # les modèles de fonctions (4.4.8.1) : Avancé allume toute l'app sauf ce qui se choisit une par une, la carte à débit différé est la dernière ligne ; revenir à Standard
    # rend l'app d'origine, mais ne fait jamais disparaître ce qui est rempli ; et toutes les pages tiennent, vides ou non, avec tout allumé
    HORS={'Accueil détaillé','Mode sombre OLED','Chiffre vivant','Collections Pokémon','Âge de votre argent','Contenu de vos ETF','Étaler une dépense','Capture de votre banque','Synchro bancaire','Ticket de la semaine','Carte à débit différé'}; PAST={'Surplus BETA'}
    ctx=b.new_context(viewport={'width':320,'height':640},locale='fr-FR',timezone_id='Europe/Paris'); ctx.clock.set_fixed_time(G.NOW); ctx.add_init_script(G.MOCK); pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append('modèles: '+str(e))); act=lambda a,v='':ACT(pg,a,v)
    vf=lambda n,c:None if c else errs.append('modèles : '+n); on=lambda: pg.evaluate("[...document.querySelectorAll('.seg[data-a=featModel].on')].map(e=>e.textContent).join()"); mot=lambda: pg.inner_text('main section'); SS=lambda: json.loads(pg.evaluate("localStorage.getItem('solde.v2')"))['settings']
    def pose(f=None): st=json.loads(G.STATE); f and f(st); pg.goto(url); pg.evaluate("s=>{localStorage.clear();localStorage.setItem('solde.news','999');localStorage.setItem('solde.v2',s)}",json.dumps(st)); pg.goto(url); pg.wait_for_timeout(300)
    def options(): act('tab','settings'); act('sub','options')
    def choisit(m): pg.locator('.seg[data-a=featModel] >> text="%s"'%m).click(); pg.wait_for_timeout(120)
    def pages(n):
        for nom,go in [('accueil',[('tab','home')]),('budget',[('tab','budget')]),('épargne',[('tab','savings')]),('bourse',[('tab','invest')]),('patrimoine',[('tab','home'),('view','patri')]),('options',[('tab','settings'),('sub','options')])]:
            [act(*g) for g in go]; pg.wait_for_timeout(150); vf(n+', '+nom+' : déborde ou vide',pg.evaluate("document.documentElement.scrollWidth<=innerWidth&&document.querySelector('main').innerText.trim().length>60"))
    CHOIX=['names','crop','frais','oled','live','featCol','age','xray','etale','share','surplus','ticket','carte']  # une par une : aucun modèle n'y touche, ni pour allumer ni pour couper
    pose(lambda s:[s['settings'].pop(k,0) for k in CHOIX+['loc','car','cible','marks','ghost','cone','wkSep','calcBar','inspect']]); options(); vf('l\'app d\'origine n\'est pas Standard : '+on(),on()=='Standard'); dep=SS(); choisit('Avancé'); vf('Avancé ne s\'allume pas : '+on(),on()=='Avancé')
    off=set(pg.evaluate("[...document.querySelectorAll('#fq-r .sw:not(:checked)')].map(e=>e.getAttribute('aria-label'))")); past=set(pg.evaluate("[...document.querySelectorAll('.ft-c:not(.on)')].map(e=>e.textContent)")); vf('Avancé laisse coupé %s ; ne devrait pas toucher à %s'%(sorted(off-HORS),sorted(HORS-off)),off<=HORS and HORS-off<={'Capture de votre banque'}); vf('pastilles coupées en Avancé : '+str(past),past==PAST)
    vf('la carte à débit différé n\'est pas la dernière',pg.evaluate("[...document.querySelectorAll('#fq-r .sw')].pop().getAttribute('aria-label')")=='Carte à débit différé'); av=SS(); pages('Avancé')
    options(); choisit('Standard'); vf('Standard ne revient pas : '+on(),on()=='Standard' and all(bool(SS().get(k))==bool(dep.get(k)) for k in ['loc','car','cible','marks','ghost','cone','wkSep','calcBar','inspect'])); vf('Standard dit garder ce qui n\'est pas rempli','reste' not in mot())
    choisit('Simplifié'); vf('Simplifié ne s\'allume pas : '+on(),on()=='Simplifié' and not SS().get('flux',True)); pages('Simplifié')
    print('modèles : Avancé allume', sum(1 for k in av if av[k] is True and dep.get(k) is not True and k not in ('real',)), 'réglages de plus ou confirmés')
    pose(lambda s:s['settings'].update({k:k!='carte' for k in CHOIX})); options(); [choisit(m) for m in ['Avancé','Simplifié','Standard']]; vf('un modèle touche à un choix fait un par un : '+str([k for k in CHOIX if bool(SS().get(k))!=(k!='carte')]),all(bool(SS().get(k))==(k!='carte') for k in CHOIX))
    # rempli : logement loué, voiture, cible ; ils restent en Standard et en Simplifié, qui le disent
    pose(G.RACC); options(); choisit('Avancé'); pages('Avancé rempli'); options()
    for m in ['Standard','Simplifié']:
        choisit(m); x=SS(); vf(m+' fait disparaître ce qui est rempli : '+str({k:x.get(k) for k in ['loc','car','cible','biens']}),on()==m and all(x.get(k,k=='biens') for k in ['loc','car','biens'])); vf(m+' ne dit pas ce qui reste : '+mot(),'vos locations' in mot().lower() and 'votre voiture' in mot().lower() and 'restent' in mot())
    pages('Simplifié rempli'); ctx.close()

def mesure(b):
    global errs
    act=lambda a,v='':ACT(pg,a,v)
    # mesurer entre deux jours (4.3.30), avec de vrais doigts : glisser tout de suite lit un jour, glisser en hauteur fait défiler, un appui long mesure ; une
    # poignée se reprend, un toucher bref efface, deux doigts ne mesurent pas, et la page ne défile pas pendant la mesure
    ctx=b.new_context(viewport={'width':360,'height':740},has_touch=True,is_mobile=True,locale='fr-FR',timezone_id='Europe/Paris'); ctx.clock.set_fixed_time(G.NOW); pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append('mesure: '+str(e)))
    pg.goto(url); pg.evaluate("s=>{localStorage.setItem('solde.news','999');localStorage.setItem('solde.v2',s)}",G.STATE); pg.goto(url); pg.wait_for_timeout(400); act('tab','budget'); act('sub','hist')
    cdp=ctx.new_cdp_session(pg); T=lambda t,*p:DOIGT(pg,cdp,t,*p); txt=lambda s:TXT(pg,s)
    def bx(): pg.evaluate("()=>document.querySelector('[data-sc=hist]').scrollIntoView({block:'center'})"); pg.wait_for_timeout(80); return pg.evaluate("()=>{const r=document.querySelector('[data-sc=hist]').getBoundingClientRect();return [r.left,r.top,r.width,r.height]}")
    def va(n,c): (None if c else errs.append('mesure : '+n))
    def geste(f0,f1,attente=0,leve=True,dy=0):
        x,y,w,h=bx(); y+=h/2; T('touchStart',(x+w*f0,y)); pg.wait_for_timeout(attente)
        for k in range(1,7): T('touchMove',(x+w*(f0+(f1-f0)*k/6),y+dy*k/6))
        if leve: T('touchEnd'); pg.wait_for_timeout(150)
    geste(.2,.6,leve=False); va('un doigt ne lit plus un jour',txt('.sc-tip')!='' and not txt('.ms-t')); T('touchEnd'); pg.wait_for_timeout(1400)
    y0=pg.evaluate('scrollY'); bx(); y0=pg.evaluate('scrollY'); geste(.4,.4,dy=-90); pg.wait_for_timeout(300); va('la page ne défile plus depuis la courbe',pg.evaluate('scrollY')>y0+30)
    bx(); y0=pg.evaluate('scrollY'); geste(.1,.9,attente=520,leve=False,dy=-60); va('pas de bulle : '+txt('.ms-u'),'en ' in txt('.ms-u')); va('la page défile pendant la mesure',abs(pg.evaluate('scrollY')-y0)<2); T('touchEnd'); pg.wait_for_timeout(200)
    # un seul graphe dans la page, avant le journal (4.4.9) ; « Filtrer » s'ouvre, trie, et « Tout voir » remet tout
    act('close'); act('msClear'); va('un seul graphe, en haut',pg.evaluate("()=>[document.querySelectorAll('main .scrub').length,document.querySelector('[data-sc=hist]').getBoundingClientRect().top<document.querySelector('#h-jrn').getBoundingClientRect().top].join()")=='1,true')
    tri=lambda: (pg.inner_text('[data-a=histTri]'),pg.locator('#h-jrn .hf').count()); L=[tri()]; pg.click('[data-a=histTri]'); L+=[tri()]; act('histFilter','note'); L+=[tri()]; pg.click('[data-a=histTri]'); L+=[tri()]; va('filtrer : '+str(L),[x[0] for x in L]==['Filtrer','Fermer','Tout voir','Filtrer'] and [x[1]>0 for x in L]==[False,True,True,False])
    act('sub','hist'); bx(); geste(.1,.9,attente=520)
    # la feuille : le départ, chaque ligne et la fin s'additionnent au centime
    act('msAll'); L=[float(v.split('|')[0].replace(' ','').replace('\u202f','').replace('\xa0','').replace('€','').replace('−','-').replace('+','').replace(',','.')) for v in pg.evaluate("()=>[...document.querySelectorAll('.ms-r')].map(e=>e.lastElementChild.textContent)")]
    print('mesure :', txt('.sheet strong').split('|')[0], ',', len(L)-2, 'lignes,', L[0], '->', L[-1]); va('la cascade ne tombe pas juste '+str(L),len(L)>3 and abs(sum(L[:-1])-L[-1])<.005)
    act('close'); c=txt('.ms-cd'); va('pas de carte',c!='' and 'Voir ce qui' in c); bx(); e=pg.evaluate("()=>[...document.querySelectorAll('.ms-o')].map(o=>{const r=o.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})")
    T('touchStart',tuple(e[1])); [T('touchMove',(e[1][0]-k*18,e[1][1])) for k in range(1,6)]; T('touchEnd'); pg.wait_for_timeout(200); act('close'); va('la poignée ne suit pas',txt('.ms-cd') not in ('',c))
    x,y,w,h=bx(); T('touchStart',(x+w*.98,y+h/2)); T('touchEnd'); pg.wait_for_timeout(200); act('close'); va('un toucher bref n\'efface pas',not txt('.ms-cd') and not txt('.ms-t'))
    x,y,w,h=bx(); T('touchStart',(x+60,y+50)); T('touchStart',(x+60,y+50),(x+200,y+50)); pg.wait_for_timeout(520); va('deux doigts mesurent',not txt('.ms-u')); T('touchEnd'); ctx.close()

def selon(b):
    global errs
    act=lambda a,v='':ACT(pg,a,v)
    T=lambda t,*p:DOIGT(pg,cdp,t,*p); txt=lambda s:TXT(pg,s)
    # le quotidien selon le jour (4.3.31) : une barre glissée au doigt garde le total de la semaine, la page ne défile pas ; « Pareil chaque jour » rend tout comme avant
    ctx=b.new_context(viewport={'width':360,'height':740},has_touch=True,is_mobile=True,locale='fr-FR',timezone_id='Europe/Paris'); ctx.clock.set_fixed_time(G.NOW); pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append('selon le jour: '+str(e)))
    st=json.loads(G.STATE); G.HAB()(st); pg.goto(url); pg.evaluate("s=>{localStorage.setItem('solde.news','999');localStorage.setItem('solde.v2',s)}",json.dumps(st)); pg.goto(url); pg.wait_for_timeout(300); r0=pg.locator('main').inner_text(); act('tab','settings'); act('sub','daily'); tient=lambda n:errs.append('selon le jour : '+n+' déborde') if pg.evaluate('document.documentElement.scrollWidth')>360 else None; tient('proposé')
    cdp=ctx.new_cdp_session(pg); wd=lambda:json.loads(pg.evaluate("()=>localStorage.getItem('solde.v2')"))['daily']['wd']; act('wdSet','1'); tient('réglé'); W0=wd()
    pg.evaluate("()=>document.querySelector('.wd-ed').scrollIntoView({block:'center'})"); pg.wait_for_timeout(80); x,y=pg.evaluate("()=>{const r=document.querySelector('.wd-h[data-d=\"5\"]').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}"); y0=pg.evaluate('scrollY')
    T('touchStart',(x,y)); [T('touchMove',(x,y+8*k)) for k in range(1,6)]; vu=txt('.wd-n'); T('touchEnd'); pg.wait_for_timeout(150); W1=wd(); a,z=W0['P'][-1]['w'],W1['P'][-1]['w']; print('selon le jour :', len(W0['P']), 'semaines relues, samedi', round(a[5]/100), '->', round(z[5]/100), '€, semaine', sum(z)/100, '€')
    if not (W0['on'] and W0['auto'] and len(W0['P'])>10): errs.append('selon le jour : habitudes pas relues')
    if W1['auto'] or sum(z)!=9800 or not 0<z[5]<a[5] or W1['P'][:-1]!=W0['P'][:-1] or txt('.wd-n')!=vu or pg.evaluate('scrollY')!=y0: errs.append('selon le jour : glisser une barre '+str([a,z,vu,txt('.wd-n')]))
    act('wdSet','0'); act('tab','home'); pg.wait_for_timeout(100)
    if pg.locator('main').inner_text()!=r0: errs.append('selon le jour : « Pareil » ne rend pas l\'accueil d\'avant')
    ctx.close()

def recap(b):
    global errs
    act=lambda a,v='':ACT(pg,a,v)
    T=lambda t,*p:DOIGT(pg,cdp,t,*p); txt=lambda s:TXT(pg,s)
    # le récap d'un projet terminé (4.3.47), à 320 px : il s'ouvre seul, une seule fois, et se joue jusqu'au total ; un doigt lit chaque jour ; rien ne déborde ;
    # une action d'Android passe devant, puis il revient, exact, une fois les soldes à jour ; option coupée, il attend qu'on touche le projet
    def recap(**k):
        s=json.loads(G.STATE); G.RECAP(**dict({'seen':0},**k))(s); return s
    def lance(s=None):
        if s: pg.goto(url); pg.evaluate("s=>{localStorage.setItem('solde.news','999');localStorage.setItem('solde.v2',s)}",json.dumps(s))
        pg.goto(url); pg.wait_for_timeout(450)
    fini=lambda:pg.wait_for_function("()=>!document.querySelector('.page.vg.play')",timeout=22000)
    va=lambda n,c:None if c else errs.append('récap : '+n); vg=lambda s='':pg.locator('.page.vg'+s).count()
    ctx=b.new_context(viewport={'width':320,'height':640},has_touch=True,is_mobile=True,locale='fr-FR',timezone_id='Europe/Paris'); ctx.clock.set_fixed_time(G.NOW); pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append('récap: '+str(e)))
    lance(recap()); n0=txt('#vg-n'); va('ne s\'ouvre pas seul',vg('.play')==1); va('le prévu ne s\'affiche pas : '+txt('.vg-a'),txt('.vg-a').startswith('Votre budget')); pg.wait_for_function("()=>document.querySelectorAll('.page.vg.play.plan #vf .b').length===5",timeout=1500)
    # chaque dépense a sa fiche, nommée, à côté du total, sans jamais le toucher, et la vie courante la sienne chaque jour
    pg.evaluate("()=>{window.__N={};window.__K=0;let was='';const R=e=>{const r=document.createRange();r.selectNodeContents(e);return r.getBoundingClientRect()},f=()=>{const p=document.querySelector('.page.vg.play');if(!p)return;const k=document.querySelector('.vf-k'),b=k&&k.querySelector('b').textContent,j=document.querySelector('.vg-a').textContent;if(b&&j+b!==was)__N[b]=(__N[b]||0)+1;if(b)was=j+b;if(k&&k.style.opacity==='1.00'&&(R(p.querySelector('.vg-p .num')).right>k.getBoundingClientRect().left||R(p.querySelector('.vg-a')).right>k.getBoundingClientRect().left))__K++;requestAnimationFrame(f)};f()}")
    fini(); N=pg.evaluate('[__N,__K]'); print('récap, fiches du film :', ', '.join('%s %d'%x for x in N[0].items())); va('une dépense sans sa fiche : '+str(N), {'Billets d\'avion','Hôtel','Vie courante'}<=set(N[0]) and N[0]['Vie courante']==5 and N[1]==0); n1=txt('#vg-n'); va('le film ne finit pas sur le total ('+n0+' puis '+n1+')',vg('.end')==1 and n1=='627,32 €' and n0!=n1)
    w=pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,...[...document.querySelectorAll('.vg *')].filter(e=>!e.closest('svg')).map(e=>Math.ceil(e.getBoundingClientRect().right)))"); va('déborde (%d px)'%w,w<=320)
    cdp=ctx.new_cdp_session(pg); x,y,w,h=pg.evaluate("()=>{const r=document.querySelector('#vg-g .scrub').getBoundingClientRect();return [r.left,r.top,r.width,r.height]}"); T('touchStart',(x+3,y+h/2)); V=[]
    for k in range(6): T('touchMove',(x+w*(k+.5)/6,y+h/2)); V.append(txt('#vg-n'))
    T('touchEnd'); print('récap :', ' '.join(V)); va('lecture au doigt '+str(V),V[0]=='128,00 €' and V[-1]==n1 and len(set(V))==6)
    act('vgPlay'); pg.wait_for_timeout(300); va('« Revoir » ne rejoue pas',vg('.play')==1); T('touchStart',(x+w/2,y+h/2)); T('touchEnd'); va('un doigt n\'arrête pas le film',vg('.play')==0)
    # sur la fiche, là où « Revoir » attend, invisible : le film s'arrête, il ne repart pas
    act('vgPlay'); pg.wait_for_timeout(300); r=pg.locator('.vg-re').bounding_box(); pg.touchscreen.tap(r['x']+r['width']/2,r['y']+r['height']/2); pg.wait_for_timeout(250); va('un doigt sur la fiche relance le film',vg('.play')==0)
    lance(); va('s\'ouvre deux fois',vg()==0); pg.click('[data-a=openTrip][data-v=tp]'); pg.wait_for_timeout(120); va('toucher le projet ne mène pas au récap',vg()==1 and vg('.play')==0 and txt('.vg-kk')=='Le récap')
    lance(recap(fin='2026-12-04')); pg.evaluate("window.soldeAction('update')"); pg.wait_for_timeout(200); va('une action d\'Android ne passe pas devant',vg()==0 and pg.locator('#u-b1').count()==1)
    pg.fill('#u-b1','351,20'); pg.click('.sheet [data-a=saveUpdate]'); pg.wait_for_timeout(250); va('ne revient pas après la saisie',vg('.play')==1); fini(); va('reste à finir : '+txt('.vg-un')+txt('#vg-n'),txt('.vg-un')=='' and vg('.end')==1 and txt('.vg-a')=='Dépensé en tout')
    s=recap(); s['settings']['vgPop']=False; lance(s); va('s\'ouvre option coupée',vg()==0); ctx.close()
    # « Partager » : l'aperçu joue, le GIF part une fois, en euros puis en %, et le navigateur le relit en entier ; feuille fermée en route, rien ne part
    LIT="async b=>{const u=Uint8Array.from(atob(b),c=>c.charCodeAt(0)),d=new ImageDecoder({data:u,type:'image/gif'});await d.tracks.ready;await d.completed;const t=d.tracks.selectedTrack,V=new Set();let ms=0,w='';for(let i=0;i<t.frameCount;i++){const {image:m}=await d.decode({frameIndex:i});ms+=m.duration/1e3;w=m.displayWidth+'x'+m.displayHeight;if(i%20===0){const o=new OffscreenCanvas(54,72),c=o.getContext('2d');c.drawImage(m,0,0,54,72);V.add(c.getImageData(0,0,54,72).data.join())}m.close()}return [t.frameCount,w,Math.round(ms/1e3),t.repetitionCount===Infinity,V.size]}"
    APER="()=>{const c=document.getElementById('vp-c');return c.getContext('2d').getImageData(0,0,c.width,c.height).data.join().length}"; 
    ctx=b.new_context(viewport={'width':320,'height':640},has_touch=True,is_mobile=True,locale='fr-FR',timezone_id='Europe/Paris'); ctx.clock.set_fixed_time(G.NOW); ctx.add_init_script(G.MOCK); pg=ctx.new_page(); pg.set_default_timeout(20000); pg.on('pageerror',lambda e:errs.append('récap partagé: '+str(e)))
    lance(recap(seen=1)); act('openTrip','tp'); pg.evaluate("()=>{window.__G=[];window.AndroidBridge.shareImage=(n,d)=>{__G.push([n,d])}}")
    for u in ('','1'):
        pg.evaluate("()=>document.querySelector('.vg-sh').scrollIntoView({block:'center'})"); pg.click('.vg-sh'); pg.wait_for_selector('#vp-c[width]'); act('vpPc',u); a0=pg.evaluate(APER); pg.wait_for_timeout(900); va('l\'aperçu ne joue pas',pg.evaluate(APER)!=a0); w=pg.evaluate("()=>Math.max(...[...document.querySelectorAll('.sheet *')].map(e=>Math.ceil(e.getBoundingClientRect().right)))"); va('la feuille du partage déborde (%d px)'%w,w<=320)
        pg.click('#vp-b'); pg.wait_for_selector('#vp-c',state='detached')
    G2=pg.evaluate('__G'); I=[pg.evaluate(LIT,x[1]) for x in G2]; print('récap, GIF :',' ; '.join('%s %d Ko, %d images, %s, %d s'%(x[0],len(x[1])*3//4096,i[0],i[1],i[2]) for x,i in zip(G2,I)))
    va('le GIF '+str(I),len(I)==2 and G2[0][1]!=G2[1][1] and all(x[0]=='solde-lisbonne.gif' and len(x[1])<2e6 and i[0]>90 and i[1]=='540x720' and 10<=i[2]<=20 and i[3] and i[4]>=5 for x,i in zip(G2,I)))
    pg.click('.vg-sh'); pg.wait_for_selector('#vp-c[width]'); pg.click('#vp-b'); pg.wait_for_timeout(80); pg.click('.sheet [data-a=close]'); pg.wait_for_timeout(2500); va('feuille fermée, le GIF part quand même',pg.evaluate('__G.length')==2 and pg.locator('.sheet').count()==0); ctx.close()
    # il reste 8,60 € du budget : la même somme, au centime, sur l'accueil, le récap, le bouton et le virement (4.4.8.3)
    ctx=b.new_context(viewport={'width':320,'height':640},has_touch=True,is_mobile=True,locale='fr-FR',timezone_id='Europe/Paris',reduced_motion='reduce'); ctx.clock.set_fixed_time(G.NOW); pg=ctx.new_page(); pg.set_default_timeout(5000); pg.on('pageerror',lambda e:errs.append('récap: '+str(e)))
    s=json.loads(G.STATE); G.MESURE(dict(G.FETE,sav=1),seen=1,**dict(G.FINI,budget=27460))(s); lance(s); A=pg.locator('[data-a=openTrip][data-v=tn]').first.inner_text(); act('openTrip','tn'); pg.wait_for_timeout(150); B,C=txt('.vg-w'),txt('.vg-do .btn.pri'); pg.click('.vg-do .btn.pri'); pg.wait_for_timeout(150); D=pg.evaluate("()=>[...document.querySelectorAll('.sheet input')].map(e=>e.value)")
    print('récap, reste :',' | '.join([A.replace('\n',' '),B,C,' '.join(D)])); va('le reste n\'est pas au centime partout : '+str([A,B,C,D]),all('8,60' in x for x in (A,B,C)) and '274,60' in B and '8,60' in D); ctx.close()

def annee(b):
    global errs
    act=lambda a,v='':ACT(pg,a,v)
    # « Votre année » (4.3.48), l'année entière : sur trois tailles d'écran, montants visibles ou masqués, avec un projet, six ou vingt-huit, aucune carte ne déborde ni
    # n'est coupée ; un projet ouvert ramène à la même carte ; l'image à partager se fabrique, avec et sans épargne
    ctx=b.new_context(viewport={'width':390,'height':844},has_touch=True,locale='fr-FR',timezone_id='Europe/Paris',reduced_motion='reduce'); ctx.clock.set_fixed_time(G.NOW); ctx.add_init_script(G.MOCK); pg=ctx.new_page(); pg.set_default_timeout(3000); pg.on('pageerror',lambda e:errs.append('année: '+str(e)))
    CARTE="""()=>{const b=document.querySelector('.wr-body'),r=b.getBoundingClientRect(),o=[]; if(b.scrollHeight>b.clientHeight+1)o.push('trop haute, '+b.scrollHeight+' sur '+b.clientHeight);
      for(const e of b.querySelectorAll('*')){if(e.ownerSVGElement)continue;const q=e.getBoundingClientRect(),s=getComputedStyle(e);if(q.width&&(q.left<-1||q.right>innerWidth+1))o.push('hors de l\\'écran : '+e.textContent.slice(0,30));
        if(e.clientWidth&&e.scrollWidth>e.clientWidth+1&&s.overflowX!=='visible'&&s.textOverflow!=='ellipsis')o.push('coupé : '+e.textContent.slice(0,30))} return o}"""
    def plein(st):
        d0=20458  # 5 janv. 2026 : un petit projet deux fois par mois, en plus des six
        for m in range(11):
            for q in (0,1): a=d0+m*30+q*13; k='x%d%d'%(m,q); st['trips'].append({'id':k,'name':'Randonnée dans les gorges','ico':'🥾','start':a,'end':a+1+m%4,'budget':15000+m*2500,'seen':1}); st['extras'].append({'id':'e'+k,'label':'Billets','amount':-(9000+m*3100+q*4000),'i':a,'trip':k})
    def ouvre(f=None,**o):
        st=json.loads(G.STATE); G.ANNEE(f,**o)(st); pg.goto(url); pg.evaluate("s=>{localStorage.clear();localStorage.setItem('solde.news','999');localStorage.setItem('solde.v2',s)}",json.dumps(st)); pg.goto(url); pg.wait_for_timeout(250); act('tab','invest')
    tot=0
    for nom,f,o,n in [('six projets',None,{},13),('montants masqués',G.CACHE,{},13),('vingt-huit projets',plein,{},13),('un projet',None,{'trips':[1]},12),('sans épargne',G.SANS_EPARGNE,{},10),('suivi en août',None,{'from':'2026-08-13'},13)]:
        ouvre(f,**o)
        for w,h in [(390,844),(360,640),(320,568)] if n==13 and not o else [(320,568)]:
            pg.set_viewport_size({'width':w,'height':h}); act('yrOpen','2026'); k=pg.locator('.wr-segs i').count(); tot+=k
            if k!=n: errs.append('année, %s : %d cartes au lieu de %d'%(nom,k,n))
            for j in range(k):
                if j: pg.evaluate("()=>{const x=document.createElement('button');x.dataset.a='wrapGo';x.dataset.v='1';document.body.appendChild(x);x.click();x.remove()}"); pg.wait_for_timeout(25)
                errs+=['année, %s, %d × %d, carte %d (%s) : %s'%(nom,w,h,j+1,pg.locator('.wr-k').first.inner_text(),x) for x in pg.evaluate(CARTE)]
            act('wrapClose')
        pg.set_viewport_size({'width':390,'height':844})
        if nom in ('six projets','sans épargne'):
            pg.evaluate("()=>{window.__im=null;window.AndroidBridge.shareImage=(n,d)=>{window.__im=[n,d]}}"); act('yrOpen','2026'); act('yrShare'); pg.wait_for_timeout(700)
            im=pg.evaluate("()=>new Promise(r=>{if(!window.__im)return r(null);const i=new Image();i.onload=()=>r([window.__im[0],i.width,i.height]);i.onerror=()=>r(null);i.src='data:image/png;base64,'+window.__im[1]})"); im==['solde-annee-2026.png',1080,1350] or errs.append('année, %s : image %s'%(nom,im)); act('wrapClose')
        if nom=='six projets':
            act('yrOpen','2026'); [act('wrapGo','1') for _ in range(5)]; pg.click('[data-a=yrTrip][data-v=p2]'); pg.wait_for_timeout(120); av=pg.locator('[data-a=navBack]').first.inner_text(); pg.locator('[data-a=navBack]').first.click(); pg.wait_for_timeout(120); 'Votre année' in av and pg.locator('.wr-k').first.inner_text().upper()=='UN PAR UN' or errs.append('année : le retour d\'un projet ('+av+') ne ramène pas à sa carte')
    # la fiche du 26 décembre : sur l'accueil seulement ; déjà dans une autre page, elle ne passe pas par-dessus, n'est pas comptée comme vue et revient à l'ouverture suivante
    ctx.clock.set_fixed_time(G.datetime(2026,12,26,14,30,tzinfo=G.ZoneInfo('Europe/Paris'))); pg.add_init_script("document.addEventListener('DOMContentLoaded',()=>{const v=sessionStorage.getItem('ailleurs');if(!v)return;for(const [a,x] of JSON.parse(v)){const e=document.createElement('button');e.dataset.a=a;e.dataset.v=x;document.body.appendChild(e);e.click();e.remove()}})")
    for ici,ou in [('Réglages',[['tab','settings'],['sub','data']]),('un livret',[['tab','savings'],['openSaving','0']]),('le patrimoine',[['view','patri']]),('',None)]:
        st=json.loads(G.STATE); G.ANNEE(G.INVITE)(st); pg.goto(url); pg.evaluate("([s,v])=>{localStorage.clear();localStorage.setItem('solde.news','999');localStorage.setItem('solde.v2',s);v?sessionStorage.setItem('ailleurs',v):sessionStorage.removeItem('ailleurs')}",[json.dumps(st),json.dumps(ou) if ou else '']); pg.goto(url); pg.wait_for_timeout(400)
        la=pg.locator('.yr-pop').count(); vu=pg.evaluate("()=>JSON.parse(localStorage.getItem('solde.v2')).yrSeen"); (la,vu)==((0,0) if ou else (1,2026)) or errs.append('année : la fiche, %s, %d ouverte, vue %s'%(ici or 'accueil',la,vu))
    print('année :',tot,'cartes, trois tailles'); ctx.close()

def etaler(b):
    global errs
    act=lambda a,v='':ACT(pg,a,v)
    # étaler une dépense et l'alerte sur la courbe (4.3.57), à trois largeurs : rien ne déborde ; la ligne de l'accueil mène à la feuille, l'étalement enregistré ne bouge
    # pas le reste à vivre ; l'étiquette d'une alerte reste dans le dessin et ne couvre jamais celle du cours, quels que soient son prix et la période
    ctx=b.new_context(viewport={'width':390,'height':844},has_touch=True,locale='fr-FR',timezone_id='Europe/Paris',reduced_motion='reduce'); ctx.clock.set_fixed_time(G.NOW); ctx.add_init_script(G.MOCK); pg=ctx.new_page(); pg.set_default_timeout(3000); pg.on('pageerror',lambda e:errs.append('étaler: '+str(e)))
    va=lambda n,c:None if c else errs.append('étaler : '+n); DEB="()=>[...document.querySelectorAll('main,.sheet')].flatMap(m=>[m,...m.querySelectorAll('*')]).filter(e=>!e.ownerSVGElement&&e.getBoundingClientRect().width&&!e.closest('.chart,.car,.carousel,.segs')&&(e.getBoundingClientRect().right>innerWidth+1||e.getBoundingClientRect().left<-1)).map(e=>e.className+' '+e.textContent.slice(0,30)).slice(0,3)"
    def pose(f):
        st=json.loads(G.STATE); f(st); pg.goto(url); pg.evaluate("s=>{localStorage.clear();localStorage.setItem('solde.news','999');localStorage.setItem('solde.v2',s)}",json.dumps(st)); pg.goto(url); pg.wait_for_timeout(250)
    for w in (390,360,320):
        pg.set_viewport_size({'width':w,'height':760}); pose(G.ETAL([0,14,9000])); rav=pg.inner_text('#c-rav'); va('la ligne de l\'accueil fait moins de 44 px',pg.locator('.et-q').bounding_box()['height']>=44); errs+=['étaler, accueil %d : %s'%(w,x) for x in pg.evaluate(DEB)]
        pg.click('.et-q'); errs+=['étaler, feuille %d : %s'%(w,x) for x in pg.evaluate(DEB)]
        for n in (2,14,7): pg.evaluate("n=>{const e=document.getElementById('et-r');e.value=n;e.dispatchEvent(new Event('input',{bubbles:true}))}",n); va('%d barres pour %d jours'%(pg.locator('.et-b span').count(),n),pg.locator('.et-b span').count()==n)
        pg.fill('#et-a','500'); va('un montant impossible s\'enregistre',pg.is_disabled('#et-ok')); pg.fill('#et-a','84'); pg.click('#et-ok'); pg.wait_for_timeout(200)
        va('le reste à vivre a bougé',pg.inner_text('#c-rav')==rav); va('la ligne reste après l\'étalement',pg.locator('.et-q').count()==0); act('weekOpen','20794'); errs+=['étaler, semaine %d : %s'%(w,x) for x in pg.evaluate(DEB)]
        # la toucher montre où elle en est ; « Modifier » ouvre la feuille, qui y revient une fois enregistrée (4.4.9.1)
        vu=lambda: pg.inner_text('.sheet').replace('\xa0',' ').replace('\u202f',' '); pg.click('.sheet [data-a=etVu]'); pg.wait_for_timeout(120); va('où elle en est : '+vu()[:120],'comptés sur 84 €' in vu() and 'jour 1 sur 7' in vu() and pg.locator('.etv-b .pd-d').count()==7); errs+=['étaler, où elle en est %d : %s'%(w,x) for x in pg.evaluate(DEB)]
        q=pg.locator('.etv-m').bounding_box(); va('« Modifier » passe sous l\'écran ou est trop petit',q['height']>=44 and q['y']+q['height']<=760); pg.click('.etv-m'); va('« Modifier » n\'ouvre pas la feuille',pg.input_value('#et-a')=='84' and pg.locator('[data-a=etDel]').count()==1); pg.fill('#et-a','70'); pg.click('#et-ok'); pg.wait_for_timeout(150)
        va('la modification ne revient pas à la vue','comptés sur 70 €' in vu()); va('le reste à vivre a bougé en modifiant',pg.inner_text('#c-rav')==rav); act('close')
        va('« Annuler » perdu après une modification',pg.locator('[data-a=undo]').count()==1); act('undo'); va('« Annuler » ne rend pas le montant',json.loads(pg.evaluate("localStorage.getItem('solde.v2')"))['spr'][0]['a']==8400); act('goHist'); act('histPick','67'); errs+=['étaler, historique %d : %s'%(w,x) for x in pg.evaluate(DEB)]
        for haut,bas in [(0,560),(640,560),(900,250),(602,598),(0,20),(1500,0)]:
            pose(lambda st:st['invest']['holdings'][0].update(below=bas,above=haut)); act('tab','invest'); act('openDetail','0')
            for r in ('1mo','6mo','1y','5y'):
                act('detailRange',r); q=pg.evaluate("()=>{const c=document.querySelector('.ln-ch').getBoundingClientRect(),R=e=>e.getBoundingClientRect(),L=[...document.querySelectorAll('.ln-al')].map(R),n=R(document.querySelector('.ln-now')),x=(a,b)=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;return{n:L.length,h:L.some(l=>l.left<c.left-1||l.right>c.right+1||l.top<c.top-6||l.bottom>c.bottom+6),c:L.some(l=>x(l,n)),d:L.length>1&&x(L[0],L[1])}}")
                (q['n'],q['h'],q['c'],q['d'])==(int(haut>0)+int(bas>0),False,False,False) or errs.append('alerte sur la courbe, %d px, %s, %d et %d : %s'%(w,r,bas,haut,q))
    # étaler à la main (4.3.57.1) : depuis le « + », la dépense attend, se corrige, puis s'étale d'elle-même à la mise à jour qui la montre, pas avant ; le reste à vivre
    # ne bouge ni en l'attendant, ni ensuite ; le journal des versions se déplie, ses correctifs sous leur version
    etat=lambda: json.loads(pg.evaluate("localStorage.getItem('solde.v2')"))
    def maj(v):
        act('openUpdate'); pg.locator('.sheet input[id^=u-]').first.fill(('%.2f'%(v/100)).replace('.',',')); act('saveUpdate')
        if pg.locator('[data-a=updOk]').count(): act('updOk')
        pg.wait_for_timeout(150)
    for w in (390,360,320):
        pg.set_viewport_size({'width':w,'height':760}); pose(G.ETAL()); rav=pg.inner_text('#c-rav'); b0=etat()['banks'][0]['balance']; act('newExtra'); pg.fill('#f-amount','84'); pg.fill('#f-label','Courses'); pg.click('.sheet [data-a=etNew]'); pg.wait_for_timeout(100)
        va('le montant et le nom ne suivent pas',(pg.input_value('#et-a'),pg.input_value('[data-in=etal][data-v=l]'))==('84','Courses')); errs+=['étaler à la main, feuille %d : %s'%(w,x) for x in pg.evaluate(DEB)]; pg.locator('#et-ok').scroll_into_view_if_needed(); q=pg.locator('#et-ok').bounding_box(); va('le bouton passe sous l\'écran',q['y']+q['height']<=760)
        va('les jours proposés',pg.locator('.et-d .hf').all_inner_texts()==['Hier','Aujourd\'hui','Demain','Autre jour'])
        pg.click('#et-ok'); pg.wait_for_timeout(150); va('la dépense n\'attend pas',len(etat().get('sprW',[]))==1 and not etat().get('spr')); va('le reste à vivre bouge en l\'attendant',pg.inner_text('#c-rav')==rav); va('l\'accueil ne le dit pas','84 € à étaler' in pg.inner_text('.et-q').replace('\xa0',' ')); errs+=['étaler à la main, accueil %d : %s'%(w,x) for x in pg.evaluate(DEB)]
        # « Mettre à jour » la rappelle, sans rien à cocher, puis dit si le solde tapé la montre ; ce qui est annoncé est ce qui se fait (4.4.8.3)
        act('openUpdate'); u=lambda: pg.inner_text('#upd-et').replace('\xa0',' '); m0=u(); errs+=['étaler, mise à jour %d : %s'%(w,x) for x in pg.evaluate(DEB)]; i0=pg.locator('.sheet input[id^=u-]').first; i0.fill(('%.2f'%((b0-1000)/100)).replace('.',',')); m1=u(); i0.fill(('%.2f'%((b0-10500)/100)).replace('.',',')); m2=u(); i0.fill(''); m3=u(); act('close')
        va('la feuille de mise à jour ne le dit pas : '+str([m0,m1,m2,m3]),'Courses, 84' in m0 and 'Rien à cocher' in m0 and 'Pas encore visible' in m1 and 'étalé sur 1 semaine dès' in m2 and m3==m0)
        maj(b0-1000); va('étalée par une mise à jour qui ne la montre pas',len(etat().get('sprW',[]))==1 and not etat().get('spr'))
        pg.click('.et-q'); pg.fill('#et-a','90'); pg.click('#et-ok'); pg.wait_for_timeout(150); va('la correction n\'est pas gardée',etat()['sprW'][0]['a']==9000)
        ctx.clock.set_fixed_time(G.NOW+__import__('datetime').timedelta(hours=1)); maj(b0-1000-9500); s1=etat(); va('la mise à jour qui la montre ne l\'étale pas','sprW' not in s1 and [(x['a'],x['l'],x['at']) for x in s1.get('spr',[])]==[(9000,'Courses',s1['log'][-1]['at'])]); va('le message ne le dit pas','90 € étalés' in pg.inner_text('body').replace('\xa0',' '))
        act('undo'); va('Annuler ne rend pas l\'attente',len(etat().get('sprW',[]))==1 and not etat().get('spr')); pg.click('.et-q'); pg.click('.sheet [data-a=etDel]'); pg.wait_for_timeout(150); va('« Ne plus étaler » la garde','sprW' not in etat()); ctx.clock.set_fixed_time(G.NOW)
        # un autre jour, à venir ; puis pendant un projet : aujourd'hui y est, la dépense s'étale après lui, sans rien compter dans son budget
        pose(G.ETAL()); act('etNew'); pg.fill('#et-a','60'); pg.fill('.et-o input','2026-12-14'); pg.wait_for_timeout(120); va('un autre jour ne garde pas le montant',pg.input_value('#et-a')=='60' and '14' in pg.inner_text('.et-o.on')); errs+=['étaler, autre jour %d : %s'%(w,x) for x in pg.evaluate(DEB)]
        pg.fill('.et-o input','2027-03-01'); pg.wait_for_timeout(120); va('un jour trop loin est pris','14' in pg.inner_text('.et-o.on')); pg.click('#et-ok'); pg.wait_for_timeout(150); va('prévue dans six jours : l\'accueil le dit déjà',pg.locator('.et-q').count()==0 and etat()['sprW'][0]['i']==20801)
        pose(G.ETAL([0,14,9000],fete='Noël')); act('etNew'); pg.fill('#et-a','84'); va('un jour de projet','après 🎁 Noël' in pg.inner_text('#et-body') and pg.locator('.et-d .hf.on').inner_text()=='Aujourd\'hui'); errs+=['étaler, projet %d : %s'%(w,x) for x in pg.evaluate(DEB)]
        pg.click('#et-ok'); pg.wait_for_timeout(150); s1=etat(); va('le projet compte encore la dépense',s1['spr'][0]['i']==20795 and next(x for x in s1['trips'] if x['id']=='fe')['use'].get('20795',0)<=700)
        act('sub','log'); n=pg.locator('.lg-g').count(); va('journal : %d séries, %d ouvertes'%(n,pg.locator('.lg-b').count()),pg.locator('.lg-b').count()==0 and [x for x in pg.locator('.lg-g b').all_inner_texts() if x[0]<'4']==['3','2']); pg.click('.lg-g >> nth=0'); pg.wait_for_timeout(100); va('journal : la version installée n\'est pas dépliée',pg.locator('.lg-b .badge').count()==1); errs+=['journal %d : %s'%(w,x) for x in pg.evaluate(DEB)]
        for k in range(1,n): pg.evaluate("k=>document.querySelectorAll('.lg-g')[k].click()",k)
        q=sum(int(x.split()[0]) for x in pg.locator('.lg-g .grow').all_inner_texts()); va('journal : %d versions annoncées, %d montrées'%(q,pg.locator('.lg-t .mut').count()),q==pg.locator('.lg-t .mut').count()>=180); errs+=['journal déplié %d : %s'%(w,x) for x in pg.evaluate(DEB)]
    print('étaler, alertes, à la main, journal : trois largeurs'); ctx.close()

def exporter(b):
    global errs
    # l'export pour une IA (4.4.9.2) : chaque opération passée sur sa ligne, l'épargne du cycle et sa part ponctuelle, la somme réservée sans homonyme
    st=subprocess.run(['node','-e',"process.env.TZ='Europe/Paris';const E=require('./src/calc/engine.js'),X=require('./test/export.js').outils(E),d=X.d('2026-12-29');let s=X.cas();s.extras.push({id:'bi',i:d+2,amount:-700,label:'Billets',dest:''});s=X.maj(s,d,14,0,['bi']);s.extras.push({id:'pn',i:d,amount:-330,label:'Pain',dest:''});s.over.pn={i:d+1,late:d,on:d};process.stdout.write(JSON.stringify(s))"],capture_output=True,text=True,check=True).stdout
    ctx=b.new_context(viewport={'width':390,'height':844},locale='fr-FR',timezone_id='Europe/Paris',reduced_motion='reduce'); ctx.clock.set_fixed_time('2026-12-29T15:00:00+01:00'); ctx.add_init_script(G.MOCK); pg=ctx.new_page(); pg.set_default_timeout(3000); pg.on('pageerror',lambda e:errs.append('export: '+str(e)))
    pg.goto(url); pg.evaluate("s=>{localStorage.clear();localStorage.setItem('solde.news','999');localStorage.setItem('solde.v2',s)}",st); pg.goto(url); pg.wait_for_timeout(250); ACT(pg,'exportAi'); pg.wait_for_timeout(300)
    F=[f for f in pg.evaluate("window.__out.files") if f[0].endswith('.md')]; md=F[-1][1].replace('\u202f',' ').replace('\xa0',' ') if F else ''
    if os.environ.get('MD'): open(os.environ['MD'],'w').write(md)
    for n,x in (('le remboursement sur sa ligne','| 2026-12-29 | 2026-12-29 | Remboursement train | 4,20 € | ponctuelle | 2026-12-29 13 h 00 |'),('le forfait sur la sienne','| 2026-12-29 | 2026-12-29 | Forfait | −12,50 € | récurrente | 2026-12-29 13 h 00 |'),
      ('la date réelle d\'une opération cochée en avance','| 2026-12-31 | 2026-12-29 | Billets | −7,00 € | ponctuelle | 2026-12-29 14 h 00 |'),('un achat noté après la mise à jour du jour','| 2026-12-29 (pas encore dans le solde saisi) | Pain | −3,30 € |'),
      ('l\'épargne du cycle, par destination','| Épargné depuis la paie du 2026-12-22 | 230,00 €, soit PEA · Courtier 80,00 € (mensuel), LEP 90,00 € (ponctuel), PEA · Courtier 60,00 € (ponctuel) |'),('sa part ponctuelle','| Dont épargne ponctuelle | 150,00 € |'),('la somme réservée','| Réservé sur les comptes courants (non viré), retiré du reste à vivre | 0,00 € |'),
      ('le montant par défaut','| Dépense quotidienne prévue, montant par défaut | 15,00 € par jour |'),('celui de la semaine','| Dépense quotidienne prévue du 2026-12-28 au 2027-01-03 | 17,00 € par jour, fixé pour cette semaine, à la place du montant par défaut |'),('de quoi est faite la semaine','7 j × 17,00 € (quotidien, fixé pour cette semaine)'),
      ('les titres seuls','| Bourse, titres | 100,00 € |'),('les espèces du PEA sur leur ligne','| Espèces, PEA (Courtier) | 18,30 € |'),('d\'où elles viennent','| PEA (Courtier) | 12,00 € saisis dans l\'app le 2026-12-21 | 140,00 € | −133,70 € | 0,00 € | 18,30 € |'),('le compte en entier','| PEA | Courtier | – | 100,00 € | 18,30 € | 118,30 € | 133,70 € | 140,00 € |')):
        if x not in md: errs.append('export : '+n+' manque')
    if 'Versements nets' in md: errs.append('export : les ordres dits « Versements nets »')
    if 'Mis de côté, retiré' in md: errs.append('export : « Mis de côté » dit encore deux choses')
    v=lambda l:float(re.search(r'\| '+re.escape(l)+r'[^|]*\| (−?[\d ]+,\d\d)',md).group(1).replace(' ','').replace(',','.').replace('−','-')); a,z=v('Reste à vivre par jour, à partir de demain'),v('Reste à vivre par jour, hors épargne ponctuelle')
    if abs((z-a)-150/23)>.011: errs.append('export : le par jour hors épargne ponctuelle, %s et %s'%(a,z))
    # la date réelle se corrige dans « Modifier » la mise à jour (4.4.9.3) : jamais après elle, et les soldes ne bougent pas
    lire=lambda:json.loads(pg.evaluate("localStorage.getItem('solde.v2')")); s0=lire(); k=len(s0['log'])-1; ACT(pg,'histEdit',str(k)); pg.wait_for_timeout(150)
    if pg.locator('input[type=date]').count()!=1 or pg.locator('#he-d0').input_value()!='2026-12-29': errs.append('date réelle : le champ de « Billets » manque')
    else:
        dt=lambda v:pg.evaluate("v=>{const e=document.getElementById('he-d0');e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}",v)
        dt('2026-12-30'); ACT(pg,'histEditSave'); pg.wait_for_timeout(150)
        if 'choisissez un jour entre' not in pg.inner_text('body') or lire()['over']!=s0['over']: errs.append('date réelle : un jour après la mise à jour est accepté')
        dt('2026-12-27'); ACT(pg,'histEditSave'); pg.wait_for_timeout(150); s1=lire(); j=lambda s:s['over']['bi'].get('on')
        if j(s1)!=j(s0) and (s1['banks'],s1['anchor'],s1['log'])==(s0['banks'],s0['anchor'],s0['log']): pass
        else: errs.append('date réelle : pas enregistrée, ou les soldes ont bougé')
        ACT(pg,'exportAi'); pg.wait_for_timeout(300); md=[f for f in pg.evaluate("window.__out.files") if f[0].endswith('.md')][-1][1].replace('\u202f',' ').replace('\xa0',' ')
        if '| 2026-12-31 | 2026-12-27 | Billets | −7,00 € |' not in md: errs.append('date réelle : la date choisie manque dans l\'export')
    ctx.close()

def reel(b):
    global errs
    # la dépense réelle sur la page du quotidien (4.4.9.5) : une phrase, le chiffre de l'accueil ; la période se choisit ici et vaut aussi pour l'accueil et Budget ; « hors projets » les ajoute
    # d'un toucher, jamais gardé ; aucun détail du calcul ; elle ne touche jamais au montant prévu. L'export garde le calcul refait à la main dans test/reel.js
    st=subprocess.run(['node','-e',G.LJS,'{"dec":0}'],cwd=G.ROOT,capture_output=True,text=True,check=True).stdout; va=lambda n,c:None if c else errs.append('dépense réelle : '+n)
    for w in (320,360,412):
        ctx=b.new_context(viewport={'width':w,'height':760},locale='fr-FR',timezone_id='Europe/Paris',reduced_motion='reduce'); ctx.clock.set_fixed_time('2026-12-29T22:10:00+01:00'); ctx.add_init_script(G.MOCK); pg=ctx.new_page(); pg.set_default_timeout(3000); pg.on('pageerror',lambda e:errs.append('dépense réelle : '+str(e)))
        pg.goto(url); pg.evaluate("s=>{localStorage.clear();localStorage.setItem('solde.news','999');localStorage.setItem('solde.v2',s)}",st); pg.goto(url); pg.wait_for_timeout(250)
        dit=lambda s='main':re.sub(r'\s+',' ',pg.inner_text(s)); large=lambda n:va('%s déborde à %d'%(n,w),pg.evaluate("()=>document.documentElement.scrollWidth<=innerWidth&&![...document.querySelectorAll('.rl *,.dr *,.bu-r *')].some(e=>{const r=e.getBoundingClientRect();return r.width&&(r.right>innerWidth+1||r.left<-1)})"))
        etat=lambda:json.loads(pg.evaluate("localStorage.getItem('solde.v2')"))
        def accueil(): ACT(pg,'tab','home'); m=re.search(r'vous dépensez en vrai ([\d,]+ €) sur (\d+) j ?hors projets',dit()); large('l\'accueil'); return m.groups() if m else ('','')
        def page(): ACT(pg,'tab','settings'); ACT(pg,'sub','daily')
        def phrase(): return re.sub(r'\s*<select.*?</select>','',dit('.rl')).strip()
        def periode(k): pg.select_option('.rl-w select',str(k)); pg.wait_for_timeout(100)
        a0=etat()['daily']; h=accueil(); va('l\'accueil ne dit pas le nombre de jours',h[1]=='4'); ACT(pg,'drTrips'); m=re.search(r'Voyages et projets compris : ([\d,]+ €) 🎁 Fêtes \d+ €, sur (\d+) jours',dit()); va('avec les projets, à l\'accueil',bool(m)); ACT(pg,'tab','budget'); pg.wait_for_timeout(120)
        va('la ligne de Budget ne dit pas la même chose que l\'accueil','en vrai %s sur %s j, hors projets'%h in dit()); large('Budget')
        page(); t=phrase(); va('la page ne dit pas la même chose que l\'accueil : '+t,'Vous dépensez en vrai %s par jour'%h[0] in t and 'sur 21 jours' in t and 'hors projets' in t and '%s comptés, peu fiable'%h[1] in t); large('la page')
        va('le détail du calcul est revenu',pg.locator('.vq-v .segs, [data-v=rl-c]').count()==0 and 'Le calcul' not in dit()); va('le bloc est trop haut',pg.locator('.rl').bounding_box()['height']<(100 if w==320 else 70))
        pg.click('[data-a=realTrips]'); pg.wait_for_timeout(80); t=phrase(); va('avec les projets, pas le chiffre de l\'accueil : '+t,bool(m) and 'en vrai %s par jour'%m.group(1) in t and 'avec projets' in t and '%s comptés'%m.group(2) in t); large('avec projets')
        page(); accueil(); page(); va('« avec projets » est gardé','hors projets' in phrase())
        for k,mot in ((7,'sur 7 jours'),('pay','depuis la paie'),(30,'sur 30 jours'),(14,'sur 14 jours')):
            periode(k); t=phrase(); va('la période %s : %s'%(k,t),mot in t and etat()['settings'].get('paceD')==k); large(mot); h2=accueil(); page(); va('l\'accueil ne suit pas la période '+str(k),h2[0] and 'en vrai %s par jour'%h2[0] in phrase() and h2[1]+(' jours' if k=='pay' else ' comptés') in phrase())
        pg.goto(url); pg.wait_for_timeout(250); page(); va('la période n\'est pas gardée','sur 14 jours' in phrase()); periode(21); va('21 jours, sans réglage','paceD' not in etat()['settings'] and 'en vrai %s par jour'%h[0] in phrase()); va('le montant prévu a bougé',etat()['daily']==a0 and a0['amount']==1500)
        if w==360:
            ACT(pg,'exportAi'); pg.wait_for_timeout(300); md=[f for f in pg.evaluate("window.__out.files") if f[0].endswith('.md')][-1][1].replace('\u202f',' ').replace('\xa0',' ')
            for x in ('| Dépense courante réelle depuis la paie du 2026-12-22 | 12,05 € par jour, soit 96,40 € sur 8 jours (peu fiable : moins de 14 jours) ; calcul détaillé plus bas |','| Tous les jours | 96,40 € | 8 jours | 12,05 € | 6,80 € | 12,90 € | peu fiable, moins de 14 jours |','| Hors jours de projet | 68,20 € | 5 jours | 13,64 € | 6,80 € | 15,00 € | peu fiable, moins de 14 jours |','| 21 derniers jours, hors projets (chiffre affiché dans l\'app) | – | 4 jours | %s |'%h[0],'| 2026-12-25 22 h 00 | −70,00 € | −75,20 € | 5,20 € | 1,00 | touche un jour de projet |','| 2026-12-28 12 h 00 | 9,00 € | 13,10 € | −4,10 € | 0,29 | rentrée non notée de 4,10 €, déduite |'): va('l\'export n\'a pas « %s »'%x,x in md)
            if os.environ.get('MD'): open(os.environ['MD'],'w').write(md)
        ctx.close()

def semaine(b):
    global errs
    # le budget de la semaine (4.4.0.1) : ce que l'accueil et le widget annoncent (demain, chaque jour de la semaine, minuit) est ce que l'app affiche le moment
    # venu si rien d'autre n'est dépensé ; situations tirées au hasard par test/regles-semaine.js, carte à débit différé et comptes presque vides compris
    import subprocess
    cas=json.loads(subprocess.check_output(['node','test/regles-semaine.js','80','1'],text=True)); h=open('dist/solde.html',encoding='utf-8').read(); rep='window.soldeSnap = () => JSON.stringify(widgetSnap());'
    if h.count(rep)!=1: errs.append('semaine : repère introuvable dans dist/solde.html')
    open('dist/semaine.html','w',encoding='utf-8').write(h.replace(rep,rep+'window.__t={set:s=>{S=tripLive(JSON.parse(s));HX.clear()},weekSnap,wkAvail,wkThen,wkNext,pocket,pkRav,hChain,pkNotif,weekSheet,weekLine,mon:()=>E.weekMon(T()),open:a=>{A.weekOpen(a)},bulles:()=>SC.pk.P.map((p,k)=>SC.pk.tip(p,k))};'))
    SEM="""cas=>{const X=window.__t,D=Date,n={},bad={},at=(t,s)=>{window.Date=class extends D{constructor(...a){if(a.length)super(...a);else super(t)}static now(){return t}};X.set(s)},E=v=>v/100;
      const chk=(k,ok,say)=>{n[k]=(n[k]||0)+1;if(!ok&&!bad[k])bad[k]=say()},vu=()=>{const W=X.wkAvail(X.mon(),X.hChain(),X.pocket(X.mon()));return Math.round(W.av<0?W.av:W.real)};
      /* chaque bulle de la courbe, relue comme on la lit : départ du jour + ce qui s'ajoute − la dépense = le soir ; un projet partagé prend son dépassement ailleurs */
      const somme=(P,B,lab)=>P.days.forEach((d,k)=>{const t=B[k].replace(/<br>/g,' | ').replace(/<[^>]*>/g,'').replace(/[\u00a0\u202f]/g,' '),q=r=>{const m=r.exec(t);return m?Math.round(parseFloat(m[1].replace(/ /g,'').replace(',','.'))*100):null},non=q(/(?:dépassé (?:le soir |maintenant )?de) ([0-9][0-9 ]*,[0-9]{2}) €/),soir=non!=null?-non:q(/(?:Disponible le soir :|Disponible maintenant :|jusqu.à) ([0-9][0-9 ]*,[0-9]{2}) €/);if(soir==null)return;
        const sp=q(/([0-9][0-9 ]*,[0-9]{2}) € dépensés/)||0,part=q(/dépensés sur ([0-9][0-9 ]*,[0-9]{2}) €/),dj=q(/en plus de ([0-9][0-9 ]*,[0-9]{2}) € déjà/),aj=q(/([0-9][0-9 ]*,[0-9]{2}) € (?:ajoutés|ce jour-là)/),mo=q(/([0-9][0-9 ]*,[0-9]{2}) € en moins/),pl=q(/([0-9][0-9 ]*,[0-9]{2}) € (?:étalés|prévus)/)||0,plus=part!=null?part:dj!=null?-dj:aj!=null?aj:mo!=null?-mo:d.back&&sp?sp:0;
        chk('les montants d\u2019une bulle s\u2019additionnent',Math.abs(d.from+plus-sp-pl-soir)<=4||(sp>plus&&d.back&&Math.abs(d.from-soir)<=4),()=>lab+' : '+t+' (départ '+E(d.from)+')')});
      for(const c of cas){const s=JSON.stringify(c.S),lab='graine '+c.seed+', '+c.lab+', le '+new D(c.now).toLocaleString('fr-FR');at(c.now,s);
        const W=X.weekSnap(),P=X.pocket(X.mon()),R=X.pkRav(),N=X.wkNext(P,X.wkAvail(X.mon(),X.hChain(),P)),v0=vu(),jour=P.days.map(d=>X.wkThen(d,R));
        X.open(X.mon());let t=X.weekSheet()+X.weekLine()+(X.pkNotif()||'')+X.bulles().join(' ');somme(P,X.bulles(),lab);X.open(X.mon()-7);t+=X.weekSheet()+X.bulles().join(' ');somme(X.pocket(X.mon()-7),X.bulles(),lab);X.open(X.mon()+7);t=(t+X.weekSheet()+X.bulles().join(' ')).replace(/<[^>]*>/g,' ');chk('les textes sont entiers',!/NaN|undefined|null/.test(t),()=>lab);
        chk('« + X € demain » et « retournent au budget » ne se disent pas ensemble',!(N&&N.v==null&&N.gone),()=>lab+' : '+JSON.stringify({cr:N.cr,a:N.gone.a}));
        chk("le widget montre le chiffre de l'accueil",W.tl[0].v===v0,()=>lab+' : '+E(W.tl[0].v)+' et '+E(v0));
        for(let i=1;i<7;i++){const m=W.mon+i*864e5;if(m+3*36e5<=c.now)continue;const L=[3,9,19].map(h=>{at(m+h*36e5,s);return X.pkNotif()});chk('la notification écrite la nuit dit ce qu\u2019elle dirait le jour',L.every(x=>x===L[0]),()=>lab+' : '+L.join(' | '))}
        W.tl.slice(1).forEach(e=>{at(e.at+6e4,s);const v=vu();chk("chaque étape du widget est ce que l'accueil montre alors",Math.abs(v-e.v)<=3,()=>lab+' : le '+new D(e.at).toLocaleString('fr-FR')+', '+E(e.v)+' et '+E(v))});
        for(let i=1;i<14;i++)for(const h of [-.1,.1,7.9]){const t=W.mon+(i*24+h)*36e5;if(t<=c.now||t>=W.end)continue;const e=W.tl.filter(x=>x.at<=t).pop();at(t,s);const v=vu();chk('le widget suit l\u2019accueil jour et nuit',Math.abs(v-e.v)<=3,()=>lab+' : le '+new D(t).toLocaleString('fr-FR')+', '+E(e.v)+' et '+E(v))}
        W.tl.forEach(e=>{const q=e.nx&&W.tl.find(y=>y.at>=e.nx.at&&y.at>e.at);if(q)chk('le widget annonce le bon chiffre pour le lendemain',Math.abs((e.nx.cr!=null?e.v+e.nx.cr:e.nx.v)-q.v)<=3,()=>lab+' : '+JSON.stringify(e.nx)+' et '+E(q.v))});
        c.later.forEach((l,z)=>{at(l.now,JSON.stringify(l.S));const v=vu(),e=jour[P.days.findIndex(d=>d.i===l.i)];if(l.i>=R.pay)return;chk("chaque jour annoncé est ce que l'accueil montre ce jour-là",Math.abs(e-v)<=3,()=>lab+' : jour '+(z+1)+', '+E(e)+' et '+E(v));
          if(!z&&N&&N.i===l.i)chk(N.v!=null?'« X € demain » est vrai':'« +X € demain » est vrai',Math.abs((N.v!=null?N.v:v0+N.cr)-v)<=3,()=>lab+' : '+E(N.v!=null?N.v:v0+N.cr)+' et '+E(v))})}
      window.Date=D;return{n,bad}}"""
    ctx=b.new_context(viewport={'width':360,'height':740},locale='fr-FR',timezone_id='Europe/Paris'); pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append('semaine: '+str(e))); pg.goto('file://'+os.path.abspath('dist/semaine.html')); pg.wait_for_timeout(300)
    r=pg.evaluate(SEM,cas); print('budget de la semaine :', len(cas), 'situations,', sum(r['n'].values()), 'annonces relues'); errs+=['semaine : %s | %s'%x for x in r['bad'].items()]; ctx.close(); os.remove('dist/semaine.html')
    if len(r['n'])<11: errs.append('semaine : des annonces n\'ont jamais été relues, '+str(r['n']))

def aide(b):
    global errs
    act=lambda a,v='':ACT(pg,a,v)
    # l'Aide (4.3.39), à 320 px, sans puis avec la carte à débit différé : chaque page se dessine sans déborder, propose une suite, et chacun de ses boutons mène
    # quelque part (sauf le mode test, qui recharge) ; la recherche répond en tapant, la page s'ouvre au paragraphe trouvé et le retour rend les résultats
    AIDE="""async()=>{const go=(a,v)=>{const x=document.createElement('button');x.dataset.a=a;x.dataset.v=v||'';document.body.appendChild(x);x.click();x.remove()},all=s=>[...document.querySelectorAll(s)],
      ouvre=p=>{go('tab','settings');go('sub','help');if(p)go('helpOpen',p)},out=[],P=[];let n=0; ouvre('*'); for(const t of all('[data-a=helpTh]').map(b=>b.dataset.v)){go('helpTh',t);P.push(...all('.hp-in [data-a=helpOpen]').map(b=>b.dataset.v))}
      for(const p of P){ouvre(p);const h=document.querySelector('main.hp h1');if(!h){out.push(p+' : pas dessinée');continue} if(document.documentElement.scrollWidth>innerWidth)out.push(p+' : déborde');
        const V=all('main.hp .hp-l [data-a=helpOpen]').map(b=>b.dataset.v);if(!V.length||V.includes(p)||V.some(v=>!P.includes(v)))out.push(p+' : voir aussi '+V);
        for(const [a,v,l] of all('main.hp .hp-go button, main.hp .hp-g').map(b=>[b.dataset.a,b.dataset.v,b.textContent])){n++;if(v.startsWith('demo'))continue;ouvre(p);const av=document.querySelector('main').outerHTML;go(a,v);await 0;
          const m=document.querySelector('main'),autre=all('body *').some(e=>e.children.length<9&&getComputedStyle(e).position==='fixed'&&!e.closest('.tabs'));if(m&&m.outerHTML===av&&!autre)out.push(p+' : « '+l+' » ('+v+') ne mène nulle part');
          go('close');go('guideEnd');go('tourEnd');go('bgClose');go('avClose');go('pwClose')}}
      return {pages:P.length,boutons:n,out}}"""
    for nom in ['sans la carte','avec la carte']:
        ctx=b.new_context(viewport={'width':320,'height':640},has_touch=True,locale='fr-FR',timezone_id='Europe/Paris'); ctx.clock.set_fixed_time(G.NOW); pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append('aide: '+str(e)))
        st=json.loads(G.STATE); nom.startswith('avec') and G.CARTE(st); pg.goto(url); pg.evaluate("s=>{localStorage.setItem('solde.news','999');localStorage.setItem('solde.v2',s)}",json.dumps(st)); pg.goto(url); pg.wait_for_timeout(300)
        r=pg.evaluate(AIDE); print('aide', nom, ':', r['pages'], 'pages,', r['boutons'], 'boutons'); errs+=['aide '+nom+' : '+x for x in r['out']]
        if nom.startswith('avec'): ctx.close(); continue
        # la recherche des fonctions optionnelles : le clavier reste, l'interrupteur trouvé marche, « × » et le retour la vident
        vf=lambda n,c:None if c else errs.append('fonctions, recherche : '+n); trouve=lambda: pg.evaluate("[...document.querySelectorAll('#fq-r .sw')].map(e=>e.getAttribute('aria-label'))")
        pg.goto(url); pg.wait_for_timeout(300); act('tab','settings'); act('sub','options'); pg.click('#fq')
        for mot,nom in [('leasing','Voiture et leasing'),('impot','Fiscalité'),('nuit','Mode sombre OLED'),('pokmon','Collections Pokémon'),('fantome','Repères'),('locataire','Vos locations'),('krach','Et si le marché chutait ?')]:
            pg.fill('#fq',''); pg.keyboard.type(mot,delay=3); vf(mot+' ne trouve pas '+nom,nom in trouve()[:2])
        vf('le champ perd le clavier en tapant',pg.evaluate("document.activeElement.id")=='fq'); pg.fill('#fq','nuit'); pg.locator('#fq-r .sw').first.click(); pg.wait_for_timeout(120)
        vf('l\'interrupteur trouvé ne marche pas',pg.evaluate("document.documentElement.classList.contains('oled')") and pg.input_value('#fq')=='nuit'); pg.locator('#fq-r .sw').first.click(); pg.wait_for_timeout(80)
        pg.fill('#fq','widget'); vf('rien de trouvé ne mène pas à l\'Aide',trouve()==[] and pg.locator('[data-a=fqHelp]').count()==1); pg.click('[data-a=fqHelp]'); vf('la recherche ne suit pas dans l\'Aide',pg.input_value('#hq')=='widget')
        act('sub','options'); vf('la recherche reste au retour',pg.input_value('#fq')=='' and pg.locator('#fq-r h2').count()>5)
        va=lambda n,c:None if c else errs.append('aide : '+n); pg.goto(url); pg.wait_for_timeout(300); act('tab','settings'); act('sub','help'); pg.click('#hq'); pg.keyboard.type('annulée puis rendue',delay=5)
        va('le champ perd le clavier en tapant',pg.evaluate("document.activeElement.id")=='hq'); va('rien de trouvé en tapant',pg.locator('#hq-r [data-at]').count()>0); pg.keyboard.press('Enter'); va('Entrée garde le clavier',pg.evaluate("document.activeElement.id")!='hq')
        pg.locator('#hq-r .hp-r').first.click(); pg.wait_for_timeout(150); y=pg.evaluate("(document.getElementById('hp-at')||document.body).getBoundingClientRect().top"); va('la page ne s\'ouvre pas au paragraphe trouvé (%d)'%y,0<=y<=90 and pg.locator('#hp-at mark').count()>0)
        act('navBack'); va('le retour perd la recherche',pg.input_value('#hq')=='annulée puis rendue' and pg.locator('#hq-r mark').count()>0); pg.click('[data-a=hqClear]'); va('« × » ne vide pas',pg.input_value('#hq')=='' and pg.evaluate("document.activeElement.id")=='hq' and 'Toute l\'aide' in pg.inner_text('#hq-r'))
        ctx.close()

PARTIES=[depart,decouverte,decouverte360,decouverte412,acces,play,blocs,poches,objectif,premiere,raccourcis,coupees,modeles,mesure,selon,recap,annee,etaler,exporter,reel,semaine,aide]; LONGUES=['decouverte','recap','premiere','aide','etaler','annee','depart']
def partie(n):
    errs.clear(); dit=io.StringIO(); t=time.time()
    with contextlib.redirect_stdout(dit), sync_playwright() as p:
        b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        try: globals()[n](b if n=='depart' or n[:4]=='deco' else G.permis(b))
        except Exception: errs.append(n+' : arrêtée, '+traceback.format_exc()[-900:])
        b.close()
    return n,dit.getvalue(),list(errs),time.time()-t
if __name__=='__main__':
    noms=[f.__name__ for f in PARTIES]; veut=[a for a in sys.argv[1:] if a in noms] or noms
    with ProcessPoolExecutor(5) as ex: R={r[0]:r for r in ex.map(partie,sorted(veut,key=lambda n:LONGUES.index(n) if n in LONGUES else 99))}  # elles attendent plus qu'elles ne calculent ; les plus longues d'abord
    for n in noms:
        if n in R: print(R[n][1],end='')
    print('durées :',', '.join('%s %d s'%(n,R[n][3]) for n in noms if n in R)); errs=[e for n in noms if n in R for e in R[n][2]]
    print('ERREURS:', errs or 'aucune')
