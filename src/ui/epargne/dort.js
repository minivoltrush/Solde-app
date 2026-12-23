/* Épargne · l'argent qui dort : la coupe du compte (ce qui sert, ce qui dort, le matelas), le réveil au bon moment (quinzaines des livrets),
   le matelas conseillé, la réserve de sécurité, l'argent déjà réveillé. Vue ui.view = 'dort' ; carte dans Épargne ; ligne sur l'accueil
   les jours qui suivent la paie ; section du bilan de cycle.
   Dépend de : hSleep (calc/history.js), E.wakeAmount, E.matelas, E.monthlySpend, E.summary (calc/engine.js), E.qStart, E.qOut, E.wakeGain
   (calc/epargne.js), bestLivret (epargne/projets.js), accInfo (epargne/epargne.js), le virement (patrimoine/virements.js), blE, blD, blW (solde/bilan.js).
   Règles : une suggestion prudente (le plus petit du plancher constaté et du point bas prévu, matelas déduit, arrondi à 50 € en dessous,
   rien sous 100 €) ; le ton du bilan : des chiffres, des phrases courtes, aucun reproche ; une action au plus d'un toucher. */
const DT_ILLIQ = ['pel', 'cat', 'parts', 'av'];
const dtLiv = a => a ? 'votre ' + (a.name || (E.SAVING_TYPES[a.type] || {}).label || 'livret') : 'un livret';
const dtRate = r => num(r, 2).replace(/,?0+$/, '');
/* tout ce que la vue, la carte, l'accueil et le bilan affichent ; null avant 2 cycles mesurables */
function dortData() {
  const t = T(), sl = hSleep(3); if (!sl) return null;
  const s = E.summary(S, t), auto = E.matelas(sl.shock), mat = S.settings.mat != null ? S.settings.mat : auto, low = s.low ? s.low.v : sl.floor;
  const res = E.held(S, T(), true), pre = bestLivret(Math.max(0, Math.min(sl.floor, low) - res - mat)), amt = E.wakeAmount(sl.floor - res, low - res, mat, pre ? pre.room : null), best = amt ? bestLivret(amt) : pre;
  const acc = best ? (S.savings || []).find(a => a.id === best.id) : null, from = S.banks.filter(b => !isWallet(b) && E.counted(b)).sort((a, b) => b.balance - a.balance)[0] || null;
  const liqA = (S.savings || []).filter(a => !DT_ILLIQ.includes(a.type)), liq = liqA.reduce((v, a) => v + accInfo(a).v, 0);
  return { t, sl, s, low, lowI: s.low ? s.low.i : null, auto, mat, manual: S.settings.mat != null, amt, best, acc, from, qs: E.qStart(t), ms: E.monthlySpend(S, t), liq, nLiq: liqA.length,
    resM: S.settings.resM || 3, wk: E.wakeGain(S, t), gainY: amt && best ? Math.round(amt * best.r / 100) : 0, dz: Math.max(0, sl.floor - mat) };
}
/* le réservoir, en miniature : le matelas (hachures), ce qui dort (bleu), ce qui sert (bleu pâle) */
function dtTank(D, w, h) {
  w = w || 34; h = h || 46; const top = Math.max(1, D.sl.floor + D.sl.swing), ih = h - 4, f = v => Math.max(0, Math.min(1, v / top)) * ih, m = Math.min(D.mat, D.sl.floor), hm = f(m), hd = f(D.sl.floor - m), hs = f(D.sl.swing), y0 = h - 2, id = 'dt' + w;
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true" style="flex:none"><defs><clipPath id="${id}c"><rect x="2" y="2" width="${w - 4}" height="${ih}" rx="7"/></clipPath><pattern id="${id}h" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="#F4F5F7"/><rect width="1.4" height="5" fill="#B9BBC2"/></pattern></defs>
<g clip-path="url(#${id}c)"><rect x="2" y="${(y0 - hm).toFixed(1)}" width="${w - 4}" height="${hm.toFixed(1)}" fill="url(#${id}h)"/><rect x="2" y="${(y0 - hm - hd).toFixed(1)}" width="${w - 4}" height="${hd.toFixed(1)}" fill="#2236D9"/><rect x="2" y="${(y0 - hm - hd - hs).toFixed(1)}" width="${w - 4}" height="${hs.toFixed(1)}" fill="#2236D9" fill-opacity=".16"/></g><rect x="2" y="2" width="${w - 4}" height="${ih}" rx="7" fill="none" stroke="#C9CBD2" stroke-width="1.5"/></svg>`;
}
/* la coupe : les derniers cycles bout à bout, en marches ; sous le plus bas, ce qui dort (bleu), au fond le matelas (hachures) */
function dtCoupe(D) {
  const C = D.sl.cycles.slice().reverse(), W = 340, H = 184, tot = C.reduce((a, c) => a + c.end - c.start + 1, 0), fl = D.sl.floor, mat = D.mat;
  const mx = Math.max(...C.map(c => c.max), mat) * 1.08, Y = v => H - 3 - Math.max(0, v) / mx * (H - 12);
  let off = 0; const G = C.map(c => { const o = off; off += c.end - c.start + 1; return Object.assign({ o, len: c.end - c.start + 1 }, c); }), X = (c, i) => (c.o + i - c.start) / tot * W;
  const step = c => c.pts.map((p, k) => (k ? 'H' + X(c, p.i).toFixed(1) + 'V' : 'M' + X(c, p.i).toFixed(1) + ' ') + Y(p.v).toFixed(1)).join('') + 'H' + X(c, c.end + 1).toFixed(1);
  const cm = G.find(c => c.minI === D.sl.floorI && c.min === fl) || G[0], mxp = X(cm, D.sl.floorI), short = fl < mat;
  const svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Le solde des ${C.length} derniers cycles : au plus bas ${blE(fl)}, matelas ${blE(mat)}">
<defs><pattern id="dt-mh" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#F4F5F7"/><rect width="1.5" height="6" fill="#B9BBC2"/></pattern></defs>
<rect x="0" y="${Y(mat).toFixed(1)}" width="${W}" height="${(Y(0) - Y(mat)).toFixed(1)}" fill="url(#dt-mh)"/>
${short ? `<rect x="0" y="${Y(mat).toFixed(1)}" width="${W}" height="${(Y(fl) - Y(mat)).toFixed(1)}" fill="#C8261B" fill-opacity=".12"/>` : `<rect x="0" y="${Y(fl).toFixed(1)}" width="${W}" height="${(Y(mat) - Y(fl)).toFixed(1)}" fill="#2236D9"/><line x1="0" x2="${W}" y1="${Y(fl).toFixed(1)}" y2="${Y(fl).toFixed(1)}" stroke="#fff" stroke-opacity=".55" stroke-width="1" vector-effect="non-scaling-stroke"/>`}
${G.map(c => `<path d="${step(c)}V${Y(fl).toFixed(1)}H${X(c, c.pts[0].i).toFixed(1)}Z" fill="#2236D9" fill-opacity=".13"/>`).join('')}
${G.slice(1).map(c => `<line x1="${X(c, c.start).toFixed(1)}" x2="${X(c, c.start).toFixed(1)}" y1="0" y2="${Y(fl).toFixed(1)}" stroke="#C9CBD2" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/>`).join('')}
${G.map(c => `<path d="${step(c)}" fill="none" stroke="#101114" stroke-width="1.7" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`).join('')}</svg>`;
  const hd = Y(mat) - Y(fl), hm = Y(0) - Y(mat), pct = x => (x / W * 100).toFixed(2) + '%';
  return `<div class="dt-cp">${svg}<i class="dt-pt" style="left:${pct(mxp)};top:${Y(fl).toFixed(1)}px"></i><span class="dt-ptl" style="left:clamp(0px,calc(${pct(mxp)} - 60px),calc(100% - 120px));top:${(Y(fl) - 26).toFixed(1)}px">au plus bas · ${dm(D.sl.floorI)}</span>
${!short && hd >= 16 ? `<span class="dt-lb dort" style="top:${(Y(fl) + hd / 2 - 7).toFixed(1)}px">dort</span>` : ''}${hm >= 14 ? `<span class="dt-lb mat" style="top:${(Y(mat) + hm / 2 - 7).toFixed(1)}px">matelas</span>` : ''}
${G.map(c => `<span class="dt-mo" style="left:${pct(X(c, c.start) + c.len / tot * W / 2)}">${MOIS[E.parts(c.end).m]}</span>`).join('')}</div>`;
}
/* deux frises des quinzaines : virer avant la quinzaine qui vient, ou juste après */
function dtQ(t, q1, q2) {
  const end = q2 + 8, span = end - t, P = i => ((i - t) / span * 100).toFixed(2);
  const row = (lab, a, b) => `<div class="dt-qr"><span class="dt-ql">${lab}</span><span class="dt-qt">${b > a ? `<i class="w" style="left:${P(a)}%;width:${((b - a) / span * 100).toFixed(2)}%"></i>` : ''}<i class="e" style="left:${P(b)}%;right:0"></i></span></div>`;
  return `<div class="dt-q" aria-hidden="true">${row('D\'ici le ' + dm(q1 - 1), t, q1)}${row('Le ' + dm(q1) + ' ou après', q1, q2)}<div class="dt-qx"><span style="left:${P(q1)}%">${dm(q1)}</span><span style="left:${P(q2)}%">${dm(q2)}</span></div><div class="dt-qk"><span><i class="w"></i>attend</span><span><i class="e"></i>rapporte</span></div></div>`;
}
function dortView() {
  const D = dortData(), b = x => `<b>${x}</b>`, back = '<button class="link" data-a="dortBack" style="align-self:flex-start">‹ Épargne</button><div class="bl-nav"><span>L\'argent qui dort</span></div>';
  if (!D) return `<main class="page bl">${back}<h1 class="bl-t">Encore un peu de patience</h1><p class="bl-lede">Il faut 2 cycles de paie, avec 3 mises à jour chacun, pour savoir ce que votre compte n'utilise jamais.</p><div class="bl-sub">Mettez vos soldes à jour quelques fois par cycle, surtout la veille de la paie : c'est là que le compte est au plus bas.</div></main>`;
  const n = D.sl.cycles.length, fl = D.sl.floor;
  /* 1. le chiffre */
  const hero = `<div class="bl-hero"><div class="num bl-big">${blE(D.dz || fl)}</div><p class="bl-lede">${D.dz ? `dorment sur votre compte, au-delà de votre matelas de ${blE(D.mat)}. Au plus bas, ces ${n} derniers cycles, il restait ${b(blE(fl))}.` : `au plus bas, ces ${n} derniers cycles : votre compte travaille au plus juste.`}</p>${D.low < fl ? `<div class="bl-sub">${blDot(`Ce cycle, le point bas prévu descend plus bas : ${blE(D.low)} le ${dm(D.lowI)}. La suggestion en tient compte`)}</div>` : ''}</div>`;
  /* 2. la coupe et sa légende */
  const leg = `<div class="dt-leg"><div class="dt-l"><i class="dt-sw sert"></i><span class="grow">Ce qui sert<span class="sub">monte à la paie, redescend jusqu'au point bas</span></span><strong>${blE(D.sl.swing)}</strong></div>
<div class="dt-l"><i class="dt-sw dort"></i><span class="grow">Ce qui dort<span class="sub">jamais touché ces ${n} cycles, au-delà du matelas</span></span><strong>${blE(D.dz)}</strong></div>
<div class="dt-l"><i class="dt-sw mat"></i><span class="grow">Le matelas<span class="sub">à garder sur le compte, pour les imprévus</span></span><strong>${blE(D.mat)}</strong></div></div>`;
  /* 3. réveiller, au bon moment */
  let wk;
  if (!(S.savings || []).length) wk = `<p class="bl-s">${D.dz ? b(blE(D.dz)) + ' pourraient travailler pour vous. ' : ''}Ajoutez vos livrets (Épargne, +) : Solde saura où les placer.</p>`;
  else if (D.amt && D.acc) {
    const q1 = D.qs, q2 = E.qStart(q1), same = (x, y) => x && y && (x.toLowerCase().includes(y.toLowerCase()) || y.toLowerCase().includes(x.toLowerCase()));
    wk = `<p class="bl-s">${b(blE(D.amt))} peuvent travailler pour vous, sur ${esc(dtLiv(D.acc))}.</p><div class="bl-sub">À ${dtRate(D.best.r)} %, environ ${blE(D.gainY)} par an, sans rien changer à vos habitudes.</div>${dtQ(D.t, q1, q2)}
<p class="bl-s dt-when">${blDot(`Virez d'ici le ${b(dm(q1 - 1))} : ils rapporteront dès le ${dm(q1)}`)} ${blDot(`Le ${dm(q1)} ou après, ils attendraient le ${dm(q2)}`)}</p>${D.acc.bank && D.from && !same(D.acc.bank, D.from.name) ? `<div class="bl-sub">Votre livret est chez ${esc(D.acc.bank)}, l'argent part de ${esc(D.from.name)} : entre deux banques, comptez un jour ouvré.</div>` : ''}
<div class="bl-act"><button class="btn pri" data-a="dortWake">Préparer le virement de ${blE(D.amt)}</button></div>`;
  }
  else if (D.dz >= 10000 && !D.best) wk = `<p class="bl-s">Vos livrets à plafond sont pleins : ${b(blE(D.dz))} dorment sans place où aller.</p><div class="bl-sub">Un livret sans plafond, ou un placement à plus long terme, peut les accueillir.</div>`;
  else if (D.dz) wk = `<p class="bl-s">Moins de 100 € dorment au-delà du matelas : ${b('rien à réveiller')} pour l'instant.</p>`;
  else wk = `<p class="bl-s">${b('Rien à réveiller')} : votre compte descend jusqu'au matelas.</p>${fl < D.mat ? `<div class="bl-sub">${blDot(`Il lui manque ${blE(D.mat - fl)} pour couvrir un imprévu comme le plus gros de ces derniers cycles. Pour remonter de l'argent d'un livret, faites-le le ${dm(E.qOut(D.t))} : un retrait pèse sur toute sa quinzaine, et le 1er ou le 16 il ne coûte rien de plus`)}</div>` : ''}`;
  /* 4. le matelas */
  const matS = `<div class="dt-mat"><button class="wk-pm" data-a="dortMat" data-v="-5000" aria-label="Matelas : 50 € de moins" ${D.mat <= 0 ? 'disabled' : ''}>−</button><span class="num">${blE(D.mat)}</span><button class="wk-pm" data-a="dortMat" data-v="5000" aria-label="Matelas : 50 € de plus">+</button></div>
<p class="bl-s">${D.sl.shock >= 1000 ? `${blDot(`Votre plus gros imprévu ces derniers cycles : ${b(blE(D.sl.shock) + ' de plus')} que prévu, au cycle du ${dm(D.sl.shockStart)}`)} Le matelas conseillé le couvre, arrondi aux 50 € supérieurs.` : 'Pas d\'imprévu notable ces derniers cycles : 100 € suffisent.'}</p>
${D.manual ? `<div class="bl-sub">Choisi par vous. Conseil : ${blE(D.auto)}. <button class="link" data-a="dortMat" data-v="auto" style="font-size:13px">Revenir au conseil</button></div>` : '<div class="bl-sub">Le conseil suit vos prochains cycles de lui-même ; − et + fixent le vôtre.</div>'}`;
  /* 5. la réserve de sécurité, en mois de dépenses */
  let res;
  if (!D.nLiq) res = '<p class="bl-s">Ajoutez vos livrets pour mesurer votre réserve : combien de mois vous tiendriez sans rentrée.</p>';
  else if (!D.ms) res = '<p class="bl-s">Il faut 2 cycles complets pour connaître votre rythme réel de dépenses.</p>';
  else {
    const m = D.liq / D.ms, sc = Math.max(6, Math.min(12, Math.ceil(m))), P = x => (x / sc * 100).toFixed(2) + '%', etat = S.pay.status === 'etat';
    res = `<div class="dt-res"><span class="num">${num(m, 1).replace(/,0$/, '')}</span><span>mois</span></div><p class="bl-s">de dépenses couverts par vos livrets (${blE(D.liq)}), pour ${b(D.resM + ' conseillés')}.</p>
<div class="dt-bar" role="img" aria-label="${num(m, 1).replace(/,0$/, '')} mois sur ${D.resM} conseillés"><span class="f" style="width:${P(Math.min(m, sc))}"></span>${Array.from({ length: sc - 1 }, (_, k) => `<i class="tk" style="left:${P(k + 1)}"></i>`).join('')}<i class="tg" style="left:${P(D.resM)}"></i></div>
<div class="dt-bx"><span style="left:0;transform:none">0</span><span style="left:${P(D.resM)}">${D.resM} mois</span><span style="left:100%;transform:translateX(-100%)">${sc}</span></div>
<div class="segs" style="margin-top:10px">${[[3, '3 mois'], [6, '6 mois']].map(([v, l]) => `<button class="seg${D.resM === v ? ' on' : ''}" data-a="dortRes" data-v="${v}" aria-pressed="${D.resM === v}">${l}</button>`).join('')}</div>
<div class="bl-sub">Votre rythme réel : ${blE(D.ms)} par mois, tout compris, d'après vos derniers cycles. Trois mois suffisent pour un revenu stable${etat ? ', comme le vôtre' : ''} ; six pour un revenu irrégulier.</div>
<div class="bl-sub">${m >= D.resM ? 'Réserve complète : au-delà, votre épargne peut viser le long terme.' : blDot(`Il manque ${blE(D.resM * D.ms - D.liq)} pour ${D.resM} mois : c'est la première place de l'argent qui dort`)}</div>`;
  }
  /* 6. l'argent déjà réveillé */
  const cnt = D.wk.n ? blW('Grâce à Solde', `<p class="bl-s">${b(blE(D.wk.amount))} réveillés depuis ${MOIS_L[E.parts(D.wk.since).m]} ${E.parts(D.wk.since).y}, environ ${b(D.wk.gain < 1000 ? blD(D.wk.gain) : blE(D.wk.gain))} d'intérêts à ce jour.</p><div class="bl-sub">${D.wk.n > 1 ? D.wk.n + ' virements préparés ici, comptés chacun depuis sa quinzaine de départ.' : 'Un virement préparé ici, compté depuis sa quinzaine de départ.'}</div>`) : '';
  const how = blW('Comment c\'est calculé', `<div class="bl-sub">Ce qui dort : le plus bas de vos comptes du budget sur les ${n} derniers cycles, d'après vos mises à jour. Entre deux mises à jour, le solde a pu descendre un peu plus : c'est aussi à ça que sert le matelas.</div><div class="bl-sub">À réveiller : le plus petit entre ce plancher et le point bas prévu d'ici la paie, moins le matelas, arrondi aux 50 € inférieurs ; rien sous 100 €.</div><div class="bl-sub">Les livrets comptent les intérêts par quinzaine : un versement rapporte à partir du 16 ou du 1er qui suit, un retrait pèse sur toute sa quinzaine. D'où les dates conseillées.</div>`);
  return `<main class="page bl">${back}${hero}${blW('Votre compte, en coupe', dtCoupe(D) + leg)}${blW('Réveiller', wk)}${blW('Le matelas', matS)}${blW('La réserve de sécurité', res)}${cnt}${how}</main>`;
}
/* carte de l'onglet Épargne */
function dortCard() {
  if (!featOn('dort')) return '';
  const D = dortData();
  if (!D) return (S.log || []).length > 2 ? `<button class="dt-card off" data-a="dortOpen"><span class="grow"><span class="dt-k">L'argent qui dort</span><span class="sub">Ce que votre compte n'utilise jamais, et où le placer : après 2 cycles de mises à jour.</span></span><span class="mut" aria-hidden="true">›</span></button>` : '';
  return `<button class="dt-card" data-a="dortOpen">${dtTank(D)}<span class="grow"><span class="dt-k">L'argent qui dort</span><strong>${D.dz ? blE(D.dz) + ' dorment sur votre compte' : 'Votre compte travaille au plus juste'}</strong><span class="sub">${D.amt && D.acc ? `${blE(D.amt)} pourraient rapporter environ ${blE(D.gainY)} par an sur ${esc(dtLiv(D.acc))}` : `matelas de ${blE(D.mat)}${D.ms && D.nLiq ? ' · réserve de ' + num(D.liq / D.ms, 1).replace(/,0$/, '') + ' mois' : ''}`}</span></span><span class="mut" aria-hidden="true">›</span></button>`;
}
/* accueil, les jours qui suivent la paie p : ce dont le cycle a besoin, et ce qui peut partir sur un livret */
function dortHome(p) {
  if (!featOn('dort') || !p || (S.wakeNo || {})[p] || (S.moves || []).some(m => m.wake && m.i >= p)) return '';
  const D = dortData(); if (!D || !D.amt || !D.acc) return '';
  return `<div class="dt-home">${dtTank(D, 28, 38)}<div class="grow"><div>Votre cycle a besoin de <b>${blE(D.s.now - D.amt)}</b>, matelas compris : <b>${blE(D.amt)}</b> peuvent rejoindre ${esc(dtLiv(D.acc))}, ${blDot(`d'ici le ${dm(D.qs - 1)} pour rapporter dès le ${dm(D.qs)}`)}</div><div class="dt-hb"><button class="btn pri" data-a="dortWake" style="min-height:36px;font-size:13px">Préparer le virement</button><button class="link" data-a="dortOpen" style="font-size:13px">Le détail</button><button class="link" data-a="dortNo" data-v="${p}" style="font-size:13px">Plus tard</button></div></div></div>`;
}
/* bilan d'un cycle : son plus bas, au regard du matelas */
function dortBilan(Pc, latest) {
  if (!featOn('dort') || Pc.length < 2) return null;
  const sl = hSleep(3), mat = S.settings.mat != null ? S.settings.mat : sl ? E.matelas(sl.shock) : null; if (mat == null) return null;
  const mn = Pc.reduce((a, p) => p.v < a.v ? p : a), D = latest ? dortData() : null, b = x => `<b>${x}</b>`, ov = mn.v - mat;
  return { val: blE(Math.max(0, ov)), sub: ov > 0 ? `au-delà du matelas de ${blE(mat)}` : `sous le matelas de ${blE(mat)}`,
    body: `<p class="bl-s">${ov > 0 ? `Au plus bas, le ${dm(mn.i)}, votre compte gardait ${b(blE(mn.v))} : ${b(blE(ov))} au-delà du matelas.` : `Au plus bas, le ${dm(mn.i)}, il restait ${b(blE(mn.v))}, sous le matelas.`}</p>${D && D.amt ? `<button class="bl-go" data-a="dortOpen">Réveiller ${blE(D.amt)} <span aria-hidden="true">›</span></button>` : ''}` };
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  dortOpen: () => { ui.view = 'dort'; ui.tab = 'home'; ui.sheet = null; window.scrollTo(0, 0); },
  dortBack: () => { ui.view = null; ui.tab = 'savings'; window.scrollTo(0, 0); },
  dortMat: v => { const n = E.copy(S); if (v === 'auto') delete n.settings.mat; else { const D = dortData(); n.settings.mat = Math.max(0, (D ? D.mat : 10000) + Number(v)); } commit(n, 'Matelas : ' + (n.settings.mat != null ? blE(n.settings.mat) : 'le conseil')); return true; },
  dortRes: v => { S.settings.resM = Number(v) === 6 ? 6 : 3; save(); },
  dortWake: () => { const D = dortData(); if (!D || !D.amt || !D.acc || !D.from) return; ui.form = Object.assign(nf(), { from: 'cc:' + D.from.id, to: 's:' + D.acc.id, amount: plain(D.amt), date: E.iso(T()), lab: 'L\'argent qui dort', rule: false, seen: false, wake: true, wr: D.best.r }); ui.sheet = 'move'; },
  dortNo: v => { S.wakeNo = Object.assign({}, S.wakeNo, { [v]: true }); save(); }
});
