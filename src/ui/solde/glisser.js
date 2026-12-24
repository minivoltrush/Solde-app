/* Solde · glisser une ligne d'À venir : vers la droite, c'est passé ; vers la gauche, demain, dans trois jours ou une autre date. Le bandeau annule.
   Dépend de : E.opFind, E.opPass, E.opUnpass, E.opLater (calc/echeance.js), hChain (l'écart de la saisie du jour), commit, editOp.
   Règle : le geste n'ajoute rien au dessin de la liste (les lignes se reconnaissent à leur action) ; tout ce qu'il fait se fait aussi en touchant la
   ligne ou à la mise à jour. Une paie arrivée ouvre la mise à jour : il lui faut un solde. Voyages et achats de la carte ne se glissent pas. */
const swWord = e => e.amount > 0 ? 'C\'est arrivé' : e.dest ? 'C\'est fait' : 'C\'est passé';
const swOk = id => ((S.over || {})[id] || {}).ok;
/* la phrase qui l'apprend, tant qu'on ne l'a pas fait une fois */
const swHint = list => S.settings.swipe || !hasLog() || !list.some(e => E.opFind(S, T(), e.id)) ? '' : '<p class="mut glz-h">Glisser à droite : c\'est passé. À gauche : plus tard.</p>';
let swG = null, swOpen = null, swEat = false; /* le geste en cours ; le panneau resté ouvert ; le clic qui suit un geste ne compte pas */
const swRow = el => el && el.closest && el.closest('#c-list .row[data-a=editOp],#c-list .row[data-a=ordOpen]');
function swBox(G, cls, html) {
  const L = document.getElementById('c-list'), b = document.createElement('div'); b.className = 'glz ' + cls; b.style.top = G.r.offsetTop + 'px'; b.style.height = G.r.offsetHeight + 'px'; b.innerHTML = html; L.appendChild(b); G.box = b; G.w = L.clientWidth;
}
function swStart(G, dx) {
  const e = E.opFind(S, T(), G.r.dataset.v), t = T(); if (!e) return false; G.dir = dx > 0 ? 1 : -1; G.e = e;
  if (G.dir > 0) {
    if (e.kind === 'paie' && e.i > t + 5) return false; const un = swOk(e.id) != null;
    swBox(G, 'ok' + (un ? ' un' : ''), `<div><i>${un ? '<svg viewBox="0 0 24 24"><path d="M9 7 5 11l4 4M5 11h9a5 5 0 0 1 0 10h-3"/></svg>' : '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>'}</i><b>${un ? 'Pas encore' : swWord(e)}</b></div>`);
  } else {
    const b = Math.max(e.late != null ? t : e.i, t), W = i => JC[E.parts(i).wd] + ' ' + (E.parts(i).d === 1 ? '1er' : E.parts(i).d), btn = (a, v, l, s) => `<button data-a="${a}" data-v="${esc(v)}"><b>${l}</b><small>${s}</small></button>`;
    swBox(G, 'la', `<div>${btn('swLater', e.id + '|' + (b + 1), b === t ? 'Demain' : '+1 jour', W(b + 1))}${btn('swLater', e.id + '|' + (b + 3), '+3 jours', W(b + 3))}${btn('swDate', e.id, 'Date', 'choisir')}</div>`); G.pw = G.box.firstElementChild.offsetWidth;
  }
  try { G.r.setPointerCapture(G.id); } catch (x) {} return true;
}
function swMove(G, dx) {
  const p = G.box.firstElementChild; G.dx = dx;
  if (G.dir > 0) { const x = Math.max(0, dx), go = x > Math.min(130, G.w * .32); if (go !== G.go) { G.go = go; G.box.classList.toggle('go', go); if (go) msBuzz(8); } G.r.style.transform = `translateX(${x}px)`; p.style.width = (x + 18) + 'px'; }
  else { const x = Math.max(0, -dx), v = x > G.pw ? G.pw + (x - G.pw) * .15 : x; p.style.transform = `translateX(${Math.max(0, G.pw - v)}px)`; }
}
/* relâché : au-delà du seuil on le fait (ou le panneau reste ouvert), sinon tout revient */
function swEnd(G, ok) {
  swEat = true; const p = G.box.firstElementChild; G.box.classList.add('mv'); G.r.classList.add('glz-mv');
  if (ok && G.dir > 0 && G.go) { G.r.style.transform = `translateX(${G.w + 18}px)`; p.style.width = (G.w + 36) + 'px'; setTimeout(() => { if (G.box.isConnected) { if (A[swOk(G.e.id) != null ? 'swUn' : 'swPass'](G.e.id) !== true) render(); } }, 170); return; }
  if (ok && G.dir < 0 && -G.dx > G.pw * .35) { p.style.transform = 'none'; swOpen = G; msBuzz(6); return; }
  swBack(G);
}
function swBack(G) {
  const p = G.box.firstElementChild; G.box.classList.add('mv'); G.r.style.transform = ''; if (G.dir > 0) p.style.width = '0px'; else p.style.transform = `translateX(${G.pw}px)`;
  setTimeout(() => { G.box.remove(); G.r.classList.remove('glz-mv'); }, 190);
}
document.addEventListener('pointerdown', ev => {
  swEat = false; const O = swOpen; if (O) { if (O.box.isConnected && O.box.contains(ev.target)) return; swOpen = null; if (O.box.isConnected) { swBack(O); swEat = true; return; } }
  const r = ev.isPrimary && swRow(ev.target); swG = r ? { r, id: ev.pointerId, x: ev.clientX, y: ev.clientY } : null;
});
document.addEventListener('pointermove', ev => {
  const G = swG; if (!G || ev.pointerId !== G.id) return; if (!G.r.isConnected) { swG = null; return; } const dx = ev.clientX - G.x, dy = ev.clientY - G.y;
  if (!G.box) { if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { swG = null; return; } if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.3) return; G.x += dx > 0 ? 10 : -10; if (!swStart(G, dx)) { swG = null; return; } }
  swMove(G, ev.clientX - G.x);
});
['pointerup', 'pointercancel'].forEach(k => document.addEventListener(k, ev => { const G = swG; if (!G || ev.pointerId !== G.id) return; swG = null; if (G.box && G.box.isConnected) swEnd(G, k === 'pointerup'); }));
/* le clic qui suit un geste, ou qui referme le panneau, n'ouvre rien */
document.addEventListener('click', ev => { if (swEat && ev.isTrusted && !(ev.target.closest && ev.target.closest('.glz'))) { swEat = false; ev.preventDefault(); ev.stopPropagation(); } }, true);
const swDone = (n, msg) => { n.settings.swipe = 1; commit(n, msg); return true; };
/* actions de cet écran (data-a) */
Object.assign(A, {
  swPass: v => {
    const e = E.opFind(S, T(), v), t = T(); if (!e) return;
    if (e.kind === 'paie') { A.openUpdate(); S.settings.swipe = 1; save(); const f = ui.form; if (e.i > t) f.passed[v] = true; else f.late[v] = false; f.hand[v] = true; return; }
    const c = hChain().pop(), gap = !cdOn() && c && c.l.i === t && c.prev && c.tot != null && !c.err && !c.rec && !c.gap ? c.tot : null, r = E.opPass(S, t, v, Date.now(), gap); if (!r) return;
    return swDone(r.n, e.label + (r.how === 'seen' ? ' : déjà dans votre solde du jour' : ' : compté aujourd\'hui'));
  },
  swUn: v => { const e = E.opFind(S, T(), v), n = E.opUnpass(S, T(), v); if (!n) return; return swDone(n, e.label + ' : pas encore'); },
  swLater: v => { const k = v.lastIndexOf('|'), id = v.slice(0, k), i = Number(v.slice(k + 1)), e = E.opFind(S, T(), id), n = E.opLater(S, T(), id, i); if (!n) return; return swDone(n, e.label.replace(' (date supposée)', '') + ' : ' + dmw(i)); },
  swDate: v => { A.editOp(v); setTimeout(() => { const d = document.getElementById('f-date'); if (d) try { d.showPicker(); } catch (e) { d.focus(); } }, 90); }
});
