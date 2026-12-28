/* Aide · l'explication animée : comment Solde calcule, en quatre temps (premier lancement, puis Réglages › Aide › Bien démarrer).
   Une seule courbe qui se transforme : la paie arrive, les échéances s'en retirent, le reste se partage entre les jours, un solde recopié
   corrige la suite. Les chiffres sont fictifs et tous tirés de FM : la légende ne peut pas contredire le dessin.
   Dépend de : render() (appelle filmOn après chaque dessin), .fm (style.css).
   Règle : le film ne redessine jamais la page, il ne touche qu'à ses propres éléments ; un toucher sur un trait va à ce temps ; animations
   réduites : rien ne bouge seul, les traits se touchent. */
const FM = { pay: 1980, n: 28, ops: [[5, 740, 'Loyer'], [9, 54, ''], [14, 38, 'Assurance'], [20, 45, 'Abonnements']], at: 12, real: 640,
  T: [3000, 4200, 3800, 4600], cap: [['Votre paie arrive.', 'Solde part de ce qu\'il y a sur votre compte.'], ['Vos échéances sont déjà retirées.', 'Notées une fois, comptées chaque mois.'], ['Le reste se partage entre les jours.', 'Voilà ce que vous pouvez dépenser.'], ['Vous recopiez votre solde.', 'De temps en temps, et le chiffre se corrige.']] };
