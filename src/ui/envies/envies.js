/* Envies · un achat qui peut attendre : ce que le calcul reçoit, la réserve tenue à jour, et la place des envies dans Prévisionnel (repère et baisse
   de la courbe, ligne de la frise) et sur l'accueil (ligne sous le reste à vivre, « C'était… ? », « La somme est là »).
   Dépend de : calc/envies.js (tout le calcul), realPace, hSpread (calc/history.js), matNow (solde/composer.js), pdTot (previsionnel/debiter.js),
   blE et blDot (solde/bilan.js), envies/feuille.js (la feuille, ouverte par wiOpen).
   Règle : une envie, c'est un nom, un prix et une date ; un seul réglage, la retirer ou non du reste à vivre (settings.mix.env, le même dans la
   feuille et dans Composer). L'écran n'invente aucun montant : les options du calcul viennent toutes de wiO, la réserve se tient dans save() (wiKeep).
   Fonction optionnelle « envies » : coupée, rien ne s'affiche ni n'est retiré ; la liste est gardée. */
const wiOn = () => featOn('envies'), wiList = () => (S.envies || {}).list || [], wiEnv = () => (S.settings.mix || {}).env !== false;
/* l'émoji : choisi, sinon deviné d'après le nom */
const WI_ICOS = ['🛍️', '☕', '🚲', '🎧', '📱', '💻', '🎮', '📷', '👟', '👗', '🧥', '⌚', '🛋️', '🛏️', '🧹', '🍳', '🎸', '📚', '🎁', '🧳', '🎟️', '💄', '🌿', '🔧'];
const WI_RE = [[/caf[ée]|expresso|bouilloire/i, '☕'], [/v[ée]lo|trottinette/i, '🚲'], [/casque|[ée]couteur|enceinte|hi-?fi/i, '🎧'], [/t[ée]l[ée]phone|smartphone|tablette/i, '📱'], [/ordi|\bpc\b|[ée]cran|clavier|imprimante/i, '💻'], [/console|\bjeux?\b|manette/i, '🎮'], [/photo|cam[ée]ra|objectif/i, '📷'], [/chaussure|basket|running/i, '👟'], [/robe\b|costume|chemise|v[êe]tement/i, '👗'], [/manteau|veste|doudoune/i, '🧥'], [/montre\b/i, '⌚'], [/canap|fauteuil|\btable\b|chaise|meuble|bureau|lampe/i, '🛋️'], [/\blit\b|matelas|couette/i, '🛏️'], [/aspirateur|lave-|s[èe]che-|m[ée]nage/i, '🧹'], [/\bfour\b|cuisine|robot|cocotte|frigo|po[êe]le/i, '🍳'], [/guitare|piano|musique|instrument/i, '🎸'], [/livre|liseuse|\bbd\b/i, '📚'], [/cadeau|anniversaire|no[ëe]l/i, '🎁'], [/valise|\bsac\b|bagage|week-?end/i, '🧳'], [/concert|billet|festival|spectacle/i, '🎟️'], [/parfum|soin|beaut[ée]/i, '💄'], [/plante|jardin|balcon/i, '🌿'], [/outil|perceuse|r[ée]paration/i, '🔧']];
const wiGuess = (n, L, d) => (L.find(r => r[0].test(n || '')) || [0, d])[1];
const wiIco = e => esc(e.ico || wiGuess(e.name, WI_RE, WI_ICOS[0]));
/* montant au centime près, sans « ,00 » ; date, avec l'année si elle est loin */
const wiE = v => S.settings.hidden ? '•• €' : fmt(v).replace(/,00(\s?€)$/, '$1');
const wiD = i => dm(i) + (i - T() > 300 ? ' ' + E.parts(i).y : '');

