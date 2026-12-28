/* Socle · navigation : le chemin suivi (ui.nav), pour que « ‹ » et le bouton retour du téléphone ramènent d'où l'on vient, à la même hauteur
   de page. Une page a une clé : 'home', 'budget', 'savings', 'invest' (les onglets), 's:' (Réglages), 's:<page>' (une page de Budget ou de
   Réglages, ui.sub ; 's:help:<page>' une page de l'Aide, ui.hp), 'v:<vue>' (ui.view, avec ce qu'elle montre).
   render() appelle navSee() : un onglet recommence le chemin, une page déjà dedans y fait revenir, sinon elle s'ajoute au bout.
   Dépend de : ui (tab, sub, view), tripOf (previsionnel/voyages.js).
   Un projet ouvert depuis le récap de l'année : la page d'où il était ouvert en garde la carte (wr, posé par yrTrip), le retour la rouvre.
   Règle : une action change ui.tab, ui.sub ou ui.view, rien d'autre à faire. Sans chemin (page ouverte par Android), le retour mène à la page
   au-dessus (navUp). Le nom d'une page est écrit ici, une seule fois. */
const PAGES = { monthly: 'Chaque mois', pay: 'Paies', daily: 'Dépenses du quotidien', hist: 'Historique des soldes', trips: 'Prévisionnel', prog: 'Épargne programmée', sit: 'Changer de situation',
  banks: 'Comptes', sync: 'Synchro bancaire', calc: 'Calculs et budgets', notif: 'Notifications', hour: 'Au bon moment', display: 'Affichage', ai: 'Intelligence artificielle', collect: 'Collections', options: 'Fonctions optionnelles', data: 'Sauvegarde et export', net: 'Accès à Internet', pc: 'PC', help: 'Aide', log: 'Journal des versions' };
/* celles de l'onglet Budget (elles parlent de votre argent) ; les autres sont dans Réglages, ceux de toute l'app */
const BUDGET_SUBS = ['monthly', 'pay', 'daily', 'hist', 'trips', 'prog', 'sit'];
const TABS = { home: 'Solde', budget: 'Budget', savings: 'Épargne', invest: 'Bourse' };
const VIEWS = { carte: 'Votre carte', flux: 'Cash flow', abos: 'Vos abonnements', cmp: 'Comparer les cycles', cycles: 'Fins de cycle', bilan: 'Le bilan', trip: 'Le projet', trecap: 'Récap provisoire', age: 'L\'âge de votre argent', patri: 'Patrimoine', blocs: 'Les blocs', dort: 'L\'argent qui dort', fisc: 'Fiscalité', rapport: 'Bilan de patrimoine', recap: 'Ticket de la semaine', collect: 'Collections', stats: 'En chiffres', xray: 'Contenu de vos ETF', cible: 'Votre cible', chute: 'Et si le marché chutait ?', loc: 'Vos locations', car: 'Voiture' };
/* une fiche qui s'ouvre d'elle-même (nouveautés, votre année, récap d'un projet, votre semaine en Bourse) : seulement sur l'accueil (ou l'onglet donné), sans page, feuille, assistant ni
   guide ouvert. Jamais par-dessus ce que la personne a commencé : elle n'est alors pas comptée comme vue, et revient à la prochaine ouverture */
