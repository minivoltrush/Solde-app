/* Épargne · l'épargne programmée : sa page (Budget › Épargne programmée, ui.sub = 'prog'), ouverte aussi depuis la carte d'Épargne, celle de
   Bourse et le cash flow. Feuille ui.sheet = 'prog' : programmer ou
   modifier un versement. C'est de la configuration, réglable tout le mois ; sur l'accueil, seulement les versements à valider le jour venu
   (le conseil « Mettre de côté », lui, reste dans la zone bleue : solde/de-cote.js).
   Un versement programmé est une échéance de Chaque mois dirigée vers un livret ou un compte de Bourse (r.dest ; r.sym : la ligne visée,
   facultative) : le moteur la compte dès aujourd'hui (reste à vivre, livret, Bourse, cash flow, bilan). Le jour venu, on la valide d'un
   toucher : fait, demain, ou pas ce mois (E.progMark) ; une fois les soldes mis à jour, la mise à jour l'a comptée.
   Dépend de : E.progPlans, progOcc, progDue, progMark, progSuggest (calc/programme.js), addrName, addrOf (patrimoine/virements.js),
   accInfo (epargne/epargne.js), dtRate (epargne/dort.js), blE (solde/bilan.js), FREQ (solde/operations.js).
   Règles : le calcul fait foi, l'utilisateur valide au plus d'un toucher ; rien n'est réécrit dans le passé (montant et jour changent à
   partir d'une échéance à venir, arrêter garde ce qui est passé ou validé). Fonction optionnelle « prog ». */
const PG_COL = { sav: '#12907A', inv: '#1E6B8F' }, PG_KIND = { sav: 'Épargne', inv: 'Bourse' };
/* le nom court d'une destination (sans la banque) */
const pgName = d => !d ? '' : d === 'bourse' ? 'Bourse' : addrName(addrOf(d)).split(' · ')[0];
const pgLine = sym => { const h = (S.invest.holdings || []).find(x => x.sym === sym); return h ? h.name || h.sym : ''; };
/* une couleur par versement : celle de sa famille, de plus en plus claire */
function pgCols(P) { const k = { sav: 0, inv: 0 }; return P.map(p => { const n = k[p.kind]++; return { c: PG_COL[p.kind], o: Math.max(.38, 1 - n * .22) }; }); }
/* le cycle en cours : de la dernière paie à la veille de la prochaine */
function pgCycle() { const t = T(), s = E.summary(S, t), lp = E.lastPay(S, t), nx = (s.card ? E.paydays(S, t + 40).find(p => p.i > t) : s.pay).i; return { t, from: isFinite(lp) && lp < nx && nx - lp <= 62 ? lp : nx - 31, to: nx - 1, pay: nx }; }

