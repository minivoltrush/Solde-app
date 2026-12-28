/* Réglages · premier lancement : accès à Internet (netChoice, acces-internet.js), soldes, paie, quotidien, notifications, ou import d'un fichier.
   Dépend de : ui.ob, actions obNext/obBack/start (socle/actions.js). */
function onboarding() {
  const o = ui.ob, st = o.step || 0;
  const dots = `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:5px">${[1, 2, 3, 4].map(n => `<div style="height:4px;border-radius:2px;background:${n <= st ? '#2236D9' : '#D9DBE1'}"></div>`).join('')}</div>`;
  const nav = label => `${ui.error ? `<div class="warn">${esc(ui.error)}</div>` : ''}<div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px">${st ? '<button class="link" data-a="obBack">Retour</button>' : '<span></span>'}<button class="btn pri big" data-a="obNext">${label}</button></div>`;
  let body;
  if (st === 0) body = `<h1 style="font-size:64px">Solde</h1><div style="font-size:19px;line-height:1.35;font-weight:650">Ce que vous pouvez dépenser par jour, jusqu'à la paie.</div>
<div>${['Vous donnez vos soldes et ce qui revient chaque mois.', 'L\'app calcule votre reste à vivre, jour après jour.', 'Une notification vous prévient le soir de ce qui arrive.'].map((t, n) => `<div class="row" style="border:0;align-items:flex-start"><span class="num pos" style="font-size:26px;width:24px">${n + 1}</span><span class="grow" style="font-size:15px;line-height:1.4">${t}</span></div>`).join('')}</div>
<div class="mut">Deux minutes suffisent. Tout reste sur ce téléphone.</div>` + nav('Commencer') + `<label class="link" style="display:inline-flex;align-items:center;align-self:flex-start">J'ai déjà une sauvegarde<input class="vh" type="file" accept=".json,.solde,application/json" data-ch="file"></label><button class="link" data-a="demoStart" style="align-self:flex-start">Tester d'abord, avec des données fictives</button>`;
  else if (st === 1) body = netChoice() + nav('Continuer');
  else if (st === 2) body = `<h1>Vos comptes</h1><div class="mut">Le solde affiché par chaque banque, maintenant.</div>${o.banks.map((b, k) => `<div><input id="obn${k}" class="in" style="border:0;font-size:14px;height:30px;color:#575A63" value="${esc(b.name)}" aria-label="Nom de la banque" data-in="obBank" data-k="${k}" data-v="name">${amountBox('obb' + k, b.balance, `data-in="obBank" data-k="${k}" data-v="balance" aria-label="Solde"`)}</div>`).join('')}<button class="link" data-a="obAddBank" style="align-self:flex-start">Ajouter une banque</button>` + nav('Continuer');
  else if (st === 3) body = `<h1>Votre paie</h1><div class="mut">Le calcul s'arrête la veille de la prochaine paie.</div><label class="lab" for="ob-pay">Prochaine paie<input id="ob-pay" class="in" type="date" min="${E.iso(T() + 1)}" value="${esc(o.pay)}" data-in="ob" data-v="pay"></label><div><div class="mut">Salaire net</div>${amountBox('ob-sal', o.salary, 'data-in="ob" data-v="salary" aria-label="Salaire net"')}</div>` + nav('Continuer');
  else body = `<h1>Au quotidien</h1><label class="row" style="border:0"><span class="grow">Estimer mes petites dépenses<span class="sub">Courses, repas, sorties : inutile de les saisir une à une.</span></span><input class="sw" type="checkbox" role="switch" data-ch="obDaily" ${o.daily ? 'checked' : ''}></label>${o.daily ? `<div><div class="mut">Par jour</div>${amountBox('ob-d', o.dailyAmount, 'data-in="ob" data-v="dailyAmount" aria-label="Montant par jour"')}</div>` : ''}${BR ? `<label class="row"><span class="grow">Notification chaque soir<span class="sub">À 20 h, modifiable dans Réglages.</span></span><input class="sw" type="checkbox" role="switch" data-ch="obNotif" ${o.notif ? 'checked' : ''}></label>` : ''}` + nav('Terminer');
  return `<main class="page" style="min-height:100dvh;justify-content:center;gap:18px">${st ? dots : ''}${body}</main>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  obNext: () => {
    const o = ui.ob; ui.error = '';
    if (o.step === 1 && !netChoose()) return;
    if (o.step === 2) for (const b of o.banks) if (!isFinite(parse(b.balance || '0'))) { ui.error = 'Solde invalide pour ' + b.name + '.'; return; }
    if (o.step === 3) { if (!(o.pay && E.toDay(o.pay) > T())) { ui.error = 'Indiquez la date de la prochaine paie.'; return; } if (!isFinite(parse(o.salary || '0'))) { ui.error = 'Salaire invalide.'; return; } }
    if (o.step === 4) return A.start();
    o.step = (o.step || 0) + 1; if (o.step === 1 && !netAsk()) ui.netPick = netAll() ? 'cut' : 'use'; /* un choix déjà fait sur ce téléphone */ window.scrollTo(0, 0);
  },
  obBack: () => { ui.ob.step--; ui.error = ''; },
  obAddBank: () => { ui.ob.banks.push({ name: 'Banque ' + (ui.ob.banks.length + 1), balance: '' }); },
  start: () => {
    const o = ui.ob, st = E.blank(T());
    for (const [k, b] of o.banks.entries()) { const m = parse(b.balance || '0'); if (!isFinite(m)) { ui.error = 'Solde invalide pour ' + b.name + '.'; return; } if (b.name.trim()) st.banks.push({ id: 'b' + k, name: b.name.trim(), balance: m }); }
    if (!st.banks.length) { ui.error = 'Ajoutez au moins une banque.'; return; }
    const pay = o.pay ? E.toDay(o.pay) : NaN; if (!(pay > T())) { ui.error = 'Indiquez la date de la prochaine paie.'; return; }
    const sal = parse(o.salary || '0'), d = parse(o.dailyAmount || '0'); if (!isFinite(sal) || !(d >= 0)) { ui.error = 'Montant invalide.'; return; }
    st.pay = { day: E.parts(pay).d, salary: sal, list: [{ i: pay, amount: sal }] }; st.daily = { on: o.daily, amount: d || 1300 };
    st.history = [{ i: T(), v: E.total(st) }];
    st.notif.on = !!(o.notif && BR); if (st.notif.on && !BR.notifAllowed()) BR.askNotif();
    S = st; save(); ui.error = ''; ui.coach = 0;
  }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  obDaily: (el, k) => { ui.ob.daily = el.checked; return render(); },
  obNotif: (el, k) => { ui.ob.notif = el.checked; return; }
});
