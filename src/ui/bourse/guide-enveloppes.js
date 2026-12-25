/* Bourse · guide par enveloppe (PEA, compte-titres, PER) : création et modification d'un compte, règles de l'enveloppe.
   Dépend de : comptes (bourse/comptes.js), banques. */
/* ---------- Bourse : un guide par enveloppe (PEA, compte-titres, PER) ----------
   Les infos de l'enveloppe vivent dans S.invest.envs["PEA|Boursorama"] : ouverture, versements, retraite, courtier étranger. */
const BG = {
  'PEA': { col: '#E0A100', brokers: ['Boursorama', 'Bourse Direct', 'Fortuneo', 'Trade Republic', 'Saxo', 'Crédit Agricole', 'BNP Paribas', 'Société Générale'], intro: 'Actions et ETF européens, gains sans impôt sur le revenu après 5 ans.' },
  'Compte-titres': { col: '#0E8A9A', brokers: ['Trade Republic', 'Degiro', 'Saxo', 'Interactive Brokers', 'Bourse Direct', 'Boursorama', 'Fortuneo'], intro: 'Tout le monde entier, sans plafond, imposé chaque année.' },
  'PER': { col: '#C2428A', brokers: ['Linxea', 'Yomoni', 'Nalo', 'Ramify', 'Boursorama', 'Crédit Agricole', 'BNP Paribas', 'Société Générale'], intro: 'Épargne retraite : versements déductibles, argent bloqué jusqu\'à la retraite.' }
};
const ABROAD = ['Trade Republic', 'Degiro', 'Saxo', 'Interactive Brokers'];
const PEA_CAP = 15000000;
function openBg(env, bank) {
  if (env === 'Assurance vie') { const k = (S.savings || []).findIndex(a => a.type === 'av' && (!bank || a.bank === bank)); openAv(k >= 0 ? k : null); return; }
  const m = env ? envMeta(env, bank) : null;
  ui.bg = { net: m ? netDep(m.id) : 0, accId: m ? m.id : null, step: env ? 'who' : 'kind', env: env || '', bank: bank || '', old: env ? envKey(env, bank) : null, open: m && m.open ? E.iso(m.open) : E.iso(T()), dep: m && m.dep ? plain(m.dep) : '', depY: m && m.depY ? plain(m.depY) : '', retire: m && m.retire ? String(m.retire) : '', abroad: m ? !!m.abroad : null, attach: true, fee: m && m.fee ? plain(m.fee) : '' };
  ui.sheet = null;
}
function bgFacts(W) {
  const od = W.open ? E.toDay(W.open) : T(), dep = Math.max(parse(W.dep || '') || 0, Math.round((W.net || 0) * 100));
  if (W.env === 'PEA') { const p = Math.min(1, dep / PEA_CAP);
    return `${envClock(od, 5, W.step !== 'done', 'Plan de plus de 5 ans.', 'Plus de 5 ans le', ' Ensuite, vos gains sortent sans impôt sur le revenu, seuls les prélèvements sociaux restent dus, et un retrait ne ferme plus le plan.', ' Vos gains sortent sans impôt sur le revenu (seuls les prélèvements sociaux restent dus), et un retrait ne ferme pas le plan.')}
${dep ? `<div style="margin-top:16px"><div style="display:flex;justify-content:space-between;font-size:13px"><span>Versé ${money(dep)}</span><span class="mut">plafond 150 000 €</span></div><div style="height:12px;border-radius:6px;background:#E3E4E8;margin-top:6px;overflow:hidden"><span style="display:block;height:100%;width:${(p * 100).toFixed(1)}%;background:repeating-linear-gradient(90deg,#E0A100 0 10px,#C98C00 10px 12px)"></span></div><div class="mut" style="font-size:12.5px;margin-top:4px">Encore ${money(Math.max(0, PEA_CAP - dep))} de versements possibles. Les gains, eux, n'ont pas de plafond.</div></div>` : ''}`; }
  if (W.env === 'PER') { const ry = Number(W.retire) || 0, left = ry ? ry - YEAR() : 0;
    return `${ry ? `<div style="display:flex;align-items:baseline;gap:10px"><span class="num" style="font-size:${W.step === 'done' ? 30 : 56}px;line-height:1">${Math.max(0, left)}</span><span>an${left > 1 ? 's' : ''} avant la retraite, en ${ry}</span></div><div style="display:flex;gap:3px;margin:10px 0 2px">${[...Array(Math.min(45, Math.max(1, left)))].map(() => '<span style="flex:1;height:18px;border-radius:2px;background:#C2428A;opacity:.85"></span>').join('')}</div><div class="mut" style="font-size:12px">un trait par année encore bloquée</div>` : ''}
<div style="font-size:14px;line-height:1.45;margin-top:10px">Versements déduits de votre revenu imposable, dans la limite d'environ 10 % de vos revenus professionnels. Argent bloqué jusqu'à la retraite, sauf achat de la résidence principale et accidents de la vie. Sortie en capital, en rente ou les deux.</div>
${parse(W.depY || '') > 0 ? `<div class="row" style="min-height:44px"><span class="grow">Versé en ${YEAR()}<span class="sub">à reporter sur la déclaration de revenus au printemps</span></span><strong>${money(parse(W.depY))}</strong></div>` : ''}`; }
  return `<div style="font-size:14px;line-height:1.45">Dividendes et plus-values imposés au prélèvement forfaitaire unique, l'année où vous les touchez. Une moins-value s'impute sur les plus-values des 10 années suivantes.</div>
${W.abroad ? `<div class="warn" style="margin-top:10px">Courtier étranger : vérifiez qu'il fournit un imprimé fiscal (IFU) français. Sinon, déclarez le compte chaque année (formulaire 3916) et vos dividendes et plus-values vous-même.</div>` : `<div class="mut" style="margin-top:10px;font-size:13px">Courtier français : il envoie l'IFU et votre déclaration est préremplie.</div>`}`;
}
function bgHTML() {
  const W = ui.bg; if (!W) return '';
  const steps = W.env === 'Compte-titres' ? ['kind', 'who', 'open', 'done'] : ['kind', 'who', 'open', 'money', 'done'], si = steps.indexOf(W.step), G = BG[W.env] || {}, col = G.col || '#101114';
  const rail = `<div class="wz-rail" aria-hidden="true">${steps.map((_, n) => `<span class="${n === si ? 'cur' : n < si ? 'ok' : ''}"></span>`).join('')}</div>`;
  const foot = (next, label) => `<div class="wz-foot" style="display:flex;gap:8px">${si ? '<button class="btn" data-a="bgPrev" style="min-width:48px" aria-label="Précédent">‹</button>' : ''}<button class="btn pri" style="flex:1" data-a="${next}">${label || 'Suivant'}</button></div>`;
  const tag = `<i style="display:inline-block;width:14px;height:14px;border-radius:3px;background:${col};margin-right:8px"></i>`;
  let body = '';
  if (W.step === 'kind') body = `${rail}<h1 style="margin:16px 0 6px">Quel compte ?</h1><p class="mut" style="margin:0 0 12px;font-size:14.5px">Chaque enveloppe a ses règles. Le guide les applique pour vous.</p>
<div style="display:flex;flex-direction:column;gap:8px">${[...Object.keys(BG), 'Assurance vie'].map(e => `<button class="wz-opt${W.env === e ? ' on' : ''}" data-a="bgKind" data-v="${e}" style="border-left:6px solid ${ENVCOL[e]}"><span>${esc(envName(e))}</span><span class="mut" style="font:400 13px Archivo,sans-serif">${e === 'Assurance vie' ? 'Fonds € garanti et unités de compte, fiscalité douce après 8 ans.' : BG[e].intro}</span></button>`).join('')}</div>`;
  else if (W.step === 'who') body = `${rail}<h1 style="margin:16px 0 6px">${tag}${esc(envName(W.env))}</h1><h2>Chez qui ?</h2><div class="wz-opts">${G.brokers.map(b => `<button class="wz-opt${W.bank === b ? ' on' : ''}" data-a="bgSet" data-k="bank" data-v="${esc(b)}" style="flex-direction:row;align-items:center;gap:10px">${bankBadge(b, 26)}<span>${esc(b)}</span></button>`).join('')}</div>
<label class="lab" for="bg-bank" style="margin-top:10px">Autre<input id="bg-bank" class="in" value="${G.brokers.includes(W.bank) ? '' : esc(W.bank)}" data-in="bg" data-v="bank" placeholder="banque ou courtier"></label>${foot('bgNext')}`;
  else if (W.step === 'open') body = `${rail}<h1 style="margin:16px 0 6px">${tag}Ouvert le</h1><p class="mut" style="margin:0 0 12px;font-size:14.5px">${W.env === 'PEA' ? 'La date du premier versement : elle lance le compte à rebours des 5 ans.' : W.env === 'PER' ? 'Sur votre relevé ou votre contrat.' : 'À peu près suffit.'}</p>
<input id="bg-open" class="in" type="date" max="${E.iso(T())}" value="${esc(W.open)}" data-ch="bgOpen" style="text-align:left;font-size:18px">
${W.env === 'PER' ? `<label class="row" style="min-height:52px;gap:10px;margin-top:10px"><span class="grow">Retraite prévue en</span><input id="bg-ret" class="in" inputmode="numeric" placeholder="${YEAR() + 35}" value="${esc(W.retire)}" data-ch="bgRetire" style="flex:0 0 90px"></label>` : ''}
<label class="row" style="min-height:52px;gap:10px;margin-top:10px"><span class="grow">Frais de tenue de compte<span class="sub">par an, droits de garde compris (0 chez beaucoup de courtiers en ligne)</span></span><input id="bg-fee" class="in" inputmode="decimal" placeholder="0" value="${esc(W.fee || '')}" data-in="bg" data-v="fee" style="flex:0 0 80px"><span class="mut">€</span></label>
${W.env === 'Compte-titres' ? `<label class="row" style="margin-top:10px"><span class="grow">Courtier à l'étranger<span class="sub">siège hors de France</span></span><input class="sw" type="checkbox" role="switch" data-ch="bgAbroad" ${W.abroad ? 'checked' : ''}></label>` : ''}
<div style="margin-top:22px">${W.env === 'Compte-titres' ? '' : W.env === 'PEA' ? envClock(W.open ? E.toDay(W.open) : T(), 5, true, 'Plan de plus de 5 ans.', 'Plus de 5 ans le', ' Ensuite, gains sans impôt sur le revenu.', ' Gains sans impôt sur le revenu.') : ''}</div>${foot('bgNext')}`;
  else if (W.step === 'money') body = W.env === 'PEA' ? `${rail}<h1 style="margin:16px 0 6px">${tag}Versements</h1><p class="mut" style="margin:0;font-size:14.5px">Le total versé depuis l'ouverture, liquidités comprises. ${W.net > 0 ? `D'après vos ordres : ${fmt(Math.round(W.net * 100))}. Laissez vide si c'est tout.` : 'Il compte pour le plafond de 150 000 €.'}</p>
<label class="amount" for="bg-dep" style="margin-top:18px;flex:none"><input id="bg-dep" inputmode="decimal" placeholder="0,00" value="${esc(W.dep)}" data-in="bg" data-v="dep" style="flex:1;min-width:0;border:0;background:none;font:750 56px Archivo,sans-serif;font-stretch:66%;outline:none;padding:0;color:#101114"><span class="num" style="font-size:28px">€</span></label>${foot('bgNext')}`
    : `${rail}<h1 style="margin:16px 0 6px">${tag}Versé en ${YEAR()}</h1><p class="mut" style="margin:0;font-size:14.5px">Ce que vous avez versé cette année : c'est le montant à déduire de vos revenus.</p>
<label class="amount" for="bg-depy" style="margin-top:18px;flex:none"><input id="bg-depy" inputmode="decimal" placeholder="0,00" value="${esc(W.depY)}" data-in="bg" data-v="depY" style="flex:1;min-width:0;border:0;background:none;font:750 56px Archivo,sans-serif;font-stretch:66%;outline:none;padding:0;color:#101114"><span class="num" style="font-size:28px">€</span></label>${foot('bgNext')}`;
  else { const loose = S.invest.holdings.filter(h => envOf(h) === W.env && !h.bank && !h.avId).length, mine = S.invest.holdings.filter(h => envOf(h) === W.env && (h.bank || '') === W.bank).length;
    body = `${rail}<div style="display:flex;align-items:center;gap:10px;margin-top:16px">${bankBadge(W.bank, 30)}<div><div class="mut" style="font-size:13px">${esc(W.bank)}</div><h1 style="margin:0">${esc(envName(W.env))}</h1></div></div>
<div style="height:4px;background:${col};border-radius:2px;margin:12px 0 16px"></div>${bgFacts(W)}
${loose ? `<label class="row" style="margin-top:10px"><span class="grow">Rattacher ${loose} ligne${loose > 1 ? 's' : ''} ${esc(envName(W.env))} sans courtier<span class="sub">à ${esc(W.bank)}</span></span><input class="sw" type="checkbox" role="switch" data-ch="bgAttach" ${W.attach ? 'checked' : ''}></label>` : ''}
<div class="mut" style="font-size:13px;margin-top:10px">${mine ? `${mine} ligne${mine > 1 ? 's' : ''} déjà dans ce compte.` : 'Ensuite, ajoutez vos ETF et actions : ils seront rangés dans ce compte.'}</div>
<div class="wz-foot" style="display:flex;flex-wrap:wrap;gap:8px"><button class="btn" style="flex:1 1 100%" data-a="bgSave" data-v="add">Enregistrer et ajouter une ligne</button><button class="btn" data-a="bgPrev" style="min-width:48px" aria-label="Précédent">‹</button><button class="btn pri" style="flex:1" data-a="bgSave">Enregistrer</button></div>`; }
  return `<div id="wiz" style="${ui.wizSeen ? 'animation:none' : ''}" role="dialog" aria-modal="true" aria-label="Guide ${esc(envName(W.env) || 'Bourse')}"><div style="display:flex;justify-content:space-between;align-items:center;min-height:40px"><span class="mut" style="font-size:13px">${W.env ? esc(envName(W.env)) : 'Nouveau compte'}</span><button class="link" data-a="bgClose">Fermer</button></div><div class="wz-body">${body}${W.error ? `<div class="warn" style="margin-top:10px">${esc(W.error)}</div>` : ''}</div></div>`;
}
/* Ligne sous l'en-tête d'un compte dans la liste Bourse */
function envSub(e, b) {
  const m = envMeta(e, b); if (!m) return '';
  if (e === 'PEA' && m.open) { const y = (T() - m.open) / 365.25, dp = depOf(m); return y >= 5 ? 'plus de 5 ans' + (dp ? ' · ' + money(dp) + ' versés' : '') : '5 ans le ' + dm(E.toDay(E.iso(m.open).replace(/^\d{4}/, x => String(Number(x) + 5)))) + ' ' + (E.parts(m.open).y + 5) + (dp ? ' · ' + money(dp) + ' versés sur 150 000 €' : ''); }
  if (e === 'PER' && m.retire) return 'bloqué jusqu\'en ' + m.retire;
  if (e === 'Compte-titres') return m.abroad ? 'courtier étranger · formulaire 3916' : 'IFU fourni';
  return '';
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  bgOpenNew: () => { openBg(null); },
  bgEdit: (v, el) => { openBg(v, el.dataset.k || ''); },
  bgKind: v => { if (v === 'Assurance vie') { ui.bg = null; openAv(null); return; } const W = ui.bg; W.env = v; if (!BG[v].brokers.includes(W.bank)) W.bank = ''; W.step = 'who'; W.error = ''; },
  bgSet: (v, el) => { ui.bg[el.dataset.k] = v; if (el.dataset.k === 'bank' && ui.bg.abroad == null) ui.bg.abroad = ABROAD.includes(v); },
  bgClose: () => { ui.bg = null; },
  bgPrev: () => { const W = ui.bg, st = W.env === 'Compte-titres' ? ['kind', 'who', 'open', 'done'] : ['kind', 'who', 'open', 'money', 'done']; W.error = ''; W.step = st[Math.max(0, st.indexOf(W.step) - 1)]; },
  bgNext: () => {
    const W = ui.bg, st = W.env === 'Compte-titres' ? ['kind', 'who', 'open', 'done'] : ['kind', 'who', 'open', 'money', 'done']; W.error = '';
    if (W.step === 'who') { if (!String(W.bank).trim()) { W.error = 'Choisissez ou tapez le courtier.'; return; } if (W.abroad == null) W.abroad = ABROAD.includes(W.bank.trim()); }
    if (W.step === 'open' && (!W.open || E.toDay(W.open) > T())) { W.error = 'Indiquez une date passée.'; return; }
    if (W.step === 'open' && W.env === 'PER' && W.retire && !(Number(W.retire) > YEAR() - 1 && Number(W.retire) < YEAR() + 60)) { W.error = 'Année de retraite invalide.'; return; }
    if (W.step === 'money' && W.env === 'PEA' && parse(W.dep || '0') > PEA_CAP) { W.error = 'Un PEA est plafonné à 150 000 € de versements.'; return; }
    W.step = st[st.indexOf(W.step) + 1];
  },
  bgSave: v => {
    const W = ui.bg, n = E.copy(S), bank = String(W.bank).trim(), A = n.invest.accounts = n.invest.accounts || [];
    let a = W.accId && A.find(x => x.id === W.accId); if (!a) a = A.find(x => x.env === W.env && (x.bank || '') === bank);
    if (!a) { a = { id: 'a' + Date.now().toString(36) }; A.push(a); }
    Object.assign(a, { env: W.env, bank, open: E.toDay(W.open), dep: W.env === 'PEA' ? parse(W.dep || '') || 0 : 0, depY: W.env === 'PER' ? parse(W.depY || '') || 0 : 0, y: YEAR(), retire: W.env === 'PER' ? Number(W.retire) || 0 : 0, abroad: W.env === 'Compte-titres' ? !!W.abroad : false, fee: parse(W.fee || '') > 0 ? parse(W.fee) : 0 });
    if (W.attach) n.invest.holdings.forEach(h => { if (envOf(h) === W.env && !h.bank && !h.avId) h.acc = a.id; });
    rememberBank(n, bank); ui.bg = null; ui.tab = 'invest';
    commit(n, envName(W.env) + ' enregistré');
    if (v === 'add') { ui.form = Object.assign(nf(), { env: W.env, bank }); ui.preEnv = { env: W.env, bank }; ui.search = { q: '', results: [], busy: false, error: '' }; ui.sheet = 'holding'; }
  }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  bgOpen: (el, k) => { ui.bg.open = el.value; return render(); },
  bgRetire: (el, k) => { ui.bg.retire = el.value.replace(/\D/g, ''); return render(); },
  bgAbroad: (el, k) => { ui.bg.abroad = el.checked; return; },
  bgAttach: (el, k) => { ui.bg.attach = el.checked; return; }
});
