/* Prévisionnel · voyages et projets : la page d'un projet, ses feuilles et celles de ses dépenses.
   Dépend de : E.tripRun, tripAdv, tripLife, tripReserve (calc/engine.js), E.tripHome, tripTune, tripState, tripFind, tripPut, tripDrop, tripShort
   (calc/voyages.js), chainOf, tripLive (socle/etat.js), trStack, trDays (projet-jours.js), le panneau « Sur mesure » (sur-mesure.js), bestLivret
   (epargne/projets.js).
   Règle : le budget est réservé dès maintenant. « Je pars » : ses jours se le partagent, à la place du quotidien ; « Je reste » (tr.home) : le
   quotidien continue, le budget est à part ; « Sur mesure » (tr.adv) : chaque règle se choisit. Une dépense notée est une opération comme une autre,
   prise dans le budget : l'app retrouve seule la saisie où elle est sortie, sinon la prochaine mise à jour la reconnaît (solde/mise-a-jour.js). La
   vie de ces jours, même pas notée, est lue dans les soldes (tr.use). */
const tripOf = id => (S.trips || []).find(x => x.id === id);
/* l'émoji choisi pour un voyage ou un projet (tr.ico), ✈️ sinon ; tripIcos : ceux des voyages (« Je pars ») qui touchent [a, b], sans doublon */
const TRIP_ICO = '✈️', TRIP_ICOS = ['✈️', '🏖️', '⛷️', '🏕️', '🚗', '🚆', '🎄', '🎁', '🎂', '🎉', '💍', '👶', '🎸', '⚽', '🏠', '🛠️', '🎓', '📦'];
const tripIco = tr => esc((tr && tr.ico) || TRIP_ICO);
const tripIcos = (a, b) => [...new Set((S.trips || []).filter(x => !E.tripStay(x) && x.start <= b && x.end >= a).map(tripIco))].join('') || TRIP_ICO;
/* le premier signe tapé, émoji composé compris */
const oneIco = v => { const x = String(v || '').trim(); if (!x) return ''; return typeof Intl !== 'undefined' && Intl.Segmenter ? [...new Intl.Segmenter('fr', { granularity: 'grapheme' }).segment(x)].pop().segment : [...x].slice(-1)[0]; };
const icoPick = f => { const v = f.ico || TRIP_ICO, own = !TRIP_ICOS.includes(v); return `<div class="ic-g" role="group" aria-label="Émoji">${TRIP_ICOS.map(e => `<button class="ic-b${e === v ? ' on' : ''}" data-a="formSet" data-k="ico" data-v="${e}" aria-pressed="${e === v}" aria-label="${e}">${e}</button>`).join('')}<input class="ic-b ic-in${own ? ' on' : ''}" id="t-ico" value="${own ? esc(v) : ''}" placeholder="Autre" data-ch="tripIco" aria-label="Autre émoji, au clavier" autocomplete="off"></div>`; };
/* « Je pars », « Je reste », « Sur mesure » : ce que le projet fait de ses jours ; v : le mode, act : l'action, k : son champ de formulaire, more : à la place du texte */
const TRIP_MODE = [['0', 'Je pars', 'Ces jours se partagent ce budget, à la place du quotidien. Vos dépenses comptent, même pas notées ici.'], ['1', 'Je reste', 'Le quotidien continue comme d\'habitude : ce budget est à part, en plus.'], ['2', 'Sur mesure', 'Vous choisirez juste après ce que ces jours comptent, et comment.']];
const tripModes = (v, act, k, more) => `<div class="tr-m"><div class="tr-ms" role="group" aria-label="Pendant ces jours">${TRIP_MODE.map(([x, l]) => `<button class="${x === v ? 'on' : ''}" data-a="${act}"${k ? ` data-k="${k}"` : ''} data-v="${x}" aria-pressed="${x === v}">${l}</button>`).join('')}</div>${more || `<span class="mut">${TRIP_MODE[+v][2]}</span>`}</div>`;
const tripModeOf = tr => E.tripAdv(tr) ? '2' : tr.home ? '1' : '0';
/* où en est une dépense du projet, pour sa ligne */
const tripWhere = e => { const Z = E.tripState(S, e, T()), g = e.amount > 0; return Z.s === 'in' ? (Z.i === e.i ? '' : (g ? 'reçue le ' : 'débitée le ') + dm(Z.i)) : Z.s === 'wait' ? `<span class="tr-w">pas encore ${g ? 'reçue' : 'débitée'}</span>` : Z.s === 'next' ? 'prévue' : ''; };
/* « du 18 déc. au 29 déc. », « le mar. 22 déc. » pour un seul jour */
const tripFrom = tr => tr.start === tr.end ? 'le ' + dmw(tr.start) : `du ${E.parts(tr.start).m === E.parts(tr.end).m && tr.end - tr.start < 31 ? dm(tr.start).split(' ')[0] : dm(tr.start)} au ${dm(tr.end)}`;
/* « 18 → 22 », ou « 28 déc. → 3 janv. » d'un mois à l'autre */
const tripSpan = (a, b) => { const p = E.parts(a), q = E.parts(b); return a === b ? dm(a) : p.m === q.m && p.y === q.y ? p.d + ' → ' + q.d : dm(a) + ' → ' + dm(b); };
/* le bandeau bleu : ce qu'il reste pour aujourd'hui, avant le départ ce que chaque jour aura, à la fin le bilan */
function tripBand(tr, R, t) {
  const len = tr.end - tr.start + 1, end = dm(tr.end), life = R.lived + R.est, D = R.days.find(d => d.i === t);
  const box = (l, v, sub, more, small) => `<div class="bleed blue" style="padding:14px 18px;margin-top:16px"><div class="mut">${l}</div><div class="num" style="font-size:${small ? 44 : 52}px">${v}</div><div class="mut" style="font-size:12px;line-height:1.4">${sub}</div>${more || ''}</div>`;
  if (t > tr.end) {
    const spent = R.out + life, two = R.out > 0 && life > 0, perDay = R.life !== 'hab' && len > 1 && life > 0 ? Math.round((R.by.day + life) / len) : 0, put = tripLeft(tr, R, t), best = put ? bestLivret(put) : null;
    const say = [two ? `${trE(R.out)} notés et ${trE(life)} de vie` : R.life === 'hab' ? 'Le quotidien a continué à côté, hors de ce budget' : life > 0 ? 'D\'après vos soldes' : 'D\'après ce que vous avez noté', perDay ? `soit ${trE(perDay)} par jour${R.by.split + R.by.apart > 0 ? ' hors grosses dépenses' : ''}` : ''].filter(Boolean).join(', ') + '.';
    return box('Dépensé en tout', money(spent), say + (R.est ? ' Les derniers jours sont estimés, jusqu\'à votre prochaine mise à jour.' : ''),
      best ? `<div class="tr-end"><button class="btn pri" data-a="tripSweep" data-v="${put}">Mettre ${trE(put)} sur ${esc(addrName('s:' + best.id))}</button><button class="link" data-a="tripSweepNo">Non merci</button></div>` : '', true);
  }
  if (R.life === 'hab') return '';
  const kept = blDot('Ce qui reste du budget est retenu dans votre reste à vivre jusqu\'au ' + end), own = R.life === 'own';
  if (t < tr.start) { const res = E.tripReserve(S, tr, t); return box(len > 1 ? 'Par jour, à partir du ' + dm(tr.start) : 'Ce jour-là', money(R.days[0].plan), `${own ? 'Pris dans ce budget, à la place de votre budget habituel.' : len > 1 ? `Le budget encore libre, partagé entre les ${days(len)}.` : 'Tout ce que le budget laisse.'} ${res <= t ? kept : blDot('Mis de côté à la paie du ' + dm(res))}`); }
  if (!D || !D.on || R.left == null) return box('Aujourd\'hui', '–', 'Ce jour compte dans un autre voyage ou projet, en même temps que celui-ci.', '', true);
  const did = D.noted + (R.real ? D.life : 0), pause = t === tr.end ? 'Votre budget habituel reprend demain.' : blDot('Votre budget habituel est en pause jusqu\'au ' + end);
  const say = (did > 0 ? `${trE(did)} dépensés sur ${trE(D.plan)}` : `Rien de compté pour l'instant, sur ${trE(D.plan)}`) + (R.was > 0 ? `, avec ${trE(R.was)} gardés des jours d'avant` : R.was < 0 ? `, après ${trE(-R.was)} de trop les jours d'avant` : '');
  return R.left < 0 ? box('Dépassement aujourd\'hui', '−' + money(-R.left), `${say}${!own && R.per != null ? `. Les jours suivants : ${trE(R.per)} chacun` : ''}. ${pause}`) : box('Encore aujourd\'hui', money(R.left), `${say}${!own && R.per != null ? `, puis ${trE(R.per)} par jour` : ''}. ${pause}`);
}
/* projet terminé et tout vérifié par une saisie : ce qui n'a pas servi, à l'euro, à proposer à l'épargne (réglage sav), 0 sinon */
const tripLeft = (tr, R, t) => { const A = E.tripAdv(tr), v = Math.floor(R.rest / 100) * 100; return A && A.sav && !tr.swept && t > tr.end && t <= tr.end + 60 && S.anchor >= tr.end && v >= 500 ? v : 0; };
function tripView() {
  const tr = tripOf(ui.tripId); if (!tr) { ui.view = null; return home(); }
  const t = T(), A = E.tripAdv(tr), R = E.tripRun(S, tr, t), hab = R.life === 'hab', ex = S.extras.filter(e => e.trip === tr.id).sort((a, b) => b.i - a.i), len = tr.end - tr.start + 1, over = t > tr.end, soon = t < tr.start, parts = fmt(R.rest).split(','), nm = f => esc(trName(S, tr, f));
  const status = soon ? 'Dans ' + days(tr.start - t) : over ? 'Terminé' : len === 1 ? 'Aujourd\'hui' : 'Jour ' + (t - tr.start + 1) + ' sur ' + len, short = !over && R.free < 0 ? Math.ceil(E.tripShort(S, tr, t) / 100) * 100 : 0;
  /* les jours : la vie lue dans les soldes, ce qui est noté sur son jour, et la part des dépenses réparties */
  let chart = ''; if (!hab) { const D = trData(R, t), sp = D[0].share > 0, dn = R.by.day > 0, nEst = D.filter(d => d.est > 0).length;
    chart = `<h2 style="margin-top:18px">Jour par jour</h2><div style="margin-top:8px">${trDays(D, { t, lab: true, id: 'trip' })}</div>${trLgd([D.some(d => d.life > 0) && ['v', 'Vie'], (sp || dn) && ['n', sp && dn ? 'Dépenses notées' : sp ? nm(e => R.mode[e.id] === 'split') + ', par jour' : nm(e => R.mode[e.id] === 'day')], !over && ['p', 'Prévu'], D.some(d => d.life > Math.max(0, d.plan - d.noted)) && ['o', 'Au-delà du prévu']])}${nEst ? `<div class="mut tr-est">${nEst > 1 ? nEst + ' jours' : 'Un jour'} sans saisie, au montant prévu en attendant.</div>` : ''}${trShared(S, R)}`; }
  const seen = R.days.filter(d => d.on && d.life > 0), wait = R.days.filter(d => d.est > 0), rng = L => tripSpan(L[0].i, L[L.length - 1].i), n = R.by.split && len;
  const lifeRow = (L, v, l, s, a) => L.length ? `<${a ? `button data-a="${a}"` : 'div'} class="row"><span class="d">${rng(L)}</span><span class="grow">${l}<span class="sub">${s}</span></span><span class="${a ? 'down' : 'mut'}">−${money(v)}</span></${a ? 'button' : 'div'}>` : '';
  const how = e => { const m = R.mode[e.id], one = A && !hab && e.sp && e.sp !== A.big; return m === 'split' ? `répartie : ${trE(Math.round(Math.abs(e.amount) / n))} par jour` : one ? (m === 'day' ? 'sur son jour' : 'à part') : ''; };
  return `<main class="page" style="gap:0"><div style="display:flex;justify-content:space-between;align-items:center">${backLink()}<button class="btn" data-a="editTrip" data-v="${tr.id}">Modifier</button></div>
<div style="margin-top:8px;font-size:13px" class="mut">${tripIco(tr)} ${esc(tr.name)} · ${tripFrom(tr)} · ${status}</div>
<div class="num" style="white-space:nowrap;color:${R.rest < 0 ? '#C8261B' : '#101114'}">${S.settings.hidden ? '<span style="font-size:86px">••••</span>' : `<span style="font-size:86px">${parts[0]}</span><span style="font-size:38px">,${parts[1]}</span>`}</div>
<div class="mut">${R.rest < 0 ? 'au-delà des' : over ? 'pas dépensés sur' : 'restent sur'} ${money(tr.budget)} de budget${hab && !over && R.rest > 0 ? ', mis de côté jusqu\'au ' + dm(tr.end) : ''}</div>
${trStack(tr, R, over)}${short ? `<button class="btn tr-up" data-a="tripRaise" data-v="${short}">Porter le budget à ${trE(short)}</button>` : ''}
${over ? '' : tripModes(tripModeOf(tr), 'tripMode', '', A ? `<div class="tr-sm"><span>${tmSay(tr)}</span><button class="btn" data-a="tmOpen">Régler</button></div>` : '')}${tripBand(tr, R, t)}${chart}
<div style="display:flex;justify-content:space-between;align-items:center;margin-top:18px"><h2 style="margin:0">Dépenses</h2><button class="btn pri" data-a="newTripOp" data-v="${tr.id}">Ajouter</button></div>
${ex.map(e => { const w = [how(e), tripWhere(e)].filter(Boolean).join(' · '); return `<button class="row" data-a="editTripOp" data-v="${e.id}"><span class="d">${dm(e.i)}</span><span class="grow">${esc(e.label)}${w ? `<span class="sub">${w}</span>` : ''}</span><span class="${tone(e.amount)}">${signed(e.amount)}</span></button>`; }).join('')}${lifeRow(seen, R.lived, 'Vie courante', R.real ? 'd\'après vos soldes' : 'au montant prévu', 'goHist')}${lifeRow(wait, R.est, 'Vie estimée', 'jusqu\'à votre prochaine mise à jour')}${ex.length || seen.length || wait.length ? '' : `<div class="mut" style="margin-top:10px">Aucune dépense pour l'instant. ${hab ? 'Notez-les au fur et à mesure.' : soon ? 'Billets ou hôtel déjà payés : ajoutez-les, à leur date.' : 'Notez les grosses ; vos soldes diront le reste.'}</div>`}</main>`;
}
/* le mode d'un formulaire de projet : choisi à la main (f.home), sinon d'après l'émoji et le nom */
const tripFMode = f => f.home || (E.tripHome(f.name, f.ico) ? '1' : '0');
const tripFPills = f => { const tr = f.id && tripOf(f.id), v = tripFMode(f); return tripModes(v, 'formSet', 'home', v === '2' && tr && E.tripAdv(tr) ? `<span class="mut">${tmSay(tr)}</span>` : ''); };
const tripModeLive = () => { const el = document.getElementById('t-mode'); if (el) el.innerHTML = tripFPills(ui.form); };
function tripSheet() {
  const f = ui.form;
  return head(f.id ? 'Voyage ou projet' : 'Nouveau voyage ou projet') + field('Nom', 't-name', 'name', 'text', 'placeholder="Lisbonne, Noël…"') + icoPick(f) + `<div class="two"><label class="lab" for="t-start">Du<input id="t-start" class="in" type="date" value="${esc(f.start)}" data-in="form" data-v="start"></label><label class="lab" for="t-end">Au<input id="t-end" class="in" type="date" value="${esc(f.end)}" data-in="form" data-v="end"></label></div><div id="t-mode">${tripFPills(f)}</div>` +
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
  return `<div class="tr-q">Sur votre compte</div><div class="tr-m"><div class="tr-ms" role="group" aria-label="Sur votre compte">${[['wait', off], ['in', on + (l ? ' · ' + w : '')]].map(([v, x]) => `<button class="${D.v === v ? 'on' : ''}" data-a="formSet" data-k="st" data-v="${v}" aria-pressed="${D.v === v}">${x}</button>`).join('')}</div><span class="mut">${say}</span></div>`;
}
/* la dépense du formulaire, prête à enregistrer ; et l'état tel qu'il serait avec elle */
const tripOpNew = f => { const m = parse(f.amount), i = f.date ? E.toDay(f.date) : NaN; return m > 0 && i >= 0 ? { id: f.id || 'x' + Date.now(), i, amount: (f.sign === 'in' ? 1 : -1) * m, label: f.label.trim() || (f.sign === 'in' ? 'Remboursement' : 'Dépense'), trip: f.tid, dest: '', sp: f.sp || undefined } : null; };
/* « Sur mesure » : ce que cette dépense fait aux jours du projet ; f.sp, une exception pour elle seule, vide si elle suit le réglage du projet */
const TRIP_SP = [['day', 'Le jour même'], ['split', 'Répartie'], ['apart', 'À part']];
function tripOpDays(f) {
  const tr = tripOf(f.tid), a = E.tripAdv(tr); if (!a || a.life === 'hab' || f.sign === 'in') return '';
  const n = tr.end - tr.start + 1, v = (f.sp || a.big) === 'split' && n === 1 ? 'apart' : f.sp || a.big, x = tripOpNew(f), D = x && tripOpAt(f), st = x && tripLive(E.tripPut(S, x, D && D.v === 'in' ? D.k : null, D && D.u)), R = st && E.tripRun(st, st.trips.find(y => y.id === tr.id), T());
  const early = x && x.i < tr.start, what = v === 'split' ? (x ? `${trE(Math.round(-x.amount / n))} par jour sur ${days(n)}.` : `Une part chaque jour, sur ${days(n)}.`) : v === 'day' ? (early ? 'Payée avant le début : aucun jour ne la porte, elle est à part.' : a.life === 'own' ? 'Prise sur l\'argent de ce jour-là, ' + (a.carry && n > 1 ? 'puis des suivants s\'il ne suffit pas.' : 'et de lui seul.') : 'Prise sur l\'argent de ce jour-là.') : a.life === 'share' ? 'Sort du budget ; les jours se partagent ce qui reste.' : 'Sort du budget, sans toucher à l\'argent des jours.';
  return `<div class="tr-q">Dans les jours du projet</div><div class="tr-m"><div class="tr-ms" role="group" aria-label="Dans les jours du projet">${TRIP_SP.filter(([k]) => k !== 'split' || n > 1).map(([k, l]) => `<button class="${v === k ? 'on' : ''}" data-a="tripOpSp" data-v="${k}" aria-pressed="${v === k}">${l}</button>`).join('')}</div><span class="mut">${what} ${f.sp ? 'Choisi pour cette dépense seulement.' : 'Réglage du projet, à changer ici pour cette dépense seulement.'}</span></div>${R ? `<div class="tr-pv">${trDays(trData(R, T()), { h: 58, full: true, t: T() })}</div>` : ''}`;
}
const tripOpLive = () => { const h = (id, x) => { const el = document.getElementById(id); if (el) el.innerHTML = x; }; h('to-st', tripOpState(ui.form)); h('to-dy', tripOpDays(ui.form)); };
function tripOpSheet() {
  const f = ui.form, tr = tripOf(f.tid), hm = !!tr.home || E.tripHome(tr.name, tr.ico), soon = !hm && T() < tr.start;
  return head('Dépense · ' + esc(tr.name)) + amountBox('f-amount', f.amount, 'data-in="form" data-v="amount" data-auto aria-label="Montant"', f.sign === 'in' ? 'plus' : 'minus', f.sign === 'in' ? '+' : '−') + signChips() +
    field('Libellé', 'f-label', 'label', 'text', `placeholder="${hm ? 'Cadeau' : soon ? 'Billets de train' : 'Restaurant'}"`) + field('Date', 'f-date', 'date', 'date', `max="${E.iso(tr.end)}"`) +
    `<div style="display:flex;flex-wrap:wrap;gap:6px">${(hm ? ['Cadeau', 'Courses', 'Décoration', 'Matériel', 'Sortie', 'Transport'] : soon ? ['Billets', 'Hôtel', 'Location', 'Assurance', 'Visite'] : ['Restaurant', 'Courses', 'Transport', 'Visite', 'Souvenirs', 'Sortie']).map(l => `<button class="btn" style="min-height:30px;font-size:12px;padding:0 10px" data-a="formSet" data-k="label" data-v="${l}">${l}</button>`).join('')}</div><div id="to-dy">${tripOpDays(f)}</div><div id="to-st">${tripOpState(f)}</div>` +
    (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') + `<div style="display:flex;justify-content:space-between;align-items:center">${f.id ? '<button class="btn danger" data-a="deleteTripOp">Supprimer</button>' : '<span></span>'}<button class="btn pri" data-a="saveTripOp">Enregistrer</button></div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  openTrip: v => { ui.tripId = v; ui.view = 'trip'; ui.tab = 'home'; ui.sheet = null; window.scrollTo(0, 0); },
  newTrip: () => { ui.form = Object.assign(nf(), { name: '', ico: '', home: '', start: E.iso(T() + 7), end: E.iso(T() + 10), budget: '' }); ui.sheet = 'trip'; },
  editTrip: v => { const tr = tripOf(v); ui.form = Object.assign(nf(), { id: tr.id, name: tr.name, ico: tr.ico || '', home: tripModeOf(tr), start: E.iso(tr.start), end: E.iso(tr.end), budget: plain(tr.budget) }); ui.sheet = 'trip'; },
  saveTrip: () => {
    const f = ui.form, b = parse(f.budget), a = f.start ? E.toDay(f.start) : NaN, z = f.end ? E.toDay(f.end) : NaN;
    if (!f.name.trim()) { f.error = 'Donnez un nom.'; return; } if (!(z >= a)) { f.error = 'La fin doit suivre le début.'; return; } if (!(b > 0)) { f.error = 'Indiquez un budget.'; return; }
    const n = E.copy(S), v = tripFMode(f), id = f.id || 't' + Date.now(), o = { name: f.name.trim(), start: a, end: z, budget: b, ico: f.ico && f.ico !== TRIP_ICO ? f.ico : undefined }; n.trips = n.trips || [];
    /* « Sur mesure » se règle dans son panneau, ouvert ensuite ; d'ici là, le mode que l'émoji ou le nom désigne */
    let k = n.trips.findIndex(x => x.id === id); if (k < 0) k = n.trips.push(E.tripTune({ id }, null, v === '1' || (v === '2' && E.tripHome(f.name, f.ico)))) - 1; else if (v !== '2') n.trips[k] = E.tripTune(n.trips[k], null, v === '1');
    const tr = Object.assign(n.trips[k], o); ui.tripId = id; ui.view = 'trip'; ui.tab = 'home'; commit(n, f.id ? 'Modifié' : 'Budget réservé'); if (v === '2' && !E.tripAdv(tr)) { ui.flash = ''; A.tmOpen(); render(); } return true;
  },
  tripMode: v => { const tr = tripOf(ui.tripId); if (!tr || tripModeOf(tr) === v) return; if (v === '2') return A.tmOpen(); const n = E.copy(S), k = n.trips.findIndex(x => x.id === tr.id); n.trips[k] = E.tripTune(n.trips[k], null, v === '1'); commit(n, v === '1' ? 'Le quotidien continue' : 'Le budget remplace le quotidien'); return true; },
  tripRaise: v => { const n = E.copy(S), tr = n.trips.find(x => x.id === ui.tripId); if (!tr) return; tr.budget = Number(v); commit(n, 'Budget porté à ' + trE(tr.budget)); return true; },
  /* le reste d'un projet terminé, vers le livret le mieux rémunéré qui a la place : la feuille de virement, préremplie */
  tripSweep: v => { const tr = tripOf(ui.tripId), m = Number(v), best = bestLivret(m), cc = (S.banks || [])[0]; if (!tr || !best || !cc) return; ui.form = Object.assign(nf(), { from: 'cc:' + cc.id, to: 's:' + best.id, amount: plain(m), date: E.iso(T()), lab: 'Reste : ' + tr.name, rule: false, seen: false, tripFor: tr.id }); ui.sheet = 'move'; },
  tripSweepNo: () => { const n = E.copy(S), tr = n.trips.find(x => x.id === ui.tripId); if (!tr) return; tr.swept = T(); commit(n, 'Laissé sur le compte'); return true; },
  /* ses dépenses déjà débitées restent dans l'historique : l'argent est bien sorti ces jours-là */
  deleteTrip: () => { const n = E.copy(S), id = ui.form.id; n.extras.forEach(e => { if (e.trip === id) delete n.over[e.id]; }); n.trips = n.trips.filter(x => x.id !== id); n.extras = n.extras.filter(e => e.trip !== id); navBack(); commit(n, 'Supprimé'); return true; },
  newTripOp: v => { const tr = tripOf(v); ui.form = Object.assign(nf(), { tid: v, sign: 'out', amount: '', label: '', st: '', sp: '', date: E.iso(Math.min(T(), tr.end)) }); ui.sheet = 'tripop'; },
  editTripOp: v => { const e = S.extras.find(x => x.id === v); ui.form = Object.assign(nf(), { tid: e.trip, id: e.id, sign: e.amount > 0 ? 'in' : 'out', amount: plain(Math.abs(e.amount)), label: e.label, st: '', sp: e.sp || '', date: E.iso(e.i) }); ui.sheet = 'tripop'; },
  saveTripOp: () => {
    const f = ui.form, tr = tripOf(f.tid), m = parse(f.amount), i = f.date ? E.toDay(f.date) : NaN;
    if (!(m > 0)) { f.error = 'Indiquez un montant.'; return; } if (!(i <= tr.end)) { f.error = 'Date au plus tard le dernier jour.'; return; }
    const D = tripOpAt(f), x = tripOpNew(f);
    commit(E.tripPut(S, x, D && D.v === 'in' ? D.k : null, D && D.u), D && D.v === 'in' && D.k >= 0 ? 'Enregistrée, historique à jour' : 'Dépense enregistrée'); return true;
  },
  /* le choix du projet n'est pas une exception */
  tripOpSp: v => { const a = E.tripAdv(tripOf(ui.form.tid)); ui.form.sp = a && v !== a.big ? v : ''; },
  deleteTripOp: () => { commit(E.tripDrop(S, ui.form.id), 'Dépense supprimée'); return true; }
});
/* cas data-ch de cet écran : l'émoji tapé au clavier */
Object.assign(CHG, {
  tripIco: el => { ui.form.ico = oneIco(el.value); return render(); }
});
