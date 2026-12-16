/* Réglages · feuille d'une paie (date et montant, passée ou à venir).
   Dépend de : E.paydays. */
function paySheet() {
  const f = ui.form;
  return head('Paie') + `<div class="mut">${f.assumed ? 'Date et montant supposés : corrigez-les si vous les connaissez.' : f.orig == null ? 'Date à laquelle le salaire est arrivé sur le compte.' : 'Paie confirmée.'}</div>` + amountBox('p-amt', f.amount, 'data-in="form" data-v="amount" data-auto aria-label="Montant"', 'plus', '+') + field('Date', 'p-date', 'date', 'date', '') +
    (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') + `<div style="display:flex;justify-content:space-between;align-items:center">${f.assumed || f.orig == null ? '<span></span>' : `<button class="btn danger" data-a="delPay">Retirer</button>`}<button class="btn pri" data-a="savePay">Enregistrer</button></div>`;
}
/* sous-page Réglages › Paies */
/* statut : jour fixe, ou calendrier des agents de l'État (E.payEtat) ; avec ce dernier, les paies des 12 prochains mois, il ne reste que les montants */
const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
function pagePay() {
  const etat = S.pay.status === 'etat', t0 = Math.max(T(), S.anchor), pays = E.paydays(S, T() + (etat ? 370 : 100)).filter(p => p.i > t0).slice(0, etat ? 12 : 4);
  const seg = `<div class="segs">${[['', 'Jour fixe'], ['etat', 'Agent de l\'État']].map(([v, l]) => `<button class="seg${(S.pay.status || '') === v ? ' on' : ''}" data-a="payStatus" data-v="${v}" aria-pressed="${(S.pay.status || '') === v}">${l}</button>`).join('')}</div>`;
  const intro = etat ? `<div class="mut">La paie des agents de l'État suit un calendrier publié chaque année : le 3<sup>e</sup> jour ouvré avant la fin du mois, et le 22 décembre (ou le jour ouvré d'avant). Solde l'applique de lui-même, mois après mois : il ne reste que les montants à vérifier.</div><div class="sub" style="font-size:12.5px">Fonction publique territoriale ou hospitalière : la date dépend de votre employeur, gardez « Jour fixe ».</div>`
    : `<div class="mut">Chaque paie a sa date et son montant. Au-delà, l'app suppose le ${S.pay.day} du mois avec le dernier montant.</div>`;
  const row = p => `<button class="row" data-a="editPay" data-v="${p.i}"><span class="grow">${etat ? JOURS[E.parts(p.i).wd].replace(/^./, c => c.toUpperCase()) + ' ' : ''}${dm(p.i)} ${E.parts(p.i).y}${etat ? (p.assumed ? '' : '<span class="sub">montant confirmé</span>') : `<span class="sub">${p.assumed ? 'supposée, touchez pour confirmer' : 'confirmée'}</span>`}</span><span class="up">${money(p.amount)}</span></button>`;
  return `<section><h2>Votre paie</h2>${seg}</section>${intro}${etat ? `<h2 style="margin-top:4px">Les 12 prochaines paies</h2><div class="sub" style="font-size:12.5px;margin-top:-14px">Dates prévisionnelles du calendrier de l'État. Touchez une paie pour en changer le montant : prime, rappel, indemnité.</div>` : ''}<div>${pays.map(row).join('')}</div>${(() => { const got = S.pay.list.filter(p => p.i <= t0).slice(-6).reverse(); return `<h2 style="margin-top:8px">Paies reçues</h2><div class="mut">Les vraies dates d'arrivée du salaire, pour l'historique. Retenue seule si vous mettez à jour vos soldes le jour où il arrive et la veille, ou si vous la cochez « déjà passée » en avance.</div><div>${got.map(p => `<button class="row" data-a="editPay" data-v="${p.i}"><span class="grow">${dm(p.i)} ${E.parts(p.i).y}</span><span class="up">${money(p.amount)}</span></button>`).join('')}</div><button class="btn" data-a="addPastPay" style="align-self:flex-start">Ajouter une paie reçue</button>`; })()}
${etat ? '' : `<label class="lab" for="payday">Jour habituel<input id="payday" class="in" inputmode="numeric" value="${S.pay.day}" data-ch="payDay"></label>`}
<h2 style="margin-top:16px">Mise de côté</h2><div class="mut">Montant à garder à la fin de chaque cycle. Il est retiré du reste à vivre affiché.</div>${amountBox('saving', S.saving ? plain(S.saving) : '', 'data-ch="saving" aria-label="Mise de côté"', 'slim')}`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  /* passer au calendrier de l'État recale les paies à venir déjà confirmées sur la date officielle de leur mois (à 6 jours près), montants gardés */
  payStatus: v => { const n = E.normPay(E.copy(S)); if (v === 'etat') { n.pay.status = 'etat'; n.pay.list = n.pay.list.map(p => { if (p.i <= n.anchor) return p; const q = E.parts(p.i), j = E.payEtat(q.y, q.m); return Math.abs(j - p.i) <= 6 ? { i: j, amount: p.amount } : p; }).filter((p, k, a) => a.findIndex(x => x.i === p.i) === k); } else delete n.pay.status; commit(n, v === 'etat' ? 'Paie : calendrier des agents de l\'État' : 'Paie : jour fixe'); return true; },
  addPastPay: () => { const P = E.paydays(S, T()); ui.form = Object.assign(nf(), { mode: 'pay', orig: null, date: '', amount: plain(P.length ? P[P.length - 1].amount : S.pay.salary || 0), assumed: false }); ui.sheet = 'pay'; },
  editPay: v => { const p = E.paydays(S, T() + 100).find(x => x.i === Number(v)); ui.form = Object.assign(nf(), { mode: 'pay', orig: p.i, date: E.iso(p.i), amount: plain(p.amount), assumed: p.assumed }); ui.sheet = 'pay'; },
  savePay: () => {
    const f = ui.form, i = f.date ? E.toDay(f.date) : NaN, m = parse(f.amount);
    if (!(i > 0)) { f.error = 'Date invalide.'; return; } if (f.assumed && !(i > S.anchor)) { f.error = 'Date après la dernière mise à jour.'; return; } if (!(m >= 0)) { f.error = 'Montant invalide.'; return; }
    /* confirmer une paie supposée confirme aussi celles d'avant, telles quelles : la liste fait le calendrier jusqu'à sa dernière paie (E.paydays), elle les cacherait */
    const fill = f.assumed ? E.paydays(S, f.orig).filter(p => p.assumed && p.i > S.anchor && p.i < f.orig && Math.abs(p.i - i) > 12).map(p => ({ i: p.i, amount: p.amount })) : [];
    const n = E.normPay(E.copy(S)); n.pay.list = n.pay.list.filter(p => p.i !== f.orig && p.i !== i).concat(fill, { i, amount: m }).sort((a, b) => a.i - b.i);
    commit(n, 'Paie du ' + dm(i) + ' enregistrée'); return true;
  },
  delPay: v => { const n = E.normPay(E.copy(S)); n.pay.list = n.pay.list.filter(p => p.i !== Number(ui.form.orig)); commit(n, 'Paie retirée'); return true; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  payDay: (el, k) => { const n = E.copy(S); const d = parseInt(el.value, 10); if (d >= 1 && d <= 31) { n.pay.day = d; return commit(n, 'Jour de paie : le ' + d); } return false; /* valeur refusée : on redessine seulement */ },
  saving: (el, k) => { const n = E.copy(S); const m = parse(el.value || '0'); if (m >= 0) { n.saving = m; return commit(n, m ? money(m) + ' mis de côté par cycle' : 'Plus de mise de côté'); } return false; /* valeur refusée : on redessine seulement */ }
});
