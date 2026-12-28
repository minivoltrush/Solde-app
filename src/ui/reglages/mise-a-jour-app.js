/* Réglages · vérification d'une nouvelle version de l'app (release GitHub), les nouveautés après une mise à jour et authenticité
   de la copie installée.
   Dépend de : get (socle/reseau.js), LOG, E.newsSince, BR.signer (MainActivity.SIGNER).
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
/* d'où viennent les versions : la dernière release du dépôt (une version de test suit la release de test, test-prerelease). Une autre source se branche ici (son adresse, la lecture de sa réponse) ;
   son hôte doit être dans allowed() (MainActivity.java) et ses liens passer par repoLink. */
const UPD_SRC = { get url() { return 'https://api.github.com/repos/' + REPO + (syPre() ? '/releases/tags/test-prerelease' : '/releases/latest'); },
  read: j => ({ v: String(j.name || j.tag_name || '').replace(/^\D+/, '').split(' ')[0], page: repoLink(j.html_url), url: repoLink(((j.assets || [])[0] || {}).browser_download_url || j.html_url),
    notes: String(j.body || '').split('\n---')[0].split('\n').filter(l => /^- /.test(l)).map(l => l.slice(2).trim()).filter(Boolean).slice(0, 5) }) };
const UPD_KEY = 'solde.upd', UPD_EVERY = 6 * 36e5;
/* à l'ouverture (au plus toutes les 6 heures) ou à la demande ; une version plus récente ouvre la fenêtre « Nouvelle version »
   (E.updDue : deux fois au plus par version, à 3 jours d'écart ; ce qui a été proposé est gardé hors des données, sous UPD_KEY) */
