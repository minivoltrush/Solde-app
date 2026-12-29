/* Solde · le quotidien : estimation d'après les mises à jour de soldes (calcul simple, sans IA), et la page Budget › Montant par jour :
   le montant, le cycle (navigable : ruban, semaine par semaine, total), votre vrai quotidien.
   Dépend de : dailyEstimate, dailyStats, pkSpan, pkCycle, pkUnk, ravWk, weekDays, pkCred (calc/history.js), E.dailyOf, E.summary,
   ravNow (solde/composer.js), scrubWrap (socle/graphe-doigt.js). */
/* le montant par jour suit l'estimation simple (dailyEstimate, calc/history.js) si l'ajustement automatique est actif et l'écart dépasse 50 c */
function autoDaily() {
  if (!S || !S.daily.on || S.daily.auto === false) return null; const e = dailyEstimate(); if (!e || Math.abs(e.v - S.daily.amount) < 50) return null;
  const old = S.daily.amount; S.daily.amount = e.v; save(); return { old, v: e.v, days: e.days };
}
const JC = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'], CYC_MAX = 2, dmw = i => JC[E.parts(i).wd] + ' ' + dm(i);
/* le cycle montré : ui.cyc (0 en cours, −1 le précédent, 1 le suivant…), du cycle de la première saisie à CYC_MAX cycles à l'avance */
function cycMin() {
  const f = (S.log || []).reduce((m, l) => l.err ? m : Math.min(m, l.i), cdOn() ? S.card.from : Infinity); if (f === Infinity) return 0;
  if (cdOn()) { let k = 0; while (k > -24 && pkSpan(k).m0 - 1 >= f) k--; return k; }
  let k = 0, m0 = pkSpan(0).m0; while (k > -24 && m0 - 1 >= f) { m0 = E.lastPay(S, m0 - 1); k--; } return k;
}
/* les jours du cycle M et de sa semaine d'après : cr montant du jour (pkCred), sp dépensé connu, un à confirmer (pkUnk), fut à venir ; pl, avec la
   carte : achats du quotidien prévus ce jour-là ; sh, la part des dépenses étalées que les saisies n'ont pas encore vue, déjà payée (hShare) */
function cycDays(M, CH) {
  const t = T(), end = M.nx ? M.nx.to : M.m1, D = weekDays(M.m0, end - M.m0 + 1, CH), last = seenDay();
  const U = {}; if (M.m0 <= t && end >= last) for (let a = weekMon(Math.max(M.m0, last)); a <= weekMon(t); a += 7) Object.assign(U, pkUnk(a).by);
  return D.map(d => { const cr = pkCred(d.i), kn = d.cov > 0 && d.i <= last, sp = kn ? Math.max(0, d.spent) : 0, pl = cdOn() && d.i > t ? E.cardNoted(S, d.i) : 0, sh = hShare(d.i), un = Math.min(Math.round(U[d.i] || 0), Math.max(0, cr - sp - sh)); return { i: d.i, cr, sp, sh, un: un || pl, pl, fut: !kn && !un && !(sh && d.i <= t), nx: d.i > M.m1 }; });
}
/* Le ruban : un jour par barre, de la paie à la veille de la suivante, puis la première semaine du cycle d'après. Comme les barres des jours
   de la semaine (pkDays) : la case = montant du jour, bleu = dépensé, rouge = au-delà, hachuré = à confirmer, pointillés = à venir.
   Glisser le doigt lit un jour dans le bandeau au-dessus (scrubWrap, panneau ru-pn) ; toucher une barre ouvre sa semaine. */
