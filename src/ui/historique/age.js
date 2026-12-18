/* Historique · « L'âge de votre argent » (BETA, option settings.age, coupée d'office) : combien de jours un euro reste sur les comptes
   avant d'être dépensé. Vue ui.view = 'age' ; une ligne dans l'historique des soldes, sous « Comparer les cycles ».
   Dépend de : E.moneyAge (calc/age.js), hChain (calc/history.js), blW (solde/bilan.js).
   Règle : tout vient du calcul ; la barre montre les derniers jours, les paies et le jour d'arrivée de l'argent dépensé aujourd'hui. */
const ageOn = () => S.settings.age === true;
function ageData() { try { return E.moneyAge(S, hChain(), T()); } catch (e) { return null; } }
/* durée d'un cycle : entre les deux dernières paies vues, sinon un mois */
const ageCyc = M => M && M.pays.length > 1 ? M.pays[M.pays.length - 1] - M.pays[M.pays.length - 2] : 30;
const ageWord = M => (M.min ? 'au moins ' : '') + days(M.age);
/* la barre : du début de la fenêtre à aujourd'hui ; en bleu, le temps passé par l'argent dépensé aujourd'hui ; un trait par paie */
function ageBar(M, t) {
  const span = Math.min(150, Math.max(45, Math.ceil((M.age + 12) / 15) * 15)), a = t - span, X = i => ((i - a) / span * 100).toFixed(2) + '%';
  const pays = M.pays.filter(p => p > a && p <= t);
  return `<div class="ag-bar" role="img" aria-label="${days(M.age)} entre l'arrivée d'un euro et sa dépense"><div class="ag-track"><span class="ag-fill${M.min ? ' min' : ''}" style="left:${X(Math.max(a, M.from))};right:0">${M.age >= span * .3 ? `<b>${days(M.age)}</b>` : ''}</span>
${pays.map(p => `<span class="ag-pay" style="left:${X(p)}"></span>`).join('')}<span class="ag-dot" style="left:${X(Math.max(a, M.from))}"></span></div>
<div class="ag-lbl">${pays.map(p => `<span style="left:${X(p)}">paie<br>${dm(p)}</span>`).join('')}<span class="ag-now">aujourd'hui</span></div></div>`;
}
/* la courbe de l'âge, un point par jour de saisie */
function ageCurve(M) {
  const P = M.pts; if (P.length < 3) return '';
  const W = 320, H = 90, i0 = P[0].i, i1 = P[P.length - 1].i, mx = Math.max(...P.map(p => p.v), ageCyc(M)) * 1.1 || 1;
  const x = i => (i1 > i0 ? (i - i0) / (i1 - i0) * W : 0).toFixed(1), y = v => (H - v / mx * H).toFixed(1), cy = y(ageCyc(M));
  return `<svg class="ag-svg" viewBox="0 0 ${W} ${H + 16}" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="${W}" y1="${cy}" y2="${cy}" stroke="#D9DBE1" stroke-dasharray="3 3"/>
<text x="${W}" y="${+cy + 12}" text-anchor="end" font-size="10" fill="#8A8D96">un cycle</text><polyline fill="none" stroke="#2236D9" stroke-width="2" points="${P.map(p => x(p.i) + ',' + y(p.v)).join(' ')}"/>
<text x="0" y="${H + 13}" font-size="10" fill="#8A8D96">${dm(i0)}</text><text x="${W}" y="${H + 13}" text-anchor="end" font-size="10" fill="#8A8D96">${dm(i1)}</text></svg>`;
}
function ageView() {
  const t = T(), M = ageData(), back = '<button class="link" data-a="goHist" style="align-self:flex-start">‹ Historique des soldes</button><h1>L\'âge de votre argent <span class="beta">BETA</span></h1>';
  if (!M) return `<main class="page">${back}<div class="mut">Il faut au moins quatre mises à jour, dont une dépense dans les 30 derniers jours, pour savoir depuis combien de temps votre argent attend avant d'être dépensé.</div></main>`;
  const cyc = ageCyc(M), dv = M.before != null ? M.age - M.before : null;
  const verdict = M.age >= cyc ? `Votre argent attend plus d'un cycle de paie (${days(cyc)}) : vous dépensez l'argent d'une paie précédente, pas celui de la dernière.`
    : `Un cycle de paie dure ${days(cyc)} : pour dépenser l'argent d'une paie précédente plutôt que celui de la dernière, il manque ${days(cyc - M.age)}.`;
  return `<main class="page">${back}
<section class="ag-hero"><div class="mut">Votre argent a</div><div class="num ag-num">${M.min ? '<span class="ag-min">au moins</span> ' : ''}${M.age}<span> jour${M.age > 1 ? 's' : ''}</span></div>
<div>En moyenne, un euro dépensé ces 30 derniers jours était sur vos comptes depuis ${days(M.age)}.</div>${dv != null ? `<div class="ag-trend ${dv > 0 ? 'pos' : dv < 0 ? 'neg' : ''}">${dv ? (dv > 0 ? '+' : '−') + days(Math.abs(dv)) : 'Stable'} en un mois</div>` : ''}</section>
<section><h2>Le temps d'attente</h2>${ageBar(M, t)}<p class="bl-s" style="margin-top:12px">${verdict}</p></section>
${M.pts.length >= 3 ? `<section><h2>Au fil des saisies</h2>${ageCurve(M)}<div class="mut" style="font-size:12.5px">Plus la courbe monte, plus vous vivez en avance sur vos paies.</div></section>` : ''}
${blW('Comment c\'est calculé', `<div class="bl-sub">D'après vos mises à jour : chaque rentrée (paie, somme reçue, virement d'un livret, hausse inexpliquée) est un lot daté ; chaque dépense prend les euros les plus anciens d'abord. L'âge est la moyenne, sur les 30 derniers jours, du temps qu'ont passé sur vos comptes les euros dépensés. Un virement vers un livret ou la Bourse n'est pas une dépense.${M.min ? ' Votre première saisie, le ' + dm(M.since) + ', ne dit pas depuis quand cet argent était là : l\'âge est un minimum.' : ''}</div>`)}</main>`;
}
/* la ligne de l'historique des soldes */
function ageRow() {
  if (!ageOn()) return ''; const M = ageData();
  return `<button class="row" data-a="ageOpen" style="min-height:56px;gap:12px"><span class="hd-ico" aria-hidden="true">◷</span><span class="grow">L'âge de votre argent <span class="beta">BETA</span><span class="sub">${M ? esc(ageWord(M)) + ' entre l\'arrivée d\'un euro et sa dépense' : 'Encore quelques mises à jour'}</span></span><span class="mut">›</span></button>`;
}
Object.assign(A, {
  ageOpen: () => { ui.view = 'age'; ui.tab = 'home'; ui.sheet = null; window.scrollTo(0, 0); }
});
