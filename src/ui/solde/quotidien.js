/* Solde · dépense du quotidien estimée d'après les mises à jour de soldes (calcul simple, sans IA).
   Dépend de : dailyEstimate (calc/history.js). */
/* le montant par jour suit l'estimation simple (dailyEstimate, calc/history.js) si l'ajustement automatique est actif et l'écart dépasse 50 c */
function autoDaily() {
  if (!S || !S.daily.on || S.daily.auto === false) return null; const e = dailyEstimate(); if (!e || Math.abs(e.v - S.daily.amount) < 50) return null;
  const old = S.daily.amount; S.daily.amount = e.v; save(); return { old, v: e.v, days: e.days };
}
/* sous-page Réglages › Dépenses du quotidien */
/* Le budget du cycle (Réglages › Montant par jour) : les semaines du cycle de paie en colonnes, puis la première du cycle suivant
   (pkCycle, calc/history.js). Boîte = budget de la semaine, bleu = dépensé dans le budget, rouge = au-delà ; trait = crédité à ce jour.
   Dessous : dépensé, dépassé, semaines tenues, effet sur le reste à vivre (cycle en cours seulement). Une colonne ouvre sa semaine. */
function pkCycleHTML() {
  if (!S.daily.on || !(S.log || []).length) return '';
  const M = pkCycle(), all = M.weeks.concat(M.nx ? [M.nx] : []); if (!all.some(w => w.all > 0)) return '';
  const hid = S.settings.hidden, H = v => hid ? '••' : money(v), e0 = c => hid ? '••' : (c < 0 ? '−' : '') + String(Math.round(Math.abs(c) / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' €';
  const mx = Math.max(1, ...all.map(w => Math.max(w.all, w.sp))), px = v => (v / mx * 92).toFixed(1) + 'px', dd = i => E.parts(i).d;
  const col = (w, nx) => {
    const fut = w.st === 'next', d = w.cr - w.sp, blue = Math.min(w.sp, w.cr), red = Math.max(0, w.sp - w.cr), rg = dd(w.from) + (w.to > w.from ? '–' + dd(w.to) : '');
    const val = !w.all ? '—' : fut ? e0(w.all) : (d < 0 ? '−' : '+') + e0(Math.abs(d)), cls = !w.all || fut ? 'mut' : d < -1000 ? 'down' : d > 1000 ? 'up' : '';
    return `<button class="bm-c${w.st === 'now' ? ' now' : ''}${nx ? ' nx' : ''}" data-a="weekOpen" data-v="${w.a}" aria-label="Du ${dm(w.from)} au ${dm(w.to)}${nx ? ', cycle suivant' : ''} : ${fut ? 'budget ' + H(w.all) : H(w.sp) + ' dépensés sur ' + H(w.cr)}"><span class="bm-bar"><i class="bm-b${fut ? ' fut' : ''}" style="height:${px(w.all)}"></i>${blue > 0 ? `<i class="bm-s" style="height:${px(blue)}"></i>` : ''}${red > 0 ? `<i class="bm-o" style="bottom:${px(blue)};height:${px(red)}"></i>` : ''}${w.st === 'now' && w.cr < w.all ? `<i class="bm-m" style="bottom:${px(w.cr)}"></i>` : ''}</span><span class="bm-v ${cls}">${val}</span><span class="bm-l">${rg}</span></button>`;
  };
  const k = (l, v, sub, cl) => `<div><span class="bm-kl">${l}</span><b class="num${cl ? ' ' + cl : ''}">${v}</b><span class="bm-ks">${sub}</span></div>`;
  return `<section class="bm"><div class="pr-h">Cycle du ${dm(M.m0)} au ${dm(M.m1)}</div>
<div class="bm-cols">${M.weeks.map(w => col(w)).join('')}${M.nx ? `<span class="bm-pay" aria-hidden="true"><b>paie</b></span>${col(M.nx, true)}` : ''}</div>
<div class="pr-leg"><span><i class="bm-lb"></i>budget</span><span><i class="bu"></i>dépensé</span><span><i class="mi"></i>dépassé</span><span><i class="bm-lm"></i>à ce jour</span></div>
<div class="bm-k">${k('Dépensé', H(M.sp), 'sur ' + H(M.cr))}${k('Dépassé', H(M.over), M.nOver ? M.nOver + ' semaine' + (M.nOver > 1 ? 's' : '') : 'aucune semaine', M.over ? 'down' : '')}${k('Tenues', M.done ? M.ok + '/' + M.done : '—', M.done ? 'semaines finies' : 'aucune finie')}</div>
<div class="bm-r"><span>Effet sur le reste à vivre</span><b class="num ${tone(M.net)}">${hid ? '••' : signed(M.net)}</b></div></section>`;
}
function pageDaily() {
  const sw = setSw;
  return `${sw('Les estimer chaque jour', 'dailyOn', S.daily.on, 'Courses, repas, sorties, sans les saisir une à une.')}${S.daily.on ? `<div><div class="mut">Par jour</div>${amountBox('dailyAmt', plain(S.daily.amount), 'data-ch="dailyAmt" aria-label="Montant par jour"', 'slim')}</div>` : ''}<div class="mut">${S.daily.on ? 'Le solde estimé baisse de ce montant chaque jour entre deux mises à jour.' : 'Le solde estimé ne bouge qu\'avec les opérations prévues : mettez vos soldes à jour souvent.'}</div>${pkCycleHTML()}${S.daily.on ? (() => { const e = dailyEstimate(); return `${sw('Ajuster automatiquement', 'dailyAuto', S.daily.auto !== false, aiF('daily') ? AI_NAME + ' analyse vos mises à jour de soldes des dernières semaines et écarte les dépenses exceptionnelles.' : 'D\'après vos mises à jour de soldes des 3 dernières semaines : l\'écart entre le solde estimé et le solde réel révèle votre vrai train de vie.')}${dailyAiCard(e)}${aiF('daily') ? '' : `<div style="border:1.5px solid #E3E4E8;border-radius:14px;padding:10px 12px">${e ? `<div class="mut" style="font-size:12px">Estimé sur ${e.days} jours, ${e.n} mises à jour</div><div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap"><span class="num" style="font-size:30px">${fmt(e.v)}</span><span class="mut">par jour</span>${e.v !== S.daily.amount ? `<button class="btn" data-a="useDailyEst" data-v="${e.v}" style="margin-left:auto">Utiliser</button>` : '<span class="up" style="margin-left:auto">✓ appliqué</span>'}</div>` : `<div class="mut">Mettez vos soldes à jour 2 ou 3 fois par semaine pendant une à deux semaines : l'app calculera votre dépense quotidienne réelle.</div><div style="height:6px;border-radius:3px;background:#E3E4E8;margin-top:8px;overflow:hidden"><span style="display:block;height:6px;width:${Math.min(100, Math.round(((S.log || []).filter(x => x.i >= T() - 21).length / 3) * 100))}%;background:#2236D9"></span></div>`}</div>`}`; })() : ''}`;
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
