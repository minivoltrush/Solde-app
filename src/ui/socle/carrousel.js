/* Socle · carrousel de cartes : quand plusieurs cartes de fonctions se disputent la même place d'un écran, elles la partagent, d'un
   glissement de gauche à droite, avec des points dessous. Règle : une seule rangée par place, la carte la plus urgente ou temporaire
   d'abord (c'est l'appelant qui ordonne) ; une carte vide est écartée ; une seule carte reste une carte simple.
   La carte montrée est gardée par place (ui.car[clé]) et rétablie après chaque rendu (carFix, appelé par render).
   Utilisé par : Bourse (récap de la semaine, investissement programmé), Épargne (votre année, épargne programmée,
   argent qui dort), Patrimoine (votre année, en blocs), Chaque mois (cash flow, abonnements). */
const CAR_GAP = 12;
function carousel(key, slides) {
  const S2 = slides.filter(x => x && x[1]); if (S2.length < 2) return S2.length ? S2[0][1] : '';
  const k = Math.max(0, S2.findIndex(x => x[0] === (ui.car || {})[key]));
  return `<div class="car-b"><div class="car" data-car="${esc(key)}" data-ids="${S2.map(x => esc(x[0])).join(',')}" data-k="${k}">${S2.map(x => x[1]).join('')}</div><div class="car-dots" aria-hidden="true">${S2.map((x, j) => `<i${j === k ? ' class="on"' : ''}></i>`).join('')}</div></div>`;
}
function carFix() { document.querySelectorAll('.car').forEach(el => { el.scrollLeft = Number(el.dataset.k) * (el.clientWidth + CAR_GAP); }); }
document.addEventListener('scroll', e => {
  const el = e.target; if (!el.classList || !el.classList.contains('car')) return;
  const k = Math.round(el.scrollLeft / (el.clientWidth + CAR_GAP)), K = el.dataset.ids.split(','); if (!K[k] || String(k) === el.dataset.k) return;
  (ui.car = ui.car || {})[el.dataset.car] = K[k]; el.dataset.k = k; el.nextElementSibling.querySelectorAll('i').forEach((d, j) => d.classList.toggle('on', j === k));
}, { capture: true, passive: true });
