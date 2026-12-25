/* Réglages · feuille d'une banque (nom, solde).
   Dépend de : bankField (socle/banques.js). */
function bankSheet() {
  const f = ui.form;
  const w = f.kind === 'wallet';
  return head(w ? (f.id ? WALLET.l : WALLET.nouveau) : f.id ? 'Banque' : 'Nouvelle banque') + (w ? field('Nom', 'b-name', 'name', 'text', `placeholder="${WALLET.ex}" data-auto`) + setSw('Compter dans le budget', 'walletIn', f.inBudget !== false, f.inBudget !== false ? 'Son solde fait partie de votre argent disponible. Une recharge est un virement entre vos comptes ; ce que vous y consommez compte quand son solde baisse.' : 'Hors budget : son solde est un simple rappel (chèque cadeau, carte qu\'on veut seulement voir). Une recharge compte comme une dépense, le jour où elle part de votre banque.') : bankField('Banque', 'name')) + `<div class="mut">Solde actuel</div><div style="display:flex;gap:8px;align-items:center">${amountBox('b-bal', f.balance, 'data-in="form" data-v="balance" aria-label="Solde actuel"', 'slim')}<button class="btn" data-a="flip" data-v="b-bal" aria-label="Solde négatif">±</button></div>` +
    (f.id ? bankHistRow(f.id) : '') +
    (w && f.id ? `<button class="row" data-a="moveNew" data-dir="to" data-v="cc:${esc(f.id)}" style="min-height:48px"><span class="grow">Recharger<span class="sub">${f.inBudget !== false ? 'Un virement depuis une banque, jamais compté comme une dépense' : 'Depuis une banque ; hors budget, la recharge compte comme une dépense'}</span></span><span class="mut">›</span></button>` : '') + (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') + `<div style="display:flex;justify-content:space-between;align-items:center">${f.id && S.banks.length > 1 ? '<button class="btn danger" data-a="deleteBank">Supprimer</button>' : '<span></span>'}<button class="btn pri" data-a="saveBank">Enregistrer</button></div>`;
}
/* fiche d'une banque : accès à son historique (Historique des soldes › Par banque), avec sa petite courbe sur 3 mois */
function bankHistRow(id) {
  const b = S.banks.find(x => x.id === id); if (!b) return '';
  const U = hbUpd(b.name).filter(u => !u.err), P = U.filter(u => u.i >= T() - 92).map(u => ({ t: u.i, v: u.after })), last = U[U.length - 1];
  return `<button class="row" data-a="histBank" data-v="${esc(b.name)}" style="min-height:56px;gap:10px"><span class="grow">Historique du solde<span class="sub">${U.length ? U.length + ' mise' + (U.length > 1 ? 's' : '') + ' à jour · dernière le ' + dm(last.i) : 'Aucune mise à jour pour l\'instant'}</span></span>${P.length > 1 ? hSpark(P, P[P.length - 1].v < P[0].v ? '#C8261B' : '#0F7A36') : ''}<span class="mut" aria-hidden="true">›</span></button>`;
}
/* sous-page Réglages › Comptes */
function pageBanks() {
  return `${S.banks.map(b => `<button class="row" data-a="editBank" data-v="${esc(b.id)}" style="gap:12px">${bankBadge(b.name)}<span class="grow">${esc(b.name)}${isWallet(b) ? `<span class="sub">${WALLET.l}${b.out ? ' · hors budget' : ''}</span>` : ''}</span><span class="${tone(b.balance)}">${money(b.balance)}</span></button>`).join('')}<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-a="addBank">Ajouter une banque</button><button class="btn" data-a="addWallet">Ajouter ${WALLET.un}</button></div>${(S.settings.myBanks || []).length ? `<div><div class="mut">Banques ajoutées par vous</div><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">${S.settings.myBanks.map(n => `<span class="btn" style="min-height:32px;font-size:12.5px;padding:0 4px 0 10px;gap:4px">${esc(n)}<button class="link" style="min-height:28px;padding:0 6px;text-decoration:none" data-a="forgetBank" data-v="${esc(n)}" aria-label="Retirer ${esc(n)}">×</button></span>`).join('')}</div></div>` : ''}<div class="mut" style="font-size:12px">${BANKS.length} banques proposées à la saisie ; tapez un autre nom pour en ajouter une.</div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  forgetBank: v => { const n = E.copy(S); n.settings.myBanks = (n.settings.myBanks || []).filter(x => x !== v); commit(n, 'Banque retirée de la liste'); return true; },
  addBank: () => { ui.form = Object.assign(nf(), { name: '', balance: '' }); ui.sheet = 'bank'; ui.picker = { key: 'name', q: '' }; },
  addWallet: () => { ui.form = Object.assign(nf(), { name: '', balance: '', kind: 'wallet', inBudget: true }); ui.sheet = 'bank'; },
  editBank: v => { const b = S.banks.find(x => x.id === v); ui.form = Object.assign(nf(), { id: b.id, name: b.name, balance: plain(b.balance), kind: b.kind || '', inBudget: !b.out }); ui.sheet = 'bank'; },
  saveBank: () => {
    const f = ui.form, m = parse(f.balance || '0'), n = E.copy(S);
    if (!f.name.trim()) { f.error = 'Indiquez un nom.'; return; } if (!isFinite(m)) { f.error = 'Solde invalide.'; return; }
    const w = f.kind === 'wallet'; if (!w) rememberBank(n, f.name);
    let b = f.id && n.banks.find(x => x.id === f.id);
    if (b) Object.assign(b, { name: f.name.trim(), balance: m }); else { b = Object.assign({ id: 'b' + Date.now(), name: f.name.trim(), balance: m }, w ? { kind: 'wallet' } : {}); n.banks.push(b); }
    if (w) { if (f.inBudget === false) b.out = true; else delete b.out; }
    commit(n, w ? WALLET.ok : 'Banque enregistrée'); return true;
  },
  deleteBank: () => { const n = E.copy(S); n.banks = n.banks.filter(b => b.id !== ui.form.id); commit(n, 'Banque supprimée'); return true; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  walletIn: el => { ui.form.inBudget = el.checked; return render(); }
});
