/* Locations · le guide de démarrage, plein écran : la coque de Biens et dettes (ui.bw, epargne/guide-biens.js), avec ses propres écrans quand W.R est là.
   Un accueil, le logement (un de Biens et dettes, ou un nouveau), à qui il est, son prêt, comment il est loué, ce qu'il coûte, où arrive le loyer, l'impôt,
   puis ce qu'il laisse par mois. « À qui » vient avant les montants : ils se saisissent en entier, l'app compte la part. Chaque écran se rouvre seul pour
   modifier (W.id : le logement ; W.step : l'écran).
   Dépend de : E.locAt, rentIn, rentFor, coOf (calc/locations.js), E.ruleFor, loanAt (calc/biens.js), bwF, bwDay, bwGood, bwLoan, bwNewL (guide-biens.js), bdSetRule,
   bdName, bdMY (biens.js), loBar, loE, loTmi (locations.js).
   Règles : rien n'est enregistré avant la fin ; un coût inconnu reste vide, l'app dira ce qui manque ; ce que l'app sait déjà (prêt, tranche, société) n'est
   plus demandé ; le loyer et la mensualité sont reliés à Chaque mois, comptés une seule fois, ou n'y sont pas du tout (compte à part, société). */
const LW_CO = [['ir', 'Les associés, chacun sa part', 'impôt sur le revenu : le cas d\'une SCI qui n\'a rien demandé'], ['is', 'La société elle-même', 'impôt sur les sociétés, choisi dans ses statuts'], ['fam', 'Les associés d\'une SARL de famille', 'pour louer meublé entre proches']];
const LW_K = [['tf', 'Taxe foncière'], ['cop', 'Charges de copropriété'], ['rec', 'Remboursé'], ['as', 'Assurance'], ['cfe', 'CFE'], ['oth', 'Autres frais']];
const lwNew = () => ({ ty: 'vide', r: '', c: '', from: '', own: 'me', part: '50', co: '', cn: '', ct: 'ir', cp: '50', acc: '', day: '5', rr: null, lr: {}, stop: true, tf: '', cop: '', rec: '', as: '', gest: '', oth: '', cfe: '', mob: '', mobi: '', land: '', cpt: '', reg: 'auto', tmi: null, pre: false, chd: '' });
const lwHomes = () => (S.goods || []).filter(g => g.kind === 'home' && !g.loc), lwLoans = id => (S.loans || []).filter(l => l.good === id);
/* la part d'un logement déjà dans Biens et dettes, reprise */
const lwPart = (R, g) => { const p = g && g.part > 0 && g.part < 100; R.own = p ? 'few' : 'me'; R.part = p ? bwNum(g.part) : '50'; };
/* gid : un logement déjà dans Biens et dettes, choisi d'avance depuis sa page */
function lwOpen(gid) {
  const g = gid ? bdGood(gid) : null, W = { step: '', G: null, D: null, has: 'y', rule: null, all: false, err: '', nid: Date.now().toString(36), gid: g ? g.id : '', fix: !!g, R: lwNew() };
  if (g) { W.has = 'n'; lwPart(W.R, g); } W.step = lwSteps(W)[0]; lwEnter(W); ui.bw = W; ui.sheet = null;
}
/* un seul écran, rempli avec ce qui est enregistré */
function lwEdit(step, id) {
  const g = bdGood(id), l = g && g.loc; if (!l) return; const R = lwNew(), k = l.k || {}, t = v => v == null ? '' : bwTxt(v), c = E.coOf(S, l.co), cf = S.loc || {};
  Object.assign(R, { ty: l.ty, from: E.iso(l.from), own: c ? 'co' : g.part > 0 && g.part < 100 ? 'few' : 'me', part: g.part > 0 && g.part < 100 ? bwNum(g.part) : '50', co: c ? c.id : '', acc: l.acc, day: String(l.day || 5), rr: E.ruleOf(S, l.rule) ? l.rule : '', gest: k.gest ? bwNum(k.gest) : '', mob: l.mob ? t(l.mob.a) : '', mobi: l.mob ? E.iso(l.mob.i) : '', land: l.land != null ? bwNum(l.land) : '', cpt: t((c ? c.cpt : cf.cpt) || null) });
  LW_K.forEach(([q]) => { R[q] = t(k[q]); }); lwTy(R, l, l.ty); ui.bw = { step, G: null, D: null, has: 'n', rule: null, all: false, err: '', id, gid: id, nid: Date.now().toString(36), R }; ui.sheet = null;
}
/* vide ou meublé, sur l'écran rouvert : une autre façon que celle enregistrée vaut à partir d'aujourd'hui, sauf autre date ; la même, depuis son dernier changement */
function lwTy(R, l, v) { const h = v === l.ty && l.hist ? l.hist[l.hist.length - 1] : null; R.ty = v; R.pre = v !== l.ty || !!h; R.chd = E.iso(h ? h.to + 1 : T()); }
/* la famille d'impôt du logement en cours : V vide, M meublé, C société qui paie l'impôt */
const lwCoTy = W => { const R = W.R; return R.own !== 'co' ? '' : R.co && R.co !== '+' ? (E.coOf(S, R.co) || { ty: 'ir' }).ty : R.ct; };
function lwGrp(W) { const c = lwCoTy(W), m = W.R.ty === 'meu'; return !c ? m ? 'M' : 'V' : c === 'fam' ? 'M' : c === 'is' || m ? 'C' : 'V'; }
const lwReg = W => W.R.own !== 'co' && !(S.loc || {})[lwGrp(W) === 'V' ? 'v' : 'm'], lwTax = W => lwGrp(W) !== 'C' && (S.settings.tmi == null || lwReg(W));
/* les échéances de Chaque mois déjà reliées à ce logement : son loyer, ses prêts */
const lwLinks = id => { const g = bdGood(id); return !g ? [] : [(g.loc || {}).rule].concat(lwLoans(id).map(l => l.rule)).map(k => E.ruleOf(S, k)).filter(r => r && E.ruleActive(r)); };
function lwSteps(W) {
  if (W.id) return [W.step]; const g = W.gid ? bdGood(W.gid) : null, ln = g && lwLoans(g.id).length, L = E.rentals(S).length ? [] : ['lhi']; if (lwHomes().length && !W.fix) L.push('lwhich'); if (W.fix && !ln) L.push('lhas'); if (!g) L.push('good');
  L.push('lown'); if (W.has === 'y' && !ln) L.push('loan'); L.push('lrent', 'lcost', 'lacc'); if (lwTax(W)) L.push('ltax'); return L.concat('lsum');
}
/* ce qui se prépare en arrivant sur un écran */
function lwEnter(W) {
  if (W.step === 'good' && !W.G) W.G = { kind: 'home', name: '', ty: 'apt', v: '', i: '', fee: '', part: '100', zone: '', loss: '15' };
  if (W.step === 'loan' && !W.D) W.D = Object.assign(bwNewL('immo', W.gid || ''), { part: '' });
  if (W.step === 'lrent') { const g = W.gid ? bdGood(W.gid) : null; if (!W.R.from) W.R.from = g ? E.iso(g.i) : W.G ? W.G.i : ''; if (lwCoTy(W) === 'fam') W.R.ty = 'meu'; }
  if (W.step === 'lacc' && !W.R.acc) W.R.acc = W.R.own === 'co' ? 'sep' : 'cur'; if (W.step === 'ltax' && W.R.tmi == null && S.settings.tmi != null) W.R.tmi = S.settings.tmi;
}
/* ---------- la saisie → l'état : un écran, une fonction ; elle rend ce qui manque, ou rien ---------- */
const LW_FAM = 'Une SARL de famille ne loue que du meublé.';
const LW_DO = {
  lrent: (n, g, R, W) => {
    const r = parse(R.r || ''), c = R.c.trim() ? parse(R.c) : 0, i = bwDay(R.from), l = g.loc; if (!W.id && !(r > 0)) return 'Indiquez le loyer.'; if (!W.id && !(c >= 0)) return 'Charges : un montant, ou rien.'; if (!isFinite(i)) return 'Indiquez depuis quand il est loué.'; if (i > T() + 366) return 'Une date d\'ici un an au plus.'; if (R.ty !== 'meu' && (E.coOf(n, l.co) || {}).ty === 'fam') return LW_FAM;
    /* locataire déjà là à l'achat : ses loyers comptent depuis l'achat */
    l.from = Math.max(i, g.i); if (W.id && R.pre && lwTwo(W)) {
      const j = bwDay(R.chd), w = R.ty === 'meu' ? 'meublé' : 'vide'; if (!isFinite(j)) return `Indiquez depuis quand il est loué ${w}.`; if (j > T() + 366) return 'Une date d\'ici un an au plus.'; if (j <= l.from) return `Une date après le ${dm(l.from)} ${E.parts(l.from).y}, son premier jour loué.`; E.tySet(l, j, R.ty);
    } else { l.ty = R.ty; delete l.hist; } if (l.ty !== 'meu' && !l.hist) delete l.mob; if (!W.id) l.L = [{ i: l.from, r, c }]; else { l.L = l.L.filter((q, k) => q.i > l.from || k === l.L.reduce((b, z, j) => z.i <= l.from ? j : b, 0)); l.L[0].i = Math.min(l.L[0].i, l.from); } return '';
  },
  lown: (n, g, R, W) => {
    const old = g.part || 100; let p = 100, co = ''; if (R.own === 'few') { p = dec(R.part); if (!(p > 0 && p < 100)) return 'Votre part : entre 1 et 99 %.'; }
    if (R.own === 'co') {
      const c = R.co && R.co !== '+' ? n.loc.cos.find(x => x.id === R.co) : null; if (W.id && g.loc.ty !== 'meu' && (c ? c.ty : R.ct) === 'fam') return LW_FAM; if (c) { co = c.id; p = c.part || 100; }
      else { p = dec(R.cp); if (!(p > 0 && p <= 100)) return 'Votre part : entre 1 et 100 %.'; co = 'c' + W.nid; n.loc.cos.push({ id: co, name: R.cn.trim() || 'Société', ty: R.ct, part: p, cpt: 0 }); }
    }
    n.loans.forEach(l => { if (l.good === g.id && (l.part || 100) === old) l.part = p; }); g.part = p; g.loc.co = co; return '';
  },
  lcost: (n, g, R) => {
    const l = g.loc, k = {}, c = E.coOf(n, l.co), V = s => s.trim() ? parse(s) : null; for (const [q, lab] of LW_K) { const v = V(R[q]); if (v == null) continue; if (!(v >= 0)) return lab + ' : un montant, ou rien.'; k[q] = v; }
    if (R.gest.trim()) { const v = dec(R.gest); if (!(v >= 0 && v <= 40)) return 'Frais d\'agence : entre 0 et 40 %.'; k.gest = v; } if (l.ty !== 'meu' && !l.hist) delete k.cfe; l.k = k;
    if (l.ty === 'meu') { const a = V(R.mob), i = bwDay(R.mobi); if (a != null && !(a >= 0)) return 'Meubles : un montant, ou rien.'; if (a > 0) l.mob = { a, i: isFinite(i) ? i : l.from }; else delete l.mob; }
    if (R.land.trim()) { const v = dec(R.land); if (!(v >= 0 && v <= 90)) return 'Part du terrain : entre 0 et 90 %.'; l.land = v; } else delete l.land;
    const a = V(R.cpt); if (a != null && !(a >= 0)) return 'Comptable : un montant, ou rien.'; if (lwCpt(n, g)) { if (c) c.cpt = a || 0; else n.loc.cpt = a || 0; } return '';
  },
  lacc: (n, g, R, W) => {
    const l = g.loc, t = T(), old = l.acc; l.acc = R.acc || (R.own === 'co' ? 'sep' : 'cur');
    if (l.acc === 'sep') { if (R.stop) lwLinks(g.id).forEach(r => { const x = n.monthly.find(q => q.id === r.id); if (x) E.ruleStop(x, t); }); if (R.stop) { l.rule = ''; n.loans.forEach(q => { if (q.good === g.id) q.rule = ''; }); } return ''; }
    const d = Math.round(dec(R.day)), X = lwRents(n, g, W), id = R.rr == null ? X.pick : R.rr; if (!(d >= 1 && d <= 31)) return 'Le jour du mois : de 1 à 31.'; l.day = d; l.rule = id;
    if (id === '+') { const r = { id: lwId(n), day: d, amount: E.rentIn(g, Math.max(t, l.from)), label: 'Loyer ' + bdName(g), on: true, from: Math.max(t, l.from), dest: '', destFrom: t, every: 1, mk: 0, abo: false }; n.monthly.push(r); l.rule = r.id; }
    else if (id) { const r = n.monthly.find(q => q.id === id); if (r) { r.abo = false; l.day = r.day; } }
    lwLns(n, g, W, old).forEach(({ l: q, x, cur, v }) => { if (v === cur) return; if (!v) { q.rule = ''; return; } bdSetRule(n, q, v, x); if (v === '+' && !q.name) n.monthly.find(r => r.id === q.rule).label = 'Prêt ' + bdName(g); }); return '';
  },
  ltax: (n, g, R, W) => { if (R.tmi == null) return 'Choisissez votre tranche.'; n.settings.tmi = R.tmi; if (lwReg(W)) n.loc[lwGrp(W) === 'V' ? 'v' : 'm'] = R.reg; return ''; }
};
const lwId = n => { let k = Date.now(); while (n.monthly.some(r => r.id === 'm' + k)) k++; return 'm' + k; };
/* un comptable : pour un meublé ou une société */
const lwCpt = (n, g) => !!E.coOf(n, g.loc.co) || g.loc.ty === 'meu';
/* les entrées de Chaque mois qui peuvent être ce loyer, et celle choisie d'office : la plus proche, sinon une nouvelle */
function lwRents(n, g, W) { const a = E.rentIn(g, Math.max(T(), g.loc.from)), C = E.rentFor(n, a, Math.round(dec(W.R.day)) || 5, T(), g.id), b = C[0] && (C[0].exact || C[0].near) ? C[0].id : '+'; return { a, C, pick: b }; }
/* ses prêts en cours, et l'échéance qui paie chacun : cur, celle d'aujourd'hui ; v, celle qui est choisie : d'office la plus proche, sinon une nouvelle ; sur un
   écran rouvert (was : le compte d'avant), ce qui est enregistré */
