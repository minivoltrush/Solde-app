/* Solde · étaler une dépense sur le budget (BETA, option settings.etale, coupée d'office ; calcul : calc/etaler.js, liste S.spr).
   Des courses, un plein, un coiffeur se paient un jour et servent plusieurs : chaque jour en compte une part, de 2 jours à 2 semaines, une semaine
   d'office. Discret : la feuille de mise à jour reste rapide, sans rien à cocher ; elle rappelle seulement, sous les soldes, une dépense qui attend (etUpd). Après une
   saisie qui dépasse, une ligne sous le budget de la semaine de l'accueil (etAsk), là où le dépassement se voit ; elle part avec la saisie suivante
   ou au bout de deux jours. Sinon, à la main : une ligne au bas de la feuille du « + » (etPlus), la feuille de la semaine (etWeek), le détail d'une mise à
   jour (etHist).
   La feuille (ui.sheet = 'etal') : ui.form = { k : la mise à jour (rang dans S.log), id (dépense déjà étalée), a : montant, n : jours, i : jour, l : nom }.
   À la main (m), sans mise à jour choisie : l'app trouve celle qui l'a vue partir (etFree, E.sprPick) ; si aucune ne la montre encore, la dépense attend
   dans S.sprW [{ id, i, a, n, l, t : l'instant où elle a été notée }], sans effet sur aucun calcul, et la première mise à jour qui la montre l'étale
   d'elle-même (etSettle, appelée par commit). Elle peut aussi être prévue. no : « pas encore partie » (vrai) ou « déjà partie » (faux), si l'app s'est trompée.
   Toucher une dépense étalée montre d'abord où elle en est (ui.sheet = 'etvu', ui.etv : son id) : ses jours, ce qu'elle a déjà pris, ce qui reste à
   dépenser à côté ; « Modifier » ouvre la feuille ci-dessus, qui y revient une fois enregistrée (ui.form.vu).
   Dépend de : hSprSee (calc/history.js), E.sprDays, sprGuess (calc/etaler.js), hChain, hCash, hSprTo, hActSplit, blE (solde/bilan.js), amountBox, head.
   Règles : jamais plus, en tout, que ce que la mise à jour a coûté ; les soldes et le reste à vivre ne bougent pas ; le nom est libre et facultatif. */
const etOn = () => E.sprOk(S) && !!S.daily && !!S.daily.on, etDur = n => n === 7 ? '1 semaine' : n === 14 ? '2 semaines' : n + ' jours', etName = x => x.l || 'Dépense';
/* les dépenses déjà étalées, vues par la mise à jour c, et ce qu'il y reste à étaler (sans la dépense id) */
const etOf = c => etOn() && c && c.prev && !c.err ? (S.spr || []).filter(x => x.at > hTs(c.prev.l) && x.at <= hTs(c.l)) : [];
const etRoom = (c, id) => hCash(c) - etOf(c).reduce((t, x) => t + (x.id === id ? 0 : x.a), 0);
/* les jours où elle a pu être faite : ceux que la mise à jour couvre, projet ou pas */
function etDays(c) { const L = []; for (let i = Math.max(c.prev.l.i, c.l.i - 6); i <= c.l.i; i++) if (i > c.prev.l.i || i === c.l.i || hActSplit(hTs(c.prev.l), dayTs(i + 1)).length) L.push(i); return L; }
const etSee = c => !!c && !!c.prev && c.k >= 0 && c.tot != null && !c.rec && !c.err && !c.exc && c.l.i > T() - E.SPR_MAX;
const etCan = c => etOn() && etSee(c) && etRoom(c) >= 2000 && etDays(c).length > 0;
/* le montant proposé : celui qui remet cette mise à jour dans le prévu ; 0 si elle y est déjà */
const etGuess = (c, i, n) => -c.ord < 500 ? 0 : E.sprGuess(-c.ord, etRoom(c), hSprTo({ i, a: n * 1e6, n }, hTs(c.l)) / 1e6, n);
/* ---------- À la main ---------- */
/* le jour : hier, aujourd'hui, demain, ou un autre d'un toucher, de deux semaines avant à deux semaines après. Un jour de voyage ou de projet compte comme les autres : payée ce
   jour-là, la dépense sort du budget du projet et s'étale à partir du premier jour d'après (E.sprDays). */