async function checkUpdate(manual) {
  if (!BR) { if (manual) { ui.upd = 'La vérification fonctionne dans l\'app Android.'; render(); } return; }
  if (!netOk('maj')) return;
  if (!manual && S && Date.now() - (S.settings.lastCheck || 0) < UPD_EVERY) return;
  try {
    const r = UPD_SRC.read(JSON.parse(await get(UPD_SRC.url))), newer = !!r.v && E.verNewer(r.v, LOG[0][0]);
    if (S) { S.settings.lastCheck = Date.now(); try { keep(); } catch (e) {} }
    ui.upd = newer ? r : manual ? 'Vous avez la dernière version (' + LOG[0][0] + ').' : '';
    if (newer && S && !(ui.sheet || ui.wrap || ui.wiz || ui.bg || ui.av || ui.pw || ui.picker || ui.guide || (!manual && vgTop()))) {
      if (manual) { ui.updN = 0; ui.sheet = 'appMaj'; }
      else { let o = null; try { o = JSON.parse(localStorage.getItem(UPD_KEY) || 'null'); } catch (e) {}
        const n = E.updDue(o, r.v, Date.now()); if (n) { try { localStorage.setItem(UPD_KEY, JSON.stringify(n)); } catch (e) {} ui.updN = n.n; ui.sheet = 'appMaj'; } }
    }
  } catch (e) { if (manual) ui.upd = 'Vérification impossible : pas de connexion.'; }
  render();
}
/* feuille « Nouvelle version » : ses nouveautés, Installer (la page de la version) ou Plus tard */
function appMajSheet() {
  const u = ui.upd && ui.upd.v ? ui.upd : null; if (!u) return head('Nouvelle version') + '<div class="mut">Vous avez la dernière version.</div>';
  return head('Nouvelle version') + `<div><div class="num" style="font-size:56px;line-height:1">${esc(u.v)}</div><div class="mut">Vous avez la ${esc(LOG[0][0])}.</div></div>` +
    (u.notes && u.notes.length ? `<ul class="am-n">${u.notes.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : '') +
    `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><button class="btn" data-a="close">Plus tard</button><button class="btn pri" data-a="appMajGo">Installer</button></div>` +
    (ui.updN ? `<div class="mut" style="font-size:12px">${ui.updN < 2 ? 'Plus tard : un seul rappel, dans 3 jours.' : 'Dernier rappel. Elle reste dans Réglages › Journal des versions.'}</div>` : '');
}
/* Après une mise à jour : la feuille « Nouveautés », une fois, avec tout ce qui a changé depuis la version d'avant. La dernière version
   annoncée est gardée hors des données, sous NEWS_KEY (une sauvegarde reprise ne rejoue rien ; les tests la remplissent d'avance).
   Sans elle mais avec des données, l'app vient d'une version d'avant cette feuille : elle reprend depuis NEWS_AVANT. */
const NEWS_KEY = 'solde.news', NEWS_AVANT = '4.3.18', NEWS_MAX = 6;
/* au démarrage (demarrage.js). Première installation : rien à annoncer. Une autre fenêtre ou un autre écran déjà ouvert (widget,
   notification, nouvelle version) : à la prochaine ouverture. */
function newsCheck() {
  if (demo) return;
  const v = LOG[0][0]; let seen; try { seen = localStorage.getItem(NEWS_KEY); } catch (e) { return; }
  const note = () => { try { localStorage.setItem(NEWS_KEY, v); } catch (e) {} };
  if (!S) return note();
  const groups = E.newsSince(LOG.slice(0, NEWS_MAX), seen || NEWS_AVANT, colOn());
  if (!groups.length) { if (!seen || E.verNewer(v, seen)) note(); return; }
  if (!navCalme()) return;
  ui.news = { seen: seen || '', groups }; ui.sheet = 'news'; note(); render();
}
function newsSheet() {
  const N = ui.news || { seen: '', groups: [] };
  return head('Nouveautés') + `<div><div class="num" style="font-size:56px;line-height:1">${esc(LOG[0][0])}</div>${N.seen ? `<div class="mut">Depuis la ${esc(N.seen)}.</div>` : ''}</div>` +
    N.groups.map(([d, L]) => `<section class="nw">${d ? `<h3>${esc(d)}</h3>` : ''}${L.map(t => `<p>${esc(t)}</p>`).join('')}</section>`).join('') +
    `<button class="btn pri big" data-a="close">C'est noté</button><button class="link" data-a="newsLog">Journal des versions</button>`;
}
/* sous-page Réglages › Journal des versions */
function pageLog() {
  return signHTML() + (plOn() ? '<div class="mut">Les nouvelles versions arrivent par le Play Store.</div>' : !netOk('maj') ? `<div class="warn">Vous avez coupé la recherche de nouvelles versions. Elles sont sur <a href="${REPO_URL}/releases/latest" rel="noopener" style="color:inherit">la page du projet</a>, dans votre navigateur. <button class="link" data-a="netOpen" style="font-size:inherit;min-height:0">Changer</button></div>` : `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><button class="btn" data-a="checkUpd">Vérifier les mises à jour</button>${ui.upd && ui.upd.v ? `<a class="btn pri" style="display:inline-flex;align-items:center;text-decoration:none" href="${esc(ui.upd.url)}">Télécharger la ${esc(ui.upd.v)}</a>` : ''}</div>${typeof ui.upd === 'string' && ui.upd ? `<div class="mut">${esc(ui.upd)}</div>` : ''}`) + logHTML();
}
/* le journal : une ligne par x.x, ou par version avant la 4, à déplier (« Nouveautés » mène à la dernière, ouverte) ; dedans, chaque x.x.X, et sous elle ses correctifs x.x.X.Y, en retrait (E.logTree) */
function logHTML() {
  const IN = '<span class="badge up" style="border:1px solid #0F7A36">installée</span>', O = ui.logO || {}, P = v => (LOG.find(x => x[0] === v)[2].every(t => t.startsWith('◇')) ? v + 'P' : v), ul = L => `<ul>${L.map(t => `<li>${esc(t.replace(/^◇/, ''))}</li>`).join('')}</ul>`;
  const G = E.logTree(LOG.map(([v, d, L]) => [v, d, L.filter(t => colOn() || !t.startsWith('◇'))]).filter(x => x[2].length)), top = v => v === LOG[0][0] ? ' ' + IN : '';
  const one = m => `<section class="lg-v"><div class="lg-t"><h3>${m.e ? P(m.v) + top(m.v) : m.v}</h3>${m.e ? `<span class="mut">${m.e[1]}</span>` : ''}</div>${m.e ? ul(m.e[2]) : ''}${m.sub.length ? `<div class="lg-s">${m.sub.map(([v, d, L]) => `<section><div class="lg-t"><h4>${P(v)}${top(v)}</h4><span class="mut">${d}</span></div>${ul(L)}</section>`).join('')}</div>` : ''}</section>`;
  return `<div class="lg">${G.map(([g, L], k) => { const A0 = L.flatMap(m => m.sub.concat(m.e ? [m.e] : [])), n = A0.length, on = !!O[g], a = A0[n - 1][1], z = A0[0][1];
    return `<div><button class="lg-g" data-a="logTog" data-v="${g}" aria-expanded="${on}"><b class="num">${g}</b><span class="grow">${n} mise${n > 1 ? 's' : ''} à jour<span class="sub">${a === z ? a : a + ' – ' + z}</span></span>${!k && !on ? IN : ''}<i class="${on ? 'up' : ''}" aria-hidden="true"></i></button>${on ? `<div class="lg-b">${L.map(one).join('')}</div>` : ''}</div>`; }).join('')}</div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  logTog: (v, el) => { (ui.logO = ui.logO || {})[v] = el.getAttribute('aria-expanded') !== 'true'; },
  checkUpd: () => { checkUpdate(true); return true; },
  newsLog: () => { ui.logO = { [E.logTree(LOG)[0][0]]: true }; ui.sheet = null; ui.tab = 'settings'; ui.sub = 'log'; ui.view = null; window.scrollTo(0, 0); },
  /* la page de la version, ouverte par le navigateur (lien ordinaire : MainActivity le confie au système) */
  appMajGo: () => { const u = ui.upd && ui.upd.v ? ui.upd : null; ui.sheet = null; render(); if (!u) return true;
    const a = document.createElement('a'); a.href = repoLink(u.page); a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); return true; }
});
