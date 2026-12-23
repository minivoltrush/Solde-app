/* Patrimoine · écran du bilan PDF (ui.view = 'rapport') : pour qui, contenu, période, présentation, aperçu des pages, partage.
   Dépend de : rpOpts, rpBuild, rpLoad, rpBusy (rapport.js), refresh (cours), BR.sharePdf (MainActivity : Téléchargements puis Partager).
   Règle : l'aperçu est le document lui-même (mêmes ordres de dessin, rendus en SVG) ; ce que l'on voit est ce qui part. */
const RP_STYLE = { pres: 'Courbes, couleurs et chiffres clés, pour lire d\'un coup d\'œil.', compta: 'Un état comptable : tableaux seuls, au centime, dense et sans couleur.' };
const RP_HELP = { essentiel: 'La synthèse, les livrets et la Bourse, sans détail technique. Pour la famille.', complet: 'Tout le détail : lignes, mouvements, risque, méthode.', perso: 'Les sections de votre choix.' };
function rapportView() {
  const o = rpOpts(); rpLoad(o);
  let doc = null, err = ''; try { doc = rpDoc(o); } catch (e) { err = e.message; }
  const n = doc ? doc.pages.length : 0, busy = rpBusy(o);
  const chip = ([k, l]) => { const on = !!o.sec[k], dis = (k === 'lines' || k === 'risk') && !o.sec.inv || k === 'col' && !(colOn() && S.collect && S.collect.v) || k === 'bd' && !bdHas() || k === 'cpt' && !S.banks.length || k === 'inv' && !S.invest.holdings.length || k === 'liv' && !(S.savings || []).length;
    return dis ? '' : `<button class="rp-chip${on ? ' on' : ''}" data-a="rpSec" data-v="${k}" aria-pressed="${on}"><span aria-hidden="true">${on ? '✓' : '+'}</span>${l}</button>`; };
  return `<main class="page rp" style="gap:0">
<div style="display:flex;justify-content:space-between;align-items:center"><button class="link" data-a="rpBack">‹ ${ui.rpFrom === 'data' ? 'Réglages' : 'Patrimoine'}</button></div>
<h1 class="rp-t">Bilan de patrimoine</h1>
<p class="mut rp-lede">Un PDF à envoyer : ce que vous possédez au ${dLong(T())}.</p>
<div class="rp-prev" aria-label="Aperçu du document">${doc ? doc.pages.map((_, k) => `<div class="rp-pg" role="img" aria-label="Page ${k + 1} sur ${n}">${doc.toSVG(k)}</div>`).join('') : `<div class="warn">Aperçu impossible : ${esc(err)}</div>`}</div>
<div class="mut rp-n">${n} page${n > 1 ? 's' : ''} · A4${busy ? ' · lecture des cours…' : ' · glissez pour feuilleter'}</div>
<div class="rp-go"><button class="btn pri" data-a="rpShare"${ui.rpBusy ? ' disabled' : ''}>${ui.rpBusy ? 'Préparation…' : BR ? 'Partager le PDF' : 'Télécharger le PDF'}</button></div>
<div class="mut rp-foot">Enregistré aussi dans Téléchargements. Rien ne quitte le téléphone tant que vous ne le partagez pas.</div>
<h2 class="rp-h">Modèle</h2>
<div class="segs">${[['pres', 'Présentation'], ['compta', 'Comptable']].map(([k, l]) => `<button class="seg${o.style === k ? ' on' : ''}" data-a="rpStyle" data-v="${k}" aria-pressed="${o.style === k}">${l}</button>`).join('')}</div>
<div class="sub rp-help">${RP_STYLE[o.style] || ''}</div>
<h2 class="rp-h">Pour qui</h2>
<div class="segs">${[['essentiel', 'Essentiel'], ['complet', 'Complet'], ['perso', 'Sur mesure']].map(([k, l]) => `<button class="seg${o.preset === k ? ' on' : ''}" data-a="rpPreset" data-v="${k}" aria-pressed="${o.preset === k}">${l}</button>`).join('')}</div>
<div class="sub rp-help">${RP_HELP[o.preset] || ''}</div>
<h2 class="rp-h">Contenu</h2>
<div class="rp-chips">${RP_SEC.map(chip).join('')}</div>
<div class="sub rp-help">${o.style === 'compta' ? 'Le récapitulatif, l\'évolution et les échéances' : 'La synthèse'} ouvre${o.style === 'compta' ? 'nt' : ''} toujours le document. Son total est celui de l'écran Patrimoine${bdHas() ? ', sans les biens ni les dettes, montrés à part' : ''}, quelles que soient les parties choisies.</div>
<h2 class="rp-h">${o.style === 'compta' ? 'Évolution' : 'Courbes'}</h2>
<div class="segs">${RP_RANGES.map(([k, l]) => `<button class="seg${o.range === k ? ' on' : ''}" data-a="rpRange" data-v="${k}" aria-pressed="${o.range === k}">${l}</button>`).join('')}</div>
<h2 class="rp-h">Présentation</h2>
<label class="lab" for="rp-sub">Sous-titre<input id="rp-sub" class="in" maxlength="60" placeholder="Ex. : pour Papa et Maman" value="${esc(o.sub || '')}" data-ch="rpSub"></label>
${setSw('Montants arrondis à l\'euro', 'rpRound', o.round, 'Plus lisible ; le détail au centime reste dans l\'app.')}
${o.style === 'compta' ? '' : setSw('Noir et blanc', 'rpMono', o.mono, 'Pour l\'impression : plus de couleurs, seulement des gris.')}
</main>`;
}
/* attend la fin de la lecture des cours (au plus 25 s), puis rend le PDF ; base64 vers Android, sinon un téléchargement */
async function rpShare() {
  if (ui.rpBusy) return; if (demo) { ui.flash = 'Mode test : rien ne sort du téléphone.'; return render(); }
  const o = rpOpts(); ui.rpBusy = true; render();
  try { await refresh(false); } catch (e) {}
  rpLoad(o); for (let k = 0; k < 100 && rpBusy(o); k++) await new Promise(r => setTimeout(r, 250));
  const cp = o.style === 'compta', name = (cp ? 'etat-patrimoine-' : 'bilan-patrimoine-') + E.iso(T()) + '.pdf';
  try {
    const now = new Date(), bin = rpDoc(o).toPDF({ title: (cp ? 'État du patrimoine' : 'Bilan de patrimoine') + ' au ' + dLong(T()), subject: o.sub || '', date: now.getFullYear() + String(now.getMonth() + 1).padStart(2, '0') + String(now.getDate()).padStart(2, '0') + String(now.getHours()).padStart(2, '0') + String(now.getMinutes()).padStart(2, '0') });
    if (BR && BR.sharePdf) { BR.sharePdf(name, btoa(bin)); ui.flash = 'PDF enregistré dans Téléchargements'; }
    else if (BR) ui.flash = 'Mettez Solde à jour pour partager le PDF.';
    else { const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([u8], { type: 'application/pdf' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); ui.flash = 'PDF téléchargé'; }
  } catch (e) { ui.flash = 'PDF impossible : ' + e.message; }
  ui.rpBusy = false; render();
}
const rpSet = x => { S.settings.rpt = Object.assign({}, S.settings.rpt || {}, x); save(); };
/* actions de cet écran (data-a) */
Object.assign(A, {
  rpOpen: v => { ui.rpFrom = v || ''; ui.tab = 'home'; ui.view = 'rapport'; ui.sheet = null; window.scrollTo(0, 0); setTimeout(() => { refresh(false).catch(() => {}); }, 0); },
  rpBack: () => { if (ui.rpFrom === 'data' || ui.rpFrom === 'help') { ui.view = null; ui.tab = 'settings'; ui.sub = ui.rpFrom; } else ui.view = 'patri'; window.scrollTo(0, 0); },
  rpPreset: v => { const o = rpOpts(); rpSet(v === 'perso' ? { preset: 'perso', sec: (S.settings.rpt || {}).sec || o.sec } : { preset: v }); },
  /* toucher une section passe en « Sur mesure », à partir de ce qui est montré */
  rpSec: v => { const o = rpOpts(), sec = Object.assign({}, o.sec, { [v]: !o.sec[v] }); rpSet({ preset: 'perso', sec }); },
  rpRange: v => { rpSet({ range: v }); },
  rpStyle: v => { rpSet({ style: v === 'compta' ? 'compta' : 'pres' }); },
  rpShare: () => { rpShare(); return true; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  rpSub: el => { rpSet({ sub: String(el.value || '').trim().slice(0, 60) }); return render(); },
  rpRound: el => { rpSet({ round: el.checked }); return render(); },
  rpMono: el => { rpSet({ mono: el.checked }); return render(); }
});
