/* Prévisionnel · les dessins d'un projet : la barre de son budget (trStack) et ses jours (trDays), sur sa page, dans le panneau « Sur mesure » et sur
   la feuille d'une dépense.
   Dépend de : E.tripRun (calc/engine.js), scrubWrap (socle/graphe-doigt.js), blE, blD (solde/bilan.js), dmw (solde/quotidien.js).
   Règle : partout les mêmes couleurs. Ardoise, la vie (le bleu est celui des bandeaux) ; bleu clair, ce qui est noté ; hachures, la vie à venir ; gris, ce qui est libre ; rouge, ce qui
   dépasse. Une dépense notée n'est jamais en rouge : c'est la vie de ce jour-là qui dépasse. */
const TR_BL = '#2236D9', TR_LT = '#A9B3F3', TR_KO = '#C8261B', TR_VIE = '#575A63';
/* « 140 € » ou « 11,67 € » : sans centimes quand ils sont nuls */
const trE = v => blD(v).replace(/,00(\s?€)$/, '$1');
/* le nom des dépenses notées d'un projet : le leur s'il n'y en a qu'un, sinon un mot pour toutes */
const trName = (st, tr, f) => { const L = [...new Set(st.extras.filter(e => e.trip === tr.id && e.amount < 0 && (!f || f(e))).map(e => e.label))]; return L.length === 1 && L[0].length <= 24 ? L[0] : 'Dépenses notées'; };
const trLgd = L => `<div class="tr-lgd">${L.filter(Boolean).map(([k, t]) => `<span><i class="${k}"></i>${t}</span>`).join('')}</div>`;
/* la barre du budget et sa légende. Ce qui dépasse le budget est en rouge, au bout. R : E.tripRun */
function trStack(tr, R) {
  const miss = Math.max(0, -R.free), life = R.lived + R.est, out = Math.max(0, R.out), tot = Math.max(1, out + life + R.next + Math.max(0, R.free)); let cut = miss;
  const G = [['h', R.next], ['v', life], ['n', out]].map(([k, v]) => { const c = Math.min(v, cut); cut -= c; return [k, v - c]; }).reverse().concat([['o', miss]]).filter(x => x[1] > 0);
  const L = [out > 0 && ['n', esc(trName(S, tr)) + ' ' + trE(out)], life > 0 && ['v', 'Vie ' + trE(life)], R.next > 0 && ['h', 'Vie à venir ' + trE(R.next)], R.free > 0 && ['f', (R.keep ? 'Marge ' : 'Libre ') + trE(R.free)], miss > 0 && ['o', (R.rest < 0 && !R.next ? 'En trop ' : 'Il manque ') + trE(miss)]];
  return `<div class="tr-stk" aria-hidden="true">${G.map(([k, v]) => `<i class="${k}" style="width:${(v / tot * 100).toFixed(2)}%"></i>`).join('')}</div>${trLgd(L)}`;
}
/* les jours, un par colonne : [{ i, share : part des dépenses réparties, noted : noté ce jour-là, life : vécu, plan : prévu (aujourd'hui avec ce qui
   est gardé des jours d'avant), fut : pas encore vécu,
   gone : passé, son reste reporté plus loin, sans case « prévu » }] */
