/* Socle · graphiques lisibles au doigt (scrubChart, scrubWrap) et leurs écouteurs.
   Dépend de : ui, formats. Utilisé par Épargne, Bourse, Historique, Patrimoine, la semaine.
   Option ms (SC[id].ms) : la courbe se mesure entre deux jours d'un appui long (mesure.js) ; data-ax : la ligne des dates, cachée pendant la mesure. */
/* Courbe avec échelle discrète et lecture au doigt : glisser sur la courbe affiche la date et la valeur. Montants masqués : pas d'échelle en
   euros, et la bulle ne garde que les pourcentages. */
const SC = {};
function niceStep(r) { const e = Math.pow(10, Math.floor(Math.log10(r || 1))), f = r / e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e; }
/* o.rel : courbe en %, chaque point rapporté à sa référence (p.b s'il existe, sinon le premier point) par E.relPct ; ligne 0 % = la référence.
   Les valeurs d'origine restent dans ov et ob pour la bulle. */
function scrubChart(id, P, o) {
  o = o || {};
  if (o.rel) { const u0 = o.unit || '€', b0 = P[0].v; P = P.map(p => { const b = p.b != null ? p.b : b0; return { t: p.t, v: E.relPct(p.v, b), b: 0, ov: p.v, ob: b }; }); o = Object.assign({}, o, { unit: '%', u0, up: o.up != null ? o.up : P[P.length - 1].v >= 0 }); } const H = o.H || 150, W = 340, padT = 8, padB = 6, vals = P.map(p => p.v).concat(P.filter(p => p.b != null).map(p => p.b));
  let mn = Math.min(...vals), mx = Math.max(...vals); if (mx === mn) { mx += 1; mn -= 1; }
  const step = niceStep((mx - mn) / 3), ticks = []; for (let t = Math.ceil(mn / step) * step; t <= mx + 1e-9; t += step) ticks.push(t);
  const Y = v => padT + (1 - (v - mn) / (mx - mn)) * (H - padT - padB), X = k => k / (P.length - 1) * W;
  const path = P.map((p, k) => (k ? 'L' : 'M') + X(k).toFixed(1) + ' ' + Y(p.v).toFixed(1)).join(''), bp = P.some(p => p.b != null) ? P.map((p, k) => (k ? 'L' : 'M') + X(k).toFixed(1) + ' ' + Y(p.b).toFixed(1)).join('') : '';
  const up = o.up != null ? o.up : P[P.length - 1].v >= P[0].v, col = up ? '#0F7A36' : '#C8261B', unit = o.unit || '€';
  const ax = v => (Math.abs(step) >= 1 ? (Math.round(v) || 0).toLocaleString('fr-FR') : num(v)) + (unit === '€' ? ' €' : unit === '%' ? ' %' : '');
  SC[id] = { P, unit, Y, H, mn, mx, col, bl: o.bl || 'versé', u0: o.u0, ms: o.ms };
  const mid = P[Math.floor((P.length - 1) / 2)], dl = i => dm(i) + (P[P.length - 1].t - P[0].t > 300 ? ' ' + String(E.parts(i).y).slice(2) : '');
  return `<div class="scrub" data-sc="${id}" style="position:relative;touch-action:pan-y;user-select:none;-webkit-user-select:none;margin-top:6px">
<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:${H}px;display:block;overflow:visible" role="img" aria-label="${esc(o.label || 'Évolution')}">${ticks.map(t => `<line x1="0" x2="${W}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}" stroke="#E3E4E8" stroke-width="1" stroke-dasharray="3 4" vector-effect="non-scaling-stroke"/>`).join('')}<path d="${path}V${H}H0Z" fill="${col}" fill-opacity=".09"/><path d="${path}" fill="none" stroke="${col}" stroke-width="2" vector-effect="non-scaling-stroke"/>${bp ? `<path d="${bp}" fill="none" stroke="#575A63" stroke-width="1.5" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>` : ''}</svg>
${(unit === '€' && S.settings.hidden ? [] : ticks).map(t => `<span aria-hidden="true" style="position:absolute;right:0;top:${(Y(t) - 15).toFixed(0)}px;font-size:10.5px;color:#9A9CA3;background:#FDFDFCcc;padding:0 2px;border-radius:3px">${ax(t)}</span>`).join('')}
<i class="sc-line" style="position:absolute;top:0;bottom:0;width:1.5px;background:#101114;display:none;pointer-events:none"></i><i class="sc-dot" style="position:absolute;width:11px;height:11px;border-radius:50%;background:#fff;border:2.5px solid ${col};display:none;pointer-events:none;transform:translate(-50%,-50%)"></i>
<div class="sc-tip" style="position:absolute;top:-6px;display:none;pointer-events:none;background:#101114;color:#fff;border-radius:10px;padding:5px 9px;font-size:12.5px;line-height:1.25;white-space:nowrap;transform:translate(-50%,-100%);z-index:2"></div>
</div><div class="mut" data-ax="${id}" style="display:flex;justify-content:space-between;font-size:11px;margin-top:3px"><span>${dl(P[0].t)}</span><span>${dl(mid.t)}</span><span>${dl(P[P.length - 1].t)}</span></div>`;
}
/* Couche de lecture au doigt réutilisable : P = points ({t, v}), o.Y = position verticale du point (px), o.fx = abscisse (0-1) si les points ne sont pas réguliers,
   o.tip = contenu de la bulle, o.panel = id d'un bloc à mettre à jour à la place de la bulle (o.rest : son contenu au repos, sinon le dernier point) */
