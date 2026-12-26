/* Solde · la semaine : ligne de l'accueil, budget de la semaine (poche) et sa courbe, notification, fiche de la semaine (Par défaut / Fixé / Maximum).
   Dépend de : weekStat, pocket, weekBudget, pkStreak (calc/history.js), E.summary.
   Règle : le budget est crédité chaque matin au début des heures actives, pris sur la réserve du reste à vivre (pkRav) : il n'est pas créé,
   il en est une part ; lecture seule, il ne change pas le reste à vivre. */
/* mode « calculé par l'app » : ce qu'on peut se permettre par jour jusqu'à la paie, figé au début de la semaine (au premier passage) */
function weekAutoFreeze() {
  if (!S || !S.daily || !S.daily.on) return; const mon = E.weekMon(T()), W = S.weekDly || (S.weekDly = {}), w = W[mon];
  if ((w && w.m === 'auto' && w.a == null) || (!w && S.daily.autoWeek)) { const mx = E.weekMax(S, T(), mon); if (mx != null) W[mon] = { m: 'auto', a: Math.max(0, mx), at: T() }; }
}
function weekLine() {
  if (!S.daily || !S.daily.on || !hasLog()) return ''; const t = T(), mon = E.weekMon(t), CH = hChain(), w = weekStat(mon, CH), ws = weekSet(mon); if (!w.n && !ws && S.settings.wkLine === 'ecart') return ''; const pk = pocket(mon, CH);
  const hid = S.settings.hidden, word = ecartWord(w.ord), cls = word === 'dans le prévu' ? '' : tone(w.ord), tr = E.tripAt(S, t), tag = tr ? ' · ' + tripIco(tr) + ' ' + esc(tr.name) + ' jour ' + (t - tr.start + 1) + '/' + (tr.end - tr.start + 1) : ws ? ' · ' + (hid ? '••' : money(ws.a)) + '/jour' + (ws.m === 'auto' ? ' (maximum)' : '') : '';
  const H = v => hid ? '••' : money(v), bud = weekBudget(mon), left = bud - w.spent;
  if (S.settings.wkLine === 'ecart') return `<button class="wk-line" data-a="weekOpen" data-v="${mon}" aria-label="Cette semaine${tag} : ${w.n ? word : 'pas encore de saisie'}. Ouvrir la semaine"><span>Cette semaine${tag} · <strong class="${cls}">${w.n ? word + (word === 'dans le prévu' ? '' : ' ' + H(Math.abs(w.ord))) : 'pas encore de saisie'}</strong></span><span class="mut">${H(w.spent)} dépensés, ${H(w.prev)} prévus à ce jour${left > 0 ? ' · reste ' + H(left) + ' sur la semaine' : ''}</span></button>` + etAsk();
  return wkBlock(mon, CH, pk, tr) + etAsk();
}
/* Le bloc de la semaine, à l'accueil : « À dépenser cette semaine », le chiffre, une barre de sept jours, ce qui arrive demain.
   À dépenser = budget disponible (pocket), d'après les saisies seules ; la dépense attendue depuis la dernière saisie (pkUnk) est montrée « à confirmer », jamais retirée (4.3.3) ; plafonné à ce
   que le reste à vivre laisse sans entamer les jours suivants (pkRav, budget relié) ; jamais sous 0. Barre : un jour par case, comme les
   barres des jours de la feuille (pkDays) : la case = montant du jour, bleu = dépensé, bleu clair = dépenses étalées, déjà payées, hachuré = à confirmer, vide = encore là, rouge =
   au-delà du montant du jour, pointillés = à venir. */
/* à dépenser maintenant, la semaine en cours : budget disponible d'après les saisies (le « à confirmer » reste à part), plafonné par le reste à vivre (budget relié) */
function wkAvail(mon, CH, pk) {
  const U = pkUnk(mon), R = pkRav(CH), link = !R.stale && !R.trip, av = pk.now, lim = Math.min(av, pk.free), cap = link ? R.rav - R.F : Infinity, real = Math.max(0, Math.min(lim, cap));
  return { U, av, real, tight: lim > 0 && real < lim };
}
/* carte à débit différé : les achats du quotidien prévus d'ici dimanche, déjà gardés sur ce qui est à dépenser (pocket : pl, free) ; dépenses étalées
   (pocket : sh) : la part des jours qui viennent, déjà payée */
