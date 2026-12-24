/* Prévisionnel · « Sur mesure » : le panneau qui règle, un par un, ce qu'un projet fait de ses jours (feuille tripadj), et la phrase qui le résume (tmSay).
   Dépend de : E.tripTune, tripNo, tripTpl, TRIP_TPL, tripShort (calc/voyages.js), E.tripRun, tripPer (calc/engine.js), tripLive (socle/etat.js),
   trDays, trData, trE (projet-jours.js), tripOf (voyages.js).
   Règle : rien ne change avant « Appliquer » ; l'aperçu et le reste à vivre montrent chaque choix tout de suite ; un réglage sans effet dit pourquoi.
   ui.tm = { id, a : réglages en cours (E.tripSet les nettoie), b : budget }. */
const TM_TPL = [['trip', '✈️ Voyage'], ['fete', '🎄 Fêtes'], ['home', '🏡 Vacances chez soi'], ['work', '🛠️ Travaux']];
const TM_LIFE = [['hab', 'Comme d\'habitude', 'Votre budget habituel, hors du projet'], ['own', 'Un montant pour ces jours', 'Pris dans le budget du projet'], ['share', 'Ce qui reste, partagé', 'Les jours restants se partagent le budget']];
const TM_BIG = [['day', 'Sur le jour même', 'Ce jour-là prend tout'], ['split', 'Répartie sur tous les jours', 'Aucune journée ne saute'], ['apart', 'À part', 'Sort du budget, sans toucher aux jours']];
/* pourquoi un réglage est sans effet (E.tripNo) */
const TM_NO = { hab: 'Vos jours restent sur votre budget habituel', share: 'Déjà le cas : le reste se partage chaque jour', real: 'Demande de compter la vraie dépense', one: 'Sans effet : ce projet ne dure qu\'un jour' };
/* les petits dessins des options */
function tmPic(k) {
  const X = [4, 12, 20, 28, 36], B = (x, h, c, y0) => `<rect x="${x}" y="${(y0 || 30) - h}" width="5" height="${h}" rx="1.4" fill="${c}"/>`, top = c => `<rect x="4" y="5" width="37" height="7.5" rx="3" fill="${c}"/>`; let o = '';
  if (k === 'hab') o = X.map(x => B(x, 10, '#C9CBD2')).join('') + top(TR_BL);
  if (k === 'own') o = X.map(x => B(x, 16, TR_BL)).join('');
  if (k === 'share') o = B(4, 22, TR_BL) + B(12, 8, TR_BL) + X.slice(2).map(x => `<rect x="${x + .5}" y="13.5" width="4" height="16" rx="1.4" fill="none" stroke="${TR_BL}" stroke-dasharray="2 1.6"/>`).join('');
  if (k === 'day') o = B(20, 26, TR_LT) + X.map(x => B(x, 8, TR_BL)).join('');
  if (k === 'split') o = X.map(x => B(x, 8, TR_LT) + B(x, 12, TR_BL, 21)).join('');
  if (k === 'apart') o = X.map(x => B(x, 12, TR_BL)).join('') + top(TR_LT);
  return `<svg width="45" height="34" viewBox="0 0 45 34" aria-hidden="true">${o}</svg>`;
}
/* montant de départ : le budget habituel d'un jour s'il tient dans ce que le projet laisse, sinon ce qu'il laisse, à l'euro */
function tmPer(tr) {
  const n = tr.end - tr.start + 1, out = -S.extras.filter(e => e.trip === tr.id).reduce((a, e) => a + e.amount, 0), room = Math.floor((tr.budget - out) / n / 100) * 100, dly = S.daily.on ? Math.round(S.daily.amount / 100) * 100 : 0;
  return Math.max(100, dly && dly <= room ? dly : room > 0 ? room : dly);
}
const tmFrom = tr => { const a = tr.adv ? E.copy(tr.adv) : Object.assign({}, E.TRIP_TPL[E.tripTpl(tr)]); delete a.off; if (a.per == null) a.per = tmPer(tr); a.days = a.days || {}; return { id: tr.id, a, b: tr.budget }; };
/* l'état tel qu'il serait une fois les réglages appliqués ; seuls les projets sont recopiés, tr.use y est relu */
const tmState = () => { const M = ui.tm; return tripLive(Object.assign({}, S, { trips: S.trips.map(x => x.id === M.id ? Object.assign(E.tripTune(x, M.a), { budget: M.b }) : Object.assign({}, x)) })); };
/* tout ce que montre le panneau, calculé une fois par dessin : st, l'état ; tr, le projet ; R, son budget */
const tmCalc = () => { const st = tmState(), t = T(), tr = st.trips.find(x => x.id === ui.tm.id); return { st, t, tr, R: E.tripRun(st, tr, t) }; };
const tmN = v => blE(v).replace(/\s?€$/, '');
/* un jour de week-end et un autre dans le projet : le montant du week-end a un sens */
const tmHasWe = tr => { let w = 0, n = 0; for (let i = tr.start; i <= tr.end && !(w && n); i++) (i + 3) % 7 > 4 ? w++ : n++; return !!(w && n); };
/* l'aperçu : le budget en une ligne, et ses jours */
function tmPreview({ st, t, tr, R }) {
  const hab = R.life === 'hab', life = R.lived + R.est + R.next, nm = trName(st, tr), low = nm === 'Dépenses notées' ? (S.settings.hidden || R.out !== 100 ? 'notés' : 'noté') : nm[0].toLowerCase() + nm.slice(1);
  const L = [life > 0 && tmN(life) + ' vie', R.out > 0 && tmN(R.out) + ' ' + esc(low), R.free > 0 && tmN(R.free) + (R.keep ? ' de marge' : ' libres')].filter(Boolean).join(' + '), sh = R.free < 0 ? E.tripShort(st, tr, t) : null;
  const D = hab ? R.days.map(d => ({ i: d.i, hab: 1 })) : trData(R, t), draw = hab ? `<svg viewBox="0 0 354 58" style="width:100%;display:block" aria-hidden="true">${D.map((d, k) => { const bw = 354 / D.length, w = Math.min(bw * .72, 34); return `<rect x="${((k + .5) * bw - w / 2).toFixed(1)}" y="30" width="${w.toFixed(1)}" height="28" fill="#D5D7DD"/>`; }).join('')}<rect x="${(354 / D.length * .14).toFixed(1)}" y="6" width="${(354 - 354 / D.length * .28).toFixed(1)}" height="14" rx="4" fill="${TR_BL}"/></svg>` : trDays(D, { h: 58, full: true, t, pick: ui.tm.a.life === 'own' ? 'tmDay' : '' });
  return `<div class="tr-pvh"><b>${trE(tr.budget)}</b><span class="mut">${sh ? `<span class="tr-ko">il manque ${trE(-R.free)}</span>` : L}</span></div><div style="margin-top:8px">${draw}</div>${trShared(st, R)}${sh ? `<button class="btn tr-up" data-a="tmBudget" data-v="${Math.ceil(sh / 100) * 100}">Porter le budget à ${trE(Math.ceil(sh / 100) * 100)}</button>` : ''}`;
}
/* ce que les réglages changent au reste à vivre */
function tmEffect({ st, t }) { const d = E.summary(st, t).rav - E.summary(S, t).rav; return 'Reste à vivre ' + (d ? `<strong class="${tone(d)}">${signed(d)}</strong>` : 'inchangé'); }
/* la ligne d'un montant : −, le montant (à taper aussi), +, ce que c'est ; x : la retirer */
const tmVal = v => plain(v).replace(/,00$/, '');
const tmStp = (k, v, say, x) => `<div class="tr-stp${x ? ' s' : ''}"><button class="wk-pm" data-a="tmStep" data-k="${k}" data-v="-100" aria-label="Moins 1 €">−</button><label class="num"><input id="tm-${k.replace(':', '')}" inputmode="decimal" autocomplete="off" value="${tmVal(v)}" style="width:${tmW(tmVal(v))}" data-in="tm" data-v="${k}" aria-label="Montant">€</label><button class="wk-pm" data-a="tmStep" data-k="${k}" data-v="100" aria-label="Plus 1 €">+</button><span class="mut">${say}</span>${x ? `<button class="tr-x" data-a="tmDel" data-v="${k}" aria-label="Retirer">×</button>` : ''}</div>`;
/* largeur du champ : celle de ses chiffres, pour garder « € » contre eux */
const tmW = s => ([...s].reduce((w, c) => w + (c === ',' ? .24 : .455), 0) + .06).toFixed(2) + 'em';
/* « par jour : 180 € sur 400 », tous les jours du projet compris */
const tmTot = ({ tr, R }) => `par jour : <span class="tr-nw">${trE(R.days.reduce((v, d) => v + (d.on ? E.tripPer(tr, d.i) : 0), 0))}</span> sur ${tmN(tr.budget)}`;
function tmLifeMore(C) {
  const a = ui.tm.a, tr = C.tr, ds = Object.keys(a.days).map(Number).filter(i => i >= tr.start && i <= tr.end).sort((x, y) => x - y);
  if (a.life === 'share') return a.keep != null ? `<div class="tr-more">${tmStp('keep', a.keep, 'de marge, hors du partage', true)}</div>` : '<div class="tr-more l"><button class="link" data-a="tmAdd" data-v="keep">Garder une marge</button></div>';
  if (a.life !== 'own') return '';
  const pick = i => { let o = ''; for (let k = tr.start; k <= tr.end; k++) if (k === i || !(k in a.days)) o += `<option value="${k}"${k === i ? ' selected' : ''}>${dmw(k)}</option>`; return `<select class="tr-sel" id="tm-s${i}" data-ch="tmDay" data-v="${i}" aria-label="Le jour à part">${o}</select>`; };
  const add = [a.we == null && tmHasWe(tr) && ['we', 'Autre montant le week-end'], tr.end > tr.start && ds.length < tr.end - tr.start + 1 && ds.length < 12 && ['day', ds.length ? 'Un autre jour à part' : 'Un jour à part']].filter(Boolean);
  return `<div class="tr-more">${tmStp('per', a.per, `<span id="tm-tot">${tmTot(C)}</span>`)}${a.we != null ? tmStp('we', a.we, 'le week-end', true) : ''}${ds.map(i => tmStp('d:' + i, a.days[i], pick(i), true)).join('')}${add.length ? `<div class="tr-add">${add.map(([v, l]) => `<button class="link" data-a="tmAdd" data-v="${v}">${l}</button>`).join('')}</div>` : ''}</div>`;
}
function tmSheet() {
  const M = ui.tm, a = M.a, tr = tripOf(M.id), t = T(), C = tmCalc(), no = E.tripNo(a, tr.end - tr.start + 1), big = no[a.big] ? 'apart' : a.big, soon = E.tripReserve(S, Object.assign({}, tr, { adv: null }), t) <= t;
  const tpl = TM_TPL.find(([k]) => { const x = E.TRIP_TPL[k]; return x.life === a.life && (no[x.big] ? 'apart' : x.big) === big && !!x.real === (!!a.real && !no.real) && !(a.carry && !no.carry); });
  const op = (k, v, l, s, on, off, more) => `<div class="tr-op${on ? ' on' : ''}${off ? ' off' : ''}"><button data-a="tmSet" data-k="${k}" data-v="${v}" role="radio" aria-checked="${on}"${off ? ' disabled' : ''}>${tmPic(v)}<span class="tr-opt"><b>${l}</b><span>${off ? TM_NO[off] : s}</span></span><i class="tr-rd"></i></button>${on && more ? more : ''}</div>`;
  const sw = (k, l, s, off) => `<label class="row tr-sw${off ? ' off' : ''}"><span class="grow">${l}<span class="sub">${off || s}</span></span><input class="sw" type="checkbox" role="switch" data-ch="tmSw" data-v="${k}"${a[k] && !off ? ' checked' : ''}${off ? ' disabled' : ''}></label>`;
  return head('Sur mesure') + `<div class="tr-chs" role="group" aria-label="Partir d'un modèle">${TM_TPL.map(([k, l]) => `<button class="tr-ch${tpl && tpl[0] === k ? ' on' : ''}" data-a="tmTpl" data-v="${k}" aria-pressed="${!!tpl && tpl[0] === k}">${l}</button>`).join('')}</div>
<div class="tr-pv" id="tm-pv">${tmPreview(C)}</div>
<div role="radiogroup" aria-label="La vie de tous les jours"><div class="tr-q">La vie de tous les jours</div>${TM_LIFE.map(([v, l, s]) => op('life', v, l, s, a.life === v, null, tmLifeMore(C))).join('')}</div>
<div role="radiogroup" aria-label="Une grosse dépense"><div class="tr-q">Une grosse dépense</div>${TM_BIG.map(([v, l, s]) => op('big', v, l, s, big === v, no[v])).join('')}</div>
<div><div class="tr-q">Et aussi</div>${sw('real', 'Compter la vraie dépense', 'D\'après vos soldes, même sans rien noter', no.real && TM_NO[no.real])}${sw('carry', 'Reporter ce qui n\'est pas dépensé', 'Un jour calme profite aux suivants, un jour cher les réduit', no.carry && TM_NO[no.carry])}${sw('now', 'Mettre de côté dès maintenant', 'Même si le projet commence après la paie', soon && 'Déjà fait : il commence avant la prochaine paie')}${sw('sav', 'Épargner le reste à la fin', 'Une fois fini, l\'app propose de virer ce qui n\'a pas servi', !(S.savings || []).length && 'Ajoutez d\'abord un livret dans Épargne')}</div>
<div class="tr-go"><span class="mut" id="tm-fx">${tmEffect(C)}</span><button class="btn pri" data-a="tmApply">Appliquer</button></div>`;
}
/* saisie au clavier : l'aperçu suit sans redessiner le champ */
function tmLive() { const h = (id, x) => { const el = document.getElementById(id); if (el) el.innerHTML = x; }, C = tmCalc(); h('tm-pv', tmPreview(C)); h('tm-tot', tmTot(C)); h('tm-fx', tmEffect(C)); }
const tmGet = k => { const a = ui.tm.a; return k.startsWith('d:') ? a.days[k.slice(2)] : a[k]; };
const tmPut = (k, v) => { const a = ui.tm.a; v = Math.max(k === 'per' ? 100 : 0, Math.min(k === 'keep' ? ui.tm.b : 1e8, v)); if (k.startsWith('d:')) a.days[k.slice(2)] = v; else a[k] = v; };
function tmIn(k, el) { const v = parse(el.value); el.style.width = tmW(el.value || '0'); if (!(v >= 0)) return; tmPut(k, v); tmLive(); }
/* les réglages d'un projet en une ou deux phrases, sous « Sur mesure » */
function tmSay(tr) {
  const a = E.tripAdv(tr); if (!a) return ''; const n = tr.end - tr.start + 1, ds = Object.keys(a.days || {}).length;
  const life = a.life === 'hab' ? 'Votre budget habituel continue, hors de ce budget.' : a.life === 'share' ? `Les jours restants se partagent ce budget${a.keep ? `, moins ${trE(a.keep)} de marge` : ''}.` : `${trE(a.per)} par jour pour vivre${a.we != null ? `, ${trE(a.we)} le week-end` : ''}${ds ? `, ${ds > 1 ? ds + ' jours' : 'un jour'} à part` : ''}, pris dans ce budget.`;
  return life + (a.life === 'hab' ? '' : a.big === 'split' && n > 1 ? ` Grosses dépenses réparties sur les ${n} jours.` : a.big === 'day' ? ' Une dépense compte sur son jour.' : ' Grosses dépenses à part.');
}
/* le jour proposé quand on en met un à part : un réveillon s'il y en a un, sinon le premier jour à venir encore libre */
function tmNext(tr) { const a = ui.tm.a, L = []; for (let i = tr.start; i <= tr.end; i++) if (!(i in a.days)) L.push(i); const eve = L.find(i => { const p = E.parts(i); return p.m === 11 && (p.d === 24 || p.d === 31); }); return eve != null ? eve : L.find(i => i > T()) || L[0]; }
/* actions de cet écran (data-a) */
Object.assign(A, {
  tmOpen: () => { const tr = tripOf(ui.tripId); if (!tr) return; ui.tm = tmFrom(tr); ui.sheet = 'tripadj'; },
  tmTpl: v => { const a = ui.tm.a, x = E.TRIP_TPL[v]; ['life', 'big', 'real', 'carry'].forEach(k => { if (x[k]) a[k] = x[k]; else delete a[k]; }); },
  tmSet: (v, el) => { ui.tm.a[el.dataset.k] = v; },
  tmStep: (v, el) => { const k = el.dataset.k, d = Number(v) * (k === 'keep' ? 5 : 1); tmPut(k, (tmGet(k) || 0) + d); },
  /* un jour touché dans l'aperçu : il a son propre montant, à régler dessous */
  tmDay: v => { const a = ui.tm.a, i = Number(v); if (a.life !== 'own' || i in a.days) return; a.days[i] = E.tripPer({ adv: { per: a.per, we: a.we } }, i); },
  tmAdd: v => { const a = ui.tm.a, tr = tripOf(ui.tm.id); if (v === 'we') a.we = a.per + 500; else if (v === 'keep') a.keep = Math.min(ui.tm.b, Math.max(500, Math.round(ui.tm.b / 1000) * 100)); else { const i = tmNext(tr); if (i != null) a.days[i] = E.tripPer({ adv: { per: a.per, we: a.we } }, i) * 2; } },
  tmDel: v => { const a = ui.tm.a; if (v.startsWith('d:')) delete a.days[v.slice(2)]; else delete a[v]; },
  tmBudget: v => { ui.tm.b = Number(v); },
  tmApply: () => { const M = ui.tm, n = E.copy(S), k = n.trips.findIndex(x => x.id === M.id); if (k < 0) return; n.trips[k] = Object.assign(E.tripTune(n.trips[k], M.a), { budget: M.b }); ui.tm = null; commit(n, 'Réglages appliqués'); return true; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  tmSw: el => { ui.tm.a[el.dataset.v] = el.checked ? 1 : undefined; return render(); },
  tmDay: el => { const a = ui.tm.a, i = el.dataset.v, k = el.value; if (k !== i && !(k in a.days)) { a.days[k] = a.days[i]; delete a.days[i]; } return render(); }
});
