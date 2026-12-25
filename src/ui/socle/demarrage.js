/* Socle · démarrage : chargement de S, premier rendu, envoi à Android, sauvegarde automatique, vérifications différées.
   Toujours le dernier fragment de build.py : il utilise tout le reste. */
load(); if (S) { S.savings = (S.savings || []).map(E.migrateSaving); syncAccounts(S); try { if (wdTrack()) keep(); } catch (e) {} try { if (hourCheck()) keep(); } catch (e) {} try { replyPull(); } catch (e) {} try { soPull(); } catch (e) {} } try { mirInit(); } catch (e) {} render(); syncNotif(); syncShare(); sharePull(); autoBackup(); dvAuto(); checkUpdate(false); try { syAuto().catch(() => {}); } catch (e) {}
/* Widgets : résumé envoyé au lancement, puis à chaque sauvegarde */
setTimeout(() => { if (S && BR) loadInflation(false); try { bdRefresh(); } catch (e) {} try { checkCaps(); } catch (e) {} try { checkProjects(); } catch (e) {} try { dailyAfterUpdate(); } catch (e) {} syncWidgets(); try { newsCheck(); } catch (e) {} try { yrCheck(); } catch (e) {} try { wrapCheck(); } catch (e) {} try { if (S && ordToday().length) refresh(false); else if (qtOld()) refresh(false, false, true); } catch (e) {} }, 1500);
window.soldeSnap = () => JSON.stringify(widgetSnap());
