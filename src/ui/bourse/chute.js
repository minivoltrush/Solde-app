/* Bourse · « Et si le marché chutait ? » (option settings.chute, activée d'office ; vue ui.view = 'chute', onglet Bourse). On tire le rond
   rouge vers le bas : ce que vaudrait le portefeuille, et le jour où il retrouverait sa valeur d'aujourd'hui, avec et sans les versements.
   ui.chP : la baisse choisie, en %. L'entrée est la dernière carte du carrousel, après les lignes (bourseTop, bourse/semaine.js) : jamais
   sous la courbe ni en haut de la page, ce n'est pas une fonction de tous les jours.
   Dépend de : E.fall, fallAt, fallSpan, fallPast, FALL_RATE (calc/chute.js), E.progPlans (calc/programme.js), loadPf (bourse.js), lineEur, cashAll,
   acctCash (comptes.js), ucVal (epargne/assurance-vie.js), projInfo (epargne/projets.js), patriData, ntTotal (patrimoine), blE (solde/bilan.js).
   Règles : la même baisse pour toutes les lignes ; les espèces, les livrets et les comptes ne bougent pas. Une simulation : rien n'est
   enregistré. Les baisses passées sont de vrais chiffres (FALLS, calc/chute.js), jamais arrondis pour faire joli. */
