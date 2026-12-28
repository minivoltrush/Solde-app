/* Épargne · assurance vie : guide plein écran (fonds €, unités de compte, horloge des 8 ans).
   Dépend de : lignes de Bourse (unités de compte), comptes. */
/* ---------- assurance vie : guide plein écran (fonds € + unités de compte) ----------
   Le fonds € devient une épargne (intérêts au jour près). Chaque UC devient une ligne de Bourse, enveloppe « Assurance vie »,
   reliée au contrat (avId), valorisée à la main comme un titre non coté. */
const AV_INS = ['Linxea', 'Lucya Cardif', 'Boursorama Vie', 'Fortuneo Vie', 'Placement-direct', 'Yomoni', 'Nalo', 'Ramify', 'Crédit Agricole', 'BNP Paribas', 'Société Générale', 'LCL', "Caisse d'Épargne", 'Crédit Mutuel'];
const AV_GOLD = '#E0A100', AV_UC = '#2236D9';
function avUcOf(id) { return S.invest.holdings.map((h, k) => ({ h, k })).filter(x => x.h.avId === id); }
/* une unité de compte vaut son prix saisi, ou son dernier cours si elle est cotée (comme avUcAt) */
function ucVal(h) { const q = (S.invest.cache || {})[h.sym]; return Math.round(E.position(h, T()).qty * (h.unlisted ? h.unlisted.price : q ? q.price * (fx(q.cur) || 1) : 0) * 100); }
/* unités de compte d'un contrat au jour d, au prix d'aujourd'hui (centimes) ; 0 pour un autre livret */
const avUcAt = (a, d) => a.type !== 'av' ? 0 : avUcOf(a.id).reduce((s, z) => { const q = (S.invest.cache || {})[z.h.sym], fk = q ? fx(q.cur) || 1 : 1, pr = z.h.unlisted ? z.h.unlisted.price : q ? q.price : 0; return s + Math.round(E.position(z.h, d).qty * pr * fk * 100); }, 0);
function openAv(k) {
  ui.search = { q: '', results: [], busy: false, error: '' };
  const a = k != null ? S.savings[k] : null;
  ui.av = a ? { k, fee: a.av && a.av.fee ? num(a.av.fee, 2) : '', step: 'who', bank: a.bank || '', contract: a.name || '', open: E.iso((a.av && a.av.open) || a.start.i), euro: plain(E.savingAt(a, T())), rate: (() => { const r = (a.rates || []).slice(-1)[0]; return r ? num(r.r) : ''; })(),
      uc: avUcOf(a.id).map(({ h }) => h.unlisted ? { sym: h.sym, name: h.name, inv: plain(Math.round((E.position(h, T()).cost || h.pru * h.qty) * 100)), val: plain(ucVal(h)) } : { sym: h.sym, name: h.name, quoted: true, inv: plain(Math.round((E.position(h, T()).cost || h.pru * h.qty) * 100)), qty: String(E.position(h, T()).qty || h.qty).replace('.', ',') }) }
    : { step: 'who', bank: '', contract: '', open: E.iso(T()), euro: '', rate: '', uc: [], fee: '' };
  ui.sheet = null;
}
/* Horloge des 8 ans : un segment par année, le dernier se remplit au fil des jours */
function avClock(open, big) { return envClock(open, 8, big, 'Contrat majeur.', 'Majeur le', ' Ensuite, 4 600 € de gains par an retirés sans impôt sur le revenu (9 200 € pour un couple).', ' Chaque année, 4 600 € de gains retirés sans impôt sur le revenu (9 200 € pour un couple).'); }
function envClock(open, N, big, doneT, dueT, dueTail, doneTail) {
  const t = T(), yrs = Math.max(0, (t - open) / 365.25), R = big ? 64 : 34, W = big ? 10 : 6, S0 = R + W, C = 2 * Math.PI * R, seg = C / N, gap = big ? 5 : 3.5;
  const arcs = [...Array(N)].map((_, n) => { const f = Math.max(0, Math.min(1, yrs - n)), len = seg - gap;
    return `<circle cx="${S0}" cy="${S0}" r="${R}" fill="none" stroke="#E3E4E8" stroke-width="${W}" stroke-dasharray="${len.toFixed(1)} ${(C - len).toFixed(1)}" stroke-dashoffset="${(-n * seg).toFixed(1)}"/>` +
      (f > 0 ? `<circle cx="${S0}" cy="${S0}" r="${R}" fill="none" stroke="${yrs >= N ? '#0F7A36' : '#101114'}" stroke-width="${W}" stroke-dasharray="${(len * f).toFixed(1)} ${(C - len * f).toFixed(1)}" stroke-dashoffset="${(-n * seg).toFixed(1)}"/>` : ''); }).join('');
  const y8 = E.toDay(E.iso(open).replace(/^\d{4}/, m => String(Number(m) + N))), full = Math.floor(yrs), mo = Math.floor((yrs - full) * 12);
  const age = full ? `${full} an${full > 1 ? 's' : ''}${mo ? ' ' + mo + ' m' : ''}` : `${mo} mois`;
  return `<div style="display:flex;align-items:center;gap:${big ? 18 : 12}px"><svg width="${2 * S0}" height="${2 * S0}" viewBox="0 0 ${2 * S0} ${2 * S0}" style="transform:rotate(-90deg);flex:none" aria-hidden="true">${arcs}</svg>
<div style="margin-left:${-(2 * S0 + (big ? 18 : 12))}px;width:${2 * S0}px;text-align:center;flex:none"><div class="num" style="font-size:${big ? 30 : 15}px;line-height:1">${yrs >= N ? N + '+' : age}</div>${big ? `<div class="mut" style="font-size:11.5px">sur ${N} ans</div>` : ''}</div>
<div style="font-size:${big ? 14.5 : 13}px;line-height:1.4">${yrs >= N ? `<strong style="color:#0F7A36">${doneT}</strong>${doneTail}` : `<strong>${dueT} ${dm(y8)} ${E.parts(y8).y}.</strong>${dueTail}`}</div></div>`;
}
function ucQuoteVal(sym, qty) { const q = S.invest.cache[sym]; return q && q.price && (!q.cur || q.cur === 'EUR') ? Math.round(q.price * qty * 100) : null; }
function avLines(W) { return W.uc.map(u => { const inv = parse(u.inv || ''), name = String(u.name || '').trim();
  if (u.quoted) { const qty = dec(u.qty || ''), qv = qty > 0 ? ucQuoteVal(u.sym, qty) : null; return { name, inv, qty, sym: u.sym, quoted: true, val: qv != null ? qv : inv, est: qv == null }; }
  return { name, inv, val: u.val !== '' && u.val != null ? parse(u.val) : inv, sym: u.sym }; }).filter(u => u.name && u.inv > 0 && (!u.quoted || u.qty > 0)); }
