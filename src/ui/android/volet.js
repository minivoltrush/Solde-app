/* Android · le reste à vivre dans le volet : une notification silencieuse et permanente (Volet.java), coupée au départ (S.notif.pin).
   Dépend de : le plan des 60 jours (E.plan : v, q et u, le reste à vivre de chaque jour), curveSnap (android/widgets.js), cdOn (carte à débit différé).
   Règle : Java ne calcule rien, il prend le jour dans le plan ; ici, l'interrupteur, son aperçu et ce qui part vers le téléphone. */
const vlDay = i => { const p = E.parts(i); return (p.d === 1 ? '1er' : p.d) + ' ' + MOIS_L[p.m]; };
const vlE = c => S.settings.hidden ? '•••• €' : (c < 0 ? '−' : '') + String(Math.round(Math.abs(c) / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' €';
/* d'où vient le chiffre : le jour des soldes, ou du dernier achat noté avec la carte à débit différé */
const vlFrom = () => cdOn() ? 'dernier achat le ' + dm(E.cardLast(S, T())) : 'soldes du ' + dm(S.anchor);
function syncVolet() { if (BR && BR.setVolet) BR.setVolet(JSON.stringify(S.notif.pin ? { on: true, hide: !!S.settings.hidden, card: cdOn(), sv: vlFrom() } : {})); }
/* l'écran verrouillé : c'est Android qui décide d'y masquer le contenu des notifications (Volet.lockShows) ; l'app dit ce qu'il en est */
const vlLock = () => BR && BR.lockShows && BR.lockShows() ? 'Votre téléphone montre tout le contenu des notifications sur l\'écran verrouillé, montants compris. Pour les masquer : réglages d\'Android, Notifications, Écran verrouillé.' : 'Sur l\'écran verrouillé, les montants restent masqués.';
/* la courbe du volet, comme Volet.java la dessine : pleine jusqu'à aujourd'hui, hachurée ensuite */
function vlCurve(s) {
  const K = E.curveSeries(S, s), W = 340, H = 74, n = K.p.length, v = K.p.filter(x => x != null); if (n < 2 || !v.length) return '';
  const lo = Math.min(0, ...v), hi = Math.max(1, ...v) * 1.06 + 1, X = k => (k * W / n).toFixed(1), Y = x => (H - (x - lo) / (hi - lo) * (H - 3)).toFixed(1), at = Math.max(0, Math.min(n - 1, T() - K.x0)), k0 = K.p.findIndex(x => x != null);
  const d = K.p.map((x, k) => x == null ? '' : (k === k0 ? 'M' : 'L') + X(k) + ' ' + Y(x) + 'L' + X(k + 1) + ' ' + Y(x)).join(''), ar = d + `L${W} ${H}L${X(k0)} ${H}Z`, cx = X(at + 1), y = K.p[at] == null ? null : Y(K.p[at]);
  return `<svg class="vl-g" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs><pattern id="vl-h" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1.6" height="7" fill="#fff" opacity=".38"/></pattern><clipPath id="vl-c"><path d="M0 0H${W}V${H - 10}a10 10 0 0 1-10 10H10a10 10 0 0 1-10-10Z"/></clipPath><clipPath id="vl-n"><rect x="${cx}" width="${W}" height="${H}"/></clipPath></defs><g clip-path="url(#vl-c)"><path d="${ar}" fill="#2236D9"/><path d="${ar}" fill="url(#vl-h)" clip-path="url(#vl-n)"/></g><path d="${d}" fill="none" stroke="#101114" stroke-width="2.4"/>${y == null || at === n - 1 ? '' : `<circle cx="${cx}" cy="${y}" r="4.4" fill="#fff" stroke="#101114" stroke-width="2.4"/>`}</svg>`;
}
/* Réglages › Notifications : l'interrupteur, et la notification telle qu'elle sera dans le volet */
function voletSection() {
  if (!BR || !BR.setVolet) return '';
  let p = null, s = null; try { p = fullPlan()[0]; s = E.summary(S, T()); } catch (e) {} if (!p) return '';
  const bt = cdOn() ? ['Noter un achat'] : ['Mettre à jour', 'Noter une dépense'];
  return `<section><h2>Toujours dans le volet</h2>${setSw('Garder le reste à vivre dans le volet', 'volet', !!S.notif.pin, 'Une notification silencieuse, à jour chaque matin sans ouvrir Solde. ' + vlLock())}
<div class="glass nc vl${S.notif.pin ? '' : ' off'}" role="img" aria-label="Aperçu : ${esc(vlE(p.v))} jusqu'au ${p.u}"><div class="nc-h"><strong>Solde</strong><span>${vlFrom()}</span></div><div class="vl-t"><b class="num">${vlE(p.v)}</b><span>jusqu'au ${p.u}${p.q == null ? '' : `<strong>${vlE(p.q)} par jour</strong>`}</span></div>${vlCurve(s)}<div class="vl-b">${bt.map(x => `<span>${x}</span>`).join('')}</div></div></section>`;
}
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  volet: el => { const n = E.copy(S); if (el.checked && BR && !BR.notifAllowed()) BR.askNotif(); n.notif.pin = el.checked; return commit(n, el.checked ? 'Tirez le volet : le reste à vivre y est' : 'Retiré du volet'); }
});
