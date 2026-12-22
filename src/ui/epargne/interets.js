/* Épargne · intérêts versés : ceux que l'app a calculés et qui manquent dans le solde, à compter d'un toucher ; leur période (l'année, le
   trimestre, le mois, la durée d'un compte à terme) dans la feuille d'une opération de livret.
   Dépend de : E.intDue, E.intCalc, E.intPer, E.intOf, E.intFreq (calc/epargne.js), livret.js (feuille sop).
   Règle : le montant proposé est celui du calcul (net d'impôt), corrigeable ; compté, il entre dans le solde, jamais dans les versements. */
const INT_KS = [['y', 'Chaque année'], ['q', 'Chaque trimestre'], ['m', 'Chaque mois'], ['e', 'À l\'échéance'], ['n', 'Sur un autre compte']];
/* « Intérêts 2026 », « Intérêts du 4e trimestre 2026 », « Intérêts de décembre 2026 » ; court : la période seule */
function intName(per, short) {
  const a = E.parts(per[0]), b = E.parts(per[1] + 1), n = (b.y - a.y) * 12 + b.m - a.m, w = a.d === 1 && b.d === 1, S0 = short ? '' : 'Intérêts ';
  if (w && n === 12 && a.m === 0) return S0 + a.y;
  if (w && n === 3 && a.m % 3 === 0) { const q = a.m / 3 + 1; return S0 + (short ? '' : 'du ') + q + (q > 1 ? 'e' : 'er') + ' trimestre ' + a.y; }
  if (w && n === 1) return S0 + (short ? '' : /^[ao]/.test(MOIS_L[a.m]) ? 'd\'' : 'de ') + MOIS_L[a.m] + ' ' + a.y;
  return S0 + 'du ' + dmy(per[0]) + ' au ' + dmy(per[1]);
}
/* [[livret, rang]] → ce qui manque : [{ a, k, per, i, net, gross }] */
const intMiss = L => L.reduce((R, [a, k]) => R.concat(E.intDue(S, a, T()).map(d => Object.assign({ a, k }, d))), []);
/* en tête d'Épargne : seulement ce qui vient d'être versé (deux mois) ; plus ancien, c'est dans la fiche du livret */
const intRecent = () => intMiss((S.savings || []).map((a, k) => [a, k])).filter(d => d.i >= T() - 62);
/* jour du versement d'une période : sa fin, ou le mois de l'assemblée pour des parts sociales */
const intDay = (a, per) => a.type === 'parts' && a.parts ? E.monthDay(E.parts(per[1]).y + 1, a.parts.pay || 0, 1) : per[1];
const intLab = a => a.name || (E.SAVING_TYPES[a.type] || {}).label || 'Livret';
/* dans la fiche d'un livret : une ligne par période qui manque ; touchée, la feuille s'ouvre remplie */
function intRows(L) {
  return intMiss(L).map(d => `<div class="in-r"><button class="grow in-l" data-a="intOpen" data-v="${d.k}:${d.per.join(':')}"><span>${intName(d.per)}<span class="sub">calculés, pas encore dans le solde</span></span><b class="up">+${money(d.net)}</b></button><button class="btn" data-a="intAdd" data-v="${d.k}:${d.per.join(':')}">Compter</button></div>`).join('');
}
/* en tête d'Épargne : tous les livrets, un seul bouton */
function intCard() {
  if (ui.intHide) return ''; const M = intRecent(); if (!M.length) return ''; const tot = M.reduce((s, d) => s + d.net, 0), P = [...new Set(M.map(d => intName(d.per, true)))];
  return `<section class="in-c"><div class="in-h"><span class="grow"><span class="in-k">Intérêts versés${P.length === 1 ? ' · ' + P[0] : ''}</span><span class="num">+${money(tot)}</span></span></div>
${M.map(d => `<button class="row" data-a="intOpen" data-v="${d.k}:${d.per.join(':')}" style="min-height:48px">${bankBadge(d.a.bank, 26)}<span class="grow">${esc(intLab(d.a))}${P.length > 1 || d.gross !== d.net ? `<span class="sub">${[P.length > 1 ? intName(d.per, true) : '', d.gross !== d.net ? 'nets d\'impôt' : ''].filter(Boolean).join(' · ')}</span>` : ''}</span><strong class="up">+${money(d.net)}</strong><span class="mut" aria-hidden="true">›</span></button>`).join('')}
<div class="pg-db"><button class="btn pri" data-a="intAll">Ajouter ${M.length > 1 ? 'aux soldes' : 'au solde'}</button><button class="link" data-a="intLater">Plus tard</button></div><div class="mut" style="font-size:12px">Calculés, pas encore dans vos soldes. Un montant diffère ? Touchez sa ligne.</div></section>`;
}
/* une période à compter, sur la copie n */
function intPut(n, k, per, a, i) { const c = n.savings[k]; c.ops = (c.ops || []).concat({ id: 'o' + Date.now() + k + per[1], i, amount: a, label: intName(per), int: per }).sort((x, y) => x.i - y.i); }
/* feuille d'une opération, choix « Intérêts » : période et montant calculé (tant qu'on n'a pas tapé le sien) */
function intInit(f) { const a = S.savings[ui.sk]; if (!f.per) { const d = E.intDue(S, a, T(), 1)[0], k = E.intFreq(a); f.per = d ? d.per : E.intPer(k === 'n' ? 'y' : k, T(), a); f.date = E.iso(d ? d.i : Math.min(T(), intDay(a, f.per))); } if (!f.own) { const c = E.intCalc(a, f.per, E.savingOps(S, a, f.per[1])); f.amount = c.net ? plain(c.net) : ''; } }
const intKind = per => { const n = per[1] - per[0] + 1; return n > 360 && n < 367 ? 'y' : n > 88 && n < 93 ? 'q' : n > 27 && n < 32 ? 'm' : 'e'; };
function intPick(f) {
  const a = S.savings[ui.sk], k = intKind(f.per), free = E.INT_FREE[a.type], ty = E.SAVING_TYPES[a.type] || {}, c = E.intCalc(a, f.per, E.savingOps(S, a, f.per[1])), L = [];
  if (k !== 'e') { let P = E.intPer(k, Math.max(T(), f.per[0]), a); for (let n = 0; n < (k === 'y' ? 3 : 4) && P[1] >= a.start.i; n++) { L.push(P); P = E.intPer(k, P[0] - 1, a); } if (!L.some(p => p[0] === f.per[0])) L.push(f.per); }
  const seg = [['y', 'Année'], ['q', 'Trimestre'], ['m', 'Mois']].concat(a.type === 'cat' && a.end ? [['e', 'À l\'échéance']] : []);
  return `<div class="in-p"><div class="mut">Intérêts de quelle période ?</div>${free ? `<div class="segs">${seg.map(([v, l]) => `<button class="seg${k === v ? ' on' : ''}" data-a="intKindSet" data-v="${v}" aria-pressed="${k === v}">${l}</button>`).join('')}</div>` : ''}${L.length ? `<div class="hf-row" style="margin:2px 0">${L.map(p => `<button class="hf${p[0] === f.per[0] ? ' on' : ''}" data-a="intPerSet" data-v="${p.join(':')}">${intName(p, true)}</button>`).join('')}</div>` : ''}
<div class="mut" style="font-size:12.5px">${c.net ? `Calculés : <button class="link" data-a="intCalcSet" style="font-size:12.5px">${money(c.net)}</button>${ty.tax ? ', nets de ' + num(E.taxAt(ty, f.per[1]) * 100, 1).replace(',0', '') + ' %' : ''}${f.per[1] > T() ? ', estimation' : ''}.` : 'Rien de calculé sur cette période.'} Ils entrent dans le solde, pas dans vos versements.</div>${!f.id && E.intDue(S, a, T(), 9).some(d => d.per[1] === f.per[1]) ? '<button class="link" data-a="intNo" style="font-size:13px;align-self:flex-start">Déjà dans mon solde</button>' : ''}</div>`;
}
const intKey = v => { const [k, a, b] = v.split(':').map(Number); return { k, per: [a, b] }; };
/* actions de cet écran (data-a) */
Object.assign(A, {
  intAdd: v => { const { k, per } = intKey(v), d = E.intDue(S, S.savings[k], T()).find(x => x.per[1] === per[1]); if (!d) return; const n = E.copy(S); intPut(n, k, d.per, d.net, d.i); prev = S; S = n; save(); ui.flash = 'Intérêts comptés : +' + money(d.net); },
  intAll: () => { const M = intRecent(), n = E.copy(S); M.forEach(d => intPut(n, d.k, d.per, d.net, d.i)); commit(n, 'Intérêts comptés : +' + money(M.reduce((s, d) => s + d.net, 0))); return true; },
  intLater: () => { ui.intHide = true; },
  intOpen: v => { const { k, per } = intKey(v), d = E.intDue(S, S.savings[k], T()).find(x => x.per[1] === per[1]); ui.sk = k; ui.form = Object.assign(nf(), { mode: 'op', sign: 'int', per, own: false, amount: '', date: E.iso(d ? d.i : intDay(S.savings[k], per)), label: '' }); ui.sheet = 'sop'; },
  intKindSet: v => { const f = ui.form, a = S.savings[ui.sk]; f.per = E.intPer(v, v === 'e' ? T() : Math.min(T(), f.per[1]), a); f.date = E.iso(intDay(a, f.per)); f.own = false; },
  intPerSet: v => { const f = ui.form; f.per = v.split(':').map(Number); f.date = E.iso(intDay(S.savings[ui.sk], f.per)); f.own = false; },
  intCalcSet: () => { ui.form.own = false; },
  intNo: () => { const n = E.copy(S), a = n.savings[ui.sk]; a.intNo = (a.intNo || []).concat(ui.form.per[1]); prev = S; S = n; save(); ui.sheet = 'sdetail'; }
});
