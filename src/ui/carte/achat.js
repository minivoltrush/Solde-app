/* Carte à débit différé · noter un achat (feuille ui.sheet = 'achat') : un montant et c'est fini, le reste est facultatif ; puis le total de la
   banque (feuille 'cdtot') et la question du jour du débit, sur l'accueil.
   form de l'achat : { id : achat corrigé, amount, label, day : 'h' hier, 't' aujourd'hui, 'd' demain, 'x' un autre jour, date, out : vrai si ce n'est
   pas du quotidien }.
   Dépend de : E.cardPut, cardDrop, cardFix, cardSum, cardPer (calc/carte.js), amountBox, field (socle/formulaires.js), dmw (solde/quotidien.js).
   Règle : du quotidien, sauf si l'on dit le contraire. Un achat daté d'un jour à venir est retiré du reste à vivre dès qu'il est noté. */
const BUY_D = [['h', 'Hier', -1], ['t', 'Aujourd\'hui', 0], ['d', 'Demain', 1]];
const buyI = f => f.day === 'x' ? (f.date ? E.toDay(f.date) : NaN) : T() + BUY_D.find(d => d[0] === f.day)[2];
/* le plus ancien jour proposé : deux mois en arrière ; un achat d'un débit déjà passé rejoint le suivant */
const buyMin = () => T() - 62;
/* sous le jour : ce qu'un autre jour qu'aujourd'hui change */
function buySay(f) {
  const t = T(), i = buyI(f); if (!isFinite(i) || i === t) return ''; const p = E.cardPer(S, i), other = p.k !== E.cardPer(S, t).k;
  return i > t ? `Prévu ${i === t + 1 ? 'demain' : dmw(i)} : ${other ? 'débité le ' + dm(p.d) + ', avec ceux du mois suivant.' : 'retiré du reste à vivre dès maintenant.'}` : other ? 'Débité le ' + dm(p.d) + '.' : '';
}
const buyLive = () => { const el = document.getElementById('buy-i'); if (el) el.textContent = buySay(ui.form); };
function buySheet() {
  const f = ui.form, dly = S.daily && S.daily.on && S.daily.amount > 0;
  return head(f.id ? 'Un achat' : 'Noter un achat') + amountBox('buy-a', f.amount, `data-in="form" data-v="amount"${f.id ? '' : ' data-auto'} aria-label="Montant de l'achat"`) +
    `<input class="in" placeholder="Où ? (facultatif)" maxlength="60" value="${esc(f.label)}" data-in="form" data-v="label" aria-label="Où, ou pour quoi (facultatif)">
<div class="segs" role="group" aria-label="Jour de l'achat">${BUY_D.concat([['x', 'Autre jour']]).map(([k, l]) => `<button class="seg${f.day === k ? ' on' : ''}" data-a="formSet" data-k="day" data-v="${k}" aria-pressed="${f.day === k}">${l}</button>`).join('')}</div>${f.day === 'x' ? field('Jour', 'buy-d', 'date', 'date', `min="${E.iso(buyMin())}"`) : ''}
<div class="mut cd-i" id="buy-i" aria-live="polite">${esc(buySay(f))}</div>
<label class="row cd-q"><span class="grow">Dépense du quotidien<span class="sub">${f.out ? 'Non : en plus de vos dépenses de tous les jours' : dly ? `Comprise dans vos ${money(S.daily.amount)} par jour` : 'Comme les courses ou l\'essence'}</span></span><input class="sw" type="checkbox" role="switch" data-ch="buyDaily" ${f.out ? '' : 'checked'}></label>${f.error ? `<div class="warn">${esc(f.error)}</div>` : ''}
<div class="cd-go">${f.id ? '<button class="btn danger" data-a="buyDel">Supprimer</button>' : '<button class="link" data-a="newExtra">Retrait, chèque, virement ?</button>'}<button class="btn pri big" data-a="buySave">Enregistrer</button></div>`;
}
/* ---------- le total de la banque ---------- */
function cdTotSheet() {
  const f = ui.form, k = Number(f.k), p = E.cardK(S, k), a = E.cardSum(S, k, T()).a;
  return head('Le total de votre banque') + `<div class="mut">Débit du ${dm(p.d)} : vous avez noté ${money(a)}.</div>` + amountBox('cd-t', f.amount, 'data-in="form" data-v="amount" data-auto aria-label="Total affiché par votre banque"') +
    `<div class="mut">La différence rejoint vos achats, sans rien chercher.</div>${f.error ? `<div class="warn">${esc(f.error)}</div>` : ''}<div class="cd-go"><span></span><button class="btn pri big" data-a="cardTotGo">Enregistrer</button></div>`;
}
/* Le jour du débit, et tant que rien ne l'a confirmé : est-ce le bon total ? « Oui » le valide (over.ok), sans mise à jour du compte ; ce qui est noté
   ensuite rejoint le débit suivant. */
