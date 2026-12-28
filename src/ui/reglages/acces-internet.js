/* Réglages · Accès à Internet : le choix du premier lancement (netCards), la page (tout couper, ou un service à la fois) et ce que la Bourse affiche
   quand ses cours sont coupés.
   Dépend de : netRead, netOk, netAll, netAsk, netPut, netMaster, netJoin, netWrite, NET_LATER (socle/acces.js), setSw, tabTop, dvAvail, dvSt (drive.js),
   aiAvail, aiHint (ia/ia.js), colOn, syOn, mirClock.
   Règle : un interrupteur dit ce qui se passe vraiment (l'option et son accès ensemble) ; ce qu'un service reçoit est écrit sous son nom ;
   le lien avec le PC ne passe pas par Internet : il n'est jamais coupé ici, et la page le dit. */
const netWho = { cours: 'Yahoo Finance', change: 'Frankfurter ou OpenFIGI', maj: 'GitHub', insee: 'Insee', logos: 'logos des banques', claude: 'Anthropic', zebra: 'ZebraDex', banque: 'votre banque', drive: 'Google Drive', copie: 'copie automatique d\'Android' };
/* les services montrés : [clé, nom, ce qu'il reçoit, allumé] ; ceux d'une fonction absente ne sont pas là */
function netRows() {
  const L = [['cours', 'Cours de Bourse', 'Yahoo Finance reçoit le nom de vos titres, jamais les quantités.', netOk('cours')],
    ['change', 'Change et recherche par ISIN', 'Frankfurter (taux de la BCE) reçoit la devise, OpenFIGI le code du titre cherché.', netOk('change')],
    ['maj', 'Nouvelles versions', 'GitHub, toutes les 6 heures au plus. Rien n\'est envoyé.', netOk('maj')],
    ['insee', 'Inflation et prix des logements', 'Insee, une fois par semaine au plus. Rien n\'est envoyé.', netOk('insee')],
    ['logos', 'Logos des banques', 'Le site de la banque, sinon Google ou DuckDuckGo : ils voient quelle banque est cherchée.', netOk('logos') && !!S.settings.logos]];
  if (plOn()) L.splice(2, 1);
  if (aiAvail()) L.push(['claude', 'Claude', aiHint() ? 'Anthropic reçoit ce que l\'app lui donne à lire, fonction par fonction.' : 'Il faut d\'abord votre clé.', netOk('claude') && S.settings.ai !== false && !!aiHint()]);
  if (colOn()) L.push(['zebra', 'Collections', 'ZebraDex, avec votre compte.', netOk('zebra')]);
  if (syOn()) L.push(['banque', 'Synchro bancaire', 'Enable Banking, puis votre banque.', netOk('banque')]);
  if (netDrive()) L.push(['drive', 'Sauvegardes dans Drive', 'Une copie par jour dans le fichier que vous avez choisi.', netOk('drive')]);
  if (BR) L.push(['copie', 'Copie automatique d\'Android', netOk('copie') ? 'Dans votre compte Google, si la sauvegarde du téléphone est activée.' : 'La dernière copie reste chez Google : elle s\'efface dans les réglages du téléphone, Google, Sauvegarde.', netOk('copie')]);
  return L;
}
/* des sauvegardes reliées, ailleurs que dans le téléphone */
const netDrive = () => { if (!dvAvail()) return false; const x = dvSt(); return !!x.on && x.where !== 'tel'; };
const netAt = ms => { const n = T() - dvDay(ms); return (n <= 0 ? 'aujourd\'hui' : n === 1 ? 'hier' : 'le ' + dm(dvDay(ms))) + ' à ' + mirClock(ms).replace(/ /g, '\u00a0'); };
const netUp = s => s.charAt(0).toUpperCase() + s.slice(1);
function netLast() {
  const N = netRead(), V = Object.entries(N.vu).filter(([k, t]) => netWho[k] && t > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (netAll()) return N.at ? 'Aucun depuis que tout est coupé, ' + netAt(N.at) + '.' : 'Aucun.';
  return V.length ? V.map(([k, t]) => netUp(netAt(t)) + ', ' + netWho[k] + '.').join(' ') : 'Aucun pour l\'instant.';
}
const netSub = () => netAll() ? 'Tout est coupé' : netRows().filter(r => r[3]).length + ' accès ouverts, chacun se coupe';
/* couper tout, ou les deux dernières copies hors du téléphone : dit une fois, au moment où ça arrive */
const netSafe = () => netOk('copie') || (netOk('drive') && netDrive());
function pageNet() {
  const all = netAll(), sw = ([k, l, s, on]) => setSw(l, 'net:' + k, on && !all, s, all ? 'disabled' : '');
  return `<label class="na-all"><span class="grow"><b>Tout couper</b><span>Aucun échange avec l'extérieur, widgets compris</span></span><input class="sw" type="checkbox" role="switch" data-ch="netAll" ${all ? 'checked' : ''}></label>
${all ? '<div class="na-say">Rien ne sort sur Internet. Seul votre PC, si vous l\'avez relié, reçoit vos données, par votre réseau local.</div>' : ''}${ui.netWarn && !netSafe() ? '<div class="warn">Plus aucune copie de vos données hors de ce téléphone : s\'il est perdu, elles le sont aussi. <button class="link" data-a="sub" data-v="data" style="font-size:inherit;min-height:0">Garder un fichier</button></div>' : ''}
<section class="na-l${all ? ' off' : ''}"><h2>Ce que l'app contacte</h2>${netRows().map(sw).join('')}</section>
<section><div class="dt-k">Dernier contact</div><div class="mut" style="font-size:13.5px;line-height:1.45;margin-top:4px">${netLast()}</div></section>
<div class="mut" style="font-size:12.5px;line-height:1.45">Un lien que vous touchez s'ouvre dans votre navigateur, avec sa propre connexion.${all ? '' : ' Votre PC, s\'il est relié, passe par votre réseau local, pas par Internet.'} <a href="${REPO_URL}/blob/main/CONFIDENTIALITE.md" rel="noopener" style="color:inherit">Politique de confidentialité</a></div>`;
}
/* ---------- premier lancement ---------- */
function netCards() {
  const c = (k, t, s) => `<button class="na-c${ui.netPick === k ? ' on' : ''}" data-a="netPick" data-v="${k}" aria-pressed="${ui.netPick === k}"><b>${t}</b><span>${s}</span></button>`;
  return `<div class="mut" style="font-size:14px;line-height:1.45">Vos données restent sur ce téléphone, sans compte ni serveur.${!S && netAsk() ? ' Rien n\'en est sorti jusqu\'ici.' : ''}</div>
${c('use', 'Autoriser ce que j\'utilise', 'Cours de Bourse, ' + (plOn() ? '' : 'nouvelles versions, ') + 'inflation, copie d\'Android. Chaque accès se coupe ensuite, un par un.')}${c('cut', 'Tout couper', 'Aucun contact : ni cours de Bourse, ni logos, ni IA, ni copie en ligne. Le reste marche pareil.')}
<div class="mut" style="font-size:13px">Vous pourrez changer d'avis dans Réglages.</div>`;
}
const netChoice = () => '<h1>Accès à Internet</h1>' + netCards();
/* le choix fait : « ce que j'utilise » laisse fermés les accès des options coupées, qui s'ouvriront avec elles */
function netChoose() {
  if (!ui.netPick) { ui.error = 'Choisissez l\'un des deux.'; return false; }
  netWrite(ui.netPick === 'cut' ? ['tout'] : NET_LATER.filter(k => !(S && { logos: S.settings.logos, zebra: colOn() }[k]))); ui.error = ''; return true;
}
/* des données sont déjà là (sauvegarde reprise, mode test) et rien n'est choisi : le choix passe d'abord, seul à l'écran */
const netGate = () => `<main class="page" style="min-height:100dvh;justify-content:center;gap:18px">${netChoice()}${ui.error ? `<div class="warn">${esc(ui.error)}</div>` : ''}<div style="display:flex;justify-content:flex-end;margin-top:6px"><button class="btn pri big" data-a="netGo">Continuer</button></div></main>`;
/* ---------- la Bourse sans ses cours ---------- */
function investCut() {
  ui.view = null; const n = S.invest.holdings.filter(h => !isUnlisted(h)).length;
  return `<main class="page">${tabTop('Investissement')}<section class="na-cut"><h2>Cours indisponibles</h2><p>Malheureusement, l'app ne peut pas se connecter à Yahoo Finance pour fournir les données : vous avez coupé cet accès.</p>${n ? '<p>Vos lignes et vos ordres sont gardés. Ils reviennent avec les cours.</p>' : ''}<button class="btn pri" data-a="netCours">Autoriser les cours</button>${netAll() ? '<span class="sub">Le reste demeure coupé.</span>' : ''}</section></main>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  netPick: v => { ui.netPick = v; ui.error = ''; },
  netGo: () => { if (!netChoose()) return; ui.netPick = null; window.scrollTo(0, 0); render(); checkUpdate(false); if (qtOld()) refresh(false, false, true); return true; },
  netOpen: () => { ui.tab = 'settings'; ui.sub = 'net'; ui.view = null; ui.sheet = null; window.scrollTo(0, 0); },
  /* seuls les cours se rouvrent : ce que « Tout couper » coupait d'autre le reste, un par un */
  netCours: () => { netWrite(netAll() ? NET_IDS.filter(k => k !== 'cours') : netRead().L.filter(k => k !== 'cours')); ui.flash = 'Cours autorisés'; render(); refresh(true); return true; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  netAll: el => { const safe = netSafe(); netMaster(el.checked); ui.netWarn = el.checked && safe; render(); if (!el.checked && qtOld()) refresh(false, false, true); return; },
  'net:': (el, k) => {
    const s = k.slice(4), on = el.checked, safe = netSafe(); if (netAll()) return render();
    if (s === 'logos') { S.settings.logos = on; save(); } if (s === 'claude') { if (on && !aiHint()) return A.aiGoSettings(), render(); S.settings.ai = on; save(); }
    netPut(s, on); if (!on && safe && !netSafe()) ui.netWarn = true; if (netSafe()) ui.netWarn = false; render(); if (s === 'cours' && on && qtOld()) refresh(false, false, true);
  }
});