function dlRibbon(M, days) {
  const t = T(), hid = S.settings.hidden, H = v => hid ? '••' : money(v), mx = Math.max(1, ...days.map(d => Math.max(d.cr, d.sp + d.sh, d.pl))), px = v => (v / mx * 44).toFixed(1) + 'px';
  const bar = d => { const blue = Math.min(d.sp, d.cr), co = Math.min(d.sh, d.cr - blue), red = Math.max(0, d.sp + d.sh - blue - co);
    return `<button class="ru-d${d.i === t ? ' now' : ''}${d.nx ? ' nx' : ''}${E.parts(d.i).wd === 0 && d.i > M.m0 ? ' mon' : ''}" data-a="weekOpen" data-v="${weekMon(d.i)}" aria-label="${dm(d.i)} : ${!d.cr && !d.sp ? 'avant votre première saisie' : d.fut ? 'à venir, ' + H(d.cr) : H(d.sp) + ' dépensés sur ' + H(d.cr)}">${d.cr > 0 ? `<i class="ru-b${d.fut ? ' fut' : ''}" style="height:${px(d.cr)}"></i>` : ''}${blue > 0 ? `<i class="ru-s" style="height:${px(blue)}"></i>` : ''}${co > 50 ? `<i class="ru-c" style="bottom:${px(blue)};height:${px(co)}"></i>` : ''}${d.un > 50 ? `<i class="ru-u" style="bottom:${px(blue + co)};height:${px(d.un)}"></i>` : ''}${red > 50 ? `<i class="ru-o" style="bottom:${px(blue + co)};height:${px(red)}"></i>` : ''}</button>`; };
  const cur = days.filter(d => !d.nx), nx = days.filter(d => d.nx), tIdx = cur.findIndex(d => d.i === t), pos = tIdx < 0 ? null : (tIdx + .5) / (cur.length + (nx.length ? nx.length + 1.2 : 0)) * 100;
  const line = d => { const w = (d.i === t ? 'Aujourd\'hui' : dmw(d.i)) + (d.nx ? cdW(' · cycle suivant', ' · débit suivant') : '') + ' : ';
    if (!d.cr && !d.sp) return w + 'avant votre première saisie';
    if (d.fut) return w + `<b>${H(d.cr)}</b> prévus${d.pl ? `, dont <i class="wb-k"></i>${H(d.pl)} déjà notés` : d.sh > 50 ? `, dont <i class="wb-co"></i>${H(d.sh)} étalés, déjà payés` : ''}`;
    const ov = d.sp - d.cr; return w + `<b>${H(d.sp)}</b> dépensés sur ${H(d.cr)}${d.sh > 50 ? ` · <i class="wb-co"></i>${H(d.sh)} étalés` : ''}${d.un > 50 ? ` · <i class="wb-k"></i>${H(d.un)} à confirmer` : ''}${ov > 50 ? ` · <span class="down">${H(ov)} au-delà</span>` : ''}`; };
  const rest = () => '<span class="mut">Glissez sur les jours ; touchez pour ouvrir la semaine.</span>';
  const fx = j => { const C = SC.ru; if (j === 0 || !C.xs) { const el = document.querySelector('.scrub[data-sc="ru"]'), r = el.getBoundingClientRect(); C.xs = [...el.querySelectorAll('.ru-d')].map(b => { const q = b.getBoundingClientRect(); return (q.left + q.width / 2 - r.left) / r.width; }); } return C.xs[j]; };
  const inner = `<div class="ru" role="group" aria-label="Le quotidien, jour par jour">${cur.map(bar).join('')}${nx.length ? `<span class="ru-pay" aria-hidden="true"></span>${nx.map(bar).join('')}` : ''}</div>`;
  return `<div id="ru-pn" class="ru-pn">${rest()}</div>${scrubWrap('ru', inner, days.map(d => ({ t: d.i, v: d.sp })), { panel: 'ru-pn', panelFn: k => `<span>${line(days[k])}</span>`, rest, fx })}
<div class="ru-x"><span>${pos != null && pos < 12 ? '' : dm(M.m0)}</span>${pos != null ? `<span class="ru-t" style="left:${pos.toFixed(1)}%">auj.</span>` : ''}<span>${pos != null && pos > 70 ? '' : nx.length && !cdOn() ? 'paie ' + dm(M.m1 + 1) : dm(M.m1)}</span></div>
<div class="pr-leg"><span><i class="bm-lb"></i>montant du jour</span><span><i class="bu"></i>dépensé</span><span><i class="mi"></i>au-delà</span><span><i class="wb-k"></i>${cdW('à confirmer', 'achat prévu')}</span>${days.some(d => d.sh > 50) ? '<span><i class="wb-co"></i>étalé, déjà payé</span>' : ''}</div>`;
}
/* Semaine par semaine : les semaines du cycle montré, coupées au cycle. Passées : budget, dépensé, tenue ou dépassée (plus de 10 €).
   En cours et à venir : une enveloppe (montant par jour × ses jours), ±1 € par jour au brouillon (ui.env = { lundi : montant par jour },
   gardé d'un cycle à l'autre) ; l'effet se lit avant d'appliquer : sur le cycle en cours, ce qui reste libre en plus du quotidien (Δ du
   quotidien, E.dailyOf sur une copie ; la semaine en cours depuis son lundi, comme son budget, ravWk) ; partout, le total du cycle.
   « Appliquer » fixe ces semaines (weekDly perso, comme la feuille de la semaine) ; rien n'est enregistré avant. Rend aussi les lignes
   (R) pour le total. */
