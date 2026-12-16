/* Épargne · reprise de l'historique d'un livret par relevés (BETA) : assistant date par date.
   Dépend de : banques, livrets. */
function wizDates(f, a) {
  const t = T(), y = E.parts(t).y, y0 = f.from === 'prev' ? y - 1 : y, out = [];
  if (f.freq === 'y') { for (let k = y0; k <= y; k++) out.push(E.monthDay(k, 0, 1)); }
  else { const step = f.freq === 'q' ? 3 : 1; for (let k = y0 * 12; k <= E.mkey(t); k += step) { const i = E.monthDay(Math.floor(k / 12), k % 12, 1); if (i <= t) out.push(i - 1 >= E.monthDay(y0, 0, 1) - 1 ? i - 1 : i); } }
  out.push(t);
  return [...new Set(out)].filter(i => i <= t).sort((p, q) => p - q);
}
function wizHTML() {
  const W = ui.wiz; if (!W) return '';
  const a = S.savings[W.k]; if (!a) { ui.wiz = null; return ''; }
  const x = accInfo(a), ds = W.dates, val = i => parse(W.vals[E.iso(i)] || ''), filled = ds.filter(i => val(i) >= 0);
  const opt = (k, v, l, sub) => `<button data-a="wizSet" data-k="${k}" data-v="${v}" aria-pressed="${W[k] === v}" class="wz-opt${W[k] === v ? ' on' : ''}"><span>${l}</span><span class="sub">${sub}</span></button>`;
  /* frise des dates : trait plein = saisi, cercle = passé, bleu = en cours */
  const rail = `<div class="wz-rail" aria-hidden="true">${ds.map((i, n) => `<span class="${W.step === 'ask' && n === W.i ? 'cur' : val(i) >= 0 ? 'ok' : n < W.i || W.step === 'done' ? 'skip' : ''}"></span>`).join('')}</div><div class="wz-railt mut"><span>${dm(ds[0])} ${E.parts(ds[0]).y}</span><span>${dm(ds[ds.length - 1])}</span></div>`;
  let body = '';
  if (W.step === 'intro') body = `<h1 style="margin:6px 0 6px">Reprendre le passé</h1><p class="mut" style="margin:0 0 4px;font-size:14.5px;line-height:1.45">Une date à la fois, recopiez le solde lu sur un relevé de ${esc(x.label)}. Passez celles que vous n'avez pas : l'app relie les relevés entre eux.</p>
<h2 style="margin-top:18px">Rythme</h2><div class="wz-opts">${opt('freq', 'm', 'Fin de mois', 'le plus précis')}${opt('freq', 'q', 'Trimestre', '31 mars, 30 juin…')}${opt('freq', 'y', '1er janvier', 'un par an')}</div>
<h2 style="margin-top:16px">Depuis</h2><div class="wz-opts">${opt('from', 'cur', 'Janvier ' + YEAR(), 'cette année')}${opt('from', 'prev', 'Janvier ' + (YEAR() - 1), 'deux ans')}</div>
<div class="wz-foot"><button class="btn pri wz-wide" data-a="wizStart">Commencer · ${ds.length} dates</button></div>`;
  else if (W.step === 'ask') { const i = ds[W.i], p = E.parts(i), key = E.iso(i), est = a.start && i >= a.start.i && !W.fresh ? E.savingAt(a, i, x.list) : null;
    body = `${rail}<div class="wz-q"><div class="wz-leaf" aria-hidden="true"><span>${MOIS[p.m].replace('.', '')}</span><b>${p.d}</b><span>${p.y}</span></div><div><div class="mut" style="font-size:12.5px">Relevé ${W.i + 1} sur ${ds.length}</div><div style="font-size:21px;font-weight:700;line-height:1.15;margin-top:2px">Solde ${i === T() ? 'aujourd\'hui' : 'au ' + dm(i) + ' ' + p.y}</div>${est !== null ? `<div class="mut" style="font-size:13px;margin-top:4px">Estimé à cette date : ${money(est)}</div>` : ''}</div></div>
<label class="amount" for="wz-in" style="margin-top:22px;flex:none"><input id="wz-in" inputmode="decimal" enterkeyhint="next" placeholder="0,00" value="${esc(W.vals[key] || '')}" data-in="wizv" data-v="${key}" autocomplete="off" style="flex:1;min-width:0;border:0;background:none;font:750 64px Archivo,sans-serif;font-stretch:66%;font-variant-numeric:tabular-nums;outline:none;padding:0;color:#101114"><span class="num" style="font-size:30px">€</span></label>
<div class="wz-foot" style="display:flex;gap:8px"><button class="btn" data-a="wizPrev" aria-label="Précédent" style="min-width:48px">‹</button><button class="btn" data-a="wizSkip" style="flex:1">Je ne l'ai pas</button><button class="btn pri" data-a="wizNext" style="flex:1.2">${W.i < ds.length - 1 ? 'Suivant' : 'Terminer'}</button></div>`; }
  else { const pts = ds.map(i => [i, val(i)]).filter(q => q[1] >= 0), Wd = 340, Hd = 90, vmax = Math.max(1, ...pts.map(q => q[1])), X = i => (i - ds[0]) / ((ds[ds.length - 1] - ds[0]) || 1) * Wd, Y = v => Hd - 6 - v / vmax * (Hd - 16);
    body = `<h1 style="margin:6px 0 2px">${filled.length ? filled.length + ' relevé' + (filled.length > 1 ? 's' : '') : 'Aucun relevé'}</h1><div class="mut" style="font-size:13.5px">${esc(x.label)}${a.bank ? ' · ' + esc(a.bank) : ''}</div>
${pts.length > 1 ? `<svg viewBox="0 0 ${Wd} ${Hd}" style="width:100%;height:${Hd}px;display:block;margin-top:12px" role="img" aria-label="Soldes saisis"><path d="M${pts.map(q => X(q[0]).toFixed(1) + ' ' + Y(q[1]).toFixed(1)).join('L')}V${Hd}H${X(pts[0][0]).toFixed(1)}Z" fill="#2236D9" fill-opacity=".1"/><path d="M${pts.map(q => X(q[0]).toFixed(1) + ' ' + Y(q[1]).toFixed(1)).join('L')}" fill="none" stroke="#2236D9" stroke-width="2"/>${pts.map(q => `<circle cx="${X(q[0]).toFixed(1)}" cy="${Y(q[1]).toFixed(1)}" r="3.5" fill="#fff" stroke="#2236D9" stroke-width="2"/>`).join('')}</svg>` : ''}
<div class="wz-ledger">${ds.map((i, n) => `<button data-a="wizGo" data-v="${n}"><span>${dm(i)} ${E.parts(i).y}</span><i></i><span class="${val(i) >= 0 ? '' : 'mut'}">${val(i) >= 0 ? money(val(i)) : 'non connu'}</span></button>`).join('')}</div>
<div class="wz-foot" style="display:flex;gap:8px"><button class="btn" data-a="wizGo" data-v="${ds.length - 1}">‹ Revoir</button><button class="btn pri" style="flex:1" data-a="wizSave" ${filled.length ? '' : 'disabled'}>Enregistrer</button></div>`; }
  return `<div id="wiz" style="${ui.wizSeen ? 'animation:none' : ''}" role="dialog" aria-modal="true" aria-label="Reprendre le passé"><div style="display:flex;justify-content:space-between;align-items:center;min-height:40px"><span class="mut" style="font-size:13px;display:flex;align-items:center;gap:8px">${bankBadge(a.bank, 22)}${esc(x.label)}</span><button class="link" data-a="wizClose">Fermer</button></div><div class="wz-body">${body}</div></div>`;
}