/* ---------- Ce que le calcul reçoit ---------- */
/* rythme : le plus cher du budget et du vrai rythme ; à garder et marge : le profil de « Mettre de côté » (partagé) */
function wiO() {
  const dly = S.daily && S.daily.on ? S.daily.amount : 0, rp = realPace(), sp = hSpread(hChain()), P = E.ASIDE[S.settings.asideP] || E.ASIDE.equi, m = matNow(), mat = m == null ? 10000 : m, pace = Math.max(dly, rp ? rp.v : 0);
  return { pace, real: rp ? rp.v : null, dly, z: P.z, sd: sp ? sp.sd : Math.round(pace * .72), pend: pdTot(),
    /* un matelas retiré du reste à vivre (Composer) se garde en entier : le chiffre de l'accueil ne passe pas sous zéro à l'achat */
    floor: (S.settings.mix || {}).mat && m != null ? mat : Math.round(mat * P.f / 1000) * 1000 };
}
/* où en sont les envies, gardé le temps d'un rendu */
let wiMm = null;
function wiX() { const t = T(); if (!wiMm || wiMm.s !== S || wiMm.t !== t) { const o = wiO(); wiMm = { s: S, t, o, X: E.enPlan(S, t, o) }; } return wiMm; }
/* dans save() : la part de la paie est prise, les dates refaites. Ce qui vient de se passer est gardé pour le message d'une mise à jour (wiSaid). */
function wiKeep() {
  wiMm = null; if (!S || !S.envies || !wiOn()) return; const V = S.envies, ev = E.enKeep(S, T(), wiO());
  if (!V.list.length && !V.past.length) { delete S.envies; return; }
  if (ev && ['saveUpdate', 'updOk'].includes(ui.lastAct)) { const l = ev.late[0]; ui.wiMsg = l ? l.name + (l.to == null ? ' : plus possible d\'ici un an' : ' : plutôt le ' + wiD(l.to)) : ev.part > 0 && wiEnv() && !S.settings.hidden ? wiE(ev.part) + ' réservés' : ''; }
}
const wiSaid = msg => { const m = ui.wiMsg; ui.wiMsg = ''; return m ? msg + ' · ' + m : msg; };
/* rien ne se date sans dépense par jour ni salaire : dire quoi régler */
function wiNeed() {
  if (!S.daily || !S.daily.on || !(S.daily.amount > 0)) return ['Sans montant par jour, l\'app ne peut pas dire quand un achat passe.', 'Le régler', 'daily'];
  if (!(S.pay.salary > 0) && !(S.pay.list || []).some(p => p.amount > 0)) return ['Sans votre salaire, l\'app ne peut pas dire quand un achat passe.', 'L\'indiquer', 'pay'];
  return null;
}

/* ---------- Dans Prévisionnel ---------- */
/* chaque envie telle qu'elle en est aujourd'hui, dans l'ordre des dates : { e, got (de côté), full (la somme est là), due (null hors de portée) } */
const wiNow = () => { if (!wiOn() || !wiList().length) return []; const X = wiX().X; return X.Q.map(q => ({ e: q.e, got: q.got, full: q.full, due: q.full ? T() : q.k == null ? null : X.C[q.k].i })).sort((a, b) => (a.due == null ? 1e9 : a.due) - (b.due == null ? 1e9 : b.due)); };
/* les achats sur la courbe de Prévisionnel : le jour dessiné (au plus tôt demain) et ce qu'ils retirent au solde du jour i */
const wiBuys = t => wiNow().filter(x => x.due != null).map(x => ({ e: x.e, i: Math.max(x.due, t + 1), a: x.e.a }));
/* la ligne de la frise : à gauche quand, à droite ce qui en est retiré du reste à vivre */
function wiFz(x) { const on = wiEnv() && x.got > 0; return { l: x.full ? 'la somme est là' : x.due == null ? 'pas d\'ici un an' : 'le ' + wiD(x.due), r: on ? wiE(x.got) + ' déjà de côté' : 'non déduit', on }; }
/* sans la frise (option coupée) : la liste, comme les voyages */
function wiPrev() {
  if (!wiOn()) return ''; const L = wiNow();
  return `<section><div class="pv-h"><h2>Envies</h2><button class="btn" data-a="wiNew">Ajouter</button></div>${L.length ? `<div>${L.map(x => { const e = x.e, z = wiFz(x); return `<button class="row" data-a="wiOpen" data-v="${esc(e.id)}"><span class="grow">${wiIco(e)} ${esc(e.name)}<span class="sub">${z.l}</span></span><span style="text-align:right">${wiE(e.a)}<span class="sub">${z.r}</span></span></button>`; }).join('')}</div>` : '<div class="pv-empty">Un achat qui peut attendre : un nom, un prix, et l\'app dit à quelle paie il passe.</div>'}</section>`;
}

