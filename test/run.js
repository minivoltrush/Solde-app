const E=require('../src/calc/engine.js'),D=require('./fixture.json');
const T=E.toDay('2026-11-27'),S=E.fromLegacy(D,T),eur=c=>(c/100).toFixed(2);
let ok=0,ko=0;const eq=(n,a,b)=>{if(a===b)ok++;else{ko++;console.log('ÉCHEC',n,a,b);}};
const s=E.summary(S,T);
eq('rav',eur(s.rav),'1248.79');eq('par jour',eur(s.perDay),'49.95');eq('paie',E.iso(s.pay.i),'2026-12-22');
eq('point bas',E.iso(s.low.i)+' '+eur(s.low.v),'2026-12-21 923.79');
const P=E.project(S,E.toDay('2027-01-27')).v;
eq('26/01',eur(P[E.toDay('2027-01-26')]),'1451.23');eq('08/12',eur(P[E.toDay('2026-12-08')]),'1130.76');
eq('jamais négatif',Object.values(P).some(v=>v<0),false);
// sans dépense journalière : seules les opérations comptent
const S0=E.copy(S);S0.daily.on=false;eq('sans journalier',eur(E.summary(S0,T).rav),'1248.79');eq('solde constant',E.project(S0,E.toDay('2026-11-29')).v[E.toDay('2026-11-29')],178675);
// jour suivant : 1 jour de dépense estimé
const s2=E.summary(S,E.toDay('2026-11-28'));eq('lendemain base',eur(s2.now),'1773.75');eq('lendemain rav',eur(s2.rav),'1235.79');eq('jours',s2.days,24);
// mise à jour le 08/12 : opérations passées comptées, une en retard décalée
const d=E.toDay('2026-12-08');const due=E.due(S,d).filter(x=>x.i<=d);eq('attendues',due.length,9);
const late=due.find(e=>e.label==='Remboursement Hugo').id;
const U=E.update(S,d,{b1:70000,b2:25000},[late],[],null);eq('ancre',E.total(U),95000);
eq('hugo demain',E.iso(E.ops(U,d,d+1)[0].i)+' '+E.ops(U,d,d+1)[0].label,'2026-12-09 Remboursement Hugo');
eq('journal',JSON.stringify([U.log.length,U.log[0].est,U.log[0].after,U.log[0].late.length,U.log[0].banks[0].before]),JSON.stringify([1,114376,95000,1,177690]));eq('pas de double',E.ops(U,U.anchor,d).length,0);
// montant d'une paie passée : la liste, sinon ce qu'une mise à jour a vu passer, sinon le montant habituel
{ const X=E.blank(T);X.pay={day:28,salary:214000,list:[{i:T-40,amount:200000}]};X.log=[{i:T-69,after:1,pass:[{l:'Salaire',a:208000,k:'paie'}]}];
  eq('paie passée',[E.payAmt(X,T-40),E.payAmt(X,T-70),E.payAmt(X,T-100)].join(),'200000,208000,214000'); }
// retard : date attendue gardée pour l'affichage, calcul inchangé
{ const y0=due.find(e=>e.id===late).i, y1=E.ops(U,d,d+1)[0];eq('retard : date attendue',E.iso(y1.late),E.iso(y0));
  const U2=E.update(U,d+2,{},[late],[],null),y2=E.ops(U2,d+2,d+3).find(e=>e.id===late);eq('retard : 2e report',E.iso(y2.i)+' '+E.iso(y2.late),E.iso(d+3)+' '+E.iso(y0));
  const U3=E.update(U2,d+4,{},[],[],null);eq('retard : effacé une fois passé',U3.over[late].late,undefined);
  const Uc=E.copy(U2);delete Uc.over[late].late;eq('retard : reste à vivre identique',E.summary(U2,d+2).rav,E.summary(Uc,d+2).rav);
  eq('retard : pas de retard sans report',E.ops(U,d,d+40).filter(e=>e.late!==undefined).length,1); }
// paies supposées après le 27/01
const pays=E.paydays(S,E.toDay('2027-03-30'));eq('paie supposée',E.iso(pays.find(p=>p.assumed).i),'2027-02-27');
// plan de notifications
S.notif.hour=8;const pl=E.plan(S,T,c=>eur(c),i=>E.iso(i));eq('plan',pl.length,60);eq('notif titre',pl[0].t,"49.95 par jour");
S.notif.hour=20;eq('soir',E.plan(S,T,c=>eur(c),i=>E.iso(i))[0].t,"51.49 par jour");
// les widgets « par jour » et « prochaines opérations » donnent le jour même, comme l'accueil, que la notification soit du matin ou du soir
for(const h of [8,20]){const Sw=E.copy(S);Sw.notif.hour=h;const P=E.plan(Sw,T,c=>eur(c),i=>E.iso(i));eq('widget : par jour et paie du jour même (notification à '+h+' h)',P.findIndex((x,k)=>{const s=E.summary(Sw,T+k);return x.w!==(s.perDay===null?'Paie demain':eur(s.perDay)+' / jour')||x.p!=='paie le '+E.iso(s.pay.i);}),-1);
  eq('volet : le reste à vivre, le montant par jour et le dernier jour, du jour même (notification à '+h+' h)',P.findIndex((x,k)=>{const s=E.summary(Sw,T+k),X=E.ravMix(Sw,s,{});return x.v!==X.v||x.q!==X.perDay||x.u!==s.last;}),-1);}
