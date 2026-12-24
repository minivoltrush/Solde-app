/* Réglages · la notification à votre heure : l'app remarque quand vous mettez Solde à jour et le propose une seule fois, sur l'accueil ; la page
   Au bon moment (sous-page 'hour', ouverte aussi depuis Notifications) montre les 24 heures et la notification avant et après.
   Dépend de : E.goodHour (calc/bonne-heure.js), fullPlan (android/notifications.js).
   Règle : S.notif.tip retient la proposition (le jour où elle est apparue, −1 une fois tranchée) ; sans réponse, elle s'en va au bout d'une semaine. */
const hrT = m => Math.floor(m / 60) % 24 + ' h' + (m % 60 ? ' ' + String(m % 60).padStart(2, '0') : '');
const hrWin = r => `entre ${hrT(r.h * 60)} et ${hrT((r.h + 2) * 60)}`;
const hrOn = () => !!(BR && S.notif && S.notif.on);
/* au lancement : la première fois que la proposition vaut la peine */
function hourCheck() { if (!hrOn() || S.notif.tip != null || !E.goodHour(S, T()).go) return false; S.notif.tip = T(); return true; }
const hrBtns = r => `<button class="btn pri" data-a="hourGo">Passer à ${hrT(r.h * 60)}</button><button class="btn" data-a="hourKeep">Garder ${hrT(r.cur)}</button>`;
function hourHome() {
  const tip = S.notif && S.notif.tip; if (!hrOn() || tip == null || tip < 0 || T() - tip > 6) return ''; const r = E.goodHour(S, T()); if (!r.go) return '';
  return `<div class="rv-ask home"><div class="rv-q"><strong>Votre notification, à votre heure ?</strong> Vous mettez Solde à jour surtout ${hrWin(r)}. Elle arrive à ${hrT(r.cur)}.</div><div class="hr-b">${hrBtns(r)}<button class="link" data-a="sub" data-v="hour">Voir</button></div></div>`;
}
/* la notification telle qu'elle arriverait à cette heure (le soir, elle parle du lendemain) */
function hourPlan(h, m) { const n = S.notif; S.notif = Object.assign({}, n, { hour: h, minute: m }); try { return fullPlan().find(p => p.t) || null; } catch (e) { return null; } finally { S.notif = n; } }
function hourChart(r) {
  const W = 342, H = 176, B = 150, top = 46, mx = Math.max(1, ...r.by), w = W / 24, X = r.cur / 60 * w, on = k => k === r.h || k === (r.h + 1) % 24, lx = Math.max(52, Math.min(W - 52, X));
  return `<svg class="hr-g" viewBox="0 0 ${W} ${H}" role="img" aria-label="Vos mises à jour, heure par heure : ${r.k} sur ${r.n} ${hrWin(r)}">${r.by.map((v, k) => { const h = v ? Math.max(4, v / mx * (B - top)) : 2; return `<rect x="${(k * w + 1.6).toFixed(1)}" y="${(B - h).toFixed(1)}" width="${(w - 3.2).toFixed(1)}" height="${h.toFixed(1)}" rx="${v ? 2.5 : 1}" fill="${!v ? '#E3E4E8' : on(k) ? '#2236D9' : '#C7CDF6'}"/>`; }).join('')}<path d="M${X.toFixed(1)} 32V${B}" stroke="#101114" stroke-width="1.6" stroke-dasharray="3 3"/><text x="${lx.toFixed(1)}" y="12" class="hr-n">votre notification</text><text x="${lx.toFixed(1)}" y="26" class="hr-n">${hrT(r.cur)}</text>${[0, 6, 12, 18].map(k => `<text x="${(k * w + 1.6).toFixed(1)}" y="${H - 8}" class="hr-x">${k} h</text>`).join('')}</svg>`;
}
function pageHour() {
  const r = E.goodHour(S, T()); if (r.need) return `<div class="mut">Encore ${r.need} mise${r.need > 1 ? 's' : ''} à jour, et l'app saura à quelle heure vous la faites d'habitude.</div>`;
  const card = (p, h, old) => !p ? '' : `<div class="hr-p${old ? ' old' : ''}"><div><strong>Solde</strong><span>${h}</span></div><b>${esc(p.t)}</b><p>${esc(p.b)}</p></div>`, on = hrOn();
  const say = !on ? 'Votre notification du jour est coupée.' : r.far ? 'Votre notification, elle, arrive à ' + hrT(r.cur) + '.' : 'Votre notification arrive à ' + hrT(r.cur) + ', au bon moment.';
  return `<div class="hr-t">Vous mettez Solde à jour surtout ${hrWin(r)} : ${r.k} fois sur ${r.n}. ${say}</div>${hourChart(r)}` +
    (on && r.go ? card(hourPlan(Math.floor(r.cur / 60), r.cur % 60), hrT(r.cur), true) + '<div class="hr-v" aria-hidden="true">↓</div>' + card(hourPlan(r.h, 0), hrT(r.h * 60)) + `<div class="hr-b col">${hrBtns(r)}</div>` : '');
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  hourGo: () => { const n = E.copy(S), r = E.goodHour(S, T()); Object.assign(n.notif, { hour: r.h, minute: 0, tip: -1 }); commit(n, 'Notification à ' + hrT(r.h * 60)); return true; },
  hourKeep: () => { const n = E.copy(S); n.notif.tip = -1; commit(n, 'Notification gardée à ' + hrT(E.goodHour(S, T()).cur)); return true; }
});
