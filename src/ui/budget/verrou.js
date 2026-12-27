/* Budget · les cartes de « Regarder de plus près » et de « Fonctionnalités » dont la fonction a un interrupteur dans Fonctions optionnelles
   (attribut data-lk : sa clé). Allumée, la carte est en couleur ; coupée, elle reste à sa place, grise, un cadenas sur son dessin.
   - Appui long sur une carte grise : un anneau se remplit autour du cadenas, il s'ouvre et la couleur revient ; la fonction est activée.
   - Toucher bref : le cadenas résiste, et la carte propose les deux façons de l'activer, rester appuyé ou ouvrir son réglage.
   - Appui long sur une carte en couleur, plus long : le même geste la reverrouille.
   Dépend de : buTile (apercus.js), featVal, featModel, FEATS (reglages/reglages.js), CHG (chaque interrupteur, avec ses effets), msBuzz (socle/mesure.js).
   Règles : le changement est enregistré tout de suite, l'animation ne fait que l'habiller (un autre affichage peut la couper sans rien perdre) ; une carte
   grise ne montre aucun montant, et son dessin est vide tant que la fonction n'aurait rien à montrer ; en veille avec la carte à débit différé, elle n'y est
   pas ; avec le modèle Simplifié non plus : une ligne en bas de page nomme alors ce qui est coupé (budShort, raccourcis.js). */
