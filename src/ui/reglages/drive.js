/* Réglages · les sauvegardes dans Google Drive : un fichier créé par l'utilisateur dans le sélecteur d'Android, que l'app remplit à l'ouverture.
   Dépend de : BR.bkState, bkLink, bkWrite, bkForget, bkHasCode, bkOpen, bkTake (MainActivity, Sauvegarde.java), impParse (donnees.js), mirClock.
   Règle : l'app ne voit que ce fichier, jamais le reste du Drive ; aucun compte relié. Le code ne revient jamais ici une fois donné.
   Une copie par jour au plus ; les 7 dernières et une par semaine sur deux mois restent dans le fichier (Sauvegarde.gardees). */
const dvAvail = () => !!(BR && BR.bkState) && !demo;
const dvSt = () => { try { return JSON.parse(BR.bkState()) || {}; } catch (e) { return {}; } };
const dvWord = { drive: 'Google Drive', tel: 'Ce téléphone', autre: 'L\'emplacement choisi' };
const BK_ERR = { annule: '', relance: 'Le choix n\'a pas abouti. Recommencez.', durable: 'Cet emplacement ne laisse pas l\'app y revenir seule. Choisissez Drive.', echec: 'La copie n\'a pas pu être faite. Nouvel essai à la prochaine ouverture.', acces: 'L\'app n\'a plus accès au fichier. Choisissez à nouveau l\'emplacement.', coupe: 'Vous avez coupé cet accès dans Accès à Internet.', absent: 'Le fichier est introuvable. Choisissez à nouveau l\'emplacement.' };
const dvDay = ms => E.toDay(isoDate(ms));
const isoDate = ms => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const dvWhen = ms => { const n = T() - dvDay(ms); return (n <= 0 ? 'aujourd\'hui' : n === 1 ? 'hier' : 'le ' + dm(dvDay(ms))) + ' à ' + mirClock(ms).replace(/ /g, '\u00a0'); };
/* copies hors du téléphone, et l'accès à Drive coupé : rien ne part */
const dvCut = x => x.where !== 'tel' && !netOk('drive');
function dvCopy() { ui.dvBusy = true; BR.bkWrite(E.iso(T()), JSON.stringify(S)); }
/* à l'ouverture : la copie du jour, si elle n'est pas faite ; après un échec, pas avant dix minutes */
function dvAuto() { if (!S || !dvAvail() || ui.dvBusy) return; const x = dvSt(); if (!x.on || dvCut(x) || x.err === 'acces' || x.err === 'absent' || (x.last && dvDay(x.last) >= T()) || (x.errAt && Date.now() - x.errAt < 6e5)) return; dvCopy(); }
/* Android a répondu : emplacement choisi, copie faite, fichier relu */
window.soldeBk = r => {
  if (!r || (demo && r.op !== 'open')) return;
  if (r.op === 'link') { if (r.err) { if (ui.sheet === 'bk') ui.form.error = BK_ERR[r.err] || ''; else if (BK_ERR[r.err]) ui.error = ui.flash = BK_ERR[r.err]; return render(); } if (ui.sheet === 'bk') ui.sheet = null; dvCopy(); return render(); }
  if (r.op === 'write') { ui.dvBusy = false; if (ui.sub === 'data' && !ui.sheet) { if (!r.err && ui.dvTap) ui.flash = 'Copie faite'; ui.dvTap = false; render(); } return; }
  if (r.op === 'forget') return render();
  if (r.op === 'open' && ui.sheet === 'bkopen') { const f = ui.form; f.busy = false; if (r.err) f.error = r.err === 'code' ? 'Ce n\'est pas le bon code.' : 'Fichier incomplet ou abîmé.'; else { f.days = r.days; f.text = ''; } render(); }
};
/* le bloc de Sauvegarde et export */
function dvBlock() {
  if (!dvAvail()) return '';
  const x = dvSt(), hd = (k, r) => `<div class="dt-k gdv-k"><span>${k}</span>${r || ''}</div>`;
  if (dvCut(x) && (x.on || netAll())) return `<section class="gdv">${hd('Google Drive')}<div class="gdv-t">${x.on ? 'Copies arrêtées' : 'Pas de copie en ligne'}</div><p class="mut">Vous avez coupé cet accès.${x.last ? ' Dernière copie ' + dvWhen(x.last) + ' : elle reste dans votre Drive.' : ''} Un téléphone perdu, ce sont des données perdues : gardez un fichier de temps en temps.</p><button class="btn" data-a="netOpen">Accès à Internet</button></section>`;
  if (!x.on) return `<section class="gdv">${hd('Google Drive')}<div class="gdv-t">Vos sauvegardes, même sans ce téléphone</div><p class="mut">Un fichier dans votre Drive, dans le dossier que vous voulez. L'app y range une copie par jour où vous l'ouvrez. Elle ne voit rien d'autre de votre Drive.</p><button class="btn pri" data-a="dvNew">Choisir l'emplacement</button></section>`;
  const late = x.err && BK_ERR[x.err];
  return `<section class="gdv">${hd(dvWord[x.where] || dvWord.autre, `<span>${x.code ? 'Protégé par un code' : 'Sans code'}</span>`)}<div class="gdv-t">${ui.dvBusy ? 'Copie en cours…' : x.last ? 'Dernière copie ' + dvWhen(x.last) : 'Pas encore de copie'}</div>
<p class="mut">${x.n ? `${x.n > 1 ? x.n + ' copies gardées, depuis le ' + dm(E.toDay(x.from)) : 'Une copie gardée'} dans « ${esc(x.name)} ».` : `Fichier « ${esc(x.name)} ».`}${x.last && x.where === 'drive' && !x.err ? ' L\'app Drive l\'envoie dès qu\'il y a du réseau.' : ''}</p>
${x.where === 'tel' ? '<p class="neg">Ce fichier est dans ce téléphone : il serait perdu avec lui. Choisissez plutôt Drive.</p>' : ''}${late ? `<p class="neg">${late}</p>` : ''}
<div class="gdv-b"><button class="btn${late || x.where === 'tel' ? '' : ' pri'}" data-a="dvNow"${ui.dvBusy ? ' disabled' : ''}>Copier maintenant</button><button class="${late || x.where === 'tel' ? 'btn pri' : 'link'}" data-a="dvNew">Changer d'emplacement</button><button class="link" data-a="dvStop">${ui.dvArm ? 'Confirmer l\'arrêt' : 'Arrêter'}</button></div></section>`;
}
/* feuille : le code, puis le sélecteur d'Android */
function dvSheet() {
  const f = ui.form;
  return head('Où garder vos sauvegardes') + `<ol class="gdv-ol"><li>Android ouvre ses fichiers : touchez <b>☰</b>, puis <b>Drive</b>.</li><li>Ouvrez un dossier, ou créez-en un, par exemple « Solde ».</li><li>Touchez <b>Enregistrer</b>. C'est tout.</li></ol>${field('Code (facultatif)', 'bk-c', 'code', 'text', 'autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="64"')}<div class="mut">Demandé pour relire les sauvegardes sur un autre téléphone. Notez-le : perdu, personne ne peut les ouvrir, l'app non plus. Sans code, qui a accès à votre Drive peut les lire.</div>${f.error ? `<div class="warn">${esc(f.error)}</div>` : ''}<button class="btn pri end" data-a="dvGo">Continuer</button>`;
}
/* un fichier de sauvegardes choisi dans « Importer » : son code s'il en a un, puis la copie à reprendre */
const dvIs = t => typeof t === 'string' && t.startsWith('SOLDE-COPIES ');
function dvRead(text) {
  if (!BR || !BR.bkOpen) { ui.error = ui.flash = 'Ce fichier s\'ouvre dans l\'app Android.'; return; }
  const c = BR.bkHasCode(text); ui.sheet = 'bkopen'; ui.form = { error: '', text, code: '', ask: c, busy: !c, days: null }; if (!c) BR.bkOpen(text, '');
}
function dvOpenSheet() {
  const f = ui.form;
  if (f.days) return head('Quelle copie reprendre ?') + `<div>${f.days.map((d, k) => { const i = E.toDay(d), n = T() - i; return `<button class="row" data-a="dvPick" data-v="${esc(d)}"><span class="grow" style="font-weight:650">${dm(i)} ${E.parts(i).y}<span class="sub" style="font-weight:400">${n <= 0 ? 'aujourd\'hui' : n === 1 ? 'hier' : 'il y a ' + days(n)}${k ? '' : ', la plus récente'}</span></span><span class="mut">›</span></button>`; }).join('')}</div>`;
  if (!f.ask || f.busy) return head('Vos sauvegardes') + (f.error ? `<div class="warn">${esc(f.error)}</div>` : '<div class="mut">Lecture du fichier…</div>');
  return head('Le code de vos sauvegardes') + `<div class="mut">Celui choisi quand vous avez relié Drive.</div>${field('Code', 'bk-o', 'code', 'text', 'autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="64" data-auto')}${f.error ? `<div class="warn">${esc(f.error)}</div>` : ''}<button class="btn pri end" data-a="dvUnlock">Ouvrir</button>`;
}
/* accueil : reliées, mais plus de copie depuis deux semaines */
function dvAlert() {
  if (!S || !dvAvail()) return ''; const x = dvSt(); if (!x.on || dvCut(x) || !x.err || !x.last || Date.now() - x.last < 14 * 864e5) return '';
  return `<section class="al old" role="status"><div class="al-k">Sauvegarde dans ${x.where === 'drive' ? 'Drive' : 'le fichier choisi'}</div><p class="al-t" style="margin-top:4px">Dernière copie le ${dm(dvDay(x.last)).replace(/\.$/, '')}. ${BK_ERR[x.err] || BK_ERR.echec}</p><div class="al-b"><button class="btn" data-a="dvSee">Voir</button></div></section>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  dvNew: () => { if (!dvAvail()) return; ui.form = { error: '', code: '' }; ui.sheet = 'bk'; },
  dvGo: () => { if (!dvAvail()) return; const f = ui.form, c = (f.code || '').trim(); if (c && c.length < 4) { f.error = 'Quatre signes au moins, ou rien.'; return; } if (!netJoin('drive', true)) { f.error = 'Tout est coupé dans Accès à Internet.'; return; } f.error = ''; BR.bkLink(c); return true; },
  dvNow: () => { if (!dvAvail() || ui.dvBusy || dvCut(dvSt())) return; ui.dvTap = true; dvCopy(); },
  dvStop: () => { if (!dvAvail()) return; if (!ui.dvArm) { ui.dvArm = true; return; } ui.dvArm = false; BR.bkForget(); ui.flash = 'Arrêté. Le fichier reste où il est.'; },
  dvSee: () => { ui.tab = 'settings'; ui.sub = 'data'; window.scrollTo(0, 0); },
  dvUnlock: () => { const f = ui.form; f.error = ''; f.busy = true; BR.bkOpen(f.text, (f.code || '').trim()); },
  dvPick: v => { let n = null; try { n = impParse(JSON.parse(BR.bkTake(v)), false); } catch (e) {} if (!n) { ui.sheet = null; ui.error = ui.flash = 'Copie illisible.'; return; } ui.importing = n; ui.impPC = null; ui.sheet = 'import'; }
});
