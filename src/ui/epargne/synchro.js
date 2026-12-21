/* Épargne · synchronisation bancaire (Enable Banking, 4.3, versions de test) : option, page Réglages › Synchro bancaire, feuille
   « Relier une banque » (banque, accord sur son site, comptes), synchro d'un livret (solde et opérations), état sur la fiche du livret.
   Dépend de : E.ebTx, E.ebBalance, E.ebAccounts, E.syncMerge, E.syncStart, E.syncState (calc/synchro.js) ; pont canal, ebCall, ebSet,
   ebHint, ebClear (MainActivity.java, EnableBanking.java) ; waiting, reqId et __httpDone (socle/reseau.js).
   Règles : réservée aux versions de test (canal « pre ») et coupée d'office ; l'identifiant et la clé de l'application Enable Banking
   restent dans le pont, jamais dans S ni rendus ici ; rien ne part vers la banque en mode test ; tout texte venu de la banque passe par esc().
   Le calcul fait foi : la synchro ajoute ou confirme des opérations, jamais ne réécrit une saisie (voir calc/synchro.js). */
const SY_EVERY = 6 * 36e5, SY_DAYS = 90, SY_COUNTRY = 'FR', SY_CONSENT = 180 * 864e5;
const syPre = () => { try { return !!(BR && BR.canal && BR.canal() === 'pre'); } catch (e) { return false; } };
/* synchro en pause depuis la 4.3.3 (décision de l'auteur) : SY_ON = false coupe tout (option grisée, aucun appel, Aide masquée) ; le code reste, la réactiver se décide avec lui */
const SY_ON = false;
const syOn = () => SY_ON && !!S && syPre() && (S.settings || {}).sync === true;
const ebAvail = () => !!(BR && BR.ebCall);
let ebHintC = null, ebForm = { app: '', pem: '', name: '' };
const ebHint = () => { if (ebHintC == null) { try { ebHintC = ebAvail() && BR.ebHint ? String(BR.ebHint() || '') : ''; } catch (e) { ebHintC = ''; } } return ebHintC; };
/* requête signée par le pont (seulement api.enablebanking.com, chemins permis par EnableBanking.java) */
function eb(method, path, body) {
  if (demo || !ebAvail()) return Promise.reject(Object.assign(new Error('indisponible'), { code: -1 }));
  return new Promise((ok, ko) => { const id = ++reqId; waiting[id] = { ok, ko }; BR.ebCall(method, path, body == null ? '' : JSON.stringify(body), id); setTimeout(() => { if (waiting[id]) { delete waiting[id]; ko(new Error('délai')); } }, 45000); });
}
const syEnc = s => encodeURIComponent(s).replace(/[!'()*~]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
function syErr(e) {
  if (e && e.code === -1) return 'Indisponible ici.';
  const c = e && e.code; let m = '';
  try { const j = JSON.parse(e.body || ''); m = j.message || j.detail || j.error || ''; if (typeof m !== 'string') m = JSON.stringify(m); } catch (x) {}
  if (!c) return /aucune clé/.test(String(e && e.body || '')) ? 'Clé de l\'application absente.' : 'Pas de réponse : vérifiez la connexion.';
  if (c === 401 || c === 403) return 'Accès refusé par Enable Banking (' + c + (m ? ' : ' + String(m).slice(0, 120) : '') + '). Application pas encore activée, identifiant ou clé qui ne correspondent pas, ou accord expiré.';
  if (c === 429) return 'Trop de demandes : la banque limite les synchros, réessayez plus tard.';
  return 'Erreur ' + c + (m ? ' : ' + String(m).slice(0, 120) : '') + '.';
}
const syAgo = at => { const m = Math.round((Date.now() - at) / 6e4); return m < 2 ? 'à l\'instant' : m < 60 ? 'il y a ' + m + ' min' : m < 1440 ? 'il y a ' + Math.round(m / 60) + ' h' : m < 2880 ? 'hier' : 'il y a ' + Math.round(m / 1440) + ' jours'; };
const syLinked = () => (S.savings || []).map((a, k) => ({ a, k })).filter(x => x.a.sync && x.a.sync.uid);
/* état d'un livret relié : { c : ok | old | wait | ko, t : titre, sub } (textes échappés) */
function syStatus(a) {
  const s = a.sync, st = E.syncState(a, Date.now(), T()); if (!st) return null;
  const bank = esc(s.bank || 'la banque');
  if (st === 'exp') return { c: 'ko', st, t: 'Autorisation expirée', sub: 'Reliez à nouveau ' + bank + ' pour reprendre.' };
  if (st === 'err') return { c: 'ko', st, t: 'Synchro en échec', sub: esc(s.err.m) + (s.at ? ' · dernière réussie ' + syAgo(s.at) : '') };
  if (st === 'new') return { c: 'wait', st, t: 'Pas encore synchronisé', sub: bank };
  const r = s.rep || {}, bits = [r.add ? r.add + ' importée' + (r.add > 1 ? 's' : '') : '', r.match ? r.match + ' confirmée' + (r.match > 1 ? 's' : '') : '', r.gap ? 'solde aligné sur la banque' : ''].filter(Boolean);
  return { c: st, st, t: 'Synchronisé ' + syAgo(s.at), sub: bank + ' · ' + (bits.length ? bits.join(', ') : 'rien de nouveau') };
}
/* ligne courte pour la liste d'Épargne */
function syMini(a) { if (!syOn()) return ''; const x = a.sync && a.sync.uid ? syStatus(a) : null; return x ? ` · <span class="sy-mini ${x.c}">${x.c === 'ko' ? x.t.toLowerCase() : 'synchro ' + (x.c === 'wait' ? 'à faire' : syAgo(a.sync.at))}</span>` : ''; }
/* bloc de la fiche du livret : état et Synchroniser, ou Relier à la banque */
function syBlock(a) {
  if (!syOn()) return '';
  if (!a.sync || !a.sync.uid) return `<button class="link" data-a="syLinkOpen" data-v="${esc(a.id)}" style="align-self:flex-start">Relier à la banque <span class="beta">BETA</span></button>`;
  const x = syStatus(a), busy = ui.syBusy === a.id;
  return `<div class="sy-st ${busy ? 'wait' : x.c}"><span class="sy-dot" aria-hidden="true"></span><span class="grow"><strong>${busy ? 'Synchro en cours…' : x.t}</strong><span class="sub">${x.sub}</span></span>${busy ? '' : x.st === 'exp' ? `<button class="link" data-a="syLinkOpen" data-v="${esc(a.id)}">Relier</button>` : `<button class="link" data-a="syRun" data-v="${esc(a.id)}">Synchroniser</button>`}</div>`;
}
/* marque d'une opération de la fiche : importée (src eb), saisie confirmée par la banque (ext), opération de Chaque mois confirmée (sync.m) */
function syOpTag(a, o) {
  if (o.src === 'eb') return { tag: '<span class="sy-tag">banque</span>', sub: o.bal != null ? 'solde lu à la banque' : o.ed ? 'importée, modifiée par vous' : 'importée de la banque' };
  if (o.ext) return { tag: '', sub: 'vue à la banque ✓' };
  if (o.auto && a.sync && a.sync.m && Object.values(a.sync.m).includes(o.id)) return { tag: '', sub: 'vue à la banque ✓' };
  return null;
}

/* synchro d'un livret : solde, puis opérations depuis la dernière (7 jours de recouvrement), au plus 90 jours ; fusion par E.syncMerge.
   Un livret créé depuis la banque (sync.fresh) reçoit son solde de départ (E.syncStart). Rend le compte rendu, ou null en échec. */
async function syRun(id, quiet) {
  const a0 = (S.savings || []).find(x => x.id === id); if (!a0 || !a0.sync || !a0.sync.uid || demo) return null;
  const s = a0.sync, t = T(), first = t - SY_DAYS + 1, from = s.fresh ? first : s.bi != null ? Math.max(s.bi - 7, first) : Math.max(E.syncCut(a0) + 1, first);
  ui.syBusy = id; if (!quiet) render();
  try {
    const u = '/accounts/' + syEnc(s.uid), bal = E.ebBalance(JSON.parse(await eb('GET', u + '/balances')), t);
    let txs = [], pend = 0, ck = '', n = 0;
    do {
      const j = JSON.parse(await eb('GET', u + '/transactions?date_from=' + E.iso(Math.min(from, t)) + (ck ? '&continuation_key=' + syEnc(ck) : '')));
      const r = E.ebTx(j); txs = txs.concat(r.txs); pend += r.pend; ck = j.continuation_key || '';
    } while (ck && ++n < 20);
    const N = E.copy(S), k = N.savings.findIndex(x => x.id === id); if (k < 0) return null;
    const data = { txs, pend, bal }, acc = N.savings[k];
    if (acc.sync.fresh) { const st0 = E.syncStart(data, from); if (!st0) throw Object.assign(new Error('solde'), { code: 422, body: '{"message":"la banque ne donne pas de solde"}' }); acc.start = st0; delete acc.sync.fresh; }
    const M = E.syncMerge(N, acc, data, t);
    Object.assign(M.acc.sync, { at: Date.now(), err: null, rep: M.rep });
    N.savings[k] = M.acc; S = N; save();
    return M.rep;
  } catch (e) {
    const N = E.copy(S), k = N.savings.findIndex(x => x.id === id);
    if (k >= 0 && N.savings[k].sync) { N.savings[k].sync.err = { at: Date.now(), m: syErr(e) }; S = N; save(); }
    return null;
  } finally { ui.syBusy = ''; if (!quiet) render(); }
}
/* à l'ouverture : les livrets reliés pas synchronisés depuis 6 heures (ni en échec depuis moins de 6 heures), l'un après l'autre */
async function syAuto() {
  if (!syOn() || demo || !ebHint()) return;
  const now = Date.now(), L = syLinked().filter(({ a }) => { const s = a.sync, st = E.syncState(a, now, T()); return st !== 'exp' && (!s.at || now - s.at > SY_EVERY) && (!s.err || now - s.err.at > SY_EVERY); });
  for (const { a } of L) await syRun(a.id, true);
  if (L.length) render();
}

/* feuille « Relier une banque » : 1. la banque, 2. l'accord sur son site, l'adresse de retour collée ici, 3. les comptes et les livrets */
function syLinkSheet() {
  const y = ui.sy || {}, err = y.err ? `<div class="warn">${esc(y.err)}</div>` : '';
  if (!ebHint()) return head('Relier une banque') + '<div class="mut">Enregistrez d\'abord votre application Enable Banking dans Réglages › Synchro bancaire.</div>';
  if (y.step === 'auth') return head(esc(y.bank.name)) + `<ol class="sy-steps"><li><strong>Donnez votre accord sur le site de la banque.</strong><span class="sub">Lecture seule : soldes et opérations, jusqu'au ${dm(y.until)} ${E.parts(y.until).y}.</span><button class="btn pri" data-a="syGo" style="align-self:flex-start">Ouvrir la page de la banque</button></li>
<li><strong>Revenez ici et collez l'adresse de la page affichée ensuite.</strong><span class="sub">Elle contient « code= ». Une page d'erreur à cette adresse est normale.</span><input id="sy-ret" class="in" placeholder="https://…?code=…" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Adresse de retour"><button class="btn" data-a="syCode" style="align-self:flex-start"${y.busy ? ' disabled' : ''}>${y.busy ? 'Vérification…' : 'Valider'}</button></li></ol>${err}<button class="link" data-a="syBack" style="align-self:flex-start">‹ Autre banque</button>`;
  if (y.step === 'acc') {
    const L = y.accts.slice().sort((a, b) => b.savings - a.savings), sav = (S.savings || []).filter(a => !a.parts && a.type !== 'av'), nm = a => a.name || (E.SAVING_TYPES[a.type] || {}).label || 'Livret';
    return head('Comptes · ' + esc(y.ses.bank)) + `<div class="mut" style="font-size:13px">Choisissez les livrets à synchroniser. Les comptes courants viendront plus tard.</div>
${L.map(c => `<div class="row" style="min-height:58px;gap:10px${c.savings ? '' : ';opacity:.5'}"><span class="grow">${esc(c.name || 'Compte')}<span class="sub">${esc(c.iban)}${c.iban ? ' · ' : ''}${c.savings ? 'épargne' : 'compte courant : plus tard'}</span></span>${c.savings ? `<select class="in" style="width:auto;max-width:52%;text-overflow:ellipsis" data-ch="syPick:${esc(c.uid)}" aria-label="Livret pour ${esc(c.name || 'ce compte')}"><option value="">Ne pas synchroniser</option><option value="new"${y.pick[c.uid] === 'new' ? ' selected' : ''}>Nouveau livret</option>${sav.map(a => `<option value="${esc(a.id)}"${y.pick[c.uid] === a.id ? ' selected' : ''}>${esc(nm(a))}${a.bank && sav.filter(b => nm(b) === nm(a)).length > 1 ? ' · ' + esc(a.bank) : ''}</option>`).join('')}</select>` : ''}</div>`).join('')}${err}<button class="btn pri end" data-a="syLinkDo"${Object.values(y.pick).some(Boolean) ? '' : ' disabled'}>Relier et synchroniser</button>`;
  }
  return head('Relier une banque') + `<input class="in" data-in="syq" placeholder="Chercher une banque" value="${esc(y.q || '')}" aria-label="Chercher une banque" autocomplete="off"><div id="sy-list" style="display:flex;flex-direction:column">${syBankList()}</div>${err}`;
}
function syBankList() {
  const y = ui.sy || {}; if (y.busy === 'banks') return '<div class="mut">Chargement des banques…</div>'; if (y.busy === 'auth') return '<div class="mut">Préparation de l\'accord…</div>'; if (!y.banks) return '';
  const q = (y.q || '').trim().toLowerCase(), L = y.banks.filter(b => !q || b.name.toLowerCase().includes(q)).slice(0, 40);
  return L.length ? L.map(b => `<button class="row" data-a="syBank" data-v="${esc(b.name)}" style="min-height:48px"><span class="grow">${esc(b.name)}${b.beta ? '<span class="sub">en test chez Enable Banking</span>' : ''}</span><span class="mut" aria-hidden="true">›</span></button>`).join('') : '<div class="mut">Aucune banque trouvée.</div>';
}
const syFilter = () => { const el = document.getElementById('sy-list'); if (el) el.innerHTML = syBankList(); };
/* livret déjà relié à ce compte (même banque, même fin d'IBAN), pour le proposer d'office à une nouvelle autorisation */
const syGuess = (bank, c) => { const a = (S.savings || []).find(x => x.sync && x.sync.bank === bank && ((c.iban && x.sync.iban === c.iban) || x.sync.uid === c.uid)); return a ? a.id : ''; };

/* sous-page Réglages › Synchro bancaire */
function pageSync() {
  if (!ebAvail()) return '<div class="mut">La synchro bancaire fonctionne dans l\'app Android.</div>';
  if (demo) return '<div class="mut">Indisponible en mode test : rien ne part vers une banque.</div>';
  const h = ebHint(), Y = S.sync || {}, L = syLinked(), t = T();
  return `<div class="mut" style="font-size:13px">Vos livrets mis à jour depuis la banque par Enable Banking : solde et opérations, en lecture seule. Vos saisies à la main restent.</div>
<section><h2>Votre application Enable Banking</h2>${h ? `<div class="row" style="min-height:58px;gap:10px"><span class="grow">Application ${esc(h)}<span class="sub">${Y.app ? esc(Y.app) + ' · ' : ''}${Y.redir ? 'retour : ' + esc(Y.redir) : 'clé sur ce téléphone'}</span></span>${ui.ebTest === 'ok' ? '<span class="up">✓ reliée</span>' : ''}</div>
<div style="display:flex;gap:12px;flex-wrap:wrap"><button class="link" data-a="ebTest">Tester</button><button class="link" data-a="ebReplace">Remplacer</button><button class="link" data-a="ebClear" style="color:#C8261B">${ui.ebClearArm ? 'Confirmer la suppression' : 'Supprimer'}</button></div>`
    : `<label class="lab" for="eb-app">Identifiant de l'application<input id="eb-app" class="in" data-in="ebApp" value="${esc(ebForm.app)}" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="xxxxxxxx-xxxx-xxxx-…"></label><label class="lab" for="eb-pem">Clé privée (fichier .pem)<input id="eb-pem" class="in" type="file" accept=".pem,application/x-pem-file,text/plain" data-ch="ebPem"></label><div class="mut" style="font-size:12.5px">${ebForm.name ? 'Fichier choisi : ' + esc(ebForm.name) : 'Téléchargée à la création de l\'application sur enablebanking.com.'}</div><button class="btn pri" data-a="ebSave" style="align-self:flex-start">Enregistrer et tester</button>`}
${ui.ebTest === 'busy' ? '<div class="mut">Vérification…</div>' : ui.ebTest && ui.ebTest !== 'ok' ? `<div class="warn">${esc(ui.ebTest)}</div>` : ''}<div class="mut" style="font-size:12px">Identifiant et clé chiffrés sur ce téléphone, jamais dans les sauvegardes ni rendus à l'app : ils signent seulement les demandes envoyées à Enable Banking.</div></section>
<section><h2>Banques reliées</h2>${(Y.ses || []).map(s => `<div class="row" style="min-height:52px;gap:10px"><span class="grow">${esc(s.bank)}<span class="sub">${s.until < t ? '<span class="dn">autorisation expirée</span>' : 'autorisée jusqu\'au ' + dm(s.until) + ' ' + E.parts(s.until).y} · ${s.n} compte${s.n > 1 ? 's' : ''}</span></span><button class="link" data-a="sySesDel" data-v="${esc(s.id)}" style="color:#C8261B">${ui.sySesArm === s.id ? 'Confirmer' : 'Retirer'}</button></div>`).join('') || '<div class="mut">Aucune pour l\'instant.</div>'}${h ? '<button class="btn" data-a="syLinkOpen" style="align-self:flex-start">Relier une banque</button>' : ''}</section>
<section><h2>Livrets synchronisés</h2>${L.length ? L.map(({ a, k }) => { const x = syStatus(a); return `<button class="row" data-a="openSaving" data-v="${k}" style="min-height:58px;gap:10px"><span class="sy-dot ${x.c}" aria-hidden="true"></span><span class="grow">${esc(a.name || (E.SAVING_TYPES[a.type] || {}).label || 'Livret')}<span class="sub">${x.t} · ${x.sub}</span></span><span class="mut" aria-hidden="true">›</span></button>`; }).join('') + `<button class="link" data-a="syAll" style="align-self:flex-start">${ui.syBusy ? 'Synchro en cours…' : 'Tout synchroniser'}</button>` : '<div class="mut">Aucun pour l\'instant. Reliez une banque, puis choisissez ses livrets.</div>'}</section>`;
}

/* actions (data-a) */
Object.assign(A, {
  ebSave: () => {
    if (demo) return; const app = ebForm.app.trim();
    if (!app) { ui.ebTest = 'Indiquez l\'identifiant de l\'application.'; return; }
    if (!ebForm.pem) { ui.ebTest = 'Choisissez le fichier .pem de l\'application.'; return; }
    let r = ''; try { r = String(BR.ebSet(app, ebForm.pem) || ''); } catch (e) { r = 'key'; }
    if (r === 'id') { ui.ebTest = 'Identifiant non reconnu.'; return; }
    if (r[0] !== '…') { ui.ebTest = 'Clé non reconnue : il faut le fichier .pem de l\'application.'; return; }
    ebHintC = r; ebForm = { app: '', pem: '', name: '' }; return A.ebTest();
  },
  ebTest: () => {
    ui.ebTest = 'busy'; render();
    eb('GET', '/application').then(x => { const j = JSON.parse(x), redir = (j.redirect_urls || [])[0] || '';
      S.sync = Object.assign({ ses: [] }, S.sync, { app: String(j.name || ''), redir: String(redir) }); save();
      ui.ebTest = redir ? 'ok' : 'Ajoutez une adresse de retour (redirect URL) à l\'application sur enablebanking.com.'; })
      .catch(e => { ui.ebTest = syErr(e); }).finally(render);
    return true;
  },
  ebReplace: () => { try { if (!demo) BR.ebClear(); } catch (e) {} ebHintC = ''; ui.ebTest = ''; },
  ebClear: () => { if (!ui.ebClearArm) { ui.ebClearArm = true; setTimeout(() => { ui.ebClearArm = false; render(); }, 4000); return; } ui.ebClearArm = false; try { if (!demo) BR.ebClear(); } catch (e) {} ebHintC = ''; ui.ebTest = ''; ui.flash = 'Clé supprimée de ce téléphone'; },
  syLinkOpen: v => {
    ui.sy = { step: 'bank', q: '', banks: null, for: v || '', pick: {}, busy: 'banks', err: '' }; ui.sheet = 'syLink';
    if (!ebHint()) return;
    eb('GET', '/aspsps?country=' + SY_COUNTRY + '&psu_type=personal').then(x => { const j = JSON.parse(x);
      ui.sy.banks = (j.aspsps || []).map(b => ({ name: String(b.name || ''), country: String(b.country || SY_COUNTRY), beta: !!b.beta, max: Number(b.maximum_consent_validity) || 0 })).filter(b => b.name).sort((a, b) => a.name.localeCompare(b.name, 'fr')); })
      .catch(e => { ui.sy.err = syErr(e); }).finally(() => { if (ui.sy) ui.sy.busy = ''; render(); });
  },
  syBack: () => { Object.assign(ui.sy, { step: 'bank', err: '', busy: '' }); },
  syBank: v => {
    const y = ui.sy, b = (y.banks || []).find(x => x.name === v); if (!b) return;
    const redir = (S.sync || {}).redir; if (!redir) { y.err = 'Testez d\'abord l\'application dans Réglages › Synchro bancaire : il faut son adresse de retour.'; return; }
    const until = Date.now() + Math.min(SY_CONSENT, b.max > 3600 ? b.max * 1000 - 36e5 : SY_CONSENT), state = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now();
    y.busy = 'auth'; y.err = ''; render();
    eb('POST', '/auth', { access: { valid_until: new Date(until).toISOString() }, aspsp: { name: b.name, country: b.country }, state, redirect_url: redir, psu_type: 'personal' })
      .then(x => { const u = String(JSON.parse(x).url || ''); if (!/^https:\/\//.test(u)) throw Object.assign(new Error('url'), { code: 422 }); Object.assign(y, { step: 'auth', bank: b, url: u, state, until: E.toDay(new Date(until).toISOString().slice(0, 10)) }); })
      .catch(e => { y.err = syErr(e); }).finally(() => { y.busy = ''; render(); });
    return true;
  },
  syGo: () => { const u = ui.sy && ui.sy.url; if (!u || !/^https:\/\//.test(u)) return; const a = document.createElement('a'); a.href = u; a.rel = 'noopener'; a.target = '_blank'; document.body.appendChild(a); a.click(); a.remove(); return true; },
  syCode: () => {
    const y = ui.sy, el = document.getElementById('sy-ret'), v = el ? el.value.trim() : ''; let code = '';
    if (/code=/.test(v)) { try { const p = new URL(v).searchParams; if (p.get('state') && p.get('state') !== y.state) { y.err = 'Cette adresse ne vient pas de cette demande : recommencez.'; return; } code = p.get('code') || ''; } catch (e) {} }
    else if (/[?&]error=/.test(v)) { y.err = 'La banque n\'a pas donné son accord.'; return; }
    else if (/^[\w-]{8,}$/.test(v)) code = v;
    if (!code) { y.err = 'Collez l\'adresse complète de la page affichée après l\'accord.'; return; }
    y.busy = 'code'; y.err = ''; render();
    eb('POST', '/sessions', { code }).then(x => {
      const j = JSON.parse(x), accts = E.ebAccounts(j), vu = j.access && j.access.valid_until, until = vu ? E.toDay(String(vu).slice(0, 10)) : y.until;
      const ses = { id: String(j.session_id || ''), bank: y.bank.name, country: y.bank.country, until, n: accts.length }; if (!ses.id) throw Object.assign(new Error('session'), { code: 422 });
      const N = E.copy(S); N.sync = Object.assign({ ses: [] }, N.sync); N.sync.ses = (N.sync.ses || []).filter(s => s.bank !== ses.bank).concat(ses); S = N; save();
      const pick = {}; accts.filter(c => c.savings).forEach(c => { pick[c.uid] = syGuess(ses.bank, c) || (y.for && !Object.values(pick).includes(y.for) ? y.for : ''); });
      Object.assign(y, { step: 'acc', accts, ses, pick });
    }).catch(e => { y.err = syErr(e); }).finally(() => { y.busy = ''; render(); });
    return true;
  },
  syLinkDo: () => {
    const y = ui.sy, N = E.copy(S), ids = [];
    y.accts.filter(c => y.pick[c.uid]).forEach(c => {
      const to = y.pick[c.uid], link = { p: 'eb', uid: c.uid, ses: y.ses.id, bank: y.ses.bank, name: c.name, iban: c.iban, until: y.ses.until, err: null };
      if (to === 'new') { const ty = E.syncGuessType(c.name), a = { id: 's' + Date.now() + ids.length, type: ty, bank: y.ses.bank, name: c.name || E.SAVING_TYPES[ty].label, start: { i: T(), v: 0 }, ops: [], rates: [], sync: Object.assign(link, { fresh: 1 }) }; rememberBank(N, a.bank); N.savings = (N.savings || []).concat(a); ids.push(a.id); return; }
      const a = (N.savings || []).find(x => x.id === to); if (!a) return;
      N.savings.forEach(x => { if (x !== a && x.sync && x.sync.uid === c.uid) delete x.sync.uid; });
      a.sync = Object.assign({}, a.sync, link); ids.push(a.id);
    });
    S = N; save(); ui.sheet = null; ui.sy = null; ui.flash = 'Synchro en cours…'; render();
    (async () => { let ok = 0; for (const id of ids) if (await syRun(id, true)) ok++; ui.flash = ok === ids.length ? (ok > 1 ? ok + ' livrets synchronisés' : 'Livret synchronisé') : 'Synchro en échec : voir la fiche du livret'; render(); })();
    return true;
  },
  syRun: v => { syRun(v).then(r => { ui.flash = r ? (r.add || r.match ? [r.add ? r.add + ' importée' + (r.add > 1 ? 's' : '') : '', r.match ? r.match + ' confirmée' + (r.match > 1 ? 's' : '') : ''].filter(Boolean).join(', ') : 'Rien de nouveau') : 'Synchro en échec'; render(); }); return true; },
  syAll: () => { if (ui.syBusy) return; (async () => { let ok = 0; const L = syLinked(); for (const { a } of L) if (await syRun(a.id, true)) ok++; ui.flash = ok + ' sur ' + L.length + ' synchronisé' + (ok > 1 ? 's' : ''); render(); })(); return true; },
  sySesDel: v => {
    if (ui.sySesArm !== v) { ui.sySesArm = v; setTimeout(() => { ui.sySesArm = ''; render(); }, 4000); return; }
    ui.sySesArm = ''; eb('DELETE', '/sessions/' + syEnc(v)).catch(() => {});
    const N = E.copy(S); N.sync.ses = (N.sync.ses || []).filter(s => s.id !== v); (N.savings || []).forEach(a => { if (a.sync && a.sync.ses === v) delete a.sync.uid; });
    commit(N, 'Banque retirée : ses opérations importées restent'); return true;
  }
});
/* changements (data-ch) */
Object.assign(CHG, {
  sync: (el, k) => { S.settings.sync = el.checked; if (!el.checked && ui.sub === 'sync') ui.sub = ''; save(); return render(); },
  'syPick:': (el, k) => { if (!ui.sy) return false; ui.sy.pick[k.slice(7)] = el.value; return render(); },
  ebPem: (el, k) => {
    const f = el.files && el.files[0]; if (!f) return false;
    if (f.size > 20000) { ui.ebTest = 'Fichier trop gros pour une clé .pem.'; return render(); }
    const r = new FileReader(); r.onload = () => { ebForm.pem = String(r.result || ''); ebForm.name = f.name; ui.ebTest = ''; render(); }; r.readAsText(f);
  }
});