const Sk=E.copy(S);Sk.notif.kinds={rav:false,soon:true,low:false,cycle:false,recap:false};const pk=E.plan(Sk,T,c=>eur(c),i=>E.iso(i));
eq('rien demain : silence',pk[0].t,'');eq('veille Forfait mobile',pk[2].t,'Demain : Forfait mobile -12.99');eq('widget prochaines',pk[0].n.slice(0,3).map(x=>x.l).join(','),'Forfait mobile,Entretien chaudière,Électricité');eq('huit',pk[0].n.length,8);
{const Sr=E.copy(S);Sr.notif.kinds={rav:false,soon:false,low:false,cycle:false,stale:false,recap:true};eq('ticket coupé au départ : rien le dimanche',E.plan(Sr,T,c=>eur(c),i=>E.iso(i)).filter(x=>x.t||x.x==='recap').length,0);Sr.settings=Object.assign({},Sr.settings,{ticket:true});const pr=E.plan(Sr,T,c=>eur(c),i=>E.iso(i));const su=pr.filter(x=>x.t);eq('ticket seulement le dimanche',su.every(x=>new Date(x.d+'T12:00Z').getUTCDay()===0)&&su.length>=8,true);eq('ticket titre',su[0].t,'Votre ticket de la semaine est prêt');}
// salaire différent sur la paie suivante, puis repris par défaut
const S5=E.copy(S);S5.pay.list=S5.pay.list.map(p=>p.i===E.toDay('2027-01-27')?{i:p.i,amount:150000}:p);
eq('salaire janv',E.ops(S5,E.toDay('2027-01-26'),E.toDay('2027-01-27'))[0].amount,150000);
eq('février repris',E.paydays(S5,E.toDay('2027-03-01')).find(p=>p.assumed).amount,150000);
// prélèvement passé en avance : plus compté
const ids=E.ops(S,T,E.toDay('2026-12-01')).filter(x=>x.label==='Électricité').map(x=>x.id);
const S6=E.update(S,T,{},[],ids,null);eq('total passé',E.ops(S6,T,E.toDay('2026-12-01')).some(x=>x.label==='Électricité'),false);
// notif : veille d'un gros prélèvement
S.notif.hour=8;eq('demain loyer',E.plan(S,E.toDay('2026-12-04'),c=>eur(c),i=>E.iso(i)).map(p=>p.b+JSON.stringify(p.r))[0].includes('Loyer'),true);
// mise de côté et semaine
const S7=E.copy(S);S7.saving=20000;const s7=E.summary(S7,T);eq('mise de côté',eur(s7.rav),'1048.79');eq('par jour',eur(s7.perDay),'41.95');
eq('semaine (ven→dim)',s.weekDays,3);eq('budget semaine',eur(s.week),'149.85');
// bilan de cycle à la paie du 22/12
const S8=E.copy(S);S8.cycles={[E.toDay('2026-12-22')]:80000};const c=E.cycleEnd(S8,E.toDay('2026-12-22'));eq('fin de cycle',eur(c.v)+' '+eur(c.diff),'923.79 123.79');
S8.notif.hour=8;eq('notif paie',E.plan(S8,E.toDay('2026-12-22'),x=>eur(x),i=>E.iso(i))[0].t,"Paie aujourd'hui : +1520.00");
// épargne : 1 000 € toute l'année sur un livret A (1,7 en janvier, 1,5 de février à juillet, 1,7 ensuite)
const jan=E.toDay('2026-01-01'),fin=E.toDay('2026-12-31');
const acc={type:'livretA',start:{i:jan,v:100000},ops:[],rates:[]};
eq('intérêts LA 2026',eur(E.interest(acc,2026,fin).total),'16.00');
// versement de 1 000 € le 10 mars : compte à partir du 16 mars ; retrait de 500 € le 20 octobre : retiré dès le 16 octobre
const acc2={type:'livretA',start:{i:jan,v:0},ops:[{i:E.toDay('2026-03-10'),amount:100000},{i:E.toDay('2026-10-20'),amount:-50000}],rates:[]};
const r2=E.interest(acc2,2026,fin);eq('quinzaine 1-15 mars',r2.rows[4].bal,0);eq('quinzaine 16-31 mars',r2.rows[5].bal,100000);eq('16-31 oct',r2.rows[19].bal,50000);
eq('total',eur(r2.total),eur(Math.round(100000*(1.5/100/24*9+1.7/100/24*5)+50000*1.7/100/24*5)));
// taux changé a posteriori : 1,6 % à partir du 1er mai
const acc3={type:'livretA',start:{i:jan,v:100000},ops:[],rates:[{i:E.toDay('2026-05-01'),r:1.6}]};
eq('taux a posteriori mai',E.rateAt(acc3,E.toDay('2026-05-10')),1.6);eq('août officiel ensuite',E.rateAt(acc3,E.toDay('2026-09-01')),1.7);
eq('livret jeune banque',E.rateAt({type:'jeune',rates:[{i:E.toDay('2026-03-16'),r:2.5}]},E.toDay('2026-11-28')),2.5);
eq('taux LEP',E.rateAt({type:'lep'},E.toDay('2026-11-28')),2.5);
// virement mensuel de 50 € vers le livret depuis « Chaque mois »
const Sl=E.copy(S);Sl.savings=[{id:'s1',type:'livretA',start:{i:jan,v:0},ops:[],rates:[]}];Sl.monthly.push({id:'mv',day:6,amount:-5000,label:'Virement livret',on:true,dest:'s1',from:E.toDay('2026-12-01')});
const lo=E.savingOps(Sl,Sl.savings[0],fin);eq('opérations liées',lo.length>0&&lo[0].amount===5000&&lo[0].auto,true);
eq('solde au 7 déc.',E.savingAt(Sl.savings[0],E.toDay('2026-12-07'),lo),5000);
eq('livret ouvert en juillet',isFinite(E.interest({type:'lep',start:{i:E.toDay('2026-07-01'),v:100000},ops:[],rates:[]},2026,fin).total),true);
// migration de l'ancien format
const mg=E.migrateSaving({type:'lep',history:[{i:jan,v:100000},{i:E.toDay('2026-06-01'),v:120000}]});eq('migration',mg.start.v+'/'+mg.ops[0].amount,'100000/20000');
// rappel : soldes anciens
const Ss=E.copy(S);Ss.notif.hour=8;Ss.notif.kinds={stale:true,rav:false,soon:false,low:false,cycle:false};eq('rappel soldes',E.plan(Ss,E.toDay('2026-12-04'),x=>x,i=>i)[0].t,'Mettez vos soldes à jour');
{const h={qty:0,orders:[{i:10,side:'buy',qty:10,price:20,fees:2},{i:20,side:'buy',qty:10,price:30},{i:30,side:'sell',qty:5,price:40,fees:1}]};
const a=E.position(h,15),b=E.position(h,25),c=E.position(h);
eq('position avant',E.position(h,5).qty,0);eq('achat 1',a.qty+'/'+a.pru.toFixed(2),'10/20.20');eq('achat 2 PRU',b.pru.toFixed(2),'25.10');eq('vente qté',c.qty,15);eq('PRU gardé',c.pru.toFixed(2),'25.10');eq('PV réalisée',c.real.toFixed(2),'73.50');eq('sans ordres',E.position({qty:3,pru:10}).cost,30);}

{const d=x=>E.toDay(x);eq('férié Pâques 2026',E.workday(d('2026-04-06')),false);eq('Ascension 2026',E.workday(d('2026-05-14')),false);eq('samedi',E.toWorkday(d('2026-11-28'),1),d('2026-11-30'));eq('Noël vers précédent',E.toWorkday(d('2026-12-25'),-1),d('2026-12-24'));
const W=E.copy(S);W.settings.workdays=true;W.monthly=[{id:'w',label:'Test',day:28,amount:-1000,on:true}];const o=E.ops(W,d('2026-11-20'),d('2026-12-05')).find(x=>x.rule==='w');eq('prélèvement samedi -> lundi',o.i,d('2026-11-30'));eq('origine gardée',o.origin,d('2026-11-28'));}

{const d=x=>E.toDay(x);const Q=E.copy(S);Q.settings.workdays=false;Q.monthly=[{id:'q',label:'Assurance',day:10,amount:-30000,on:true,every:3,mk:E.mkey(d('2027-01-10'))}];const L=E.ops(Q,d('2026-12-01'),d('2027-12-31')).filter(x=>x.rule==='q').map(x=>E.iso(x.i));eq('trimestriel',L.join(','),'2027-01-10,2027-04-10,2027-07-10,2027-10-10');
const V=E.copy(S);V.trips=[{id:'t1',name:'Lisbonne',start:V.anchor+5,end:V.anchor+8,budget:40000}];V.extras.push({id:'xa',i:V.anchor+5,amount:-15000,label:'Resto',trip:'t1'});const r=E.ops(V,V.anchor,V.anchor+20).find(x=>x.kind==='voyage');eq('réserve voyage',r.amount,-25000);eq('réserve au départ',r.i,V.anchor+5);
const base=E.summary(S,T).rav,withT=E.summary(V,T).rav;eq('voyage retient tout le budget',base-withT,40000);}

{const d=x=>E.toDay(x);eq('PEL 2026',E.pelRate(d('2026-03-01')),2);eq('PEL 2024',E.pelRate(d('2024-06-01')),2.25);eq('PEL 2020',E.pelRate(d('2020-06-01')),1);
const a={type:'livret',start:{i:d('2026-01-01'),v:100000},ops:[{id:'1',i:d('2026-03-10'),amount:20000},{id:'2',i:d('2026-05-31'),bal:50000},{id:'3',i:d('2026-06-10'),amount:-10000}],rates:[{i:d('2026-01-01'),r:3}]};
eq('avant relevé',E.savingAt(a,d('2026-04-01')),120000);eq('relevé',E.savingAt(a,d('2026-05-31')),50000);eq('après relevé',E.savingAt(a,d('2026-06-30')),40000);
const p={type:'pel',start:{i:d('2025-03-01'),v:100000},ops:[],rates:[]};eq('PEL taux fixe',E.rateAt(p,d('2026-11-01')),1.75);
const c={type:'cat',start:{i:d('2026-01-01'),v:1000000},ops:[],rates:[{i:d('2026-01-01'),r:3.65}]};const it=E.interest(c,2026,d('2027-01-01'));eq('jour : 3,65 % sur un an ≈ 365 €',Math.round(it.total/100),365);}

{const h={qty:0,orders:[{i:10,side:'buy',qty:1,price:83,fx:0.95}]};const P=E.position(h,null,0.92);eq('coût € au change d\'achat',P.costE.toFixed(2),'78.85');eq('change connu',P.fxKnown,true);
const h2={qty:0,pruCur:'EUR',orders:[{i:10,side:'buy',qty:2,price:50}]};eq('prix en euros',E.position(h2,null,0.9).costE,100);}

// dépense exceptionnelle du jour, après la saisie du jour : comptée dès maintenant, proposée comme passée à la saisie suivante
{ const X=E.copy(S),a=X.anchor;X.extras=X.extras.concat({id:'xj',i:a,amount:-3000,label:'Cartes'});X.over=Object.assign({},X.over,{xj:{i:a+1,late:a}});
  eq('dépense du jour : dans le reste à vivre',E.summary(S,a).rav-E.summary(X,a).rav,3000);
  const U=E.update(X,a+1,{},[],[],null);eq('dépense du jour : passée à la saisie suivante',U.log[U.log.length-1].pass.some(p=>p.l==='Cartes'),true);
  eq('dépense du jour : affichée à sa date',E.ops(X,a,a+5).find(o=>o.id==='xj').late,a); }