const ET_AHEAD = 14, etNewOk = () => etOn() && (S.log || []).length > 0;
function etWhen() {
  const f = ui.form, t = T(), D = [[t - 1, 'Hier'], [t, 'Aujourd\'hui'], [t + 1, 'Demain']], o = !D.some(d => d[0] === f.i);
  return `<div class="et-d" role="group" aria-label="Jour de la dépense">${D.map(([i, l]) => `<button class="hf${f.i === i ? ' on' : ''}" data-a="etDay" data-v="${i}" aria-pressed="${f.i === i}">${l}</button>`).join('')}<label class="hf et-o${o ? ' on' : ''}">${o ? dm(f.i) : 'Autre jour'}<input type="date" value="${E.iso(f.i)}" min="${E.iso(t - E.SPR_MAX + 1)}" max="${E.iso(t + ET_AHEAD)}" data-ch="etJour" aria-label="Un autre jour"></label></div>`;
}
/* la mise à jour, faite à l'instant from ou après, qui a vu partir la dépense x */
function etSeen(x, from, H, used) { const C = (H || hChain()).filter(c => etSee(c) && hTs(c.l) >= (from || 0)), k = E.sprPick(x, C.map(c => ({ i: c.l.i, i0: c.prev.l.i, room: etRoom(c) - ((used || {})[c.k] || 0), ord: c.ord }))); return k < 0 ? null : C[k]; }
/* la feuille : c, la mise à jour trouvée ; on, si elle est retenue. Une dépense du jour que la mise à jour ne trahit par aucun dépassement est sans doute trop récente pour y être. */
function etFree() {
  const f = ui.form, x = etX(); if (!x.a) return { c: null, on: false }; const c = etSeen(x, f.no === false ? 0 : f.t), on = !!c && (f.no == null ? !(x.i === T() && c.ord > -x.a / 2) : !f.no);
  return { c: c || etSeen(x, 0), on };
}
const etHope = x => { const L = (S.log || []).filter(l => !l.err); return E.sprHope(x, L.length ? L[L.length - 1].i : -Infinity, T()); };
/* le montant proposé pour un jour : celui d'une mise à jour qui le couvre et dépasse */
function etDayGuess(i) { const c = hChain().filter(z => etCan(z) && !z.sh && z.ord <= -500 && !etOf(z).length && etDays(z).includes(i)).sort((p, q) => p.ord - q.ord)[0], a = c ? etGuess(c, i, E.SPR_DEF) : 0; return a ? plain(a).replace(/,00$/, '') : ''; }
const etWaits = () => etOn() ? (S.sprW || []).filter(x => x.i > T() - E.SPR_MAX && x.i <= T() + ET_AHEAD && x.a > 0 && x.n >= E.SPR_MIN && x.n <= E.SPR_MAX) : [];
/* parmi les dépenses qui attendent, celles qu'une mise à jour de l'historique C montre : [[x, c]] ; une même mise à jour ne sert pas deux fois le même argent.
   Une seule règle pour l'enregistrement (etSettle) et pour ce que la feuille de mise à jour annonce avant (etUpd). */
