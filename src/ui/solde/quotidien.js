/* Solde · le quotidien : estimation d'après les mises à jour de soldes (calcul simple, sans IA), et la page Réglages › Montant par jour :
   le montant, le ruban du cycle, votre vrai quotidien, anticiper les semaines qui restent.
   Dépend de : dailyEstimate, dailyStats, pkCycle, pkUnk, ravWk, weekDays, pkCred (calc/history.js), E.dailyOf, E.summary, ravNow (solde/composer.js). */
/* le montant par jour suit l'estimation simple (dailyEstimate, calc/history.js) si l'ajustement automatique est actif et l'écart dépasse 50 c */
function autoDaily() {
  if (!S || !S.daily.on || S.daily.auto === false) return null; const e = dailyEstimate(); if (!e || Math.abs(e.v - S.daily.amount) < 50) return null;
  const old = S.daily.amount; S.daily.amount = e.v; save(); return { old, v: e.v, days: e.days };
}
/* sous-page Réglages › Montant par jour : le montant, le ruban du cycle, votre vrai quotidien, anticiper les semaines qui restent */
/* Le ruban du cycle : un jour par barre, de la paie à la veille de la suivante, puis la première semaine du cycle suivant (pkCycle).
   Comme les barres des jours de la semaine (pkDays) : la case = montant du jour, bleu = dépensé, rouge = au-delà, hachuré = à confirmer
   (dépense attendue depuis la dernière saisie, pkUnk), pointillés = à venir. Une barre ouvre sa semaine. Dessous : dépensé, dépassé,
   semaines tenues (pkWeeks), effet sur le reste à vivre. */
