/* Tests de src/calc/gif.js : le fichier écrit est relu par un lecteur à part (ci-dessous), image par image, et rend les mêmes points. */
module.exports = function (Gif, eq) {
  /* un lecteur de GIF, écrit d'après le format et non d'après l'écrivain : rend { w, h, loop, F : [{ px (0xBBGGRR par point), ms, box }] } */
  const lire = b => {
    const u16 = i => b[i] | b[i + 1] << 8, w = u16(6), h = u16(8), T = i => b[i] | b[i + 1] << 8 | b[i + 2] << 16; let i = 13; const pal = []; if (b[10] & 128) for (let k = 0; k < 2 << (b[10] & 7); k++, i += 3) pal.push(T(i));
    const F = [], px = new Int32Array(w * h).fill(-1); let ms = 0, tr = -1, loop = null; if (String.fromCharCode(...b.slice(0, 6)) !== 'GIF89a') throw Error('signature');
    const blocs = () => { const o = []; for (;;) { const n = b[i++]; if (n === undefined) throw Error('coupé'); if (!n) return o; for (let k = 0; k < n; k++) o.push(b[i++]); } };
    for (;;) { const c = b[i++];
      if (c === 0x3B) { if (i !== b.length) throw Error('octets en trop'); return { w, h, loop, F }; }
      if (c === 0x21) { const k = b[i++]; if (k === 0xF9) { tr = b[i + 1] & 1 ? b[i + 4] : -1; ms = u16(i + 2) * 10; if (b[i] !== 4 || b[i + 5]) throw Error('commande'); i += 6; } else { const d = blocs(); if (k === 0xFF && String.fromCharCode(...d.slice(0, 11)) === 'NETSCAPE2.0') loop = d[12] | d[13] << 8; } continue; }
      if (c !== 0x2C) throw Error('bloc ' + c + ' à ' + i); const x0 = u16(i), y0 = u16(i + 2), bw = u16(i + 4), bh = u16(i + 6); if (b[i + 8]) throw Error('palette locale'); i += 9; const min = b[i++], d = blocs(); if (x0 + bw > w || y0 + bh > h) throw Error('hors du cadre');
      const clear = 1 << min, out = []; let size = min + 1, dic = [], old = null, acc = 0, n = 0, q = 0, fini = false; const vide = () => { dic = []; for (let k = 0; k < clear; k++) dic.push([k]); dic.push(null, null); size = min + 1; old = null; };
      while (!fini) { while (n < size) { if (q >= d.length) throw Error('données courtes'); acc |= d[q++] << n; n += 8; } const k = acc & (1 << size) - 1; acc >>>= size; n -= size;
        if (k === clear) { vide(); continue; } if (k === clear + 1) { fini = true; break; } if (old === null) { out.push(...dic[k]); old = dic[k]; continue; }
        const e = k < dic.length ? dic[k] : k === dic.length ? old.concat(old[0]) : null; if (!e) throw Error('code ' + k); for (const v of e) out.push(v); if (dic.length < 4096) dic.push(old.concat(e[0])); if (dic.length === 1 << size && size < 12) size++; old = e; }
      if (out.length !== bw * bh || q !== d.length) throw Error('taille ' + out.length + ' au lieu de ' + bw * bh);
      out.forEach((v, k) => { if (v !== tr) px[(y0 + Math.floor(k / bw)) * w + x0 + k % bw] = pal[v]; }); F.push({ px: px.slice(), ms, box: [x0, y0, bw, bh].join() }); }
  };
  const image = (w, h, f) => { const b = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = f(x, y), i = (y * w + x) * 4; b[i] = v & 255; b[i + 1] = v >> 8 & 255; b[i + 2] = v >> 16 & 255; b[i + 3] = 255; } return b; }, pareil = (F, b) => { for (let i = 0; i < F.px.length; i++) if (F.px[i] !== (b[i * 4] | b[i * 4 + 1] << 8 | b[i * 4 + 2] << 16)) return false; return true; };
  let g = 5; const rnd = k => { g = (g * 48271) % 2147483647; return Math.floor(g / 64) % k; };
  /* moins de 256 couleurs : rien ne se perd, au point près, et seul ce qui bouge est écrit */
  { const W = 97, H = 61, A = [0xD93622, 0xFFFFFF, 0xF3B3A9, 0x8F9CFF, 0x141110], I = Array.from({ length: 12 }, (_, k) => image(W, H, (x, y) => x >= 5 * k && x < 5 * k + 20 && y > 20 && y < 40 ? A[1 + k % 4] : (x * 7 + y * 3) % 50 === 0 ? A[4] : A[0])), P = Gif.gifPalette(I, ['#2236D9', '#FFFFFF']), G = Gif.gifNew(W, H, P); I.forEach(b => G.add(b, 80)); const R = lire(G.end());
    eq('gif : douze images relues au point près, en boucle', [R.w, R.h, R.loop, R.F.length, R.F.every((f, k) => pareil(f, I[k])), R.F.every(f => f.ms === 80)].join(), '97,61,0,12,true,true'); eq('gif : la couleur demandée est la première, exacte', P.P[0], 0xD93622); eq('gif : seul le rectangle qui change est écrit', [R.F[0].box, R.F[1].box].join(' '), '0,0,97,61 0,21,25,19'); }
  /* une image pareille fait durer la précédente ; une durée qui ne tombe pas juste ne se perd pas */
  { const a = image(8, 8, () => 0), b = image(8, 8, (x, y) => x === 3 && y === 4 ? 0xFFFFFF : 0), G = Gif.gifNew(8, 8, Gif.gifPalette([a, b])); [a, a, a, b, b, a].forEach(x => G.add(x, 66)); G.add(a, 2500); const R = lire(G.end());
    eq('gif : les images pareilles se fondent, le temps est gardé', [R.F.map(f => f.ms).join('+'), R.F[1].box, R.F.reduce((s, f) => s + f.ms, 0)].join(' '), '200+130+2570 3,4,1,1 2900'); }
  /* beaucoup de codes : le dictionnaire se remplit et repart de zéro, à toutes les largeurs */
  { let ko = 0, n = 0; for (let z = 0; z < 60; z++) { const W = 1 + rnd(z < 30 ? 12 : 170), H = 1 + rnd(z < 30 ? 12 : 120), nc = [2, 3, 17, 200, 254][rnd(5)], C = Array.from({ length: nc }, () => rnd(1 << 24)), I = Array.from({ length: 1 + rnd(4) }, () => { const r = 1 + rnd(9); let v = C[0], s = 0; return image(W, H, () => { if (!s) { v = C[rnd(nc)]; s = rnd(r); } else s--; return v; }); }), G = Gif.gifNew(W, H, Gif.gifPalette(I)); const vu = []; I.forEach(b => { if (G.add(b, 100)) vu.push(b); });
      try { const R = lire(G.end()); n++; if (R.F.length !== vu.length || R.F.some((f, k) => !pareil(f, vu[k]))) ko++; } catch (e) { ko++; if (ko < 4) console.log(z, W, H, nc, e.message); } }
    eq('gif : soixante suites au hasard relues au point près', [n, ko].join(), '60,0'); }
  /* trop de couleurs : 255 au plus, les aplats restent exacts, les autres à un cheveu */
  { const I = [0, 1].map(k => image(160, 120, (x, y) => y < 60 ? 0xD93622 : y < 70 ? 0xFFFFFF : (x + k & 255) | (y * 2 & 255) << 8 | (x * y >> 4 & 255) << 16)), P = Gif.gifPalette(I), G = Gif.gifNew(160, 120, P); I.forEach(b => G.add(b, 100)); const R = lire(G.end()); let mx = 0, s = 0, n = 0; R.F.forEach((f, k) => f.px.forEach((v, i) => { const d = [0, 1, 2].map(j => Math.abs((v >> 8 * j & 255) - I[k][i * 4 + j])); mx = Math.max(mx, ...d); s += d[0] + d[1] + d[2]; n += 3; }));
    eq('gif : trop de couleurs, les aplats exacts et les autres proches', [P.P.length <= 255, P.P.length > 200, R.F[0].px[0] === 0xD93622, R.F[1].px[65 * 160] === 0xFFFFFF, s / n < 4, mx < 40].join(), 'true,true,true,true,true,true'); }
};
