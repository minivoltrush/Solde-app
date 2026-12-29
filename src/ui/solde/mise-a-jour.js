/* Solde · mise à jour des soldes : soldes saisis, opérations passées ou reportées, prochaine paie.
   Dépend de : E.due, E.paydays, E.updGap, E.tripSeen ; l'enregistrement est E.update (calc/engine.js).
   Règle : une opération décochée est reportée au lendemain ; son retard ne s'affiche qu'après. Une dépense de voyage ou de projet se coche seule
   quand le solde tapé la montre (updAuto) ; un toucher a toujours le dernier mot.
   Carte à débit différé (cdOn) : les opérations d'abord ; aucun solde à saisir, l'app le calcule d'après ce qui est coché (updCalc). En taper un le
   vérifie. */
/* Garde-fou d'une mauvaise saisie : si le total saisi s'écarte de l'estimation de plus de 10 % (50 € au moins), compte tenu des
   opérations cochées, la feuille demande de confirmer avant d'enregistrer. Une faute de frappe ne finit plus en saisie « erreur » dans l'historique. */
function updCheck(f, bal) {
  if (cdOn() && !Object.keys(bal).length) return null;
  const { exp, typed, gap } = E.updGap(S, T(), cdOn() ? updCalc(f, bal) : bal, f.late, f.passed, true, sepAmt(f));
  if (Math.abs(gap) < Math.max(5000, Math.abs(exp) * .1)) return null;
  const B = S.banks.filter(b => bal[b.id] !== undefined && bal[b.id] !== b.balance).sort((x, y) => Math.abs(bal[y.id] - y.balance) - Math.abs(bal[x.id] - x.balance)).slice(0, 2).map(b => ({ id: b.id, n: b.name, was: b.balance, now: bal[b.id] }));
  return { exp, typed, gap, B };
}
/* la paie arrivée dans cette saisie : passée et pas décochée, ou à venir et cochée « déjà passée » (en avance : elle clôt le cycle) ;
   avec elle, la feuille demande la prochaine paie, la suivante */
const updPay = (f, list, t) => list.find(e => e.kind === 'paie' && (e.i <= t ? !f.late[e.id] : !!f.passed[e.id]));
const updKey = (f, bal) => JSON.stringify([bal, f.late, f.passed, sepAmt(f)]);
/* achat à part du quotidien, déjà dans les soldes saisis (une collection, par exemple) : montant en centimes, 0 sans */
const sepAmt = f => { const m = f.sep ? parse(String(f.sep.amount || '')) : NaN; return isFinite(m) && m > 0 ? Math.round(m) : 0; };
/* le lien discret (« ◇ Un achat à part ? »), ou sa ligne une fois ouvert */
const sepHTML = f => !f.sep ? '<button class="upd-sep" data-a="updSep">◇ Un achat à part ?</button>' : `<div class="upd-sep-on"><div class="upd-sep-h"><strong>◇ Achat à part du quotidien</strong><button class="link" data-a="updSep" data-v="off">Retirer</button></div><div class="mut">Déjà dans ces soldes. Compté comme une dépense exceptionnelle d'aujourd'hui : ni quotidien, ni écart, ni budget de la semaine.</div>${amountBox('sep-amt', f.sep.amount || '', 'data-in="sep" data-v="amount" aria-label="Montant de l\'achat à part"', 'slim')}<input class="in upd-sep-l" placeholder="Libellé (cartes, collection…)" value="${esc(f.sep.label || '')}" data-in="sep" data-v="label" aria-label="Libellé de l'achat à part"></div>`;
/* soldes tapés (centimes, par compte) ; error si un montant est illisible ou si rien n'est saisi */
function updBal(f) {
  const bal = {};
  for (const b of S.banks) { const raw = f.bal[b.id]; if (raw === undefined || raw === '') continue; const m = parse(raw); if (!isFinite(m)) return { error: 'Montant invalide pour ' + b.name + '.' }; bal[b.id] = m; }
  return Object.keys(bal).length || cdOn() ? { bal } : { error: 'Saisissez au moins un solde.' };
}
/* carte : tous les soldes, les tapés (bal) tels quels, les autres calculés d'après les opérations cochées */
const updCalc = (f, bal) => { const on = o => Object.keys(o).filter(k => o[k]); return E.cardBal(S, T(), bal, on(f.late), on(f.passed)).bal; };
/* l'état sur lequel la saisie s'enregistre, et ses opérations reportées ou passées en avance. Achat à part : une dépense exceptionnelle
   d'aujourd'hui, passée dans cette saisie (après une saisie du jour, posée au lendemain puis cochée passée) */
