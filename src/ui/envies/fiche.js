/* Envies · le relevé d'une envie (vue ui.view = 'envie', ui.wiId) : réservé, reste à réserver, date d'achat, puis chaque mouvement de la réserve,
   passé et prévu, comme un relevé de compte. Et ses feuilles : ajuster la réserve (enviemv), l'achat (envieachat), un cycle qui dérape
   (enviecut), abandonner (enviedrop).
   Dépend de : E.enLedger, E.enFast, E.enLack, E.enMove, E.enBuy, E.enDrop (calc/envies.js), envies/envies.js, head, amountBox, field.
   Règle : un relevé se lit comme celui d'une banque, sans couleur ni commentaire inutile ; chaque choix montre ses effets avant le toucher,
   calculés sur une copie de S. */
/* Paie, avance… ; sub : ce qui vient du versement réduit */
const WI_K = { dep: 'Première part', part: 'Part de la paie', av: 'Avance', main: 'À la main', rep: 'Dépassement repris', achat: 'Achat prévu' };
function wiLedger(q) {
  const { X } = wiX(), R = E.enLedger(S, X, q.e.id), w = q.e.way && q.e.way.w === 'vers' ? q.e.way : null, fast = (S.envies.early || {}).id === q.e.id ? E.enFast(S, T(), wiO()) : null;
  /* ce que le versement réduit a laissé, cycle par cycle */
  const occ = w ? E.progOcc(S, T(), q.e.at - 1, T() + 440).filter(o => o.rule === w.rule && w.set[o.id] !== undefined).map(o => ({ i: o.i, a: w.a + w.set[o.id] })) : [], ends = E.paydays(S, T() + 440).map(p => p.i), upTo = i => ends.find(p => p > i) || 1e9;
  const from = r => { if (!w || r.a <= 0 || !['dep', 'part'].includes(r.k)) return 0; const z = upTo(r.i); return Math.min(r.a, occ.filter(o => o.i >= r.i && o.i < z).reduce((x, o) => x + o.a, 0)); };
  /* le premier mouvement d'une envie : toute la somme, ou une première part */
  const lab = r => r === R[0] && r.st === 'past' && ['dep', 'av'].includes(r.k) ? (r.a >= q.e.a ? 'Somme réservée' : 'Première part') : r.st === 'next' && r.k === 'part' ? 'Part prévue' : r.k === 'dep' ? 'Avance' : WI_K[r.k] || r.k;
  const row = (r, c) => { const v = from(r); return `<tr class="${c}"><td>${dm(r.i)}</td><td>${lab(r)}${v ? `<span class="sub">dont ${wiE(v)} pris sur ${esc(w.label)}</span>` : ''}</td><td>${(r.a > 0 ? '+' : '') + wiE(r.a)}</td><td><b>${wiE(r.r)}</b></td></tr>`; };
  const past = R.filter(r => r.st === 'past'), next = R.filter(r => r.st === 'next'), last = past.length ? past[past.length - 1].r : 0;
  return `<table class="wi-tb"><thead><tr><th>Date</th><th>Origine</th><th>Montant</th><th>Réservé</th></tr></thead><tbody>${past.map(r => row(r, '')).join('')}${fast && fast.more > 0 ? `<tr class="p"><td>${dm(T())}</td><td>Avance, proposée</td><td>+${wiE(fast.more)}</td><td><b>${wiE(last + Math.min(fast.more, q.e.a - last))}</b></td></tr>` : ''}${next.map(r => row(r, 'n')).join('')}</tbody></table>`;
}
/* ce que l'achat laisse : par jour et plus bas d'ici la paie, l'opération comprise */
function wiAfter(id, price, date, inn) { const n = E.copy(S), t = T(), x = inn ? null : { id: 'essai', i: Math.max(date, S.anchor + 1) }; const r = E.enBuy(n, t, id, price, x, wiO()), s = E.summary(n, t); return { r, s, n }; }
function envieView() {
  const q = wiX().X.Q.find(z => z.e.id === ui.wiId); if (!q) { ui.view = 'envies'; return enviesView(); }
  const e = q.e, t = T(), left = Math.max(0, e.a - q.got), way = wiWayTxt(e), M = wiX(), wait = M.X.wait && q.full;
  const cell = (l, v, s) => `<div><span class="sub">${l}</span><b class="num">${v}</b>${s ? `<span class="sub">${s}</span>` : ''}</div>`;
  const shift = !q.full && e.was != null && e.due != null && Math.abs(e.due - e.was) > 5 ? 'le ' + wiD(e.was) + ' au départ' : '';
  const box = wiBox(q, wait);
  const back = e.way && e.way.w === 'vers' ? ` Le versement ${esc(e.way.label)} retrouve ${wiE(e.way.a)}.` : e.way && e.way.w === 'jour' ? ` Votre budget retrouve ${wiE(e.way.from)} par jour.` : '';
  return `<main class="page wi" style="gap:0"><div class="wi-nav"><button class="link" data-a="view" data-v="envies">‹ Mes envies</button><button class="link" data-a="wiEdit" data-v="${esc(e.id)}">Modifier</button></div>
<h2 class="wi-h2">${esc(e.name)}</h2><div class="mut">Réserve de ${wiE(e.a)}, une part à chaque paie${way ? ' · ' + way : ''}</div>
<div class="wi-cols">${cell('Réservé', wiE(q.got))}${cell('Reste à réserver', wiE(left))}${cell('Achat', q.full ? 'possible' : q.k == null ? '–' : wiD(e.due != null ? e.due : M.X.C[q.k].i), shift || (q.k == null && !q.full ? 'pas à ce rythme' : ''))}</div>
<div class="fz-h" style="margin-top:20px">Mouvements de la réserve</div>${wiLedger(q)}${wiSoon(q)}${box}
<div class="wi-acts"><button class="btn" data-a="wiMv" data-v="${esc(e.id)}">Ajuster la réserve</button><button class="btn" data-a="wiBuy" data-v="${esc(e.id)}">C'est acheté</button></div>
<div class="mut wi-ft">« C'est acheté » inscrit la dépense et libère la réserve.${back} La réserve reste sur votre compte : elle sort seulement du reste à vivre.</div></main>`;
}
/* deux envies à la même paie : la première est réservée en entier avant sa date ; celle-ci garde une marge, et le dit */
function wiSoon(q) {
  if (q.full || q.k == null) return ''; const X = wiX().X, r = E.enLedger(S, X, q.e.id).find(z => z.st === 'next' && z.k === 'part' && z.r >= q.e.a);
  return r && r.i < X.C[q.k].i ? `<div class="mut wi-ft">Réservée en entier dès le ${blDot(wiD(r.i))} La date d'achat, plus prudente, garde une marge pour l'imprévu.</div>` : '';
}
/* une question à la fois : la somme est là, le cycle dérape, ou la date peut avancer */
function wiBox(q, wait) {
  const e = q.e, wrap = (txt, b) => `<div class="wi-box"><p>${txt}</p><div class="wi-bb">${b}</div></div>`, b = x => `<b>${x}</b>`;
  if (wait) return wrap(`La paie est passée : la somme devrait être là. ${b('Mettez vos soldes à jour')} pour le confirmer.`, '<button class="btn pri" data-a="openUpdate">Mettre à jour</button>');
  if (q.full) { const A = wiAfter(e.id, e.a, T(), false), s = A.s; return wrap(`${b('La somme est là.')} Après l'achat, il resterait ${s.perDay == null ? b(blE(s.rav)) : b(blE(s.perDay)) + ' par jour'} jusqu'au ${dm(s.pay.i)} ; au plus bas, ${blE(s.low.v)} le ${blDot(dm(s.low.i))}`, `<button class="btn pri" data-a="wiBuy" data-v="${esc(e.id)}">C'est acheté</button>`); }
  const k = wiLackNow(); if (k && k.id === e.id) return wrap(wiGone(k) ? `Dépassement ce cycle : les ${b(wiE(k.H))} réservés ne sont plus couverts d'ici la paie.` : `Dépassement ce cycle : il manque ${b(wiE(k.m))} pour que la réserve reste couverte d'ici la paie.`, '<button class="btn pri" data-a="wiCutOpen">Choisir</button>');
  const f = (S.envies.early || {}).id === e.id ? E.enFast(S, T(), wiO()) : null; if (f) return wrap(`Possible dès ${b(f.i <= T() ? 'aujourd\'hui' : 'le ' + wiD(f.i))} au lieu du ${wiD(f.was)}${f.more > 0 ? `, en réservant ${b(wiE(f.more))} de plus aujourd'hui` : ''}. Il resterait ${b(blE(f.per))} par jour ce cycle.`, `<button class="btn pri" data-a="wiFast">Avancer</button><button class="btn" data-a="wiStay">Garder la date</button>`);
  return '';
}
/* un cycle qui dérape, seulement sur des soldes récents */
const wiLackNow = () => wiOn() && S.envies && T() - S.anchor <= 3 ? E.enLack(S, T(), wiO()) : null;
/* le manque dépasse la réserve : elle n'est plus couverte du tout, et c'est elle qu'on montre (le reste du manque ne vient pas d'elle) */
const wiGone = k => k.m >= k.H;

/* ---------- Un cycle dérape ---------- */
function wiCutSheet() {
  const k = wiLackNow(), f = ui.form; if (!k) return head('La réserve est couverte') + '<div class="mut">Vos derniers soldes suffisent : rien à changer.</div>';
  const e = wiList().find(x => x.id === k.id), o = wiO(), own = o.real != null && k.b.per >= o.real, best = own || (o.dly > 0 && k.b.per >= o.dly) ? 'b' : 'a', on = f.c || best, X = wiX().X, F = E.enFixes(S, T(), X.PL).filter(x => x.on);
  const due = v => v == null ? 'pas à ce rythme' : v <= T() ? 'possible' : wiD(v), opt = (c, t1, A, dis) => `<button class="wi-op${on === c ? ' on' : ''}" role="radio" aria-checked="${on === c}" data-a="formSet" data-k="c" data-v="${c}"${dis ? ' disabled' : ''}><i aria-hidden="true"></i><span class="grow"><b>${t1}</b><span class="wi-o2"><span><span class="sub">Par jour d'ici la paie</span><strong>${blE(A.per)}</strong></span><span><span class="sub">${esc(e.name)}</span><strong>${due(A.i)}</strong></span></span>${c === best ? `<span class="wi-why">Conseillé : ${c === 'a' ? k.a.per >= (o.real == null ? k.real : o.real) ? 'de quoi garder votre rythme jusqu\'à la paie' : 'au plus près de ce que vous dépensez vraiment' : own ? `votre rythme réel, ${wiE(o.real)} par jour, y suffit` : `tenir votre budget de ${wiE(o.dly)} y suffit`}.</span>` : ''}</span></button>`;
  const li = (a, b, c) => `<div><span class="mut">${a}</span><span class="grow">${b}</span><b>${c}</b></div>`;
  return head('Un cycle dérape') + `<p class="wi-say" style="min-height:0">${wiGone(k) ? `<b class="neg">${wiE(k.H)} réservés</b> ne sont plus couverts jusqu'au ${blDot(dm(k.pay))}` : `<b class="neg">Il manque ${wiE(k.m)}</b> pour garder la réserve jusqu'au ${blDot(dm(k.pay))}`}</p><div class="mut" style="font-size:13.5px;line-height:1.5">Rien n'est touché sans vous. Avec la réserve entière, il resterait ${blE(k.b.per)} par jour jusqu'à la paie${o.pend > 0 ? `, et ${wiE(o.pend)} déjà payés vont encore sortir` : ''} ; ${o.real != null && o.real >= o.dly ? `vous dépensez ${blE(k.real)} par jour` : `votre budget est de ${blE(k.real)} par jour`}.</div>
<div role="radiogroup" aria-label="Que faire" class="wi-fs">${opt('a', `Reprendre ${wiE(k.take)} dans la réserve`, k.a)}${opt('b', 'Garder la réserve', k.b, k.b.per <= 0)}</div><button class="btn pri wi-go" data-a="wiCutGo" data-v="${on}">Appliquer</button>
<div class="fz-h" style="margin-top:14px">Ce que l'app ne touche pas</div><div class="wi-li">${F.map(x => li('À date fixe', wiFx(x).name + ', le ' + dm(x.i), wiE(x.got) + ' gardés')).join('')}${o.floor ? li('Matelas', 'à garder sur le compte', wiE(o.floor)) : ''}${li('Échéances', 'à leur date', 'inchangées')}</div>`;
}

/* ---------- Ajuster la réserve ---------- */
function wiMvSheet() {
  const f = ui.form, t = T(), o = wiO(), M = wiX().X, G = M.Q.length ? M.Q[M.Q.length - 1].g1 : 0, H = M.H, q0 = M.Q.find(z => z.e.id === f.id), e = q0.e, v = Math.max(-H, Math.min(G - H, f.v || 0)); f.v = v;
  const n = E.copy(S); if (v) E.enMove(n, t, v, o); const s = E.summary(n, t), z = n.envies.list.find(x => x.id === e.id), H1 = H + v, cell = (l, x, s2) => `<div><span class="sub">${l}</span><b class="num">${x}</b>${s2 ? `<span class="sub">${s2}</span>` : ''}</div>`;
  return head('Ajuster la réserve') + `<div class="wi-am"><button class="wi-pm big" data-a="wiMvStep" data-v="-1000" aria-label="10 € de moins"${H + v <= 0 ? ' disabled' : ''}>−</button><div><span class="num">${v > 0 ? '+' : ''}${wiE(v)}</span><span class="sub">${v > 0 ? 'mis de côté en plus' : v < 0 ? 'repris dans le reste à vivre' : 'touchez − ou +'}</span></div><button class="wi-pm big" data-a="wiMvStep" data-v="1000" aria-label="10 € de plus"${H + v >= G ? ' disabled' : ''}>+</button></div>
<div class="wi-cols">${cell('Réservé en tout', wiE(H1))}${cell('Par jour ce cycle', s.perDay == null ? '–' : blE(s.perDay))}${cell(esc(e.name), z.ok != null ? 'possible' : z.due == null ? '–' : wiD(z.due))}</div>
<button class="btn pri wi-go" data-a="wiMvGo"${v ? '' : ' disabled'}>${v < 0 ? 'Reprendre ' + wiE(-v) : 'Réserver ' + wiE(v)}</button><div class="mut wi-ft">Aucun virement : seul le reste à vivre change. Les parts suivantes et la date se recalculent.</div>`;
}

/* ---------- C'est acheté ---------- */
/* déjà dans les soldes ? sans réponse : oui si l'achat a trois jours de plus que la dernière saisie (le temps qu'il soit débité), non sinon */
const wiInn = (f, d) => d <= S.anchor && (f.inn ? f.inn === 'y' : S.anchor - d >= 3);
function wiBuySheet() {
  const f = ui.form, q = wiX().X.Q.find(z => z.e.id === f.id); if (!q) return head('Achat'); const e = q.e, a = parse(f.a), d = f.date ? E.toDay(f.date) : T(), old = d <= S.anchor, inn = wiInn(f, d);
  const s0 = E.summary(S, T()), A = a > 0 ? wiAfter(e.id, a, d, inn) : null, s = A && A.s, row = (l, x, y, c) => `<div><span class="grow">${l}</span><span class="mut">${x}</span><i aria-hidden="true">→</i><b${c ? ' class="neg"' : ''}>${y}</b></div>`;
  const eff = !A ? '' : `<div class="wi-li ef">${s.perDay == null || s0.perDay == null ? row('Reste à vivre', blE(s0.rav), blE(s.rav), s.rav < 0) : row('Par jour, jusqu\'au ' + dm(s.pay.i), wiE(s0.perDay), wiE(s.perDay), s.perDay < 0)}${row('Au plus bas, le ' + dm(s.low.i), blE(s0.low.v), blE(s.low.v), s.low.v < 0)}${row('Réserve', wiE(E.held(S, T())), wiE(s.res))}</div>${e.way && e.way.w === 'vers' ? `<div class="mut" style="font-size:12.5px;line-height:1.45">${A.r.back ? `Le versement ${esc(e.way.label)} retrouve ${wiE(e.way.a)} dès la prochaine échéance.` : `Le versement ${esc(e.way.label)} reste à ${wiE(e.way.to)} jusqu'au ${dm(e.way.end)} : l'achat arrive avant la date prévue.`}</div>` : ''}`;
  return head(`${wiIco(e)} ${esc(e.name)}`) + `<div class="mut">Prix payé</div>${amountBox('wb-a', f.a, 'data-in="form" data-v="a" aria-label="Prix payé"', 'slim')}${field('Acheté le', 'wb-d', 'date', 'date', `max="${E.iso(T())}" data-ch="wbDate"`)}
${old ? `<div class="mut">Vos soldes du ${dm(S.anchor)} comptent-ils déjà cet achat ?</div><div class="segs">${[['n', 'Pas encore'], ['y', 'Déjà compté']].map(([k, l]) => `<button class="seg${inn === (k === 'y') ? ' on' : ''}" data-a="formSet" data-k="inn" data-v="${k}" aria-pressed="${inn === (k === 'y')}">${l}</button>`).join('')}</div>` : ''}<div id="wb-e">${eff}</div>
<button class="btn pri wi-go" data-a="wiBuyGo">Enregistrer l'achat</button>`;
}
/* le prix à la frappe : seuls les effets se redessinent */
function wiBuyLive() { const b = document.getElementById('wb-e'); if (!b) return; const d = document.createElement('div'); d.innerHTML = wiBuySheet(); const n = d.querySelector('#wb-e'); if (n) b.innerHTML = n.innerHTML; }
function wiDropSheet() {
  const f = ui.form, e = wiList().find(x => x.id === f.id); if (!e) return head('Envie');
  return head('Abandonner cette envie ?') + `<div style="font-size:14px;line-height:1.5">${wiIco(e)} ${esc(e.name)}, ${wiE(e.a)}. ${f.got ? `${wiE(f.got)} étaient réservés.` : 'Rien n\'était encore réservé.'}${e.way && e.way.w !== 'tenir' ? ' Ce qui avait été réduit pour elle revient comme avant.' : ''}</div>
<div class="wi-dr"><button class="btn danger" data-a="wiDropGo" data-v="">${f.got ? 'Rendre ' + wiE(f.got) + ' au reste à vivre' : 'Abandonner'}</button>${f.got && f.n > 1 ? '<button class="btn" data-a="wiDropGo" data-v="keep">Garder pour la suivante</button>' : ''}</div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  wiOpen: v => { if (!['envies', 'envie'].includes(ui.view)) ui.wiFrom = { tab: ui.tab, sub: ui.sub, view: ui.view }; ui.wiId = v; ui.view = 'envie'; ui.tab = 'home'; ui.sheet = null; window.scrollTo(0, 0); },
  wiFast: () => { const n = E.copy(S), f = E.enAdvance(n, T(), wiO()); if (!f) return; commit(n, (f.i <= T() ? 'Possible dès aujourd\'hui' : 'Avancée au ' + wiD(f.i)) + (f.more > 0 ? ' · ' + wiE(f.more) + ' réservés' : '')); return true; },
  wiStay: () => { const n = E.copy(S); delete n.envies.early; commit(n, 'Date gardée'); return true; },
  wiCutOpen: () => { ui.form = nf(); ui.sheet = 'enviecut'; },
  wiCutGo: v => { const k = wiLackNow(); if (!k) { ui.sheet = null; return; } const n = E.copy(S); if (v === 'b') n.envies.hold = k.hold; else E.enMove(n, T(), -k.take, wiO(), 'rep'); commit(n, v === 'b' ? 'Réserve gardée : ' + blE(k.b.per) + ' par jour jusqu\'à la paie' : wiE(k.take) + ' repris dans la réserve'); return true; },
  wiMv: v => { ui.form = Object.assign(nf(), { id: v, v: 0 }); ui.sheet = 'enviemv'; },
  wiMvStep: v => { ui.form.v = (ui.form.v || 0) + Number(v); },
  wiMvGo: () => { const v = ui.form.v; if (!v) return; const n = E.copy(S); E.enMove(n, T(), v, wiO()); commit(n, v > 0 ? wiE(v) + ' réservés' : wiE(-v) + ' repris'); return true; },
  wiBuy: v => { const e = wiList().find(x => x.id === v); if (!e) return; ui.form = Object.assign(nf(), { id: v, a: plain(e.a).replace(',00', ''), date: E.iso(T()), inn: '' }); ui.sheet = 'envieachat'; },
  wiBuyGo: () => {
    const f = ui.form, e = wiList().find(x => x.id === f.id), a = parse(f.a), d = f.date ? E.toDay(f.date) : T(); if (!e || !(a > 0) || !(d <= T())) return;
    const inn = wiInn(f, d), n = E.copy(S); E.enBuy(n, T(), e.id, a, inn ? null : { id: 'x' + Date.now().toString(36), i: Math.max(d, S.anchor + 1) }, wiO(), d);
    if (ui.view === 'envie') ui.view = 'envies'; commit(n, `${e.name} : ${wiE(a)}, réserve libérée`); return true;
  },
  wiDropGo: v => { const e = wiList().find(x => x.id === ui.form.id); if (!e) return; const n = E.copy(S), b = E.enDrop(n, T(), e.id, v === 'keep', wiO()); if (ui.view === 'envie') ui.view = 'envies'; commit(n, b > 0 ? wiE(b) + ' rendus au reste à vivre' : 'Envie abandonnée'); return true; }
});
Object.assign(CHG, {
  wbDate: el => { ui.form.date = el.value; return render(); }
});
