/* Bourse · lignes et enveloppes : nom court, enveloppes (PEA, CTO…), valeur en euros d'une ligne, change des ordres, titres non cotés, feuille d'une ligne.
   Dépend de : E.position (calc/engine.js), fx (bourse/cours.js). */
function holdingSheet() {
  const f = ui.form, sr = ui.search;
  if (!f.sym && !f.manual && !f.unlisted) return head('Ajouter une ligne') + `<label class="lab" for="q">Nom, symbole ou ISIN<input id="q" class="in" value="${esc(sr.q)}" data-in="q" enterkeyhint="search" placeholder="MSCI World"></label><button class="btn" data-a="search" style="align-self:flex-start">${sr.busy ? 'Recherche…' : 'Chercher'}</button>` +
    (sr.error ? `<div class="warn">${esc(sr.error)}</div>` : '') + sr.results.map(r => `<button class="row" data-a="pick" data-v="${esc(r.sym)}" data-n="${esc(r.name)}"><span class="grow">${esc(r.name)}<span class="sub">${esc(r.sym)} · ${esc(r.type)} · ${esc(r.ex)}</span></span></button>`).join('') +
    `<button class="link" data-a="pickManual" style="align-self:flex-start">Saisir le symbole moi-même</button><button class="link" data-a="pickUnlisted" style="align-self:flex-start">Titre non coté (ex. actions d'une entreprise privée)</button>`;
  const qc = (S.invest.cache[f.sym] || {}).cur, natCur = f.unlisted ? (f.cur || 'EUR') : qc || 'cotation';
  f.nat = natCur !== 'cotation' && f.pruCur !== 'EUR' ? natCur : 'EUR';
  return head(f.k === undefined ? (f.unlisted ? 'Titre non coté' : esc(f.name || f.sym)) : 'Ligne') + (f.unlisted ? field('Nom', 'h-name', 'name', 'text', 'placeholder="Anthropic"') + `<div class="segs">${['EUR', 'USD', 'GBP', 'CHF'].map(c => `<button class="seg${(f.cur || 'EUR') === c ? ' on' : ''}" data-a="formSet" data-k="cur" data-v="${c}">${c}</button>`).join('')}</div>` + field('Valeur actuelle d\'une part (' + esc(f.cur || 'EUR') + ')', 'h-up', 'uprice', 'text', 'inputmode="decimal"') : f.manual ? field('Symbole Yahoo (ex. CW8.PA)', 'h-sym', 'sym', 'text', 'autocapitalize="characters"') : `<div class="mut">${esc(f.name || '')} · ${esc(f.sym)}</div>`) +
    (f.sym || f.name ? field('Surnom (facultatif)', 'h-alias', 'alias', 'text', `placeholder="${esc(shortName({ name: f.name || '', sym: f.sym || '' }))}"`) : '') + acctField(f) + field('Frais de gestion annuels (%)', 'h-ter', 'ter', 'text', `inputmode="decimal" placeholder="${f.sym && TER_DB[f.sym] != null ? num(TER_DB[f.sym], 2) : 'TER, ex. 0,20'}"`) +
    (natCur !== 'EUR' ? `<div class="mut" style="margin-top:4px">Prix d'achat saisis en</div><div class="segs">${[['', natCur === 'cotation' ? 'Devise de cotation' : natCur], ['EUR', 'Euros']].map(([k, l]) => `<button class="seg${(f.pruCur || '') === k ? ' on' : ''}" data-a="formSet" data-k="pruCur" data-v="${k}">${l}</button>`).join('')}</div>` : '') +
    (f.k === undefined ? `<label class="lab" for="h-date">Date d'achat<input id="h-date" class="in" type="date" max="${E.iso(T())}" value="${esc(f.date)}" data-in="form" data-v="date"></label>` + field('Quantité', 'h-qty', 'qty', 'text', 'inputmode="decimal"') + curField(f.unlisted ? 'Prix unitaire' : 'Prix unitaire (vide : cours de clôture du jour)', 'h-pru', 'pru', 'pc', natCur === 'cotation' ? 'cotation' : f.nat, `inputmode="decimal" placeholder="${f.unlisted ? '' : 'estimé'}"`) + curField('Frais (facultatif)', 'h-fees', 'fees', 'fc', natCur === 'cotation' ? 'cotation' : f.nat, 'inputmode="decimal" placeholder="0"') + (natCur !== 'EUR' && f.pruCur !== 'EUR' ? field('Montant débité en euros (facultatif)', 'h-eur', 'eur', 'text', 'inputmode="decimal" placeholder="relevé"') : '')
      : f.hasOrders ? '<div class="mut">Quantité et prix de revient sont calculés à partir des ordres, sur la fiche de la ligne.</div>' : field('Quantité', 'h-qty', 'qty', 'text', 'inputmode="decimal"') + field('Prix de revient unitaire (facultatif)', 'h-pru', 'pru', 'text', 'inputmode="decimal"')) +
    (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') + `<div style="display:flex;justify-content:space-between;align-items:center">${f.k !== undefined ? '<button class="btn danger" data-a="deleteHolding">Retirer</button>' : '<span></span>'}<button class="btn pri" data-a="saveHolding">Enregistrer</button></div>`;
}
/* Nom court d'un titre : le surnom choisi, sinon le nom sans émetteur ni jargon (UCITS, ETF, EUR, Acc…) */
const JARGON = new Set(['UCITS', 'ETF', 'EUR', 'USD', 'ACC', 'DIST', 'C', 'D', '(ACC)', '(DIST)', 'CAPITALISATION', 'DISTRIBUTION', '-', 'A', 'SWAP', 'CAP']);
function shortName(h) {
  if (h.alias) return h.alias; const n = String(h.name || h.sym);
  const w = n.replace(/^(BNP\s*Paribas\s+Easy|BNPP\s+Easy|Amundi(\s+Core)?|iShares(\s+Core)?|Xtrackers|Lyxor|SPDR|Vanguard|Invesco|HSBC)\s+/i, '').split(/\s+/).filter(x => !JARGON.has(x.toUpperCase()));
  const c = w.join(' ').trim(); return c.length >= 3 && c !== n ? c : n;
}

const ENVS = ['PEA', 'Compte-titres', 'Assurance vie', 'PER', 'Autre'];
const ENVCOL = { 'PEA': '#E0A100', 'Compte-titres': '#0E8A9A', 'Assurance vie': '#7B4FD6', 'PER': '#C2428A', 'Autre': '#575A63', '': '#9A9CA3' };
function envOf(h) { const e = String(h.env || '').trim(), u = e.toUpperCase(); if (!e) return ''; if (u === 'CTO' || u.startsWith('COMPTE')) return 'Compte-titres'; if (u === 'AV' || u.startsWith('ASSURANCE')) return 'Assurance vie'; if (u === 'PEA' || u.startsWith('PEA')) return 'PEA'; if (u === 'PER') return 'PER'; return ENVS.includes(e) ? e : 'Autre'; }
const envName = e => e || 'Sans enveloppe';
const envTag = e => `<span style="display:inline-block;padding:0 6px;border-radius:6px;background:${ENVCOL[e] || '#575A63'};color:#fff;font-size:10.5px;font-weight:700;line-height:16px;margin-right:4px">${esc(e === 'Compte-titres' ? 'CTO' : e === 'Assurance vie' ? 'AV' : e || '—')}</span>`;
/* Valeur, coût et plus-value d'une ligne en euros. Le prix de revient est dans la devise de cotation, ou en euros si précisé. */
function lineEur(h, q) {
  const fk = q && q.price != null ? fx(q.cur) : null; if (fk == null) return null; /* jamais de cours reçu : pas de valeur, plutôt qu'un calcul faux */
  const P = E.position(h, null, fk), ve = q.price * h.qty * fk, ce = h.pru || (h.orders && h.orders.length) ? P.costE : null;
  const cn = h.pru ? h.pru * h.qty : null, vn = q.price * h.qty; /* en devise de cotation */
  return { ve, ce, ge: ce == null ? null : ve - ce, gp: ce ? (ve / ce - 1) * 100 : null, gn: cn == null || h.pruCur === 'EUR' ? null : vn - cn, gnp: cn && h.pruCur !== 'EUR' ? (vn / cn - 1) * 100 : null, realE: P.realE, fxKnown: P.fxKnown };
}
/* Change du jour de chaque ordre, pour un coût en euros exact */
async function ensureOrderFx() {
  let changed = false;
  for (const h of S.invest.holdings) {
    const q = S.invest.cache[h.sym], cur = h.unlisted ? h.unlisted.cur : q && q.cur; if (!cur || cur === 'EUR' || h.pruCur === 'EUR') continue;
    const fc = cur === 'GBp' || cur === 'GBX' ? 'GBP' : cur, div = fc !== cur ? 100 : 1;
    for (const o of h.orders || []) { if (!o.i || o.fxSet || o.fxEcb) continue; const b = await ecbRate(fc, E.iso(o.i)); if (b) { o.fx = b.r / div; o.fxEcb = 1; changed = true; continue; } if (o.fx != null) continue; const c = await closeOn(fc + 'EUR=X', o.i); if (c) { o.fx = c.price / div; changed = true; } }
  }
  if (changed) { ui.pfs = {}; try { keep(); } catch (e) {} }
  return changed;
}
const isUnlisted = h => !!h.unlisted;
function manualQuote(h) { const u = h.unlisted; return { price: u.price, prev: u.price, cur: u.cur || 'EUR', name: h.name, series: [u.price, u.price], t: Date.now(), manual: true, at: u.i }; }
function syncPos(h) { if (h.orders && h.orders.length) { const p = E.position(h); h.qty = p.qty; h.pru = p.qty ? Math.round(p.pru * 10000) / 10000 : 0; } return h; }
const oid = () => 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const dec = v => typeof v === 'number' ? v : v == null || !String(v).trim() ? 0 : E.calcul(v);
/* clôture d'un jour (ou la dernière des 7 jours d'avant) : dans les clôtures gardées si elles couvrent ce jour, sinon chez Yahoo */
async function closeOn(sym, i) {
  const s = clOf(sym); if (s && s.d[0] <= i && s.d[s.d.length - 1] >= i) { let best = null; s.d.forEach((d, n) => { if (d <= i && d >= i - 7) best = { price: s.c[n], exact: d === i }; }); if (best) return best; }
  try {
    const j = JSON.parse(await get('https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(sym) + '?period1=' + (i - 7) * 86400 + '&period2=' + (i + 1) * 86400 + '&interval=1d'));
    const r = j.chart.result[0], c = r.indicators.quote[0].close; let best = null;
    (r.timestamp || []).forEach((t, n) => { const d = E.toDay(new Date(t * 1000).toISOString().slice(0, 10)); if (d <= i && c[n] != null) best = { price: Math.round(c[n] * 10000) / 10000, exact: d === i }; });
    return best;
  } catch (e) { return null; }
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  newHolding: () => { ui.preEnv = null; ui.form = nf(); ui.search = { q: '', results: [], busy: false, error: '' }; ui.sheet = 'holding'; ui.flash = ''; },
  search: () => { search(); return true; },
  pick: (v, el) => { ui.form = Object.assign(nf(), { sym: v, name: el.dataset.n, qty: '', pru: '', date: E.iso(T()), fees: '', bank: '', pruCur: '' }, ui.preEnv || {}); },
  pickManual: () => { ui.form = Object.assign(nf(), { sym: '', manual: true, qty: '', pru: '', date: E.iso(T()), fees: '', bank: '' }, ui.preEnv || {}); },
  pickUnlisted: () => { ui.form = Object.assign(nf(), { sym: '', unlisted: true, name: '', cur: 'USD', uprice: '', qty: '', pru: '', date: E.iso(T()), fees: '', bank: '', pruCur: '' }, ui.preEnv || {}); },
  editHolding: v => { const h = S.invest.holdings[Number(v)]; ui.form = Object.assign(nf(), { alias: h.alias || '', ter: h.ter != null ? num(h.ter, 2) : '', k: Number(v), env: envOf(h), bank: h.bank || '', pruCur: h.pruCur || '', unlisted: !!h.unlisted, cur: h.unlisted ? h.unlisted.cur : '', uprice: h.unlisted ? plain(Math.round(h.unlisted.price * 100)) : '', hasOrders: !!(h.orders && h.orders.length), sym: h.sym, name: h.name, qty: String(h.qty).replace('.', ','), pru: h.pru ? String(h.pru).replace('.', ',') : '' }); ui.sheet = 'holding'; },
  saveHolding: async () => {
    const f = ui.form, sym = f.unlisted ? (f.sym && f.sym.startsWith('X:') ? f.sym : 'X:' + norm(f.name).toUpperCase()) : (f.sym || '').trim().toUpperCase(), q = dec(f.qty), up = f.unlisted ? dec(f.uprice) : 0; let pru = f.pru ? dec(f.pru) : 0, fees = f.fees ? dec(f.fees) : 0;
    if (f.unlisted && !String(f.name || '').trim()) { f.error = 'Indiquez le nom du titre.'; return; } if (f.unlisted && !(up > 0)) { f.error = 'Indiquez la valeur actuelle d\'une part.'; return; } if (f.unlisted && f.k === undefined && !f.pru) { f.error = 'Indiquez le prix d\'achat (pas de cours public à reprendre).'; return; }
    const isNew = f.k === undefined, fixed = !isNew && f.hasOrders;
    if (!sym) { f.error = 'Indiquez le symbole.'; return; } if (!fixed && !(q > 0)) { f.error = 'Quantité invalide.'; return; } if (!(pru >= 0) || !(fees >= 0)) { f.error = 'Prix ou frais invalides.'; return; }
    const day = isNew && f.date ? E.toDay(f.date) : null; if (day !== null && day > T()) { f.error = 'La date ne peut pas être dans le futur.'; return; }
    let guess = false;
    if (isNew && !f.pru && !f.unlisted) { f.busy = true; f.error = ''; render(); const c = await closeOn(sym, day); f.busy = false; if (!c) { f.error = 'Cours introuvable pour ce jour : saisissez le prix.'; render(); return true; } pru = c.price; guess = true; }
    let pIn = null, fIn = null, rate = null;
    if (isNew && day !== null && f.nat && f.nat !== 'EUR' && ((f.pru && f.pc === 'EUR') || (fees && f.fc === 'EUR'))) { if (f.pru && f.pc === 'EUR') pIn = pru; if (fees && f.fc === 'EUR') fIn = fees; const a = await toNat(pIn || 0, pIn != null, f.nat, day), b = await toNat(fIn || 0, fIn != null, f.nat, day); if (!a || !b) { f.error = 'Taux de change introuvable : saisissez en ' + curLab(f.nat) + '.'; render(); return true; } if (pIn != null) pru = a.v; if (fIn != null) fees = b.v; rate = a.r || b.r; }
    const n = E.copy(S), old = isNew ? {} : n.invest.holdings[f.k], h = Object.assign({}, old, { sym, name: f.name || old.name || '', env: f.env || envOf(old) || '', bank: (f.bank || '').trim(), pruCur: f.pruCur || undefined, above: old.above || 0, below: old.below || 0 });
    if (f.unlisted) { h.unlisted = { price: up, cur: f.cur || 'EUR', i: T() }; n.invest.cache[sym] = manualQuote(h); }
    if (String(f.ter || '').trim() !== '') { const r = dec(f.ter); if (r >= 0 && r < 10) h.ter = r; } else delete h.ter;
    if (String(f.alias || '').trim()) h.alias = String(f.alias).trim().slice(0, 40); else delete h.alias;
    delete h.acc;
    { const av = envOf(h) === 'Assurance vie' && (n.savings || []).find(a => a.type === 'av' && (a.bank || '') === h.bank); if (av) h.avId = av.id; else delete h.avId; }
    rememberBank(n, f.bank);
    const eurAmt = f.eur ? Math.abs(dec(f.eur)) : 0;
    if (isNew) { Object.assign(h, { qty: q, pru, orders: day === null ? [] : [Object.assign({ id: oid(), i: day, side: 'buy', qty: q, price: pru, fees, guess }, pIn != null ? { pIn } : {}, fIn != null ? { fIn } : {}, eurAmt > 0 && q * pru + fees > 0 ? { fx: eurAmt / (q * pru + fees), fxSet: true } : rate ? { fx: rate, fxEcb: 1 } : {})] }); syncPos(h); }
    else if (!fixed) Object.assign(h, { qty: q, pru });
    if (isNew) n.invest.holdings.push(h); else n.invest.holdings[f.k] = h;
    ui.pfs = {}; commit(n, guess ? 'Ligne enregistrée, prix estimé à ' + num(pru) : 'Ligne enregistrée'); refresh(false); return true;
  },
  deleteHolding: () => { const n = E.copy(S); n.invest.holdings.splice(ui.form.k, 1); commit(n, 'Ligne retirée'); return true; }
});
