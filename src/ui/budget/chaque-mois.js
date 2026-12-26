/* Budget · Chaque mois (sous-page monthly) : ce qui reste à payer avant la paie, en premier ; les sorties du cycle jour par jour, qu'un doigt lit ; puis
   chaque opération à la date de sa prochaine échéance, la paie à sa place parmi elles. Dessous : les arrêtées, une année ordinaire, Cash flow et
   Abonnements, les jours ouvrés.
   Dépend de : E.rulesAt (calc/budget.js), scrubWrap (socle/graphe-doigt.js), carousel, fold (socle/), fluxCard, aboCard, ruleNote, ruleEndTxt, FREQ (solde/),
   vgNum (previsionnel/recap.js), blE (solde/bilan.js), setSw (reglages/reglages.js).
   Règle : le chiffre du haut est la somme des lignes d'avant la paie, au centime, et celle des traits bleus. Rien ne s'arrête ni ne se reprend ici : une
   ligne ouvre sa fiche (opSheet), qui le fait. */
/* dans combien de temps ; au-delà de deux mois, en mois */
const cmIn = (i, t) => i === t ? 'aujourd\'hui' : i === t + 1 ? 'demain' : i - t > 60 ? 'dans ' + Math.round((i - t) / 30.44) + ' mois' : 'dans ' + days(i - t);
const cmTile = (i, c) => { const p = E.parts(i); return `<span class="hl-date${c}"><strong>${p.d}</strong><span>${MOIS_C[p.m]}</span></span>`; };
/* une ligne ; la barre du bas : son poids, rapporté à la plus grosse */
function cmRow(x, t, big) {
  const when = x.late ? `<span class="late">${lateTxt({ late: x.i }, t)}</span>` : cmIn(x.i, t), v = `<span class="${tone(x.a)}">${signed(x.a)}</span>`;
  if (x.pay) return `<button class="row cm-r pay" data-a="sub" data-v="pay">${cmTile(x.i, x.late ? ' late' : '')}<span class="grow">Salaire<span class="sub">${when}${x.assumed && !x.late ? ', date supposée' : ''}</span></span>${x.a ? v : '<span class="mut">à renseigner</span>'}</button>`;
  const r = x.r, sub = [when, x.wd ? 'reporté au jour ouvré' : x.moved ? 'décalé' : '', r.every > 1 ? FREQ[r.every] : '', x.card ? 'avec la carte' : '', x.end ? 'dernière échéance' : x.until != null ? 'jusqu\'au ' + dmy(x.until) : ''].filter(Boolean).join(', ');
  return `<button class="row mo cm-r" data-a="editRule" data-v="${esc(r.id)}"><i class="mo-w${x.a > 0 ? ' in' : ''}" style="width:${Math.max(.8, Math.abs(x.a) / big * 100).toFixed(1)}%"></i>${cmTile(x.i, x.late ? ' late' : x.i === t ? ' now' : '')}<span class="grow">${esc(r.label)}<span class="sub">${sub}${ruleNote(r)}</span></span>${v}</button>`;
}
/* le jour lu au doigt : son trait reste seul en couleur ; ses échéances, et si elles sont parties */
function cmTip(d, k) {
  document.querySelectorAll('.cm-c .ab-cb').forEach((b, j) => b.classList.toggle('on', j === k));
  const st = x => x.g ? 'déjà parti' : x.late ? 'en retard' : 'à venir', one = new Set(d.L.map(st)).size === 1;
  return `<strong>${dmw(d.i)}</strong> <span style="opacity:.7">${one ? st(d.L[0]) : money(d.a)}</span>${d.L.slice(0, 4).map(x => `<br>${esc(x.l.length > 24 ? x.l.slice(0, 23) + '…' : x.l)} <span style="opacity:.75">${money(x.a)}${one ? '' : ', ' + st(x)}</span>`).join('')}${d.L.length > 4 ? `<br><span style="opacity:.75">et ${d.L.length - 4} autre${d.L.length > 5 ? 's' : ''}</span>` : ''}`;
}
/* Un trait par jour, gris s'il est parti, bleu s'il doit encore partir, rouge en retard (racine carrée : les petits se voient) ; le plus haut est nommé, du
   côté où son nom ne touche ni un autre trait ni la ligne d'aujourd'hui */
