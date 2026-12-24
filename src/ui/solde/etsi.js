/* Solde · « Et si… ? » : une dépense ou une rentrée possible, comparée sans rien enregistrer.
   Dépend de : E.summary sur une copie de S. */
/* ---------- Mouvements entre comptes ----------
   Adresses : cc:<banque> (compte courant), s:<livret ou assurance vie>, i:<compte de Bourse> (côté espèces).
   Un mouvement : { id, from, to, amount (centimes), i (jour), lab, t (horodatage), prog (programmé : date future), applied (déjà appliqué aux soldes saisis) }.
   - immédiat (aujourd'hui ou avant) : appliqué tout de suite aux soldes des comptes courants, jamais demandé à la mise à jour ;
   - programmé (date future) : entre dans la projection comme une opération, validée d'office à sa date ;
   - côté livret : une opération du livret (calculée) ; côté Bourse : versements et espèces du compte (calculés). */
/* Livret le mieux rémunéré qui peut encore recevoir ce montant (sinon le plus rémunéré non plein) */
/* ui.wif = { items: [{ sign: 'out'|'in', lab, amount, date (iso), every: bool }] } */
const wifItem = () => ({ sign: 'out', lab: '', amount: '', date: E.iso(Math.max(T(), S.anchor + 1)), every: false });
function wifState() {
  const n = E.copy(S), ok = [];
  (ui.wif.items || []).forEach((x, k) => { const m = parse(x.amount || ''), i = x.date ? E.toDay(x.date) : NaN; if (!(m > 0) || !(i > S.anchor)) return; const a = (x.sign === 'in' ? 1 : -1) * m, lab = (x.lab || '').trim() || (x.sign === 'in' ? 'Rentrée' : 'Dépense');
    if (x.every) n.monthly.push({ id: 'wif' + k, day: E.parts(i).d, amount: a, label: lab, on: true, from: i, every: 1, mk: 0, dest: '' }); else n.extras.push({ id: 'wif' + k, i, amount: a, label: lab });
    ok.push({ k, i, a, lab, every: x.every }); });
  return { n, ok };
}
function wifRes() {
  const t = T(), { n, ok } = wifState(), s0 = E.summary(S, t), s1 = E.summary(n, t), end = ui.range === 'cycle' ? s0.x1 : s0.x2, x0 = Math.max(t, S.anchor);
  const V0 = s0.P.v, V1 = s1.P.v, vals = [0]; for (let i = x0; i <= end; i++) vals.push(V0[i], V1[i]);
  const mn = Math.min(...vals), mx = Math.max(...vals) * 1.05 || 1, W = 340, H = 110, X = i => (i - x0) / (end - x0 + 1) * W, Y = v => H - 4 - (v - mn) / (mx - mn || 1) * (H - 12);
  const path = V => { let d = ''; for (let i = x0; i <= end; i++) d += (d ? 'V' : 'M' + X(i).toFixed(1) + ' ') + Y(V[i]).toFixed(1) + 'H' + X(i + 1).toFixed(1); return d; };
  const mo = mixO(), X0 = E.ravMix(S, s0, mo), X1 = E.ravMix(n, s1, mo), worse = s1.low.v < s0.low.v, col = !ok.length ? '#2236D9' : worse ? '#C8261B' : '#0F7A36';
  const cmp = (l, a, b) => `<div class="wif-k"><div class="mut" style="font-size:12px">${l}</div><div style="font-size:15px;font-weight:600">${a == null ? '–' : money(a)}${ok.length && b !== a ? ` → <span style="color:${b == null || a == null || b >= a ? '#0F7A36' : '#C8261B'}">${b == null ? '–' : money(b)}</span>` : ''}</div></div>`;
  const out = ok.filter(o => o.i > end && !o.every).length;
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:${H}px;display:block" role="img" aria-label="Solde prévu avec et sans votre hypothèse"><path d="M0 ${Y(0).toFixed(1)}H${W}" stroke="#9A9CA3" stroke-dasharray="2 4" vector-effect="non-scaling-stroke"/><path d="${path(V0)}" fill="none" stroke="#2236D9" stroke-width="2" vector-effect="non-scaling-stroke"/>${ok.length ? `<path d="${path(V1)}" fill="none" stroke="${col}" stroke-width="2" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/>` : ''}</svg>
<div class="mut" style="display:flex;justify-content:space-between;font-size:12px"><span>${dm(x0)}</span><span>${dm(end)}</span></div>
<div class="wif-g">${cmp('Reste à vivre', X0.v, X1.v)}${cmp('Par jour', X0.perDay, X1.perDay)}${cmp('Point bas, ' + dm((ok.length ? s1 : s0).low.i), s0.low.v, s1.low.v)}${cmp(cdW('Veille de paie', 'Après le débit'), s0.eve.v, s1.eve.v)}</div>
${ok.length && s1.neg !== null && s0.neg === null ? `<div class="alert" style="font-size:13px">Le solde passerait sous zéro le ${dm(s1.neg)}.</div>` : ''}${out ? `<div class="mut" style="font-size:12px">${out > 1 ? 'Certaines dates tombent' : 'Une date tombe'} après le ${dm(end)} : ${ui.range === 'cycle' ? 'passez l\'accueil sur « ' + cdW('Deux paies', 'Deux débits') + ' » pour les voir.' : 'hors de la période affichée.'}</div>` : ''}
<div class="mut" style="font-size:12px">${ok.length ? 'Pointillés : la courbe avec votre hypothèse. Rien n\'est enregistré.' : 'Indiquez un montant pour voir la différence. Rien n\'est enregistré.'}</div>`;
}
function wifSheet() {
  const W = ui.wif, row = (x, k) => `<div class="wif-it"><div style="display:flex;gap:8px;align-items:center"><button class="btn" style="min-width:40px;min-height:36px;padding:0;font-size:18px" data-a="wifSign" data-v="${k}" aria-label="${x.sign === 'in' ? 'Rentrée' : 'Dépense'}, toucher pour inverser">${x.sign === 'in' ? '+' : '−'}</button><input class="in" style="flex:1;text-align:left" maxlength="40" placeholder="${x.sign === 'in' ? 'ex. Remboursement' : 'ex. Console, week-end'}" value="${esc(x.lab)}" data-in="wif" data-v="${k}:lab" aria-label="Libellé">${W.items.length > 1 ? `<button class="link" data-a="wifDel" data-v="${k}" aria-label="Retirer" style="font-size:18px;padding:0 4px">×</button>` : ''}</div>
<div style="display:flex;gap:8px;align-items:center;margin-top:6px"><input class="in" style="flex:1;min-width:0" inputmode="decimal" placeholder="0,00 €" value="${esc(x.amount)}" data-in="wif" data-v="${k}:amount" aria-label="Montant"><input class="in" style="flex:1;min-width:0" type="date" min="${E.iso(S.anchor + 1)}" value="${esc(x.date)}" data-in="wif" data-v="${k}:date" aria-label="Date"><button class="btn" style="min-height:36px;font-size:12px;white-space:nowrap;${x.every ? 'background:#101114;color:#fff' : ''}" data-a="wifEvery" data-v="${k}" aria-pressed="${!!x.every}">Chaque mois</button></div></div>`;
  return head('Et si… ?') + `<div class="mut">Une dépense ou une rentrée possible : la courbe montre ce qui changerait.</div>${W.items.map(row).join('')}<button class="link" data-a="wifAdd" style="align-self:flex-start">+ Ajouter une dépense ou une rentrée</button>${rvPend().length && !W.items.some(x => x.rv) ? `<button class="row" data-a="wifRecv" style="min-height:48px"><span class="grow">Si tout ce qui est à recevoir arrivait demain<span class="sub">${rvPend().length} somme${rvPend().length > 1 ? 's' : ''}, ${rvTot().approx ? 'environ ' : ''}${money(rvTot().v)}</span></span><span class="mut">+</span></button>` : ''}<div id="wif-res" class="wif-res">${wifRes()}</div><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><button class="link" data-a="wifClear">Effacer</button><button class="btn" data-a="wifKeep">Garder comme opération${W.items.length > 1 ? 's' : ''}</button></div>`;
}
function wifLive() { const el = document.getElementById('wif-res'); if (el) el.innerHTML = wifRes(); }
/* actions de cet écran (data-a) */
Object.assign(A, {
  wifOpen: () => { if (!ui.wif) ui.wif = { items: [wifItem()] }; ui.sheet = 'wif'; ui.flash = ''; },
  wifAdd: () => { ui.wif.items.push(wifItem()); },
  wifDel: v => { ui.wif.items.splice(+v, 1); },
  wifSign: v => { const x = ui.wif.items[+v]; x.sign = x.sign === 'in' ? 'out' : 'in'; },
  wifEvery: v => { const x = ui.wif.items[+v]; x.every = !x.every; },
  wifRecv: () => { const W = ui.wif; W.items = W.items.filter(x => x.amount || x.lab); rvPend().forEach(r => W.items.push({ sign: 'in', lab: r.name, amount: plain(rvMid(r)), date: E.iso(Math.max(T(), S.anchor) + 1), every: false, rv: 1 })); if (!W.items.length) W.items.push(wifItem()); },
  wifClear: () => { ui.wif = { items: [wifItem()] }; },
  wifKeep: () => { const { ok } = wifState(); if (!ok.length) { ui.flash = 'Indiquez un montant et une date après le ' + dm(S.anchor); return; } const n = E.copy(S), now = Date.now();
    ok.forEach((o, z) => { if (o.every) n.monthly.push({ id: 'm' + (now + z), day: E.parts(o.i).d, amount: o.a, label: o.lab, on: true, from: o.i, dest: '', destFrom: o.i, every: 1, mk: 0 }); else n.extras.push({ id: 'x' + (now + z), i: o.i, amount: o.a, label: o.lab, dest: '' }); });
    ui.wif = null; commit(n, ok.length > 1 ? ok.length + ' opérations ajoutées' : 'Opération ajoutée'); return true; }
});
