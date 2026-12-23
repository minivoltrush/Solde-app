/* Envies · la feuille « Une envie » (ui.sheet = 'envie') : un nom, un prix, et jusqu'à trois façons d'y arriver, recalculées à chaque chiffre.
   ui.form = { id (modification), name, a, ico, grid (émojis ouverts), w (façon choisie, sinon la conseillée), cut : { rule, x } baisse choisie d'un
   versement, to : montant par jour choisi, pos : rang dans la file }.
   Dépend de : E.enWays, E.enAdd (calc/envies.js), envies/envies.js (wiO, wiIco, wiCount…), oneIco (previsionnel/voyages.js).
   Règle : rien n'est enregistré avant le bouton ; chaque façon est essayée sur une copie de S, d'où viennent les chiffres montrés. */
const WI_DAY = ['tenir', 'jour'];
/* tout ce que la feuille montre : les façons (W), la choisie (w), l'état une fois appliquée (sim) */
function wiTry() {
  const f = ui.form, t = T(), a = parse(f.a), o = wiO(); if (!(a > 0)) return { o, a: 0 };
  const q = { id: f.id || null, pos: f.pos != null ? f.pos : null }, W0 = E.enWays(S, t, a, o, q), W = f.cut || f.to != null ? E.enWays(S, t, a, o, Object.assign({ cut: f.cut, to: f.to }, q)) : W0;
  const best = W0.best >= 0 ? W0.L[W0.best].w : null, same = (x, k) => x.w === k || (WI_DAY.includes(k) && WI_DAY.includes(x.w)), w = W.L.find(x => same(x, f.w || best)) || W.L[0];
  const id = f.id || 'essai', sim = E.copy(S); E.enAdd(sim, t, { id, name: String(f.name || '').trim() || 'Achat', ico: f.ico || '', a }, w, o, f.pos != null ? f.pos : undefined);
  const e = sim.envies.list.find(x => x.id === id), s0 = E.summary(S, t), s1 = E.summary(sim, t), was = {}; wiList().forEach(x => { was[x.id] = x.due; });
  const moved = sim.envies.list.filter(x => x.id !== id && was[x.id] !== undefined && (x.due == null ? was[x.id] != null : was[x.id] == null || x.due > was[x.id] + 5)).map(x => ({ e: x, from: was[x.id], to: x.due }));
  /* acheté aujourd'hui, sans rien attendre : le par jour et le plus bas d'ici la paie, la part déjà réservée pour elle rendue */
  const mine = f.id ? (wiX().X.Q.find(z => z.e.id === f.id) || {}).got || 0 : 0, n = Math.max(1, s0.days - s0.tripD), C0 = W.C[0], buy = { per: s0.perDay == null ? null : Math.round((s0.rav - a + mine) / n), rav: s0.rav - a + mine, low: C0.low - a, li: C0.li, pay: s0.pay.i };
  /* « conseillé » : la façon telle que l'app l'a réglée ; changée au ±, elle ne l'est plus */
  const b0 = W0.best >= 0 ? W0.L[W0.best] : null, adv = x => !!b0 && x.w === b0.w && x.k != null && (x.w === 'vers' ? x.rule === b0.rule && x.x === b0.x : x.w === 'rien' || x.to === b0.to);
  return { o, a, W, best, adv, w, e, sim, s0, s1, moved, buy, mine };
}
function wishSheet() {
  const f = ui.form, own = f.ico && !WI_ICOS.includes(f.ico);
  return head(f.id ? 'Modifier l\'envie' : 'Une envie') + `<div class="wi-top"><button class="wi-ico" id="wi-i" data-a="wiGrid" aria-label="Changer l'émoji" aria-expanded="${!!f.grid}"><span>${wiIco(f)}</span></button><div class="grow"><input id="wi-n" class="wi-n" type="text" maxlength="40" autocomplete="off" placeholder="Machine à café" aria-label="Quoi" value="${esc(f.name || '')}" data-in="form" data-v="name"${f.id ? '' : ' data-auto'}><span class="mut" style="font-size:12.5px">un achat qui peut attendre</span></div><label class="wi-pr"><input id="wi-a" class="num" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Prix" size="1" style="width:${wiCh(f.a)}ch" value="${esc(f.a || '')}" data-in="form" data-v="a"><span class="num" aria-hidden="true">€</span></label></div>
${f.grid ? `<div class="ic-g" role="group" aria-label="Émoji">${WI_ICOS.map(e => `<button class="ic-b${e === f.ico ? ' on' : ''}" data-a="wiIcon" data-v="${e}" aria-pressed="${e === f.ico}">${e}</button>`).join('')}<input class="ic-b ic-in${own ? ' on' : ''}" aria-label="Un autre émoji" placeholder="autre" value="${own ? esc(f.ico) : ''}" data-ch="wiIco"></div>` : ''}<div id="wi-w" class="wi-w">${wishBody()}</div>`;
}
/* la largeur du champ du prix suit ce qui est tapé */
const wiCh = v => Math.max(1, Math.min(8, String(v || '').length || 1)) * .92 + .25;
function wishBody() {
  const f = ui.form, need = wiNeed(), D = wiTry(), o = D.o, V = E.progPlans(S, T()), vm = V.reduce((x, p) => x + p.month, 0);
  const count = `<button class="wi-cn" data-a="wiWhy" aria-expanded="${!!f.why}"><b>Pris en compte</b><span>${wiE(o.pace)} par jour</span>${vm ? `<span>virements ${wiE(vm)}</span>` : ''}<span>${o.floor ? 'garder ' + wiE(o.floor) : 'rien à garder'}</span><span>échéances</span><i class="fo-c${f.why ? ' up' : ''}" aria-hidden="true"></i></button>${f.why ? wiCount(o, (D.W || wiX().X).PL) : ''}`;
  if (need) return wiNeedHTML(need);
  if (!D.a) return count + `<p class="mut wi-hint">Le prix suffit : l'app cherche à quelle paie l'achat passe sans risque, et comment y arriver.</p>`;
  const { W, w, best, buy, s0, s1, moved } = D, old = T() - S.anchor, nb = W.L.filter(x => x.k != null).length;
  /* maintenant ? */
  const neg = v => `<b${v < 0 ? ' class="neg"' : ''}>${blE(v)}</b>`, lowT = `au plus bas, ${neg(buy.low)} le ${dm(buy.li)}`;
  const now = W.H >= W.g1 && f.id ? '' : W.now ? `<p class="wi-now ok"><b>Possible dès aujourd'hui.</b> Il resterait ${neg(buy.per == null ? buy.rav : buy.per)}${buy.per == null ? '' : ' par jour'} jusqu'au ${dm(buy.pay)} ; ${blDot(lowT)}</p>`
    : `<p class="wi-now">Acheté aujourd'hui, ${buy.rav < 0 ? `il manquerait ${neg(-buy.rav).replace('<b>', '<b class="neg">')} avant la paie du ${dm(buy.pay)}` : `il resterait ${buy.per == null ? neg(buy.rav) : neg(buy.per) + ' par jour'} jusqu'au ${dm(buy.pay)}`} ; ${blDot(lowT)}</p>`;
  const title = W.now ? '' : `<div class="wi-tt"><span>${nb > 1 ? ['', '', 'Deux', 'Trois'][nb] + ' façons d\'y arriver' : nb ? 'Une façon d\'y arriver' : 'Pas dans l\'année à ce rythme'}</span><span class="mut">par jour, à chaque paie</span></div>`;
  const kmax = Math.max(1, ...W.L.filter(x => x.k != null).map(x => x.k)), rk = x => x.w === best ? 0 : x.w === 'rien' ? 2 : 1, cards = W.L.slice().sort((x, y) => rk(x) - rk(y)).map(x => wiCard(x, D, kmax)).join('');
  const far = !W.now && (nb === 0 || Math.min(...W.L.filter(x => x.k != null).map(x => x.k)) > 6) ? `<button class="wi-old" data-a="wiProj">C'est loin : ${featOn('envies') && (S.savings || []).length ? 'un projet d\'épargne sur un livret rapporterait des intérêts d\'ici là' : 'un projet d\'épargne serait plus adapté'} ›</button>` : '';
  const others = moved.map(m => `<div class="wi-mvd">${esc(m.e.name)} : ${m.to == null ? 'plus possible dans l\'année' : blDot(`du ${m.from == null ? '–' : wiD(m.from)} au ${wiD(m.to)}`)}</div>`).join('');
  const N = wiList().filter(e => e.id !== f.id).length, cur = f.pos != null ? f.pos : f.id ? wiList().findIndex(e => e.id === f.id) : N;
  const rank = N ? `<div class="wi-rk"><span class="mut">Rang dans la file</span><div class="segs">${Array.from({ length: N + 1 }, (_, k) => `<button class="seg${k === cur ? ' on' : ''}" data-a="wiPos" data-v="${k}" aria-pressed="${k === cur}">${k ? (k + 1) + 'e' : '1re'}</button>`).join('')}</div></div>` : '';
  const go = w.k == null ? 'Garder dans la liste, sans date' : f.id ? 'Enregistrer' : w.k === 0 ? 'Réserver ' + wiE(D.a) : 'Commencer à mettre de côté';
  const foot = w.k == null ? 'Rien n\'est réservé tant qu\'aucune paie n\'y suffit.' : w.w === 'vers' ? `Si ce virement est automatique, changez-le aussi à votre banque. Ensuite, il retrouve ${wiE(w.a)}.` : w.w === 'jour' ? 'Les semaines concernées passent à ce montant ; ensuite, votre budget habituel revient.' : 'Rien à virer : la somme reste sur votre compte et sort seulement du reste à vivre.';
  return count + (old > 3 ? `<button class="wi-old" data-a="openUpdate">Soldes saisis il y a ${days(old)} : mettez-les à jour pour une date juste.</button>` : '') + now + title + `<div role="radiogroup" aria-label="Façons d'y arriver" class="wi-fs">${cards}</div>${far}${others}${rank}
<button class="btn pri wi-go" data-a="wiSave">${go}</button>${W.now && !f.id ? '<button class="link wi-al" data-a="wiSave" data-v="buy">Je l\'achète tout de suite</button>' : ''}<div class="mut wi-ft">${foot}</div>${f.id ? '<button class="link wi-del" data-a="wiDrop">Abandonner cette envie</button>' : ''}`;
}
/* Une façon : ce qu'elle demande à gauche, sa date et ses paies à droite (une barre par paie : le par jour qu'elle laisse, gris après l'achat).
   Choisie, elle montre ses chiffres et se règle au ± */
