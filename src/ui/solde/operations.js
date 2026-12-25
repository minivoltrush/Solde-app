/* Solde · opérations prévues : feuille d'une opération exceptionnelle ou régulière, fréquences, échéance d'un mois.
   Dépend de : E.ops, E.shapeNext (calc/engine.js), dayGrid (socle/formulaires.js), livrets et comptes de Bourse (destination).
   Règle : une nouvelle opération régulière se remplit dans l'ordre où l'on y pense : quoi, combien, quand. Un exemple touché remplit le nom,
   et la fréquence s'il en a une et que personne ne l'a choisie ; jamais le montant ni le jour. Le jour n'est jamais choisi d'office. */
/* les exemples, les plus courants d'abord ; [nom, fréquence] quand il ne revient pas chaque mois */
const RULE_EX = { out: ['Loyer', 'Électricité', 'Internet', 'Mobile', 'Mutuelle', 'Assurance', 'Transports', 'Streaming', 'Crédit', 'Impôts', 'Charges', 'Sport', ['Eau', 6], 'Musique', 'Cantine', ['Taxe foncière', 12], 'Don'],
  in: ['Aide CAF', 'Remboursement coloc', 'Pension', 'Allocations', 'Retraite', 'Loyer reçu', 'Bourse d\'études'] };
/* sur deux rangs qui défilent ensemble ; ceux que vous avez déjà passent à la fin */
function ruleExHTML(f) {
  const nm = s => ' ' + String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim() + ' ', H = S.monthly.filter(E.ruleActive).map(r => nm(r.label)), has = n => H.some(h => h.includes(nm(n)));
  const L = RULE_EX[f.sign === 'in' ? 'in' : 'out'].map(x => typeof x === 'string' ? [x, 1] : x), A0 = L.filter(x => !has(x[0])).concat(L.filter(x => has(x[0])));
  const b = ([n, e]) => `<button class="tr-ch${f.label === n ? ' on' : ''}" data-a="tpl" data-v="${esc(n)}" aria-pressed="${f.label === n}">${n}${e > 1 ? `<small>${e === 12 ? 'par an' : 'tous les ' + e + ' mois'}</small>` : ''}</button>`;
  return `<div class="tr-chs ex" role="group" aria-label="Exemples">${[0, 1].map(k => `<div>${A0.filter((x, n) => n % 2 === k).map(b).join('')}</div>`).join('')}</div>`;
}
/* quand : le jour, d'un toucher, la fréquence, puis le mois de la prochaine fois si elle ne revient pas chaque mois. À la modification, la grille
   est repliée sur une ligne qui dit le jour. */