// paie supposée arrivée en avance : la vraie date est retenue si la saisie précédente date de la veille
{ const S7=E.copy(S);S7.pay.list=[];S7.pay.day=27;S7.anchor=E.toDay('2026-11-25');const id='pay@'+E.toDay('2026-11-27'),d7=E.toDay('2026-11-26');
  eq('paie réelle retenue',E.update(S7,d7,{},[],[id],null).pay.list.map(p=>E.iso(p.i)).join(),'2026-11-26');
  /* cochée « déjà passée » avant sa date, même après une saisie ancienne : elle clôt le cycle, retenue au jour de la saisie ; la paie suivante est celle du mois d'après */
  S7.anchor=E.toDay('2026-11-23');const U7=E.update(S7,d7,{},[],[id],null);eq('paie en avance, saisie ancienne : retenue au jour de la saisie',U7.pay.list.map(p=>E.iso(p.i)).join(),'2026-11-26');
  eq('paie en avance : la prochaine paie est celle du mois d\'après',E.iso(E.summary(U7,d7).pay.i),'2026-12-27');eq('paie en avance : le cycle commence ce jour-là',E.iso(E.lastPay(U7,d7)),'2026-11-26');
  /* passée à sa date, saisie ancienne : le jour d'arrivée est incertain, la date supposée reste */
  eq('paie passée, date incertaine non retenue',E.update(S7,E.toDay('2026-11-29'),{},[],[],null).pay.list.length,0);
  /* une paie confirmée à l'avance remplace la supposée : à venir, celle d'avant ; reçue, la suivante à moins de 12 jours */
  const S8=E.copy(S7);S8.pay.list=[{i:E.toDay('2026-12-24'),amount:1}];S8.anchor=E.toDay('2026-12-26');eq('paie confirmée le 24 : pas de seconde paie le 27',E.iso(E.summary(S8,S8.anchor).pay.i),'2027-01-27');
  S8.pay.list=[{i:E.toDay('2026-12-03'),amount:1}];S8.anchor=E.toDay('2026-12-05');eq('paie de novembre reçue le 3 décembre : celle du 27 reste due',E.iso(E.summary(S8,S8.anchor).pay.i),'2026-12-27');
  S8.pay.day=2;S8.pay.list=[{i:E.toDay('2026-12-30'),amount:1}];S8.anchor=E.toDay('2026-12-30');eq('paie du 2 janvier reçue le 30 décembre',E.iso(E.summary(S8,S8.anchor).pay.i),'2027-02-02');
  eq('paie du 2 janvier reçue le 30 décembre : dernière paie',E.iso(E.lastPay(S8,E.toDay('2027-01-05'))),'2026-12-30');
  S8.pay.day=27;S8.pay.list=[{i:E.toDay('2027-03-27'),amount:1}];S8.anchor=E.toDay('2026-12-20');eq('paie lointaine confirmée : une paie après elle',E.paydays(S8,S8.anchor+40).filter(p=>p.i>S8.anchor).length>=2,true); }
// dernière paie : jour habituel du mois ou du précédent, ou la liste si plus récente
{ const P=E.copy(S);P.pay.day=27;P.pay.list=[];P.settings.workdays=false;eq('dernière paie, mois précédent',E.iso(E.lastPay(P,E.toDay('2026-12-08'))),'2026-11-27');
  eq('dernière paie, le jour même',E.iso(E.lastPay(P,E.toDay('2026-12-27'))),'2026-12-27');
  P.pay.list=[{i:E.toDay('2026-12-05'),amount:1}];eq('dernière paie, liste',E.iso(E.lastPay(P,E.toDay('2026-12-08'))),'2026-12-05');
  eq('paie très en retard : la veille, le cycle part de la paie d\'avant',E.iso(E.lastPay(P,E.toDay('2026-12-04'))),'2026-10-27');
  /* une paie de la liste remplace le jour habituel de son mois : paie avancée au 22 déc., pas de seconde paie le 27 */
  P.pay.list=[{i:E.toDay('2026-12-22'),amount:1}];eq('paie avancée : après le jour habituel',E.iso(E.lastPay(P,E.toDay('2026-12-28'))),'2026-12-22');
  eq('paie avancée : avant elle, la paie du mois précédent',E.iso(E.lastPay(P,E.toDay('2026-12-10'))),'2026-11-27');
  P.pay.list=[{i:E.toDay('2026-12-30'),amount:1}];eq('paie retardée : le jour habituel passé ne compte pas',E.iso(E.lastPay(P,E.toDay('2026-12-28'))),'2026-11-27'); }
// paie des agents de l'État : dates publiées pour 2026 et 2027 (3e jour ouvré avant la fin du mois, 22 décembre)
{ const D=(y,m)=>E.iso(E.payEtat(y,m)).slice(5);
  eq('État 2026',[0,1,2,3,4,10,11].map(m=>D(2026,m)).join(' '),'01-28 02-25 03-27 04-28 05-27 11-26 12-22');
  eq('État 2027',[0,1,2,3,4,5,6,7,8,9,10,11].map(m=>D(2027,m)).join(' '),'01-27 02-24 03-26 04-28 05-27 06-28 07-28 08-27 09-28 10-27 11-26 12-22');
  eq('État : 22 décembre un samedi, le vendredi',D(2029,11),'12-21');
  const C=E.copy(S);C.pay.status='etat';C.pay.list=[];C.pay.day=27;
  eq('État : paies supposées',E.paydays(C,E.toDay('2027-03-01')).filter(p=>p.assumed).slice(0,4).map(p=>E.iso(p.i)).join(' '),'2026-11-26 2026-12-22 2027-01-27 2027-02-24');
  eq('État : dernière paie',E.iso(E.lastPay(C,E.toDay('2027-03-27'))),'2027-03-26');
  eq('jour fixe inchangé',E.iso(E.payOn(S,2027,2)),'2027-03-'+String(S.pay.day).padStart(2,'0')); }
// comparaison de cycles : jour du cycle depuis la paie, dernière saisie du jour reportée, prévu après la dernière saisie
{ const C=E.copy(S);C.pay.day=27;C.pay.list=[];C.settings.workdays=false;const ts=i=>i*864e5;
  C.log=[{i:E.toDay('2026-10-26'),at:ts(1),after:10000},{i:E.toDay('2026-10-29'),at:ts(2),after:200000},{i:E.toDay('2026-11-02'),at:ts(3),after:180000},{i:E.toDay('2026-11-02'),at:ts(4),after:170000},{i:E.toDay('2026-11-28'),at:ts(5),after:150000}];
  C.anchor=E.toDay('2026-11-28');C.banks=[{id:'b1',name:'LCL',balance:150000}];
  const K=E.cycleCurves(C,E.toDay('2026-11-30'),3);
  eq('cycles : bornes',K.map(k=>E.iso(k.start)+'/'+E.iso(k.end)).join(' '),'2026-11-27/2026-12-26 2026-10-27/2026-11-26 2026-09-27/2026-10-26');
  eq('cycles : départ à la première saisie',K[1].pts[0].d+' '+K[1].pts[0].v,'2 200000');
  eq('cycles : dernière saisie du jour, reportée',K[1].pts.find(p=>p.d===7).v+' '+K[1].pts.find(p=>p.d===10).v,'170000 170000');
  eq('cycles : saisi puis prévu',K[0].pts.filter(p=>!p.est).length+' '+K[0].pts.filter(p=>p.est).length,'1 28');
  eq('cycles : une seule saisie, un point',K[2].pts.length,1); }
// courbe du widget : saisie avant la dernière mise à jour, prévue ensuite, jusqu'à la veille de la paie
{ const C=E.copy(S);C.history=[{i:C.anchor-20,v:100},{i:C.anchor-3,v:200}];const s=E.summary(C,C.anchor),K=E.curveSeries(C,s);
  eq('courbe : de dix jours avant à la veille de la paie',(C.anchor-K.x0)+' '+(K.x1-s.pay.i),'10 -1');
  eq('courbe : un point par jour',K.p.length,K.x1-K.x0+1);
  eq('courbe : avant la saisie, le dernier solde connu',[K.p[0],K.p[C.anchor-4-K.x0],K.p[C.anchor-3-K.x0],K.p[C.anchor-1-K.x0]].join(),'100,100,200,200');
  eq('courbe : ensuite le prévu',K.p[C.anchor-K.x0],s.P.v[C.anchor]);
  eq('courbe : le point bas',K.p[K.low],s.low.v);
  C.history=[{i:C.anchor,v:100}];eq('courbe : sans historique plus ancien, elle part de la dernière saisie',E.curveSeries(C,E.summary(C,C.anchor)).x0,C.anchor); }
// écart entre deux cycles : bandes au-dessus, en dessous, réel puis prévu
{ const P=(v,e)=>v.map((x,d)=>({d,v:x,est:e!=null&&d>=e}));
  const G=E.curveGap(P([0,-100,-100,-300]),P([0,-200,-200,-200]));
  eq('écart : au-dessus puis en dessous',G.map(g=>(g.up?'+':'−')+g.pts[0][0]+'>'+g.pts[g.pts.length-1][0]).join(' '),'+0>2.5 −2.5>3');
  eq('écart : au croisement, les deux courbes se touchent',G[0].pts[G[0].pts.length-1].slice(1).join(),'-200,-200');
  const H=E.curveGap(P([10,10,10,10],2),P([0,0,0,0]));
  eq('écart : le réel et le prévu séparés',H.map(g=>g.est+':'+g.pts[0][0]+'>'+g.pts[g.pts.length-1][0]).join(' '),'false:0>1 true:1>3');
  eq('écart : courbes confondues',E.curveGap(P([5,5,5]),P([5,5,5])).length,0);
  eq('écart : un cycle plus court s\'arrête',E.curveGap(P([9,9,9,9]),P([0,0])).map(g=>g.pts[g.pts.length-1][0]).join(),'1');
  eq('écart : départ plus tard',E.curveGap(P([9,9,9,9]),[{d:2,v:0},{d:3,v:0}]).map(g=>g.pts[0][0]).join(),'2');
  eq('écart : rien à comparer',E.curveGap(P([9,9]),[]).length,0); }