function dlWeeks(M) {
  const t = T(), s = E.summary(S, t), first = s.first, hid = S.settings.hidden, H = v => hid ? '••' : money(v), Dr = ui.env || {};
  const n = E.copy(S), W = n.weekDly || (n.weekDly = {}); Object.keys(Dr).forEach(a => { W[a] = { m: 'perso', a: Dr[a], at: t }; });
  const dd = (a, b) => { let x = 0; for (let i = a; i <= b; i++) x += E.dailyOf(n, i) - E.dailyOf(S, i); return x; };
  const R = M.weeks.map(w => { const ed = S.daily.on && w.to >= first, v1 = w.all + dd(w.from, w.to); let nd = 0, pd = null; for (let i = w.from; i <= w.to; i++) if (!E.tripAt(S, i)) { nd++; if (pd == null || i <= t) pd = i; }
    let q1 = 0; for (let i = w.from; i <= w.to; i++) q1 += E.dailyOf(n, i);
    return Object.assign({}, w, { ed, v0: w.all, v1, q1, tr: Math.max(0, v1 - q1), ch: Dr[w.a] != null, per: pd == null ? null : E.dailyAvg(n, pd), nd, trip: nd < w.to - w.from + 1 }); });
  if (!R.length) return { html: '', R };
  const mxv = Math.max(1, ...R.map(w => Math.max(w.v0, w.v1, w.sp))), pc = v => (Math.max(0, v) / mxv * 100).toFixed(1) + '%';
  const row = w => { const fut = w.from > t, dates = (w.from === w.to ? dm(w.from) : dm(w.from) + ' – ' + dm(w.to)) + (w.trip ? ' · ' + tripIcos(w.from, w.to) : ''), ov = w.sp - w.v1;
    const bar = `<span class="ev-bar"><span class="ev-box${fut ? ' fut' : ''}" style="width:${pc(w.v1)}">${w.sp > 0 ? `<i style="width:${w.v1 > 0 ? Math.min(100, w.sp / w.v1 * 100).toFixed(1) : 100}%"></i>` : ''}</span>${ov > 50 ? `<span class="ev-ov" style="left:${pc(w.v1)};width:${pc(ov)}"></span>` : ''}${w.ch ? `<b style="left:${pc(w.v0)}"></b>` : ''}</span>`;
    const sub = w.ed ? (w.per == null ? '' : wdOn() && w.nd < 7 ? 'Selon le jour, ' + days(w.nd) : `${H(w.per)} par jour${wdOn() ? ' en moyenne' : ''}${w.nd > 1 && !w.sp ? ', ' + days(w.nd) : ''}`) + (w.trip && (w.tr > 50 || w.per == null) ? `${w.per == null ? '' : ' + '}${tripIcos(w.from, w.to)} ${H(w.tr)}` : '') + (w.sp > 0 ? ` · ${H(w.sp)} dépensés` : '') : w.sp < 0 ? `${H(-w.sp)} rentrés en plus` : `${H(w.sp)} dépensés`;
    const end = w.ed ? `<span class="ev-pm"><button class="wk-pm" data-a="envStep" data-v="${w.a}:-100" aria-label="Moins 1 € par jour" ${!w.per ? 'disabled' : ''}>−</button><button class="wk-pm" data-a="envStep" data-v="${w.a}:100" aria-label="Plus 1 € par jour" ${w.per == null ? 'disabled' : ''}>+</button></span>`
      : `<span class="ev-st">${w.st !== 'done' ? `<span class="mut">${w.to < t ? 'à confirmer' : 'en cours'}</span>` : w.sp - w.v1 > 1000 ? `<span class="down">+${H(w.sp - w.v1)}</span>` : '<span class="up">✓ tenue</span>'}</span>`;
    return `<div class="ev${w.ch ? ' ch' : ''}${w.ed ? '' : ' past'}"><div class="ev-l"><span>${dates}</span><span class="sub">${sub}</span>${bar}</div><b class="num ev-v">${H(w.v1)}</b>${end}</div>`; };
  let lib = '';
  if (M.k === 0) { const lk = !!ravWk(), d = R.filter(w => w.ed).reduce((x, w) => x + dd(lk && w.a <= t ? w.a : Math.max(w.from, first), w.to), 0), X = ravNow(s), libre = X.v - (X.parts.q.on ? 0 : X.parts.q.a);
    lib = `<div class="ev-r"><span>Libre en plus du quotidien</span><b class="num${libre - d < 0 ? ' down' : ''}">${d ? `<s>${H(libre)}</s> ` : ''}${H(libre - d)}</b></div>`; }
  const any = R.some(w => w.ed), act = Object.keys(Dr).length ? `<div class="ev-act"><button class="link" data-a="envReset">Annuler</button><button class="btn pri" data-a="envApply">Appliquer</button></div>` : '';
  return { R, html: `<section class="ev-s"><div class="pr-h">Semaine par semaine</div>${any ? '<div class="mut" style="font-size:13px">Grossissez une semaine (fêtes, vacances) : l\'effet se lit avant d\'appliquer.</div>' : ''}
<div class="ev-list">${R.map(row).join('')}</div>${lib}${act}</section>` };
}
/* Total du cycle : prévu (le montant de chaque jour, brouillon compris), dépensé (saisies), à confirmer, et ce qui n'est pas encore dépensé ;
   cycle fini : gardé ou au-delà ; à venir : prévu, par jour en moyenne, jours. Semaines tenues ; cycle en cours : l'effet sur le reste à
   vivre à ce jour (crédité − dépensé ; le « à confirmer » est montré, pas retiré). */
