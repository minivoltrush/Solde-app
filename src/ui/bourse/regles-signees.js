/* Bourse · « Mes règles signées » (option) : règles d'investisseur, signature au doigt, rappel à chaque ordre.
   Dépend de : lineEur, E.position, fx.
   Règle : un ordre qui enfreint une règle est montré avec la signature, jamais bloqué. */
document.addEventListener('pointerdown', ev => { const c = ev.target.id === 'sigpad' ? ev.target : null; if (!c) return; ev.preventDefault(); const r = c.getBoundingClientRect(), d = window.devicePixelRatio || 1; if (c.width !== Math.round(r.width * d)) { c.width = Math.round(r.width * d); c.height = Math.round(r.height * d); } const g = c.getContext('2d'); g.lineWidth = 2.6 * d; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#1E2A5A'; g.beginPath(); g.moveTo((ev.clientX - r.left) * d, (ev.clientY - r.top) * d); sigDraw = { c, g, r, d }; c.dataset.ink = '1'; });
document.addEventListener('pointermove', ev => { if (!sigDraw) return; const { g, r, d } = sigDraw; g.lineTo((ev.clientX - r.left) * d, (ev.clientY - r.top) * d); g.stroke(); });
['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, () => { sigDraw = null; }));
const RULE_KINDS = { maxw: ['Aucune ligne au-dessus de', '% du portefeuille'], maxo: ['Pas d\'ordre de plus de', '€'], free: ['', ''] };
function rulesPage() {
  const R = S.rules || [];
  return `<div class="mut">Des règles que vous vous fixez à froid. Quand un ordre en enfreint une, l'app vous le rappelle avec votre signature.</div>
<div>${R.map((r, k) => `<div class="row" style="min-height:52px;gap:10px"><span class="num" style="font-size:20px;width:22px">${k + 1}</span><span class="grow">${esc(ruleText(r))}${r.kind !== 'free' ? '<span class="sub">vérifiée à chaque ordre</span>' : '<span class="sub">rappelée à chaque ordre</span>'}</span><button class="link" data-a="delRule2" data-v="${k}" aria-label="Retirer" style="text-decoration:none;font-size:20px">×</button></div>`).join('') || '<div class="mut">Aucune règle pour l\'instant.</div>'}</div>
<h2 style="margin-top:8px">Ajouter</h2><div class="segs">${[['maxw', 'Poids max'], ['maxo', 'Ordre max'], ['free', 'Règle libre']].map(([k, l]) => `<button class="seg${(ui.form.rk || 'maxw') === k ? ' on' : ''}" data-a="formSet" data-k="rk" data-v="${k}">${l}</button>`).join('')}</div>
${(ui.form.rk || 'maxw') === 'free' ? `<label class="lab" for="r-txt">Ma règle<input id="r-txt" class="in" data-in="form" data-v="rtxt" value="${esc(ui.form.rtxt || '')}" placeholder="Jamais d'achat sous le coup de l'émotion" style="text-align:left"></label>` : `<label class="lab" for="r-val">${RULE_KINDS[ui.form.rk || 'maxw'][0]} (${RULE_KINDS[ui.form.rk || 'maxw'][1]})<input id="r-val" class="in" inputmode="decimal" data-in="form" data-v="rval" value="${esc(ui.form.rval || '')}" placeholder="${(ui.form.rk || 'maxw') === 'maxw' ? '50' : '500'}"></label>`}
<button class="btn" data-a="addRule2" style="align-self:flex-start">Ajouter la règle</button>
<h2 style="margin-top:12px">Signature</h2><div class="mut" style="font-size:13px">${S.ruleSig ? 'Vos règles sont signées. Une nouvelle règle annule la signature : signez à nouveau.' : 'Signez du doigt dans le cadre.'}</div>
<div style="position:relative;border:1.5px solid #101114;border-radius:14px;background:#fff;height:150px;overflow:hidden">${S.ruleSig ? `<img src="${S.ruleSig}" alt="Votre signature" style="width:100%;height:100%;object-fit:contain">` : '<canvas id="sigpad" style="width:100%;height:100%;touch-action:none;display:block"></canvas><span class="mut" style="position:absolute;left:12px;bottom:8px;font-size:12px;pointer-events:none">Lu et approuvé</span>'}</div>
<div style="display:flex;gap:8px">${S.ruleSig ? '<button class="btn" data-a="sigClear">Signer à nouveau</button>' : '<button class="btn" data-a="sigClear">Effacer</button><button class="btn pri" data-a="sigSave">Signer</button>'}</div>`;
}
function ruleText(r) { return r.kind === 'free' ? r.text : RULE_KINDS[r.kind][0] + ' ' + num(r.v, 0) + ' ' + RULE_KINDS[r.kind][1]; }
/* Vérifie un ordre en préparation : renvoie les règles enfreintes */
function ruleBreaks(h, side, qty, price) {
  if (!S.settings.rulesOn || !(S.rules || []).length || !h) return [];
  const q = S.invest.cache[h.sym], fk = q ? fx(q.cur) || 1 : 1, px = price || (q ? q.price : 0), amt = qty * px * fk, out = [];
  let tot = 0, mine = 0; S.invest.holdings.forEach(x => { if (x.avId) return; const L = lineEur(x, S.invest.cache[x.sym]); if (L && E.position(x, T()).qty > 0) { tot += L.ve; if (x === h) mine += L.ve; } });
  const d = side === 'sell' ? -amt : amt, w = tot + d > 0 ? (mine + d) / (tot + d) * 100 : 0;
  (S.rules || []).forEach(r => { if (r.kind === 'maxw' && side === 'buy' && w > r.v) out.push({ r, why: shortName(h) + ' passerait à ' + num(w, 0) + ' %' }); if (r.kind === 'maxo' && amt > r.v) out.push({ r, why: 'cet ordre fait ' + fmt(Math.round(amt * 100)) }); });
  return out;
}
function ruleWarnHTML() {
  const f = ui.form, h = f.hk != null ? S.invest.holdings[f.hk] : null; if (!h || !S.settings.rulesOn) return '';
  const B = ruleBreaks(h, f.side, dec(f.qty || '') || 0, dec(f.price || '') || 0), free = (S.rules || []).filter(r => r.kind === 'free');
  if (!B.length) return free.length ? `<div class="mut" style="font-size:12.5px;border-left:3px solid #101114;padding-left:8px">Vos règles : ${free.map(r => esc(r.text)).join(' · ')}</div>` : '';
  return `<div style="border:1.5px solid #C8261B;border-radius:14px;padding:10px 12px;background:#FFF6F5"><div style="font-weight:700;color:#C8261B">Cet ordre enfreint ${B.length > 1 ? 'vos règles' : 'votre règle'}</div>${B.map(b => `<div style="margin-top:4px">« ${esc(ruleText(b.r))} »<span class="sub">${esc(b.why)}</span></div>`).join('')}${free.map(r => `<div style="margin-top:4px">« ${esc(r.text)} »</div>`).join('')}${S.ruleSig ? `<img src="${S.ruleSig}" alt="Votre signature" style="display:block;height:54px;margin-top:6px;opacity:.85">` : ''}<div class="mut" style="font-size:12px;margin-top:2px">Signé de votre main. Vous pouvez quand même enregistrer.</div></div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  addRule2: () => { const f = ui.form, k = f.rk || 'maxw', n = E.copy(S); n.rules = n.rules || []; if (k === 'free') { const t = String(f.rtxt || '').trim(); if (!t) { ui.flash = 'Écrivez votre règle'; return; } n.rules.push({ kind: 'free', text: t.slice(0, 120) }); } else { const v = dec(f.rval || ''); if (!(v > 0)) { ui.flash = 'Indiquez une valeur'; return; } n.rules.push({ kind: k, v }); } delete n.ruleSig; f.rtxt = ''; f.rval = ''; prev = S; S = n; save(); ui.flash = 'Règle ajoutée : signez à nouveau'; },
  delRule2: v => { const n = E.copy(S); n.rules.splice(Number(v), 1); delete n.ruleSig; prev = S; S = n; save(); },
  sigClear: () => { delete S.ruleSig; save(); },
  sigSave: () => { const c = document.getElementById('sigpad'); if (!c || !c.dataset.ink) { ui.flash = 'Signez dans le cadre'; return; } S.ruleSig = c.toDataURL('image/png'); save(); ui.flash = 'Règles signées'; }
});