/* À valider : une carte par échéance passée depuis la dernière saisie ; compacte sur l'accueil */
function progDueHTML(home) {
  if (!featOn('prog')) return ''; const t = T(), O = home ? ordList(t).filter(x => x.state === 'due').map(x => x.id) : [], D = E.progDue(S, t).filter(o => !O.includes(o.id)); if (!D.length) return ''; /* un versement suivi d'un ordre a sa propre ligne (ordHome) */
  const card = o => `<div class="pg-dc${home ? ' home' : ''}"><div class="pg-dt"><i class="pg-ic" style="--c:${PG_COL[o.kind]}"></i><span class="grow"><span class="pg-k">Virement programmé · ${dWhen(o.i)}${o.late != null ? ', prévu le ' + dm(o.late) : ''}</span><b>${blE(o.a)} vers ${esc(pgName(o.dest))}</b><span class="sub">Faites-le depuis votre banque, puis validez : Solde le compte déjà.</span></span></div>
<div class="pg-db"><button class="btn pri" data-a="progOk" data-v="${esc(o.id)}">C'est fait</button><button class="btn" data-a="progLater" data-v="${esc(o.id)}">Demain</button><button class="link" data-a="progSkip" data-v="${esc(o.id)}">Pas ce mois</button></div></div>`;
  return home ? D.slice(0, 2).map(card).join('') + (D.length > 2 ? `<button class="link" data-a="progOpen" style="align-self:flex-start">${D.length - 2} autre${D.length > 3 ? 's' : ''} à valider ›</button>` : '') : `<section class="bl-sec pg-sec"><div class="bl-h">À valider</div>${D.map(card).join('')}</section>`;
}
/* La frise du cycle : chaque échéance à sa date, faite, à valider, à venir ou sautée ; aujourd'hui et la paie */
function pgFrise(C, O) {
  const W = 320, H = 70, y = 30, span = Math.max(1, C.pay - C.from), X = i => 10 + (i - C.from) / span * (W - 20), byDay = {};
  const dot = o => { const k = (byDay[o.i] = (byDay[o.i] || 0) + 1) - 1, x = X(o.i).toFixed(1), cy = y - k * 15, c = PG_COL[o.kind];
    if (o.state === 'skip') return `<g class="pg-d skip"><circle cx="${x}" cy="${cy}" r="5.5" fill="#E3E4E8"/><line x1="${(+x - 3.5).toFixed(1)}" y1="${cy + 3.5}" x2="${(+x + 3.5).toFixed(1)}" y2="${cy - 3.5}" stroke="#8A8D96" stroke-width="1.4"/></g>`;
    if (o.state === 'due') return `<g class="pg-d due"><circle class="pg-halo" cx="${x}" cy="${cy}" r="9" fill="#E0A100" fill-opacity=".22"/><circle cx="${x}" cy="${cy}" r="5.5" fill="#fff" stroke="#C77700" stroke-width="2"/></g>`;
    if (o.state === 'next') return `<circle cx="${x}" cy="${cy}" r="5" fill="#FDFDFC" stroke="${c}" stroke-width="1.6"/>`;
    return `<g><circle cx="${x}" cy="${cy}" r="6" fill="${c}"/><path d="M${(+x - 2.6).toFixed(1)} ${cy}l1.8 1.9 3.4-3.8" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></g>`; };
  const tx = X(Math.min(C.t, C.pay)).toFixed(1), days = [...new Set(O.map(o => o.i))];
  return `<div class="pg-fr"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Ce cycle : ${esc(O.map(o => pgName(o.dest) + ' le ' + dm(o.i) + ', ' + PG_ST[o.state]).join(' ; '))}">
<line x1="10" x2="${W - 10}" y1="${y}" y2="${y}" stroke="#D9DBE1" stroke-width="1.5"/><line x1="10" x2="${tx}" y1="${y}" y2="${y}" stroke="#101114" stroke-width="1.5"/>
<line x1="${tx}" x2="${tx}" y1="${y - 22}" y2="${y + 8}" stroke="#101114" stroke-width="1" stroke-dasharray="2 2"/><text x="${tx}" y="${y - 26}" text-anchor="middle" class="pg-ft b">aujourd'hui</text>
<rect x="${W - 12}" y="${y - 9}" width="3" height="18" rx="1.5" fill="#101114"/><text x="${W - 10}" y="${y + 24}" text-anchor="end" class="pg-ft">paie · ${dm(C.pay)}</text><text x="10" y="${y + 24}" class="pg-ft">${dm(C.from)}</text>
${O.map(dot).join('')}${days.filter(i => Math.abs(X(i) - 10) > 24 && Math.abs(X(i) - (W - 10)) > 44).map(i => `<text x="${X(i).toFixed(1)}" y="${y + 16}" text-anchor="middle" class="pg-ft">${E.parts(i).d}</text>`).join('')}</svg></div>`;
}
const PG_ST = { done: 'fait', ok: 'fait', due: 'à valider', next: 'à venir', skip: 'sauté' };
/* Ce cycle : la frise et une ligne par échéance, avec ce qu'on peut y faire */
function pgCycleHTML() {
  const C = pgCycle(), O = E.progOcc(S, C.t, C.from - 1, C.to), OD = {}; if (!O.length) return ''; ordList(Math.max(C.to, C.t)).forEach(x => { OD[x.id] = x; });
  const od = o => { const x = OD[o.id]; if (!x || o.state === 'skip' || x.state === 'skip') return ''; const n = x.ord ? x.ord.qty : x.n; if (x.tg && n && !x.ord || x.ord && x.ords.length > 1) return ` <button class="link pg-od" data-a="ordOpen" data-v="${esc(o.id)}">${x.ord ? x.ords.length + ' ordres passés' : ordTx(x)}</button>`; return n ? ` <button class="link pg-od" data-a="ordOpen" data-v="${esc(o.id)}">${x.ord ? '' : '≈ '}${ordP(n, n % 1 !== 0)}${x.ord ? (n >= 2 ? ' achetées' : ' achetée') : ''}</button>` : ''; };
  const act = o => o.state === 'next' ? `<button class="link pg-a" data-a="progSkip" data-v="${esc(o.id)}">Pas ce mois</button>` : o.state === 'skip' ? `<button class="link pg-a" data-a="progUndo" data-v="${esc(o.id)}">Rétablir</button>` : o.state === 'ok' ? `<button class="link pg-a" data-a="progUndo" data-v="${esc(o.id)}">Annuler</button>` : '';
  const row = o => `<div class="pg-r ${o.state}"><span class="d">${dm(o.i)}</span><span class="grow">${esc(pgName(o.dest))}<span class="sub"><i class="pg-st ${o.state}">${PG_ST[o.state]}</i>${o.state === 'ok' && o.okI != null ? ' le ' + dm(o.okI) : o.state === 'done' ? ' · mise à jour' : ''}${o.late != null && o.late !== o.i ? ' · prévu le ' + dm(o.late) : ''}${od(o)}</span></span><span class="amt">${blE(o.a)}</span>${act(o)}</div>`;
  const sum = st => O.filter(o => st.includes(o.state)).reduce((s, o) => s + o.a, 0), gone = sum(['done', 'ok']), todo = sum(['due', 'next']);
  return `<section class="bl-sec pg-sec"><div class="bl-h">Ce cycle</div><p class="pg-l">${gone ? `<b>${blE(gone)}</b> déjà partis` : 'Rien de parti pour l\'instant'}${todo ? `, <b>${blE(todo)}</b> encore prévus d'ici la paie` : ''}.</p>${pgFrise(C, O)}${O.map(row).join('')}</section>`;
}
/* Chaque mois : les versements en cours, livrets puis Bourse */
function pgPlansHTML(P) {
  const t = T(), cols = pgCols(P), sav = id => (S.savings || []).find(a => a.id === id);
  const sub = p => { const parts = [p.ap ? 'le lendemain de chaque paie' + (p.next != null ? ', prochain le ' + dm(p.next) : '') : 'le ' + (p.day === 1 ? '1er' : p.day) + (p.every > 1 ? ', ' + FREQ[p.every] : ' de chaque mois')];
    if (p.kind === 'sav') { const a = sav(p.dest); if (a) { const x = accInfo(a), cap = x.ty && x.ty.cap, m = P.filter(q => q.dest === p.dest).reduce((s, q) => s + q.month, 0); parts.push(dtRate(x.r) + ' %'); if (cap) { const left = cap - x.v, n = m > 0 ? Math.ceil(left / m) : null; if (left <= 0) parts.push('livret plein'); else if (n != null && n <= 120) { const pp = E.parts(t), k = pp.y * 12 + pp.m + n; parts.push('plein vers ' + MOIS[k % 12] + ' ' + Math.floor(k / 12)); } } } }
    else { if (tgOwn(p.dest)) parts.push('selon votre cible'); else if (p.sym && pgLine(p.sym)) parts.push('pour ' + pgLine(p.sym)); parts.push(blE(p.month * 12) + ' sur un an'); }
    return parts.join(' · '); };
  const row = (p, j) => `<button class="pg-p" data-a="progEdit" data-v="${esc(p.id)}"><i class="pg-sw" style="background:${cols[j].c};opacity:${cols[j].o}"></i><span class="grow">${esc(p.label)}<span class="sub">${esc(sub(p))}</span></span><span class="amt">${blE(p.a)}<small>${p.every > 1 ? FREQ[p.every] : 'par mois'}</small></span></button>`;
  const grp = k => { const L = P.map((p, j) => [p, j]).filter(([p]) => p.kind === k); return L.length ? `<div class="pg-g">${PG_KIND[k]}</div>${L.map(([p, j]) => row(p, j)).join('')}` : ''; };
  return `<section class="bl-sec pg-sec"><div class="bl-h">Chaque mois</div>${grp('sav')}${grp('inv')}<button class="btn pri pg-new" data-a="progNew">Programmer un versement</button></section>`;
}
/* Budget › Épargne programmée : ce qui part chaque mois, ce qui reste à valider, ce cycle, les versements */
function pageProg() {
  const t = T(), P = E.progPlans(S, t), tot = P.reduce((s, p) => s + p.month, 0), pay = S.pay.salary || 0, cols = pgCols(P);
  let hero;
  if (P.length) hero = `<section class="bl-hero" style="padding-top:0"><div class="num bl-big">${blE(tot)}</div><p class="bl-lede">mis de côté chaque mois, avant de dépenser${pay ? ` : <b>${Math.round(tot / pay * 100)} %</b> de votre paie` : ''}. ${blE(tot * 12)} sur un an.</p>
<div class="pg-bar" aria-hidden="true">${P.map((p, j) => `<i style="flex:${p.month};background:${cols[j].c};opacity:${cols[j].o}"></i>`).join('')}</div><div class="pg-bl">${P.map((p, j) => `<span><i style="background:${cols[j].c};opacity:${cols[j].o}"></i>${esc(pgName(p.dest))} ${blE(p.month)}</span>`).join('')}</div></section>`;
  else { const G = E.progSuggest(S, t, { abos: featOn('abos') }); hero = `<section class="bl-hero" style="padding-top:0"><h2 class="bl-t">Épargner d'abord</h2><p class="bl-lede">Un versement part chaque mois vers un livret ou la Bourse. Solde le compte dès aujourd'hui dans votre reste à vivre ; le jour venu, vous le validez d'un toucher.</p>${G.amt ? `<div class="bl-sub">${blDot(`Conseillé : ${blE(G.amt)} par mois, la moitié de ce qui reste libre sur un mois type${G.kept != null ? ', sans dépasser ce que votre compte garde vraiment' : ''}`)}</div>` : ''}<button class="btn pri pg-new" data-a="progNew">Programmer un versement</button></section>`; }
  return `<div class="pg-page">${hero}${progDueHTML()}${pgCycleHTML()}${P.length ? pgPlansHTML(P) : ''}
<div class="bl-sub" style="padding:16px 0 8px">Un virement entre vos comptes n'est jamais une dépense : il ne compte ni dans votre quotidien ni dans vos écarts.${featOn('aside') ? ' Ce qui peut partir en plus ce cycle, une seule fois : « Mettre de côté », sur l\'accueil.' : ''}</div></div>`;
}
/* Carte d'Épargne (sav) ou de Bourse (inv) : les versements de la famille, ce qu'il reste à valider ; sinon l'invitation */
function progCard(k) {
  if (!featOn('prog')) return ''; const t = T(), P = E.progPlans(S, t).filter(p => p.kind === k), D = E.progDue(S, t).filter(o => o.kind === k);
  if (k === 'inv' && !P.length && !(S.invest.accounts || []).some(a => a.env !== 'Assurance vie')) return '';
  if (!P.length) return `<button class="dt-card pg-card off" data-a="progOpen"><span class="grow"><span class="dt-k">${k === 'inv' ? 'Investir chaque mois' : 'Épargne programmée'}</span><span class="sub">${k === 'inv' ? 'Un versement vers votre compte de Bourse, chaque mois, validé d\'un toucher le jour venu.' : 'Un versement vers un livret, chaque mois, compté dès aujourd\'hui et validé d\'un toucher le jour venu.'}</span></span><span class="mut" aria-hidden="true">›</span></button>`;
  const tot = P.reduce((s, p) => s + p.month, 0), nx = E.progOcc(S, t, t, t + 62).find(o => o.kind === k && o.state === 'next'), cols = pgCols(P);
  return `<button class="dt-card pg-card" data-a="progOpen"><span class="pg-cb" aria-hidden="true">${P.map((p, j) => `<i style="flex:${p.month};background:${cols[j].c};opacity:${cols[j].o}"></i>`).join('')}</span><span class="grow"><span class="dt-k">${k === 'inv' ? 'Investissement programmé' : 'Épargne programmée'}</span><strong>${blE(tot)} chaque mois</strong><span class="sub">${D.length ? `<b class="pg-warn">${D.length} à valider</b> · ` : ''}${esc([...new Set(P.map(p => pgName(p.dest)))].join(', '))}${nx ? ' · prochain le ' + dm(nx.i) : ''}</span></span><span class="mut" aria-hidden="true">›</span></button>`;
}

