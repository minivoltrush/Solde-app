/* Patrimoine · virements entre comptes (courants, livrets, Bourse) : immédiats ou programmés, avertissements, journal.
   Dépend de : banques, livrets, comptes de Bourse, E.moveIn et E.moveOut (calc/epargne.js), les poches d'un livret (epargne/poches.js : potChips, potOk, potSet,
   potFx, potRav, potE). Le moteur compte les virements programmés côté compte courant (E.ops).
   Règle : un virement n'est jamais une dépense ; immédiat, il s'applique aux soldes saisis ; programmé, il entre dans la projection. */
function addrList() {
  const out = [];
  (S.banks || []).forEach(b => out.push({ a: 'cc:' + b.id, l: b.name, g: isWallet(b) ? 'Cartes prépayées' : 'Comptes courants' }));
  (S.savings || []).forEach(a => out.push({ a: 's:' + a.id, l: (a.name || (E.SAVING_TYPES[a.type] || {}).label || 'Livret') + (a.bank ? ' · ' + a.bank : ''), g: 'Épargne' }));
  (S.invest.accounts || []).filter(x => x.env !== 'Assurance vie').forEach(x => out.push({ a: 'i:' + x.id, l: (envName(x.env) || 'Bourse') + (x.bank ? ' · ' + x.bank : '') + ' (espèces)', g: 'Bourse' }));
  return out;
}
const addrName = a => { const x = addrList().find(y => y.a === a); return x ? x.l.replace(' (espèces)', '') : a === 'cc' ? 'Compte courant' : 'Compte supprimé'; };
const addrOf = d => !d ? '' : d === 'bourse' ? 'bourse' : /^(cc|s|i):/.test(d) ? d : 's:' + d;  /* destination d'une opération : id brut = livret */
/* versé sur un compte de Bourse depuis le début (en euros) : virements et versements programmés arrivés (E.invIn, calc/programme.js) */
const invFlow = accId => E.invIn(S, T(), 'i:' + accId).reduce((x, o) => x + o.a, 0) / 100;
const depOf = a => (a && a.dep || 0) + Math.round(invFlow(a.id) * 100);
/* Avertissements d'un mouvement ; st : l'état sans lui */
function moveWarn(f, st) {
  const W = [], m = parse(f.amount || '') || 0, t = T(), from = f.from || '', to = f.to || '', acc = id => (S.invest.accounts || []).find(x => x.id === id), sav = id => (S.savings || []).find(x => x.id === id);
  if (from && from === to) W.push(['err', 'Choisissez deux comptes différents.']);
  if (from.startsWith('i:')) { const a = acc(from.slice(2)); if (a && a.env === 'PEA') { const y = a.open ? (t - a.open) / 365.25 : 0; W.push(y >= 5 ? ['info', 'PEA de plus de 5 ans : retrait possible sans clôture ; les gains ne paient plus d\'impôt sur le revenu, seulement les prélèvements sociaux.'] : ['warn', 'Avant 5 ans, un retrait clôture en principe votre PEA (sauf exceptions : création d\'entreprise, invalidité, licenciement…). Les gains sont alors imposés.']); } if (a && a.env === 'PER') W.push(['warn', 'Un PER est bloqué jusqu\'à la retraite, sauf déblocage anticipé (achat de la résidence principale, accidents de la vie).']); }
  if (from.startsWith('s:')) { const a = sav(from.slice(2)); if (a) { if (a.type === 'av') { const o = a.av && a.av.open || (a.start && a.start.i); if (o && (t - o) / 365.25 < 8) W.push(['warn', 'Assurance vie de moins de 8 ans : les gains compris dans ce retrait sont imposés sans l\'abattement annuel.']); } if (a.type === 'pel') W.push(['warn', 'Un retrait sur un PEL entraîne sa clôture.']); if (a.type === 'cat') W.push(['warn', 'Compte à terme : un retrait avant l\'échéance fait souvent perdre tout ou partie des intérêts.']); if (a.type === 'parts') W.push(['info', 'Parts sociales : remboursées à leur valeur d\'achat, souvent avec un délai.']); if (m) { const v = E.savingAt(a, t, E.savingOps(st, a, t)); if (m > v) W.push(['warn', 'Le livret ne contient que ' + money(v) + '.']); } } }
  if (to.startsWith('s:') && m) { const a = sav(to.slice(2)); if (a) { const ty = E.SAVING_TYPES[a.type] || {}; if (ty.cap) { const v = E.savingAt(a, Math.max(t, E.toDay(f.date || E.iso(t))), E.savingOps(st, a, YEND() + 400)), room = Math.max(0, ty.cap - v); if (m > room) W.push(['cap', room ? 'Plafond de ' + fmt(ty.cap).replace(',00', '') + ' : seuls ' + money(room) + ' peuvent encore être versés sur ce livret.' : 'Ce livret est plein (plafond de ' + fmt(ty.cap).replace(',00', '') + ', hors intérêts) : le versement serait refusé par la banque.', room]); } } }
  if (to.startsWith('i:') && m) { const a = acc(to.slice(2)); if (a && a.env === 'PEA' && depOf(a) + m > PEA_CAP) W.push(['warn', 'Versements limités à 150 000 € sur un PEA : il reste ' + money(Math.max(0, PEA_CAP - depOf(a))) + '.']); }
  return W;
}
/* ---------- La feuille d'un virement ----------
   ui.form : { id (modification), from, to : adresses, amount, date, lab, rule : chaque mois, seen : la dernière saisie le compte déjà,
   pot : la poche servie, potF : celle dont l'argent sort (epargne/poches.js), back : on revient à la fiche de cette poche } ;
   mode 'hist' : un écart de l'historique était ce virement (hi : son jour, ht : son heure). Préparé par un autre écran : surplusFor (fin de cycle),
   tripFor (reste d'un projet), wake (argent réveillé).
   Ce que la feuille annonce est essayé par mvPut sur une copie légère de S : c'est la même fonction qui enregistre. */
