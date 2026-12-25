/* Patrimoine · paliers (« caps symboliques ») : une notification quand un compte, la Bourse ou le patrimoine passe un palier.
   Dépend de : patriData, lineEur, accInfo, bdHas (sans les biens ni les dettes : un indice ou une mensualité n'est pas un palier).
   Règle : un palier n'est annoncé qu'une fois ; le premier passage enregistre le niveau atteint sans notifier. */
const CAPS = [100, 250, 500, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 7500, 10000, 12500, 15000, 20000, 25000, 30000, 40000, 50000, 60000, 75000, 100000, 125000, 150000, 200000, 250000, 300000, 400000, 500000, 750000, 1000000].map(x => x * 100);
function capValues() {
  const out = {}, D = patriData();
  (S.savings || []).forEach(a => { out['s:' + a.id] = [accInfo(a).label, accInfo(a).v]; });
  const acc = {}; S.invest.holdings.forEach(h => { const L = lineEur(h, S.invest.cache[h.sym]); if (!L) return; const k = envKey(envOf(h), h.bank); acc[k] = (acc[k] || 0) + L.ve; });
  Object.entries(acc).forEach(([k, v]) => { const [e, b] = k.split('|'); out['b:' + k] = [(envName(e) || 'Bourse') + (b ? ' · ' + b : ''), Math.round(v * 100)]; });
  if (D.pea.v) out['bourse'] = ['Votre portefeuille Bourse', D.pea.v];
  out['patri'] = [bdHas() ? 'Votre patrimoine financier' : 'Votre patrimoine', D.cpt + D.liv.reduce((t, x) => t + x.v, 0) + D.pea.v + D.col];
  return out;
}
function checkCaps() {
  if (!S || S.settings.caps === false) return; S.caps = S.caps || {}; let msg = null, ch = false;
  Object.entries(capValues()).forEach(([k, [label, v]]) => {
    let idx = -1; CAPS.forEach((c, n) => { if (v >= c) idx = n; });
    if (S.caps[k] == null) { S.caps[k] = idx; ch = true; return; }
    if (idx > S.caps[k]) { S.caps[k] = idx; ch = true; if (!msg || CAPS[idx] > msg.c) msg = { c: CAPS[idx], label }; }
  });
  if (ch) try { keep(); } catch (e) {}
  if (msg) { const t = `${msg.label} passe ${fmt(msg.c).replace(',00', '')}`, b = 'Nouveau palier franchi.'; ui.flash = ui.flash ? ui.flash.replace(/\.$/, '') + '. ' + t : t; /* sans effacer un message pas encore lu */ if (BR && BR.test) try { BR.test(t, b); } catch (e) {} }
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  capsReset: () => { if (!ui.capsArm) { ui.capsArm = true; setTimeout(() => { if (ui.capsArm) { ui.capsArm = false; render(); } }, 4000); return; } ui.capsArm = false; S.caps = {}; checkCaps(); save(); ui.flash = 'Paliers repartis de vos montants actuels'; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  capsOn: (el, k) => { S.settings.caps = el.checked; if (el.checked) S.caps = {}; checkCaps(); save(); return render(); }
});
