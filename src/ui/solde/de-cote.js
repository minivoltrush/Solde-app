/* Solde · mettre de côté : dans la zone bleue de l'accueil, ce qui peut partir sur un livret aujourd'hui, une fois, et la courbe jusqu'à
   la fin du cycle suivant, avant et après le virement. Les versements programmés (epargne/programme.js, réglés dans Réglages › Épargne programmée) sont
   déjà dans la courbe prévue : ce montant vient en plus, et la place du livret les compte. ± 50 € pour choisir, un verdict d'un mot, trois profils (prudent, équilibré, ambitieux), un toucher pour virer.
   Dépend de : E.aside, E.asideVerdict (calc/epargne.js), E.progPlans, E.progOcc (calc/programme.js), hSpread, hSleep, realPace (calc/history.js), E.matelas, bestLivret (epargne/projets.js),
   dtLiv, dtRate (epargne/dort.js), blE (solde/bilan.js), le virement (patrimoine/virements.js).
   Règles : le calcul fait foi, l'utilisateur choisit au plus d'un toucher ; rien quand la saisie est ancienne ou l'historique trop court ;
   « Pas ce mois » tait la carte jusqu'à la paie suivante (S.wakeNo, partagé avec « L'argent qui dort »). Fonction optionnelle « aside ». */
const AD_PROF = [['prudent', 'Prudent', 'Le matelas reste sur le compte, même si vous dépensez nettement plus que prévu.'], ['equi', 'Équilibré', 'La moitié du matelas reste, avec une dérive raisonnable.'], ['ambi', 'Ambitieux', 'Jusqu\'à presque 0 € au point bas : seule votre dérive habituelle est gardée.']];
/* le calcul et le livret. null : rien du tout (option coupée, montants masqués, aucun compte) ; { mini } : une ligne qui dit pourquoi
   la carte n'est pas là, et la ramène d'un toucher quand c'est possible ; sinon la carte, même à 0 € (un profil trop strict ne la cache pas). */
function asideData() {
  if (!featOn('aside') || S.settings.hidden) return null;
  const t = T(), lp = E.lastPay(S, t), from = S.banks.filter(b => !isWallet(b) && E.counted(b)).sort((a, b) => b.balance - a.balance)[0] || null; if (!from) return null;
  if (!(S.savings || []).length) return { mini: { txt: 'Ajoutez un livret pour y mettre de côté', a: 'tab', v: 'savings' } };
  if ((S.wakeNo || {})[lp]) return { mini: { txt: 'Masqué jusqu\'à la paie · Afficher', a: 'asideShow', v: lp } };
  const sl = hSleep(3), mat = S.settings.mat != null ? S.settings.mat : sl ? E.matelas(sl.shock) : 10000, pace = realPace();
  const o = { sp: hSpread(), mat, prof: S.settings.asideP || 'equi', pace: pace ? pace.v : null, n: (S.log || []).filter(l => !l.err && l.after != null && l.i > t - 90).length };
  const A0 = E.aside(S, t, o);
  if (A0.why === 'stale') return { mini: { txt: `Soldes saisis il y a ${days(t - S.anchor)} : mettez-les à jour pour le calculer`, a: 'openUpdate', v: '' } };
  if (A0.why) return { mini: { txt: `Encore ${3 - o.n} mise${3 - o.n > 1 ? 's' : ''} à jour avant un calcul fiable` } };
  const b0 = bestLivret(Math.max(A0.amt, 5000)), acc = b0 ? S.savings.find(a => a.id === b0.id) : null;
  if (!acc) return { mini: { txt: 'Vos livrets à plafond sont pleins', a: 'tab', v: 'savings' } };
  /* versements programmés vers ce livret d'ici la fin de l'horizon : leur place est déjà prise */
  const prog = E.progOcc(S, t, t, A0.to).filter(o => o.state === 'due' || o.state === 'next'), best = Object.assign({}, b0, { room: b0.room === Infinity ? Infinity : Math.max(0, b0.room - prog.filter(o => o.dest === b0.id).reduce((s, o) => s + o.a, 0)) });
  const A = E.aside(S, t, Object.assign({}, o, { room: best.room }));
  const max = Math.max(5000, Math.min(Math.floor((A.hard + 5000) / 5000) * 5000, best.room === Infinity ? Infinity : Math.floor(best.room / 5000) * 5000));
  const x = ui.asideAmt != null ? Math.max(0, Math.min(max, ui.asideAmt)) : A.amt;
  /* à 0 €, le profil le plus proche qui propose quelque chose */
  const alt = A.amt ? null : AD_PROF.map(p => p[0]).filter(k => k !== A.prof).map(k => ({ k, a: E.aside(S, t, Object.assign({}, o, { prof: k, room: best.room })).amt })).find(z => z.a > 0) || null;
  if (!A.amt && !alt && ui.asideAmt == null) return { mini: { txt: 'Compte trop juste ce cycle : rien à mettre de côté' } };
  return { A, x, max, best, acc, from, lp, mat, alt, qs: E.qStart(t), prog: prog.filter(o => o.i <= A.pay) };
}
/* la courbe : prévu (plein), après virement (tirets), « si ça dérape » (bande), le plancher du profil (hachures) ; tout l'horizon du
   calcul, quel que soit le profil : jusqu'à la veille de la paie d'après (fin du cycle suivant), le point bas marqué d'un point */
