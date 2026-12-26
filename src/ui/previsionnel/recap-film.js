/* Prévisionnel · le film du récap d'un projet (préfixe vf). Chaque dépense a sa fiche, à côté du total : son nom, son montant, ce qu'elle ôte à chaque
   jour. Elle se laisse lire, se pose sur son jour et laisse la place à la suivante ; la vie du jour a la sienne. Une dépense répartie se coupe en
   parts égales, une par jour. Quand le reste d'un jour passe aux suivants, les cases « prévu » s'affichent d'abord, et ce reste glisse (sur le lendemain
   seul, avec un montant par jour) ; à la fin, les jours s'empilent et retrouvent le relief du récap. Sinon, les fiches vont droit sur le relief.
   Dépend de : E.tripFilm, E.tripActs (calc/recap-projet.js), vgNow, vgNum, vgName, vgLife, vgUp, vgLine, vgVerdict, VG_H (recap.js), blE (solde/bilan.js), trE.
   Règle : le dessin est posé par-dessus le relief, sans rien changer à la page ; chaque image se calcule d'après l'heure seule (vfAt, en pixels), et le
   nombre en tête est toujours la somme de ce qui est posé. Une dépense notée n'est jamais en corail : seul ce qui part vers les jours suivants l'est. */
const vfE = x => { x = Math.max(0, Math.min(1, x)); return x < .5 ? 2 * x * x : 1 - Math.pow(2 - 2 * x, 2) / 2; }, vfL = (a, b, q) => a + (b - a) * q;
/* les mots d'une ligne de fiche : son nom, et ce qu'elle change aux jours */
const vfNm = (C, r) => r.m === 'life' || r.m === 'est' ? vgUp(vgLife(C, r.m === 'est')) : r.l.length > 1 ? r.l.join(', ') : r.l[0] + (r.n > 1 ? ' × ' + r.n : '');
const vfEf = (F, r, U) => r.q === 'split' ? U.t(Math.round(r.a / F.cols.length)) + ' par jour' : !U.pc && Math.abs(r.cut || 0) >= 50 ? `${U.b(Math.abs(r.cut))} de ${r.cut > 0 ? 'moins' : 'plus'} par jour` : '';
/* comment un montant s'écrit, en rond (b) ou exact (t) : en euros ; le film partagé peut aussi le dire en parts du budget (recap-partage.js) */
const vfEuro = { b: v => blE(v), t: v => trE(v) };

/* le film : ses fiches (A) et leur horaire, en ms (t0 : elle arrive, off : elle part, t1 : elle est posée ; s0, s1 : le reste du jour glisse), le chemin
   de chaque morceau jusqu'au relief (at : le bas de chaque jour), et l'échelle des cases */
