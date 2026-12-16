/* Patrimoine · collections Pokémon (option cachée) : prix du marché par carte (TCGdex, pokemontcg.io) déjà enregistrés,
   et valeur retenue de la collection (colVal, colGain). L'écran qui cherchait ces prix a été retiré (3.17.3). */
const MK_REFS = [['zb', 'ZebraDex'], ['cmt', 'Cardmarket tendance'], ['cma', 'Cardmarket moyenne'], ['tcg', 'TCGPlayer'], ['avg', 'Moyenne']];
function mkList(c, x) { const m = (c.mk || {})[x.id]; return m && m.p ? m.p : []; }
function mkPrice(c, x, ref) {
  const zb = Math.round(x.price * 100), P = mkList(c, x), r = ref || c.priceRef || 'zb'; if (r === 'zb' || !P.length) return zb;
  const pick = (s, k) => { const y = P.find(q => q.s === s && q.k === k); return y ? y.v : null; };
  if (r === 'cmt') return pick('Cardmarket', 'tendance') ?? zb; if (r === 'cma') return pick('Cardmarket', 'moyenne') ?? pick('Cardmarket', 'moyenne 30 j') ?? zb; if (r === 'tcg') return pick('TCGPlayer', 'marché') ?? zb;
  const V = [zb].concat(P.filter(q => q.k !== 'bas').map(q => q.v)); return Math.round(V.reduce((a, b) => a + b, 0) / V.length);
}
/* Plus-value de la collection : valeur retenue par l'app (prix ZebraDex ou prix du marché choisi) moins le prix d'achat (total ZebraDex, sinon prix saisis carte par carte) */
function colGain(c) {
  if (!c || !c.v) return null; const v = colVal(c), CC = (c.costHist || []).length ? c.costHist[c.costHist.length - 1].v : null;
  let cost = CC; if (cost == null) { const all = (c.items || []).concat(c.sealedItems || []), K = c.cost || {}; let s = 0, n = 0; all.forEach(x => { if (K[x.id] && K[x.id].u) { s += K[x.id].u * (x.qty || 1); n++; } }); if (n) cost = s; }
  return cost == null || cost <= 0 ? null : { v, cost, g: v - cost, p: (v / cost - 1) * 100 };
}
function colVal(c) { if (!c || !c.v) return c ? c.v || 0 : 0; if (!c.priceRef || c.priceRef === 'zb') return c.v; let d = 0; (c.items || []).forEach(x => { if (mkList(c, x).length) d += (mkPrice(c, x) - Math.round(x.price * 100)) * (x.qty || 1); }); return Math.max(0, c.v + d); }
