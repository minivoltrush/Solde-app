/* Voiture · le guide, plein écran, dans la coque de Biens et dettes (ui.bw, epargne/guide-biens.js) quand W.C est là. Deux chemins : comparer avant de signer
   (la voiture, les façons de la payer, les chiffres de chacune), ou suivre une location déjà signée (le contrat, sa livraison, son loyer dans Chaque mois).
   Chaque écran se rouvre seul pour modifier (W.id : la comparaison ou la location ; W.at : l'écran).
   Dépend de : E.carPay, carAvg, carRate, carRents, carVal, leaseAt, leaseRule (calc/voiture.js), E.ruleFor (calc/biens.js), bwF, bwSeg, bwDay, bwNum, bwTxt
   (guide-biens.js), lwCard, lwId (locations/guide-locations.js), caX, caName, caDur, caSwap (voiture.js), bdMY (epargne/biens.js).
   Règles : rien n'est enregistré avant la fin ; un chiffre facultatif reste vide et prend une valeur dite à l'écran ; le loyer est celui de Chaque mois,
   compté une seule fois ; aucune façon n'est mise en avant avant le résultat. */
const CG_W = ['cr', 'loa', 'lld'];
const cgDeal = () => ({ f: '', a: '', n: '', o: '', km: '', ku: 'y', kp: '', dep: '', fee: '', svc: '', more: false });
const cgNew = mode => ({ step: '', G: null, D: null, err: '', nid: Date.now().toString(36), C: { mode: mode || '', name: '', v: '', occ: 'n', km: '', kind: 'loa', on: { cash: true, cr: true, loa: true, lld: true } }, cr: { ap: '', r: '', n: '48' }, loa: cgDeal(), lld: cgDeal(), F: { i: E.iso(T()), k0: '', k: '', rule: null, all: false, first: true } });
/* v : 'cmp' ou 'own', un chemin choisi d'avance ; rien : l'accueil du guide */
function cgOpen(v) { const W = cgNew(v); W.fix = !!v; W.step = cgSteps(W)[0]; ui.bw = W; ui.sheet = null; }
/* un contrat enregistré, remis dans ses champs ; un forfait qui ne tombe pas juste par an était écrit en tout */
function cgFill(c, loa) { const t = v => v ? bwTxt(v) : '', y = c.km == null || Number.isInteger(c.km); return Object.assign(cgDeal(), { f: c.f == null ? '' : bwTxt(c.f), a: t(c.a), n: String(c.n), o: c.o == null ? '' : bwTxt(c.o), km: c.km == null ? '' : String(y ? c.km : Math.round(c.km * c.n / 12)), ku: y ? 'y' : 'all', kp: c.kp == null ? '' : bwNum(c.kp / 100), dep: t(c.dep), fee: t(c.fee), svc: t(c.svc), more: !!(c.fee || c.svc || loa && c.kp != null) }); }
/* un seul écran, rempli avec ce qui est enregistré */
function cgEdit(step, id) {
  const x = caX(id); if (!x) return; const own = !x.k, W = cgNew(own ? 'own' : 'cmp'), C = W.C; Object.assign(C, { name: x.name || '', v: x.v ? bwTxt(x.v) : '', occ: x.occ ? 'y' : 'n' });
  if (own) { C.kind = x.kind; W[x.kind] = cgFill(x, x.kind === 'loa'); Object.assign(W.F, { i: E.iso(x.i), k0: x.k0 ? String(x.k0) : '', rule: E.ruleOf(S, x.rule) ? x.rule : '' }); }
  else { C.km = x.km == null ? '' : String(x.km); C.on = { cash: !!x.k.cash, cr: !!x.k.cr, loa: !!x.k.loa, lld: !!x.k.lld }; if (x.k.cr) W.cr = { ap: x.k.cr.ap ? bwTxt(x.k.cr.ap) : '', r: x.k.cr.avg ? '' : bwNum(x.k.cr.r), n: String(x.k.cr.n) }; ['loa', 'lld'].forEach(k => { if (x.k[k]) W[k] = cgFill(x.k[k], k === 'loa'); }); W.had = Object.assign({}, x.k); }
  W.id = id; W.at = W.step = step; ui.bw = W; ui.sheet = null;
}
/* une comparaison signée : la location qui en sort, prête à dater */
function cgSign(id, k) { const x = caX(id), W = cgNew('own'); if (!x || !x.k || !x.k[k]) return; Object.assign(W.C, { name: x.name || '', v: bwTxt(x.v), occ: x.occ ? 'y' : 'n', kind: k }); W[k] = cgFill(x.k[k], k === 'loa'); W.res = x.res; W.from = id; W.fix = true; W.step = 'cdate'; ui.bw = W; ui.sheet = null; }
function cgSteps(W) {
  const C = W.C; if (W.id) return W.at === 'cways' ? ['cways'].concat(CG_W.filter(k => C.on[k] && !W.had[k]).map(k => 'c' + k)) : [W.at];
  const L = W.fix ? [] : ['chi']; if (!C.mode) return L; return L.concat(C.mode === 'own' ? ['ckind', 'cdeal', 'cdate', 'crule'] : ['ccar', 'cways'].concat(CG_W.filter(k => C.on[k]).map(k => 'c' + k)));
}
/* ---------- la saisie → l'état : un écran, une fonction ; elle rend ce qui manque, ou rien ---------- */
/* un contrat ; prix : celui de la voiture, s'il est connu */
function cgDo(D, loa) {
  const V = s => String(s).trim() ? parse(s) : null, a = parse(D.a || ''), n = Math.round(dec(D.n)), c = { a, n }; if (!(a > 0)) return 'Indiquez le loyer.'; if (!(n >= 2 && n <= 96)) return 'Indiquez la durée, en mois.';
  for (const [q, l] of [['f', 'Premier loyer'], ['dep', 'Dépôt de garantie'], ['fee', 'Remise en état'], ['svc', 'Entretien compris']].concat(loa ? [['o', 'Option d\'achat']] : [])) { const v = V(D[q]); if (v == null) continue; if (!(v >= 0)) return l + ' : un montant, ou rien.'; if (v || q === 'f' || q === 'o') c[q] = v; }
  if (D.km.trim()) { const k = dec(D.km); if (!(k > 0 && k <= 500000)) return 'Kilomètres compris : un nombre, ou rien.'; c.km = D.ku === 'y' ? Math.round(k) : Math.round(k) * 12 / n; }
  if (D.kp.trim()) { const k = dec(D.kp); if (!(k >= 0 && k < 5)) return 'Kilomètre en trop : un prix en euros, 0,11 par exemple.'; c.kp = Math.round(k * 10000) / 100; } return c;
}
const cgDealOf = (o, D, loa) => { const c = cgDo(D, loa); if (typeof c === 'string') return c; ['f', 'a', 'n', 'o', 'km', 'kp', 'dep', 'fee', 'svc'].forEach(q => { if (c[q] == null) delete o[q]; else o[q] = c[q]; }); return ''; };
const CG_DO = {
  ccar: (n, x, W) => { const C = W.C, v = parse(C.v || ''), km = C.km.trim() ? dec(C.km) : null; if (!(v > 0)) return 'Indiquez le prix de la voiture.'; if (km != null && !(km >= 0 && km <= 200000)) return 'Kilomètres par an : un nombre, ou rien.'; if (x.v !== v) delete x.res; Object.assign(x, { name: C.name.trim(), v, occ: C.occ === 'y' }); if (km == null) delete x.km; else x.km = Math.round(km); const c = x.k.cr; if (!c) return ''; if (!((c.ap || 0) < v)) return 'L\'apport du crédit dépasse ce prix.'; if (c.avg) c.r = E.carAvg(v - (c.ap || 0)); return ''; },
  cways: (n, x, W) => { const on = W.C.on, k = {}; if (['cash'].concat(CG_W).filter(q => on[q]).length < 2) return 'Choisissez-en au moins deux.'; if (on.cash) k.cash = true; CG_W.forEach(q => { if (on[q] && x.k[q]) k[q] = x.k[q]; }); x.k = k; return ''; },
  ccr: (n, x, W) => { const D = W.cr, ap = D.ap.trim() ? parse(D.ap) : 0, m = Math.round(dec(D.n)), own = D.r.trim() ? dec(D.r) : null; if (!(ap >= 0 && ap < x.v)) return 'L\'apport : moins que le prix de la voiture.'; if (own != null && !(own >= 0 && own < 30)) return 'Le taux : entre 0 et 30 %.'; if (!(m >= 2 && m <= 120)) return 'Indiquez la durée, en mois.'; x.k.cr = Object.assign({ ap, r: own == null ? E.carAvg(x.v - ap) : own, n: m }, own == null ? { avg: true } : {}); return ''; },
  cloa: (n, x, W) => cgWay(x, 'loa', W.loa), clld: (n, x, W) => cgWay(x, 'lld', W.lld),
  ckind: (n, l, W) => { const C = W.C, v = C.v.trim() ? parse(C.v) : null; if (v != null && !(v > 0)) return 'Prix de la voiture : un montant, ou rien.'; if (l.v !== v) delete l.res; if (W.id && l.kind !== C.kind && C.kind === 'lld') delete l.o; Object.assign(l, { kind: C.kind, name: C.name.trim(), occ: C.occ === 'y' }); if (v == null) delete l.v; else l.v = v; if (!W.id && W.res) l.res = W.res; return ''; },
  cdeal: (n, l, W) => cgDealOf(l, W[W.C.kind], W.C.kind === 'loa'),
  cdate: (n, l, W) => {
    const F = W.F, t = T(), i = bwDay(F.i), k0 = F.k0.trim() ? dec(F.k0) : 0, k = F.k.trim() ? dec(F.k) : null; if (!isFinite(i)) return 'Indiquez la date de livraison.'; if (i > t + 730 || i < t - 3700) return 'Vérifiez l\'année de livraison.'; if (!(k0 >= 0)) return 'Compteur : un nombre de kilomètres.';
    if (k != null && i <= t && !(k >= k0)) return 'Le compteur d\'aujourd\'hui est plus bas qu\'à la livraison.'; l.i = i; l.k0 = Math.round(k0); l.odo = (l.odo || []).filter(q => q.i >= i && q.k >= l.k0); if (k != null && i <= t) l.odo = l.odo.filter(q => q.i !== t).concat({ i: t, k: Math.round(k) }); return '';
  },
  crule: (n, l, W) => { const F = W.F, id = !E.leaseAt(n, l, T()).next ? '' : F.rule == null ? cgRules(n, l).pick : F.rule; caSetRule(n, l, id); if (!W.id && F.first && l.i > n.anchor) { const R = E.carRents(l), a = R.f + (l.dep || 0); if (a > 0) n.extras.push({ id: 'x' + Date.now(), i: l.i, amount: -a, label: caLab(l) + ', premier loyer', dest: '' }); } return ''; }
};
const cgWay = (x, k, D) => { const c = cgDo(D, k === 'loa'); if (typeof c === 'string') return c; x.k[k] = c; return ''; };
/* les échéances de Chaque mois qui peuvent être ce loyer, et celle choisie d'office : la plus proche, sinon une nouvelle */
function cgRules(n, l) { const C = E.ruleFor(n, l.a, E.parts(l.i).d, T(), l.id), b = C[0] && (C[0].exact || C[0].near) ? C[0] : null; return { C, best: b, pick: b ? b.id : '+' }; }
/* l'état tel qu'il serait enregistré, jusqu'à l'écran « to » compris : { n, o (la comparaison ou la location) } ou { err, at } */
function cgDraft(W, to) {
  const n = E.copy(S), St = cgSteps(W), own = W.C.mode === 'own', c = n.car = n.car || { C: [], L: [] }, end = to ? St.indexOf(to) : St.length - 1; let o = W.id ? (own ? c.L : c.C).find(q => q.id === W.id) : null;
  if (!o) { o = own ? { id: 'l' + W.nid, k0: 0, odo: [], rule: '' } : { id: 'c' + W.nid, k: {} }; (own ? c.L : c.C).push(o); }
  for (let k = 0; k <= end; k++) { const f = CG_DO[St[k]], e = f ? f(n, o, W) : ''; if (e) return { err: e, at: St[k] }; } return { n, o };
}
/* ---------- les écrans ---------- */
const cgSeg = (k, cur, L, lab) => bwSeg(k, cur, L, lab).replace(/data-a="bwSet"/g, 'data-a="cgSet"');
const cgCard = (...a) => lwCard(...a).replace('data-a="lwSet"', 'data-a="cgSet"');
const cgBig = (v, l) => `<div class="lw-lv"><b class="num">${v}</b><span>${l}</span></div>`;
function cgHi() {
  const B = [['Comptant', 58, 6], ['Crédit', 58, 19], ['LOA', 58, 24], ['LLD', 58, 14]];
  return `<h1>Votre voiture</h1><p>La payer d'un coup, emprunter ou la louer : l'app ramène tout au même chiffre, ce que chaque façon vous coûte par mois.</p>
<div class="lw-hi ca-hi" aria-hidden="true">${B.map(([l, a, b]) => `<div><span>${l}</span><span class="tk"><i style="width:${a}%"></i><i class="xi" style="width:${b}%"></i></span></div>`).join('')}</div>
<div class="bw-rs">${cgCard('mode', 'cmp', false, 'Comparer avant de signer', 'LOA, LLD, crédit et comptant, sur la même durée')}${cgCard('mode', 'own', false, 'Suivre une location déjà signée', 'loyers qui restent, kilomètres, fin du contrat')}</div>
<p class="mut"><b>LOA</b>\u00a0: vous la louez, avec le droit de l'acheter à la fin. <b>LLD</b>\u00a0: vous la louez, puis vous la rendez. On dit aussi «\u00a0leasing\u00a0» pour les deux.</p>`;
}
const cgName = W => bwF('Nom', 'C:name', W.C.name, '', { text: true, ph: 'Citadine, SUV…', cls: 'txt' });
const cgOcc = W => cgSeg('occ', W.C.occ, [['n', 'Neuve'], ['y', 'D\'occasion']], 'Neuve ou d\'occasion');
const cgCar = W => `<h1>Quelle voiture ?</h1>${cgName(W)}${cgOcc(W)}<div class="bw-2">${bwF('Prix', 'C:v', W.C.v, '€')}${bwF('Vous roulez par an', 'C:km', W.C.km, 'km')}</div><p class="mut lw-n">Le prix si vous l'achetiez, remise déduite. Les kilomètres servent à compter ceux qu'une location ferait payer en plus.</p><div id="bw-live">${cgLive()}</div>`;
const CG_T = { cash: ['Comptant', 'vous la payez en une fois'], cr: ['Crédit', 'vous empruntez, elle est à vous'], loa: ['LOA', 'vous la louez, et pouvez l\'acheter à la fin'], lld: ['LLD', 'vous la louez, puis vous la rendez'] };
const cgWays = W => `<h1>Que comparer ?</h1><p class="mut">Touchez pour retirer une façon, ou la remettre.</p><div class="bw-rs">${Object.keys(CG_T).map(k => cgCard('on', k, W.C.on[k], CG_T[k][0], CG_T[k][1])).join('')}</div>${W.id ? '' : '<p class="mut">Il vous manque une offre ? Demandez-la pour la même durée que l\'autre : la comparaison sera plus juste.</p>'}`;
function cgCr(W) {
  const D = W.cr, d = cgDraft(W, 'cways'), v = d.o && d.o.v || 0, ap = D.ap.trim() ? parse(D.ap) || 0 : 0, r = E.carAvg(Math.max(0, v - ap));
  return `<h1>Le crédit</h1><div class="bw-2">${bwF('Apport', 'cr:ap', D.ap, '€', { ph: '0' })}${bwF('Durée', 'cr:n', D.n, 'mois')}</div>${bwF('Taux tout compris (TAEG)', 'cr:r', D.r, '%', { ph: bwNum(r), cls: 'half' })}<p class="mut lw-n">Le TAEG est écrit sur toute offre de crédit. Vide : ${bwNum(r)}\u00a0%, la moyenne des crédits de cette taille à l'été 2026.</p><div id="bw-live">${cgLive()}</div>`;
}
function cgDealStep(W, k, own) {
  const D = W[k], loa = k === 'loa', F = (l, q, u, o) => bwF(l, k + ':' + q, D[q], u, o), kp = F('Kilomètre en trop', 'kp', '€', { ph: bwNum(E.CAR_KP / 100) }), dep = F('Dépôt de garantie', 'dep', '€', { ph: '0' });
  return `<h1>${own ? 'Votre' : 'L\'offre de'} ${loa ? 'LOA' : 'LLD'}</h1><div class="bw-2">${F('Premier loyer', 'f', '€', { ph: D.a })}${F('Loyer par mois', 'a', '€')}</div><div class="bw-2">${F('Durée', 'n', 'mois', { ph: '37' })}${loa ? F('Option d\'achat', 'o', '€') : dep}</div>
<div class="bw-2">${F('Kilomètres compris', 'km', D.ku === 'y' ? 'par an' : 'en tout', { u: k, ua: 'cgUnit' })}${loa ? dep : kp}</div><p class="mut lw-n">Premier loyer\u00a0: souvent plus gros, jamais rendu ; vide, il est comme les autres. ${loa ? 'Option d\'achat\u00a0: son prix si vous la gardez à la fin. ' : ''}Dépôt\u00a0: rendu à la fin.</p>
${D.more ? `<div class="bw-2">${loa ? kp : ''}${F('Remise en état', 'fee', '€', { ph: '0' })}${loa ? '' : F('Entretien compris', 'svc', '€ par an', { ph: '0' })}</div>${loa ? F('Entretien compris', 'svc', '€ par an', { ph: '0', cls: 'half' }) : ''}<p class="mut lw-n">Remise en état\u00a0: rayures et chocs facturés au retour. Entretien compris\u00a0: ce que vous paieriez ailleurs, si le loyer le couvre.</p>` : ''}<div id="bw-live">${cgLive()}</div>${D.more ? '' : `<div class="bw-more"><button class="link" data-a="cgMore" data-v="${k}">${loa ? 'Kilomètre en trop, remise en état, entretien' : 'Remise en état, entretien compris'}</button></div>`}`;
}
const cgKind = W => `<h1>Quel contrat ?</h1><div class="bw-rs">${cgCard('kind', 'loa', W.C.kind === 'loa', 'LOA', 'je pourrai l\'acheter à la fin')}${cgCard('kind', 'lld', W.C.kind === 'lld', 'LLD', 'je la rendrai à la fin')}</div>${cgName(W)}${bwF('Prix de la voiture', 'C:v', W.C.v, '€', { ph: 'facultatif', cls: 'half' })}<p class="mut lw-n">${W.C.kind === 'loa' ? 'Avec son prix, l\'app dira si l\'acheter à la fin vaut le coup.' : 'Il est sur le contrat, ou sur le site de la marque.'}</p>${W.C.v.trim() ? cgOcc(W) : ''}`;
function cgDate(W) {
  const F = W.F, past = !(bwDay(F.i) > T()); return `<h1>${past ? 'Depuis quand ?' : 'Pour quand ?'}</h1><div class="bw-2">${bwF('Livrée le', 'F:i', F.i, '', { type: 'date', x: 'data-ch="cgDate"' })}${bwF('Compteur ce jour-là', 'F:k0', F.k0, 'km', { ph: '0' })}</div>${past && !W.id ? bwF('Compteur aujourd\'hui', 'F:k', F.k, 'km', { ph: 'facultatif', cls: 'half' }) : ''}<div id="bw-live">${cgLive()}</div>`;
}
/* « C'est bien lui ? » : l'échéance de Chaque mois qui est déjà ce loyer, sinon celle à ajouter ; livrée plus tard, son premier loyer aussi */
function cgRuleStep(W) {
  const d = cgDraft(W, 'cdate'); if (d.err) return `<h1>Il manque un chiffre</h1><p>${esc(d.err)}</p>`; const F = W.F, l = d.o, t = T(), x = E.leaseAt(d.n, l, t), late = !W.id && l.i > S.anchor, R = E.carRents(l), a0 = R.f + (l.dep || 0);
  const first = late && a0 > 0 ? `<label class="row lw-s"><span class="grow">Noter aussi le premier loyer<span class="sub">${money(a0)} le ${dm(l.i)}${l.dep ? ', dépôt de garantie compris' : ''}</span></span><input class="sw" type="checkbox" role="switch" data-ch="cgFirst" ${F.first ? 'checked' : ''}></label>` : '';
  if (!x.next) return `<h1>Plus aucun loyer</h1><p class="mut">Tous sont payés : rien à relier à Chaque mois.</p>${first}`;
  const X = cgRules(S, l), day = E.parts(l.i).d, cur = F.rule == null ? X.pick : F.rule, rc = r => cgCard('rule', r.id, cur === r.id, esc(r.label), 'chaque mois, le ' + r.day, money(r.a)), all = F.all || W.id;
  const none = cgCard('rule', '+', cur === '+', 'L\'ajouter à Chaque mois', `le ${day} du mois, jusqu'en ${bdMY(x.D[x.D.length - 1])}`, money(l.a)) + cgCard('rule', '', cur === '', 'Ne pas le relier', 'votre reste à vivre ne change pas', '');
  return `<h1>${X.best && !W.id ? 'C\'est bien lui ?' : 'Et dans Chaque mois ?'}</h1><p class="mut">${W.id ? 'L\'échéance qui paie ce loyer :' : X.best ? X.best.exact ? 'Une échéance de Chaque mois correspond, au centime.' : `Une échéance de Chaque mois est très proche de ${money(l.a)}.` : `Aucune échéance ne correspond à ${money(l.a)}.`}</p><div class="bw-rs">${(all ? X.C.slice(0, 12) : X.best ? [X.best] : []).map(rc).join('')}${all || !X.best ? none : ''}</div>${!all && X.C.length ? `<button class="link bw-c" data-a="cgAll">${X.best ? 'Non, une autre' : 'Choisir une échéance existante'}</button>` : ''}
${cur && cur !== '+' ? '<p>Rien n\'est compté deux fois. Elle s\'arrêtera avec le contrat.</p>' : ''}${first}`;
}
/* ce qui se calcule pendant la saisie */
function cgLive() {
  const W = ui.bw; if (!W || !W.C) return ''; const C = W.C, v = parse(C.v || ''), k = W.step === 'cdeal' ? C.kind : W.step.slice(1);
  if (W.step === 'ccar') return v > 0 ? cgBig(blE(v - E.carVal({ v, occ: C.occ === 'y' }, 48)), 'de valeur perdue en 4 ans, à peu près, quelle que soit la façon de la payer') : '';
  if (W.step === 'ccr') { const x = { v, k: {} }, e = CG_DO.ccr(null, x, W); if (e) return ''; const c = x.k.cr, m = E.carPay(x.v - c.ap, c.r, c.n); return cgBig(money(m), `par mois, dont ${blE(Math.max(0, m * c.n - (x.v - c.ap)))} d'intérêts en tout`); }
  if (k === 'loa' || k === 'lld') { const c = cgDo(W[k], k === 'loa'); if (typeof c === 'string') return ''; const r = k === 'loa' ? E.carRate(c, v) : null; return r != null && r > 0 ? cgBig(num(r, 1) + '\u00a0%', 'par an : le crédit que cache cette LOA, si vous l\'achetez à la fin') : cgBig(blE(E.carRents(c).all), `de loyers en ${caDur(c.n)}, le premier compris`); }
  if (W.step === 'cdate') { const d = cgDraft(W, 'cdate'); if (d.err) return ''; const x = E.leaseAt(d.n, d.o, T()); return x.on ? x.left ? cgBig(blE(x.due), `encore à payer, jusqu'en ${bdMY(x.D[x.D.length - 1])}`) : cgBig('Fini', `depuis ${bdMY(x.end)}`) : cgBig(bdMY(x.end), 'la fin du contrat'); } return '';
}
const CG_V = { chi: cgHi, ccar: cgCar, cways: cgWays, ccr: cgCr, cloa: W => cgDealStep(W, 'loa'), clld: W => cgDealStep(W, 'lld'), ckind: cgKind, cdeal: W => cgDealStep(W, W.C.kind, true), cdate: cgDate, crule: cgRuleStep };
function cgNext(W) { W.err = ''; const St = cgSteps(W), d = cgDraft(W, W.step); if (d.err) { W.err = d.err; if (d.at !== W.step) W.step = d.at; return; } W.step = St[Math.min(St.length - 1, St.indexOf(W.step) + 1)]; }
function cgSave(W) {
  W.err = ''; const d = cgDraft(W); if (d.err) { W.err = d.err; W.step = d.at; return; } const n = d.n, o = d.o, own = W.C.mode === 'own', was = W.id ? caX(W.id) : null; n.settings.car = true;
  if (own && was) caSwap(n, o, was); if (W.from) caSign(n, W.from, o.kind, o.id); ui.bw = null; ui.sheet = null; ui.tab = 'savings'; ui.view = 'car'; ui.car = (own ? 'l:' : 'c:') + o.id; if (!was) { ui.nav = null; ui.caW = ''; window.scrollTo(0, 0); }
  commit(n, caName(o) + (was ? ' : modifié' : own ? ' : location ajoutée' : ' : comparaison enregistrée')); return true;
}
/* ce que ce guide change dans la coque commune (bwKit) */
const CG_KIT = { n: 'Voiture', steps: cgSteps, V: CG_V, live: cgLive, next: cgNext, save: cgSave, bare: W => W.step === 'chi', go: (W, last) => last && !W.id && W.C.mode === 'cmp' ? 'Comparer' : '' };
/* actions de cet écran (data-a) */
Object.assign(A, {
  cgOpen: v => { cgOpen(v); },
  cgEdit: v => { const k = v.indexOf(':'); cgEdit(v.slice(0, k), v.slice(k + 1)); },
  cgSet: (v, el) => { const W = ui.bw, C = W.C, k = el.dataset.k; W.err = ''; if (k === 'mode') { C.mode = v; W.step = cgSteps(W)[1]; } else if (k === 'on') C.on[v] = !C.on[v]; else if (k === 'rule') W.F.rule = v; else C[k] = v; },
  cgUnit: v => { const D = ui.bw[v], k = dec(D.km), n = Math.round(dec(D.n)); if (D.km.trim() && k > 0 && n > 0) D.km = String(Math.round(D.ku === 'y' ? k * n / 12 : k * 12 / n)); D.ku = D.ku === 'y' ? 'all' : 'y'; },
  cgMore: v => { ui.bw[v].more = true; },
  cgAll: () => { ui.bw.F.all = true; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  cgDate: () => render(),
  cgFirst: el => { ui.bw.F.first = el.checked; return render(); }
});
