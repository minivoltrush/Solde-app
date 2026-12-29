/* Solde · écran d'accueil : reste à vivre, courbe en marches, par jour, liens, « À venir » ; chiffre vivant ; lecture au doigt de la courbe.
   Dépend de : E.summary, E.ops (calc/engine.js), semaine (solde/semaine.js), historique (hChain), à recevoir (rvAsk). Avec une carte à débit différé
   (cdOn) : les mêmes blocs, sur la période de ses achats (s.x1, s.x2, s.last ; carte/carte.js).
   Règle : le reste à vivre et le par jour viennent du moteur ; l'écran n'ajoute aucun montant. */
/* fenêtre de la courbe : la période choisie, décalée de ui.pan jours (deux doigts), entre la première saisie connue et PAN_MAX jours après
   la fin de la période */
const PAN_MAX = 150;
function chartWin(s) {
  const first = S.history.length ? S.history[0].i : S.anchor, a0 = Math.max(first, ui.range === 'cycle' ? s.today - 10 : s.today - 30), a1 = ui.range === 'cycle' ? s.x1 : s.x2;
  const min = Math.min(0, first - a0), pan = Math.max(min, Math.min(PAN_MAX, ui.pan || 0));
  return { x0: a0 + pan, x1: a1 + pan, pan, min };
}
function chartHTML(s) {
  const a = S.anchor, t = s.today;
  const { x0, x1, pan } = chartWin(s), PJ = x1 > s.x2 ? E.project(S, x1, T()) : s.P;
  const P = PJ.v;
  const past = i => { let v = null; for (const h of S.history) { if (h.i <= i) v = h.v; else break; } return v; };
  const val = i => i >= a ? P[i] : past(i);
  const gh = S.settings.ghost && !s.card ? ghostOf(t, a) : null, gv = i => gh && i >= gh.c0 && val(i) != null ? val(i) - gh.at(i) : null;
  /* cône d'incertitude (option) : autour du solde prévu, là où il sera 9 fois sur 10, d'après la dispersion des écarts (hSpread, hCone) */
  const sp = S.settings.cone && !s.card ? hSpread() : null, cone = i => sp && i > a && val(i) != null ? hCone(sp, val(i), i - a) : null;
  const vals = [0]; for (let i = x0; i <= x1; i++) { const v = val(i); if (v != null) vals.push(v); const g = gv(i); if (g != null) vals.push(g); const c = cone(i); if (c) vals.push(c.lo, c.hi); }
  const top = cropTop({ x0, val, pay: s.pay, pan }), mn = Math.min(...vals), mx = top || Math.max(...vals) * 1.05 || 1, W = 390, H = 210;
  const X = i => (i - x0) / (x1 - x0 + 1) * W, Y = v => H - 6 - (v - mn) / (mx - mn) * (H - 60);
  const steps = (u, w, f) => { let d = ''; for (let i = u; i <= w; i++) { const v = (f || val)(i); if (v == null) continue; d += (d ? 'V' : 'M' + X(i).toFixed(1) + ' ') + Y(v).toFixed(1) + 'H' + X(i + 1).toFixed(1); } return d; };
  const area = (u, w) => { if (w < u) return ''; const d = steps(u, w); return d ? d + 'V' + H + 'H' + X(u).toFixed(1) + 'Z' : ''; };
  /* la bande : bord haut en marches de gauche à droite, bord bas en retour ; elle part du dernier solde saisi */
  const coneD = sp ? (() => { const u = Math.max(x0, a + 1), D = []; for (let i = u; i <= x1; i++) { const c = cone(i); if (c) D.push([i, c]); } if (!D.length) return null;
    const edge = k => D.map(([i, c], j) => (j ? 'V' : 'M' + X(i).toFixed(1) + ' ') + Y(c[k]).toFixed(1) + 'H' + X(i + 1).toFixed(1)).join(''), lo = edge('lo');
    const back = D.slice().reverse().map(([i, c]) => 'H' + X(i + 1).toFixed(1) + 'V' + Y(c.lo).toFixed(1) + 'H' + X(i).toFixed(1)).join('');
    return { hi: edge('hi'), lo, band: edge('hi') + back + 'Z' }; })() : null;
  /* bulle : le jour lu, sinon le point bas du cycle ; courbe décalée : le point bas de ce qu'on voit */
  const lowIn = () => { let k = null; for (let i = x0; i <= x1; i++) if (val(i) != null && (k == null || val(i) < val(k))) k = i; return k == null ? x0 : k; };
  const low = pan ? lowIn() : s.low.i, shown = ui.hover != null && ui.hover >= x0 && ui.hover <= x1 ? ui.hover : (low >= x0 ? low : t);
  const sv = val(shown), cx = (X(shown) + X(shown + 1)) / 2, pct = cx / W * 100;
  const day = shown > a ? (PJ.byDay[shown] || []) : [];
  /* options de la courbe (Réglages › Fonctions optionnelles) : séparation des semaines, budget de chaque semaine. Le budget s'écrit dans le bleu ;
     trop mince pour le contenir, il passe juste au-dessus de la courbe ; sur une marche haute, il se tait plutôt que d'être barré. */
  const wkAt = c => { const E1 = []; for (let i = Math.floor(x0 + (c - 17) / W * (x1 - x0 + 1)); i <= x0 + (c + 17) / W * (x1 - x0 + 1); i++) { const v = i < x0 || i > x1 ? null : val(i); if (v != null) E1.push(H - Y(v)); } if (!E1.length) return null; const lo = Math.min(...E1), hi = Math.max(...E1); return lo >= 27 ? 0 : hi - lo > 26 ? null : Math.round(hi + 4); };
  const wAmt = S.settings.wkAmt !== false && S.daily && S.daily.on, wk = wAmt || S.settings.wkSep ? (() => { const L = [], M = [], cm = weekMon(t); for (let m = weekMon(x0); m <= x1; m += 7) { const u = Math.max(m, x0), w = Math.min(m + 6, x1), px = (X(w + 1) - X(u)) / W * 390; if (m > x0 && S.settings.wkSep) M.push(X(m).toFixed(1)); const c = (X(u) + X(w + 1)) / 2, k = wAmt && px >= 40 ? wkAt(c) : null; if (k != null) L.push(`<span class="wk-b${m === cm ? ' on' : ''}${k ? ' up' : ''}" style="left:${(c / W * 100).toFixed(2)}%${k ? ';bottom:' + k + 'px' : ''}">${S.settings.hidden ? '••' : Math.round(weekBudget(m) / 100) + ' €'}</span>`); } return { M, L: L.join('') }; })() : null;
  /* option « Accueil détaillé » (solde/courbe.js) : noms des marches, paie hors cadre ; ancienne courbe, juste après un changement */
  const rest = low >= x0 ? low : t, rl = Math.max(6, Math.min(244, (X(rest) + X(rest + 1)) / 2 - 70)), sn = S.settings.names || top ? stepNames({ a, x0, x1, X, Y, val, byDay: PJ.byDay, k: (H - 60) / (mx - mn), lens: [rl - 4, rl + 144], names: S.settings.names, pay: top ? s.pay : null }) : '';
  const mv0 = ui.mv && !pan ? steps(Math.max(x0, t), x1, i => mvVal(ui.mv, i)) : '', mv = mv0 === steps(Math.max(x0, t), x1) ? '' : mv0;
  const ex = s.card ? cdExpAt(PJ, shown) : 0, tip = ui.hover == null ? 'Un doigt lit un jour, deux font défiler.' : day.length || ex ? day.map(e => e.label + ' ' + signed(e.amount)).concat(ex ? 'achats attendus sur la carte ' + signed(-ex) : []).join(', ') : 'Aucune opération prévue.';
  return `<div class="chart bleed" id="chart" data-x0="${x0}" data-x1="${x1}">
<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${H}px" role="img" aria-label="Solde du ${dm(x0)} au ${dm(x1)}"><defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" style="fill:var(--cyc,#2236D9)"/><rect width="2" height="6" style="fill:var(--cyc2,#5566E4)"/></pattern>${(wk && wk.M.length) || coneD || mv ? `<clipPath id="c-in"><path d="${area(x0, x1)}"/></clipPath>` : ''}</defs>
${coneD ? `<path d="${coneD.band}" fill="#2236D9" fill-opacity=".1"/><path d="${coneD.hi}" fill="none" stroke="#2236D9" stroke-opacity=".4" stroke-width="1" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>` : ''}
${wk ? wk.M.map(x => `<path d="M${x} 0V${H}" stroke="#101114" stroke-opacity=".2" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/>`).join('') : ''}
<path d="${area(x0, Math.min(a, x1))}" style="fill:var(--cyc,#2236D9)"/><path d="${area(Math.max(x0, a + 1), x1)}" fill="url(#hatch)"/>
${gh ? `<path d="${steps(Math.max(x0, gh.c0), x1, gv)}" fill="none" stroke="#101114" stroke-opacity=".55" stroke-width="1.6" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>` : ''}
<path d="${steps(x0, x1)}" fill="none" stroke="#101114" stroke-width="2" vector-effect="non-scaling-stroke"/>${mv ? mvPath(mv) : ''}${top ? cropCut(X(s.pay.i)) : ''}
${coneD ? `<g clip-path="url(#c-in)"><path d="${coneD.band}" fill="#fff" fill-opacity=".2"/><path d="${coneD.lo}" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="1" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/><path d="${coneD.hi}" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="1" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/></g>` : ''}
${wk && wk.M.length ? `<g clip-path="url(#c-in)">${wk.M.map(x => `<path d="M${x} 0V${H}" stroke="#fff" stroke-opacity=".6" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/>`).join('')}</g>` : ''}
<path d="M0 ${Y(0).toFixed(1)}H${W}" stroke="#fff" stroke-opacity=".6" stroke-dasharray="2 4" vector-effect="non-scaling-stroke"/>
<path d="M${cx.toFixed(1)} ${sv == null ? H : Y(sv).toFixed(1)}V${H}" stroke="#fff" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>
${wk ? wk.L : ''}${sn}${sv == null ? '' : `<span class="mark" style="left:${pct.toFixed(2)}%;top:${((top ? Math.max(76, Y(sv)) : Y(sv)) / H * 100).toFixed(2)}%"></span>`}
<div class="lens glass" style="left:clamp(6px,calc(${pct.toFixed(2)}% - 70px),calc(100% - 146px))"><div style="font-size:11.5px;font-weight:600">${dm(shown)}, ${shown === low && ui.hover == null ? 'point bas' : shown > a ? 'prévu' : 'saisi'}</div><div class="num" style="font-size:24px">${sv == null ? '–' : money(sv)}</div>${gh && shown >= gh.c0 ? ghostTag(gh.at(shown)) : ''}${cone(shown) ? coneTag(cone(shown)) : ''}</div></div>
<div class="bleed blue" style="padding:6px 18px 0"><div class="mut c-ax"><span>${pan ? dmy(x0) : dm(x0)}</span>${pan ? `<button class="c-now" data-a="panNow">${pan > 0 ? '‹ ' : ''}Aujourd'hui${pan < 0 ? ' ›' : ''}</button>` : ''}<span>${pan ? dmy(x1) : dm(x1)}</span></div><div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-top:6px;min-height:18px"><span class="mut" aria-live="polite">${esc(tip)}</span><button class="wif-link" data-a="wifOpen">Et si… ?</button></div></div>`;
}

