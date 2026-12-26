/* Prévisionnel · partager le film du récap d'un projet, en GIF animé (préfixe vp). « Partager », sous le dessin du récap, ouvre une feuille : l'aperçu
   qui joue, le choix entre les euros et les parts du budget, et le bouton. Le film est redessiné sur un canvas, image par image, puis écrit par
   Gif (calc/gif.js), sur le téléphone ; Android l'enregistre dans Images › Solde et ouvre son menu Partager.
   Dépend de : vfOpen, vfAt (recap-film.js), vgNow, vgCut, vgSay, vgLine, vgDays, vgKeys, vgWhen, vgStill, vgEnd (recap.js), TRIP_ICO (voyages.js), Gif, BR.shareImage.
   Règle : l'aperçu et le fichier sortent du même pinceau (vpPaint), ce qu'on voit est ce qui part. Montants masqués dans l'app : le partage ne connaît
   que les parts du budget. En mode test, rien ne sort du téléphone. */
const VP = { W: 360, H: 480, P: 18, Y: 254 }, VP_G = { W: 324, w: 133, x: 191, y: -140, h: 90 }, VP_MS = 60, VP_COV = 1000, VP_HOLD = 2200, VP_FD = 420, VP_C = { u: 'rgba(255,255,255,.11)', n: '#A9B3F3', v: '#fff', l: '#fff', o: '#FF9C8F', k: '#FF9C8F', e: '#C9D0FA' };
/* un montant en part du budget, ou du total quand il n'y a pas de budget ; une décimale sous 10 % */
const vpPart = o => { const ref = o.tr.budget > 0 ? o.tr.budget : Math.max(1, o.C.spent), r = v => Math.round(Math.abs(v) / ref * 100), f = v => { const x = Math.abs(v) / ref * 100; return (x >= 9.95 ? String(r(v)) : x.toFixed(1).replace('.', ',').replace(',0', '')) + ' %'; }; return { pc: true, r, b: f, t: f }; };
/* ce que dit la pastille, sans « votre » : le film se regarde aussi chez les autres */
function vpSay(X, s) {
  const U = X.U, { C } = X.o, g = C.gap, end = C.done && !C.miss; if (!U.pc) return s.fin ? vgSay().replace('votre budget', 'le budget').replace('de le budget', 'du budget') : s.v < 0 ? `<b>${U.b(-s.v)}</b> au-dessus du budget` : `Il reste <b>${U.b(s.v)}</b> sur ${U.b(X.o.tr.budget)}`;
  const r = 100 - U.r(s.n), v = `<b>${Math.abs(r)} %</b>`; return s.fin && end && !r ? 'Tout juste le budget' : r < 0 ? v + ' au-dessus du budget' : s.fin && end ? v + ' sous le budget' : `Il reste ${v} du budget`; /* fait 100 avec le nombre d'à côté */
}

