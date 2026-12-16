/* Solde : petit moteur PDF, pur et sans dépendance, testé sous Node (test/pdf.js). Sert au bilan de patrimoine (patrimoine/rapport.js).
   Un document est une suite de pages de dessin (texte, traits, rectangles, chemins) en points, origine en haut à gauche.
   Deux sorties à partir des mêmes ordres : le PDF (chaîne binaire, octets 0-255) et du SVG pour l'aperçu dans l'app.
   Polices : instances figées d'Archivo (src/pdf, tools/polices-pdf.py), encodage WinAnsi et signe moins ; métriques fournies
   par l'appelant (window.PDFF, ou src/pdf/polices.json sous Node). Le texte est mesuré ici, au même chiffre dans les deux sorties. */
(function (root) {
'use strict';
const STY = { r: { w: 400, s: 100 }, sb: { w: 600, s: 100 }, num: { w: 750, s: 66 } };
/* couleur '#RRGGBB' → [r, g, b] entre 0 et 1 */
const rgb = c => { const h = String(c || '#000').replace('#', ''), n = parseInt(h.length === 3 ? h.replace(/./g, x => x + x) : h, 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const f2 = v => { const r = Math.round(v * 100) / 100; return String(Object.is(r, -0) ? 0 : r); };
const f3 = v => String(Math.round(v * 1000) / 1000);
const xmlEsc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function doc(F, o) {
  o = o || {};
  const W = o.w || 595.28, H = o.h || 841.89, pages = [], marks = [], uni = {};
  Object.entries(F.enc).forEach(([c, u]) => { uni[u] = Number(c); });
  /* texte → codes WinAnsi ; espaces fines et insécables ramenées à l'insécable, le reste inconnu à « ? » */
  const codes = s => { const out = []; for (const ch of String(s == null ? '' : s)) { let u = ch.codePointAt(0); if (u === 0x202F || u === 0x2009 || u === 0x2007) u = 0xA0; if (u === 0x2010 || u === 0x2011) u = 0x2D; out.push(uni[u] != null ? uni[u] : 0x3F); } return out; };
  const font = k => F.fonts[k] || F.fonts.r;
  const width = (s, k, size, ls) => { const w = font(k).w, C = codes(s); let t = 0; C.forEach(c => { t += w[c - 32] || 0; }); return t * size / 1000 + (ls || 0) * Math.max(0, C.length - 1); };
  /* lignes d'un paragraphe, coupées aux espaces pour tenir dans la largeur */
  const wrap = (s, k, size, max) => { const out = []; String(s || '').split('\n').forEach(par => { let line = ''; par.split(' ').forEach(w => { const t = line ? line + ' ' + w : w; if (!line || width(t, k, size) <= max) line = t; else { out.push(line); line = w; } }); out.push(line); }); return out; };
  /* ajuste un texte à une largeur : coupé avec une ellipse */
  const fit = (s, k, size, max) => { s = String(s || ''); if (width(s, k, size) <= max) return s; while (s.length > 1 && width(s + '…', k, size) > max) s = s.slice(0, -1); return s.replace(/\s+$/, '') + '…'; };
  function page() {
    const ops = [], P = {
      ops, W, H,
      text(x, y, s, st) { st = st || {}; const k = st.f || 'r', size = st.s || 9, w = width(s, k, size, st.ls), x0 = st.a === 'r' ? x - w : st.a === 'c' ? x - w / 2 : x; ops.push({ t: 'text', x: x0, y, s: String(s == null ? '' : s), k, size, c: st.c || '#101114', ls: st.ls || 0, w }); return w; },
      line(x1, y1, x2, y2, st) { st = st || {}; ops.push({ t: 'path', d: [['M', x1, y1], ['L', x2, y2]], stroke: st.c || '#101114', lw: st.lw || .5, dash: st.dash, cap: st.cap }); },
      rect(x, y, w, h, st) { st = st || {}; const r = Math.min(st.r || 0, w / 2, h / 2); ops.push({ t: 'path', d: r ? rrect(x, y, w, h, r) : [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']], fill: st.fill, stroke: st.stroke, lw: st.lw || .5, op: st.op }); },
      circle(cx, cy, r, st) { st = st || {}; const k = r * .5523; ops.push({ t: 'path', d: [['M', cx + r, cy], ['C', cx + r, cy + k, cx + k, cy + r, cx, cy + r], ['C', cx - k, cy + r, cx - r, cy + k, cx - r, cy], ['C', cx - r, cy - k, cx - k, cy - r, cx, cy - r], ['C', cx + k, cy - r, cx + r, cy - k, cx + r, cy], ['Z']], fill: st.fill, stroke: st.stroke, lw: st.lw || .5, op: st.op }); },
      path(d, st) { st = st || {}; ops.push({ t: 'path', d, fill: st.fill, stroke: st.stroke, lw: st.lw || 1, dash: st.dash, op: st.op, join: st.join, cap: st.cap }); },
      /* repère pour le sommaire du PDF (signets) */
      mark(title, y) { marks.push({ title, p: pages.indexOf(P), y: y || 0 }); }
    };
    pages.push(P); return P;
  }
  function rrect(x, y, w, h, r) { const k = r * .5523; return [['M', x + r, y], ['L', x + w - r, y], ['C', x + w - r + k, y, x + w, y + r - k, x + w, y + r], ['L', x + w, y + h - r], ['C', x + w, y + h - r + k, x + w - r + k, y + h, x + w - r, y + h], ['L', x + r, y + h], ['C', x + r - k, y + h, x, y + h - r + k, x, y + h - r], ['L', x, y + r], ['C', x, y + r - k, x + r - k, y, x + r, y], ['Z']]; }
  /* chaîne PDF littérale à partir de codes WinAnsi */
  const pstr = C => '(' + C.map(c => c === 0x28 || c === 0x29 || c === 0x5C ? '\\' + String.fromCharCode(c) : c < 32 || c > 126 ? '\\' + c.toString(8).padStart(3, '0') : String.fromCharCode(c)).join('') + ')';
  const dpdf = d => d.map(([c, ...a]) => { const p = []; for (let i = 0; i < a.length; i += 2) p.push(f2(a[i]), f2(H - a[i + 1])); return c === 'Z' ? 'h' : p.join(' ') + ' ' + { M: 'm', L: 'l', C: 'c' }[c]; }).join('\n');
  /* PDF : chaîne binaire (octets 0-255) ; btoa() la passe en base64, Buffer.from(x, 'latin1') sous Node */
  function toPDF(meta) {
    meta = meta || {}; const objs = [], add = s => { objs.push(s); return objs.length; }, keys = Object.keys(STY).filter(k => F.fonts[k]);
    const bin = b64 => typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('latin1');
    const fid = {}, diff = Object.entries(F.diff || {}).map(([c, n]) => c + ' /' + n).join(' ');
    keys.forEach(k => {
      const f = F.fonts[k], data = bin(F.data[k]);
      const ff = add(`<< /Length ${data.length} /Length1 ${data.length} >>\nstream\n${data}\nendstream`);
      const fd = add(`<< /Type /FontDescriptor /FontName /${f.name} /Flags 32 /FontBBox [${f.bbox.join(' ')}] /ItalicAngle 0 /Ascent ${f.asc} /Descent ${f.desc} /CapHeight ${f.cap} /XHeight ${f.xh} /StemV ${k === 'r' ? 80 : 120} /FontFile2 ${ff} 0 R >>`);
      fid[k] = add(`<< /Type /Font /Subtype /TrueType /BaseFont /${f.name} /FirstChar 32 /LastChar 255 /Widths [${f.w.join(' ')}] /FontDescriptor ${fd} 0 R /Encoding << /Type /Encoding /BaseEncoding /WinAnsiEncoding${diff ? ' /Differences [' + diff + ']' : ''} >> >>`);
    });
    const gs = {}; let ng = 0; const gsOf = a => { const key = f3(a); if (!gs[key]) gs[key] = { n: 'G' + (++ng), a }; return gs[key].n; };
    const contents = pages.map(P => {
      const L = []; let curF = null;
      P.ops.forEach(op => {
        if (op.t === 'text') {
          if (!op.s) return; const [r, g, b] = rgb(op.c);
          L.push('BT', `/F${keys.indexOf(op.k) + 1} ${f2(op.size)} Tf`, op.ls ? f3(op.ls) + ' Tc' : '0 Tc', `${f3(r)} ${f3(g)} ${f3(b)} rg`, `1 0 0 1 ${f2(op.x)} ${f2(H - op.y)} Tm`, pstr(codes(op.s)) + ' Tj', 'ET'); curF = op.k; return;
        }
        const fill = op.fill && op.fill !== 'none', stroke = !!op.stroke; if (!fill && !stroke) return;
        L.push('q'); if (op.op != null && op.op < 1) L.push('/' + gsOf(op.op) + ' gs');
        if (fill) { const [r, g, b] = rgb(op.fill); L.push(`${f3(r)} ${f3(g)} ${f3(b)} rg`); }
        if (stroke) { const [r, g, b] = rgb(op.stroke); L.push(`${f3(r)} ${f3(g)} ${f3(b)} RG`, f2(op.lw) + ' w', op.dash ? '[' + op.dash.map(f2).join(' ') + '] 0 d' : '[] 0 d', (op.cap === 'round' ? 1 : 0) + ' J', (op.join === 'round' ? 1 : 0) + ' j'); }
        L.push(dpdf(op.d), fill && stroke ? 'B' : fill ? 'f' : 'S', 'Q');
      });
      return L.join('\n');
    });
    const fontRes = '<< ' + keys.map((k, i) => `/F${i + 1} ${fid[k]} 0 R`).join(' ') + ' >>';
    const gsRes = () => Object.values(gs).length ? ' /ExtGState << ' + Object.values(gs).map(g => `/${g.n} << /ca ${f3(g.a)} /CA ${f3(g.a)} >>`).join(' ') + ' >>' : '';
    const cids = contents.map(c => add(`<< /Length ${c.length} >>\nstream\n${c}\nendstream`));
    const pagesId = objs.length + pages.length + 1, pids = pages.map((P, i) => add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${f2(W)} ${f2(H)}] /Resources << /Font ${fontRes}__GS__ >> /Contents ${cids[i]} 0 R >>`));
    add(`<< /Type /Pages /Kids [${pids.map(i => i + ' 0 R').join(' ')}] /Count ${pids.length} >>`);
    pids.forEach(i => { objs[i - 1] = objs[i - 1].replace('__GS__', gsRes()); });
    /* signets : un par section, vers la page et la hauteur de son titre */
    let outl = null;
    if (marks.length) {
      const root0 = objs.length + 1, first = root0 + 1, last = root0 + marks.length;
      add(`<< /Type /Outlines /First ${first} 0 R /Last ${last} 0 R /Count ${marks.length} >>`);
      marks.forEach((m, k) => add(`<< /Title ${pstrU(m.title)} /Parent ${root0} 0 R${k ? ` /Prev ${first + k - 1} 0 R` : ''}${k < marks.length - 1 ? ` /Next ${first + k + 1} 0 R` : ''} /Dest [${pids[m.p]} 0 R /XYZ 0 ${f2(H - m.y + 24)} 0] >>`));
      outl = root0;
    }
    const info = add(`<< /Title ${pstrU(meta.title || '')} /Producer ${pstrU(meta.producer || 'Solde')} /Creator ${pstrU(meta.producer || 'Solde')}${meta.subject ? ' /Subject ' + pstrU(meta.subject) : ''}${meta.date ? ' /CreationDate (D:' + meta.date + ')' : ''} >>`);
    const cat = add(`<< /Type /Catalog /Pages ${pagesId} 0 R /Lang (fr-FR)${outl ? ` /Outlines ${outl} 0 R /PageMode /UseOutlines` : ''} /ViewerPreferences << /DisplayDocTitle true >> >>`);
    let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'; const off = [];
    objs.forEach((s, k) => { off.push(out.length); out += `${k + 1} 0 obj\n${s}\nendobj\n`; });
    const xr = out.length; out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('');
    out += `trailer\n<< /Size ${objs.length + 1} /Root ${cat} 0 R /Info ${info} 0 R >>\nstartxref\n${xr}\n%%EOF\n`;
    return out;
  }
  /* texte des métadonnées et signets : UTF-16BE avec marque d'ordre, pour les accents */
  function pstrU(s) { let h = 'FEFF'; for (const ch of String(s)) { const u = ch.codePointAt(0); if (u > 0xFFFF) continue; h += u.toString(16).toUpperCase().padStart(4, '0'); } return '<' + h + '>'; }
  /* aperçu : une page en SVG, police de l'app (Archivo variable) aux mêmes réglages que les instances du PDF */
  function toSVG(k, opt) {
    const P = pages[k]; if (!P) return ''; opt = opt || {};
    const body = P.ops.map(op => {
      if (op.t === 'text') { const st = STY[op.k] || STY.r; return op.s ? `<text x="${f2(op.x)}" y="${f2(op.y)}" font-size="${f2(op.size)}" font-weight="${st.w}" style="font-stretch:${st.s}%" fill="${op.c}"${op.ls ? ` letter-spacing="${f3(op.ls)}"` : ''} textLength="${f2(op.w)}" lengthAdjust="spacingAndGlyphs">${xmlEsc(op.s)}</text>` : ''; }
      const d = op.d.map(([c, ...a]) => c === 'Z' ? 'Z' : c + a.map(f2).join(' ')).join('');
      return `<path d="${d}" fill="${op.fill || 'none'}"${op.op != null && op.op < 1 ? ` fill-opacity="${f3(op.op)}" stroke-opacity="${f3(op.op)}"` : ''}${op.stroke ? ` stroke="${op.stroke}" stroke-width="${f2(op.lw)}"${op.dash ? ` stroke-dasharray="${op.dash.join(' ')}"` : ''}${op.cap === 'round' ? ' stroke-linecap="round"' : ''}${op.join === 'round' ? ' stroke-linejoin="round"' : ''}` : ''}/>`;
    }).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f2(W)} ${f2(H)}"${opt.attrs ? ' ' + opt.attrs : ''} style="font-family:Archivo,sans-serif;font-kerning:none;font-variant-numeric:tabular-nums;background:#fff"><rect width="${f2(W)}" height="${f2(H)}" fill="#fff"/>${body}</svg>`;
  }
  return { W, H, pages, page, width, wrap, fit, toPDF, toSVG, marks };
}
const api = { pdfDoc: doc };
if (typeof module !== 'undefined') module.exports = api; else root.Pdf = api;
})(this);
