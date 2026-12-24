/* Socle · mesurer entre deux jours sur une courbe : appui long, puis glisser. La bande choisie, ses deux poignées, la carte du résultat.
   Dépend de : graphe-doigt.js (SC, scrubK, scrubEnd : ses écouteurs appellent msDown, msMove et msUp), render (rendu.js, qui finit par msPaint).
   Une courbe se mesure si SC[id].ms existe : { val(a, b) -> { t (le chiffre, en texte), c ('up', 'down' ou '') }, sub(a, b) (sous la date),
   body(a, b) (le reste de la carte), col (couleur, ou fonction de a et b), tag(k) (étiquette d'un bout, sinon sa date), title(a, b), min (premier point
   mesurable), in (étiquettes dans le dessin), hollow (sans ronds ni trait : plusieurs courbes), veil (couleurs gardées dans la bande, le reste voilé :
   aires empilées), base (bas de l'aire coloriée, en px, si ce n'est pas celui du dessin), done(m) (à la fin du geste) }. a et b : index dans SC[id].P, a avant b.
   Règle : ui.ms = { id, a, b, n, t0, t1 }, la seule mesure affichée ; elle tombe dès que la courbe change (msOf), rien n'en est gardé.
   L'accueil n'en a pas : sa courbe n'est pas une .scrub. */
const MS_HOLD = 400, MS_NEAR = 24, MS_KEY = 'solde.mesure';
let msG = null; /* le geste : { id, x, y, on (la mesure suit le doigt), hold (venu d'un appui long), grab (poignée prise), fix, b (bout sous le doigt), tm } */
const msEl = id => document.querySelector(`.scrub[data-sc="${CSS.escape(id)}"]`);
const msX = (C, k) => C.fx ? C.fx(k) : k / Math.max(1, C.P.length - 1);
const msCol = (C, a, b) => typeof C.ms.col === 'function' ? C.ms.col(a, b) : C.ms.col || '#2236D9';
const msBusy = () => !!(msG && msG.on);
/* la mesure affichée sur cette courbe, si elle vaut encore pour ses points ; null sinon */
function msOf(id) { const m = ui.ms, C = SC[id]; if (!m || m.id !== id || !C || !C.ms) return null; const p = C.P[m.a], q = C.P[m.b]; return m.n === C.P.length && p && q && p.t === m.t0 && q.t === m.t1 ? m : null; }
/* durées et dates, en toutes lettres : « 14 jours », « 2 mois », « Du 31 oct. au 14 nov. » (l'année si ce n'est pas celle-ci) */
function msLen(n) { if (n < 60) return days(n); const m = Math.round(n / 30.44); if (m < 24) return m + ' mois'; const y = Math.floor(m / 12), r = m % 12; return y + ' ans' + (r ? ' et ' + r + ' mois' : ''); }
const msDates = (i, j) => { const a = E.parts(i).y, b = E.parts(j).y; return 'Du ' + dm(i) + (a === b ? '' : ' ' + a) + ' au ' + dm(j) + (a === b && b === E.parts(T()).y ? '' : ' ' + b); };
/* ---------- le dessin : une bande, la courbe reprise en couleur, deux poignées, deux étiquettes, une bulle pendant le geste ---------- */
function msDraw(el, a, b, live) {
  const C = SC[el.dataset.sc], P = C.P, H = el.clientHeight, W = el.clientWidth, x = k => msX(C, k) * 100, pc = v => v.toFixed(2) + '%', tag = k => C.ms.tag ? C.ms.tag(k) : dm(P[k].t) + (P[P.length - 1].t - P[0].t > 300 ? ' ' + String(E.parts(P[k].t).y).slice(2) : '');
  let m = el.querySelector('.ms'), line = ''; if (!m) { m = document.createElement('div'); m.className = 'ms'; m.setAttribute('aria-hidden', 'true'); el.appendChild(m); }
  const plot = C.Y && !C.ms.hollow, y = k => C.Y(P[k].v, k);
  if (plot) for (let k = a; k <= b; k++) line += (k === a ? 'M' + (x(k) * 10).toFixed(1) + ' ' : C.step ? 'H' + (x(k) * 10).toFixed(1) + 'V' : 'L' + (x(k) * 10).toFixed(1) + ' ') + y(k).toFixed(1);
  const v = live && b > a ? C.ms.val(a, b) : null, end = k => `<i class="ms-e" style="left:${pc(x(k))}"></i>`, dot = k => plot ? `<i class="ms-o" style="left:${pc(x(k))};top:${y(k).toFixed(1)}px"></i>` : '';
  m.style.setProperty('--m', msCol(C, a, b));
  m.innerHTML = `${C.ms.veil ? `<i class="ms-v" style="left:0;width:${pc(x(a))}"></i><i class="ms-v" style="left:${pc(x(b))};right:0"></i>` : `<i class="ms-b" style="left:${pc(x(a))};width:${pc(x(b) - x(a))}"></i>`}${line ? `<svg viewBox="0 0 1000 ${H}" preserveAspectRatio="none"><path class="f" d="${line}V${C.ms.base || H}H${(x(a) * 10).toFixed(1)}Z"/><path class="l" d="${line}"/></svg>` : ''}${end(a)}${b > a ? end(b) : ''}${dot(a)}${b > a ? dot(b) : ''}<span class="ms-t">${tag(a)}</span>${b > a ? `<span class="ms-t">${tag(b)}</span>` : ''}${live ? `<div class="ms-u">${v ? `<b class="num">${v.t}</b><span>${v.n || 'en ' + msLen(P[b].t - P[a].t)}</span>` : '<span>glissez jusqu\'à un autre jour</span>'}</div>` : ''}`;
  el.classList.add('msr'); el.classList.toggle('ms-in', !!C.ms.in); el.classList.toggle('ms-ve', !!C.ms.veil); const ax = document.querySelector(`[data-ax="${CSS.escape(el.dataset.sc)}"]`); if (ax) ax.classList.add('ms-ax');
  /* les étiquettes ne se chevauchent pas et ne sortent pas de la courbe ; la bulle est au milieu de la bande */
  const put = (e, c) => { e.style.left = Math.max(0, Math.min(W - e.offsetWidth, c - e.offsetWidth / 2)).toFixed(1) + 'px'; }, G = m.querySelectorAll('.ms-t'), xa = x(a) / 100 * W, xb = x(b) / 100 * W;
  put(G[0], xa); if (G[1]) { put(G[1], xb); const l = G[0], r = G[1], over = l.offsetLeft + l.offsetWidth + 4 - r.offsetLeft; if (over > 0) { let p = r.offsetLeft + over / 2; p = Math.min(W - r.offsetWidth, Math.max(p, l.offsetWidth + 4)); r.style.left = p + 'px'; l.style.left = p - 4 - l.offsetWidth + 'px'; } }
  const u = m.querySelector('.ms-u'); if (u) put(u, (xa + xb) / 2);
}
function msWipe(id) { const el = msEl(id), m = el && el.querySelector('.ms'); if (m) m.remove(); if (el) el.classList.remove('msr'); const ax = document.querySelector(`[data-ax="${CSS.escape(id)}"]`); if (ax) ax.classList.remove('ms-ax'); }
/* après chaque affichage : la mesure est redessinée sur la courbe neuve, ou oubliée si la courbe n'est plus là ou a changé. Pendant la mesure, la page
   ne défile pas : seul un écouteur posé sur la courbe avant le geste peut l'en empêcher. */