function etMatch(C) {
  const used = {}, out = []; etWaits().forEach(x => { const c = etSeen(x, x.t, C, used); if (c) { used[c.k] = (used[c.k] || 0) + x.a; out.push([x, c]); } }); return out;
}
/* à chaque enregistrement : ce qui attendait et qu'une mise à jour montre enfin est étalé ; ce qui n'est jamais venu s'efface au bout de deux semaines. Rend ce qu'il faut en dire. */
function etSettle() {
  if (!S || !etOn() || !(S.sprW || []).length) return ''; const said = [], M = new Map(etMatch(hChain())), W = etWaits().filter(x => {
    const c = M.get(x); if (!c) return true; const y = { id: x.id, i: x.i, a: x.a, n: x.n, at: hTs(c.l) }; if (x.l) y.l = x.l;
    S.spr = (S.spr || []).concat(y).sort((p, q) => p.i - q.i); said.push(`${blE(x.a)} étalés sur ${etDur(x.n)}`); return false; });
  if (W.length) S.sprW = W; else delete S.sprW; return said.length > 1 ? said.length + ' dépenses étalées' : said[0] || '';
}
/* une dépense qui attend, en ligne */
const etWait = x => `<button data-a="etNew" data-k="${esc(x.id)}" class="row" style="min-height:52px;gap:10px"><i class="wb-co w" aria-hidden="true"></i><span class="grow">${esc(etName(x))}, le ${dm(x.i)}<span class="sub">${x.i > T() ? 'à venir, à la mise à jour qui la montrera' : etHope(x) ? 'à la prochaine mise à jour qui la montrera' : 'pas vue sur vos soldes : à corriger'}</span></span><strong>${money(x.a)}</strong><span class="mut" aria-hidden="true">›</span></button>`;
/* dans la feuille de mise à jour, sous les soldes : ce qui attend d'être étalé, sans rien à cocher ; C : l'historique que donneraient les soldes tapés, null sans solde */
function etUpd(C) {
  const W = etWaits().filter(x => x.i <= T()); if (!W.length) return ''; const M = C ? new Map(etMatch(C)) : null;
  return W.map(x => { const ok = M && M.has(x); return `<div class="et-up${ok ? ' ok' : ''}"><i class="wb-co${ok ? '' : ' w'}" aria-hidden="true"></i><span class="grow"><b>${esc(etName(x))}, ${money(x.a)}, à étaler</b><small>${!M ? `Rien à cocher pour cet achat : tapez votre solde. S'il le montre, il sera étalé sur ${etDur(x.n)}.` : ok ? `Vu dans ce solde : étalé sur ${etDur(x.n)} dès l'enregistrement.` : 'Pas encore visible dans ce solde : il reste en attente.'}</small></span></div>`; }).join('');
}
/* au bas de la feuille du « + » : une ligne parmi les autres cas */
const etPlus = () => etNewOk() ? '<button class="row" data-a="etNew" style="min-height:48px"><span class="grow">Une dépense à étaler ?<span class="sub">Courses, plein… : payée un jour, comptée sur plusieurs</span></span><span class="mut">›</span></button>' : '';
/* sous le budget de la semaine : une dépense qui attend sa mise à jour, sinon la dernière mise à jour si elle dépasse d'au moins 15 € */
function etAsk() {
  if (!etOn()) return ''; const t = T(), W = etWaits().filter(x => x.i <= t + 1), w = W[0]; /* prévue plus tard : dans la feuille de la semaine seulement */
  if (W.length > 1) return `<button class="et-q" data-a="weekOpen" data-v="${E.weekMon(t)}"><span>${W.length} dépenses à étaler à la prochaine mise à jour</span><b>Voir</b></button>`;
  if (w) return `<button class="et-q" data-a="etNew" data-k="${esc(w.id)}"><span>${blE(w.a)} à étaler${w.i > t ? ', prévus demain' : etHope(w) ? ', en attente' : ', pas vus sur vos soldes'}${etHope(w) ? `<small>${w.i > t ? 'Après l\'achat, mettez' : 'Mettez'} vos soldes à jour, rien à cocher</small>` : ''}</span><b>${etHope(w) ? 'Modifier' : 'Corriger'}</b></button>`;
  const c = hChain().filter(z => !z.err && !z.rec).pop(); if (!etCan(c) || c.sh || etOf(c).length || c.l.i < t - 2 || c.ord > -1500) return '';
  return `<button class="et-q" data-a="etOpen" data-v="${c.k}"><span>${blE(-c.ord)} de plus que prévu${c.l.i === t ? '' : c.l.i === t - 1 ? ' hier' : ' le ' + dm(c.l.i)}</span><b>Étaler</b></button>`;
}
/* une dépense étalée, en ligne : elle s'ouvre sur ce qu'elle devient */
function etRow(x) {
  const D = E.sprDays(S, x), z = D.length ? D[D.length - 1].i : x.i, t = T();
  return `<button data-a="etVu" data-v="${esc(x.id)}" class="row" style="min-height:52px;gap:10px"><i class="wb-co" aria-hidden="true"></i><span class="grow">${esc(etName(x))}, le ${dm(x.i)}<span class="sub">${blE(x.a / x.n)} par jour, ${z < t ? 'finie le' : 'jusqu\'au'} ${dm(z)}</span></span><strong>${money(x.a)}</strong><span class="mut" aria-hidden="true">›</span></button>`;
}
/* la feuille de la semaine du lundi a : les dépenses qui y comptent, et de quoi en étaler une (cette semaine : à la main ; une autre : d'une de ses mises à jour) */
function etWeek(a) {
  if (!etOn()) return ''; const L = (E.sprOn(S) ? S.spr : []).filter(x => E.sprDays(S, x).some(d => d.i >= a && d.i <= a + 6));
  const now = a === E.weekMon(T()), W = now ? etWaits() : [], man = now && etNewOk(), C = man ? null : hChain().filter(c => c.prev && c.l.i >= a && c.l.i <= a + 6 && etCan(c)).sort((p, q) => p.ord - q.ord)[0]; if (!L.length && !W.length && !man && !C) return '';
  return `<div class="wk-box">${L.length || W.length ? `<div class="pr-h" style="display:flex;align-items:center;gap:8px">Dépenses étalées <span class="beta">BETA</span></div>${W.map(etWait).join('')}${L.map(etRow).join('')}` : ''}${man || C ? `<button class="link et-n1" ${man ? 'data-a="etNew"' : `data-a="etOpen" data-v="${C.k}"`}>Étaler une dépense</button>` : ''}</div>`;
}
/* détail d'une mise à jour : sa ligne dans le calcul, ses dépenses étalées, et de quoi en étaler une */
function etLine(c, line) {
  if (!c.spr) return ''; const L = etOf(c); return line(L.length > 1 ? 'Dépenses étalées' : 'Dépense étalée', c.spr, L.length ? L.map(x => `${money(x.a)} payés, sur ${etDur(x.n)}`).join(' · ') : 'la part de ces jours, déjà payée');
}
const etHist = c => { const L = etOf(c); return (L.length ? `<div>${L.map(etRow).join('')}</div>` : '') + (etCan(c) ? `<button class="link et-n1" data-a="etOpen" data-v="${c.k}">Étaler une dépense</button>` : ''); };
/* ---------- Où elle en est ---------- */
/* un jour, une barre, comme dans la feuille de la semaine (pkDays) : la case est son montant ; en bleu, les autres dépenses, en bleu clair sa part (pâle : celle
   d'une autre dépense étalée), en rouge ce qui dépasse, en pointillés les jours à venir */
