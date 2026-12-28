/* Voiture · l'accueil (vue ui.view = 'car', onglet Épargne) : les locations suivies et ce qui leur reste à payer, puis les comparaisons, chacune avec sa façon la
   moins chère. ui.car : '' l'accueil, 'c:<id>' une comparaison (comparaison.js), 'l:<id>' une location (contrat.js). Ici aussi, ce que les autres pages en
   montrent : la ligne d'Épargne, la fiche d'une opération, le dessin de Budget ; et le lien avec Chaque mois.
   Dépend de : E.carCmp, carMin, leaseAt, leaseRule (calc/voiture.js), E.ruleOf (calc/biens.js), cgOpen (guide-voiture.js), lwId (locations/guide-locations.js),
   backLink, bdMY (epargne/biens.js), blE (solde/bilan.js), apSvg, raDash, RA_SIL (budget/).
   Dessin : bleu, ce que la voiture perd de valeur (pâle, sauf pour la façon la moins chère) ; noir, ce que coûte la façon de la payer ; rouge, seulement ce qui
   dépasse ou manque.
   Règles : l'app calcule, l'utilisateur choisit ; une location n'est pas un bien, elle n'entre pas dans le patrimoine ; son loyer est celui de Chaque mois,
   compté une seule fois, jusqu'à la fin du contrat. Option « car », coupée d'office. */