const msHold = ev => { if (msG && msG.on && msG.hold && ev.cancelable) ev.preventDefault(); };
function msPaint() {
  document.querySelectorAll('.scrub').forEach(el => { const C = SC[el.dataset.sc]; if (C && C.ms) el.addEventListener('touchmove', msHold, { passive: false }); });
  if (msG && msG.on) { const el = msEl(msG.id), C = SC[msG.id]; if (el && C && C.ms && C.P.length === msG.n) msDraw(el, Math.min(msG.fix, msG.b), Math.max(msG.fix, msG.b), true); else msG = null; return; }
  if (!ui.ms) return; const el = msEl(ui.ms.id), m = el && msOf(ui.ms.id); if (m) msDraw(el, m.a, m.b); else ui.ms = null;
}
/* ---------- le geste, appelé par les écouteurs de graphe-doigt.js ; rendre true : le doigt est pris, pas de lecture d'un jour ---------- */
const msBuzz = n => { if (navigator.vibrate) try { navigator.vibrate(n); } catch (e) {} };
function msDrop() { if (msG) clearTimeout(msG.tm); msG = null; }
function msDown(el, ev) {
  const id = el.dataset.sc, C = SC[id]; if (!ev.isPrimary) { if (msBusy()) return true; msDrop(); return false; } msDrop(); if (!C || !C.ms || C.P.length < 2) return false;
  const m = msOf(id), g = { id, x: ev.clientX, y: ev.clientY, n: C.P.length };
  if (m) { const r = el.getBoundingClientRect(), far = k => Math.abs(ev.clientX - r.left - msX(C, k) * r.width), da = far(m.a), db = far(m.b); if (Math.min(da, db) <= MS_NEAR) { msG = Object.assign(g, { grab: true, fix: da < db ? m.b : m.a, b: da < db ? m.a : m.b }); return true; } }
  msG = g; g.tm = setTimeout(() => { if (msG !== g) return; const e = msEl(id), D = SC[id]; if (!e || !D || !D.ms) return msDrop(); g.on = g.hold = true; g.fix = g.b = Math.max(D.ms.min || 0, scrubK(e, D, g.x)); scrubEl = null; scrubEnd(e); msBuzz(12); msDraw(e, g.fix, g.b, true); }, MS_HOLD);
  return false;
}
function msMove(ev) {
  const g = msG; if (!g || !ev.isPrimary) return !!(g && g.on); const dx = Math.abs(ev.clientX - g.x), dy = Math.abs(ev.clientY - g.y);
  if (!g.on) { if (g.grab) { if (dx < 4) return true; g.on = true; } else { if (Math.hypot(dx, dy) > 8) msDrop(); return false; } }
  const el = msEl(g.id), C = SC[g.id]; if (!el || !C || !C.ms) return true; const k = Math.max(C.ms.min || 0, scrubK(el, C, ev.clientX));
  if (k !== g.b || !el.querySelector('.ms-u')) { g.b = k; msDraw(el, Math.min(g.fix, k), Math.max(g.fix, k), true); } return true;
}
function msUp(type) {
  const g = msG; if (!g) return false; msDrop(); if (!g.on) return !!g.grab;
  const a = Math.min(g.fix, g.b), b = Math.max(g.fix, g.b), C = SC[g.id]; if (a === b || !C || !C.ms || (type === 'pointercancel' && g.grab)) { if (a === b && !g.grab) ui.ms = null; msWipe(g.id); msPaint(); return true; }
  ui.ms = { id: g.id, a, b, n: C.P.length, t0: C.P[a].t, t1: C.P[b].t }; msKnown(); if (C.ms.done) C.ms.done(ui.ms); render();
  const cd = document.getElementById('ms-cd'); if (cd && !C.ms.done) cd.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return true;
}
document.addEventListener('contextmenu', ev => { if (ev.target.closest && ev.target.closest('.scrub')) ev.preventDefault(); });
/* ---------- la carte, posée par chaque écran sous sa courbe : la période, le chiffre, ce qu'il contient ---------- */
function msCard(id) {
  const m = msOf(id), C = SC[id]; if (!m) return ''; const v = C.ms.val(m.a, m.b), t0 = C.P[m.a].t, t1 = C.P[m.b].t;
  return `<div class="ms-cd" id="ms-cd"><div class="ms-h"><span class="grow"><b>${C.ms.title ? C.ms.title(m.a, m.b) : msDates(t0, t1)}</b><span class="sub">${C.ms.sub ? C.ms.sub(m.a, m.b) : msLen(t1 - t0)}</span></span><b class="num ${v.c || ''}">${v.t}</b><button class="ms-x" data-a="msClear" aria-label="Effacer la mesure">×</button></div>${C.ms.body ? C.ms.body(m.a, m.b) : ''}</div>`;
}
/* deux parts d'une variation, en centimes : ce que vous avez mis (gris) et ce qui est venu en plus (couleur) ; une perte compte en longueur, elle est dite dessous */
function msTwo(a, la, b, lb, col, f) {
  const s = Math.abs(a) + Math.abs(b), w = v => (s ? Math.abs(v) / s * 100 : 0).toFixed(1); f = f || money;
  return `<div class="ms-2"><i style="flex:${w(a)} 0 0"></i><i style="flex:${w(b)} 0 0;background:${b < 0 ? '#C8261B' : col || '#0F7A36'}"></i></div><div class="ms-2l"><span>${f(Math.abs(a))} ${la}</span><b style="color:${b < 0 ? '#C8261B' : col || '#0F7A36'}">${f(Math.abs(b))} ${lb}</b></div>`;
}
/* l'argent d'un placement entre deux jours, en centimes : ce qui a été versé (ou retiré), ce que les cours ont apporté (ou pris) */
const msGain = (put, won, f) => !put ? '<div class="ms-say">Rien de versé ni de retiré : tout vient des cours.</div>' : msTwo(put, put < 0 ? 'retirés' : 'versés', won, won < 0 ? 'perdus' : 'gagnés', '', f);
/* une valeur découpée en parts : [nom, couleur, variation en centimes] ; celles qui n'ont pas bougé sont tues */
const msParts = L => L.filter(x => x[2]).map(([l, c, d]) => `<div class="ms-l"><i style="background:${c}"></i><span>${esc(l)}</span><b class="${tone(d)}">${signed(d)}</b></div>`).join('');
/* une valeur en euros (points en euros) : sa variation, et son pourcentage */
const msEur = (P, f) => { const g = f || (k => P[k].v); return (a, b) => { const d = Math.round((g(b) - g(a)) * 100); return { t: signed(d), c: tone(d) }; }; };
const msPct = v => (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v), 1) + ' %';
/* ---------- la phrase d'aide : les cinq premiers jours où l'historique est ouvert, jusqu'à la première mesure ---------- */
function msHint() {
  if (demo) return !ui.msKnown; let h = null; try { h = JSON.parse(localStorage.getItem(MS_KEY) || 'null'); } catch (e) {} h = h || { n: 0, d: 0 };
  if (h.n >= 0 && h.d !== T()) { h = { n: h.n + 1, d: T() }; try { localStorage.setItem(MS_KEY, JSON.stringify(h)); } catch (e) {} } return h.n > 0 && h.n <= 5;
}
function msKnown() { ui.msKnown = true; if (demo) return; try { localStorage.setItem(MS_KEY, '{"n":-1}'); } catch (e) {} }
/* actions de cet écran (data-a) */
Object.assign(A, {
  msClear: () => { ui.ms = null; }
});
