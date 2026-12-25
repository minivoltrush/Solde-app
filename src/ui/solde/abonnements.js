/* Solde · analyse des abonnements (vue ui.view = 'abos', feuille ui.sheet = 'abo'), ouverte depuis Budget (vignette, bande) et Chaque mois.
   Seulement les abonnements, comparés entre eux : loyer, charges, assurances, crédits et ce qui dépasse 100 € par mois sont écartés d'office
   (E.aboGuess), et l'on corrige d'un toucher (r.abo).
   Dépend de : E.aboList, aboIncome, aboYear, aboCycle, aboWithout, aboInterest (calc/abonnements.js), bestLivret (epargne/projets.js),
   blE, blW (solde/bilan.js), dmy, ruleNote (solde/operations.js), l'avis de Claude (ia/abonnements.js).
   Règle : l'app calcule tout ; « Et sans… ? » est une simulation (ui.aboOff), rien n'est enregistré. Fonction optionnelle : featOn('abos').
   Dessin : le début de l'année, du 1er janvier au jour où vos rentrées auraient payé tous vos abonnements de l'année, la plus chère d'abord ;
   la bande est zoomée sur 1, 2, 3, 6 ou 12 mois pour que chaque abonnement s'y voie. Retirer un abonnement le fait disparaître et rapproche ce jour. */
