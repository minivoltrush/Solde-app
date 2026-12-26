/* Solde · étaler une dépense sur le budget (BETA, option settings.etale, coupée d'office ; calcul : calc/etaler.js, liste S.spr).
   Des courses, un plein, un coiffeur se paient un jour et servent plusieurs : chaque jour en compte une part, de 2 jours à 2 semaines, une semaine
   d'office. Discret : rien sur la feuille de mise à jour, qui reste rapide (et une saisie vient aussi de la notification ou de la tuile). Après une
   saisie qui dépasse, une ligne sous le budget de la semaine de l'accueil (etAsk), là où le dépassement se voit ; elle part avec la saisie suivante
   ou au bout de deux jours. Sinon, la feuille de la semaine (etWeek) et le détail d'une mise à jour (etHist).
   La feuille (ui.sheet = 'etal') : ui.form = { k : la mise à jour (rang dans S.log), id (dépense déjà étalée), a : montant, n : jours, i : jour, l : nom }.
   Dépend de : E.sprDays, sprGuess (calc/etaler.js), hChain, hCash, hSprTo, hActSplit, blE (solde/bilan.js), amountBox, head.
   Règles : jamais plus, en tout, que ce que la mise à jour a coûté ; les soldes et le reste à vivre ne bougent pas ; le nom est libre et facultatif. */
