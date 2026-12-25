/* Bourse · ordres et devises : feuille d'un ordre, montants saisis en devise ou en euros, liste des ordres.
   Dépend de : ecbRate, lignes, espèces d'un compte (acctCashC, comptes.js). */
/* sous un nouvel ordre : les espèces du compte, avant et après lui (suivies seulement) */
function ordCashHTML() {
  const f = ui.form, h = f.hk != null ? S.invest.holdings[f.hk] : null, a = h && h.acc && (S.invest.accounts || []).find(x => x.id === h.acc), c = a && !f.init ? acctCashC(a) : null; if (c == null) return '';
  const q = dec(f.qty || '') || 0, qt = S.invest.cache[h.sym], k = h.pruCur === 'EUR' ? 1 : fx(natOf(h)) || 1, px = dec(f.price || ''), pe = px > 0 ? px * (f.pc === 'EUR' ? 1 : k) : qt && qt.price ? qt.price * (fx(qt.cur) || 1) : 0, fe = (dec(f.fees || '') || 0) * (f.fc === 'EUR' ? 1 : k), m = Math.round((q * pe + (f.side === 'buy' ? fe : -fe)) * 100), r = c + (f.side === 'buy' ? -m : m);
  return `<div class="mut" style="font-size:13px">Espèces du compte : ${money(c)}${q && m ? r < 0 ? `, <span class="down">il manque ${money(-r)}</span>` : `, ${px > 0 ? '' : '≈ '}${money(r)} après cet ordre` : ''}</div>`;
}
/* le « + » de Bourse : d'abord un ordre sur un titre que l'on a déjà (les versements programmés, puis les plus récemment traités), ensuite
   un titre jamais détenu, ou un compte. Sans ligne, il ouvre directement la recherche d'un titre. */