function vfOpen(U) {
  const o = vgNow, { tr, C, g } = o; U = U || vfEuro; if (!g) return null; const F = E.tripFilm(S, tr, T(), C), A = E.tripActs(C, F), P = C.steps, n = F ? F.cols.length : 0, nb = P.filter(s => !s.fut).length; if (!A.length) return null;
  const by = P.map(() => []), split = A.filter(a => a.k == null), at = P.map(s => s.cum - s.v), days = F ? F.days : []; A.forEach(a => { if (a.k != null) by[a.k].push(a); a.R.forEach(r => { r.nm = vfNm(C, r); r.ef = vfEf(F, r, U); }); });
  /* payé ce jour-là, mais réparti ; un remboursement du même jour s'en retire dans le relief (q) */
  const paid = P.map((s, k) => split.reduce((v, a) => v + a.R[0].P.reduce((x, p) => x + (p.k === k ? p.a : 0), 0), 0)); split.forEach(a => a.R[0].P.forEach(p => { p.q = Math.max(0, Math.min(1, P[p.k].noted / paid[p.k])); p.at = at[p.k]; at[p.k] += p.a * p.q; }));
  /* le temps de lire, au premier passage d'un nom ; ce qui explique (une dépense répartie, le premier reste, le premier dépassement) garde son allure,
     le reste va plus vite quand il y a beaucoup à montrer */
  let d0 = 0; const time = f => {
    const vu = new Set(), G = {}; let t = F ? 1500 : 200, neuf = 0; const len = s => { if (!s) return 0; if (vu.has(s)) return 3; vu.add(s); neuf = 1; return s.length; }; d0 = 0;
    A.forEach((a, i) => {
      const nx = A[i + 1], q = F ? 320 : Math.min(300, 2100 / nb), d = days.find(x => x.k === a.k), end = !nx || nx.k !== a.k, part = a.k == null; neuf = 0; const ms = 150 + Math.min(1300, 280 + 26 * a.R.reduce((s, r) => s + len(r.nm) + len(r.ef), 0)), v = part ? 1 : neuf ? (1 + f) / 2 : f; if (!part && !d0) d0 = t;
      a.t0 = t; a.in = 150 * v; a.off = a.R.length ? t + ms * v : t; a.t1 = a.off + (part ? 420 + 260 * Math.min(1, n / 5) : a.R.length ? Math.max(230, 340 * f) : q * 1.6); a.s1 = 0; a.g = 0;
      t = a.R.length ? a.off + 100 : t + q; if (part && end) t = a.t1 + 200;
      if (!end || !d || !d.next) return; const w = d.left > 0 ? 1 : -1, on = Math.abs(d.left) >= 50 && (d.next.length || w > 0); a.g = on && !G[w] ? w : 0; if (on) G[w] = 1;
      a.s0 = a.t1 + 30; a.s1 = a.s0 + (a.g ? 1250 : on ? 640 * f : 160 * f); t = a.g ? a.s1 - 130 : on ? a.s0 + (a.s1 - a.s0) * .55 : a.s1;
    });
    return Math.max(...A.map(a => Math.max(a.t1, a.s1)));
  };
  let f = 1, t4 = time(1); for (let i = 0; i < 4 && t4 - d0 > 9500 && f > .4; i++) { f = Math.max(.4, f * 9500 / (t4 - d0)); t4 = time(f); } t4 += C.done ? 450 : 200;
  /* l'échelle : les cases et les barres ; une barre démesurée (un hôtel) est coupée en haut, son montant reste écrit */
  const top = P.map((s, k) => s.fut ? 0 : Math.max(0, s.v - paid[k]) + (F && F.cols.includes(k) ? F.share : 0));
  const cas = F ? Math.max(...F.box, ...days.flatMap(d => d.box.concat(d.next || []))) + F.share : 1, max = Math.max(cas, Math.min(cas * 2.4, ...[Math.max(...top)]));
  return { o, U, F, A, by, split, paid, at, top, max, t4, end: t4 + (F ? 950 : 400), t1: F ? 1500 : 0, lab: !!F && P.length < 8, days };
}
/* une image ; vrai quand le film est fini. Après une pause (téléphone verrouillé), il reprend où il en était */
function vfTick(f, now) {
  if (f.t0 == null) f.t0 = now + 200; else if (now - f.vu > 500) f.t0 += now - f.vu; f.vu = now; const t = Math.max(0, now - f.t0) * Math.max(1, f.F.end / 16000); /* jamais plus de seize secondes */ if (t >= f.F.end) return true; vfShow(f.F, t); return false;
}
/* ce qu'on voit à l'instant t, en pixels. G : { W : largeur du dessin, x, y, w, h : la place de la fiche } ; rend R : les rectangles, L : les montants posés sur
   le dessin, K : les textes des fiches, a, n, v : la ligne, le nombre et le reste en tête, m : du film (0) au relief (1), up : les jours finis */