/* Fantôme (option) : vous, si chaque jour depuis la paie avait coûté exactement le montant prévu. Écart cumulé des saisies (hGhost, calc/history.js) ;
   après la dernière saisie, l'écart reste celui du jour. Rien s'il n'y a pas encore de saisie dans le cycle. */
function ghostOf(t, a) {
  const c0 = E.lastPay(S, t), G = hGhost(c0); if (!G.length) return null;
  return { c0, at: i => { if (i > a) return G[G.length - 1].v; let v = 0; for (const g of G) { if (g.i <= i) v = g.v; else break; } return v; } };
}
const ghostTag = v => `<div class="gh-tag"><i aria-hidden="true"></i>${Math.abs(v) <= 1000 ? 'à égalité' : `<span class="${v > 0 ? 'up' : 'down'}">${S.settings.hidden ? '••' : fmt(Math.abs(Math.round(v / 100) * 100)).replace(',00', '')}</span> ${v > 0 ? 'd\'avance' : 'de retard'}`}</div>`;
const coneTag = c => { const e = v => S.settings.hidden ? '••' : fmt(Math.round(v / 100) * 100).replace(/,00\s?€$/, ''); return `<div class="cn-tag" title="9 fois sur 10, d'après vos écarts passés"><i aria-hidden="true"></i>${e(c.lo)} – ${e(c.hi)} €</div>`; };
/* Par jour : le prévu (selon le jour : la moyenne des jours qui restent, E.dayMean), votre rythme réel et le possible sur une même règle. Rien sans dépense du quotidien, ou s'il ne reste rien par jour.
   Le plein va jusqu'au prévu ; au-delà du possible, le prévu est hachuré : il ne tient pas jusqu'à la paie. Les deux étiquettes du haut gardent
   288 px à elles deux : proches, elles ne se chevauchent pas. */
