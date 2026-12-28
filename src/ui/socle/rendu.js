/* Socle · rendu : render() redessine tout l'écran depuis S et ui, rangées défilantes, icônes des réglages.
   Dépend de : écrans de chaque domaine (home, budget, savings, invest, settings, onboarding), sheetHTML, guides et visite, navSee (navigation.js).
   Règle : l'écran est une fonction de S et ui ; render() vide le mémo de l'historique avant de dessiner. */
/* rangée de périodes défilante : la période choisie est amenée à l'écran, des fondus et une flèche montrent qu'on peut faire glisser */
function segsFix() {
  /* pastilles défilantes simples (modèles d'un projet) : la choisie, ramenée au milieu à chaque dessin */
  document.querySelectorAll('.tr-chs, .hy').forEach(x => { const on = x.querySelector('.on'); if (on) x.scrollLeft = Math.max(0, on.offsetLeft - x.offsetLeft - (x.clientWidth - on.offsetWidth) / 2); });
  document.querySelectorAll('.segs-wrap').forEach(w => { const x = w.querySelector('.segs-x'); if (!x) return; const on = x.querySelector('.seg.on');
    if (on && !x._init) { x.scrollLeft = Math.max(0, on.offsetLeft - (x.clientWidth - on.offsetWidth) / 2); }
    const upd = () => { w.classList.toggle('more-l', x.scrollLeft > 4); w.classList.toggle('more-r', x.scrollLeft + x.clientWidth < x.scrollWidth - 4); };
    if (!x._init) { x._init = true; x.addEventListener('scroll', upd, { passive: true }); } upd(); });
}
function render() {
  HX.clear(); wiMm = null; if (S) netClean();
  if (S && !auditBal) auditBal = audSnap();
  document.documentElement.classList.toggle('oled', !!(S && S.settings && S.settings.oled)); document.documentElement.classList.toggle('demo', demo);
  { const L = (() => { try { return liveState(); } catch (e) { return null; } })(), R = document.documentElement.style; ui.live = L; if (L) { R.setProperty('--cyc', L.col); R.setProperty('--cyc2', L.col2); } else { R.removeProperty('--cyc'); R.removeProperty('--cyc2'); } }
  const app = $('#app'), f = document.activeElement, fid = f && f !== document.body && app.contains(f) && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName) ? (f.id ? '#' + CSS.escape(f.id) : f.dataset.in ? `[data-in="${CSS.escape(f.dataset.in)}"][data-v="${CSS.escape(f.dataset.v || '')}"]${f.dataset.k ? `[data-k="${CSS.escape(f.dataset.k)}"]` : ''}` : '') : f && f.id ? '#' + CSS.escape(f.id) : '', pos = f && f.selectionStart, pos2 = f && f.selectionEnd; /* le champ en cours de saisie garde le curseur et la sélection, avec ou sans id */
  const sh = document.querySelector('.sheet'), top = sh ? sh.scrollTop : 0;
  if (!S) app.innerHTML = onboarding() + sheetHTML();
  else if (netAsk()) { app.innerHTML = netGate() + (demo ? demoBand() : ''); return; } /* rien ne part, et rien ne s'ouvre, avant le choix (acces-internet.js) */
  else {
    navSee(); const page = { home, budget, savings, invest, settings }[ui.tab](), tabs = Object.entries(TABS), on = navTab(), k = tabs.findIndex(t => t[0] === on);
    app.innerHTML = page +
      (ui.flash && !ui.sheet ? `<div class="flash glass" role="status"><span class="grow" style="font-size:13px;font-weight:600;display:flex;gap:7px;align-items:center">${ui.flash.startsWith('AI:') ? aiIco(18).replace('currentColor', '#C96442') + esc(ui.flash.slice(3)) : esc(ui.flash)}</span>${prev ? '<button class="btn pri" data-a="undo">Annuler</button>' : ''}<button class="btn" data-a="noflash" aria-label="Fermer">×</button></div>` : '') +
      `<nav class="tabs" aria-label="Navigation"><div class="bar glass"><div class="pill" style="transform:translateX(${k * 100}%)"></div>${tabs.map(([id, l]) => `<button class="tab" data-a="tab" data-v="${id}" aria-current="${on === id ? 'page' : 'false'}">${l}</button>`).join('')}</div>${ui.tab === 'budget' || (ui.tab === 'home' && (!ui.view || ui.view === 'carte')) ? cdW('<button class="fab glass" data-a="newExtra" aria-label="Ajouter une opération exceptionnelle">+</button>', '<button class="fab glass" data-a="buyNew" aria-label="Noter un achat">+</button>') : ui.tab === 'invest' ? !netOk('cours') ? '' : '<button class="fab glass" data-a="bourseAdd" aria-label="Ajouter un ordre, une ligne ou un compte">+</button>' : ui.tab === 'savings' && !ui.bd && !ui.view ? '<button class="fab glass" data-a="newSaving" aria-label="Ajouter un livret">+</button>' : ''}</nav>` + sheetHTML();
  }
  if (S) { app.insertAdjacentHTML('beforeend', (demo ? demoBand() : '') + wizHTML() + pwHTML() + avHTML() + bgHTML() + bwHTML() + pickerHTML()); ui.wizSeen = !!(ui.wiz || ui.pw || ui.av || ui.bg || ui.bw); if (ui.picker) pickFilter(); }
  const s2 = document.querySelector('.sheet'); if (s2 && top) s2.scrollTop = top;
  coach(); guideShow();
  const auto = !ui.guide && document.querySelector('.sheet.enter [data-auto]'); if (auto) setTimeout(() => auto.focus(), 60); /* pas de clavier pendant un guide */
  try { segsFix(); } catch (e) {}
  try { msPaint(); } catch (e) {}
  try { carFix(); } catch (e) {}
  if (ui.navY != null) { const y = ui.navY; ui.navY = null; window.scrollTo(0, y); }
  if (fid) { const el = document.querySelector(fid); if (el) { ui.refocus = true; el.focus({ preventScroll: true }); ui.refocus = false; try { if (pos != null && el.setSelectionRange) el.setSelectionRange(pos, pos2); } catch (e) {} } }
}
const icon = k => k === 'ai' && typeof claudeLogo === 'function' && claudeLogo() ? `<img class="ico" src="${claudeLogo()}" alt="" aria-hidden="true" style="object-fit:cover;background:#fff;box-shadow:0 0 0 1px #E3E4E8">` : `<span class="ico" style="background:${ICOL[k]}" aria-hidden="true"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[k]}</svg></span>`;