const lwLns = (n, g, W, was) => (n.loans || []).filter(l => l.good === g.id && l.lines).map(l => {
  const t = T(), x = E.loanAt(n, l, t); if (x.done || !x.next) return null; const pay = x.next.pay, day = E.parts(x.next.i).d, C = E.ruleFor(n, pay, day, t, l.id), cur = E.ruleOf(n, l.rule) ? l.rule : '', k = W.R.lr[l.id];
  return { l, x, pay, day, C, cur, v: k != null ? k : cur || W.id && was === 'cur' ? cur : C[0] && (C[0].exact || C[0].near) ? C[0].id : '+' };
}).filter(Boolean);
/* l'état tel qu'il serait enregistré, jusqu'à l'écran « to » compris : { n, g } ou { err, at } */
function lwDraft(W, to) {
  const n = E.copy(S), St = lwSteps(W), end = to ? St.indexOf(to) : St.length - 1, c = n.loc || {}; n.goods = n.goods || []; n.loans = n.loans || []; n.loc = Object.assign({ y0: E.parts(T()).y, cpt: 0 }, c, { cos: c.cos || [] }); let g = W.gid ? n.goods.find(x => x.id === W.gid) : null;
  for (let k = 0; k <= end; k++) {
    const s = St[k]; if (s === 'good') { const x = bwGood(W.G); if (typeof x === 'string') return { err: x, at: s }; if (!x.name && n.goods.some(q => q.kind === 'home' && bdName(q) === bdName(x))) return { err: 'Donnez-lui un nom, pour le reconnaître.', at: s }; g = Object.assign(x, { id: 'g' + W.nid }); n.goods.push(g); }
    else if (s === 'loan') { const x = bwLoan(W.D); if (typeof x === 'string') return { err: x, at: s }; if (E.loanAt(n, x, T()).bad) return { err: 'La mensualité ne couvre pas les intérêts.', at: s }; n.loans.push(Object.assign(x, { id: 'l' + W.nid, good: g.id, part: W.R.own === 'few' && W.D.part.trim() ? x.part : g.part || 100 })); }
    else if (s === 'lwhich' && !W.gid && W.gid !== '') return { err: 'Choisissez un logement.', at: s };
    else if (LW_DO[s] && g) { if (!g.loc) g.loc = { ty: 'vide', from: g.i, L: [], day: 5, off: [], acc: '', rule: '', co: '', k: {}, wk: [] }; const e = LW_DO[s](n, g, W.R, W); if (e) return { err: e, at: s }; if (s === 'lcost' && !g.loc.acc) g.loc.acc = W.R.own === 'co' ? 'sep' : 'cur'; }
  }
  return { n, g };
}
/* ---------- les écrans ---------- */
const lwSeg = (k, cur, L, lab) => bwSeg(k, cur, L, lab).replace(/data-a="bwSet"/g, 'data-a="lwSet"');
const lwCard = (k, v, on, a, b, r) => `<button class="bw-r${on ? ' on' : ''}" data-a="lwSet" data-k="${k}" data-v="${esc(v)}" aria-pressed="${on}"><span class="grow"><b>${a}</b>${b ? `<span class="sub">${b}</span>` : ''}</span>${r ? `<span class="num">${r}</span>` : ''}</button>`;
const lwPick = (id, lab, k, cur, L) => `<div class="bw-f lw-p"><label for="${id}">${lab}</label><span class="bw-i sel"><select id="${id}" data-ch="lwPick" data-k="${k}">${L.map(([v, l]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${l}</option>`).join('')}</select></span></div>`;
function lwHi() {
  const P = [['xc', 'prêt', 41], ['xh', 'charges', 22], ['xt', 'impôt', 13], ['xl', 'pour vous', 24]];
  return `<h1>Vos logements loués</h1><p>Pour chacun, l'app calcule ce qu'il vous laisse par mois une fois tout payé, ce qu'il rapporte vraiment, et l'impôt à déclarer.</p>
