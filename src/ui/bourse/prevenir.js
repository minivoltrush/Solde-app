/* Bourse · « Me prévenir » : l'alerte de cours d'une ligne (feuille ui.sheet = 'prevenir', ui.so : { k, side, v, once }), un trait à glisser sur la
   courbe d'un an, sous le cours ou au-dessus ; le prix se tape aussi. L'app dit combien de fois il aurait sonné, avant de poser l'alerte.
   Dépend de : E.alertHits, alertKey, alertFired (calc/ligne.js), clOf (clotures.js), lnCost, lnCur, lnPc, lnAxis (fiche.js), niceStep
   (socle/graphe-doigt.js), BR.setAlerts (android/notifications.js), BR.alertsHit. Java : Alertes.java, la même règle.
   Règles : une fois par jour, à l'heure de la notification, Android compare le cours ; l'alerte sonne quand il passe le prix, pas chaque jour tant
   qu'il y reste. h.below, h.above : les prix ; h.below1, h.above1 : une seule fois (puis elle s'éteint) ; h.rang : la dernière qui a sonné. */
const SO_H = 214, SO_P = 24 /* marge du dessin : la poignée y tient */, SO_S = ['below', 'above'], soAt = { below: 'sous ', above: 'au-dessus de ' };
const soOn = h => h.below > 0 || h.above > 0;
/* les alertes posées, pour Android */
const soList = () => S.invest.holdings.filter(h => !isUnlisted(h)).reduce((L, h) => L.concat(SO_S.filter(s => h[s] > 0).map(s => ({ key: E.alertKey(h.sym, s, h[s], h[s + '1']), sym: h.sym, name: shortName(h), cur: curLab(natOf(h)), side: s, v: h[s], once: !!h[s + '1'] }))), []);
/* au lancement et au retour dans l'app : celles qui ont sonné ; « une seule fois » s'éteint */
function soPull() {
  if (!BR || !BR.alertsHit || !S || demo) return; /* mode test : les alertes sont celles des vraies données */
  let H; try { H = JSON.parse(BR.alertsHit() || '{}'); } catch (e) { return; } if (E.alertFired(S, H, E.toDay).length) keep();
}
/* dans la fiche : l'alerte posée, ou la dernière qui a sonné */
function soRow(h, k) {
  const u = esc(curLab(natOf(h))), L = SO_S.filter(s => h[s] > 0), r = h.rang, said = r ? `a sonné le ${dm(r.i)}, à ${num(r.p)} ${u}` : '';
  const row = (s, v, sub) => `<button class="row" data-a="soOpen" data-v="${k}" data-k="${s}"><span class="so-b">${LN_BELL}</span><span class="grow">Alerte ${soAt[s]}${num(v)} ${u}<span class="sub">${sub}</span></span><span class="mut" aria-hidden="true">›</span></button>`;
  return L.length || r ? `<div>${L.map(s => row(s, h[s], (h[s + '1'] ? 'une seule fois' : 'à chaque passage') + (r && r.side === s ? ' · ' + said : ''))).join('')}${r && !L.includes(r.side) ? row(r.side, r.v, said + ', éteinte') : ''}</div>` : '';
}
/* ce que la feuille dessine : clôtures d'un an, cours, prix payé, échelle (de la place au-dessus pour une alerte haute) */
function soData() {
  const a = ui.so, h = S.invest.holdings[a.k], q = S.invest.cache[h.sym], s = clOf(h.sym), t = T(), P = []; (s ? s.d : []).forEach((d, n) => { if (d > t - 366) P.push({ t: d, v: s.c[n] }); });
  const px = q ? q.price : P.length ? P[P.length - 1].v : 0, V = P.map(p => p.v).concat(px), up = a.side === 'above', c = lnCost(h, q), v = a.v > 0 ? a.v : px;
  const lo = Math.min(...V, up ? px : px * .85, v), hi = Math.max(...V, up ? px * 1.2 : px, v), y = x => SO_P + (1 - (x - lo) / ((hi - lo) || 1)) * (SO_H - 2 * SO_P);
  return { h, s, P, px, c, lo, hi, y, up, u: lnCur(h, q), step: niceStep(px * .0015), inv: p => lo + (1 - (p - SO_P) / (SO_H - 2 * SO_P)) * (hi - lo) };
}
/* le bon côté du cours : une alerte déjà franchie ne servirait à rien */
const soOk = D => ui.so.v > 0 && (D.up ? ui.so.v > D.px : ui.so.v < D.px);
function soSay(D) {
  const a = ui.so; if (!(a.v > 0)) return 'Glissez le trait, ou tapez un prix.'; if (!soOk(D)) return `<span class="warn-t">Le cours est déjà ${D.up ? 'au-dessus' : 'en dessous'} : ${num(D.px)} ${esc(D.u)}.</span>`;
  const g = D.c ? (a.v / D.c - 1) * 100 : null, r = g == null ? 0 : Math.round(Math.abs(g));
  return `${lnPc((a.v / D.px - 1) * 100)} d'ici là${g == null ? '' : !r ? ', à votre prix payé' : g > 0 ? `, ${D.up ? '' : 'encore '}${r} % au-dessus de votre prix payé` : `, ${r} % sous votre prix payé`}`;
}
function soCard(D) {
  const a = ui.so, t = T(), L = E.alertHits(D.s, t, a.v, a.side), n = L.length, since = D.P.length && D.P[0].t > t - 330 ? 'depuis le ' + dm(D.P[0].t) : 'en un an', S4 = n > 4 ? L.slice(-3) : L, last = S4.length - 1;
  if (D.P.length < 2) return '<b>La courbe se charge</b>'; if (n) return `<b>Elle aurait sonné ${n === 1 ? 'une fois' : n + ' fois'} ${since}</b><span>${n > 4 ? 'dont les ' : ''}${S4.map((i, k) => (k && k === last ? ' et ' : k ? ', ' : '') + dm(i)).join('')}</span>`;
  const R = E.yearRange(D.s, t, D.px); return `<b>Elle n'aurait pas sonné ${since}</b><span>${!R ? '' : D.up ? `Son plus haut : ${num(R.hi.v)} ${esc(D.u)}, ${R.hi.i === t ? 'aujourd\'hui' : 'le ' + dm(R.hi.i)}` : `Son plus bas : ${num(R.lo.v)} ${esc(D.u)}, ${R.lo.i === t ? 'aujourd\'hui' : 'le ' + dm(R.lo.i)}`}</span>`;
}
const soFr = D => i => D.P.length > 1 ? (i - D.P[0].t) / (D.P[D.P.length - 1].t - D.P[0].t) : 0;
function soSvg(D) {
  if (D.P.length < 2) return ''; const fr = soFr(D), f1 = x => x.toFixed(1), X = i => f1(Math.max(0, Math.min(1, fr(i))) * 1000), st = lnSteps(D.h, S.invest.cache[D.h.sym]).filter(x => x.v != null), x1 = D.P[D.P.length - 1].t, x0 = D.P[0].t;
  const line = st.map((x, k) => { const a = Math.max(x0, x.i), b = Math.min(x1, k + 1 < st.length ? st[k + 1].i : x1), y = f1(Math.max(0, Math.min(SO_H, D.y(x.v)))); return b > a ? `M${X(a)} ${y}H${X(b)}` : ''; }).join(''), inn = D.c && D.y(D.c) > 0 && D.y(D.c) < SO_H;
  return `<svg viewBox="0 0 1000 ${SO_H}" preserveAspectRatio="none" style="height:${SO_H}px" role="img" aria-label="Le cours sur un an">${line && inn ? `<path d="${line}" fill="none" stroke="#2236D9" stroke-width="1.6" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>` : ''}<path d="${D.P.map((p, k) => (k ? 'L' : 'M') + X(p.t) + ' ' + f1(D.y(p.v))).join('')}" fill="none" stroke="#101114" stroke-width="1.8" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
}
const soDots = D => { const fr = soFr(D), y = D.y(ui.so.v).toFixed(1); return D.P.length > 1 ? E.alertHits(D.s, T(), ui.so.v, ui.so.side).map(i => `<i style="left:${(fr(i) * 100).toFixed(1)}%;top:${y}px"></i>`).join('') : ''; };
/* pendant le geste ou la frappe : la courbe reste, le trait, les passages et les textes suivent */
function soLive(typed) {
  const a = ui.so, D = soData(), $i = id => document.getElementById(id), y = D.y(a.v > 0 ? a.v : D.px), box = $i('so-ch'); if (!box) return;
  if (box.dataset.r !== D.lo + '|' + D.hi) { $i('so-svg').innerHTML = soSvg(D); box.dataset.r = D.lo + '|' + D.hi; }
  $i('so-h').style.top = y + 'px'; $i('so-t').style.cssText = D.up ? `top:0;height:${y}px` : `top:${y}px;bottom:0`; $i('so-d').innerHTML = soDots(D); $i('so-say').innerHTML = soSay(D); $i('so-card').innerHTML = soCard(D); $i('so-ok').disabled = !soOk(D);
  const txt = typed ? $i('so-v').value : num(a.v); if (!typed) $i('so-v').value = txt; $i('so-w').textContent = txt || '0'; const h = $i('so-h'); h.setAttribute('aria-valuenow', a.v); h.setAttribute('aria-valuetext', num(a.v || 0) + ' ' + D.u);
}
/* au pas, du bon côté du cours, dans le dessin ; une petite vibration quand le nombre de passages change */
function soTo(v) {
  const a = ui.so, D = soData(), k = D.step, r = x => Math.round(Math.round(x / k) * k * 1e4) / 1e4; let x = r(v); if (D.up) x = Math.max(x, r(Math.floor(D.px / k + 1) * k)); else x = Math.min(x, r(Math.ceil(D.px / k - 1) * k));
  x = Math.max(r(Math.ceil(D.lo / k) * k), Math.min(r(Math.floor(D.hi / k) * k), x)); if (x === a.v) return; const n = E.alertHits(D.s, T(), a.v, a.side).length; a.v = x; soLive();
  if (navigator.vibrate && E.alertHits(D.s, T(), x, a.side).length !== n) try { navigator.vibrate(6); } catch (e) {}
}
const soIn = txt => { const v = dec(txt); ui.so.v = v > 0 ? v : 0; soLive(true); };
/* une alerte à proposer : à 6 % du cours */
const soDef = (h, side) => { const q = S.invest.cache[h.sym], s = clOf(h.sym), px = q ? q.price : s ? s.c[s.c.length - 1] : 0, k = niceStep(px * .0015); return px ? Math.round(Math.round(px * (side === 'above' ? 1.06 : .94) / k) * k * 1e4) / 1e4 : 0; };
const soSet = (h, k, side) => { ui.so = { k, side, v: h[side] > 0 ? h[side] : soDef(h, side), once: h[side] > 0 ? !!h[side + '1'] : true }; };
function soSheet() {
  const a = ui.so, D = soData(), h = D.h, had = h[a.side] > 0, y = D.y(a.v > 0 ? a.v : D.px), u = esc(D.u), n = S.notif, at = n.hour + ' h' + (n.minute ? ' ' + String(n.minute).padStart(2, '0') : ''), txt = num(a.v || 0);
  return `<div><div class="ln-t"><strong>Me prévenir</strong><button class="link" data-a="soBack">Fermer</button></div><div class="mut">${esc(shortName(h))}, ${num(D.px)} ${u}</div></div>
<div class="tr-ms" role="group" aria-label="Côté de l'alerte">${[['below', 'Sous un prix'], ['above', 'Au-dessus']].map(([k, l]) => `<button class="${a.side === k ? 'on' : ''}" data-a="soSide" data-v="${k}" aria-pressed="${a.side === k}">${l}</button>`).join('')}</div>
<div><label class="so-v num"><span><b id="so-w" aria-hidden="true">${txt}</b><input id="so-v" type="text" inputmode="decimal" autocomplete="off" value="${txt}" data-in="so" aria-label="Prix de l'alerte"></span> ${u}</label><div class="mut" id="so-say">${soSay(D)}</div></div>
<div><div class="so-ch" id="so-ch" data-r="${D.lo}|${D.hi}" style="height:${SO_H}px"><div id="so-svg">${soSvg(D)}</div><i class="so-t" id="so-t" style="${D.up ? `top:0;height:${y}px` : `top:${y}px;bottom:0`}"></i><div class="so-d" id="so-d">${soDots(D)}</div><div class="so-h" id="so-h" role="slider" tabindex="0" aria-orientation="vertical" aria-label="Prix de l'alerte, à glisser" aria-valuemin="${D.lo}" aria-valuemax="${D.hi}" aria-valuenow="${a.v}" aria-valuetext="${txt} ${u}" style="top:${y}px"><b><svg width="18" height="22" viewBox="0 0 18 22" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8l5-5 5 5M4 14l5 5 5-5"/></svg></b></div></div>
<div class="ln-ax"><span style="left:0">${D.P.length ? dm(D.P[0].t) + ' ' + E.parts(D.P[0].t).y : ''}</span><span style="left:50%;transform:translateX(-50%)">glissez le trait</span><span style="right:0">aujourd'hui</span></div></div>
<div class="so-c" id="so-card">${soCard(D)}</div>
<label class="row" style="min-height:54px;border-top:0"><span class="grow">Une seule fois<span class="sub">${a.once ? 'Puis l\'alerte s\'éteint' : `Sonne à chaque passage ${D.up ? 'au-dessus' : 'en dessous'}`}</span></span><input class="sw" type="checkbox" role="switch" data-ch="soOnce" aria-label="Une seule fois" ${a.once ? 'checked' : ''}></label>
<div class="mut" style="font-size:12.5px">${demo ? 'Mode test : aucune alerte ne part.' : !BR ? 'Les alertes sonnent dans l\'app Android.' : BR.notifAllowed && !BR.notifAllowed() ? 'Android bloque les notifications de Solde : autorisez-les pour être prévenu.' : `Cours vérifié une fois par jour, vers ${at}.`}</div>
<div class="so-f">${had ? '<button class="btn danger" data-a="soDel">Retirer</button>' : '<span></span>'}<button class="btn pri" id="so-ok" data-a="soSave"${soOk(D) ? '' : ' disabled'}>${had ? 'Enregistrer' : 'Poser l\'alerte'}</button></div>`;
}
/* pose ou retire : la fiche revient, l'alerte s'y lit */
function soKeep(f) { const n = E.copy(S), h = n.invest.holdings[ui.so.k]; f(h); delete h.rang; prev = S; S = n; save(); ui.flash = ''; ui.sheet = 'detail'; }
Object.assign(A, {
  soOpen: (v, el) => { const k = Number(v), h = S.invest.holdings[k], s = el && el.dataset.k; if (!ui.detail || ui.detail.k !== k) A.openDetail(v); soSet(h, k, s || (h.above > 0 && !(h.below > 0) ? 'above' : 'below')); ui.sheet = 'prevenir'; },
  soSide: v => { soSet(S.invest.holdings[ui.so.k], ui.so.k, v); },
  soBack: () => { ui.sheet = 'detail'; },
  soDel: () => { const s = ui.so.side; soKeep(h => { h[s] = 0; delete h[s + '1']; }); },
  soSave: () => { const a = ui.so; if (!soOk(soData())) return true; if (BR && !demo && BR.notifAllowed && !BR.notifAllowed()) BR.askNotif(); soKeep(h => { h[a.side] = Math.round(a.v * 1e4) / 1e4; if (a.once) h[a.side + '1'] = true; else delete h[a.side + '1']; }); }
});
Object.assign(CHG, { soOnce: el => { ui.so.once = el.checked; return render(); } });
/* le trait se prend au doigt (toute sa largeur) ou aux flèches du clavier */
let soDrag = null;
document.addEventListener('pointerdown', ev => { const e = ui.so && ev.target.closest && ev.target.closest('#so-h'); if (!e) return; soDrag = { id: ev.pointerId, d: ev.clientY - e.parentNode.getBoundingClientRect().top - soData().y(ui.so.v || soData().px) }; });
document.addEventListener('pointermove', ev => { if (!soDrag || ev.pointerId !== soDrag.id) return; const b = document.getElementById('so-ch'); if (b) soTo(soData().inv(ev.clientY - b.getBoundingClientRect().top - soDrag.d)); });
['pointerup', 'pointercancel'].forEach(k => document.addEventListener(k, () => { soDrag = null; }));
document.addEventListener('keydown', ev => { if (!ui.so || !ev.target || ev.target.id !== 'so-h') return; const n = { ArrowUp: 1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[ev.key]; if (!n) return; ev.preventDefault(); soTo(ui.so.v + n * soData().step); });
