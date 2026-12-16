/* Bourse · frais annuels estimés : gestion des fonds (TER), contrats, tenue de compte.
   Dépend de : lineEur. */
/* ---------- Frais annuels : gestion des fonds (TER), contrat d'assurance vie, tenue de compte, courtage ----------
   TER connus (sources : extraETF et justETF, 2026). Modifiables sur chaque ligne. */
const TER_DB = { 'ESE.PA': 0.12, 'ETZ.PA': 0.18, 'CACC.PA': 0.25 };
const terOf = h => h.ter != null ? h.ter : TER_DB[h.sym] != null ? TER_DB[h.sym] : null;
function feesYear() {
  const t = T(); let ter = 0, av = 0, court = 0, fixed = 0, val = 0, missing = 0; const per = [];
  S.invest.holdings.forEach(h => {
    const q = S.invest.cache[h.sym], L = lineEur(h, q); (h.orders || []).forEach(o => { if (o.i > t - 365) { const cur = h.unlisted ? h.unlisted.cur : q && q.cur, k = h.pruCur === 'EUR' || !cur || cur === 'EUR' ? 1 : o.fx != null ? o.fx : (fx(cur) || 1); court += (o.fees || 0) * k; } });
    if (!L || !(E.position(h, t).qty > 0)) return; val += L.ve;
    const r = terOf(h), isStock = q && !q.manual && /^[A-Z]{1,5}$/.test(h.sym) && !h.unlisted; if (r == null) { if (!isStock) missing++; } else { const f = L.ve * r / 100; ter += f; per.push({ h, f, r }); }
    if (h.avId) { const a = (S.savings || []).find(x => x.id === h.avId); if (a && a.av && a.av.fee) av += L.ve * a.av.fee / 100; }
  });
  (S.invest.accounts || []).forEach(m => { fixed += m.fee || 0; });
  const tot = ter + av + court + fixed / 100;
  return { ter, av, court, fixed: fixed / 100, tot, pct: val ? tot / val * 100 : 0, missing, per };
}
