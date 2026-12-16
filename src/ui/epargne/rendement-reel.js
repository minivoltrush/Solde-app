/* Épargne · rendement réel : intérêts face à l'inflation (Insee).
   Dépend de : inflNow (socle/reseau.js). */
const INFL = 3.4;
function realMatch(rows, tot) {
  const inf = inflNow(), r = tot ? rows.reduce((a, x) => a + x.v * x.r, 0) / tot : 0, real = ((1 + r / 100) / (1 + inf / 100) - 1) * 100, gain = Math.round(tot * real / 100);
  const top = Math.max(r, inf) * 1.15 || 1, w = v => Math.max(0, v / top * 100).toFixed(2), up = real >= 0, col = up ? '#0F7A36' : '#C8261B';
  const bar = (lab, v, fill, gap) => `<div style="display:grid;grid-template-columns:72px 1fr 52px;align-items:center;gap:10px;min-height:30px"><span style="font-size:13px;color:#575A63">${lab}</span><span style="position:relative;height:10px;border-radius:5px;background:#EEEFF2"><span style="position:absolute;left:0;top:0;bottom:0;width:${w(v)}%;border-radius:5px;background:${fill}"></span>${gap ? `<span style="position:absolute;top:-3px;bottom:-3px;left:${w(gap[0])}%;width:${(w(gap[1]) - w(gap[0])).toFixed(2)}%;border-radius:3px;background:repeating-linear-gradient(135deg,${col} 0 2px,transparent 2px 5px);outline:1.5px solid ${col}"></span>` : ''}</span><span style="text-align:right;font-weight:700;font-variant-numeric:tabular-nums">${num(v)} %</span></div>`;
  const cell = (l, v, c) => `<div><div style="font-size:12px;color:#575A63">${l}</div><div class="num" style="font-size:24px${c ? ';color:' + c : ''}">${v}</div></div>`;
  return `<section style="border:1px solid #D9DBE1;border-radius:18px;padding:14px 16px">
<div style="display:flex;justify-content:space-between;align-items:baseline"><h2 style="margin:0">Rendement réel</h2><span class="mut" style="font-size:12px">taux actuels, sur 1 an</span></div>
<div style="display:flex;align-items:baseline;gap:10px;margin-top:4px"><span class="num" style="font-size:48px;white-space:nowrap;flex:none;color:${col}">${up ? '+' : '−'}${num(Math.abs(real))} %</span><span style="font-size:13px;color:#575A63">${up ? 'vos livrets battent l\'inflation' : 'l\'inflation dépasse vos livrets'}</span></div>
<div style="margin-top:6px">${bar('Livrets', r, '#2236D9', up ? null : [r, inf])}${bar('Inflation', inf, '#9A9CA3', up ? [inf, r] : null)}</div>
<div style="font-size:12px;color:#575A63;margin-top:2px">Zone hachurée : l'écart entre les deux.</div>
<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:12px;padding-top:12px;border-top:1px solid #E3E4E8">${cell('100 € placés', num(100 + r) + ' €')}${cell('Même panier', num(100 + inf) + ' €')}${cell('Pouvoir d\'achat', (up ? '+' : '−') + (S.settings.hidden ? '••' : num(Math.abs(gain) / 100, 0)) + ' €/an', col)}</div>
<div class="mut" style="font-size:11.5px;margin-top:8px">Sur ${money(tot)} d'épargne, taux pondérés par vos soldes. Inflation ${num(inf, 1)} % sur un an (${inflSrc()}), mise à jour automatiquement, modifiable dans Réglages, Affichage.</div></section>`;
}