const navCalme = (...T) => ['home', ...T].includes(ui.tab) && !(ui.view || ui.sheet || ui.wrap || ui.wiz || ui.bg || ui.bw || ui.av || ui.pw || ui.picker || ui.guide || ui.coach != null || netAsk());
const navKey = () => ui.tab === 'settings' ? 's:' + (ui.sub || '') + (ui.sub === 'help' && ui.hp ? ':' + ui.hp : '') : ui.tab === 'savings' && ui.bd ? 'bd' : !ui.view ? ui.tab : 'v:' + ui.view + (ui.view === 'flux' ? ui.fxPast ? ':' + ui.fxPast : '' : ui.view === 'trip' || ui.view === 'trecap' ? ':' + ui.tripId : ui.view === 'bilan' ? ':' + ui.bilan : ui.view === 'loc' && ui.loc ? ':' + ui.loc : ui.view === 'car' && ui.car ? ':' + ui.car : '');
/* la page au-dessus d'une autre, quand on n'est passé par nulle part */
const navUp = k => k === 's:' ? 'budget' : /^s:help:/.test(k) ? 's:help' : k === 's:hour' ? 's:notif' : /^s:/.test(k) ? BUDGET_SUBS.includes(k.slice(2)) ? 'budget' : 's:' : /^v:(flux|bilan):/.test(k) ? 'v:cycles' : /^v:trecap:/.test(k) ? 'v:trip:' + k.slice(9) : /^v:loc:/.test(k) ? 'v:loc' : /^v:car:/.test(k) ? 'v:car' : { 'v:loc': 'savings', 'v:car': 'savings', 'v:flux': 'budget', 'v:abos': 'budget', 'v:cmp': 's:hist', 'v:cycles': 's:hist', 'v:age': 's:hist', 'v:dort': 'savings', bd: 'savings', 'v:blocs': 'v:patri', 'v:rapport': 'v:patri', 'v:stats': 'invest', 'v:xray': 'invest', 'v:cible': 'invest', 'v:chute': 'invest' }[k] || 'home';
const navName = k => TABS[k] || (k === 's:' ? 'Réglages' : k === 'bd' ? 'Biens et dettes' : /^s:help:/.test(k) ? helpName(k.slice(7)) : /^s:/.test(k) ? PAGES[k.slice(2)] : /^v:trip:/.test(k) ? (tripOf(k.slice(7)) || {}).name || VIEWS.trip : /^v:flux:/.test(k) ? 'Entrées et sorties' : /^v:loc:g:/.test(k) ? bdName(bdGood(k.slice(8)) || { kind: 'home' }) : /^v:loc:/.test(k) ? { prets: 'Vos prêts', impot: 'Impôt sur les loyers', set: 'Réglages des locations' }[k.slice(6)] : /^v:car:/.test(k) ? caName(caX(k.slice(8)) || {}) : VIEWS[k.split(':')[1]]) || 'Solde';
/* la page montrée rejoint le chemin ; celle d'avant garde sa hauteur (ui.navAt, notée au toucher) */
function navSee() {
  const k = navKey(), N = ui.nav || (ui.nav = []), last = N[N.length - 1], at = N.findIndex(x => x.k === k); if (at >= 0) delete N[at].wr; if (last && last.k === k) { last.bd = ui.bd; return; }
  if (last && /^v:bilan:/.test(k) && /^v:bilan:/.test(last.k)) { last.k = k; return; } /* d'un bilan à l'autre (‹ ›) : la même page */
  if (last) last.y = ui.navAt || 0; if (TABS[k]) ui.nav = [{ k }]; else if (at >= 0) { N.length = at + 1; N[at].bd = ui.bd; } else N.push({ k, bd: ui.bd });
}
const navPrev = () => { const N = ui.nav || []; return N.length > 1 ? N[N.length - 2] : { k: navUp(navKey()) }; };
/* l'onglet d'où part le chemin, allumé dans la barre du bas */
const navTab = () => { const k = ((ui.nav || [])[0] || {}).k || navKey(); return TABS[k] ? k : k === 'bd' || /^v:(loc|car)/.test(k) ? 'savings' : /^s:/.test(k) ? 'budget' : TABS[ui.tab] ? ui.tab : 'home'; };
/* bd : le bien ou le prêt ouvert (epargne/biens.js) */
function navTo(k, bd) {
  const v = k.split(':')[1], x = k.split(':').slice(2).join(':'); ui.sheet = null; ui.view = null; ui.bd = k === 'bd' ? bd || null : null; ui.ri = null; ui.flash = '';
  ui.hp = ''; if (/^s:/.test(k)) { ui.tab = 'settings'; ui.sub = v; if (v === 'help') ui.hp = x; } else if (/^v:/.test(k)) { ui.tab = v === 'loc' || v === 'car' ? 'savings' : ['stats', 'xray', 'cible', 'chute'].includes(v) ? 'invest' : 'home'; ui.view = v; if (v === 'loc') ui.loc = x; if (v === 'car') ui.car = x; if (v === 'flux') ui.fxPast = x ? Number(x) : null; if (v === 'trip' || v === 'trecap') ui.tripId = x; if (v === 'bilan') ui.bilan = Number(x); } else ui.tab = k === 'bd' ? 'savings' : TABS[k] ? k : 'home';
}
/* revient à la page d'avant, à la hauteur où on l'a laissée (ui.navY, lu par render) ; faux s'il n'y a plus rien derrière */
function navBack() { if (navKey() === 'home') return false; const p = navPrev(); if ((ui.nav || []).length < 2) ui.nav = null; /* sans chemin : la page au-dessus prend la place, celle-ci n'est pas derrière elle */ navTo(p.k, p.bd); ui.navY = p.y || 0; if (p.wr) { YR = null; ui.wrap = p.wr; wrapDraw(false); } return true; }
/* le lien de retour d'une page ; css : un style de plus (en blanc, sur un fond bleu) */
const backLink = css => `<button class="link" data-a="navBack" style="align-self:flex-start${css ? ';' + css : ''}">‹ ${esc(navPrev().wr ? 'Votre année' : navName(navPrev().k))}</button>`;
/* l'entrée des Réglages. Ce sont ceux de toute l'app : dans Budget (app) l'entrée le dit et se voit ; sur l'accueil, dans Épargne et dans Bourse,
   une roue discrète mène au même endroit */
const setBtn = app => `<button class="tb-set${app ? ' app' : ''}" data-a="tab" data-v="settings" aria-label="Réglages de l'app"><svg viewBox="0 0 24 24" width="${app ? 18 : 22}" height="${app ? 18 : 22}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GEAR}</svg>${app ? 'Réglages de l\'app' : ''}</button>`;
/* le haut d'un onglet : son titre et cette entrée */
const tabTop = (t, app) => `<div class="tb-h"><h1>${t}</h1>${setBtn(app)}</div>`;
/* actions (data-a) */
Object.assign(A, {
  navBack: () => { navBack(); },
  /* monte à une page au-dessus, à la place de celle qu'on quitte : le retour ne repasse pas par elle */
  navUp: v => { const N = ui.nav || []; if (N.length && !N.some(x => x.k === v)) N[N.length - 1] = { k: v }; navTo(v); window.scrollTo(0, 0); }
});