const LK = {
  flux: ['Cash flow', 'où part la paie'], abos: ['Abonnements', 'ce qu\'ils coûtent sur un an'], compare: ['Comparer les cycles', 'celui-ci et ceux d\'avant'],
  annee: ['Votre année', 'le récap, carte par carte'], wrap: ['Votre semaine en Bourse', 'le récap du vendredi soir'], bilan: ['Bilan du dernier cycle', 'ce que le mois a laissé'],
  biens: ['Biens et dettes', 'ce qui est vraiment à vous'], loc: ['Vos locations', 'loyers, prêts et impôt'], car: ['Voiture et leasing', 'LOA, LLD, crédit ou comptant'], cascade: ['D\'où vient ce chiffre\u00a0?', 'le reste à vivre, pas à pas'], xray: ['Contenu de vos ETF', 'les entreprises derrière'],
  age: ['L\'âge de votre argent', 'combien de jours il attend'], dort: ['L\'argent qui dort', 'ce qui ne sert jamais'], chute: ['Et si le marché chutait\u00a0?', 'une crise, puis la remontée'],
  cible: ['Votre cible', 'combien de parts acheter'], envies: ['Envies', 'un achat qui peut attendre'], etale: ['Étaler une dépense', 'sur plusieurs jours, BETA']
};
const LK_ON = 650, LK_OFF = 950, LK_WAIT = { on: 90, off: 260 }; /* durée de l'appui, et temps avant que l'anneau se montre : un toucher bref ou un défilement n'affiche rien */
const lkQuiet = () => featModel() === 'simple';
const lkLock = c => `<span class="lk-i${c ? ' ' + c : ''}" aria-hidden="true"><svg viewBox="0 0 44 44"><circle class="o" cx="22" cy="22" r="17"/><circle class="r" cx="22" cy="22" r="19.5" pathLength="1"/><g class="p"><path class="s" d="M17.4 21.5V17.2a4.6 4.6 0 0 1 9.2 0V21.5"/><rect class="b" x="14.4" y="20.6" width="15.2" height="11.4" rx="3.2"/><circle class="k" cx="22" cy="26.3" r="1.6"/></g></svg></span>`;
/* une carte coupée : la même, grise, son dessin sous le cadenas ; hi : la grande, en tête de groupe */
const lkTile = (k, t, g, hi, vd) => `<div class="bu-c lk${hi ? ' hi' : ''}${vd ? ' vd' : ''}" data-lk="${k}"><button class="lk-b" data-a="lkAsk" data-v="${k}" aria-label="${t}, fonction coupée"><span class="bu-ct"><b>${t}</b><span class="sub">${LK[k][1]}</span></span><span class="lk-d">${g}${lkLock()}</span></button></div>`;
/* ajoute à L (buList) la carte de la fonction k ; f(allumée) rend [action, valeur, nom, texte, dessin], et en plus ce qui la remplira si elle est encore vide ; off reçoit ce que Simplifié cache */
function lkAdd(L, k, f, off) {
  if (cdOn() && CD_OFF.has(k)) return; const on = featVal(k); if (!on && lkQuiet()) { if (off) off.push(k); return; }
  const x = f(on); buAdd(L, on ? buTile(...x.slice(0, 5), k, x[5]) : lkTile(k, x[2], x[4], false, x[5]), x[5]);
}
/* ---------- l'appui long ---------- */
let lkG = null, lkEat = false;
const lkEl = k => document.querySelector(`.bu-c[data-lk="${k}"]`);
const lkHush = () => document.querySelectorAll('.bu-c.ask').forEach(c => { c.classList.remove('ask', 'no'); const h = c.querySelector('.lk-h'); if (h) h.remove(); });
function lkDrop() {
  const g = lkG; lkG = null; if (!g) return; clearTimeout(g.t0); clearTimeout(g.t1); g.c.classList.remove('hold');
  if (g.i) { g.i.classList.add('bye'); setTimeout(() => g.i.remove(), 200); }
}
function lkDown(ev) {
  if (lkG) return lkDrop(); const c = ev.target.closest && ev.target.closest('.bu-c[data-lk]'); if (!c || !ev.isPrimary || ev.button || ev.target.closest('.lk-h button')) return;
  const on = c.classList.contains('lk'), g = lkG = { c, on, x: ev.clientX, y: ev.clientY }, d = c.querySelector('.lk-d');
  g.t0 = setTimeout(() => {
    if (lkG !== g) return; if (on) lkHush(); else { d.insertAdjacentHTML('beforeend', lkLock('open pop')); g.i = d.lastElementChild; }
    c.style.setProperty('--lk', (on ? LK_ON : LK_OFF) + 'ms'); void c.offsetWidth; c.classList.add('hold');
    g.t1 = setTimeout(() => { if (lkG !== g) return; lkG = null; lkEat = true; lkSet(c.dataset.lk, on); }, on ? LK_ON : LK_OFF);
  }, on ? LK_WAIT.on : LK_WAIT.off);
}
/* l'interrupteur lui-même, puis l'animation sur la carte redessinée ; was : son dessin et sa hauteur d'avant */
function lkSet(k, on) {
  if (!CHG[k]) return; const c = lkEl(k), g = c && c.querySelector('.lk-d>svg'), was = g && { g: g.outerHTML, h: c.offsetHeight };
  msBuzz(on ? [10, 50, 18] : [18]); ui.navY = window.scrollY; CHG[k]({ checked: on }, k); if (was) lkPlay(k, on, was);
}
function lkPlay(k, on, was) {
  const c = lkEl(k), d = c && c.querySelector('.lk-d'), g = d && d.querySelector('svg'); if (!g) return; const z = document.createElement('span'), h = c.offsetHeight; z.className = 'lk-z'; z.innerHTML = was.g;
  /* z : le dessin d'avant, sous le nouveau (la couleur le gagne depuis le cadenas) ou dessus (elle s'y replie) */
  if (on) { d.prepend(z); d.insertAdjacentHTML('beforeend', lkLock('open')); } else g.after(z);
  if (h !== was.h && c.animate && !matchMedia('(prefers-reduced-motion:reduce)').matches) c.animate([{ height: was.h + 'px' }, { height: h + 'px' }], { duration: 320, easing: 'cubic-bezier(.3,.9,.4,1)' });
  c.classList.add(on ? 'lk-on' : 'lk-off'); setTimeout(() => { c.classList.remove('lk-on', 'lk-off'); z.remove(); if (on) { const i = d.querySelector('.lk-i'); if (i) i.remove(); } }, on ? 1000 : 700);
}
document.addEventListener('pointerdown', lkDown);
document.addEventListener('pointermove', ev => { if (lkG && Math.hypot(ev.clientX - lkG.x, ev.clientY - lkG.y) > 10) lkDrop(); });
['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, () => { lkDrop(); if (lkEat) setTimeout(() => { lkEat = false; }, 60); }));
/* le doigt qui se lève après un appui long ne compte pas comme un toucher ; le menu du navigateur ne s'ouvre pas */
document.addEventListener('click', ev => { if (lkEat) { lkEat = false; ev.preventDefault(); return ev.stopPropagation(); } if (!(ev.target.closest && ev.target.closest('.bu-c.lk'))) lkHush(); }, true);
document.addEventListener('contextmenu', ev => { if (ev.target.closest && ev.target.closest('.bu-c[data-lk]')) ev.preventDefault(); });
/* actions de ces cartes (data-a) */
Object.assign(A, {
  /* un toucher sur une carte grise : le cadenas résiste, puis les deux façons de l'activer ; un second toucher les range */
  lkAsk: v => {
    const c = lkEl(v), was = c && c.classList.contains('ask'); lkHush(); if (!c || was) return true;
    c.insertAdjacentHTML('beforeend', `<div class="lk-h" role="status"><span>Restez appuyé pour l'activer</span><button class="link" data-a="lkGo" data-v="${v}">Voir le réglage</button></div>`); c.classList.add('ask', 'no'); msBuzz(8); return true;
  },
  /* son interrupteur, dans Fonctions optionnelles, amené au milieu de l'écran et souligné un instant */
  lkGo: v => {
    A.sub('options'); render(); let el = document.querySelector(`[data-ch="${v}"]`); if (!el) FEATS.forEach(([, L], a) => L.forEach((g, b) => { if (g[2].some(p => p[0] === v)) el = document.querySelector(`[data-ch="featGrp"][data-v="${a}.${b}"]`); }));
    const r = el && el.closest('.ft'); if (r) { r.scrollIntoView({ block: 'center' }); r.classList.add('ft-hi'); setTimeout(() => r.classList.remove('ft-hi'), 1800); } return true;
  }
});
