/* Android · saisir hors de l'app, un solde, ou un achat avec la carte à débit différé : boutons de la notification (ReplyReceiver.java), saisie rapide par-dessus une autre app (QuickEntry.java,
   ouverte par la tuile du volet QuickTile ou un raccourci de l'icône) ; puis l'enregistrement des soldes tapés, à l'ouverture.
   Dépend de : BR.setReply, BR.setQuick, BR.replyPull, BR.addTile, E.replyGroups, E.fromReply (calc/engine.js).
   Règle : une saisie tapée dans la notification vaut une mise à jour faite dans l'app, avec ses choix par défaut ; elle s'annule comme elle. Un achat
   aussi : du quotidien, le jour où il a été tapé (E.cardPut) ; « retrait » écrit dans son libellé en fait un retrait d'espèces, comme dans l'app. */
/* comptes proposés : les banques (pas les cartes prépayées), si l'option est active ; Android n'en montre que si tous tiennent (3 boutons en tout) */
/* saisie rapide : toutes les banques avec leur solde actuel ; soldes masqués si l'app masque ses montants ou se verrouille */
const quickBanks = () => cdOn() ? { card: 1, banks: [] } : ({ banks: S.banks.filter(b => !isWallet(b)).map(b => ({ id: b.id, n: b.name, b: b.balance })), hid: !!(S.settings.hidden || S.settings.lock) });
const replyBanks = () => S.notif.reply === false ? [] : cdOn() ? [{ id: 'card', n: 'Noter un achat' }] : S.banks.filter(b => !isWallet(b)).map(b => ({ id: b.id, n: b.name }));
/* au lancement et au retour dans l'app : enregistre les soldes et les achats tapés depuis la dernière ouverture */
function replyPull() {
  if (!BR || !BR.replyPull || !S || demo) return false; /* mode test : les saisies tapées attendent les vraies données */
  let R; try { R = JSON.parse(BR.replyPull() || '[]'); } catch (e) { return false; }
  if (!R.length) return false;
  const day = t => { const d = new Date(t); return E.monthDay(d.getFullYear(), d.getMonth(), d.getDate()); };
  let n = S; const got = {}, B = cdOn() ? R.filter(r => r.id === 'card' && r.a) : []; R = R.filter(r => r.id !== 'card');
  B.forEach((r, j) => { n = E.cardPut(n, Object.assign({ i: day(r.t), a: r.a, l: r.l }, E.cardCash(r.l) ? { c: 1, x: 1 } : {}), r.t + j); });
  const bought = !B.length ? '' : B.length > 1 ? cdN(B.length) + ' notés hors de l\'app' : money(B[0].a) + ' notés ' + (B[0].s === 'q' ? 'depuis la saisie rapide' : 'depuis la notification');
  E.replyGroups(R, day).forEach(g => { const m = E.fromReply(n, g); if (m) { n = tripLive(m); Object.assign(got, g.bal); } });
  const ids = Object.keys(got); if (!ids.length) { if (!bought) return false; auditSrc = 'Notification'; commit(n, bought); return true; }
  auditSrc = 'Notification';
  const src = new Set(R.map(r => r.s || 'n')), msg = (ids.length > 1 ? 'Soldes enregistrés' : 'Solde enregistré') + (src.size > 1 ? ' hors de l\'app' : src.has('q') ? ' depuis la saisie rapide' : ' depuis la notification') + ' : ' + ids.map(id => { const b = n.banks.find(x => x.id === id); return (b ? b.name : '') + ' ' + money(got[id]); }).join(', ') + (bought ? '. ' + bought : '');
  commit(n, msg); dailyAfterUpdate(msg); return true;
}
/* aperçu de Réglages › Notifications : la rangée de boutons de la notification ; touchée, elle active ou coupe la saisie depuis la notification */
const replyFit = () => { if (cdOn()) return [{ name: 'Noter un achat' }]; const B = S.banks.filter(b => !isWallet(b)); return B.length && B.length <= 3 ? B : null; };
function replyBtn() {
  const on = S.notif.reply !== false, B = replyFit();
  return `<button class="nc-a${on && B ? '' : ' off'}" data-a="replyTog" aria-pressed="${on}" aria-label="${cdW('Saisir un solde', 'Noter un achat')} depuis la notification : ${on ? 'activé' : 'coupé'}">${on && B ? B.map(b => `<span>${PEN_S}${esc(b.name)}</span>`).join('') : `<span>${cdW('Mettre à jour', 'Noter un achat')}</span>`}</button>`;
}
function replySub() {
  const on = S.notif.reply !== false, B = replyFit();
  return `<div class="sub" style="font-size:12.5px;margin-top:8px">${!on ? 'Saisie depuis la notification coupée : touchez les boutons de l\'aperçu pour l\'activer.' : cdOn() ? 'Touchez « Noter un achat » dans la notification et tapez le montant, puis le lieu si vous voulez : 12,50 Boulangerie.' : B ? 'Touchez le nom d\'un compte dans la notification et tapez son solde : il est saisi sans ouvrir l\'app, à l\'heure exacte.' + (B.length === 3 ? ' Le jour où « Fixer la semaine » s\'affiche, c\'est Mettre à jour.' : '') : 'Plus de 3 comptes : la notification garde le bouton Mettre à jour.'}</div>`;
}
const PEN_S = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/></svg>';
/* Réglages › Notifications : la saisie rapide, la tuile du volet et les raccourcis de l'icône */
function quickSection() {
  if (!BR || !BR.setQuick) return '';
  const B = S.banks.filter(b => !isWallet(b)), sc = cdOn() ? '« Noter un achat »' : B.length <= 3 ? B.map(b => '« Saisir ' + esc(b.name) + ' »').join(', ') : '« Mettre à jour »';
  return `<section><h2>Saisie rapide</h2><div class="sub" style="font-size:13px">${cdW('Dans l\'app de votre banque, tirez le volet et touchez la tuile Solde : une carte s\'ouvre par-dessus, un champ par compte. Vous recopiez le chiffre que vous avez sous les yeux, c\'est enregistré.', 'En sortant d\'un magasin, tirez le volet et touchez la tuile Solde : vous tapez le montant, c\'est noté, sans ouvrir l\'app.')}</div>
${BR.canAddTile && BR.canAddTile() ? `<button class="row" data-a="addTile" style="min-height:52px;gap:10px"><span class="grow">Ajouter la tuile Solde au volet<span class="sub">Android vous demande de confirmer</span></span><span class="mut">›</span></button>` : '<div class="sub" style="font-size:12.5px;margin-top:6px">Pour l\'ajouter : tirez le volet, touchez le crayon, glissez la tuile Solde.</div>'}
<div class="row" style="min-height:52px"><span class="grow">Raccourcis de l'icône<span class="sub">Appui long sur l'icône de Solde : ${sc}, « Fixer la semaine ». Glissez-en un pour l'épingler.</span></span></div></section>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  addTile: () => { BR.addTile(); return true; },
  replyTog: () => { S.notif.reply = S.notif.reply === false; save(); ui.flash = S.notif.reply ? 'Saisie depuis la notification activée' : 'Saisie depuis la notification coupée'; }
});