const paceLine = (P, own, tr) => `<button class="pace" data-a="paceOpen"><span class="grow">${own ? `À votre rythme réel (${S.settings.hidden ? '••' : fmt(P.v)}/jour, sur ${P.n}\u00a0j)` : tr ? 'Hors projets' : 'À ce rythme'}, il restera <b${P.proj < 0 ? ' class="neg"' : ''}>${S.settings.hidden ? '••' : eur0(P.proj)}</b> ${cdW('la veille de paie', 'après le débit')}</span><span aria-hidden="true">›</span></button>`;
/* le même rythme, voyages et projets compris (X : paceTrips) */
const paceAll = (P, X) => Math.max(0, P.vd + X.v - P.v);
/* Le rythme réel (la période choisie, 21 jours au départ, realPace) ne compte ni voyage ni projet ; P.n, les jours vraiment comptés, est écrit à côté. X (paceTrips, null sans dépense de projet sur ces jours) : toucher la règle montre aussi le rythme avec eux,
   un second repère, creux, et ce que chaque projet a coûté ; rien n'est gardé, l'accueil rouvre sans eux (ui.drT, remis à zéro par A.tab) et « il
   restera » n'en tient jamais compte. an : la règle vient d'être touchée, les traits glissent de l'ancienne échelle à la nouvelle. */
