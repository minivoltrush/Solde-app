/* Aide · moteur des guides pas à pas : entrée dans une étape, bulle et zone éclairée.
   Dépend de : GUIDES (aide/guides.js), render. */
function guideEnter(k) { const G = GUIDES[ui.guide.id], st = G.steps[k]; ui.guide.k = k; if (st && st.prep) st.prep(); }
function guideShow() {
  let el = document.getElementById('gcoach');
  if (!ui.guide || !S) { if (el) el.remove(); return; }
  const G = GUIDES[ui.guide.id], st = G.steps[ui.guide.k], target = st && gq(st.s);
  if (!target) { if (el) el.remove(); setTimeout(() => { if (!ui.guide) return; if (ui.guide.k + 1 < G.steps.length) guideEnter(ui.guide.k + 1); else { if (G.end) G.end(); ui.flash = ui.guide.seen ? '' : 'Rien à montrer ici pour l\'instant : ajoutez d\'abord quelques données.'; ui.guide = null; } render(); }, 0); return; }
  ui.guide.seen = true;
  if (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) document.activeElement.blur();
  if (!el) { el = document.createElement('div'); el.id = 'gcoach'; document.body.appendChild(el); }
  const tall = target.getBoundingClientRect().height > innerHeight * 0.42;
  target.scrollIntoView({ block: tall ? 'start' : 'center', behavior: 'instant' });
  const n = G.steps.length, k = ui.guide.k, last = k === n - 1, anim = !!document.querySelector('.sheet.enter');
  /* une fiche qui vient de s'ouvrir glisse encore : on mesure après son animation */
  setTimeout(() => requestAnimationFrame(() => {
    if (!ui.guide || ui.guide.k !== k || !document.body.contains(target)) return;
    /* élément haut : on le cale en haut, on n'éclaire que la partie visible au-dessus de la bulle, placée en bas */
    const r = target.getBoundingClientRect(), pad = 6, TIP = 236, vh = window.visualViewport ? window.visualViewport.height : innerHeight;
    const top = Math.max(8, r.top - pad), big = r.height + pad * 2 > vh - TIP - 40;
    const h = big ? Math.max(60, vh - TIP - 24 - top) : Math.min(vh - 16, r.height + pad * 2), below = !big && r.top + r.height / 2 < vh / 2;
    const pos = big ? 'bottom:16px' : below ? 'top:' + Math.min(top + h + 12, vh - TIP) + 'px' : 'bottom:' + Math.max(innerHeight - top + 12, 16) + 'px';
    el.innerHTML = `<div class="hole" style="left:${r.left - pad}px;top:${top}px;width:${r.width + pad * 2}px;height:${h}px"></div>
<div class="tip glass" role="dialog" aria-live="polite" style="${pos}"><div style="display:flex;justify-content:space-between;align-items:center"><span class="mut" style="font-size:12px">${esc(G.t)} · ${k + 1} sur ${n}</span><span class="g-dots">${G.steps.map((_, j) => `<i class="${j === k ? 'on' : ''}"></i>`).join('')}</span></div><div style="font-size:17px;font-weight:700;margin:4px 0">${esc(st.t)}</div><div style="font-size:14px;line-height:1.45">${esc(st.x)}</div>
<div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px"><button class="link" data-a="guideEnd">${last ? 'Fermer' : 'Quitter'}</button><span style="display:flex;gap:8px">${k ? '<button class="btn" data-a="guidePrev">Précédent</button>' : ''}<button class="btn pri" data-a="guideNext">${last ? 'Terminer' : 'Suivant'}</button></span></div></div>`;
  }), anim ? 400 : 0);
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  guideStart: v => { if (!GUIDES[v]) return; ui.coach = null; ui.guide = { id: v, k: 0 }; GUIDES[v].go(); guideEnter(0); },
  guideNext: () => { const G = GUIDES[ui.guide.id]; if (ui.guide.k + 1 >= G.steps.length) return A.guideEnd(); guideEnter(ui.guide.k + 1); },
  guidePrev: () => { let k = ui.guide.k - 1; const G = GUIDES[ui.guide.id]; while (k > 0 && !gq(G.steps[k].s) && !G.steps[k].prep) k--; guideEnter(Math.max(0, k)); },
  guideEnd: () => { const G = ui.guide && GUIDES[ui.guide.id]; if (G && G.end) G.end(); ui.guide = null; }
});