function etVuBars(V) {
  const hid = S.settings.hidden, n = V.L.length, mx = Math.max(1, ...V.L.map(d => Math.max(d.cr, Math.max(0, d.w) + d.a + d.o))), px = v => (v / mx * 74).toFixed(1) + 'px', L = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
  return `<div class="pd etv-b" style="grid-template-columns:repeat(${n},minmax(0,1fr))" role="img" aria-label="Chaque jour : sa part, et les autres dépenses">${V.L.map(d => { const w = Math.max(0, d.w), P = [['pd-c', d.a], ['etv-o', d.o], ['pd-s', w]]; let y = 0;
    const bars = P.map(([c, v]) => { const h = Math.min(v, Math.max(0, d.cr - y)), b = y; y += v; return h > 30 ? `<i class="${c}" style="bottom:${px(b)};height:${px(h)}"></i>` : ''; }).join(''), ov = y - d.cr;
    return `<div class="pd-d${d.i === V.t ? ' now' : ''}"><span class="pd-bar"><i class="pd-b${d.i > V.t ? ' fut' : ''}" style="height:${px(d.cr)}"></i>${bars}${ov > 50 ? `<i class="pd-o" style="bottom:${px(d.cr)};height:${px(ov)}"></i>` : ''}</span>${n <= 9 ? `<span class="pd-v">${d.h > 0 ? hid ? '••' : Math.round(w / 100) + ' €' : d.i <= V.t ? '—' : ''}</span>` : ''}<span class="pd-l">${L[E.parts(d.i).wd]}</span></div>`; }).join('')}</div>`;
}
function etVuSheet() {
  const x = E.sprOn(S) && S.spr.find(y => y.id === ui.etv); if (!x) { ui.sheet = null; return ''; } const V = hSprSee(x), n = V.L.length; if (!n) { ui.sheet = null; return ''; }
  const z = V.L[n - 1].i, end = z < V.t, H = v => money(Math.round(v)).replace(',00', ''), c = hChain().find(y => etOf(y).includes(x)), e = V.pr - V.sp, word = ecartWord(e), others = S.spr.filter(y => y.id !== x.id && V.L.some(d => d.o > 0 && E.sprDays(S, y).some(q => q.i === d.i))), gap = z - V.L[0].i + 1 > n;
  const st = (t, v, s, bad) => `<div><span>${t}</span><b class="num${bad ? ' down' : ''}">${v}</b><span class="s">${s}</span></div>`;
  const say = !end && V.day < 0 ? `Sa part dépasse à elle seule votre budget du jour.${x.n < E.SPR_MAX ? ' Comptée sur plus longtemps, elle y tiendrait mieux.' : ''}` : V.seen == null ? 'La prochaine mise à jour dira où en sont vos autres dépenses.' : `Vos autres dépenses : ${word === 'dans le prévu' ? '<b>dans le prévu</b>' : `<b class="${e < 0 ? 'down' : 'up'}">${H(Math.abs(e))} ${e < 0 ? 'de plus que prévu' : 'de marge'}</b>`}${end ? ' sur ces jours-là' : ', à votre dernière mise à jour'}.`;
  return head(`${esc(etName(x))} <span class="beta">BETA</span>`) + `<div class="mut">${money(x.a)} payés le ${dmw(x.i)}, comptés sur ${etDur(x.n)}.</div>
<div class="etv-t"><span><b class="num">${H(V.got)}</b> <span class="mut">comptés sur ${H(x.a)}</span></span><strong>${end ? 'finie le ' + dm(z) : V.k ? `jour ${V.k} sur ${n}` : 'à partir du ' + dm(V.L[0].i)}</strong></div>
<div>${etVuBars(V)}<div class="etv-x"><span>${dm(V.L[0].i)}</span><span>${dm(z)}</span></div><div class="etv-l"><span><i class="wb-co" aria-hidden="true"></i>sa part</span>${others.length ? `<span><i class="wb-co etv-o" aria-hidden="true"></i>étalé aussi : ${others.map(y => esc(etName(y))).join(', ')}</span>` : ''}<span><i class="wb-co etv-s" aria-hidden="true"></i>autres dépenses</span></div></div>
<div class="hx-3">${st('Sa part', H(x.a / x.n), 'par jour')}${end ? st('Il restait', H(V.L.reduce((s, d) => s + Math.max(0, d.cr - d.a - d.o), 0)), 'sur ces ' + n + ' jours') : st('Il vous reste', V.day < 0 ? '−' + H(-V.day) : H(V.day), V.day < 0 ? 'par jour : plus que votre budget' : `par jour, jusqu'au ${dm(z)}`, V.day < 0)}${st('Autres dépenses', V.seen == null ? '–' : H(V.sp), V.seen == null ? 'pas encore de saisie' : end && V.seen === z ? 'd\'après vos saisies' : `sur ${H(V.pr)} prévus à ce jour`)}</div>
<div class="et-s">${say}${gap ? ' Les jours d\'un voyage ou d\'un projet sont sautés.' : ''}</div>
<div class="lvp-ft"><span></span>${c ? `<button class="btn etv-m" data-a="etOpen" data-v="${c.k}" data-k="${esc(x.id)}">Modifier</button>` : '<button class="link" data-a="etDel">Ne plus étaler</button>'}</div>`;
}
/* ---------- La feuille ---------- */
const etC = () => { if (!ui.form.m) return hChain().find(c => c.k === ui.form.k); const F = etFree(); return F.on ? F.c : null; }, etX = () => { const f = ui.form, a = parse(String(f.a || '').trim() || '0'); return { id: f.id || 'new', i: f.i, a: a > 0 ? a : 0, n: f.n, at: 0 }; };
/* un jour, une barre : la case est son montant, le bleu clair sa part de la dépense, le rouge ce qui dépasse */
function etBody() {
  const x = etX(), c = etC(), D = E.sprDays(S, x), hid = S.settings.hidden, mx = Math.max(1, ...D.map(d => Math.max(d.cr, d.a + d.o))), px = v => (v / mx * 58).toFixed(1) + 'px', L = ['L', 'M', 'M', 'J', 'V', 'S', 'D'], z = D[D.length - 1].i, tr = E.tripAt(S, x.i);
  const bars = `<div class="et-b" aria-hidden="true">${D.map(d => { const u = d.a + d.o, in1 = Math.min(u, d.cr), ov = u - in1; return `<span${d.i === T() ? ' class="now"' : ''}><em>${d.cr > 0 ? `<i class="b" style="height:${px(d.cr)}"></i>` : ''}<i class="c" style="height:${px(in1)}"></i>${ov > 50 ? `<i class="o" style="bottom:${px(in1)};height:${px(ov)}"></i>` : ''}</em>${L[E.parts(d.i).wd]}</span>`; }).join('')}</div>`;
  const left = Math.round(D.reduce((t, d) => t + d.cr - d.a - d.o, 0) / D.length), top = ui.form.m ? Infinity : c ? etRoom(c, ui.form.id) : 0, no = h => hid ? h.replace(/\d[\d\s]*(,\d+)?(?=\s?€)/g, '••') : h;
  const say = !x.a ? 'Tapez le montant de la dépense.' : x.a > top + 50 ? `<span class="warn-t">Cette mise à jour ne montre que ${money(top)} ${etOf(c).some(y => y.id !== ui.form.id) ? 'à étaler en plus' : 'de dépenses'}.</span>`
    : `<b>${blE(x.a / x.n)} par jour</b> du ${dm(D[0].i)} au ${tr ? `${dm(z)}, après ${tripIco(tr)} ${esc(tr.name)}.` : blDot(dm(z))} ${left >= 0 ? `Il reste ${blE(left)} par jour pour le reste.` : `<span class="down">C'est ${blE(-left)} de plus que votre budget du jour</span>${x.n < E.SPR_MAX ? ' : essayez plus longtemps.' : '.'}`}`;
  return `${bars}<div class="et-s" aria-live="polite">${no(say)}</div>${no(etWhy(x))}`;
}
/* à la main : quelle mise à jour l'a vue partir, ou l'attente de la suivante ; un toucher si l'app s'est trompée */
function etWhy(x) {
  if (!ui.form.m || !x.a) return ''; const { c, on } = etFree(), w = (t, v, l) => `<div class="et-w"><span>${t}</span>${l ? `<button class="link" data-a="etGone" data-v="${v}">${l}</button>` : ''}</div>`;
  if (on) return w(`Vue dans votre mise à jour ${c.l.i === T() ? 'd\'aujourd\'hui' : c.l.i === T() - 1 ? 'd\'hier' : 'du ' + dm(c.l.i)}${hHm(c.l) ? ', ' + hHm(c.l) : ''}.`, '', 'Pas encore partie ?');
  if (etHope(x)) return w((x.i > T() ? 'Elle' : 'Vos soldes ne la montrent pas encore : elle') + ' sera étalée à la mise à jour qui la montrera. Rien à cocher ce jour-là : tapez juste votre solde.', '1', c ? 'Déjà partie ?' : '');
  return w(`<span class="warn-t">Aucune mise à jour ne montre ${money(x.a)} de dépenses après ce jour-là.</span>`);
}
const etOk = () => { const x = etX(), c = etC(); if (ui.form.m) return x.a >= 100 && (!!c || etHope(x)); return !!c && x.a >= 100 && x.a <= etRoom(c, ui.form.id) + 50; };
const etF = n => ((n - E.SPR_MIN) / (E.SPR_MAX - E.SPR_MIN) * 100).toFixed(1) + '%';
function etSheet() {
  const f = ui.form, c = f.m ? null : etC(); if (!f.m && (!c || !c.prev)) { ui.sheet = null; return ''; } const D0 = f.m ? [] : etDays(c), Dy = f.m || D0.includes(f.i) ? D0 : [f.i].concat(D0), tr = E.tripAt(S, f.i), kept = tr && E.tripReal(tr) && tr.end >= T(), dn = i => i === T() ? 'Aujourd\'hui' : i === T() - 1 ? 'Hier' : dmw(i);
  return head('Étaler une dépense <span class="beta">BETA</span>') + `<div class="mut">Payée un jour, elle sert plusieurs jours : chacun en compte une part.</div>