// projet : le jour exact où l'objectif tombe, et la part de chaque versement
{ const M=(...a)=>a.map(([i,amount])=>({i,amount}));
  const R=E.reachBy(510000,600000,Array.from({length:12},(_,k)=>({i:100+30*k,amount:10000})));
  eq('projet : neuf versements de 100 €',R.steps.length+' '+R.i,'9 340');
  const C=E.reachBy(0,25000,M([5,10000],[9,10000],[12,10000]));
  eq('projet : le dernier versement compte pour ce qui manquait',C.steps.map(s=>s.part.toFixed(2)).join()+' '+C.steps[2].a,'0.40,0.40,0.20 10000');
  const W=E.reachBy(0,20000,M([5,10000],[7,-5000],[9,10000],[12,10000]));
  eq('projet : un retrait repousse la date',W.i+' '+W.steps.length+' '+W.steps.reduce((t,s)=>t+s.part,0).toFixed(3),'12 3 1.000');
  eq('projet : ordre des dates',E.reachBy(0,15000,M([30,10000],[10,10000])).i,30);
  eq('projet : déjà atteint',E.reachBy(600000,600000,M([5,100])),null);eq('projet : pas assez de versements',E.reachBy(0,600000,M([5,100])),null); }
// bilan d'un cycle : avant la paie, fin, virements vers l'épargne, part de la paie gardée
{ const C=E.copy(S);C.pay.list=[{i:E.toDay('2026-10-27'),amount:150000}];
  C.log=[{i:E.toDay('2026-10-26'),after:20000},{i:E.toDay('2026-10-28'),after:165000},{i:E.toDay('2026-11-20'),after:9,err:true},{i:E.toDay('2026-11-25'),after:40000}];
  C.moves=[{i:E.toDay('2026-11-02'),from:'cc:b1',to:'s:l1',amount:20000},{i:E.toDay('2026-11-10'),from:'s:l1',to:'cc:b1',amount:5000},{i:E.toDay('2026-11-12'),from:'cc:b1',to:'cc:b2',amount:7000},{id:'pr',i:E.toDay('2026-11-26'),from:'cc:b1',to:'s:l1',amount:9000,prog:true}];
  const B=E.cycleBook(C,E.toDay('2026-10-27'),E.toDay('2026-11-26'));
  eq('bilan : compte',JSON.stringify([B.before,B.end,E.iso(B.endI),B.moved,B.pay,B.kept,B.n]),JSON.stringify([20000,40000,'2026-11-25',15000,150000,35000,2]));
  eq('bilan : part gardée',B.rate.toFixed(4),'0.2333');
  eq('bilan : sans saisie avant la paie',E.cycleBook(C,E.toDay('2026-09-27'),E.toDay('2026-10-26')).kept,null); }
// le reste à vivre pas à pas : deux égalités au centime, jours partagés, voyage hors jours ; jour de mise de côté d'un voyage
{ const sum=L=>L.reduce((a,e)=>a+e.amount,0);
  for (const [nm,st0,dd] of [['fixture, 3 jours après la saisie',S,E.toDay('2026-11-30')],['jour de la saisie',S,S.anchor]]) {
    const R=E.ravSteps(st0,dd),s0=E.summary(st0,dd);
    eq('cascade ('+nm+') : saisi → estimé',R.saisi+sum(R.before)-R.dly,R.base);
    eq('cascade ('+nm+') : estimé → reste à vivre',R.base+sum(R.ops)-R.saving,R.rav);
    eq('cascade ('+nm+') : comme summary',[R.rav,R.perDay,R.days.length].join(),[s0.rav,s0.perDay,s0.days].join()); }
  eq('cascade : le jour de la saisie, compté à partir de demain',E.ravSteps(S,S.anchor).first,S.anchor+1);
  const Tr=E.copy(S),d0=E.toDay('2026-11-30');Tr.trips=[{id:'v1',name:'Lisbonne',start:d0+3,end:d0+5,budget:60000},{id:'v2',name:'Rome',start:E.toDay('2027-02-03'),end:E.toDay('2027-02-08'),budget:90000}];
  const R2=E.ravSteps(Tr,d0);eq('cascade : jours de voyage marqués',R2.days.filter(x=>x.trip).length,3);
  eq('cascade : le voyage de ce cycle est une opération',R2.ops.some(o=>o.kind==='voyage'&&o.trip==='v1'),true);
  eq('cascade : voyage après la paie, pas encore',R2.ops.some(o=>o.trip==='v2'),false);
  eq('voyage de ce cycle : mis de côté dès aujourd\'hui',E.tripReserve(Tr,Tr.trips[0],d0),d0);
  eq('voyage plus tard : à la paie de son cycle',E.iso(E.tripReserve(Tr,Tr.trips[1],d0)),E.iso(E.lastPay(Tr,Tr.trips[1].start)));
  /* paie de décembre avancée au 22 : un voyage du 8 janvier est mis de côté le 22 décembre, la paie qui ouvre son cycle (pas le 27) */
  const Av=E.copy(Tr);Av.pay.day=27;Av.pay.status='';Av.settings.workdays=false;Av.pay.list=[{i:E.toDay('2026-12-22'),amount:100},{i:E.toDay('2027-01-27'),amount:100}];Av.trips=[{id:'v3',name:'Rome',start:E.toDay('2027-01-08'),end:E.toDay('2027-01-11'),budget:1000}];
  eq('voyage : paie avancée',E.iso(E.tripReserve(Av,Av.trips[0],d0)),'2026-12-22');
  eq('voyage : le même jour que summary',E.paydays(Av,E.toDay('2027-02-01')).filter(p=>p.i<=Av.trips[0].start).pop().i,E.tripReserve(Av,Av.trips[0],d0));
  /* frais payés en avance : déjà dans le solde, pris dans le budget ; le reste à vivre ne bouge pas */
  const Pp=E.copy(Tr);Pp.extras.push({id:'xp',i:Pp.anchor,amount:-20000,label:'Billets',trip:'v1',dest:'',pre:1});Pp.banks.find(E.counted).balance-=20000;
  eq('payé en avance : compté',E.tripPre(Pp,Pp.trips[0]),20000);eq('payé en avance : reste du budget',E.ops(Pp,Pp.anchor,d0+10).find(o=>o.id==='trip@v1').amount,-40000);
  eq('payé en avance : reste à vivre inchangé',E.summary(Pp,d0).rav,E.summary(Tr,d0).rav);
  const Pq=E.copy(Tr);Pq.extras.push({id:'xq',i:Pq.anchor+1,amount:-15000,label:'Hôtel',trip:'v1',dest:'',pre:1},{id:'xs',i:d0+3,amount:-3000,label:'Resto',trip:'v1',dest:''});
  eq('payé en avance : reste à vivre inchangé avant la saisie',E.summary(Pq,d0).rav,E.summary(Tr,d0).rav);
  /* payé avant la dernière saisie, pas encore dans les soldes : compté dès le lendemain de la saisie (over), le reste à vivre ne bouge pas */
  const Pn=E.copy(Tr);Pn.extras.push({id:'xn',i:Pn.anchor-5,amount:-20000,label:'Billets',trip:'v1',dest:'',pre:1});Pn.over.xn={i:Pn.anchor+1,late:Pn.anchor-5};
  eq('payé avant, pas encore dans les soldes : opération prévue',E.ops(Pn,Pn.anchor,d0).find(o=>o.id==='xn').i,Pn.anchor+1);
  eq('payé avant, pas encore dans les soldes : reste à vivre inchangé',E.summary(Pn,d0).rav,E.summary(Tr,d0).rav);
  const Pr=E.copy(Tr);Pr.extras.push({id:'xr',i:Pr.anchor-5,amount:-20000,label:'Billets',trip:'v2',dest:'',pre:1});Pr.over.xr={i:Pr.anchor+1,late:Pr.anchor-5};
  eq('payé avant un voyage du cycle suivant : sort de ce cycle',E.summary(Pr,d0).rav,E.summary(Tr,d0).rav-20000);
  const Pu=E.update(Pq,d0,{},[],[],null).log.slice(-1)[0].pass;eq('payé en avance : opération ordinaire à la saisie',JSON.stringify(Pu.find(o=>o.l==='Hôtel')),JSON.stringify({l:'Hôtel',a:-15000,k:'exceptionnel',o:'xq',p:Pq.extras.find(e=>e.id==='xq').i,x:'xq'})); }