function bourseAddSheet() {
  const prog = {}; (S.monthly || []).forEach(r => { if (r.sym && E.ruleActive(r)) prog[r.sym] = 1; });
  const R = S.invest.holdings.map((h, k) => ({ h, k, q: E.position(h, T()).qty, p: prog[h.sym] ? 1 : 0, last: Math.max(0, ...(h.orders || []).map(o => o.i)) })).filter(r => !r.h.avId), held = R.filter(r => r.q > 0).sort((a, b) => b.p - a.p || b.last - a.last), L = held.slice(0, 4);
  const row = r => `<div class="ba-r"><span class="grow">${esc(shortName(r.h))}<span class="sub">${envTag(envOf(r.h))}${r.p ? 'versement programmé' : r.last ? 'dernier ordre le ' + dmy(r.last) : num(r.q, r.q % 1 ? 3 : 0) + ' parts'}</span></span><button class="ba-b buy" data-a="newOrder" data-v="${r.k}" data-k="buy" aria-label="Acheter ${esc(shortName(r.h))}">Acheter</button><button class="ba-b sell" data-a="newOrder" data-v="${r.k}" data-k="sell" aria-label="Vendre ${esc(shortName(r.h))}">Vendre</button></div>`;
  /* trois choix au même rang : sa pastille, son titre, sa précision */
  const in2 = (k, l, sub) => `<span class="ba-i ${k}">${BA_ICO[k]}</span><span class="grow"><strong>${l}</strong><span class="sub">${sub}</span></span>`;
  const go = (k, a, l, sub) => `<button class="ba-h" data-a="${a}" data-v="">${in2(k, l, sub)}<span class="mut" aria-hidden="true">›</span></button>`;
  return head('Ajouter') + `<div class="ba">${L.length ? `<section><div class="ba-h">${in2('ord', 'Un ordre', 'Achat ou vente d\'un de vos titres')}</div><div class="ba-l">${L.map(row).join('')}${R.length > L.length ? `<button class="ba-r" data-a="newOrder" data-v=""><span class="grow">Un autre de vos titres<span class="sub">${R.length} au total, même soldés</span></span><span class="mut" aria-hidden="true">›</span></button>` : ''}</div></section>` : R.length ? go('ord', 'newOrder', 'Un ordre', 'Achat ou vente d\'un de vos titres') : ''}
${go('tit', 'newHolding', 'Un nouveau titre', 'ETF, action, fonds ou titre non coté')}${go('cpt', 'bgOpenNew', 'Un compte', 'PEA, compte-titres, PER, assurance vie')}</div>`;
}
/* pastilles : deux flèches (un ordre), une courbe (un titre), un portefeuille (un compte) */
const BA_SVG = d => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const BA_ICO = { ord: BA_SVG('<path d="M8 20V5M4 9l4-4 4 4"/><path d="M16 4v15M12 15l4 4 4-4"/>'), tit: BA_SVG('<path d="M4 18l5-6 4 3 7-9"/><path d="M15 6h5v5"/>'), cpt: BA_SVG('<path d="M4 8h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a2 2 0 0 1 2-2h11"/><path d="M16 14h.01"/>') };
function orderSheet() {
  const f = ui.form, H = S.invest.holdings, h = f.hk != null ? H[f.hk] : null;
  const pick = h ? `<div style="display:flex;align-items:center;gap:8px"><span class="mut grow">${envTag(envOf(h))}${esc(h.name || h.sym)} · ${isUnlisted(h) ? 'non coté' : esc(h.sym)} · prix en ${pcurOf(h)}</span>${f.id || f.init || f.fixedLine ? '' : '<button class="link" data-a="orderLine" data-v="">Changer</button>'}</div>` : '';
  if (!h && !f.id) return head('Passer un ordre') + `<div class="mut">Quel titre ?</div>` + titlePicker('orderLine') + `<button class="btn" data-a="orderNewTitle" style="align-self:flex-start;margin-top:10px">+ Un nouveau titre</button>`;
  const held = h ? E.position(Object.assign({}, h, { orders: (h.orders || []).filter(o => o.id !== f.id) }), f.date ? E.toDay(f.date) : null).qty : 0;
  f.nat = h && h.pruCur !== 'EUR' ? natOf(h) : 'EUR';
  return head(f.id ? 'Ordre' : f.init ? 'Dater ma position' : 'Passer un ordre') + pick +
    (f.init ? '<div class="mut">Indiquez quand vous avez acheté cette position : l\'app pourra retracer son évolution.</div>' : `<div class="segs">${[['buy', 'Achat', 'g'], ['sell', 'Vente', 'r']].map(([k, l, c]) => `<button class="seg ${c}${f.side === k ? ' on' : ''}" data-a="formSet" data-k="side" data-v="${k}" aria-pressed="${f.side === k}">${l}</button>`).join('')}</div>`) +
    `<label class="lab" for="o-date">Date<input id="o-date" class="in" type="date" max="${E.iso(T())}" value="${esc(f.date)}" data-in="form" data-v="date"></label>` +
    field('Quantité' + (h && f.side === 'sell' ? ' (détenue : ' + num(held, held % 1 ? 3 : 0) + ')' : ''), 'o-qty', 'qty', 'text', 'inputmode="decimal"') +
    curField(h && isUnlisted(h) ? 'Prix unitaire' : 'Prix unitaire (vide : cours de clôture du jour)', 'o-price', 'price', 'pc', f.nat, `inputmode="decimal" placeholder="${h && isUnlisted(h) ? '' : 'estimé'}"`) +
    curField('Frais (facultatif)', 'o-fees', 'fees', 'fc', f.nat, 'inputmode="decimal" placeholder="0"') +
    (h && pcurOf(h) !== '€' ? field((f.side === 'sell' ? 'Montant crédité' : 'Montant débité') + ' en euros (facultatif)', 'o-eur', 'eur', 'text', 'inputmode="decimal" placeholder="relevé"') + `<div class="mut" style="font-size:12px">Le montant en euros de votre relevé (ex. −75,87 EUR) donne le coût exact, change et frais de la banque compris. Sinon : taux du jour de l'ordre.</div>` : '') +
    (() => { const o = f.id && h && (h.orders || []).find(x => x.id === f.id); if (!o || pcurOf(h) === '€') return ''; const tot = o.qty * o.price + (o.side === 'buy' ? 1 : -1) * (o.fees || 0); return `<div class="mut" style="font-size:12.5px">${o.side === 'buy' ? 'Coût' : 'Produit'} en euros : ${S.settings.hidden ? '••' : money(Math.round(tot * ordK(h, o) * 100))}${o.fxSet ? ' (relevé)' : ' (taux du ' + dm(o.i) + ')'}</div>`; })() +
    `<div id="ord-cash">${f.id ? '' : ordCashHTML()}</div>` + (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') +
    `<div style="display:flex;justify-content:space-between;align-items:center">${f.id ? '<button class="btn danger" data-a="deleteOrder">Supprimer</button>' : '<span></span>'}<button class="btn pri" data-a="saveOrder">${f.busy ? 'Recherche du cours…' : 'Enregistrer'}</button></div>`;
}
const natOf = h => { if (!h) return 'EUR'; const q = S.invest.cache[h.sym], c = h.unlisted ? h.unlisted.cur : q && q.cur; return c || 'EUR'; };
const curLab = c => !c || c === 'EUR' ? '€' : c === 'GBp' || c === 'GBX' ? 'pence' : c;
/* taux de conversion d'un ordre vers l'euro (1 pour une ligne saisie en euros) */
const ordK = (h, o) => { const c = natOf(h); return h.pruCur === 'EUR' || c === 'EUR' ? 1 : o.fx != null ? o.fx : (fx(c) || 1); };
/* champ de montant avec puce de devise : nat = devise de la ligne ; ck = clé du choix ('' = devise de la ligne, 'EUR') */
function curField(label, id, key, ck, nat, extra) {
  const f = ui.form; if (!nat || nat === 'EUR' || nat === 'cotation') return field(label + (nat === 'EUR' ? ' (€)' : ''), id, key, 'text', extra);
  const inE = f[ck] === 'EUR';
  return `<label class="lab" for="${id}">${label}<span class="cf"><input id="${id}" class="in" type="text" value="${esc(f[key])}" data-in="form" data-v="${key}" ${extra || ''}><button class="cur-u" data-a="curTog" data-v="${ck}" aria-label="Montant en ${inE ? 'euros' : curLab(nat)}, toucher pour passer en ${inE ? curLab(nat) : 'euros'}">${inE ? '€' : curLab(nat)}</button></span></label><div class="cf-h" id="${id}-h">${cfHint(key, ck, nat)}</div>`;
}
function cfHint(key, ck, nat) {
  const v = dec(ui.form[key]), r = fx(nat); if (!(v > 0) || r == null || ui.form[ck] !== 'EUR') return '';
  return '≈ ' + num(v / r) + ' ' + curLab(nat);
}
function cfLive() { [['o-price', 'price', 'pc'], ['o-fees', 'fees', 'fc'], ['h-pru', 'pru', 'pc'], ['h-fees', 'fees', 'fc']].forEach(([id, k, ck]) => { const el = document.getElementById(id + '-h'); if (el) el.textContent = cfHint(k, ck, ui.form.nat); }); }
/* montant saisi en euros → devise de la ligne, au taux BCE du jour de l'ordre (sinon taux du jour) */
async function toNat(v, inE, nat, day) {
  if (!inE || !v || !nat || nat === 'EUR') return { v, r: null };
  const fc = nat === 'GBp' || nat === 'GBX' ? 'GBP' : nat, div = fc !== nat ? 100 : 1, b = await ecbRate(fc, E.iso(day)), r = b ? b.r / div : fx(nat);
  if (!r) return null; return { v: Math.round(v / r * 10000) / 10000, r, ecb: !!b };
}
const pcurOf = h => h.pruCur === 'EUR' ? '€' : curLab(natOf(h));
function orderRows(list) {
  return list.map(({ o, h, k }) => `<button class="row" data-a="editOrder" data-v="${k}" data-k="${esc(o.id)}" style="min-height:46px"><span class="d">${o.init && !o.i ? '?' : dm(o.i)}</span><span class="grow">${envTag(envOf(h))}${esc(shortName(h))}<span class="sub">${o.side === 'buy' ? 'Achat' : 'Vente'} ${lnQty(o.qty)} × ${o.pIn != null ? num(o.pIn) + ' €' : num(o.price) + ' ' + pcurOf(h)}${o.guess ? ' (estimé)' : ''}${o.fees && !S.settings.hidden ? ' · frais ' + (o.fIn != null ? num(o.fIn) + ' €' : num(o.fees) + ' ' + pcurOf(h)) : ''}${o.init && !o.i ? ' · date à préciser' : ''}</span></span>${(() => { const tot = o.qty * o.price + (o.side === 'buy' ? 1 : -1) * (o.fees || 0), sg = o.side === 'buy' ? '−' : '+', hid = S.settings.hidden, k = ordK(h, o); return `<span class="${o.side === 'buy' ? 'down' : 'up'}">${sg}${hid ? '••' : num(tot)} ${pcurOf(h)}</span>`; })()}</button>`).join('');
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  allOrders: () => { ui.allOrders = !ui.allOrders; },
  bourseAdd: () => { if (!S.invest.holdings.some(h => !h.avId)) return A.newHolding(); ui.sheet = 'badd'; ui.flash = ''; },
  newOrder: (v, el) => { const k = v === '' || v == null ? null : Number(v); ui.form = Object.assign(nf(), { hk: k, side: (el && el.dataset.k) || 'buy', date: E.iso(T()), qty: '', price: '', fees: '' }); ui.sheet = 'order'; },
  datePos: v => { const h = S.invest.holdings[Number(v)]; ui.form = Object.assign(nf(), { hk: Number(v), side: 'buy', init: true, date: '', qty: String(h.qty).replace('.', ','), price: h.pru ? String(h.pru).replace('.', ',') : '', fees: '' }); ui.sheet = 'order'; },
  orderLine: v => { ui.form.hk = v === '' ? null : Number(v); },
  orderNewTitle: () => { ui.preEnv = null; ui.form = nf(); ui.search = { q: '', results: [], busy: false, error: '' }; ui.sheet = 'holding'; },
  editOrder: (v, el) => { const h = S.invest.holdings[Number(v)], o = h.orders.find(x => x.id === el.dataset.k); ui.form = Object.assign(nf(), { hk: Number(v), id: o.id, init: !!o.init, side: o.side, date: o.i ? E.iso(o.i) : '', qty: String(o.qty).replace('.', ','), price: o.pIn != null ? String(o.pIn).replace('.', ',') : String(o.price).replace('.', ','), pc: o.pIn != null ? 'EUR' : '', fees: o.fIn != null ? String(o.fIn).replace('.', ',') : o.fees ? String(o.fees).replace('.', ',') : '', fc: o.fIn != null ? 'EUR' : '', eur: o.fxSet ? num(o.fx * (o.qty * o.price + (o.side === 'buy' ? 1 : -1) * (o.fees || 0))) : '' }); ui.sheet = 'order'; },
  deleteOrder: () => { const f = ui.form, n = E.copy(S), h = n.invest.holdings[f.hk]; h.orders = h.orders.filter(o => o.id !== f.id); if (!h.orders.length) { h.qty = 0; h.pru = 0; } else syncPos(h); ui.pfs = {}; commit(n, 'Ordre supprimé'); return true; },
  saveOrder: async () => {
    const f = ui.form; if (f.hk == null) { f.error = 'Choisissez la ligne.'; return; }
    const h0 = S.invest.holdings[f.hk], q = dec(f.qty); let fees = f.fees ? dec(f.fees) : 0, price = f.price ? dec(f.price) : 0, guess = false;
    if (!f.date) { f.error = 'Indiquez la date.'; return; } const day = E.toDay(f.date);
    if (day > T()) { f.error = 'La date ne peut pas être dans le futur.'; return; }
    if (!(q > 0)) { f.error = 'Quantité invalide.'; return; } if (!(price >= 0) || !(fees >= 0)) { f.error = 'Prix ou frais invalides.'; return; }
    const others = (h0.orders || []).filter(o => o.id !== f.id), base = others.length || (h0.orders && h0.orders.length) ? others : (h0.qty > 0 && !f.init ? [{ id: oid(), i: 0, side: 'buy', qty: h0.qty, price: h0.pru || 0, init: true }] : []);
    if (f.side === 'sell') { const held = E.position({ orders: base }, day).qty; if (q > held + 1e-9) { f.error = 'Vous ne déteniez que ' + num(held, held % 1 ? 3 : 0) + ' parts à cette date.'; return; } }
    if (!f.price) { if (isUnlisted(h0)) { f.error = 'Titre non coté : saisissez le prix.'; return; } f.busy = true; f.error = ''; render(); const c = await closeOn(h0.sym, day); f.busy = false; if (!c) { f.error = 'Cours introuvable pour ce jour : saisissez le prix.'; render(); return true; } const qq = S.invest.cache[h0.sym]; price = h0.pruCur === 'EUR' && qq && fx(qq.cur) ? Math.round(c.price * fx(qq.cur) * 10000) / 10000 : c.price; guess = true; }
    const nat = h0.pruCur === 'EUR' ? 'EUR' : natOf(h0), pIn = f.price && f.pc === 'EUR' && nat !== 'EUR' ? price : null, fIn = fees && f.fc === 'EUR' && nat !== 'EUR' ? fees : null; let rate = null;
    if (pIn != null || fIn != null) { const a = await toNat(pIn || 0, pIn != null, nat, day), b = await toNat(fIn || 0, fIn != null, nat, day); if (!a || !b) { f.error = 'Taux de change introuvable : saisissez en ' + curLab(nat) + '.'; render(); return true; } if (pIn != null) price = a.v; if (fIn != null) fees = b.v; rate = a.r || b.r; }
    const n = E.copy(S), h = n.invest.holdings[f.hk];
    const eur = f.eur ? Math.abs(dec(f.eur)) : 0, gross = q * price + ((f.init ? 'buy' : f.side) === 'buy' ? 1 : -1) * fees;
    if (f.eur && !(eur > 0)) { f.error = 'Montant en euros invalide.'; return; }
    h.orders = base.concat(Object.assign({ id: f.id || oid(), i: day, side: f.init ? 'buy' : f.side, qty: q, price, fees, guess, init: f.init || undefined, at: f.id ? (h0.orders.find(o => o.id === f.id) || {}).at : Date.now() }, pIn != null ? { pIn } : {}, fIn != null ? { fIn } : {}, eur && gross > 0 ? { fx: eur / gross, fxSet: true } : rate ? { fx: rate, fxEcb: 1 } : {})).sort((a, b) => a.i - b.i);
    syncPos(h); ui.pfs = {}; commit(n, (guess ? 'Prix estimé à ' + num(price) + ' ' + curLab(nat) + '. ' : '') + 'Ordre enregistré'); refresh(false); return true;
  },
  curTog: v => { ui.form[v] = ui.form[v] === 'EUR' ? '' : 'EUR'; }
});