const mvAmt = f => Math.abs(parse(String(f.amount || '').trim()) || 0), mvDay = f => f.mode === 'hist' ? f.hi : E.toDay(f.date || E.iso(T()));
/* un versement de chaque mois part d'un compte courant, vers un livret ou la Bourse */
const mvCan = f => /^cc:/.test(f.from || '') && !!f.to && !/^cc:/.test(f.to) && !f.id && f.mode !== 'hist';
/* une copie de S où un virement peut entrer et sortir sans toucher à S */
const mvCopy = () => Object.assign({}, S, { banks: (S.banks || []).map(b => Object.assign({}, b)) });
const mvLast = st => (st.log || []).length ? hTs(st.log[st.log.length - 1]) : 0;
/* le formulaire appliqué à st (modifié) : { mv } ou { r : l'échéance de chaque mois }, et d : son jour ; null s'il manque un compte ou le montant */
function mvPut(st) {
  const f = ui.form, t = T(), m = mvAmt(f); if (!f.from || !f.to || f.from === f.to || !(m > 0)) return null;
  const last = mvLast(st), d = mvDay(f), lab = String(f.lab || '').trim() || 'Virement vers ' + addrName(f.to), at = f.id ? E.moveOut(st, f.id, last) : null;
  if (f.rule && mvCan(f)) { const dest = f.to.startsWith('s:') ? f.to.slice(2) : f.to, r = Object.assign({ id: 'm' + Date.now(), day: E.parts(d).d, amount: -m, label: lab, on: true, from: d, dest, destFrom: d, every: 1, mk: 0 }, potSet(dest, f.pot, true)); st.monthly = (st.monthly || []).concat(r); return { r, d }; }
  const mv = Object.assign({ id: f.id || 'v' + Date.now(), from: f.from, to: f.to, amount: m, i: d, lab }, potSet(f.to, f.pot)), pf = potOk(f.from, f.potF); if (pf) mv.potF = pf;
  if (f.mode === 'hist') { mv.t = f.ht; mv.hist = true; st.moves = (st.moves || []).concat(mv); } else E.moveIn(st, mv, { t, now: Date.now(), last, seen: f.seen, at });
  return { mv, d };
}
/* sans ce virement (celui qu'on modifie en sort), puis avec : { b, n, R : ce que rend mvPut } */
function mvTry() { const b = mvCopy(); if (ui.form.id) E.moveOut(b, ui.form.id, mvLast(b)); const n = mvCopy(), R = mvPut(n); return { b, n, R }; }
/* sous le montant : la jauge de la poche servie, ou de celle dont l'argent sort */
function mvGauge(X) { const f = ui.form, m = mvAmt(f), a = potOk(f.to, f.pot), z = potOk(f.from, f.potF); return (z ? potFx(z, -m, X.b) : '') + (a ? potFx(a, m, X.b) : ''); }
/* en bas : l'effet sur le reste à vivre, puis ce qui bloque ou coûte */
function mvFx(X) {
  const f = ui.form, W = moveWarn(f, X.b), m = mvAmt(f), v0 = potRav(f.id ? S : X.b), v1 = X.R && f.mode !== 'hist' ? potRav(X.n) : v0, sv = f.from.startsWith('s:') && X.R && !X.R.mv.prog ? S.savings.find(a => 's:' + a.id === f.from) : null;
  /* un retrait plus grand que le reste du livret : les poches qui y perdent, en plus de celle qu'on a choisie */
  if (sv && potOn()) { const P = E.potRun(X.b, sv, T()).L, Q = E.potRun(X.n, sv, T()).L, L = P.map((x, k) => ({ p: x.p, d: x.v - Q[k].v })).filter(x => x.d > 0 && x.p.id !== f.potF); if (L.length) W.push(['warn', `Le reste du livret ne suffit pas : ${L.map(x => x.p.name + ' perd ' + potE(x.d)).join(', ')}.`]); }
  if (v1 !== v0) W.push(v1 < 0 ? ['warn', 'Votre reste à vivre passerait sous zéro (' + money(v1) + ').'] : ['info', 'Reste à vivre après le virement : ' + money(v1) + '.']);
  return W.map(([k, x, room]) => `<div class="${k === 'info' ? 'mut' : 'warn'}" style="font-size:13px">${esc(x)}${k === 'cap' && room ? ` <button class="link" data-a="mvRoom" data-v="${room}" style="font-size:13px">Verser ${money(room)}</button>` : ''}</div>`).join('');
}
function moveSheet() {
  const f = ui.form, L = addrList(), groups = [...new Set(L.map(x => x.g))], t = T(), hist = f.mode === 'hist', d = mvDay(f), prog = d > t, cc = /^cc:/.test(f.from || '') || /^cc:/.test(f.to || ''), l = (S.log || [])[(S.log || []).length - 1], X = mvTry();
  const sel = (k, lab) => `<label class="lab" for="mv-${k}">${lab}<select id="mv-${k}" class="in" style="flex:0 1 230px;text-align:right;font-size:14px" data-in="form" data-v="${k}"><option value="">Choisir</option>${groups.map(g => `<optgroup label="${g}">${L.filter(x => x.g === g).map(x => `<option value="${esc(x.a)}"${f[k] === x.a ? ' selected' : ''}>${esc(x.l)}</option>`).join('')}</optgroup>`).join('')}</select></label>`;
  return head(hist ? 'C\'était un virement' : f.id ? 'Virement' : 'Nouveau virement') + `<div class="mut">${hist ? 'Rattachez cet écart à un virement : il ne comptera plus comme une dépense.' : 'Entre vos comptes : il ne compte jamais comme une dépense du quotidien.'}</div>
${sel('from', 'De')}${potChips(/^s:/.test(f.from) ? f.from : '', f.potF, 'potF', true)}${sel('to', 'Vers')}${potChips(/^s:/.test(f.to) ? f.to : '', f.pot, 'pot')}
${amountBox('mv-amt', f.amount, 'data-in="form" data-v="amount" aria-label="Montant"', 'slim')}<div id="mv-g">${mvGauge(X)}</div>
${hist ? '' : `<label class="lab" for="mv-date">Date<input id="mv-date" class="in" type="date" value="${esc(f.date || E.iso(t))}" data-in="form" data-v="date"></label>`}
${field('Libellé (facultatif)', 'mv-lab', 'lab', 'text', 'maxlength="40" placeholder="ex. Renfort PEA, épargne de Noël"')}
${mvCan(f) ? `<label class="row" style="min-height:52px;gap:10px"><span class="grow">Chaque mois<span class="sub">Le ${E.parts(d).d === 1 ? '1er' : E.parts(d).d} de chaque mois, comme une opération mensuelle</span></span><input class="sw" type="checkbox" role="switch" data-ch="mvRule" ${f.rule ? 'checked' : ''}></label>` : ''}
${!prog && cc && !hist && !f.rule && d >= S.anchor && l && l.i === t ? `<label class="row" style="min-height:52px;gap:10px"><span class="grow">Déjà dans mes soldes saisis<span class="sub">Cochez si votre dernière mise à jour d'aujourd'hui le comptait déjà</span></span><input class="sw" type="checkbox" role="switch" data-ch="mvSeen" ${f.seen ? 'checked' : ''}></label>` : ''}
<div id="mv-fx">${mvFx(X)}</div>
<div class="mut" style="font-size:12px">${f.rule && mvCan(f) ? 'Programmé chaque mois, dans la projection du reste à vivre.' : prog ? 'Programmé : compté dans la projection, validé d\'office le ' + dm(d) + '.' : 'Immédiat : appliqué tout de suite, sans question à la mise à jour.'}</div>
<div style="display:flex;justify-content:space-between;align-items:center">${f.id ? '<button class="btn danger" data-a="moveDel">Supprimer</button>' : '<span></span>'}<button class="btn pri" data-a="moveSave">Enregistrer</button></div>`;
}
/* à la frappe : la jauge, l'effet et les avertissements suivent ; les champs ne sont pas redessinés (le clavier reste) */
function mvLive(k) { if (k !== 'amount') return; const X = mvTry(), g = document.getElementById('mv-g'), x = document.getElementById('mv-fx'); if (g) g.innerHTML = mvGauge(X); if (x) x.innerHTML = mvFx(X); }
/* Journal des mouvements : virements et opérations dirigées vers un compte, filtré sur une adresse si besoin */
function moveRows(addr) {
  const t = T(), R = [];
  (S.moves || []).forEach(m => { if (addr && m.from !== addr && m.to !== addr) return; R.push({ i: m.i, from: m.from, to: m.to, v: m.amount, lab: m.lab, id: m.id, prog: m.i > t, pot: m.from === addr ? m.potF : m.pot || (addr ? '' : m.potF) }); });
  E.ops(S, t - 180, t + 35, true).forEach(e => { const to = addrOf(e.dest); if (!to || to === 'bourse') return; if (addr && to !== addr && !(addr.startsWith('cc:'))) return; R.push({ i: e.i, from: 'cc', to, v: -e.amount, lab: e.label, rule: e.kind === 'mensuel', prog: e.i > t, pot: e.pot }); });
  return R.sort((a, b) => b.i - a.i);
}
function moveJournal(addr, max) {
  const R = moveRows(addr); if (!R.length) return '';
  const row = r => `<${r.id ? 'button' : 'div'} class="row" ${r.id ? `data-a="moveEdit" data-v="${esc(r.id)}"` : ''} style="min-height:50px;gap:10px"><span class="d" style="min-width:52px">${dm(r.i)}</span><span class="grow">${esc(r.from === 'cc' ? 'Compte courant' : addrName(r.from))} → ${esc(addrName(r.to))}<span class="sub">${[r.lab ? esc(r.lab) : '', (p => p && !(r.lab || '').includes(p.name) ? potName(p) : '')(r.pot && potOn() ? E.potFind(S, r.pot) : null), r.rule ? 'mensuel' : r.prog ? 'programmé' : 'fait'].filter(Boolean).join(' · ')}</span></span><strong class="${addr ? (r.to === addr ? 'up' : '') : ''}">${addr ? (r.to === addr ? '+' : '−') : ''}${money(r.v)}</strong></${r.id ? 'button' : 'div'}>`;
  const shown = ui.mvAll ? R : R.slice(0, max || 6);
  return `<section><div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">Mouvements</h2><button class="link" data-a="moveNew" data-v="${esc(addr || '')}" style="font-size:13px">Nouveau virement</button></div>${shown.map(row).join('')}${R.length > shown.length ? `<button class="link" data-a="mvAll" style="align-self:flex-start">Voir les ${R.length}</button>` : ''}</section>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  /* De = le compte d'où l'on ouvre le virement (Vers vide) ; depuis l'accueil ou +, De = compte courant principal ; data-dir="to" : versement vers ce compte */
  moveNew: (v, el) => { const pre = v || (el && el.dataset && el.dataset.v) || '', cc = (S.banks || [])[0], main = cc ? 'cc:' + cc.id : '', toward = el && el.dataset && el.dataset.dir === 'to'; ui.form = Object.assign(nf(), { from: toward ? main : pre || main, to: toward ? pre : '', amount: '', date: E.iso(T()), lab: '', rule: false, seen: false, pot: '', potF: '' }); ui.sheet = 'move'; ui.flash = ''; },
  moveEdit: v => { const m = (S.moves || []).find(x => x.id === v); if (!m) return; ui.form = Object.assign(nf(), { id: m.id, from: m.from, to: m.to, amount: plain(m.amount), date: E.iso(m.i), lab: m.lab || '', seen: !m.applied && !m.prog, pot: m.pot || '', potF: m.potF || '', mode: m.hist ? 'hist' : '', hi: m.i, ht: m.t }); ui.sheet = 'move'; },
  mvRoom: v => { ui.form.amount = plain(Number(v)); },
  mvAll: () => { ui.mvAll = !ui.mvAll; },
  moveSave: () => {
    const f = ui.form, t = T(), n = E.copy(S);
    if (!f.from || !f.to) { ui.flash = 'Choisissez les deux comptes'; return; } if (f.from === f.to) { ui.flash = 'Choisissez deux comptes différents'; return; } if (!(mvAmt(f) > 0)) { ui.flash = 'Indiquez un montant'; return; }
    const R = mvPut(n); if (!R) return; const mv = R.mv, p = E.potFind(n, (R.r ? E.potLast(R.r) : mv.pot) || ''), full = p && mv && !mv.prog && E.potIn(n, p.id, t) >= p.a;
    if (f.surplusFor) n.surplusDone = Object.assign({}, n.surplusDone, { [f.surplusFor]: true });
    /* le reste d'un projet terminé, viré (previsionnel/voyages.js, tripSweep) : plus proposé */
    if (f.tripFor) { const tr = (n.trips || []).find(x => x.id === f.tripFor); if (tr) tr.swept = t; }
    /* virement préparé par « L'argent qui dort » ou « Mettre de côté » : compté dans l'argent réveillé, avec le taux du livret ce jour-là */
    const sav = f.wake && mv && !mv.prog ? n.savings.find(a => 's:' + a.id === mv.to) : null; if (sav) { mv.wake = true; mv.wr = E.rateAt(sav, t); }
    if (mv) auditSrc = 'Virement · ' + mv.lab;
    commit(n, R.r ? 'Virement mensuel ajouté' : mv.prog ? 'Virement programmé le ' + dm(R.d) : full ? p.name + ' : la somme est là' : mv.wake ? money(mv.amount) + ' réveillés : ils rapporteront dès le ' + dm(E.qStart(R.d)) : p ? potE(mv.amount) + ' dans ' + p.name : 'Virement enregistré');
    if (f.back && E.potFind(S, f.back)) { ui.pot = f.back; ui.potAll = ''; ui.sheet = 'pot'; ui.flash = ''; render(); } return true;
  },
  moveDel: () => { const n = E.copy(S); if (!(n.moves || []).some(x => x.id === ui.form.id)) { ui.sheet = null; return; } E.moveOut(n, ui.form.id, mvLast(n)); commit(n, 'Virement supprimé'); return true; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  mvRule: (el, k) => { ui.form.rule = el.checked; return render(); },
  mvSeen: (el, k) => { ui.form.seen = el.checked; return render(); }
});