const ruleMonths = (d, ev) => E.shapeNext({ day: d || 31, every: 1, mk: 0 }, T() - 1, ev, S).map(i => E.mkey(i));
function ruleWhen(f) {
  const ev = Number(f.every || 1), d = parseInt(f.day, 10) || 0, sh = formShape(f), open = !f.id || f.dayOpen === '1' || !sh, i0 = sh ? E.shapeNext(sh, T() - 1, 1, S)[0] : null;
  const i = i0 == null ? null : S.settings.workdays ? E.toWorkday(i0, 1) : i0, y = i != null && E.parts(i).y !== E.parts(T()).y ? ' ' + E.parts(i).y : '', next = i == null ? '' : 'prochaine : ' + dmw(i) + y;
  const top = f.id ? `<button class="lab dg-l" data-a="formSet" data-k="dayOpen" data-v="${open ? '' : '1'}" aria-expanded="${open}"><span>${ev > 1 ? 'Prochaine échéance' : 'Jour du mois'}</span><b>${!sh ? 'à choisir' : sh.ap ? 'le lendemain de la paie' : ev > 1 ? dmw(i) + y : 'le ' + (d === 1 ? '1er' : d)}<i class="${open ? 'up' : ''}" aria-hidden="true"></i></b></button>`
    : `<div class="dg-h"><span>Quel jour du mois ?</span><b aria-live="polite">${next}</b></div>`;
  const freq = `<div class="dg-f"><span>Chaque</span><div class="segs">${[[1, 'mois'], [3, 'trimestre'], [6, 'semestre'], [12, 'an']].map(([k, l]) => `<button class="seg${ev === k ? ' on' : ''}" data-a="ruleEv" data-v="${k}" aria-pressed="${ev === k}">${l}</button>`).join('')}</div></div>`;
  return top + (open ? dayGrid('day', d, 'Jour du mois') + (d > 28 ? '<div class="mut" style="font-size:12.5px">Dans un mois plus court : son dernier jour.</div>' : '') : '') + freq +
    (open && ev > 1 ? `<div class="dg-h"><span>La prochaine fois, en</span></div><div class="dg m${ev}" role="group" aria-label="Mois de la prochaine fois">${ruleMonths(d, ev).map(k => { const on = f.mk !== '' && (k - Number(f.mk)) % ev === 0; return `<button class="dg-d${on ? ' on' : ''}" data-a="formSet" data-k="mk" data-v="${k}" aria-pressed="${on}">${MOIS_C[k % 12]}</button>`; }).join('')}</div>` : '');
}
function opSheet() {
  const f = ui.form, neuf = f.mode === 'rule' && !f.id, title = { extra: f.id ? 'Opération exceptionnelle' : 'Nouvelle opération exceptionnelle', rule: f.id ? 'Échéance régulière' : 'Nouvelle échéance régulière', occ: 'Ce mois-ci' }[f.mode];
  const amt = amountBox('f-amount', f.amount, `data-in="form" data-v="amount"${neuf ? '' : ' data-auto'} aria-label="Montant"`, f.sign === 'in' ? 'plus' : 'minus', f.sign === 'in' ? '+' : '\u2212'), lab = field('Libellé', 'f-label', 'label', 'text', neuf ? 'placeholder="choisir ou écrire"' : '');
  return head(title) + (neuf ? signChips() + lab + ruleExHTML(f) + amt : amt + signChips() + lab) +
    (f.mode === 'rule' ? ruleWhen(f) : field('Date', 'f-date', 'date', 'date', `min="${E.iso(opMin())}"`)) +
    (f.mode !== 'occ' && f.sign === 'out' ? `<label class="lab" for="f-dest">Destination<select id="f-dest" class="in" style="flex:0 1 210px;text-align:right;font-size:14px" data-in="form" data-v="dest"><option value="">Dépense</option>${(S.savings || []).map(a => `<option value="${esc(a.id)}" ${f.dest === a.id ? 'selected' : ''}>Vers ${esc(a.name || (E.SAVING_TYPES[a.type] || {}).label || 'livret')}${a.bank ? ' · ' + esc(a.bank) : ''}</option>`).join('')}${(S.invest.accounts || []).filter(x => x.env !== 'Assurance vie').map(x => `<option value="i:${esc(x.id)}" ${f.dest === 'i:' + x.id ? 'selected' : ''}>Vers ${esc(envName(x.env) || 'Bourse')}${x.bank ? ' · ' + esc(x.bank) : ''}</option>`).join('')}${f.dest === 'bourse' ? '<option value="bourse" selected>Vers la Bourse (sans compte)</option>' : ''}</select></label>${f.dest && f.dest.startsWith('i:') ? '<div class="mut">Compté dans les versements et les espèces du compte, à sa date.</div>' : f.dest && f.dest !== 'bourse' ? '<div class="mut">Ajoutée automatiquement aux opérations du livret, à la même date.</div>' : f.dest === 'bourse' ? '<div class="mut">Choisissez le compte de Bourse pour compter ce versement.</div>' : ''}` : '') +
    (f.mode === 'rule' && cdOn() && f.sign === 'out' && !f.dest && !f.act ? `<label class="row cd-q"><span class="grow">Payée avec la carte<span class="sub">${f.card ? 'Comptée dans le débit du mois' : 'Non : prélevée directement sur le compte'}</span></span><input class="sw" type="checkbox" role="switch" data-ch="ruleCard" ${f.card ? 'checked' : ''}></label>` : '') +
    (f.mode === 'rule' && f.id && !f.act ? ruleAmtBlock(f) : '') +
    (f.mode === 'extra' && !f.id && wiOn() && f.sign === 'out' ? '<button class="row" data-a="wiNew" style="min-height:48px"><span class="grow">Un achat qui peut attendre ?<span class="sub">L\'app dit à quelle paie il passe</span></span><span class="mut">›</span></button>' : '') +
    (f.mode === 'extra' && !f.id ? '<button class="row" data-a="moveNew" data-v="" style="min-height:48px"><span class="grow">C\'est un virement vers un livret ou un compte ?<span class="sub">Immédiat, et jamais compté comme une dépense</span></span><span class="mut">›</span></button><div class="mut">Pour les montants qui sortent de l\'ordinaire, prévus ou à venir. Pas les petits achats : ils sont dans les dépenses du quotidien.</div>' : '') +
    (f.mode === 'occ' ? `<div class="mut">Change seulement l'échéance du ${dm(f.origin)}. Pour tous les mois : Budget › Chaque mois.</div>` : '') +
    (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') +
    (f.mode === 'rule' && f.id ? ruleActs(f) : `<div style="display:flex;justify-content:space-between;align-items:center">${f.id ? `<button class="btn danger" data-a="deleteOp">${f.mode === 'occ' ? 'Pas ce mois-ci' : 'Supprimer'}</button>` : '<span></span>'}<button class="btn pri" data-a="saveOp">Enregistrer</button></div>`);
}

const FREQ = { 3: 'tous les 3 mois', 6: 'tous les 6 mois', 12: 'chaque année' };
/* Montants datés (E.amtLog, E.amtSet) : un nouveau montant vaut à partir d'une échéance pas encore comptée par une saisie ;
   les échéances d'avant gardent le leur, l'historique n'est jamais réécrit. */
const dmy = i => dm(i) + (E.parts(i).y !== E.parts(T()).y ? ' ' + E.parts(i).y : '');
/* échéances à venir, pas encore comptées par une saisie (après la dernière gardée, si elle est arrêtée) */
function ruleNext(r, n) { const G = E.segs(r), g = G[G.length - 1], o = E.shapeNext(r, Math.max(S.anchor, g && g.to != null ? g.to : -1e9), n, S); return o.length ? o : [T()]; }
/* nouvelle forme (jour, fréquence) : ses échéances à venir dans un mois où aucune ancienne n'est déjà comptée */
function shapeOpts(r, sh, n) { const done = new Set(E.ops(S, S.anchor - 400, S.anchor, true).filter(o => o.rule === r.id).map(o => E.mkey(o.nominal))); const o = E.shapeNext(sh, S.anchor, n + 6, S).filter(i => !done.has(E.mkey(i))).slice(0, n); return o.length ? o : [T()]; }
/* forme choisie dans le formulaire, null tant que le jour ou le mois manque ; day 'ap' : le lendemain de la paie (épargne programmée), gardé tel quel */
function formShape(f) { const ev = Number(f.every || 1), d = parseInt(f.day, 10); if (f.day === 'ap' && ev === 1) return pgShape('ap'); return d >= 1 && d <= 31 && (ev === 1 || f.mk !== '') ? { day: d, every: ev, mk: ev > 1 ? Number(f.mk) : 0 } : null; }
const shapeChanged = (r, sh) => !!sh && (!!sh.ap !== !!r.ap || (!sh.ap && sh.day !== r.day) || sh.every !== (r.every || 1) || (sh.every > 1 && (sh.mk - (r.mk || 0)) % sh.every !== 0));
/* dates proposées pour « à partir de » : celles de la nouvelle forme si le jour ou la fréquence change, sinon les prochaines échéances */
function effOpts(f) { const r = S.monthly.find(x => x.id === f.id); if (!r) return []; const sh = formShape(f); return E.ruleActive(r) && shapeChanged(r, sh) ? shapeOpts(r, sh, 2) : ruleNext(r, 2); }
/* dernière échéance passée (nominale, déjà comptée), sinon null */
/* terminée : la dernière échéance gardée, ou jamais comptée (règle coupée avant la 4.1.22) */
function ruleEndTxt(r) { const G = E.segs(r); if (!G.length) return 'coupée, jamais comptée'; const g = G[G.length - 1], P = E.ops(S, g.to - 400, g.to, true).filter(o => o.rule === r.id); return P.length ? 'arrêtée, dernière le ' + dmy(P[P.length - 1].nominal) : 'arrêtée'; }
function ruleLastDone(r) { const P = E.ops(S, S.anchor - 800, S.anchor, true).filter(o => o.rule === r.id); return P.length ? P[P.length - 1].nominal : null; }
function ruleAmtLog(r) { const L = E.amtLog(r), t = T(); if (L.length < 2) return ''; return L.map((e, k) => money(Math.abs(e.a)) + ' ' + (!k ? 'jusqu\'au ' + dmy(L[1].i - 1) : e.i > t ? 'à partir du ' + dmy(e.i) : 'depuis le ' + dmy(e.i))).join(' · '); }
function ruleEffHTML() {
  const f = ui.form, r = S.monthly.find(x => x.id === f.id); if (!r) return ''; const O = effOpts(f), k = Math.min(Number(f.effN) || 0, O.length - 1);
  return `<div class="rv-l">${E.ruleActive(r) ? 'Montant, jour ou fréquence changés : à partir de l\'échéance du' : 'Montant changé : à partir de l\'échéance du'}</div><div class="segs">${O.map((i, n) => `<button class="seg${n === k ? ' on' : ''}" data-a="formSet" data-k="effN" data-v="${n}" aria-pressed="${n === k}">${dmy(i)}</button>`).join('')}</div>`;
}
function ruleAmtBlock(f) {
  const r = S.monthly.find(x => x.id === f.id); if (!r) return ''; const log = ruleAmtLog(r);
  return `<div class="rv-blk"><div class="rv-blk">${ruleEffHTML()}</div><div class="mut" style="font-size:12.5px">Les échéances d'avant gardent leur montant et leur date : votre historique n'est pas recalculé.${log ? '<br>Montants : ' + log + '.' : ''}</div></div>`;
}
/* Arrêter, reprendre, supprimer : arrêter et reprendre gardent le passé ; supprimer l'efface, et la feuille le dit avant */
function ruleDelTxt(r) {
  const P = E.ops(S, Math.max(0, T() - 3650), T(), true).filter(o => o.rule === r.id); if (!P.length) return 'Elle n\'a encore jamais compté : rien ne change dans le passé.';
  const tot = P.reduce((t, o) => t + o.amount, 0), to = r.dest ? addrName(addrOf(r.dest)) : '';
  return `Supprimer est rétroactif : ses ${P.length} échéance${P.length > 1 ? 's' : ''} passée${P.length > 1 ? 's' : ''}, depuis le ${dmy(P[0].nominal)} (${signed(tot)}), disparaissent de tous les calculs, comme si elle n'avait jamais existé${to && tot < 0 ? ` ; ${esc(to)} perd ${money(-tot)} de versements` : ''}. Pour ne plus la compter sans toucher au passé : Arrêter.`;
}
/* Annuler une échéance déjà passée (payée puis rendue, ou annulée après coup) : la dernière des 62 jours, comptée par une saisie */
function ruleLastOcc(r) { const P = E.ops(S, S.anchor - 62, S.anchor).filter(o => o.rule === r.id); return P.length ? P[P.length - 1] : null; }
function ruleRefundHTML(f, r) {
  const o = ruleLastOcc(r); if (!o) return ''; const t = T(), out = o.amount < 0;
  return `<div class="rv-blk"><div class="rv-l">Échéance du ${dmy(o.i)} : annulée</div>
<label class="lab" for="rf-i">${out ? 'Argent rendu le' : 'Argent repris le'}<input id="rf-i" class="in" type="date" min="${E.iso(o.i)}" max="${E.iso(t)}" value="${esc(f.rfI || '')}" data-in="form" data-v="rfI"></label>
<label class="lab" for="rp-i">${out ? 'À repayer le' : 'À recevoir de nouveau le'}<input id="rp-i" class="in" type="date" min="${E.iso(Math.max(t, S.anchor + 1))}" value="${esc(f.rpI || '')}" data-in="form" data-v="rpI"></label>
<div class="mut" style="font-size:12.5px">L'échéance du ${dmy(o.i)} (${signed(o.amount)}) est retirée de vos calculs, épargne comprise. ${out ? 'L\'argent rendu' : 'L\'argent repris'} compte à sa date, s'il arrive après votre dernière mise à jour (avant, vos soldes le contiennent déjà). ${out ? 'Le nouveau paiement' : 'La nouvelle rentrée'} rejoint les opérations à venir, modifiable ; sans date, ajoutez-${out ? 'le' : 'la'} plus tard.</div></div>
<div style="display:flex;justify-content:space-between;align-items:center"><button class="link" data-a="formSet" data-k="act" data-v="">Annuler</button><button class="btn pri" data-a="ruleRefundGo">Enregistrer</button></div>`;
}
function ruleActs(f) {
  const r = S.monthly.find(x => x.id === f.id); if (!r) return ''; const on = E.ruleActive(r);
  if (f.act === 'refund') return ruleRefundHTML(f, r);
  if (f.act === 'del') return `<div class="warn" style="font-size:13.5px;line-height:1.45">${ruleDelTxt(r)}</div><div style="display:flex;justify-content:space-between;align-items:center"><button class="link" data-a="formSet" data-k="act" data-v="">Annuler</button><button class="btn danger" data-a="deleteOp">Supprimer quand même</button></div>`;
  if (f.act === 'stop') { const ld = ruleLastDone(r), O = [ld != null ? ld : S.anchor].concat(ruleNext(r, 2)), k = Math.min(Number(f.stopN) || 0, O.length - 1);
    return `<div class="rv-blk"><div class="rv-l">Dernière échéance</div><div class="segs">${O.map((i, n) => `<button class="seg${n === k ? ' on' : ''}" data-a="formSet" data-k="stopN" data-v="${n}" aria-pressed="${n === k}">${n ? dmy(i) : ld != null ? dmy(i) + ', passée' : 'Aucune'}</button>`).join('')}</div><div class="mut" style="font-size:12.5px">Les échéances jusque-là restent comptées, épargne comprise. Elle rejoint « Terminées », d'où vous pourrez la reprendre.</div></div><div style="display:flex;justify-content:space-between;align-items:center"><button class="link" data-a="formSet" data-k="act" data-v="">Annuler</button><button class="btn pri" data-a="ruleStopGo">Arrêter</button></div>`; }
  const R = on ? [] : ruleNext(r, 2), k = Math.min(Number(f.resN) || 0, R.length - 1);
  const lo = ruleLastOcc(r), rf = lo ? `<div class="rf-row"><span class="mut">Passée le ${dmy(lo.i)} : ${signed(lo.amount)}</span><button class="link" data-a="ruleRefund">Annulée ou rendue ?</button></div>` : '';
  return rf + (on ? '' : `<div class="rv-blk"><div class="rv-l">Reprendre à partir de l'échéance du</div><div class="segs">${R.map((i, n) => `<button class="seg${n === k ? ' on' : ''}" data-a="formSet" data-k="resN" data-v="${n}" aria-pressed="${n === k}">${dmy(i)}</button>`).join('')}</div><div class="mut" style="font-size:12.5px">Les mois arrêtés restent vides.</div></div>`) +
    `<div style="display:flex;justify-content:space-between;align-items:center">${on ? '<button class="btn" data-a="formSet" data-k="act" data-v="stop">Arrêter</button>' : '<button class="btn" data-a="ruleResumeGo">Reprendre</button>'}<button class="btn pri" data-a="saveOp">Enregistrer</button></div><button class="link" data-a="formSet" data-k="act" data-v="del" style="align-self:flex-start;color:#C8261B">Supprimer complètement…</button>`;
}
/* ligne de Budget › Chaque mois : le montant de la prochaine échéance, et le changement de montant le plus proche */
function ruleNote(r) {
  const L = E.amtLog(r), t = T(); if (L.length < 2) return ''; const nx = L.find(e => e.i > t);
  if (nx) return ` · <span class="${tone(nx.a - E.amtAt(r, t))}">${money(Math.abs(nx.a))} à partir du ${dmy(nx.i)}</span>`;
  const k = L.length - 1; return ` · <span class="${tone(L[k].a - L[k - 1].a)}">était ${money(Math.abs(L[k - 1].a))} avant le ${dmy(L[k].i)}</span>`;
}
function nextDue(r) { const t = T(); for (let k = E.mkey(t); k < E.mkey(t) + 25; k++) { if (r.every > 1 && (((k - (r.mk || 0)) % r.every) + r.every) % r.every) continue; const i = E.monthDay(Math.floor(k / 12), k % 12, r.day); if (i >= t) return i; } return t; }
/* premier jour possible d'une opération : le lendemain de la dernière saisie, ou aujourd'hui (après la saisie du jour) */
const opMin = () => Math.min(T(), S.anchor + 1);
function opFrom(id) { const s = E.summary(S, T()); return E.ops(S, S.anchor, s.next.i + 40).find(e => e.id === id); }
/* sous-page Budget › Chaque mois */
function pageMonthly() {
  const sw = setSw;
  const pays = E.paydays(S, T() + 100).filter(p => p.i > Math.max(T(), S.anchor)).slice(0, 4);
  const on = S.monthly.filter(r => r.on), np = pays[0], sal = np ? np.amount : 0, out = Math.round(on.filter(r => r.amount < 0).reduce((t, r) => t + r.amount / (r.every || 1), 0)), inn = Math.round(on.filter(r => r.amount > 0).reduce((t, r) => t + r.amount / (r.every || 1), 0)) + sal; return `${carousel('monthly', [['flux', fluxCard()], ['abos', aboCard()]])}${on.length ? `<div class="two"><div><div class="mut">Sorties par an</div><div class="num down" style="font-size:28px">${money(out * 12)}</div><div class="sub">${money(out)} par mois en moyenne</div></div><div><div class="mut">Rentrées par an</div><div class="num up" style="font-size:28px">${money(inn * 12)}</div><div class="sub">${money(inn)} par mois</div></div></div>` : ''}<div class="mut">Tout ce qui revient : loyer et abonnements chaque mois, assurances ou impôts par trimestre ou par an.</div>${sw('Jours ouvrés', 'workdays', S.settings.workdays, 'Une échéance un week-end ou un jour férié passe au jour ouvré suivant ; la paie supposée, au jour ouvré précédent.')}<div>${np ? `<button class="row" data-a="sub" data-v="pay"><span class="grow">Salaire<span class="sub">prochain le ${dm(np.i)} · se règle dans Paies ›</span></span><span class="up">${signed(sal)}</span></button>` : ''}${(() => { const L = S.monthly.slice().sort((a, b) => a.day - b.day), MS = E.monthState(S, T()), at = r => MS.by[r.id], big = Math.max(1, ...S.monthly.filter(E.ruleActive).map(r => Math.abs(E.amtAt(r, nextDue(r)))));
    /* la barre : le poids de l'échéance, rapporté à la plus grosse ; en gris une fois passée ce mois-ci */
    const row = r => `<div class="row mo${E.ruleActive(r) && at(r) && at(r).done ? ' past' : ''}">${E.ruleActive(r) ? `<i class="mo-w${E.amtAt(r, nextDue(r)) > 0 ? ' in' : ''}" style="width:${Math.max(.8, Math.abs(E.amtAt(r, nextDue(r))) / big * 100).toFixed(1)}%"></i>` : ''}<button style="flex:1;border:0;background:none;text-align:left;padding:0;font-size:14px;min-height:40px" data-a="editRule" data-v="${esc(r.id)}">${esc(r.label)}<span class="sub">${E.ruleActive(r) ? (r.every > 1 ? FREQ[r.every] + ', prochaine le ' + dm(nextDue(r)) : r.ap ? 'le lendemain de la paie' : 'le ' + r.day + ' du mois') + (r.card != null && cdOn() ? ', avec la carte' : '') : ruleEndTxt(r)}${ruleNote(r)}</span></button><span class="${tone(r.amount)}" style="${r.on ? '' : 'opacity:.4'}">${signed(E.amtAt(r, nextDue(r)))}</span><input class="sw" type="checkbox" role="switch" aria-label="${esc(r.label)} compté" data-ch="ruleOn" data-v="${esc(r.id)}" ${r.on ? 'checked' : ''}></div>`, on = L.filter(E.ruleActive), off = L.filter(r => !E.ruleActive(r)); const G = [on.filter(r => at(r) && at(r).done), on.filter(r => at(r) && !at(r).done), on.filter(r => !at(r))]; G[0].concat(G[1]).length && G.slice(0, 2).forEach(g => g.sort((a, b) => at(a).i - at(b).i)); G[2].sort((a, b) => nextDue(a) - nextDue(b));
    const now = G[0].length || G[1].length ? `<div class="mo-now"><span>Aujourd'hui, ${dm(T())}</span><i></i><span>${MS.left ? 'encore ' + money(MS.left) + ' ce mois-ci' : 'tout est passé ce mois-ci'}</span></div>` : '';
    return G[0].map(row).join('') + now + G[1].map(row).join('') + (G[2].length ? (now ? '<div class="mo-now later"><span>Les mois suivants</span><i></i></div>' : '') + G[2].map(row).join('') : '') + (off.length ? `<details class="pv-got"><summary>Terminées (${off.length})</summary>${off.map(row).join('')}<div class="mut" style="font-size:12.5px;padding:4px 0 8px">Arrêtées : leurs échéances passées restent comptées. Rallumez-en une pour la reprendre à la prochaine échéance.</div></details>` : ''); })()}</div><button class="btn pri" data-a="newRule" style="align-self:flex-start">Ajouter</button>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  newExtra: () => { ui.form = Object.assign(nf(), { mode: 'extra', sign: 'out', amount: '', label: '', date: E.iso(Math.max(T(), opMin())) }); ui.sheet = 'op'; ui.flash = ''; },
  /* un exemple : le nom, et sa fréquence tant que vous ne l'avez pas choisie (evSet) ; puis le montant, s'il manque */
  tpl: v => { const f = ui.form, x = RULE_EX.out.concat(RULE_EX.in).find(e => e[0] === v); f.label = v; f.error = ''; if (!f.evSet) f.every = x ? x[1] : 1; if (!String(f.amount || '').trim()) setTimeout(() => { const a = document.getElementById('f-amount'); if (a) a.focus(); }, 30); },
  ruleEv: v => { ui.form.every = Number(v); ui.form.evSet = true; },
  newRule: () => { ui.form = Object.assign(nf(), { mode: 'rule', sign: 'out', amount: '', label: '', every: 1, mk: '', day: '' }); ui.sheet = 'op'; },
  editRule: v => { const r = S.monthly.find(x => x.id === v), a0 = E.amtAt(r, ruleNext(r, 1)[0]); ui.form = Object.assign(nf(), { mode: 'rule', id: r.id, effN: 0, stopN: 0, resN: 0, act: '', dest: r.dest || '', card: r.card != null, sign: a0 > 0 ? 'in' : 'out', amount: plain(Math.abs(a0)), label: r.label, day: r.ap ? 'ap' : String(r.day), every: r.every || 1, mk: r.every > 1 ? r.mk || 0 : '', dayOpen: '' }); ui.sheet = 'op'; },
  editOp: v => {
    const e = opFrom(v); if (!e) return;
    const x = S.extras.find(q => q.id === v);
    ui.form = Object.assign(nf(), { mode: x ? 'extra' : 'occ', dest: x ? x.dest || '' : '', id: v, origin: e.origin, sign: e.amount > 0 ? 'in' : 'out', amount: plain(Math.abs(e.amount)), label: e.label, date: E.iso(e.i) }); ui.sheet = 'op';
  },
  saveOp: () => {
    const f = ui.form, m = parse(f.amount), sg = f.sign === 'in' ? 1 : -1, n = E.copy(S);
    if (!(m > 0)) { f.error = 'Indiquez un montant.'; return; }
    if (f.mode !== 'occ' && !f.label.trim()) { f.error = 'Indiquez un libellé.'; return; }
    if (f.mode === 'rule') {
      const sh = formShape(f); if (!sh) { f.error = parseInt(f.day, 10) ? 'Choisissez le mois de la prochaine fois.' : 'Choisissez le jour du mois.'; return; }
      const d = sh.day, ev = sh.every, per = { every: ev, mk: sh.mk };
      let msg = f.id ? 'Échéance modifiée' : 'Échéance ajoutée';
      if (f.id) {
        /* montant, jour, fréquence : à partir de l'échéance choisie ; les échéances d'avant gardent leur montant et leur date */
        const r = n.monthly.find(q => q.id === f.id), O = effOpts(f), eff = O[Math.min(Number(f.effN) || 0, O.length - 1)], ch = [];
        if (shapeChanged(r, sh)) { if (E.ruleActive(r)) E.ruleShape(r, eff, sh); else Object.assign(r, sh); ch.push(ev > 1 ? FREQ[ev] : 'le ' + d + ' du mois'); }
        if (E.amtAt(r, eff) !== sg * m) { E.amtSet(r, eff, sg * m); ch.push(money(m)); }
        if (ch.length) msg = f.label.trim() + ' : ' + ch.join(', ') + (E.ruleActive(r) || ch.includes(money(m)) ? ' à partir du ' + dmy(eff) : '');
        const nd = sg < 0 ? f.dest || '' : ''; if (nd !== (r.dest || '')) r.destFrom = T(); Object.assign(r, { label: f.label.trim(), dest: nd });
        if (cdOn()) { const cd = sg < 0 && !nd && !!f.card; if (cd !== (r.card != null)) { E.cardRule(n, r.id, cd, Date.now()); if (!ch.length) msg = r.label + (cd ? ' : payée avec la carte' : ' : prélevée sur le compte'); } }
      }
      else n.monthly.push(Object.assign({ id: 'm' + Date.now(), day: d, amount: sg * m, label: f.label.trim(), on: true, from: T(), dest: sg < 0 ? f.dest || '' : '', destFrom: T() }, per, cdOn() && sg < 0 && !f.dest && f.card ? { card: S.anchor + 1 } : {}));
      return commit(n, msg), true;
    }
    const i = f.date ? E.toDay(f.date) : NaN; if (!(i >= opMin())) { f.error = 'Date après la dernière mise à jour (' + dm(S.anchor) + ').'; return; }
    /* aujourd'hui, après une saisie du jour : pas encore dans ce solde ; comptée dès maintenant (au plus tôt demain dans le calcul, comme une
       opération pas encore passée), montrée à sa date ; la prochaine mise à jour la propose comme passée */
    const after = i <= S.anchor, id = f.mode === 'occ' || f.id ? f.id : 'x' + Date.now();
    if (/^pay@/.test(id) && !after) { const p = E.payMove(S, Number(id.slice(4)), i, sg * m); if (p) { commit(p, 'Paie attendue le ' + dmw(i)); return true; } } /* dans le calendrier : le cycle suit */
    if (f.mode === 'occ') { n.over[id] = Object.assign({}, n.over[id], { amount: sg * m, i }); delete n.over[id].late; }
    else if (f.id) { if (n.over[id]) { delete n.over[id].i; delete n.over[id].late; } Object.assign(n.extras.find(x => x.id === id), { i, amount: sg * m, label: f.label.trim(), dest: sg < 0 ? f.dest || '' : '' }); }
    else n.extras.push({ id, i, amount: sg * m, label: f.label.trim(), dest: sg < 0 ? f.dest || '' : '' });
    if (after) n.over[id] = Object.assign({}, n.over[id], { i: S.anchor + 1, late: i });
    commit(n, f.mode === 'occ' ? 'Échéance modifiée pour ce mois' : f.id ? 'Opération modifiée' : 'Opération ajoutée'); return true;
  },
  ruleRefund: () => { ui.form.act = 'refund'; ui.form.rfI = E.iso(T()); ui.form.rpI = ''; },
  /* échéance passée annulée : retirée (over cancel, épargne comprise), argent rendu en opération s'il arrive après la dernière saisie, nouveau paiement à sa date */
  ruleRefundGo: () => { const f = ui.form, r = S.monthly.find(x => x.id === f.id), o = r && ruleLastOcc(r); if (!o) return;
    const ri = f.rfI ? E.toDay(f.rfI) : null, pi = f.rpI ? E.toDay(f.rpI) : null;
    if (ri != null && !(ri >= o.i && ri <= T())) { f.error = 'Date de retour entre le ' + dmy(o.i) + ' et aujourd\'hui.'; return; }
    if (pi != null && !(pi > S.anchor)) { f.error = 'Nouvelle date après votre dernière mise à jour (' + dm(S.anchor) + ').'; return; }
    const n = E.copy(S), now = Date.now(); n.over[o.id] = Object.assign({}, n.over[o.id], { cancel: true, refund: { i: ri, again: pi } });
    if (ri != null && ri > S.anchor) n.extras.push({ id: 'x' + now, i: ri, amount: -o.amount, label: r.label + (o.amount < 0 ? ' : rendu' : ' : repris'), dest: '', ref: o.id });
    if (pi != null) n.extras.push({ id: 'x' + (now + 1), i: pi, amount: o.amount, label: r.label + ' : à nouveau', dest: o.amount < 0 ? r.dest || '' : '', ref: o.id });
    commit(n, r.label + ' du ' + dm(o.i) + ' annulé' + (pi != null ? ', à nouveau le ' + dm(pi) : '')); return true; },
  ruleStopGo: () => { const f = ui.form, n = E.copy(S), r = n.monthly.find(x => x.id === f.id); if (!r) return; const ld = ruleLastDone(r), O = [S.anchor].concat(ruleNext(r, 2)), k = Math.min(Number(f.stopN) || 0, O.length - 1);
    E.ruleStop(r, O[k]); commit(n, r.label + ' arrêtée' + (k ? ', dernière le ' + dmy(O[k]) : ld != null ? ', dernière le ' + dmy(ld) : '')); return true; },
  ruleResumeGo: () => { const f = ui.form, n = E.copy(S), r = n.monthly.find(x => x.id === f.id); if (!r) return; const R = ruleNext(r, 2), i = R[Math.min(Number(f.resN) || 0, R.length - 1)];
    E.ruleResume(r, i); commit(n, r.label + ' : reprend le ' + dmy(i)); return true; },
  deleteOp: () => {
    const f = ui.form, n = E.copy(S);
    if (f.mode === 'rule') n.monthly = n.monthly.filter(r => r.id !== f.id);
    else if (f.mode === 'extra') n.extras = n.extras.filter(x => x.id !== f.id);
    else n.over[f.id] = Object.assign({}, n.over[f.id], { cancel: true });
    commit(n, f.mode === 'occ' ? 'Pas d\'échéance ce mois-ci' : 'Opération supprimée'); return true;
  }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  ruleCard: el => { ui.form.card = el.checked; return render(); },
  workdays: (el, k) => { const n = E.copy(S); n.settings.workdays = el.checked; return commit(n, el.checked ? 'Échéances aux jours ouvrés' : 'Échéances à date fixe'); },
  /* coupée : arrêtée après la dernière échéance déjà comptée ; rallumée : reprend à la prochaine. Le passé ne bouge jamais. */
  ruleOn: (el, k) => { const n = E.copy(S), r = n.monthly.find(x => x.id === el.dataset.v); if (!r) return false;
    if (el.checked) { const i = ruleNext(r, 1)[0]; E.ruleResume(r, i); return commit(n, r.label + ' : reprend le ' + dmy(i)); }
    const ld = ruleLastDone(r); E.ruleStop(r, S.anchor); return commit(n, r.label + ' arrêtée' + (ld != null ? ', dernière le ' + dmy(ld) : '')); }
});
