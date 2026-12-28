/* Réglages · données : sauvegarde automatique, export, import d'un fichier ou des données envoyées par le PC, sélecteur de fichiers Android.
   Dépend de : dvBlock, dvIs, dvRead (drive.js), BR.saveFile, E.fromLegacy, E.migrateSaving, E.normPay, E.locSafe, E.carSafe, E.safeIn, mirLost et mirClock (reglages/miroir.js). */
/* une sauvegarde lue (fichier, copie de Drive, ou envoi du PC : legacy faux) : les données prêtes, ou null si elle n'est pas reconnue. La seule porte d'entrée de données venues
   d'ailleurs : E.safeIn y retire de quoi écrire dans une page */
function impParse(o, legacy) {
  if (o && o.app === 'solde') o = E.safeIn(o);
  const n = o && o.app === 'solde' && o.v === 2 ? (o.savings = (o.savings || []).map(E.migrateSaving), E.potSafe(E.carSafe(E.locSafe(E.cardOld(E.normPay(o)))), T())) : legacy && o && o.historique_quotidien ? E.fromLegacy(o, T()) : null;
  return n && n.banks ? n : null;
}
/* feuille « Remplacer les données ? » ; envoyées par le PC (ui.impPC) : l'heure, ce que ce téléphone perdrait, Refuser */
function importSheet() {
  const n = ui.importing, pc = ui.impPC;
  const sum = `<div>Soldes au ${dm(n.anchor)} : <strong>${fmt(E.total(n))}</strong>, ${n.banks.length} banque${n.banks.length > 1 ? 's' : ''}, ${n.monthly.length} opérations mensuelles.</div>`;
  if (!pc) return head('Remplacer les données ?') + `${sum}${S ? '<div class="mut">Les données actuelles seront remplacées.</div>' : ''}<button class="btn pri end" data-a="confirmImport">${S ? 'Remplacer' : 'Commencer'}</button>`;
  const L = pc.lost, nl = L.log.length, nm = L.mv.length;
  const what = [nl ? `${nl} saisie${nl > 1 ? 's' : ''} (${nl > 1 ? 'dernière ' : ''}le ${dm(L.log[nl - 1].i)})` : '', nm ? `${nm} virement${nm > 1 ? 's' : ''}` : ''].filter(Boolean).join(' et ');
  const warn = !S ? '' : what ? `<div class="neg">Pas dans l'envoi : ${what} de ce téléphone. Remplacer les efface.</div><div class="mut">Pour les garder : sur le PC, reprenez d'abord les données du téléphone, puis renvoyez.</div>` : '<div class="pos">Toutes les saisies de ce téléphone y sont.</div>';
  return head('Données du PC') + `<div class="mut">Envoyées par le PC à ${mirClock(pc.at)}.</div>${sum}${warn}${S ? '<div class="mut">Vos données actuelles seront remplacées ; une copie est gardée dans Téléchargements.</div>' : ''}<div style="display:flex;gap:10px;justify-content:flex-end"><button class="btn" data-a="close">Refuser</button><button class="btn pri" data-a="confirmImport">${S ? 'Remplacer' : 'Commencer'}</button></div>`;
}
function autoBackup() {
  if (!S || !BR || demo || S.settings.autoBackup === false) return;
  const last = S.settings.lastBackup || 0; if (Date.now() - last < 7 * 864e5) return;
  try { BR.saveFile('solde-sauvegarde-auto-' + E.iso(T()) + '.json', JSON.stringify(S, null, 1)); S.settings.lastBackup = Date.now(); try { keep(); } catch (e) {} } catch (e) {}
}
async function exportData() {
  const name = 'solde-sauvegarde-' + E.iso(T()) + '.json', text = JSON.stringify(S, null, 1);
  if (BR) { try { ui.flash = 'Sauvegarde dans ' + BR.saveFile(name, text); } catch (e) { ui.flash = 'Export impossible.'; } return render(); }
  const host = window.claude && typeof window.claude.use === 'function' ? await window.claude.use('downloads').catch(() => null) : null;
  if (host) { try { await host.save({ filename: name, data: text }); ui.flash = 'Sauvegarde exportée'; } catch (e) { ui.flash = e && e.code === 'declined' ? 'Export annulé' : 'Export impossible ici.'; } return render(); }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  ui.flash = 'Sauvegarde exportée'; render();
}
function readFile(file) {
  const rd = new FileReader();
  rd.onload = () => {
    if (dvIs(rd.result)) { dvRead(rd.result); return render(); }
    try {
      const n = impParse(JSON.parse(rd.result), true);
      if (!n) throw new Error();
      E.keepOlder(S, n); /* un fichier du PC, dont l'historique est coupé, n'efface pas l'ancien */
      ui.importing = n; ui.impPC = null; ui.sheet = 'import'; ui.error = '';
    } catch (e) { ui.error = 'Fichier non reconnu.'; ui.flash = S ? ui.error : ''; }
    render();
  };
  rd.readAsText(file);
}
/* Sélecteur de fichiers : au retour d'Android, l'app ne se redessine pas tant que le fichier n'est pas reçu (sinon le champ est remplacé et le fichier perdu) ; écoute posée sur le champ lui-même */
function onFilePick(ev) { const el = ev.target; el._done = true; ui.picking = 0; if (el.dataset.ch === 'file') { if (el.files[0]) readFile(el.files[0]); el.value = ''; return; } if (el.dataset.ch === 'riFile') { riFiles(el); return; } if (el.dataset.ch === 'bwFile') { bwFile(el); return; } if (el.dataset.ch === 'rbfile') rbFiles(el).catch(e => { ui.rb.loading = false; ui.rb.err = 'Lecture impossible : ' + (e && e.message || e); render(); }); }
document.addEventListener('click', ev => { const el = ev.target; if (el && el.type === 'file') { ui.picking = Date.now(); el._done = false; el.addEventListener('change', onFilePick, { once: true }); } }, true);
window.addEventListener('focus', () => { if (ui.picking) setTimeout(() => { if (ui.picking && Date.now() - ui.picking > 1500) { ui.picking = 0; } }, 3000); });
/* sous-page Réglages › Sauvegarde et export */
function pageData() {
  if (demo) return demoData();
  if (ui.ri) return riPage();
  const sw = setSw;
  return `${dvBlock()}${sw('Sauvegarde automatique chaque semaine', 'autoBackup', S.settings.autoBackup !== false, BR ? (S.settings.lastBackup ? 'Dernière le ' + new Date(S.settings.lastBackup).toLocaleDateString('fr-FR') + ', dans Téléchargements.' : 'Dans Téléchargements, à la prochaine ouverture.') : 'Dans l\'app Android.')}${dvAvail() ? '' : '<div class="mut">Tout reste sur ce téléphone. Exportez de temps en temps, par exemple vers votre drive.</div>'}<div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn pri" data-a="export">Exporter</button><label class="btn" style="display:inline-flex;align-items:center">Importer<input class="vh" type="file" accept=".json,.solde,application/json" data-ch="file"></label></div><button class="row" data-a="rpOpen" style="margin-top:6px"><span class="grow">Bilan de patrimoine<span class="sub">PDF à envoyer : livrets, Bourse, courbes et chiffres clés, à composer avant de partager.</span></span><span class="mut">›</span></button>${aiF('repr') ? `<button class="row" data-a="riOpen"><span class="grow">Reprendre le passé avec Claude<span class="sub">Anciens soldes, livrets ou ordres de Bourse, lus dans vos captures et relevés. À vos frais.</span></span><span class="mut">›</span></button>` : ''}<button class="row" data-a="exportAi"><span class="grow">Exporter pour une IA<span class="sub">Fichier Markdown (.md) : budget, épargne, lignes, cours du jour, ordres, frais. À joindre dans un chat.</span></span><span class="mut">›</span></button><button class="btn danger" data-a="reset" style="align-self:flex-start;margin-top:14px">${ui.resetArm ? 'Confirmer l\'effacement' : 'Tout effacer'}</button>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  confirmImport: () => {
    const n = tripUp(ui.importing), pc = ui.impPC; ui.importing = null; ui.impPC = null;
    /* données du PC : une copie de celles du téléphone d'abord, dans Téléchargements */
    if (pc && S && BR) try { BR.saveFile('solde-avant-pc-' + E.iso(T()) + '.json', JSON.stringify(S, null, 1)); } catch (e) {}
    if (S) commit(n, pc ? 'Données du PC en place' : 'Données importées'); else { S = n; save(); ui.sheet = null; render(); } return true;
  },
  export: () => { exportData(); return true; },
  reset: () => { if (demo) return A.demoQuit(); if (!ui.resetArm) { ui.resetArm = true; return; } try { localStorage.removeItem(KEY); localStorage.removeItem(CL_KEY()); } catch (e) {} CL = null; S = null; prev = null; ui.resetArm = false; ui.tab = 'home'; ui.ob.step = 0; syncNotifOff(); }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  autoBackup: (el, k) => { const n = E.copy(S); n.settings.autoBackup = el.checked; if (el.checked) n.settings.lastBackup = 0; prev = S; S = n; save(); autoBackup(); ui.flash = el.checked ? 'Sauvegarde automatique activée' : 'Sauvegarde automatique coupée'; return render(); }
});