/* La feuille : programmer ou modifier un versement. Montant, destination (livrets, comptes de Bourse), ligne visée, jour ; le conseil, et
   l'effet sur le mois type et sur ce cycle, calculés à mesure. */
function pgDests() {
  const L = [];
  (S.savings || []).filter(a => !['pel', 'cat', 'parts', 'av'].includes(a.type)).forEach(a => { const x = accInfo(a), cap = x.ty && x.ty.cap; L.push({ d: a.id, k: 'sav', n: a.name || (E.SAVING_TYPES[a.type] || {}).label || 'Livret', s: dtRate(x.r) + ' %' + (cap ? ' · ' + (cap - x.v > 0 ? blE(cap - x.v) + ' de place' : 'plein') : '') }); });
  (S.invest.accounts || []).filter(x => x.env !== 'Assurance vie').forEach(x => L.push({ d: 'i:' + x.id, k: 'inv', n: envName(x.env) || 'Bourse', s: x.bank || 'compte de Bourse', acc: x }));
  return L;
}
/* les jours proposés : « après la paie » (ap : le lendemain de chaque paie, à sa vraie date, E.shapeDay ; jamais un jour fixe, une paie de
   l'État va du 22 au 29 et mettrait deux versements dans un cycle), puis des jours du mois */
const pgDayOpts = () => [['ap', 'le lendemain'], [1, ''], [5, ''], [10, ''], [15, '']];
/* la forme d'un versement d'après le jour choisi ('ap' ou 1 à 31) ; day : son jour du mois à titre indicatif (affichages qui n'en connaissent pas d'autre) */
function pgShape(d) { const t = T(); if (d !== 'ap') return { day: d, every: 1, mk: 0 }; const i = E.shapeNext({ day: 1, every: 1, mk: 0, ap: 1 }, t - 1, 1, S)[0]; return { day: E.parts(i).d, every: 1, mk: 0, ap: 1 }; }
const pgDay = f => f.day === 'ap' ? 'ap' : parseInt(f.day, 10) || 0, pgDayOk = d => d === 'ap' || (d >= 1 && d <= 31);
/* l'effet d'un versement de m par mois au jour d, vers dest : le libre du mois type, et la première échéance (dans ce cycle ou après la paie) */
function pgEffect(f, m, day) {
  const t = T(), n = E.copy(S); if (f.id) n.monthly = n.monthly.filter(r => r.id !== f.id);
  const free = g => ((E.flux(g, t, 'type', { abos: featOn('abos') }).use.find(x => x.k === 'free') || {}).a || 0);
  const sh = pgShape(day), f0 = free(n); n.monthly.push(Object.assign({ id: 'pg-try', amount: -m, label: 'x', on: true, from: t, dest: f.dest || 'x' }, sh)); const f1 = free(n);
  const first = E.shapeNext(sh, t - 1, 1, S)[0], s = E.summary(S, t), r0 = s.rav, r1 = E.summary(n, t).rav;
  return { f0, f1, first, pay: s.card ? s.to + 1 : s.pay.i, r0, r1 }; /* pay : le premier jour que le reste à vivre ne compte plus */
}
function progSheet() {
  const f = ui.form, t = T(), L = pgDests(), m = parse(String(f.amount || '')) || 0, day = pgDay(f), sel = L.find(x => x.d === f.dest);
  const chip = x => `<button class="pg-ch${f.dest === x.d ? ' on' : ''}" data-a="formSet" data-k="dest" data-v="${esc(x.d)}" aria-pressed="${f.dest === x.d}"><i style="background:${PG_COL[x.k]}"></i><span>${esc(x.n)}<small>${esc(x.s)}</small></span></button>`;
  const grp = k => { const G = L.filter(x => x.k === k); return G.length ? `<div class="pg-g">${PG_KIND[k]}</div><div class="pg-chs">${G.map(chip).join('')}</div>` : ''; };
  const lines = sel && sel.acc ? (S.invest.holdings || []).filter(h => (h.acc ? h.acc === sel.acc.id : (h.env || '') === (sel.acc.env || '') && (h.bank || '') === (sel.acc.bank || '')) && E.position(h, t).qty > 0) : [];
  const G = E.progSuggest(S, t, { abos: featOn('abos'), except: f.id });
  const fx = m > 0 && pgDayOk(day) && f.dest ? pgEffect(f, m, day) : null;
  return head(f.id ? 'Versement programmé' : 'Programmer un versement') + `<div class="mut">Il part chaque mois de votre compte courant. Solde le compte dès aujourd'hui ; le jour venu, vous le validez d'un toucher.</div>
${amountBox('pg-amt', f.amount, 'data-in="form" data-v="amount" aria-label="Montant par mois"', '', '')}<div class="pg-pm">€ par mois</div>
${G.amt && parse(String(f.amount || '')) !== G.amt ? `<button class="pg-sg" data-a="progSug" data-v="${G.amt}"><b>Conseillé : ${blE(G.amt)}</b><span>${G.kept != null ? 'la moitié de votre libre sur un mois type, au plus ce que votre compte garde vraiment' : 'la moitié de votre libre sur un mois type'}</span></button>` : ''}
<div class="pg-lab">Vers</div>${L.length ? grp('sav') + grp('inv') : '<div class="mut">Ajoutez d\'abord un livret (Épargne) ou un compte de Bourse.</div>'}
${tgOwn(f.dest) ? `<div class="pg-lab">Pour investir dans</div><button class="row" data-a="tgOpen" style="min-height:52px"><span class="grow">Selon votre cible<span class="sub">${tgOwn(f.dest).map(l => l.t + ' % ' + esc(shortName(S.invest.holdings[l.k]))).join(', ')}</span></span><span class="mut" aria-hidden="true">›</span></button>` : lines.length ? `<div class="pg-lab">Pour investir dans</div><div class="pg-chs">${lines.map(h => `<button class="pg-ch sm${f.sym === h.sym ? ' on' : ''}" data-a="formSet" data-k="sym" data-v="${esc(h.sym)}" aria-pressed="${f.sym === h.sym}"><span>${esc(h.name || h.sym)}</span></button>`).join('')}<button class="pg-ch sm${!f.sym ? ' on' : ''}" data-a="formSet" data-k="sym" data-v="" aria-pressed="${!f.sym}"><span>Je verrai</span></button></div>` : ''}
<div class="pg-lab">Le</div><div class="pg-days">${pgDayOpts().map(([d, l]) => `<button class="pg-dy${d === 'ap' ? ' ap' : ''}${day === d ? ' on' : ''}" data-a="formSet" data-k="day" data-v="${d}" aria-pressed="${day === d}"><b>${d === 'ap' ? 'Après la paie' : d === 1 ? '1er' : d}</b>${l ? `<small>${l}</small>` : ''}</button>`).join('')}<label class="pg-dy other${pgDayOpts().some(([d]) => d === day) ? '' : ' on'}"><input type="number" min="1" max="31" inputmode="numeric" value="${pgDayOpts().some(([d]) => d === day) ? '' : esc(String(f.day || ''))}" placeholder="autre" data-in="form" data-v="day" aria-label="Autre jour du mois"></label></div>
${fx ? `<div class="pg-fx">${E.progKind(f.dest) === 'inv' ? ordHint(m, f.sym, f.dest) : ''}<div><span>Mois type, libre</span><b>${blE(fx.f0)} → ${blE(fx.f1)}</b></div><div><span>${fx.first < fx.pay ? cdW('Ce cycle, reste à vivre', 'Reste à vivre') : f.id ? 'Prochain versement' : 'Premier versement'}</span><b>${fx.first < fx.pay ? blE(fx.r0) + ' → ' + blE(fx.r1) : 'le ' + dm(fx.first) + cdW(', après la paie', '')}</b></div>${fx.f1 < 0 ? '<div class="warn" style="font-size:13px">Plus que ce qui reste libre : un mois ordinaire puiserait dans votre solde.</div>' : ''}</div>` : ''}
${f.error ? `<div class="warn">${esc(f.error)}</div>` : ''}
<div style="display:flex;justify-content:space-between;align-items:center;gap:10px">${f.id ? '<button class="btn" data-a="progStop">Arrêter</button>' : '<span></span>'}<button class="btn pri" data-a="progSave">${f.id ? 'Enregistrer' : 'Programmer'}</button></div>
${f.id ? `<div class="mut" style="font-size:12.5px">Les changements valent à partir de la prochaine échéance ; arrêter garde celles déjà passées ou validées.</div><button class="link" data-a="editRule" data-v="${esc(f.id)}" style="align-self:flex-start">Toutes les options ›</button>` : ''}`;
}
/* la règle d'un versement, à partir du formulaire */
const pgLabel = f => { const n = pgName(f.dest), l = f.sym ? pgLine(f.sym) : ''; return l ? n + ' · ' + l : n; };
/* actions de cet écran (data-a) */
Object.assign(A, {
  progOpen: () => { if (featOn('prog')) A.sub('prog'); },
  progNew: (v, el) => { const d = el && el.dataset && el.dataset.k || ((S.savings || [])[0] ? S.savings[0].id : ''), G = E.progSuggest(S, T(), { abos: featOn('abos') }), a = el && el.dataset && el.dataset.amt ? Number(el.dataset.amt) : G.amt;
    ui.form = Object.assign(nf(), { dest: pgDests().some(x => x.d === d) ? d : (pgDests()[0] || {}).d || '', amount: a ? plain(a) : '', day: String(pgDayOpts()[0][0]), sym: '' }); ui.sheet = 'prog'; ui.flash = ''; },
  progEdit: v => { const r = S.monthly.find(x => x.id === v); if (!r) return; const p = E.progPlans(S, T()).find(x => x.id === v);
    ui.form = Object.assign(nf(), { id: r.id, dest: r.dest, amount: plain(p ? p.a : -r.amount), day: r.ap ? 'ap' : String(r.day), sym: r.sym || '', auto: r.label === pgLabel({ dest: r.dest, sym: r.sym }) }); ui.sheet = 'prog'; ui.flash = ''; },
  progSug: v => { ui.form.amount = plain(Number(v)); },
  progSave: () => {
    const f = ui.form, m = Math.abs(parse(String(f.amount || '').trim()) || 0), day = pgDay(f), t = T();
    if (!(m > 0)) { f.error = 'Indiquez un montant.'; return; } if (!f.dest) { f.error = 'Choisissez où il va.'; return; } if (!pgDayOk(day)) { f.error = 'Jour entre 1 et 31.'; return; }
    const n = E.copy(S), lab = pgLabel(f), sh = pgShape(day);
    if (!f.id) { n.monthly.push(Object.assign({ id: 'm' + Date.now(), amount: -m, label: lab, on: true, from: t, dest: f.dest, destFrom: t }, sh, f.sym ? { sym: f.sym } : {}));
      const first = E.shapeNext(sh, t - 1, 1, S)[0]; commit(n, blE(m) + ' chaque mois vers ' + pgName(f.dest) + ', le premier le ' + dm(first)); return true; }
    const r = n.monthly.find(x => x.id === f.id); if (!r) return;
    /* jour : la nouvelle forme commence au mois prochain si l'échéance de ce mois est déjà passée, sinon à sa prochaine date */
    if (!!sh.ap !== !!r.ap || (!sh.ap && day !== r.day) || (r.every || 1) !== 1) { const G = E.segs(r), g = G[G.length - 1], cur = g ? E.shapeNext(g, E.monthDay(E.parts(t).y, E.parts(t).m, 1) - 1, 1, S)[0] : null, k = E.mkey(t);
      const from = E.shapeNext(sh, t, 3, S).find(i => !(cur != null && cur <= t && E.mkey(i) === k)); E.ruleShape(r, from, sh); }
    /* montant : à partir de la prochaine échéance (celles d'aujourd'hui ou d'avant gardent le leur) */
    const nx = E.shapeNext(E.segs(r)[E.segs(r).length - 1], t, 1, n)[0]; if (nx != null && E.amtAt(r, nx) !== -m) E.amtSet(r, nx, -m);
    if (f.dest !== r.dest) { r.dest = f.dest; r.destFrom = t; }
    if (f.sym) r.sym = f.sym; else delete r.sym;
    if (f.auto || f.dest !== (S.monthly.find(x => x.id === f.id) || {}).dest) r.label = lab;
    commit(n, 'Versement modifié, à partir du ' + dm(nx != null ? nx : t)); return true;
  },
  progStop: () => { const f = ui.form, n = E.copy(S), r = n.monthly.find(x => x.id === f.id); if (!r) return; const t = T();
    /* gardées : celles d'avant la dernière saisie, et celles validées depuis */
    const ok = E.progOcc(S, t, S.anchor, t).filter(o => o.rule === r.id && o.state === 'ok').map(o => o.nominal), at = Math.max(S.anchor, ...ok);
    E.ruleStop(r, at); commit(n, r.label + ' : versements arrêtés'); return true; },
  progOk: v => { const n = E.copy(S), o = E.progDue(S, T()).find(x => x.id === v); if (!o || !E.progMark(n, T(), v, 'ok', Date.now())) return; commit(n, blE(o.a) + ' versés sur ' + pgName(o.dest) + (/^i:/.test(o.dest) ? ', en espèces jusqu\'à votre ordre' : ' : c\'est noté')); return true; },
  progLater: v => { const n = E.copy(S); if (!E.progMark(n, T(), v, 'later')) return; commit(n, 'Reporté à demain'); return true; },
  progSkip: v => { const n = E.copy(S), o = E.progOcc(S, T(), S.anchor, T() + 400).find(x => x.id === v); if (!o || !E.progMark(n, T(), v, 'skip')) return; commit(n, 'Pas ce mois : ' + blE(o.a) + ' restent sur votre compte'); return true; },
  progUndo: v => { const n = E.copy(S); if (!E.progMark(n, T(), v, 'undo')) return; commit(n, 'Rétabli'); return true; }
});
