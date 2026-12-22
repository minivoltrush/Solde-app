/* Socle · les briques des écrans d'analyse : ligne dépliable (fold), tableau de chiffres (numTable), info-bulle (info).
   Dépend de : ui, esc. Utilisé par le bilan du cycle, les fins de cycle, les fonctions optionnelles.
   Règle : replié, un écran se lit d'un coup d'œil (un sujet, un chiffre) ; déplié, il est complet (phrase, graphique, tableau). */
/* fold('bl-j', 'Le quotidien', '14,20 €', 'prévu 12,00 €', corps) : l'état reste le temps de la session (ui.fold) */
const foldOn = id => !!(ui.fold || {})[id];
function fold(id, title, val, sub, body, col) {
  const on = foldOn(id);
  return `<section class="fo${on ? ' on' : ''}"><button class="fo-h" data-a="fold" data-v="${id}" aria-expanded="${on}"><span class="fo-t">${title}${sub ? `<span class="sub">${sub}</span>` : ''}</span><span class="fo-v ${col || ''}">${val}</span><i class="fo-c" aria-hidden="true"></i></button>${on ? `<div class="fo-b">${typeof body === 'function' ? body() : body}</div>` : ''}</section>`;
}
/* titre d'une suite de lignes dépliables, avec « Tout déplier » */
function foldHead(title, ids) { const all = ids.every(foldOn); return `<div class="fo-top"><span class="bl-h" style="margin:0">${title}</span>${ids.length > 1 ? `<button class="link" data-a="foldAll" data-v="${ids.join(',')}" data-k="${all ? '' : '1'}">${all ? 'Tout replier' : 'Tout déplier'}</button>` : ''}</div>`; }
/* tableau de chiffres : première colonne à gauche, les autres à droite ; une ligne { c: [...], a, v } se touche ; cellules déjà échappées */
function numTable(cols, rows, tot) {
  const tr = (r, cl) => { const c = r.c || r; return `<tr${r.a ? ` class="go" data-a="${r.a}" data-v="${r.v}" role="button" tabindex="0"` : cl ? ` class="${cl}"` : ''}>${c.map(x => `<td>${x}</td>`).join('')}</tr>`; };
  return `<table class="nt"><thead><tr>${cols.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.map(r => tr(r)).join('')}${tot ? tr(tot, 'tot') : ''}</tbody></table>`;
}
/* Info-bulle : un « i » discret ; la bulle se pose près de lui, au-dessus de tout, et part au toucher suivant ou au défilement. Texte simple. */
const info = txt => `<button class="ib" type="button" data-a="info" data-v="${esc(txt)}" aria-label="En savoir plus">i</button>`;
let infoEl = null, infoFor = null;
function infoOff() { if (infoEl) { infoEl.remove(); infoEl = null; } }
document.addEventListener('pointerdown', ev => { infoFor = infoEl && ev.target.closest && ev.target.closest('.ib') === infoEl.from ? infoEl.from : null; infoOff(); }, true);
window.addEventListener('scroll', infoOff, { passive: true, capture: true });
/* actions communes (data-a) */
Object.assign(A, {
  fold: v => { ui.fold = Object.assign({}, ui.fold, { [v]: !foldOn(v) }); },
  foldAll: (v, el) => { const on = !!el.dataset.k; ui.fold = Object.assign({}, ui.fold); v.split(',').forEach(k => { ui.fold[k] = on; }); },
  info: (v, el) => {
    if (infoFor === el) { infoFor = null; return true; } infoOff();
    const b = document.createElement('div'), r = el.getBoundingClientRect(), W = document.documentElement.clientWidth; b.className = 'ib-b'; b.setAttribute('role', 'tooltip'); b.textContent = v; document.body.appendChild(b); b.from = el; infoEl = b;
    const w = b.offsetWidth, h = b.offsetHeight, x = Math.max(12, Math.min(W - w - 12, r.left + r.width / 2 - w / 2)), up = r.top - h - 10 > 8; b.style.left = x + 'px'; b.style.top = (up ? r.top - h - 10 : r.bottom + 10) + 'px'; b.classList.add(up ? 'up' : 'dn'); b.style.setProperty('--ax', (r.left + r.width / 2 - x) + 'px'); return true;
  }
});
