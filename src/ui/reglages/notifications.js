/* Réglages · notifications : réglages du contenu de la notification du jour (actions de l'aperçu).
   Dépend de : S.notif, E.KINDS ; l'aperçu lui-même est dans reglages/reglages.js. */
/* sous-page Réglages › Notifications (aperçu du contenu) */
function pageNotif() {
  const sw = setSw;
  const n = S.notif;
  const ex = fullPlan().find(p => p.t), K = Object.assign({}, E.KINDS, n.kinds), segs = (L, cur, a) => `<div class="segs">${L.map(([v, l]) => `<button class="seg${cur === v ? ' on' : ''}" data-a="${a}" data-v="${v}" aria-pressed="${cur === v}">${l}</button>`).join('')}</div>`, wkD = n.wkDay == null ? 6 : n.wkDay, JR = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
    let sm = null; try { sm = E.summary(S, T()); } catch (e) {}
    const nxt = E.ops(S, Math.max(T(), S.anchor), T() + 40).filter(o => o.kind !== 'voyage')[0], sg = c => (c > 0 ? '+' : '') + money(c);
    /* chaque ligne de l'aperçu est un contenu : touchée, elle s'active ou se coupe ; la pastille ouvre ses options */
    const L = [
      ['rav', 'Chaque jour', sm && sm.perDay != null ? money(sm.perDay) + ' par jour jusqu\'au ' + dm(sm.last) : 'Votre montant par jour jusqu\'à la paie'],
      ['pk', 'Chaque jour', S.daily && S.daily.on && hasLog() ? pkNotif() : 'Budget de la semaine : disponible maintenant'],
      ['soon', 'La veille', nxt ? 'Demain : ' + nxt.label.replace(' (date supposée)', '') + ' ' + sg(nxt.amount) : 'Demain : prélèvements et rentrées'],
      ['prog', 'Le jour venu', (pl => pl ? 'Virement à faire : ' + pl.label + ' ' + money(pl.a) : 'Virement à faire : votre épargne programmée')(featOn('prog') ? E.progPlans(S, T())[0] : null)],
      ...(potOn() ? [['env', 'Le jour venu', 'La somme est là : ' + (p => p ? p.name : 'une poche d\'un livret est pleine')((S.pots || []).find(p => !p.done))]] : []),
      ...(caRun().length ? [['car', 'Avant la fin', caSoon(caRun()[0], 3)[0]]] : []),
      ['low', 'Si besoin', sm ? 'Point bas ' + money(sm.low.v) + ' le ' + dm(sm.low.i) : 'Point bas ou passage sous zéro', 'sous ' + money(n.low || 0), () => `${amountBox('nlow', plain(n.low), 'data-ch="notifLow" aria-label="Seuil du point bas"', 'slim')}<div class="mut">Prévenir quand le solde prévu passe sous ce montant.</div>`],
      ['stale', 'Si besoin', cdW('Soldes saisis il y a ' + (n.staleDays || 7) + ' jours : à mettre à jour', 'Aucun achat noté depuis ' + (n.staleDays || 7) + ' jours'), 'après ' + (n.staleDays || 7) + ' j', () => segs([[3, '3 jours'], [7, '7 jours'], [14, '14 jours']], n.staleDays || 7, 'staleDays')],
      ...(cdOn() ? [] : [['cycle', 'Jour de paie', sm ? 'Fin de cycle estimée à ' + money(sm.eve.v) : 'Fin de cycle : prévu contre réel']]),
      ['recv', 'Si en retard', rvPend().length ? rvPend()[0].name + ' : prévu ' + rvDueTxt(rvPend()[0]).toLowerCase() + ', toujours rien' : 'Une somme à recevoir pas arrivée à l\'échéance'],
      ...(!S.settings.ticket ? [] : [['recap', 'Dimanche', 'Votre ticket de la semaine est prêt', S.settings.recapSpend ? 'détaillé' : 'simple', () => `${sw('Détailler les dépenses exceptionnelles', 'recapSpend', S.settings.recapSpend, 'Seulement si vous les saisissez toutes.')}<button class="link" data-a="view" data-v="recap" style="align-self:flex-start">Voir le ticket de la semaine ›</button>`]]),
      ['wk', n.weekly ? 'Lundi' : JR[wkD][0].toUpperCase() + JR[wkD].slice(1), (n.weekly ? 'Budget de cette semaine' : 'Budget de la semaine prochaine') + ' : Fixer la semaine', n.weekly ? '' : JR[wkD].slice(0, 3) + '.', n.weekly ? null : () => `${segs([[4, 'Vendredi'], [5, 'Samedi'], [6, 'Dimanche']], wkD, 'wkDay')}${S.daily.on ? '' : '<div class="mut">Sans effet tant que le quotidien est désactivé.</div>'}`]
    ];
    const line = ([k, when, txt, chip, more]) => { const on = !!K[k], op = ui.nopt === k && on && more; return `<div class="nc-l${on ? '' : ' off'}"><button class="nc-t" data-a="kindTog" data-v="${k}" aria-pressed="${on}"><span class="nc-w">${when}</span><span class="nc-x">${esc(txt)}</span></button>${chip && on && more ? `<button class="nc-c${op ? ' on' : ''}" data-a="kindOpt" data-v="${k}" aria-expanded="${!!op}">${chip}</button>` : ''}</div>${op ? `<div class="nc-o">${more()}</div>` : ''}`; };
    return `${!BR ? '<div class="mut">Les notifications fonctionnent dans l\'app Android.</div>' : BR.notifAllowed() ? '' : '<div class="warn">Notifications bloquées par Android : autorisez-les dans les réglages du téléphone.</div>'}
<section><h2>Notification du jour</h2>${sw('Recevoir la notification du jour', 'notifOn', n.on, 'Une seule par jour, et aucune s\'il n\'y a rien à signaler.', BR ? '' : 'disabled')}
${n.on ? `<label class="lab" for="nhour">Heure<input id="nhour" class="in" type="time" value="${String(n.hour).padStart(2, '0')}:${String(n.minute).padStart(2, '0')}" data-ch="notifTime"></label>${segs([[false, 'Chaque jour'], [true, 'Le lundi seulement']], n.weekly, 'notifWeekly')}${(r => r.need ? '' : `<button class="row" data-a="sub" data-v="hour" style="min-height:48px;margin-top:6px"><span class="grow">Au bon moment<span class="sub">Vous mettez Solde à jour surtout ${hrWin(r)}</span></span><span class="mut">›</span></button>`)(E.goodHour(S, T()))}` : ''}</section>
${n.on ? `<section><h2>Ce qu'elle contient</h2><div class="mut">Touchez une ligne pour l'activer ou la couper, la pastille pour ses options.</div>
<div class="glass nc"><div class="nc-h"><strong>Solde</strong><span>${String(n.hour).padStart(2, '0')}:${String(n.minute).padStart(2, '0')}</span></div>${L.map(line).join('')}${replyBtn()}</div>${replySub()}
<div class="sub" style="margin-top:8px;font-size:12.5px">${ex ? 'Prochaine le ' + esc(ex.d.split('-').reverse().slice(0, 2).join('/')) + ' : ' + esc(ex.t) + (ex.bt === 'week' ? ' · bouton Fixer la semaine' : '') : 'Rien à signaler dans les 60 jours.'}</div>${BR ? '<button class="btn" data-a="testNotif" style="align-self:flex-start;margin-top:8px">Envoyer un essai</button>' : ''}</section>` : ''}
${voletSection()}
${quickSection()}
<section><h2>Autres notifications</h2>${featOn('wrap') ? sw('Votre semaine en Bourse', 'wrapN', S.settings.wrapN !== false, 'Le vendredi vers 18 h 05, après la clôture de Paris : la semaine de vos lignes, puis le récap en cartes.') : ''}${sw('Caps symboliques', 'capsOn', S.settings.caps !== false, 'Quand un compte, votre Bourse ou votre patrimoine passe 1 000 €, 5 000 €, 10 000 €…')}${S.settings.caps !== false ? `<button class="row" data-a="capsReset" style="min-height:48px;padding-left:14px"><span class="grow">${ui.capsArm ? 'Toucher encore pour confirmer' : 'Repartir de mes montants actuels'}<span class="sub">Oublie les paliers déjà franchis.</span></span></button>` : ''}
<label class="lab" for="rday">Rappel d'investissement : jour du mois (vide : aucun)<input id="rday" class="in" inputmode="numeric" value="${S.invest.remindDay || ''}" data-ch="remindDay"></label><div class="mut">Les alertes de cours se règlent sur la fiche de chaque ligne, dans Investissement.</div></section>
<section><h2>Écran verrouillé et widgets</h2><div class="mut">${vlLock()}</div>${sw('Widgets discrets', 'wHide', !!S.settings.wHide, 'Les widgets de l\'écran d\'accueil affichent •••• à la place des montants.')}</section>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  staleDays: v => { S.notif.staleDays = Number(v); save(); },
  wkDay: v => { S.notif.wkDay = Number(v); save(); },
  kindTog: v => { const K = Object.assign({}, E.KINDS, S.notif.kinds); S.notif.kinds = Object.assign(K, { [v]: !K[v] }); if (!S.notif.kinds[v] && ui.nopt === v) ui.nopt = ''; save(); },
  kindOpt: v => { ui.nopt = ui.nopt === v ? '' : v; },
  notifWeekly: v => { S.notif.weekly = v === 'true'; save(); },
  testNotif: () => { const p = fullPlan().find(x => x.t) || { t: 'Solde', b: 'Rien à signaler.' }; if (BR.testDay) BR.testDay(JSON.stringify(p)); else BR.test(p.t, p.b); ui.flash = 'Notification envoyée'; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  wHide: (el, k) => { S.settings.wHide = el.checked; save(); return render(); },
  recapSpend: (el, k) => { S.settings.recapSpend = el.checked; save(); return render(); },
  remindDay: (el, k) => { const n = E.copy(S); const d = parseInt(el.value || '0', 10); if (d >= 0 && d <= 31) { n.invest.remindDay = d; return commit(n, d ? 'Rappel le ' + d + ' du mois' : 'Rappel retiré'); } return false; /* valeur refusée : on redessine seulement */ },
  notifOn: (el, k) => { const n = E.copy(S); if (el.checked && BR && !BR.notifAllowed()) BR.askNotif(); n.notif.on = el.checked; return commit(n, el.checked ? 'Notifications activées' : 'Notifications coupées'); },
  notifTime: (el, k) => { if (!(el.value)) return false; const n = E.copy(S); const [h, m] = el.value.split(':').map(Number); n.notif.hour = h; n.notif.minute = m; return commit(n, 'Notification à ' + el.value); },
  notifLow: (el, k) => { const n = E.copy(S); const m = parse(el.value); if (m >= 0) { n.notif.low = m; return commit(n, 'Seuil enregistré'); } return false; /* valeur refusée : on redessine seulement */ }
});