const etOn = () => E.sprOk(S) && !!S.daily && !!S.daily.on, etDur = n => n === 7 ? '1 semaine' : n === 14 ? '2 semaines' : n + ' jours', etName = x => x.l || 'Dépense';
/* les dépenses déjà étalées, vues par la mise à jour c, et ce qu'il y reste à étaler (sans la dépense id) */
const etOf = c => etOn() && c && c.prev && !c.err ? (S.spr || []).filter(x => x.at > hTs(c.prev.l) && x.at <= hTs(c.l)) : [];
const etRoom = (c, id) => hCash(c) - etOf(c).reduce((t, x) => t + (x.id === id ? 0 : x.a), 0);
/* les jours où elle a pu être faite : ceux que la mise à jour couvre, hors projet */
function etDays(c) { const L = []; for (let i = Math.max(c.prev.l.i, c.l.i - 6); i <= c.l.i; i++) if (!E.tripAt(S, i) && (i > c.prev.l.i || i === c.l.i || hActSplit(hTs(c.prev.l), dayTs(i + 1)).length)) L.push(i); return L; }
const etCan = c => etOn() && !!c && !!c.prev && c.k >= 0 && c.tot != null && !c.rec && !c.err && !c.exc && c.l.i > T() - E.SPR_MAX && etRoom(c) >= 2000 && etDays(c).length > 0;
/* le montant proposé : celui qui remet cette mise à jour dans le prévu ; 0 si elle y est déjà */
const etGuess = (c, i, n) => -c.ord < 500 ? 0 : E.sprGuess(-c.ord, etRoom(c), hSprTo({ i, a: n * 1e6, n }, hTs(c.l)) / 1e6, n);
/* sous le budget de la semaine : la dernière mise à jour dépasse d'au moins 15 € */
function etAsk() {
  if (!etOn()) return ''; const t = T(), c = hChain().filter(z => !z.err && !z.rec).pop(); if (!etCan(c) || etOf(c).length || c.l.i < t - 2 || c.ord > -1500) return '';
  return `<button class="et-q" data-a="etOpen" data-v="${c.k}"><span>${blE(-c.ord)} de plus que prévu${c.l.i === t ? '' : c.l.i === t - 1 ? ' hier' : ' le ' + dm(c.l.i)}</span><b>Étaler</b></button>`;
}
/* une dépense étalée, en ligne : elle s'ouvre tant que sa mise à jour est là */
function etRow(x) {
  const D = E.sprDays(S, x), z = D.length ? D[D.length - 1].i : x.i, c = hChain().find(y => etOf(y).includes(x)), t = c ? 'button' : 'div';
  return `<${t}${c ? ` data-a="etOpen" data-v="${c.k}" data-k="${esc(x.id)}"` : ''} class="row" style="min-height:52px;gap:10px"><i class="wb-co" aria-hidden="true"></i><span class="grow">${esc(etName(x))}, le ${dm(x.i)}<span class="sub">${blE(x.a / x.n)} par jour, ${z < T() ? 'finie le' : 'jusqu\'au'} ${dm(z)}</span></span><strong>${money(x.a)}</strong>${c ? '<span class="mut" aria-hidden="true">›</span>' : ''}</${t}>`;
}
/* la feuille de la semaine du lundi a : les dépenses qui y comptent, et de quoi en étaler une (d'une mise à jour de cette semaine-là) */
function etWeek(a) {
  if (!etOn()) return ''; const L = (E.sprOn(S) ? S.spr : []).filter(x => E.sprDays(S, x).some(d => d.i >= a && d.i <= a + 6));
  const C = hChain().filter(c => c.prev && c.l.i >= a && c.l.i <= a + 6 && etCan(c)).sort((p, q) => p.ord - q.ord)[0]; if (!L.length && !C) return '';
  return `<div class="wk-box">${L.length ? `<div class="pr-h" style="display:flex;align-items:center;gap:8px">Dépenses étalées <span class="beta">BETA</span></div>${L.map(etRow).join('')}` : ''}${C ? `<button class="link et-n1" data-a="etOpen" data-v="${C.k}">Étaler une dépense</button>` : ''}</div>`;
}
/* détail d'une mise à jour : sa ligne dans le calcul, ses dépenses étalées, et de quoi en étaler une */
function etLine(c, line) {
  if (!c.spr) return ''; const L = etOf(c); return line(L.length > 1 ? 'Dépenses étalées' : 'Dépense étalée', c.spr, L.length ? L.map(x => `${money(x.a)} payés, sur ${etDur(x.n)}`).join(' · ') : 'la part de ces jours, déjà payée');
}
const etHist = c => { const L = etOf(c); return (L.length ? `<div>${L.map(etRow).join('')}</div>` : '') + (etCan(c) ? `<button class="link et-n1" data-a="etOpen" data-v="${c.k}">Étaler une dépense</button>` : ''); };
/* ---------- La feuille ---------- */
const etC = () => hChain().find(c => c.k === ui.form.k), etX = () => { const f = ui.form, a = parse(String(f.a || '').trim() || '0'); return { id: f.id || 'new', i: f.i, a: a > 0 ? a : 0, n: f.n, at: 0 }; };
/* un jour, une barre : la case est son montant, le bleu clair sa part de la dépense, le rouge ce qui dépasse */
function etBody() {
  const x = etX(), c = etC(), D = E.sprDays(S, x), hid = S.settings.hidden, mx = Math.max(1, ...D.map(d => Math.max(d.cr, d.a + d.o))), px = v => (v / mx * 58).toFixed(1) + 'px', L = ['L', 'M', 'M', 'J', 'V', 'S', 'D'], z = D[D.length - 1].i;
  const bars = `<div class="et-b" aria-hidden="true">${D.map(d => { const u = d.a + d.o, in1 = Math.min(u, d.cr), ov = u - in1; return `<span${d.i === T() ? ' class="now"' : ''}><em>${d.cr > 0 ? `<i class="b" style="height:${px(d.cr)}"></i>` : ''}<i class="c" style="height:${px(in1)}"></i>${ov > 50 ? `<i class="o" style="bottom:${px(in1)};height:${px(ov)}"></i>` : ''}</em>${L[E.parts(d.i).wd]}</span>`; }).join('')}</div>`;
  const left = Math.round(D.reduce((t, d) => t + d.cr - d.a - d.o, 0) / D.length), top = c ? etRoom(c, ui.form.id) : 0;
  const say = !x.a ? 'Tapez le montant de la dépense.' : x.a > top + 50 ? `<span class="warn-t">Cette mise à jour ne montre que ${money(top)} ${etOf(c).some(y => y.id !== ui.form.id) ? 'à étaler en plus' : 'de dépenses'}.</span>`
    : `<b>${blE(x.a / x.n)} par jour</b> du ${dm(x.i)} au ${blDot(dm(z))} ${left >= 0 ? `Il reste ${blE(left)} par jour pour le reste.` : `<span class="down">C'est ${blE(-left)} de plus que votre budget du jour</span>${x.n < E.SPR_MAX ? ' : essayez plus longtemps.' : '.'}`}`;
  return `${bars}<div class="et-s" aria-live="polite">${hid ? say.replace(/\d[\d\s]*(,\d+)?(?=\s?€)/g, '••') : say}</div>`;
}
const etOk = () => { const x = etX(), c = etC(); return !!c && x.a >= 100 && x.a <= etRoom(c, ui.form.id) + 50; };
const etF = n => ((n - E.SPR_MIN) / (E.SPR_MAX - E.SPR_MIN) * 100).toFixed(1) + '%';
function etSheet() {
  const f = ui.form, c = etC(); if (!c || !c.prev) { ui.sheet = null; return ''; } const Dy = etDays(c), dn = i => i === T() ? 'Aujourd\'hui' : i === T() - 1 ? 'Hier' : dmw(i);
  return head('Étaler une dépense <span class="beta">BETA</span>') + `<div class="mut">Payée un jour, elle sert plusieurs jours : chacun en compte une part.</div>
${amountBox('et-a', f.a, 'data-in="etal" data-v="a" aria-label="Montant de la dépense"', 'slim')}
<input class="in" value="${esc(f.l || '')}" maxlength="40" placeholder="Nom, facultatif (courses, plein…)" data-in="etal" data-v="l" aria-label="Nom de la dépense, facultatif">
${Dy.length > 1 ? `<div class="et-d" role="group" aria-label="Jour de la dépense">${Dy.map(i => `<button class="hf${f.i === i ? ' on' : ''}" data-a="etDay" data-v="${i}" aria-pressed="${f.i === i}">${dn(i)}</button>`).join('')}</div>` : ''}
<div><div class="et-n"><span class="mut">Sur</span><b id="et-n" class="num">${etDur(f.n)}</b></div><input id="et-r" class="ra-r" type="range" min="${E.SPR_MIN}" max="${E.SPR_MAX}" step="1" value="${f.n}" style="--f:${etF(f.n)}" data-in="etal" data-v="n" aria-label="Sur combien de jours" aria-valuetext="${etDur(f.n)}"><div class="et-t"><span>2 jours</span><span style="left:${etF(7)}">1 semaine</span><span>2 semaines</span></div></div>
<div id="et-body">${etBody()}</div>
<div class="mut" style="font-size:12.5px">L'argent est déjà parti : vos soldes et le reste à vivre ne changent pas. Seul le budget de ces jours-là baisse.</div>
<div class="upd-end">${f.id ? '<button class="link" data-a="etDel">Ne plus étaler</button>' : '<span></span>'}<button id="et-ok" class="btn pri end" data-a="etSave"${etOk() ? '' : ' disabled'}>${f.id ? 'Enregistrer' : 'Étaler'}</button></div>`;
}
/* pendant la frappe ou le geste : les champs et le curseur restent, le reste suit */
function etLive(el) {
  const f = ui.form, v = el.dataset.v; if (v !== 'n') f[v] = el.value; if (v === 'l') return;
  if (v === 'n') { f.n = Math.max(E.SPR_MIN, Math.min(E.SPR_MAX, Number(el.value))); el.style.setProperty('--f', etF(f.n)); el.setAttribute('aria-valuetext', etDur(f.n)); const n = document.getElementById('et-n'); if (n) n.textContent = etDur(f.n); }
  const b = document.getElementById('et-body'), k = document.getElementById('et-ok'); if (b) b.innerHTML = etBody(); if (k) k.disabled = !etOk();
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  etOpen: (v, el) => { const k = Number(v), c = hChain().find(z => z.k === k), id = el && el.dataset.k, x = id && etOf(c).find(y => y.id === id); if (!x && !etCan(c)) return; const i = x ? x.i : etDays(c).pop(), a = x ? x.a : etGuess(c, i, E.SPR_DEF); ui.form = Object.assign(nf(), { k, id: x ? x.id : '', a: a ? plain(a).replace(/,00$/, '') : '', n: x ? x.n : E.SPR_DEF, i, l: x ? x.l || '' : '' }); ui.sheet = 'etal'; ui.flash = ''; },
  etDay: v => { ui.form.i = Number(v); },
  etSave: () => {
    if (!etOk()) return; const f = ui.form, x = etX(), n = E.copy(S), l = String(f.l || '').trim().slice(0, 40), y = { id: f.id || 'c' + Date.now(), i: x.i, a: x.a, n: x.n, at: hTs(etC().l) }; if (l) y.l = l;
    n.spr = (n.spr || []).filter(z => z.id !== y.id && z.i > T() - 3660).concat(y).sort((p, q) => p.i - q.i); commit(n, `${blE(x.a)} étalés sur ${etDur(x.n)}`); return true;
  },
  etDel: () => { const n = E.copy(S); n.spr = (n.spr || []).filter(y => y.id !== ui.form.id); commit(n, 'Dépense comptée en une fois'); return true; }
});
/* changement de cet écran (data-ch) : l'option elle-même */
Object.assign(CHG, { etale: (el, k) => { S.settings[k] = el.checked; save(); syncWidgets(); return render(); } });