function scrubWrap(id, inner, P, o) {
  SC[id] = Object.assign({ P, unit: '€', bl: 'versé' }, o);
  return `<div class="scrub" data-sc="${id}" style="position:relative;touch-action:pan-y;user-select:none;-webkit-user-select:none">${inner}<i class="sc-line" style="position:absolute;top:0;bottom:0;width:1.5px;background:#101114;display:none;pointer-events:none"></i>${o.Y ? `<i class="sc-dot" style="position:absolute;width:11px;height:11px;border-radius:50%;background:#fff;border:2.5px solid ${o.col || '#101114'};display:none;pointer-events:none;transform:translate(-50%,-50%)"></i>` : ''}${o.panel ? '' : '<div class="sc-tip" style="position:absolute;top:-6px;display:none;pointer-events:none;background:#101114;color:#fff;border-radius:10px;padding:5px 9px;font-size:12.5px;line-height:1.25;white-space:nowrap;transform:translate(-50%,-100%);z-index:2"></div>'}</div>`;
}
/* le point de la courbe sous le doigt */
function scrubK(el, C, clientX) {
  const r = el.getBoundingClientRect(), f = Math.max(0, Math.min(1, (clientX - r.left) / r.width)), n = C.P.length;
  let k = Math.round(f * (n - 1)); if (C.fx) { let best = 1e9; for (let j = 0; j < n; j++) { const dd = Math.abs(C.fx(j) - f); if (dd < best) { best = dd; k = j; } } } return k;
}
function scrubAt(el, clientX) {
  const C = SC[el.dataset.sc]; if (!C) return; const r = el.getBoundingClientRect(), n = C.P.length, k = scrubK(el, C, clientX);
  const p = C.P[k], x = (C.fx ? C.fx(k) : k / (n - 1)) * r.width;
  if (navigator.vibrate && C.lastK != null && C.lastK !== k && E.parts(C.P[C.lastK].t).m !== E.parts(p.t).m) try { navigator.vibrate(6); } catch (e) {}
  C.lastK = k; el.classList.add('on');
  const ln = el.querySelector('.sc-line'), dot = el.querySelector('.sc-dot'), tip = el.querySelector('.sc-tip'), v = C.unit === '€' ? money(Math.round(p.v * 100)) : num(p.v) + ' ' + C.unit;
  ln.style.display = 'block'; ln.style.left = x + 'px'; if (dot) { dot.style.display = 'block'; dot.style.left = x + 'px'; dot.style.top = C.Y(p.v, k) + 'px'; }
  if (C.panel) { const pn = document.getElementById(C.panel); if (pn) { pn.innerHTML = C.panelFn(k); pn.classList.add('on'); } return; }
  tip.style.display = 'block';
  if (C.tip) { tip.innerHTML = C.tip(p, k); tip.style.left = Math.max(tip.offsetWidth / 2, Math.min(r.width - tip.offsetWidth / 2, x)) + 'px'; return; }
  if (C.u0) { const fu = x => C.u0 === '€' ? money(Math.round(x * 100)) : num(x) + ' ' + C.u0; tip.innerHTML = `<strong>${p.v > 0 ? '+' : p.v < 0 ? '−' : ''}${num(Math.abs(p.v), 2)} %</strong> <span style="opacity:.7">vs ${C.bl}</span><br><span style="opacity:.75">${dm(p.t)} ${E.parts(p.t).y} · ${fu(p.ov)} · ${C.bl} ${fu(p.ob)}</span>`; tip.style.left = Math.max(tip.offsetWidth / 2, Math.min(r.width - tip.offsetWidth / 2, x)) + 'px'; return; }
  const ch = p.b != null ? (p.b ? (p.v / p.b - 1) * 100 : 0) : C.P[0].v ? (p.v / C.P[0].v - 1) * 100 : 0;
  tip.innerHTML = `<strong>${v}</strong> <span style="opacity:.7">${ch >= 0 ? '+' : '−'}${num(Math.abs(ch), 1)} %${p.b != null ? ' vs versé' : ''}</span><br><span style="opacity:.75">${dm(p.t)} ${E.parts(p.t).y}${p.b != null ? ' · ' + C.bl + ' ' + money(Math.round(p.b * 100)) : ''}</span>`;
  tip.style.left = Math.max(tip.offsetWidth / 2, Math.min(r.width - tip.offsetWidth / 2, x)) + 'px';
}
function scrubEnd(el) { el.classList.remove('on'); ['.sc-line', '.sc-dot', '.sc-tip'].forEach(c => { const n = el.querySelector(c); if (n) n.style.display = 'none'; }); const C = SC[el.dataset.sc]; if (C) { C.lastK = null; if (C.panel) { const pn = document.getElementById(C.panel); if (pn) { pn.innerHTML = C.rest ? C.rest() : C.panelFn(C.P.length - 1); pn.classList.remove('on'); } } } }
let scrubEl = null;
let scrubDown = null;
document.addEventListener('pointerdown', ev => { const el = ev.target.closest && ev.target.closest('.scrub'); if (!el || msDown(el, ev)) return; scrubEl = el; scrubDown = { t: Date.now(), x: ev.clientX }; scrubAt(el, ev.clientX); });
/* un affichage refait sous le doigt (des cours qui arrivent) : la lecture reprend sur la courbe neuve */
document.addEventListener('pointermove', ev => { if (msMove(ev)) return; if (scrubEl && !scrubEl.isConnected) scrubEl = msEl(scrubEl.dataset.sc); if (scrubEl) scrubAt(scrubEl, ev.clientX); else if (ev.pointerType === 'mouse') { const el = ev.target.closest && ev.target.closest('.scrub'); if (el) scrubAt(el, ev.clientX); } });
['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, ev => { if (msUp(t)) return; if (scrubEl) { const el = scrubEl, C = SC[el.dataset.sc]; scrubEl = null;
  /* toucher bref sans glisser : effacer la mesure affichée, sinon ouvrir le point touché */
  if (t === 'pointerup' && C && C.lastK != null && scrubDown && Date.now() - scrubDown.t < 350 && Math.abs(ev.clientX - scrubDown.x) < 10) { const k = C.lastK; if (msOf(el.dataset.sc)) { scrubEnd(el); ui.ms = null; render(); return; } if (C.onPick) { scrubEnd(el); C.onPick(k, ev.clientY - el.getBoundingClientRect().top); return; } }
  setTimeout(() => { if (scrubEl !== el && !msBusy()) scrubEnd(el); }, 1200); } }));