const fmFix = FM.ops.reduce((t, o) => t + o[1], 0), fmDay = (FM.pay - fmFix) / FM.n, fmLeft = FM.ops.filter(o => o[0] >= FM.at).reduce((t, o) => t + o[1], 0), fmDay2 = (FM.real - fmLeft) / (FM.n - FM.at);
const fmE = v => Math.round(v).toLocaleString('fr-FR').replace(/\s/g, '\u202f') + '\u00a0€', fmZ = x => (x = Math.max(0, Math.min(1, x)), 1 - Math.pow(1 - x, 3));
let fmS = null;
/* le temps k, à p (0 à 1) de son mouvement : solde de chaque jour, grand chiffre et son mot */
function fmAt(k, p) {
  const V = [], rise = k ? 1 : fmZ(p), op = j => k > 1 ? 1 : k ? fmZ(p * 1.9 - j * 0.3) : 0, q = k > 2 ? 1 : k > 1 ? fmZ(p) : 0, u = k > 2 ? fmZ(p * 1.5 - 0.5) : 0; let v = FM.pay * rise, gone = 0;
  for (let i = 0; i < FM.n; i++) {
    FM.ops.forEach((o, j) => { if (o[0] === i) { v -= o[1] * op(j); gone += o[1] * op(j); } });
    if (i === FM.at) v += (FM.real - (FM.pay - FM.at * fmDay - (fmFix - fmLeft))) * u;
    V.push(v); v -= (i >= FM.at ? fmDay + (fmDay2 - fmDay) * u : fmDay) * q;
  }
  const big = !k ? [FM.pay * rise, 'sur le compte'] : k === 1 ? [FM.pay - gone, 'à vivre jusqu\'à la paie'] : k === 2 ? [fmDay, 'par jour'] : [fmDay + (fmDay2 - fmDay) * u, 'par jour, recalculé'];
  return { V, big, op, mark: k > 2 ? fmZ(p * 2) : 0 };
}
/* les hauteurs en % : le dessin prend la place qu'on lui laisse */
const fmY = v => 100 - Math.max(0, v) / (FM.pay * 1.08) * 100;
const fmPath = V => V.map((v, i) => (i ? 'V' : 'M0 ') + fmY(v).toFixed(2) + 'H' + ((i + 1) / FM.n * 100).toFixed(2)).join('');
function filmHTML() {
  return `<div class="fm" id="fm"><div class="fm-n"><b class="num" id="fm-b"></b><span id="fm-w"></span></div>
<div class="fm-g" aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path id="fm-a" fill="#2236D9"/><path id="fm-l" fill="none" stroke="#101114" stroke-width="2" vector-effect="non-scaling-stroke"/></svg><div class="fm-d" id="fm-d">${'<i></i>'.repeat(FM.n)}</div><div class="fm-h" id="fm-h" style="left:${(FM.at / FM.n * 100).toFixed(2)}%"></div>
${FM.ops.map((o, j) => o[2] ? `<span id="fm-o${j}" style="left:${(o[0] / FM.n * 100).toFixed(2)}%">${o[2]}<b>−${fmE(o[1])}</b></span>` : '').join('')}<em id="fm-m" style="left:${(FM.at / FM.n * 100).toFixed(2)}%"></em><span class="t" id="fm-t" style="left:${(FM.at / FM.n * 100).toFixed(2)}%">Votre solde<b>${fmE(FM.real)}</b></span></div>
<div class="fm-c" id="fm-c"></div><div class="fm-p">${FM.cap.map((c, k) => `<button data-a="filmTo" data-v="${k}" aria-label="${k + 1} sur ${FM.cap.length} : ${c[0]}"><i></i></button>`).join('')}</div></div>`;
}
/* une image du film : k, le temps ; ms, depuis son début */
function fmDraw(k, ms) {
  const $i = id => document.getElementById('fm-' + id), F = fmAt(k, Math.min(1, ms / 1700)), d = fmPath(F.V), n = document.getElementById('fm'); if (!n) return;
  $i('l').setAttribute('d', d); $i('a').setAttribute('d', d + 'V100H0Z'); $i('b').textContent = fmE(F.big[0]); $i('w').textContent = F.big[1];
  FM.ops.forEach((o, j) => { const e = $i('o' + j); if (e) { e.style.opacity = k === 1 ? fmZ(F.op(j) * 2 - 1) : 0; e.style.top = fmY(F.V[o[0]]) + '%'; } });
  $i('d').style.opacity = k === 2 ? fmZ(ms / 900) : 0; $i('h').style.opacity = F.mark; const y = fmY(F.V[FM.at]) + '%'; ['m', 't'].forEach(x => { $i(x).style.opacity = F.mark; $i(x).style.top = y; });
  if (n.dataset.k !== String(k)) { n.dataset.k = k; $i('c').innerHTML = `<b>${FM.cap[k][0]}</b><div>${FM.cap[k][1]}</div>`; }
  n.querySelectorAll('.fm-p i').forEach((e, j) => { e.style.setProperty('--w', (j < k ? 100 : j > k ? 0 : fmStill() ? 100 : Math.min(100, ms / FM.T[k] * 100)).toFixed(1) + '%'); });
}
const fmStill = () => { try { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
/* après chaque dessin de la page : le film reprend où il en était s'il est à l'écran, s'arrête sinon */
function filmOn() {
  if (!document.getElementById('fm')) { fmS = null; return; }
  if (!fmS) fmS = { k: 0, t: 0, at: 0 }; if (fmStill()) return fmDraw(fmS.k, 1e6);
  fmDraw(fmS.k, fmS.t); if (!fmS.run) { fmS.run = true; fmS.at = 0; requestAnimationFrame(fmTick); }
}
/* une image longue (app en arrière-plan) ne fait pas sauter un temps entier */
function fmTick(now) {
  const s = fmS; if (!s) return; if (!document.getElementById('fm')) { fmS = null; return; }
  s.t += s.at ? Math.min(60, now - s.at) : 0; s.at = now; if (s.t >= FM.T[s.k]) { s.k = (s.k + 1) % FM.cap.length; s.t = 0; } fmDraw(s.k, s.t); requestAnimationFrame(fmTick);
}
const filmSheet = () => head('Comment ça marche') + filmHTML() + '<button class="btn pri" data-a="close">J\'ai compris</button>';
/* actions de cet écran (data-a) */
Object.assign(A, {
  filmTo: v => { if (fmS) { fmS.k = Number(v); fmS.t = 0; fmDraw(fmS.k, fmStill() ? 1e6 : 0); } return true; },
  filmShow: () => { ui.sheet = 'film'; }
});