// nouvelle version : proposée une fois, puis une seconde 3 jours plus tard au plus tôt, puis plus ; une version plus récente repart de zéro
{ const h=36e5,a=E.updDue(null,'4.2.32',1000);eq('maj : première fois',JSON.stringify(a),JSON.stringify({v:'4.2.32',n:1,at:1000}));
  eq('maj : pas avant 3 jours',E.updDue(a,'4.2.32',1000+71*h),null);const b=E.updDue(a,'4.2.32',1000+72*h);eq('maj : seconde fois',b&&b.n,2);
  eq('maj : plus jamais',E.updDue(b,'4.2.32',1000+900*h),null);eq('maj : version suivante',E.updDue(b,'4.2.33',2000).n,1);
  eq('maj : comparaison',[E.verNewer('4.2.32','4.2.31'),E.verNewer('4.2.31','4.2.31'),E.verNewer('4.2.9','4.2.31'),E.verNewer('4.3','4.2.31'),E.verNewer('3.20.1P','3.20.1')].join(),'true,false,false,true,false'); }
// composer le reste à vivre : chaque part est calculée, le chiffre = base − parts actives, au centime
{ const C=E.copy(S),d0=E.toDay('2026-11-30');C.daily.on=true;C.daily.amount=1800;C.pend=[{id:'p1',name:'Carte',a:4200,i:d0-2,done:null},{id:'p2',name:'Chèque',a:900,i:d0-9,done:{i:d0-1}}];
  const s=E.summary(C,d0),off=E.ravMix(C,s,{mat:10000});
  eq('composer : rien par défaut',[off.v,off.any,off.perDay].join(),[s.rav,false,s.perDay].join());
  let q=0;for(let i=d0;i<s.pay.i;i++)q+=E.dailyOf(C,i);
  eq('composer : quotidien = jours comptés jusqu\'à la veille de la paie',off.parts.q.a,q);
  eq('composer : quotidien = solde estimé la veille de paie (même projection)',s.raw-s.eve.v,q);
  eq('composer : à débiter, sans les débitées',[off.parts.pd.a,off.parts.pd.n].join(),'4200,1');
  C.settings.mix={q:true,pd:true,mat:true};const all=E.ravMix(C,s,{mat:10000});
  eq('composer : tout compté',all.v,s.rav-q-4200-10000);
  eq('composer : par jour sur les jours comptés',all.perDay,Math.round(all.v/(s.days-s.tripD)));
  const wk=E.ravMix(C,s,{mat:0,wk:{P:2600,F:14400,n:8}});
  eq('composer : semaine de l\'interface (budget disponible + jours suivants)',[wk.parts.q.a,wk.parts.q.wk,wk.v].join(),[17000,2600,s.rav-17000-4200].join());
  eq('composer : budget dépassé, la semaine ne compte plus',E.ravMix(C,s,{wk:{P:-900,F:14400,n:8}}).parts.q.a,14400);
  eq('composer : matelas inconnu, part coupée',E.ravMix(C,s,{}).parts.mat.on,false);
  const Tr=E.copy(C);Tr.trips=[{id:'v1',name:'Lisbonne',start:d0+3,end:d0+5,budget:60000}];const st=E.summary(Tr,d0);
  eq('composer : un jour de voyage ne prend pas de quotidien',E.ravMix(Tr,st,{}).parts.q.a,q-3*1800);
  Tr.daily.on=false;eq('composer : quotidien non estimé, rien à retirer',E.ravMix(Tr,E.summary(Tr,d0),{}).parts.q.on,false); }
// montants datés d'une échéance régulière : un loyer qui change ne réécrit pas les mois passés
{ const M=E.copy(S),r=M.monthly[0],old=r.amount,d=x=>E.toDay(x),at=(st,i0)=>E.ops(st,i0-1,i0+3).find(o=>o.rule===r.id&&o.nominal===i0);
  r.on=true;r.every=1;r.from=0;r.day=5;const nov=d('2026-11-05'),jan=d('2027-01-05'),dec=d('2026-12-05');
  E.amtSet(r,jan,old-3000);
  eq('montant daté : mois passé inchangé',at(M,nov).amount,old); eq('montant daté : avant le changement',at(M,dec).amount,old); eq('montant daté : à partir du changement',at(M,jan).amount,old-3000);
  eq('montant daté : montant de référence = le dernier',r.amount,old-3000);
  E.amtSet(r,dec,old-1000);eq('montant daté : un changement plus tôt remplace le suivant',[at(M,dec).amount,at(M,jan).amount,r.amts.length].join(),[old-1000,old-1000,2].join());
  E.amtSet(r,dec,old);eq('montant daté : retour au même montant fusionné',r.amts.length,1);
  const R2={id:'q',day:5,amount:-2000,change:{from:-1500,i:dec}};eq('montant daté : ancien r.change relu',[E.amtAt(R2,nov),E.amtAt(R2,dec)].join(),'-1500,-2000');
  E.amtSet(R2,jan,-2500);eq('montant daté : r.change repris dans le journal',[E.amtAt(R2,nov),E.amtAt(R2,dec),E.amtAt(R2,jan),R2.change===undefined].join(),'-1500,-2000,-2500,true'); }
// périodes d'une échéance régulière : arrêter, reprendre, changer de jour ne réécrivent jamais le passé
{ const d=x=>E.toDay(x),P=E.copy(S);P.settings.workdays=false;P.monthly=[{id:'ep',day:10,amount:-5000,label:'Épargne LEP',on:true,from:d('2026-01-01'),dest:'l1'}];
  P.savings=[{id:'l1',type:'lep',name:'LEP',ops:[]}];
  const occ=(st,a,b)=>E.ops(st,d(a)-1,d(b),true).filter(o=>o.rule==='ep').map(o=>E.iso(o.nominal)),lep=st=>E.savingOps(st,st.savings[0],d('2026-12-31')).reduce((t,o)=>t+o.amount,0);
  const before=lep(P);eq('périodes : versements de 2026',before,12*5000);
  E.ruleStop(P.monthly[0],d('2026-10-10'));
  eq('arrêt : échéances d\'avant gardées',occ(P,'2026-09-01','2026-12-31').join(),'2026-09-10,2026-10-10');eq('arrêt : épargne versée gardée',lep(P),10*5000);eq('arrêt : plus active',[P.monthly[0].on,E.ruleActive(P.monthly[0])].join(),'false,false');
  E.ruleResume(P.monthly[0],d('2027-01-10'));eq('reprise : le trou reste vide',occ(P,'2026-09-01','2027-02-28').join(),'2026-09-10,2026-10-10,2027-01-10,2027-02-10');
  E.ruleShape(P.monthly[0],d('2027-03-25'),{day:25,every:1,mk:0});eq('nouveau jour : avant au 10, après au 25',occ(P,'2027-02-01','2027-04-30').join(),'2027-02-10,2027-03-25,2027-04-25');
  const Q=E.copy(P);Q.monthly=[{id:'ep',day:10,amount:-5000,label:'Épargne LEP',on:true,from:d('2026-01-01'),dest:'l1'}];E.ruleShape(Q.monthly[0],d('2027-02-25'),{day:25,every:1,mk:0});eq('nouveau jour : jamais deux échéances le même mois',occ(Q,'2027-01-01','2027-03-31').join(),'2027-01-10,2027-02-25,2027-03-25');
  /* une fin prévue : comptée jusque-là, et tout se règle encore avant elle */
  {const R=()=>({id:'ep',day:5,amount:-28900,label:'Voiture',on:true,from:d('2026-01-01')}),W=r=>Object.assign(E.copy(P),{monthly:[r],extras:[],over:{}}),r=E.ruleEnd(R(),d('2027-04-05')),V=d('2026-12-08');
    eq('fin prévue : comptée jusque-là, puis plus rien',occ(W(r),'2027-01-01','2027-08-31').join(),'2027-01-05,2027-02-05,2027-03-05,2027-04-05');eq('fin prévue : en cours jusqu\'à la veille',[E.ruleActive(r),E.ruleLive(r,V),E.ruleLive(r,d('2027-04-04')),E.ruleLive(r,d('2027-04-05'))].join(),'false,true,true,false');
    eq('fin prévue : un nouveau jour la garde',occ(W(E.ruleShape(E.copy(r),d('2027-02-02'),{day:2,every:1,mk:0})),'2027-01-01','2027-08-31').join(),'2027-01-05,2027-02-02,2027-03-02,2027-04-02');eq('fin prévue : arrêtée plus tôt',occ(W(E.ruleStop(E.copy(r),d('2027-02-05'))),'2027-01-01','2027-08-31').join(),'2027-01-05,2027-02-05');
    eq('fin prévue : retirée, elle court à nouveau',(q=>[q.on,occ(W(q),'2027-04-01','2027-06-30').length].join())(E.ruleEnd(E.copy(r),null)),'true,3');eq('fin prévue : déjà arrêtée, un arrêt plus tard ne la rallume pas',occ(W(E.ruleStop(E.ruleStop(R(),d('2027-01-05')),d('2027-06-05'))),'2027-01-01','2027-08-31').join(),'2027-01-05');
    eq('fin prévue : une fin d\'avant son début ne change rien',E.ruleEnd({id:'w',day:5,amount:-100,on:true,from:d('2027-01-01')},d('2026-05-05')).per,undefined);}
  eq('arrêt avant le début de la période : période retirée',E.ruleStop({id:'z',day:5,amount:-100,per:[{from:0,to:d('2026-05-05'),day:5},{from:d('2027-01-05'),to:null,day:5}]},d('2026-12-31')).per.length,1);
  eq('règle coupée d\'avant : jamais comptée',E.segs({id:'o',day:5,amount:-100,on:false}).length,0);
  eq('échéances à venir d\'une forme',E.shapeNext({day:15,every:3,mk:E.mkey(d('2026-12-15'))},d('2026-12-10'),2).map(E.iso).join(),'2026-12-15,2027-03-15'); }