const wkSpread = (pk, H) => { const a = pk.days.reduce((x, d) => x + d.sh, 0); return a >= 50 ? ` · <span style="white-space:nowrap"><i class="wb-co" aria-hidden="true"></i>${H(a)} étalés, déjà payés</span>` : ''; };
function wkPlan(pk, H) { if (!cdOn()) return wkSpread(pk, H); const L = pk.days.filter(d => d.pl > 0), a = L.reduce((x, d) => x + d.pl, 0); return a ? ` · <span style="white-space:nowrap"><i class="wb-k" aria-hidden="true"></i>${H(a)} prévus ${L.length > 1 ? 'd\'ici dimanche' : L[0].i === T() + 1 ? 'demain' : WDL[E.parts(L[0].i).wd]}</span>` : ''; }
/* selon le jour : le plus gros jour encore à venir cette semaine, s'il dépasse nettement la moyenne (« 46 € gardés pour samedi ») */
function wkKept(pk, H) { if (!wdOn()) return ''; const d = pk.days.filter(x => !x.open && !E.tripAt(S, x.i)).sort((a, b) => b.cr - a.cr)[0]; return d && d.cr >= 1.3 * E.dailyAvg(S, d.i) ? `, ${H(d.cr).replace(/,00(\s?€)$/, '$1')} gardés pour ${WDL[E.parts(d.i).wd]}` : ''; }
function wkBlock(mon, CH, pk, tr) {
  const t = T(), hid = S.settings.hidden, H = v => hid ? '••' : money(v), { U, av, real, tight } = wkAvail(mon, CH, pk);
  const sp = pk.days.reduce((x, d) => x + Math.max(0, d.sp - (d.open ? d.sh : 0)), 0), bud = pk.days.reduce((x, d) => x + d.cr, 0) + Math.max(0, pk.carry), L = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
  const cells = pk.days.map((d, k) => { const u = (U.by[d.i] || 0) + (d.pl || 0) - (d.open ? 0 : d.sh), used = Math.max(0, d.sp) + u + (d.open ? 0 : d.sh), full = Math.max(d.cr, used) || 1, pc = v => (v / full * 100).toFixed(1) + '%', fut = !d.open && used <= (d.pl || 0);
    const dk = Math.min(Math.max(0, d.sp - (d.open ? d.sh : 0)), d.cr), co = Math.min(d.sh, Math.max(0, d.cr - dk)), hz = Math.min(u, Math.max(0, d.cr - dk - co)), bl = Math.max(0, d.cr - used), ov = Math.max(0, used - d.cr);
    return `<span class="wb-d${fut ? ' fut' : ''}${d.i === t ? ' now' : ''}"><span class="wb-c">${fut && !d.pl ? '' : `${dk > 0 ? `<i class="sp" style="width:${pc(dk)}"></i>` : ''}${co > 0 ? `<i class="co" style="width:${pc(co)}"></i>` : ''}${hz > 0 ? `<i class="un" style="width:${pc(hz)}"></i>` : ''}${bl > 0 ? `<i class="av" style="width:${pc(bl)}"></i>` : ''}${ov > 50 ? `<i class="ov" style="width:${pc(ov)}"></i>` : ''}`}</span><span class="wb-l">${L[k]}</span></span>`; }).join('');
  const nx = pk.next ? `<span class="wb-nx"><b>+${H(pk.next.cr)}</b> ${pk.next.i === t ? 'à ' + hActW()[0] + ' h' : 'demain'}</span>` : '';
  const head = av < 0 ? 'Budget de la semaine dépassé' : 'À dépenser cette semaine', val = av < 0 ? H(-av) : H(real), bad = av < 0 || (tight && real === 0);
  const tv = weekParts(mon).reduce((x, p) => x + (p.trip ? p.a * p.n : 0), 0), sub = tight ? `<span class="down">Reste à vivre trop juste${real > 0 ? ' pour plus' : ''}</span> · budget ${H(av)}` : `${H(sp)} dépensés sur ${H(bud)}${tv && tv < bud ? `, dont ${tripIcos(mon, mon + 6)} ${H(tv)}` : ''}${U.u >= 50 ? ` · <i class="wb-k" aria-hidden="true"></i>${H(U.u)} à confirmer${cdOn() ? '' : wkSpread(pk, H)}` : wkPlan(pk, H) || wkKept(pk, H)}`;
  const tag = tr ? ' · ' + tripIco(tr) + ' ' + esc(tr.name) : '';
  return `<button class="wb" data-a="weekOpen" data-v="${mon}" aria-label="${head}${tag} : ${val}. Ouvrir la semaine"><span class="wb-t"><span>${head}${tag}</span>${nx}</span><span class="wb-v num${bad ? ' down' : ''}">${val}</span><span class="wb-bar" aria-hidden="true">${cells}</span><span class="wb-s">${sub}</span></button>`;
}
/* courbe en marches : le crédit du matin monte d'un coup, la dépense redescend sur la journée ; pointillés = sans autre dépense.
   Les jours sont nommés sous les barres des jours (pkDays), alignées sur ses sept colonnes. */
