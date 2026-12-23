/* Envies · sur l'accueil : la ligne sous le reste à vivre, la réserve au bas de la courbe, la première de la file, et une carte quand il y a un
   choix à faire (c'était l'achat ?, un cycle qui dérape, la somme est là, plus tôt possible). Et ses lignes dans Prévisionnel.
   Dépend de : envies/envies.js, envies/fiche.js, E.held, hChain. Règle : une carte à la fois, un toucher suffit ; « Plus tard » la tait
   jusqu'à la paie suivante. */
/* « après 83 € réservés pour vos envies » */
const wiHomeLine = s => !s.res ? '' : `<button class="wi-hl" data-a="wiView">après ${wiE(s.res)} réservés pour ${wiList().length ? 'vos envies' : 'vos dépenses à date fixe'}<span aria-hidden="true"> ›</span></button>`;
/* la réserve au bas de la courbe, d'aujourd'hui à la fin : une bande claire, qui monte à chaque paie */
function wiBand(t, x0, x1, val, X, Y) {
  if (!wiOn() || !S.envies) return ''; const u = Math.max(x0, t); let d = '', any = false;
  for (let i = u; i <= x1; i++) { const h = Math.min(E.held(S, i), Math.max(0, val(i) || 0)); if (h > 0) any = true; d += (d ? 'V' : 'M' + X(i).toFixed(1) + ' ') + Y(h).toFixed(1) + 'H' + X(i + 1).toFixed(1); }
  return any ? `<path d="${d}V${Y(0).toFixed(1)}H${X(u).toFixed(1)}Z" fill="#fff" fill-opacity=".26"/><path d="${d}" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="1" vector-effect="non-scaling-stroke"/>` : '';
}
const wiTag = (i, t) => { const h = i >= t ? E.held(S, i) : 0; return h ? `<div class="wi-tag"><i aria-hidden="true"></i>dont ${wiE(h)} réservés</div>` : ''; };
/* la première de la file, dans les liens de l'accueil */
function wiHomeRow() {
  if (!wiOn() || !wiList().length) return ''; const Q = wiX().X.Q, q = Q[0], e = q.e, n = Q.length - 1;
  return `<button class="row wi-hr" data-a="${n ? 'wiView' : 'wiOpen'}" data-v="${esc(e.id)}"><span class="wi-ri" aria-hidden="true">${wiIco(e)}</span><span class="grow"><span class="wi-rt"><span>${esc(e.name)}${n ? ` <em>et ${n} autre${n > 1 ? 's' : ''}</em>` : ''}</span></span><span class="wi-bar"><i style="width:${(q.got / e.a * 100).toFixed(1)}%"></i></span><span class="sub">${wiWhen(q)} · ${wiE(q.got)} sur ${wiE(e.a)}</span></span><span class="mut" aria-hidden="true" style="font-size:18px">›</span></button>`;
}
/* dépensé sans explication, au prix d'une envie : c'était elle ? (l'écart de la dernière mise à jour, à 15 % près, 15 € au moins) */
function wiAsk() {
  if (!wiOn() || !wiList().length) return ''; const c = hChain().filter(z => z.tot != null && !z.err && !z.rec).pop(); if (!c || !c.prev || c.exc || c.l.wq || c.l.i < T() - 7) return '';
  const x = -Math.round(c.ord), L = wiList().filter(e => e.a >= 3000 && Math.abs(x - e.a) <= Math.max(1500, e.a * .15) && e.at <= c.l.i).sort((a, b) => Math.abs(x - a.a) - Math.abs(x - b.a)); if (!L.length) return '';
  return `<div class="rv-ask home"><div class="rv-q"><strong>${money(x)} de plus que prévu</strong> dépensés depuis la saisie du ${blDot(dm(c.prev.l.i))} C'était…</div><div class="rv-chips">${L.map(e => `<button class="rv-chip fit" data-a="wiWas" data-v="${esc(e.id)}:${c.k}"><span>${wiIco(e)} ${esc(e.name)}</span><span class="rv-chip-a">${wiE(e.a)}</span></button>`).join('')}<button class="rv-chip no" data-a="wiWasNot" data-v="${c.k}">Rien de tout ça</button></div></div>`;
}
/* la carte du moment ; une seule */
function wiHomeCard() {
  if (!wiOn() || !S.envies || !wiList().length) return ''; const ask = wiAsk(); if (ask) return ask;
  const lp = E.lastPay(S, T()), Q = wiX().X.Q, card = (ico, k, n, txt, b, low) => `<section class="al wi-al2${low ? ' low' : ''}" role="status"><div class="al-r"><div class="grow"><div class="al-k">${k}</div><div class="num al-n">${n}</div></div><span class="wi-em" aria-hidden="true">${ico}</span></div><p class="al-t">${txt}</p><div class="al-b">${b}</div></section>`;
  const k = wiLackNow(); if (k) { const e = wiList().find(x => x.id === k.id); return card(wiIco(e), wiGone(k) ? 'Réserve plus couverte' : 'Il manque, pour garder la réserve', wiE(wiGone(k) ? k.H : k.m), `À ${blE(k.real)} par jour, le compte ${wiGone(k) ? 'n\'en garde plus rien' : 'ne la couvre plus'} jusqu'au ${blDot(dm(k.pay))} Rien n'est touché sans vous.`, '<button class="btn" data-a="wiCutOpen">Choisir</button>', true); }
  if (wiX().X.wait) return ''; const r = Q.find(q => q.full && q.e.mute !== lp);
  if (r) { const A = wiAfter(r.e.id, r.e.a, T(), false), s = A.s; return card(wiIco(r.e), 'La somme est là', wiE(r.e.a), `${esc(r.e.name)}. Après l'achat, il resterait ${s.perDay == null ? blE(s.rav) : blE(s.perDay) + ' par jour'} jusqu'au ${blDot(dm(s.pay.i))}`, `<button class="btn pri" data-a="wiBuy" data-v="${esc(r.e.id)}">C'est acheté</button><button class="link" data-a="wiMute" data-v="${esc(r.e.id)}">Plus tard</button>`); }
  const f = S.envies.early ? E.enFast(S, T(), wiO()) : null, e = f && wiList().find(x => x.id === f.id);
  return e ? card(wiIco(e), 'Possible plus tôt', f.i <= T() ? 'Aujourd\'hui' : wiD(f.i), `${esc(e.name)}, au lieu du ${wiD(f.was)}${f.more > 0 ? ` : ${wiE(f.more)} de plus à réserver aujourd'hui` : ''}. Il resterait ${blE(f.per)} par jour ce cycle.`, '<button class="btn pri" data-a="wiFast">Avancer</button><button class="link" data-a="wiStay">Garder la date</button>') : '';
}
/* dans Prévisionnel : la file en une ligne, ou l'invitation */
function wiPrev() {
  if (!wiOn()) return ''; const L = wiList(), H = E.held(S, T()), Q = L.length ? wiX().X.Q : [];
  return `<section><div class="fz-h">Mes envies</div>${L.length ? `<button class="row wi-hr" data-a="wiView"><span class="wi-ri" aria-hidden="true">${wiIco(L[0])}</span><span class="grow"><b>${L.length} envie${L.length > 1 ? 's' : ''}</b><span class="sub">${Q[0].full ? esc(L[0].name) + ' : la somme est là' : Q[0].k == null ? esc(L[0].name) + ' : pas à ce rythme' : esc(L[0].name) + ' ' + wiWhen(Q[0])}${H ? ' · ' + wiE(H) + ' réservés' : ''}</span></span><span class="mut" aria-hidden="true" style="font-size:18px">›</span></button>`
    : `<button class="row wi-hr" data-a="wiView"><span class="wi-ri" aria-hidden="true">${WI_ICOS[0]}</span><span class="grow"><b>Un achat qui peut attendre</b><span class="sub">à quelle paie il passe, et comment y arriver</span></span><span class="mut" aria-hidden="true" style="font-size:18px">›</span></button>`}</section>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  /* l'achat déjà dans les soldes : la dépense devient exceptionnelle (elle n'apprend rien au quotidien), la réserve est libérée */
  wiWas: v => { const j = v.lastIndexOf(':'), id = v.slice(0, j), k = Number(v.slice(j + 1)), n = E.copy(S), e = ((n.envies || {}).list || []).find(x => x.id === id), l = (n.log || [])[k]; if (!e || !l) return; l.exc = e.a; l.wq = 1; E.enBuy(n, T(), id, e.a, null, wiO(), l.i); commit(n, `${e.name} : achat reconnu, réserve libérée`); return true; },
  wiWasNot: v => { const l = (S.log || [])[Number(v)]; if (l) { l.wq = 1; save(); } },
  wiMute: v => { const e = wiList().find(x => x.id === v); if (e) { e.mute = E.lastPay(S, T()); save(); } }
});
