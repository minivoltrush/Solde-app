/* Épargne · parts sociales : guide plein écran (achats, valeur d'une part, taux votés). */
const COOP = ['Crédit Agricole', 'Crédit Mutuel', 'Banque Populaire', "Caisse d'Épargne", 'Crédit Coopératif'];
function openParts(k) {
  const a = k != null ? S.savings[k] : null, P = a && a.parts;
  ui.pw = P ? { k, step: 'bank', bank: a.bank || '', nominal: plain(P.nominal), lots: P.lots.map(l => ({ d: E.iso(l.i), n: String(l.n) })), rates: Object.fromEntries((a.rates || []).map(r => [E.parts(r.i).y, num(r.r)])), pay: P.pay, reinvest: !!P.reinvest }
    : { step: 'bank', bank: '', nominal: '', lots: [{ d: E.iso(E.monthDay(YEAR(), 0, 1)), n: '' }], rates: {}, pay: 5, reinvest: false };
  ui.sheet = null;
}
function pwTotal() { const el = document.getElementById('pw-total'); if (!el || !ui.pw) return; const nom = parse(ui.pw.nominal || ''), n = pwLots(ui.pw).reduce((t, l) => t + l.n, 0); el.innerHTML = nom > 0 && n ? `${num(n, n % 1 ? 2 : 0)} parts × ${fmt(nom)} = <strong style="color:#101114">${fmt(Math.round(n * nom))}</strong>` : ''; }
function pwLots(W) { return W.lots.map(l => ({ i: l.d ? E.toDay(l.d) : NaN, n: dec(l.n) })).filter(l => isFinite(l.i) && l.n > 0).sort((a, b) => a.i - b.i); }
function pwHTML() {
  const W = ui.pw; if (!W) return '';
  const steps = ['bank', 'nominal', 'lots', 'rate', 'done'], si = steps.indexOf(W.step), nom = parse(W.nominal || ''), lots = pwLots(W), nParts = lots.reduce((t, l) => t + l.n, 0);
  const y0 = lots.length ? E.parts(lots[0].i).y : YEAR(), years = []; for (let y = y0; y <= YEAR(); y++) years.push(y);
  const rail = `<div class="wz-rail" aria-hidden="true">${steps.map((x, n) => `<span class="${n === si ? 'cur' : n < si ? 'ok' : ''}"></span>`).join('')}</div>`;
  const foot = (next, label) => `<div class="wz-foot" style="display:flex;gap:8px">${si ? '<button class="btn" data-a="pwPrev" style="min-width:48px" aria-label="Précédent">‹</button>' : ''}<button class="btn pri" style="flex:1" data-a="${next}">${label || 'Suivant'}</button></div>`;
  let body = '';
  if (W.step === 'bank') body = `${rail}<h1 style="margin:16px 0 6px">Parts sociales</h1><p class="mut" style="margin:0 0 12px;font-size:14.5px;line-height:1.45">Quatre questions et c'est réglé : la banque, la valeur d'une part, vos achats, puis la rémunération votée chaque année.</p>
<h2>Quelle banque ?</h2><div class="wz-opts">${COOP.map(b => `<button class="wz-opt${W.bank === b ? ' on' : ''}" data-a="pwSet" data-k="bank" data-v="${esc(b)}" style="flex-direction:row;align-items:center;gap:10px">${bankBadge(b, 26)}<span>${esc(b)}</span></button>`).join('')}</div>
<label class="lab" for="pw-bank" style="margin-top:10px">Autre<input id="pw-bank" class="in" value="${COOP.includes(W.bank) ? '' : esc(W.bank)}" data-in="pw" data-v="bank" placeholder="nom de la banque"></label>${foot('pwNext')}`;
  else if (W.step === 'nominal') body = `${rail}<h1 style="margin:16px 0 6px">Valeur d'une part</h1><p class="mut" style="margin:0;font-size:14.5px">Elle figure sur vos relevés ou votre bulletin de souscription et ne change pas.</p>
<label class="amount" for="pw-nom" style="margin-top:22px;flex:none"><input id="pw-nom" inputmode="decimal" placeholder="0,00" value="${esc(W.nominal)}" data-in="pw" data-v="nominal" style="flex:1;min-width:0;border:0;background:none;font:750 64px Archivo,sans-serif;font-stretch:66%;outline:none;padding:0;color:#101114"><span class="num" style="font-size:30px">€</span></label>${foot('pwNext')}`;
  else if (W.step === 'lots') body = `${rail}<h1 style="margin:16px 0 6px">Vos achats</h1><p class="mut" style="margin:0 0 6px;font-size:14.5px">Une ligne par souscription. Une revente : nombre négatif.</p>
<div>${W.lots.map((l, k) => `<div class="row" style="gap:8px;min-height:56px"><input id="pw-d${k}" class="in" type="date" max="${E.iso(T())}" value="${esc(l.d)}" data-in="pw" data-v="lot:${k}:d" style="flex:1;text-align:left" aria-label="Date"><input id="pw-n${k}" class="in" inputmode="decimal" placeholder="parts" value="${esc(l.n)}" data-in="pw" data-v="lot:${k}:n" style="flex:0 0 84px" aria-label="Nombre de parts">${W.lots.length > 1 ? `<button class="link" data-a="pwDelLot" data-v="${k}" aria-label="Retirer" style="text-decoration:none;font-size:20px">×</button>` : ''}</div>`).join('')}</div>
<button class="btn" data-a="pwAddLot" style="align-self:flex-start;margin-top:8px">+ Un autre achat</button>
<div id="pw-total" class="mut" style="margin-top:12px">${nom > 0 && nParts ? `${num(nParts, nParts % 1 ? 2 : 0)} parts × ${fmt(nom)} = <strong style="color:#101114">${fmt(Math.round(nParts * nom))}</strong>` : ''}</div>${foot('pwNext')}`;
  else if (W.step === 'rate') body = `${rail}<h1 style="margin:16px 0 6px">Rémunération</h1><p class="mut" style="margin:0 0 6px;font-size:14.5px">Le taux est voté chaque année en assemblée générale. Laissez vide une année inconnue : la précédente est reprise.</p>
<div>${years.map(y => `<label class="row" style="min-height:48px;gap:10px"><span class="grow">Année ${y}</span><input id="pw-r${y}" class="in" inputmode="decimal" placeholder="${y === years[0] ? 'taux' : 'idem'}" value="${esc(W.rates[y] || '')}" data-in="pw" data-v="rate:${y}" style="flex:0 0 90px"><span class="mut">%</span></label>`).join('')}</div>
<h2 style="margin-top:14px">Versée en</h2><div style="display:flex;flex-wrap:wrap;gap:6px">${[3, 4, 5, 6].map(m => `<button class="btn" style="min-height:34px;font-size:13px;${W.pay === m ? 'background:#101114;color:#fff' : ''}" data-a="pwSet" data-k="pay" data-v="${m}">${MOIS_L[m]}</button>`).join('')}</div>
<label class="row" style="margin-top:8px"><span class="grow">Réinvestie en nouvelles parts</span><input class="sw" type="checkbox" role="switch" data-ch="pwReinvest" ${W.reinvest ? 'checked' : ''}></label>${foot('pwNext')}`;
  else { const rate = (() => { let r = 0; years.forEach(y => { if (W.rates[y]) r = dec(W.rates[y]); }); return r; })(), inc = Math.round(nParts * nom * rate / 100);
    body = `${rail}<h1 style="margin:16px 0 2px">${fmt(Math.round(nParts * nom))}</h1><div class="mut">${esc(W.bank || 'Banque')} · ${num(nParts, nParts % 1 ? 2 : 0)} parts à ${fmt(nom)}</div>
<div class="wz-ledger">${lots.map(l => `<div style="display:flex;align-items:baseline;gap:8px;min-height:36px"><span>${dm(l.i)} ${E.parts(l.i).y}</span><i style="flex:1;border-bottom:1.5px dotted #B8BAC1"></i><span style="font-weight:700">${l.n > 0 ? '+' : ''}${num(l.n, l.n % 1 ? 2 : 0)} parts</span></div>`).join('')}</div>
<div class="row" style="min-height:44px"><span class="grow">Rémunération récente</span><strong>${num(rate)} %</strong></div><div class="row" style="min-height:44px"><span class="grow">Soit par an, environ<span class="sub">brut, versé en ${MOIS_L[W.pay]}${W.reinvest ? ', réinvesti' : ''}</span></span><strong>${fmt(inc)}</strong></div>${foot('pwSave', 'Enregistrer')}`; }
  return `<div id="wiz" style="${ui.wizSeen ? 'animation:none' : ''}" role="dialog" aria-modal="true" aria-label="Parts sociales"><div style="display:flex;justify-content:space-between;align-items:center;min-height:40px"><span class="mut" style="font-size:13px">Parts sociales</span><button class="link" data-a="pwClose">Fermer</button></div><div class="wz-body">${body}${W.error ? `<div class="warn" style="margin-top:10px">${esc(W.error)}</div>` : ''}</div></div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  pwEdit: () => { openParts(ui.sk); },
  pwSet: (v, el) => { ui.pw[el.dataset.k] = el.dataset.k === 'pay' ? Number(v) : v; },
  pwClose: () => { ui.pw = null; },
  pwPrev: () => { const st = ['bank', 'nominal', 'lots', 'rate', 'done'], W = ui.pw; W.error = ''; W.step = st[Math.max(0, st.indexOf(W.step) - 1)]; },
  pwAddLot: () => { ui.pw.lots.push({ d: E.iso(T()), n: '' }); },
  pwDelLot: v => { ui.pw.lots.splice(Number(v), 1); },
  pwNext: () => {
    const W = ui.pw, st = ['bank', 'nominal', 'lots', 'rate', 'done']; W.error = '';
    if (W.step === 'bank' && !String(W.bank).trim()) { W.error = 'Choisissez ou tapez la banque.'; return; }
    if (W.step === 'nominal' && !(parse(W.nominal) > 0)) { W.error = 'Indiquez la valeur d\'une part.'; return; }
    if (W.step === 'lots') { const L = pwLots(W); if (!L.length || L[0].n <= 0) { W.error = 'Indiquez au moins un achat daté.'; return; } if (L.some(l => l.i > T())) { W.error = 'Pas de date dans le futur.'; return; } }
    W.step = st[st.indexOf(W.step) + 1];
  },
  pwSave: () => {
    const W = ui.pw, nom = parse(W.nominal), L = pwLots(W), n = E.copy(S); n.savings = n.savings || [];
    const rates = []; Object.keys(W.rates).filter(y => String(W.rates[y]).trim() !== '').sort().forEach(y => { const r = dec(W.rates[y]); if (r >= 0 && r < 30) rates.push({ i: E.monthDay(Number(y), 0, 1), r }); });
    const lots = L.map(l => ({ i: l.i, n: l.n })), first = lots[0];
    const ops = lots.slice(1).map((l, k) => ({ id: 'pp' + Date.now() + k, i: l.i, amount: Math.round(l.n * nom), label: (l.n > 0 ? 'Achat de ' : 'Revente de ') + num(Math.abs(l.n), l.n % 1 ? 2 : 0) + ' parts', pl: true }));
    const base = W.k != null ? n.savings[W.k] : { id: 's' + Date.now(), type: 'parts', name: '', ops: [] };
    Object.assign(base, { type: 'parts', bank: String(W.bank).trim(), start: { i: first.i, v: Math.round(first.n * nom) }, rates, parts: { nominal: nom, lots, pay: W.pay, reinvest: W.reinvest } });
    base.ops = (base.ops || []).filter(o => !o.pl).concat(ops).sort((a, b) => a.i - b.i);
    rememberBank(n, W.bank);
    if (W.k == null) n.savings.push(base);
    prev = S; S = n; save(); ui.sk = W.k != null ? W.k : n.savings.length - 1; ui.pw = null; ui.tab = 'savings'; ui.sheet = 'sdetail'; ui.flash = 'Parts sociales enregistrées';
  }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  pwReinvest: (el, k) => { ui.pw.reinvest = el.checked; return render(); }
});
