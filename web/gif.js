/* Solde : écrire un GIF animé, pur et sans dépendance, testé sous Node (test/gif.js le relit avec un lecteur à part). Sert à partager le film du récap
   d'un projet (previsionnel/recap-partage.js).
   gifPalette : une seule palette pour toute l'animation, choisie sur quelques images ; gifNew : on ajoute les images une à une, elles sont écrites aussitôt.
   Règle : une image n'écrit que le rectangle qui a changé et laisse transparent ce qui n'y a pas bougé ; pareille à la précédente, elle la fait seulement
   durer. Images en RGBA, comme getImageData, sur un fond plein (l'opacité est ignorée). Durées en ms, écrites au centième de seconde. */
(function (root) {
'use strict';
const N = 255; /* couleurs ; la 256e est la transparence */
const px32 = p => new Uint32Array(p.buffer, p.byteOffset, p.byteLength >> 2), RGB = 0xFFFFFF;

/* La palette : les couleurs voulues (keep, '#RRGGBB'), puis les aplats les plus présents, exacts, et le reste (contours de texte, émoji) réparti en
   boîtes coupées au milieu de leur côté le plus long. Une couleur est un entier, rouge dans l'octet bas, comme dans une image. */
function gifPalette(S, keep) {
  const C = new Map(); let tot = 0;
  S.forEach(s => { const p = px32(s), n = p.length; let was = p[0] & RGB, run = 0; for (let i = 0; i < n; i++) { const v = p[i] & RGB; if (v === was) run++; else { C.set(was, (C.get(was) || 0) + run); was = v; run = 1; } } C.set(was, (C.get(was) || 0) + run); tot += n; });
  const P = [], seen = new Set(), put = v => { if (!seen.has(v) && P.length < N) { seen.add(v); P.push(v); } };
  (keep || []).forEach(h => { const n = parseInt(h.slice(1), 16); put(n >> 16 | n & 0xFF00 | (n & 255) << 16); });
  const L = [...C].filter(x => !seen.has(x[0])).sort((a, b) => b[1] - a[1]); let k = 0; while (k < L.length && P.length < 72 && L[k][1] > tot / 4000) put(L[k++][0]);
  /* un contour rare compte presque autant qu'un contour fréquent : racine carrée du nombre */
  let B = [L.slice(k).map(([v, c]) => [v & 255, v >> 8 & 255, v >> 16, Math.sqrt(c)])].filter(b => b.length);
  const side = b => { let g = 0, a = 0; for (let j = 0; j < 3; j++) { let lo = 255, hi = 0; b.forEach(x => { if (x[j] < lo) lo = x[j]; if (x[j] > hi) hi = x[j]; }); if (hi - lo > g) { g = hi - lo; a = j; } } return { b, a, g: g * Math.sqrt(b.length) }; };
  B = B.map(side); const room = N - P.length;
  while (B.length < room) {
    let j = -1; B.forEach((x, i) => { if (x.g > 0 && (j < 0 || x.g > B[j].g)) j = i; }); if (j < 0) break;
    const { b, a } = B[j]; b.sort((x, y) => x[a] - y[a]); const half = b.reduce((s, x) => s + x[3], 0) / 2; let s = 0, i = 0; while (i < b.length - 2 && s + b[i][3] <= half) s += b[i++][3]; i = Math.max(1, i + (s < half && i < b.length - 1 ? 1 : 0)); B.splice(j, 1, side(b.slice(0, i)), side(b.slice(i)));
  }
  B.forEach(({ b }) => { const w = b.reduce((s, x) => s + x[3], 0), m = j => Math.round(b.reduce((s, x) => s + x[j] * x[3], 0) / w); put(m(0) | m(1) << 8 | m(2) << 16); });
  /* la plus proche, retenue : une même couleur revient des milliers de fois */
  const R = P.map(v => v & 255), G = P.map(v => v >> 8 & 255), Bl = P.map(v => v >> 16), K = new Int32Array(1 << 16).fill(-1), V = new Uint8Array(1 << 16);
  const at = v => {
    const h = Math.imul(v, 0x9E3779B1) >>> 16; if (K[h] === v) return V[h]; const r = v & 255, g = v >> 8 & 255, b = v >> 16; let d = Infinity, j = 0;
    for (let i = 0; i < P.length; i++) { const x = r - R[i], y = g - G[i], z = b - Bl[i], q = 2 * x * x + 4 * y * y + 3 * z * z; if (q < d) { d = q; j = i; if (!q) break; } } K[h] = v; V[h] = j; return j;
  };
  return { P, at };
}

/* un tampon d'octets qui grandit */
const grow = (o, n) => { if (o.n + n > o.b.length) { const b = new Uint8Array(Math.max(o.b.length * 2, o.n + n)); b.set(o.b.subarray(0, o.n)); o.b = b; } }, put = (o, ...v) => { grow(o, v.length); v.forEach(x => { o.b[o.n++] = x; }); }, put16 = (o, v) => put(o, v & 255, v >> 8), puts = (o, s) => { for (const c of s) put(o, c.charCodeAt(0)); };
/* compression LZW du format, par blocs de 255 octets ; D : n indices de 8 bits */
const HK = new Int32Array(16384), HV = new Int16Array(16384);
function lzw(o, D, n) {
  grow(o, n * 2 + 1024); put(o, 8, 0); const b = o.b; let q = o.n, sub = q - 1, acc = 0, bits = 0, size = 9, next = 258, p = D[0];
  const byte = v => { b[q++] = v; if (q - sub === 256) { b[sub] = 255; sub = q; b[q++] = 0; } }, emit = c => { acc |= c << bits; bits += size; while (bits >= 8) { byte(acc & 255); acc >>>= 8; bits -= 8; } };
  emit(256); HK.fill(-1);
  for (let i = 1; i < n; i++) {
    const k = D[i], key = p << 8 | k; let h = Math.imul(key, 0x9E3779B1) >>> 18; while (HK[h] !== -1 && HK[h] !== key) h = h + 1 & 16383;
    if (HK[h] === key) { p = HV[h]; continue; } emit(p);
    if (next === 4096) { emit(256); HK.fill(-1); next = 258; size = 9; } else { if (next >= 1 << size) size++; HK[h] = key; HV[h] = next++; } p = k;
  }
  emit(p); emit(257); if (bits) byte(acc & 255); b[sub] = q - sub - 1; if (b[sub]) b[q++] = 0; o.n = q;
}

/* un GIF de w × h qui boucle ; add(image, ms) l'une après l'autre, puis end() rend le fichier */
function gifNew(w, h, pal) {
  const o = { b: new Uint8Array(1 << 18), n: 0 }, n = w * h, I = new Uint8Array(n), D = new Uint8Array(n), Z = new Uint32Array(n); let first = true, at = 0, ms = 0, kept = 0;
  puts(o, 'GIF89a'); put16(o, w); put16(o, h); put(o, 0xF7, 0, 0); for (let i = 0; i < 256; i++) { const v = pal.P[i] || 0; put(o, v & 255, v >> 8 & 255, v >> 16); } put(o, 0x21, 0xFF, 11); puts(o, 'NETSCAPE2.0'); put(o, 3, 1, 0, 0, 0);
  /* la durée d'une image s'écrit avant elle : on revient la poser quand la suivante arrive ; ce que l'arrondi laisse passe à la suivante */
  const stamp = () => { const c = Math.max(2, Math.min(65535, Math.round((ms + kept) / 10))); kept += ms - c * 10; o.b[at] = c & 255; o.b[at + 1] = c >> 8; };
  return {
    add(img, dur) {
      const p = px32(img); let x0 = w, x1 = -1, y0 = h, y1 = -1;
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { if (!first && p[i] === Z[i]) continue; Z[i] = p[i]; const c = pal.at(p[i] & RGB); if (!first && c === I[i]) continue; I[i] = c; D[i] = 1; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
      if (x1 < 0) { ms += dur; return false; } if (!first) stamp(); ms = dur; const bw = x1 - x0 + 1, bh = y1 - y0 + 1, Q = new Uint8Array(bw * bh); let q = 0;
      for (let y = y0; y <= y1; y++) for (let x = x0, i = y * w + x0; x <= x1; x++, i++) { Q[q++] = D[i] ? I[i] : N; D[i] = 0; }
      put(o, 0x21, 0xF9, 4, 5); at = o.n; put(o, 0, 0, N, 0, 0x2C); put16(o, x0); put16(o, y0); put16(o, bw); put16(o, bh); put(o, 0); lzw(o, Q, q); first = false; return true;
    },
    end() { if (!first) stamp(); put(o, 0x3B); return o.b.slice(0, o.n); }
  };
}
const api = { gifPalette, gifNew };
if (typeof module !== 'undefined') module.exports = api; else root.Gif = api;
})(this);