function adChart(D) {
  const A = D.A, x = D.x, end = A.to, P = A.pts, W = 320, H = 118;
  const top = Math.max(...P.map(p => p.v)) * 1.06 || 1, X = i => ((i - A.from) / Math.max(1, end + 1 - A.from) * W).toFixed(1), Y = v => (H - 2 - Math.max(0, Math.min(top, v)) / top * (H - 8)).toFixed(1);
  const step = f => P.map((p, k) => (k ? 'H' + X(p.i) + 'V' : 'M' + X(p.i) + ' ') + Y(f(p))).join('') + 'H' + W;
  const back = P.slice().reverse().map((p, k) => 'V' + Y(p.w - x) + 'H' + (k < P.length - 1 ? X(p.i) : X(P[0].i))).join('');
  const lw = P.find(p => p.i === A.lowI) || P[P.length - 1];
  return `<div class="ad-ch"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Solde prévu jusqu'au ${dm(end)}, avant et après un virement de ${blE(x)}">
<defs><pattern id="ad-h" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1.3" height="5" fill="#fff" fill-opacity=".55"/></pattern></defs>
${A.floor > 0 ? `<rect x="0" y="${Y(A.floor)}" width="${W}" height="${(H - 2 - Y(A.floor)).toFixed(1)}" fill="url(#ad-h)"/>` : ''}<line x1="0" x2="${W}" y1="${H - 2}" y2="${H - 2}" stroke="#fff" stroke-opacity=".5" vector-effect="non-scaling-stroke"/>
${A.pay <= end ? `<line x1="${X(A.pay)}" x2="${X(A.pay)}" y1="0" y2="${H - 2}" stroke="#fff" stroke-opacity=".45" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/>` : ''}<path d="${step(p => p.v - x)}${back}Z" fill="#fff" fill-opacity=".16"/>
<path d="${step(p => p.v)}" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
${x > 0 ? `<path d="${step(p => p.v - x)}" fill="none" stroke="#fff" stroke-width="1.8" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/>` : ''}</svg>
<i class="ad-pt" style="left:${(X(lw.i) / W * 100).toFixed(2)}%;top:${Y(lw.w - x)}px"></i>${A.floor > 0 ? `<span class="ad-fl" style="top:${(Number(Y(A.floor)) - 15).toFixed(1)}px">à garder · ${blE(A.floor)}</span>` : ''}${A.pay <= end ? `<span class="ad-pay" style="left:clamp(42px,${(X(A.pay) / W * 100).toFixed(2)}%,calc(100% - 42px))">paie · ${dm(A.pay)}</span>` : ''}</div>
<div class="ad-x"><span>Aujourd'hui</span><span>veille de paie · ${dm(end)}</span></div>`;
}
function asideHTML() {
  const D = asideData(); if (!D) return '';
  if (D.mini) { const m = D.mini, tag = m.a ? 'button' : 'div'; return `<${tag} class="ad ad-mini"${m.a ? ` data-a="${m.a}" data-v="${m.v}"` : ''}><span class="grow"><span class="mut">Mettre de côté</span><span class="ad-mt">${m.txt}</span></span>${m.a ? '<span aria-hidden="true">›</span>' : ''}</${tag}>`; }
  const A = D.A, x = D.x, v = E.asideVerdict(A, x), lw = A.pts.find(p => p.i === A.lowI), worst = lw.w - x, neg = A.pts.find(p => p.v - x < 0);
  const pl = k => AD_PROF.find(p => p[0] === k)[1];
  const verd = !A.amt && !x ? `Rien sans risque en ${pl(A.prof)}${D.alt ? ` · ${pl(D.alt.k)} : ${blE(D.alt.a)}` : ''}` : !x ? 'Rien de mis de côté' : v === 'ok' ? `Dans la marge · au pire ${blE(worst)} le ${dm(lw.i)}` : v === 'juste' ? `Juste · si ça dérape, ${worst < A.floor ? (A.floor ? 'sous le minimum à garder' : 'découvert possible') : 'peu de marge'}` : `Trop · découvert prévu le ${dm(neg ? neg.i : lw.i)}`;
  const pr = AD_PROF.find(p => p[0] === A.prof);
  return `<section class="ad" aria-label="Mettre de côté">
<div class="ad-h"><span class="mut">Mettre de côté</span><span class="mut">vers ${esc(dtLiv(D.acc))} · ${dtRate(D.best.r)} %</span></div>
<div class="ad-amt"><button class="ad-pm" data-a="asideStep" data-v="-5000" aria-label="50 € de moins">−</button><span class="num">${blE(x)}</span><button class="ad-pm" data-a="asideStep" data-v="5000" aria-label="50 € de plus">+</button></div>
<div class="ad-v ${x ? v : 'nul'}" role="status">${verd}</div>
${adChart(D)}
<div class="ad-k"><span><i class="l"></i>prévu</span><span><i class="d"></i>après virement</span><span><i class="b"></i>si ça dérape</span></div>
<div class="segs ad-p">${AD_PROF.map(([k, l]) => `<button class="seg${A.prof === k ? ' on' : ''}" data-a="asideProf" data-v="${k}" aria-pressed="${A.prof === k}">${l}</button>`).join('')}</div>
<div class="mut ad-s">${pr[2]}${A.conf === 'low' ? ' Estimation prudente : encore peu d\'historique, montant réduit de moitié.' : ''}</div>
<div class="mut ad-s">${blDot(`Virez d'ici le ${dm(D.qs - 1)} : intérêts dès le ${dm(D.qs)}`)}</div>
${D.prog.length ? `<div class="mut ad-s">${blDot(`Déjà programmés d'ici la paie, et comptés : ${D.prog.map(o => blE(o.a) + ' vers ' + esc(pgName(o.dest)) + ' le ' + dm(o.i)).join(', ')}`)}</div>` : ''}
<div class="ad-b"><button class="btn pri" data-a="asideGo"${x ? '' : ' aria-disabled="true"'}>Préparer le virement</button><button class="link" data-a="asideNo" data-v="${D.lp}">Pas ce mois</button></div>
${featOn('prog') ? `<button class="link ad-pg" data-a="progNew" data-k="${esc(D.acc.id)}">Chaque mois plutôt ? Programmer un versement ›</button>` : ''}
</section>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  asideStep: v => { const D = asideData(); if (!D) return; ui.asideAmt = Math.max(0, Math.min(D.max, D.x + Number(v))); },
  asideProf: v => { S.settings.asideP = AD_PROF.some(p => p[0] === v) ? v : 'equi'; ui.asideAmt = null; save(); },
  asideGo: () => { const D = asideData(); if (!D || !D.x) return; ui.form = Object.assign(nf(), { from: 'cc:' + D.from.id, to: 's:' + D.acc.id, amount: plain(D.x), date: E.iso(T()), lab: 'Mis de côté', rule: false, seen: false, wake: true, wr: D.best.r }); ui.asideAmt = null; ui.sheet = 'move'; },
  asideShow: v => { const w = Object.assign({}, S.wakeNo); delete w[v]; S.wakeNo = w; ui.asideAmt = null; save(); },
  asideNo: v => { S.wakeNo = Object.assign({}, S.wakeNo, { [v]: true }); ui.asideAmt = null; save(); }
});
