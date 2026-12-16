/* Solde · dépense du quotidien estimée d'après les mises à jour de soldes (calcul simple, sans IA).
   Dépend de : dailyEstimate (calc/history.js). */
/* le montant par jour suit l'estimation simple (dailyEstimate, calc/history.js) si l'ajustement automatique est actif et l'écart dépasse 50 c */
function autoDaily() {
  if (!S || !S.daily.on || S.daily.auto === false) return null; const e = dailyEstimate(); if (!e || Math.abs(e.v - S.daily.amount) < 50) return null;
  const old = S.daily.amount; S.daily.amount = e.v; save(); return { old, v: e.v, days: e.days };
}
/* sous-page Réglages › Dépenses du quotidien */
function pageDaily() {
  const sw = setSw;
  return `${sw('Les estimer chaque jour', 'dailyOn', S.daily.on, 'Courses, repas, sorties, sans les saisir une à une.')}${S.daily.on ? (() => { const e = dailyEstimate(); return `${sw('Ajuster automatiquement', 'dailyAuto', S.daily.auto !== false, aiF('daily') ? AI_NAME + ' analyse vos mises à jour de soldes des dernières semaines et écarte les dépenses exceptionnelles.' : 'D\'après vos mises à jour de soldes des 3 dernières semaines : l\'écart entre le solde estimé et le solde réel révèle votre vrai train de vie.')}${dailyAiCard(e)}${aiF('daily') ? '' : `<div style="border:1.5px solid #E3E4E8;border-radius:14px;padding:10px 12px">${e ? `<div class="mut" style="font-size:12px">Estimé sur ${e.days} jours, ${e.n} mises à jour</div><div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap"><span class="num" style="font-size:30px">${fmt(e.v)}</span><span class="mut">par jour</span>${e.v !== S.daily.amount ? `<button class="btn" data-a="useDailyEst" data-v="${e.v}" style="margin-left:auto">Utiliser</button>` : '<span class="up" style="margin-left:auto">✓ appliqué</span>'}</div>` : `<div class="mut">Mettez vos soldes à jour 2 ou 3 fois par semaine pendant une à deux semaines : l'app calculera votre dépense quotidienne réelle.</div><div style="height:6px;border-radius:3px;background:#E3E4E8;margin-top:8px;overflow:hidden"><span style="display:block;height:6px;width:${Math.min(100, Math.round(((S.log || []).filter(x => x.i >= T() - 21).length / 3) * 100))}%;background:#2236D9"></span></div>`}</div>`}`; })() : ''}${S.daily.on ? `<div><div class="mut">Par jour</div>${amountBox('dailyAmt', plain(S.daily.amount), 'data-ch="dailyAmt" aria-label="Montant par jour"', 'slim')}</div>` : ''}<div class="mut">${S.daily.on ? 'Le solde estimé baisse de ce montant chaque jour entre deux mises à jour.' : 'Le solde estimé ne bouge qu\'avec les opérations prévues : mettez vos soldes à jour souvent.'}</div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  useDailyEst: v => { const n = E.copy(S); n.daily.amount = Number(v); commit(n, fmt(Number(v)) + ' par jour'); }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  dailyAuto: (el, k) => { S.daily.auto = el.checked; if (el.checked) autoDaily(); save(); return render(); },
  dailyOn: (el, k) => { const n = E.copy(S); n.daily.on = el.checked; return commit(n, el.checked ? 'Dépenses du quotidien estimées' : 'Dépenses du quotidien ignorées'); },
  dailyAmt: (el, k) => { const n = E.copy(S); const m = parse(el.value); if (m >= 0) { n.daily.amount = m; return commit(n, plain(m) + ' € par jour'); } return false; /* valeur refusée : on redessine seulement */ }
});
