/* Solde : « Ce que vous possédez vraiment » (BETA, option settings.xray). Pur, testé sous Node (test/xray.js).
   Regarde à travers les fonds indiciels : chaque ligne de Bourse est rattachée à l'indice qu'elle suit (symbole connu, sinon son nom),
   et sa valeur répartie selon les principales entreprises, les pays et les secteurs de cet indice. Une action détenue en direct compte
   pour son entreprise, son pays et son secteur ; une entreprise vue à travers plusieurs lignes est additionnée (le recouvrement).
   La table est embarquée, sans réseau : des ordres de grandeur des indices (XR_DATE), pas la composition exacte d'un fonds, qui
   s'écarte de son indice (réplication synthétique d'un ETF éligible au PEA, filtre ESG). Elle se met à jour avec les versions.
   Rend des centimes. Ne dépend de rien. */
(function (root) {
'use strict';
function makeXray() {
const XR_DATE = '2025';
/* entreprises : nom, pays du siège, secteur */
const XR_CO = {
  NVDA: ['Nvidia', 'États-Unis', 'Technologie'], AAPL: ['Apple', 'États-Unis', 'Technologie'], MSFT: ['Microsoft', 'États-Unis', 'Technologie'],
  AMZN: ['Amazon', 'États-Unis', 'Conso. cyclique'], GOOGL: ['Alphabet (Google)', 'États-Unis', 'Communication'], AVGO: ['Broadcom', 'États-Unis', 'Technologie'],
  META: ['Meta', 'États-Unis', 'Communication'], TSLA: ['Tesla', 'États-Unis', 'Conso. cyclique'], JPM: ['JPMorgan', 'États-Unis', 'Finance'],
  LLY: ['Eli Lilly', 'États-Unis', 'Santé'], BRK: ['Berkshire Hathaway', 'États-Unis', 'Finance'], COST: ['Costco', 'États-Unis', 'Conso. de base'],
  NFLX: ['Netflix', 'États-Unis', 'Communication'],
  TSM: ['TSMC', 'Taïwan', 'Technologie'], TCEHY: ['Tencent', 'Chine', 'Communication'], SMSN: ['Samsung', 'Corée du Sud', 'Technologie'],
  BABA: ['Alibaba', 'Chine', 'Conso. cyclique'], SKH: ['SK hynix', 'Corée du Sud', 'Technologie'], HDB: ['HDFC Bank', 'Inde', 'Finance'],
  XIA: ['Xiaomi', 'Chine', 'Technologie'], REL: ['Reliance Industries', 'Inde', 'Énergie'], IBN: ['ICICI Bank', 'Inde', 'Finance'],
  CCB: ['China Construction Bank', 'Chine', 'Finance'],
  ASML: ['ASML', 'Pays-Bas', 'Technologie'], SAP: ['SAP', 'Allemagne', 'Technologie'], NESN: ['Nestlé', 'Suisse', 'Conso. de base'],
  ROG: ['Roche', 'Suisse', 'Santé'], NOVN: ['Novartis', 'Suisse', 'Santé'], AZN: ['AstraZeneca', 'Royaume-Uni', 'Santé'],
  HSBA: ['HSBC', 'Royaume-Uni', 'Finance'], SHEL: ['Shell', 'Royaume-Uni', 'Énergie'], SIE: ['Siemens', 'Allemagne', 'Industrie'],
  MC: ['LVMH', 'France', 'Conso. cyclique'], SU: ['Schneider Electric', 'France', 'Industrie'], TTE: ['TotalEnergies', 'France', 'Énergie'],
  AIR: ['Airbus', 'Pays-Bas', 'Industrie'], SAF: ['Safran', 'France', 'Industrie'], AI: ['Air Liquide', 'France', 'Matériaux'],
  OR: ['L\'Oréal', 'France', 'Conso. de base'], SAN: ['Sanofi', 'France', 'Santé'], BNP: ['BNP Paribas', 'France', 'Finance'], CS: ['AXA', 'France', 'Finance']
};
/* indices : nom, nombre d'entreprises environ, principales positions (%), pays (%), secteurs (%) ; ordres de grandeur de XR_DATE */
const XR_IDX = {
  world: { l: 'MSCI World', n: 1300,
    top: { NVDA: 5.3, AAPL: 4.8, MSFT: 4.3, GOOGL: 3.4, AMZN: 2.8, AVGO: 1.8, META: 1.8, TSLA: 1.5, JPM: .9, LLY: .8 },
    pays: { 'États-Unis': 72, 'Japon': 5.2, 'Royaume-Uni': 3.4, 'Canada': 3.2, 'France': 2.5, 'Suisse': 2.3, 'Allemagne': 2.2, 'Australie': 1.6, 'Pays-Bas': 1.2, 'Autres': 6.4 },
    sect: { 'Technologie': 27, 'Finance': 17, 'Industrie': 11.5, 'Conso. cyclique': 10, 'Santé': 9.5, 'Communication': 8.5, 'Conso. de base': 5.5, 'Énergie': 3.5, 'Matériaux': 3, 'Services publics': 2.6, 'Immobilier': 1.9 } },
  sp500: { l: 'S&P 500', n: 500,
    top: { NVDA: 7.5, AAPL: 6.6, MSFT: 6.2, GOOGL: 4.8, AMZN: 3.9, AVGO: 2.6, META: 2.6, TSLA: 2.1, BRK: 1.6, JPM: 1.4 },
    pays: { 'États-Unis': 100 },
    sect: { 'Technologie': 34, 'Finance': 13.5, 'Conso. cyclique': 10.5, 'Communication': 10, 'Santé': 9.8, 'Industrie': 8, 'Conso. de base': 5, 'Énergie': 3, 'Services publics': 2.4, 'Immobilier': 2, 'Matériaux': 1.8 } },
  ndx: { l: 'Nasdaq-100', n: 100,
    top: { NVDA: 9.5, AAPL: 8.5, MSFT: 7.8, GOOGL: 6.2, AMZN: 5.5, AVGO: 5, META: 3.5, TSLA: 3.3, COST: 2.3, NFLX: 2.2 },
    pays: { 'États-Unis': 97, 'Pays-Bas': 1, 'Royaume-Uni': 1, 'Autres': 1 },
    sect: { 'Technologie': 60, 'Communication': 15, 'Conso. cyclique': 13, 'Santé': 5, 'Conso. de base': 4, 'Industrie': 2.5, 'Services publics': .5 } },
  em: { l: 'MSCI Emerging Markets', n: 1200,
    top: { TSM: 10, TCEHY: 4.7, SMSN: 3.5, BABA: 3, SKH: 1.6, HDB: 1.4, XIA: 1.3, REL: 1.1, IBN: .9, CCB: .9 },
    pays: { 'Chine': 27, 'Taïwan': 20, 'Inde': 17, 'Corée du Sud': 11, 'Brésil': 4.3, 'Arabie saoudite': 3.3, 'Afrique du Sud': 3.2, 'Mexique': 2, 'Émirats arabes unis': 1.4, 'Autres': 10.8 },
    sect: { 'Technologie': 26, 'Finance': 23, 'Conso. cyclique': 13, 'Communication': 10, 'Industrie': 7, 'Matériaux': 6, 'Énergie': 4.3, 'Conso. de base': 4.2, 'Santé': 3.3, 'Services publics': 2.4, 'Immobilier': .8 } },
  europe: { l: 'STOXX Europe 600', n: 600,
    top: { ASML: 2.5, SAP: 2.1, NESN: 1.9, ROG: 1.9, NOVN: 1.9, AZN: 1.9, HSBA: 1.8, SHEL: 1.6, SIE: 1.5, MC: 1.2 },
    pays: { 'Royaume-Uni': 22, 'France': 15, 'Suisse': 14, 'Allemagne': 14, 'Pays-Bas': 7, 'Suède': 5.5, 'Italie': 5, 'Espagne': 5, 'Danemark': 3.5, 'Autres': 9 },
    sect: { 'Finance': 23, 'Industrie': 19, 'Santé': 13, 'Conso. de base': 9, 'Conso. cyclique': 8, 'Technologie': 7, 'Matériaux': 5.5, 'Énergie': 4.5, 'Services publics': 4.5, 'Communication': 4, 'Immobilier': 2.5 } },
  cac: { l: 'CAC 40', n: 40,
    top: { MC: 10, SU: 7.5, TTE: 7, AIR: 6.5, SAF: 6, AI: 6, OR: 6, SAN: 5.5, BNP: 4.5, CS: 4.5 },
    pays: { 'France': 90, 'Pays-Bas': 9, 'Autres': 1 },
    sect: { 'Industrie': 24, 'Conso. cyclique': 20, 'Finance': 11, 'Conso. de base': 10, 'Santé': 9, 'Matériaux': 8, 'Énergie': 7, 'Technologie': 5, 'Services publics': 3, 'Communication': 2.5, 'Immobilier': .5 } }
};
/* symboles connus : fonds → indice suivi, action → entreprise */
const XR_FUND = {
  'CW8.PA': 'world', 'EWLD.PA': 'world', 'WPEA.PA': 'world', 'DCAM.PA': 'world', 'MWRD.PA': 'world', 'IWDA.AS': 'world', 'SWDA.L': 'world', 'EUNL.DE': 'world',
  'ESE.PA': 'sp500', 'PE500.PA': 'sp500', 'PSP5.PA': 'sp500', '500.PA': 'sp500', 'CSPX.L': 'sp500', 'VUSA.AS': 'sp500', 'SPY': 'sp500', 'VOO': 'sp500', 'IVV': 'sp500',
  'PUST.PA': 'ndx', 'PANX.PA': 'ndx', 'ANX.PA': 'ndx', 'CNDX.L': 'ndx', 'QQQ': 'ndx',
  'PAEEM.PA': 'em', 'AEEM.PA': 'em', 'EMIM.AS': 'em', 'IEMA.L': 'em',
  'ETZ.PA': 'europe', 'MEUD.PA': 'europe', 'EXSA.DE': 'europe',
  'CAC.PA': 'cac', 'C40.PA': 'cac', 'CACC.PA': 'cac'
};
const XR_STOCK = {
  'AAPL': 'AAPL', 'NVDA': 'NVDA', 'MSFT': 'MSFT', 'AMZN': 'AMZN', 'GOOGL': 'GOOGL', 'GOOG': 'GOOGL', 'META': 'META', 'TSLA': 'TSLA', 'AVGO': 'AVGO', 'JPM': 'JPM',
  'LLY': 'LLY', 'BRK-B': 'BRK', 'COST': 'COST', 'NFLX': 'NFLX', 'TSM': 'TSM', '2330.TW': 'TSM', '0700.HK': 'TCEHY', '005930.KS': 'SMSN', 'BABA': 'BABA', '9988.HK': 'BABA',
  'ASML': 'ASML', 'ASML.AS': 'ASML', 'SAP': 'SAP', 'SAP.DE': 'SAP', 'NESN.SW': 'NESN', 'ROG.SW': 'ROG', 'NOVN.SW': 'NOVN', 'AZN.L': 'AZN', 'HSBA.L': 'HSBA', 'SHEL.L': 'SHEL', 'SIE.DE': 'SIE',
  'MC.PA': 'MC', 'SU.PA': 'SU', 'TTE.PA': 'TTE', 'AIR.PA': 'AIR', 'SAF.PA': 'SAF', 'AI.PA': 'AI', 'OR.PA': 'OR', 'SAN.PA': 'SAN', 'BNP.PA': 'BNP', 'CS.PA': 'CS'
};
/* l'indice d'un fonds : symbole connu, sinon son nom (MSCI World, S&P 500, Nasdaq, émergents, STOXX Europe 600, CAC 40) */
function xrIndex(sym, name) {
  if (XR_FUND[sym]) return XR_FUND[sym];
  const n = String(name || '').toLowerCase();
  if (/msci world|\bmonde\b|\bworld\b/.test(n) && !/emerg/.test(n)) return 'world';
  if (/s&p ?500|s&amp;p ?500|\bsp ?500\b/.test(n)) return 'sp500';
  if (/nasdaq/.test(n)) return 'ndx';
  if (/emerg|émerg/.test(n)) return 'em';
  if (/stoxx europe 600|stoxx 600|msci europe\b/.test(n)) return 'europe';
  if (/cac ?40/.test(n)) return 'cac';
  return null;
}
const xrStock = sym => XR_STOCK[sym] || (XR_CO[sym] ? sym : null);
/* lines : [{ sym, name, v : valeur en centimes }] ; rend les entreprises (fusionnées entre lignes, avec leurs « via »), le reste de chaque
   indice, les pays et les secteurs (lignes non reconnues : « Non classé »), la part reconnue et les lignes non reconnues */
function xray(lines) {
  const cos = {}, rest = [], pays = {}, sect = {}, unknown = [], idx = {}; let tot = 0, known = 0;
  const addCo = (id, v, via) => { const c = cos[id] || (cos[id] = { id, l: XR_CO[id][0], c: XR_CO[id][1], s: XR_CO[id][2], v: 0, via: [] }); c.v += v; c.via.push(via); };
  const addW = (o, w, v) => Object.entries(w).forEach(([k, p]) => { o[k] = (o[k] || 0) + v * p / 100; });
  (lines || []).filter(x => x.v > 0).forEach(x => {
    tot += x.v; const k = xrIndex(x.sym, x.name), st = k ? null : xrStock(x.sym);
    if (k) { const I = XR_IDX[k]; known += x.v; idx[k] = (idx[k] || 0) + x.v; let top = 0;
      Object.entries(I.top).forEach(([id, p]) => { const v = x.v * p / 100; top += v; addCo(id, v, { sym: x.sym, name: x.name, idx: I.l, v }); });
      rest.push({ sym: x.sym, name: x.name, idx: I.l, n: I.n - Object.keys(I.top).length, v: x.v - top }); addW(pays, I.pays, x.v); addW(sect, I.sect, x.v); }
    else if (st) { known += x.v; addCo(st, x.v, { sym: x.sym, name: x.name, direct: true, v: x.v }); const C = XR_CO[st]; pays[C[1]] = (pays[C[1]] || 0) + x.v; sect[C[2]] = (sect[C[2]] || 0) + x.v; }
    else { unknown.push({ sym: x.sym, name: x.name, v: x.v }); pays['Non classé'] = (pays['Non classé'] || 0) + x.v; sect['Non classé'] = (sect['Non classé'] || 0) + x.v; }
  });
  const R = v => Math.round(v), list = o => Object.entries(o).map(([l, v]) => ({ l, v: R(v) })).filter(x => x.v > 0).sort((a, b) => (a.l === 'Non classé') - (b.l === 'Non classé') || (a.l === 'Autres') - (b.l === 'Autres') || b.v - a.v);
  const C = Object.values(cos).map(c => Object.assign(c, { v: R(c.v), via: c.via.map(w => Object.assign(w, { v: R(w.v) })) })).sort((a, b) => b.v - a.v);
  return { tot, known, cos: C, rest: rest.map(r => Object.assign(r, { v: R(r.v) })), pays: list(pays), sect: list(sect), unknown, idx: Object.entries(idx).map(([k, v]) => ({ k, l: XR_IDX[k].l, v })).sort((a, b) => b.v - a.v),
    overlap: C.filter(c => c.via.length > 1) };
}
return { xray, xrIndex, xrStock, XR_IDX, XR_CO, XR_DATE };
}
if (typeof module !== 'undefined') module.exports = makeXray; else Object.assign(root.Engine, makeXray());
})(this);
