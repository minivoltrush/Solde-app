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
  if (!S.daily || !S.daily.on || !(S.log || []).length) return ''; const t = T(), mon = E.weekMon(t), CH = hChain(), w = weekStat(mon, CH), ws = weekSet(mon); if (!w.n && !ws) return ''; const pk = pocket(mon, CH);
  const hid = S.settings.hidden, word = ecartWord(w.ord), cls = word === 'dans le prévu' ? '' : tone(w.ord), tr = E.tripAt(S, t), tag = tr ? ' · ✈️ ' + esc(tr.name) + ' jour ' + (t - tr.start + 1) + '/' + (tr.end - tr.start + 1) : ws ? ' · ' + (hid ? '••' : money(ws.a)) + '/jour' + (ws.m === 'auto' ? ' (maximum)' : '') : '';
  const H = v => hid ? '••' : money(v), bud = weekBudget(mon), left = bud - w.spent;
  if (S.settings.wkLine === 'ecart') return `<button class="wk-line" data-a="weekOpen" data-v="${mon}" aria-label="Cette semaine${tag} : ${w.n ? word : 'pas encore de saisie'}. Ouvrir la semaine"><span>Cette semaine${tag} · <strong class="${cls}">${w.n ? word + (word === 'dans le prévu' ? '' : ' ' + H(Math.abs(w.ord))) : 'pas encore de saisie'}</strong></span><span class="mut">${H(w.spent)} dépensés, ${H(w.prev)} prévus à ce jour${left > 0 ? ' · reste ' + H(left) + ' sur la semaine' : ''}</span></button>`;
  const v = pk.now < 0 ? `budget dépassé de ${H(-pk.now)}` : `${H(pk.now)} disponibles`, R = pk.now > 0 ? pkRav(CH) : null, over = R && !R.stale && !R.trip && R.G < -1000 ? Math.min(pk.now, -R.G) : 0;
  return `<button class="wk-line" data-a="weekOpen" data-v="${mon}" aria-label="Cette semaine${tag} : ${v}. Ouvrir la semaine"><span>Cette semaine${tag} · <strong class="${pk.now < 0 ? 'down' : ''}">${v}</strong></span><span class="mut">${over ? `<span class="down">${H(over)} non couverts</span> · ` : ''}${H(w.spent)} dépensés sur ${H(bud)}${pk.next ? ' · ' + H(pk.next.cr) + ' de plus ' + (pk.next.i === t ? 'à ' + hActW()[0] + ' h' : 'demain matin') : ''}</span></button>`;
}
/* courbe en marches : le crédit du matin monte d'un coup, la dépense redescend sur la journée ; pointillés = sans autre dépense */
function pkChart(P) {
  const W = 320, H = 92, B = 74, t = T(), [h0, h1] = hActW(), hr = new Date(), fr = Math.max(0, Math.min(1, (hr.getHours() + hr.getMinutes() / 60 - h0) / (h1 - h0))), X = k => k / 7 * W;
  const sol = [[0, P.carry]], dot = []; let cur = P.carry, nowPt = null;
  P.days.forEach((d, k) => {
    if (d.i < t) { sol.push([X(k), d.top], [X(k + 1), d.lv]); cur = d.lv; }
    else if (d.i === t && d.open) { sol.push([X(k), d.top], [X(k + fr), P.now]); nowPt = [X(k + fr), P.now]; dot.push([X(k + fr), P.now], [X(k + 1), P.now]); cur = P.now; }
    else { if (!dot.length) dot.push([X(k), cur]); dot.push([X(k), cur + d.cr], [X(k + 1), cur + d.cr]); cur += d.cr; if (d.i === t) nowPt = [X(k), P.now]; }
  });
  const vs = sol.concat(dot).map(p => p[1]).concat(0), mn = Math.min(...vs), mx = Math.max(...vs, 1), Y = v => 6 + (mx - v) / (mx - mn) * (B - 10), path = pts => pts.map((p, k) => (k ? 'L' : 'M') + p[0].toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('');
  const area = sol.length > 1 ? `<path d="${path(sol)}L${sol[sol.length - 1][0].toFixed(1)} ${Y(0).toFixed(1)}L0 ${Y(0).toFixed(1)}Z" fill="rgba(34,54,217,.08)"/>` : '';
  const L = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
  let run = P.now; const lvl = P.days.map(d => d.i < t || (d.i === t && d.open) ? (d.i === t ? P.now : d.lv) : (run += d.cr));
  const JL = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'], hid = S.settings.hidden, M = v => hid ? '••' : fmt(Math.round(v));
  const tip = (p, k) => { const d = P.days[k], fut = !(d.i < t || (d.i === t && d.open)), net = d.cr - d.sp, hd = `<span style="opacity:.75">${d.i === t ? 'Aujourd\'hui' : JL[k] + ' ' + dm(d.i)}</span><br>`, sg = v => (v < 0 ? '−' : '+') + M(Math.abs(v));
    if (!d.cr && !d.sp) return hd + 'Avant votre première saisie';
    if (fut) return hd + `<strong>${M(d.cr)} ajoutés le matin</strong><br><span style="opacity:.75">pris sur le reste à vivre</span><br><span style="opacity:.75">jusqu'à ${M(lvl[k])} le soir sans autre dépense</span>`;
    return hd + `<strong style="color:${net < -100 ? '#FFB4AB' : net > 100 ? '#9FE0B4' : '#fff'}">${sg(net)} ${d.i === t ? 'depuis ce matin' : 'sur la journée'}</strong><br><span style="opacity:.75">${M(d.cr)} ajoutés, ${M(d.sp)} dépensés</span><br>${lvl[k] < 0 ? 'Budget dépassé ' + (d.i === t ? 'maintenant' : 'le soir') + ' de ' + M(-lvl[k]) : 'Disponible ' + (d.i === t ? 'maintenant' : 'le soir') + ' : ' + M(lvl[k])}`; };
  return scrubWrap('pk', `<svg class="pk-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Budget de la semaine disponible, jour après jour">
${mn < 0 ? `<rect x="0" y="${Y(0).toFixed(1)}" width="${W}" height="${(Y(mn) - Y(0)).toFixed(1)}" fill="rgba(200,38,27,.07)"/>` : ''}${area}
<line x1="0" x2="${W}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" stroke="#D9DBE1" stroke-width="1"/>
${[1, 2, 3, 4, 5, 6].map(k => `<line x1="${X(k)}" x2="${X(k)}" y1="4" y2="${B}" stroke="#F0F1F3" stroke-width="1"/>`).join('')}
${sol.length > 1 ? `<path d="${path(sol)}" fill="none" stroke="#2236D9" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>` : ''}
${dot.length > 1 ? `<path d="${path(dot)}" fill="none" stroke="#2236D9" stroke-width="1.6" stroke-dasharray="3 4" stroke-linejoin="round" vector-effect="non-scaling-stroke" opacity=".7"/>` : ''}
${L.map((l, k) => `<text x="${(X(k) + W / 14).toFixed(1)}" y="${H - 3}" text-anchor="middle" font-size="10.5" fill="${P.a + k === t ? '#101114' : '#8A8D96'}" font-weight="${P.a + k === t ? 700 : 400}">${l}</text>`).join('')}
</svg>${nowPt ? `<i class="pk-now${P.now < 0 ? ' neg' : ''}" style="left:${(nowPt[0] / W * 100).toFixed(2)}%;top:${(Y(nowPt[1]) / H * 100).toFixed(2)}%"></i>` : ''}`,
    P.days.map((d, k) => ({ t: d.i, v: lvl[k] })), { fx: k => (P.days[k].i === t && P.days[k].open ? k + fr : k + 1) / 7, tip });
}
function pkNotif() {
  const t = T(), P = pocket(E.weekMon(t)), n = S.notif || {}, eve = (n.hour === undefined ? 20 : n.hour) >= 15, sun = (t + 3) % 7 === 6, last = (S.log || []).filter(l => !l.err && l.after != null).pop(), M = v => (v < 0 ? '−' : '') + fmt(Math.abs(v));
  const old = last && last.i < t ? ' (dépenses comptées jusqu\'au ' + dm(last.i) + ')' : '';
  if (!eve) return (P.now < 0 ? 'Budget de la semaine dépassé de ' + (old ? 'au moins ' : '') + M(-P.now) : 'Budget de la semaine : ' + (old ? 'au plus ' : '') + M(P.now) + ' disponibles ce matin') + old;
  if (sun) return (P.now < 0 ? 'Budget de la semaine dépassé de ' + (old ? 'au moins ' : '') + M(-P.now) : 'Budget de la semaine : ' + (old ? 'au plus ' : '') + M(P.now) + ' non dépensés') + old + (S.daily.carry ? ', ' + (P.now >= 0 ? 'gardés' : 'reportés') + ' pour la semaine suivante' : '');
  return (P.now < 0 ? 'Budget de la semaine dépassé de ' + (old ? 'au moins ' : '') + M(-P.now) : 'Budget de la semaine : ' + (old ? 'au plus ' : '') + M(P.now) + ' disponibles') + old + (P.next ? ', ' + fmt(P.next.cr) + ' de plus demain matin' : '');
}
const pkWhen = i => i === T() ? 'ce matin' : i === T() + 1 ? 'demain matin' : ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'][E.parts(i).wd] + ' matin';
/* le budget dans le reste à vivre : une barre (budget disponible, réserve des jours suivants, marge ou manque) et ce que devient le reste
   à vivre si le budget est dépensé. Semaine en cours, saisie d'aujourd'hui ou d'hier, hors voyage. */
/* sous le reste à vivre de l'accueil : ce qu'il devient une fois le budget de la semaine dépensé (pkRav ; reliée comme le bloc de la feuille) */
function ravBudLine() {
  if (!S.daily || !S.daily.on || !(S.log || []).length) return ''; const R = pkRav(); if (R.stale || R.trip || R.P <= 0 || R.rav <= 0) return '';
  return `<button class="rv-bud" data-a="weekOpen" data-v="${E.weekMon(T())}">Budget de la semaine dépensé, il reste <b class="${R.rav - R.P < 0 ? 'down' : ''}">${S.settings.hidden ? '••' : money(R.rav - R.P)}</b></button>`;
}
function pkRavBlock(CH) {
  const R = pkRav(CH), hid = S.settings.hidden, H = v => hid ? '••' : money(v), box = t => `<div class="pr"><div class="pr-h">Dans votre reste à vivre</div><div class="pr-t mut">${t}</div></div>`;
  if (R.trip) return '';
  if (R.stale) return box('Mettez vos soldes à jour.');
  if (R.rav <= 0) return box('Budget non couvert.');
  const B = Math.max(0, R.P), b1 = Math.min(B, R.rav), b2 = Math.min(R.F, R.rav - b1), b3 = R.rav - b1 - b2, miss = Math.max(0, -R.G), W = R.rav + miss, pc = v => (v / W * 100).toFixed(2) + '%';
  const seg = (cl, v) => v > 0 ? `<i class="${cl}" style="width:${pc(v)}"></i>` : '';
  const bar = `<div class="pr-bar" role="img" aria-label="Budget, réserve et marge du reste à vivre">${seg('bu', b1)}${seg('re', b2)}${seg('ma', b3)}${seg('mi', miss)}</div>`;
  const leg = `<div class="pr-leg"><span><i class="bu"></i>budget ${R.P < 0 ? 'dépassé' : H(R.P)}</span>${R.n ? `<span><i class="re"></i>réserve ${H(R.F)}</span>` : ''}${R.G > 0 ? `<span><i class="ma"></i>marge ${H(R.G)}</span>` : ''}${miss ? `<span class="down"><i class="mi"></i>manque ${H(miss)}</span>` : ''}</div>`;
  return `<div class="pr"><div class="pr-h">Dans votre reste à vivre · ${H(R.rav)}</div>${bar}${leg}<div class="pr-t">Budget dépensé, il reste <b>${H(R.rav - B)}</b></div></div>`;
}
function pocketBlock(a, CH) {
  if (!S.daily || !S.daily.on) return '';
  const P = pocket(a, CH), t = T(), mon = E.weekMon(t), cur = a === mon, past = a < mon, hid = S.settings.hidden, H = v => hid ? '••' : money(v), h0 = hActW()[0];
  const last = (S.log || []).filter(l => !l.err && l.after != null).pop();
  let lab, val, sub; const cr = H(P.days[0].cr);
  if (past) { val = P.end; lab = P.end >= 0 ? 'Reste en fin de semaine' : 'Dépassement en fin de semaine'; sub = P.end >= 0 ? (S.daily.carry ? 'gardés pour la semaine suivante' : 'non dépensés') : (S.daily.carry ? 'reportés sur la semaine suivante' : 'dépensés en plus du prévu'); }
  else if (cur) { val = P.now; const nx = P.next ? ` · <span class="up">${H(P.next.cr)} de plus</span> ${P.next.i === t ? 'à ' + h0 + ' h' : pkWhen(P.next.i)}` : '';
    if (P.now >= 0) { lab = 'Disponible maintenant'; sub = 'sur votre budget de la semaine' + nx; }
    else { lab = 'Budget dépassé pour l\'instant'; sub = H(-P.now) + ' dépensés en avance sur les jours suivants' + (P.zero ? ` · de nouveau disponible ${P.zero === t ? 'à ' + h0 + ' h' : pkWhen(P.zero)} si vous ne dépensez plus rien` : ' · dépassé jusqu\'à dimanche, même sans autre dépense'); } }
  else { lab = 'Disponible lundi matin'; val = P.carry + P.days[0].cr; sub = (P.carry ? (P.carry > 0 ? 'dont ' + H(P.carry) + ' gardés de cette semaine, si vous ne dépensez plus rien' : 'après ' + H(-P.carry) + ' de dépassement de cette semaine') + ' · ' : '') + 'puis ' + cr + ' de plus chaque matin'; }
  const foot = [];
  if (cur && P.next) foot.push(`Si vous ne dépensez plus rien d'ici dimanche soir : <strong>${H(P.end)}</strong>`);
  if (P.carry && (past || cur)) foot.push(P.carry > 0 ? `Dont ${H(P.carry)} gardés de la semaine d'avant` : `Dont ${H(-P.carry)} de dépassement de la semaine d'avant`);
  const st = cur ? pkStreak() : 0; if (st >= 2) foot.push(`<span class="up">${st} jours de suite</span> sans dépasser le montant du jour`);
  if (cur && last && last.i <= t) foot.push(`Dépenses comptées jusqu'à votre dernière saisie, ${last.i === t ? 'aujourd\'hui' : 'le ' + dm(last.i)}${hHm(last) ? ' à ' + hHm(last) : ''}`);
  return `<div class="pk"><div class="pk-lab">${lab}</div><div class="pk-v num${val < 0 ? ' down' : ''}">${H(val)}</div><div class="pk-sub">${sub}</div>
<div class="pk-c">${pkChart(P)}</div>${foot.length ? `<div class="pk-foot">${foot.join('<br>')}</div>` : ''}${cur ? pkRavBlock(CH) : ''}
<label class="row" style="gap:10px;min-height:44px;font-size:13.5px"><span class="grow">Garder le reste pour la semaine suivante<span class="sub">Ce qui reste du budget dimanche soir, ou ce qui manque, passe à la semaine suivante. Sinon, le budget repart de zéro chaque lundi.</span></span><input class="sw" type="checkbox" role="switch" data-ch="pkCarry" ${S.daily.carry ? 'checked' : ''}></label></div>`;
}
const wkAmt = () => { const f = ui.form; if (f.m === 'perso') return Math.max(0, Math.round(dec(f.a || '0') * 100)); if (f.m === 'auto') return Math.max(0, wkMax(ui.wk) || 0); return S.daily.amount; };
function wkMax(a) { const ws = weekSet(a); if (ws && ws.m === 'auto' && ws.a != null) return ws.a; return E.weekMax(S, T(), a); }
function wkPreview() {
  const a = ui.wk, w = weekStat(a), amt = wkAmt(), ws = weekSet(a), curAmt = ws ? ws.a : S.daily.amount, len = hActLen(); if (!w.n || !(w.Hw > 0) || amt === curAmt) return '';
  const e = Math.round(amt * w.Hw / len) - w.spent, wd = ecartWord(e), wo = ecartWord(w.ord), cl = wd === 'dans le prévu' ? '' : tone(e);
  return `Avec ${money(amt)} par jour : <strong class="${cl}">${wd}${wd === 'dans le prévu' ? '' : ' ' + money(Math.abs(e))}</strong> <span class="mut">au lieu ${wo === 'dans le prévu' ? 'de « dans le prévu »' : (wo === 'marge' ? 'd\'une marge de ' : 'd\'un dépassement de ') + money(Math.abs(w.ord))}</span>`;
}
function wkLive() { const p = document.getElementById('wk-prev'), t = document.getElementById('wk-tot'), b = document.getElementById('wk-go'); const h = wkPreview(); if (p) { p.innerHTML = h; p.style.display = h ? '' : 'none'; } if (t) t.textContent = wkTotText(); if (b) b.textContent = wkGoText(); }
const wkTotText = () => { const amt = wkAmt(); return 'soit ' + money(amt * 7) + ' la semaine' + (ui.form.m !== 'def' ? ' · par défaut ' + money(S.daily.amount) : ''); };
const wkGoText = () => { const f = ui.form; return f.m === 'def' ? 'Revenir au montant par défaut' : f.m === 'auto' ? 'Prendre le maximum pour la semaine' : 'Fixer ' + money(wkAmt()) + ' pour la semaine'; };
function weekSheet() {
  const mon = E.weekMon(T()), a = ui.wk, f = ui.form, t = T(), w = weekStat(a), ws = weekSet(a), past = a < mon, cur = a === mon, hid = S.settings.hidden, H = v => hid ? '••' : money(v);
  const amt = wkAmt();
  const effBud = weekBudget(a), D = weekDays(a), lastDay = (S.log || []).reduce((m, l) => Math.max(m, l.i), -1);
  /* jauge : dépensé sur le budget, repère « à ce jour » */
  const pct = v => Math.max(0, Math.min(100, effBud ? v / effBud * 100 : 0)), over = w.spent > w.prev + 100, left = effBud - w.spent, daysLeft = cur ? a + 7 - t : past ? 0 : 7;
  const gauge = w.n ? `<div><div style="display:flex;justify-content:space-between;align-items:baseline"><span style="font-size:24px;font-weight:650">${H(w.spent)}</span><span class="mut" style="font-size:13px">sur ${H(effBud)}</span></div>
<div class="wk-g"><span style="width:${pct(Math.min(w.spent, w.prev))}%;background:#101114"></span>${over ? `<span style="width:${pct(w.spent) - pct(w.prev)}%;background:#C8261B"></span>` : `<span style="width:${pct(w.prev) - pct(w.spent)}%;background:rgba(15,122,54,.35)"></span>`}</div>
${past ? '' : `<div style="position:relative;height:16px"><i class="wk-tick" style="left:${pct(w.prev)}%"></i><span class="wk-tl" style="left:${Math.min(88, Math.max(10, pct(w.prev)))}%">à ce jour</span></div>`}
<div style="font-size:14px;margin-top:2px"><strong class="${ecartWord(w.ord) === 'dans le prévu' ? '' : tone(w.ord)}">${ecartWord(w.ord) === 'dans le prévu' ? 'Dans le prévu' : (w.ord < 0 ? 'Dépassement ' : 'Marge ') + H(Math.abs(w.ord))}</strong><span class="mut">${daysLeft && left > 0 ? ' · reste ' + H(left) + ' pour ' + daysLeft + ' jour' + (daysLeft > 1 ? 's' : '') : past ? ' · semaine terminée' : ''}</span></div></div>`
    : `<div class="mut">${past ? 'Aucune saisie cette semaine-là.' : cur ? 'Pas encore de saisie cette semaine : le budget part de ' + H(effBud) + '.' : 'Semaine à venir : vous pouvez déjà fixer son montant.'}</div>`;
  /* sept jours : dépense des jours passés couverts par une saisie ; pointillés à hauteur du montant prévu pour les autres */
  const known = d => d.cov > 0 && d.i <= lastDay, mx = Math.max(1, ...D.map(d => known(d) ? Math.max(d.spent, dlyDay(d.i)) : (d.i < t && w.n ? dlyDay(d.i) : amt))), L = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
  const days = `<div class="wk-days" role="img" aria-label="Dépense de chaque jour de la semaine">${D.map((d, k) => { const k2 = known(d), b = k2 ? dlyDay(d.i) : (d.i < t && w.n ? dlyDay(d.i) : amt), h = Math.max(4, Math.round((k2 ? d.spent : b) / mx * 56)), red = k2 && d.spent > b + 100; return `<div class="wk-d"><i style="height:${h}px;${k2 ? 'background:' + (red ? '#C8261B' : '#101114') : 'border:1.5px dashed #9A9CA3'}" title="${dm(d.i)} : ${k2 ? money(Math.round(d.spent)) + ' dépensés' : money(b) + ' prévus'}"></i><span${d.i === t ? ' style="font-weight:700;color:#101114"' : ''}>${L[k]}</span></div>`; }).join('')}</div>`;
  const seg = (v, l) => `<label class="wk-seg${f.m === v ? ' on' : ''}"><input type="radio" name="wkm" class="vh" data-ch="wkMode" value="${v}" ${f.m === v ? 'checked' : ''}>${l}</label>`;
  const big = f.m === 'perso' ? `<div class="wk-step"><button class="wk-pm" data-a="wkStep" data-v="-50" aria-label="Moins 50 centimes">−</button><span class="wk-big"><input id="wk-amt" class="wk-in" inputmode="decimal" value="${esc(f.a)}" data-in="form" data-v="a" aria-label="Montant par jour pour la semaine"><span>€</span></span><button class="wk-pm" data-a="wkStep" data-v="50" aria-label="Plus 50 centimes">+</button></div>`
    : `<div class="wk-step"><span class="wk-big" style="justify-content:center">${amt != null ? H(amt).replace(/\s?€$/, '') : '–'}<span>€</span></span></div>`;
  const sub = f.m === 'def' ? 'Le montant des Réglages, pour toutes les semaines sans montant fixé.' : f.m === 'auto' ? (ws && ws.m === 'auto' && ws.a != null ? 'Figé le ' + dm(ws.at) + ' : ' : '') + 'votre solde disponible divisé par les jours restants jusqu\'à la paie. Au-delà, vous finissez le cycle dans le rouge.' : 'Votre engagement pour la semaine : courbe, point bas, veille de paie et historique en tiennent compte.';
  const changed = f.m !== (ws ? ws.m : 'def') || (f.m === 'perso' && wkAmt() !== (ws && ws.m === 'perso' ? ws.a : -1)) || (f.m === 'auto' && !!f.all !== !!S.daily.autoWeek);
  const pv = wkPreview();
  return head(cur ? 'Semaine en cours' : past ? 'Semaine passée' : 'Semaine à venir') + `<div class="wk-nav"><button class="wk-arr" data-a="weekNav" data-v="-1" aria-label="Semaine précédente" ${a <= mon - 56 ? 'disabled' : ''}>‹</button><span>${dm(a)} – ${dm(a + 6)}</span><button class="wk-arr" data-a="weekNav" data-v="1" aria-label="Semaine suivante" ${a >= mon + 56 ? 'disabled' : ''}>›</button></div>
${gauge}${pocketBlock(a)}${days}
<div class="wk-box"><div class="mut" style="font-size:13px">Par jour pour cette semaine</div>
<div class="wk-segs" role="radiogroup" aria-label="Montant par jour">${seg('def', 'Par défaut')}${seg('perso', 'Fixé')}${seg('auto', 'Maximum')}</div>
${big}<div id="wk-tot" class="mut" style="text-align:center;font-size:13px">${wkTotText()}</div>
<div class="mut" style="font-size:12.5px;text-align:center">${sub}</div>
${f.m === 'auto' ? `<label class="row" style="gap:10px;min-height:44px;font-size:13.5px"><span class="grow">Toutes les semaines</span><input class="sw" type="checkbox" role="switch" data-ch="wkAll" ${f.all ? 'checked' : ''}></label>` : ''}
<div id="wk-prev" class="wk-prev" style="${pv ? '' : 'display:none'}">${pv}</div>
${past && w.n && changed ? '<div class="mut" style="font-size:12px">Changer une semaine passée change l\'écart de ses saisies.</div>' : ''}
${f.error ? `<div class="warn">${esc(f.error)}</div>` : ''}
${changed ? `<div style="display:flex;justify-content:flex-end"><button id="wk-go" class="btn pri" data-a="weekSave">${wkGoText()}</button></div>` : `<div class="mut" style="font-size:12.5px;text-align:right">${ws ? 'Montant de cette semaine' : 'Montant par défaut appliqué'}</div>`}</div>
<button class="link" data-a="goHist" style="align-self:flex-start;font-size:13px">Voir l'historique des soldes</button>`;
}
/* sous-page Réglages › Calculs et budgets */
function pageCalc() {
  const sw = setSw;
  const wl = S.settings.wkLine === 'ecart' ? 'ecart' : 'budget', [ha, hb] = hActW(), opt = v => Array.from({ length: 24 }, (_, h) => `<option value="${h}"${h === v ? ' selected' : ''}>${h} h</option>`).join('');
    return `<div class="mut">Comment l'app compte votre quotidien et ce qu'elle affiche de la semaine. Le reste à vivre n'en dépend pas, sauf les heures actives qui répartissent le quotidien dans l'historique.</div>
<section><h2>Ligne de la semaine, à l'accueil</h2><div class="segs">${[['budget', 'Budget disponible'], ['ecart', 'Écart au prévu']].map(([v, l]) => `<button class="seg${wl === v ? ' on' : ''}" data-a="wkLineSet" data-v="${v}" aria-pressed="${wl === v}">${l}</button>`).join('')}</div>
<div class="sub" style="margin-top:6px">${wl === 'budget' ? 'Ce que vous pouvez dépenser maintenant : le montant du jour s\'ajoute chaque matin, vos dépenses s\'en retirent.' : 'Dépensé contre prévu à ce jour, le quotidien compté heure par heure, à 10 € près.'}</div></section>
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
    else if (f.m === 'auto') { const old = (S.weekDly || {})[a]; if (!(old && old.m === 'auto' && old.a != null)) { const x = E.copy(S); if (x.weekDly) delete x.weekDly[a]; const sm = E.summary(x, T()); W[a] = { m: 'auto', a: sm.perDay != null ? Math.max(0, sm.perDay) : S.daily.amount, at: T() }; } }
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