function aboData() {
  const t = T(), L = E.aboList(S, t), out = E.aboOut(S, t); if (!L.length) return out.length ? { t, L, out, empty: true } : null;
  const inc = E.aboIncome(S, t), off = (ui.aboOff || []).filter(id => L.some(a => a.id === id)), y = E.parts(t).y, y0 = E.monthDay(y, 0, 1), tot = L.reduce((v, a) => v + a.year, 0);
  const full = inc > 0 ? tot / inc * 365 : 0, win = [1, 2, 3, 6, 12].map(m => E.monthDay(y + (m === 12 ? 1 : 0), m % 12, 1) - y0).find(w => w >= full * 1.25) || 365;
  return { t, L, out, inc, off, Y: E.aboYear(L, inc, off), C: E.aboCycle(S, t, L), W: E.aboWithout(S, t, off, L), tot, y0, yl: E.monthDay(y + 1, 0, 1) - y0, win };
}
const aboDate = (D, x) => dm(D.y0 + Math.min(D.yl - 1, Math.floor(x)));
/* durée en jours décimaux → texte court : « 2 jours », « 9 h » */
const aboDur = d => d >= 1.5 ? Math.round(d) + ' jours' : d >= .75 ? '1 jour' : Math.max(1, Math.round(d * 24)) + ' h';
/* deux jours de l'année : « du 18 au 20 août », « du 30 août au 2 sept. », « le 3 mars » */
const aboSpan = (D, x, y) => { const i = D.y0 + Math.floor(x), j = D.y0 + Math.min(D.yl - 1, Math.floor(y)), p = E.parts(i), q = E.parts(j); return i === j ? 'le ' + dm(i) : 'du ' + (p.m === q.m ? (p.d === 1 ? '1er' : p.d) : dm(i)) + ' au ' + dm(j); };
const aboFreq = a => (a.every > 1 ? FREQ[a.every] : 'chaque mois') + (a.next ? ', prochain le ' + dm(a.next.i) : '');
/* la bande de l'année : segments des échéances, part rendue par celles qu'on retire (hachurée verte), jour libre */
function aboYearHTML(D, small) {
  const Y = D.Y, W = D.win, pc = x => (Math.min(W, x) / W * 100).toFixed(2) + '%', hi = ui.sheet === 'abo' ? ui.form.id : null;
  const months = [...Array(12)].map((_, m) => E.monthDay(E.parts(D.t).y, m, 1) - D.y0).filter(x => x < W), weeks = W <= 62 ? [...Array(Math.floor(W / 7))].map((_, k) => (k + 1) * 7).filter(x => !months.includes(x)) : [];
  const ticks = W <= 31 ? [0, 9, 19].map(x => [x, x ? (x + 1) + ' ' + MOIS[0] : '1er ' + MOIS[0]]) : months.filter((x, m) => W <= 92 || m % 3 === 0).map(x => [x, MOIS[E.parts(D.y0 + x).m]]);
  const segs = Y.segs.map((g, k) => { const a = D.L.find(x => x.id === g.id), w = (g.to - g.from) / W * 100; return `<i class="ab-seg${k % 2 ? ' b' : ''}${hi && hi !== g.id ? ' dim' : ''}" style="left:${pc(g.from)};width:${pc(g.to - g.from)}">${!small && w > 13 ? `<span>${esc(a.label)}</span>` : ''}</i>`; }).join('');
  const gain = Y.gained > 0 ? `<i class="ab-gain" style="left:${pc(Y.free)};width:${pc(Y.gained)}"></i>` : '';
  const flag = Y.over ? '' : `<span class="ab-flag${Y.free / W < .2 ? ' l' : Y.free / W > .8 ? ' r' : ''}" style="left:${pc(Y.free)}"><b>tous payés le ${aboDate(D, Y.free)}</b></span>`;
  const mine = hi && Y.segs.find(g => g.id === hi), pin = small && mine ? `<i class="ab-pin" style="left:${pc((mine.from + mine.to) / 2)}"></i>` : '';
  return `<div class="ab-year${small ? ' sm' : ''}${pin ? ' pinned' : ''}" aria-hidden="true">${small ? pin : flag}<div class="ab-track">${weeks.map(x => `<i class="ab-mo wk" style="left:${pc(x)}"></i>`).join('')}${months.slice(1).map(x => `<i class="ab-mo" style="left:${pc(x)}"></i>`).join('')}${segs}${gain}</div>${small ? '' : `<div class="ab-mx">${ticks.map(([x, l]) => `<span style="left:${pc(x)}">${l}</span>`).join('')}</div>`}</div>`;
}
/* le cycle de paie : chaque échéance à son jour, déjà partie (grise) ou à venir (bleue), la paie aux deux bouts */
function aboCycleHTML(D) {
  const C = D.C; if (!C.items.length) return ''; const mx = Math.max(...C.items.map(o => o.a)), now = D.t - C.from, pc = x => (x / C.len * 100).toFixed(2) + '%';
  const by = {}; C.items.forEach(o => { (by[o.off] = by[o.off] || []).push(o); });
  const bars = Object.keys(by).map(Number).map(off => { const L2 = by[off], a = L2.reduce((v, o) => v + o.a, 0); return `<i class="ab-cb${off < now ? ' past' : ''}" style="left:${pc(off + .5)};height:${Math.max(6, Math.sqrt(a / mx) * 100).toFixed(1)}%" title="${esc(L2.map(o => o.label).join(', '))}"></i>`; }).join('');
  const top = C.items.slice().sort((x, y) => y.a - x.a).slice(0, 2);
  const sh = Math.round(C.earlyShare * 100);
  return blW(cdW('Au fil du cycle', 'Au fil du mois'), `<p class="bl-s">${sh >= 50 ? `<b>${sh} %</b> de ces sommes partent dans les 10 ${cdW('jours qui suivent la paie', 'premiers jours')}.` : `Ils sont répartis sur tout le ${cdW('cycle', 'mois')} : ${sh} % dans les 10 ${cdW('jours qui suivent la paie', 'premiers jours')}.`}</p>
<div class="ab-cyc" aria-hidden="true"><div class="ab-cp">${bars}<i class="ab-now" style="left:${pc(now)}"></i></div><div class="ab-cx"><span style="left:0">${cdW('paie, ', '')}${dm(C.from)}</span>${now / C.len > .2 && now / C.len < .8 ? `<span style="left:${pc(now)}" class="n">aujourd'hui</span>` : ''}<span style="right:0">${cdW('paie, ' + dm(C.from + C.len), dm(C.from + C.len - 1))}</span></div></div>
<div class="bl-sub">${top.map(o => `${esc(o.label)} le ${dm(C.from + o.off)}`).join(' · ')}</div><div class="bl-sub ab-k"><i></i>déjà prélevées <i class="f"></i>à venir</div>`);
}
/* Et sans… ? : ce que rendrait l'arrêt des échéances retirées, recalculé par le moteur */
function aboSumHTML(D) {
  if (!D.off.length) return `<div class="bl-sub" style="margin:0 0 6px">Touchez − pour retirer un abonnement : rien n'est modifié, c'est une simulation.</div>`;
  const W = D.W, names = D.off.map(id => esc(D.L.find(a => a.id === id).label)), best = bestLivret(W.year), acc = best ? (S.savings || []).find(x => x.id === best.id) : null;
  const lines = [`<b>+${blE(W.year)} par an</b>, soit ${blD(Math.round(W.perDay))} de plus chaque jour.`,
    W.rav > 0 ? `${cdW('Sur ce cycle', 'D\'ici le débit')}, votre reste à vivre gagnerait <b>${blD(W.rav)}</b>${W.dayNow ? `, soit +${blD(W.dayNow)} par jour${cdW(' d\'ici la paie', '')}` : ''}.` : cdW('Rien sur ce cycle : leur prochain prélèvement tombe après la paie.', 'Rien d\'ici le débit : leur prochain prélèvement tombe plus tard.'),
    acc && best.r > 0 ? `Versées chaque mois sur ${esc(dtLiv(acc))} (${dtRate(best.r)} %), ≈ <b>${blE(E.aboInterest(W.year, best.r))}</b> d'intérêts la première année.` : '',
    D.Y && !D.Y.over && D.Y.gained >= .5 ? `Vos rentrées les auraient payés <b>${aboDur(D.Y.gained)}</b> plus tôt, le ${aboDate(D, D.Y.free)}.` : ''].filter(Boolean);
  return `<div class="ab-sum"><div class="ab-sh">Sans ${names.length > 2 ? names.length + ' abonnements' : names.join(' et ')}</div>${lines.map(l => `<p>${l}</p>`).join('')}<button class="link" data-a="aboReset">Tout remettre</button></div>`;
}
function aboView() {
  const D = aboData(), back = backLink() + '<div class="bl-nav"><span>Vos abonnements</span></div>';
  if (!D) return `<main class="page" style="gap:0">${back}<p class="bl-lede" style="margin-top:14px">Aucun abonnement pour l'instant. Ajoutez-les dans Budget › Chaque mois (musique, vidéo, forfait, box, cloud, salle de sport…) : l'app vous montrera ce qu'ils pèsent sur une année, et ce que changerait leur absence.</p></main>`;
  /* écartées : loyer, charges, assurances… (devinées) ou choisies ; on les remet d'un toucher */
  const outRows = D.out.map(o => `<div class="ab-r"><span class="ab-m st"><span class="ab-l">${esc(o.label)}<span class="sub">${blE(o.year)} par an${o.guessed ? '' : ' · écartée par vous'}</span></span></span><button class="btn ab-in-b" data-a="aboSet" data-v="${esc(o.id)}:1" aria-label="${esc(o.label)} : c'est un abonnement">Remettre</button></div>`).join('');
  const outSec = D.out.length ? `<section class="bl-sec" id="ab-out"><details${ui.aboOutOpen ? ' open' : ''}><summary class="ab-os"><span class="bl-h" style="margin:0">Écartées de l'analyse (${D.out.length})</span><span class="mut">${D.out.slice(0, 2).map(o => esc(o.label)).join(', ')}${D.out.length > 2 ? '…' : ''}</span></summary><div class="bl-sub" style="margin:2px 0 6px">Loyer, charges, assurances, crédits et ce qui dépasse 100 € par mois ne se comparent pas à un abonnement : l'app les écarte d'office. Un abonnement parmi elles ? Remettez-le.</div><div class="ab-list">${outRows}</div></details></section>` : '';
  if (D.empty) return `<main class="page" style="gap:0">${back}<p class="bl-lede" style="margin-top:14px">Aucun abonnement repéré parmi vos échéances. Si l'une en est un, remettez-la ci-dessous.</p>${outSec.replace('<details', '<details open')}</main>`;
  const mx = D.L[0].year || 1, Y = D.Y, n = D.L.length - D.off.length, kept = D.tot - (D.W ? D.W.year : 0);
  const rows = D.L.map(a => { const off = D.off.includes(a.id); return `<div class="ab-r${off ? ' off' : ''}"><button class="ab-m" data-a="aboOpen" data-v="${esc(a.id)}"><span class="ab-l">${esc(a.label)}<span class="sub">${a.every > 1 ? FREQ[a.every] : blD(a.next ? a.next.a : a.month) + ' par mois'}${a.since != null ? ' · depuis ' + MOIS_L[E.parts(a.since).m] + ' ' + E.parts(a.since).y : ''}</span></span><span class="ab-y">${blE(a.year)}<small>par an</small></span><i class="ab-bar" style="width:${(a.year / mx * 100).toFixed(1)}%"></i></button><button class="ab-x" data-a="aboTog" data-v="${esc(a.id)}" aria-pressed="${off}" aria-label="${off ? 'Remettre' : 'Sans'} ${esc(a.label)}">${off ? '↺' : '−'}</button></div>`; }).join('');
  const zoom = { 31: 'janvier', 59: 'janvier et février', 90: 'le premier trimestre', 181: 'le premier semestre' }[D.win];
  const year = Y ? blW('Votre année', `<p class="bl-s">${Y.over ? 'Vos abonnements dépassent vos rentrées régulières de l\'année.' : `Si tout ce qui rentre dans l'année payait d'abord vos abonnements, ils seraient tous payés le <b>${aboDate(D, Y.free)}</b> : <b>${aboDur(Y.free)}</b> de vos rentrées${D.off.length ? '' : `, ${(Y.share * 100).toFixed(Y.share < .1 ? 1 : 0).replace('.', ',')} %`}.`}</p>${aboYearHTML(D)}<div class="bl-sub">${zoom ? 'Vue sur ' + zoom + ', pour que chacun se voie. ' : ''}Rentrées régulières des 12 prochains mois (paies et échéances entrantes) : ${blE(D.inc)}.</div>`) : '';
  return `<main class="page" style="gap:0">${back}
<section class="bl-hero"><div class="ab-big"><span class="num bl-big">${blE(kept)}</span><span>par an</span></div><p class="bl-lede">Soit <b>${blD(Math.round(kept / 12))} par mois</b>, ${blD(Math.round(kept / 365))} par jour, pour ${n} abonnement${n > 1 ? 's' : ''}.</p>${D.out.length ? `<button class="link ab-outl" data-a="aboOutGo">${D.out.length} échéance${D.out.length > 1 ? 's' : ''} écartée${D.out.length > 1 ? 's' : ''} : ${D.out.slice(0, 2).map(o => esc(o.label)).join(', ')}${D.out.length > 2 ? '…' : ''}</button>` : ''}</section>
${year}
${blW('Et sans… ?', aboSumHTML(D) + `<div class="ab-list">${rows}</div>`)}
${aboCycleHTML(D)}
${typeof aboAIHTML === 'function' ? aboAIHTML(D) : ''}
${outSec}
<div class="bl-sub" style="padding:14px 0 24px">Abonnements de Budget › Chaque mois en cours. Montants des 12 prochains mois, changements de prix compris.</div></main>`;
}
/* fiche d'un abonnement : ce qu'il coûte, ce qu'elle a coûté, ce que changerait son absence */
function aboSheet() {
  const D = aboData(), a = D && D.L.find(x => x.id === ui.form.id); if (!a) { ui.sheet = null; return ''; }
  const W = E.aboWithout(S, D.t, [a.id], D.L), best = bestLivret(a.year), acc = best ? (S.savings || []).find(x => x.id === best.id) : null, r = S.monthly.find(x => x.id === a.id);
  const eq = [['Par jour', blD(Math.round(a.perDay))], D.inc > 0 ? ['De vos rentrées', '≈ ' + aboDur(a.year / D.inc * 365) + ' par an'] : null, S.daily.on && S.daily.amount ? ['De votre quotidien', '≈ ' + aboDur(a.year / S.daily.amount) + ' par an'] : null, ['En 10 ans', blE(a.year * 10)]].filter(Boolean);
  /* dépense cumulée : marches des prélèvements passés, pointillé des 12 mois à venir */
  let chart = '';
  if (a.past.length) {
    const W2 = 320, H = 96, x0 = a.past[0].i, x1 = D.t + 365, X = i => ((i - x0) / (x1 - x0) * W2).toFixed(1), top = a.paid + a.year, Yv = v => (H - 4 - v / top * (H - 10)).toFixed(1);
    let cum = 0, p = `M0 ${Yv(0)}`; a.past.forEach(o => { p += `H${X(o.i)}V${Yv(cum += o.a)}`; }); p += `H${X(D.t)}`;
    const ch = a.steps.slice(1).filter(s => s.i >= x0 && s.i < D.t).map(s => { let c = 0; a.past.forEach(o => { if (o.i < s.i) c += o.a; }); return `<circle cx="${X(s.i)}" cy="${Yv(c)}" r="3.5" class="ab-pt"/>`; }).join('');
    chart = `<div class="ab-ch"><svg viewBox="0 0 ${W2} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${p}V${H}H0Z" class="ab-ar"/><path d="${p}" class="ab-ln"/><path d="M${X(D.t)} ${Yv(a.paid)}L${W2} ${Yv(top)}" class="ab-fu"/>${ch}</svg><div class="ab-cx"><span style="left:0">${MOIS[E.parts(x0).m]} ${E.parts(x0).y}</span>${X(D.t) / W2 > .32 && X(D.t) / W2 < .72 ? `<span style="left:${X(D.t) / W2 * 100}%" class="n">aujourd'hui</span>` : ''}<span style="right:0">dans un an</span></div></div>`;
  }
  const L2 = E.amtLog(r || {}), price = L2.length > 1 ? L2.slice(1).map((e, k) => `${money(-L2[k].a)} → <b>${money(-e.a)}</b> ${e.i > D.t ? 'à partir du' : 'le'} ${dmy(e.i)} (${(-e.a > -L2[k].a ? '+' : '−') + Math.round(Math.abs(e.a / L2[k].a - 1) * 100)} %)`).join('<br>') : '';
  const sans = [`<b>+${blE(a.year)} par an</b> pour vous, soit ${blD(Math.round(a.perDay))} par jour.`,
    W.rav > 0 ? `${cdW('Sur ce cycle', 'D\'ici le débit')} : <b>+${blD(W.rav)}</b> de reste à vivre${a.next ? `, le prélèvement du ${dm(a.next.i)} en moins` : ''}.` : `Rien ${cdW('sur ce cycle', 'd\'ici le débit')} : ${a.next ? 'la prochaine tombe le ' + dm(a.next.i) + cdW(', après la paie', '') : 'plus d\'échéance ' + cdW('avant la paie', 'avant lui')}.`,
    acc && best.r > 0 ? `Versé chaque mois sur ${esc(dtLiv(acc))} (${dtRate(best.r)} %), ≈ ${blE(E.aboInterest(a.year, best.r))} d'intérêts la première année.` : ''].filter(Boolean);
  return head(esc(a.label)) + `<div class="ab-big sh"><span class="num">${blE(a.year)}</span><span>par an</span></div><div class="mut" style="margin-top:-4px">${a.every > 1 ? money(a.next ? a.next.a : 0) + ' ' + FREQ[a.every] : money(a.next ? a.next.a : a.month) + ' chaque mois'}${a.next ? ' · prochain le ' + dm(a.next.i) : ''}</div>
<div class="ab-eq">${eq.map(([k, v]) => `<div><span class="ab-k2">${k}</span><strong>${v}</strong></div>`).join('')}</div>
${D.Y ? (g => `<div class="ab-in"><div class="ab-k2">Sa place dans votre année</div>${aboYearHTML(D, true)}${g ? `<p class="ab-p">Vos rentrées la paient en <b>${aboDur(g.to - g.from)}</b> : ${aboSpan(D, g.from, g.to)}, si les échéances passaient avant tout, de la plus chère à la moins chère.</p>` : ''}</div>`)(D.Y.segs.find(g => g.id === a.id)) : ''}
<div class="ab-in"><div class="ab-k2">Depuis le début</div><p class="ab-p">${a.n ? `<b>${blD(a.paid)}</b> payés depuis le ${dmy(a.since)}, en ${a.n} prélèvement${a.n > 1 ? 's' : ''}.` : `Pas encore prélevée depuis que Solde suit vos comptes, le ${dmy(a.known)}.`}</p>${chart}${price ? `<p class="ab-p mut">${price}</p>` : ''}</div>
<div class="ab-in"><div class="ab-k2">Sans lui</div>${sans.map(l => `<p class="ab-p">${l}</p>`).join('')}</div>
<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><button class="btn" data-a="aboStop" data-v="${esc(a.id)}">Arrêter…</button><button class="btn pri" data-a="aboEdit" data-v="${esc(a.id)}">Modifier</button></div>
<button class="link" data-a="aboSet" data-v="${esc(a.id)}:0" style="align-self:flex-start">Ce n'est pas un abonnement</button>`;
}
/* entrée, en tête de Budget › Chaque mois : le total, la bande de l'année en petit, le jour libre */
function aboCard() {
  if (!featOn('abos')) return ''; const D = aboData(); if (!D || D.empty) return '';
  return `<button class="dt-card ab-card" data-a="aboGo"><span class="grow"><span class="dt-k">Vos abonnements</span><strong>${blE(D.tot)} par an</strong><span class="sub">${D.L.length} abonnement${D.L.length > 1 ? 's' : ''}, ${blD(Math.round(D.tot / 12))} par mois · ce que changerait leur absence</span>${D.Y ? aboYearHTML(D, true) : ''}</span><span class="mut" aria-hidden="true">›</span></button>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  aboGo: () => { ui.view = 'abos'; ui.tab = 'home'; ui.sheet = null; ui.aboOff = []; window.scrollTo(0, 0); },
  aboTog: v => { const o = ui.aboOff = (ui.aboOff || []).slice(), k = o.indexOf(v); if (k < 0) o.push(v); else o.splice(k, 1); },
  aboReset: () => { ui.aboOff = []; },
  aboOpen: v => { ui.form = Object.assign(nf(), { id: v }); ui.sheet = 'abo'; },
  aboEdit: v => { A.editRule(v); },
  /* abonnement ou pas, d'un toucher (r.abo) */
  aboSet: v => { const [id, on] = String(v).split(':'), n = E.copy(S), r = n.monthly.find(x => x.id === id); if (!r) return; r.abo = on === '1'; ui.aboOff = (ui.aboOff || []).filter(x => x !== id); if (ui.sheet === 'abo') ui.sheet = null; commit(n, r.label + (r.abo ? ' : compté comme abonnement' : ' : écarté de l\'analyse')); return true; },
  aboOutGo: () => { ui.aboOutOpen = true; render(); const el = document.getElementById('ab-out'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return true; },
  aboStop: v => { A.editRule(v); ui.form.act = 'stop'; }
});