function cdAsk() {
  const t = T(), o = E.ops(S, S.anchor, t, false, t).filter(x => x.kind === 'carte').pop(); if (!o || E.isOk(S, o.id)) return '';
  return `<section class="al old" role="status"><div class="al-k">Carte débitée ${dWhen(o.i)}</div><div class="num al-n">${money(-o.amount)}</div><p class="al-t">Est-ce le montant prélevé par votre banque ?</p><div class="al-b"><button class="btn pri" data-a="cardYes" data-v="${o.card}">Oui</button><button class="btn" data-a="cardTot" data-v="${o.card}" data-k="1">Un autre montant</button></div></section>`;
}
/* débit confirmé : son opération est validée, comme un versement programmé ; elle quitte le solde du compte aujourd'hui */
function cdOk(st, k) { const n = E.copy(st), id = 'card@' + k; n.over[id] = Object.assign({}, n.over[id], { ok: T(), okT: Date.now() }); return n; }
/* actions de cet écran (data-a) */
Object.assign(A, {
  buyNew: () => { ui.form = Object.assign(nf(), { id: '', amount: '', label: '', day: 't', date: E.iso(T() + 2), out: false }); ui.sheet = 'achat'; ui.flash = ''; },
  buyEdit: v => { const o = S.card.ops.find(x => x.id === v); if (!o) return; const d = BUY_D.find(x => T() + x[2] === o.i); ui.form = Object.assign(nf(), { id: o.id, amount: plain(o.a), label: o.l, day: d ? d[0] : 'x', date: E.iso(o.i), out: !!o.x }); ui.sheet = 'achat'; ui.flash = ''; },
  buySave: () => {
    const f = ui.form, m = parse(f.amount), t = T(), i = buyI(f); if (!m) { f.error = 'Indiquez un montant.'; return; } if (!(i >= buyMin())) { f.error = 'Indiquez le jour.'; return; }
    commit(E.cardPut(S, { id: f.id, i, a: m, l: f.label, x: f.out }, Date.now()), f.id ? 'Achat modifié' : m < 0 ? money(-m) + ' remboursés' : money(m) + (i > t ? ' prévus ' + (i === t + 1 ? 'demain' : dmw(i)) : ' notés')); return true;
  },
  buyDel: () => { commit(E.cardDrop(S, ui.form.id), 'Achat supprimé'); return true; },
  cardTot: (v, el) => { const a = E.cardSum(S, Number(v), T()).a; ui.form = Object.assign(nf(), { k: v, amount: a ? plain(a) : '', ok: !!(el && el.dataset.k) }); ui.sheet = 'cdtot'; ui.flash = ''; },
  cardTotGo: () => {
    const f = ui.form, k = Number(f.k), m = parse(f.amount), t = T(); if (!(m >= 0)) { f.error = 'Indiquez le total affiché par votre banque.'; return; } const d = m - E.cardSum(S, k, t).a;
    let n = E.cardFix(S, k, m, t, Date.now()); if (f.ok) n = cdOk(n, k); if (n === S) { ui.sheet = null; ui.flash = 'Le même total : rien à changer'; return; }
    commit(n, !d ? 'Débit confirmé' : d > 0 ? money(d) + ' d\'achats non notés ajoutés' : money(-d) + ' retirés de vos achats'); return true;
  },
  cardYes: v => { commit(cdOk(S, Number(v)), 'Débit confirmé'); return true; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, { buyDaily: el => { ui.form.out = !el.checked; return render(); } });