// analyse des abonnements : coût sur 12 mois, rentrées, année, cycle, et sans eux (reste à vivre recalculé)
{ const d=x=>E.toDay(x),A=E.copy(S),t=d('2026-12-10');A.settings.workdays=false;A.anchor=t-1;A.log=[{i:d('2024-01-02'),after:1}];A.pay={day:27,salary:200000,list:[],status:''};
  A.monthly=[{id:'sp',day:16,amount:-1099,label:'Spotify',on:true,from:d('2024-03-01')},{id:'lo',day:5,amount:-60000,label:'Loyer',on:true,from:d('2026-01-01')},
    {id:'as',day:15,amount:-9000,label:'Assurance',on:true,every:3,mk:E.mkey(d('2026-12-15')),from:0},{id:'ep',day:10,amount:-5000,label:'Épargne',on:true,dest:'l1',from:0},
    {id:'ca',day:5,amount:23500,label:'CAF',on:true,from:0},{id:'ol',day:3,amount:-2000,label:'Ancien',on:false}];
  E.amtSet(A.monthly[0],d('2025-06-16'),-1199);
  eq('abonnements : loyer et assurance écartés d\'office',E.aboList(A,t).map(a=>a.id).join(),'sp');eq('abonnements : écartés, du plus cher au moins cher',E.aboOut(A,t).map(a=>a.id).join(),'lo,as');
  const G=(label,amount,every)=>E.aboGuess({label,amount,every});
  eq('abonnement deviné',[G('Spotify',-1099),G('Box internet',-3999),G('Salle de sport',-3500),G('Loyer',-60000),G('Électricité',-6000),G('Mutuelle Alan',-1484),G('Assurance auto',-5391),G('Crédit voiture',-9000),G('Netflix annuel',-11990,12),G('Cours de piano',-12000)].join(),'true,true,true,false,false,false,false,false,true,false');
  A.monthly[1].abo=true;A.monthly[2].abo=true;
  const L=E.aboList(A,t),g=id=>L.find(a=>a.id===id);
  eq('abonnements : choisis d\'un toucher, hors épargne, rentrées et coupées',L.map(a=>a.id).join(),'lo,as,sp');
  const A2=E.copy(A);A2.monthly[0].abo=false;eq('abonnements : écarté d\'un toucher',E.aboList(A2,t).map(a=>a.id).join(),'lo,as');
  eq('abonnements : un an de loyer',g('lo').year,12*60000); eq('abonnements : trimestriel, 4 fois par an',g('as').year,4*9000);
  eq('abonnements : payé depuis le début, au prix de chaque mois',g('sp').paid,15*1099+(g('sp').n-15)*1199); eq('abonnements : depuis la première échéance',E.iso(g('sp').since),'2024-03-16');
  eq('abonnements : prochaine échéance',E.iso(g('sp').next.i),'2026-12-16');
  const inc=E.aboIncome(A,t);eq('abonnements : rentrées de l\'année (12 paies + 12 CAF)',inc,12*200000+12*23500);
  const Y=E.aboYear(L,inc,[]),tot=L.reduce((v,a)=>v+a.year,0);eq('année : jour libre = part des rentrées × 365',Y.free.toFixed(6),(tot/inc*365).toFixed(6));
  const Y2=E.aboYear(L,inc,['sp']);eq('année : jours rendus sans Spotify',(Y.free-Y2.free).toFixed(6),Y2.gained.toFixed(6));eq('année : sans rentrées, rien',E.aboYear(L,0,[]),null);
  const C=E.aboCycle(A,t,L);eq('cycle : du 27 nov. à la veille du 27 déc.',[E.iso(C.from),C.len].join(),'2026-11-27,30');eq('cycle : loyer au 8e jour',C.items.find(o=>o.id==='lo').off,8);
  const W=E.aboWithout(A,t,['sp'],L);eq('sans Spotify : un an',W.year,12*1199);eq('sans Spotify : reste à vivre de ce cycle',W.rav,1199);
  const W2=E.aboWithout(A,t,['lo'],L);eq('sans loyer : rien sur ce cycle (déjà passé le 5)',W2.rav,0);eq('sans : l\'état n\'est pas modifié',E.ruleActive(A.monthly[0]),true);
  eq('intérêts d\'un an de versements',E.aboInterest(12000,3),195);
  A.log=[{i:d('2026-06-20'),after:1}];eq('abonnements : le passé commence à la première saisie',E.iso(E.aboList(A,t).find(a=>a.id==='sp').since),'2026-07-16'); }
// l'argent qui dort : quinzaines (cohérentes avec interest), montant à réveiller, matelas, dépense par mois, argent réveillé
{ const q=x=>E.iso(E.qStart(E.toDay(x)));
  eq('quinzaine : versé le 1er, dès le 16',q('2026-12-01'),'2026-12-16'); eq('quinzaine : versé le 15, dès le 16',q('2026-12-15'),'2026-12-16');
  eq('quinzaine : versé le 16, dès le 1er',q('2026-12-16'),'2027-01-01'); eq('quinzaine : versé le 31 décembre',q('2026-12-31'),'2027-01-01');
  eq('retrait : le 16 ne coûte rien',E.iso(E.qOut(E.toDay('2026-12-16'))),'2026-12-16'); eq('retrait : le 10, mieux vaut le 16',E.iso(E.qOut(E.toDay('2026-12-10'))),'2026-12-16');
  const acc=d=>({type:'livretA',start:{i:E.toDay('2026-01-01'),v:0},ops:[{i:E.toDay(d),amount:100000}]}),it=d=>E.interest(acc(d),2026,E.toDay('2026-12-31')).total;
  eq('intérêts : versé le 15 plutôt que le 16, une quinzaine de plus',it('2026-12-15')-it('2026-12-16'),Math.round(100000*E.rateAt(acc('2026-12-15'),E.toDay('2026-12-16'))/100/24));
  eq('réveil : plancher moins matelas, arrondi',E.wakeAmount(64000,90000,25000,null),35000);
  eq('réveil : le point bas prévu l\'emporte s\'il est plus bas',E.wakeAmount(64000,42000,25000,null),15000);
  eq('réveil : rien sous 100 €',E.wakeAmount(34000,90000,25000,null),0);
  eq('réveil : pas plus que la place du livret',E.wakeAmount(200000,200000,25000,12345),10000);
  eq('réveil : livret sans plafond',E.wakeAmount(200000,200000,25000,Infinity),175000);
  eq('matelas : arrondi, 100 € au moins',[E.matelas(23000),E.matelas(4000),E.matelas(0)].join(),'25000,10000,10000');
  const W={moves:[{wake:true,amount:35000,i:E.toDay('2026-01-10'),wr:2.4},{wake:true,amount:10000,i:E.toDay('2026-12-20'),wr:2.4,prog:true},{amount:9999,i:E.toDay('2026-02-01')}]};
  const g=E.wakeGain(W,E.toDay('2026-07-16'));eq('réveillé',g.n+' '+g.amount+' '+E.iso(g.since),'1 35000 2026-01-10');
  eq('réveillé : intérêts depuis le 16 janvier',g.gain,Math.round(35000*0.024*(E.toDay('2026-07-16')-E.toDay('2026-01-16'))/365));
  const M=E.copy(S),dd=x=>E.toDay(x);M.moves=[];M.pay={day:27,salary:150000,list:[{i:dd('2026-09-27'),amount:150000},{i:dd('2026-10-27'),amount:150000},{i:dd('2026-11-27'),amount:150000}]};
  M.log=[{i:dd('2026-09-26'),after:20000},{i:dd('2026-10-05'),after:120000},{i:dd('2026-10-26'),after:30000},{i:dd('2026-11-05'),after:90000},{i:dd('2026-11-26'),after:25000}];M.anchor=dd('2026-11-26');
  eq('dépense par mois : paie moins gardé, sur 2 cycles',E.monthlySpend(M,dd('2026-12-05')),147500);
  M.log=M.log.slice(2);eq('dépense par mois : un seul cycle, rien',E.monthlySpend(M,dd('2026-12-05')),null); }