function dlTotal(M, days, R) {
  const t = T(), hid = S.settings.hidden, H = v => hid ? '••' : money(v), sum = (L, f) => L.reduce((x, w) => x + f(w), 0), cyc = days.filter(d => !d.nx);
  const pv0 = sum(R, w => w.v0), pv = sum(R, w => w.v1), sp = sum(R, w => w.sp), un = sum(cyc, d => d.un), co = sum(cyc, d => d.sh), rest = pv - sp - co, past = M.m1 < t, fut = M.m0 > t;
  const k = (l, v, sub, cl) => `<div><span class="bm-kl">${l}</span><b class="num${cl ? ' ' + cl : ''}">${v}</b><span class="bm-ks">${sub}</span></div>`, was = pv0 !== pv ? `<s>${H(pv0)}</s> avant` : '';
  const nd = sum(R, w => w.nd), bp = v => (Math.max(0, v) / Math.max(pv, sp + co + un, 1) * 100).toFixed(1) + '%';
  const bar = `<div class="tt-bar" aria-hidden="true">${sp > 0 ? `<i class="sp" style="width:${bp(Math.min(sp, pv))}"></i>` : ''}${co > 50 ? `<i class="co" style="width:${bp(co)}"></i>` : ''}${un > 50 ? `<i class="un" style="width:${bp(un)}"></i>` : ''}${sp > pv ? `<i class="ov" style="width:${bp(sp - pv)}"></i>` : ''}</div>`;
  const tr = sum(R, w => w.trip ? w.tr : 0), dt = tr > 50 ? `dont ${tripIcos(M.m0, M.m1)} ${H(tr)}` : 'sur le cycle';
  const grid = fut ? k('Prévu', H(pv), was || dt) + k('Par jour', nd ? H(Math.round(sum(R, w => w.q1) / nd)) : '—', 'en moyenne') + k('Jours', String(nd), cyc.length - nd > 0 ? 'hors ' + tripIcos(M.m0, M.m1) : cdW('jusqu\'à la paie', 'jusqu\'à l\'arrêté'))
    : k('Prévu', H(pv), was || dt) + k(sp < 0 ? 'Rentré en plus' : 'Dépensé', H(Math.abs(sp)), co > 50 ? `<i class="wb-co"></i>${H(co)} étalés, déjà payés` : un > 50 ? `<i class="wb-k"></i>${H(un)} ${cdW('à confirmer', 'prévus')}` : past ? 'sur le cycle' : 'à ce jour')
      + (past ? k(rest >= 0 ? 'Gardé' : 'Au-delà', H(Math.abs(rest)), 'sur le cycle', rest < 0 ? 'down' : 'up') : k('Reste', H(rest), 'pas encore dépensé', rest < 0 ? 'down' : ''));
  const tn = M.done ? `<div class="tt-l">${M.ok} semaine${M.ok > 1 ? 's' : ''} tenue${M.ok > 1 ? 's' : ''} sur ${M.done}${M.over ? ` · <span class="down">${H(M.over)} au-delà</span> sur ${M.nOver}` : ''}</div>` : '';
  /* avec la carte : un achat prévu ne pèse que de ce qui dépasse le montant de son jour ; dépenses étalées : payées entières (hSprCash) */
  const fx = M.cr - sp - (cdOn() ? sum(cyc, d => Math.max(0, d.pl - d.cr)) : un) - hSprCash(M.m0), ef = !past && !fut ? `<div class="bm-r"><span>Effet sur le reste à vivre</span><b class="num ${Math.abs(fx) < 100 ? '' : tone(fx)}">${hid ? '••' : signed(fx)}</b></div>` : '';
  return `<section class="tt"><div class="pr-h">${cdW('Total du cycle', 'Total de ce débit')}</div>${fut ? '' : bar}<div class="bm-k">${grid}</div>${tn}${ef}</section>`;
}
/* le cycle : en-tête navigable (‹ ›), ruban, semaine par semaine, total */
function dlCycle() {
  if (!S.daily.on || !hasLog()) return '';
  const k0 = cycMin(), k = Math.max(k0, Math.min(CYC_MAX, ui.cyc || 0)), CH = hChain(), M = pkCycle(CH, k), days = cycDays(M, CH);
  if (!k && ![...M.weeks, M.nx].some(w => w && w.all > 0)) return '';
  const lab = cdOn() ? k === 0 ? 'Ce débit' : k === 1 ? 'Débit suivant' : k > 1 ? 'Dans ' + k + ' débits' : k === -1 ? 'Débit précédent' : 'Débit passé' : k === 0 ? 'Cycle en cours' : k === 1 ? 'Cycle suivant' : k > 1 ? 'Dans ' + k + ' cycles' : k === -1 ? 'Cycle précédent' : 'Cycle passé', W = dlWeeks(M);
  return `<section class="bm"><div class="cy-nav"><button class="wk-arr" data-a="cycNav" data-v="-1" aria-label="${cdW('Cycle', 'Débit')} précédent" ${k <= k0 ? 'disabled' : ''}>‹</button><div class="cy-t"><b>${lab}</b><span>${cdW('du', 'achats du')} ${dm(M.m0)} au ${dm(M.m1)}</span></div><button class="wk-arr" data-a="cycNav" data-v="1" aria-label="${cdW('Cycle', 'Débit')} suivant" ${k >= CYC_MAX ? 'disabled' : ''}>›</button></div>
${dlRibbon(M, days)}</section>${W.html}${dlTotal(M, days, W.R)}`;
}
/* Depuis la paie, en vrai (hReal) : opérations passées − variation des soldes, divisé par les jours couverts. Le même calcul que celui de l'export, à
   refaire à la main avec « Le calcul ». Tous les jours, ou hors projets d'un toucher (ui.rlO, jamais gardé) ; les rentrées non notées déduites se lisent
   toujours, avec le montant sans elles. Ne propose jamais de changer le montant prévu : c'est le choix de l'utilisateur. Pas avec une carte à débit
   différé, dont les achats sont notés un à un. */
