/* Prévisionnel · voyages : vue d'un voyage, feuilles du voyage et de ses dépenses.
   Dépend de : E.tripAt, E.tripRest (calc/engine.js), la répartition du budget par jour dans calc/history.js (tripDly).
   Règle : le budget est réservé ; pendant le séjour le quotidien est suspendu et remplacé par le budget du voyage, réparti par jour.
   Payé d'avance (billets, hôtel, cadeaux : e.pre, E.tripPre) : une opération exceptionnelle prévue, prise dans le budget ; le reste se dépense sur place. */
const tripOf = id => (S.trips || []).find(x => x.id === id);
/* l'émoji choisi pour un voyage ou un projet (tr.ico), ✈️ sinon ; tripIcos : ceux des voyages qui touchent [a, b], sans doublon */
const TRIP_ICO = '✈️', TRIP_ICOS = ['✈️', '🏖️', '⛷️', '🏕️', '🚗', '🚆', '🎄', '🎁', '🎂', '🎉', '💍', '👶', '🎸', '⚽', '🏠', '🛠️', '🎓', '📦'];
const tripIco = tr => esc((tr && tr.ico) || TRIP_ICO);
const tripIcos = (a, b) => [...new Set((S.trips || []).filter(x => x.start <= b && x.end >= a).map(tripIco))].join('') || TRIP_ICO;
/* le premier signe tapé, émoji composé compris */
const oneIco = v => { const x = String(v || '').trim(); if (!x) return ''; return typeof Intl !== 'undefined' && Intl.Segmenter ? [...new Intl.Segmenter('fr', { granularity: 'grapheme' }).segment(x)].pop().segment : [...x].slice(-1)[0]; };
const icoPick = f => { const v = f.ico || TRIP_ICO, own = !TRIP_ICOS.includes(v); return `<div class="ic-g" role="group" aria-label="Émoji">${TRIP_ICOS.map(e => `<button class="ic-b${e === v ? ' on' : ''}" data-a="formSet" data-k="ico" data-v="${e}" aria-pressed="${e === v}" aria-label="${e}">${e}</button>`).join('')}<input class="ic-b ic-in${own ? ' on' : ''}" id="t-ico" value="${own ? esc(v) : ''}" placeholder="Autre" data-ch="tripIco" aria-label="Autre émoji, au clavier" autocomplete="off"></div>`; };
function tripView() {
  const tr = tripOf(ui.tripId); if (!tr) { ui.view = null; return home(); }
  const t = T(), ex = S.extras.filter(e => e.trip === tr.id).sort((a, b) => b.i - a.i), spent = -ex.reduce((a, e) => a + e.amount, 0), rest = tr.budget - spent, len = tr.end - tr.start + 1;
  const pre = E.tripPre(S, tr), exS = ex.filter(e => !e.pre), spentS = spent - pre;
  const left = t > tr.end ? 0 : tr.end - Math.max(t, tr.start) + 1, per = left ? Math.round(rest / left) : null, target = Math.max(0, tr.budget - pre) / len, parts = fmt(rest).split(',');
  const day = [...Array(len)].map((_, k) => -exS.filter(e => e.i === tr.start + k).reduce((a, e) => a + e.amount, 0)), mx = Math.max(target * 1.4, ...day, 1), W = 340, H = 90, bw = W / len;
  const SD = (S.log || []).length ? weekDays(tr.start, len) : [], cov = SD.reduce((x, d) => x + d.cov, 0), sold = Math.round(SD.reduce((x, d) => x + d.spent, 0)), gap = tr.budget - spent, gw = ecartWord(gap);
  const solde = cov > 0 ? `<div style="font-size:13px;margin-top:6px;color:#DCE0FF;line-height:1.35">Selon vos soldes : environ ${money(sold)} dépensés ${t > tr.end ? 'sur la période' : 'depuis le début'}${SD.filter(d => d.cov > 0).length < Math.min(len, t - tr.start + 1) ? ' (sur ' + days(SD.filter(d => d.cov > 0).length) + ' couverts par vos saisies)' : ''}, contre ${money(spentS)} saisis${Math.abs(sold - spentS) > 1000 ? ' : ' + (sold > spentS ? 'des dépenses manquent peut-être' : 'saisies au-dessus du réel') : ''}.</div>` : '';
  const bilan = t > tr.end ? `<div class="bleed blue" style="padding:14px 18px;margin-top:16px"><div class="mut">Bilan</div><div class="num" style="font-size:44px">${gw === 'dans le prévu' ? 'Dans le prévu' : (gap < 0 ? '−' : '+') + money(Math.abs(gap))}</div><div class="mut" style="font-size:12px">${money(spent)} dépensés sur ${money(tr.budget)}${pre ? ', dont ' + money(pre) + ' payés d\'avance' : ''}, soit ${money(Math.round(spentS / len))} par jour pour ${money(Math.round(target))} prévus${gw === 'dans le prévu' ? '' : ' · ' + gw}</div>${solde}</div>` : '';
  const status = t < tr.start ? 'Dans ' + days(tr.start - t) : t > tr.end ? 'Terminé' : 'Jour ' + (t - tr.start + 1) + ' sur ' + len;
  return `<main class="page" style="gap:0"><div style="display:flex;justify-content:space-between;align-items:center"><button class="link" data-a="view" data-v="">‹ Solde</button><button class="btn" data-a="editTrip" data-v="${tr.id}">Modifier</button></div>
<div style="margin-top:8px;font-size:13px" class="mut">${tripIco(tr)} ${esc(tr.name)} · du ${dm(tr.start)} au ${dm(tr.end)} · ${status}</div>
<div class="num" style="white-space:nowrap;color:${rest < 0 ? '#C8261B' : '#101114'}">${S.settings.hidden ? '<span style="font-size:86px">••••</span>' : `<span style="font-size:86px">${parts[0]}</span><span style="font-size:38px">,${parts[1]}</span>`}</div>
<div class="mut">restent sur ${money(tr.budget)} de budget${pre ? ` · ${money(pre)} payés d'avance` : ''}</div>
<div style="height:10px;border-radius:5px;background:#E3E4E8;margin-top:10px;overflow:hidden"><div style="height:10px;width:${Math.min(100, Math.max(0, spent / tr.budget * 100)).toFixed(1)}%;background:${rest < 0 ? '#C8261B' : pre > 0 ? `linear-gradient(90deg,#8F9BEC ${(Math.min(1, pre / Math.max(1, spent)) * 100).toFixed(1)}%,#2236D9 0)` : '#2236D9'}"></div></div>
${bilan || `<div class="bleed blue" style="padding:14px 18px;margin-top:16px"><div class="mut">${t < tr.start ? 'Par jour sur la période' : 'Par jour, aujourd\'hui compris'}</div><div class="num" style="font-size:52px">${per === null ? '–' : money(t < tr.start ? Math.round(rest / len) : per)}</div><div class="mut" style="font-size:12px">Le reste du budget est retenu dans votre reste à vivre jusqu'au ${dm(tr.end)} inclus ; le quotidien est suspendu pendant ces jours.</div>${solde}</div>`}
<h2 style="margin-top:18px">Jour par jour</h2><svg viewBox="0 0 ${W} ${H}" style="width:100%;height:${H}px;display:block" role="img" aria-label="Dépenses par jour">${day.map((v, k) => `<rect x="${(k * bw + bw * .15).toFixed(1)}" y="${(H - 14 - v / mx * (H - 20)).toFixed(1)}" width="${(bw * .7).toFixed(1)}" height="${(v / mx * (H - 20)).toFixed(1)}" rx="2" fill="${v > target ? '#C8261B' : '#101114'}" ${tr.start + k > t ? 'opacity=".25"' : ''}/>`).join('')}<path d="M0 ${(H - 14 - target / mx * (H - 20)).toFixed(1)}H${W}" stroke="#2236D9" stroke-dasharray="4 3"/><text x="0" y="${H - 2}" font-size="10" fill="#575A63">${dm(tr.start)}</text><text x="${W}" y="${H - 2}" font-size="10" fill="#575A63" text-anchor="end">${dm(tr.end)}</text></svg>
<div class="mut" style="font-size:12px">Pointillés : ${money(Math.round(target))} par jour pour tenir le budget.</div>
<div style="display:flex;justify-content:space-between;align-items:center;margin-top:18px"><h2 style="margin:0">Dépenses</h2><button class="btn pri" data-a="newTripOp" data-v="${tr.id}">Ajouter</button></div>
${ex.length ? ex.map(e => `<button class="row" data-a="editTripOp" data-v="${e.id}"><span class="d">${dm(e.i)}</span><span class="grow">${esc(e.label)}${e.pre ? `<span class="sub">payé d'avance${(S.over[e.id] || {}).late != null ? ' · pas encore dans vos soldes' : ''}</span>` : ''}</span><span class="${tone(e.amount)}">${signed(e.amount)}</span></button>`).join('') : `<div class="mut">Aucune dépense pour l'instant. ${t < tr.start ? 'Billets ou hôtel déjà payés : ajoutez-les, « payé d\'avance ».' : 'Ajoutez-les au fil du séjour, même approximatives.'}</div>`}</main>`;
}
function tripSheet() {
  const f = ui.form;
  return head(f.id ? 'Voyage ou projet' : 'Nouveau voyage ou projet') + field('Nom', 't-name', 'name', 'text', 'placeholder="Lisbonne, Noël…"') + icoPick(f) + `<div class="two"><label class="lab" for="t-start">Du<input id="t-start" class="in" type="date" value="${esc(f.start)}" data-in="form" data-v="start"></label><label class="lab" for="t-end">Au<input id="t-end" class="in" type="date" value="${esc(f.end)}" data-in="form" data-v="end"></label></div>` +
    `<div class="mut">Budget total</div>` + amountBox('t-budget', f.budget, 'data-in="form" data-v="budget" aria-label="Budget"', 'minus', '−') +
    '<div class="mut">Tout compris. Ce qui est déjà payé s\'ajoute ensuite, « payé d\'avance ». Pendant ces jours, ce budget remplace le quotidien.</div>' +
    (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') + `<div style="display:flex;justify-content:space-between;align-items:center">${f.id ? '<button class="btn danger" data-a="deleteTrip">Supprimer</button>' : '<span></span>'}<button class="btn pri" data-a="saveTrip">Enregistrer</button></div>`;
}
function tripOpSheet() {
  const f = ui.form, tr = tripOf(f.tid);
  return head(f.id ? 'Dépense' : 'Dépense · ' + esc(tr.name)) + amountBox('f-amount', f.amount, 'data-in="form" data-v="amount" data-auto aria-label="Montant"', f.sign === 'in' ? 'plus' : 'minus', f.sign === 'in' ? '+' : '−') + signChips() + `<label class="row" style="min-height:52px;gap:10px"><span class="grow">Payé d'avance<span class="sub">Pris dans le budget, pas en plus</span></span><input class="sw" type="checkbox" role="switch" data-ch="tripPre" ${f.pre ? 'checked' : ''}></label>` +
    field('Libellé', 'f-label', 'label', 'text', `placeholder="${f.pre ? 'Billets de train' : 'Restaurant'}"`) + field(f.pre ? 'Payé le' : 'Date', 'f-date', 'date', 'date', f.pre ? `max="${E.iso(tr.start)}"` : `min="${E.iso(tr.start)}" max="${E.iso(tr.end)}"`) +
    `<div style="display:flex;flex-wrap:wrap;gap:6px">${(f.pre ? ['Billets', 'Hôtel', 'Location', 'Cadeaux', 'Assurance'] : ['Restaurant', 'Courses', 'Transport', 'Visite', 'Souvenirs', 'Sortie']).map(l => `<button class="btn" style="min-height:30px;font-size:12px;padding:0 10px" data-a="formSet" data-k="label" data-v="${l}">${l}</button>`).join('')}</div>` +
    (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') + `<div style="display:flex;justify-content:space-between;align-items:center">${f.id ? '<button class="btn danger" data-a="deleteTripOp">Supprimer</button>' : '<span></span>'}<button class="btn pri" data-a="saveTripOp">Enregistrer</button></div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  openTrip: v => { ui.tripId = v; ui.view = 'trip'; ui.tab = 'home'; ui.sheet = null; window.scrollTo(0, 0); },
  newTrip: () => { ui.form = Object.assign(nf(), { name: '', ico: '', start: E.iso(T() + 7), end: E.iso(T() + 10), budget: '' }); ui.sheet = 'trip'; },
  editTrip: v => { const tr = tripOf(v); ui.form = Object.assign(nf(), { id: tr.id, name: tr.name, ico: tr.ico || '', start: E.iso(tr.start), end: E.iso(tr.end), budget: plain(tr.budget) }); ui.sheet = 'trip'; },
  saveTrip: () => {
    const f = ui.form, b = parse(f.budget), a = f.start ? E.toDay(f.start) : NaN, z = f.end ? E.toDay(f.end) : NaN;
    if (!f.name.trim()) { f.error = 'Donnez un nom.'; return; } if (!(z >= a)) { f.error = 'La fin doit suivre le début.'; return; } if (!(b > 0)) { f.error = 'Indiquez un budget.'; return; }
    const n = E.copy(S); n.trips = n.trips || []; const tr = { id: f.id || 't' + Date.now(), name: f.name.trim(), start: a, end: z, budget: b, ico: f.ico && f.ico !== TRIP_ICO ? f.ico : undefined };
    if (f.id) Object.assign(n.trips.find(x => x.id === f.id), tr); else n.trips.push(tr);
    ui.tripId = tr.id; ui.view = 'trip'; ui.tab = 'home'; commit(n, f.id ? 'Modifié' : 'Budget réservé'); return true;
  },
  deleteTrip: () => { const n = E.copy(S), id = ui.form.id; n.trips = n.trips.filter(x => x.id !== id); n.extras = n.extras.filter(e => e.trip !== id); ui.view = null; commit(n, 'Supprimé'); return true; },
  newTripOp: v => { const tr = tripOf(v), t = T(), pre = t < tr.start; ui.form = Object.assign(nf(), { tid: v, sign: 'out', amount: '', label: '', pre, date: E.iso(pre ? t : Math.min(Math.max(t, tr.start), tr.end)) }); ui.sheet = 'tripop'; },
  editTripOp: v => { const e = S.extras.find(x => x.id === v); ui.form = Object.assign(nf(), { tid: e.trip, id: e.id, sign: e.amount > 0 ? 'in' : 'out', amount: plain(Math.abs(e.amount)), label: e.label, pre: !!e.pre, date: E.iso(e.i) }); ui.sheet = 'tripop'; },
  saveTripOp: () => {
    const f = ui.form, tr = tripOf(f.tid), m = parse(f.amount), i = f.date ? E.toDay(f.date) : NaN, sg = f.sign === 'in' ? 1 : -1;
    if (!(m > 0)) { f.error = 'Indiquez un montant.'; return; } if (f.pre ? !(i <= tr.start) : !(i >= tr.start && i <= tr.end)) { f.error = f.pre ? 'Date au plus tard le premier jour.' : 'Date entre le premier et le dernier jour.'; return; }
    const n = E.copy(S), x = Object.assign({ i, amount: sg * m, label: f.label.trim() || (f.pre ? 'Payé d\'avance' : 'Dépense'), trip: tr.id, dest: '' }, f.pre ? { pre: 1 } : {});
    /* payé d'avance : jamais supposé déjà dans les soldes. Daté avant la dernière saisie, il est compté dès le lendemain, montré à
       sa date (comme une opération exceptionnelle du + : over i / late) ; la mise à jour suivante le propose comme passé. Une dépense déjà
       confirmée par une mise à jour le reste. */
    const id = f.id || 'x' + Date.now(), o = n.over[id] || {}, old = f.id && S.extras.find(e => e.id === f.id), wasIn = !!old && (o.i != null ? o.i : old.i) <= S.anchor && o.late == null;
    if (f.id) { const e = n.extras.find(e => e.id === f.id); delete e.pre; Object.assign(e, x); } else n.extras.push(Object.assign({ id }, x));
    if (n.over[id]) { delete n.over[id].i; delete n.over[id].late; }
    if (f.pre && i <= S.anchor && !wasIn) n.over[id] = Object.assign({}, n.over[id], { i: S.anchor + 1, late: i });
    commit(n, 'Dépense enregistrée'); return true;
  },
  deleteTripOp: () => { const n = E.copy(S); n.extras = n.extras.filter(e => e.id !== ui.form.id); delete n.over[ui.form.id]; commit(n, 'Dépense supprimée'); return true; }
});
/* cas data-ch de cet écran : payé d'avance (la date peut précéder le départ ; sur place, elle revient dans le séjour) */
Object.assign(CHG, {
  tripIco: el => { ui.form.ico = oneIco(el.value); return render(); },
  tripPre: el => { const f = ui.form, tr = tripOf(f.tid), t = T(), i = f.date ? E.toDay(f.date) : NaN; f.pre = el.checked; f.error = '';
    if (f.pre ? !(i <= tr.start) : !(i >= tr.start && i <= tr.end)) f.date = E.iso(f.pre ? Math.min(t, tr.start) : Math.min(Math.max(t, tr.start), tr.end)); return render(); }
});