// saisie depuis la notification : regroupement à 15 min près, dernière valeur gagnante, mêmes choix par défaut que la feuille
{ const t0=Date.UTC(2026,11,8,20,0),M=60e3,day=t=>E.toDay(new Date(t).toISOString().slice(0,10));
  const G=E.replyGroups([{id:'b2',a:31240,t:t0+5*M},{id:'b1',a:1,t:t0},{id:'b1',a:124318,t:t0+2*M},{id:'b1',a:99,t:t0+30*M}],day);
  eq('notif : deux saisies',G.length,2);eq('notif : groupe',JSON.stringify(G[0]),JSON.stringify({i:d,at:t0+5*M,bal:{b1:124318,b2:31240}}));
  const R=E.fromReply(S,G[0]),late=E.due(S,d).filter(e=>e.i===d).map(e=>e.id),pay=E.due(S,d).find(e=>e.i<d&&e.kind==='paie'),nx=pay?E.paydays(S,d+70).find(p=>p.i>d):null;
  eq('notif : comme la feuille',JSON.stringify(R),JSON.stringify(E.update(S,d,{b1:124318,b2:31240},late,[],nx?{i:nx.i,amount:nx.amount}:null,t0+5*M)));
  eq('notif : heure gardée',R.log[R.log.length-1].at,t0+5*M);
  eq('notif : plus ancienne que la dernière saisie',E.fromReply(R,{i:d,at:t0,bal:{b1:5}}),null);
  eq('notif : compte inconnu',E.fromReply(S,{i:d,at:t0,bal:{zz:5}}),null); }
require('./history.js')(E, eq);
require('./previsionnel.js')(eq);
require('./flux.js')(E, eq);
require('./budget.js')(E, eq, require('../src/calc/history.js'));
require('./carte.js')(E, eq); require('./recherche.js')(E, eq); require('./calcul.js')(E, eq); require('./echeance.js')(E, eq); require('./bonne-heure.js')(E, eq); require('./dates-marquantes.js')(E, eq);
require('./programme.js')(E, eq); require('./export.js')(E, eq); require('./passees.js')(E, eq); require('./reel.js')(E, eq);
require('./voyages.js')(E, eq);
require('./recap-projet.js')(E, eq);
require('./notification.js')(E, eq);
require('./gif.js')(require('../src/calc/gif.js'), eq);
require('./sur-mesure.js')(E, eq);
require('./selon-le-jour.js')(E, eq);
require('./etaler.js')(E, eq); require('./regles-semaine.js')(E, eq);
require('./ordre.js')(E, eq);
require('./cible.js')(E, eq);
require('./ligne.js')(E, eq);
require('./biens.js')(E, eq); require('./locations.js')(E, eq); require('./voiture.js')(E, eq);
require('./situation.js')(E, eq);
require('./poches.js')(E, eq);
require('./synchro.js')(E, eq);
require('./bourse-semaine.js')(E, eq);
require('./mosaique.js')(E, eq);
require('./annee.js')(E, eq);
require('./annee-vie.js')(E, eq);
require('./age.js')(E, eq);
require('./xray.js')(E, eq);
require('./reprise.js')(E, eq);
require('./demo.js')(E, eq);
require('./aside.js')(E, eq);
require('./interets.js')(E, eq);
require('./dividendes.js')(E, eq);
require('./fiscal.js')(E, eq);
require('./rapport.js')(E, eq);
require('./chute.js')(E, eq);
require('./invariants.js')(E, eq);
// avancée du cycle de paie (accueil « chiffre vivant » et widgets)
{ const Sp=E.copy(S);Sp.pay.list=[{i:E.toDay('2026-11-26'),amount:152000},{i:E.toDay('2026-12-22'),amount:152000}];
  eq('cycle : depuis la dernière paie',E.cycleProg(Sp,E.toDay('2026-12-09')).toFixed(4),(13/26).toFixed(4));
  eq('cycle : jour de paie = 0',E.cycleProg(Sp,E.toDay('2026-11-26')),0);
  const S0=E.copy(S);S0.pay.list=[{i:E.toDay('2026-12-22'),amount:1}];S0.anchor=E.toDay('2026-12-01');
  eq('cycle : sans paie passée, mois de 30,4 j',E.cycleProg(S0,E.toDay('2026-12-07')).toFixed(4),(1-15/30.4).toFixed(4)); }
// rendement interne (XIRR)
eq('xirr : 10 % sur un an',E.xirr([{t:0,v:-1000},{t:365,v:1100}]).toFixed(4),'0.1000');
eq('xirr : sans versement',E.xirr([{t:0,v:1000},{t:365,v:1100}]),null);
eq('xirr : un seul flux',E.xirr([{t:0,v:-1000}]),null);
// maximum de la semaine : le par jour sans le montant fixé de cette semaine (il ne pèse que sur les jours écoulés depuis la saisie)
{ const t2=E.toDay('2026-11-29'),m=E.weekMon(t2),Sw=E.copy(S);Sw.weekDly={[m]:{m:'perso',a:5000}};
  eq('semaine : maximum sans le montant fixé',E.weekMax(Sw,t2,m),E.summary(S,t2).perDay);
  eq('semaine : le montant fixé pèse sinon',E.summary(Sw,t2).perDay<E.summary(S,t2).perDay,true);
  eq('semaine : sans montant fixé, le par jour',E.weekMax(S,t2,m),E.summary(S,t2).perDay); }
// cours Yahoo : la veille (règle partagée avec WidgetKit.quote)
{ const d=20795,ch=(ts,cl,m)=>({chart:{result:[{meta:Object.assign({regularMarketPrice:cl[cl.length-1],regularMarketTime:d*86400+57600,gmtoffset:3600,currency:'EUR',longName:'T'},m),timestamp:ts.map(x=>x*86400+57600),indicators:{quote:[{close:cl}]}}]}});
  const j1={chart:{result:[{meta:{previousClose:100,regularMarketPrice:101}}]}};
  eq('veille : clôture précédente de Yahoo',JSON.stringify([E.yahooQuote(ch([d-1,d],[99,98]),j1,'X').price,E.yahooQuote(ch([d-1,d],[99,98]),j1,'X').prev]),'[101,100]');
  eq('veille : séance sans clôture sautée',E.yahooQuote(ch([d-3,d-2,d-1,d],[90,91,null,93]),null,'X').prev,91);
  eq('veille : point du jour doublé',E.yahooQuote(ch([d-2,d-1,d,d],[90,91,92,93]),null,'X').prev,91);
  let er='';try{E.yahooQuote({chart:{result:null}},null,'X');}catch(e){er=e.message;}eq('cours : symbole inconnu',er,'symbole inconnu'); }
// écart relatif (courbes en % : historique contre l'attendu, Bourse contre le versé)
eq('rel : écart de −20 € sur 1 000 € attendus',E.relPct(98000,100000).toFixed(4),'-2.0000');
eq('rel : même écart après une paie de 1 500 €, plus petit en %',Math.abs(E.relPct(248000,250000))<Math.abs(E.relPct(98000,100000)),true);
eq('rel : sans écart',E.relPct(98000,98000),0);
eq('rel : référence négative, signe de l\'écart gardé',E.relPct(-12000,-10000)<0,true);
eq('rel : référence nulle',E.relPct(500,0),0);
eq('rel : plus-value de 10 % sur le versé',E.relPct(1100,1000),10);
// carte prépayée : dans le budget, ou hors budget (simple rappel)
{ const Sw=E.copy(S);Sw.banks.push({id:'w',name:'Agape',balance:3000,kind:'wallet'});
  eq('carte dans le budget : comptée',E.total(Sw),E.total(S)+3000);eq('carte : reste à vivre',E.summary(Sw,T).rav,E.summary(S,T).rav+3000);
  Sw.banks[Sw.banks.length-1].out=true;
  eq('carte hors budget : pas dans le total',E.total(Sw),E.total(S));eq('carte hors budget : reste à vivre inchangé',E.summary(Sw,T).rav,E.summary(S,T).rav);
  const U=E.update(Sw,T+1,{b1:150000,w:1200},[],[],null,1);
  eq('carte hors budget : son solde suivi',U.banks.find(b=>b.id==='w').balance,1200);
  eq('carte hors budget : absente de la saisie',U.log[U.log.length-1].banks.some(b=>b.name==='Agape'),false);
  eq('carte hors budget : total de la saisie sans elle',U.log[U.log.length-1].after,E.total(U));
  eq('une banque ordinaire est toujours comptée',E.counted({kind:'',out:true}),true); }
/* Nouveautés après une mise à jour */
/* 4.4.X.Y : une fonctionnalité (X), ses correctifs et petites évolutions (Y) */
[['4.4.1','4.3.57',true],['4.3.57','4.4.1',false],['4.4.1.1','4.4.1',true],['4.4.1','4.4.1.1',false],['4.4.1.10','4.4.1.9',true],['4.4.2','4.4.1.12',true],['4.4.10','4.4.9.3',true],['4.4.1.1','4.4.1.1',false]].forEach(([a,b,r])=>eq('version '+a+(r?' après ':' pas après ')+b,E.verNewer(a,b),r));
{ const L=['4.4.2','4.4.1.2','4.4.1.1','4.4.1','4.3.57.1','4.3.57','4.3','4.2.9.1','3.36.1','3.36','3.8.2','3.0','2.4'].map(v=>[v,'x',['a']]), G=E.logTree(L);
  eq('journal : rangé par x.x, correctifs sous leur version',JSON.stringify(G.map(([g,M])=>[g,M.map(m=>[m.v,m.e?1:0,m.sub.map(e=>e[0])])])),'[["4.4",[["4.4.2",1,[]],["4.4.1",1,["4.4.1.2","4.4.1.1"]]]],["4.3",[["4.3.57",1,["4.3.57.1"]],["4.3",1,[]]]],["4.2",[["4.2.9",0,["4.2.9.1"]]]],["3",[["3.36",1,["3.36.1"]],["3.8",0,["3.8.2"]],["3.0",1,[]]]],["2",[["2.4",1,[]]]]]');
  eq('journal : aucune version perdue',G.reduce((t,[,M])=>t+M.reduce((u,m)=>u+(m.e?1:0)+m.sub.length,0),0),L.length); }