const rlDays = d => num(d, d % 1 ? 1 : 0) + '\u00a0jour' + (d >= 2 ? 's' : '');
function dlReal() {
  if (cdOn() || !hasLog()) return ''; const p0 = E.lastPay(S, T()), R = hReal(p0), H = v => S.settings.hidden ? '••' : fmt(v), box = x => `<section class="vq-v"><div class="pr-h">En vrai, depuis la paie du ${dm(p0)}</div>${x}</section>`;
  if (!R) return box(`<div class="mut" style="font-size:13.5px">Pas encore une journée complète à compter depuis la paie. Ensuite, l'app montre ici ce que vous dépensez vraiment par jour.</div>`);
  const own = R.trip && !!ui.rlO, X = own ? R.own : R.all, W = R.L.filter(x => !own || !x.trip), one = x => ({ i: x.c.l.i, h: hHm(x.c.l) });
  const names = [...new Set(W.concat(R.L).filter(x => x.trip).flatMap(x => { const L = []; for (let i = x.c.prev.l.i; i <= x.i; i++) { const t = E.tripAt(S, i); if (t) L.push(t); } return L; }))].map(t => `${tripIco(t)}\u00a0${esc(t.name)}`).join(', ');
  const segs = R.trip ? `<div class="segs" role="group" aria-label="Avec ou sans les jours de projet">${[[0, 'Tous les jours', R.all], [1, 'Hors projets', R.own]].map(([k, l, x]) => `<button class="seg${own === !!k ? ' on' : ''}" data-a="realOwn" data-v="${k}" aria-pressed="${own === !!k}">${l}${x ? ' · ' + H(x.v) : ''}</button>`).join('')}</div>` : '';
  if (!X) return box(segs + `<div class="mut" style="font-size:13.5px">Pas encore un jour complet hors projets depuis la paie.</div>`);
  const K = W.filter(x => !x.big), tot = f => K.reduce((t, x) => t + f(x), 0), z = v => v ? H(v) : '–';
  /* ce qui s'ajoute à opérations − soldes : la part d'une dépense étalée (retirée le jour où elle est payée), et l'exceptionnel, retiré */
  const plus = (s, x) => `${s ? `<small class="rl-x">étalé ${s > 0 ? '+' : '−'}${H(Math.abs(s))}</small>` : ''}${x ? `<small class="rl-x">except. −${H(x)}</small>` : ''}`;
  const row = x => { const o = one(x); return [`${dm(o.i)}${o.h ? ` <small>${o.h}</small>` : ''}${x.trip ? ' ' + tripIco(E.tripAt(S, x.i) || E.tripAt(S, x.c.prev.l.i)) : ''}`, z(x.ops), z(x.real), x.big ? 'à part' : `<span class="${x.up ? 'up' : ''}">${H(x.a)}</span>${plus(x.spr, x.exc)}`]; };
  const calc = () => `<div class="bl-sub">Opérations : ce qui est noté et passé (paie, prélèvements, épargne, achats). Soldes : leur variation. La différence, c'est ce que vous avez dépensé sans le noter.</div>${numTable(['Mise à jour', 'Opérations', 'Soldes', 'Dépensé'], W.slice().reverse().map(row), [rlDays(X.d), H(tot(x => x.ops)), H(tot(x => x.real)), H(X.sum) + plus(tot(x => x.spr), tot(x => x.exc))])}${own ? '' : `<div class="bl-sub">Le compte part du ${dm(R.from.i)}, dernière mise à jour avant la paie.</div>`}`;
  const say = [X.up ? `Rentrées non notées : ${H(X.up)} déduits. Sans les déduire : <b>${H(X.raw)}</b> par jour.` : '', W.length > K.length ? `${W.length - K.length > 1 ? W.length - K.length + ' rentrées non notées' : 'Une rentrée non notée'} de plus de 10 € ${W.length - K.length > 1 ? 'sont mises' : 'est mise'} à part, avec ${W.length - K.length > 1 ? 'leurs' : 'ses'} heures.` : '',
    R.trip ? own ? `Sans les mises à jour qui touchent ${names}.` : `${names} : ses jours comptent, pas les achats que vous y avez notés.` : ''].filter(Boolean);
  return box(`${segs}<div class="rl-v"><b class="num">${H(X.v)}</b><span>par jour, sur <b>${rlDays(X.d)}</b>${X.ok ? '' : `<span class="sub">Encore peu fiable : moins de 14 jours</span>`}</span></div>${say.map(x => `<div class="rl-s">${x}</div>`).join('')}${fold('rl-c', 'Le calcul', `${H(X.sum)} ÷ ${num(X.d, X.d % 1 ? 1 : 0)}`, `du ${dm(R.from.i)} au ${dm(R.to.i)}`, calc)}`);
}
/* Votre vrai quotidien : la dépense de chaque jour complet des 28 derniers jours (dailyStats : jours de rentrée probable écartés), en
   points ; le trait plein, votre montant par jour ; le pointillé, l'estimation (dailyEstimate, celle de l'ajustement automatique), à
   utiliser d'un toucher. Selon le jour (wdOn) : le trait suit le montant de chaque jour, et la moyenne remplace la médiane (un samedi plus
   cher est prévu). Glisser le doigt lit un jour (scrubWrap). Rien sans 5 jours complets. */
