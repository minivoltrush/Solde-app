/* Réglages · premier lancement : l'explication animée (aide/film.js), quatre questions (soldes, paie, quotidien, notification et accès à Internet :
   netCards, acces-internet.js), ou une sauvegarde reprise. À la fin, l'accueil s'ouvre sur le guide « echeance » (aide/guides.js) : on ajoute
   une vraie échéance, à sa vraie place, pour savoir refaire seul.
   Dépend de : ui.ob, filmHTML, GUIDES.
   Règle : une question par écran, peu de mots, aucun montant calculé avant que l'essentiel soit connu : il serait faux, et on se demanderait
   pourquoi. Rien ne sort du téléphone avant le choix d'accès, le dernier (état « attend », Acces.java). */
const OB_N = 4, OB_D = [10, 15, 20, 30];
function onboarding() {
  const o = ui.ob, st = o.step || 0, warn = ui.error ? `<div class="warn">${esc(ui.error)}</div>` : '', go = l => `<div class="ob-end">${warn}<button class="btn pri big" data-a="obNext">${l}</button></div>`;
  if (st === 0) return `<main class="page ob"><div><h1 class="ob-t">Solde</h1><p class="ob-p">Ce que vous pouvez dépenser par jour, jusqu'à la paie.</p></div>${filmHTML()}<div class="ob-end">${warn}<button class="btn pri big" data-a="obNext">Commencer</button><div class="mut">${OB_N} questions, puis on ajoute une échéance ensemble.</div><label class="link">J'ai déjà une sauvegarde<input class="vh" type="file" accept=".json,.solde,application/json" data-ch="file"></label><button class="link" data-a="demoStart">Tester d'abord, avec des données fictives</button></div></main>`;
  let body;
  if (st === 1) body = `<h1>Combien avez-vous sur votre compte\u00a0?</h1><div class="mut">Le solde que votre banque affiche en ce moment.</div>${o.banks.map((b, k) => `<div><input id="obn${k}" class="in ob-b" value="${esc(b.name)}" aria-label="Nom de la banque" data-in="obBank" data-k="${k}" data-v="name">${amountBox('obb' + k, b.balance, `data-in="obBank" data-k="${k}" data-v="balance" aria-label="Solde"`)}</div>`).join('')}<button class="link" data-a="obAddBank" style="align-self:flex-start">Ajouter une banque</button>` + go('Continuer');
  else if (st === 2) body = `<h1>Quand arrive votre paie\u00a0?</h1><label class="lab" for="ob-pay">La prochaine<input id="ob-pay" class="in" type="date" min="${E.iso(T() + 1)}" value="${esc(o.pay)}" data-in="ob" data-v="pay"></label><div><div class="mut">Montant net, environ</div>${amountBox('ob-sal', o.salary, 'data-in="ob" data-v="salary" aria-label="Salaire net"')}</div>` + go('Continuer');
  else if (st === 3) { const d = parse(o.dailyAmount || '0'); body = `<h1>Combien dépensez-vous par jour\u00a0?</h1><div class="mut">Courses, repas, sorties. Sans les noter un par un.</div><div>${amountBox('ob-d', o.dailyAmount, 'data-in="ob" data-v="dailyAmount" aria-label="Montant par jour"')}</div><div class="tr-chs ob-w" role="group" aria-label="Montants courants">${OB_D.map(x => `<button class="tr-ch${d === x * 100 ? ' on' : ''}" data-a="obDay" data-v="${x}" aria-pressed="${d === x * 100}">${x} €</button>`).join('')}</div><div class="ob-i"><b>Juste indicatif, pour commencer</b>Au début, personne ne connaît le vrai chiffre. Solde le calcule d'après vos mises à jour, et corrige ce montant tout seul.</div>` + go('Continuer'); }
  else body = `<h1>Pour finir</h1>${BR ? `<label class="row ob-r"><span class="grow">Une notification chaque soir<span class="sub">Ce qu'il vous reste, et ce qui part demain. À 20\u00a0h, réglable.</span></span><input class="sw" type="checkbox" role="switch" data-ch="obNotif" ${o.notif ? 'checked' : ''}></label>` : ''}<h2 class="ob-h">L'app peut-elle aller sur Internet\u00a0?</h2>${netCards()}` + go('Terminer');
  return `<main class="page ob"><div class="ob-top"><button class="link" data-a="obBack" aria-label="Retour">‹</button><div class="ob-dots" aria-hidden="true">${Array.from({ length: OB_N }, (_, k) => `<i class="${k + 1 < st ? 'ok' : k + 1 === st ? 'on' : ''}"></i>`).join('')}</div><span>${st} sur ${OB_N}</span></div>${body}</main>`;
}
/* « Entrée » au clavier vaut « Continuer » */
document.addEventListener('keydown', ev => { if (S || ev.key !== 'Enter' || !(ui.ob.step > 0) || ui.sheet || ev.target.tagName !== 'INPUT') return; ev.preventDefault(); ev.target.blur(); if (A.obNext() !== true) render(); });
/* actions de cet écran (data-a) */
Object.assign(A, {
  obNext: () => {
    const o = ui.ob, st = o.step || 0; ui.error = '';
    if (st === 1) for (const b of o.banks) if (!isFinite(parse(b.balance || '0'))) { ui.error = 'Solde invalide pour ' + b.name + '.'; return; }
    if (st === 2) { if (!(o.pay && E.toDay(o.pay) > T())) { ui.error = 'Indiquez la date de la prochaine paie.'; return; } if (!isFinite(parse(o.salary || '0'))) { ui.error = 'Salaire invalide.'; return; } }
    if (st === 3 && !(parse(o.dailyAmount || '0') >= 0)) { ui.error = 'Montant invalide.'; return; }
    if (st === OB_N) return netChoose() ? A.start() : undefined;
    o.step = st + 1; if (o.step === OB_N && !netAsk()) ui.netPick = netAll() ? 'cut' : 'use'; /* un choix déjà fait sur ce téléphone */ window.scrollTo(0, 0);
  },
  obBack: () => { ui.ob.step--; ui.error = ''; },
  obDay: v => { ui.ob.dailyAmount = v; },
  obAddBank: () => { ui.ob.banks.push({ name: 'Banque ' + (ui.ob.banks.length + 1), balance: '' }); },
  start: () => {
    const o = ui.ob, st = E.blank(T());
    for (const [k, b] of o.banks.entries()) { const m = parse(b.balance || '0'); if (!isFinite(m)) { ui.error = 'Solde invalide pour ' + b.name + '.'; return; } if (b.name.trim()) st.banks.push({ id: 'b' + k, name: b.name.trim(), balance: m }); }
    if (!st.banks.length) { ui.error = 'Ajoutez au moins une banque.'; return; }
    const pay = o.pay ? E.toDay(o.pay) : NaN; if (!(pay > T())) { ui.error = 'Indiquez la date de la prochaine paie.'; return; }
    const sal = parse(o.salary || '0'), d = parse(o.dailyAmount || '0'); if (!isFinite(sal) || !(d >= 0)) { ui.error = 'Montant invalide.'; return; }
    st.pay = { day: E.parts(pay).d, salary: sal, list: [{ i: pay, amount: sal }] }; st.daily = { on: d > 0, amount: d || 1300 };
    st.history = [{ i: T(), v: E.total(st) }];
    st.notif.on = !!(o.notif && BR); if (st.notif.on && !BR.notifAllowed()) BR.askNotif();
    S = st; save(); ui.error = ''; ui.tab = 'home'; ui.sub = ''; ui.view = null; A.guideStart('echeance');
  }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  obNotif: (el, k) => { ui.ob.notif = el.checked; return; }
});
