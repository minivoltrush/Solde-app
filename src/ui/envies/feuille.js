/* Envies · la feuille « Une envie » (ui.sheet = 'envie') : un nom, un prix, et l'app répond par une date, recalculée à chaque chiffre ; un interrupteur,
   la retirer du reste à vivre. Puis la feuille « C'est acheté » (ui.sheet = 'envieachat').
   ui.form = { id (modification), name, a, ico, grid (émojis ouverts), env (interrupteur) }.
   Dépend de : E.enAdd, E.enShare, E.enBuy, E.enDrop (calc/envies.js), envies/envies.js (wiO, wiIco, wiE…), info (socle/replis.js), oneIco (previsionnel/voyages.js).
   Règle : rien n'est enregistré avant le bouton ; tout est essayé sur une copie de S, d'où viennent les chiffres montrés. Les explications tiennent dans
   des info-bulles, jamais dans la feuille. */
/* le reste à vivre affiché (parts de Composer comprises) d'un autre état que S */
const wiRav = (n, s) => E.ravMix(n, s, mixO());
/* ce que l'achat laisse, l'opération comprise */
function wiAfter(id, price, date, inn, st) {
  const n = E.copy(st || S), t = T(); E.enBuy(n, t, id, price, inn ? null : { id: 'essai', i: Math.max(date, S.anchor + 1) }, wiO()); const s = E.summary(n, t), X = wiRav(n, s);
  return { s, X, txt: (X.perDay == null ? blE(X.v) : blE(X.perDay) + ' par jour') + ' jusqu\'au ' + dm(s.pay.i) };
}
/* l'état une fois l'envie enregistrée : q (sa place dans la réserve), next (ses parts à venir), reste à vivre avant et après */
function wiTry() {
  const f = ui.form, t = T(), a = parse(f.a), o = wiO(); if (!(a > 0)) return null;
  const mix = st => { st.settings.mix = Object.assign({}, st.settings.mix, { env: f.env }); return st; }, id = f.id || 'essai', sim = mix(E.copy(S)); E.enAdd(sim, t, { id, name: String(f.name || '').trim() || 'Achat', ico: f.ico || '', a }, o);
  const X = E.enPlan(sim, t, o), q = X.Q.find(x => x.e.id === id), v = st => wiRav(st, E.summary(st, t)).v;
  return { o, a, X, q, e: q.e, sim, next: E.enShare(X, id), v0: v(S), v1: v(sim) };
}
/* la largeur du champ du prix suit ce qui est tapé */
const wiCh = v => Math.max(1, Math.min(8, String(v || '').length || 1)) * .92 + .25;
function wishSheet() {
  const f = ui.form, own = f.ico && !WI_ICOS.includes(f.ico);
  return head('Une envie') + `<div class="wi-top"><button class="wi-ico" id="wi-i" data-a="wiGrid" aria-label="Changer l'émoji" aria-expanded="${!!f.grid}"><span>${wiIco(f)}</span></button><input id="wi-n" class="wi-n grow" type="text" maxlength="40" autocomplete="off" placeholder="Machine à café" aria-label="Nom" value="${esc(f.name || '')}" data-in="form" data-v="name"${f.id ? '' : ' data-auto'}><label class="wi-pr"><input id="wi-a" class="num" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Prix" size="1" style="width:${wiCh(f.a)}ch" value="${esc(f.a || '')}" data-in="form" data-v="a"><span class="num" aria-hidden="true">€</span></label></div>
${f.grid ? `<div class="ic-g" role="group" aria-label="Émoji">${WI_ICOS.map(e => `<button class="ic-b${e === f.ico ? ' on' : ''}" data-a="wiIcon" data-v="${e}" aria-pressed="${e === f.ico}">${e}</button>`).join('')}<input class="ic-b ic-in${own ? ' on' : ''}" aria-label="Un autre émoji" placeholder="autre" value="${own ? esc(f.ico) : ''}" data-ch="wiIco"></div>` : ''}<div id="wi-w" class="wi-w">${wishBody()}</div>`;
}
const wiLong = i => { const p = E.parts(i); return (p.d === 1 ? '1er' : p.d) + ' ' + MOIS_L[p.m] + (i - T() > 300 ? ' ' + p.y : ''); };
/* les parts en une ligne : « 90 € maintenant, puis 159 € le 28 janv. » */
function wiParts(D) {
  const { q, next, e } = D, L = next.map(x => x.a), lo = Math.min(...L), hi = Math.max(...L), H = wiE; if (!ui.form.env) return 'La somme reste dans votre reste à vivre'; if (!L.length) return H(q.got) + ' gardés pour elle';
  const then = L.length === 1 ? `${H(lo)} le ${wiD(next[0].i)}` : lo === hi ? `${H(lo)} à chaque paie` : S.settings.hidden ? '•• € par paie' : `${wiE(lo).replace(/\s?€$/, '')} à ${H(hi)} par paie`;
  return q.got ? `${H(q.got)} ${e.at < T() ? 'déjà' : 'maintenant'}, puis ${then}` : L.length > 1 ? `${then}, dès le ${wiD(next[0].i)}` : then;
}
function wishBody() {
  const f = ui.form, need = wiNeed(), t = T(), old = t - S.anchor;
  if (need) return `<div class="warn" style="display:flex;align-items:center;gap:10px;margin-top:14px"><span class="grow">${need[0]}</span><button class="btn" data-a="wiSet" data-v="${need[2]}">${need[1]}</button></div>`;
  const D = wiTry(); if (!D) return '<p class="mut wi-hint">Indiquez le prix : l\'app dit à quelle paie l\'achat passe.</p>';
  const { o, a, q, e, v0, v1 } = D, now = q.full, own = o.real == null || o.real <= o.dly;
  const why = info(`Calculé sur un an, avec prudence : ${wiE(o.pace)} par jour (${own ? 'votre budget' : 'ce que vous dépensez vraiment'}), vos échéances, virements et voyages${o.floor ? `, ${wiE(o.floor)} gardés sur le compte` : ''}${o.z ? ' et une marge pour l\'imprévu' : ''}.`);
  const box = e.due == null ? `<div class="wi-rep no"><span>À votre rythme actuel ${why}</span><strong class="num">Pas d'ici un an</strong><span>il manque au moins ${wiE(q.miss)}</span></div>`
    : now ? `<div class="wi-rep"><span>Possible dès ${why}</span><strong class="num">Aujourd'hui</strong><span>il resterait ${wiAfter(e.id, a, t, false, D.sim).txt}</span></div>`
    : `<div class="wi-rep"><span>Possible à la paie du ${why}</span><strong class="num">${wiLong(e.due)}</strong><span>${own ? 'sans toucher à vos ' + wiE(o.pace) + ' par jour' : 'en dépensant ' + wiE(o.pace) + ' par jour, comme en ce moment'}</span></div>`;
  const sw = e.due == null ? '' : `<label class="wi-sw"><span class="grow"><b>Mettre de côté${now ? '' : ' d\'ici là'}</b>${info('Une part à chaque paie sort de votre reste à vivre, pour ne pas la dépenser. L\'argent ne bouge pas de votre compte.\nLe même réglage pour toutes vos envies ; il est aussi dans Composer le reste à vivre.')}<span class="sub">${wiParts(D)}</span></span><input class="sw" type="checkbox" role="switch" data-ch="wiEnv" aria-label="Mettre de côté" ${f.env ? 'checked' : ''}></label>
<div class="wi-ef"><span>Reste à vivre</span><b>${v0 === v1 ? wiE(v1) : `${wiE(v0)} <i aria-hidden="true">→</i> <span${v1 < 0 ? ' class="neg"' : ''}>${wiE(v1)}</span>`}</b></div>`;
  const ready = f.id && now, btn = (c, k, v, l) => `<button class="btn${c} wi-go" data-a="${k}" data-v="${v}">${l}</button>`;
  return `${old > 3 ? `<button class="wi-old" data-a="openUpdate">Soldes saisis il y a ${days(old)} : mettez-les à jour pour une date juste.</button>` : ''}${box}${sw}
${!f.id ? btn(' pri', 'wiSave', '', 'Ajouter') + '<button class="link wi-al" data-a="wiSave" data-v="buy">Je l\'achète tout de suite</button>' : (ready ? btn(' pri', 'wiBuy', esc(f.id), 'C\'est acheté') + btn('', 'wiSave', '', 'Enregistrer') : btn(' pri', 'wiSave', '', 'Enregistrer') + btn('', 'wiBuy', esc(f.id), 'C\'est acheté')) + '<button class="link wi-del" data-a="wiDrop">Supprimer</button>'}`;
}
/* à la frappe : l'émoji suit le nom, la date suit le prix ; les champs ne sont pas redessinés (le clavier reste) */
const wiRe = () => { const w = document.getElementById('wi-w'); if (w) w.innerHTML = wishBody(); return true; };
function wiLive(k) {
  const f = ui.form; if (k === 'name') { const i = document.querySelector('#wi-i span'); if (i && !f.ico) i.textContent = wiGuess(f.name, WI_RE, WI_ICOS[0]); return; }
  const el = document.getElementById('wi-a'); if (el) el.style.width = wiCh(f.a) + 'ch'; wiRe();
}