function dlTrue() {
  const st = dailyStats(), e = dailyEstimate(), hid = S.settings.hidden, H = v => hid ? '••' : money(v), amt = S.daily.amount, wd = wdOn(), pl = i => wd ? E.wdAt(S, i, amt) : amt;
  if (!st) return `<section class="vq-v"><div class="pr-h">Votre vrai quotidien</div><div class="mut" style="font-size:13.5px">${cdW('Mettez vos soldes à jour 2 ou 3 fois par semaine : après 5 jours complets', 'Notez vos achats au fil des jours : après 5 jours complets')}, l'app montre ce que vous dépensez vraiment.</div><div class="vq-p"><span style="width:${Math.min(100, Math.round((cdOn() ? (T() - S.card.from) / 5 : dailyDays().ok.length / 5) * 100))}%"></span></div></section>`;
  const Hh = 112, t = T(), x0 = t - 28, P = st.ok.slice().sort((a, b) => a.i - b.i), top = Math.max(amt, e ? e.v : 0, ...P.map(d => Math.max(d.v, pl(d.i)))) * 1.1 || 1, X = i => (i - x0 + .5) / 28, Y = v => 6 + (1 - v / top) * (Hh - 12);
  const tip = (p, k) => { const d = P[k], a = pl(d.i), df = Math.round(d.v - a); return `<span style="opacity:.75">${dmw(d.i)}</span><br><strong>${H(Math.round(d.v))}</strong> <span style="opacity:.75">${wd ? 'sur ' + H(a) + ' prévus' : Math.abs(df) < 50 ? 'comme votre montant' : (df > 0 ? '+' : '−') + H(Math.abs(df)) + ' sur votre montant'}</span>`; };
  const inner = `<div class="vq-c" style="height:${Hh}px" role="img" aria-label="Dépense de chaque jour complet, face à votre montant">${wd ? Array.from({ length: 28 }, (_, k) => `<i class="vq-amt" style="left:${(k / 28 * 100).toFixed(2)}%;right:auto;width:${(100 / 28).toFixed(2)}%;top:${Y(pl(x0 + k)).toFixed(1)}px"></i>`).join('') : `<i class="vq-amt" style="top:${Y(amt).toFixed(1)}px"></i>${e ? `<i class="vq-est" style="top:${Y(e.v).toFixed(1)}px"></i>` : ''}`}${P.map(d => `<i class="vq-pt${d.v > pl(d.i) + 500 ? ' hi' : ''}" style="left:${(X(d.i) * 100).toFixed(2)}%;top:${Y(d.v).toFixed(1)}px"></i>`).join('')}</div>`;
  const med = st.med, r7 = st.rec, row = (l, v, cl) => `<div><span class="bm-kl">${l}</span><b class="num${cl ? ' ' + cl : ''}">${v}</b></div>`;
  return `<section class="vq-v"><div class="pr-h">Votre vrai quotidien · 28 jours${st.n < 27 ? ', ' + st.n + ' comptés' : ''}</div>
${scrubWrap('vq', inner, P.map(d => ({ t: d.i, v: d.v })), { fx: k => X(P[k].i), Y: v => Y(v), tip, col: '#2236D9' })}<div class="ru-x"><span>${dm(x0)}</span><span>hier</span></div>
<div class="vq-leg"><span><i class="amt"></i>votre montant, ${H(amt)}${wd ? ' en moyenne' : ''}</span>${e && !wd ? `<span><i class="est"></i>estimé, ${H(e.v)}</span>` : ''}<span><i class="pt"></i>un jour complet</span></div>
<div class="bm-k">${wd ? row('Moyenne', H(Math.round(st.ok.reduce((x, d) => x + d.v, 0) / st.ok.reduce((x, d) => x + pl(d.i) / amt, 0)))) : row('Médiane', H(Math.round(med)))}${row('7 derniers', H(Math.round(r7)), r7 > amt + 100 ? 'down' : r7 < amt - 100 ? 'up' : '')}${row('Au-dessus', st.ok.filter(d => d.v > pl(d.i) + 500).length + '/' + st.n)}</div>
${e ? `<div class="vq-use"><span class="mut">Estimé sur ${days(e.days)}${cdW(', ' + e.n + ' mises à jour', '')}${e.trip ? ', hors projets' : ''}</span>${e.v !== amt ? `<button class="btn pri" data-a="useDailyEst" data-v="${e.v}">Utiliser ${H(e.v)}</button>` : '<span class="up">✓ appliqué</span>'}</div>` : ''}</section>`;
}
function pageDaily() {
  const sw = setSw;
  return `${sw('Les estimer chaque jour', 'dailyOn', S.daily.on, cdW('Courses, repas, sorties, sans les saisir une à une.', 'Courses, repas, sorties : ce que vous dépenserez encore avant le débit.'))}${S.daily.on ? `<div><div class="mut">Par jour${wdOn() ? ', en moyenne' : ''}</div>${amountBox('dailyAmt', plain(S.daily.amount), 'data-ch="dailyAmt" aria-label="Montant par jour"', 'slim')}</div>` : ''}<div class="mut">${cdOn() ? S.daily.on ? 'Compté d\'avance pour chaque jour à venir, puis remplacé par les achats que vous notez.' : 'Seuls les achats que vous notez comptent.' : S.daily.on ? wdOn() ? 'Le solde estimé baisse du montant de chaque jour entre deux mises à jour.' : 'Le solde estimé baisse de ce montant chaque jour entre deux mises à jour.' : 'Le solde estimé ne bouge qu\'avec les opérations prévues : mettez vos soldes à jour souvent.'}</div>${S.daily.on ? dlReal() + wdSection() : ''}${dlCycle()}${S.daily.on ? `${dlTrue()}${sw('Ajuster automatiquement', 'dailyAuto', S.daily.auto !== false, aiF('daily') ? AI_NAME + ' analyse vos mises à jour de soldes des dernières semaines et écarte les dépenses exceptionnelles.' : 'Le montant suit l\'estimation de vos 3 dernières semaines.')}${dailyAiCard(dailyEstimate())}` : ''}`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  useDailyEst: v => { const n = E.copy(S); n.daily.amount = Number(v); commit(n, fmt(Number(v)) + ' par jour'); },
  realOwn: v => { ui.rlO = v === '1'; },
  cycNav: v => { ui.cyc = Math.max(cycMin(), Math.min(CYC_MAX, (ui.cyc || 0) + Number(v))); },
  /* ±1 € par jour sur une semaine, au brouillon */
  envStep: v => { const [a, d] = v.split(':').map(Number), D = ui.env || (ui.env = {}), ws = S.weekDly && S.weekDly[a], base = ws && ws.a != null ? ws.a : S.daily.amount, cur = D[a] != null ? D[a] : base, x = Math.max(0, cur + d); if (x === base) delete D[a]; else D[a] = x; },
  envReset: () => { ui.env = null; },
  envApply: () => { const D = ui.env || {}, n = E.copy(S), W = n.weekDly || (n.weekDly = {}), k = Object.keys(D); if (!k.length) return; k.forEach(a => { W[a] = { m: 'perso', a: D[a], at: T() }; }); ui.env = null; commit(n, k.length > 1 ? k.length + ' semaines fixées' : 'Semaine fixée'); }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  dailyAuto: (el, k) => { S.daily.auto = el.checked; if (el.checked) autoDaily(); save(); return render(); },
  dailyOn: (el, k) => { const n = E.copy(S); n.daily.on = el.checked; return commit(n, el.checked ? 'Dépenses du quotidien estimées' : 'Dépenses du quotidien ignorées'); },
  dailyAmt: (el, k) => { const n = E.copy(S); const m = parse(el.value); if (m >= 0) { n.daily.amount = m; return commit(n, plain(m) + ' € par jour'); } return false; /* valeur refusée : on redessine seulement */ }
});
