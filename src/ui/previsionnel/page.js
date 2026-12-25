/* Prévisionnel · page Budget › Prévisionnel : à recevoir, à débiter, voyages, avec la règle du prévisionnel.
   Dépend de : previsionnel/recevoir.js, debiter.js, voyages.js, courbe.js (la courbe en tête). */
/* sous-page Budget › Prévisionnel (à recevoir, à débiter, voyages) */
function pageTrips() {
  const P = rvPend().slice().sort((a, b) => rvLate(b) - rvLate(a) || (a.dueI == null) - (b.dueI == null) || (a.dueI || 0) - (b.dueI || 0)), G = (S.recv || []).filter(r => r.got).sort((a, b) => b.got.i - a.got.i), rt = rvTot(), TR = (S.trips || []).slice().sort((a, b) => b.start - a.start);
    const rvRow = r => `<button class="row rv-row" data-a="openRecv" data-v="${esc(r.id)}"><span class="grow">${esc(r.name)}<span class="sub${rvLate(r) ? ' rv-late' : ''}">${r.got ? 'Reçue le ' + dm(r.got.i) : (rvLate(r) ? 'En retard · ' : '') + rvDueTxt(r)}${r.bank && !r.got ? ' · ' + esc(r.bank) : ''}</span></span><span class="rv-amt${r.got ? ' got' : ''}">${r.got ? '+' + money(r.got.a) : rvAmt(r)}<span class="sub">${r.got ? 'reçue' : r.mode === 'sure' ? 'montant sûr' : r.mode === 'about' ? 'environ' : 'fourchette'}</span></span></button>`;
    const top = featOn('frise') ? pvCourbe() : '', fz = featOn('frise') && pvFrise();
    if (fz) return top + `<div${top ? ' class="pv-fz"' : ''}>${fz}</div>` + pvRest(G);
    return `${top}${'<div class="pv-rule"><span>Ce qui doit sortir est mis de côté tout de suite.</span><span>Ce qui doit rentrer ne compte qu\'une fois arrivé.</span></div>'}
<section><div class="pv-h"><h2>À recevoir</h2><button class="btn" data-a="newRecv">Ajouter</button></div>${P.length ? `<div class="pv-tot"><span class="num">${rt.approx ? '≈ ' : ''}${money(rt.v)}</span><span class="mut">${rt.n} somme${rt.n > 1 ? 's' : ''} attendue${rt.n > 1 ? 's' : ''}${rt.late ? ' · ' + rt.late + ' en retard' : ''} · hors reste à vivre</span></div><div>${P.map(rvRow).join('')}</div>` : '<div class="pv-empty">Un remboursement, une prime décalée : une somme due, sans date ni montant exacts. Elle ne compte qu\'une fois arrivée ; quand votre solde monte sans raison, l\'app vous demande si c\'était elle.</div>'}${G.length ? `<details class="pv-got"><summary>Reçues (${G.length})</summary>${G.map(rvRow).join('')}</details>` : ''}</section>
${(() => { const L = pdPend().slice().sort((a, b) => a.i - b.i), D = (S.pend || []).filter(x => x.done).sort((a, b) => b.done.i - a.done.i).slice(0, 10), row = x => `<button class="row rv-row" data-a="openPend" data-v="${esc(x.id)}"><span class="grow">${esc(x.name)}<span class="sub">${x.done ? 'Débitée le ' + dm(x.done.i) : 'Payée le ' + dm(x.i)}${x.bank && !x.done ? ' · ' + esc(x.bank) : ''}</span></span><span class="rv-amt">−${money(x.a)}</span></button>`;
  return `<section><div class="pv-h"><h2>À débiter</h2><button class="btn" data-a="newPend">Ajouter</button></div>${L.length ? `<div class="pv-tot"><span class="num">−${money(pdTot())}</span><span class="mut">${L.length} dépense${L.length > 1 ? 's' : ''} pas encore prélevée${L.length > 1 ? 's' : ''} · ${(S.settings.mix || {}).pd ? 'déduite' + (L.length > 1 ? 's' : '') + ' du' : 'hors'} reste à vivre</span></div><div>${L.map(row).join('')}</div>` : '<div class="pv-empty">Une dépense déjà faite mais pas encore sur le compte : carte à débit différé, chèque pas encaissé. Simple rappel : elle comptera quand elle sera débitée.</div>'}${D.length ? `<details class="pv-got"><summary>Débitées (${D.length})</summary>${D.map(row).join('')}</details>` : ''}</section>`; })()}
<section><div class="pv-h"><h2>Voyages et projets</h2><button class="btn" data-a="newTrip">Ajouter</button></div>${TR.length ? `<div>${TR.map(tr => `<button class="row" data-a="openTrip" data-v="${esc(tr.id)}"><span class="grow">${tripIco(tr)} ${esc(tr.name)}<span class="sub">du ${dm(tr.start)} au ${dm(tr.end)} ${E.parts(tr.end).y}</span></span><span style="text-align:right">${money(tr.budget)}<span class="sub">reste ${money(E.tripRest(S, tr, T()))}</span></span></button>`).join('')}</div>` : '<div class="pv-empty">Un budget réservé pour un séjour, Noël, une fête. En voyage, il remplace le quotidien ; chez vous, le quotidien continue à côté. Ou sur mesure.</div>'}</section>${wiPrev()}`;
}
/* La règle du prévisionnel en frise : chaque somme en attente à sa date, et le moment où elle compte.
   Un voyage est mis de côté tout de suite : flèche vers aujourd'hui, ou vers la paie qui ouvre son cycle (E.tripReserve).
   Une somme à recevoir ne compte qu'à son arrivée : rond en pointillés à son échéance (aujourd'hui si elle est dépassée, à la fin sans échéance).
   Une envie se place le jour où l'achat devient possible (la paie de ce jour-là est montrée), ou à la fin si ce n'est pas d'ici un an.
   À débiter : simple rappel, hors calcul, une ligne par dépense sous celle d'aujourd'hui. Lignes de hauteur fixe : le dessin (rail, ronds, flèches) se cale dessus. */