document.addEventListener('pointerout', ev => { if (ev.pointerType === 'mouse' && !scrubEl && !msBusy()) { const el = ev.target.closest && ev.target.closest('.scrub'); if (el && !el.contains(ev.relatedTarget)) scrubEnd(el); } });
/* Courbe redessinée sous les doigts (accueil, prévisionnel) : un doigt lit un jour, deux doigts posés dessus la font défiler, jour par jour.
   panChart(id, o) : l'élément porte ses jours extrêmes (data-x0, data-x1) ; o.draw() rend le contenu de son parent, o.pan/o.setPan le décalage
   (setPan borne et rend la valeur retenue), o.hov/o.setHov le jour lu. Les doigts sont suivis un à un ; tant que les deux ne sont pas levés,
   plus de lecture d'un jour. */
const PANC = {}, chFing = new Map(); let chPan = null;
const panChart = (id, o) => { PANC[id] = o; };
const chMid = () => { const X = [...chFing.values()]; return X.reduce((t, x) => t + x, 0) / X.length; };
const panAt = ev => { const el = ev.target.closest && ev.target.closest('#' + Object.keys(PANC).join(',#')); return el && el.id; };
const panDraw = id => { const c = document.getElementById(id); if (c) c.parentNode.innerHTML = PANC[id].draw(); };
function panRead(id, ev) {
  const c = document.getElementById(id); if (!c) return;
  const r = c.getBoundingClientRect(), x0 = Number(c.dataset.x0), x1 = Number(c.dataset.x1), i = Math.max(x0, Math.min(x1, Math.floor(x0 + (ev.clientX - r.left) / r.width * (x1 - x0 + 1))));
  if (i === PANC[id].hov()) return; PANC[id].setHov(i); panDraw(id);
}
function panTo() {
  const c = document.getElementById(chPan.id), o = PANC[chPan.id]; if (!c) return;
  const W0 = o.pan(); if (o.setPan(chPan.pan - Math.round((chMid() - chPan.x) / c.clientWidth * chPan.n)) !== W0) panDraw(chPan.id);
}
document.addEventListener('pointerdown', ev => {
  if (ev.isPrimary) { chFing.clear(); chPan = null; } const id = panAt(ev); if (!id) return; chFing.set(ev.pointerId, ev.clientX);
  if (chFing.size === 2) { const c = document.getElementById(id); PANC[id].setHov(null); chPan = { id, x: chMid(), pan: PANC[id].pan(), n: Number(c.dataset.x1) - Number(c.dataset.x0) + 1 }; panDraw(id); }
  else if (!chPan) panRead(id, ev);
});
document.addEventListener('pointermove', ev => {
  if (chFing.has(ev.pointerId)) chFing.set(ev.pointerId, ev.clientX);
  if (chPan) { if (chFing.size === 2) panTo(); return; }
  const id = panAt(ev); if (id) panRead(id, ev);
});
['pointerup', 'pointercancel'].forEach(k => document.addEventListener(k, ev => { chFing.delete(ev.pointerId); if (!chFing.size) chPan = null; }));
/* Pilule € / % d'une courbe : case data-ch (son cas dans la table CHG de l'écran), on = en % */
const unitPill = (ch, on, label) => `<label class="u-sw${on ? ' on' : ''}"><input type="checkbox" role="switch" data-ch="${ch}" aria-label="${label}" ${on ? 'checked' : ''}><i aria-hidden="true"></i><span${on ? '' : ' class="sel"'}>€</span><span${on ? ' class="sel"' : ''}>%</span></label>`;