function dayRule(can, P, all, plan, X) {
  if (!S.daily.on || !(S.daily.amount > 0) || !(can > 0)) return ''; if (!P) X = null; const op = !!X && !!ui.drT, an = X && ui.drAn; ui.drAn = false;
  const vt = X ? paceAll(P, X) : 0, M0 = Math.max(plan, can, P ? P.vd : 0), M1 = Math.max(M0, vt), M = op ? M1 : M0, W = op ? M0 : M1, x = v => (v / M * 100).toFixed(2), H = v => S.settings.hidden ? '••' : fmt(v).replace(',00', '');
  const o = v => an ? `;--o:${(v / W * 100).toFixed(2)}%` : '', g = an ? ' go' : '', L = [['budget prévu', plan], ['à ne pas dépasser', can]].sort((a, b) => a[1] - b[1]), far = Math.max(62, L[1][1] / M * 100), hw = X ? 144 : 118;
  const bar = `<span class="dr-b${g}"><i class="can" style="width:${x(can)}%${o(can)}"></i><i class="ok" style="width:${x(Math.min(plan, can))}%${o(Math.min(plan, can))}"></i>${plan > can ? `<i class="over" style="left:${x(can)}%;width:${x(plan - can)}%"></i>` : ''}</span><span class="dr-l" style="left:0">${L[0][0]} <b>${H(L[0][1])}</b></span><span class="dr-l" style="right:min(${(100 - far).toFixed(2)}%,calc(100% - 288px))">${L[1][0]} <b>${H(L[1][1])}</b></span>`;
  const real = P ? `<i class="dr-p${g}" style="left:${x(P.vd)}%${o(P.vd)}"></i>${op ? `<i class="dr-p tr${g}" style="left:${x(vt)}%${o(P.vd)}"></i>` : ''}<span class="dr-r" style="left:clamp(${hw}px,${x(P.vd)}%,calc(100% - ${hw}px))">vous dépensez en vrai <b>${H(P.vd)}</b> <span class="dr-n">sur ${P.n}\u00a0j</span>${X ? '<u>hors projets</u>' : ''}</span>` : S.daily.auto !== false && (S.dailyHist || []).length < 2 ? '<span class="dr-i"><b>Indicatif</b> au départ\u00a0: vos mises à jour le corrigeront.</span>' : ''; /* pas encore de rythme réel, montant jamais ajusté : il est indicatif, et on le dit là où le vrai viendra */
  const n = X ? X.L.slice(0, 3).map(y => (t => `${tripIco(t)} ${esc(t.name)} ${S.settings.hidden ? '••' : eur0(y.a)}`)(tripOf(y.id))).join(' · ') + (X.L.length > 3 ? '…' : '') : '';
  return `<div class="dr-t">Vos dépenses, par jour${all ? ', quotidien compris' : ''}</div>${X ? `<button class="dr" data-a="drTrips" aria-expanded="${op}" aria-label="Vos dépenses par jour, avec ou sans vos voyages et projets">${bar}${real}</button>` : `<div class="dr">${bar}${real}</div>`}${op ? `<div class="dr-x${g}"><i></i><span>Voyages et projets compris : <b>${H(vt)}</b><span class="sub">${n}, sur ${days(X.n)}</span></span></div>` : ''}${P ? paceLine(P, 0, op) : ''}`;
}
function home() {
  if (ui.view === 'carte') { if (!cdOn()) ui.view = null; else return cdView(); }
  if (ui.view === 'patri') return patri();
  if (ui.view === 'blocs') return blocsView();
  if (ui.view === 'rapport') return rapportView();
  if (ui.view === 'recap') return recap();
  if (ui.view === 'cycles') return cyclesView();
  if (ui.view === 'cmp') { if (!featOn('compare')) ui.view = null; else return cmpView(); }
  if (ui.view === 'bilan') { if (!featOn('bilan')) ui.view = null; else return bilanView(); }
  if (ui.view === 'flux') { if (!featOn('flux')) ui.view = null; else return fluxView(); }
  if (ui.view === 'abos') { if (!featOn('abos')) ui.view = null; else return aboView(); }
  if (ui.view === 'age') { if (!ageOn()) ui.view = null; else return ageView(); }
  if (ui.view === 'dort') { if (!featOn('dort')) ui.view = null; else return dortView(); }
  if (ui.view === 'fisc') { if (!featOn('fisc')) ui.view = null; else return fiscView(); }
  if (ui.view === 'collect') { if (!colOn()) ui.view = null; else return collectView(); }
  if (ui.view === 'trip' || ui.view === 'trecap') return tripView();
  const s = E.summary(S, T()), X = ravNow(s), qOn = X.parts.q.on, ref = S.daily.on ? E.dayMean(S, s).a : 1300, diff = X.perDay === null ? 0 : X.perDay - ref;
  /* la règle compte tout ce qui se dépense : quand le quotidien est retiré du reste à vivre (Composer), sa part revient dans la limite */
  const PC = realPace(), RL = X.perDay === null ? '' : dayRule(qOn ? Math.round((X.v + X.parts.q.a) / Math.max(1, s.days - s.tripD)) : X.perDay, PC, qOn, ref, paceTrips(PC));
  const fr = fresh(s.age);
  /* À venir : jusqu'à la paie comprise (avec la carte : jusqu'à son débit) ; la suite est repliée (ui.upAll) */
  const all = s.card ? cdList(s) : E.ops(S, S.anchor, s.next.i, false, T()), cut = all.filter(e => e.i <= (s.card ? s.card.d : s.pay.i)).length, list = ui.upAll ? all : all.slice(0, cut), rest = all.length - cut;
  const wkl = weekLine(), OD = {}; ordList(s.next.i).forEach(x => { if (['next', 'due', 'todo'].includes(x.state)) OD[x.id] = x; }); /* versements vers la Bourse : leur ordre (bourse/ordre-programme.js) */
  const alerts = [];
  if (!storageOk) alerts.push(alStore());
  const bk = dvAlert(); if (bk) alerts.push(bk);
  if (s.neg !== null) alerts.push(alNeg(s));
  if (s.age >= 7) alerts.push(alStale(s));
  if (s.card) { const h = cdAsk(); if (h) alerts.push(h); }
  const some = S.monthly.length > 0, ok = !!S.settings.helped, steps = [[ok, 'Repérez où est l\'aide', ok ? 'La roue en haut, puis « Aide ».' : 'Une question, un doute : on vous montre le chemin.', ok ? 'sub' : 'guideStart', ok ? 'help' : 'aide'], [some, 'Ajoutez ce qui revient chaque mois', some ? 'Les autres : ' + (s.card ? 'dans Budget, « Chaque mois ».' : '+, puis « Chaque mois ». Tant qu\'il en manque, vos chiffres sont trop hauts.') : 'Loyer, abonnement : on vous montre comment.', some || s.card ? 'newRule' : 'guideStart', some || s.card ? '' : 'echeance']];
  if (BR) steps.push([S.notif.on, 'Activez la notification du soir', 'Votre reste à vivre, sans ouvrir l\'app.', 'sub', 'notif']);
  steps.push(s.card ? [S.card.ops.some(o => !o.init), 'Notez vos achats par carte', 'Un montant suffit : le reste à vivre suit.', 'buyNew', ''] : [S.history.length > 1, 'Mettez vos soldes à jour de temps en temps', 'Le bouton en haut garde le calcul juste.', 'openUpdate', ''], [(S.savings || []).length > 0, 'Ajoutez vos livrets', 'Onglet Épargne : plafonds et intérêts.', 'tab', 'savings'], [S.invest.holdings.length > 0, 'Suivez vos ETF et actions', 'Facultatif, dans l\'onglet Bourse.', 'tab', 'invest']);
  const guide = S.settings.guide === false ? '' : `<section id="c-guide" style="margin-top:20px;border:1.5px solid #101114;border-radius:18px;padding:12px 14px 6px"><div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">Pour bien démarrer</h2><button class="link" data-a="guideOff">Masquer</button></div>${steps.map(([done, l, sub, a, v], n) => `<button class="row" data-a="${a}" data-v="${v}"><span class="num ${done ? 'up' : 'pos'}" style="width:22px;font-size:20px">${done ? '✓' : n + 1}</span><span class="grow"${done ? ' style="color:#575A63"' : ''}>${l}<span class="sub">${sub}</span></span></button>`).join('')}</section>`;
  { const c = hChain().filter(z => z.tot != null && !z.err && !z.rec && z.k >= 0).pop(); if (c && !c.l.rq && c.l.i >= T() - 7) { const q = rvAsk(c, true); if (q) alerts.push(q); } }
  { const d = progDueHTML(true) + ordHome(); if (d) alerts.push(d); }
  /* une question à la fois : celle des poches attend les autres */
  if (!alerts.length) { const w = s.card ? cdCheck(s) : potHomeCard(); if (w) alerts.push(w); }
  const lastPay = E.paydays(S, T()).filter(p => p.i <= T() && p.i > T() - 6).pop(), cyc = lastPay && !s.card ? E.cycleEnd(S, lastPay.i) : null;
  if (cyc && S.cycSeen !== lastPay.i) { const sp = cycSurplus(lastPay.i, cyc), best = sp ? bestLivret(sp) : null; alerts.push(cycHome(lastPay.i, cyc, `${best ? `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:6px"><button class="btn" data-a="surplusGo" data-v="${lastPay.i}" style="min-height:34px;font-size:13px">Mettre ${money(sp)} sur ${esc(addrName('s:' + best.id))}</button><button class="link" data-a="surplusNo" data-v="${lastPay.i}" style="font-size:13px">Non merci</button></div>` : ''}`)); }
  /* les jours qui suivent la paie : ce que le cycle n'utilisera pas peut rejoindre un livret (épargne/dort.js) */
  { const lp = E.lastPay(S, T()); if (!s.card && !featOn('aside') && T() - lp <= 6) { const h = dortHome(lp); if (h) alerts.push(h); } }
  if (!alerts.length) { const h = hourHome(); if (h) alerts.push(h); }
  return `<main class="page" style="gap:0">${alerts.join('')}
<div style="display:flex;justify-content:space-between;align-items:center;margin-top:${alerts.length ? 10 : 0}px">${(l => featOn('cascade') ? `<button class="cs-q" data-a="ravOpen">${l}<i aria-hidden="true">?</i></button>` : l)(`<span class="mut">Reste à vivre jusqu'au ${dm(s.last)}${s.pay.assumed ? ' (supposé)' : ''}</span>`)}<span class="hm-s">${S.settings.hidden ? '<button class="link" data-a="hide">Afficher</button>' : ''}${setBtn()}</span></div>
<button id="c-rav" class="num cs-big" data-a="mixOpen" aria-label="Reste à vivre : composer le chiffre" style="white-space:nowrap;color:${X.v < 0 ? '#C8261B' : '#101114'}${ui.live ? `;font-stretch:${ui.live.stretch}%;transition:font-stretch .6s` : ''}" ${ui.live ? `title="Cycle avancé à ${Math.round(ui.live.prog * 100)} %"` : ''}>${ravBig(X.v, fr)}</button>
${s.saving ? `<div class="mut" style="margin-top:4px">après ${money(s.saving)} mis de côté pour la fin du cycle</div>` : ''}${ravQLine(X, fr)}
${s.card ? cdHome(s) : `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:6px"><span class="mut">Solde estimé ${moneyF(s.nowOk, fr)} · saisi ${s.age === 0 ? 'aujourd\'hui' : 'il y a ' + days(s.age)}</span><button class="btn pri" data-a="openUpdate">Mettre à jour</button></div>`}
${wkl}
<div style="margin-top:6px">${chartHTML(s)}</div>
<div class="bleed blue" style="padding:10px 18px 22px">
<div class="segs" style="margin-bottom:14px">${[['cycle', s.card ? 'Ce débit' : "Jusqu'à la paie"], ['deux', s.card ? 'Deux débits' : 'Deux paies']].map(([k, l]) => `<button class="seg${ui.range === k ? ' on' : ''}" data-a="range" data-v="${k}" aria-pressed="${ui.range === k}">${l}</button>`).join('')}</div>
<div id="c-day"><div class="mut">Par jour${s.card ? (qOn ? ' en plus du quotidien' : '') + ', aujourd\'hui compris · pendant ' + days(s.days) : (qOn ? ' en plus du quotidien' + (s.age === 0 ? ', à partir de demain' : '') : s.age === 0 ? ', à partir de demain' : ', aujourd\'hui compris') + ' · paie dans ' + days(s.pay.i - s.today)}</div>
<div class="num" style="font-size:60px;margin:2px 0 8px">${X.perDay === null ? 'Paie demain' : money(X.perDay)}</div>
${X.perDay === null ? '' : RL ? RL : qOn ? `<span class="badge" style="color:#101114;font-weight:600">${s.age === 0 && !s.card ? 'Dès demain' : 'Aujourd\'hui compris'} · quotidien de ${S.settings.hidden ? '••' : plain(ref)} €/jour à part</span>` : `<span class="badge ${diff >= 0 ? 'up' : 'down'}">${diff >= 0 ? '+' : '−'}${S.settings.hidden ? '••' : fmt(Math.abs(diff)).replace(' €', ' €')} par rapport à ${plain(ref)} €/jour</span>`}
</div>${!wkl && X.perDay !== null && s.weekDays > 1 ? `<div style="margin-top:12px;font-size:15px">Jusqu'à dimanche : <strong>${money(X.perDay * s.weekDays)}</strong> <span class="mut">sur ${days(s.weekDays)}</span></div>` : ''}
<div class="two" style="margin-top:16px;border-top:1px solid rgba(255,255,255,.35);padding-top:12px"><div><div class="mut">Au plus bas, ${dm(s.low.i)}</div><div class="num" style="font-size:28px;margin-top:4px;color:${s.low.v < 0 ? '#FFC2BA' : '#fff'}">${money(s.low.v)}</div></div><div><div class="mut">${s.card ? 'Après le débit' : 'Veille de paie'}</div><div class="num" style="font-size:28px;margin-top:4px">${money(s.eve.v)}</div></div></div>
${RL ? '' : PC ? paceLine(PC, true) : `<div class="mut" style="margin-top:12px;font-size:12px">${S.daily.on ? 'Dépenses du quotidien estimées à ' + plain(S.daily.amount) + ' € par jour.' : 'Dépenses du quotidien non estimées : mettez vos soldes à jour souvent.'}</div>`}${asideHTML()}</div>
${homeLinks()}${guide}<section id="c-list" style="padding-top:20px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><h2 style="margin:0">À venir</h2></div>${swHint(list)}${list.length ? list.map((e, n) => s.card && ['carte', 'achat', 'retrait'].includes(e.kind) ? cdUp(e, n && list[n - 1].i === e.i, s) : `<button class="row" data-a="${e.kind === 'voyage' || e.trip ? 'openTrip' : OD[e.id] ? 'ordOpen' : 'editOp'}" data-v="${esc(e.kind === 'voyage' || e.trip ? e.trip : e.id)}"><span class="d${e.late != null && !e.trip && swOk(e.id) == null ? ' late' : ''}">${swOk(e.id) != null && e.i > T() ? dm(swOk(e.id)) : e.late != null ? dm(e.late) : n && list[n - 1].i === e.i && list[n - 1].late == null ? '' : dm(e.i)}</span><span class="grow">${esc(e.label)}<span class="sub">${swOk(e.id) != null ? '<span class="glz-ok">✓ ' + swWord(e).toLowerCase() + '</span>' : e.kind === 'voyage' ? 'mis de côté' : e.trip ? (tr => tripIco(tr) + ' ' + esc(tr ? tr.name : 'projet'))(tripOf(e.trip)) : e.kind === 'exceptionnel' ? 'exceptionnel' : e.kind === 'paie' ? 'paie' : (FREQ[(S.monthly.find(r => r.id === e.rule) || {}).every] || 'chaque mois')}${OD[e.id] && OD[e.id].n ? ' · ' + ordTx(OD[e.id]) : e.dest ? ' · vers ' + esc(e.dest === 'bourse' ? 'la Bourse' : pgName(e.dest) || 'livret') : ''}${swOk(e.id) != null ? '' : e.late != null ? (e.trip ? ', pas encore débité' : ` · <span class="late">${lateTxt(e, s.today)}</span>`) : e.wd && !(S.over[e.id] || {}).i ? ', reporté au jour ouvré' : e.i !== e.origin ? ', décalé' : ''}</span></span><span style="text-align:right"><span class="${tone(e.amount)}">${signed(e.amount)}</span><span class="sub">reste ${money(s.P.v[e.i])}</span></span></button>`).join('') : `<div class="mut">Rien de prévu${rest ? cdW(' d\'ici la paie', ' d\'ici le débit') : '. Ajoutez vos opérations mensuelles dans Budget'}.</div>`}${rest ? `<button class="up-more" data-a="upMore" aria-expanded="${!!ui.upAll}"><span class="grow">${ui.upAll ? 'Réduire' : s.card ? 'Après le débit' : 'Après la paie'}<span class="sub">${ui.upAll ? 'ne garder que ce qui vient avant ' + cdW('la paie', 'le débit') : rest + ' opération' + (rest > 1 ? 's' : '') + ' jusqu\'au ' + dm(s.x2)}</span></span><i class="${ui.upAll ? 'o' : ''}" aria-hidden="true"></i></button>` : ''}</section>
</main>`;
}
function liveState() {
  if (!S || !S.settings.live) return null; const t = T(), s = E.summary(S, t), prog = E.cycleProg(S, t, s);
  const storm = s.neg != null || (s.low && S.notif.low && s.low.v < S.notif.low);
  const sat = storm ? 22 : Math.round(73 - 40 * prog), lit = storm ? 30 : Math.round(49 - 10 * prog), hue = storm ? 248 : 232;
  return { prog, storm, col: `hsl(${hue} ${sat}% ${lit}%)`, col2: `hsl(${hue} ${sat}% ${lit + 12}%)`, stretch: Math.round(100 - 38 * prog) };
}
function homeLinks() {
  const out = [], dw = (T() + 4) % 7, fi = fiscHome(), spring = E.fiscSpring(T()); if (fi && spring) out.push(fi);
  if ((S.savings || []).length || S.invest.holdings.length || (colOn() && S.collect && S.collect.v) || bdHas()) { const D = patriData(), tot = ntTotal(D); out.push(`<button class="row" data-a="view" data-v="patri" style="min-height:52px"><span class="grow" style="font-weight:650">Patrimoine<span class="sub" style="font-weight:400">${qtCut() ? 'sans la Bourse, cours coupés' : ui.invOff && D.pea.v ? 'Bourse : ' + qtAge() : ntOn() ? 'ce que vous avez, moins ce que vous devez' : 'comptes, livrets et Bourse'}</span></span><strong>${money(tot)}</strong><span class="mut" aria-hidden="true" style="font-size:18px">›</span></button>`); }
  { const r = rvTot(), dn = pdPend().length, dv = pdTot(), inV = (r.approx ? '≈ ' : '') + (dn ? '+' : '') + money(r.v), outV = '−' + money(dv);
    if (r.n || dn) out.push(`<button class="row" data-a="goRecv" style="min-height:56px"><span class="grow" style="font-weight:650">En attente<span class="sub" style="font-weight:400">${[r.n ? r.n + ' à recevoir' : '', r.late ? '<span class="rv-late">' + r.late + ' en retard</span>' : '', dn ? dn + ' à débiter' + ((S.settings.mix || {}).pd ? ' (déduit)' : '') : ''].filter(Boolean).join(' · ')}${(S.settings.mix || {}).pd && dn ? '' : ' · hors reste à vivre'}</span></span><span style="font-weight:650;text-align:right">${r.n ? inV : outV}${r.n && dn ? `<span class="sub" style="font-weight:400">${outV}</span>` : ''}</span><span class="mut" aria-hidden="true" style="font-size:18px;margin-left:6px">›</span></button>`); }
  (S.trips || []).forEach(tr => { const t = T(); if (t < tr.start - 14 || t > tr.end + 60) return; const R = E.tripRun(S, tr, t), put = tripLeft(tr, R, t), over = t > tr.end, spent = E.tripCost(R); if (over && !put && (t > tr.end + 7 || spent <= 0)) return;
    const left = tr.end - Math.max(t, tr.start) + 1, until = 'jusqu\'au ' + dm(tr.end), say = put ? 'fini, reste à mettre de côté ?' : over ? 'terminé, voir le récap' : t < tr.start ? 'dans ' + days(tr.start - t) : R.life === 'hab' ? 'budget à part, ' + until : R.left == null ? until : (R.left < 0 ? `<span class="down">dépassé de ${trE(-R.left)} aujourd'hui</span>` : `encore ${trE(R.left)} aujourd'hui`) + (left > 1 ? ', ' + days(left) + ' restants' : ', dernier jour');
    out.push(`<button class="row" data-a="openTrip" data-v="${esc(tr.id)}" style="min-height:56px"><span class="grow" style="font-weight:650">${tripIco(tr)} ${esc(tr.name)}<span class="sub" style="font-weight:400">${say}</span></span><strong class="${!over && R.rest < 0 ? 'down' : ''}">${money(over && !put ? spent : R.rest)}</strong><span class="mut" aria-hidden="true" style="font-size:18px">›</span></button>`); });
  if (fi && !spring) out.push(fi);
  if (colOn() && S.collect && S.collect.v && !S.collect.cat) out.push(colCard(S.collect));
  if (S.settings.ticket && (dw === 0 || dw === 1)) out.push(`<button class="row" data-a="view" data-v="recap" style="min-height:52px"><span class="grow" style="font-weight:650">Ticket de la semaine<span class="sub" style="font-weight:400">ce qui est passé, ce qui arrive</span></span><span class="mut" aria-hidden="true" style="font-size:18px">›</span></button>`);
  return out.length ? `<section style="padding-top:14px">${out.join('')}</section>` : '';
}

/* Lecture au doigt et défilement à deux doigts (ui.pan) : en arrière les soldes saisis, en avant la prévision */
panChart('chart', { draw: () => chartHTML(E.summary(S, T())), pan: () => ui.pan || 0, setPan: n => { ui.pan = n; ui.pan = chartWin(E.summary(S, T())).pan; return ui.pan; }, hov: () => ui.hover, setHov: i => { ui.hover = i; } });
/* actions de cet écran (data-a) */
Object.assign(A, {
  range: v => { ui.range = v; ui.hover = null; ui.pan = 0; },
  panNow: () => { ui.pan = 0; ui.hover = null; },
  upMore: () => { ui.upAll = !ui.upAll; }
});
/* actions (data-a) */
Object.assign(A, {
  drTrips: () => { ui.drT = !ui.drT; ui.drAn = true; }
});
