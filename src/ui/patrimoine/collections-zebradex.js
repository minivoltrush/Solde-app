/* Patrimoine · collections Pokémon (option cachée) : lecture de la page ZebraDex, historique de la valeur.
   Dépend de : BR.zbOpen, BR.zbRefresh, window.soldeZb (appelé par Java). */
function amountCents(raw) { let t = String(raw).replace(/[\s\u00a0\u202f]/g, ''); if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.'); else if (/\.\d{3}$/.test(t)) t = t.replace(/\./g, ''); const n = Number(t); return isFinite(n) ? Math.round(n * 100) : NaN; }
const colOn = () => !!(S && S.settings && S.settings.featCol) && !plOn();
const colOf = () => (S.collect = S.collect || { v: 0, t: 0, hist: [], ctx: '', on: true, src: '' });
/* Historique de la collection : un point par jour, chacun avec sa source.
   Priorité le même jour : saisie à la main (m) > lecture du jour par Solde (i) > courbe de ZebraDex (z).
   Archivage : tout au jour près sur 6 mois, puis un point par semaine jusqu'à 2 ans, puis un par mois. */
const HPRI = { m: 3, i: 2, z: 1 };
function histMerge(old, pts, src) {
  const m = {}; (old || []).forEach(h => { m[h.i] = Object.assign({ s: 'i' }, h); });
  pts.forEach(p => { const cur = m[p.i]; if (!cur || HPRI[src] >= HPRI[cur.s || 'i']) m[p.i] = { i: p.i, v: p.v, s: src }; });
  return histCompact(Object.values(m).sort((a, b) => a.i - b.i));
}
function histCompact(H) {
  const t = T(), out = [], seen = {};
  for (let k = H.length - 1; k >= 0; k--) { const h = H[k], age = t - h.i, key = age <= 183 ? 'd' + h.i : age <= 730 ? 'w' + Math.floor((h.i + 3) / 7) : 'm' + E.mkey(h.i); if (seen[key]) continue; seen[key] = 1; out.push(h); }
  return out.reverse();
}
function colSet(v, src) { const c = colOf(), i = T(); c.v = v; c.t = Date.now(); c.src = src; c.hist = histMerge(c.hist, [{ i, v }], src === 'ZebraDex' ? 'i' : 'm'); save(); }
function matchCtx(list, ctx) { const key = norm(ctx); let best = null, sc = 0; list.forEach(a => { const k = norm(a.ctx); let n = 0; while (n < key.length && n < k.length && key[key.length - 1 - n] === k[k.length - 1 - n]) n++; if (n > sc) { sc = n; best = a; } }); return sc >= 6 ? best : null; }
window.soldeZb = res => {
  if (!colOn()) return;
  const bg = ui.zbBusy;
  let d = null; try { d = typeof res === 'string' ? JSON.parse(res) : res; } catch (e) {}
  if (!S) return;
  if (bg && d && d.login) { ui.zbBusy = false; ui.zbStep = 0; ui.flash = 'ZebraDex : session expirée. Ouvrez ZebraDex une fois pour vous reconnecter.'; render(); return; }
  if (bg) { ui.zbStep = (ui.zbStep || 0) + 1; if (!d || d.error || d.kind === 'stats' || ui.zbStep >= 4) { ui.zbBusy = false; ui.zbStep = 0; colOf().lastRefresh = Date.now(); } }
  if (!d || d.error) { if (!bg || ui.tab === 'settings') ui.flash = 'ZebraDex : ' + ((d && d.error) || 'lecture impossible'); render(); return; }
  const list = (d.amounts || []).map(a => ({ v: amountCents(a.raw), ctx: a.ctx || '' })).filter(a => a.v > 0);
  const c = colOf();
  if (d.kind === 'stats' && d.stats) {
    const st = d.stats, v = zbEur(st.value), perf = (st.perf || []).filter(x => !x.locked).map(x => ({ days: Number(x.days), pct: Number(String(x.val).replace(/[^\d,.\-−+]/g, '').replace(',', '.').replace('−', '-')) })).filter(x => isFinite(x.pct));
    c.zs = { t: Date.now(), perf, delta: st.delta };
    const ch = st.chart; if (ch && ch.sets && ch.sets.length) {
      const pick = re => ch.sets.find(x => re.test(x.label)), vs = pick(/valeur/i) || ch.sets[0], cs = pick(/achat|co[uû]t/i);
      const days = (ch.labels.length ? ch.labels : (vs.xs || [])).map(zbDay);
      const pts = (set, i0) => days.map((d, k) => d != null && set.data[k] != null && isFinite(set.data[k]) ? { i: d, v: Math.round(Number(set.data[k]) * 100) } : null).filter(Boolean);
      const hv = pts(vs); if (hv.length) c.hist = histMerge(c.hist, hv.filter(h => h.i < T()), 'z');
      if (cs) { const hc = pts(cs); if (hc.length) c.costHist = histMerge(c.costHist, hc, 'z'); }
    }
    if (v > 0) colSet(v, 'ZebraDex'); else save();
    if (!bg) { ui.view = 'collect'; ui.tab = 'home'; ui.sheet = null; ui.flash = 'Collection à jour : ' + fmt(c.v); } render(); return;
  }
  if (d.kind === 'items') {
    const it = (d.items || []).filter(x => x.price >= 0 && x.name), sealed = /collection_sealed/.test(d.url || '') || it.some(x => x.type === 'sealed');
    const i0 = T(); c.ph = c.ph || {};
    if (sealed) { c.sealedItems = it; c.sealedT = Date.now(); }
    else { if (!it.length) { if (!bg) ui.flash = 'ZebraDex : aucune carte lue sur la page Mes cartes.'; render(); return; } c.items = it; c.itemsT = Date.now(); }
    it.forEach(x => { const h = (c.ph[x.id] = (c.ph[x.id] || []).filter(p => p.i !== i0)); h.push({ i: i0, v: Math.round(x.price * 100) }); if (h.length > 120) h.shift(); });
    save(); if (!bg) { ui.view = 'collect'; ui.tab = 'home'; ui.sheet = null; ui.flash = 'Lu : ' + (c.items || []).length + ' carte' + ((c.items || []).length > 1 ? 's' : '') + ', ' + (c.sealedItems || []).length + ' scellé' + ((c.sealedItems || []).length > 1 ? 's' : ''); } render(); return;
  }
  const Z = zbParse(d);
  if (Z && Z.total > 0) {
    c.zb = Z; c.cards = Z.cards ? Z.cards.n : c.cards; c.ctx = c.ctx || '#total';
    c.snaps = (c.snaps || []).filter(x => x.i !== T()).concat({ i: T(), t: Date.now(), total: Z.total, cv: Z.cards ? Z.cards.v : null, sv: Z.sealed ? Z.sealed.v : null, n: Z.cards ? Z.cards.n : null, sn: Z.sealed ? Z.sealed.n : null, series: Z.series.map(x => ({ k: x.lang + ':' + x.code, p: x.prog.map(g => g.owned) })) }).slice(-120);
    colSet(Z.total, 'ZebraDex'); ui.flash = 'Collection : ' + fmt(Z.total); if (!bg) { ui.view = 'collect'; ui.tab = 'home'; ui.sheet = null; } render(); return;
  }
  if (d.cards) c.cards = Number(d.cards);
  if (!list.length) { ui.flash = d.login ? 'ZebraDex : connectez-vous, puis ouvrez votre collection avant d\'importer.' : 'ZebraDex : aucun montant trouvé sur cette page.'; render(); return; }
  const pick = c.ctx ? matchCtx(list, c.ctx) : null;
  ui.zbLast = list;
  if (pick) { colSnap(list, pick); colSet(pick.v, 'ZebraDex'); ui.flash = 'Collection : ' + fmt(pick.v); render(); return; }
  if (bg && ui.tab !== 'settings') { save(); return; }
  ui.zb = list; ui.tab = 'settings'; ui.sub = 'collect'; ui.view = null; ui.sheet = 'zbpick'; render();
};


/* Dates des graphiques ZebraDex : 2026-11-23, 23/11/2026, 23/11 ou « 23 nov. » */
function zbDay(l) {
  const s = String(l || '').trim(), t = T(), Y = E.parts(t).y; let m;
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return E.toDay(m[1] + '-' + m[2] + '-' + m[3]);
  if (/^\d{10,13}$/.test(s)) { const ms = Number(s) * (s.length === 10 ? 1000 : 1); return E.toDay(new Date(ms).toISOString().slice(0, 10)); }
  if ((m = s.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/))) { let y = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : Y; let d = E.monthDay(y, Number(m[2]) - 1, Number(m[1])); if (!m[3] && d > t + 1) d = E.monthDay(y - 1, Number(m[2]) - 1, Number(m[1])); return d; }
  const MO = ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc'];
  if ((m = s.toLowerCase().match(/^(\d{1,2})\s+([a-zéû]+)/))) { const k = MO.findIndex(x => m[2].startsWith(x.slice(0, 3))); if (k >= 0) { let d = E.monthDay(Y, k, Number(m[1])); if (d > t + 1) d = E.monthDay(Y - 1, k, Number(m[1])); return d; } }
  return null;
}
/* Page « Aperçu » de ZebraDex lue en structure : valeur totale, tuiles, séries et progression */
function zbEur(t) { const m = String(t || '').match(/([+\-−]?\s?\d[\d\s  .,]*)\s*€/); if (!m) return null; const neg = /^[\-−]/.test(m[1].trim()); const v = amountCents(m[1].replace(/[+\-−]/g, '')); return isFinite(v) ? (neg ? -v : v) : null; }
const zbInt = t => { const m = String(t || '').replace(/[  ]/g, ' ').match(/\d[\d ]*/); return m ? Number(m[0].replace(/\s/g, '')) : null; };
function zbParse(d) {
  if (!d || !d.total) return null;
  const total = zbEur(d.total); if (!(total >= 0)) return null;
  const mm = String(d.meta || '').match(/([+\-−]?\s?\d[\d\s  .,]*)\s*€\s*\(\s*([+\-−]?\d+(?:[.,]\d+)?)\s*%\s*\)\s*(sur\s+\S+)?/);
  const T7 = mm ? { v: zbEur(mm[1] + '€'), pct: Number(mm[2].replace(',', '.').replace('−', '-')), per: (mm[3] || '').replace(/^sur\s+/, '') } : null;
  const tile = re => (d.tiles || []).find(x => re.test(x.href || '') || re.test(x.label || ''));
  const tv = x => x ? { n: zbInt(x.value), uniq: zbInt((x.meta || '').split('|')[0]), v: zbEur(x.meta) } : null;
  const cardsT = (d.tiles || []).find(x => /collection_cards$/.test(x.href || '') || /^Mes cartes/i.test(x.label || ''));
  return { total, t7: T7, cards: tv(cardsT), sealed: tv(tile(/collection_sealed|scell/i)), graded: tv(tile(/scope=graded|grad/i)), wish: tv(tile(/wishlist/i)), trade: tv(tile(/tradelist|propose/i)),
    series: (d.series || []).map(x => ({ name: x.name, code: x.code, lang: x.lang, block: x.block, prog: (x.prog || []).map(g => { const m = String(g.txt || '').match(/(\d+)\s*\/\s*(\d+)/); return { label: g.label, owned: m ? Number(m[1]) : null, of: m ? Number(m[2]) : null, hint: g.hint }; }) })) };
}
/* ouvrir ZebraDex autorise son accès ; rien ne s'ouvre quand tout est coupé */
const zbNet = () => netJoin('zebra', true) || (ui.flash = 'Tout est coupé dans Réglages › Accès à Internet.', false);
/* actions de cet écran (data-a) */
Object.assign(A, {
  zbOpen: () => { if (!zbNet()) return; BR.zbOpen(); return true; },
  zbRefresh: () => { if (ui.zbBusy || !zbNet()) return; ui.zbBusy = true; ui.zbStep = 0; BR.zbRefresh(); setTimeout(() => { if (ui.zbBusy) { ui.zbBusy = false; ui.zbStep = 0; ui.flash = 'ZebraDex ne répond pas : réessayez ou ouvrez ZebraDex.'; render(); } }, 80000); },
  zbReset: () => { colOf().ctx = ''; save(); ui.flash = 'Le prochain import demandera le montant total'; },
  zbPick: v => { const a = ui.zb[Number(v)], c = colOf(); c.ctx = a.ctx; colSnap(ui.zb, a); colSet(a.v, 'ZebraDex'); ui.sheet = null; ui.flash = 'Collection : ' + fmt(a.v); }
});
