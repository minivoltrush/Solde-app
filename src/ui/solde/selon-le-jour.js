/* Solde · le quotidien selon le jour (Budget › Dépenses du quotidien, « Comment le répartir ») : pareil chaque jour, ou un samedi qui compte plus
   qu'un mardi. Sept barres à glisser, l'essai sur les dernières semaines, « Suivre mes habitudes » (relu chaque lundi, wdTrack, dans save()).
   Dépend de : E.wdOf, E.wdSplit (calc/engine.js), E.wdMove, E.wdWeeks (calc/selon-le-jour.js), hRows, hWdTry (calc/history.js), setSw.
   Règles : coupé d'office ; dit « plus juste » seulement si l'essai le montre (hWdTry, ok). La semaine garde toujours son total : le montant par jour
   se règle au-dessus, ici on ne fait que le répartir. L'accueil garde son dessin, seuls ses montants suivent.
   S.daily.wd = { on, auto : suivre mes habitudes, P : [{ i : lundi, w : sept montants, lundi d'abord }] }, une semaine passée garde la sienne. */
const WDL = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'], WDS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'], WD_EQ = [1, 1, 1, 1, 1, 1, 1], WD_H = 170;
const wdOn = () => !!(S.daily && S.daily.on && S.daily.wd && S.daily.wd.on), wdFlat = V => V.every(v => Math.abs(v - V[0]) < 100);
/* sans « ,00 » ; au-dessus d'une barre, à l'euro */
const wdE = v => S.settings.hidden ? '•• €' : fmt(v).replace(/,00(\s?€)$/, '$1'), wdN = v => S.settings.hidden ? '••' : Math.round(v / 100) + ' €';
/* chaque lundi, la répartition de la semaine d'après les mises à jour d'avant, puis figée ; true si elle vient d'être posée */
function wdTrack() {
  if (!wdOn() || !S.daily.wd.auto) return false; const W = S.daily.wd, m = weekMon(T()), last = W.P.length ? W.P[W.P.length - 1].i : null; if (last != null && last >= m) return false;
  const N = E.wdWeeks(hRows(), last != null ? last + 7 : m, m); if (!N.length) return false; W.P = W.P.concat(N); HX.clear(); return true;
}
/* toutes les semaines où l'app en savait assez : ce qu'elle aurait compté, semaine après semaine */
function wdAll() { const f = (S.log || []).find(l => !l.err && l.after != null); return f ? E.wdWeeks(hRows(), weekMon(f.i), weekMon(T())) : []; }
/* le jour le plus cher et le moins cher */
const wdTop = V => V.indexOf(Math.max(...V)), wdLow = V => V.indexOf(Math.min(...V));
/* les deux choix */
function wdPick(X) {
  const on = wdOn(), a = S.daily.amount, w = on ? E.wdOf(S, T()) || WD_EQ : X ? X.P[X.P.length - 1].w : null, V = w ? E.wdSplit(10000, w) : null, some = V && !wdFlat(V);
  const mini = (L, cl, top) => { const m = Math.max(...L); return `<svg class="wd-i ${cl}" width="44" height="30" aria-hidden="true">${L.map((v, k) => { const h = Math.max(3, v / m * top); return `<rect x="${(k * 6.3).toFixed(1)}" y="${(30 - h).toFixed(1)}" width="4.6" height="${h.toFixed(1)}" rx="1.4"/>`; }).join('')}</svg>`; };
  const opt = (v, sel, g, t, s) => `<button class="wd-o${sel ? ' on' : ''}" role="radio" aria-checked="${sel}" data-a="wdSet" data-v="${v}">${g}<span class="grow"><span class="wd-ot">${t}</span><span class="sub">${s}</span></span><i class="wd-r" aria-hidden="true"></i></button>`;
  return `<div class="wd-os" role="radiogroup" aria-label="Comment répartir le montant par jour"><div class="wd-q">Comment le répartir</div>${opt('0', !on, mini(WD_EQ, 'eq', 15), 'Pareil chaque jour', wdE(a) + ' du lundi au dimanche')}${opt('1', on, mini(some ? V : [30, 40, 40, 45, 70, 100, 45], 'dw', 30), 'Selon le jour' + (!on && X && X.ok ? '<em>plus juste pour vous</em>' : ''), some ? `Le ${WDL[wdTop(V)]} compte plus que le ${WDL[wdLow(V)]}` : on ? 'Glissez une barre pour commencer' : 'Le week-end plus que la semaine, par exemple')}</div>`;
}
/* les sept barres à glisser : la place au-dessus de la plus haute sert à la monter ; trait pointillé : la moyenne */
const wdScale = (V, a) => WD_H / Math.max(1.28 * Math.max(...V), 2.6 * a, 100), wdStep = k => k < .012 ? 500 : 100;
function wdBars(V, a) {
  const k = wdScale(V, a), f1 = x => x.toFixed(1);
  return `<div class="wd-ed" id="wd-ed" style="height:${WD_H}px" role="group" aria-label="Montant de chaque jour, à glisser"><i class="wd-av" style="bottom:${f1(a * k)}px"></i>${V.map((v, d) => `<div class="wd-c"><i class="wd-b" style="height:${f1(v * k)}px"></i><b class="wd-n" style="bottom:${f1(v * k + 5)}px">${wdN(v)}</b><span class="wd-h" role="slider" tabindex="0" aria-orientation="vertical" aria-label="${WDL[d]}" aria-valuemin="0" aria-valuemax="${7 * a / 100}" aria-valuenow="${v / 100}" aria-valuetext="${wdE(v)}" data-d="${d}" style="bottom:${f1(Math.max(-6, v * k - 30))}px"></span></div>`).join('')}</div><div class="wd-x" aria-hidden="true">${WDS.map(l => `<span>${l}</span>`).join('')}</div>`;
}
/* l'essai : un point par mise à jour, plein si elle tombe à 10 € près ; au-delà de 20, des traits */
function wdTrial(X) {
  const row = (l, k, on) => `<div class="wd-tr${on ? ' on' : ''}"><span>${l}</span><span class="wd-d${X.n > 20 ? ' many' : ''}" role="img" aria-label="${k} mises à jour sur ${X.n}">${Array.from({ length: X.n }, (_, i) => `<i${i < k ? ' class="on"' : ''}></i>`).join('')}</span><b>${k}</b></div>`;
  return `<b>Essayé sur ${X.weeks > 1 ? `vos ${X.weeks} dernières semaines` : 'votre dernière semaine'}</b><div class="sub">Mises à jour tombées à 10 € près</div>${row('Pareil', X.a)}${row('Selon le jour', X.b, true)}`;
}
/* la semaine habituelle face au montant compté tous les jours : ce qui est dépensé, compté en trop, pas prévu */
function wdHabit(X) {
  const a = S.daily.amount, V = X.P[X.P.length - 1].w, Hh = 150, k = Hh / Math.max(...V, a), f1 = x => x.toFixed(1), near = Math.max(100, a * .07);
  return `<section class="wd-hb"><h2>Votre semaine habituelle</h2><div class="mut">L'app compte ${wdE(a)} tous les jours. En vrai :</div>
<div class="wd-hc" style="height:${Hh}px" role="img" aria-label="${V.map((v, d) => WDL[d] + ' ' + wdN(v)).join(', ')}"><i class="wd-ha" style="bottom:${f1(a * k)}px"></i>${V.map(v => `<div class="wd-c"><i class="wd-sp" style="height:${f1(Math.min(v, a) * k)}px"></i>${v < a - near ? `<i class="wd-lo" style="bottom:${f1(v * k + 1.5)}px;height:${f1((a - v) * k - 1.5)}px"></i>` : v > a + near ? `<i class="wd-hi" style="bottom:${f1(a * k + 1.5)}px;height:${f1((v - a) * k - 1.5)}px"></i>` : ''}<b class="wd-n" style="bottom:${f1(Math.max(v, a) * k + 5)}px">${wdN(v)}</b></div>`).join('')}</div><div class="wd-x" aria-hidden="true">${WDS.map(l => `<span>${l}</span>`).join('')}</div>
<div class="wd-lg"><span><i class="ha"></i>${wdE(a)} comptés</span><span><i class="sp"></i>dépensé</span><span><i class="lo"></i>compté en trop</span><span><i class="hi"></i>pas prévu</span></div></section>`;
}
/* la section de la page Dépenses du quotidien, sous le montant par jour */
function wdSection() {
  const on = wdOn(), a = S.daily.amount; if (!(a > 0)) return ''; const W = S.daily.wd || {}, X0 = on && !W.auto ? null : hWdTry(null);
  if (!on) return wdPick(X0) + (!X0 || X0.n < 8 ? `<div class="mut wd-m">Après un mois de mises à jour, l'app dira si un jour coûte plus que les autres.</div>` : !X0.ok ? `<div class="mut wd-m">Essayé sur vos ${X0.weeks} dernières semaines : répartir selon le jour ne tombe pas plus juste. Rien à changer.</div>` : `${wdHabit(X0)}<div class="wd-t">${wdTrial(X0)}</div>`);
  const V = E.wdSplit(a, E.wdOf(S, T()) || WD_EQ), X = W.auto ? X0 : hWdTry(V), can = W.auto || E.wdWeeks(hRows(), weekMon(T()), weekMon(T())).length > 0;
  return `${wdPick(X)}${wdBars(V, a)}<div class="wd-s"><span class="mut"><b>${wdE(7 * a)} par semaine</b>, comme avant</span>${wdFlat(V) ? '<span class="mut">Glissez une barre</span>' : `<button class="link" data-a="wdReset">Tout remettre à ${wdE(a)}</button>`}</div>
${X && X.n >= 4 ? `<div class="wd-t" id="wd-t">${wdTrial(X)}</div>` : ''}${setSw('Suivre mes habitudes', 'wdAuto', !!W.auto, can ? 'Recalculé chaque lundi, d\'après vos mises à jour.' : 'Il faut un mois de mises à jour.', can ? '' : 'disabled')}`;
}
/* poser les sept montants de la semaine, réglés à la main : l'app ne les change plus */
function wdPut(V, msg) { const n = E.copy(S), W = n.daily.wd, m = weekMon(T()); W.auto = false; W.P = W.P.filter(p => p.i < m).concat({ i: m, w: V.slice() }); commit(n, msg); }
/* pendant le geste : barres, montants et essai suivent, la page ne se redessine pas */
function wdLive(D) {
  const box = document.getElementById('wd-ed'); if (!box) return; const f1 = x => x.toFixed(1);
  [...box.querySelectorAll('.wd-c')].forEach((c, d) => { const v = D.cur[d], h = c.querySelector('.wd-h'); c.querySelector('.wd-b').style.height = f1(v * D.k) + 'px'; const n = c.querySelector('.wd-n'); n.style.bottom = f1(v * D.k + 5) + 'px'; n.textContent = wdN(v); h.style.bottom = f1(Math.max(-6, v * D.k - 30)) + 'px'; h.setAttribute('aria-valuenow', v / 100); h.setAttribute('aria-valuetext', wdE(v)); });
  const t = document.getElementById('wd-t'), X = t && hWdTry(D.cur); if (X) { t.innerHTML = wdTrial(X); if (navigator.vibrate && D.b != null && D.b !== X.b) try { navigator.vibrate(6); } catch (e) {} D.b = X.b; }
}
/* un jour change : ceux déjà réglés à la main (ui.wdH) ne bougent que si les autres n'y suffisent pas */
function wdTo(D, v) { v = Math.max(0, Math.min(7 * D.a, Math.min(WD_H / D.k, v))); v = Math.round(v / D.st) * D.st; if (v === D.v) return; D.v = v; D.cur = E.wdMove(D.a, D.V, D.d, v, ui.wdH || []); wdLive(D); }
const wdStart = d => { const a = S.daily.amount, V = E.wdSplit(a, E.wdOf(S, T()) || WD_EQ), k = wdScale(V, a); return { d, a, V, k, st: wdStep(k), v: V[d], cur: V, b: null }; };
const wdDone = D => { if (D.cur === D.V || D.cur.join() === D.V.join()) return false; ui.wdH = (ui.wdH || []).filter(k => k !== D.d).concat(D.d); wdPut(D.cur, WDL[D.d][0].toUpperCase() + WDL[D.d].slice(1) + ' : ' + wdE(D.cur[D.d])); return true; };
let wdDrag = null;
document.addEventListener('pointerdown', ev => { const h = ev.target.closest && ev.target.closest('.wd-h'); if (!h || wdDrag) return; wdDrag = Object.assign(wdStart(+h.dataset.d), { id: ev.pointerId, y: ev.clientY }); h.parentNode.classList.add('on'); });
document.addEventListener('pointermove', ev => { if (wdDrag && ev.pointerId === wdDrag.id) wdTo(wdDrag, wdDrag.V[wdDrag.d] + (wdDrag.y - ev.clientY) / wdDrag.k); });
['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, ev => { if (!wdDrag || ev.pointerId !== wdDrag.id) return; const D = wdDrag; wdDrag = null; if (!wdDone(D)) render(); }));
document.addEventListener('keydown', ev => { const h = ev.target && ev.target.classList && ev.target.classList.contains('wd-h') ? ev.target : null, s = { ArrowUp: 1, ArrowDown: -1, PageUp: 5, PageDown: -5 }[ev.key]; if (!h || !s) return; ev.preventDefault(); const D = wdStart(+h.dataset.d); wdTo(D, D.V[D.d] + s * D.st); if (wdDone(D)) { const e = document.querySelector(`.wd-h[data-d="${D.d}"]`); if (e) e.focus(); } });
/* actions de cet écran (data-a) */
Object.assign(A, {
  /* selon le jour : la dernière répartition réglée à la main, sinon celle de vos habitudes, semaine après semaine ; à défaut, sept barres égales */
  wdSet: v => {
    const on = v === '1'; if (on === wdOn()) return; const n = E.copy(S), W = n.daily.wd || (n.daily.wd = { on: false, auto: true, P: [] }); ui.wdH = [];
    if (on && (W.auto || !W.P.length || wdFlat(E.wdSplit(10000, W.P[W.P.length - 1].w)))) { const P = wdAll(); if (P.length) W.P = P; else if (!W.P.length) W.P = [{ i: weekMon(T()), w: WD_EQ }]; W.auto = P.length > 0; }
    W.on = on; commit(n, on ? 'Le quotidien compte selon le jour' : 'Chaque jour compte pareil');
  },
  /* depuis les statistiques de l'historique */
  wdGo: () => { ui.sheet = null; ui.view = null; ui.tab = 'settings'; ui.sub = 'daily'; window.scrollTo(0, 0); },
  wdReset: () => { ui.wdH = []; wdPut(WD_EQ, 'Chaque jour à ' + wdE(S.daily.amount)); }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  wdAuto: el => {
    const n = E.copy(S), W = n.daily.wd, m = weekMon(T()); ui.wdH = [];
    if (el.checked) { const P = E.wdWeeks(hRows(), m, m); if (!P.length) return false; W.P = W.P.filter(p => p.i < m).concat(P); }
    W.auto = el.checked; return commit(n, el.checked ? 'Vos habitudes, relues chaque lundi' : 'Ces montants ne changent plus tout seuls');
  }
});