function wiCard(x, D, kmax) {
  const { W, w, adv, s0, s1, o, mine } = D, on = x === w, no = x.k == null, H = wiE, n = Math.min(8, kmax + 2), C = W.C;
  const T1 = { rien: no ? 'Sans rien changer' : W.now ? 'Réserver la somme' : 'Sans rien changer', vers: `${esc(x.label)} à ${H(x.to)}, ${x.n ? wiTimes(x.n) : 'pas assez'}`, tenir: `Tenir vos ${H(x.to)} par jour`, jour: `Montant par jour à ${H(x.to)}` }[x.w];
  const T2 = { rien: no ? 'aucune paie de l\'année n\'y suffit' : W.now ? 'en attendant de l\'acheter' : 'avec ce que vos budgets laissent déjà', vers: `au lieu de ${H(x.a)} ; le quotidien ne bouge pas`, tenir: `votre budget${no ? '' : ', jusqu\'au ' + wiD(x.i)}`, jour: `au lieu de ${H(x.from)}, dès lundi${no ? '' : ' et jusqu\'au ' + wiD(x.i)}` }[x.w];
  const over = o.real != null && o.real > o.dly + 20, why = adv(x) ? { vers: over ? 'votre quotidien dépasse déjà son budget : mieux vaut ne pas compter dessus' : 'la date la plus proche, sans toucher au quotidien', tenir: 'plus tôt, sans toucher à votre épargne', jour: 'la seule façon d\'y arriver dans l\'année', rien: W.L.some(y => y.k != null && y.k < x.k) ? 'presque aussi vite, sans rien toucher' : 'la date la plus proche, sans rien toucher' }[x.w] : '', lone = W.L.length < 2;
  const warn = WI_DAY.includes(x.w) && over ? `vous dépensez en vrai ${H(o.real)} par jour` : '';
  /* barres : le par jour de chaque paie, à l'échelle de la plus haute */
  const P = Array.from({ length: Math.min(n, C.length) }, (_, k) => { const r = no ? W.H : k > x.k || !x.S.length ? W.g1 : (x.S.find(z => z.k === k) || { r: W.H }).r; return Math.max(0, E.enDay(W.PL, x.C, k, r) || 0); }), top = Math.max(1, ...P);
  const bars = P.map((v, k) => `<i style="height:${(8 + 22 * v / top).toFixed(0)}px" class="${!no && k <= x.k ? 'on' : ''}"></i>`).join('');
  const S1 = x.S || [], first = S1.length && S1[0].k === 0 ? S1[0].a : 0, rest = S1.filter(z => z.k > 0).map(z => z.a), rs = rest.length ? [Math.min(...rest), Math.max(...rest)] : null;
  const step = (k, v, lo, hi, l, s) => `<div class="wi-st"><span class="grow">${l}${s ? `<span class="sub">${s}</span>` : ''}</span><button class="wi-pm" data-a="${k}" data-v="-1" aria-label="Moins"${v <= lo ? ' disabled' : ''}>−</button><b>${H(v)}</b><button class="wi-pm" data-a="${k}" data-v="1" aria-label="Plus"${v >= hi ? ' disabled' : ''}>+</button></div>`;
  let more = '';
  if (on) {
    const cell = (l, v, s) => `<div><span class="sub">${l}</span><b>${v}</b>${s ? `<span class="sub">${s}</span>` : ''}</div>`;
    const nums = no || !S1.length ? '' : `<div class="wi-3">${mine ? cell('Déjà réservé', H(mine), first ? '+' + H(first) + ' aujourd\'hui' : '') : cell('Réservé aujourd\'hui', H(first), '')}${rs ? cell('Puis, à chaque paie', rs[0] === rs[1] ? H(rs[0]) : S.settings.hidden ? '•• €' : `${plain(rs[0]).replace(',00', '')} à ${H(rs[1])}`, '') : ''}${s1.perDay == null ? '' : cell('Par jour ce cycle', blE(s1.perDay), s0.perDay != null && Math.abs(s0.perDay - s1.perDay) >= 50 ? 'au lieu de ' + blE(s0.perDay) : '')}</div>`;
    const adj = x.w === 'vers' ? step('wiCut', x.to, x.a - x.lim, x.a - 500, 'Montant viré', x.dates.length ? `${x.dates.slice(0, 3).map(dm).join(', ')}${x.dates.length > 3 ? '…' : ''} · ${H(x.cost)} de moins au total` : 'trop peu pour y arriver plus tôt') + (x.alt && x.alt.length ? `<div class="segs wi-alt">${[{ rule: x.rule, label: x.label }].concat(x.alt).map(z => `<button class="seg${z.rule === x.rule ? ' on' : ''}" data-a="wiAlt" data-v="${esc(z.rule)}">${esc(z.label)}</button>`).join('')}</div>` : '')
      : WI_DAY.includes(x.w) ? step('wiTo', x.to, x.min, x.from, 'Par jour', x.w === 'tenir' ? 'votre budget habituel' : x.weeks.length ? `${x.weeks.length} semaine${x.weeks.length > 1 ? 's' : ''}, ${H(x.cost)} de moins au total` : 'pas assez pour y arriver plus tôt') : '';
    more = nums || adj ? `<div class="wi-x">${nums}${adj}</div>` : '';
  }
  return `<div class="wi-f${on ? ' on' : ''}${no ? ' no' : ''}" role="radio" aria-checked="${on}" tabindex="0" data-a="wiWay" data-v="${x.w}"><div class="wi-fr"><div class="grow"><b class="wi-f1">${T1}</b><span class="sub">${T2}</span>${adv(x) && !W.now && !lone ? '<span class="wi-ad">conseillé</span>' : ''}${why && !W.now && !lone ? `<span class="wi-why">${why}</span>` : ''}${warn ? `<span class="wi-warn">${warn}</span>` : ''}</div><div class="wi-d"><b>${no ? 'pas de date' : x.k ? wiD(x.i) : 'aujourd\'hui'}</b><span class="wi-mb" aria-hidden="true">${bars}</span></div></div>${more}</div>`;
}
/* à la frappe : l'émoji suit le nom, les façons suivent le prix ; les champs ne sont pas redessinés (le clavier reste) */
function wiLive(k) {
  const f = ui.form; if (k === 'name') { const i = document.querySelector('#wi-i span'); if (i && !f.ico) i.textContent = wiGuess(f.name, WI_RE, WI_ICOS[0]); return; }
  if (k === 'a') { const el = document.getElementById('wi-a'); if (el) el.style.width = wiCh(f.a) + 'ch'; f.cut = null; f.to = null; } const w = document.getElementById('wi-w'); if (w) w.innerHTML = wishBody();
}
const wiRe = () => { const w = document.getElementById('wi-w'); if (w) w.innerHTML = wishBody(); return true; };
/* actions de cet écran (data-a) */
Object.assign(A, {
  wiNew: () => { const f = ui.sheet === 'op' && ui.form.mode === 'extra' ? ui.form : {}; ui.form = Object.assign(nf(), { id: null, name: f.label || '', a: f.amount || '', ico: '' }); ui.sheet = 'envie'; },
  wiEdit: v => { const e = wiList().find(x => x.id === v); if (!e) return; const w = e.way; ui.form = Object.assign(nf(), { id: e.id, name: e.name, a: plain(e.a).replace(',00', ''), ico: e.ico || '', w: w ? w.w : 'rien', cut: w && w.w === 'vers' ? { rule: w.rule, x: w.a - w.to } : null, to: w && w.w === 'jour' ? w.to : null }); ui.sheet = 'envie'; },
  wiGrid: () => { ui.form.grid = !ui.form.grid; },
  wiIcon: v => { ui.form.ico = ui.form.ico === v ? '' : v; ui.form.grid = false; },
  wiWhy: () => { ui.form.why = !ui.form.why; return wiRe(); },
  wiWay: v => { ui.form.w = v; return wiRe(); },
  wiPos: v => { ui.form.pos = Number(v); ui.form.cut = null; ui.form.to = null; return wiRe(); },
  wiAlt: v => { ui.form.w = 'vers'; ui.form.cut = { rule: v }; return wiRe(); },
  wiCut: v => { const x = wiTry().w; if (!x || x.w !== 'vers') return true; ui.form.w = 'vers'; ui.form.cut = { rule: x.rule, x: Math.max(500, Math.min(x.lim, x.x - Number(v) * 500)) }; return wiRe(); },
  wiTo: v => { const x = wiTry().w; if (!x || !WI_DAY.includes(x.w)) return true; ui.form.w = x.w; ui.form.to = Math.max(x.min, Math.min(x.from, x.to + Number(v) * 50)); return wiRe(); },
  wiProj: () => { const f = ui.form, a = f.a, n = f.name; ui.sheet = null; ui.view = null; ui.tab = 'savings'; A.projNew(''); if (ui.form) { ui.form.name = n || ui.form.name; ui.form.goal = a; } },
  wiSave: v => {
    const f = ui.form, name = String(f.name || '').trim(), D = wiTry(); if (!name) { ui.flash = ''; const el = document.getElementById('wi-n'); if (el) { el.focus(); el.classList.add('miss'); } return true; } if (!D.a) return true;
    const id = f.id || (b => { let k = 0; while (wiList().some(x => x.id === b + (k || ''))) k++; return b + (k || ''); })('e' + Date.now().toString(36)), n = E.copy(S), t = T(); E.enAdd(n, t, { id, name, ico: f.ico || '', a: D.a }, D.w, D.o, f.pos != null ? f.pos : undefined); const e = n.envies.list.find(x => x.id === id);
    if (!f.id && !['envies', 'envie'].includes(ui.view)) A.wiView(); else if (!f.id) ui.view = 'envies'; ui.wiId = id;
    commit(n, f.id ? 'Envie modifiée' : e.due == null ? 'Gardée dans la liste' : D.w.k === 0 ? wiE(D.a) + ' réservés' : 'Prévue le ' + wiD(e.due)); if (v === 'buy') { A.wiBuy(id); return; } return true;
  },
  wiDrop: () => { const e = wiList().find(x => x.id === ui.form.id); if (!e) return; const M = wiX(), q = M.X.Q.find(z => z.e.id === e.id); ui.form = Object.assign(nf(), { id: e.id, got: q ? q.got : 0, n: wiList().length }); ui.sheet = 'enviedrop'; }
});
Object.assign(CHG, {
  wiIco: el => { ui.form.ico = oneIco(el.value); ui.form.grid = false; return render(); }
});