/* ---------- le pinceau, en pixels d'un écran de 360 de large ---------- */
function vpPen(c) {
  const f = (w, px, s) => { c.font = `${w} ${px}px Archivo, sans-serif`; try { c.fontStretch = s || 'normal'; } catch (e) {} }, wd = s => c.measureText(s).width;
  const cut = (s, w) => { if (wd(s) <= w) return s; const L = Array.from(s); while (L.length > 1 && wd(L.join('') + '…') > w) L.pop(); return L.join('').trimEnd() + '…'; };
  const t = (s, x, y, col, al) => { if (col) c.fillStyle = col; c.textAlign = al || 'left'; c.fillText(s, x, y); c.textAlign = 'left'; }, box = (x, y, w, h, r) => { c.beginPath(); if (r > .5 && c.roundRect) c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); else c.rect(x, y, w, h); };
  /* sur deux lignes au plus, coupées entre les mots, sinon dedans */
  const wrap = (s, w) => { if (wd(s) <= w) return [s]; const W = s.split(' '); let a = W[0]; if (wd(a) > w) { const L = Array.from(s); let n = 1; while (n < L.length && wd(L.slice(0, n + 1).join('')) <= w) n++; return [L.slice(0, n).join(''), cut(L.slice(n).join('').trimStart(), w)]; } let k = 1; while (k < W.length && wd(a + ' ' + W[k]) <= w) a += ' ' + W[k++]; return k < W.length ? [a, cut(W.slice(k).join(' '), w)] : [a]; };
  /* des mots, et ceux entre <b> en gras */
  const rich = (h, x, y, px, col) => { c.fillStyle = col; h.split(/<\/?b>/).forEach((s, i) => { f(i % 2 ? 700 : 400, px); c.fillText(s, x, y); x += wd(s); }); return x; };
  /* un nombre dont les chiffres ont tous la même largeur : il défile sans trembler */
  const num = (s, x, y) => { const d = wd('0'); for (const ch of s) { const n = ch >= '0' && ch <= '9', w = wd(ch); c.fillText(ch, x + (n ? (d - w) / 2 : 0), y); x += (n ? d : w) - .5; } return x; };
  /* des hachures calées sur la page, pas sur le rectangle */
  const hatch = (x, y, w, h, r) => { c.save(); box(x, y, w, h, r); c.clip(); c.strokeStyle = '#fff'; c.lineWidth = 1.3; c.beginPath(); for (let a = Math.floor((x + y) / 5) * 5; a < x + w + y + h + 5; a += 5) { c.moveTo(a - y + 1, y - 1); c.lineTo(a - y - h - 1, y + h + 1); } c.stroke(); c.restore(); };
  return { f, wd, cut, t, box, wrap, rich, num, hatch };
}
/* ce qui ne bouge pas : le nom, les dates, les jours, les couleurs, la signature */
function vpBack(X, k) {
  const { tr, C } = X.o, cv = document.createElement('canvas'), c = cv.getContext('2d'), p = vpPen(c), { W, H, P } = VP; cv.width = W * k; cv.height = H * k; c.scale(k, k); c.fillStyle = '#2236D9'; c.fillRect(0, 0, W, H);
  p.f(650, 12.5); p.t(C.done ? 'Le récap' : 'Récap provisoire', P, 29, '#DCE0FF'); const w = W - 2 * P - 56, nm = String(tr.name || ''); let px = 40; do p.f(750, px, 'extra-condensed'); while (p.wd(nm) > w && (px -= 2) >= 28);
  if (px >= 28) p.t(nm, P, 68, '#fff'); else { p.f(750, 24, 'extra-condensed'); p.wrap(nm, w).forEach((s, i) => p.t(s, P, 53 + 22 * i, '#fff')); }
  c.font = '40px Archivo, sans-serif'; c.fillStyle = '#fff'; c.textAlign = 'right'; c.fillText(tr.ico || TRIP_ICO, W - P, 62, 56); c.textAlign = 'left'; p.f(400, 13.5); p.t(vgWhen(tr), P, 94, '#DCE0FF');
  vgDays(tr, C).forEach(x => { p.f(x.c === 'on' ? 700 : 400, 11); c.globalAlpha = x.c === 'f' ? .55 : 1; p.t(x.j + x.d, P + x.at * (W - 2 * P), VP.Y + 166, x.c === 'on' ? '#fff' : '#DCE0FF', 'center'); c.globalAlpha = 1; });
  let lx = P; p.f(400, 12); vgKeys(C).forEach(([q, l]) => { if (q === 'h') { p.hatch(lx, VP.Y + 182, 9, 9, 2); c.strokeStyle = '#fff'; c.lineWidth = 1; c.strokeRect(lx + .5, VP.Y + 182.5, 8, 8); } else { c.fillStyle = VP_C[q]; p.box(lx, VP.Y + 182, 9, 9, 2); c.fill(); } p.t(l, lx + 15, VP.Y + 191, '#DCE0FF'); lx += 15 + p.wd(l) + 14; });
  p.f(400, 10.5); c.globalAlpha = .62; p.t('Solde · calculé sur le téléphone', P, H - 14, '#fff'); return cv;
}
/* une image du film à l'instant t (ms), sur un canvas de k pixels par pixel d'écran ; après la fin, les étiquettes du récap paraissent */
function vpPaint(c, X, t, k) {
  if (!X.bk || X.bk.k !== k) X.bk = { k, cv: vpBack(X, k) }; const { tr, C, g } = X.o, U = X.U, { P, Y } = VP, G = VP_G, z1 = G.W / 1000, s = vfAt(X, Math.min(t, X.end), G), end = t >= X.end, z = end ? 1 : s.z, p = vpPen(c), al = a => { c.globalAlpha = Math.max(0, Math.min(1, a)); }, seg = L => { c.setLineDash(L); };
  c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(X.bk.cv, 0, 0); c.setTransform(k, 0, 0, k, 0, 0);
  /* en tête : la ligne du moment, le nombre, la pastille */
  p.f(400, 13); p.t(p.cut(U.pc && s.fin && C.done && !C.miss ? 'Part du budget dépensée' : s.a.replace('Votre budget', 'Le budget'), s.K.length ? G.x - 8 : G.W), P, 125, '#DCE0FF');
  const px = 73.8 * (.74 + .26 * s.m), N = U.pc ? [String(U.r(s.n)), ' %'] : vgCut(s.n), big = !U.pc && Math.max(C.total, C.spent) >= 1e6 ? .84 : 1; c.fillStyle = '#fff'; let nx = P; if (end && C.est) { p.f(750, px * .42 * big, 'extra-condensed'); nx = p.num('≈', nx, 192) + 6; } p.f(750, px * big, 'extra-condensed'); nx = p.num(N[0], nx, 192); p.f(750, px * .42 * big, 'extra-condensed'); p.num(N[1], nx, 192);
  if (s.v != null) { const h = vpSay(X, s), ko = (s.fin ? C.gap : s.v) < 0; c.save(); c.globalAlpha = 0; const w = p.rich(h, 0, -99, 13.7, '#fff'); c.restore(); c.fillStyle = ko ? '#FFC2BA' : 'rgba(255,255,255,.16)'; p.box(P, 213, w + 25, 28, 14); c.fill(); p.rich(h, P + 12.5, 231.8, 13.7, ko ? '#7C140B' : '#fff'); }
  c.save(); c.translate(P, Y);
  /* le relief du récap : sous le film simple, au fur et à mesure ; à la fin seulement quand il y a des cases */
  const rel = i => { const B = g.B[i]; B.u.concat(B.b).forEach(r => { const x = r.x * z1, w = r.w * z1; if (r.c === 'h') p.hatch(x, r.y, w, r.h); else if (r.c === 'r') { al(.7); seg([3, 3]); c.strokeStyle = '#fff'; c.lineWidth = 1; c.strokeRect(x, r.y, w, r.h); seg([]); al(1); } else { c.fillStyle = VP_C[r.c]; c.fillRect(x, r.y, w, r.h); } }); };
  if (end) C.steps.forEach((x, i) => rel(i)); else if (!X.F) s.up.forEach(rel); else if (z > 0) C.steps.forEach((x, i) => rel(i));
  /* le trait du budget */
  const bl = X.F && !end ? s.m : 1; if (bl > 0) { al(bl); if (g.y != null) { seg([4, 3]); c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(0, g.y + .7); c.lineTo(G.W, g.y + .7); c.stroke(); seg([]); } p.f(600, 11.5); p.t(U.pc ? 'budget' : 'budget ' + U.b(tr.budget) + (g.y == null ? ', bien plus haut' : ''), 0, g.y == null ? 11 : g.y - 4, '#DCE0FF'); al(1); }
  if (!end) {
    const a0 = 1 - Math.min(1, z);
    s.R.forEach(r => { al(r.o * a0); if (r.c === 'b') { seg([4, 3]); c.strokeStyle = '#fff'; c.lineWidth = 1.3; c.strokeRect(r.x, r.y, r.w, r.h); seg([]); } else if (r.c === 'h') p.hatch(r.x, r.y, r.w, r.h, r.r); else { c.fillStyle = VP_C[r.c]; p.box(r.x, r.y, r.w, r.h, r.r); c.fill(); } });
    s.L.forEach(l => { al(l.o * a0); if (l.c) { p.f(650, 14); c.strokeStyle = '#2236D9'; c.lineWidth = 4; c.lineJoin = 'round'; c.textAlign = 'center'; c.strokeText(l.s, l.x, l.y - 3.5); } else p.f(650, 12); p.t(l.s, l.x, l.y - 3.5, '#fff', 'center'); });
    s.K.forEach(q => vpCard(c, p, q));
  }
  /* les étiquettes, une fois le film fini */
  const tg = end ? (t - X.end) / VP_FD : 0; if (tg > 0) { al(tg); g.tags.forEach(x => { const a = ' ' + U.b(x.a), mx = G.W * x.w - 14; p.f(600, 11.5); const wa = p.wd(a), n = p.cut(x.s, mx - wa), w = p.wd(n) + wa, x0 = x.l ? G.W - x.at * G.W - 7 - w : x.at * G.W + 7; p.t(n + a, x0, x.y + 4, '#fff'); }); if (g.miss) { p.f(700, 20); p.t('?', g.miss.at * G.W, g.miss.y + 19, '#fff', 'center'); } }
  al(1); c.restore();
}
/* le texte d'une fiche, coupé à son bord pendant qu'elle se resserre */
function vpCard(c, p, q) {
  const { x, y } = q.b, ink = q.c ? '#fff' : '#101114', w = q.w, h = q.h; c.save(); c.globalAlpha = q.o; c.beginPath(); c.rect(x, y, q.b.w, q.b.h); c.clip();
  if (q.c) { c.setLineDash([4, 3]); c.strokeStyle = '#fff'; c.lineWidth = 1.3; p.box(x + .7, y + .7, w - 1.4, h - 1.4, 7); c.stroke(); c.setLineDash([]); }
  if (q.N > 2 || (q.N > 1 && h < 38)) { const m = Math.min(15.5, h * .92); p.f(750, m, 'extra-condensed'); const wn = p.wd(q.v); p.t(q.v, x + w - 7, y + h / 2 + m * .35, ink, 'right'); p.f(680, Math.min(12.5, h * .76), 'condensed'); p.t(p.cut(q.s, w - 18 - wn), x + 7, y + h / 2 + 4.3, ink); }
  else if (q.N > 1) { p.f(680, 13, 'condensed'); p.t(p.cut(q.s, w - 18), x + 9, y + h / 2 - 3, ink); p.f(750, 18, 'extra-condensed'); p.t(q.v, x + 9, y + h / 2 + 14, ink); }
  else { p.f(680, 14.8, 'condensed'); p.wrap(q.s, w - 18).forEach((s, i) => p.t(s, x + 9, y + 20 + 16.7 * i, ink)); p.f(750, 24.8, 'extra-condensed'); p.t(q.v, x + 9, y + h - (q.e ? 23 : 9.5), ink); if (q.e) { p.f(400, 11.9, 'condensed'); p.t(q.e, x + 9, y + h - 9, ink); } }
  c.restore();
}