function dlRibbon() {
  if (!S.daily.on || !(S.log || []).length) return '';
  const M = pkCycle(), t = T(), end = M.nx ? M.nx.to : M.m1; if (![...M.weeks, M.nx].some(w => w && w.all > 0)) return '';
  const hid = S.settings.hidden, H = v => hid ? '••' : money(v), CH = hChain(), D = weekDays(M.m0, end - M.m0 + 1, CH), lastDay = (S.log || []).reduce((m, l) => l.err ? m : Math.max(m, l.i), -1);
  const U = {}; for (let a = weekMon(Math.max(M.m0, lastDay)); a <= weekMon(t); a += 7) Object.assign(U, pkUnk(a).by);
  const days = D.map(d => { const cr = pkCred(d.i), kn = d.cov > 0 && d.i <= lastDay, sp = kn ? Math.max(0, d.spent) : 0, un = Math.min(U[d.i] || 0, Math.max(0, cr - sp)); return { i: d.i, cr, sp, un, kn, fut: !kn && !un }; });
  const mx = Math.max(1, ...days.map(d => Math.max(d.cr, d.sp))), px = v => (v / mx * 44).toFixed(1) + 'px';
  const bar = d => { const blue = Math.min(d.sp, d.cr), red = Math.max(0, d.sp - d.cr);
    return `<button class="ru-d${d.i === t ? ' now' : ''}${d.i > M.m1 ? ' nx' : ''}${E.parts(d.i).wd === 0 && d.i > M.m0 ? ' mon' : ''}" data-a="weekOpen" data-v="${weekMon(d.i)}" aria-label="${dm(d.i)} : ${d.fut ? 'à venir, ' + H(d.cr) : H(d.sp) + ' dépensés sur ' + H(d.cr)}">${d.cr > 0 ? `<i class="ru-b${d.fut ? ' fut' : ''}" style="height:${px(d.cr)}"></i>` : ''}${blue > 0 ? `<i class="ru-s" style="height:${px(blue)}"></i>` : ''}${d.un > 50 ? `<i class="ru-u" style="bottom:${px(blue)};height:${px(d.un)}"></i>` : ''}${red > 50 ? `<i class="ru-o" style="bottom:${px(blue)};height:${px(red)}"></i>` : ''}</button>`; };
  const cur = days.filter(d => d.i <= M.m1), nx = days.filter(d => d.i > M.m1), k = (l, v, sub, cl) => `<div><span class="bm-kl">${l}</span><b class="num${cl ? ' ' + cl : ''}">${v}</b><span class="bm-ks">${sub}</span></div>`;
  const tIdx = cur.findIndex(d => d.i === t), pos = tIdx < 0 ? null : ((tIdx + .5) / (cur.length + (nx.length ? nx.length + 1.2 : 0)) * 100).toFixed(1);
  return `<section class="bm"><div class="pr-h">Cycle du ${dm(M.m0)} au ${dm(M.m1)}</div>
<div class="ru" role="group" aria-label="Le quotidien, jour par jour">${cur.map(bar).join('')}${nx.length ? `<span class="ru-pay" aria-hidden="true"></span>${nx.map(bar).join('')}` : ''}</div>
<div class="ru-x"><span>${pos != null && pos < 12 ? '' : dm(M.m0)}</span>${pos != null ? `<span class="ru-t" style="left:${pos}%">auj.</span>` : ''}<span>${pos != null && pos > 70 ? '' : nx.length ? 'paie ' + dm(M.m1 + 1) + ' ›' : dm(M.m1)}</span></div>
<div class="pr-leg"><span><i class="bm-lb"></i>montant du jour</span><span><i class="bu"></i>dépensé</span><span><i class="mi"></i>au-delà</span><span><i class="wb-k"></i>à confirmer</span></div>
<div class="bm-k">${k('Dépensé', H(M.sp), 'sur ' + H(M.cr))}${k('Dépassé', H(M.over), M.nOver ? M.nOver + ' semaine' + (M.nOver > 1 ? 's' : '') : 'aucune semaine', M.over ? 'down' : '')}${k('Tenues', M.done ? M.ok + '/' + M.done : '—', M.done ? 'semaines finies' : 'aucune finie')}</div>
<div class="bm-r"><span>Effet sur le reste à vivre</span><b class="num ${tone(M.net)}">${hid ? '••' : signed(M.net)}</b></div></section>`;
}
/* Votre vrai quotidien : la dépense de chaque jour complet des 28 derniers jours (dailyStats : jours de rentrée probable écartés), en
   points ; le trait plein, votre montant par jour ; le pointillé, l'estimation (dailyEstimate, celle de l'ajustement automatique), à
   utiliser d'un toucher. Rien sans 5 jours complets. */
