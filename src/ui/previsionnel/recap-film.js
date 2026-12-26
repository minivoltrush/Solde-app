/* Prévisionnel · le film du récap quand le reste d'un jour passe aux suivants (préfixe vf) : les cases « prévu » du départ s'affichent, chaque jour se
   remplit, puis ce qu'il n'a pas dépensé glisse sur les jours qui restent (sur le lendemain seul, avec un montant par jour) et un dépassement les
   rabaisse ; à la fin, les jours s'empilent et retrouvent le relief du récap. Les autres projets gardent le film simple (recap.js, vgTick).
   Dépend de : E.tripFilm (calc/recap-projet.js), vgNow, vgNum, vgName, VG_H (recap.js), blE (solde/bilan.js).
   Règle : le dessin est posé par-dessus le relief, sans rien changer à la page ; chaque image se calcule d'après l'heure seule, et le nombre en tête est
   toujours la somme de ce qui est dessiné. Une dépense notée n'est jamais en corail : seul ce qui part vers les jours suivants l'est. */
const vfE = x => { x = Math.max(0, Math.min(1, x)); return x < .5 ? 2 * x * x : 1 - Math.pow(2 - 2 * x, 2) / 2; }, vfL = (a, b, q) => a + (b - a) * q;
/* ce que le film montre : les cases de chaque jour (F), les morceaux de barre (Q : leur place dans le film, puis dans le relief) et les durées, en ms */
function vfOpen() {
  const { tr, C, g } = vgNow, F = E.tripFilm(S, tr, T(), C); if (!F || !g) return null;
  const P = C.steps, n = F.cols.length, Q = [], sh = k => F.cols.includes(k) ? F.share : 0; let o = 0;
  const at = P.map(s => s.cum - s.v); /* où en est la pile de chaque étape, dans le relief */
  F.parts.forEach(x => { F.cols.forEach((c, j) => Q.push({ c, a: o, h: x.a / n, s: 1, k: 'n', c2: x.k, a2: at[x.k] + j * x.a / n })); o += x.a / n; at[x.k] += x.a; });
  P.forEach((s, k) => { if (s.fut) return; let a = sh(k); const put = (h, c) => { if (h > 0) { Q.push({ c: k, a, h, k: c, c2: k, a2: at[k] }); a += h; at[k] += h; } }; const nt = s.noted - F.parts.filter(x => x.k === k).reduce((t, x) => t + x.a, 0); put(nt, C.items.some(x => x.life) ? 'n' : 'v'); put(s.life + Math.min(0, nt), 'v'); put(s.est, 'h'); /* un remboursement se retire de la vie du même jour */ });
  /* l'échelle : les cases et les barres ; une barre démesurée (un hôtel) est coupée en haut, son montant reste écrit */
  const top = k => Math.max(0, ...Q.filter(q => q.c === k).map(q => q.a + q.h)), cas = Math.max(...F.box, ...F.days.flatMap(d => d.box.concat(d.next || []))) + F.share, max = Math.max(cas, Math.min(cas * 2.4, Math.max(...P.map((s, k) => top(k)))));
  const D = P.map((s, k) => ({ s, k, d: F.days.find(d => d.k === k) })).filter(x => x.s.i != null && !x.s.fut), t1 = 1500, t2 = t1 + (F.split ? 800 : 0), q = Math.max(420, Math.min(1250, 6000 / D.length)), t3 = t2 + D.length * q, t4 = t3 + (C.done ? 500 : 200);
  return Object.assign(F, { Q, D, max, top, t1, t2, q, t3, t4, end: t4 + 950, lab: P.length < 8 });
}
/* une image ; vrai quand le film est fini. Après une pause (téléphone verrouillé), il reprend où il en était */
function vfTick(f, now) {
  if (f.t0 == null) f.t0 = now + 200; else if (now - f.vu > 500) f.t0 += now - f.vu; f.vu = now; const t = Math.max(0, now - f.t0); if (t >= f.F.end) return true; vfDraw(f.F, t); return false;
}
function vfDraw(F, t) {
  const { tr, C, g } = vgNow, P = C.steps, W = g.sw, m = vfE((t - F.t4) / 700), pad = vfL(W * (P.length > 9 ? .1 : .16), g.pad, m), w = W - 2 * pad, X = c => c * W + pad, mid = c => (c + .5) / P.length * 100;
  const Yf = v => VG_H - Math.max(0, Math.min(v, F.max)) / (F.max * 1.24) * VG_H, Yr = v => VG_H - Math.max(0, v) / g.mx * VG_H; let s = '', L = '';
  const rect = (x, y0, y1, c, o) => { if (y1 - y0 > .2 && !(o < .02)) s += `<rect x="${x.toFixed(1)}" y="${y0.toFixed(1)}" width="${w.toFixed(1)}" height="${(y1 - y0).toFixed(1)}" ${c === 'h' ? 'fill="url(#vg-hc)"' : `class="${c}"`}${o < 1 ? ` opacity="${o.toFixed(2)}"` : ''}/>`; };
  const say = (x, y, txt, o, c) => { if (o > .02) L += `<span class="${c || ''}" style="left:${c ? `clamp(${txt.length * 3.4}px,${x.toFixed(1)}%,calc(100% - ${txt.length * 3.4}px))` : x.toFixed(1) + '%'};top:${Math.max(15, y).toFixed(1)}px${o < 1 ? ';opacity:' + o.toFixed(2) : ''}">${txt}</span>`; };
  const z = t < F.t2 ? -1 : Math.min(F.D.length, Math.floor((t - F.t2) / F.q)), cur = F.D[z], p = cur ? (t - F.t2 - z * F.q) / F.q : 0, r = vfE(p / .36), e = vfE((p - .46) / .44), sp = F.split ? vfE((t - F.t1) / 600) : 0;
  const up = k => { const j = F.D.findIndex(x => x.k === k); return j < 0 ? (P[k].fut ? 0 : vfE((t - 300) / 600)) : j < z ? 1 : j === z ? r : 0; }; /* payé avant : là dès le départ */
  /* les cases : celles du départ, puis celles que laisse chaque jour passé */
  const nd = F.D.slice(0, Math.max(0, z)).filter(x => x.d).length, d = cur && cur.d, last = nd ? F.days[nd - 1] : null, B = j => { /* la case du jour j */
    if (j < nd) return null; const v = last && last.next ? last.next[j - nd] : last ? last.box[j - nd + 1] : F.box[j]; if (!d) return v;
    const w = vfL(v, d.box[j - nd], r); return j === nd || !d.next ? w : vfL(w, d.next[j - nd - 1], e); }; /* une dépense payée hors des jours les baisse déjà en montant */
  F.cols.forEach((c, j) => { const b = B(j); if (b == null || m >= 1) return; const a = vfE((t - 150 - j * Math.min(200, 700 / F.cols.length)) / 400), here = d && j === nd, base = F.share + (here ? Math.max(0, d.apart) * r : 0), o = a * (here && d.next ? 1 - vfE((p - .46) / .2) : 1) * (1 - m);
    const lo = F.split && sp < 1 ? F.share * sp : base; if (b + base - lo > 0) rect(X(c), Yf(base + b * a), Yf(lo), 'b', o); if (F.lab && t < F.t1 + 200) say(mid(c), Yf(F.share + b) - 2, blE(F.share + b), vfE((t - 500 - j * 120) / 250) * (1 - vfE((t - F.t1) / 200))); });
  /* les barres : dans le film, puis à leur place dans le relief */
  P.forEach((x, k) => { if (!x.fut && x.cum - x.v > 0 && m > 0) rect(X(k), Yr(Math.min(x.cum - x.v, x.cum)), VG_H, 'u', m); });
  F.Q.forEach(q => { const u = q.s ? sp : up(q.c); if (!u) return; const S0 = q.s ? 0 : F.cols.includes(q.c) ? F.share : 0, hi = q.s ? (q.a + q.h) * u : Math.min(q.a + q.h, S0 + (F.top(q.c) - S0) * u), lo = q.s ? q.a * u : q.a; if (hi <= lo) return;
    rect(vfL(X(q.c), X(q.c2), m), vfL(Yf(hi), Yr(q.a2 + hi - lo), m), vfL(Yf(lo), Yr(q.a2), m), q.k, 1); });
  if (F.lab && m < 1) P.forEach((x, k) => { const v = F.top(k), u = up(k); if (v > 0 && u > .9) say(mid(k), Yf(v) - 2, blE(v), (u - .9) * 10 * (1 - vfE(m * 3))); });
  /* ce qui glisse : le reste en blanc, un dépassement en corail */
  if (d && d.next && d.next.length && p > .46) {
    const J = F.own ? [0] : d.next.map((x, j) => j), n = J.length, a0 = F.share + Math.max(0, d.apart), h = Math.abs(d.left) / n, plus = d.left > 0, from = a0 + (plus ? d.use : Math.max(0, d.use - Math.abs(d.left))), dl = d.next[0] - d.box[1], o = (plus ? .5 : .9) * (1 - vfE((p - .84) / .12)), arc = Math.sin(Math.PI * Math.max(0, Math.min(1, (p - .46) / .44))) * 12;
    if (Math.abs(d.left) >= 50) J.forEach(j => { const c = F.cols[nd + 1 + j], y0 = F.share + Math.min(d.box[1 + j], d.next[j]), y1 = F.share + Math.max(d.box[1 + j], d.next[j]); rect(vfL(X(d.k), X(c), e), vfL(Yf(from + (j + 1) * h), Yf(y1), e) - arc, vfL(Yf(from + j * h), Yf(y0), e) - arc, plus ? 'l' : 'k', o); });
    if (Math.abs(dl) >= 50 && F.q >= 600) { const c0 = F.cols[nd + 1], c1 = F.cols[nd + J.length]; say((mid(c0) + mid(c1)) / 2, Yf(F.share + Math.max(...J.map(j => Math.max(d.box[1 + j], d.next[j])))) - 15, (dl > 0 ? '+ ' : '− ') + blE(Math.abs(dl)) + (n > 1 ? ' par jour' : ''), vfE((p - .5) / .14) * (1 - vfE((p - .93) / .07)), 'g'); }
  } else if (d && d.next && !d.next.length && d.left >= 50 && p > .46) { const a0 = F.share + Math.max(0, d.apart) + d.use; rect(X(d.k), Yf(a0 + d.left) - 14 * e, Yf(a0) - 14 * e, 'l', .5 * (1 - e)); }
  /* le nombre en tête : ce qui est dessiné */
  const spent = Math.round(F.early * up(0) * (P[0].i == null ? 1 : 0) + F.split * sp + F.D.reduce((v, x, j) => v + (x.s.v - F.parts.filter(y => y.k === x.k).reduce((a, y) => a + y.a, 0)) * (j < z ? 1 : j === z ? r : 0), 0));
  const page = document.querySelector('.page.vg.play'), box = document.getElementById('vg-g'), pn = document.getElementById('vg-p'); if (!page || !box || !pn) return; page.classList.add('plan'); page.style.setProperty('--m', m.toFixed(2));
  let el = document.getElementById('vf'); if (!el) { el = document.createElement('div'); el.id = 'vf'; el.className = 'vf'; box.appendChild(el); }
  const z1 = Math.max(0, (t - F.t4 - 700) / 250); el.style.opacity = 1 - z1; if (z1) page.style.setProperty('--k', 1); /* le vrai relief, dessous, prend la place */
  el.innerHTML = `<svg viewBox="0 0 1000 ${VG_H}" preserveAspectRatio="none" aria-hidden="true">${s}</svg>${L}`;
  const same = F.box.every(b => Math.abs(b - F.box[0]) < 1), rest = tr.budget - spent, first = t < F.t1, A = first ? same ? `Votre budget, ${blE(F.share + F.box[0])} prévus par jour` : 'Votre budget, et le prévu de chaque jour' : t < F.t2 ? 'Dépenses réparties sur tous les jours' : cur ? vgName(tr, cur.s) : C.done ? 'Dépensé en tout' : `Dépensé jusqu'ici, jour ${C.now} sur ${C.n}`;
  pn.querySelector('.vg-a').textContent = A; pn.querySelector('.num').innerHTML = vgNum(first ? tr.budget : spent, false);
  pn.querySelector('.vg-v').innerHTML = first ? '' : cur || t < F.t2 ? `<span class="vg-w${rest < 0 ? ' ko' : ''}">${rest < 0 ? `<b>${blE(-rest)}</b> au-dessus de votre budget` : `Il reste <b>${blE(rest)}</b> sur ${blE(tr.budget)}`}</span>` : vgVerdict();
}