/* ---------- la feuille ---------- */
const vpUnit = () => S.settings.hidden || (ui.vp && ui.vp.pc) ? vpPart(vgNow) : null, vpFonts = () => Promise.all(['400 14px Archivo', '650 14px Archivo', '750 40px Archivo'].map(f => document.fonts.load(f))).catch(() => {});
/* les temps, en ms : une seconde sur le dessin fini (la première image d'un GIF lui sert de vignette), le film (seize secondes au plus, comme à l'écran),
   ses étiquettes, puis le dessin fini encore ; at(u) : l'instant du film à u ms du début, full(u) : le dessin est fini */
const vpLong = X => {
  const f = Math.max(1, X.end / 16000), end = X.end / f, over = end + VP_FD, full = u => u < VP_COV || u - VP_COV > over;
  return { over, all: VP_COV + over + VP_HOLD, full, at: u => full(u) ? X.end + VP_FD : u - VP_COV > end ? X.end + u - VP_COV - end : (u - VP_COV) * f };
};
/* le canvas de l'aperçu, à la taille de l'écran ; rend ses pixels par pixel d'écran. Neuf (la page vient d'être redessinée), il est vide */
function vpFit(cv) { const w = Math.max(1, Math.round(cv.clientWidth * Math.min(2, window.devicePixelRatio || 1))), neuf = cv.width !== w; if (neuf) { cv.width = w; cv.height = Math.round(w * VP.H / VP.W); } return { k: w / VP.W, neuf }; }
/* l'aperçu : il joue en boucle tant que la feuille est ouverte ; animations coupées, il montre la fin. Pendant la préparation, c'est elle qui y dessine */
let vpRun = 0;
function vpPlay() {
  const id = ++vpRun; let X = null, t0 = null, was = '';
  const go = now => {
    const cv = document.getElementById('vp-c'); if (id !== vpRun || !ui.vp || !cv || !vgNow) return; const still = vgStill(); if (ui.vp.k != null && !still) { t0 = null; return requestAnimationFrame(go); }
    const key = ui.vp.pc + '|' + S.settings.hidden; if (!X || X.o !== vgNow || was !== key) { X = vfOpen(vpUnit()); was = key; if (!X) return; } if (t0 == null) t0 = now;
    const { k, neuf } = vpFit(cv), L = vpLong(X), u = still ? 0 : (now - t0) % L.all, full = L.full(u); if (neuf || !full || !X.full) vpPaint(cv.getContext('2d'), X, L.at(u), k); X.full = full; requestAnimationFrame(go);
  };
  vpFonts().then(() => requestAnimationFrame(go));
}
function vpSheet() {
  const v = ui.vp || {}, on = v.k != null, B = [['', 'En euros'], ['1', 'En % du budget']];
  return `${head('Partager l\'animation')}<div class="vp-v"><canvas id="vp-c" role="img" aria-label="Aperçu de l'animation"></canvas></div>
${S.settings.hidden ? '<div class="mut vp-m">Vos montants sont masqués : l\'animation ne montre que des % du budget.</div>' : `<div class="segs" role="group" aria-label="Montants">${B.map(([k, l]) => `<button class="seg${!!v.pc === !!k ? ' on' : ''}" data-a="vpPc" data-v="${k}" aria-pressed="${!!v.pc === !!k}"${on ? ' disabled' : ''}>${l}</button>`).join('')}</div>`}
<button class="btn big pri" id="vp-b" data-a="vpShare"${on ? ' disabled' : ''}>${on ? `Préparation, ${v.k} %` : 'Partager le GIF'}</button>`;
}