function pkChart(P) {
  const W = 320, H = 80, B = 74, t = T(), [h0, h1] = hActW(), hr = new Date(), fr = Math.max(0, Math.min(1, (hr.getHours() + hr.getMinutes() / 60 - h0) / (h1 - h0))), X = k => k / 7 * W;
  const sol = [[0, P.carry]], dot = []; let cur = P.carry, nowPt = null;
  P.days.forEach((d, k) => {
    if (d.i < t) { sol.push([X(k), d.top], [X(k + 1), d.lv]); cur = d.lv; }
    else if (d.i === t && d.open) { sol.push([X(k), d.top], [X(k + fr), P.now]); nowPt = [X(k + fr), P.now]; dot.push([X(k + fr), P.now], [X(k + 1), P.now]); cur = P.now; }
    else { if (!dot.length) dot.push([X(k), cur]); dot.push([X(k), cur + d.cr - d.sh], [X(k + 1), cur + d.cr - (d.pl || 0)]); cur += d.cr - (d.pl || 0); if (d.i === t) nowPt = [X(k), P.now]; }
  });
  const vs = sol.concat(dot).map(p => p[1]).concat(0), mn = Math.min(...vs), mx = Math.max(...vs, 1), Y = v => 6 + (mx - v) / (mx - mn) * (B - 10), path = pts => pts.map((p, k) => (k ? 'L' : 'M') + p[0].toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('');
  const area = sol.length > 1 ? `<path d="${path(sol)}L${sol[sol.length - 1][0].toFixed(1)} ${Y(0).toFixed(1)}L0 ${Y(0).toFixed(1)}Z" fill="rgba(34,54,217,.08)"/>` : '';
  const L = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
  let run = P.now; const lvl = P.days.map(d => d.i < t || (d.i === t && d.open) ? (d.i === t ? P.now : d.lv) : (run += d.cr - (d.pl || 0)));
  const JL = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'], hid = S.settings.hidden, M = v => hid ? '••' : fmt(Math.round(v));
  const tip = (p, k) => { const d = P.days[k], fut = !(d.i < t || (d.i === t && d.open)), net = d.cr - d.sp, hd = `<span style="opacity:.75">${d.i === t ? 'Aujourd\'hui' : JL[k] + ' ' + dm(d.i)}</span><br>`, sg = v => (v < 0 ? '−' : '+') + M(Math.abs(v));
    if (!d.cr && !d.sp) return hd + 'Avant votre première saisie';
    if (fut) return hd + `<strong>${M(d.cr)} ajoutés le matin</strong><br>${d.pl ? `<strong>${M(d.pl)} ${d.sh ? 'étalés, déjà payés' : 'prévus'}</strong><br>` : ''}<span style="opacity:.75">pris sur le reste à vivre</span><br><span style="opacity:.75">jusqu'à ${M(lvl[k])} le soir sans autre dépense</span>`;
    return hd + `<strong style="color:${net < -100 ? '#FFB4AB' : net > 100 ? '#9FE0B4' : '#fff'}">${sg(net)} ${d.i === t ? 'depuis ce matin' : 'sur la journée'}</strong><br><span style="opacity:.75">${M(d.cr)} ajoutés, ${M(d.sp)} dépensés</span><br>${lvl[k] < 0 ? 'Budget dépassé ' + (d.i === t ? 'maintenant' : 'le soir') + ' de ' + M(-lvl[k]) : 'Disponible ' + (d.i === t ? 'maintenant' : 'le soir') + ' : ' + M(lvl[k])}`; };
  return scrubWrap('pk', `<svg class="pk-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Budget de la semaine disponible, jour après jour">
${mn < 0 ? `<rect x="0" y="${Y(0).toFixed(1)}" width="${W}" height="${(Y(mn) - Y(0)).toFixed(1)}" fill="rgba(200,38,27,.07)"/>` : ''}${area}
<line x1="0" x2="${W}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" stroke="#D9DBE1" stroke-width="1"/>
${[1, 2, 3, 4, 5, 6].map(k => `<line x1="${X(k)}" x2="${X(k)}" y1="4" y2="${B}" stroke="#F0F1F3" stroke-width="1"/>`).join('')}
${sol.length > 1 ? `<path d="${path(sol)}" fill="none" stroke="#2236D9" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>` : ''}
${dot.length > 1 ? `<path d="${path(dot)}" fill="none" stroke="#2236D9" stroke-width="1.6" stroke-dasharray="3 4" stroke-linejoin="round" vector-effect="non-scaling-stroke" opacity=".7"/>` : ''}
</svg>${nowPt ? `<i class="pk-now${P.now < 0 ? ' neg' : ''}" style="left:${(nowPt[0] / W * 100).toFixed(2)}%;top:${(Y(nowPt[1]) / H * 100).toFixed(2)}%"></i>` : ''}`,
    P.days.map((d, k) => ({ t: d.i, v: lvl[k] })), { fx: k => (P.days[k].i === t && P.days[k].open ? k + fr : k + 1) / 7, tip });
}
function pkNotif() {
  const t = T(), P = pocket(E.weekMon(t)), n = S.notif || {}, eve = (n.hour === undefined ? 20 : n.hour) >= 15, sun = (t + 3) % 7 === 6, last = (S.log || []).filter(l => !l.err && l.after != null).pop(), M = v => (v < 0 ? '−' : '') + fmt(Math.abs(v));
  const old = !cdOn() && last && last.i < t ? ' (dépenses comptées jusqu\'au ' + dm(last.i) + ')' : ''; if (cdOn()) P.now = Math.min(P.now, P.free); /* achats prévus d'ici dimanche gardés */
  if (!eve) return (P.now < 0 ? 'Budget de la semaine dépassé de ' + (old ? 'au moins ' : '') + M(-P.now) : 'Budget de la semaine : ' + (old ? 'au plus ' : '') + M(P.now) + ' disponibles ce matin') + old;
  if (sun) return (P.now < 0 ? 'Budget de la semaine dépassé de ' + (old ? 'au moins ' : '') + M(-P.now) : 'Budget de la semaine : ' + (old ? 'au plus ' : '') + M(P.now) + ' non dépensés') + old + (S.daily.carry ? ', ' + (P.now >= 0 ? 'gardés' : 'reportés') + ' pour la semaine suivante' : '');
  return (P.now < 0 ? 'Budget de la semaine dépassé de ' + (old ? 'au moins ' : '') + M(-P.now) : 'Budget de la semaine : ' + (old ? 'au plus ' : '') + M(P.now) + ' disponibles') + old + (P.next ? ', ' + fmt(P.next.cr) + ' de plus demain matin' : '');
}
const pkWhen = i => i === T() ? 'ce matin' : i === T() + 1 ? 'demain matin' : ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'][E.parts(i).wd] + ' matin';
/* le budget dans le reste à vivre : une barre (budget disponible, réserve des jours suivants, marge ou manque) et ce que devient le reste
   à vivre si le budget est dépensé. Semaine en cours, saisie d'aujourd'hui ou d'hier, hors voyage. */
/* sous le reste à vivre de l'accueil : le chiffre sans le quotidien d'ici la paie (part q de E.ravMix), tant qu'il le compte encore ; ouvre Composer */
function ravQLine(X, f) {
  const q = X.parts.q; if (q.on || !(q.a > 0) || !S.daily || !S.daily.on) return ''; const H = v => S.settings.hidden ? '••' : money(v);
  return `<button class="rv-bud" data-a="mixOpen">Sans le quotidien (${H(q.a)}) : <b class="${X.v - q.a < 0 ? 'down' : ''}">${S.settings.hidden ? '••' : moneyF(X.v - q.a, f)}</b></button>`;
}
function pkRavBlock(CH) {
  const R = pkRav(CH), hid = S.settings.hidden, H = v => hid ? '••' : money(v), box = t => `<div class="pr"><div class="pr-h">Dans votre reste à vivre</div><div class="pr-t mut">${t}</div></div>`;
  if (R.trip) return '';
  if (R.stale) return box('Mettez vos soldes à jour.');
  if (R.rav <= 0) return box('Budget non couvert.');
  const B = Math.max(0, R.P), b1 = Math.min(B, R.rav), b2 = Math.min(R.F, R.rav - b1), b3 = R.rav - b1 - b2, miss = Math.max(0, -R.G), W = R.rav + miss, pc = v => (v / W * 100).toFixed(2) + '%';
  const seg = (cl, v) => v > 0 ? `<i class="${cl}" style="width:${pc(v)}"></i>` : '';
  const bar = `<div class="pr-bar" role="img" aria-label="Budget, réserve et marge du reste à vivre">${seg('bu', b1)}${seg('re', b2)}${seg('ma', b3)}${seg('mi', miss)}</div>`;
  const leg = `<div class="pr-leg"><span><i class="bu"></i>cette semaine ${R.P < 0 ? 'dépassé' : H(R.P)}</span>${R.n ? `<span><i class="re"></i>${days(R.n)} suivants ${H(R.F)}</span>` : ''}${R.G > 0 ? `<span><i class="ma"></i>libre ${H(R.G)}</span>` : ''}${miss ? `<span class="down"><i class="mi"></i>manque ${H(miss)}</span>` : ''}</div>`;
  return `<div class="pr"><div class="pr-h">Dans votre reste à vivre · ${H(R.rav)}</div>${bar}${leg}<button class="pr-t link" data-a="mixOpen" style="font-size:13.5px">Composer le reste à vivre</button></div>`;
}
/* le budget de la semaine dans la feuille : le chiffre (disponible, reste ou dépassement), puis la courbe, les barres des jours, les pastilles */
function pkHero(P, a) {
  const t = T(), mon = E.weekMon(t), cur = a === mon, past = a < mon, hid = S.settings.hidden, H = v => hid ? '••' : money(v), h0 = hActW()[0], when = i => i === t ? 'à ' + h0 + ' h' : pkWhen(i);
  let lab, val, sub;
  if (past) { val = P.end; const ok = Math.abs(P.end) <= 1000; lab = ok ? 'Fin de semaine' : P.end > 0 ? 'Reste en fin de semaine' : 'Dépassé en fin de semaine'; sub = (ok ? 'dans le prévu' : P.end > 0 ? 'non dépensés' : 'en plus du prévu') + (S.daily.carry && P.end ? ', ' + (P.end > 0 ? 'gardés' : 'reportés') + ' sur la semaine suivante' : ''); }
  else if (cur) { const W = wkAvail(a, null, P), nx = P.next ? `<span class="up">+${H(P.next.cr)}</span> ${when(P.next.i)}` : 'dernier jour de la semaine', uc = W.U.u >= 50 ? ` · <i class="wb-k" aria-hidden="true"></i>${H(W.U.u)} à confirmer${cdOn() ? '' : wkSpread(P, H)}` : wkPlan(P, H);
    if (W.av >= 0) { val = W.real; lab = 'À dépenser maintenant'; sub = (W.tight ? '<span class="down">reste à vivre trop juste</span> · ' : '') + nx + uc; }
    else { val = W.av; lab = 'Budget dépassé'; sub = (P.zero ? 'de retour ' + when(P.zero) : 'jusqu\'à dimanche') + uc; } }
  else { lab = 'À dépenser lundi matin'; val = P.carry + P.days[0].cr - P.days[0].sh; sub = P.days.some(d => d.sh > 0) ? 'vos dépenses étalées déjà retirées' : wdOn() ? `puis chaque matin le montant du jour, <span class="up">+${H(Math.max(...P.days.map(d => d.cr)))}</span> au plus` : `puis <span class="up">+${H(P.days[0].cr)}</span> chaque matin`; }
  return `<div class="pk"><div class="pk-lab">${lab}</div><div class="pk-v num${val < (past ? -1000 : 0) ? ' down' : ''}">${H(val)}</div><div class="pk-sub">${sub}</div></div>`;
}
/* barres des jours sous la courbe, mêmes colonnes : boîte = montant du jour, bleu = dépensé dedans, rouge = au-delà ; pointillés : à venir
   ou pas encore saisi */
function pkDays(P, D) {
  const t = T(), hid = S.settings.hidden, lastDay = seenDay(), L = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
  const U = pkUnk(P.a).by, pl = d => d.pl || 0, known = k => D[k].cov > 0 && D[k].i <= lastDay, mx = Math.max(1, ...P.days.map((d, k) => Math.max(d.cr, known(k) || d.sh ? d.sp + (d.open ? 0 : d.sh) : pl(d)))), px = v => (v / mx * 40).toFixed(1) + 'px';
  return `<div class="pd" role="img" aria-label="Dépense de chaque jour">${P.days.map((d, k) => { const kn = known(k), so = d.open ? d.sh : 0, sp = Math.max(0, d.sp - so), blue = kn ? Math.min(sp, d.cr) : 0, co = Math.min(d.sh, Math.max(0, d.cr - blue)), red = (kn ? Math.max(0, sp - d.cr) : 0) + d.sh - co, pn = pl(d) - (d.open ? 0 : d.sh), un = pn || Math.min(U[d.i] || 0, Math.max(0, d.cr - blue - co));
    return `<div class="pd-d${d.i === t ? ' now' : ''}"><span class="pd-bar"><i class="pd-b${kn || (un && !pn) ? '' : ' fut'}" style="height:${px(d.cr)}"></i>${blue > 0 ? `<i class="pd-s" style="height:${px(blue)}"></i>` : ''}${co > 50 ? `<i class="pd-c" style="bottom:${px(blue)};height:${px(co)}"></i>` : ''}${un > 50 ? `<i class="pd-u" style="bottom:${px(blue + co)};height:${px(un)}"></i>` : ''}${red > 0 ? `<i class="pd-o" style="bottom:${px(blue + co)};height:${px(red)}"></i>` : ''}</span><span class="pd-v${red > 100 ? ' down' : ''}">${kn ? (hid ? '••' : Math.round(sp / 100) + ' €') : pn ? (hid ? '••' : Math.round(pn / 100) + ' €') : d.i <= t && d.cr ? '—' : ''}</span><span class="pd-l">${L[k]}</span></div>`; }).join('')}</div>`;
}
function pkChips(P, a) {
  const t = T(), cur = a === E.weekMon(t), hid = S.settings.hidden, H = v => hid ? '••' : money(v), last = (S.log || []).filter(l => !l.err && l.after != null).pop(), C = [];
  if (cur && P.next) C.push(`Dimanche soir, au mieux <b>${H(P.end)}</b>`);
  if (P.carry) C.push(`<b>${P.carry > 0 ? '+' : '−'}${H(Math.abs(P.carry))}</b> de la semaine d'avant`);
  const st = cur ? pkStreak() : 0; if (st >= 2) C.push(`<b class="up">${st} jours</b> de suite dans le budget`);
  if (cur && last && last.i <= t && !cdOn()) C.push(`Saisie ${last.i === t ? 'd\'aujourd\'hui' : 'du ' + dm(last.i)}${hHm(last) ? ', ' + hHm(last) : ''}`);
  return C.length ? `<div class="pk-chips">${C.map(c => `<span>${c}</span>`).join('')}</div>` : '';
}
const wkAmt = () => { const f = ui.form; if (f.m === 'perso') return Math.max(0, Math.round(dec(f.a || '0') * 100)); if (f.m === 'auto') return Math.max(0, wkMax(ui.wk) || 0); return S.daily.amount; };
function wkMax(a) { const ws = weekSet(a); if (ws && ws.m === 'auto' && ws.a != null) return ws.a; return E.weekMax(S, T(), a); }
function wkPreview() {
  const a = ui.wk, w = weekStat(a), amt = wkAmt(), ws = weekSet(a), curAmt = ws ? ws.a : S.daily.amount, len = hActLen(); if (!w.n || !(w.Hw > 0) || amt === curAmt) return '';
  /* seuls les jours hors projet changent de montant */
  const own = weekDays(a, 7).filter(d => !E.tripAt(S, d.i)), e = own.length < 7 || wdOn() ? w.ord + Math.round(own.reduce((x, d) => x + (E.wdAt(S, d.i, amt) - dlyDay(d.i)) * d.cov, 0) / len) : Math.round(amt * w.Hw / len) - w.spent, wd = ecartWord(e), wo = ecartWord(w.ord), cl = wd === 'dans le prévu' ? '' : tone(e);
  return `Avec ${money(amt)} par jour : <strong class="${cl}">${wd}${wd === 'dans le prévu' ? '' : ' ' + money(Math.abs(e))}</strong> <span class="mut">au lieu ${wo === 'dans le prévu' ? 'de « dans le prévu »' : (wo === 'marge' ? 'd\'une marge de ' : 'd\'un dépassement de ') + money(Math.abs(w.ord))}</span>`;
}
function wkLive() { const p = document.getElementById('wk-prev'), t = document.getElementById('wk-tot'), b = document.getElementById('wk-go'); const h = wkPreview(); if (p) { p.innerHTML = h; p.style.display = h ? '' : 'none'; } if (t) t.textContent = wkTotText(); if (b) b.textContent = wkGoText(); }
/* les jours de la semaine que ce montant règle : ceux d'un projet qui remplace le quotidien ont le sien */
const wkFree = a => [0, 1, 2, 3, 4, 5, 6].filter(k => !E.tripAt(S, a + k)).length;
const wkTotText = () => { const amt = wkAmt(), n = wkFree(ui.wk), sum = [0, 1, 2, 3, 4, 5, 6].reduce((x, k) => x + (E.tripAt(S, ui.wk + k) ? 0 : E.wdAt(S, ui.wk + k, amt)), 0); return 'soit ' + money(sum) + (n < 7 ? ' sur ' + days(n) + ', hors ' + tripIcos(ui.wk, ui.wk + 6) : ' la semaine') + (wdOn() ? ', selon le jour' : '') + (ui.form.m !== 'def' ? ' · par défaut ' + money(S.daily.amount) : ''); };
const wkGoText = () => { const f = ui.form; return f.m === 'def' ? 'Revenir au montant par défaut' : f.m === 'auto' ? 'Prendre le maximum pour la semaine' : 'Fixer ' + money(wkAmt()) + ' pour la semaine'; };
/* Feuille d'une semaine. Budget activé : le chiffre du budget (pkHero), dépensé sur le budget en une barre, la courbe du budget et les
   barres des jours, les pastilles, sa place dans le reste à vivre (semaine en cours), puis les réglages de la semaine (montant par jour,
   report). Sans budget : la jauge dépensé / budget seule. Textes courts. */
function weekSheet() {
  const mon = E.weekMon(T()), a = ui.wk, f = ui.form, t = T(), w = weekStat(a), ws = weekSet(a), past = a < mon, cur = a === mon, hid = S.settings.hidden, H = v => hid ? '••' : money(v);
  const amt = wkAmt(), on = !!(S.daily && S.daily.on), CH = hChain();
  const effBud = weekBudget(a), D = weekDays(a, 7, CH);
  const base = Math.max(effBud, w.spent), pct = v => Math.max(0, Math.min(100, base ? v / base * 100 : 0)), over = w.spent > w.prev + 100, left = effBud - w.spent, daysLeft = cur ? a + 7 - t : past ? 0 : 7, word = ecartWord(w.ord);
  const verdict = `<strong class="${word === 'dans le prévu' ? '' : tone(w.ord)}">${word === 'dans le prévu' ? 'Dans le prévu' : (w.ord < 0 ? 'Dépassement ' : 'Marge ') + H(Math.abs(w.ord))}</strong>`;
  const bar = `<div class="wk-gw"><div class="wk-g"><span style="width:${pct(Math.min(w.spent, w.prev))}%;background:#101114"></span>${over ? `<span style="width:${pct(w.spent) - pct(w.prev)}%;background:#C8261B"></span>` : `<span style="width:${pct(w.prev) - pct(w.spent)}%;background:rgba(15,122,54,.35)"></span>`}</div>${past ? '' : `<i class="wk-tick" style="left:${pct(w.prev)}%"></i>`}</div>`;
  const none = `<div class="mut">${past ? 'Aucune saisie cette semaine-là.' : cur ? 'Pas encore de saisie cette semaine : le budget part de ' + H(effBud) + '.' : 'Semaine à venir : vous pouvez déjà fixer son montant.'}</div>`;
  let top;
  if (on) { const P = pocket(a, CH);
    top = `${pkHero(P, a)}${w.n ? `<div class="wk-sp">${bar}<div class="wk-st"><span>${H(w.spent)} dépensés sur ${H(effBud)}${(v => v && v < effBud ? `, dont ${tripIcos(a, a + 6)} ${H(v)}` : '')(weekParts(a).reduce((x, p) => x + (p.trip ? p.a * p.n : 0), 0))}</span>${past ? '' : verdict}</div></div>` : none}
<div class="pk-c">${pkChart(P)}</div>${pkDays(P, D)}${pkChips(P, a)}${cur ? pkRavBlock(CH) : ''}`; }
  else top = w.n ? `<div><div style="display:flex;justify-content:space-between;align-items:baseline"><span style="font-size:24px;font-weight:650">${H(w.spent)}</span><span class="mut" style="font-size:13px">sur ${H(effBud)}</span></div>${bar}
<div style="font-size:14px;margin-top:6px">${verdict}<span class="mut">${daysLeft && left > 0 ? ' · reste ' + H(left) + ' pour ' + daysLeft + ' jour' + (daysLeft > 1 ? 's' : '') : past ? ' · semaine terminée' : ''}</span></div></div>` : none;
  const seg = (v, l) => `<label class="wk-seg${f.m === v ? ' on' : ''}"><input type="radio" name="wkm" class="vh" data-ch="wkMode" value="${v}" ${f.m === v ? 'checked' : ''}>${l}</label>`;
  const big = f.m === 'perso' ? `<div class="wk-step"><button class="wk-pm" data-a="wkStep" data-v="-50" aria-label="Moins 50 centimes">−</button><span class="wk-big"><input id="wk-amt" class="wk-in" inputmode="decimal" value="${esc(f.a)}" data-in="form" data-v="a" aria-label="Montant par jour pour la semaine"><span>€</span></span><button class="wk-pm" data-a="wkStep" data-v="50" aria-label="Plus 50 centimes">+</button></div>`
    : `<div class="wk-step"><span class="wk-big" style="justify-content:center">${amt != null ? H(amt).replace(/\s?€$/, '') : '–'}<span>€</span></span></div>`;
  const sub = f.m === 'def' ? 'Votre montant habituel.' : f.m === 'auto' ? (ws && ws.m === 'auto' && ws.a != null ? 'Figé le ' + dm(ws.at) + ' : ' : '') + cdW('solde disponible ÷ jours jusqu\'à la paie.', 'reste à vivre ÷ jours qui restent avant l\'arrêté de la carte.') : 'Compté partout pour cette semaine.';
  const changed = f.m !== (ws ? ws.m : 'def') || (f.m === 'perso' && wkAmt() !== (ws && ws.m === 'perso' ? ws.a : -1)) || (f.m === 'auto' && !!f.all !== !!S.daily.autoWeek);
  const pv = wkPreview(), carry = on ? `<label class="row" style="gap:10px;min-height:44px;font-size:13.5px"><span class="grow">Garder le reste pour la semaine suivante<span class="sub">Le reste, ou le manque, passe au lundi.</span></span><input class="sw" type="checkbox" role="switch" data-ch="pkCarry" ${S.daily.carry ? 'checked' : ''}></label>` : '';
  /* semaine entière dans un projet : son budget règle ces jours, sur sa page */
  const box = wkFree(a) ? '' : `<div class="wk-box"><div class="pr-h">Par jour cette semaine</div>${[...new Set([0, 1, 2, 3, 4, 5, 6].map(k => E.tripAt(S, a + k)))].map(tr => `<button class="row" data-a="openTrip" data-v="${esc(tr.id)}" style="min-height:52px"><span class="grow" style="font-weight:650">${tripIco(tr)} ${esc(tr.name)}<span class="sub" style="font-weight:400">ces jours sont pris dans son budget</span></span><span class="mut" aria-hidden="true" style="font-size:18px">›</span></button>`).join('')}${carry}</div>`;
  return head(cur ? 'Semaine en cours' : past ? 'Semaine passée' : 'Semaine à venir') + `<div class="wk-nav"><button class="wk-arr" data-a="weekNav" data-v="-1" aria-label="Semaine précédente" ${a <= mon - 56 ? 'disabled' : ''}>‹</button><span>${dm(a)} – ${dm(a + 6)}</span><button class="wk-arr" data-a="weekNav" data-v="1" aria-label="Semaine suivante" ${a >= mon + 56 ? 'disabled' : ''}>›</button></div>
${top}${etWeek(a)}
${box || `<div class="wk-box"><div class="pr-h">Par jour cette semaine</div>
<div class="wk-segs" role="radiogroup" aria-label="Montant par jour">${seg('def', 'Par défaut')}${seg('perso', 'Fixé')}${seg('auto', 'Maximum')}</div>
${big}<div id="wk-tot" class="mut" style="text-align:center;font-size:13px">${wkTotText()}</div>
<div class="mut" style="font-size:12.5px;text-align:center">${sub}</div>
${f.m === 'auto' ? `<label class="row" style="gap:10px;min-height:44px;font-size:13.5px"><span class="grow">Toutes les semaines</span><input class="sw" type="checkbox" role="switch" data-ch="wkAll" ${f.all ? 'checked' : ''}></label>` : ''}
<div id="wk-prev" class="wk-prev" style="${pv ? '' : 'display:none'}">${pv}</div>
${past && w.n && changed ? '<div class="mut" style="font-size:12px">Changer une semaine passée change l\'écart de ses saisies.</div>' : ''}
${f.error ? `<div class="warn">${esc(f.error)}</div>` : ''}
${changed ? `<div style="display:flex;justify-content:flex-end"><button id="wk-go" class="btn pri" data-a="weekSave">${wkGoText()}</button></div>` : `<div class="mut" style="font-size:12.5px;text-align:right">${ws ? 'Montant de cette semaine' : 'Montant par défaut appliqué'}</div>`}
${carry}</div>`}
${cdOn() ? '<button class="link" data-a="view" data-v="carte" style="align-self:flex-start;font-size:13px">Voir vos achats</button>' : '<button class="link" data-a="goHist" style="align-self:flex-start;font-size:13px">Voir l\'historique des soldes</button>'}`;
}
/* sous-page Réglages › Calculs et budgets */
function pageCalc() {
  const sw = setSw;
  const wl = S.settings.wkLine === 'ecart' ? 'ecart' : 'budget', [ha, hb] = hActW(), opt = v => Array.from({ length: 24 }, (_, h) => `<option value="${h}"${h === v ? ' selected' : ''}>${h} h</option>`).join('');
  const M = S.settings.mix || {}, cnt = [M.q && 'le quotidien', M.pd && 'les dépenses à débiter', M.mat && 'un matelas'].filter(Boolean);
    return `<div class="mut">Ce que compte le reste à vivre, comment l'app compte votre quotidien et ce qu'elle affiche de la semaine.</div>
<section><h2>Reste à vivre</h2><button class="row" data-a="mixOpen" style="min-height:56px"><span class="grow">Composer le reste à vivre<span class="sub">${cnt.length ? 'Retire aussi ' + cnt.join(', ').replace(/, ([^,]*)$/, ' et $1') + '.' : cdW('Solde estimé et échéances d\'ici la paie, rien de plus.', 'Solde estimé, échéances et débits de la carte, rien de plus.')}</span></span><span class="mut" aria-hidden="true" style="font-size:18px">›</span></button></section>
<section><h2>Bloc de la semaine, à l'accueil</h2><div class="segs">${[['budget', 'À dépenser'], ['ecart', 'Écart au prévu']].map(([v, l]) => `<button class="seg${wl === v ? ' on' : ''}" data-a="wkLineSet" data-v="${v}" aria-pressed="${wl === v}">${l}</button>`).join('')}</div>
<div class="sub" style="margin-top:6px">${wl === 'budget' ? cdW('Le montant du jour s\'ajoute chaque matin, vos dépenses s\'en retirent ; depuis la dernière saisie, elles sont estimées, à confirmer.', 'Le montant du jour s\'ajoute chaque matin, vos achats notés s\'en retirent.') : 'Dépensé contre prévu à ce jour, le quotidien compté heure par heure, à 10 € près.'}</div></section>
<section><h2>Budget de la semaine</h2>${sw('Garder le reste pour la semaine suivante', 'pkCarry', S.daily.carry, 'Ce qui reste du budget dimanche soir, ou ce qui manque, passe à la semaine suivante. Sinon, le budget repart de zéro chaque lundi.')}</section>
<section><h2>Heures actives</h2><div class="row" style="min-height:52px;gap:8px"><span class="grow">De<span class="sub">Le quotidien est réparti sur ces heures ; le budget de la semaine se remplit à la première.</span></span><select class="in" style="max-width:86px" data-ch="hAct0">${opt(ha)}</select><span class="mut">à</span><select class="in" style="max-width:86px" data-ch="hAct1">${opt(hb)}</select></div></section>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  weekOpen: v => { const a = Number(v), ws = weekSet(a); ui.wk = a; ui.form = Object.assign(nf(), { m: ws ? ws.m : 'def', a: ((ws ? ws.a : S.daily.amount) / 100).toFixed(2).replace('.', ','), all: !!S.daily.autoWeek }); ui.sheet = 'week'; ui.flash = ''; },
  wkStep: v => { const f = ui.form, x = Math.max(0, Math.round(dec(f.a || '0') * 100) + Number(v)); f.a = (x / 100).toFixed(2).replace('.', ','); f.error = ''; },
  weekNav: v => { A.weekOpen(ui.wk + 7 * Number(v)); },
  weekSave: () => { const f = ui.form, a = ui.wk, n = E.copy(S), W = n.weekDly || (n.weekDly = {});
    if (f.m === 'perso') { const v = parse(f.a || ''); if (f.a === '' || !(v >= 0)) { f.error = 'Indiquez un montant par jour.'; return; } W[a] = { m: 'perso', a: v, at: T() }; }
    else if (f.m === 'auto') { const old = (S.weekDly || {})[a]; if (!(old && old.m === 'auto' && old.a != null)) { const mx = E.weekMax(S, T(), a); W[a] = { m: 'auto', a: mx != null ? Math.max(0, mx) : S.daily.amount, at: T() }; } }
    else delete W[a];
    if (f.m === 'auto') n.daily.autoWeek = !!f.all; else if (a === E.weekMon(T())) n.daily.autoWeek = false;
    commit(n, f.m === 'def' ? 'Semaine au montant par défaut' : f.m === 'auto' ? 'Semaine au maximum' : 'Montant fixé pour la semaine'); ui.sheet = null; return true; },
  wkLineSet: v => { S.settings.wkLine = v === 'ecart' ? 'ecart' : 'budget'; save(); }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  wkMode: (el, k) => { ui.form.m = el.value; ui.form.error = ''; return render(); },
  wkAll: (el, k) => { ui.form.all = el.checked; return render(); },
  pkCarry: (el, k) => { const sh = ui.sheet, n = E.copy(S); n.daily.carry = el.checked; commit(n, el.checked ? 'Le reste passe à la semaine suivante' : 'Le budget repart de zéro chaque lundi'); ui.sheet = sh; return render(); },
  hAct0: (el, k) => { const a = (S.settings.hAct || [8, 22]).slice(); a[k === 'hAct0' ? 0 : 1] = Number(el.value); if (a[1] <= a[0]) a[1] = Math.min(24, a[0] + 1); S.settings.hAct = a; save(); return render(); },
  hAct1: (el, k) => { const a = (S.settings.hAct || [8, 22]).slice(); a[k === 'hAct0' ? 0 : 1] = Number(el.value); if (a[1] <= a[0]) a[1] = Math.min(24, a[0] + 1); S.settings.hAct = a; save(); return render(); }
});
