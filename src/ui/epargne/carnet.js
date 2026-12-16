/* Épargne · « Livret à tampons » (option) : le livret présenté comme un carnet d'épargne d'autrefois.
   Dépend de : E.savingAt, E.interest. */
function passbook(a, x) {
  const y = YEAR(), d0 = E.monthDay(y - 1, 0, 1), t = T(), start = a.start ? a.start.i : t;
  const rows = x.list.filter(o => o.i >= Math.max(d0, start) && o.i <= t).map(o => ({ i: o.i, l: o.label || (o.bal != null ? 'Relevé' : o.amount > 0 ? 'Versement' : 'Retrait'), m: o.bal != null ? null : o.amount, b: E.savingAt(a, o.i, x.list) }));
  if (start >= d0 && start <= t) rows.unshift({ i: start, l: 'Ouverture', m: a.start.v, b: a.start.v });
  else rows.unshift({ i: d0, l: 'Solde reporté', m: null, b: E.savingAt(a, d0 - 1, x.list) });
  let stamp = null; if (start < E.monthDay(y - 1, 11, 31)) { const it = E.interest(a, y - 1, E.monthDay(y - 1, 11, 31), x.list); if (it.total > 0) { stamp = it.total; rows.push({ i: E.monthDay(y - 1, 11, 31), l: 'Intérêts ' + (y - 1), m: it.total, b: null, stamp: true }); } }
  rows.sort((p, q) => p.i - q.i); const shown = rows.slice(-24);
  const line = 30, red = '#C8261B';
  return `<section style="margin-top:4px"><h2>Carnet</h2><div style="position:relative;background:#FBF8EF;border:1px solid #E6DFC8;border-radius:6px;padding:8px 10px 10px 34px;background-image:linear-gradient(90deg,transparent 26px,#E9A9A4 26px,#E9A9A4 27px,transparent 27px),repeating-linear-gradient(180deg,transparent 0,transparent ${line - 1}px,#C9D3F0 ${line - 1}px,#C9D3F0 ${line}px);background-position:0 0,0 8px;font:500 13px/30px 'Courier New',monospace;color:#1E2A5A;overflow:hidden">
<div style="display:flex;gap:6px;font:700 10.5px/30px Archivo,sans-serif;letter-spacing:.08em;color:#6B6F86;text-transform:uppercase"><span style="width:70px">Date</span><span style="flex:1">Opération</span><span style="width:76px;text-align:right">Mouvement</span><span style="width:76px;text-align:right">Solde</span></div>
${shown.map(r => `<div style="display:flex;gap:6px;height:30px;white-space:nowrap${r.stamp ? ';color:' + red : ''}"><span style="width:70px">${String(E.parts(r.i).d).padStart(2, '0')}/${String(E.parts(r.i).m + 1).padStart(2, '0')}/${String(E.parts(r.i).y).slice(2)}</span><span style="flex:1;overflow:hidden;text-overflow:ellipsis">${esc(r.l)}</span><span style="width:76px;text-align:right">${r.m == null ? '' : (r.m >= 0 ? '+' : '−') + num(Math.abs(r.m) / 100)}</span><span style="width:76px;text-align:right">${r.b == null ? '' : num(r.b / 100)}</span></div>`).join('')}
${stamp ? `<div aria-hidden="true" style="position:absolute;right:14px;top:${Math.min(60 + shown.findIndex(r => r.stamp) * line, 9999)}px;transform:rotate(-9deg);border:2.5px solid ${red};outline:1.5px solid ${red};outline-offset:2px;border-radius:8px;padding:2px 10px;color:${red};font:800 12px/1.25 Archivo,sans-serif;letter-spacing:.06em;text-align:center;opacity:.82;mix-blend-mode:multiply;background:rgba(251,248,239,.6)">INTÉRÊTS VERSÉS<br>31 DÉC. ${y - 1}<br><span style="font-size:15px">+${num(stamp / 100)} €</span></div>` : ''}
</div><div class="mut" style="font-size:12px;margin-top:4px">Les intérêts ${y} seront tamponnés au 31 décembre.</div></section>`;
}