function cmChart(M) {
  const D = M.days; if (!D.length) return ''; const W = Math.min(480, innerWidth) - 36, len = M.to - M.from + 1, mx = Math.max(...D.map(d => d.a)), X = i => (i - M.from + .5) / len, h = v => Math.max(7, Math.sqrt(v / mx) * 100), pc = v => (v * 100).toFixed(2) + '%', bw = Math.max(3, Math.min(9, W / len - 2)), now = (M.first - M.from) / len;
  const bars = D.map(d => `<i class="ab-cb${d.g >= d.a ? ' past' : d.L.some(x => x.late) ? ' late' : ''}" style="left:${pc(X(d.i))};height:${h(d.a).toFixed(1)}%;width:${bw.toFixed(1)}px;margin-left:${(-bw / 2).toFixed(1)}px">${d.g && d.g < d.a ? `<u style="height:${pc(d.g / d.a)}"></u>` : ''}</i>`).join('');
  const top = D.reduce((a, d) => d.a > a.a ? d : a), n = top.L.length - 1, nm = top.L[0].l, tx = (nm.length > 20 ? nm.slice(0, 19) + '…' : nm) + (n ? ` et ${n} autre${n > 1 ? 's' : ''}` : '') + (S.settings.hidden ? '' : (n ? ', ' : ' ') + blE(top.a)), x = X(top.i) * W, w = tx.length * 6.4;
  const side = [[x - 9 - w, x - 9, `right:calc(${pc(1 - X(top.i))} + 9px)`], [x + 9, x + 9 + w, `left:calc(${pc(X(top.i))} + 9px)`]].filter(([a, b]) => a >= 0 && b <= W && !D.some(d => d !== top && X(d.i) * W > a - 5 && X(d.i) * W < b + 5 && h(d.a) > 78)), cut = ([a, b]) => now * W > a - 3 && now * W < b + 3, best = side.sort((a, b) => cut(a) - cut(b))[0];
  const on = now > .01 && now < .99, c = Math.max(27, Math.min(W - 27, now * W)), l = (M.opened != null && !cdOn() ? 'paie, ' : '') + dm(M.from), r = M.next && !cdOn() ? 'paie, ' + dm(M.next.i) : dm(M.to), e = s => s.length * 5.6 + 8;
  return `<div class="cm-c" role="img" aria-label="Les sorties jour par jour, du ${dm(M.from)} au ${dm(M.to)}">${scrubWrap('cm', `<div class="ab-cp">${on ? `<i class="ab-now" style="left:${pc(now)}"></i>` : ''}${bars}${best ? `<b class="cm-l" style="${best[2]}">${esc(tx)}</b>` : ''}</div>`, D.map(d => ({ t: d.i, v: d.a / 100 })), { fx: k => X(D[k].i), tip: (p, k) => cmTip(D[k], k) })}
<div class="ab-cx">${!on || c - 27 > e(l) ? `<span style="left:0">${l}</span>` : ''}${on ? `<span class="n" style="left:${c.toFixed(1)}px">aujourd'hui</span>` : ''}${!on || c + 27 < W - e(r) ? `<span style="right:0">${r}</span>` : ''}</div></div>`;
}
function pageMonthly() {
  const t = T(), M = E.rulesAt(S, t), R = M.rows.filter(x => x.r), big = Math.max(1, ...R.map(x => Math.abs(x.a))), end = cdW(M.next ? 'avant la paie du ' + dm(M.next.i) : 'd\'ici le ' + dm(M.to), 'd\'ici le ' + dm(M.to));
  const head = M.days.length || R.some(x => x.a < 0) ? `<div class="cm-t"><div class="mut">Encore à payer ${end}</div><div class="num">${vgNum(M.left)}</div>${M.gone ? `<div class="mut"><b>${money(M.gone)}</b> déjà partis depuis le ${dm(M.from)}</div>` : ''}${cmChart(M)}</div>` : '';
  const none = S.monthly.length ? '' : '<div class="cm-0"><p class="mut">Tout ce qui revient : loyer et abonnements chaque mois, assurances ou impôts par trimestre ou par an. Une fois notées, vos opérations sortent du reste à vivre à leur date.</p><button class="btn pri" data-a="newRule">Ajouter une opération</button></div>';
  const off = M.off.length ? fold('cm-off', 'Arrêtées', String(M.off.length), '', () => `${M.off.map(r => `<button class="row cm-r" data-a="editRule" data-v="${esc(r.id)}"><span class="grow">${esc(r.label)}<span class="sub">${ruleEndTxt(r)}</span></span><span class="dim">${signed(E.amtAt(r, t))}</span></button>`).join('')}<div class="mut" style="font-size:12.5px;padding:6px 0 4px">${M.off.some(r => E.segs(r).length) ? (M.off.length > 1 ? 'Leurs' : 'Ses') + ' échéances passées restent comptées. ' : ''}${M.off.length > 1 ? 'Touchez-en une' : 'Touchez-la'} pour la reprendre.</div>`) : '';
  const year = (l, v, c) => `<div><div class="mut">${l}</div><div class="num ${c}" style="font-size:28px">${money(v)}</div><div class="sub">soit ${blE(Math.abs(Math.round(v / 12)))} par mois</div></div>`;
  return `${none}${head}<div>${M.rows.map(x => cmRow(x, t, big)).join('')}</div>${off}${R.length ? `<div class="two">${year('Sorties par an', -M.year.out, 'down')}${year('Rentrées par an', M.year.in, 'up')}</div>` : ''}${carousel('monthly', [['flux', fluxCard()], ['abos', aboCard()]])}${setSw('Jours ouvrés', 'workdays', S.settings.workdays, 'Une échéance un week-end ou un jour férié passe au jour ouvré suivant ; la paie supposée, au jour ouvré précédent.')}`;
}
/* changement de cet écran (data-ch) */
Object.assign(CHG, {
  workdays: el => { const n = E.copy(S); n.settings.workdays = el.checked; return commit(n, el.checked ? 'Échéances aux jours ouvrés' : 'Échéances à date fixe'); }
});
