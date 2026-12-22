/* Solde : la mosaïque (rectangles dont la surface suit un montant). Pur, testé sous Node (test/mosaique.js).
   Sert à : ce que vous possédez vraiment (bourse/xray.js), les blocs du patrimoine (patrimoine/blocs.js), et sur téléphone « Votre année »
   (calc/annee.js). */
(function (root) {
/* Rectangles squarified (Bruls, Huizing, van Wijk) des valeurs V [{ id, v }], dans l'ordre donné, dans le rectangle (x, y, w, h) */
function squarify(V, x, y, w, h) {
  const out = [], items = V.filter(o => o.v > 0); let rest = items.reduce((s, o) => s + o.v, 0), i = 0;
  while (i < items.length && w > 1e-9 && h > 1e-9) {
    const scale = w * h / rest, side = Math.min(w, h);
    const worst = R => { const s = R.reduce((a, o) => a + o.v * scale, 0), mx = Math.max(...R.map(o => o.v * scale)), mn = Math.min(...R.map(o => o.v * scale)); return Math.max(side * side * mx / (s * s), s * s / (side * side * mn)); };
    let row = [items[i]], j = i + 1;
    while (j < items.length && worst(row.concat(items[j])) <= worst(row)) { row = row.concat(items[j]); j++; }
    const sum = row.reduce((a, o) => a + o.v, 0), thick = j >= items.length ? (w >= h ? w : h) : sum * scale / side;
    let off = 0;
    row.forEach((o, k) => { const len = k === row.length - 1 ? side - off : o.v * scale / thick; out.push(w >= h ? { id: o.id, x, y: y + off, w: thick, h: len } : { id: o.id, x: x + off, y, w: len, h: thick }); off += len; });
    if (w >= h) { x += thick; w -= thick; } else { y += thick; h -= thick; }
    rest -= sum; i = j;
  }
  return out;
}
/* Les blocs d'aujourd'hui : L = [{ id, g, v }] rangés par famille g, de la plus grosse à la plus petite, puis par montant ; ar, largeur /
   hauteur de la boîte. Rend tot (les montants positifs : une somme nulle ou à découvert n'a pas de surface), groups [{ id, v }] et
   rects [{ id, g, v, p, x, y, w, h }] : p en % du total, positions en fractions de la boîte (0 à 1).
   min (facultatif) : le plus petit côté lisible, en fraction de la hauteur ; un montant trop petit pour lui n'a pas de bloc, il part dans
   small [{ id, g, v, p }], le plus petit d'abord écarté, et la place est refaite sans lui. Total et familles le comptent toujours. */
function blocks(L, ar, min) {
  const P = L.filter(o => o.v > 0), tot = P.reduce((s, o) => s + o.v, 0), small = [];
  const fam = Q => { const by = {}; Q.forEach(o => { (by[o.g] = by[o.g] || []).push(o); }); return { by, G: Object.keys(by).map(id => ({ id, v: by[id].reduce((s, o) => s + o.v, 0) })).sort((a, b) => b.v - a.v) }; };
  const groups = fam(P).G; let Q = P, rects = blkPlace(fam(Q), ar, tot);
  while (min && Q.length > 1) {
    const bad = rects.filter(r => Math.min(r.w * ar, r.h) < min); if (!bad.length) break;
    const o = bad.reduce((a, r) => r.v < a.v ? r : a); small.unshift({ id: o.id, g: o.g, v: o.v, p: o.p }); Q = Q.filter(q => q.id !== o.id); rects = blkPlace(fam(Q), ar, tot);
  }
  small.sort((a, b) => b.v - a.v);
  return { tot, groups, rects, small };
}
/* une famille par grand rectangle, ses montants dedans */
function blkPlace({ by, G }, ar, tot) {
  const rects = [];
  squarify(G, 0, 0, ar, 1).forEach(r => { const G = by[r.id].slice().sort((a, b) => b.v - a.v); squarify(G, r.x, r.y, r.w, r.h).forEach(q => { const o = G.find(z => z.id === q.id); rects.push({ id: q.id, g: r.id, v: o.v, p: o.v / tot * 100, x: q.x / ar, y: q.y, w: q.w / ar, h: q.h }); }); });
  return rects;
}
if (typeof module !== 'undefined') module.exports = { squarify, blocks }; else Object.assign(root.Engine, { squarify, blocks });
})(this);