function avTotals(W) { const e = parse(W.euro || '') || 0, L = avLines(W), uc = L.reduce((t, u) => t + (isFinite(u.val) ? u.val : u.inv), 0), inv = L.reduce((t, u) => t + u.inv, 0); return { e, uc, inv, tot: e + uc, L }; }
function avSplit(e, uc) { const tot = e + uc; if (!(tot > 0)) return ''; const pe = Math.round(e / tot * 100);
  return `<div style="display:flex;height:14px;border-radius:7px;overflow:hidden;margin:10px 0 6px;gap:2px">${e > 0 ? `<span style="flex:${e};background:${AV_GOLD}"></span>` : ''}${uc > 0 ? `<span style="flex:${uc};background:repeating-linear-gradient(135deg,${AV_UC} 0 6px,#3D50E6 6px 9px)"></span>` : ''}</div>
<div style="display:flex;justify-content:space-between;font-size:13px"><span><i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${AV_GOLD};margin-right:6px"></i>Fonds € ${pe} %</span><span>Unités de compte ${100 - pe} %<i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${AV_UC};margin-left:6px"></i></span></div>`; }
function avLive() { const W = ui.av; if (!W) return; const el = document.getElementById('av-live'); if (el) { const x = avTotals(W); el.innerHTML = avSplit(x.e, x.uc) + (x.tot > 0 ? `<div class="mut" style="margin-top:6px">Total <strong style="color:#101114">${fmt(x.tot)}</strong></div>` : ''); } }
function avHTML() {
  const W = ui.av; if (!W) return '';
  const steps = ['who', 'open', 'euro', 'uc', 'done'], si = steps.indexOf(W.step), x = avTotals(W), od = W.open ? E.toDay(W.open) : T();
  const rail = `<div class="wz-rail" aria-hidden="true">${steps.map((_, n) => `<span class="${n === si ? 'cur' : n < si ? 'ok' : ''}"></span>`).join('')}</div>`;
  const foot = (next, label) => `<div class="wz-foot" style="display:flex;gap:8px">${si ? '<button class="btn" data-a="avPrev" style="min-width:48px" aria-label="Précédent">‹</button>' : ''}<button class="btn pri" style="flex:1" data-a="${next}">${label || 'Suivant'}</button></div>`;
  let body = '';
  if (W.step === 'who') body = `${rail}<h1 style="margin:16px 0 6px">Assurance vie</h1><p class="mut" style="margin:0 0 12px;font-size:14.5px;line-height:1.45">Le contrat, sa date d'ouverture, le fonds € puis vos unités de compte. Deux minutes, relevé en main.</p>
<h2>Chez qui ?</h2><div class="wz-opts">${AV_INS.map(b => `<button class="wz-opt${W.bank === b ? ' on' : ''}" data-a="avSet" data-k="bank" data-v="${esc(b)}" style="flex-direction:row;align-items:center;gap:10px">${bankBadge(b, 26)}<span>${esc(b)}</span></button>`).join('')}</div>
<label class="lab" for="av-bank" style="margin-top:10px">Autre<input id="av-bank" class="in" value="${AV_INS.includes(W.bank) ? '' : esc(W.bank)}" data-in="av" data-v="bank" placeholder="banque ou courtier"></label>
<label class="lab" for="av-ct">Nom du contrat (facultatif)<input id="av-ct" class="in" value="${esc(W.contract)}" data-in="av" data-v="contract" placeholder="ex. Lucya Cardif Vie"></label>${foot('avNext')}`;
  else if (W.step === 'open') body = `${rail}<h1 style="margin:16px 0 6px">Ouvert le</h1><p class="mut" style="margin:0 0 12px;font-size:14.5px">La date du premier versement, sur vos relevés. C'est elle qui lance l'horloge fiscale.</p>
<input id="av-open" class="in" type="date" max="${E.iso(T())}" value="${esc(W.open)}" data-ch="avOpen" style="text-align:left;font-size:18px">
<div style="margin-top:22px">${avClock(od, true)}</div>${foot('avNext')}`;
  else if (W.step === 'euro') body = `${rail}<h1 style="margin:16px 0 6px"><i style="display:inline-block;width:14px;height:14px;border-radius:3px;background:${AV_GOLD};margin-right:8px"></i>Fonds €</h1><p class="mut" style="margin:0;font-size:14.5px">Capital garanti, intérêts crédités chaque année. Laissez 0 si tout est en unités de compte.</p>
<label class="amount" for="av-e" style="margin-top:18px;flex:none"><input id="av-e" inputmode="decimal" placeholder="0,00" value="${esc(W.euro)}" data-in="av" data-v="euro" style="flex:1;min-width:0;border:0;background:none;font:750 56px Archivo,sans-serif;font-stretch:66%;outline:none;padding:0;color:#101114"><span class="num" style="font-size:28px">€</span></label>
<label class="row" style="min-height:52px;gap:10px;margin-top:6px"><span class="grow">Rendement net de l'an dernier<span class="sub">frais de gestion déduits, sur le relevé annuel</span></span><input id="av-r" class="in" inputmode="decimal" placeholder="2,5" value="${esc(W.rate)}" data-in="av" data-v="rate" style="flex:0 0 80px"><span class="mut">%</span></label>${foot('avNext')}`;
  else if (W.step === 'uc') { const sr = ui.search || { q: '', results: [] };
    body = `${rail}<h1 style="margin:16px 0 6px"><i style="display:inline-block;width:14px;height:14px;border-radius:3px;background:${AV_UC};margin-right:8px"></i>Unités de compte</h1><p class="mut" style="margin:0 0 10px;font-size:14.5px">Fonds, ETF, SCPI… sans garantie, ça monte et ça descend. Cherchez vos supports par nom ou ISIN : leur cours sera suivi.</p>
<div style="display:flex;gap:8px"><input id="q" class="in" value="${esc(sr.q)}" data-in="q" enterkeyhint="search" placeholder="ISIN ou nom, ex. LU1681043599" style="flex:1;text-align:left" aria-label="Chercher un support"><button class="btn" data-a="search">${sr.busy ? '…' : 'Chercher'}</button></div>
${sr.error ? `<div class="warn" style="margin-top:6px">${esc(sr.error)}</div>` : ''}${(sr.results || []).map(r => `<button class="row" data-a="avPickUc" data-v="${esc(r.sym)}" data-n="${esc(r.name)}" style="min-height:48px"><span class="grow">${esc(r.name)}<span class="sub">${esc(r.sym)} · ${esc(r.type)} · ${esc(r.ex)}</span></span><span class="link">Ajouter</span></button>`).join('')}
<div style="margin-top:10px">${W.uc.map((u, k) => u.quoted ? `<div style="border-bottom:1px solid #E3E4E8;padding:8px 0"><div style="display:flex;gap:8px;align-items:center"><span class="grow" style="font-weight:650">${esc(u.name)}<span class="sub">${esc(u.sym)} · cours suivi</span></span><button class="link" data-a="avDelUc" data-v="${k}" aria-label="Retirer" style="text-decoration:none;font-size:20px">×</button></div>
<div style="display:flex;gap:8px;margin-top:6px"><label class="lab" style="flex:1;font-size:12px">Versé (€)<input id="av-i${k}" class="in" inputmode="decimal" placeholder="0" value="${esc(u.inv)}" data-in="av" data-v="uc:${k}:inv"></label><label class="lab" style="flex:1;font-size:12px">Nombre de parts<input id="av-q${k}" class="in" inputmode="decimal" placeholder="sur le relevé" value="${esc(u.qty || '')}" data-in="av" data-v="uc:${k}:qty"></label></div></div>`
  : `<div style="border-bottom:1px solid #E3E4E8;padding:8px 0"><div style="display:flex;gap:8px;align-items:center"><input id="av-n${k}" class="in" value="${esc(u.name)}" data-in="av" data-v="uc:${k}:name" placeholder="nom du support" style="flex:1;text-align:left" aria-label="Nom"><button class="link" data-a="avDelUc" data-v="${k}" aria-label="Retirer" style="text-decoration:none;font-size:20px">×</button></div>
<div style="display:flex;gap:8px;margin-top:6px"><label class="lab" style="flex:1;font-size:12px">Versé (€)<input id="av-i${k}" class="in" inputmode="decimal" placeholder="0" value="${esc(u.inv)}" data-in="av" data-v="uc:${k}:inv"></label><label class="lab" style="flex:1;font-size:12px">Vaut aujourd'hui<input id="av-v${k}" class="in" inputmode="decimal" placeholder="idem" value="${esc(u.val)}" data-in="av" data-v="uc:${k}:val"></label></div><div class="mut" style="font-size:12px;margin-top:4px">non coté : valeur saisie à la main</div></div>`).join('')}</div>
<button class="link" data-a="avAddUc" style="align-self:flex-start;margin-top:10px">+ Support non coté (fonds maison, SCPI, fonds sans cours public)</button>${W.uc.length ? `<label class="row" style="min-height:52px;gap:10px;margin-top:6px"><span class="grow">Frais de gestion du contrat sur les UC<span class="sub">par an, sur le relevé (souvent 0,5 à 1 %)</span></span><input id="av-fee" class="in" inputmode="decimal" placeholder="0,5" value="${esc(W.fee || '')}" data-in="av" data-v="fee" style="flex:0 0 70px"><span class="mut">%</span></label>` : ''}
<div id="av-live">${avSplit(x.e, x.uc)}${x.tot > 0 ? `<div class="mut" style="margin-top:6px">Total <strong style="color:#101114">${fmt(x.tot)}</strong>${x.L.some(u => u.est) ? ' · cours à jour après l\'enregistrement' : ''}</div>` : ''}</div>${foot('avNext')}`; }
  else { const pv = x.uc - x.inv;
    body = `${rail}<div class="mut" style="margin-top:14px">${esc(W.contract || W.bank)}</div><h1 style="margin:0 0 2px">${fmt(x.tot)}</h1>${avSplit(x.e, x.uc)}
<div class="wz-ledger">${x.e > 0 ? `<div style="display:flex;align-items:baseline;gap:8px;min-height:36px"><span>Fonds €${W.rate ? ' · ' + esc(W.rate) + ' %' : ''}</span><i style="flex:1;border-bottom:1.5px dotted #B8BAC1"></i><span style="font-weight:700">${fmt(x.e)}</span></div>` : ''}${x.L.map(u => `<div style="display:flex;align-items:baseline;gap:8px;min-height:36px"><span>${esc(u.name)}${u.quoted ? `<span class="sub">${num(u.qty, u.qty % 1 ? 3 : 0)} parts · ${esc(u.sym)}</span>` : ''}</span><i style="flex:1;border-bottom:1.5px dotted #B8BAC1"></i><span style="font-weight:700">${u.est ? fmt(u.inv) + '<span class="sub">versé</span>' : fmt(u.val)}</span>${!u.est && u.val !== u.inv ? `<span class="${tone(u.val - u.inv)}" style="font-size:12px">${signed(u.val - u.inv)}</span>` : ''}</div>`).join('')}</div>
${x.L.length && pv ? `<div class="row" style="min-height:44px"><span class="grow">Plus-value sur les UC</span><strong class="${tone(pv)}">${signed(pv)}</strong></div>` : ''}
<div style="margin:14px 0 4px">${avClock(od, false)}</div>
<div class="mut" style="font-size:12.5px;margin-top:8px">Versé avant vos 70 ans, le contrat transmet jusqu'à 152 500 € par bénéficiaire hors succession.</div>${foot('avSave', 'Enregistrer')}`; }
  return `<div id="wiz" style="${ui.wizSeen ? 'animation:none' : ''}" role="dialog" aria-modal="true" aria-label="Assurance vie"><div style="display:flex;justify-content:space-between;align-items:center;min-height:40px"><span class="mut" style="font-size:13px">Assurance vie</span><button class="link" data-a="avClose">Fermer</button></div><div class="wz-body">${body}${W.error ? `<div class="warn" style="margin-top:10px">${esc(W.error)}</div>` : ''}</div></div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  avEdit: () => { openAv(ui.sk); },
  avSet: (v, el) => { ui.av[el.dataset.k] = v; },
  avClose: () => { ui.av = null; },
  avPrev: () => { const st = ['who', 'open', 'euro', 'uc', 'done'], W = ui.av; W.error = ''; W.step = st[Math.max(0, st.indexOf(W.step) - 1)]; },
  avAddUc: () => { ui.av.uc.push({ name: '', inv: '', val: '' }); },
  avPickUc: (v, el) => { if (!ui.av.uc.some(u => u.sym === v)) ui.av.uc.push({ sym: v, name: el.dataset.n, quoted: true, inv: '', qty: '' }); ui.search = { q: '', results: [], busy: false, error: '' }; },
  avDelUc: v => { ui.av.uc.splice(Number(v), 1); },
  avNext: () => {
    const W = ui.av, st = ['who', 'open', 'euro', 'uc', 'done']; W.error = '';
    if (W.step === 'who' && !String(W.bank).trim()) { W.error = 'Choisissez ou tapez l\'assureur.'; return; }
    if (W.step === 'open' && (!W.open || E.toDay(W.open) > T())) { W.error = 'Indiquez une date passée.'; return; }
    if (W.step === 'euro' && W.euro !== '' && !(parse(W.euro) >= 0)) { W.error = 'Montant invalide.'; return; }
    if (W.step === 'uc') { const x = avTotals(W); if (W.uc.some(u => (u.quoted || String(u.name || '').trim()) && !(parse(u.inv || '') > 0))) { W.error = 'Indiquez le montant versé sur chaque support.'; return; } if (W.uc.some(u => u.quoted && !(dec(u.qty || '') > 0))) { W.error = 'Indiquez le nombre de parts de chaque support coté (sur le relevé).'; return; } if (!(x.tot > 0)) { W.error = 'Le contrat est vide : un montant en fonds € ou une UC.'; return; } ui.search = { q: '', results: [], busy: false, error: '' }; }
    W.step = st[st.indexOf(W.step) + 1];
  },
  avSave: () => {
    const W = ui.av, x = avTotals(W), od = E.toDay(W.open), n = E.copy(S); n.savings = n.savings || [];
    const base = W.k != null ? n.savings[W.k] : { id: 's' + Date.now(), type: 'av', ops: [] }, r = dec(W.rate || '');
    Object.assign(base, { type: 'av', bank: String(W.bank).trim(), name: String(W.contract || '').trim(), av: { open: od, fee: String(W.fee || '').trim() !== '' && dec(W.fee) >= 0 && dec(W.fee) < 5 ? dec(W.fee) : 0 } });
    if (W.k == null || Math.abs(E.savingAt(S.savings[W.k], T()) - x.e) > 0) { base.start = { i: T(), v: x.e }; base.ops = []; }
    if (r >= 0 && r < 20 && String(W.rate).trim() !== '') base.rates = (base.rates || []).filter(q => q.i !== E.monthDay(YEAR(), 0, 1)).concat({ i: E.monthDay(YEAR(), 0, 1), r }).sort((a, b) => a.i - b.i);
    const keep = new Set(x.L.map(u => u.sym).filter(Boolean));
    n.invest.holdings = n.invest.holdings.filter(h => h.avId !== base.id || keep.has(h.sym));
    x.L.forEach((u, k) => {
      let h = u.sym && n.invest.holdings.find(z => z.sym === u.sym && z.avId === base.id);
      if (u.quoted) {
        const pru = u.inv / 100 / u.qty;
        if (!h) { h = { sym: u.sym, avId: base.id, above: 0, below: 0, orders: [{ id: oid(), i: od, side: 'buy', qty: u.qty, price: pru, fees: 0 }] }; n.invest.holdings.push(h); }
        else if (h.orders && h.orders.length === 1) Object.assign(h.orders[0], { qty: u.qty, price: pru });
        Object.assign(h, { name: u.name, env: 'Assurance vie', bank: base.bank, pruCur: 'EUR' }); delete h.unlisted; delete h.acc; syncPos(h); return;
      }
      if (!h) { const sym = 'X:AV' + base.id.slice(-5) + '-' + norm(u.name).toUpperCase().slice(0, 18) + '-' + k; h = { sym, avId: base.id, qty: 1, pru: u.inv / 100, orders: [{ id: oid(), i: od, side: 'buy', qty: 1, price: u.inv / 100, fees: 0 }], above: 0, below: 0 }; n.invest.holdings.push(h); }
      else if (Math.round((E.position(h, T()).cost || 0) * 100) !== u.inv && h.orders && h.orders.length === 1) { h.orders[0].price = u.inv / 100; }
      delete h.acc; Object.assign(h, { name: u.name, env: 'Assurance vie', bank: base.bank, unlisted: { price: u.val / 100 / (E.position(h, T()).qty || 1), cur: 'EUR', i: T() } });
      syncPos(h); n.invest.cache[h.sym] = manualQuote(h);
    });
    rememberBank(n, W.bank);
    if (W.k == null) n.savings.push(base);
    prev = S; S = n; save(); ui.sk = W.k != null ? W.k : n.savings.length - 1; ui.av = null; ui.pfs = {}; ui.tab = 'savings'; ui.sheet = 'sdetail'; ui.flash = 'Assurance vie enregistrée'; if (x.L.some(u => u.quoted)) refresh(false);
  }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  avOpen: (el, k) => { ui.av.open = el.value; return render(); }
});