/* ---------- C'est acheté ---------- */
/* déjà dans les soldes ? sans réponse : oui si l'achat a trois jours de plus que la dernière saisie (le temps qu'il soit débité), non sinon */
const wiInn = (f, d) => d <= S.anchor && (f.inn ? f.inn === 'y' : S.anchor - d >= 3);
function wiBuySheet() {
  const f = ui.form, e = wiList().find(x => x.id === f.id); if (!e) return head('Achat'); const a = parse(f.a), d = f.date ? E.toDay(f.date) : T(), inn = wiInn(f, d);
  return head(`${wiIco(e)} ${esc(e.name)}`) + `<div class="mut">Prix payé</div>${amountBox('wb-a', f.a, 'data-in="form" data-v="a" aria-label="Prix payé"', 'slim')}${field('Acheté le', 'wb-d', 'date', 'date', `max="${E.iso(T())}" data-ch="wbDate"`)}
${d <= S.anchor ? `<div class="mut">Vos soldes du ${dm(S.anchor)} comptent-ils déjà cet achat ?</div><div class="segs">${[['n', 'Pas encore'], ['y', 'Déjà compté']].map(([k, l]) => `<button class="seg${inn === (k === 'y') ? ' on' : ''}" data-a="formSet" data-k="inn" data-v="${k}" aria-pressed="${inn === (k === 'y')}">${l}</button>`).join('')}</div>` : ''}<div id="wb-e" class="mut">${a > 0 ? `Il restera ${blDot(wiAfter(e.id, a, d, inn).txt)}` : ''}</div>
<button class="btn pri wi-go" data-a="wiBuyGo">Enregistrer l'achat</button>`;
}
/* le prix à la frappe : seul l'effet se redessine */
function wiBuyLive() { const b = document.getElementById('wb-e'); if (!b) return; const d = document.createElement('div'); d.innerHTML = wiBuySheet(); const n = d.querySelector('#wb-e'); if (n) b.innerHTML = n.innerHTML; }
/* actions de cet écran (data-a) */
Object.assign(A, {
  wiNew: () => { const f = ui.sheet === 'op' && ui.form.mode === 'extra' ? ui.form : {}; ui.form = Object.assign(nf(), { id: null, name: f.label || '', a: f.amount || '', ico: '', env: wiEnv() }); ui.sheet = 'envie'; },
  wiOpen: v => { const e = wiList().find(x => x.id === v); if (!e) return; ui.form = Object.assign(nf(), { id: e.id, name: e.name, a: plain(e.a).replace(',00', ''), ico: e.ico || '', env: wiEnv() }); ui.sheet = 'envie'; },
  wiGrid: () => { ui.form.grid = !ui.form.grid; },
  wiIcon: v => { ui.form.ico = ui.form.ico === v ? '' : v; ui.form.grid = false; },
  wiSave: v => {
    const f = ui.form, name = String(f.name || '').trim(), a = parse(f.a), miss = !name ? 'wi-n' : !(a > 0) ? 'wi-a' : ''; if (miss) { const el = document.getElementById(miss); if (el) { el.focus(); el.classList.add('miss'); } return true; }
    const id = f.id || (b => { let k = 0; while (wiList().some(x => x.id === b + (k || ''))) k++; return b + (k || ''); })('e' + Date.now().toString(36)), n = E.copy(S); if (f.env !== wiEnv()) n.settings.mix = Object.assign({}, n.settings.mix, { env: f.env });
    E.enAdd(n, T(), { id, name, ico: f.ico || '', a }, wiO()); const e = n.envies.list.find(x => x.id === id); commit(n, `${name} : ${e.due == null ? 'pas d\'ici un an' : e.due <= T() ? 'possible dès aujourd\'hui' : 'possible le ' + wiD(e.due)}`); if (v === 'buy') { A.wiBuy(id); render(); } return true;
  },
  wiDrop: () => { const n = E.copy(S), b = E.enDrop(n, T(), ui.form.id, wiO()); commit(n, b > 0 && wiEnv() ? 'Envie supprimée, ' + wiE(b) + ' rendus' : 'Envie supprimée'); return true; },
  wiBuy: v => { const e = wiList().find(x => x.id === v); if (!e) return; ui.form = Object.assign(nf(), { id: v, a: plain(e.a).replace(',00', ''), date: E.iso(T()), inn: '' }); ui.sheet = 'envieachat'; },
  wiBuyGo: () => {
    const f = ui.form, e = wiList().find(x => x.id === f.id), a = parse(f.a), d = f.date ? E.toDay(f.date) : T(); if (!e || !(a > 0) || !(d <= T())) return;
    const n = E.copy(S); E.enBuy(n, T(), e.id, a, wiInn(f, d) ? null : { id: 'x' + Date.now().toString(36), i: Math.max(d, S.anchor + 1) }, wiO(), d); commit(n, `${e.name} : achat enregistré, ${wiE(a)}`); return true;
  }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  wiIco: el => { ui.form.ico = oneIco(el.value); ui.form.grid = false; return render(); },
  wiEnv: el => { ui.form.env = el.checked; return wiRe(); },
  wbDate: el => { ui.form.date = el.value; return render(); }
});