eq('nouveautés : les correctifs d\'une version suivent ses fonctions',JSON.stringify(E.newsSince([['4.4.1.1','x',['Correctif : deux.']],['4.4.1','y',['Budget : un.']],['4.3.57','z',['Bourse : zéro.']]],'4.3.57')),'[["Budget",["Un."]],["Correctifs",["Deux."]]]');
{ const L=[['4.4.1','x',['Envies : un.','Correctif : deux.','◇ Cartes : trois.','Sans domaine.']],['4.4.0','y',['Envies : quatre.']],['4.3.9','z',['Bourse : cinq.']]];
  eq('nouveautés : par domaine, dans l\'ordre d\'arrivée, correctifs à la fin',JSON.stringify(E.newsSince(L,'4.3.9')),'[["Envies",["Quatre.","Un."]],["",["Sans domaine."]],["Correctifs",["Deux."]]]');
  eq('nouveautés : collections seulement si activées',[E.newsSince(L,'4.4.0',true),E.newsSince(L,'4.4.0')].map(G=>G.some(g=>g[0]==='Cartes')).join(),'true,false');
  eq('nouveautés : rien pour la version déjà vue ou plus récente',E.newsSince(L,'4.4.1').length+E.newsSince(L,'9').length,0); }
/* Une sauvegarde venue d'ailleurs : rien n'y change si elle est normale ; trafiquée, ses identifiants et leurs références restent égaux, sans < ni " */
{ const J=JSON.stringify,vrais=[JSON.parse(require('fs').readFileSync(__dirname+'/golden/etat.json','utf8')),E.demo(E.toDay('2026-12-08')),require('./annee-etat.js')(E,E.toDay('2026-12-08'))];
  eq('sauvegarde : normale, elle ressort identique',vrais.map(s=>J(E.safeIn(s))===J(s)).join(),'true,true,true');
  const P='"><img src=x onerror="x">',X=E.safeIn({app:'solde',banks:[{id:'b1'+P,name:'Banque "A" <1>'}],trips:[{id:'t'+P,name:'L\'été'}],extras:[{id:3,trip:'t'+P,label:'a < b',i:P}],over:{['m1'+P+'@24323']:{i:1}},moves:[{from:'cc:b1'+P,lab:'"x"'}],log:[{done:['a < b'],late:['a < b 480.00']}],k:null,n:[1,P]});
  eq('sauvegarde : identifiant et références, toujours égaux',[X.extras[0].trip===X.trips[0].id,X.moves[0].from==='cc:'+X.banks[0].id,Object.keys(X.over)[0].startsWith('m1')].join(),'true,true,true');
  eq('sauvegarde : plus de quoi écrire dans une page, hors des textes libres',/[<"]/.test([X.trips[0].id,X.banks[0].id,X.extras[0].i,X.moves[0].from,X.n[1],Object.keys(X.over)[0]].join('')),false);
  eq('sauvegarde : les textes libres gardent tout',[X.banks[0].name,X.trips[0].name,X.extras[0].label,X.moves[0].lab,X.log[0].done[0]===X.extras[0].label,X.log[0].late[0],X.extras[0].id,X.k].join('|'),'Banque "A" <1>|L\'été|a < b|"x"|true|a < b 480.00|3|'); }
/* L'historique est gardé dix ans ; au-delà de 5 000 lignes les vieux jours sont condensés ; un envoi du PC, coupé, n'efface rien */
{ const t=E.toDay('2026-12-08'),mk=(i,h,x)=>Object.assign({i,at:i*864e5+h*36e5,after:1000,banks:[{name:'A',before:1000,after:1000}],pass:[],done:[],late:[],early:[]},x||{});
  const jours=(a,n,par)=>{const L=[];for(let d=t-a;d<=t;d+=n)for(let k=0;k<(par||1);k++)L.push(mk(d,8+4*k));return L;};
  const dix=E.keepLog(jours(12*365,1),t);
  eq('dix ans : une mise à jour par jour, les dix dernières années restent',[dix.length,dix[0].i>=t-3660,dix[0].i<=t-3652,dix[dix.length-1].i===t].join(),'3661,true,true,true');
  eq('dix ans : peu de saisies, tout reste, même plus ancien',E.keepLog(jours(20*365,30),t).length,jours(20*365,30).length);
  eq('dix ans : une horloge loin dans l\'avenir n\'efface pas tout',E.keepLog(jours(3000,1),t+20000).length,2000);
  const gros=E.keepLog(jours(8*365,1,2),t),parJour=a=>new Set(a.map(l=>l.i)).size;
  eq('dix ans : au-delà de 5 000, les vieux jours tiennent en une ligne, les deux dernières années en détail',[jours(8*365,1,2).length>5000,gros.length<=5000,parJour(gros),gros.filter(l=>l.i>=t-730).length,gros.filter(l=>l.i<t-730).length===parJour(gros.filter(l=>l.i<t-730))+1].join(),'true,true,'+(8*365+1)+',1462,true');
  const a=mk(100,8,{banks:[{name:'A',before:500,after:400},{name:'B',before:70,after:70,same:1}],after:470,est:480,adj:-5,done:['Loyer'],pass:[{l:'Loyer',a:-50,k:''}],exc:30,note:'un'}),
    b=mk(100,18,{banks:[{name:'A',before:400,after:400,same:1},{name:'B',before:70,after:60}],after:460,est:465,late:['x 1.00'],pass:[{l:'Gaz',a:-9,k:''}],exc:20,note:'deux'});
  const [,m,...reste]=E.squeezeLog([mk(99,9),a,b],200);
  eq('condensé : soldes d\'avant de la première, d\'après de la dernière',JSON.stringify(m.banks),'[{"name":"A","before":500,"after":400},{"name":"B","before":70,"after":60}]');
  eq('condensé : une seule ligne, tout est gardé',[reste.length,m.at===b.at,m.after,m.adj,m.exc,m.note,m.done.join('|'),m.late.join('|'),m.pass.map(p=>p.l).join('|'),m.after-m.est].join(),'0,true,460,-5,50,un · deux,Loyer,x 1.00,Loyer|Gaz,'+((a.after-a.est)+(b.after-b.est)));
  eq('condensé : erreur, reconstitution, coupure, tout exceptionnel restent à part',['err','rec','cut','ex'].map(f=>E.squeezeLog([mk(99,9),mk(100,8),mk(100,18,{[f]:true})],200).length).join()+','+E.squeezeLog([mk(99,9),mk(100,8),mk(100,18)],100).length,'3,3,3,3,3');
  eq('condensé : la première saisie et les jours d\'un projet restent à part',E.squeezeLog([mk(100,8),mk(100,18)],200).length+','+E.squeezeLog([mk(98,9),mk(100,8),mk(100,18)],200,{trips:[{start:99,end:101}]}).length,'2,3');
  const tel={log:jours(900,1),history:jours(900,1).map(l=>({i:l.i,v:1}))},pc={log:tel.log.slice(-200),history:tel.history.slice(-120)};
  const r=E.keepOlder(tel,JSON.parse(JSON.stringify(pc)));
  eq('envoi du PC : ses 200 mises à jour et 120 soldes, les plus anciens du téléphone restent',[r.log.length,r.history.length,r.log[0].i===tel.log[0].i].join(),tel.log.length+','+tel.history.length+',true');
  const autre=E.keepOlder(tel,{log:[mk(t+1,9)],history:[]});
  eq('envoi : d\'autres données (rien en commun) ne reçoivent rien de l\'ancien',autre.log.length+','+autre.history.length,'1,0');
  eq('envoi : rien sur ce téléphone, rien ne change',E.keepOlder(null,{log:pc.log}).log.length,200);
  const S=E.blank(t-1);S.banks=[{id:'a',name:'A',balance:1000}];S.history=[{i:t-4000,v:1},{i:t-3000,v:2}];S.log=jours(3900,1).filter(l=>l.i<t);
  const n=E.update(S,t,{a:900},[],[],null,t*864e5);
  eq('mise à jour : dix ans gardés, et le solde de chaque jour',[n.log.length,n.log[0].i>=t-3660,n.history.length].join(),'3661,true,3'); }
console.log(ok+' réussis, '+ko+' échecs');process.exit(ko?1:0);
