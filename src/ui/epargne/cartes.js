/* Épargne · après les projets : ce qui n'est pas un livret (un bien ou une dette, une location, une voiture), en petites cartes côte à côte, puis la liste
   des biens et des dettes.
   Dépend de : bdCard, bdSection (biens.js), loCard (locations/), caCard (voiture/), RA_SIL (budget/raccourcis.js).
   Une carte : { a, v : l'action et sa valeur, sil : son dessin, n : son nom dans le titre, t et s : titre et ligne courts, lt et ls : les mêmes en long,
   pour une carte seule, on : déjà remplie, big : son chiffre, down : il est négatif } ; t à ls sont déjà échappés.
   Règle : vide, le dessin est au trait et la carte invite ; remplie, il est plein et la carte donne son chiffre. Une option coupée n'a pas de carte. */
function axSil(k, on) {
  const [d, holes] = RA_SIL[k];
  return `<svg viewBox="-1 0 50 45" aria-hidden="true"><path d="${d}" fill="${on ? '#2236D9' : '#EEF0FD'}" stroke="#2236D9" stroke-width="1.6" stroke-linejoin="round"/><g fill="#fff" stroke="#2236D9" stroke-width="${on ? 0 : 1.2}">${holes}</g>${k === 'car' ? [12, 35].map(x => `<circle cx="${x}" cy="37" r="5.4" fill="#101114" stroke="#fff" stroke-width="1.8"/><circle cx="${x}" cy="37" r="1.6" fill="#fff"/>`).join('') : ''}</svg>`;
}
function axSection() {
  const C = [bdCard(), loCard(), caCard()].filter(Boolean), one = C.length === 1, N = C.map(c => c.n), h = N.length === 2 ? N.join(' et ') : N.join(', ');
  const big = c => c.big ? `<strong class="num${c.down ? ' down' : ''}">${c.big}</strong>` : '';
  const card = c => one ? `<button class="ax-c ax-1" data-a="${c.a}" data-v="${esc(c.v)}">${axSil(c.sil, c.on)}<span class="grow"><b>${c.lt}</b><span>${c.ls}</span></span>${c.big ? `<span class="ax-v">${big(c)}<span>${c.s}</span></span>` : ''}<i aria-hidden="true">›</i></button>`
    : `<button class="ax-c" data-a="${c.a}" data-v="${esc(c.v)}"${c.on ? '' : ` aria-label="${c.lt} ${c.ls}"`}>${axSil(c.sil, c.on)}<b>${c.t}</b>${big(c)}<span>${c.s}</span></button>`;
  return (C.length ? `<section class="ax">${one ? '' : `<h2>${h[0].toUpperCase() + h.slice(1)}</h2>`}<div class="ax-g" style="grid-template-columns:repeat(${C.length},minmax(0,1fr))">${C.map(card).join('')}</div></section>` : '') + bdSection();
}