${amountBox('et-a', f.a, 'data-in="etal" data-v="a" aria-label="Montant de la dépense"', 'slim')}
<input class="in" value="${esc(f.l || '')}" maxlength="40" placeholder="Nom, facultatif (courses, plein…)" data-in="etal" data-v="l" aria-label="Nom de la dépense, facultatif">
${f.m ? etWhen() : Dy.length > 1 ? `<div class="et-d" role="group" aria-label="Jour de la dépense">${Dy.map(i => `<button class="hf${f.i === i ? ' on' : ''}" data-a="etDay" data-v="${i}" aria-pressed="${f.i === i}">${dn(i)}</button>`).join('')}</div>` : ''}
<div><div class="et-n"><span class="mut">Sur</span><b id="et-n" class="num">${etDur(f.n)}</b></div><input id="et-r" class="ra-r" type="range" min="${E.SPR_MIN}" max="${E.SPR_MAX}" step="1" value="${f.n}" style="--f:${etF(f.n)}" data-in="etal" data-v="n" aria-label="Sur combien de jours" aria-valuetext="${etDur(f.n)}"><div class="et-t"><span>2 jours</span><span style="left:${etF(7)}">1 semaine</span><span>2 semaines</span></div></div>
<div id="et-body">${etBody()}</div>
<div class="mut" style="font-size:12.5px">${kept ? `Vos soldes ne bougent pas. Cette dépense ne compte plus dans le budget de ${tripIco(tr)} ${esc(tr.name)} : le reste à vivre le remet de côté jusqu'à la fin du projet, et peut baisser d'ici là.` : (f.m ? 'Vos soldes et le reste à vivre ne bougent pas.' : 'L\'argent est déjà parti : vos soldes et le reste à vivre ne changent pas.') + ' Seul le budget de ces jours-là baisse.'}</div>
<div class="upd-end">${f.id ? '<button class="link" data-a="etDel">Ne plus étaler</button>' : '<span></span>'}<button id="et-ok" class="btn pri end" data-a="etSave"${etOk() ? '' : ' disabled'}>${f.id ? 'Enregistrer' : 'Étaler'}</button></div>`;
}
/* pendant la frappe ou le geste : les champs et le curseur restent, le reste suit */
function etLive(el) {
  const f = ui.form, v = el.dataset.v; if (v !== 'n') f[v] = el.value; if (v === 'l') return;
  if (v === 'n') { f.n = Math.max(E.SPR_MIN, Math.min(E.SPR_MAX, Number(el.value))); el.style.setProperty('--f', etF(f.n)); el.setAttribute('aria-valuetext', etDur(f.n)); const n = document.getElementById('et-n'); if (n) n.textContent = etDur(f.n); }
  const b = document.getElementById('et-body'), k = document.getElementById('et-ok'); if (b) b.innerHTML = etBody(); if (k) k.disabled = !etOk();
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  etOpen: (v, el) => { const k = Number(v), c = hChain().find(z => z.k === k), id = el && el.dataset.k, x = id && etOf(c).find(y => y.id === id); if (!x && !etCan(c)) return; const i = x ? x.i : etDays(c).pop(), a = x ? x.a : etGuess(c, i, E.SPR_DEF); ui.form = Object.assign(nf(), { k, id: x ? x.id : '', a: a ? plain(a).replace(/,00$/, '') : '', n: x ? x.n : E.SPR_DEF, i, l: x ? x.l || '' : '', vu: !!x }); ui.sheet = 'etal'; ui.flash = ''; },
  etVu: v => { ui.etv = v; ui.form = Object.assign(nf(), { id: v }); ui.sheet = 'etvu'; ui.flash = ''; },
  /* à la main : un montant déjà tapé dans la feuille du « + » suit ; sinon, celui d'une mise à jour récente qui dépasse */
  etNew: (v, el) => {
    if (!etNewOk()) return; const id = el && el.dataset.k, w = id && (S.sprW || []).find(x => x.id === id), op = ui.sheet === 'op' && ui.form ? ui.form : {}, D = [T(), T() - 1, T() - 2], typed = parse(String(op.amount || '').trim() || '0') > 0;
    const i = w ? w.i : typed ? D[0] : D.find(d => etDayGuess(d)) || D[0], g = w || typed ? '' : etDayGuess(i);
    ui.form = Object.assign(nf(), { m: true, k: -1, id: w ? w.id : '', t: w ? w.t : 0, no: null, a: w ? plain(w.a).replace(/,00$/, '') : typed ? String(op.amount).trim() : g, g, n: w ? w.n : E.SPR_DEF, i, l: w ? w.l || '' : typed ? String(op.label || '').slice(0, 40) : '' }); ui.sheet = 'etal'; ui.flash = '';
  },
  etGone: v => { ui.form.no = v !== '1'; },
  etDay: v => etPick(Number(v)),
  etSave: () => {
    if (!etOk()) return; const f = ui.form, x = etX(), n = E.copy(S), l = String(f.l || '').trim().slice(0, 40), c = etC(), y = { id: f.id || 'c' + Date.now(), i: x.i, a: x.a, n: x.n }; if (l) y.l = l; n.sprW = (n.sprW || []).filter(z => z.id !== y.id);
    if (!c) { y.t = f.no || !f.t ? Date.now() : f.t; n.sprW.push(y); commit(n, `${blE(x.a)} à étaler${x.i === T() + 1 ? ', prévus demain' : x.i > T() ? ', prévus le ' + dm(x.i) : ', en attente de votre prochaine mise à jour'}`); return true; } if (!n.sprW.length) delete n.sprW; y.at = hTs(c.l);
    n.spr = (n.spr || []).filter(z => z.id !== y.id && z.i > T() - 3660).concat(y).sort((p, q) => p.i - q.i); commit(n, `${blE(x.a)} étalés sur ${etDur(x.n)}`); if (f.vu) { const m = ui.flash; A.etVu(y.id); ui.flash = m; render(); } return true; /* le message, et « Annuler », attendent sous la vue */
  },
  etDel: () => { const n = E.copy(S), w = !!ui.form.m; n.sprW = (n.sprW || []).filter(y => y.id !== ui.form.id); if (!n.sprW.length) delete n.sprW; n.spr = (n.spr || []).filter(y => y.id !== ui.form.id); commit(n, w ? 'Cette dépense ne sera pas étalée' : 'Dépense comptée en une fois'); return true; }
});
/* changement de cet écran (data-ch) : l'option elle-même */
const etPick = i => { const f = ui.form; f.i = i; f.no = null; if (f.m && (!f.a || f.a === f.g)) f.a = f.g = etDayGuess(i); };
Object.assign(CHG, {
  etJour: el => { const i = E.toDay(el.value || ''); if (!(i > T() - E.SPR_MAX && i <= T() + ET_AHEAD)) { render(); return false; } etPick(i); return render(); },
  etale: (el, k) => { S.settings[k] = el.checked; save(); syncWidgets(); return render(); } });