function trData(R, t) {
  const n = R.days.length, share = Math.max(0, R.by.split) / n;
  return R.days.map(d => ({ i: d.i, on: d.on, share, noted: Math.max(0, d.noted), life: d.life, plan: d.on ? d.had != null ? d.had : d.plan : 0, fut: d.i > t || d.est > 0, est: d.est, gone: R.carry && d.i < t && !(d.est > 0) }));
}
/* les jours déjà pris par un autre projet, en même temps que celui-ci : une phrase, vide sans */
function trShared(st, R) {
  const L = R.life === 'hab' ? [] : R.days.filter(d => !d.on); if (!L.length) return ''; const nm = [...new Set(L.map(d => E.tripAt(st, d.i)))].map(tr => tripIco(tr) + ' ' + esc(tr.name)).join(', ');
  return `<div class="mut tr-est">${L.length > 1 ? days(L.length) + ' comptent' : 'Le ' + dm(L[0].i) + ' compte'} déjà dans ${nm}.</div>`;
}
/* o.full : l'aperçu, les jours à venir pleins, au montant prévu ; o.t : aujourd'hui, en gras ; o.lab : les numéros des jours ; o.id : lecture au doigt ; o.pick : action au toucher d'un jour */
function trDays(D, o) {
  const N = D.length, W = 354, H = o.h || 96, bw = W / N, ww = Math.min(bw * .72, 34), many = N > 45, live = d => o.full && (d.fut || d.i >= o.t) ? Math.max(d.life, d.plan - d.noted) : d.life;
  const mx = Math.max(1, ...D.map(d => d.share + Math.max(d.gone ? 0 : d.plan, d.noted + live(d)))) * 1.12, y = v => v / mx * H, step = Math.ceil(N / 12), nk = D.findIndex(d => d.i === o.t);
  const s = D.map((d, k) => {
    const x = (k + .5) * bw - ww / 2; let b = H, g = ''; const bar = (v, c) => { if (!(v > 0)) return; const h = y(v); b -= h; g += `<rect x="${x.toFixed(1)}" y="${b.toFixed(1)}" width="${ww.toFixed(1)}" height="${h.toFixed(1)}" fill="${c}"/>`; };
    bar(d.share, TR_LT);
    if (!o.full && !d.gone && d.plan > 0) { const h = y(d.plan); g += many ? `<rect x="${x.toFixed(1)}" y="${(b - h).toFixed(1)}" width="${ww.toFixed(1)}" height="${h.toFixed(1)}" fill="#ECEDF1"/>` : `<rect x="${(x + .6).toFixed(1)}" y="${(b - h + .6).toFixed(1)}" width="${(ww - 1.2).toFixed(1)}" height="${Math.max(.1, h - .6).toFixed(1)}" rx="2.5" fill="none" stroke="#B9BBC2" stroke-width="1.1"${d.fut ? ' stroke-dasharray="2.6 2.2"' : ''}/>`; }
    if (d.share && d.noted) b -= .9; bar(d.noted, TR_LT);
    const v = live(d), ok = o.full ? v : Math.min(v, Math.max(0, d.plan - d.noted)); bar(ok, TR_VIE); bar(v - ok, TR_KO);
    if (o.lab && (k === nk || k % step === 0 && (nk < 0 || Math.abs(k - nk) * bw > 15))) g += `<text x="${Math.max(6, Math.min(W - 6, x + ww / 2)).toFixed(1)}" y="${H + 13}" font-size="10" text-anchor="middle" fill="${k === nk ? '#101114' : '#8A8D96'}" font-weight="${k === nk ? 700 : 400}">${E.parts(d.i).d}</text>`;
    if (o.pick) g += `<rect x="${(k * bw).toFixed(1)}" y="0" width="${bw.toFixed(1)}" height="${H}" fill="transparent" data-a="${o.pick}" data-v="${d.i}"/>`;
    return g;
  }).join('');
  const svg = `<svg viewBox="0 0 ${W} ${H + (o.lab ? 16 : 0)}" style="width:100%;display:block" role="img" aria-label="Dépenses jour par jour">${s}</svg>`;
  if (!o.id) return svg;
  return scrubWrap(o.id, svg, D.map(d => ({ t: d.i, v: d.life })), { fx: k => (k + .5) / N, tip: (p, k) => trTip(D[k]) });
}
/* la bulle d'un jour : ce qui est sorti sur ce qui était prévu, et la part des dépenses réparties */
const trTip = d => { const v = d.noted + d.life; return `<strong>${trE(d.fut && !v ? d.plan : v)}</strong> <span style="opacity:.7">${d.fut && !v ? 'prévus' : d.plan ? 'sur ' + trE(d.plan) : ''}</span><br><span style="opacity:.75">${dmw(d.i)}${d.share ? ' · et ' + trE(Math.round(d.share)) + ' de part' : ''}</span>`; };