function dlTrue() {
  const st = dailyStats(), e = dailyEstimate(), hid = S.settings.hidden, H = v => hid ? '••' : money(v), amt = S.daily.amount;
  if (!st) return `<section class="vq-v"><div class="pr-h">Votre vrai quotidien</div><div class="mut" style="font-size:13.5px">Mettez vos soldes à jour 2 ou 3 fois par semaine : après 5 jours complets, l'app montre ce que vous dépensez vraiment.</div><div class="vq-p"><span style="width:${Math.min(100, Math.round(((S.log || []).filter(x => x.i >= T() - 21).length / 3) * 100))}%"></span></div></section>`;
  const W = 320, Hh = 96, t = T(), x0 = t - 28, vs = st.ok.map(d => d.v), top = Math.max(amt, e ? e.v : 0, ...vs) * 1.1 || 1, X = i => ((i - x0 + .5) / 28 * W).toFixed(1), Y = v => (Hh - 4 - v / top * (Hh - 10)).toFixed(1);
  const pts = st.ok.map(d => `<circle cx="${X(d.i)}" cy="${Y(d.v)}" r="3.4" class="${d.v > amt + 500 ? 'hi' : ''}"/>`).join('');
  const est = e ? `<line x1="0" x2="${W}" y1="${Y(e.v)}" y2="${Y(e.v)}" class="est"/>` : '';
  const med = st.med, r7 = st.rec, row = (l, v, cl) => `<div><span class="bm-kl">${l}</span><b class="num${cl ? ' ' + cl : ''}">${v}</b></div>`;
  return `<section class="vq-v"><div class="pr-h">Votre vrai quotidien · 28 jours</div>
<svg class="vq-svg" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Dépense de chaque jour complet, face à votre montant"><line x1="0" x2="${W}" y1="${Y(amt)}" y2="${Y(amt)}" class="amt"/>${est}<g class="pts">${pts}</g></svg>
<div class="vq-leg"><span><i class="amt"></i>votre montant, ${H(amt)}</span>${e ? `<span><i class="est"></i>estimé, ${H(e.v)}</span>` : ''}<span><i class="pt"></i>un jour complet</span></div>
<div class="bm-k">${row('Médiane', H(Math.round(med)))}${row('7 derniers', H(Math.round(r7)), r7 > amt + 100 ? 'down' : r7 < amt - 100 ? 'up' : '')}${row('Au-dessus', st.ok.filter(d => d.v > amt + 500).length + '/' + st.n)}</div>
${e ? `<div class="vq-use"><span class="mut">Estimé sur ${e.days} jours, ${e.n} mises à jour</span>${e.v !== amt ? `<button class="btn pri" data-a="useDailyEst" data-v="${e.v}">Utiliser ${H(e.v)}</button>` : '<span class="up">✓ appliqué</span>'}</div>` : ''}</section>`;
}
/* Anticiper : les semaines qui restent jusqu'à la paie, chacune son enveloppe (montant par jour × ses jours dans le cycle). On en grossit
   une (Noël, vacances), au brouillon (ui.env = { lundi : montant par jour }) : l'effet sur ce qui reste libre en plus du quotidien se
   lit aussitôt (Δ du quotidien d'ici la paie, E.dailyOf sur une copie ; la semaine en cours entière, comme son budget, ravWk). « Appliquer » fixe ces semaines (weekDly perso, comme la feuille
   de la semaine) ; rien n'est enregistré avant. */
