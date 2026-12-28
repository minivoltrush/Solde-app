/* Aide · moteur des guides pas à pas : entrée dans une étape, bulle et zone éclairée.
   ui.guide = { id, k : l'étape, from : la première étape montrée, lo : « Précédent » ne remonte pas avant, at : l'étape déjà installée (champ activé), say :
   ce qui manque, dit en rouge dans la bulle }.
   Une étape « use » laisse sa zone utilisable : on y écrit, on y touche ; tout le reste de l'écran attend. f : le champ qui prend le clavier ; done() : vrai
   quand le geste est fait, l'étape suivante s'ouvre d'elle-même ; tap : seul ce geste fait avancer (pas de « Suivant ») ; pick : choisir ceci d'un toucher fait
   avancer aussi (guidePick) ; nx() : ce que « Suivant » fait avant de passer à la suite ; y() : le texte de la bulle quand il dépend de vos chiffres ; ok : le mot
   du dernier bouton. ph : un long guide se compte en parties (st.p), pas en étapes ; later : le mot pour en sortir, au début ;
   doux : l'écran reste bien visible derrière.
   Dépend de : GUIDES (aide/guides.js), render. */
const guideSt = () => ui.guide && GUIDES[ui.guide.id].steps[ui.guide.k];
function guideEnter(k) { const G = GUIDES[ui.guide.id], st = G.steps[k]; ui.guide.k = k; ui.guide.say = ''; if (st && st.prep) st.prep(); }
/* ouvre un guide à l'étape from (0 : tout le guide) */
function guideOpen(id, from) { ui.coach = null; ui.guide = { id, k: from || 0, from: from || 0, lo: from || 0, at: -1, say: '' }; if (!S.settings.gd || !S.settings.gd[id]) if (GUIDES[id].first) { S.settings.gd = Object.assign({}, S.settings.gd, { [id]: 1 }); save(); } }
/* la première fois qu'on crée ceci : le guide part tout seul, sur la feuille qui vient de s'ouvrir ; ensuite il reste dans l'Aide */
function guideFirst(id) { if (ui.guide || (S.settings.gd || {})[id]) return; const k = GUIDES[id].steps.findIndex(x => x.first); guideOpen(id, k); guideEnter(k); }
/* un enregistrement refusé pendant un guide : retour à l'étape du champ id, qui dit ce qui manque */
function guideMiss(id, say) { const k = ui.guide ? GUIDES[ui.guide.id].steps.findIndex(x => x.f === '#' + id || x.id === id) : -1; if (k < 0) return false; guideEnter(k); ui.guide.say = say; ui.guide.at = -1; return true; }
/* la hauteur visible au-dessus du clavier : Android le pose par-dessus la page (--kb), un navigateur réduit la vue */
const guideVh = () => { const c = getComputedStyle(document.documentElement), px = k => parseFloat(c.getPropertyValue(k)) || 0; return Math.min(window.visualViewport ? window.visualViewport.height : innerHeight, innerHeight - px('--kb') - px('--cb')); };
/* un exemple ou un jour touché pendant l'étape qui l'attend : on passe à la suite */
function guidePick(k) { const st = guideSt(); if (st && st.pick === k) A.guideNext(); }
function guideShow() {
  let el = document.getElementById('gcoach');
  if (!ui.guide || !S) { if (el) el.remove(); return; }
  const G = GUIDES[ui.guide.id], st = G.steps[ui.guide.k], go = () => { if (ui.guide.k + 1 < G.steps.length) guideEnter(ui.guide.k + 1); else { if (G.end) G.end(); ui.flash = ui.guide.seen ? '' : 'Rien à montrer ici pour l\'instant : ajoutez d\'abord quelques données.'; ui.guide = null; } render(); };
  const target = st && gq(st.s), over = st && st.done && st.done();
  if (!target || over) { if (el) el.remove(); const k = ui.guide.k; setTimeout(() => { if (ui.guide && ui.guide.k === k) go(); }, 0); return; }
  ui.guide.seen = true;
  const a = document.activeElement; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && !(st.use && target.contains(a))) a.blur();
  if (!el) { el = document.createElement('div'); el.id = 'gcoach'; document.body.appendChild(el); }
  el.className = [st.use && 'use', G.doux && 'doux'].filter(Boolean).join(' ');
  const tall = target.getBoundingClientRect().height > innerHeight * 0.42;
  target.scrollIntoView({ block: tall ? 'start' : 'center', behavior: 'instant' });
  const n = G.steps.length, k = ui.guide.k, o = ui.guide.from, last = k === n - 1, anim = !!document.querySelector('.sheet.enter');
  /* une fiche qui vient de s'ouvrir glisse encore : on mesure après son animation */
  setTimeout(() => requestAnimationFrame(() => {
    if (!ui.guide || ui.guide.k !== k || !document.body.contains(target)) return;
    const fresh = ui.guide.at !== k; ui.guide.at = k;
    el.innerHTML = `<div class="hole"></div>${st.use ? '<i class="gb"></i>'.repeat(4) : ''}
<div class="tip glass${fresh ? '' : ' still'}" role="dialog" aria-live="polite"><div style="display:flex;justify-content:space-between;align-items:center"><span class="mut" style="font-size:12px">${G.ph ? esc(G.ph[st.p]) + ` · ${st.p + 1} sur ${G.ph.length}` : esc(G.t) + ` · ${k + 1 - o} sur ${n - o}`}</span><span class="g-dots">${(G.ph || G.steps.slice(o)).map((_, j) => `<i class="${j === (G.ph ? st.p : k - o) ? 'on' : ''}"></i>`).join('')}</span></div><div style="font-size:17px;font-weight:700;margin:4px 0">${esc(st.t)}</div>${ui.guide.say ? `<div class="warn" style="font-size:14px">${esc(ui.guide.say)}</div>` : `<div style="font-size:14px;line-height:1.45">${esc(st.y ? st.y() : st.x)}</div>`}
<div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px"><button class="link" data-a="guideEnd"${G.ph && last ? ' style="visibility:hidden"' : ''}>${last ? 'Fermer' : G.later && st.p < G.ph.length - 1 ? G.later : 'Quitter'}</button><span style="display:flex;gap:8px">${k > ui.guide.lo ? '<button class="btn" data-a="guidePrev">Précédent</button>' : ''}${st.tap ? '' : `<button class="btn pri" data-a="guideNext">${last ? st.ok || 'Terminer' : 'Suivant'}</button>`}</span></div></div>`;
    guidePlace();
    const f = fresh && st.f ? document.querySelector(st.f) : null; if (f && document.activeElement !== f) f.focus({ preventScroll: true });
  }), anim ? 400 : 0);
}
/* la zone éclairée et la bulle à leur place ; rappelé quand la zone bouge (la feuille grandit à la frappe, le clavier s'ouvre) */
function guidePlace() {
  const el = document.getElementById('gcoach'), st = guideSt(), target = st && gq(st.s), tip = el && el.querySelector('.tip'), hole = el && el.querySelector('.hole'); if (!target || !tip) return;
  /* élément haut : on le cale en haut, on n'éclaire que la partie visible au-dessus de la bulle, placée en bas */
  const r = target.getBoundingClientRect(), pad = 6, TIP = st.use ? tip.offsetHeight + 12 : 236, vh = guideVh();
  const top = Math.max(8, r.top - pad), big = r.height + pad * 2 > vh - TIP - 40;
  const h = big ? Math.max(60, vh - TIP - 24 - top) : Math.min(vh - 16, r.height + pad * 2), below = !big && (st.use ? vh - top - h >= TIP + 12 : r.top + r.height / 2 < vh / 2);
  tip.style.cssText = big ? 'bottom:' + (innerHeight - vh + 16) + 'px' : below ? 'top:' + Math.min(top + h + 12, vh - TIP) + 'px' : 'bottom:' + Math.max(innerHeight - top + 12, 16) + 'px';
  const L = r.left - pad, W = r.width + pad * 2; hole.style.cssText = `left:${L}px;top:${top}px;width:${W}px;height:${h}px`;
  /* autour de la zone utilisable, quatre bandes arrêtent les touchers */
  const B = [`left:0;right:0;top:0;height:${top}px`, `left:0;right:0;top:${top + h}px;bottom:0`, `left:0;width:${Math.max(0, L)}px;top:${top}px;height:${h}px`, `left:${L + W}px;right:0;top:${top}px;height:${h}px`]; el.querySelectorAll('.gb').forEach((b, j) => { b.style.cssText = B[j]; });
}
/* la même étape, revue après un changement de hauteur ou une frappe : son champ garde le clavier */
function guideAgain() { const st = guideSt(), target = st && gq(st.s); if (!target || !document.getElementById('gcoach')) return; if (st.use) target.scrollIntoView({ block: 'center', behavior: 'instant' }); guidePlace(); }
(window.visualViewport || window).addEventListener('resize', () => { if (ui.guide) { if ((guideSt() || {}).use) guideAgain(); else guideShow(); } });
document.addEventListener('input', () => { if ((guideSt() || {}).use) requestAnimationFrame(guidePlace); });
/* « Entrée » au clavier vaut « Suivant » ; quand un geste est attendu, elle ne fait rien */
document.addEventListener('keydown', ev => { const st = ev.key === 'Enter' && guideSt(); if (!st || !st.use || ev.target.tagName !== 'INPUT') return; ev.preventDefault(); if (!st.tap) { A.guideNext(); render(); } });
/* actions de cet écran (data-a) */
Object.assign(A, {
  guideStart: v => { if (!GUIDES[v]) return; guideOpen(v, 0); GUIDES[v].go(); guideEnter(0); },
  guideNext: () => { const G = GUIDES[ui.guide.id], st = guideSt(); if (st && st.nx) st.nx(); if (ui.guide.k + 1 >= G.steps.length) return A.guideEnd(); guideEnter(ui.guide.k + 1); },
  guidePrev: () => { let k = ui.guide.k - 1; const G = GUIDES[ui.guide.id], lo = ui.guide.lo; while (k > lo && !gq(G.steps[k].s) && !G.steps[k].prep) k--; guideEnter(Math.max(lo, k)); },
  guideEnd: () => { const G = ui.guide && GUIDES[ui.guide.id]; if (G && G.end) G.end(); ui.guide = null; }
});