const CH_MIN = 10, CH_MAX = 60, CH_H = 214, CH_TOP = 1.35, CH_X0 = 96, CH_X1 = 132, CH_W = 340;
/* les raccourcis : un creux ordinaire, puis trois vraies baisses de l'indice Monde */
const CH_P = [[10, 'un creux'], [21, 'avril 2025'], [34, 'mars 2020'], [55, '2008']];
const chHand = () => Math.max(CH_MIN, Math.min(CH_MAX, ui.chP || 34));
/* ce qui baisse (les lignes) et ce qui ne bouge pas (espèces, collection classée en Bourse), en centimes ; versé chaque mois vers la Bourse */
function chData() {
  const t = T(), CI = colOn() && S.collect && S.collect.on !== false && S.collect.cat === 'invest' && S.collect.v ? colVal(S.collect) : 0;
  const m = Math.round(S.invest.holdings.reduce((s, h) => { const L = h.avId ? null : lineEur(h, S.invest.cache[h.sym]); return s + (L ? L.ve : 0); }, 0) * 100), cash = Math.round(cashAll() * 100) + CI;
  return { v: m + cash, m, cash, month: E.progPlans(S, t).filter(p => p.kind === 'inv').reduce((s, p) => s + p.month, 0) };
}
const chOn = () => featOn('chute') && S.invest.holdings.length > 0;
const chWhen = n => { const P = E.parts(T()), m = P.m + n; return MOIS_C[m % 12] + ' ' + (P.y + Math.floor(m / 12)); };
const chDur = n => { const y = Math.floor(n / 12), m = n % 12; return n < 24 ? n + ' mois' : y + ' ans' + (m ? ' et ' + m + ' mois' : ''); };
const chPc = p => '−' + p + '\u00a0%';
/* la carte du carrousel : le temps pour remonter d'abord */
function chCard() {
  if (!chOn()) return ''; const D = chData(); if (!(D.m > 0)) return ''; const f = E.fall(D, 34);
  return `<button class="dt-card" data-a="chOpen"><svg class="ch-i" width="44" height="38" viewBox="0 0 44 38" aria-hidden="true"><path d="M2 14l7-3 6 2 5-6" stroke="#0F7A36"/><path d="M20 7l4 10 2-3 4 16" stroke="#C8261B"/><path d="M30 30l12-15" stroke="#2236D9"/></svg><span class="grow"><span class="dt-k">Et si le marché chutait ?</span><strong>À ${chPc(34)}, ${f.back != null ? 'remonté en ' + chDur(f.back) : 'il resterait ' + blE(f.low)}</strong><span class="sub">${f.back != null ? `avec vos ${blE(D.month)} par mois` : 'et le temps pour remonter'}</span></span><span class="mut" aria-hidden="true">›</span></button>`;
}
/* ---------- la page ---------- */
const chY = (D, v) => CH_H - v / (D.v * CH_TOP) * CH_H;
/* les six derniers mois du portefeuille, jusqu'à sa valeur du jour ; [[part de la largeur, centimes]] */
function chPast(D) {
  const d = loadPf('6mo'), P = (d.pts || []).map(p => [E.toDay(p[0]), Math.round(p[1] * 100) + D.cash - Math.round(cashAll() * 100)]).filter(p => p[1] > 0), t = T(), a = P.length ? P[0][0] : t - 183;
  return { from: a, L: P.length < 2 ? [[0, D.v], [1, D.v]] : P.map(([i, v]) => [(i - a) / Math.max(1, t - a), v]).concat([[1, D.v]]) };
}
function chSvg(D, p, f) {
  const n1 = x => x.toFixed(1), Y = v => n1(chY(D, v)), N = E.fallSpan(f), X = n => CH_X1 + n / N * (CH_W - CH_X1), put = f.back != null, K = [], q = Math.max(1, Math.ceil(N / 60)); for (let n = 0; n < N; n += q) K.push(n); K.push(N);
  const road = w => K.map(n => n1(X(n)) + ' ' + Y(E.fallAt(D, p, n, w))).join('L'), past = chPast(D).L.map(([x, v]) => n1(x * CH_X0) + ' ' + Y(v)).join('L'), dv = D.v - f.low, w = CH_X1 - CH_X0;
  const drop = [[0, 0], [.24, .16], [.42, .44], [.58, .35], [1, 1]].map(([x, k]) => n1(CH_X0 + x * w) + ' ' + Y(D.v - k * dv)).join('L'), A = road(put), sv = (d, c, x) => `<path d="M${d}" fill="none" stroke="${c}" ${x || 'stroke-width="2.4"'} stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
  return `<svg viewBox="0 0 ${CH_W} ${CH_H}" preserveAspectRatio="none" role="img" aria-label="Le portefeuille après une baisse de ${p} %"><line x1="0" x2="${CH_W}" y1="${Y(D.v)}" y2="${Y(D.v)}" stroke="#8A8D96" stroke-dasharray="3 4" vector-effect="non-scaling-stroke"/><path d="M0 ${CH_H}L${past}L${CH_X0} ${CH_H}Z" fill="#0F7A36" fill-opacity=".09"/><path d="M${A}L${CH_W} ${CH_H}L${CH_X1} ${CH_H}Z" fill="#2236D9" fill-opacity=".07"/>${sv(past, '#0F7A36', 'stroke-width="2"')}${put ? sv(road(false), '#8A8D96', 'stroke-width="2" stroke-dasharray="5 4"') : ''}${sv(drop, '#C8261B')}${sv(A, '#2236D9', 'stroke-width="2.6"')}<line x1="${CH_X0}" x2="${CH_X0}" y1="0" y2="${CH_H}" stroke="#101114" stroke-width="1.2" vector-effect="non-scaling-stroke"/></svg>`;
}
/* le point du retour, et sa date */
function chMark(D, f) {
  const b = f.back != null ? f.back : f.alone; if (b == null) return ''; const x = (CH_X1 + b / E.fallSpan(f) * (CH_W - CH_X1)) / CH_W * 100, y = chY(D, D.v).toFixed(1);
  return `<i class="ch-d" style="left:${x.toFixed(1)}%;top:${y}px"></i><span class="ch-m" style="left:${Math.max(46, Math.min(86, x - 4)).toFixed(1)}%;top:${y}px"><b>${blE(D.v)}</b>${chWhen(b)}</span>`;
}
function chSay(p) {
  const x = E.fallPast(p), s = x.same; if (s) return `L'indice Monde a perdu ${p} % jusqu'en ${MOIS_L[s.m]} ${s.y}, puis a mis ${chDur(s.b)} à remonter.`;
  return x.n ? `Depuis ${x.from}, l'indice Monde a perdu au moins ${p} % ${x.n > 1 ? 'à ' + x.n + ' reprises' : 'une seule fois, en 2008'}.` : `Depuis ${x.from}, l'indice Monde n'a jamais perdu autant.`;
}
const chAll = D => { const uc = S.invest.holdings.reduce((s, h) => s + (h.avId ? ucVal(h) : 0), 0); return { was: ntTotal(patriData()), uc }; };
/* les projets d'épargne : ceux qui comptent sur la Bourse un par un, les autres ensemble */
function chProj() {
  const L = (S.projects || []).map(p => { const x = projInfo(p); return { nm: p.name || 'Projet', goal: p.goal, cur: x.cur, on: x.L.length + x.B.length > 0, m: x.bv - x.B.reduce((s, a) => s + Math.round(acctCash(a) * 100), 0) }; }).filter(x => x.on && x.goal > 0);
  return { hit: L.filter(x => x.m > 0).slice(0, 4), safe: L.filter(x => !(x.m > 0)) };
}
const chRow = (l, s, v, w) => `<div class="ch-r"><span class="grow"><b>${l}</b><span class="sub">${s}</span></span><span class="ch-v">${v}<small>${w}</small></span></div>`;
function chRows(D, p, f, A, P) {
  const b = f.back != null ? f.back : f.alone, no = 'plus de 50 ans', far = f.alone == null ? no : f.alone > 24 ? String(E.parts(T()).y + Math.floor((E.parts(T()).m + f.alone) / 12)) : chWhen(f.alone);
  return chRow('Revenir à ' + blE(D.v), f.back != null ? `dont ${blE(f.put)} versés par vous` : `sans rien verser, à ${E.FALL_RATE} % par an`, b == null ? no : chWhen(b), f.back != null ? 'sans rien verser : ' + far : b == null ? '' : 'dans ' + chDur(b)) +
    chRow('Votre patrimoine', 'vos livrets et vos comptes ne bougent pas', blE(A.was - f.lost - Math.round(A.uc * p / 100)), 'au lieu de ' + blE(A.was)) +
    (D.month > 0 ? chRow('Vos prochains achats', `les mêmes ${blE(D.month)} par mois`, `+${Math.round((100 / (100 - p) - 1) * 100)} % de parts`, 'des cours plus bas') : '') +
    P.hit.map(x => { const v = x.cur - Math.round(x.m * p / 100), ok = v >= x.goal; return chRow(`Projet « ${esc(x.nm)} »`, 'en partie en Bourse', ok ? 'Toujours atteint' : blE(v), ok ? blE(v) + ' pour ' + blE(x.goal) : (x.cur >= x.goal ? 'pour ' + blE(x.goal) : 'au lieu de ' + blE(x.cur))); }).join('') +
    (P.safe.length ? chRow(P.safe.length > 1 ? P.safe.length + ' projets' : `Projet « ${esc(P.safe[0].nm)} »`, P.safe.length > 1 ? 'leur argent est sur vos livrets' : 'son argent est sur vos livrets', P.safe.length > 1 ? 'Pas touchés' : 'Pas touché', P.safe.length > 1 ? P.safe.slice(0, 2).map(x => esc(x.nm)).join(', ') + (P.safe.length > 2 ? '…' : '') : 'objectif : ' + blE(P.safe[0].goal)) : '');
}
const chHead = (D, p, f, A) => `<div class="mut ch-t"><span>Votre portefeuille à ${chPc(p)}</span><span>${blE(D.v)} aujourd'hui</span></div><div class="num" style="font-size:64px;margin:4px 0 8px">${blE(f.low)}</div><span class="badge down">−${blE(f.lost)}</span>${A.was > 0 ? ` <span class="badge down">Patrimoine ${chPc(Math.round((f.lost + A.uc * p / 100) / A.was * 100))}</span>` : ''}`;
const chPills = p => CH_P.map(([k, l]) => `<button data-a="chPick" data-v="${k}" aria-pressed="${k === p}"${k === p ? ' class="on"' : ''}><b>${chPc(k)}</b>${l}</button>`).join('');
let chNow = null; /* ce que la page montre, gardé le temps d'un geste */
function chView() {
  const D = chData(), back = `${backLink()}<h1>Et si le marché chutait ?</h1>`;
  if (!(D.m > 0)) return `<main class="page">${back}<div class="mut">Vos lignes de Bourse n'ont pas encore de cours : revenez ici une fois connecté.</div></main>`;
  const p = chHand(), f = E.fall(D, p), A = chAll(D), P = chProj(), y = chY(D, f.low).toFixed(1), G = chPast(D); chNow = { D, A, P };
  return `<main class="page ch">${back}
<div class="bleed blue" id="ch-top" style="padding:16px 18px">${chHead(D, p, f, A)}</div>
<section><div class="ch-g" id="ch-g"><div id="ch-svg">${chSvg(D, p, f)}</div><div id="ch-mk">${chMark(D, f)}</div>
<div class="ch-h" id="ch-h" role="slider" tabindex="0" aria-orientation="vertical" aria-label="Baisse du marché, à glisser" aria-valuemin="${CH_MIN}" aria-valuemax="${CH_MAX}" aria-valuenow="${p}" aria-valuetext="moins ${p} %" style="top:${y}px"><svg width="20" height="24" viewBox="0 0 20 24" aria-hidden="true"><path d="M5 8l5-5 5 5M5 16l5 5 5-5M10 3v18"/></svg><span>glissez</span></div></div>
<div class="ch-ax"><span>${dm(G.from)}</span><b style="left:${(CH_X0 / CH_W * 100).toFixed(1)}%">aujourd'hui</b><span id="ch-end">${chWhen(E.fallSpan(f))}</span></div>
<div class="mut pf-leg">${f.back != null ? `<span>Trait plein : avec vos ${blE(D.month)} par mois</span><span>pointillés : sans rien verser</span>` : '<span>Trait bleu : la remontée, sans rien verser</span>'}</div>
<div class="ch-p" id="ch-p" role="group" aria-label="Baisses déjà vues">${chPills(p)}</div><p class="ch-s" id="ch-s">${chSay(p)}</p></section>
<section><h2>Ce que ça change pour vous</h2><div id="ch-r">${chRows(D, p, f, A, P)}</div></section>
<div class="mut" style="font-size:12px">La même baisse pour toutes vos lignes, puis une remontée prudente de ${E.FALL_RATE} % par an : depuis ${E.fallPast(0).from}, chaque baisse de l'indice Monde a été effacée plus vite. Indice Monde : MSCI World en euros, hors dividendes. Une simulation, pas une prévision ni un conseil.</div></main>`;
}
/* pendant le geste : le rond reste, le reste suit ; une petite vibration sur une baisse qui a vraiment eu lieu */
function chTo(p) {
  p = Math.max(CH_MIN, Math.min(CH_MAX, Math.round(p))); if (!chNow || p === chHand()) return; ui.chP = p; const $i = id => document.getElementById(id), h = $i('ch-h'); if (!h) return;
  const { D, A, P } = chNow, f = E.fall(D, p); h.style.top = chY(D, f.low).toFixed(1) + 'px'; h.setAttribute('aria-valuenow', p); h.setAttribute('aria-valuetext', 'moins ' + p + ' %');
  $i('ch-top').innerHTML = chHead(D, p, f, A); $i('ch-svg').innerHTML = chSvg(D, p, f); $i('ch-mk').innerHTML = chMark(D, f); $i('ch-end').textContent = chWhen(E.fallSpan(f)); $i('ch-p').innerHTML = chPills(p); $i('ch-s').textContent = chSay(p); $i('ch-r').innerHTML = chRows(D, p, f, A, P);
  if (navigator.vibrate && E.fallPast(p).same) try { navigator.vibrate(6); } catch (e) {}
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  chOpen: () => { ui.view = 'chute'; ui.tab = 'invest'; ui.sheet = null; ui.chP = 0; window.scrollTo(0, 0); },
  chPick: v => { chTo(Number(v)); return true; }
});
/* le rond se prend au doigt ou aux flèches du clavier : vers le bas, la baisse grandit */
let chDrag = null;
document.addEventListener('pointerdown', ev => { const e = ui.view === 'chute' && chNow && ev.target.closest && ev.target.closest('#ch-h'); if (!e) return; chDrag = { id: ev.pointerId, y: ev.clientY, p: chHand() }; });
document.addEventListener('pointermove', ev => { if (!chDrag || ev.pointerId !== chDrag.id || !chNow) return; const { D } = chNow; chTo(chDrag.p + (ev.clientY - chDrag.y) / CH_H * CH_TOP * D.v / D.m * 100); });
['pointerup', 'pointercancel'].forEach(k => document.addEventListener(k, () => { chDrag = null; }));
document.addEventListener('keydown', ev => { if (ui.view !== 'chute' || !ev.target || ev.target.id !== 'ch-h') return; const n = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[ev.key]; if (!n) return; ev.preventDefault(); chTo(chHand() + n); });