function openWizard(k, fresh) {
  const a = S.savings[k], W = { k, fresh, step: 'intro', freq: 'm', from: 'cur', i: 0, vals: {} };
  (a.ops || []).filter(o => o.bal != null).forEach(o => { W.vals[E.iso(o.i)] = plain(o.bal); });
  W.dates = wizDates(W, a); ui.wiz = W;
}
function focusWiz() { setTimeout(() => { const el = document.getElementById('wz-in'); if (el) el.focus(); }, 60); }
/* actions de cet écran (data-a) */
Object.assign(A, {
  openWiz: () => { openWizard(ui.sk, false); },
  wizSet: (v, el) => { ui.wiz[el.dataset.k] = v; ui.wiz.dates = wizDates(ui.wiz, S.savings[ui.wiz.k]); },
  wizStart: () => { ui.wiz.step = 'ask'; ui.wiz.i = 0; focusWiz(); },
  wizNext: () => { const W = ui.wiz, v = W.vals[E.iso(W.dates[W.i])]; if (v && !(parse(v) >= 0)) return; if (W.i < W.dates.length - 1) { W.i++; focusWiz(); } else W.step = 'done'; },
  wizSkip: () => { const W = ui.wiz; delete W.vals[E.iso(W.dates[W.i])]; if (W.i < W.dates.length - 1) { W.i++; focusWiz(); } else W.step = 'done'; },
  wizPrev: () => { const W = ui.wiz; if (W.i > 0) { W.i--; focusWiz(); } else W.step = 'intro'; },
  wizGo: v => { ui.wiz.step = 'ask'; ui.wiz.i = Number(v); focusWiz(); },
  wizClose: () => { ui.wiz = null; },
  wizSave: () => {
    const W = ui.wiz; ui.form = Object.assign(nf(), { fresh: W.fresh }); W.dates.forEach(i => { const v = W.vals[E.iso(i)]; if (v && String(v).trim()) ui.form['w' + E.iso(i)] = v; });
    ui.sk = W.k; ui.wiz = null; return A.saveWiz();
  },
  saveWiz: () => {
    const f = ui.form, n = E.copy(S), a = n.savings[ui.sk], got = [];
    Object.keys(f).filter(k => /^w\d{4}-/.test(k) && String(f[k]).trim() !== '').forEach(k => got.push([E.toDay(k.slice(1)), parse(f[k])]));
    if (f.extra && String(f.extrav || '').trim() !== '') got.push([E.toDay(f.extra), parse(f.extrav)]);
    if (got.some(g => !(g[1] >= 0))) { f.error = 'Un des soldes est invalide.'; return; }
    if (!got.length) { ui.sheet = 'sdetail'; return; }
    got.sort((p, q) => p[0] - q[0]); const cnt = got.length;
    const days = new Set(got.map(g => g[0])); a.ops = a.ops.filter(o => !(o.bal != null && days.has(o.i)));
    if (f.fresh || got[0][0] < a.start.i) { if (!f.fresh && a.start.v) a.ops.push({ id: 'o' + Date.now() + 's', i: a.start.i, bal: a.start.v, label: 'Ancien départ' }); const g = got.shift(); a.start = { i: g[0], v: g[1] }; }
    got.forEach((g, k) => a.ops.push({ id: 'o' + Date.now() + k, i: g[0], bal: g[1], label: '' }));
    a.ops.sort((p, q) => p.i - q.i); prev = S; S = n; save(); ui.sheet = 'sdetail'; ui.flash = cnt + ' relevé' + (cnt > 1 ? 's' : '') + ' enregistré' + (cnt > 1 ? 's' : '');
  }
});
