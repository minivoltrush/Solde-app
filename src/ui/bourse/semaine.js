/* Bourse · « Votre semaine en Bourse » : le récap du vendredi en cartes plein écran (le chiffre, jour par jour, le podium, vous et le marché,
   avec du recul, vos gestes, le pourquoi de Claude, partager), sa carte en tête de la page Bourse, la feuille qui monte une fois par semaine
   (du vendredi 17 h 35 au lundi) et l'image à partager.
   Dépend de : E.bourseWeek (calc/bourse-semaine.js), clLoad, clSync, clSyms (bourse/clotures.js), fx (bourse/cours.js), shortName (lignes.js),
   aiWrapHTML, aiWrap (ia/semaine.js), BR.shareImage.
   Règle : tout vient du calcul (clôtures gardées et ordres, lignes cotées seulement) ; le récap vit hors de #app (#wrap), pour qu'un rendu de
   l'écran derrière ne relance pas ses animations. Montants masqués si l'app les masque ; l'image partagée les masque d'office. */
const WRAP_IDX = [['^FCHI', 'CAC 40'], ['^GSPC', 'S&P 500']], WR_D = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi'], WR_DS = ['L', 'M', 'M', 'J', 'V'];
/* vendredi après la clôture de Paris (17 h 35) : la semaine en cours est celle du récap */
const wrapAfter = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() >= 17 * 60 + 35; };
const wrapMonNow = () => E.wrapMon(T(), wrapAfter());
function wrapData(mon) { try { return E.bourseWeek(S, T(), clLoad(), { mon, after: wrapAfter(), fx, idx: WRAP_IDX }); } catch (e) { return null; } }
/* formats : % au dixième (signe d'après l'arrondi), euros au centime ou arrondis, masqués si l'app masque les montants */
const wrPc = v => { const r = Math.round(v * 10) / 10; return (r > 0 ? '+' : r < 0 ? '−' : '') + num(Math.abs(r), 1) + ' %'; };
const wrHid = () => !!S.settings.hidden;
const wrEu = v => { const c = Math.round(v * 100); return wrHid() ? '•••• €' : (c > 0 ? '+' : c < 0 ? '−' : '') + fmt(Math.abs(c)); };
const wrE0 = v => { const r = Math.round(v); return wrHid() ? '••' : (r > 0 ? '+' : r < 0 ? '−' : '') + String(Math.abs(r)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' €'; };
const wrFmt = (v, f) => f === 'pct' ? wrPc(v) : wrEu(v);
function wrRange(w) {
  if (w.end < w.mon + 4) return 'Semaine du ' + dm(w.mon) + ', jusqu\'à ' + WR_D[w.end - w.mon];
  const a = E.parts(w.mon), b = E.parts(w.mon + 4); return a.m === b.m ? `Du ${a.d === 1 ? '1er' : a.d} au ${b.d} ${MOIS_L[b.m]}` : `Du ${dm(w.mon)} au ${dm(w.mon + 4)}`;
}
/* la phrase du premier écran : le fait le plus parlant */
/* un record minuscule (+0,1 % après des semaines de baisse) n'est pas un record : ni titre ni fait */
const wrBig = w => w.med != null ? w.mood !== 'calme' : Math.abs(w.pct) >= 0.5;
function wrHead(w) {
  const r = Math.round(w.pct * 10), sens = r > 0 ? 'hausse' : 'baisse';
  if (!r) return 'Une semaine à plat.';
  const big = wrBig(w);
  if (big && w.since >= 4) return `Votre plus forte ${sens} depuis ${w.since} semaines.`;
  if (big && w.since == null && w.span >= 8) return `Votre plus forte ${sens} ${w.span >= 52 ? 'sur un an' : 'depuis ' + w.span + ' semaines'}.`;
  if (w.streak >= 3) return `${w.streak}e semaine de ${sens} d'affilée.`;
  if (w.mood === 'calme') return 'Une semaine calme pour votre portefeuille.';
  if (w.mood === 'agitée') return 'Une semaine agitée pour votre portefeuille.';
  return r > 0 ? 'Une semaine dans le vert.' : 'Une semaine dans le rouge.';
}
/* devise des lignes hors euro, pour l'effet du change */
function wrCurName(w) { const c = [...new Set(w.lines.filter(y => y.cur && y.cur !== 'EUR').map(y => y.cur === 'GBp' || y.cur === 'GBX' ? 'GBP' : y.cur))]; return c.length === 1 ? ({ USD: 'Le dollar', GBP: 'La livre', CHF: 'Le franc suisse', JPY: 'Le yen' }[c[0]] || 'Le ' + c[0]) : 'Les devises'; }
const wrName = y => esc(shortName(S.invest.holdings[y.n] || { sym: y.sym, name: y.name }));

/* ---------- les dessins ---------- */
/* le cumul de la semaine, du vendredi précédent (0) au dernier jour connu */
function wrCurve(w) {
  const P = [{ x: 0, y: 0 }].concat(w.days.filter(y => !y.future).map((y, j) => ({ x: j + 1, y: y.cum }))), W = 300, H = 104;
  const lo = Math.min(0, ...P.map(p => p.y)), hi = Math.max(0, ...P.map(p => p.y)), sp = hi - lo || 1, X = x => 10 + x * (W - 20) / 5, Y = y => 8 + (hi - y) / sp * (H - 16);
  const d = P.map((p, j) => (j ? 'L' : 'M') + X(p.x).toFixed(1) + ' ' + Y(p.y).toFixed(1)).join('');
  return `<svg class="wr-curve wr-in" style="--d:160ms" viewBox="0 0 ${W} ${H + 20}" role="img" aria-label="Évolution jour par jour : ${w.days.filter(y => !y.future).map((y, j) => WR_D[j] + ' ' + wrPc(y.cum)).join(', ')}">
<line class="wr-zero" x1="4" x2="${W - 4}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}"/><path class="wr-path" pathLength="1" d="${d}"/>
${P.map((p, j) => `<circle class="wr-dot" cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="${j === P.length - 1 ? 5 : 3}" style="--d:${300 + j * 160}ms"/>`).join('')}
${WR_DS.map((l, j) => `<text x="${X(j + 1).toFixed(1)}" y="${H + 16}">${l}</text>`).join('')}</svg>`;
}
/* jour par jour : barres de part et d'autre de zéro, en euros arrondis (en % si les montants sont masqués) */
function wrDays(w) {
  const D = w.days, v = y => wrHid() ? y.pct : y.g, mp = Math.max(0, ...D.map(v)), mn = Math.max(0, ...D.map(y => -v(y))), tot = mp + mn, B = 150, top = 24;
  const y0 = top + (tot ? B * mp / tot : B / 2);
  const hh = tot ? y0 + (mn ? B * mn / tot + 24 : 4) : top + B + 24;
  return `<div class="wr-days" style="--z:${y0.toFixed(1)}px;height:${hh.toFixed(0)}px" role="img" aria-label="${D.map((y, j) => WR_D[j] + ' ' + (y.future ? 'à venir' : !y.open ? 'fermé' : wrHid() ? wrPc(y.pct) : wrE0(y.g))).join(', ')}">${D.map((y, j) => {
    if (y.future) return `<div class="wr-day"><span class="wr-off" style="top:${(y0 - 11).toFixed(1)}px">à venir</span></div>`;
    if (!y.open && !y.g) return `<div class="wr-day"><span class="wr-off" style="top:${(y0 - 11).toFixed(1)}px">fermé</span></div>`;
    const h = tot ? Math.max(2, Math.abs(v(y)) / tot * B) : 2, up = v(y) >= 0, lab = wrHid() ? wrPc(y.pct) : wrE0(y.g);
    return `<div class="wr-day"><i class="${up ? 'up' : 'dn'}" style="top:${(up ? y0 - h : y0).toFixed(1)}px;height:${h.toFixed(1)}px;--d:${120 + j * 90}ms"></i><b class="wr-in" style="top:${(up ? y0 - h - 19 : y0 + h + 4).toFixed(1)}px;--d:${300 + j * 90}ms">${lab}</b></div>`;
  }).join('')}</div><div class="wr-dl">${WR_D.map(d => `<span>${d.slice(0, 3)}.</span>`).join('')}</div>`;
}
/* barres horizontales de part et d'autre d'un axe : [nom, sous-titre, valeur, texte, classe] */
const wrBars = (R, cls) => {
  const mx = Math.max(...R.map(r => Math.abs(r[2]))) || 1, side = R.every(r => r[2] >= 0) ? ' pos' : R.every(r => r[2] <= 0) ? ' neg' : '', k = side ? 100 : 50;
  return R.map((r, j) => `<div class="${cls} wr-in" style="--d:${80 + j * 90}ms"><span class="wr-pn"><b>${r[0]}</b>${r[1] ? `<span>${r[1]}</span>` : ''}</span><span class="wr-pb${side}"><i class="${r[2] >= 0 ? 'up' : 'dn'}${r[4] ? ' ' + r[4] : ''}" style="width:${Math.max(1.5, Math.abs(r[2]) / mx * k).toFixed(1)}%;--d:${200 + j * 90}ms"></i></span><strong>${r[3]}</strong></div>`).join('');
};
const wrDot = t => /[.!?…]$/.test(t) ? t : t + '.';

/* ---------- les cartes ---------- */
function wrapCards(w) {
  const C = [], range = wrRange(w), hid = wrHid();
  /* 1. le chiffre */
  C.push({ th: 'blue', html: `<div class="wr-k wr-in">Votre semaine en Bourse</div>
<div class="wr-big num wr-in" style="--d:60ms" data-cu="${w.pct}" data-f="pct">${wrPc(w.pct)}</div>
<div class="wr-eur wr-in" style="--d:120ms"><span data-cu="${w.eur}" data-f="eur">${wrEu(w.eur)}</span>${w.budget != null && Math.abs(w.budget) >= 0.5 && !hid ? `<small>soit ${num(Math.abs(w.budget), 1)} jours de budget quotidien ${w.eur >= 0 ? 'gagnés' : 'perdus'}</small>` : ''}</div>
${wrCurve(w)}<div class="wr-h wr-in" style="--d:500ms">${wrHead(w)}</div>
<div class="wr-note wr-in" style="--d:600ms">Portefeuille : ${hid ? '•••• €' : fmt(Math.round(w.value * 100))} · lignes cotées</div>` });
  /* 2. jour par jour */
  const best = w.best && w.best.g > 0 ? w.best : null, worst = w.worst && w.worst.g < 0 ? w.worst : null, dn = y => WR_D[y.d - w.mon];
  C.push({ th: 'white', html: `<div class="wr-k wr-in">Jour par jour</div><div class="wr-h wr-in" style="--d:60ms">${best && (!worst || best.g >= -worst.g) ? `${dn(best)[0].toUpperCase() + dn(best).slice(1)}, votre meilleur jour.` : worst ? `${dn(worst)[0].toUpperCase() + dn(worst).slice(1)}, le jour le plus dur.` : 'Les séances de la semaine.'}</div>
${wrDays(w)}<div class="wr-facts wr-in" style="--d:700ms">${best ? `<div>Meilleur jour : ${dn(best)}<span>${hid ? wrPc(best.pct) : wrEu(best.g) + ' · ' + wrPc(best.pct)}</span></div>` : ''}${worst ? `<div>Pire jour : ${dn(worst)}<span>${hid ? wrPc(worst.pct) : wrEu(worst.g) + ' · ' + wrPc(worst.pct)}</span></div>` : ''}</div>` });
  /* 3. le podium */
  if (w.lines.length) {
    const top = w.lines.slice().sort((a, b) => Math.abs(b.eur) - Math.abs(a.eur)).slice(0, 5).sort((a, b) => b.eur - a.eur), rest = w.lines.filter(y => !top.includes(y)), lead = w.eur >= 0 ? top[0] : top[top.length - 1];
    C.push({ th: 'white', html: `<div class="wr-k wr-in">Ce qui a fait la semaine</div><div class="wr-h wr-in" style="--d:60ms">${w.lines.length === 1 ? wrDot('Une seule ligne cotée : ' + wrName(lead)) : wrDot((w.eur >= 0 ? 'En tête : ' : 'Le plus lourd : ') + wrName(lead))}</div>
<div>${wrBars(top.map(y => [wrName(y), y.pct != null ? 'cours ' + wrPc(y.pct) + (y.cur && y.cur !== 'EUR' ? ' en ' + esc(y.cur) : '') : '', y.eur, hid ? (y.pct != null ? wrPc(y.pct) : '') : wrEu(y.eur)]), 'wr-pod')}</div>
${rest.length ? `<div class="wr-note">Et ${rest.length} autre${rest.length > 1 ? 's' : ''} ligne${rest.length > 1 ? 's' : ''} : ${wrEu(rest.reduce((a, y) => a + y.eur, 0))}</div>` : ''}` });
  }
  /* 4. vous et le marché */
  const fxOn = w.fx != null && Math.abs(w.fx) >= 0.5;
  if (w.idx.length || fxOn) {
    const ref = w.idx.find(x => x.sym === '^FCHI') || w.idx[0], d = ref ? Math.round((w.pct - ref.pct) * 10) / 10 : null;
    C.push({ th: 'white', html: `<div class="wr-k wr-in">Vous et le marché</div><div class="wr-h wr-in" style="--d:60ms">${ref ? (!d ? `Au rythme du ${esc(ref.label)}.` : `${d > 0 ? 'Mieux' : 'Moins bien'} que le ${esc(ref.label)}, de ${num(Math.abs(d), 1)} point${Math.abs(d) >= 2 ? 's' : ''}.`) : 'Votre semaine et le change.'}</div>
<div>${wrBars([['Vous', 'votre portefeuille', w.pct, wrPc(w.pct), 'me']].concat(w.idx.map(x => [esc(x.label), x.sym === '^GSPC' ? 'en dollars' : '', x.pct, wrPc(x.pct)])), 'wr-pod wr-mk')}</div>
${fxOn ? `<div class="wr-facts wr-in" style="--d:500ms"><div>Effet du change : ${wrEu(w.fx)}<span>${wrCurName(w)} a ${w.fx > 0 ? 'gagné' : 'perdu'} du terrain face à l'euro.</span></div></div>` : ''}` });
  }
  /* 5. avec du recul */
  const W = w.weeks, mx = Math.max(...W.filter(x => x.has).map(x => Math.abs(x.pct))) || 1, sens = w.pct > 0 ? 'hausse' : 'baisse', F = [];
  if (w.streak >= 2) F.push([`${w.streak}e semaine de ${sens} d'affilée`, '']);
  const hd = wrHead(w);
  if (!wrBig(w) || /^Votre plus forte/.test(hd)) {} else if (w.since >= 4) F.push([`Plus forte ${sens} depuis ${w.since} semaines`, '']); else if (w.since == null && w.span >= 8 && Math.round(w.pct * 10)) F.push([`Plus forte ${sens} ${w.span >= 52 ? 'sur un an' : 'sur ' + w.span + ' semaines'}`, '']);
  if (w.mood) F.push([w.mood === 'calme' ? 'Semaine calme' : w.mood === 'agitée' ? 'Semaine agitée' : 'Semaine ordinaire', `${num(Math.abs(w.pct), 1)} % de variation, contre ${num(w.med, 1)} % une semaine ordinaire`]);
  F.push([`${wrPc(w.ytd)} depuis le 1er janvier`, (w.span >= 8 ? (w.dist > -0.05 ? 'Au plus haut sur un an' : `À ${num(-w.dist, 1)} % du plus haut sur un an`) + ' · ' : '') + 'hors versements']);
  C.push({ th: 'dark', html: `<div class="wr-k wr-in">Avec du recul</div><div class="wr-h wr-in" style="--d:60ms">Vos 52 dernières semaines.</div>
<div class="wr-grid" role="img" aria-label="Chaque case est une semaine, de la plus ancienne à celle-ci">${W.map((x, j) => `<i class="${!x.has ? 'no' : x.pct >= 0 ? 'up' : 'dn'}${j === W.length - 1 ? ' cur' : ''}" style="--a:${x.has ? (0.25 + 0.75 * Math.abs(x.pct) / mx).toFixed(2) : 1};--d:${100 + j * 14}ms"></i>`).join('')}</div>
<div class="wr-note">Une case par semaine, la dernière est celle-ci. Vert : hausse, rouge : baisse.</div>
<div class="wr-facts wr-in" style="--d:500ms">${F.slice(0, 4).map(([a, b]) => `<div>${a}${b ? `<span>${b}</span>` : ''}</div>`).join('')}</div>` });
  /* 6. vos gestes */
  const G = w.orders.map(o => [`${o.side === 'buy' ? 'Achat' : 'Vente'} : ${num(o.qty, o.qty % 1 ? 3 : 0)} ${wrName(o)}`, `${WR_D[Math.min(4, o.i - w.mon)] || dm(o.i)} · ${hid ? '•••• €' : fmt(Math.round(o.eur * 100))}`]);
  if (w.prog) G.push(['Prochain investissement programmé', `${hid ? '•••• €' : fmt(w.prog.a)} le ${dm(w.prog.next)}`]);
  w.fisc.forEach(x => G.push([`Votre ${x.env === 'PEA' ? 'PEA' : 'assurance vie'}${x.bank ? ' ' + esc(x.bank) : ''} ${x.done ? 'a eu' : 'aura'} ${x.years} ans le ${dm(x.at)}`, x.env === 'PEA' ? 'Retraits sans impôt sur les gains, prélèvements sociaux seulement.' : 'Abattement annuel sur les gains des rachats.']));
  if (G.length) C.push({ th: 'white', html: `<div class="wr-k wr-in">Vos gestes</div><div class="wr-h wr-in" style="--d:60ms">${w.orders.length ? `${w.orders.length} ordre${w.orders.length > 1 ? 's' : ''} cette semaine.` : 'Aucun ordre cette semaine.'}</div><div class="wr-facts">${G.map(([a, b], j) => `<div class="wr-in" style="--d:${120 + j * 90}ms">${a}<span>${b}</span></div>`).join('')}</div>` });
  /* 7. le pourquoi, par Claude */
  if (typeof aiWrapHTML === 'function' && (aiF('wrap') || aiF('wrapNum'))) C.push({ th: 'cl', html: aiWrapHTML(w) });
  /* 8. partager */
  const back = w.mon > E.weekMon(T()) - 51 * 7, next = w.mon < E.weekMon(T());
  C.push({ th: 'blue', html: `<div class="wr-k wr-in">${esc(range)}</div><div class="wr-big num wr-in" style="--d:60ms">${wrPc(w.pct)}</div><div class="wr-h wr-in" style="--d:120ms">${wrHead(w)}</div>
<div class="wr-acts wr-in" style="--d:200ms"><button class="wr-btn" data-a="wrapShare">Partager ma semaine</button><button class="wr-sw" data-a="wrapImgAmt" aria-pressed="${ui.wrap.amt ? 'true' : 'false'}">Montants dans l'image : ${ui.wrap.amt ? 'visibles' : 'masqués'}</button></div>
<div class="wr-nav wr-in" style="--d:260ms"><button class="wr-ghost" data-a="wrapWeek" data-v="-1" ${back ? '' : 'disabled'}>‹ Semaine d'avant</button><button class="wr-ghost" data-a="wrapWeek" data-v="1" ${next ? '' : 'disabled'}>Semaine d'après ›</button></div>
<div class="wr-note">Calculé sur le téléphone, d'après vos ordres et les clôtures : lignes cotées seulement, hors assurance vie. Pas un conseil en investissement.</div>` });
  return C;
}
/* une seule carte quand il n'y a rien à montrer : cours en chargement, ou aucune ligne cotée détenue */
function wrapEmpty(mon) {
  const busy = clSyms().some(s => !clOf(s) && !(ui.clFail || []).includes(s)) || !!clRun;
  return [{ th: 'blue', html: `<div class="wr-k">Votre semaine en Bourse</div><div class="wr-h">${busy ? 'Chargement des cours…' : 'Pas de ligne cotée détenue cette semaine.'}</div><div class="wr-note">Semaine du ${dm(mon)}.</div>
<div class="wr-nav"><button class="wr-ghost" data-a="wrapWeek" data-v="-1">‹ Semaine d'avant</button>${mon < E.weekMon(T()) ? '<button class="wr-ghost" data-a="wrapWeek" data-v="1">Semaine d\'après ›</button>' : ''}</div>` }];
}
/* dessine le récap dans #wrap (anim : rejouer les animations de la carte) */
function wrapDraw(anim) {
  let el = document.getElementById('wrap');
  if (!ui.wrap) { if (el) el.remove(); document.documentElement.classList.remove('wrap-on'); return; }
  const w = wrapData(ui.wrap.mon), C = w && !w.empty ? wrapCards(w) : wrapEmpty(ui.wrap.mon), k = ui.wrap.k = Math.max(0, Math.min(ui.wrap.k, C.length - 1)), c = C[k];
  if (!el) { el = document.createElement('div'); el.id = 'wrap'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Votre semaine en Bourse'); document.body.appendChild(el); }
  document.documentElement.classList.add('wrap-on');
  el.className = 'wr-' + c.th + (anim ? '' : ' still');
  el.innerHTML = `<div class="wr-segs" aria-hidden="true">${C.map((x, j) => `<i class="${j < k ? 'on' : j === k ? 'cur' : ''}"></i>`).join('')}</div>
<div class="wr-top"><span>${w && !w.empty ? esc(wrRange(w)) : ''}</span><button class="wr-x" data-a="wrapClose" aria-label="Fermer le récap">×</button></div>
<button class="wr-tap wr-l" data-a="wrapGo" data-v="-1" aria-label="Carte précédente"></button><button class="wr-tap wr-r" data-a="wrapGo" data-v="1" aria-label="${k < C.length - 1 ? 'Carte suivante' : 'Fermer le récap'}"></button>
<div class="wr-body">${c.html}</div><div class="wr-pos" aria-live="polite">${k + 1} / ${C.length}</div>`;
  if (anim) wrapCount(el);
}
/* les grands nombres défilent jusqu'à leur valeur (sauf mouvements réduits) ; le texte final est déjà en place */
function wrapCount(root) {
  try { if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch (e) {}
  root.querySelectorAll('[data-cu]').forEach(el => {
    if (wrHid() && el.dataset.f === 'eur') return; const v = Number(el.dataset.cu), f = el.dataset.f, fin = el.textContent, t0 = performance.now(), D = 900;
    const step = now => { if (!el.isConnected) return; const p = Math.min(1, (now - t0) / D); el.textContent = p < 1 ? wrFmt(v * (1 - Math.pow(1 - p, 3)), f) : fin; if (p < 1) requestAnimationFrame(step); };
    el.textContent = wrFmt(0, f); requestAnimationFrame(step);
  });
}
/* ouvrir : la semaine du récap (ou celle demandée) ; les clôtures se complètent en arrière-plan, Claude est appelé s'il est activé */
function wrapOpen(mon) {
  if (!S || !featOn('wrap')) return;
  const m = mon != null && isFinite(mon) ? Number(mon) : wrapMonNow();
  ui.wrap = { mon: m, k: 0, amt: false };
  if (m === wrapMonNow() && (S.invest.wrapSeen || 0) < m) { S.invest.wrapSeen = m; save(); }
  wrapDraw(true); wrapAI();
  clSync(false).then(() => { if (ui.wrap && ui.wrap.mon === m) { wrapDraw(false); wrapAI(); } }, () => {});
}
function wrapAI() { if (!ui.wrap || typeof aiWrap !== 'function') return; const w = wrapData(ui.wrap.mon); if (w && !w.empty) aiWrap(w, false); }
/* la feuille du vendredi : une fois par semaine, du vendredi 17 h 35 au lundi, cours à jour (après la synchronisation des clôtures) */
let wrapChecking = false;
async function wrapCheck() {
  if (!S || !featOn('wrap') || S.settings.wrapPop === false || ui.wrap || wrapChecking || !clSyms().length) return;
  const t = T(), mon = wrapMonNow(); if (t - mon > 7 || (S.invest.wrapSeen || 0) >= mon) return;
  wrapChecking = true; try { await clSync(false); } catch (e) {} wrapChecking = false;
  if ((ui.clFail || []).some(s => clSyms().includes(s)) || ui.sheet || ui.wrap || ui.wiz || ui.bg || ui.av || ui.pw || ui.picker || ui.guide) return;
  const w = wrapData(mon); if (!w || w.empty) return;
  S.invest.wrapSeen = mon; save(); ui.wrapPopMon = mon; ui.sheet = 'wrapPop'; render();
}
function wrapPopSheet() {
  const w = wrapData(ui.wrapPopMon != null ? ui.wrapPopMon : wrapMonNow()); if (!w || w.empty) return head('Votre semaine en Bourse') + '<div class="mut">Rien à montrer pour l\'instant.</div>';
  return `<div class="wr-pop"><div class="dt-k">Votre semaine en Bourse · ${esc(wrRange(w))}</div><div class="num ${tone(w.pct)}" style="font-size:72px;margin-top:6px">${wrPc(w.pct)}</div>
<div style="font-weight:650;font-size:16px">${wrEu(w.eur)}${w.idx.length ? `<span class="mut" style="font-weight:500"> · ${w.idx.map(x => esc(x.label) + ' ' + wrPc(x.pct)).join(' · ')}</span>` : ''}</div>
<div class="mut" style="margin-top:4px">${wrHead(w)}</div>${wrMini(w, 'wr-mini big')}
<div style="display:flex;gap:8px;margin-top:14px"><button class="btn pri" style="flex:1;min-height:48px" data-a="wrapOpen" data-v="${w.mon}">Voir le récap</button><button class="btn" style="min-height:48px" data-a="close">Plus tard</button></div>
<button class="link mut" data-a="wrapPopOff" style="margin-top:10px;font-size:12.5px;min-height:44px">Ne plus l'ouvrir tout seul (il reste dans Bourse)</button></div>`;
}
/* les cinq séances en petites barres */
function wrMini(w, cls) {
  const mx = Math.max(...w.days.map(y => Math.abs(y.pct))) || 1;
  return `<span class="${cls}" aria-hidden="true">${w.days.map(y => `<i class="${y.future ? 'no' : y.pct >= 0 ? 'up' : 'dn'}" style="height:${y.future ? 2 : Math.max(2, Math.abs(y.pct) / mx * 50).toFixed(1)}%"></i>`).join('')}</span>`;
}
/* la carte de la page Bourse : la semaine du récap, ouverte d'un toucher */
function wrapCard() {
  if (!featOn('wrap') || !clSyms().length) return '';
  const mon = wrapMonNow(), w = wrapData(mon); if (!w || w.empty) return '';
  return `<button class="dt-card wr-card" data-a="wrapOpen" data-v="${mon}">${wrMini(w, 'wr-mini')}<span class="grow"><span class="dt-k">${mon === E.weekMon(T()) ? 'Votre semaine en Bourse' : 'La semaine dernière en Bourse'}</span><strong><span class="${tone(w.pct)}">${wrPc(w.pct)}</span> · ${wrEu(w.eur)}</strong><span class="sub">${esc(wrRange(w))} · le récap en cartes</span></span><span class="mut" aria-hidden="true">›</span></button>`;
}

/* Pour la notification du vendredi (WrapReceiver.java, même calcul que E.bourseWeek quand la semaine n'a aucun ordre) : les lignes cotées,
   leur quantité et leur paire de change ; last : jour du dernier ordre (un ordre depuis lundi : notification sans chiffre) ; seen : lundi
   du dernier récap ouvert (déjà vu : pas de notification). */
function wrapSnap() {
  if (!featOn('wrap') || S.settings.wrapN === false) return { on: false };
  const t = T(), L = {}, CL = clLoad(); let last = -1;
  (S.invest.holdings || []).forEach(h => {
    (h.orders || []).forEach(o => { last = Math.max(last, o.i); });
    if (h.unlisted || h.avId || !h.sym) return; const q = E.position(h, t).qty; if (!(q > 0)) return;
    const p = E.fxPair((CL[h.sym] || {}).cur || (S.invest.cache[h.sym] || {}).cur || 'EUR'), x = L[h.sym] = L[h.sym] || { id: h.sym, q: 0, name: shortName(h), fp: p ? p[0] : '', fk: p ? p[1] : 1 };
    x.q = Math.round((x.q + q) * 1e6) / 1e6;
  });
  return { on: true, hid: !!S.settings.hidden, last, seen: S.invest.wrapSeen != null ? S.invest.wrapSeen : -1, lines: Object.values(L) };
}

/* Récap et investissement programmé côte à côte, d'un glissement : le récap d'abord tant qu'il est frais (du vendredi après la clôture au
   lundi), l'investissement programmé ensuite. La carte montrée est gardée (ui.wrSw) et rétablie après chaque rendu (wrSwFix). */
function wrapSwipe(a, b) {
  if (!a || !b) return a + b;
  const fresh = T() - wrapMonNow() <= 7, S2 = fresh ? [['wrap', a], ['prog', b]] : [['prog', b], ['wrap', a]], k = Math.max(0, S2.findIndex(x => x[0] === ui.wrSw));
  return `<div class="wr-carb"><div class="wr-car" data-sw="${S2.map(x => x[0]).join(',')}" data-k="${k}">${S2.map(x => x[1]).join('')}</div><div class="wr-dots" aria-hidden="true">${S2.map((x, j) => `<i${j === k ? ' class="on"' : ''}></i>`).join('')}</div></div>`;
}
function wrSwFix() { const el = document.querySelector('.wr-car'); if (el) el.scrollLeft = Number(el.dataset.k) * (el.clientWidth + 12); }
document.addEventListener('scroll', e => {
  const el = e.target; if (!el.classList || !el.classList.contains('wr-car')) return;
  const k = Math.round(el.scrollLeft / (el.clientWidth + 12)), K = el.dataset.sw.split(','); if (!K[k]) return;
  ui.wrSw = K[k]; el.dataset.k = k; el.nextElementSibling.querySelectorAll('i').forEach((d, j) => d.classList.toggle('on', j === k));
}, { capture: true, passive: true });

/* ---------- l'image à partager : 1080 × 1350, le chiffre, la courbe, les indices ; montants masqués d'office ---------- */
async function wrapImage(w, amt) {
  try { await Promise.all(['400 30px Archivo', '650 30px Archivo', '750 30px Archivo'].map(f => document.fonts.load(f))); } catch (e) {}
  const cv = document.createElement('canvas'), c = cv.getContext('2d'), W = 1080, H = 1350, pad = 84, font = (wt, px, cond) => { c.font = `${wt} ${px}px Archivo, sans-serif`; try { c.fontStretch = cond ? 'condensed' : 'normal'; } catch (e) {} };
  cv.width = W; cv.height = H; c.fillStyle = '#2236D9'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff';
  font(650, 30); c.globalAlpha = .75; c.fillText('MA SEMAINE EN BOURSE', pad, 150); c.globalAlpha = 1;
  font(400, 42); c.fillText(wrRange(w), pad, 210);
  font(750, 290, true); c.fillText(wrPc(w.pct), pad - 8, 490);
  let y = 490; if (amt && !S.settings.hidden) { font(650, 58); const c0 = Math.round(w.eur * 100); c.fillText((c0 > 0 ? '+' : c0 < 0 ? '−' : '') + fmt(Math.abs(c0)), pad, 580); y = 580; }
  /* la courbe */
  const P = [{ x: 0, y: 0 }].concat(w.days.filter(d => !d.future).map((d, j) => ({ x: j + 1, y: d.cum }))), top = y + 80, ch = 330, lo = Math.min(0, ...P.map(p => p.y)), hi = Math.max(0, ...P.map(p => p.y)), sp = hi - lo || 1;
  const X = x => pad + 10 + x * (W - 2 * pad - 20) / 5, Y = v => top + (hi - v) / sp * ch;
  c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 3; c.setLineDash([10, 12]); c.beginPath(); c.moveTo(pad, Y(0)); c.lineTo(W - pad, Y(0)); c.stroke(); c.setLineDash([]);
  c.strokeStyle = '#fff'; c.lineWidth = 9; c.lineJoin = 'round'; c.lineCap = 'round'; c.beginPath(); P.forEach((p, j) => j ? c.lineTo(X(p.x), Y(p.y)) : c.moveTo(X(p.x), Y(p.y))); c.stroke();
  P.forEach((p, j) => { c.beginPath(); c.arc(X(p.x), Y(p.y), j === P.length - 1 ? 15 : 9, 0, 7); c.fillStyle = '#fff'; c.fill(); });
  font(650, 30); c.textAlign = 'center'; c.globalAlpha = .75; WR_DS.forEach((l, j) => c.fillText(l, X(j + 1), top + ch + 60)); c.globalAlpha = 1; c.textAlign = 'left';
  /* la phrase et les indices */
  { const hd = wrHead(w).replace(/^Votre /, 'Ma ').replace('votre portefeuille', 'mon portefeuille'); let px = 44; font(650, px); while (c.measureText(hd).width > W - 2 * pad && px > 28) font(650, --px); c.fillText(hd, pad, top + ch + 150); }
  if (w.idx.length) { font(400, 36); c.globalAlpha = .85; c.fillText(w.idx.map(x => x.label + ' ' + wrPc(x.pct)).join('   ·   '), pad, top + ch + 215); c.globalAlpha = 1; }
  font(400, 26); c.globalAlpha = .6; c.fillText('Solde · calculé sur le téléphone', pad, H - 70); c.globalAlpha = 1;
  return cv.toDataURL('image/png');
}

/* actions de cet écran (data-a) */
Object.assign(A, {
  wrapOpen: v => { ui.sheet = null; render(); wrapOpen(v === '' || v == null ? null : Number(v)); return true; },
  wrapClose: () => { ui.wrap = null; wrapDraw(); return true; },
  wrapGo: v => { const w = wrapData(ui.wrap.mon), n = w && !w.empty ? wrapCards(w).length : 1, k = ui.wrap.k + Number(v); if (k >= n) return A.wrapClose(); ui.wrap.k = Math.max(0, k); wrapDraw(true); return true; },
  wrapWeek: v => { const m = ui.wrap.mon + 7 * Number(v); if (m > E.weekMon(T()) || m < E.weekMon(T()) - 51 * 7) return true; ui.wrap.mon = m; ui.wrap.k = 0; wrapDraw(true); wrapAI(); return true; },
  wrapImgAmt: () => { ui.wrap.amt = !ui.wrap.amt; wrapDraw(false); return true; },
  wrapShare: () => {
    const w = wrapData(ui.wrap.mon); if (!w || w.empty) return true;
    if (demo) { ui.flash = 'Mode test : rien ne sort du téléphone.'; render(); return true; }
    const name = 'solde-semaine-bourse-' + E.iso(w.mon) + '.png';
    wrapImage(w, ui.wrap.amt).then(url => {
      if (BR && BR.shareImage) { try { BR.shareImage(name, url.split(',')[1]); ui.flash = 'Image enregistrée dans Images › Solde'; } catch (e) { ui.flash = 'Partage impossible.'; } }
      else { const a = document.createElement('a'); a.href = url; a.download = name; a.click(); ui.flash = 'Image téléchargée'; }
      render();
    }, () => { ui.flash = 'Image impossible à créer.'; render(); });
    return true;
  },
  wrapPopOff: () => { S.settings.wrapPop = false; ui.sheet = null; save(); ui.flash = 'Le récap reste dans Bourse, le vendredi soir.'; }
});
document.addEventListener('keydown', ev => { if (!ui.wrap) return; if (ev.key === 'Escape') { A.wrapClose(); } else if (ev.key === 'ArrowRight') A.wrapGo(1); else if (ev.key === 'ArrowLeft') A.wrapGo(-1); });