/* ---------- Sur l'accueil ---------- */
/* « après 90 € pour vos envies » : ouvre Composer, où l'interrupteur les remet dans le reste à vivre */
const wiHomeLine = s => !s.res ? '' : `<button class="wi-hl" data-a="mixOpen">après ${wiE(s.res)} pour vos envies<span aria-hidden="true"> ›</span></button>`;
/* dépensé sans explication, au prix d'une envie : c'était elle ? (l'écart de la dernière mise à jour, à 15 % près, 15 € au moins) */
function wiAsk() {
  if (!wiOn() || !wiList().length) return ''; const c = hChain().filter(z => z.tot != null && !z.err && !z.rec).pop(); if (!c || !c.prev || c.exc || c.l.wq || c.l.i < T() - 7) return '';
  const x = -Math.round(c.ord), L = wiList().filter(e => e.a >= 3000 && Math.abs(x - e.a) <= Math.max(1500, e.a * .15) && e.at <= c.l.i).sort((a, b) => Math.abs(x - a.a) - Math.abs(x - b.a)); if (!L.length) return '';
  return `<div class="rv-ask home"><div class="rv-q"><strong>${money(x)} de plus que prévu</strong> dépensés depuis la saisie du ${blDot(dm(c.prev.l.i))} C'était…</div><div class="rv-chips">${L.map(e => `<button class="rv-chip fit" data-a="wiWas" data-v="${esc(e.id)}:${c.k}"><span>${wiIco(e)} ${esc(e.name)}</span><span class="rv-chip-a">${wiE(e.a)}</span></button>`).join('')}<button class="rv-chip no" data-a="wiWasNot" data-v="${c.k}">Rien de tout ça</button></div></div>`;
}
/* la carte du moment ; une seule : c'était l'achat ?, sinon la somme est là. « Plus tard » la tait jusqu'à la paie suivante */
function wiHomeCard() {
  if (!wiOn() || !wiList().length) return ''; const ask = wiAsk(); if (ask) return ask;
  const X = wiX().X, lp = E.lastPay(S, T()), q = X.wait ? null : X.Q.find(x => x.full && x.e.mute !== lp); if (!q) return ''; const e = q.e, A = wiAfter(e.id, e.a, T(), false);
  return `<section class="al wi-al2" role="status"><div class="al-r"><div class="grow"><div class="al-k">La somme est là</div><div class="num al-n">${wiE(e.a)}</div></div><span class="wi-em" aria-hidden="true">${wiIco(e)}</span></div><p class="al-t">${esc(e.name)}. Après l'achat, il resterait ${blDot(A.txt)}</p><div class="al-b"><button class="btn pri" data-a="wiBuy" data-v="${esc(e.id)}">C'est acheté</button><button class="link" data-a="wiMute" data-v="${esc(e.id)}">Plus tard</button></div></section>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  wiSet: v => { ui.sheet = null; ui.view = null; ui.tab = 'settings'; ui.sub = v; window.scrollTo(0, 0); },
  /* l'achat déjà dans les soldes : la dépense devient exceptionnelle (elle n'apprend rien au quotidien), la réserve est libérée */
  wiWas: v => { const j = v.lastIndexOf(':'), id = v.slice(0, j), k = Number(v.slice(j + 1)), n = E.copy(S), e = ((n.envies || {}).list || []).find(x => x.id === id), l = (n.log || [])[k]; if (!e || !l) return; l.exc = e.a; l.wq = 1; E.enBuy(n, T(), id, e.a, null, wiO(), l.i); commit(n, `${e.name} : achat reconnu`); return true; },
  wiWasNot: v => { const l = (S.log || [])[Number(v)]; if (l) { l.wq = 1; save(); } },
  wiMute: v => { const e = wiList().find(x => x.id === v); if (e) { e.mute = E.lastPay(S, T()); save(); } }
});
