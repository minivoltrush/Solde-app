/* Solde · le bilan d'un cycle (vue ui.view = 'bilan', ui.bilan = jour de la paie qui le clôt) : le cycle raconté, de la fin au détail.
   Dépend de : E.cycleBook, E.cycleCurves, E.summary (calc/engine.js), hCycleStats (calc/history.js), Fins de cycle (cycles.js).
   Règles d'écriture (voir l'Aide) :
   - un chapô d'abord (le chiffre et son verdict), puis une section par idée : un petit libellé, une phrase, un graphique à la taille d'un mot ;
   - une section n'apparaît que si elle dit quelque chose ; peu de saisies, peu de sections ;
   - des chiffres, jamais en toutes lettres ; arrondis à l'euro dans les phrases, au centime pour un montant par jour ;
   - vouvoiement, phrases courtes et neutres : ni point d'exclamation, ni emoji, ni jugement ; un cycle difficile est « plus serré », sans reproche ;
   - chaque section mène à l'outil qui l'approfondit (comparer, fiche d'une banque, saisie du journal) ; la fin regarde le cycle qui commence. */
const blE = v => S.settings.hidden ? '•• €' : fmt(Math.round(v / 100) * 100).replace(/,00(\s?€)$/, '$1');
const blD = v => S.settings.hidden ? '•• €' : fmt(Math.round(v));
const blDot = x => /\.$/.test(x) ? x : x + '.';
const blW = (k, w) => `<section class="bl-sec"><div class="bl-h">${k}</div>${w}</section>`;
/* graphiques à la taille d'un mot (largeur de la colonne, 40 à 56 px de haut) */
function blCurve(P, f) {
  if (P.length < 2) return '';
  const W = 320, H = 52, vs = P.map(p => p.v).concat(f != null ? [f] : []), mn = Math.min(...vs), mx = Math.max(...vs), n = P[P.length - 1].d || 1, X = d => d / n * W, Y = v => 5 + (mx === mn ? .5 : (mx - v) / (mx - mn)) * (H - 10);
  const d = P.map((p, k) => (k ? 'L' : 'M') + X(p.d).toFixed(1) + ' ' + Y(p.v).toFixed(1)).join(''), e = P[P.length - 1];
  return `<svg class="bl-g" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${f != null ? `<line x1="0" x2="${W}" y1="${Y(f).toFixed(1)}" y2="${Y(f).toFixed(1)}" stroke="#8A8D96" stroke-dasharray="3 3" stroke-width="1" vector-effect="non-scaling-stroke"/>` : ''}<path d="${d}V${H}H0Z" fill="#2236D9" fill-opacity=".07"/><path d="${d}" fill="none" stroke="#2236D9" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg><i class="bl-dot" style="left:${(X(e.d) / W * 100).toFixed(2)}%;top:${(Y(e.v) / H * 100).toFixed(2)}%"></i>`;
}
function blWeeks(Wk, start) {
  if (Wk.length < 2) return '';
  const mx = Math.max(...Wk.map(w => Math.max(w.spent, w.prev)), 1), H = 46;
  return `<div class="bl-wk" aria-hidden="true">${Wk.map(w => { const over = w.ord < -1000; return `<div><span class="bl-wb${over ? ' over' : ''}" style="height:${Math.max(3, w.spent / mx * H).toFixed(0)}px"></span><i style="bottom:${(w.prev / mx * H + 16).toFixed(0)}px"></i><em>${dm(Math.max(w.a, start))}</em></div>`; }).join('')}</div>`;
}
function blGhost(G, start, end) {
  if (G.length < 2) return '';
  const W = 320, H = 44, P = [{ i: start, v: 0 }].concat(G), vs = P.map(p => p.v).concat(0), mn = Math.min(...vs), mx = Math.max(...vs), X = i => (i - start) / Math.max(1, end - start) * W, Y = v => 4 + (mx === mn ? .5 : (mx - v) / (mx - mn)) * (H - 8);
  const d = P.map((p, k) => (k ? 'H' + X(p.i).toFixed(1) + 'V' : 'M' + X(p.i).toFixed(1) + ' ') + Y(p.v).toFixed(1)).join(''), last = P[P.length - 1].v, col = Math.abs(last) <= 1000 ? '#575A63' : last > 0 ? '#0F7A36' : '#C8261B';
  return `<svg class="bl-g" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="${W}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" stroke="#D9DBE1" stroke-width="1" vector-effect="non-scaling-stroke"/><path d="${d}H${W}" fill="none" stroke="${col}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
}
function blRates(R, cur) {
  if (R.filter(r => r.rate != null).length < 2) return '';
  const mx = Math.max(...R.map(r => Math.abs(r.rate || 0)), .05), H = 40;
  return `<div class="bl-rt" aria-hidden="true">${R.map(r => r.rate == null ? `<div><span class="bl-rb na"></span><em>${MOIS[E.parts(r.last).m]}</em></div>` : `<div><span class="bl-rb${r.start === cur ? ' on' : ''}${r.rate < 0 ? ' neg' : ''}" style="height:${Math.max(3, Math.abs(r.rate) / mx * H).toFixed(0)}px"></span><em>${MOIS[E.parts(r.last).m]}</em></div>`).join('')}</div>`;
}
function blVs(A0, B0) {
  if (A0.length < 2 || B0.length < 2) return '';
  const ev = P => P.map(p => ({ d: p.d, v: p.v - P[0].v })), A1 = ev(A0), B1 = ev(B0), vs = A1.concat(B1).map(p => p.v).concat(0), mn = Math.min(...vs), mx = Math.max(...vs), n = Math.max(A1[A1.length - 1].d, B1[B1.length - 1].d, 1);
  const W = 320, H = 48, X = d => d / n * W, Y = v => 4 + (mx === mn ? .5 : (mx - v) / (mx - mn)) * (H - 8), ln = P => P.map((p, k) => (k ? 'L' : 'M') + X(p.d).toFixed(1) + ' ' + Y(p.v).toFixed(1)).join('');
  return `<svg class="bl-g" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${ln(B1)}" fill="none" stroke="#B9BBC2" stroke-width="1.6" vector-effect="non-scaling-stroke"/><path d="${ln(A1)}" fill="none" stroke="#2236D9" stroke-width="2" vector-effect="non-scaling-stroke"/></svg><div class="bl-leg"><span><i style="background:#2236D9"></i>ce cycle</span><span><i style="background:#B9BBC2"></i>le cycle d'avant</span></div>`;
}
function bilanView() {
  const t = T(), p = ui.bilan || E.lastPay(S, t), end = p - 1, start = E.lastPay(S, end), K = E.cycleCurves(S, t, 13), closes = K.slice(1).map(k => k.end + 1), ix = closes.indexOf(p);
  const B = E.cycleBook(S, start, end), st = hCycleStats(start, end), f = S.cycles && S.cycles[p] !== undefined ? S.cycles[p] : null, b = s => `<b>${s}</b>`;
  const nav = `<div class="bl-nav"><button class="bl-arr" data-a="bilanOpen" data-v="${start}" aria-label="Cycle d'avant" ${ix < 0 || ix >= closes.length - 1 ? 'disabled' : ''}>‹</button><span>Cycle du ${dm(start)} au ${dm(end)}${E.parts(end).y !== E.parts(t).y ? ' ' + E.parts(end).y : ''}</span><button class="bl-arr" data-a="bilanOpen" data-v="${ix > 0 ? closes[ix - 1] : ''}" aria-label="Cycle suivant" ${ix > 0 ? '' : 'disabled'}>›</button></div>`;
  const top = `<button class="link" data-a="view" data-v="cycles" style="align-self:flex-start">‹ Fins de cycle</button>${nav}`;
  if (B.end == null) return `<main class="page bl">${top}<h1 class="bl-t">Le bilan</h1><p class="bl-lede">Aucune mise à jour pendant ce cycle : il n'y a rien à raconter. Une saisie la veille de la paie suffit pour le prochain bilan.</p></main>`;
  /* 1. le chiffre et son verdict */
  const df = f != null ? B.end - f : null, late = B.endI < end - 1;
  const lede = df == null ? 'en fin de cycle.' : Math.abs(df) <= 1000 ? 'en fin de cycle, pile ce qui était prévu au départ.' : df > 0 ? `en fin de cycle, ${b(blE(df) + ' de mieux')} que prévu au départ.` : `en fin de cycle, ${b(blE(-df) + ' de moins')} que prévu au départ : un cycle plus serré.`;
  const cur = K.find(k => k.start === start), Pc = cur ? cur.pts.filter(x => !x.est) : [];
  const head = `<div class="bl-hero"><div class="num bl-big ${B.end < 0 ? 'down' : ''}">${blE(B.end)}</div><p class="bl-lede">${lede}</p>${late ? `<div class="bl-sub">${blDot("D'après votre dernière mise à jour du cycle, le " + dm(B.endI))}</div>` : ''}<div class="bl-gw">${blCurve(Pc, f)}</div>${f != null && Pc.length > 1 ? '<div class="bl-leg"><span><i style="background:#2236D9"></i>votre solde</span><span><i class="dash"></i>la fin prévue au départ</span></div>' : ''}</div>`;
  const thin = B.n < 3, S2 = [];
  /* 2. le quotidien */
  if (!thin && st.spend != null && st.plan) {
    const d = st.spend - st.plan, s1 = Math.abs(d) < 50 ? `${b(blD(st.spend))} par jour en moyenne, comme prévu.` : `${b(blD(st.spend))} par jour en moyenne, ${b(blD(Math.abs(d)) + (d < 0 ? ' de moins' : ' de plus'))} que les ${blD(st.plan)} prévus.`;
    const w1 = st.worst ? `La plus chère : la semaine du ${dm(st.worst.a)}, ${blE(st.worst.spent)} pour ${blE(st.worst.prev)} prévus.` : '', w2 = st.best ? `La plus légère : ${w1 ? 'celle' : 'la semaine'} du ${dm(st.best.a)}, ${blE(st.best.spent)} pour ${blE(st.best.prev)}.` : '';
    S2.push(blW('Le quotidien', `<p class="bl-s">${s1}</p>${blWeeks(st.weeks, start)}${w1 || w2 ? `<div class="bl-sub">${[w1, w2].filter(Boolean).join(' ')}</div>` : ''}`));
  }
  /* 3. les écarts, cumulés au fil du cycle (le fantôme, s'il est activé) */
  if (!thin && st.ecart != null && st.G.length > 1) {
    const w = ecartWord(st.ecart), s1 = w === 'dans le prévu' ? `Sur le cycle, vous restez ${b('dans le prévu')}, à 10 € près.` : `Sur le cycle, ${w === 'marge' ? 'une ' + b('marge de ' + blE(st.ecart)) : 'un ' + b('dépassement de ' + blE(-st.ecart))} sur le quotidien.`;
    const g = S.settings.ghost ? (w === 'dans le prévu' ? ' Votre fantôme finit à votre hauteur.' : ` Votre fantôme finit ${blE(Math.abs(st.ecart))} ${st.ecart > 0 ? 'derrière' : 'devant'} vous.`) : '';
    S2.push(blW('Au fil du cycle', `<p class="bl-s">${s1}${g}</p>${blGhost(st.G, start, end)}<div class="bl-sub">La ligne monte quand une mise à jour montre moins de dépenses que prévu.</div>`));
  }
  /* 4. ce que vous avez gardé de la paie (et sur les 6 derniers cycles) */
  if (B.rate != null) {
    const pc = Math.round(B.rate * 100), R0 = K.slice(1, 7).reverse().map(k => Object.assign(E.cycleBook(S, k.start, k.end), { start: k.start, last: k.end })), R = R0.slice(Math.max(0, R0.findIndex(r => r.rate != null))), ok = R.filter(r => r.rate != null), avg = ok.length >= 3 ? Math.round(ok.reduce((a, r) => a + r.rate, 0) / ok.length * 100) : null;
    const s1 = B.kept > 0 ? `${b(pc + ' %')} de votre paie gardés, soit ${b(blE(B.kept))}${B.moved > 0 ? `, dont ${blE(B.moved)} mis de côté sur l'épargne` : ''}.` : `Ce cycle a dépensé ${b(blE(-B.kept) + ' de plus')} que la paie${B.moved > 0 ? `, en comptant ${blE(B.moved)} mis de côté sur l'épargne` : ''}.`;
    S2.push(blW('Ce que vous avez gardé', `<p class="bl-s">${s1}</p>${blRates(R, start)}${avg != null ? `<div class="bl-sub">Sur ${ok.length} cycles : ${avg} % en moyenne.</div>` : ''}`));
  }
  /* 4 bis. l'argent qui dort : le plus bas du cycle, au regard du matelas (épargne/dort.js) */
  if (!thin) { const d = dortBilan(Pc, p === E.lastPay(S, t)); if (d) S2.push(d); }
  /* 5. contre le cycle d'avant, depuis la paie */
  const kk = K.findIndex(k => k.start === start), prev = kk >= 0 ? K[kk + 1] : null, Pp = prev ? prev.pts.filter(x => !x.est) : [];
  if (!thin && Pc.length > 1 && Pp.length > 1) {
    const e1 = Pc[Pc.length - 1].v - Pc[0].v, e0 = Pp[Pp.length - 1].v - Pp[0].v, dv = e1 - e0;
    const s1 = Math.abs(dv) <= 1000 ? 'Comme le cycle d\'avant, à 10 € près, depuis la paie.' : `${b(blE(Math.abs(dv)) + (dv > 0 ? ' de mieux' : ' de moins bien'))} que le cycle d'avant, depuis la paie.`;
    S2.push(blW('Contre le cycle d\'avant', `<p class="bl-s">${s1}</p>${blVs(Pc, Pp)}${featOn('compare') ? '<button class="bl-go" data-a="view" data-v="cmp">Comparer les cycles <span aria-hidden="true">›</span></button>' : ''}`));
  }
  /* 6. à retenir */
  const M = [];
  if (!thin && st.big) M.push(`<button class="bl-m" data-a="bilanPick" data-v="${st.big.k}"><span class="grow">Le plus gros écart : ${b(blE(st.big.ord))} le ${dm(st.big.i)}${st.big.note ? ` · « ${esc(st.big.note)} »` : ''}</span><span class="mut" aria-hidden="true">›</span></button>`);
  if (st.late) M.push(`<div class="bl-m"><span class="grow">${st.late} opération${st.late > 1 ? 's' : ''} passée${st.late > 1 ? 's' : ''} plus tard que prévu.</span></div>`);
  if (B.n >= 2) M.push((x => `<div class="bl-m"><span class="grow">${B.n} mises à jour, une tous les ${num(x, 1).replace(',0', '')} jour${x >= 2 ? 's' : ''}.</span></div>`)((end - start + 1) / B.n));
  if (M.length) S2.push(blW('À retenir', M.join('')));
  /* 7. les banques : de la veille de la paie à la fin du cycle */
  const L = (S.log || []).filter(l => !l.err && l.after != null), names = [...new Set(L.filter(l => l.i >= start && l.i <= end).flatMap(l => (l.banks || []).filter(x => !x.same).map(x => x.name)))];
  const bk = names.map(n => { const val = l => { const x = (l.banks || []).find(y => y.name === n); return x ? x.after : null; }, pre = L.filter(l => l.i < start && val(l) != null).pop(), inC = L.filter(l => l.i >= start && l.i <= end && val(l) != null), a0 = pre ? val(pre) : val(inC[0]), a1 = val(inC[inC.length - 1]), dv = a1 - a0;
    return `<button class="row bl-bk" data-a="histBank" data-v="${esc(n)}">${bankBadge(n, 24)}<span class="grow">${esc(n)}<span class="sub">${blE(a0)} → ${blE(a1)}</span></span>${inC.length > 1 ? hSpark(inC.map(l => ({ t: l.i, v: val(l) })), dv < 0 ? '#C8261B' : '#0F7A36') : ''}<span class="badge ${Math.abs(dv) < 1000 ? '' : dv > 0 ? 'up' : 'down'}" style="${Math.abs(dv) < 1000 ? 'background:#EEEFF2;color:#575A63' : ''}">${dv > 0 ? '+' : dv < 0 ? '−' : ''}${blE(Math.abs(dv))}</span></button>`; }).join('');
  if (bk) S2.push(blW('Vos banques', bk));
  /* 8. le cycle qui commence (seulement pour le dernier cycle terminé) */
  if (p === E.lastPay(S, t)) {
    const s = E.summary(S, t), big = E.ops(S, Math.max(t, S.anchor), s.pay.i).find(o => o.amount <= -10000 && o.kind !== 'voyage'), mon = E.weekMon(t);
    const X = ravNow(s), s1 = X.perDay != null ? `${b(blE(X.v))} à vivre jusqu'au ${dm(s.pay.i)}, soit ${b(blD(X.perDay) + ' par jour')}${X.parts.q.on ? ' en plus du quotidien' : ''}.` : `${b(blE(X.v))} à vivre jusqu'au ${dm(s.pay.i)}.`;
    const s2 = [s.low ? blDot(`Point bas prévu : ${blE(s.low.v)} le ${dm(s.low.i)}`) : '', big ? blDot(`Prochaine grosse opération : ${esc(big.label.replace(' (date supposée)', ''))} (${blE(big.amount)}), le ${dm(big.i)}`) : ''].filter(Boolean).join(' ');
    S2.push(blW('Le cycle qui commence', `<p class="bl-s">${s1}</p>${s2 ? `<div class="bl-sub">${s2}</div>` : ''}<div class="bl-act">${S.daily && S.daily.on ? `<button class="btn pri" data-a="weekOpen" data-v="${mon}">Fixer la semaine</button>` : ''}<button class="btn" data-a="view" data-v="">Voir l'accueil</button></div>`));
  }
  return `<main class="page bl">${top}${head}${thin ? '<div class="bl-sub">Peu de mises à jour pendant ce cycle : le bilan s\'en tient à l\'essentiel.</div>' : ''}${S2.join('')}</main>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  bilanOpen: v => { if (!v) return true; ui.bilan = Number(v); ui.view = 'bilan'; ui.tab = 'home'; ui.sheet = null; window.scrollTo(0, 0); },
  bilanPick: v => { ui.view = null; ui.tab = 'settings'; ui.sub = 'hist'; ui.hview = ''; A.histPick(v); return true; }
});
