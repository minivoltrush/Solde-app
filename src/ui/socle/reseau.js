/* Socle · réseau : GET et POST via Android (sinon fetch), sources ouvertes (change BCE, ISIN OpenFIGI, inflation Insee).
   Dépend de : BR (pont Android), netUrl (acces.js). Java : Acces.java fixe la liste des adresses permises et les accès coupés.
   Règle : chaque requête répond par window.__httpDone(id, code, texte) ou expire. */
const waiting = {}; let reqId = 0;
window.__httpDone = (id, code, body) => { const w = waiting[id]; delete waiting[id]; if (!w) return; if (code >= 200 && code < 300) return w.ok(body); const er = new Error('HTTP ' + code); er.code = code; er.body = body; w.ko(er); };
/* un accès coupé : refusé ici, avant même Android */
const netNo = () => Promise.reject(Object.assign(new Error('accès coupé'), { cut: true }));
function get(url) {
  if (!netUrl(url)) return netNo();
  if (BR && BR.get) return new Promise((ok, ko) => { const id = ++reqId; waiting[id] = { ok, ko }; BR.get(url, id); setTimeout(() => { if (waiting[id]) { delete waiting[id]; ko(new Error('délai')); } }, 15000); });
  return fetch(url).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); });
}
function post(url, body) {
  if (!netUrl(url)) return netNo();
  if (BR && BR.post) return new Promise((ok, ko) => { const id = ++reqId; waiting[id] = { ok, ko }; BR.post(url, body, id); setTimeout(() => { if (waiting[id]) { delete waiting[id]; ko(new Error('délai')); } }, 15000); });
  return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); });
}
async function ecbRate(cur, iso) {
  try { const j = JSON.parse(await get('https://api.frankfurter.dev/v1/' + (iso || 'latest') + '?from=' + cur + '&to=EUR')); const r = j.rates && j.rates.EUR; return r > 0 ? { r, d: j.date } : null; } catch (e) { return null; }
}
const FIGI_X = { FP: '.PA', NA: '.AS', BB: '.BR', GY: '.DE', GR: '.DE', IM: '.MI', LN: '.L', SW: '.SW', SM: '.MC', PL: '.LS', US: '', UN: '', UW: '', UQ: '', UR: '' };
async function figiIsin(isin) {
  try {
    const j = JSON.parse(await post('https://api.openfigi.com/v3/mapping', JSON.stringify([{ idType: 'ID_ISIN', idValue: isin }])));
    const D = (j[0] && j[0].data) || [], seen = new Set(), out = [];
    D.filter(x => x.ticker && FIGI_X[x.exchCode] != null).sort((a, b) => Object.keys(FIGI_X).indexOf(a.exchCode) - Object.keys(FIGI_X).indexOf(b.exchCode)).forEach(x => { const sym = x.ticker.replace(/\s+/g, '-') + FIGI_X[x.exchCode]; if (seen.has(sym)) return; seen.add(sym); out.push({ sym, name: x.name || sym, ex: x.exchCode + ' · OpenFIGI', type: /ETP|ETF/.test(x.securityType2 || x.securityType || '') ? 'ETF' : x.securityType2 || 'Titre' }); });
    return out.slice(0, 6);
  } catch (e) { return []; }
}
/* Inflation sur un an, Insee (indice des prix à la consommation, ensemble, glissement annuel) */
async function loadInflation(force) {
  const A = S.settings.inflAuto; if (!force && A && Date.now() - A.t < 7 * 864e5) return;
  try { const x = await get('https://bdm.insee.fr/series/sdmx/data/SERIES_BDM/011814133?lastNObservations=1'); const m = x.match(/TIME_PERIOD="(\d{4})-(\d{2})"\s+OBS_VALUE="(-?[\d.]+)"/); if (m) { S.settings.inflAuto = { v: Number(m[3]), y: Number(m[1]), m: Number(m[2]) - 1, t: Date.now() }; try { keep(); } catch (e) {} render(); } } catch (e) {}
}
const inflNow = () => S.settings.infl != null ? S.settings.infl : S.settings.inflAuto ? S.settings.inflAuto.v : INFL;
const inflSrc = () => S.settings.infl != null ? 'saisie par vous' : S.settings.inflAuto ? 'Insee, ' + MOIS_L[S.settings.inflAuto.m] + ' ' + S.settings.inflAuto.y : 'Insee, octobre 2026';
