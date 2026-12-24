/* Bourse · racheter une ligne, pour voir (feuille ui.sheet = 'again', depuis la fiche d'une ligne ; ui.again : { k : son rang, n : parts }).
   On glisse un nombre de parts : le prix moyen, la marge avant de perdre et la part de la ligne dans les titres suivent, sur la courbe de la fiche.
   Dépend de : E.buyMore, buyTop, buyAt, buyPos (calc/ligne.js), lineEur, lnCost, lnCur (fiche.js), ui.detail.P (la courbe déjà lue), newOrder (ordres.js).
   Règle : une simulation, au dernier cours et hors frais. Rien n'est noté avant « Noter cet achat », qui ouvre l'ordre à compléter. */
const raOk = (h, q) => !isUnlisted(h) && !h.avId && q && q.price > 0 && fx(q.cur) != null && E.position(h).qty > 0;
/* la ligne proposée dans la fiche */
const raRow = (h, q, k) => raOk(h, q) ? `<button class="row" data-a="raOpen" data-v="${k}"><span class="grow">Et si vous en rachetiez ?<span class="sub">ce que deviendraient votre prix moyen et son poids</span></span><span class="mut" aria-hidden="true">›</span></button>` : '';
function raData() {
  const k = ui.again.k, h = S.invest.holdings[k], q = S.invest.cache[h.sym], qty = E.position(h).qty, fk = fx(q.cur), pe = q.price * fk, t = T();
  const tot = S.invest.holdings.reduce((s, x) => { const L = x.avId ? null : lineEur(x, S.invest.cache[x.sym]); return s + (L ? L.ve : 0); }, 0), last = (h.orders || []).filter(o => o.side === 'buy').sort((a, b) => b.i - a.i)[0];
  const P = ((ui.detail && ui.detail.k === k && ui.detail.P) || []).filter(p => p.t < t).concat({ t, v: q.price });
  return { h, q, qty, pe, frac: Math.abs(qty - Math.round(qty)) > 1e-6, top: E.buyTop(qty, pe, last && last.qty), last: last && last.qty, u: lnCur(h, q), P, L: { qty, avg: lnCost(h, q), px: q.price, k: fk, tot } };
}
/* la courbe, le prix moyen d'après en trait plein, celui d'aujourd'hui en pointillé ; l'échelle ne bouge pas pendant qu'on glisse */
function raChart(D, R) {
  const P = D.P, a0 = D.L.avg, px = D.L.px, u = esc(D.u); if (P.length < 3) return '';
  const lab = v => num(v) + ' ' + D.u, W = 342, H = 204, X1 = W - 12 - Math.max(...[px, a0 || px, R.avg || px].map(v => lab(v).length)) * 6.7, V = P.map(p => p.v).concat(a0 == null ? [] : a0), lo = Math.min(...V), hi = Math.max(...V), up = a0 == null || px >= a0;
  const T0 = up ? 12 : 26, B0 = up ? 30 : 12, f = x => x.toFixed(1), Y = v => T0 + (hi - v) / ((hi - lo) || 1) * (H - T0 - B0), X = t => (t - P[0].t) / ((P[P.length - 1].t - P[0].t) || 1) * X1, col = up ? '#0F7A36' : '#C8261B';
  const cur = P.map((p, k) => (k ? 'L' : 'M') + f(X(p.t)) + ' ' + f(Y(p.v))).join(''), yp = Y(px), dot = `<circle cx="${f(X1)}" cy="${f(yp)}" r="4.5" fill="${col}" stroke="#FDFDFC" stroke-width="2"/>`;
  /* les valeurs à droite, au bout de chaque trait, jamais l'une sur l'autre */
  const say = [{ y: yp, t: lab(px), c: col, w: 700 }].concat(a0 == null ? [] : [{ y: Y(R.avg), t: lab(R.avg), c: '#101114', w: 700 }, { y: Y(a0), t: lab(a0), c: '#8A8D96', w: 500 }]).sort((x, y) => x.y - y.y);
  say.forEach((x, k) => { x.p = Math.max(x.y, k ? say[k - 1].p + 15 : 9); }); for (let k = say.length - 1, m = H - 6; k >= 0; k--, m -= 15) say[k].p = Math.min(say[k].p, m);
  const vals = say.map(x => `<text x="${f(X1 + 10)}" y="${f(x.p + 4.3)}" font-size="12.5" font-weight="${x.w}" fill="${x.c}">${esc(x.t)}</text>`).join('');
  if (a0 == null) return `<svg class="ra-g" viewBox="0 0 ${W} ${H}" role="img" aria-label="Le cours"><path d="${cur}" fill="none" stroke="${col}" stroke-width="2.4" stroke-linejoin="round"/>${dot}${vals}</svg>`;
  const y1 = Y(R.avg), y0 = Y(a0), gap = Math.abs(y0 - y1), s = up ? 1 : -1;
  /* les deux noms, du côté où la courbe est la plus loin de leurs traits */
  const far = (a, b) => Math.min(...P.filter(p => X(p.t) >= a && X(p.t) <= b).map(p => Math.min(Math.abs(Y(p.v) - y1), Math.abs(Y(p.v) - y0)))), rgt = far(X1 * .55, X1) >= far(0, X1 * .45);
  const name = (y, t, c, w) => `<text x="${rgt ? f(X1 - 2) : 0}"${rgt ? ' text-anchor="end"' : ''} y="${f(y)}" font-size="12.5" font-weight="${w}" fill="${c}" stroke="#FDFDFC" stroke-width="4" stroke-linejoin="round" paint-order="stroke">${t}</text>`;
  const under = y => y + 15, over = y => y - 6, side = (y, k) => k > 0 ? under(y) : over(y);
  return `<svg class="ra-g" viewBox="0 0 ${W} ${H}" role="img" aria-label="Le cours, votre prix moyen aujourd'hui et après cet achat"><defs><clipPath id="ra-u"><path d="M0 0H${f(X1)}V${f(y1)}H0Z"/></clipPath><clipPath id="ra-d"><path d="M0 ${f(y1)}H${f(X1)}V${H}H0Z"/></clipPath></defs>
<path d="${cur}V${f(y1)}H0Z" fill="#0F7A36" fill-opacity=".15" clip-path="url(#ra-u)"/><path d="${cur}V${f(y1)}H0Z" fill="#C8261B" fill-opacity=".14" clip-path="url(#ra-d)"/><path d="${cur}" fill="none" stroke="${col}" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M0 ${f(y0)}H${f(X1 + 4)}" stroke="#8A8D96" stroke-width="1.6" stroke-dasharray="3 4"/><path d="M0 ${f(y1)}H${f(X1 + 4)}" stroke="#101114" stroke-width="2.2"/>${name(side(y0, s), 'aujourd\'hui', '#8A8D96', 500)}${name(side(y1, gap >= 19 ? s : -s), 'votre prix moyen, après', '#101114', 650)}${dot}${vals}</svg>`;
}
/* deux pourcentages, au dixième si l'arrondi cache la différence */
const raPc = (a, b) => { const d = Math.round(a) === Math.round(b) ? 1 : 0; return [num(a, d) + ' %', num(b, d) + ' %']; };
function raBody(D) {
  const n = ui.again.n, R = E.buyMore(D.L, n), u = esc(D.u), row = (l, a, b) => `<div class="ra-l"><span class="grow">${l}</span><span class="mut">${a}</span><i aria-hidden="true">→</i><b>${b}</b></div>`;
  const g = R.gap0 == null ? null : raPc(Math.abs(R.gap0), Math.abs(R.gap)), p = raPc(R.part0, R.part);
  return `${raChart(D, R)}<div class="ra-t">${R.avg == null ? '' : row('Prix moyen', num(D.L.avg) + ' ' + u, num(R.avg) + ' ' + u)}${g ? row(R.gap0 <= 0 ? 'Baisse avant de perdre' : 'Hausse pour ne plus perdre', g[0], g[1]) : ''}${R.part0 > 99.95 ? '' : row('Part de vos titres', p[0], p[1])}</div>`;
}
const raHead = D => { const n = ui.again.n; return `<b class="num">${num(n, n % 1 ? 3 : 0)}</b><span class="grow">${n < 2 ? 'part' : 'parts'}</span><strong>${money(Math.round(E.buyMore(D.L, n).cost * 100))}</strong>`; };
function againSheet() {
  const h = S.invest.holdings[ui.again.k]; if (!h || !raOk(h, S.invest.cache[h.sym])) return head('Et si vous en rachetiez ?') + '<div class="mut">Il faut un cours pour essayer un achat : revenez une fois la Bourse actualisée.</div>';
  const D = raData(), f = E.buyPos(ui.again.n, D.top);
  return `<div class="ra-h"><button class="link" data-a="raBack">‹ ${esc(shortName(D.h))}</button><button class="link" data-a="close">Fermer</button></div><h1 class="ra-q">Et si vous en rachetiez ?</h1><div><div class="ra-n" id="ra-n">${raHead(D)}</div>
<input id="ra-r" class="ra-r" type="range" min="0" max="1000" step="1" value="${Math.round(f * 1000)}" style="--f:${(f * 100).toFixed(1)}%" data-in="again" aria-label="Nombre de parts"></div><div id="ra-b">${raBody(D)}</div>
<div><button class="btn pri ra-go" data-a="raNote">Noter cet achat</button><div class="mut ra-s">Au dernier cours, hors frais. Rien n'est noté pour l'instant.</div></div>`;
}
/* le doigt glisse : seuls les chiffres et la courbe se redessinent, le curseur reste sous le doigt */
function raIn(el) {
  const D = raData(), f = Number(el.value) / 1000, n = E.buyAt(f, D.top, D.pe, D.frac); el.style.setProperty('--f', (f * 100).toFixed(1) + '%'); if (n === ui.again.n) return;
  ui.again.n = n; const a = document.getElementById('ra-n'), b = document.getElementById('ra-b'); if (a) a.innerHTML = raHead(D); if (b) b.innerHTML = raBody(D);
}
Object.assign(A, {
  /* au départ : comme le dernier achat, sinon environ 300 € */
  raOpen: v => { ui.again = { k: Number(v), n: 1 }; ui.sheet = 'again'; const h = S.invest.holdings[ui.again.k]; if (!h || !raOk(h, S.invest.cache[h.sym])) return; const D = raData(), w = D.last && !S.settings.hidden ? D.last : 300 / D.pe; ui.again.n = D.frac ? Number(w.toFixed(4)) : Math.max(1, Math.min(D.top, Math.round(w))); },
  raBack: () => { ui.sheet = 'detail'; if (!ui.detail || ui.detail.k !== ui.again.k) return A.openDetail(String(ui.again.k)); },
  raNote: () => { const n = ui.again.n; A.newOrder(String(ui.again.k)); ui.form.qty = String(n).replace('.', ','); }
});
