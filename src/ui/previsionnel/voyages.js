/* Prévisionnel · voyages et projets : la page d'un projet, ses feuilles et celles de ses dépenses.
   Dépend de : E.tripRest, E.tripPre, E.tripPlan (calc/engine.js), E.tripHome, tripState, tripFind, tripPut, tripDrop (calc/voyages.js),
   weekDays (calc/history.js), chainOf (socle/etat.js).
   Règle : le budget est réservé dès maintenant. « Je pars » : il remplace le quotidien pendant le séjour, réparti par jour ; « Je reste »
   (tr.home) : le quotidien continue, le budget est à part. Une dépense notée est une opération comme une autre, prise dans le budget : l'app
   retrouve seule la saisie où elle est sortie, sinon la prochaine mise à jour la reconnaît (solde/mise-a-jour.js). */
const tripOf = id => (S.trips || []).find(x => x.id === id);
/* l'émoji choisi pour un voyage ou un projet (tr.ico), ✈️ sinon ; tripIcos : ceux des voyages (« Je pars ») qui touchent [a, b], sans doublon */
const TRIP_ICO = '✈️', TRIP_ICOS = ['✈️', '🏖️', '⛷️', '🏕️', '🚗', '🚆', '🎄', '🎁', '🎂', '🎉', '💍', '👶', '🎸', '⚽', '🏠', '🛠️', '🎓', '📦'];
const tripIco = tr => esc((tr && tr.ico) || TRIP_ICO);
const tripIcos = (a, b) => [...new Set((S.trips || []).filter(x => !x.home && x.start <= b && x.end >= a).map(tripIco))].join('') || TRIP_ICO;
/* le premier signe tapé, émoji composé compris */
const oneIco = v => { const x = String(v || '').trim(); if (!x) return ''; return typeof Intl !== 'undefined' && Intl.Segmenter ? [...new Intl.Segmenter('fr', { granularity: 'grapheme' }).segment(x)].pop().segment : [...x].slice(-1)[0]; };
const icoPick = f => { const v = f.ico || TRIP_ICO, own = !TRIP_ICOS.includes(v); return `<div class="ic-g" role="group" aria-label="Émoji">${TRIP_ICOS.map(e => `<button class="ic-b${e === v ? ' on' : ''}" data-a="formSet" data-k="ico" data-v="${e}" aria-pressed="${e === v}" aria-label="${e}">${e}</button>`).join('')}<input class="ic-b ic-in${own ? ' on' : ''}" id="t-ico" value="${own ? esc(v) : ''}" placeholder="Autre" data-ch="tripIco" aria-label="Autre émoji, au clavier" autocomplete="off"></div>`; };
/* « Je pars » / « Je reste » : ce que le projet fait du quotidien ; act : l'action, k : son champ de formulaire */
const TRIP_MODE = [['0', 'Je pars', 'Le quotidien s\'arrête pendant ces jours : ce budget le remplace.'], ['1', 'Je reste', 'Le quotidien continue comme d\'habitude : ce budget est à part, en plus.']];
const tripModes = (home, act, k) => { const v = home ? '1' : '0'; return `<div class="tr-m"><div class="tr-ms" role="group" aria-label="Pendant ces jours">${TRIP_MODE.map(([x, l]) => `<button class="${x === v ? 'on' : ''}" data-a="${act}"${k ? ` data-k="${k}"` : ''} data-v="${x}" aria-pressed="${x === v}">${l}</button>`).join('')}</div><span class="mut">${TRIP_MODE[+v][2]}</span></div>`; };
/* où en est une dépense du projet, pour sa ligne */
const tripWhere = e => { const Z = E.tripState(S, e, T()), g = e.amount > 0; return Z.s === 'in' ? (Z.i === e.i ? '' : (g ? 'reçue le ' : 'débitée le ') + dm(Z.i)) : Z.s === 'wait' ? `<span class="tr-w">pas encore ${g ? 'reçue' : 'débitée'}</span>` : Z.s === 'next' ? 'prévue' : ''; };
function tripView() {
  const tr = tripOf(ui.tripId); if (!tr) { ui.view = null; return home(); }
  const t = T(), hm = !!tr.home, ex = S.extras.filter(e => e.trip === tr.id).sort((a, b) => b.i - a.i), spent = -ex.reduce((a, e) => a + e.amount, 0), rest = tr.budget - spent, len = tr.end - tr.start + 1;
  const pre = E.tripPre(S, tr), exS = ex.filter(e => !E.tripEarly(tr, e)), spentS = spent - pre, over = t > tr.end;
  const left = over ? 0 : tr.end - Math.max(t, tr.start) + 1, per = left ? Math.round(rest / left) : null, target = Math.max(0, tr.budget - pre) / len, parts = fmt(rest).split(',');
  const gap = rest, gw = ecartWord(gap), gt = gw === 'dans le prévu' ? 'Dans le prévu' : (gap < 0 ? '−' : '+') + money(Math.abs(gap));
  const status = t < tr.start ? 'Dans ' + days(tr.start - t) : over ? 'Terminé' : 'Jour ' + (t - tr.start + 1) + ' sur ' + len;
  const box = (l, v, sub, more) => `<div class="bleed blue" style="padding:14px 18px;margin-top:16px"><div class="mut">${l}</div><div class="num" style="font-size:${over ? 44 : 52}px">${v}</div><div class="mut" style="font-size:12px">${sub}</div>${more || ''}</div>`;
  let band, chart = '';
  if (hm) band = over ? box('Bilan', gt, `${money(spent)} dépensés sur ${money(tr.budget)}${gw === 'dans le prévu' ? '' : ' · ' + gw}`) : '';
  else {
    /* les soldes du séjour : ce qui est sorti sans être noté ici (les dépenses notées sont des opérations, déjà à part) */
    const day = [...Array(len)].map((_, k) => -exS.filter(e => e.i === tr.start + k).reduce((a, e) => a + e.amount, 0)), mx = Math.max(target * 1.4, ...day, 1), W = 340, H = 90, bw = W / len;
    const SD = (S.log || []).length ? weekDays(tr.start, len) : [], cov = SD.reduce((x, d) => x + d.cov, 0), un = Math.round(SD.reduce((x, d) => x + d.spent, 0)), nc = SD.filter(d => d.cov > 0).length;
    const solde = cov > 0 ? `<div style="font-size:13px;margin-top:6px;color:#DCE0FF;line-height:1.35">${un > 1000 ? `D'après vos soldes, environ ${money(un)} de plus dépensés ${over ? 'sur la période' : 'depuis le début'}, pas notés ici` : 'Vos soldes ne montrent rien de plus que ce qui est noté ici'}${nc < Math.min(len, t - tr.start + 1) ? ' (sur ' + days(nc) + ' couvert' + (nc > 1 ? 's' : '') + ' par vos saisies)' : ''}.</div>` : '';
    band = over ? box('Bilan', gt, `${money(spent)} dépensés sur ${money(tr.budget)}${pre ? ', dont ' + money(pre) + ' avant le départ' : ''}, soit ${money(Math.round(spentS / len))} par jour pour ${money(Math.round(target))} prévus${gw === 'dans le prévu' ? '' : ' · ' + gw}`, solde)
      : box(t < tr.start ? 'Par jour sur la période' : 'Par jour, aujourd\'hui compris', per === null ? '–' : money(t < tr.start ? Math.round(rest / len) : per), `Ce qui reste du budget est retenu dans votre reste à vivre jusqu'au ${dm(tr.end)} inclus.`, solde);
    chart = `<h2 style="margin-top:18px">Jour par jour</h2><svg viewBox="0 0 ${W} ${H}" style="width:100%;height:${H}px;display:block" role="img" aria-label="Dépenses par jour">${day.map((v, k) => `<rect x="${(k * bw + bw * .15).toFixed(1)}" y="${(H - 14 - Math.max(0, v) / mx * (H - 20)).toFixed(1)}" width="${(bw * .7).toFixed(1)}" height="${(Math.max(0, v) / mx * (H - 20)).toFixed(1)}" rx="2" fill="${v > target ? '#C8261B' : '#101114'}" ${tr.start + k > t ? 'opacity=".25"' : ''}/>`).join('')}<path d="M0 ${(H - 14 - target / mx * (H - 20)).toFixed(1)}H${W}" stroke="#2236D9" stroke-dasharray="4 3"/><text x="0" y="${H - 2}" font-size="10" fill="#575A63">${dm(tr.start)}</text><text x="${W}" y="${H - 2}" font-size="10" fill="#575A63" text-anchor="end">${dm(tr.end)}</text></svg>
<div class="mut" style="font-size:12px">Pointillés : ${money(Math.round(target))} par jour pour tenir le budget.</div>`;
  }
  return `<main class="page" style="gap:0"><div style="display:flex;justify-content:space-between;align-items:center"><button class="link" data-a="view" data-v="">‹ Solde</button><button class="btn" data-a="editTrip" data-v="${tr.id}">Modifier</button></div>
<div style="margin-top:8px;font-size:13px" class="mut">${tripIco(tr)} ${esc(tr.name)} · du ${dm(tr.start)} au ${dm(tr.end)} · ${status}</div>
<div class="num" style="white-space:nowrap;color:${rest < 0 ? '#C8261B' : '#101114'}">${S.settings.hidden ? '<span style="font-size:86px">••••</span>' : `<span style="font-size:86px">${parts[0]}</span><span style="font-size:38px">,${parts[1]}</span>`}</div>
<div class="mut">restent sur ${money(tr.budget)} de budget${!hm && pre ? ` · ${money(pre)} avant le départ` : hm && !over && rest > 0 ? ', mis de côté jusqu\'au ' + dm(tr.end) : ''}</div>
<div style="height:10px;border-radius:5px;background:#E3E4E8;margin-top:10px;overflow:hidden"><div style="height:10px;width:${Math.min(100, Math.max(0, spent / tr.budget * 100)).toFixed(1)}%;background:${rest < 0 ? '#C8261B' : !hm && pre > 0 ? `linear-gradient(90deg,#8F9BEC ${(Math.min(1, pre / Math.max(1, spent)) * 100).toFixed(1)}%,#2236D9 0)` : '#2236D9'}"></div></div>
${over ? '' : tripModes(hm, 'tripMode')}${band}${chart}
<div style="display:flex;justify-content:space-between;align-items:center;margin-top:18px"><h2 style="margin:0">Dépenses</h2><button class="btn pri" data-a="newTripOp" data-v="${tr.id}">Ajouter</button></div>
${ex.length ? ex.map(e => { const w = tripWhere(e); return `<button class="row" data-a="editTripOp" data-v="${e.id}"><span class="d">${dm(e.i)}</span><span class="grow">${esc(e.label)}${w ? `<span class="sub">${w}</span>` : ''}</span><span class="${tone(e.amount)}">${signed(e.amount)}</span></button>`; }).join('') : `<div class="mut">Aucune dépense pour l'instant. ${hm ? 'Notez-les au fur et à mesure.' : t < tr.start ? 'Billets ou hôtel déjà payés : ajoutez-les, à leur date.' : 'Ajoutez-les au fil du séjour, même approximatives.'}</div>`}</main>`;
}
/* le mode d'un formulaire de projet : choisi à la main (f.home), sinon d'après l'émoji et le nom */
const tripFHome = f => f.home ? f.home === '1' : E.tripHome(f.name, f.ico);
const tripModeLive = () => { const el = document.getElementById('t-mode'); if (el) el.innerHTML = tripModes(tripFHome(ui.form), 'formSet', 'home'); };
function tripSheet() {
  const f = ui.form;
  return head(f.id ? 'Voyage ou projet' : 'Nouveau voyage ou projet') + field('Nom', 't-name', 'name', 'text', 'placeholder="Lisbonne, Noël…"') + icoPick(f) + `<div class="two"><label class="lab" for="t-start">Du<input id="t-start" class="in" type="date" value="${esc(f.start)}" data-in="form" data-v="start"></label><label class="lab" for="t-end">Au<input id="t-end" class="in" type="date" value="${esc(f.end)}" data-in="form" data-v="end"></label></div><div id="t-mode">${tripModes(tripFHome(f), 'formSet', 'home')}</div>` +
    `<div class="mut">Budget total</div>` + amountBox('t-budget', f.budget, 'data-in="form" data-v="budget" aria-label="Budget"', 'minus', '−') +
    '<div class="mut">Tout compris, même ce qui est déjà payé : vous le noterez ensuite.</div>' +
    (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') + `<div style="display:flex;justify-content:space-between;align-items:center">${f.id ? '<button class="btn danger" data-a="deleteTrip">Supprimer</button>' : '<span></span>'}<button class="btn pri" data-a="saveTrip">Enregistrer</button></div>`;
}
/* Où en est la dépense du formulaire : null si elle est datée après la dernière saisie (la suivante la reconnaîtra) ; sinon v ('wait' ou 'in'),
   la saisie k où elle est sortie (celle qu'elle a déjà, celle où l'argent manque, ou la première qui a pu la voir) et u, ce qui y manquait.
   D'office : ce qui est déjà enregistré, sinon la saisie trouvée, sinon « pas encore ». f.st : le choix fait d'un toucher. */
function tripOpAt(f) {
  const i = f.date ? E.toDay(f.date) : NaN, m = parse(f.amount), old = f.id && S.extras.find(e => e.id === f.id), Z = old ? E.tripState(S, old, T()) : { s: 'new' };
  if (!(i >= 0) || (i > S.anchor && !(Z.s === 'in' && i <= Z.i + 5))) return null;
  if (Z.s === 'in' && i <= Z.i + 5) return { v: f.st || 'in', k: Z.k };
  const st = old ? E.tripDrop(S, f.id) : S, F = m > 0 ? E.tripFind(st, chainOf(st), { id: f.id || '', i, amount: (f.sign === 'in' ? 1 : -1) * m, trip: f.tid }) : null;
  if (F) return { v: f.st || (Z.s === 'wait' ? 'wait' : 'in'), k: F.k, u: F.u, found: true };
  return { v: f.st || (Z.s === 'old' ? 'in' : 'wait'), k: Z.s === 'old' ? -1 : E.tripHold(S, i) };
}
function tripOpState(f) {
  const g = f.sign === 'in', D = tripOpAt(f), i = f.date ? E.toDay(f.date) : NaN; if (!D) return i <= T() ? `<div class="mut">Votre prochaine mise à jour la reconnaîtra dans votre solde.</div>` : '';
  const l = D.k >= 0 ? S.log[D.k] : null, on = g ? 'Déjà reçue' : 'Déjà débitée', off = g ? 'Pas encore reçue' : 'Pas encore débitée', w = l ? dm(l.i) : '';
  const say = D.v === 'in' ? (l ? `${D.found ? (g ? 'Votre solde a monté' : 'Il manquait cet argent') + ' à la mise à jour du ' + w : 'Rangée dans la mise à jour du ' + w} : l'historique l'affichera par son nom.` : 'Déjà comptée dans vos soldes.') : 'Votre prochaine mise à jour la reconnaîtra dans votre solde.';
  return `<div class="tr-m"><div class="tr-ms" role="group" aria-label="Sur votre compte">${[['wait', off], ['in', on + (l ? ' · ' + w : '')]].map(([v, x]) => `<button class="${D.v === v ? 'on' : ''}" data-a="formSet" data-k="st" data-v="${v}" aria-pressed="${D.v === v}">${x}</button>`).join('')}</div><span class="mut">${say}</span></div>`;
}
const tripOpLive = () => { const el = document.getElementById('to-st'); if (el) el.innerHTML = tripOpState(ui.form); };
function tripOpSheet() {
  const f = ui.form, tr = tripOf(f.tid), hm = !!tr.home, soon = !hm && T() < tr.start;
  return head((f.id ? 'Dépense' : 'Dépense · ') + (f.id ? '' : esc(tr.name))) + amountBox('f-amount', f.amount, 'data-in="form" data-v="amount" data-auto aria-label="Montant"', f.sign === 'in' ? 'plus' : 'minus', f.sign === 'in' ? '+' : '−') + signChips() +
    field('Libellé', 'f-label', 'label', 'text', `placeholder="${hm ? 'Cadeau' : soon ? 'Billets de train' : 'Restaurant'}"`) + field('Date', 'f-date', 'date', 'date', `max="${E.iso(tr.end)}"`) +
    `<div style="display:flex;flex-wrap:wrap;gap:6px">${(hm ? ['Cadeau', 'Courses', 'Décoration', 'Matériel', 'Sortie', 'Transport'] : soon ? ['Billets', 'Hôtel', 'Location', 'Assurance', 'Visite'] : ['Restaurant', 'Courses', 'Transport', 'Visite', 'Souvenirs', 'Sortie']).map(l => `<button class="btn" style="min-height:30px;font-size:12px;padding:0 10px" data-a="formSet" data-k="label" data-v="${l}">${l}</button>`).join('')}</div><div id="to-st">${tripOpState(f)}</div>` +
    (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') + `<div style="display:flex;justify-content:space-between;align-items:center">${f.id ? '<button class="btn danger" data-a="deleteTripOp">Supprimer</button>' : '<span></span>'}<button class="btn pri" data-a="saveTripOp">Enregistrer</button></div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  openTrip: v => { ui.tripId = v; ui.view = 'trip'; ui.tab = 'home'; ui.sheet = null; window.scrollTo(0, 0); },
  newTrip: () => { ui.form = Object.assign(nf(), { name: '', ico: '', home: '', start: E.iso(T() + 7), end: E.iso(T() + 10), budget: '' }); ui.sheet = 'trip'; },
  editTrip: v => { const tr = tripOf(v); ui.form = Object.assign(nf(), { id: tr.id, name: tr.name, ico: tr.ico || '', home: tr.home ? '1' : '0', start: E.iso(tr.start), end: E.iso(tr.end), budget: plain(tr.budget) }); ui.sheet = 'trip'; },
  saveTrip: () => {
    const f = ui.form, b = parse(f.budget), a = f.start ? E.toDay(f.start) : NaN, z = f.end ? E.toDay(f.end) : NaN;
    if (!f.name.trim()) { f.error = 'Donnez un nom.'; return; } if (!(z >= a)) { f.error = 'La fin doit suivre le début.'; return; } if (!(b > 0)) { f.error = 'Indiquez un budget.'; return; }
    const n = E.copy(S); n.trips = n.trips || []; const tr = { id: f.id || 't' + Date.now(), name: f.name.trim(), start: a, end: z, budget: b, ico: f.ico && f.ico !== TRIP_ICO ? f.ico : undefined, home: tripFHome(f) ? 1 : undefined };
    if (f.id) Object.assign(n.trips.find(x => x.id === f.id), tr); else n.trips.push(tr);
    ui.tripId = tr.id; ui.view = 'trip'; ui.tab = 'home'; commit(n, f.id ? 'Modifié' : 'Budget réservé'); return true;
  },
  tripMode: v => { const n = E.copy(S), tr = n.trips.find(x => x.id === ui.tripId); if (!tr || !!tr.home === (v === '1')) return; tr.home = v === '1' ? 1 : undefined; commit(n, tr.home ? 'Le quotidien continue' : 'Le budget remplace le quotidien'); return true; },
  /* ses dépenses déjà débitées restent dans l'historique : l'argent est bien sorti ces jours-là */
  deleteTrip: () => { const n = E.copy(S), id = ui.form.id; n.extras.forEach(e => { if (e.trip === id) delete n.over[e.id]; }); n.trips = n.trips.filter(x => x.id !== id); n.extras = n.extras.filter(e => e.trip !== id); ui.view = null; commit(n, 'Supprimé'); return true; },
  newTripOp: v => { const tr = tripOf(v); ui.form = Object.assign(nf(), { tid: v, sign: 'out', amount: '', label: '', st: '', date: E.iso(Math.min(T(), tr.end)) }); ui.sheet = 'tripop'; },
  editTripOp: v => { const e = S.extras.find(x => x.id === v); ui.form = Object.assign(nf(), { tid: e.trip, id: e.id, sign: e.amount > 0 ? 'in' : 'out', amount: plain(Math.abs(e.amount)), label: e.label, st: '', date: E.iso(e.i) }); ui.sheet = 'tripop'; },
  saveTripOp: () => {
    const f = ui.form, tr = tripOf(f.tid), m = parse(f.amount), i = f.date ? E.toDay(f.date) : NaN;
    if (!(m > 0)) { f.error = 'Indiquez un montant.'; return; } if (!(i <= tr.end)) { f.error = 'Date au plus tard le dernier jour.'; return; }
    const D = tripOpAt(f), x = { id: f.id || 'x' + Date.now(), i, amount: (f.sign === 'in' ? 1 : -1) * m, label: f.label.trim() || (f.sign === 'in' ? 'Remboursement' : 'Dépense'), trip: tr.id, dest: '' };
    commit(E.tripPut(S, x, D && D.v === 'in' ? D.k : null, D && D.u), D && D.v === 'in' && D.k >= 0 ? 'Enregistrée, historique à jour' : 'Dépense enregistrée'); return true;
  },
  deleteTripOp: () => { commit(E.tripDrop(S, ui.form.id), 'Dépense supprimée'); return true; }
});
/* cas data-ch de cet écran : l'émoji tapé au clavier */
Object.assign(CHG, {
  tripIco: el => { ui.form.ico = oneIco(el.value); return render(); }
});