function updDraft(f) {
  const sm = sepAmt(f), passed = Object.keys(f.passed).filter(k => f.passed[k]), late = Object.keys(f.late).filter(k => f.late[k]); let st = S;
  if (sm) { const t = T(), id = 'x' + Date.now(); st = E.copy(S); st.extras = st.extras.concat({ id, i: t, amount: -sm, label: String(f.sep.label || '').trim() || 'Achat à part', dest: '' });
    if (t <= S.anchor) { st.over = Object.assign({}, st.over, { [id]: { i: S.anchor + 1, late: t, on: t } }); passed.push(id); } }
  return { st, sm, passed, late };
}
/* Ligne grise d'un compte, une fois son solde tapé : la variation et, si des opérations prévues sont comptées, la variation nette
   (sans elles) puis brute (tout ce qui a bougé).
   Même calcul que l'historique : E.update sur l'état que la saisie produirait, puis son historique, chainOf (opérations passées,
   virements, rentrées, salaire reconnu). Les opérations n'ont pas de compte : elles sont retirées du compte saisi qui a le plus bougé,
   comme dans l'inspection ; la somme des lignes est la variation réelle moins les opérations passées. */
function updNext(f, bal) {
  const d = updDraft(f), t = T(), m = f.np ? parse(f.np.amount) : NaN, i = f.np && f.np.date ? E.toDay(f.np.date) : NaN;
  const np = f.np && updPay(f, E.due(S, t), t) && m >= 0 && i > t ? { i, amount: m } : null;
  return chainOf(E.update(d.st, t, bal, d.late, d.passed, np, Date.now()));
}
function updOps(f, bal) {
  const C = updNext(f, bal), c = C[C.length - 1];
  return c && c.prev && !c.first && !c.err && !c.gap && !c.rec ? c.ops : 0;
}
/* par compte saisi : d (nouveau solde − avant) et, sur le compte qui a le plus bougé, hp (d − opérations passées) */
function updDiff(f) {
  const out = {}; if (!f || !f.bal) return out;
  if (cdOn()) { const C = updCalc(f, {}); S.banks.forEach(b => { const raw = f.bal[b.id], m = raw === undefined || raw === '' ? NaN : parse(raw); if (isFinite(m)) out[b.id] = { cd: m - (C[b.id] != null ? C[b.id] : b.balance) }; }); return out; }
  S.banks.forEach(b => { const raw = f.bal[b.id]; if (raw === undefined || raw === '') return; const m = parse(raw); if (isFinite(m)) out[b.id] = { d: m - b.balance }; });
  const B = updBal(f); if (B.error) return out;
  const ops = updOps(f, B.bal), tgt = ops ? S.banks.filter(b => out[b.id] && E.counted(b)).sort((x, y) => Math.abs(out[y.id].d) - Math.abs(out[x.id].d))[0] : null;
  if (tgt) out[tgt.id].hp = out[tgt.id].d - ops;
  return out;
}
const updDiffHTML = x => !x ? '' : x.cd != null ? x.cd ? `· <span class="${tone(x.cd)}">${money(Math.abs(x.cd))} de ${x.cd < 0 ? 'moins' : 'plus'}</span>` : '· <span class="up">c\'est le même</span>' : '· ' + (x.hp != null ? `<span class="upd-hp">${signed(x.hp)} net</span> · <span class="upd-hp ${tone(x.d)}">${signed(x.d)} brut</span>` : `<span class="${tone(x.d)}">${signed(x.d)}</span>`);
/* Dépenses de voyage ou de projet déjà faites : cochées quand les soldes tapés les montrent (E.tripSeen), sauf celles touchées à la main (f.hand) */
function updAuto(f) {
  const t = T(), L = E.tripBuy(S, t); if (!L.length) return L; const B = updBal(f), h = f.hand || {}, K = {};
  L.forEach(e => { if (h[e.id]) K[e.id] = e.i <= t ? !f.late[e.id] : !!f.passed[e.id]; });
  const seen = B.error ? {} : E.tripSeen(S, t, B.bal, f.late, f.passed, sepAmt(f), K);
  L.forEach(e => { if (h[e.id]) return; const on = !!seen[e.id]; if (e.i <= t) f.late[e.id] = !on; else f.passed[e.id] = on; });
  return L;
}
/* sous une dépense de projet : le projet, le jour d'achat, et où elle en est */
const updBuySub = (e, f, on) => { const tr = tripOf(e.trip); return `${tripIco(tr)} ${esc(tr ? tr.name : 'projet')}, ${dm(e.late != null ? e.late : e.i)} · ${on ? (f.hand || {})[e.id] ? 'déjà sur le compte' : '<span class="tr-s">vu dans votre solde</span>' : 'pas encore sur le compte'}`; };
/* une dépense à étaler qui attend (etaler.js) : son rappel, et si les soldes tapés la montrent */
const updEt = f => { if (cdOn() || !etWaits().length) return ''; const B = updBal(f); return etUpd(B.error ? null : updNext(f, B.bal)); };
const updLines = () => { if (ui.sheet !== 'update') return; const f = ui.form; updAuto(f).forEach(e => { const on = e.i <= T() ? !f.late[e.id] : !!f.passed[e.id], c = document.getElementById('uo-' + e.id), s = document.getElementById('us-' + e.id); if (c) c.checked = on; if (s) s.innerHTML = updBuySub(e, f, on); }); const D = updDiff(ui.form); S.banks.forEach(b => { const el = document.getElementById('d-' + b.id); if (el) el.innerHTML = updDiffHTML(D[b.id]); }); const et = document.getElementById('upd-et'); if (et) et.innerHTML = updEt(ui.form); };
function updChkHTML(c) {
  return `<div class="upd-chk" role="alert"><strong>Ce solde est-il le bon ?</strong>${c.B.map(b => `<div>${esc(b.n)} : <b>${money(b.now)}</b>, avant ${money(b.was)}.</div>`).join('')}<div class="mut">L'app attendait environ ${money(c.exp)} en tout ; avec ${c.B.length > 1 ? 'ces soldes' : 'ce solde'}, ${money(c.typed)} : ${money(Math.abs(c.gap))} de ${c.gap < 0 ? 'moins' : 'plus'}. Une faute de frappe resterait dans l'historique.</div>
<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><button class="btn" data-a="updFix">Corriger</button><button class="btn pri" data-a="updOk">Oui, c'est bien ça</button></div></div>`;
}
function updateSheet() {
  const f = ui.form, t = T(), buy = new Set(updAuto(f).map(e => e.id)), list = E.due(S, t).filter(e => e.kind !== 'move'), past = list.filter(e => e.i <= t && !buy.has(e.id)), bought = list.filter(e => buy.has(e.id)), soon = list.filter(e => e.i > t && !buy.has(e.id));
  const opRow = e => { const late = e.i <= t; const on = late ? !f.late[e.id] : !!f.passed[e.id]; return `<label class="row"><input type="checkbox" style="width:20px;height:20px;accent-color:#2236D9;flex:none" data-ch="${late ? 'late' : 'passed'}" id="uo-${esc(e.id)}" data-v="${esc(e.id)}" ${on ? 'checked' : ''}><span class="grow">${esc(e.label)}<span class="sub" id="us-${esc(e.id)}">${buy.has(e.id) ? updBuySub(e, f, on) : `${e.trip ? tripIco(tripOf(e.trip)) + ' ' : ''}prévu le ${dm(e.late != null ? e.late : e.i)}${e.late != null && t > e.late ? ` · <span class="late">${lateTxt(e, t)}</span>` : ''}${late ? '' : ', déjà passé ?'}${late && !on ? ' · reporté à demain' : ''}`}</span></span><span class="${tone(e.amount)}">${signed(e.amount)}</span></label>`; };
  const pay = updPay(f, list, t), nextP = pay ? E.paydays(S, t + 70).find(p => p.i > Math.max(t, pay.i)) : null;
  if (pay && !f.np) f.np = { date: E.iso(nextP.i), amount: plain(nextP.amount) };
  const W = S.banks.filter(isWallet), D = updDiff(f), CD = cdOn(), C = CD ? updCalc(f, {}) : null, was = b => CD && !isWallet(b) ? C[b.id] != null ? C[b.id] : b.balance : null;
  /* un compte : son nom, son solde d'avant, le champ du nouveau solde (le premier compte prend le clavier) */
  const balRow = (b, k, tag) => `<div style="padding:8px 0 4px;border-bottom:1px solid #E3E4E8"><div style="display:flex;justify-content:space-between;font-size:13.5px"><label for="u-${esc(b.id)}"><strong>${esc(b.name)}</strong>${tag}</label><span class="mut upd-was">${was(b) != null ? 'calculé ' + money(was(b)) : 'avant ' + money(b.balance)} <span id="d-${esc(b.id)}">${updDiffHTML(D[b.id])}</span></span></div><div style="display:flex;gap:8px;align-items:center">${amountBox('u-' + b.id, f.bal[b.id] || '', `data-in="bal" data-v="${esc(b.id)}"${k || f.cap || (CD && !f.see) ? '' : ' data-auto'}${was(b) != null ? ` placeholder="${plain(was(b))}"` : ''}`, 'slim')}<button class="btn" data-a="flip" data-v="u-${esc(b.id)}" aria-label="Solde négatif">±</button></div></div>`;
  const bals = S.banks.filter(b => !isWallet(b)).map((b, k) => balRow(b, k, '')).join('') +
    /* cartes prépayées : une pastille chacune, sur une seule ligne ; toucher ouvre son champ (facultatif) */
    (W.length ? `<div class="wl-chips">${W.map(b => { const m = f.bal[b.id] ? parse(f.bal[b.id]) : NaN, on = !!(f.wOpen || {})[b.id]; return `<button class="wl-chip${on ? ' on' : ''}" data-a="walletOpen" data-v="${esc(b.id)}" aria-expanded="${on}" aria-label="${esc(b.name)}, ${WALLET.l.toLowerCase()} : modifier le solde">${cardIco(16)}<span>${esc(b.name)}</span><strong>${money(isFinite(m) ? m : b.balance)}</strong>${b.out ? '<small>hors budget</small>' : ''}<span aria-hidden="true">✎</span></button>`; }).join('')}</div>${W.filter(b => (f.wOpen || {})[b.id]).map(b => balRow(b, 1, ` <span class="mut">· ${WALLET.l.toLowerCase()}${b.out ? ', hors budget' : ''}</span>`)).join('')}` : '');
  const ops = (bought.length ? `<strong style="font-size:15px;margin-top:6px">Voyages et projets</strong><div class="mut">Cochés tout seuls quand votre solde les montre.</div>${bought.map(opRow).join('')}` : '') +
    (past.length ? `<strong style="font-size:15px;margin-top:6px">Ces opérations sont-elles passées ?</strong><div class="mut">Les dates bancaires varient : décochez ce qui n'apparaît pas encore sur vos comptes.</div>${past.map(opRow).join('')}` : '') +
    (soon.length ? `<strong style="font-size:15px;margin-top:6px">Passées en avance ?</strong><div class="mut">Cochez ce qui est déjà débité ou reçu, pour ne pas le compter deux fois.</div>${soon.map(opRow).join('')}` : '');
  const np = (pay ? `<strong style="font-size:15px;margin-top:6px">Prochaine paie</strong><div class="mut">Même montant par défaut. Corrigez si besoin.</div>${amountBox('np-amt', f.np.amount, 'data-in="np" data-v="amount" aria-label="Montant de la prochaine paie"', 'plus slim', '+')}<label class="lab" for="np-date">Date<input id="np-date" class="in" type="date" min="${E.iso(t + 1)}" value="${esc(f.np.date)}" data-in="np" data-v="date"></label>` : '');
  const end = no => (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') + (f.chk ? updChkHTML(f.chk) : `<div class="upd-end">${no ? '<span></span>' : sepHTML(f)}<button class="btn pri end" data-a="saveUpdate">Enregistrer</button></div>`);
  if (CD) return head('Mettre à jour') + (f.cap ? capHTML(f) : `<div class="mut">${list.length ? 'Cochez ce qui est passé, puis enregistrez. Aucun solde à saisir.' : 'Aucune opération prévue à cocher.'}</div>`) + ops + np + `<strong style="font-size:15px;margin-top:6px">Vérifier le solde, si vous voulez</strong><div class="mut">Tapez celui de votre banque pour le comparer. Vide : l'app garde le sien.</div>` + bals + end(true);
  return head('Mettre à jour') + (f.cap ? capHTML(f) : `<div class="mut">Les soldes affichés par vos banques maintenant.</div>`) + bals + `<div id="upd-et" aria-live="polite">${updEt(f)}</div>` + ops + np + end();
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  walletOpen: v => { const o = ui.form.wOpen = ui.form.wOpen || {}; o[v] = !o[v]; if (o[v]) setTimeout(() => { const el = document.getElementById('u-' + v); if (el) el.focus(); }, 30); },
  openUpdate: v => { ui.form = Object.assign(nf(), { bal: {}, late: {}, passed: {}, hand: {}, see: v === 'solde' }); E.due(S, T()).forEach(e => { const ok = E.isOk(S, e.id); if (e.i === T() && !ok) ui.form.late[e.id] = true; if (e.i > T() && ok) ui.form.passed[e.id] = true; }); ui.sheet = 'update'; ui.flash = ''; },
  updSep: v => { if (v === 'off') { ui.form.sep = null; return; } ui.form.sep = { amount: '', label: '' }; setTimeout(() => { const el = document.getElementById('sep-amt'); if (el) el.focus(); }, 30); },
  updOk: () => { ui.form.okKey = ui.form.chkKey; ui.form.chk = null; return A.saveUpdate(); },
  updFix: () => { const c = ui.form.chk; ui.form.chk = null; const id = c && c.B[0] ? c.B[0].id : null; setTimeout(() => { const el = id && document.getElementById('u-' + id); if (el) { el.focus(); el.select(); } }, 30); },
  saveUpdate: () => {
    const f = ui.form, B = updBal(f); if (B.error) { f.error = B.error; return; } const bal = B.bal; updAuto(f);
    f.error = ''; const key = updKey(f, bal); if (f.okKey !== key) { const c = updCheck(f, bal); if (c) { f.chk = c; f.chkKey = key; return; } } f.chk = null;
    let np = null;
    if (f.np && updPay(f, E.due(S, T()), T())) { const m = parse(f.np.amount), i = f.np.date ? E.toDay(f.np.date) : NaN; if (!(m >= 0) || !(i > T())) { f.error = 'Vérifiez la prochaine paie.'; return; } np = { i, amount: m }; }
    const { st, sm, passed, late } = updDraft(f), CD = cdOn(), k = CD ? E.due(S, T()).filter(e => e.amount && (e.i <= T() ? !f.late[e.id] : !!f.passed[e.id])).length : 0;
    const say = CD && !Object.keys(bal).length ? k ? k + (k > 1 ? ' opérations validées' : ' opération validée') : 'Tout est à jour' : 'Soldes mis à jour';
    const wait = vgWait(); commit((CD ? E.cardUpdate : E.update)(st, T(), bal, late, passed, np, Date.now()), sm ? say + ', ' + money(sm) + ' à part' : say); dailyAfterUpdate(say); vgAfter(wait); return true;
  }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  late: (el, k) => { (ui.form.hand = ui.form.hand || {})[el.dataset.v] = true; ui.form.late[el.dataset.v] = !el.checked; return render(); },
  passed: (el, k) => { (ui.form.hand = ui.form.hand || {})[el.dataset.v] = true; ui.form.passed[el.dataset.v] = el.checked; if (/^pay@/.test(el.dataset.v) || cdOn()) return render(); updLines(); }
});