function vfAt(X, t, G) {
  const { tr, C, g } = X.o, { U, F, A, max } = X, P = C.steps, z1 = G.W / 1000, W = g.sw * z1, m = F ? vfE((t - X.t4) / 700) : 1, pad = vfL(W * (P.length > 9 ? .1 : .16), g.pad * z1, m), w = W - 2 * pad, x = c => c * W + pad, mid = c => (c + .5) * W;
  const Yf = v => VG_H - Math.max(0, Math.min(v, max)) / (max * 1.24) * VG_H, Yr = v => VG_H - Math.max(0, Math.min(v, g.mx)) / g.mx * VG_H, n = F ? F.cols.length : 0, dj = F ? Math.min(70, 260 / n) : 0, R = [], L = [], K = [], up = [];
  /* où en est une fiche dans son vol ; ses parts, quand elle est répartie, partent l'une après l'autre (j) */
  const u1 = (a, j) => t >= a.t1 ? 1 : vfE((t - a.off - (j || 0) * dj) / (a.t1 - a.off - (a.k == null ? (n - 1) * dj : 0))), u = a => a.k == null ? F.cols.reduce((s, c, j) => s + u1(a, j), 0) / n : u1(a);
  const rect = (x, y, w, h, c, o, r) => { if (h > .04 && w > .2 && !(o < .02)) R.push({ x, y, w, h, c, o: o == null ? 1 : o, r: r || 0 }); }, say = (x, y, s, o, c) => { if (o > .02) L.push({ x, y: Math.max(c ? 11 : 15, y), s, o: Math.min(1, o), c: c || '' }); };
  const solo = !C.items.some(i => i.life), col = r => r.m === 'est' ? 'h' : r.m === 'life' || solo ? 'v' : 'n';
  /* une part posée, dans sa case puis dans le relief (h2 : sa hauteur là-bas) ; un filet la sépare de celle du dessous */
  const put = (c, lo, h, cl, c2, lo2, h2) => { if (!(h > 0 || (h2 > 0 && m))) return; const y0 = vfL(Yf(lo + h), Yr(lo2 + h2), m), y1 = vfL(Yf(lo), Yr(lo2), m), gap = lo > 0 && y1 - y0 > 3 ? 1 - m : 0; rect(vfL(x(c), x(c2), m), y0, w, y1 - y0 - gap, cl); };
  /* ce qu'un jour a déjà reçu : noté, vie, estimé ; ap : hors de sa case */
  const pile = k => { const o = { n: 0, v: 0, e: 0, ap: 0 }; X.by[k].forEach(a => { const z = u(a); if (!z) return; a.R.forEach(r => { o[r.m === 'life' ? 'v' : r.m === 'est' ? 'e' : 'n'] += r.a * (r.m === 'back' ? z : z >= 1 ? 1 : 0); if (r.q === 'apart') o.ap += r.a * z; }); if (a.mute) ['n', 'v', 'e'].forEach(q => { o[q] += a.mute[q] * z; }); }); return o; };
  const on = k => !!F && F.cols.includes(k), sh = X.split.reduce((s, a) => s + (t >= a.t1 ? a.R[0].a / n : 0), 0), shz = j => X.split.reduce((s, a) => s + u1(a, j) * a.R[0].a / n, 0);

  /* les cases : celles du départ, puis celles que laisse chaque jour passé ; une dépense à part les baisse en se posant */
  if (F && m < 1) {
    const E2 = X.days.map(d => { const L = X.by[d.k], z = L[L.length - 1], ap = L.filter(a => a.R.some(r => r.q === 'apart')), s = ap.reduce((v, a) => v + a.R.reduce((y, r) => y + (r.q === 'apart' ? Math.abs(r.a) : 0), 0), 0); return { r: s ? ap.reduce((v, a) => v + u(a) * a.R.reduce((y, r) => y + (r.q === 'apart' ? Math.abs(r.a) : 0), 0), 0) / s : vfE((t - L[0].t0) / 300), e: d.next ? (t - z.s0) / (z.s1 - z.s0) : 0 }; });
    F.cols.forEach((c, j) => {
      let v = F.box[j], ap = 0, o = vfE((t - 150 - j * Math.min(200, 700 / n)) / 400) * (1 - m);
      X.days.forEach((d, q) => { if (q > j) return; v = vfL(v, d.box[j - q], E2[q].r); if (q < j && d.next) v = vfL(v, d.next[j - q - 1], vfE(E2[q].e)); if (q === j) { ap = Math.max(0, pile(c).ap); if (d.next) o *= 1 - vfE(E2[q].e / .4); } });
      if (v > 0) { const y0 = Yf(F.share + ap + v * vfE((t - 150) / 700)), y1 = Yf(shz(j) + ap); rect(x(c), y0, w, y1 - y0, 'b', o); }
      if (X.lab) say(mid(c), Yf(F.share + F.box[j]) - 2, U.b(F.share + F.box[j]), vfE((t - 500 - j * 120) / 250) * (1 - vfE((t - X.t1 + 60) / 200)));
    });
    /* ce qui glisse : le reste en blanc, un dépassement en corail */
    X.days.forEach((d, q) => {
      const p = E2[q].e; if (!(p > 0 && p < 1) || !d.next) return; const e = vfE(p), J = F.own ? [0] : d.next.map((y, j) => j), N = J.length, a0 = F.share + Math.max(0, d.apart), plus = d.left > 0, abs = Math.abs(d.left);
      if (!d.next.length) { if (d.left >= 50) { const y0 = Yf(a0 + d.use + d.left), y1 = Yf(a0 + d.use); rect(x(d.k), y0 - 14 * e, w, y1 - y0, 'l', .5 * (1 - e)); } return; }
      if (abs < 50) return; const h = abs / N, from = a0 + (plus ? d.use : Math.max(0, d.use - abs)), dl = d.next[0] - d.box[1], o = (plus ? .5 : .9) * (1 - vfE((p - .84) / .14)), arc = Math.sin(Math.PI * p) * 12;
      J.forEach(j => { const c = F.cols[q + 1 + j], lo = F.share + Math.min(d.box[1 + j], d.next[j]), hi = F.share + Math.max(d.box[1 + j], d.next[j]), y0 = vfL(Yf(from + (j + 1) * h), Yf(hi), e) - arc; rect(vfL(x(d.k), x(c), e), y0, w, vfL(Yf(from + j * h), Yf(lo), e) - arc - y0, plus ? 'l' : 'k', o); });
      if (Math.abs(dl) >= 50) { const s = (dl > 0 ? '+ ' : '− ') + U.b(Math.abs(dl)) + (N > 1 ? ' par jour' : ''), lw = s.length * 3.4, rt = k => (X.lab ? Math.max(x(k) + w, mid(k) + U.b(X.top[k]).length * 3.3) : x(k) + w) + 4, yb = k => Yf(X.top[k]) - (X.lab ? 18 : 3); let cx = Math.max(lw, Math.min(G.W - lw, (mid(F.cols[q + 1]) + mid(F.cols[q + N])) / 2)), y = Yf(F.share + Math.max(...J.map(j => Math.max(d.box[1 + j], d.next[j])))) - 15;
        /* jamais sur une barre posée, ni sur son montant : à côté de la dernière s'il y a la place, sinon au-dessus */
        if (cx - lw < rt(d.k) && y > yb(d.k) && rt(d.k) + 2 * lw <= G.W) cx = rt(d.k) + lw; for (let k = 0; k <= d.k; k++) if (cx - lw < rt(k)) y = Math.min(y, yb(k)); say(cx, y, s, vfE((p - .12) / .2) * (1 - vfE((p - .9) / .1)), 'g'); }
    });
  }
  /* les barres : les parts réparties, puis ce que chaque jour a reçu */
  if (F) { let b = 0; X.split.forEach(a => { if (t < a.t1) return; a.R[0].P.forEach(p => { F.cols.forEach((c, j) => put(c, b, p.a / n, col(a.R[0]), p.k, p.at + j * p.a * p.q / n, p.a * p.q / n)); b += p.a / n; }); }); }
  P.forEach((s, k) => {
    if (s.fut) return; const D = X.by[k], z = D[D.length - 1], was = s.cum - s.v; if (!F && t >= z.t1) return up.push(k); const b0 = X.by[k - 1], vu = F ? m : vfE((t - (b0 ? b0[b0.length - 1].t1 : 0)) / 180); if (vu) rect(x(k), Yr(Math.min(was, s.cum)), w, VG_H - Yr(Math.min(was, s.cum)), 'u', vu);
    if (t < D[0].off) return; const o = pile(k), H = d => { const r = Math.min(0, o.n + d); return [Math.max(0, o.n), Math.max(0, o.v + r), Math.max(0, o.e + Math.min(0, o.v + r))]; }, H1 = H(0), H2 = H(X.paid[k]); let lo = on(k) ? sh : 0, a2 = X.at[k]; /* un remboursement se retire de la vie du même jour */
    [solo ? 'v' : 'n', 'v', 'h'].forEach((cl, i) => { put(k, lo, H1[i], cl, k, a2, H2[i]); lo += H1[i]; a2 += H2[i]; });
    if (!F) { const ov = Math.max(was, tr.budget); if (a2 > ov && C.total >= tr.budget * .4) rect(x(k), Yr(a2), w, Yr(ov) - Yr(a2), 'o'); }
    if (X.lab && X.top[k] > 0) say(mid(k), Yf(X.top[k]) - 2, U.b(X.top[k]), (t - z.t1 + 40) / 160 * (1 - vfE(m * 3)));
  });
  /* les fiches : à leur place, puis en route vers leur jour ; la suivante attend dessous */
  A.slice().reverse().forEach(a => {
    if (!a.R.length || t < a.t0 || t >= a.t1) return; const i = vfE((t - a.t0) / a.in), N = a.R.length, h = (G.h - 2 * (N - 1)) / N, p = (t - a.off) / (a.t1 - a.off), tx = i * (1 - vfE(p / (a.k == null ? .13 : .35))), up = r => r.m !== 'back', sum = R => R.reduce((s, r) => s + (up(r) ? r.a : 0), 0);
    /* dessous, ce qui est arrivé avant elle : les parts déjà faites, ou le reste de son jour */
    let lo = a.k == null ? X.split.slice(0, X.split.indexOf(a)).reduce((s, b) => s + b.R[0].a / n, 0) : X.by[a.k].slice(0, X.by[a.k].indexOf(a)).reduce((s, b) => s + sum(b.R), 0), a2 = a.k == null ? 0 : X.at[a.k] + lo; if (a.k != null && on(a.k)) lo += F.share;
    a.R.forEach((r, j) => {
      const x0 = G.x + 8 * (1 - i), y0 = G.y + (N - 1 - j) * (h + 2), cl = col(r), H = r.q === 'split' ? r.a / n : r.a; if (a.mute && r.m === 'life') { lo += Math.max(0, a.mute.n); a2 += Math.max(0, a.mute.n); }
      const T0 = F ? Yf(lo + H) : Yr(a2 + H), T1 = F ? Yf(lo) : Yr(a2), go = (X0, W0, c, z, zs, part) => { const H0 = vfL(h, T1 - T0, T1 - T0 > h ? z : zs), W1 = part ? Math.min(vfL(W0, w, zs), vfL(W0, W, z) - 1.5) : vfL(W0, w, zs); const o = { x: vfL(X0 + W0 / 2, x(c) + w / 2, z) - W1 / 2, y: vfL(y0 + h, T1, z) - H0, w: W1, h: H0 }; if (cl === 'h') rect(o.x, o.y, W1, H0, 'e', i * (1 - zs), 7 * (1 - zs)); /* un fond clair, pour lire sur les hachures */ rect(o.x, o.y, W1, H0, cl, i, 7 * (1 - zs)); return o; }, sq = p => 1 - Math.pow(1 - Math.max(0, Math.min(1, p)), 2.6);
      let b = { x: x0, y: y0, w: G.w, h }; if (!up(r)) rect(x0, y0, G.w, h, cl, i * (1 - vfE(p)), 7);
      else if (r.q === 'split') { if (p <= 0) rect(x0, y0, G.w, h, cl, i, 7); else F.cols.forEach((c, j) => go(x0 + j * G.w / n, G.w / n, c, u1(a, j), sq((t - a.off - j * dj) / (a.t1 - a.off - (n - 1) * dj)), true)); }
      else { b = go(x0, G.w, a.k, vfE(p), sq(p)); lo += r.a; a2 += r.a; }
      if (tx > .02) K.push({ b, w: G.w, h, o: tx, N, s: r.nm, v: (up(r) ? '' : '+ ') + (N > 1 && Math.abs(r.a) >= 100 ? U.b : U.t)(Math.abs(r.a)), e: N > 1 ? '' : r.ef });
    });
  });
  A.forEach(a => { if (!a.g || t < a.s0 || t >= a.s1) return; const o = vfE((t - a.s0) / 160) * (1 - vfE((t - a.s1 + 200) / 200)), d = X.days.find(y => y.k === a.k); if (a.g < 0) rect(G.x, G.y, G.w, G.h, 'k', o, 7); K.push({ b: G, w: G.w, h: G.h, o, N: 1, c: a.g > 0 ? 'g' : '', s: a.g > 0 ? 'Pas dépensé' : 'Dépassement', v: U.t(Math.round(Math.abs(d.left))), e: !d.next.length ? 'reste du budget' : (a.g > 0 ? 'pour ' : 'pris sur ') + (F.own ? 'le lendemain' : 'les jours suivants') }); });
  /* en tête : la ligne du moment, ce qui est posé, ce qui reste */
  const now = A.filter(a => t >= a.t0).pop(), intro = !!F && (!now || t < X.t1), fin = t >= X.t4 - 200, spent = Math.round(A.reduce((s, a) => { const z = u(a); return z ? s + z * (a.R.reduce((v, r) => v + r.a, 0) + (a.mute ? a.mute.n + a.mute.v + a.mute.e : 0)) : s; }, 0)), same = F && F.box.every(b => Math.abs(b - F.box[0]) < 1);
  const line = fin ? vgLine(C) : intro ? same ? `Votre budget, ${U.b(F.share + F.box[0])} prévus par jour` : 'Votre budget, et le prévu de chaque jour' : !now ? vgName(tr, P[A[0].k]) : now.k == null ? `Répartie sur les ${n} jours` : vgName(tr, P[now.k]);
  return { R, L, K, up, m: F ? m : vfE((t - X.t4) / 380), z: F ? Math.max(0, (t - X.t4 - 700) / 250) : 0, a: line, n: intro ? tr.budget : spent, v: intro ? null : tr.budget - spent, fin };
}
/* la fiche tient à droite du total, de la ligne du jour jusqu'au bas du nombre */
function vfPlace(X, box, pn) {
  if (X.G && X.G.W === box.clientWidth) return X.G; const b = box.getBoundingClientRect(), p = pn.getBoundingClientRect(), q = pn.querySelector('.vg-v').getBoundingClientRect(), W = box.clientWidth, w = Math.round(W * .41); return X.G = { W, w, x: W - w, y: p.top - b.top, h: q.top - p.top - 9 };
}
function vfShow(X, t) {
  const { tr } = vgNow, page = document.querySelector('.page.vg.play'), box = document.getElementById('vg-g'), pn = document.getElementById('vg-p'); if (!page || !box || !pn) return; page.classList.add(X.F ? 'plan' : 'fil');
  const s = vfAt(X, t, vfPlace(X, box, pn)); page.style.setProperty('--m', s.m.toFixed(3)); if (s.z) page.style.setProperty('--k', 1); /* le vrai relief, dessous, prend la place */
  let el = document.getElementById('vf'); if (!el) { el = document.createElement('div'); el.id = 'vf'; el.className = 'vf'; el.setAttribute('aria-hidden', 'true'); box.appendChild(el); } el.style.opacity = 1 - s.z; const N = v => v.toFixed(1), G = document.querySelectorAll('#vg-s .vg-k'); s.up.forEach(k => { if (G[k]) G[k].style.opacity = 1; });
  el.innerHTML = `<svg viewBox="0 0 ${X.G.W} ${VG_H}"><defs><pattern id="vf-hc" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 5L5 0" stroke="#fff" stroke-width="1.3"/></pattern></defs>${s.R.map(r => `<rect x="${N(r.x)}" y="${N(r.y)}" width="${N(r.w)}" height="${N(r.h)}" ${r.c === 'h' ? 'fill="url(#vf-hc)"' : `class="${r.c}"`}${r.r > .5 ? ` rx="${N(r.r)}"` : ''}${r.o < 1 ? ` opacity="${r.o.toFixed(2)}"` : ''}/>`).join('')}</svg>${s.L.map(l => `<span class="${l.c}" style="left:${N(l.x)}px;top:${N(l.y)}px${l.o < 1 ? ';opacity:' + l.o.toFixed(2) : ''}">${l.s}</span>`).join('')}${s.K.map(k => `<div class="vf-k" style="left:${N(k.b.x)}px;top:${N(k.b.y)}px;width:${N(k.b.w)}px;height:${N(k.b.h)}px;opacity:${k.o.toFixed(2)}"><div class="vf-t${k.c ? ' ' + k.c : ''}${k.N > 2 || (k.N > 1 && k.h < 38) ? ' q' : k.N > 1 ? ' r' : ''}" style="width:${k.w}px;height:${N(k.h)}px"><b>${esc(k.s)}</b><div><i class="num">${k.v}</i>${k.e ? `<small>${k.e}</small>` : ''}</div></div></div>`).join('')}`;
  pn.querySelector('.vg-a').textContent = s.a; pn.querySelector('.num').innerHTML = vgNum(s.n, false);
  pn.querySelector('.vg-v').innerHTML = s.v == null ? '' : s.fin ? vgVerdict() : `<span class="vg-w${s.v < 0 ? ' ko' : ''}">${s.v < 0 ? `<b>${blE(-s.v)}</b> au-dessus de votre budget` : `Il reste <b>${blE(s.v)}</b> sur ${blE(tr.budget)}`}</span>`;
}