function pvFrise() {
  const t = T(), WI = wiNow(), R = rvPend(), PD = pdPend(), TR = (S.trips || []).filter(tr => tr.end >= t);
  if (!R.length && !TR.length && !PD.length && !WI.length) return '';
  const s = E.summary(S, t), it = [{ k: 'now', i: t, o: 0 }], END = 1e9, HL = {}; E.ravSteps(S, t).ops.forEach(e => { if (e.kind === 'voyage') HL[e.trip] = -e.amount; });
  const res = Object.values(HL).reduce((a, v) => a + v, 0);
  PD.slice().sort((a, b) => a.i - b.i).forEach(p => it.push({ k: 'pd', p, i: t, o: 1 }));
  R.forEach(r => it.push({ k: 'rv', r, i: r.dueI == null ? END : Math.max(r.dueI, t), o: 2, late: rvLate(r) }));
  TR.forEach(tr => it.push({ k: 'trip', tr, i: Math.max(tr.start, t), o: 3, res: E.tripReserve(S, tr, t) }));
  WI.forEach(w => it.push({ k: 'wi', w, i: w.due == null ? END : w.due, o: 4 }));
  /* carte à débit différé : un voyage est mis de côté le jour où s'ouvre le débit qui le paiera (cd), pas à la paie */
  const np = (s.card ? E.paydays(S, t + 40).find(p => p.i > t) : s.pay).i;
  new Set([np, ...WI.map(e => e.due).filter(i => i > t), ...it.filter(x => x.k === 'trip' && x.res > t).map(x => x.res)]).forEach(i => it.push({ k: 'pay', i, o: -1, cd: !!s.card && i !== np }));
  it.sort((a, b) => a.i - b.i || a.o - b.o);
  const H = { now: 78, pd: 58, rv: 58, trip: 58, wi: 58, pay: 36 }; let y = 0;
  it.forEach(x => { x.h = H[x.k]; x.y = y + x.h / 2; y += x.h; });
  /* deuxième ligne : à gauche la date ou l'échéance (coupée si besoin), à droite comment la somme compte (jamais coupé) */
  const st = x => `style="height:${x.h}px"`, sub = (l, r, c) => `<div class="s"><span>${l}</span><b${c ? ` class="${c}"` : ''}>${r}</b></div>`;
  const due = r => { if (r.due === 'none' || r.dueI == null) return 'sans échéance'; const p = E.parts(r.dueI); return 'd\'ici fin ' + (r.due === 'year' ? p.y : MOIS[p.m] + (p.y !== E.parts(t).y ? ' ' + p.y : '')); };
  const span = (a, b) => { const p = E.parts(a), q = E.parts(b); return (p.m === q.m && p.y === q.y ? (p.d === 1 ? '1er' : p.d) : dm(a)) + ' → ' + dm(b); };
  const pdIn = !!(S.settings.mix || {}).pd, row = x => {
    if (x.k === 'now') { const c = featOn('cascade'), tag = c ? 'button' : 'div';
      return `<${tag} class="fz-r fz-now"${c ? ' data-a="ravOpen" aria-label="Reste à vivre : voir le calcul"' : ''} ${st(x)}><span class="fz-t">Aujourd'hui · reste à vivre</span><div class="l"><span class="num">${money(ravNow(s).v)}</span>${c ? '<span class="fz-how">Le calcul<i aria-hidden="true">›</i></span>' : ''}</div><div class="s"><span>${res && s.res ? `voyages ${money(res)}, envies ${money(s.res)} déjà déduits` : s.res ? 'envies, déjà déduit : ' + money(s.res) : res ? 'voyages et projets déjà déduits : ' + money(res) : s.card ? 'jusqu\'au ' + dm(s.last) : 'jusqu\'à la paie du ' + dm(s.pay.i)}</span></div></${tag}>`; }
    if (x.k === 'pay') return `<div class="fz-r fz-pay" ${st(x)}><span>${x.cd ? 'Débit suivant de la carte' : 'Paie'} · ${dm(x.i)}</span></div>`;
    if (x.k === 'pd') return `<button class="fz-r fz-pd" data-a="openPend" data-v="${esc(x.p.id)}" ${st(x)}><div class="l"><span>${esc(x.p.name)}</span><span>−${money(x.p.a)}</span></div>${sub('payée le ' + dm(x.p.i), pdIn ? 'déduit du reste à vivre' : 'rappel, non déduit', 'rap')}</button>`;
    if (x.k === 'rv') return `<button class="fz-r" data-a="openRecv" data-v="${esc(x.r.id)}" ${st(x)}><div class="l"><span>${esc(x.r.name)}</span><span class="g">${rvAmt(x.r)}</span></div>${sub((x.late ? '<em>En retard</em> · ' : '') + due(x.r), 'ajouté à son arrivée', 'g')}</button>`;
    if (x.k === 'wi') { const z = wiFz(x.w), e = x.w.e; return `<button class="fz-r" data-a="wiOpen" data-v="${esc(e.id)}" ${st(x)}><div class="l"><span>${wiIco(e)} ${esc(e.name)}</span><span>−${money(e.a)}</span></div>${sub('envie, ' + z.l, z.r, z.on ? '' : 'rap')}</button>`; }
    /* v : ce que le reste à vivre retient, plus que le reste du budget s'il ne couvre pas la vie à venir */
    const tr = x.tr, on = tr.start <= t, R = E.tripRun(S, tr, t), h = HL[tr.id] || 0, v = h || (x.res > t ? R.held : R.rest);
    return `<button class="fz-r" data-a="openTrip" data-v="${esc(tr.id)}" ${st(x)}><div class="l"><span>${tripIco(tr)} ${esc(tr.name)}</span><span>${v > 0 ? '−' : ''}${money(v)}</span></div>${sub(on ? 'en cours → ' + dm(tr.end) : span(tr.start, tr.end), x.res > t ? cdW('déduit à la paie', 'déduit le ' + dm(x.res)) : !h ? (R.rest > 0 ? 'plus retenu' : 'budget dépensé') : !on ? 'déduit dès aujourd\'hui' : h > R.rest ? 'vie à venir déduite' : 'reste déduit')}</button>`;
  };
  /* dessin : rail (pointillé vers les sommes sans échéance), ronds, flèches des voyages dans la gouttière */
  const rx = 36, last = it[it.length - 1], lastD = it.filter(x => x.i < END).pop();
  let g = `<line class="rl" x1="${rx}" y1="${it[0].y}" x2="${rx}" y2="${lastD.y}"/>` + (lastD !== last ? `<line class="rl dot" x1="${rx}" y1="${lastD.y}" x2="${rx}" y2="${last.y}"/>` : ''), n = 0;
  it.forEach(x => { if (x.k !== 'trip' || x.tr.start <= t) return; const to = x.res > t ? it.find(z => z.k === 'pay' && z.i === x.res) : it[0]; if (!to || to.y >= x.y - 1) return;
    const gx = rx - 20 - 6 * (n++ % 3); g += `<path class="ar" d="M${rx - 7} ${x.y}C${gx} ${x.y} ${gx} ${to.y} ${rx - 13} ${to.y}"/><path class="ah" d="M${rx - 8} ${to.y}l-6 -3.6v7.2z"/>`; });
  g += it.map(x => x.k === 'pay' ? `<rect class="n-pay" x="${rx - 7}" y="${x.y - 1.25}" width="14" height="2.5" rx="1.25"/>` : `<circle class="n-${x.k}${x.late ? ' late' : ''}" cx="${rx}" cy="${x.y}" r="${x.k === 'pd' ? 4 : x.k === 'now' ? 6 : 5}"/>`).join('');
  const key = (svg, txt) => `<span><svg width="22" height="14" viewBox="0 0 22 14" aria-hidden="true">${svg}</svg><span>${txt}</span></span>`;
  const out = TR.some(tr => tr.start > t), inn = R.length;
  return `<div class="fz-h">Ce qui compte, et quand</div><div class="fz"><svg height="${y}" viewBox="0 0 46 ${y}" aria-hidden="true">${g}</svg>${it.map(row).join('')}</div>
<div class="fz-k">${out ? key('<path d="M16 12C5 12 5 4 12 4" fill="none" stroke="#2236D9" stroke-width="1.5"/><path d="M18 4l-6 -3.2v6.4z" fill="#2236D9"/>', '<b>Sortie prévue</b> déduite tout de suite') : ''}${inn ? key('<circle cx="11" cy="7" r="5" fill="none" stroke="#0F7A36" stroke-width="1.5" stroke-dasharray="2.2 1.8"/>', '<b>Rentrée attendue</b> ajoutée seulement à son arrivée') : ''}${PD.length ? key('<circle cx="11" cy="7" r="4" fill="#B9BBC2"/>', '<b>Déjà payé</b> pas encore débité : rappel') : ''}</div>`;
}
/* Sous la frise : elle liste déjà tout ce qui est en attente. Restent l'ajout, en une rangée, et ce qui est terminé, replié. */
function pvRest(G) {
  const t = T(), D = (S.pend || []).filter(x => x.done).sort((a, b) => b.done.i - a.done.i).slice(0, 10), V = (S.trips || []).filter(tr => tr.end < t).sort((a, b) => b.start - a.start), WP = wiOn() ? ((S.envies || {}).past || []).slice().reverse().slice(0, 10) : [];
  const r = (a, v, n, s, m) => `<button class="row rv-row" data-a="${a}" data-v="${v}"><span class="grow">${n}<span class="sub">${s}</span></span><span class="rv-amt">${m}</span></button>`;
  const fold = (l, L) => L.length ? `<details class="pv-got"><summary>${l} (${L.length})</summary>${L.join('')}</details>` : '';
  /* un projet terminé mène à son récap : le dernier mois en clair, les plus anciens repliés */
  const trip = tr => { const R = E.tripRun(S, tr, t); return r('openTrip', tr.id, tripIco(tr) + ' ' + esc(tr.name), 'du ' + dm(tr.start) + ' au ' + dm(tr.end) + ' ' + E.parts(tr.end).y, `${money(E.tripCost(R))}<span class="sub">sur ${money(tr.budget)}</span>`); }, near = V.filter(tr => tr.end >= t - 31);
  return `<section><div class="fz-h">Ajouter</div><div class="pv-add"><button class="btn" data-a="newRecv">+ À recevoir</button><button class="btn" data-a="newPend">+ Déjà payé</button><button class="btn" data-a="newTrip">+ Voyage, projet</button>${wiOn() ? '<button class="btn" data-a="wiNew">+ Envie</button>' : ''}</div></section>
${G.length || D.length || V.length || WP.length ? `<section><div class="fz-h">Terminé</div>${near.map(trip).join('')}${fold('Reçues', G.map(x => r('openRecv', x.id, esc(x.name), 'Reçue le ' + dm(x.got.i), '+' + money(x.got.a))))}${fold('Débitées', D.map(x => r('openPend', x.id, esc(x.name), 'Débitée le ' + dm(x.done.i), '−' + money(x.a))))}${fold('Voyages et projets', V.filter(tr => !near.includes(tr)).map(trip))}${fold('Envies achetées', WP.map(e => `<div class="row rv-row"><span class="grow">${wiIco(e)} ${esc(e.name)}<span class="sub">Achetée le ${dm(e.i)}</span></span><span class="rv-amt">−${money(e.paid)}</span></div>`))}</section>` : ''}`;
}
