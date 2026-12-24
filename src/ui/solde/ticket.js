/* Solde · ticket du dimanche : la semaine résumée façon ticket de caisse.
   Dépend de : E.ops, weekStat, E.summary ; avec la carte à débit différé, les achats notés à la place des soldes saisis (carte/carte.js). */
function isoWeek(i) { const d = new Date(i * 864e5), w = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - w + 3); const f = new Date(Date.UTC(d.getUTCFullYear(), 0, 4)); return 1 + Math.round(((d - f) / 864e5 - 3 + (f.getUTCDay() + 6) % 7) / 7); }
function recap() {
  const t = T(), we = t - (t + 4) % 7, ws = we - 6, s = E.summary(S, t), wk = isoWeek(we);
  const past = E.ops(S, ws - 1, we, true).filter(e => e.kind !== 'voyage'), spend = past.filter(e => e.kind === 'exceptionnel' && e.amount < 0), fixed = past.filter(e => e.kind !== 'exceptionnel');
  const next = E.ops(S, we, we + 7).filter(e => E.tripOpens(S, e)).filter(e => e.kind !== 'exceptionnel' || e.i > t);
  const mono = "font-family:ui-monospace,'Roboto Mono',Menlo,monospace";
  const L = (a, b, bold) => `<div style="display:flex;justify-content:space-between;gap:8px${bold ? ';font-weight:700' : ''}"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${a}</span><span style="white-space:nowrap">${b}</span></div>`;
  const dash = '<div style="border-top:1.5px dashed #9A9CA3;margin:10px 0"></div>', cap = x => `<div style="color:#575A63;font-size:11px">${x}</div>`;
  const amt = c => S.settings.hidden ? '••••' : (c < 0 ? '−' : '+') + plain(Math.abs(c));
  const sec = [];
  if (S.settings.recapSpend) {
    const tot = spend.reduce((a, e) => a + e.amount, 0), per = [0, 1, 2, 3, 4, 5, 6].map(k => -spend.filter(e => e.i === ws + k).reduce((a, e) => a + e.amount, 0)), mx = Math.max(1, ...per), top = per.indexOf(Math.max(...per));
    sec.push(cap('DÉPENSES EXCEPTIONNELLES') + (spend.length ? spend.map(e => L(esc(e.label), amt(e.amount))).join('') : '<div>aucune</div>') + L('SOUS-TOTAL', money(tot), true)
      + (spend.length ? `<div style="display:flex;gap:2px;font-size:10.5px;color:#575A63;margin-top:8px">${'LMMJVSD'.split('').map((d, k) => `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:3px"><div style="height:40px;display:flex;align-items:flex-end"><div style="width:13px;height:${Math.max(2, per[k] / mx * 40).toFixed(0)}px;background:${k === top && per[k] ? '#C8261B' : '#101114'}"></div></div>${d}</div>`).join('')}</div><div style="text-align:center;font-size:11px;color:#575A63">jour le plus cher : ${['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'][top]}</div>` : ''));
  }
  sec.push(cap('PASSÉ CETTE SEMAINE') + (fixed.length ? fixed.map(e => L(esc(e.label.replace(' (date supposée)', '')), amt(e.amount) + ' ✓')).join('') : '<div>rien de prévu</div>'));
  const h0 = S.history.filter(h => h.i < ws).pop(), h1 = S.history.filter(h => h.i <= we).pop();
  if (s.card) { const B = S.card.ops.filter(o => !o.init && !o.c && o.i >= ws && o.i <= we), n = B.filter(o => !o.fix).length, p = cdWait().pop();
    sec.push(cap('ACHATS PAR CARTE') + L(n ? cdN(n) + ' cette semaine' : 'aucun cette semaine', B.length ? amt(-B.reduce((x, o) => x + o.a, 0)) : '') + L('à débiter le ' + dm(p.d), money(p.a), true));
  } else if (h1 && h1.i >= ws) sec.push(cap('SOLDES SAISIS') + (h0 ? L('le ' + dm(h0.i), money(h0.v)) : '') + L('le ' + dm(h1.i), money(h1.v), true) + (h0 ? L('écart', `<span style="color:${h1.v >= h0.v ? '#0F7A36' : '#C8261B'}">${signed(h1.v - h0.v)}</span>`) : ''));
  const X = ravNow(s), qOn = X.parts.q.on, ref = S.daily.on ? E.dayMean(S, s).a : 1300, diff = X.perDay === null || qOn ? null : X.perDay - ref;
  sec.push(L('RESTE À VIVRE', money(X.v), true) + L(s.card ? 'jusqu’au ' + dm(s.last) : 'jusqu’à la paie', days(s.card ? s.days : s.pay.i - s.today)) + L(qOn ? 'par jour, quotidien à part' : 'soit par jour', X.perDay === null ? 'paie demain' : money(X.perDay))
    + (diff === null ? '' : `<div style="margin:8px 0 0;padding:6px 8px;border:1.5px solid ${diff >= 0 ? '#0F7A36' : '#C8261B'};color:${diff >= 0 ? '#0F7A36' : '#C8261B'};text-align:center;font-weight:700">${diff >= 0 ? '✓ ' : ''}${signed(diff)} / jour vs ${plain(ref)} €</div>`));
  const L2 = (S.savings || []).map(accInfo), P = peaNow();
  if (L2.length || S.invest.holdings.length) sec.push(cap('DE CÔTÉ') + (L2.length ? L('Livrets', money(L2.reduce((a, x) => a + x.v, 0))) + L('intérêts acquis ' + YEAR(), '+' + money(L2.reduce((a, x) => a + x.it.acquired, 0))) : '') + (S.invest.holdings.length ? L('Bourse', money(P.v)) : ''));
  sec.push(cap('SEMAINE SUIVANTE') + (next.length ? next.slice(0, 6).map(e => L(['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'][(e.i + 4) % 7] + ' ' + esc(e.label.replace(' (date supposée)', '')), amt(e.amount))).join('') : '<div>rien de prévu</div>'));
  let seed = wk * 7919 + YEAR(), bars = '';
  for (let k = 0; k < 30; k++) { seed = (seed * 1103515245 + 12345) % 2147483648; bars += `<span style="display:inline-block;width:${1 + seed % 3}px;height:34px;background:#101114;margin-right:${1 + (seed >> 4) % 2}px"></span>`; }
  const teeth = 'background:radial-gradient(circle at 7px -1px,transparent 6px,#FFFEF8 6.5px) 0 0/14px 10px repeat-x';
  return `<main class="page" style="gap:0;background:#2236D9;min-height:100vh;color:#fff">
<div style="display:flex;justify-content:space-between;align-items:center"><button class="link" style="color:#fff" data-a="view" data-v="">‹ Solde</button><span style="font-size:13px;opacity:.85">du ${dm(ws)} au ${dm(we)}</span></div>
<div style="position:relative;transform:rotate(-1deg);filter:drop-shadow(0 14px 22px rgba(0,0,0,.3));margin-top:16px">
<div style="height:10px;${teeth}"></div>
<div style="background:#FFFEF8;padding:14px 18px 6px;${mono};font-size:12.5px;line-height:1.65;color:#101114">
<div style="text-align:center;font-weight:700;font-size:15px;letter-spacing:3px">SOLDE</div>
<div style="text-align:center;color:#575A63;font-size:11px">ticket n° ${wk} · ${dm(ws)} → ${dm(we)}</div>
${dash}${sec.join(dash)}${dash}
<div style="text-align:center;white-space:nowrap;overflow:hidden">${bars}</div>
<div style="text-align:center;font-size:11px;color:#575A63;margin:4px 0 8px">merci et à dimanche prochain</div></div>
<div style="height:10px;transform:scaleY(-1);${teeth}"></div></div>
<div class="mut" style="color:#DCE0FF;font-size:12px;margin-top:18px;text-align:center">${S.settings.recapSpend ? '' : 'Dépenses exceptionnelles masquées : activez-les dans Réglages, Notifications.'}</div></main>`;
}