/* ---------- le fichier ---------- */
/* image par image, par petites tranches : l'app reste vivante et montre où elle en est, on(%, canvas) ; rend le GIF, ou null quand on() dit non */
async function vpGif(X, on, k) {
  await vpFonts(); k = k || 1.5; const W = VP.W * k, H = VP.H * k, cv = document.createElement('canvas'), c = cv.getContext('2d', { willReadFrequently: true }), L = vpLong(X), n = Math.ceil(L.over / VP_MS), img = i => { vpPaint(c, X, L.at(i < 0 ? 0 : VP_COV + i * VP_MS), k); return c.getImageData(0, 0, W, H).data; }; cv.width = W; cv.height = H;
  let t0 = performance.now(); const rest = async pc => { if (performance.now() - t0 < 40) return true; const go = on(pc, cv); await new Promise(r => setTimeout(r)); t0 = performance.now(); return go; }, Q = [], m = 12;
  for (let i = 0; i <= m; i++) { Q.push(img(n * i / m)); if (!await rest(Math.round(i / m * 6))) return null; }
  const G = Gif.gifNew(W, H, Gif.gifPalette(Q, ['#2236D9', '#FFFFFF', '#A9B3F3', '#FF9C8F', '#101114', '#FFC2BA', '#7C140B', '#C9D0FA', '#DCE0FF'])); Q.length = 0; G.add(img(-1), VP_COV);
  for (let i = 0; i <= n; i++) { G.add(img(i), i < n ? VP_MS : VP_HOLD); if (!await rest(6 + Math.round(i / n * 93))) return null; }
  return G.end();
}
const vpB64 = b => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
/* « Noël 2026 » → solde-noel-2026.gif */
const vpName = tr => 'solde-' + (String(tr.name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'projet') + '.gif';

/* actions de cet écran (data-a) */
Object.assign(A, {
  vpOpen: () => { if (!vgNow) return; if (vgF) vgEnd(); ui.vp = { pc: false, k: null }; ui.sheet = 'vgif'; render(); vpPlay(); return true; },
  vpPc: v => { if (ui.vp && ui.vp.k == null) ui.vp.pc = !!v; },
  vpShare: () => {
    if (demo) { ui.sheet = null; ui.flash = 'Mode test : rien ne sort du téléphone.'; return; } const o = vgNow, me = ui.vp, X = me && me.k == null && o ? vfOpen(vpUnit()) : null; if (!X) return;
    me.k = 0; const name = vpName(o.tr), live = () => ui.vp === me && ui.sheet === 'vgif', say = f => { if (live()) { ui.sheet = null; ui.vp = null; } ui.flash = f; render(); };
    vpGif(X, (pc, img) => { if (!live()) return false; me.k = pc; const b = document.getElementById('vp-b'), cv = document.getElementById('vp-c'); if (b) b.textContent = `Préparation, ${pc} %`; if (cv && !vgStill()) { vpFit(cv); cv.getContext('2d').setTransform(1, 0, 0, 1, 0, 0); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); } return true; }).then(b => {
      if (!b || !live()) return; if (BR && BR.shareImage) { try { BR.shareImage(name, vpB64(b)); say('GIF enregistré dans Images › Solde'); } catch (e) { say('Partage impossible.'); } }
      else { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([b], { type: 'image/gif' })); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); say('GIF téléchargé'); }
    }, () => { if (live()) say('Animation impossible à créer.'); });
  }
});