<div class="lw-hi" aria-hidden="true"><span>Un loyer</span><div class="lo-bar">${P.map(p => `<i class="${p[0]}" style="flex:${p[2]}"></i>`).join('')}</div><div class="lw-hl">${P.map(p => `<span style="flex:${p[2]}">${p[1]}</span>`).join('')}</div></div>
<div class="dt-k">À garder sous la main</div>${[['L\'offre de prêt', 'montant, taux, durée, assurance'], ['L\'avis de taxe foncière', ''], ['Le relevé des charges de copropriété', '']].map(([a, b]) => `<div class="bd-l"><span class="grow"><b>${a}</b>${b ? `<span class="sub">${b}</span>` : ''}</span></div>`).join('')}
<p class="mut">Vide ou meublé, à votre nom, à plusieurs ou par une société : tout est prévu. Il manque un papier ? Continuez, tout se complète plus tard.</p>`;
}
const lwHas = W => `<h1>Un prêt à rembourser ?</h1><p class="mut">Aucun n'est noté pour ${esc(bdName(bdGood(W.gid)))}.</p><div class="bw-rs">${lwCard('has', 'y', W.has === 'y', 'Oui', 'montant, taux, durée : tout est dans votre offre')}${lwCard('has', 'n', W.has !== 'y', 'Non', 'payé comptant, ou déjà remboursé')}</div>`;
function lwWhich(W) {
  const g = W.gid ? bdGood(W.gid) : null; return `<h1>Quel logement louez-vous\u00a0?</h1><div class="bw-rs">${lwHomes().map(x => lwCard('gid', x.id, W.gid === x.id, esc(bdName(x)), `${blE(x.v)} en ${bdMY(x.i)}, ${lwLoans(x.id).length ? 'prêt déjà noté' : 'sans prêt noté'}`)).join('')}${lwCard('gid', '', W.gid === '', 'Un autre logement', 'pas encore dans l\'app')}</div>
${g && !lwLoans(g.id).length ? `<div class="bw-q"><span>Un prêt à rembourser ?</span>${lwSeg('has', W.has, [['y', 'Oui'], ['n', 'Non']], 'Un prêt à rembourser')}</div>` : ''}`;
}
/* le rendement des loyers seuls, pendant la saisie */
function lwLive() {
  const W = ui.bw; if (!W || !W.R) return ''; const R = W.R;
  if (W.step === 'lrent' && !W.id) { const r = parse(R.r || ''), v = W.gid ? (bdGood(W.gid) || {}).v : W.G ? parse(W.G.v) : 0; return r > 0 && v > 0 ? `<div class="lw-lv"><b class="num">${num(r * 1200 / v, 1)}\u00a0%</b><span>par an, avant les charges, le prêt et l'impôt</span></div>` : ''; }
  if (W.step === 'lcost') { const d = lwDraft(W, 'lcost'); if (d.err) return ''; const x = E.locYear(d.n, { g: d.g, L: [] }, E.parts(T()).y, { t: T(), norm: true, now: true, cpt: 0 }); return x.cT ? `<div class="lw-lv"><b class="num">${blE(Math.round(x.cT / 12))}</b><span>par mois${d.g.part < 100 ? ', votre part' : ''}${x.rec ? `, soit ${num(x.cT / x.rec * 100, 0)}\u00a0% du loyer` : ''}</span></div>` : ''; }
  return '';
}
/* le passage du vide au meublé n'a d'effet que si l'associé paie lui-même */
const lwTwo = W => { const c = lwCoTy(W); return !c || c === 'ir'; };
function lwRent(W) {
  const R = W.R, v = R.ty === 'vide', civ = !v && lwCoTy(W) === 'ir';
  return `<h1>${W.id ? 'Vide ou meublé' : 'Comment est-il loué ?'}</h1>${lwSeg('ty', R.ty, [['vide', 'Vide'], ['meu', 'Meublé']], 'Vide ou meublé')}<p class="mut">${v ? 'Le locataire apporte ses meubles.' : 'Lits, cuisine équipée, table, rangements : tout est là.'} L'impôt n'est pas le même.${info('Vide : ce sont des revenus fonciers. Meublé : des bénéfices, où l\'usure du logement et des meubles se déduit aussi. Une location de vacances suit encore d\'autres règles, que l\'app ne calcule pas.')}</p>${civ ? `<p>${LW_CIV}</p>` : ''}
${W.id ? '' : `<div class="bw-2">${bwF('Loyer par mois', 'R:r', R.r, '€')}${bwF('Charges par mois', 'R:c', R.c, '€', { ph: '0' })}</div><p class="mut lw-n">Charges : ce que le locataire verse en plus du loyer.</p>`}<div class="bw-2">${bwF('Loué depuis le', 'R:from', R.from, '', { type: 'date', x: `max="${E.iso(T() + 366)}"` })}${W.id && R.pre && lwTwo(W) ? bwF(`${v ? 'Vide' : 'Meublé'} depuis le`, 'R:chd', R.chd, '', { type: 'date', x: `max="${E.iso(T() + 366)}"` }) : ''}</div>
${W.id && lwTwo(W) ? `<label class="row lw-s"><span class="grow">Loué ${v ? 'meublé' : 'vide'} avant<span class="sub">${R.pre ? 'les années d\'avant gardent leur impôt' : `non : ${v ? 'vide' : 'meublé'} depuis le premier jour`}</span></span><input class="sw" type="checkbox" role="switch" data-ch="lwPre" ${R.pre ? 'checked' : ''}></label>` : ''}<div id="bw-live">${lwLive()}</div>`;
}
const LW_CIV = 'Une SCI qui loue surtout du meublé paie elle-même l\'impôt, même sans l\'avoir choisi : l\'app le calcule ainsi.';
function lwOwn(W) {
  const R = W.R, cos = (S.loc || {}).cos || [], nw = !cos.length || R.co === '+' || !R.co, cur = cos.find(c => c.id === R.co), ty = nw ? R.ct : (cur || {}).ty, L = LW_CO.filter(x => x[0] !== 'fam' || !W.id || R.ty === 'meu');
  const co = R.own !== 'co' ? '' : `${cos.length ? `<div class="dt-k">Laquelle ?</div><div class="bw-rs lw-r0">${cos.map(c => lwCard('co', c.id, R.co === c.id, esc(c.name), `votre part : ${bwNum(c.part)}\u00a0%`)).join('')}${lwCard('co', '+', nw, 'Une autre société', '')}</div>` : ''}
${nw ? `<div class="bw-2">${bwF('Son nom', 'R:cn', R.cn, '', { text: true, ph: 'SCI', cls: 'txt' })}${bwF('Votre part', 'R:cp', R.cp, '%')}</div><div class="dt-k">Qui paie l'impôt ?</div><div class="bw-rs lw-r0">${L.map(([k, a, b]) => lwCard('ct', k, R.ct === k, a, b)).join('')}</div><p class="mut">Vous ne savez pas ? C'est écrit dans ses statuts. Une SCI reste dans le premier cas tant qu'elle n'a pas choisi l'autre.</p>` : ''}
${W.id && ty === 'ir' && R.ty === 'meu' ? `<p>${LW_CIV}</p>` : ''}`;
  return `<h1>À qui est-il ?</h1><div class="bw-rs">${lwCard('own', 'me', R.own === 'me', 'À moi', 'seul, ou en couple avec une seule déclaration')}${lwCard('own', 'few', R.own === 'few', 'À plusieurs, sans société', 'chacun possède une part')}${lwCard('own', 'co', R.own === 'co', 'À une société', 'SCI, SARL…')}</div>${R.own === 'few' ? bwF('Votre part', 'R:part', R.part, '%', { cls: 'half' }) + `<p class="mut">${W.id ? 'Loyer' : 'Prêt, loyer'} et charges se saisissent en entier : l'app compte votre part.</p>` : ''}${co}`;
}
function lwCost(W) {
  const R = W.R, d = lwDraft(W, W.id ? undefined : 'lrent'), g = d.g && d.g.loc ? d.g : W.gid ? bdGood(W.gid) : null, meu = R.ty === 'meu', q = g && g.loc.L.length ? E.rentAt(g.loc, T()).c * 12 : 0, c = g ? E.coOf(d.n || S, g.loc.co) : null, cop = R.cop.trim() ? parse(R.cop) : 0, tf = R.tf.trim() ? parse(R.tf) : 0, dep = g ? lwGrp(W) !== 'V' : false, apt = !g || g.ty !== 'house';
  const ask = g && lwCpt(d.n || S, g) && (W.id || !(c ? c.cpt : (S.loc || {}).cpt));
  return `<h1>Ce qu'il coûte par an</h1><p class="mut">Laissez vide ce que vous ne savez pas : l'app vous le rappellera.</p><div class="bw-2">${bwF('Taxe foncière', 'R:tf', R.tf, '€')}${bwF('Assurance', 'R:as', R.as, '€')}</div>
<div class="bw-2">${bwF(apt ? 'Copropriété' : 'Entretien, charges', 'R:cop', R.cop, '€')}${bwF('dont remboursé', 'R:rec', R.rec, '€', { ph: q && cop > 0 ? bwTxt(Math.min(q, cop + (tf || 0))) : '0' })}</div><p class="mut lw-n">Taxe foncière : le total de l'avis. Remboursé : ce que le locataire vous rend, charges et ordures ménagères${q ? `, ${blE(q)} par an d'après vos chiffres` : ''}.</p>
<div class="bw-2">${bwF('Agence', 'R:gest', R.gest, '% du loyer', { ph: '0' })}${bwF('Autres frais', 'R:oth', R.oth, '€', { ph: '0' })}</div>
${meu ? `<div class="bw-2">${bwF('Meubles, en tout', 'R:mob', R.mob, '€', { ph: '0' })}${R.mob.trim() ? bwF('Achetés le', 'R:mobi', R.mobi || R.from, '', { type: 'date' }) : bwF('CFE', 'R:cfe', R.cfe, '€')}</div>${R.mob.trim() ? bwF('CFE', 'R:cfe', R.cfe, '€', { cls: 'half' }) : ''}<p class="mut lw-n">CFE : la cotisation foncière des entreprises, due quand on loue meublé, à payer en décembre.</p>` : ''}
${ask || dep ? `<div class="bw-2">${ask ? bwF(c ? 'Comptable de la société' : 'Comptable', 'R:cpt', R.cpt, '€', { ph: '0' }) : ''}${dep ? bwF('Part du terrain', 'R:land', R.land, '%', { ph: String(E.LOC.LAND) }) : ''}</div>${dep ? '<p class="mut lw-n">Terrain : la part du prix qui ne s\'use pas, donc ne se déduit pas. 15\u00a0% si vous ne savez pas.</p>' : ''}` : ''}<div id="bw-live">${lwLive()}</div>`;
}
function lwAcc(W) {
  const R = W.R, t = T(), cur = R.acc === 'cur', d = lwDraft(W, W.id ? undefined : 'lcost'), n = d.n || S, g0 = d.g || bdGood(W.gid), Lk = lwLinks(W.gid);
  let body = ''; if (cur && g0) {
    /* le loyer et les prêts, chacun relié à une échéance qui existe, ou ajouté */
    const n0 = E.copy(S), src = W.id ? { n: n0, g: Object.assign({}, bdGood(W.id), { loc: Object.assign({}, bdGood(W.id).loc) }) } : { n, g: g0 }, X = lwRents(src.n, src.g, W), rr = R.rr == null ? X.pick : R.rr, day = Math.round(dec(R.day)) || 5, name = r => `${money(r.a)}, le ${r.day} : ${esc(r.label)}`;
    const line = (lab, k, a, dd, C, cur2, no) => lwPick('lw-' + k.replace(/[^a-z0-9]/gi, ''), lab, k, cur2, [['+', `L'ajouter : ${money(a)}, le ${dd}`]].concat(C.filter((r, j) => j < 14 || r.id === cur2).map(r => [r.id, name(r)]), [['', no]]));
    const Q = lwLns(src.n, src.g, W, W.id ? bdGood(W.id).loc.acc : ''), F = Q.map(q => ({ h: line(Q.length > 1 ? 'Mensualité : ' + esc(bdLName(q.l)) : 'Mensualité du prêt', 'lr:' + q.l.id, q.pay, q.day, q.C, q.v, 'Ne pas la relier'), ok: q.v && q.v !== '+' })), ok = (rr && rr !== '+' ? 1 : 0) + F.filter(x => x.ok).length;
    body = `<div class="dt-k">Dans Chaque mois</div>${line('Le loyer', 'rr', X.a, day, X.C, rr, 'Ne pas le relier')}${rr === '+' ? bwF('Il arrive le', 'R:day', R.day, 'du mois', { cls: 'half', x: 'aria-label="Jour du mois où le loyer arrive"' }) : ''}${F.map(x => x.h).join('')}${ok && !W.id ? `<p class="mut">${ok > 1 ? 'Échéances reconnues' : 'Échéance reconnue'} : rien n'est compté deux fois.</p>` : ''}`;
  } else if (!cur && Lk.length) body = `<label class="row lw-s"><span class="grow">${Lk.length > 1 ? `Arrêter ces ${Lk.length} échéances` : 'Arrêter cette échéance'} de Chaque mois<span class="sub">${Lk.map(r => `« ${esc(r.label)} », ${money(E.amtAt(r, t))}`).join(' · ')}</span></span><input class="sw" type="checkbox" role="switch" data-ch="lwStop" ${R.stop ? 'checked' : ''}></label>`;
  return `<h1>Où arrive le loyer ?</h1><div class="bw-rs">${lwCard('acc', 'cur', cur, 'Sur mon compte de tous les jours', 'loyer et prêt comptent dans votre reste à vivre')}${lwCard('acc', 'sep', R.acc === 'sep', 'Sur un compte à part', R.own === 'co' ? 'celui de la société : votre reste à vivre n\'y touche pas' : 'réservé aux locations : votre reste à vivre n\'y touche pas')}</div>${body}`;
}
function lwTaxStep(W) {
  const R = W.R, g = lwGrp(W), v = g === 'V', d = lwDraft(W, lwSteps(W).filter(x => x !== 'ltax' && x !== 'lsum').pop()), N = d.err ? null : E.locAt(d.n, T(), S.ix || {}), X = N && N.tax && N.tax[g], big = X && !X.mi.ok;
  return `<h1>Votre impôt</h1><p class="mut">Votre tranche d'imposition, sur votre dernier avis :</p>${loTmi(R.tmi, 'lwTmi')}${lwReg(W) ? `<div class="dt-k">Ces loyers, vous les déclarez…</div>${big ? `<p>Au-delà de ${blE(v ? E.LOC.CAPV : E.LOC.capM(E.parts(T()).y))} de loyers par an, c'est au réel d'office.</p>` : `<div class="bw-rs lw-r0">${loRegs(v).map(([k, a, b]) => lwCard('reg', k, R.reg === k, a, b)).join('')}</div>`}` : ''}<p class="mut">Un déficit des années passées à reporter ? Il s'ajoute ensuite, dans les réglages des locations.</p>`;
}
/* ce que le reste à vivre en saura, d'après ce qui est relié à Chaque mois */
function lwWhere(n, g) {
  if (g.loc.acc === 'sep') return 'Votre reste à vivre ne change pas, ce compte est à part.'; const r = !!E.ruleOf(n, g.loc.rule), L = n.loans.filter(l => l.good === g.id && !E.loanAt(n, l, T()).done), p = L.filter(l => E.ruleOf(n, l.rule)).length;
  return r && p ? 'Le loyer et le prêt seront dans Chaque mois.' : r ? L.length ? 'Le loyer sera dans Chaque mois, pas le prêt.' : 'Le loyer sera dans Chaque mois.' : p ? 'Le prêt sera dans Chaque mois, pas le loyer.' : 'Rien ne sera ajouté à Chaque mois.';
}
function lwSum(W) {
  const d = lwDraft(W); if (d.err) return `<h1>Il manque un chiffre</h1><p>${esc(d.err)}</p>`; const N = E.locAt(d.n, T(), S.ix || {}), a = N.A.find(x => x.g.id === d.g.id), m = a.m.e, M = loMiss(d.g, a.grp);
  return `<h1>${esc(bdName(d.g))}</h1><div class="lw-t"><b class="num${m.left < 0 ? ' down' : ' up'}">${loS(m.left)}</b><span>par mois, une fois payés ${m.pay ? 'le prêt, ' : ''}les charges et l'impôt</span></div>${loSplit(m)}${m.cap > 0 ? `<p><b>${loE(m.cap)} remboursent ${d.n.loans.filter(l => l.good === d.g.id).length > 1 ? 'ses prêts' : 'son prêt'}</b> : cette part du loyer devient à vous.</p>` : ''}
${M.length ? `<p>À compléter quand vous l'aurez : <b>${loList(M)}</b>.</p>` : ''}<p class="mut">Un mois normal : loué, sans travaux. ${lwWhere(d.n, d.g)}</p>`;
}
const LW_V = { lhi: lwHi, lwhich: lwWhich, lhas: lwHas, lrent: lwRent, lown: lwOwn, lcost: lwCost, lacc: lwAcc, ltax: lwTaxStep, lsum: lwSum };
/* « Suivant » : l'écran est vérifié avec ceux d'avant */
function lwNext(W) {
  W.err = ''; const St = lwSteps(W), d = W.step === 'lhi' ? {} : lwDraft(W, W.step); if (d.err) { W.err = d.err; if (d.at && d.at !== W.step) W.step = d.at; return; }
  W.step = St[Math.min(St.length - 1, St.indexOf(W.step) + 1)]; lwEnter(W); if (W.step === 'loan' || W.step === 'good') bwIx();
}
/* more : enchaîner sur un autre logement */
function lwSave(W, more) {
  W.err = ''; const d = lwDraft(W); if (d.err) { W.err = d.err; if (!W.id && d.at) W.step = d.at; return; } const n = d.n, g = d.g, o = W.id ? bdGood(W.id) : null;
  /* part, frais d'agence : l'échéance du loyer suit, si elle suivait déjà le calcul */
  if (o && W.step !== 'lacc') loFollow(n, g, E.rentIn(o, T()), S.anchor + 1);
  if (!W.id) { n.settings.loc = true; n.settings.biens = true; } const msg = W.id ? bdName(g) + ' : modifié' : bdName(g) + ' : location ajoutée'; ui.bw = null; ui.bd = null; if (!W.id) { ui.tab = 'savings'; ui.view = 'loc'; ui.loc = more ? '' : 'g:' + g.id; ui.nav = null; window.scrollTo(0, 0); } if (more) { prev = S; S = n; save(); lwOpen(); ui.flash = ''; render(); } else commit(n, msg); bdRefresh(); return true;
}
/* ce que ce guide change dans la coque commune (bwKit) */
const LW_KIT = { n: 'Vos locations', steps: lwSteps, V: LW_V, live: lwLive, next: lwNext, save: lwSave, go: W => W.step === 'lhi' ? 'Commencer' : '', more: W => W.step === 'lsum' ? '<button class="link bw-c" data-a="lwMore">Enregistrer et ajouter un autre logement</button>' : '' };
/* actions de cet écran (data-a) */
Object.assign(A, {
  lwOpen: v => { lwOpen(v); },
  lwEdit: v => { const k = v.indexOf(':'); lwEdit(v.slice(0, k), v.slice(k + 1)); },
  /* « et s'il était meublé ? » : c'est fait, ou prévu */
  lwMeu: v => { lwEdit('lrent', v); lwTy(ui.bw.R, bdGood(v).loc, 'meu'); },
  lwMore: () => lwSave(ui.bw, true),
  lwTmi: v => { ui.bw.R.tmi = Number(v); ui.bw.err = ''; },
  lwSet: (v, el) => {
    const W = ui.bw, R = W.R, k = el.dataset.k; W.err = ''; if (k === 'gid') { if (W.gid !== v) { W.gid = v; W.has = v ? 'n' : 'y'; W.D = null; W.G = null; R.from = ''; R.rr = null; R.lr = {}; lwPart(R, v ? bdGood(v) : null); } return; } if (k === 'has') { W.has = v; return; }
    if (k === 'ty' && W.id) { lwTy(R, bdGood(W.id).loc, v); return; }
    R[k] = v; if (k === 'own' && v === 'co' && !R.co) R.co = (((S.loc || {}).cos || [])[0] || { id: '+' }).id; if (k === 'own') R.acc = W.id ? R.acc : ''; if (k === 'ty' && v === 'vide' && R.ct === 'fam') R.ct = 'ir';
  }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  lwPick: el => { const R = ui.bw.R, k = el.dataset.k; if (k === 'rr') { R.rr = el.value; const r = S.monthly.find(x => x.id === el.value); if (r) R.day = String(r.day); } else R.lr[k.slice(3)] = el.value; return render(); },
  lwStop: el => { ui.bw.R.stop = el.checked; return render(); },
  lwPre: el => { ui.bw.R.pre = el.checked; return render(); }
});
