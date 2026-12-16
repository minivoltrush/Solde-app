/* Réglages · vérification d'une nouvelle version de l'app (release GitHub) et authenticité de la copie installée.
   Dépend de : get (socle/reseau.js), LOG, BR.signer (MainActivity.SIGNER).
   Règle : le lien de téléchargement ne mène qu'aux releases du dépôt officiel ; l'empreinte affichée est celle que la CI
   vérifie et que le README publie. */
const REPO = 'minivoltrush/Solde-app', REPO_URL = 'https://github.com/' + REPO;
const repoLink = u => typeof u === 'string' && u.toLowerCase().startsWith(REPO_URL.toLowerCase() + '/releases/') ? u : REPO_URL + '/releases/latest';
/* l'empreinte de la clé qui a signé cette copie : officielle (celle de l'auteur) ou non */
function signHTML() {
  let s = {}; try { s = BR && BR.signer ? JSON.parse(BR.signer()) || {} : {}; } catch (e) {}
  if (!s.sha) return '';
  return `<div style="font-size:13px;line-height:1.45">${s.ok ? '<b style="color:#0F7A36">Copie officielle</b> : signée par la clé de l\'auteur.' : '<b style="color:#C8261B">Copie non officielle</b> : signée par une autre clé que celle de l\'auteur. Elle ne vient pas du dépôt officiel.'}<div class="mut" style="font-size:12px">Empreinte SHA-256 du certificat, à comparer avec le README du dépôt :</div><div style="font-family:monospace;font-size:11px;word-break:break-all;color:#575A63">${esc(s.sha)}</div></div>`;
}
async function checkUpdate(manual) {
  if (!BR) { if (manual) { ui.upd = 'La vérification fonctionne dans l\'app Android.'; render(); } return; }
  if (!manual && S && Date.now() - (S.settings.lastCheck || 0) < 864e5) return;
  try {
    const j = JSON.parse(await get('https://api.github.com/repos/' + REPO + '/releases/latest'));
    const v = String(j.name || '').replace(/^\D+/, ''), asset = (j.assets || [])[0];
    if (S) { S.settings.lastCheck = Date.now(); try { keep(); } catch (e) {} }
    const newer = v && v.split('.').map(Number).some((x, i, a) => { const c = String(LOG[0][0]).split('.').map(Number); for (let k = 0; k < Math.max(a.length, c.length); k++) { if ((a[k] || 0) !== (c[k] || 0)) return (a[k] || 0) > (c[k] || 0); } return false; });
    ui.upd = newer ? { v, url: repoLink(asset ? asset.browser_download_url : j.html_url) } : manual ? 'Vous avez la dernière version (' + LOG[0][0] + ').' : '';
  } catch (e) { if (manual) ui.upd = 'Vérification impossible : pas de connexion.'; }
  render();
}
/* sous-page Réglages › Journal des versions */
function pageLog() {
  return signHTML() + `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><button class="btn" data-a="checkUpd">Vérifier les mises à jour</button>${ui.upd && ui.upd.v ? `<a class="btn pri" style="display:inline-flex;align-items:center;text-decoration:none" href="${esc(ui.upd.url)}">Télécharger la ${esc(ui.upd.v)}</a>` : ''}</div>${typeof ui.upd === 'string' && ui.upd ? `<div class="mut">${esc(ui.upd)}</div>` : ''}` + `` + LOG.map(([v, d, items]) => [items.every(t => t.startsWith('◇')) ? v + 'P' : v, d, items.filter(t => colOn() || !t.startsWith('◇'))]).filter(x => x[2].length).map(([v, d, items], k) => `<section style="border-top:1px solid #E3E4E8;padding-top:10px"><div style="display:flex;justify-content:space-between;align-items:baseline"><h2 style="margin:0">Version ${v}${k ? '' : ' <span class="badge up" style="border:1px solid #0F7A36">installée</span>'}</h2><span class="mut">${d}</span></div><ul style="margin:6px 0 0;padding-left:18px;font-size:14px;line-height:1.5">${items.map(t => `<li>${esc(t.replace(/^◇/, ''))}</li>`).join('')}</ul></section>`).join('');
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  checkUpd: () => { checkUpdate(true); return true; }
});