function dlEnv() {
  if (!S.daily.on) return '';
  const t = T(), s = E.summary(S, t), first = s.today === S.anchor ? s.today + 1 : s.today, pay = s.pay.i, hid = S.settings.hidden, H = v => hid ? '••' : money(v), Dr = ui.env || {};
  const n = E.copy(S), W = n.weekDly || (n.weekDly = {}); Object.keys(Dr).forEach(a => { W[a] = { m: 'perso', a: Dr[a], at: t }; });
  const lk = !!ravWk(), wk = []; for (let a = weekMon(first); a < pay; a += 7) { const from = lk && a <= t ? a : Math.max(a, first), to = Math.min(a + 6, pay - 1); if (to < from) continue; let v0 = 0, v1 = 0, nd = 0; for (let i = from; i <= to; i++) { v0 += E.dailyOf(S, i); v1 += E.dailyOf(n, i); if (!E.tripAt(S, i)) nd++; } wk.push({ a, from, to, v0, v1, nd, per: E.dailyOf(n, Math.max(a, from)), ch: Dr[a] != null, trip: nd < to - from + 1 }); }
  if (!wk.length) return '';
  const X = ravNow(s), libre = X.v - (X.parts.q.on ? 0 : X.parts.q.a), d = wk.reduce((x, w) => x + w.v1 - w.v0, 0), mxv = Math.max(1, ...wk.map(w => Math.max(w.v0, w.v1)));
  const env = w => `<div class="ev${w.ch ? ' ch' : ''}"><div class="ev-l"><span>${w.from === w.to ? dm(w.from) : dm(w.from) + ' – ' + dm(w.to)}${w.trip ? ' · ✈️' : ''}</span><span class="sub">${H(w.per)} par jour${w.nd > 1 ? ', ' + days(w.nd) : ''}</span><span class="ev-bar"><i style="width:${(w.v1 / mxv * 100).toFixed(1)}%"></i>${w.ch ? `<b style="left:${(w.v0 / mxv * 100).toFixed(1)}%"></b>` : ''}</span></div>
<b class="num ev-v">${H(w.v1)}</b><span class="ev-pm"><button class="wk-pm" data-a="envStep" data-v="${w.a}:-100" aria-label="Moins 1 € par jour" ${w.per <= 0 ? 'disabled' : ''}>−</button><button class="wk-pm" data-a="envStep" data-v="${w.a}:100" aria-label="Plus 1 € par jour">+</button></span></div>`;
  return `<section class="ev-s"><div class="pr-h">Anticiper · jusqu'à la paie du ${dm(pay)}</div><div class="mut" style="font-size:13px">Grossissez une semaine (fêtes, vacances) : l'effet se lit avant d'appliquer.</div>
<div class="ev-list">${wk.map(env).join('')}</div>
<div class="ev-r"><span>Libre en plus du quotidien</span><b class="num${libre - d < 0 ? ' down' : ''}">${d ? `<s>${H(libre)}</s> ` : ''}${H(libre - d)}</b></div>
${d || Object.keys(Dr).length ? `<div class="ev-act"><button class="link" data-a="envReset">Annuler</button><button class="btn pri" data-a="envApply">Appliquer${d ? ' (' + (d > 0 ? '−' : '+') + H(Math.abs(d)) + ')' : ''}</button></div>` : ''}</section>`;
}
function pageDaily() {
  const sw = setSw;
  return `${sw('Les estimer chaque jour', 'dailyOn', S.daily.on, 'Courses, repas, sorties, sans les saisir une à une.')}${S.daily.on ? `<div><div class="mut">Par jour</div>${amountBox('dailyAmt', plain(S.daily.amount), 'data-ch="dailyAmt" aria-label="Montant par jour"', 'slim')}</div>` : ''}<div class="mut">${S.daily.on ? 'Le solde estimé baisse de ce montant chaque jour entre deux mises à jour.' : 'Le solde estimé ne bouge qu\'avec les opérations prévues : mettez vos soldes à jour souvent.'}</div>${dlRibbon()}${S.daily.on ? `${dlTrue()}${dlEnv()}${sw('Ajuster automatiquement', 'dailyAuto', S.daily.auto !== false, aiF('daily') ? AI_NAME + ' analyse vos mises à jour de soldes des dernières semaines et écarte les dépenses exceptionnelles.' : 'Le montant suit l\'estimation de vos 3 dernières semaines.')}${dailyAiCard(dailyEstimate())}` : ''}`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  useDailyEst: v => { const n = E.copy(S); n.daily.amount = Number(v); commit(n, fmt(Number(v)) + ' par jour'); },
  /* Anticiper : ±1 € par jour sur une semaine, au brouillon */
  envStep: v => { const [a, d] = v.split(':').map(Number), D = ui.env || (ui.env = {}), cur = D[a] != null ? D[a] : E.dailyOf(S, Math.max(a, T())), x = Math.max(0, cur + d); if (x === E.dailyOf(S, Math.max(a, T()))) delete D[a]; else D[a] = x; },
  envReset: () => { ui.env = null; },
  envApply: () => { const D = ui.env || {}, n = E.copy(S), W = n.weekDly || (n.weekDly = {}), k = Object.keys(D); if (!k.length) return; k.forEach(a => { W[a] = { m: 'perso', a: D[a], at: T() }; }); ui.env = null; commit(n, k.length > 1 ? k.length + ' semaines fixées' : 'Semaine fixée'); }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  dailyAuto: (el, k) => { S.daily.auto = el.checked; if (el.checked) autoDaily(); save(); return render(); },
  dailyOn: (el, k) => { const n = E.copy(S); n.daily.on = el.checked; return commit(n, el.checked ? 'Dépenses du quotidien estimées' : 'Dépenses du quotidien ignorées'); },
  dailyAmt: (el, k) => { const n = E.copy(S); const m = parse(el.value); if (m >= 0) { n.daily.amount = m; return commit(n, plain(m) + ' € par jour'); } return false; /* valeur refusée : on redessine seulement */ }
});