const caOn = () => featVal('car'), caC = () => (S.car || {}).C || [], caL = () => (S.car || {}).L || [], caHas = () => caOn() && caC().length + caL().length > 0;
/* en cours : les locations pas finies ; ouvertes : les comparaisons pas signées, ou dont la suite a été supprimée */
const caRun = () => caOn() ? caL().filter(l => !l.out) : [];
const caSg = x => { const s = x.sg; return s && (s.k === 'loa' || s.k === 'lld' ? caL().some(l => l.id === s.id) : (S.goods || []).some(g => g.id === s.id)) ? s : null; };
const caSign = (n, id, k, to) => { const x = ((n.car || {}).C || []).find(q => q.id === id); if (x) x.sg = { k, id: to }; };
/* le rappel k mois avant la fin (0 : le jour même) : [titre, texte] */
function caSoon(l, k) { const e = E.leaseLast(l), w = l.kind === 'loa' ? 'LOA' : 'LLD'; return [`${caName(l)} : la ${w} finit ${k ? 'dans ' + (k > 1 ? k + ' mois' : 'un mois') : 'aujourd\'hui'}`, k ? `Le ${dm(e)}. ${l.kind === 'loa' ? 'La rendre ou l\'acheter ? Les deux sont chiffrés' : 'Les kilomètres et le retour sont chiffrés'} dans Épargne › Voiture.` : `Notez dans Solde si vous l'avez rendue${l.kind === 'loa' ? ' ou achetée' : ''}.`]; }
const caX = id => caC().concat(caL()).find(x => x.id === id), caName = x => x.name || 'Voiture';
/* la location en cours dont cette échéance est le loyer */
const caOf = rule => caOn() ? caL().find(l => l.rule === rule && !l.out) : null;
/* « d'octobre 2026 », « de mars 2026 » */
const caDe = i => (/^[ao]/.test(bdMY(i)) ? 'd\'' : 'de ') + bdMY(i);
/* son nom dans Chaque mois : « LOA Citadine » ; « Loyer » y serait celui du logement */
const caLab = l => (l.kind === 'loa' ? 'LOA ' : 'LLD ') + (l.name || 'voiture');
/* une durée : en années si elles sont entières, sinon en mois, comme sur un contrat */
const caDur = n => n % 12 ? n + '\u00a0mois' : n / 12 + (n > 12 ? '\u00a0ans' : '\u00a0an');
const caKm = v => Math.round(v).toLocaleString('fr-FR').replace(/\s/g, '\u00a0') + '\u00a0km', caLn = v => (Math.round(v / 100)).toLocaleString('fr-FR').replace(/\s/g, '\u00a0');
/* le taux de l'argent placé : choisi, sinon celui du livret A */
const caPl = x => x.pl == null ? E.rateAt({ type: 'livretA' }, T()) : x.pl;
/* les durées qu'on peut choisir : la fin du plus long contrat, puis les années entières jusqu'à 10 ans */
const caHs = x => { const a = E.carMin(x), L = [a]; for (let h = Math.floor(a / 12) * 12 + 12; h <= 120; h += 12) L.push(h); return L; };
const caH = x => { const L = caHs(x), d = x.H || (x.k.loa || x.k.lld ? 0 : x.k.cr ? x.k.cr.n : 48); return L.reduce((b, h) => Math.abs(h - d) < Math.abs(b - d) ? h : b, L[0]); };
/* ---------- son loyer dans Chaque mois ---------- */
/* l'échéance reliée : une qui existe, une nouvelle ('+') ou aucune ('') ; elle s'arrête avec le contrat, et celle d'avant court à nouveau sans fin */
function caSetRule(n, l, id) {
  if (l.rule && l.rule !== id) E.leaseRule(n, l, true);
  if (id === '+') { l.rule = ''; const t = T(), x = E.leaseAt(n, l, t); if (!x.next) return; const r = { id: lwId(n), day: E.parts(l.i).d, amount: -l.a, label: caLab(l), on: true, from: Math.max(t, l.i + 1), dest: '', destFrom: t, every: 1, mk: 0 }; n.monthly.push(r); id = r.id; }
  l.rule = id; const r = E.ruleOf(n, id); if (!r) return; r.abo = false; (n.goods || []).forEach(g => { if (g.rules) g.rules = g.rules.filter(y => y !== id); }); E.leaseRule(n, l);
}
/* le contrat a changé (was : avant) : un nouveau loyer vaut dès la prochaine échéance, si elle suivait l'ancien ; la fin suit toujours */
function caSwap(n, l, was) { const r = E.ruleOf(n, l.rule), i = E.leaseAt(n, l, S.anchor).next; if (r && i && l.a !== was.a && E.amtAt(r, i) === -was.a) E.amtSet(r, i, -l.a); E.leaseRule(n, l); }
/* l'échéance a changé de jour, depuis sa fiche : son dernier loyer aussi */
function caFollow(n, rule) { const l = ((n.car || {}).L || []).find(q => q.rule === rule && !q.out); if (l) E.leaseRule(n, l); }
/* ---------- l'accueil ---------- */
const caGo = (v, a, b, r, more) => `<button class="bd-r" data-a="carOpen" data-v="${esc(v)}"><span class="bd-rt"><span class="grow"><b>${a}</b><span class="sub">${b}</span></span><span class="bd-rv">${r}</span></span>${more || ''}</button>`;
function caLeaseRow(l) {
  const x = E.leaseAt(S, l, T()), k = l.kind === 'loa' ? 'LOA' : 'LLD', end = l.out ? (l.out.how === 'buy' ? 'achetée' : 'rendue') + ' en ' + bdMY(l.out.i) : x.over ? 'contrat fini : rendue ou achetée ?' : !x.on ? 'livrée le ' + dm(l.i) + ' ' + E.parts(l.i).y : 'jusqu\'en ' + bdMY(x.end);
  return caGo('l:' + l.id, esc(caName(l)), `${k}, ${end}`, x.over ? '' : `<span class="num">${blE(x.due)}</span><span class="sub">encore à payer</span>`, x.over ? '' : `<span class="ca-p"><i style="width:${(x.share * 100).toFixed(1)}%"></i></span>`);
}
function caCmpRow(x) {
  const R = E.carCmp(x, caH(x), caPl(x)), s = caSg(x), w = s && R.A.find(q => q.k === s.k || s.k === 'loa' && CA_G[q.k] === CA_G.loa) || R.A[0], top = Math.max(1, ...R.A.map(q => q.cost)); return caGo('c:' + x.id, esc(caName(x)), s ? 'signée ' + CA_G[s.k] : `${blE(x.v)}, ${R.A.length} façons sur ${caDur(R.H)}`, `<span class="num">${blE(w.pm)}</span><span class="sub">par mois${s ? ', tout compté' : ', ' + CA_G[w.k]}</span>`, `<span class="ca-m">${R.A.map(q => `<i class="${q === w ? 'on' : ''}" style="width:${(q.cost / top * 100).toFixed(1)}%"></i>`).join('')}</span>`);
}
function caHome() {
  const L = caRun(), C = caC().filter(x => !caSg(x)), old = caL().filter(l => l.out).map(caLeaseRow).concat(caC().filter(caSg).map(caCmpRow)), N = !L.length && !C.length;
  return `<main class="page bd">${loTop('Voiture')}${N ? '<p>Comptant, crédit, LOA ou LLD : ce que chaque façon vous coûte par mois, une fois tout compté. Et pour une voiture déjà louée, les loyers qui restent, les kilomètres et la fin du contrat.</p>' : ''}
${L.length ? `<section><div class="dt-k">En location</div>${L.map(caLeaseRow).join('')}</section>` : ''}${C.length ? `<section><div class="dt-k">Comparées</div>${C.slice().reverse().map(caCmpRow).join('')}</section>` : ''}
<div class="ca-a"><button class="btn${N || !L.length || C.length ? ' pri' : ''}" data-a="cgOpen" data-v="cmp">Comparer une voiture</button><button class="btn" data-a="cgOpen" data-v="own">Suivre une location</button></div>${old.length ? `<section><div class="dt-k">Terminées</div>${old.join('')}</section>` : ''}</main>`;
}
/* la vue entière */
function carView() { const v = ui.car || '', x = v && caX(v.slice(2)); if (x) return x.k ? caCmp(x) : caLease(x); ui.car = ''; return caHome(); }
/* ---------- ce que les autres pages en montrent ---------- */
/* Épargne, sous les biens : la voiture, ou de quoi commencer */
function caEntry() {
  if (!caOn()) return ''; if (!caHas()) return '<button class="row" data-a="cgOpen" data-v="" style="min-height:52px"><span class="grow">Une voiture à payer ou à louer ?<span class="sub">LOA, LLD, crédit, comptant : ce que chacun coûte</span></span><span class="mut" aria-hidden="true">›</span></button>';
  const t = T(), L = caRun(), X = L.map(l => E.leaseAt(S, l, t)), C = caC().filter(x => !caSg(x)), due = X.reduce((s, x) => s + x.due, 0), one = L.length + C.length === 1 ? (L[0] ? 'l:' + L[0].id : 'c:' + C[0].id) : '', nc = C.length ? `${C.length} comparaison${C.length > 1 ? 's' : ''}` : '';
  const sub = L.length ? (L.length > 1 ? `${L.length} locations` : `${esc(caName(L[0]))}, ${X[0].over ? 'contrat fini' : 'jusqu\'en ' + bdMY(X[0].end)}`) + (nc ? ', ' + nc : '') : nc || 'rien en cours';
  return `<button class="row lo-en" data-a="carOpen" data-v="${esc(one)}"><span class="grow">Voiture<span class="sub">${sub}</span></span>${due ? `<span class="lo-er"><strong>${blE(due)}</strong><span class="sub">encore à payer</span></span>` : ''}<span class="mut" aria-hidden="true">›</span></button>`;
}
/* Budget › Fonctionnalités : la voiture louée, à mi-chemin de la fin de son contrat ; sinon les façons comparées, la moins chère en bleu ; rien encore : en pointillés */
function raCar() {
  const l = caL().find(q => !q.out), O = caC().filter(x => !caSg(x)), [d, holes] = RA_SIL.car, car = (x, c, o) => `<g transform="translate(${x.toFixed(1)} ${o ? 1 : -1})"><path d="${d}" fill="${c}"/><g fill="#fff">${holes}</g>${[12, 35].map(q => `<circle cx="${q}" cy="37" r="5.4" fill="${c === '#2236D9' ? '#101114' : c}" stroke="#fff" stroke-width="1.8"/><circle cx="${q}" cy="37" r="1.6" fill="#fff"/>`).join('')}</g>`;
  if (l) { const s = E.leaseAt(S, l, T()).share, x = s * 86; return apSvg(`<path d="M2 42.6H134" stroke="#B9BCC5" stroke-width="1.8" stroke-linecap="round" stroke-dasharray=".1 5"/>${s > 0 ? `<path d="M2 42.6H${(x + 4).toFixed(1)}" stroke="#2236D9" stroke-width="2.6" stroke-linecap="round"/>` : ''}${car(x, '#2236D9')}<path d="M139 43V17" stroke="#101114" stroke-width="1.8" stroke-linecap="round"/><path d="M139 17.5L128 21.5L139 25.5Z" fill="#101114"/>`, 146, 44); }
  const c = O[O.length - 1], R = c && E.carCmp(c, caH(c), caPl(c)), A2 = R ? R.A.slice(0, 4) : [], n = A2.length || 3, h = 7, g = 4, y0 = (44 - n * h - (n - 1) * g) / 2, top = Math.max(1, ...A2.map(w => w.cost)); return apSvg(`${car(0, c ? '#101114' : '#B9BCC5', true)}${A2.length ? A2.map((w, k) => `<rect x="58" y="${(y0 + k * (h + g)).toFixed(1)}" width="${Math.max(3, w.cost / top * 86).toFixed(1)}" height="${h}" rx="3" fill="${k ? '#AEB6F1' : '#2236D9'}"/>`).join('') : [86, 70, 52].map((w, k) => raDash(58, y0 + k * (h + g), w, h, 3)).join('')}`, 146, 44);
}
/* sa carte de Budget : [action, valeur, nom, texte, dessin, ce qui la remplira] */
function caTile() {
  const l = caRun()[0], c = caC().filter(x => !caSg(x)).slice(-1)[0], n = l || c; if (!n) return ['cgOpen', '', BU_N.car[0], BU_N.car[1], raCar(), '+ comparer ou suivre'];
  if (l) { const x = E.leaseAt(S, l, T()); return ['carOpen', 'l:' + esc(l.id), raCut(caName(l), 26), x.over ? 'contrat fini' : `${blE(x.due)} à payer d'ici ${bdMY(x.end)}`, raCar()]; } const w = E.carCmp(c, caH(c), caPl(c)).A[0]; return ['carOpen', 'c:' + esc(c.id), raCut(caName(c), 26), `${blE(w.pm)} par mois, ${CA_G[w.k]}`, raCar()];
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  carOpen: v => { ui.tab = 'savings'; ui.sub = ''; ui.view = 'car'; ui.car = v || ''; ui.sheet = null; ui.caDel = ''; ui.caT = null; ui.caW = ''; window.scrollTo(0, 0); }
});
