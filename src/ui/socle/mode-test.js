/* Socle · mode test : l'app sur des données fictives (E.demo, calc/demo.js), pour tout essayer sans ses vraies finances.
   Dépend de : demo, DEMO_ON, DEMO_KEY (socle/etat.js), E.demo. Ouvert depuis le premier lancement et l'Aide.
   Règle : les données fictives ont leur propre clé (DEMO_KEY) ; les vraies (KEY) ne sont jamais lues ni écrites pendant le test.
   Rien ne part vers Android ni le PC : notifications, widgets, saisie depuis la notification, sauvegardes, Miroir, verrou restent
   ceux des vraies données (gardes dans syncNotif, syncWidgets, replyPull, autoBackup, mirAvail, le verrou, Tout effacer, Sauvegarde).
   Entrer, recommencer ou quitter recharge la page : l'état repart de zéro, aucun reste de l'autre jeu de données (annuler, mémo, ui).
   Les données fictives sont gardées d'une fois sur l'autre et vont jusqu'à maintenant : à l'ouverture, ou au retour dans l'app un autre jour, les
   jours manquants y sont ajoutés sans toucher à ce qui a été essayé (E.demoTo, demoLoad dans etat.js) ; après un mois sans ouvrir le test, elles
   sont refaites. */
const demoBand = () => `<div class="demo-band" role="status"><span class="grow"><b>Mode test</b> · données fictives</span><button data-a="demoNew">Recommencer</button><button class="q" data-a="demoQuit">Quitter</button></div>`;
/* Aide : l'entrée du mode test */
const demoHelp = () => demo
  ? `<section><h2>Mode test</h2><div class="mut" style="font-size:12.5px">Vous essayez l'app sur des données fictives. Vos vraies données vous attendent, intactes.</div><button class="row" data-a="demoQuit" style="min-height:56px"><span class="grow" style="font-weight:650">Quitter le mode test<span class="sub" style="font-weight:400">Retour à vos données</span></span><span class="mut">›</span></button><button class="row" data-a="demoNew" style="min-height:56px"><span class="grow">Recommencer<span class="sub">De nouvelles données fictives, au jour d'aujourd'hui</span></span><span class="mut">›</span></button></section>`
  : `<section><h2>Mode test</h2><div class="mut" style="font-size:12.5px">Six mois de données fictives pour tout essayer : historique, cycles, voyages, épargne, Bourse. Vos données ne sont pas touchées.</div><button class="row" data-a="demoStart" style="min-height:56px"><span class="grow" style="font-weight:650">Tester avec des données fictives<span class="sub" style="font-weight:400">Un bandeau permet d'en sortir à tout moment</span></span><span class="mut">›</span></button></section>`;
/* Sauvegarde et export, pendant le test : rien à sauvegarder ni à importer */
const demoData = () => `<div class="mut">Mode test : les sauvegardes, l'import et le Miroir concernent vos vraies données. Quittez le mode test pour y accéder.</div><button class="btn pri" data-a="demoQuit" style="align-self:flex-start">Quitter le mode test</button>`;
/* l'app rouverte un autre jour, page gardée en mémoire : la suite aussi, sauf si quelque chose est en cours de saisie */
function demoTick() { if (!demo || !S || ui.sheet || ui.wiz || ui.pw || ui.av || ui.bg || ui.bw || ui.picker || ui.guide || ui.wrap) return; const n = demoNext(S); if (n !== S) { S = n; prev = null; try { keep(); } catch (e) {} } }
function demoReload() { ui.sheet = null; try { location.reload(); } catch (e) {} return true; }
Object.assign(A, {
  demoStart: () => { try { localStorage.setItem(DEMO_ON, '1'); } catch (e) { ui.flash = 'Mode test impossible sur cet appareil.'; return; } return demoReload(); },
  demoNew: () => { try { localStorage.removeItem(DEMO_KEY); localStorage.setItem(DEMO_ON, '1'); } catch (e) {} return demoReload(); },
  demoQuit: () => { try { localStorage.removeItem(DEMO_ON); } catch (e) {} return demoReload(); }
});
