/* Solde : calculateur de reste à vivre et suivi d'investissements. Données sur l'appareil uniquement. */
(function () {
'use strict';
/* Socle · état de l'app : S (données), ui (état d'interface), chargement, sauvegarde (save), validation (commit), journal d'audit des soldes.
   Dépend de : E (calc/engine.js), makeHistory (calc/history.js). Fragment de l'IIFE assemblée par build.py.
   Règle : toute modification passe par save() ou commit() ; save() met aussi à jour l'historique du montant par jour, la semaine figée, les fins de cycle, les comptes, les paliers, les projets, puis Android.
   S s'écrit par keep() : dans le WebView (localStorage) et, Miroir vers le PC actif, au serveur du téléphone (BR.mirrorPut, reglages/miroir.js).
   Mode test (socle/mode-test.js) : S vient de E.demo et s'écrit sous DEMO_KEY, jamais sous KEY ni vers le PC. */
const E = window.Engine, KEY = 'solde.v2', BR = window.AndroidBridge || null;
const PV = window.Previsionnel; /* calc/previsionnel.js : à recevoir, à débiter */
/* Fonction optionnelle activée d'office (Réglages › Fonctions optionnelles) : coupée seulement par S.settings[k] === false.
   Clés : cascade (« D'où vient ce chiffre ? »), abos (analyse des abonnements), frise (prévisionnel), bilan (bilan d'un cycle), compare (comparer les cycles), dort (l'argent qui dort). */
const featOn = k => !S || !S.settings || S.settings[k] !== false;
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let S = null, prev = null, storageOk = true, shownSheet = null;
/* historique des soldes : src/history.js */
const HX = makeHistory(E, () => S, () => T(), { rbIsMonthly: o => rbIsMonthly(o) });
const { hOp, hActW, hActLen, hTs, hActSplit, hPlanned, dlyDay, hPayIn, hChain, hSpend, dayTs, ecartWord, weekStat, weekMon, weekBudget, weekSet, weekDays, pocket, pkStreak, hTransfers, hOdd, hPunct, hRate, realPace, dailyEstimate, dailyStats, hRise, hWeekType, hGhost, hSpread, hCone, hCycleStats, hSleep } = HX;
/* Journal des modifications de soldes bancaires : gardé à part (survit à « Annuler », hors sauvegarde) */
let auditBal = null, auditSrc = '';
const AUD_KEY = 'solde.audit', ACT_LAB = { undo: 'Annulation', saveUpdate: 'Mise à jour des soldes', moveSave: 'Virement', moveDel: 'Virement supprimé', confirmImport: 'Import', histMove: 'Virement (historique)', saveBank: 'Banque modifiée', delBank: 'Banque supprimée' };
function audLoad() { try { return JSON.parse(localStorage.getItem(AUD_KEY) || '[]'); } catch (e) { return []; } }
function audSnap() { const o = {}; (S && S.banks || []).forEach(b => { o[b.id] = b.balance; }); return o; }
function audTrack() {
  if (!S) return; const cur = audSnap(), src = auditSrc || ACT_LAB[ui.lastAct] || 'Modification'; auditSrc = '';
  if (auditBal && !demo) { const ch = (S.banks || []).filter(b => auditBal[b.id] !== undefined && auditBal[b.id] !== b.balance).map(b => ({ n: b.name, a: auditBal[b.id], z: b.balance })); if (ch.length) try { localStorage.setItem(AUD_KEY, JSON.stringify(audLoad().concat([{ t: Date.now(), s: src, c: ch }]).slice(-300))); } catch (e) {} }
  auditBal = cur;
}
const ui = { sub: '', coach: null, detail: null, tab: 'home', sheet: null, form: {}, range: 'cycle', hover: null, flash: '', error: '', resetArm: false,
  ob: { step: 0, notif: true, banks: [{ name: 'Banque principale', balance: '' }], pay: '', payDay: '27', salary: '', daily: true, dailyAmount: '13,00' },
  search: { q: '', results: [], busy: false, error: '' }, invBusy: false, invError: '' };

/* Miroir vers le PC (reglages/miroir.js) : actif, chaque écriture part aussi au serveur du téléphone */
let mirLive = false;
/* Mode test : drapeau et données fictives à part (socle/mode-test.js) ; fixé au chargement, changé seulement en rechargeant la page */
const DEMO_ON = 'solde.demoOn', DEMO_KEY = 'solde.demo';
let demo = false;
function demoLoad() { let st = null; try { const t = localStorage.getItem(DEMO_KEY); if (t) st = E.normPay(JSON.parse(t)); } catch (e) {} if (!st || !(st.anchor >= T() - 7)) { st = E.demo(T()); try { localStorage.setItem(DEMO_KEY, JSON.stringify(st)); } catch (e) {} } S = st; }
function load() { try { demo = localStorage.getItem(DEMO_ON) === '1'; } catch (e) {} if (demo) return demoLoad(); try { const t = localStorage.getItem(KEY); if (t) { S = E.normPay(JSON.parse(t)); if (!S.notif.kinds) Object.assign(S.notif, { kinds: Object.assign({}, E.KINDS), hour: 20, minute: 0 }); } } catch (e) { storageOk = false; } }
function keep() { const t = JSON.stringify(S); if (demo) { localStorage.setItem(DEMO_KEY, t); return; } if (mirLive) try { BR.mirrorPut(t); } catch (e) {} localStorage.setItem(KEY, t); }
function dailyHistTrack() { if (!S || !S.daily) return; const H = S.dailyHist || (S.dailyHist = []), a = S.daily.on ? S.daily.amount : 0, t = T(), last = H[H.length - 1]; if (last && last.a === a) return; if (last && last.i === t) last.a = a; else H.push({ i: t, a }); }
function save() {
  HX.clear();
  try { audTrack(); } catch (e) {}
  try { dailyHistTrack(); weekAutoFreeze(); } catch (e) {}
  noteCycle(); try { syncAccounts(S); } catch (e) {} try { checkCaps(); } catch (e) {} try { checkProjects(); } catch (e) {}
  try { keep(); storageOk = true; } catch (e) { storageOk = false; }
  syncNotif();
}
function noteCycle() {
  if (!S) return; S.cycles = S.cycles || {};
  const s = E.summary(S, T()); if (S.cycles[s.pay.i] === undefined) S.cycles[s.pay.i] = s.eve.v;
}
function commit(next, msg) { prev = S; S = next; auditSrc = auditSrc || msg || ''; save(); ui.flash = msg || ''; ui.sheet = null; render(); }
/* Socle · formats : aujourd'hui (T), montants (centimes → texte), dates courtes, saisie des montants, noms des mois.
   Dépend de : E (jours), S.settings.hidden (montants masqués).
   Règle : montants en centimes partout ; T() est le jour local de l'appareil, en jours depuis 1970. */
function T() { const d = new Date(); return E.toDay(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')); }
/* opération attendue un jour passé, pas encore passée : jours de retard (le calcul la compte au plus tôt demain) */
const lateTxt = (e, t) => { const n = Math.max(0, t - e.late); return n ? n + ' j de retard' : 'attendue aujourd\'hui'; };
function fmt(c) { const n = (Math.abs(c) / 100).toFixed(2).split('.'); return (c < 0 ? '−' : '') + n[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ',' + n[1] + ' €'; }
const money = c => S.settings.hidden ? '•••• €' : fmt(c);
const signed = c => (c > 0 ? '+' : '') + money(c);
const tone = c => c > 0 ? 'up' : c < 0 ? 'down' : '';
const plain = c => (c / 100).toFixed(2).replace('.', ',');
function dm(i) { const p = E.parts(i); return (p.d === 1 ? '1er' : p.d) + ' ' + MOIS[p.m]; }
function parse(s) { const t = String(s).replace(/[\s €]/g, '').replace(',', '.'); if (t === '' || !/^-?\d*\.?\d*$/.test(t)) return NaN; return Math.round(Number(t) * 100); }
const days = n => n + (n > 1 ? ' jours' : ' jour');
const num = (v, d) => v.toFixed(d === undefined ? 2 : d).replace('.', ',');
/* Bourse « en chiffres » : frais, plus-values réalisées, argent investi, rythme mensuel (tout en euros) */
const MOIS_C = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MOIS_L = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/* Socle · réseau : GET et POST via Android (sinon fetch), sources ouvertes (change BCE, ISIN OpenFIGI, inflation Insee).
   Dépend de : BR (pont Android). Java : MainActivity.allowed() fixe la liste des hôtes permis.
   Règle : chaque requête répond par window.__httpDone(id, code, texte) ou expire. */
const waiting = {}; let reqId = 0;
window.__httpDone = (id, code, body) => { const w = waiting[id]; delete waiting[id]; if (!w) return; if (code >= 200 && code < 300) return w.ok(body); const er = new Error('HTTP ' + code); er.code = code; er.body = body; w.ko(er); };
function get(url) {
  if (BR && BR.get) return new Promise((ok, ko) => { const id = ++reqId; waiting[id] = { ok, ko }; BR.get(url, id); setTimeout(() => { if (waiting[id]) { delete waiting[id]; ko(new Error('délai')); } }, 15000); });
  return fetch(url).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); });
}
function post(url, body) {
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
/* Socle · icônes des réglages (Tabler Icons, licence MIT) et leurs couleurs. Données seulement. */
/* Icônes des réglages (Tabler Icons, licence MIT) */
const ICONS = {"pc": "<path d=\"M3 19h18\" /><path d=\"M5 7a1 1 0 0 1 1 -1h12a1 1 0 0 1 1 1v8a1 1 0 0 1 -1 1h-12a1 1 0 0 1 -1 -1z\" />", "prog": "<path d=\"M12 3v10\" /><path d=\"M8 9l4 4l4 -4\" /><path d=\"M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-4\" />", "calc": "<path d=\"M4 5a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z\" /><path d=\"M8 7h8v3h-8z\" /><path d=\"M8 14h.01\" /><path d=\"M12 14h.01\" /><path d=\"M16 14h.01\" /><path d=\"M8 17h.01\" /><path d=\"M12 17h.01\" /><path d=\"M16 17h.01\" />", "help": "<path d=\"M12 21a9 9 0 1 0 0 -18a9 9 0 0 0 0 18\" /><path d=\"M12 17v.01\" /><path d=\"M12 13.5a1.5 1.5 0 0 1 1 -1.5a2.6 2.6 0 1 0 -3 -4\" />", "ai": "<path d=\"M12 3c.6 4.4 2.6 6.4 7 7-4.4.6-6.4 2.6-7 7-.6-4.4-2.6-6.4-7-7 4.4-.6 6.4-2.6 7-7z\" /><path d=\"M19 16v4\" /><path d=\"M17 18h4\" />", "options": "<path d=\"M8 9a3 3 0 1 0 0 -6a3 3 0 0 0 0 6\" /><path d=\"M11 6h9\" /><path d=\"M16 21a3 3 0 1 0 0 -6a3 3 0 0 0 0 6\" /><path d=\"M4 18h9\" />", "banks": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" /> <path d=\"M3 21l18 0\" /> <path d=\"M3 10l18 0\" /> <path d=\"M5 6l7 -3l7 3\" /> <path d=\"M4 10l0 11\" /> <path d=\"M20 10l0 11\" /> <path d=\"M8 14l0 3\" /> <path d=\"M12 14l0 3\" /> <path d=\"M16 14l0 3\" />", "monthly": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" /> <path d=\"M4 12v-3a3 3 0 0 1 3 -3h13m-3 -3l3 3l-3 3\" /> <path d=\"M20 12v3a3 3 0 0 1 -3 3h-13m3 3l-3 -3l3 -3\" />", "pay": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" /> <path d=\"M7 15h-3a1 1 0 0 1 -1 -1v-8a1 1 0 0 1 1 -1h12a1 1 0 0 1 1 1v3\" /> <path d=\"M7 10a1 1 0 0 1 1 -1h12a1 1 0 0 1 1 1v8a1 1 0 0 1 -1 1h-12a1 1 0 0 1 -1 -1l0 -8\" /> <path d=\"M12 14a2 2 0 1 0 4 0a2 2 0 0 0 -4 0\" />", "daily": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" /> <path d=\"M4 19a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /> <path d=\"M15 19a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /> <path d=\"M17 17h-11v-14h-2\" /> <path d=\"M6 5l14 1l-1 7h-13\" />", "notif": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" /> <path d=\"M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3h-16a4 4 0 0 0 2 -3v-3a7 7 0 0 1 4 -6\" /> <path d=\"M9 17v1a3 3 0 0 0 6 0v-1\" />", "display": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" /> <path d=\"M10 12a2 2 0 1 0 4 0a2 2 0 0 0 -4 0\" /> <path d=\"M21 12c-2.4 4 -5.4 6 -9 6c-3.6 0 -6.6 -2 -9 -6c2.4 -4 5.4 -6 9 -6c3.6 0 6.6 2 9 6\" />", "data": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" /> <path d=\"M7 18a4.6 4.4 0 0 1 0 -9a5 4.5 0 0 1 11 2h1a3.5 3.5 0 0 1 0 7h-1\" /> <path d=\"M9 15l3 -3l3 3\" /> <path d=\"M12 12l0 9\" />", "hist": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" /> <path d=\"M12 8l0 4l2 2\" /> <path d=\"M3.05 11a9 9 0 1 1 .5 4m-.5 5v-5h5\" />", "trips": "<path d=\"M16 10h4a2 2 0 0 1 0 4h-4l-4 7h-3l2 -7h-4l-2 2h-3l2 -4l-2 -4h3l2 2h4l-2 -7h3l4 7\" />", "collect": "<path d=\"M3.604 7.197l7.138 -3.109a.96 .96 0 0 1 1.27 .527l4.924 11.902a1 1 0 0 1 -.514 1.304l-7.137 3.109a.96 .96 0 0 1 -1.271 -.527l-4.924 -11.903a1 1 0 0 1 .514 -1.304z\" /><path d=\"M15 4h1a1 1 0 0 1 1 1v3.5\" /><path d=\"M20 6c.264 .112 .52 .217 .768 .315a1 1 0 0 1 .53 1.311l-2.298 5.374\" />", "log": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" /> <path d=\"M13 5h8\" /> <path d=\"M13 9h5\" /> <path d=\"M13 15h8\" /> <path d=\"M13 19h5\" /> <path d=\"M3 5a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4\" /> <path d=\"M3 15a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4\" />"}, ICOL = {"pc": "#575A63", "prog": "#12907A", "help": "#7B3FB8", "ai": "#C96442", "collect": "#C2428A", "trips": "#0E8A9A", "banks": "#2236D9", "monthly": "#2236D9", "pay": "#0F7A36", "daily": "#0F7A36", "calc": "#2236D9", "notif": "#C8261B", "options": "#101114", "display": "#575A63", "data": "#575A63", "hist": "#575A63", "log": "#575A63"};
/* Socle · rendu : render() redessine tout l'écran depuis S et ui, rangées défilantes, icônes des réglages.
   Dépend de : écrans de chaque domaine (home, savings, invest, settings, onboarding), sheetHTML, guides et visite.
   Règle : l'écran est une fonction de S et ui ; render() vide le mémo de l'historique avant de dessiner. */
/* rangée de périodes défilante : la période choisie est amenée à l'écran, des fondus et une flèche montrent qu'on peut faire glisser */
function segsFix() {
  document.querySelectorAll('.segs-wrap').forEach(w => { const x = w.querySelector('.segs-x'); if (!x) return; const on = x.querySelector('.seg.on');
    if (on && !x._init) { x.scrollLeft = Math.max(0, on.offsetLeft - (x.clientWidth - on.offsetWidth) / 2); }
    const upd = () => { w.classList.toggle('more-l', x.scrollLeft > 4); w.classList.toggle('more-r', x.scrollLeft + x.clientWidth < x.scrollWidth - 4); };
    if (!x._init) { x._init = true; x.addEventListener('scroll', upd, { passive: true }); } upd(); });
}
function render() {
  HX.clear();
  if (S && !auditBal) auditBal = audSnap();
  document.documentElement.classList.toggle('oled', !!(S && S.settings && S.settings.oled)); document.documentElement.classList.toggle('demo', demo);
  { const L = (() => { try { return liveState(); } catch (e) { return null; } })(), R = document.documentElement.style; ui.live = L; if (L) { R.setProperty('--cyc', L.col); R.setProperty('--cyc2', L.col2); } else { R.removeProperty('--cyc'); R.removeProperty('--cyc2'); } }
  const app = $('#app'), f = document.activeElement, fid = f && f.id, pos = f && f.selectionStart;
  const sh = document.querySelector('.sheet'), top = sh ? sh.scrollTop : 0;
  if (!S) app.innerHTML = onboarding() + sheetHTML();
  else {
    const tabs = [['home', 'Solde'], ['savings', 'Épargne'], ['invest', 'Bourse'], ['settings', 'Réglages']], k = tabs.findIndex(t => t[0] === ui.tab);
    app.innerHTML = { home, savings, invest, settings }[ui.tab]() +
      (ui.flash && !ui.sheet ? `<div class="flash glass" role="status"><span class="grow" style="font-size:13px;font-weight:600;display:flex;gap:7px;align-items:center">${ui.flash.startsWith('AI:') ? aiIco(18).replace('currentColor', '#C96442') + esc(ui.flash.slice(3)) : esc(ui.flash)}</span>${prev ? '<button class="btn pri" data-a="undo">Annuler</button>' : ''}<button class="btn" data-a="noflash" aria-label="Fermer">×</button></div>` : '') +
      `<nav class="tabs" aria-label="Navigation"><div class="bar glass"><div class="pill" style="transform:translateX(${k * 100}%)"></div>${tabs.map(([id, l]) => `<button class="tab" data-a="tab" data-v="${id}" aria-current="${ui.tab === id ? 'page' : 'false'}">${l}</button>`).join('')}</div>${ui.tab === 'home' && !ui.view ? '<button class="fab glass" data-a="newExtra" aria-label="Ajouter une opération exceptionnelle">+</button>' : ui.tab === 'invest' ? '<button class="fab glass" data-a="newHolding" aria-label="Ajouter une ligne">+</button>' : ui.tab === 'savings' ? '<button class="fab glass" data-a="newSaving" aria-label="Ajouter un livret">+</button>' : ''}</nav>` + sheetHTML();
  }
  if (S) { app.insertAdjacentHTML('beforeend', (demo ? demoBand() : '') + wizHTML() + pwHTML() + avHTML() + bgHTML() + pickerHTML()); ui.wizSeen = !!(ui.wiz || ui.pw || ui.av || ui.bg); if (ui.picker) pickFilter(); }
  const s2 = document.querySelector('.sheet'); if (s2 && top) s2.scrollTop = top;
  coach(); guideShow();
  const auto = !ui.guide && document.querySelector('.sheet.enter [data-auto]'); if (auto) setTimeout(() => auto.focus(), 60); /* pas de clavier pendant un guide */
  try { segsFix(); } catch (e) {}
  if (fid) { const el = document.getElementById(fid); if (el) { el.focus({ preventScroll: true }); try { if (pos != null && el.setSelectionRange) el.setSelectionRange(pos, pos); } catch (e) {} } }
}
const icon = k => k === 'ai' && typeof claudeLogo === 'function' && claudeLogo() ? `<img class="ico" src="${claudeLogo()}" alt="" aria-hidden="true" style="object-fit:cover;background:#fff;box-shadow:0 0 0 1px #E3E4E8">` : `<span class="ico" style="background:${ICOL[k]}" aria-hidden="true"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[k]}</svg></span>`;
/* Socle · briques de formulaires et de feuilles : champ de montant, table des feuilles (sheetHTML), en-tête, champ, signe, formulaire vide.
   Dépend de : ui.form, ui.sheet, les fonctions xxxSheet de chaque domaine. */
function amountBox(id, value, attrs, cls, pre) {
  return `<div class="amount ${cls || ''}">${pre ? `<span class="num" style="font-size:36px">${pre}</span>` : ''}<input id="${id}" class="big" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${esc(value)}" ${attrs}><span class="num" style="font-size:24px">€</span></div>`;
}

function sheetHTML() {
  if (!ui.sheet) { shownSheet = null; return ''; }
  const enter = shownSheet !== ui.sheet ? ' enter' : ''; shownSheet = ui.sheet;
  const inner = { pend: pendSheet, week: weekSheet, rb: rbSheet, chk: chkSheet, aud: audSheet, rc: rcSheet, wif: wifSheet, proj: projSheet, move: moveSheet, histedit: histEditSheet, acct: acctSheet, sdetail: savingDetail, zbpick: zbPickSheet, patri: patriSheet, order: orderSheet, recv: recvSheet, trip: tripSheet, tripop: tripOpSheet, sop: sopSheet, srate: srateSheet, saving: savingSheet, pay: paySheet, detail: detailSheet, op: opSheet, update: updateSheet, bank: bankSheet, hbank: hBankSheet, rav: ravSheet, abo: aboSheet, prog: progSheet, holding: holdingSheet, import: importSheet }[ui.sheet]();
  return `<div class="scrim${enter}" data-a="close"></div><div class="sheet${enter}" role="dialog" aria-modal="true"><div class="grab"></div>${inner}</div>`;
}
const head = t => `<div style="display:flex;justify-content:space-between;align-items:center"><strong style="font-size:18px">${t}</strong><button class="link" data-a="close">Fermer</button></div>`;
const field = (label, id, key, type, extra) => `<label class="lab" for="${id}">${label}<input id="${id}" class="in" type="${type || 'text'}" value="${esc(ui.form[key])}" data-in="form" data-v="${key}" ${extra || ''}></label>`;
function signChips() { const f = ui.form; return `<div class="segs">${[['out', 'Dépense', 'r'], ['in', 'Rentrée', 'g']].map(([k, l, c]) => `<button class="seg ${c}${f.sign === k ? ' on' : ''}" data-a="formSet" data-k="sign" data-v="${k}" aria-pressed="${f.sign === k}">${l}</button>`).join('')}</div>`; }

const nf = () => ({ error: '' });
/* Socle · graphiques lisibles au doigt (scrubChart, scrubWrap) et leurs écouteurs.
   Dépend de : ui, formats. Utilisé par Épargne, Bourse, Historique, Patrimoine, la semaine. */
/* Courbe avec échelle discrète et lecture au doigt : glisser sur la courbe affiche la date et la valeur */
const SC = {};
function niceStep(r) { const e = Math.pow(10, Math.floor(Math.log10(r || 1))), f = r / e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e; }
/* o.rel : courbe en %, chaque point rapporté à sa référence (p.b s'il existe, sinon le premier point) par E.relPct ; ligne 0 % = la référence.
   Les valeurs d'origine restent dans ov et ob pour la bulle. */
function scrubChart(id, P, o) {
  o = o || {};
  if (o.rel) { const u0 = o.unit || '€', b0 = P[0].v; P = P.map(p => { const b = p.b != null ? p.b : b0; return { t: p.t, v: E.relPct(p.v, b), b: 0, ov: p.v, ob: b }; }); o = Object.assign({}, o, { unit: '%', u0, up: o.up != null ? o.up : P[P.length - 1].v >= 0 }); } const H = o.H || 150, W = 340, padT = 8, padB = 6, vals = P.map(p => p.v).concat(P.filter(p => p.b != null).map(p => p.b));
  let mn = Math.min(...vals), mx = Math.max(...vals); if (mx === mn) { mx += 1; mn -= 1; }
  const step = niceStep((mx - mn) / 3), ticks = []; for (let t = Math.ceil(mn / step) * step; t <= mx + 1e-9; t += step) ticks.push(t);
  const Y = v => padT + (1 - (v - mn) / (mx - mn)) * (H - padT - padB), X = k => k / (P.length - 1) * W;
  const path = P.map((p, k) => (k ? 'L' : 'M') + X(k).toFixed(1) + ' ' + Y(p.v).toFixed(1)).join(''), bp = P.some(p => p.b != null) ? P.map((p, k) => (k ? 'L' : 'M') + X(k).toFixed(1) + ' ' + Y(p.b).toFixed(1)).join('') : '';
  const up = o.up != null ? o.up : P[P.length - 1].v >= P[0].v, col = up ? '#0F7A36' : '#C8261B', unit = o.unit || '€';
  const ax = v => (Math.abs(step) >= 1 ? (Math.round(v) || 0).toLocaleString('fr-FR') : num(v)) + (unit === '€' ? ' €' : unit === '%' ? ' %' : '');
  SC[id] = { P, unit, Y, H, mn, mx, col, bl: o.bl || 'versé', u0: o.u0 };
  const mid = P[Math.floor((P.length - 1) / 2)], dl = i => dm(i) + (P[P.length - 1].t - P[0].t > 300 ? ' ' + String(E.parts(i).y).slice(2) : '');
  return `<div class="scrub" data-sc="${id}" style="position:relative;touch-action:pan-y;user-select:none;-webkit-user-select:none;margin-top:6px">
<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:${H}px;display:block;overflow:visible" role="img" aria-label="${esc(o.label || 'Évolution')}">${ticks.map(t => `<line x1="0" x2="${W}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}" stroke="#E3E4E8" stroke-width="1" stroke-dasharray="3 4" vector-effect="non-scaling-stroke"/>`).join('')}<path d="${path}V${H}H0Z" fill="${col}" fill-opacity=".09"/><path d="${path}" fill="none" stroke="${col}" stroke-width="2" vector-effect="non-scaling-stroke"/>${bp ? `<path d="${bp}" fill="none" stroke="#575A63" stroke-width="1.5" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>` : ''}</svg>
${ticks.map(t => `<span aria-hidden="true" style="position:absolute;right:0;top:${(Y(t) - 15).toFixed(0)}px;font-size:10.5px;color:#9A9CA3;background:#FDFDFCcc;padding:0 2px;border-radius:3px">${ax(t)}</span>`).join('')}
<i class="sc-line" style="position:absolute;top:0;bottom:0;width:1.5px;background:#101114;display:none;pointer-events:none"></i><i class="sc-dot" style="position:absolute;width:11px;height:11px;border-radius:50%;background:#fff;border:2.5px solid ${col};display:none;pointer-events:none;transform:translate(-50%,-50%)"></i>
<div class="sc-tip" style="position:absolute;top:-6px;display:none;pointer-events:none;background:#101114;color:#fff;border-radius:10px;padding:5px 9px;font-size:12.5px;line-height:1.25;white-space:nowrap;transform:translate(-50%,-100%);z-index:2"></div>
</div><div class="mut" style="display:flex;justify-content:space-between;font-size:11px;margin-top:3px"><span>${dl(P[0].t)}</span><span>${dl(mid.t)}</span><span>${dl(P[P.length - 1].t)}</span></div>`;
}
/* Couche de lecture au doigt réutilisable : P = points ({t, v}), o.Y = position verticale du point (px), o.fx = abscisse (0-1) si les points ne sont pas réguliers,
   o.tip = contenu de la bulle, o.panel = id d'un bloc à mettre à jour à la place de la bulle */
function scrubWrap(id, inner, P, o) {
  SC[id] = Object.assign({ P, unit: '€', bl: 'versé' }, o);
  return `<div class="scrub" data-sc="${id}" style="position:relative;touch-action:pan-y;user-select:none;-webkit-user-select:none">${inner}<i class="sc-line" style="position:absolute;top:0;bottom:0;width:1.5px;background:#101114;display:none;pointer-events:none"></i>${o.Y ? `<i class="sc-dot" style="position:absolute;width:11px;height:11px;border-radius:50%;background:#fff;border:2.5px solid ${o.col || '#101114'};display:none;pointer-events:none;transform:translate(-50%,-50%)"></i>` : ''}${o.panel ? '' : '<div class="sc-tip" style="position:absolute;top:-6px;display:none;pointer-events:none;background:#101114;color:#fff;border-radius:10px;padding:5px 9px;font-size:12.5px;line-height:1.25;white-space:nowrap;transform:translate(-50%,-100%);z-index:2"></div>'}</div>`;
}
function scrubAt(el, clientX) {
  const C = SC[el.dataset.sc]; if (!C) return; const r = el.getBoundingClientRect(), f = Math.max(0, Math.min(1, (clientX - r.left) / r.width)), n = C.P.length;
  let k = Math.round(f * (n - 1)); if (C.fx) { let best = 1e9; for (let j = 0; j < n; j++) { const dd = Math.abs(C.fx(j) - f); if (dd < best) { best = dd; k = j; } } }
  const p = C.P[k], x = (C.fx ? C.fx(k) : k / (n - 1)) * r.width;
  if (navigator.vibrate && C.lastK != null && C.lastK !== k && E.parts(C.P[C.lastK].t).m !== E.parts(p.t).m) try { navigator.vibrate(6); } catch (e) {}
  C.lastK = k;
  const ln = el.querySelector('.sc-line'), dot = el.querySelector('.sc-dot'), tip = el.querySelector('.sc-tip'), v = C.unit === '€' ? fmt(Math.round(p.v * 100)) : num(p.v) + ' ' + C.unit;
  ln.style.display = 'block'; ln.style.left = x + 'px'; if (dot) { dot.style.display = 'block'; dot.style.left = x + 'px'; dot.style.top = C.Y(p.v, k) + 'px'; }
  if (C.panel) { const pn = document.getElementById(C.panel); if (pn) { pn.innerHTML = C.panelFn(k); pn.classList.add('on'); } return; }
  tip.style.display = 'block';
  if (C.tip) { tip.innerHTML = C.tip(p, k); tip.style.left = Math.max(tip.offsetWidth / 2, Math.min(r.width - tip.offsetWidth / 2, x)) + 'px'; return; }
  if (C.u0) { const fu = x => C.u0 === '€' ? fmt(Math.round(x * 100)) : num(x) + ' ' + C.u0; tip.innerHTML = `<strong>${p.v > 0 ? '+' : p.v < 0 ? '−' : ''}${num(Math.abs(p.v), 2)} %</strong> <span style="opacity:.7">vs ${C.bl}</span><br><span style="opacity:.75">${dm(p.t)} ${E.parts(p.t).y} · ${fu(p.ov)} · ${C.bl} ${fu(p.ob)}</span>`; tip.style.left = Math.max(tip.offsetWidth / 2, Math.min(r.width - tip.offsetWidth / 2, x)) + 'px'; return; }
  const ch = p.b != null ? (p.b ? (p.v / p.b - 1) * 100 : 0) : C.P[0].v ? (p.v / C.P[0].v - 1) * 100 : 0;
  tip.innerHTML = `<strong>${v}</strong> <span style="opacity:.7">${ch >= 0 ? '+' : '−'}${num(Math.abs(ch), 1)} %${p.b != null ? ' vs versé' : ''}</span><br><span style="opacity:.75">${dm(p.t)} ${E.parts(p.t).y}${p.b != null ? ' · ' + C.bl + ' ' + fmt(Math.round(p.b * 100)) : ''}</span>`;
  tip.style.left = Math.max(tip.offsetWidth / 2, Math.min(r.width - tip.offsetWidth / 2, x)) + 'px';
}
function scrubEnd(el) { ['.sc-line', '.sc-dot', '.sc-tip'].forEach(c => { const n = el.querySelector(c); if (n) n.style.display = 'none'; }); const C = SC[el.dataset.sc]; if (C) { C.lastK = null; if (C.panel) { const pn = document.getElementById(C.panel); if (pn) { pn.innerHTML = C.panelFn(C.P.length - 1); pn.classList.remove('on'); } } } }
let scrubEl = null, sigDraw = null;
let scrubDown = null;
document.addEventListener('pointerdown', ev => { const el = ev.target.closest && ev.target.closest('.scrub'); if (!el) return; scrubEl = el; scrubDown = { t: Date.now(), x: ev.clientX }; scrubAt(el, ev.clientX); });
document.addEventListener('pointermove', ev => { if (scrubEl) scrubAt(scrubEl, ev.clientX); else if (ev.pointerType === 'mouse') { const el = ev.target.closest && ev.target.closest('.scrub'); if (el) scrubAt(el, ev.clientX); } });
['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, ev => { if (scrubEl) { const el = scrubEl, C = SC[el.dataset.sc]; scrubEl = null; /* toucher bref sans glisser : ouvrir le point touché */ if (t === 'pointerup' && C && C.onPick && C.lastK != null && scrubDown && Date.now() - scrubDown.t < 350 && Math.abs(ev.clientX - scrubDown.x) < 10) { const k = C.lastK; scrubEnd(el); C.onPick(k, ev.clientY - el.getBoundingClientRect().top); return; } setTimeout(() => scrubEnd(el), 1200); } }));
document.addEventListener('pointerout', ev => { if (ev.pointerType === 'mouse' && !scrubEl) { const el = ev.target.closest && ev.target.closest('.scrub'); if (el && !el.contains(ev.relatedTarget)) scrubEnd(el); } });
/* Pilule € / % d'une courbe : case data-ch (son cas dans la table CHG de l'écran), on = en % */
const unitPill = (ch, on, label) => `<label class="u-sw${on ? ' on' : ''}"><input type="checkbox" role="switch" data-ch="${ch}" aria-label="${label}" ${on ? 'checked' : ''}><i aria-hidden="true"></i><span${on ? '' : ' class="sel"'}>€</span><span${on ? ' class="sel"' : ''}>%</span></label>`;
/* Socle · banques : liste fournie (banks.json) et ajoutées, logos téléchargés par le téléphone, pastille, sélecteur.
   Dépend de : window.BANKS, BR.logo. */




const BANKS = window.BANKS || [];
const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
function bankFind(name) { const k = norm(name); if (!k) return null; return BANKS.find(b => norm(b.name) === k || (b.aliases || []).some(a => norm(a) === k)) || BANKS.find(b => k.startsWith(norm(b.name)) || (b.aliases || []).some(a => k.startsWith(norm(a)))) || (k.length >= 4 ? BANKS.find(b => norm(b.name).startsWith(k)) : null) || null; }
/* Logos (BETA) : téléchargés par le téléphone, gardés en cache ; désactivés, aucune pastille */
/* Les échecs ne sont pas gardés d'un lancement à l'autre : on réessaie à chaque ouverture de l'app */
const LOGOS = (() => { try { const o = JSON.parse(localStorage.getItem('solde.logos') || '{}'); Object.keys(o).forEach(k => { if (!o[k].d) delete o[k]; }); return o; } catch (e) { return {}; } })(), logoAsk = {};
window.soldeLogoDone = (domain, data) => { LOGOS[domain] = { d: data, t: Date.now() }; try { localStorage.setItem('solde.logos', JSON.stringify(LOGOS)); } catch (e) {} render(); };
function logoOf(b) {
  const c = LOGOS[b.domain];
  if (c && (c.d || Date.now() - c.t < 3 * 864e5)) return c.d || null;
  if (!logoAsk[b.domain]) { logoAsk[b.domain] = 1; if (BR && BR.logo) BR.logo(b.domain); else { const im = new Image(); im.onload = () => window.soldeLogoDone(b.domain, im.naturalWidth >= 32 ? im.src : ''); im.onerror = () => window.soldeLogoDone(b.domain, ''); im.src = 'https://www.google.com/s2/favicons?domain=' + b.domain + '&sz=128'; } }
  return null;
}
function bankBadge(name, size) {
  if (!S || !S.settings.logos) return '';
  const z = size || 28, b = bankFind(name);
  if (b) { const d = logoOf(b); if (d) return `<img src="${d}" alt="" aria-hidden="true" style="flex:none;width:${z}px;height:${z}px;border-radius:${Math.round(z * .26)}px;object-fit:contain;background:#fff;box-shadow:0 0 0 1px #E3E4E8">`; }
  const col = b ? b.color : '#575A63', txt = b ? b.short : (String(name || '?').trim()[0] || '?').toUpperCase();
  return `<span aria-hidden="true" style="flex:none;width:${z}px;height:${z}px;border-radius:${Math.round(z * .26)}px;background:${col};color:#fff;display:grid;place-items:center;font:800 ${txt.length > 2 ? Math.round(z * .3) : Math.round(z * .38)}px Archivo,sans-serif">${esc(txt)}</span>`;
}
function bankField(label, key) {
  const v = ui.form[key] || '';
  return `<button class="row" data-a="openPicker" data-v="${key}" style="gap:10px;min-height:52px"><span class="grow mut" style="font-size:14px;min-width:0">${label}</span>${v ? bankBadge(v, 26) + `<strong style="font-size:15px;min-width:0;max-width:55%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(v)}</strong>` : '<span class="mut">Choisir</span>'}<span class="mut" aria-hidden="true">›</span></button>`;
}
function pickerHTML() {
  const P = ui.picker; if (!P) return '';
  const logos = S.settings.logos, cats = [...new Set(BANKS.map(b => b.cat))].map(c => [c, BANKS.filter(b => b.cat === c).map(b => b.name)]).concat((S.settings.myBanks || []).length ? [['Vos banques', S.settings.myBanks]] : []);
  const cell = n => `<button data-a="pickBank" data-v="${esc(n)}" data-pk="${esc(n)}" style="border:1.5px solid ${norm(ui.form[P.key]) === norm(n) ? '#101114' : '#E3E4E8'};background:#fff;border-radius:14px;min-height:${logos ? 84 : 48}px;display:flex;flex-direction:${logos ? 'column' : 'row'};align-items:center;justify-content:${logos ? 'center' : 'flex-start'};gap:6px;padding:8px 10px;font:600 13px Archivo,sans-serif;color:#101114;text-align:${logos ? 'center' : 'left'}">${logos ? `<div style="display:flex;justify-content:center;width:100%">${bankBadge(n, 40)}</div>` : ''}<span style="line-height:1.15;${logos ? 'width:100%;text-align:center' : ''}">${esc(n)}</span></button>`;
  return `<div role="dialog" aria-modal="true" aria-label="Choisir la banque" style="position:fixed;inset:0;z-index:70;background:#FDFDFC;display:flex;flex-direction:column;padding:calc(14px + var(--top,0px)) 18px calc(14px + var(--bot,0px) + var(--kb,0px))">
<div style="display:flex;justify-content:space-between;align-items:center"><strong style="font-size:20px">Banque</strong><button class="link" data-a="closePicker">Fermer</button></div>
<input id="pk-q" class="in" enterkeyhint="search" style="margin-top:12px;border:1.5px solid #101114;border-radius:14px;padding:12px 14px;font-size:16px;text-align:left" placeholder="Rechercher ou taper un nom" value="${esc(P.q)}" data-in="pickq" autocomplete="off">
<button id="pk-use" class="row" data-a="pickBank" data-v="" style="gap:10px;margin-top:6px;display:none"><span id="pk-use-l" class="grow">Utiliser</span><span class="sub">ajoutée à vos banques</span></button>
<div style="flex:1;overflow-y:auto;margin-top:6px">${cats.map(([c, ns]) => `<div data-pkcat class="mut" style="font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;margin:14px 0 6px">${esc(c)}</div><div style="display:grid;grid-template-columns:repeat(${logos ? 3 : 2},minmax(0,1fr));gap:8px">${ns.map(cell).join('')}</div>`).join('')}</div></div>`;
}
function rememberBank(n, name) { const t = String(name || '').trim(); if (!t || bankFind(t)) return; n.settings.myBanks = (n.settings.myBanks || []).filter(x => norm(x) !== norm(t)).concat(t); }
function pickFilter() {
  const P = ui.picker; if (!P) return; const q = norm(P.q);
  document.querySelectorAll('[data-pk]').forEach(b => { const n = b.getAttribute('data-pk'), bk = bankFind(n), ok = !q || norm(n).includes(q) || (bk && (bk.aliases || []).some(a => norm(a).includes(q))); b.style.display = ok ? '' : 'none'; });
  document.querySelectorAll('[data-pkcat]').forEach(c => { c.style.display = q ? 'none' : ''; });
  const u = document.getElementById('pk-use'), t = P.q.trim(), exact = [...document.querySelectorAll('[data-pk]')].some(b => norm(b.getAttribute('data-pk')) === q);
  if (u) { u.style.display = t && !exact ? '' : 'none'; u.setAttribute('data-v', t); const l = document.getElementById('pk-use-l'); if (l) l.textContent = 'Utiliser « ' + t + ' »'; }
}
/* Carte prépayée (dite porte-monnaie dans le code) : un compte de paiement rechargé depuis une banque (carte de cantine, titres-resto…), compté comme un compte courant.
   Une recharge est un virement entre vos comptes, jamais une dépense ; la consommation compte quand son solde baisse. S.banks[].kind = 'wallet'.
   Son nom à l'écran tient dans WALLET (avec ses accords) : le changer ici le change partout. */
const WALLET = { l: 'Carte prépayée', un: 'une carte prépayée', nouveau: 'Nouvelle carte prépayée', ok: 'Carte prépayée enregistrée', ex: 'Agape, carte resto…' }, isWallet = b => !!b && b.kind === 'wallet';
/* icône d'une carte prépayée : une carte et sa bande, dessinée au trait (pas un logo de marque) */
const cardIco = z => `<svg width="${z}" height="${z}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 10h18"/><path d="M7 15h3"/></svg>`;
/* Socle · actions de l'interface (A) : déclenchées par data-a (clic) ; elles modifient S puis demandent le rendu.
   Dépend de : tous les domaines.
   Règle : une action qui renvoie true gère son rendu elle-même ; sinon le gestionnaire de clic appelle render(). */
const A = {
  sub: v => { ui.sub = v; ui.resetArm = false; if (v === 'hist') ui.hview = ''; window.scrollTo(0, 0); },
  view: v => { ui.view = v || null; if (v) ui.tab = 'home'; window.scrollTo(0, 0); },
  tab: v => { ui.view = null; if (v === 'settings' && ui.tab === 'settings') ui.sub = ''; ui.tab = v; ui.flash = ''; ui.resetArm = false; window.scrollTo(0, 0); if (v === 'invest') refresh(false); },
  hide: () => { S.settings.hidden = !S.settings.hidden; save(); },
  undo: () => { if (prev) { S = prev; prev = null; save(); ui.flash = 'Annulé'; } },
  noflash: () => { ui.flash = ''; },
  close: () => { ui.sheet = null; },
  formSet: (v, el) => { if (ui.sheet === 'saving' && el.dataset.k === 'type' && v === 'parts' && ui.form.k === undefined) { openParts(null); return; } if (ui.sheet === 'saving' && el.dataset.k === 'type' && v === 'av' && ui.form.k === undefined) { openAv(null); return; } ui.form[el.dataset.k] = v;  },
  openPicker: v => { ui.picker = { key: v, q: '' }; },
  closePicker: () => { ui.picker = null; },
  pickBank: v => { ui.form[ui.picker.key] = v; ui.picker = null; },
  flip: v => { const el = document.getElementById(v); el.value = el.value.startsWith('-') ? el.value.slice(1) : '-' + el.value; el.dispatchEvent(new Event('input', { bubbles: true })); el.focus(); return true; }
};
/* cas du gestionnaire « change » (data-ch), remplis par chaque écran ; voir socle/evenements.js */
const CHG = {};
/* Socle · mode test : l'app sur des données fictives (E.demo, calc/demo.js), pour tout essayer sans ses vraies finances.
   Dépend de : demo, DEMO_ON, DEMO_KEY (socle/etat.js), E.demo. Ouvert depuis le premier lancement et l'Aide.
   Règle : les données fictives ont leur propre clé (DEMO_KEY) ; les vraies (KEY) ne sont jamais lues ni écrites pendant le test.
   Rien ne part vers Android ni le PC : notifications, widgets, saisie depuis la notification, sauvegardes, Miroir, verrou restent
   ceux des vraies données (gardes dans syncNotif, syncWidgets, replyPull, autoBackup, mirAvail, le verrou, Tout effacer, Sauvegarde).
   Entrer, recommencer ou quitter recharge la page : l'état repart de zéro, aucun reste de l'autre jeu de données (annuler, mémo, ui).
   Les données fictives sont gardées d'une fois sur l'autre ; plus vieilles d'une semaine, elles sont refaites au jour. */
const demoBand = () => `<div class="demo-band" role="status"><span class="grow"><b>Mode test</b> · données fictives</span><button data-a="demoNew">Recommencer</button><button class="q" data-a="demoQuit">Quitter</button></div>`;
/* Aide : l'entrée du mode test */
const demoHelp = () => demo
  ? `<section><h2>Mode test</h2><div class="mut" style="font-size:12.5px">Vous essayez l'app sur des données fictives. Vos vraies données vous attendent, intactes.</div><button class="row" data-a="demoQuit" style="min-height:56px"><span class="grow" style="font-weight:650">Quitter le mode test<span class="sub" style="font-weight:400">Retour à vos données</span></span><span class="mut">›</span></button><button class="row" data-a="demoNew" style="min-height:56px"><span class="grow">Recommencer<span class="sub">De nouvelles données fictives, au jour d'aujourd'hui</span></span><span class="mut">›</span></button></section>`
  : `<section><h2>Mode test</h2><div class="mut" style="font-size:12.5px">Six mois de données fictives pour tout essayer : historique, cycles, voyages, épargne, Bourse. Vos données ne sont pas touchées.</div><button class="row" data-a="demoStart" style="min-height:56px"><span class="grow" style="font-weight:650">Tester avec des données fictives<span class="sub" style="font-weight:400">Un bandeau permet d'en sortir à tout moment</span></span><span class="mut">›</span></button></section>`;
/* Sauvegarde et export, pendant le test : rien à sauvegarder ni à importer */
const demoData = () => `<div class="mut">Mode test : les sauvegardes, l'import et le Miroir concernent vos vraies données. Quittez le mode test pour y accéder.</div><button class="btn pri" data-a="demoQuit" style="align-self:flex-start">Quitter le mode test</button>`;
function demoReload() { ui.sheet = null; try { location.reload(); } catch (e) {} return true; }
Object.assign(A, {
  demoStart: () => { try { localStorage.setItem(DEMO_ON, '1'); } catch (e) { ui.flash = 'Mode test impossible sur cet appareil.'; return; } return demoReload(); },
  demoNew: () => { try { localStorage.removeItem(DEMO_KEY); localStorage.setItem(DEMO_ON, '1'); } catch (e) {} return demoReload(); },
  demoQuit: () => { try { localStorage.removeItem(DEMO_ON); } catch (e) {} return demoReload(); }
});
/* Solde · écran d'accueil : reste à vivre, courbe en marches, par jour, liens, « À venir » ; chiffre vivant ; lecture au doigt de la courbe.
   Dépend de : E.summary, E.ops (calc/engine.js), semaine (solde/semaine.js), historique (hChain), à recevoir (rvAsk).
   Règle : le reste à vivre et le par jour viennent du moteur ; l'écran n'ajoute aucun montant. */
function chartHTML(s) {
  const a = S.anchor, t = s.today;
  const x0 = Math.max(S.history.length ? S.history[0].i : a, ui.range === 'cycle' ? t - 10 : t - 30), x1 = ui.range === 'cycle' ? s.pay.i : s.next.i;
  const P = s.P.v;
  const past = i => { let v = null; for (const h of S.history) { if (h.i <= i) v = h.v; else break; } return v; };
  const val = i => i >= a ? P[i] : past(i);
  const gh = S.settings.ghost ? ghostOf(t, a) : null, gv = i => gh && i >= gh.c0 && val(i) != null ? val(i) - gh.at(i) : null;
  /* cône d'incertitude (option) : autour du solde prévu, là où il sera 9 fois sur 10, d'après la dispersion des écarts (hSpread, hCone) */
  const sp = S.settings.cone ? hSpread() : null, cone = i => sp && i > a && val(i) != null ? hCone(sp, val(i), i - a) : null;
  const vals = [0]; for (let i = x0; i <= x1; i++) { const v = val(i); if (v != null) vals.push(v); const g = gv(i); if (g != null) vals.push(g); const c = cone(i); if (c) vals.push(c.lo, c.hi); }
  const mn = Math.min(...vals), mx = Math.max(...vals) * 1.05 || 1, W = 390, H = 210;
  const X = i => (i - x0) / (x1 - x0 + 1) * W, Y = v => H - 6 - (v - mn) / (mx - mn) * (H - 60);
  const steps = (u, w, f) => { let d = ''; for (let i = u; i <= w; i++) { const v = (f || val)(i); if (v == null) continue; d += (d ? 'V' : 'M' + X(i).toFixed(1) + ' ') + Y(v).toFixed(1) + 'H' + X(i + 1).toFixed(1); } return d; };
  const area = (u, w) => { if (w < u) return ''; const d = steps(u, w); return d ? d + 'V' + H + 'H' + X(u).toFixed(1) + 'Z' : ''; };
  /* la bande : bord haut en marches de gauche à droite, bord bas en retour ; elle part du dernier solde saisi */
  const coneD = sp ? (() => { const u = Math.max(x0, a + 1), D = []; for (let i = u; i <= x1; i++) { const c = cone(i); if (c) D.push([i, c]); } if (!D.length) return null;
    const edge = k => D.map(([i, c], j) => (j ? 'V' : 'M' + X(i).toFixed(1) + ' ') + Y(c[k]).toFixed(1) + 'H' + X(i + 1).toFixed(1)).join(''), lo = edge('lo');
    const back = D.slice().reverse().map(([i, c]) => 'H' + X(i + 1).toFixed(1) + 'V' + Y(c.lo).toFixed(1) + 'H' + X(i).toFixed(1)).join('');
    return { hi: edge('hi'), lo, band: edge('hi') + back + 'Z' }; })() : null;
  const shown = ui.hover != null && ui.hover >= x0 && ui.hover <= x1 ? ui.hover : (s.low.i >= x0 ? s.low.i : t);
  const sv = val(shown), cx = (X(shown) + X(shown + 1)) / 2, pct = cx / W * 100;
  const day = shown > a ? (s.P.byDay[shown] || []) : [];
  /* options de la courbe (Réglages › Fonctions optionnelles) : séparation des semaines, budget de chaque semaine */
  const wAmt = S.settings.wkAmt !== false && S.daily && S.daily.on, wk = wAmt || S.settings.wkSep ? (() => { const L = [], M = [], cm = weekMon(t); for (let m = weekMon(x0); m <= x1; m += 7) { const u = Math.max(m, x0), w = Math.min(m + 6, x1), px = (X(w + 1) - X(u)) / W * 390; if (m > x0 && S.settings.wkSep) M.push(X(m).toFixed(1)); if (wAmt && px >= 40) L.push(`<span class="wk-b${m === cm ? ' on' : ''}" style="left:${((X(u) + X(w + 1)) / 2 / W * 100).toFixed(2)}%">${S.settings.hidden ? '••' : Math.round(weekBudget(m) / 100) + ' €'}</span>`); } return { M, L: L.join('') }; })() : null;
  const tip = ui.hover == null ? 'Glissez sur la courbe pour lire un jour.' : day.length ? day.map(e => e.label + ' ' + signed(e.amount)).join(', ') : 'Aucune opération prévue.';
  return `<div class="chart bleed" id="chart" data-x0="${x0}" data-x1="${x1}">
<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${H}px" role="img" aria-label="Solde du ${dm(x0)} au ${dm(x1)}"><defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" style="fill:var(--cyc,#2236D9)"/><rect width="2" height="6" style="fill:var(--cyc2,#5566E4)"/></pattern>${(wk && wk.M.length) || coneD ? `<clipPath id="c-in"><path d="${area(x0, x1)}"/></clipPath>` : ''}</defs>
${coneD ? `<path d="${coneD.band}" fill="#2236D9" fill-opacity=".1"/><path d="${coneD.hi}" fill="none" stroke="#2236D9" stroke-opacity=".4" stroke-width="1" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>` : ''}
${wk ? wk.M.map(x => `<path d="M${x} 0V${H}" stroke="#101114" stroke-opacity=".2" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/>`).join('') : ''}
<path d="${area(x0, Math.min(a, x1))}" style="fill:var(--cyc,#2236D9)"/><path d="${area(Math.max(x0, a + 1), x1)}" fill="url(#hatch)"/>
${gh ? `<path d="${steps(Math.max(x0, gh.c0), x1, gv)}" fill="none" stroke="#101114" stroke-opacity=".55" stroke-width="1.6" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>` : ''}
<path d="${steps(x0, x1)}" fill="none" stroke="#101114" stroke-width="2" vector-effect="non-scaling-stroke"/>
${coneD ? `<g clip-path="url(#c-in)"><path d="${coneD.band}" fill="#fff" fill-opacity=".2"/><path d="${coneD.lo}" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="1" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/><path d="${coneD.hi}" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="1" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/></g>` : ''}
${wk && wk.M.length ? `<g clip-path="url(#c-in)">${wk.M.map(x => `<path d="M${x} 0V${H}" stroke="#fff" stroke-opacity=".6" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/>`).join('')}</g>` : ''}
<path d="M0 ${Y(0).toFixed(1)}H${W}" stroke="#fff" stroke-opacity=".6" stroke-dasharray="2 4" vector-effect="non-scaling-stroke"/>
<path d="M${cx.toFixed(1)} ${sv == null ? H : Y(sv).toFixed(1)}V${H}" stroke="#fff" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>
${wk ? wk.L : ''}${sv == null ? '' : `<span class="mark" style="left:${pct.toFixed(2)}%;top:${(Y(sv) / H * 100).toFixed(2)}%"></span>`}
<div class="lens glass" style="left:clamp(6px,calc(${pct.toFixed(2)}% - 70px),calc(100% - 146px))"><div style="font-size:11.5px;font-weight:600">${dm(shown)}, ${shown === s.low.i && ui.hover == null ? 'point bas' : shown > a ? 'prévu' : 'saisi'}</div><div class="num" style="font-size:24px">${sv == null ? '–' : money(sv)}</div>${gh && shown >= gh.c0 ? ghostTag(gh.at(shown)) : ''}${cone(shown) ? coneTag(cone(shown)) : ''}</div></div>
<div class="bleed blue" style="padding:6px 18px 0"><div class="mut" style="display:flex;justify-content:space-between;font-size:12px"><span>${dm(x0)}</span><span>${dm(x1)}</span></div><div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-top:6px;min-height:18px"><span class="mut" aria-live="polite">${esc(tip)}</span><button class="wif-link" data-a="wifOpen">Et si… ?</button></div></div>`;
}

/* Fantôme (option) : vous, si chaque jour depuis la paie avait coûté exactement le montant prévu. Écart cumulé des saisies (hGhost, calc/history.js) ;
   après la dernière saisie, l'écart reste celui du jour. Rien s'il n'y a pas encore de saisie dans le cycle. */
function ghostOf(t, a) {
  const c0 = E.lastPay(S, t), G = hGhost(c0); if (!G.length) return null;
  return { c0, at: i => { if (i > a) return G[G.length - 1].v; let v = 0; for (const g of G) { if (g.i <= i) v = g.v; else break; } return v; } };
}
const ghostTag = v => `<div class="gh-tag"><i aria-hidden="true"></i>${Math.abs(v) <= 1000 ? 'à égalité' : `<span class="${v > 0 ? 'up' : 'down'}">${S.settings.hidden ? '••' : fmt(Math.abs(Math.round(v / 100) * 100)).replace(',00', '')}</span> ${v > 0 ? 'd\'avance' : 'de retard'}`}</div>`;
const coneTag = c => { const e = v => S.settings.hidden ? '••' : fmt(Math.round(v / 100) * 100).replace(/,00\s?€$/, ''); return `<div class="cn-tag" title="9 fois sur 10, d'après vos écarts passés"><i aria-hidden="true"></i>${e(c.lo)} – ${e(c.hi)} €</div>`; };
function home() {
  if (ui.view === 'patri') return patri();
  if (ui.view === 'rapport') return rapportView();
  if (ui.view === 'recap') return recap();
  if (ui.view === 'cycles') return cyclesView();
  if (ui.view === 'cmp') { if (!featOn('compare')) ui.view = null; else return cmpView(); }
  if (ui.view === 'bilan') { if (!featOn('bilan')) ui.view = null; else return bilanView(); }
  if (ui.view === 'flux') { if (!featOn('flux')) ui.view = null; else return fluxView(); }
  if (ui.view === 'abos') { if (!featOn('abos')) ui.view = null; else return aboView(); }
  if (ui.view === 'dort') { if (!featOn('dort')) ui.view = null; else return dortView(); }
  if (ui.view === 'collect') { if (!colOn()) ui.view = null; else return collectView(); }
  if (ui.view === 'trip') return tripView();
  const s = E.summary(S, T()), ref = S.daily.on ? S.daily.amount : 1300, diff = s.perDay === null ? 0 : s.perDay - ref;
  const parts = fmt(s.rav).split(','), ravTag = featOn('cascade') ? 'button' : 'div';
  const list = E.ops(S, S.anchor, s.next.i);
  const alerts = [];
  if (!storageOk) alerts.push('<div class="alert">Sauvegarde impossible : exportez vos données dans Réglages.</div>');
  if (s.neg !== null) alerts.push(`<div class="alert">Le solde passe sous zéro le ${dm(s.neg)}.</div>`);
  if (s.age >= 7) alerts.push(`<div class="warn">Soldes saisis il y a ${days(s.age)} : mettez-les à jour pour rester juste.</div>`);
  const steps = [[S.monthly.length > 0, 'Ajoutez ce qui revient chaque mois', 'Loyer, abonnements, remboursements.', 'newRule', '']];
  if (BR) steps.push([S.notif.on, 'Activez la notification du soir', 'Votre reste à vivre, sans ouvrir l\'app.', 'tab', 'settings']);
  steps.push([S.history.length > 1, 'Mettez vos soldes à jour de temps en temps', 'Le bouton en haut garde le calcul juste.', 'openUpdate', ''], [(S.savings || []).length > 0, 'Ajoutez vos livrets', 'Onglet Épargne : plafonds et intérêts.', 'tab', 'savings'], [S.invest.holdings.length > 0, 'Suivez vos ETF et actions', 'Facultatif, dans l\'onglet Bourse.', 'tab', 'invest']);
  const guide = S.settings.guide === false ? '' : `<section id="c-guide" style="margin-top:20px;border:1.5px solid #101114;border-radius:18px;padding:12px 14px 6px"><div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">Pour bien démarrer</h2><button class="link" data-a="guideOff">Masquer</button></div>${steps.map(([done, l, sub, a, v], n) => `<button class="row" data-a="${a}" data-v="${v}"><span class="num ${done ? 'up' : 'pos'}" style="width:22px;font-size:20px">${done ? '✓' : n + 1}</span><span class="grow"${done ? ' style="color:#575A63"' : ''}>${l}<span class="sub">${sub}</span></span></button>`).join('')}</section>`;
  if (ui.upd && ui.upd.v) alerts.push(`<div style="border-left:3px solid #2236D9;padding:6px 10px;background:#ECEEFD;font-size:13px;display:flex;justify-content:space-between;align-items:center;gap:8px"><span>Version ${esc(ui.upd.v)} disponible.</span><a class="link" href="${esc(ui.upd.url)}">Télécharger</a></div>`);
  { const c = hChain().filter(z => z.tot != null && !z.err && !z.rec).pop(); if (c && !c.l.rq && c.l.i >= T() - 7) { const q = rvAsk(c, true); if (q) alerts.push(q); } }
  { const d = progDueHTML(true); if (d) alerts.push(d); }
  const lastPay = E.paydays(S, T()).filter(p => p.i <= T() && p.i > T() - 6).pop(), cyc = lastPay ? E.cycleEnd(S, lastPay.i) : null;
  if (cyc) { const sp = S.settings.surplus && cyc.diff >= 1000 && !(S.surplusDone || {})[lastPay.i] ? Math.floor(cyc.diff / 1000) * 1000 : 0, best = sp ? bestLivret(sp) : null; alerts.push(`<div style="border-left:3px solid ${cyc.diff === null || cyc.diff >= 0 ? '#0F7A36' : '#C8261B'};padding:6px 10px;background:${cyc.diff === null || cyc.diff >= 0 ? '#E7F4EA' : '#FCEDEB'};font-size:13px">Cycle terminé le ${dm(lastPay.i - 1)} avec environ <strong>${money(cyc.v)}</strong>${cyc.diff !== null ? `, <span class="${tone(cyc.diff)}">${signed(cyc.diff)}</span> par rapport à la prévision du début` : ''}. ${featOn('bilan') ? `<button class="link" data-a="bilanOpen" data-v="${lastPay.i}" style="font-size:13px">Lire le bilan ›</button>` : ''}${best ? `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:6px"><button class="btn" data-a="surplusGo" data-v="${lastPay.i}" style="min-height:34px;font-size:13px">Mettre ${money(sp)} sur ${esc(addrName('s:' + best.id))}</button><button class="link" data-a="surplusNo" data-v="${lastPay.i}" style="font-size:13px">Non merci</button></div>` : ''}</div>`); }
  /* les jours qui suivent la paie : ce que le cycle n'utilisera pas peut rejoindre un livret (épargne/dort.js) */
  { const lp = E.lastPay(S, T()); if (!featOn('aside') && T() - lp <= 6) { const h = dortHome(lp); if (h) alerts.push(h); } }
  return `<main class="page" style="gap:0">${alerts.join('')}
<div style="display:flex;justify-content:space-between;align-items:center;margin-top:${alerts.length ? 10 : 0}px">${(l => featOn('cascade') ? `<button class="cs-q" data-a="ravOpen">${l}<i aria-hidden="true">?</i></button>` : l)(`<span class="mut">Reste à vivre jusqu'au ${dm(s.pay.i)}${s.pay.assumed ? ' (supposé)' : ''}</span>`)}<button class="link" data-a="hide">${S.settings.hidden ? 'Afficher' : 'Masquer'}</button></div>
<${ravTag} id="c-rav" class="num${featOn('cascade') ? ' cs-big" data-a="ravOpen' : ''}" style="white-space:nowrap;color:${s.rav < 0 ? '#C8261B' : '#101114'}${ui.live ? `;font-stretch:${ui.live.stretch}%;transition:font-stretch .6s` : ''}" ${ui.live ? `title="Cycle avancé à ${Math.round(ui.live.prog * 100)} %"` : ''}>${S.settings.hidden ? '<span style="font-size:86px">••••</span>' : `<span style="font-size:86px">${parts[0]}</span><span style="font-size:38px">,${parts[1]}</span>`}</${ravTag}>
${s.saving ? `<div class="mut" style="margin-top:4px">après ${money(s.saving)} mis de côté pour la fin du cycle</div>` : ''}
<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:6px"><span class="mut">Solde estimé ${money(s.now)} · saisi ${s.age === 0 ? 'aujourd\'hui' : 'il y a ' + days(s.age)}</span><button class="btn pri" data-a="openUpdate">Mettre à jour</button></div>
${weekLine()}
<div style="margin-top:6px">${chartHTML(s)}</div>
<div class="bleed blue" style="padding:10px 18px 22px">
<div class="segs" style="margin-bottom:14px">${[['cycle', "Jusqu'à la paie"], ['deux', 'Deux paies']].map(([k, l]) => `<button class="seg${ui.range === k ? ' on' : ''}" data-a="range" data-v="${k}" aria-pressed="${ui.range === k}">${l}</button>`).join('')}</div>
<div id="c-day"><div class="mut">Par jour, ${s.age === 0 ? 'à partir de demain' : 'aujourd\'hui compris'} · paie dans ${days(s.pay.i - s.today)}</div>
<div class="num" style="font-size:60px;margin:2px 0 8px">${s.perDay === null ? 'Paie demain' : money(s.perDay)}</div>
${s.perDay !== null ? `<span class="badge ${diff >= 0 ? 'up' : 'down'}">${diff >= 0 ? '+' : '−'}${S.settings.hidden ? '••' : fmt(Math.abs(diff)).replace(' €', ' €')} par rapport à ${plain(ref)} €/jour</span>` : ''}
</div>${s.week !== null && s.weekDays > 1 ? `<div style="margin-top:12px;font-size:15px">Jusqu'à dimanche : <strong>${money(s.week)}</strong> <span class="mut">sur ${days(s.weekDays)}</span></div>` : ''}
<div class="two" style="margin-top:16px;border-top:1px solid rgba(255,255,255,.35);padding-top:12px"><div><div class="mut">Au plus bas, ${dm(s.low.i)}</div><div class="num" style="font-size:28px;margin-top:4px;color:${s.low.v < 0 ? '#FFC2BA' : '#fff'}">${money(s.low.v)}</div></div><div><div class="mut">Veille de paie</div><div class="num" style="font-size:28px;margin-top:4px">${money(s.eve.v)}</div></div></div>
${(() => { const P = realPace(); if (!P) return `<div class="mut" style="margin-top:12px;font-size:12px">${S.daily.on ? 'Dépenses du quotidien estimées à ' + plain(S.daily.amount) + ' € par jour.' : 'Dépenses du quotidien non estimées : mettez vos soldes à jour souvent.'}</div>`; const ok = Math.abs(P.d) < 500; return `<button class="pace" data-a="paceOpen"><span class="grow"><span class="pace-l">À votre rythme réel · ${fmt(P.v)} / jour</span><strong>${money(P.proj)} la veille de paie</strong><span class="pace-s">${ok ? 'dans le rythme prévu' : (P.d < 0 ? money(-P.d) + ' de moins' : money(P.d) + ' de plus') + ' que prévu (' + plain(P.dly) + ' € / jour)'}</span></span><span aria-hidden="true">›</span></button>`; })()}${asideHTML()}</div>
${homeLinks()}${guide}<section id="c-list" style="padding-top:20px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><h2 style="margin:0">À venir</h2></div>${list.length ? list.map((e, n) => `<button class="row" data-a="${e.kind === 'voyage' || e.trip ? 'openTrip' : 'editOp'}" data-v="${esc(e.kind === 'voyage' || e.trip ? e.trip : e.id)}"><span class="d${e.late != null ? ' late' : ''}">${e.late != null ? dm(e.late) : n && list[n - 1].i === e.i && list[n - 1].late == null ? '' : dm(e.i)}</span><span class="grow">${esc(e.label)}<span class="sub">${e.kind === 'voyage' ? 'budget voyage' : e.trip ? 'voyage' : e.kind === 'exceptionnel' ? 'exceptionnel' : e.kind === 'paie' ? 'paie' : (FREQ[(S.monthly.find(r => r.id === e.rule) || {}).every] || 'chaque mois')}${e.dest ? ' · vers ' + esc(e.dest === 'bourse' ? 'la Bourse' : pgName(e.dest) || 'livret') : ''}${e.late != null ? ` · <span class="late">${lateTxt(e, s.today)}</span>` : e.wd && !(S.over[e.id] || {}).i ? ', reporté au jour ouvré' : e.i !== e.origin ? ', décalé' : ''}</span></span><span style="text-align:right"><span class="${tone(e.amount)}">${signed(e.amount)}</span><span class="sub">reste ${money(s.P.v[e.i])}</span></span></button>`).join('') : '<div class="mut">Rien de prévu. Ajoutez vos opérations mensuelles dans Réglages.</div>'}</section>
</main>`;
}
function liveState() {
  if (!S || !S.settings.live) return null; const t = T(), s = E.summary(S, t), prog = E.cycleProg(S, t, s);
  const storm = s.neg != null || (s.low && S.notif.low && s.low.v < S.notif.low);
  const sat = storm ? 22 : Math.round(73 - 40 * prog), lit = storm ? 30 : Math.round(49 - 10 * prog), hue = storm ? 248 : 232;
  return { prog, storm, col: `hsl(${hue} ${sat}% ${lit}%)`, col2: `hsl(${hue} ${sat}% ${lit + 12}%)`, stretch: Math.round(100 - 38 * prog) };
}
function homeLinks() {
  const out = [], dw = (T() + 4) % 7;
  if ((S.savings || []).length || S.invest.holdings.length || (colOn() && S.collect && S.collect.v)) { const D = patriData(), tot = D.cpt + D.liv.reduce((t, x) => t + x.v, 0) + D.pea.v + D.col; out.push(`<button class="row" data-a="view" data-v="patri" style="min-height:52px"><span class="grow" style="font-weight:650">Patrimoine<span class="sub" style="font-weight:400">comptes, livrets et Bourse</span></span><strong>${money(tot)}</strong><span class="mut" aria-hidden="true" style="font-size:18px">›</span></button>`); }
  { const r = rvTot(), dn = pdPend().length, dv = pdTot(), inV = (r.approx ? '≈ ' : '') + (dn ? '+' : '') + money(r.v), outV = '−' + money(dv);
    if (r.n || dn) out.push(`<button class="row" data-a="goRecv" style="min-height:56px"><span class="grow" style="font-weight:650">En attente<span class="sub" style="font-weight:400">${[r.n ? r.n + ' à recevoir' : '', r.late ? '<span class="rv-late">' + r.late + ' en retard</span>' : '', dn ? dn + ' à débiter' : ''].filter(Boolean).join(' · ')} · hors reste à vivre</span></span><span style="font-weight:650;text-align:right">${r.n ? inV : outV}${r.n && dn ? `<span class="sub" style="font-weight:400">${outV}</span>` : ''}</span><span class="mut" aria-hidden="true" style="font-size:18px;margin-left:6px">›</span></button>`); }
  (S.trips || []).filter(tr => T() >= tr.start - 14 && T() <= tr.end).forEach(tr => { const rest = E.tripRest(S, tr), on = T() >= tr.start, left = tr.end - Math.max(T(), tr.start) + 1; out.push(`<button class="row" data-a="openTrip" data-v="${tr.id}" style="min-height:56px"><span class="grow" style="font-weight:650">✈️ ${esc(tr.name)}<span class="sub" style="font-weight:400">${on ? money(Math.round(rest / left)) + ' par jour, ' + days(left) + ' restant' + (left > 1 ? 's' : '') : 'départ dans ' + days(tr.start - T())}</span></span><strong class="${rest < 0 ? 'down' : ''}">${money(rest)}</strong><span class="mut" aria-hidden="true" style="font-size:18px">›</span></button>`); });
  if (colOn() && S.collect && S.collect.v && !S.collect.cat) out.push(colCard(S.collect));
  if (dw === 0 || dw === 1) out.push(`<button class="row" data-a="view" data-v="recap" style="min-height:52px"><span class="grow" style="font-weight:650">Ticket de la semaine<span class="sub" style="font-weight:400">ce qui est passé, ce qui arrive</span></span><span class="mut" aria-hidden="true" style="font-size:18px">›</span></button>`);
  return out.length ? `<section style="padding-top:14px">${out.join('')}</section>` : '';
}

/* Lecture au doigt sur la courbe */
function scrub(ev) {
  const c = document.getElementById('chart'); if (!c) return;
  const r = c.getBoundingClientRect(), x0 = Number(c.dataset.x0), x1 = Number(c.dataset.x1);
  const i = Math.max(x0, Math.min(x1, Math.floor(x0 + (ev.clientX - r.left) / r.width * (x1 - x0 + 1))));
  if (i === ui.hover) return; ui.hover = i;
  c.parentNode.innerHTML = chartHTML(E.summary(S, T()));
}
document.addEventListener('pointerdown', ev => { if (ev.target.closest('#chart')) scrub(ev); });
document.addEventListener('pointermove', ev => { if (ev.target.closest('#chart')) scrub(ev); });
/* actions de cet écran (data-a) */
Object.assign(A, {
  range: v => { ui.range = v; ui.hover = null; }
});
/* Solde · opérations prévues : feuille d'une opération exceptionnelle ou régulière, fréquences, échéance d'un mois.
   Dépend de : E.ops (calc/engine.js), livrets et comptes de Bourse (destination). */
function opSheet() {
  const f = ui.form, title = { extra: f.id ? 'Opération exceptionnelle' : 'Nouvelle opération exceptionnelle', rule: f.id ? 'Échéance régulière' : 'Nouvelle échéance régulière', occ: 'Ce mois-ci' }[f.mode];
  return head(title) + amountBox('f-amount', f.amount, 'data-in="form" data-v="amount" data-auto aria-label="Montant"', f.sign === 'in' ? 'plus' : 'minus', f.sign === 'in' ? '+' : '\u2212') + signChips() + field('Libellé', 'f-label', 'label') +
    (f.mode === 'rule' ? `<div class="segs">${[[1, 'Mois'], [3, 'Trimestre'], [6, 'Semestre'], [12, 'An']].map(([k, l]) => `<button class="seg${Number(f.every || 1) === k ? ' on' : ''}" data-a="formSet" data-k="every" data-v="${k}" aria-pressed="${Number(f.every || 1) === k}">${l}</button>`).join('')}</div>` + (Number(f.every || 1) > 1 ? field('Prochaine échéance', 'f-next', 'next', 'date', `min="${E.iso(T())}"`) : field('Jour du mois', 'f-day', 'day', 'text', 'inputmode="numeric"')) : field('Date', 'f-date', 'date', 'date', `min="${E.iso(opMin())}"`)) +
    (f.mode !== 'occ' && f.sign === 'out' ? `<label class="lab" for="f-dest">Destination<select id="f-dest" class="in" style="flex:0 1 210px;text-align:right;font-size:14px" data-in="form" data-v="dest"><option value="">Dépense</option>${(S.savings || []).map(a => `<option value="${a.id}" ${f.dest === a.id ? 'selected' : ''}>Vers ${esc(a.name || (E.SAVING_TYPES[a.type] || {}).label || 'livret')}${a.bank ? ' · ' + esc(a.bank) : ''}</option>`).join('')}${(S.invest.accounts || []).filter(x => x.env !== 'Assurance vie').map(x => `<option value="i:${x.id}" ${f.dest === 'i:' + x.id ? 'selected' : ''}>Vers ${esc(envName(x.env) || 'Bourse')}${x.bank ? ' · ' + esc(x.bank) : ''}</option>`).join('')}${f.dest === 'bourse' ? '<option value="bourse" selected>Vers la Bourse (sans compte)</option>' : ''}</select></label>${f.dest && f.dest.startsWith('i:') ? '<div class="mut">Compté dans les versements et les espèces du compte, à sa date.</div>' : f.dest && f.dest !== 'bourse' ? '<div class="mut">Ajoutée automatiquement aux opérations du livret, à la même date.</div>' : f.dest === 'bourse' ? '<div class="mut">Choisissez le compte de Bourse pour compter ce versement.</div>' : ''}` : '') +
    (f.mode === 'rule' && f.id && !f.act ? ruleAmtBlock(f) : '') +
    (f.mode === 'rule' && !f.id ? `<div class="mut" style="margin-top:4px">Modèles</div><div style="display:flex;flex-wrap:wrap;gap:6px">${[['Loyer', 5, 'out'], ['Électricité', 1, 'out'], ['Internet', 19, 'out'], ['Mobile', 30, 'out'], ['Assurance', 5, 'out'], ['Mutuelle', 3, 'out'], ['Streaming', 16, 'out'], ['Transport', 1, 'out'], ['Remboursement coloc', 4, 'in'], ['Aide CAF', 5, 'in']].map(([l, d, sg]) => `<button class="btn" style="min-height:30px;font-size:12px;padding:0 10px" data-a="tpl" data-v="${l}" data-d="${d}" data-s="${sg}">${l}</button>`).join('')}</div>` : '') +
    (f.mode === 'extra' && !f.id ? '<button class="row" data-a="moveNew" data-v="" style="min-height:48px"><span class="grow">C\'est un virement vers un livret ou un compte ?<span class="sub">Immédiat, et jamais compté comme une dépense</span></span><span class="mut">›</span></button><div class="mut">Pour les montants qui sortent de l\'ordinaire, prévus ou à venir. Pas les petits achats : ils sont dans les dépenses du quotidien.</div>' : '') +
    (f.mode === 'occ' ? `<div class="mut">Change seulement l'échéance du ${dm(f.origin)}. Pour tous les mois : Réglages.</div>` : '') +
    (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') +
    (f.mode === 'rule' && f.id ? ruleActs(f) : `<div style="display:flex;justify-content:space-between;align-items:center">${f.id ? `<button class="btn danger" data-a="deleteOp">${f.mode === 'occ' ? 'Pas ce mois-ci' : 'Supprimer'}</button>` : '<span></span>'}<button class="btn pri" data-a="saveOp">Enregistrer</button></div>`);
}

const FREQ = { 3: 'tous les 3 mois', 6: 'tous les 6 mois', 12: 'chaque année' };
/* Montants datés (E.amtLog, E.amtSet) : un nouveau montant vaut à partir d'une échéance pas encore comptée par une saisie ;
   les échéances d'avant gardent le leur, l'historique n'est jamais réécrit. */
const dmy = i => dm(i) + (E.parts(i).y !== E.parts(T()).y ? ' ' + E.parts(i).y : '');
/* échéances à venir, pas encore comptées par une saisie (après la dernière gardée, si elle est arrêtée) */
function ruleNext(r, n) { const G = E.segs(r), g = G[G.length - 1], o = E.shapeNext(r, Math.max(S.anchor, g && g.to != null ? g.to : -1e9), n, S); return o.length ? o : [T()]; }
/* nouvelle forme (jour, fréquence) : ses échéances à venir dans un mois où aucune ancienne n'est déjà comptée */
function shapeOpts(r, sh, n) { const done = new Set(E.ops(S, S.anchor - 400, S.anchor, true).filter(o => o.rule === r.id).map(o => E.mkey(o.nominal))); const o = E.shapeNext(sh, S.anchor, n + 6, S).filter(i => !done.has(E.mkey(i))).slice(0, n); return o.length ? o : [T()]; }
/* forme demandée dans le formulaire, null si elle est invalide */
function formShape(f) { const ev = Number(f.every || 1); if (ev > 1) { if (!f.next) return null; const ni = E.toDay(f.next); return isFinite(ni) ? { day: E.parts(ni).d, every: ev, mk: E.mkey(ni) } : null; } const d = parseInt(f.day, 10); return d >= 1 && d <= 31 ? { day: d, every: 1, mk: 0 } : null; }
const shapeChanged = (r, sh) => !!sh && (sh.day !== r.day || sh.every !== (r.every || 1) || (sh.every > 1 && sh.mk !== (r.mk || 0)));
/* dates proposées pour « à partir de » : celles de la nouvelle forme si le jour ou la fréquence change, sinon les prochaines échéances */
function effOpts(f) { const r = S.monthly.find(x => x.id === f.id); if (!r) return []; const sh = formShape(f); return E.ruleActive(r) && shapeChanged(r, sh) ? shapeOpts(r, sh, 2) : ruleNext(r, 2); }
/* dernière échéance passée (nominale, déjà comptée), sinon null */
/* terminée : la dernière échéance gardée, ou jamais comptée (règle coupée avant la 4.1.22) */
function ruleEndTxt(r) { const G = E.segs(r); if (!G.length) return 'coupée, jamais comptée'; const g = G[G.length - 1], P = E.ops(S, g.to - 400, g.to, true).filter(o => o.rule === r.id); return P.length ? 'arrêtée, dernière le ' + dmy(P[P.length - 1].nominal) : 'arrêtée'; }
function ruleLastDone(r) { const P = E.ops(S, S.anchor - 800, S.anchor, true).filter(o => o.rule === r.id); return P.length ? P[P.length - 1].nominal : null; }
function ruleAmtLog(r) { const L = E.amtLog(r), t = T(); if (L.length < 2) return ''; return L.map((e, k) => money(Math.abs(e.a)) + ' ' + (!k ? 'jusqu\'au ' + dmy(L[1].i - 1) : e.i > t ? 'à partir du ' + dmy(e.i) : 'depuis le ' + dmy(e.i))).join(' · '); }
function ruleEffHTML() {
  const f = ui.form, r = S.monthly.find(x => x.id === f.id); if (!r) return ''; const O = effOpts(f), k = Math.min(Number(f.effN) || 0, O.length - 1);
  return `<div class="rv-l">${E.ruleActive(r) ? 'Montant, jour ou fréquence changés : à partir de l\'échéance du' : 'Montant changé : à partir de l\'échéance du'}</div><div class="segs">${O.map((i, n) => `<button class="seg${n === k ? ' on' : ''}" data-a="formSet" data-k="effN" data-v="${n}" aria-pressed="${n === k}">${dmy(i)}</button>`).join('')}</div>`;
}
function ruleAmtBlock(f) {
  const r = S.monthly.find(x => x.id === f.id); if (!r) return ''; const log = ruleAmtLog(r);
  return `<div class="rv-blk"><div id="rule-eff" class="rv-blk">${ruleEffHTML()}</div><div class="mut" style="font-size:12.5px">Les échéances d'avant gardent leur montant et leur date : votre historique n'est pas recalculé.${log ? '<br>Montants : ' + log + '.' : ''}</div></div>`;
}
/* Arrêter, reprendre, supprimer : arrêter et reprendre gardent le passé ; supprimer l'efface, et la feuille le dit avant */
function ruleDelTxt(r) {
  const P = E.ops(S, Math.max(0, T() - 3650), T(), true).filter(o => o.rule === r.id); if (!P.length) return 'Elle n\'a encore jamais compté : rien ne change dans le passé.';
  const tot = P.reduce((t, o) => t + o.amount, 0), to = r.dest ? addrName(addrOf(r.dest)) : '';
  return `Supprimer est rétroactif : ses ${P.length} échéance${P.length > 1 ? 's' : ''} passée${P.length > 1 ? 's' : ''}, depuis le ${dmy(P[0].nominal)} (${signed(tot)}), disparaissent de tous les calculs, comme si elle n'avait jamais existé${to && tot < 0 ? ` ; ${esc(to)} perd ${money(-tot)} de versements` : ''}. Pour ne plus la compter sans toucher au passé : Arrêter.`;
}
/* Annuler une échéance déjà passée (payée puis rendue, ou annulée après coup) : la dernière des 62 jours, comptée par une saisie */
function ruleLastOcc(r) { const P = E.ops(S, S.anchor - 62, S.anchor).filter(o => o.rule === r.id); return P.length ? P[P.length - 1] : null; }
function ruleRefundHTML(f, r) {
  const o = ruleLastOcc(r); if (!o) return ''; const t = T(), out = o.amount < 0;
  return `<div class="rv-blk"><div class="rv-l">Échéance du ${dmy(o.i)} : annulée</div>
<label class="lab" for="rf-i">${out ? 'Argent rendu le' : 'Argent repris le'}<input id="rf-i" class="in" type="date" min="${E.iso(o.i)}" max="${E.iso(t)}" value="${esc(f.rfI || '')}" data-in="form" data-v="rfI"></label>
<label class="lab" for="rp-i">${out ? 'À repayer le' : 'À recevoir de nouveau le'}<input id="rp-i" class="in" type="date" min="${E.iso(Math.max(t, S.anchor + 1))}" value="${esc(f.rpI || '')}" data-in="form" data-v="rpI"></label>
<div class="mut" style="font-size:12.5px">L'échéance du ${dmy(o.i)} (${signed(o.amount)}) est retirée de vos calculs, épargne comprise. ${out ? 'L\'argent rendu' : 'L\'argent repris'} compte à sa date, s'il arrive après votre dernière mise à jour (avant, vos soldes le contiennent déjà). ${out ? 'Le nouveau paiement' : 'La nouvelle rentrée'} rejoint les opérations à venir, modifiable ; sans date, ajoutez-${out ? 'le' : 'la'} plus tard.</div></div>
<div style="display:flex;justify-content:space-between;align-items:center"><button class="link" data-a="formSet" data-k="act" data-v="">Annuler</button><button class="btn pri" data-a="ruleRefundGo">Enregistrer</button></div>`;
}
function ruleActs(f) {
  const r = S.monthly.find(x => x.id === f.id); if (!r) return ''; const on = E.ruleActive(r);
  if (f.act === 'refund') return ruleRefundHTML(f, r);
  if (f.act === 'del') return `<div class="warn" style="font-size:13.5px;line-height:1.45">${ruleDelTxt(r)}</div><div style="display:flex;justify-content:space-between;align-items:center"><button class="link" data-a="formSet" data-k="act" data-v="">Annuler</button><button class="btn danger" data-a="deleteOp">Supprimer quand même</button></div>`;
  if (f.act === 'stop') { const ld = ruleLastDone(r), O = [ld != null ? ld : S.anchor].concat(ruleNext(r, 2)), k = Math.min(Number(f.stopN) || 0, O.length - 1);
    return `<div class="rv-blk"><div class="rv-l">Dernière échéance</div><div class="segs">${O.map((i, n) => `<button class="seg${n === k ? ' on' : ''}" data-a="formSet" data-k="stopN" data-v="${n}" aria-pressed="${n === k}">${n ? dmy(i) : ld != null ? dmy(i) + ', passée' : 'Aucune'}</button>`).join('')}</div><div class="mut" style="font-size:12.5px">Les échéances jusque-là restent comptées, épargne comprise. Elle rejoint « Terminées », d'où vous pourrez la reprendre.</div></div><div style="display:flex;justify-content:space-between;align-items:center"><button class="link" data-a="formSet" data-k="act" data-v="">Annuler</button><button class="btn pri" data-a="ruleStopGo">Arrêter</button></div>`; }
  const R = on ? [] : ruleNext(r, 2), k = Math.min(Number(f.resN) || 0, R.length - 1);
  const lo = ruleLastOcc(r), rf = lo ? `<div class="rf-row"><span class="mut">Passée le ${dmy(lo.i)} : ${signed(lo.amount)}</span><button class="link" data-a="ruleRefund">Annulée ou rendue ?</button></div>` : '';
  return rf + (on ? '' : `<div class="rv-blk"><div class="rv-l">Reprendre à partir de l'échéance du</div><div class="segs">${R.map((i, n) => `<button class="seg${n === k ? ' on' : ''}" data-a="formSet" data-k="resN" data-v="${n}" aria-pressed="${n === k}">${dmy(i)}</button>`).join('')}</div><div class="mut" style="font-size:12.5px">Les mois arrêtés restent vides.</div></div>`) +
    `<div style="display:flex;justify-content:space-between;align-items:center">${on ? '<button class="btn" data-a="formSet" data-k="act" data-v="stop">Arrêter</button>' : '<button class="btn" data-a="ruleResumeGo">Reprendre</button>'}<button class="btn pri" data-a="saveOp">Enregistrer</button></div><button class="link" data-a="formSet" data-k="act" data-v="del" style="align-self:flex-start;color:#C8261B">Supprimer complètement…</button>`;
}
/* ligne de Réglages › Chaque mois : le montant de la prochaine échéance, et le changement de montant le plus proche */
function ruleNote(r) {
  const L = E.amtLog(r), t = T(); if (L.length < 2) return ''; const nx = L.find(e => e.i > t);
  if (nx) return ` · <span class="${tone(nx.a - E.amtAt(r, t))}">${money(Math.abs(nx.a))} à partir du ${dmy(nx.i)}</span>`;
  const k = L.length - 1; return ` · <span class="${tone(L[k].a - L[k - 1].a)}">était ${money(Math.abs(L[k - 1].a))} avant le ${dmy(L[k].i)}</span>`;
}
function nextDue(r) { const t = T(); for (let k = E.mkey(t); k < E.mkey(t) + 25; k++) { if (r.every > 1 && (((k - (r.mk || 0)) % r.every) + r.every) % r.every) continue; const i = E.monthDay(Math.floor(k / 12), k % 12, r.day); if (i >= t) return i; } return t; }
/* premier jour possible d'une opération : le lendemain de la dernière saisie, ou aujourd'hui (après la saisie du jour) */
const opMin = () => Math.min(T(), S.anchor + 1);
function opFrom(id) { const s = E.summary(S, T()); return E.ops(S, S.anchor, s.next.i + 40).find(e => e.id === id); }
/* sous-page Réglages › Chaque mois */
function pageMonthly() {
  const sw = setSw;
  const pays = E.paydays(S, T() + 100).filter(p => p.i > Math.max(T(), S.anchor)).slice(0, 4);
  const on = S.monthly.filter(r => r.on), np = pays[0], sal = np ? np.amount : 0, out = Math.round(on.filter(r => r.amount < 0).reduce((t, r) => t + r.amount / (r.every || 1), 0)), inn = Math.round(on.filter(r => r.amount > 0).reduce((t, r) => t + r.amount / (r.every || 1), 0)) + sal; return `${fluxCard()}${aboCard()}${on.length ? `<div class="two"><div><div class="mut">Sorties par an</div><div class="num down" style="font-size:28px">${money(out * 12)}</div><div class="sub">${money(out)} par mois en moyenne</div></div><div><div class="mut">Rentrées par an</div><div class="num up" style="font-size:28px">${money(inn * 12)}</div><div class="sub">${money(inn)} par mois</div></div></div>` : ''}<div class="mut">Tout ce qui revient : loyer et abonnements chaque mois, assurances ou impôts par trimestre ou par an.</div>${sw('Jours ouvrés', 'workdays', S.settings.workdays, 'Une échéance un week-end ou un jour férié passe au jour ouvré suivant ; la paie supposée, au jour ouvré précédent.')}<div>${np ? `<button class="row" data-a="sub" data-v="pay"><span class="grow">Salaire<span class="sub">prochain le ${dm(np.i)} · se règle dans Paies ›</span></span><span class="up">${signed(sal)}</span></button>` : ''}${(() => { const L = S.monthly.slice().sort((a, b) => a.day - b.day), row = r => `<div class="row"><button style="flex:1;border:0;background:none;text-align:left;padding:0;font-size:14px;min-height:40px" data-a="editRule" data-v="${r.id}">${esc(r.label)}<span class="sub">${E.ruleActive(r) ? (r.every > 1 ? FREQ[r.every] + ', prochaine le ' + dm(nextDue(r)) : r.ap ? 'le lendemain de la paie' : 'le ' + r.day + ' du mois') : ruleEndTxt(r)}${ruleNote(r)}</span></button><span class="${tone(r.amount)}" style="${r.on ? '' : 'opacity:.4'}">${signed(E.amtAt(r, nextDue(r)))}</span><input class="sw" type="checkbox" role="switch" aria-label="${esc(r.label)} compté" data-ch="ruleOn" data-v="${r.id}" ${r.on ? 'checked' : ''}></div>`, on = L.filter(E.ruleActive), off = L.filter(r => !E.ruleActive(r)); return on.map(row).join('') + (off.length ? `<details class="pv-got"><summary>Terminées (${off.length})</summary>${off.map(row).join('')}<div class="mut" style="font-size:12.5px;padding:4px 0 8px">Arrêtées : leurs échéances passées restent comptées. Rallumez-en une pour la reprendre à la prochaine échéance.</div></details>` : ''); })()}</div><button class="btn pri" data-a="newRule" style="align-self:flex-start">Ajouter</button>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  newExtra: () => { ui.form = Object.assign(nf(), { mode: 'extra', sign: 'out', amount: '', label: '', date: E.iso(Math.max(T(), opMin())) }); ui.sheet = 'op'; ui.flash = ''; },
  tpl: (v, el) => { Object.assign(ui.form, { label: v, day: el.dataset.d, sign: el.dataset.s }); setTimeout(() => { const a = document.getElementById('f-amount'); if (a) a.focus(); }, 30); },
  newRule: () => { ui.form = Object.assign(nf(), { mode: 'rule', sign: 'out', amount: '', label: '', every: 1, next: '', day: String(E.parts(T()).d) }); ui.sheet = 'op'; },
  editRule: v => { const r = S.monthly.find(x => x.id === v), a0 = E.amtAt(r, ruleNext(r, 1)[0]); ui.form = Object.assign(nf(), { mode: 'rule', id: r.id, effN: 0, stopN: 0, resN: 0, act: '', dest: r.dest || '', sign: a0 > 0 ? 'in' : 'out', amount: plain(Math.abs(a0)), label: r.label, day: String(r.day), every: r.every || 1, next: r.every > 1 ? E.iso(nextDue(r)) : '' }); ui.sheet = 'op'; },
  editOp: v => {
    const e = opFrom(v); if (!e) return;
    const x = S.extras.find(q => q.id === v);
    ui.form = Object.assign(nf(), { mode: x ? 'extra' : 'occ', dest: x ? x.dest || '' : '', id: v, origin: e.origin, sign: e.amount > 0 ? 'in' : 'out', amount: plain(Math.abs(e.amount)), label: e.label, date: E.iso(e.i) }); ui.sheet = 'op';
  },
  saveOp: () => {
    const f = ui.form, m = parse(f.amount), sg = f.sign === 'in' ? 1 : -1, n = E.copy(S);
    if (!(m > 0)) { f.error = 'Indiquez un montant.'; return; }
    if (f.mode !== 'occ' && !f.label.trim()) { f.error = 'Indiquez un libellé.'; return; }
    if (f.mode === 'rule') {
      const ev = Number(f.every || 1); let d = parseInt(f.day, 10), mk = 0;
      if (ev > 1) { if (!f.next) { f.error = 'Indiquez la prochaine échéance.'; return; } const ni = E.toDay(f.next); d = E.parts(ni).d; mk = E.mkey(ni); }
      if (!(d >= 1 && d <= 31)) { f.error = 'Jour entre 1 et 31.'; return; }
      const per = { every: ev, mk };
      let msg = f.id ? 'Échéance modifiée' : 'Échéance ajoutée';
      if (f.id) {
        /* montant, jour, fréquence : à partir de l'échéance choisie ; les échéances d'avant gardent leur montant et leur date */
        const r = n.monthly.find(q => q.id === f.id), sh = { day: d, every: ev, mk }, O = effOpts(f), eff = O[Math.min(Number(f.effN) || 0, O.length - 1)], ch = [];
        if (shapeChanged(r, sh)) { if (E.ruleActive(r)) E.ruleShape(r, eff, sh); else Object.assign(r, sh); ch.push(ev > 1 ? FREQ[ev] : 'le ' + d + ' du mois'); }
        if (E.amtAt(r, eff) !== sg * m) { E.amtSet(r, eff, sg * m); ch.push(money(m)); }
        if (ch.length) msg = f.label.trim() + ' : ' + ch.join(', ') + (E.ruleActive(r) || ch.includes(money(m)) ? ' à partir du ' + dmy(eff) : '');
        const nd = sg < 0 ? f.dest || '' : ''; if (nd !== (r.dest || '')) r.destFrom = T(); Object.assign(r, { label: f.label.trim(), dest: nd });
      }
      else n.monthly.push(Object.assign({ id: 'm' + Date.now(), day: d, amount: sg * m, label: f.label.trim(), on: true, from: T(), dest: sg < 0 ? f.dest || '' : '', destFrom: T() }, per));
      return commit(n, msg), true;
    }
    const i = f.date ? E.toDay(f.date) : NaN; if (!(i >= opMin())) { f.error = 'Date après la dernière mise à jour (' + dm(S.anchor) + ').'; return; }
    /* aujourd'hui, après une saisie du jour : pas encore dans ce solde ; comptée dès maintenant (au plus tôt demain dans le calcul, comme une
       opération pas encore passée), montrée à sa date ; la prochaine mise à jour la propose comme passée */
    const after = i <= S.anchor, id = f.mode === 'occ' || f.id ? f.id : 'x' + Date.now();
    if (f.mode === 'occ') { n.over[id] = Object.assign({}, n.over[id], { amount: sg * m, i }); delete n.over[id].late; }
    else if (f.id) { if (n.over[id]) { delete n.over[id].i; delete n.over[id].late; } Object.assign(n.extras.find(x => x.id === id), { i, amount: sg * m, label: f.label.trim(), dest: sg < 0 ? f.dest || '' : '' }); }
    else n.extras.push({ id, i, amount: sg * m, label: f.label.trim(), dest: sg < 0 ? f.dest || '' : '' });
    if (after) n.over[id] = Object.assign({}, n.over[id], { i: S.anchor + 1, late: i });
    commit(n, f.mode === 'occ' ? 'Échéance modifiée pour ce mois' : f.id ? 'Opération modifiée' : 'Opération ajoutée'); return true;
  },
  ruleRefund: () => { ui.form.act = 'refund'; ui.form.rfI = E.iso(T()); ui.form.rpI = ''; },
  /* échéance passée annulée : retirée (over cancel, épargne comprise), argent rendu en opération s'il arrive après la dernière saisie, nouveau paiement à sa date */
  ruleRefundGo: () => { const f = ui.form, r = S.monthly.find(x => x.id === f.id), o = r && ruleLastOcc(r); if (!o) return;
    const ri = f.rfI ? E.toDay(f.rfI) : null, pi = f.rpI ? E.toDay(f.rpI) : null;
    if (ri != null && !(ri >= o.i && ri <= T())) { f.error = 'Date de retour entre le ' + dmy(o.i) + ' et aujourd\'hui.'; return; }
    if (pi != null && !(pi > S.anchor)) { f.error = 'Nouvelle date après votre dernière mise à jour (' + dm(S.anchor) + ').'; return; }
    const n = E.copy(S), now = Date.now(); n.over[o.id] = Object.assign({}, n.over[o.id], { cancel: true, refund: { i: ri, again: pi } });
    if (ri != null && ri > S.anchor) n.extras.push({ id: 'x' + now, i: ri, amount: -o.amount, label: r.label + (o.amount < 0 ? ' : rendu' : ' : repris'), dest: '', ref: o.id });
    if (pi != null) n.extras.push({ id: 'x' + (now + 1), i: pi, amount: o.amount, label: r.label + ' : à nouveau', dest: o.amount < 0 ? r.dest || '' : '', ref: o.id });
    commit(n, r.label + ' du ' + dm(o.i) + ' annulé' + (pi != null ? ', à nouveau le ' + dm(pi) : '')); return true; },
  ruleStopGo: () => { const f = ui.form, n = E.copy(S), r = n.monthly.find(x => x.id === f.id); if (!r) return; const ld = ruleLastDone(r), O = [S.anchor].concat(ruleNext(r, 2)), k = Math.min(Number(f.stopN) || 0, O.length - 1);
    E.ruleStop(r, O[k]); commit(n, r.label + ' arrêtée' + (k ? ', dernière le ' + dmy(O[k]) : ld != null ? ', dernière le ' + dmy(ld) : '')); return true; },
  ruleResumeGo: () => { const f = ui.form, n = E.copy(S), r = n.monthly.find(x => x.id === f.id); if (!r) return; const R = ruleNext(r, 2), i = R[Math.min(Number(f.resN) || 0, R.length - 1)];
    E.ruleResume(r, i); commit(n, r.label + ' : reprend le ' + dmy(i)); return true; },
  deleteOp: () => {
    const f = ui.form, n = E.copy(S);
    if (f.mode === 'rule') n.monthly = n.monthly.filter(r => r.id !== f.id);
    else if (f.mode === 'extra') n.extras = n.extras.filter(x => x.id !== f.id);
    else n.over[f.id] = Object.assign({}, n.over[f.id], { cancel: true });
    commit(n, f.mode === 'occ' ? 'Pas d\'échéance ce mois-ci' : 'Opération supprimée'); return true;
  }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  workdays: (el, k) => { const n = E.copy(S); n.settings.workdays = el.checked; return commit(n, el.checked ? 'Échéances aux jours ouvrés' : 'Échéances à date fixe'); },
  /* coupée : arrêtée après la dernière échéance déjà comptée ; rallumée : reprend à la prochaine. Le passé ne bouge jamais. */
  ruleOn: (el, k) => { const n = E.copy(S), r = n.monthly.find(x => x.id === el.dataset.v); if (!r) return false;
    if (el.checked) { const i = ruleNext(r, 1)[0]; E.ruleResume(r, i); return commit(n, r.label + ' : reprend le ' + dmy(i)); }
    const ld = ruleLastDone(r); E.ruleStop(r, S.anchor); return commit(n, r.label + ' arrêtée' + (ld != null ? ', dernière le ' + dmy(ld) : '')); }
});
/* Solde · mise à jour des soldes : soldes saisis, opérations passées ou reportées, prochaine paie.
   Dépend de : E.due, E.paydays ; l'enregistrement est E.update (calc/engine.js).
   Règle : une opération décochée est reportée au lendemain ; son retard ne s'affiche qu'après. */
/* Garde-fou d'une mauvaise saisie : si le total saisi s'écarte de l'estimation de plus de 10 % (50 € au moins), compte tenu des
   opérations cochées, la feuille demande de confirmer avant d'enregistrer. Une faute de frappe ne finit plus en saisie « erreur » dans l'historique. */
function updCheck(f, bal) {
  const t = T(), s = E.summary(S, t); let exp = s.now - sepAmt(f);
  E.due(S, t).filter(e => e.kind !== 'move').forEach(e => { const lt = f.late[e.id]; if (e.i < t) { if (lt) exp -= e.amount; } else if (e.i === t) { if (!lt) exp += e.amount; } else if (f.passed[e.id]) exp += e.amount; });
  const typed = S.banks.filter(E.counted).reduce((a, b) => a + (bal[b.id] !== undefined ? bal[b.id] : b.balance), 0), gap = typed - exp;
  if (Math.abs(gap) < Math.max(5000, Math.abs(exp) * .1)) return null;
  const B = S.banks.filter(b => bal[b.id] !== undefined && bal[b.id] !== b.balance).sort((x, y) => Math.abs(bal[y.id] - y.balance) - Math.abs(bal[x.id] - x.balance)).slice(0, 2).map(b => ({ id: b.id, n: b.name, was: b.balance, now: bal[b.id] }));
  return { exp, typed, gap, B };
}
/* la paie arrivée dans cette saisie : passée et pas décochée, ou à venir et cochée « déjà passée » (en avance : elle clôt le cycle) ;
   avec elle, la feuille demande la prochaine paie, la suivante */
const updPay = (f, list, t) => list.find(e => e.kind === 'paie' && (e.i <= t ? !f.late[e.id] : !!f.passed[e.id]));
const updKey = (f, bal) => JSON.stringify([bal, f.late, f.passed, sepAmt(f)]);
/* achat à part du quotidien, déjà dans les soldes saisis (une collection, par exemple) : montant en centimes, 0 sans */
const sepAmt = f => { const m = f.sep ? parse(String(f.sep.amount || '')) : NaN; return isFinite(m) && m > 0 ? Math.round(m) : 0; };
/* le lien discret (« ◇ Un achat à part ? »), ou sa ligne une fois ouvert */
const sepHTML = f => !f.sep ? '<button class="upd-sep" data-a="updSep">◇ Un achat à part ?</button>' : `<div class="upd-sep-on"><div class="upd-sep-h"><strong>◇ Achat à part du quotidien</strong><button class="link" data-a="updSep" data-v="off">Retirer</button></div><div class="mut">Déjà dans ces soldes. Compté comme une dépense exceptionnelle d'aujourd'hui : ni quotidien, ni écart, ni budget de la semaine.</div>${amountBox('sep-amt', f.sep.amount || '', 'data-in="sep" data-v="amount" aria-label="Montant de l\'achat à part"', 'slim')}<input class="in upd-sep-l" placeholder="Libellé (cartes, collection…)" value="${esc(f.sep.label || '')}" data-in="sep" data-v="label" aria-label="Libellé de l'achat à part"></div>`;
/* soldes tapés (centimes, par compte) ; error si un montant est illisible ou si rien n'est saisi */
function updBal(f) {
  const bal = {};
  for (const b of S.banks) { const raw = f.bal[b.id]; if (raw === undefined || raw === '') continue; const m = parse(raw); if (!isFinite(m)) return { error: 'Montant invalide pour ' + b.name + '.' }; bal[b.id] = m; }
  return Object.keys(bal).length ? { bal } : { error: 'Saisissez au moins un solde.' };
}
/* l'état sur lequel la saisie s'enregistre, et ses opérations reportées ou passées en avance. Achat à part : une dépense exceptionnelle
   d'aujourd'hui, passée dans cette saisie (après une saisie du jour, posée au lendemain puis cochée passée) */
function updDraft(f) {
  const sm = sepAmt(f), passed = Object.keys(f.passed).filter(k => f.passed[k]), late = Object.keys(f.late).filter(k => f.late[k]); let st = S;
  if (sm) { const t = T(), id = 'x' + Date.now(); st = E.copy(S); st.extras = st.extras.concat({ id, i: t, amount: -sm, label: String(f.sep.label || '').trim() || 'Achat à part', dest: '' });
    if (t <= S.anchor) { st.over = Object.assign({}, st.over, { [id]: { i: S.anchor + 1, late: t } }); passed.push(id); } }
  return { st, sm, passed, late };
}
/* Ligne grise d'un compte, une fois son solde tapé : la variation et, si des opérations prévues sont comptées, la variation nette
   (sans elles) puis brute (tout ce qui a bougé).
   Même calcul que l'historique : E.update sur l'état que la saisie produirait, puis hChain d'une seconde instance (opérations passées,
   virements, rentrées, salaire reconnu). Les opérations n'ont pas de compte : elles sont retirées du compte saisi qui a le plus bougé,
   comme dans l'inspection ; la somme des lignes est la variation réelle moins les opérations passées. */
let updPrevS = null;
const HXU = makeHistory(E, () => updPrevS, () => T(), { rbIsMonthly: o => rbIsMonthly(o) });
function updOps(f, bal) {
  const d = updDraft(f), t = T(), m = f.np ? parse(f.np.amount) : NaN, i = f.np && f.np.date ? E.toDay(f.np.date) : NaN;
  const np = f.np && updPay(f, E.due(S, t), t) && m >= 0 && i > t ? { i, amount: m } : null;
  updPrevS = E.update(d.st, t, bal, d.late, d.passed, np, Date.now());
  const C = HXU.hChain(), c = C[C.length - 1]; updPrevS = null;
  return c && c.prev && !c.first && !c.err && !c.gap && !c.rec ? c.ops : 0;
}
/* par compte saisi : d (nouveau solde − avant) et, sur le compte qui a le plus bougé, hp (d − opérations passées) */
function updDiff(f) {
  const out = {}; if (!f || !f.bal) return out;
  S.banks.forEach(b => { const raw = f.bal[b.id]; if (raw === undefined || raw === '') return; const m = parse(raw); if (isFinite(m)) out[b.id] = { d: m - b.balance }; });
  const B = updBal(f); if (B.error) return out;
  const ops = updOps(f, B.bal), tgt = ops ? S.banks.filter(b => out[b.id] && E.counted(b)).sort((x, y) => Math.abs(out[y.id].d) - Math.abs(out[x.id].d))[0] : null;
  if (tgt) out[tgt.id].hp = out[tgt.id].d - ops;
  return out;
}
const updDiffHTML = x => !x ? '' : '· ' + (x.hp != null ? `<span class="upd-hp">${signed(x.hp)} net</span> · <span class="upd-hp ${tone(x.d)}">${signed(x.d)} brut</span>` : `<span class="${tone(x.d)}">${signed(x.d)}</span>`);
const updLines = () => { if (ui.sheet !== 'update') return; const D = updDiff(ui.form); S.banks.forEach(b => { const el = document.getElementById('d-' + b.id); if (el) el.innerHTML = updDiffHTML(D[b.id]); }); };
function updChkHTML(c) {
  return `<div class="upd-chk" role="alert"><strong>Ce solde est-il le bon ?</strong>${c.B.map(b => `<div>${esc(b.n)} : <b>${money(b.now)}</b>, avant ${money(b.was)}.</div>`).join('')}<div class="mut">L'app attendait environ ${money(c.exp)} en tout ; avec ${c.B.length > 1 ? 'ces soldes' : 'ce solde'}, ${money(c.typed)} : ${money(Math.abs(c.gap))} de ${c.gap < 0 ? 'moins' : 'plus'}. Une faute de frappe resterait dans l'historique.</div>
<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><button class="btn" data-a="updFix">Corriger</button><button class="btn pri" data-a="updOk">Oui, c'est bien ça</button></div></div>`;
}
function updateSheet() {
  const f = ui.form, t = T(), list = E.due(S, t).filter(e => e.kind !== 'move'), past = list.filter(e => e.i <= t), soon = list.filter(e => e.i > t);
  const opRow = e => { const late = e.i <= t; const on = late ? !f.late[e.id] : !!f.passed[e.id]; return `<label class="row"><input type="checkbox" style="width:20px;height:20px;accent-color:#2236D9;flex:none" data-ch="${late ? 'late' : 'passed'}" data-v="${esc(e.id)}" ${on ? 'checked' : ''}><span class="grow">${esc(e.label)}<span class="sub">${'prévu le ' + dm(e.late != null ? e.late : e.i)}${e.late != null && t > e.late ? ` · <span class="late">${lateTxt(e, t)}</span>` : ''}${late ? '' : ', déjà passé ?'}${late && !on ? ' · reporté à demain' : ''}</span></span><span class="${tone(e.amount)}">${signed(e.amount)}</span></label>`; };
  const pay = updPay(f, list, t), nextP = pay ? E.paydays(S, t + 70).find(p => p.i > Math.max(t, pay.i)) : null;
  if (pay && !f.np) f.np = { date: E.iso(nextP.i), amount: plain(nextP.amount) };
  const W = S.banks.filter(isWallet), D = updDiff(f);
  /* un compte : son nom, son solde d'avant, le champ du nouveau solde (le premier compte prend le clavier) */
  const balRow = (b, k, tag) => `<div style="padding:8px 0 4px;border-bottom:1px solid #E3E4E8"><div style="display:flex;justify-content:space-between;font-size:13.5px"><label for="u-${b.id}"><strong>${esc(b.name)}</strong>${tag}</label><span class="mut upd-was">avant ${money(b.balance)} <span id="d-${b.id}">${updDiffHTML(D[b.id])}</span></span></div><div style="display:flex;gap:8px;align-items:center">${amountBox('u-' + b.id, f.bal[b.id] || '', `data-in="bal" data-v="${b.id}"${k ? '' : ' data-auto'}`, 'slim')}<button class="btn" data-a="flip" data-v="u-${b.id}" aria-label="Solde négatif">±</button></div></div>`;
  return head('Mettre à jour') + `<div class="mut">Les soldes affichés par vos banques maintenant.</div>` +
    S.banks.filter(b => !isWallet(b)).map((b, k) => balRow(b, k, '')).join('') +
    /* cartes prépayées : une pastille chacune, sur une seule ligne ; toucher ouvre son champ (facultatif) */
    (W.length ? `<div class="wl-chips">${W.map(b => { const m = f.bal[b.id] ? parse(f.bal[b.id]) : NaN, on = !!(f.wOpen || {})[b.id]; return `<button class="wl-chip${on ? ' on' : ''}" data-a="walletOpen" data-v="${b.id}" aria-expanded="${on}" aria-label="${esc(b.name)}, ${WALLET.l.toLowerCase()} : modifier le solde">${cardIco(16)}<span>${esc(b.name)}</span><strong>${money(isFinite(m) ? m : b.balance)}</strong>${b.out ? '<small>hors budget</small>' : ''}<span aria-hidden="true">✎</span></button>`; }).join('')}</div>${W.filter(b => (f.wOpen || {})[b.id]).map(b => balRow(b, 1, ` <span class="mut">· ${WALLET.l.toLowerCase()}${b.out ? ', hors budget' : ''}</span>`)).join('')}` : '') +
    (past.length ? `<strong style="font-size:15px;margin-top:6px">Ces opérations sont-elles passées ?</strong><div class="mut">Les dates bancaires varient : décochez ce qui n'apparaît pas encore sur vos comptes.</div>${past.map(opRow).join('')}` : '') +
    (soon.length ? `<strong style="font-size:15px;margin-top:6px">Passées en avance ?</strong><div class="mut">Cochez ce qui est déjà débité ou reçu, pour ne pas le compter deux fois.</div>${soon.map(opRow).join('')}` : '') +
    (pay ? `<strong style="font-size:15px;margin-top:6px">Prochaine paie</strong><div class="mut">Même montant par défaut. Corrigez si besoin.</div>${amountBox('np-amt', f.np.amount, 'data-in="np" data-v="amount" aria-label="Montant de la prochaine paie"', 'plus slim', '+')}<label class="lab" for="np-date">Date<input id="np-date" class="in" type="date" min="${E.iso(t + 1)}" value="${esc(f.np.date)}" data-in="np" data-v="date"></label>` : '') +
    (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') + (f.chk ? updChkHTML(f.chk) : `<div class="upd-end">${sepHTML(f)}<button class="btn pri end" data-a="saveUpdate">Enregistrer</button></div>`);
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  walletOpen: v => { const o = ui.form.wOpen = ui.form.wOpen || {}; o[v] = !o[v]; if (o[v]) setTimeout(() => { const el = document.getElementById('u-' + v); if (el) el.focus(); }, 30); },
  openUpdate: () => { ui.form = Object.assign(nf(), { bal: {}, late: {}, passed: {} }); E.due(S, T()).forEach(e => { if (e.i === T()) ui.form.late[e.id] = true; }); ui.sheet = 'update'; ui.flash = ''; },
  updSep: v => { if (v === 'off') { ui.form.sep = null; return; } ui.form.sep = { amount: '', label: '' }; setTimeout(() => { const el = document.getElementById('sep-amt'); if (el) el.focus(); }, 30); },
  updOk: () => { ui.form.okKey = ui.form.chkKey; ui.form.chk = null; return A.saveUpdate(); },
  updFix: () => { const c = ui.form.chk; ui.form.chk = null; const id = c && c.B[0] ? c.B[0].id : null; setTimeout(() => { const el = id && document.getElementById('u-' + id); if (el) { el.focus(); el.select(); } }, 30); },
  saveUpdate: () => {
    const f = ui.form, B = updBal(f); if (B.error) { f.error = B.error; return; } const bal = B.bal;
    f.error = ''; const key = updKey(f, bal); if (f.okKey !== key) { const c = updCheck(f, bal); if (c) { f.chk = c; f.chkKey = key; return; } } f.chk = null;
    let np = null;
    if (f.np && updPay(f, E.due(S, T()), T())) { const m = parse(f.np.amount), i = f.np.date ? E.toDay(f.np.date) : NaN; if (!(m >= 0) || !(i > T())) { f.error = 'Vérifiez la prochaine paie.'; return; } np = { i, amount: m }; }
    const { st, sm, passed, late } = updDraft(f);
    commit(E.update(st, T(), bal, late, passed, np, Date.now()), sm ? 'Soldes mis à jour, ' + money(sm) + ' à part' : 'Soldes mis à jour'); dailyAfterUpdate('Soldes mis à jour'); return true;
  }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  late: (el, k) => { ui.form.late[el.dataset.v] = !el.checked; return render(); },
  passed: (el, k) => { ui.form.passed[el.dataset.v] = el.checked; if (/^pay@/.test(el.dataset.v)) return render(); updLines(); }
});
/* Solde · la semaine : ligne de l'accueil, budget de la semaine (poche) et sa courbe, notification, fiche de la semaine (Par défaut / Fixé / Maximum).
   Dépend de : weekStat, pocket, weekBudget, pkStreak (calc/history.js), E.summary.
   Règle : le budget est crédité chaque matin au début des heures actives ; lecture seule, hors reste à vivre. */
/* mode « calculé par l'app » : ce qu'on peut se permettre par jour jusqu'à la paie, figé au début de la semaine (au premier passage) */
function weekAutoFreeze() {
  if (!S || !S.daily || !S.daily.on) return; const mon = E.weekMon(T()), W = S.weekDly || (S.weekDly = {}), w = W[mon];
  if ((w && w.m === 'auto' && w.a == null) || (!w && S.daily.autoWeek)) { const mx = E.weekMax(S, T(), mon); if (mx != null) W[mon] = { m: 'auto', a: Math.max(0, mx), at: T() }; }
}
function weekLine() {
  if (!S.daily || !S.daily.on || !(S.log || []).length) return ''; const t = T(), mon = E.weekMon(t), CH = hChain(), w = weekStat(mon, CH), ws = weekSet(mon); if (!w.n && !ws) return ''; const pk = pocket(mon, CH);
  const hid = S.settings.hidden, word = ecartWord(w.ord), cls = word === 'dans le prévu' ? '' : tone(w.ord), tr = E.tripAt(S, t), tag = tr ? ' · ✈️ ' + esc(tr.name) + ' jour ' + (t - tr.start + 1) + '/' + (tr.end - tr.start + 1) : ws ? ' · ' + (hid ? '••' : money(ws.a)) + '/jour' + (ws.m === 'auto' ? ' (maximum)' : '') : '';
  const H = v => hid ? '••' : money(v), bud = weekBudget(mon), left = bud - w.spent;
  if (S.settings.wkLine === 'ecart') return `<button class="wk-line" data-a="weekOpen" data-v="${mon}" aria-label="Cette semaine${tag} : ${w.n ? word : 'pas encore de saisie'}. Ouvrir la semaine"><span>Cette semaine${tag} · <strong class="${cls}">${w.n ? word + (word === 'dans le prévu' ? '' : ' ' + H(Math.abs(w.ord))) : 'pas encore de saisie'}</strong></span><span class="mut">${H(w.spent)} dépensés, ${H(w.prev)} prévus à ce jour${left > 0 ? ' · reste ' + H(left) + ' sur la semaine' : ''}</span></button>`;
  const v = pk.now < 0 ? `budget dépassé de ${H(-pk.now)}` : `${H(pk.now)} disponibles`;
  return `<button class="wk-line" data-a="weekOpen" data-v="${mon}" aria-label="Cette semaine${tag} : ${v}. Ouvrir la semaine"><span>Cette semaine${tag} · <strong class="${pk.now < 0 ? 'down' : ''}">${v}</strong></span><span class="mut">${H(w.spent)} dépensés sur ${H(bud)}${pk.next ? ' · ' + H(pk.next.cr) + ' de plus ' + (pk.next.i === t ? 'à ' + hActW()[0] + ' h' : 'demain matin') : ''}</span></button>`;
}
/* courbe en marches : le crédit du matin monte d'un coup, la dépense redescend sur la journée ; pointillés = sans autre dépense */
function pkChart(P) {
  const W = 320, H = 92, B = 74, t = T(), [h0, h1] = hActW(), hr = new Date(), fr = Math.max(0, Math.min(1, (hr.getHours() + hr.getMinutes() / 60 - h0) / (h1 - h0))), X = k => k / 7 * W;
  const sol = [[0, P.carry]], dot = []; let cur = P.carry, nowPt = null;
  P.days.forEach((d, k) => {
    if (d.i < t) { sol.push([X(k), d.top], [X(k + 1), d.lv]); cur = d.lv; }
    else if (d.i === t && d.open) { sol.push([X(k), d.top], [X(k + fr), P.now]); nowPt = [X(k + fr), P.now]; dot.push([X(k + fr), P.now], [X(k + 1), P.now]); cur = P.now; }
    else { if (!dot.length) dot.push([X(k), cur]); dot.push([X(k), cur + d.cr], [X(k + 1), cur + d.cr]); cur += d.cr; if (d.i === t) nowPt = [X(k), P.now]; }
  });
  const vs = sol.concat(dot).map(p => p[1]).concat(0), mn = Math.min(...vs), mx = Math.max(...vs, 1), Y = v => 6 + (mx - v) / (mx - mn) * (B - 10), path = pts => pts.map((p, k) => (k ? 'L' : 'M') + p[0].toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('');
  const area = sol.length > 1 ? `<path d="${path(sol)}L${sol[sol.length - 1][0].toFixed(1)} ${Y(0).toFixed(1)}L0 ${Y(0).toFixed(1)}Z" fill="rgba(34,54,217,.08)"/>` : '';
  const L = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
  let run = P.now; const lvl = P.days.map(d => d.i < t || (d.i === t && d.open) ? (d.i === t ? P.now : d.lv) : (run += d.cr));
  const JL = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'], hid = S.settings.hidden, M = v => hid ? '••' : fmt(Math.round(v));
  const tip = (p, k) => { const d = P.days[k], fut = !(d.i < t || (d.i === t && d.open)), net = d.cr - d.sp, hd = `<span style="opacity:.75">${d.i === t ? 'Aujourd\'hui' : JL[k] + ' ' + dm(d.i)}</span><br>`, sg = v => (v < 0 ? '−' : '+') + M(Math.abs(v));
    if (!d.cr && !d.sp) return hd + 'Avant votre première saisie';
    if (fut) return hd + `<strong>${M(d.cr)} ajoutés le matin</strong><br><span style="opacity:.75">jusqu'à ${M(lvl[k])} le soir sans autre dépense</span>`;
    return hd + `<strong style="color:${net < -100 ? '#FFB4AB' : net > 100 ? '#9FE0B4' : '#fff'}">${sg(net)} ${d.i === t ? 'depuis ce matin' : 'sur la journée'}</strong><br><span style="opacity:.75">${M(d.cr)} ajoutés, ${M(d.sp)} dépensés</span><br>${lvl[k] < 0 ? 'Budget dépassé ' + (d.i === t ? 'maintenant' : 'le soir') + ' de ' + M(-lvl[k]) : 'Disponible ' + (d.i === t ? 'maintenant' : 'le soir') + ' : ' + M(lvl[k])}`; };
  return scrubWrap('pk', `<svg class="pk-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Budget de la semaine disponible, jour après jour">
${mn < 0 ? `<rect x="0" y="${Y(0).toFixed(1)}" width="${W}" height="${(Y(mn) - Y(0)).toFixed(1)}" fill="rgba(200,38,27,.07)"/>` : ''}${area}
<line x1="0" x2="${W}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" stroke="#D9DBE1" stroke-width="1"/>
${[1, 2, 3, 4, 5, 6].map(k => `<line x1="${X(k)}" x2="${X(k)}" y1="4" y2="${B}" stroke="#F0F1F3" stroke-width="1"/>`).join('')}
${sol.length > 1 ? `<path d="${path(sol)}" fill="none" stroke="#2236D9" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>` : ''}
${dot.length > 1 ? `<path d="${path(dot)}" fill="none" stroke="#2236D9" stroke-width="1.6" stroke-dasharray="3 4" stroke-linejoin="round" vector-effect="non-scaling-stroke" opacity=".7"/>` : ''}
${L.map((l, k) => `<text x="${(X(k) + W / 14).toFixed(1)}" y="${H - 3}" text-anchor="middle" font-size="10.5" fill="${P.a + k === t ? '#101114' : '#8A8D96'}" font-weight="${P.a + k === t ? 700 : 400}">${l}</text>`).join('')}
</svg>${nowPt ? `<i class="pk-now${P.now < 0 ? ' neg' : ''}" style="left:${(nowPt[0] / W * 100).toFixed(2)}%;top:${(Y(nowPt[1]) / H * 100).toFixed(2)}%"></i>` : ''}`,
    P.days.map((d, k) => ({ t: d.i, v: lvl[k] })), { fx: k => (P.days[k].i === t && P.days[k].open ? k + fr : k + 1) / 7, tip });
}
function pkNotif() {
  const t = T(), P = pocket(E.weekMon(t)), n = S.notif || {}, eve = (n.hour === undefined ? 20 : n.hour) >= 15, sun = (t + 3) % 7 === 6, last = (S.log || []).filter(l => !l.err && l.after != null).pop(), M = v => (v < 0 ? '−' : '') + fmt(Math.abs(v));
  const old = last && last.i < t ? ' (dépenses comptées jusqu\'au ' + dm(last.i) + ')' : '';
  if (!eve) return (P.now < 0 ? 'Budget de la semaine dépassé de ' + (old ? 'au moins ' : '') + M(-P.now) : 'Budget de la semaine : ' + (old ? 'au plus ' : '') + M(P.now) + ' disponibles ce matin') + old;
  if (sun) return (P.now < 0 ? 'Budget de la semaine dépassé de ' + (old ? 'au moins ' : '') + M(-P.now) : 'Budget de la semaine : ' + (old ? 'au plus ' : '') + M(P.now) + ' non dépensés') + old + (S.daily.carry ? ', ' + (P.now >= 0 ? 'gardés' : 'reportés') + ' pour la semaine suivante' : '');
  return (P.now < 0 ? 'Budget de la semaine dépassé de ' + (old ? 'au moins ' : '') + M(-P.now) : 'Budget de la semaine : ' + (old ? 'au plus ' : '') + M(P.now) + ' disponibles') + old + (P.next ? ', ' + fmt(P.next.cr) + ' de plus demain matin' : '');
}
const pkWhen = i => i === T() ? 'ce matin' : i === T() + 1 ? 'demain matin' : ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'][E.parts(i).wd] + ' matin';
function pocketBlock(a, CH) {
  if (!S.daily || !S.daily.on) return '';
  const P = pocket(a, CH), t = T(), mon = E.weekMon(t), cur = a === mon, past = a < mon, hid = S.settings.hidden, H = v => hid ? '••' : money(v), h0 = hActW()[0];
  const last = (S.log || []).filter(l => !l.err && l.after != null).pop();
  let lab, val, sub; const cr = H(P.days[0].cr);
  if (past) { val = P.end; lab = P.end >= 0 ? 'Reste en fin de semaine' : 'Dépassement en fin de semaine'; sub = P.end >= 0 ? (S.daily.carry ? 'gardés pour la semaine suivante' : 'non dépensés') : (S.daily.carry ? 'reportés sur la semaine suivante' : 'dépensés en plus du prévu'); }
  else if (cur) { val = P.now; const nx = P.next ? ` · <span class="up">${H(P.next.cr)} de plus</span> ${P.next.i === t ? 'à ' + h0 + ' h' : pkWhen(P.next.i)}` : '';
    if (P.now >= 0) { lab = 'Disponible maintenant'; sub = 'sur votre budget de la semaine' + nx; }
    else { lab = 'Budget dépassé pour l\'instant'; sub = H(-P.now) + ' dépensés en avance sur les jours suivants' + (P.zero ? ` · de nouveau disponible ${P.zero === t ? 'à ' + h0 + ' h' : pkWhen(P.zero)} si vous ne dépensez plus rien` : ' · dépassé jusqu\'à dimanche, même sans autre dépense'); } }
  else { lab = 'Disponible lundi matin'; val = P.carry + P.days[0].cr; sub = (P.carry ? (P.carry > 0 ? 'dont ' + H(P.carry) + ' gardés de cette semaine, si vous ne dépensez plus rien' : 'après ' + H(-P.carry) + ' de dépassement de cette semaine') + ' · ' : '') + 'puis ' + cr + ' de plus chaque matin'; }
  const foot = [];
  if (cur && P.next) foot.push(`Si vous ne dépensez plus rien d'ici dimanche soir : <strong>${H(P.end)}</strong>`);
  if (P.carry && (past || cur)) foot.push(P.carry > 0 ? `Dont ${H(P.carry)} gardés de la semaine d'avant` : `Dont ${H(-P.carry)} de dépassement de la semaine d'avant`);
  const st = cur ? pkStreak() : 0; if (st >= 2) foot.push(`<span class="up">${st} jours de suite</span> sans dépasser le montant du jour`);
  if (cur && last && last.i <= t) foot.push(`Dépenses comptées jusqu'à votre dernière saisie, ${last.i === t ? 'aujourd\'hui' : 'le ' + dm(last.i)}${hHm(last) ? ' à ' + hHm(last) : ''}`);
  return `<div class="pk"><div class="pk-lab">${lab}</div><div class="pk-v num${val < 0 ? ' down' : ''}">${H(val)}</div><div class="pk-sub">${sub}</div>
<div class="pk-c">${pkChart(P)}</div>${foot.length ? `<div class="pk-foot">${foot.join('<br>')}</div>` : ''}
<label class="row" style="gap:10px;min-height:44px;font-size:13.5px"><span class="grow">Garder le reste pour la semaine suivante<span class="sub">Ce qui reste du budget dimanche soir, ou ce qui manque, passe à la semaine suivante. Sinon, le budget repart de zéro chaque lundi.</span></span><input class="sw" type="checkbox" role="switch" data-ch="pkCarry" ${S.daily.carry ? 'checked' : ''}></label></div>`;
}
const wkAmt = () => { const f = ui.form; if (f.m === 'perso') return Math.max(0, Math.round(dec(f.a || '0') * 100)); if (f.m === 'auto') return Math.max(0, wkMax(ui.wk) || 0); return S.daily.amount; };
function wkMax(a) { const ws = weekSet(a); if (ws && ws.m === 'auto' && ws.a != null) return ws.a; return E.weekMax(S, T(), a); }
function wkPreview() {
  const a = ui.wk, w = weekStat(a), amt = wkAmt(), ws = weekSet(a), curAmt = ws ? ws.a : S.daily.amount, len = hActLen(); if (!w.n || !(w.Hw > 0) || amt === curAmt) return '';
  const e = Math.round(amt * w.Hw / len) - w.spent, wd = ecartWord(e), wo = ecartWord(w.ord), cl = wd === 'dans le prévu' ? '' : tone(e);
  return `Avec ${money(amt)} par jour : <strong class="${cl}">${wd}${wd === 'dans le prévu' ? '' : ' ' + money(Math.abs(e))}</strong> <span class="mut">au lieu ${wo === 'dans le prévu' ? 'de « dans le prévu »' : (wo === 'marge' ? 'd\'une marge de ' : 'd\'un dépassement de ') + money(Math.abs(w.ord))}</span>`;
}
function wkLive() { const p = document.getElementById('wk-prev'), t = document.getElementById('wk-tot'), b = document.getElementById('wk-go'); const h = wkPreview(); if (p) { p.innerHTML = h; p.style.display = h ? '' : 'none'; } if (t) t.textContent = wkTotText(); if (b) b.textContent = wkGoText(); }
const wkTotText = () => { const amt = wkAmt(); return 'soit ' + money(amt * 7) + ' la semaine' + (ui.form.m !== 'def' ? ' · par défaut ' + money(S.daily.amount) : ''); };
const wkGoText = () => { const f = ui.form; return f.m === 'def' ? 'Revenir au montant par défaut' : f.m === 'auto' ? 'Prendre le maximum pour la semaine' : 'Fixer ' + money(wkAmt()) + ' pour la semaine'; };
function weekSheet() {
  const mon = E.weekMon(T()), a = ui.wk, f = ui.form, t = T(), w = weekStat(a), ws = weekSet(a), past = a < mon, cur = a === mon, hid = S.settings.hidden, H = v => hid ? '••' : money(v);
  const amt = wkAmt();
  const effBud = weekBudget(a), D = weekDays(a), lastDay = (S.log || []).reduce((m, l) => Math.max(m, l.i), -1);
  /* jauge : dépensé sur le budget, repère « à ce jour » */
  const pct = v => Math.max(0, Math.min(100, effBud ? v / effBud * 100 : 0)), over = w.spent > w.prev + 100, left = effBud - w.spent, daysLeft = cur ? a + 7 - t : past ? 0 : 7;
  const gauge = w.n ? `<div><div style="display:flex;justify-content:space-between;align-items:baseline"><span style="font-size:24px;font-weight:650">${H(w.spent)}</span><span class="mut" style="font-size:13px">sur ${H(effBud)}</span></div>
<div class="wk-g"><span style="width:${pct(Math.min(w.spent, w.prev))}%;background:#101114"></span>${over ? `<span style="width:${pct(w.spent) - pct(w.prev)}%;background:#C8261B"></span>` : `<span style="width:${pct(w.prev) - pct(w.spent)}%;background:rgba(15,122,54,.35)"></span>`}</div>
${past ? '' : `<div style="position:relative;height:16px"><i class="wk-tick" style="left:${pct(w.prev)}%"></i><span class="wk-tl" style="left:${Math.min(88, Math.max(10, pct(w.prev)))}%">à ce jour</span></div>`}
<div style="font-size:14px;margin-top:2px"><strong class="${ecartWord(w.ord) === 'dans le prévu' ? '' : tone(w.ord)}">${ecartWord(w.ord) === 'dans le prévu' ? 'Dans le prévu' : (w.ord < 0 ? 'Dépassement ' : 'Marge ') + H(Math.abs(w.ord))}</strong><span class="mut">${daysLeft && left > 0 ? ' · reste ' + H(left) + ' pour ' + daysLeft + ' jour' + (daysLeft > 1 ? 's' : '') : past ? ' · semaine terminée' : ''}</span></div></div>`
    : `<div class="mut">${past ? 'Aucune saisie cette semaine-là.' : cur ? 'Pas encore de saisie cette semaine : le budget part de ' + H(effBud) + '.' : 'Semaine à venir : vous pouvez déjà fixer son montant.'}</div>`;
  /* sept jours : dépense des jours passés couverts par une saisie ; pointillés à hauteur du montant prévu pour les autres */
  const known = d => d.cov > 0 && d.i <= lastDay, mx = Math.max(1, ...D.map(d => known(d) ? Math.max(d.spent, dlyDay(d.i)) : (d.i < t && w.n ? dlyDay(d.i) : amt))), L = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
  const days = `<div class="wk-days" role="img" aria-label="Dépense de chaque jour de la semaine">${D.map((d, k) => { const k2 = known(d), b = k2 ? dlyDay(d.i) : (d.i < t && w.n ? dlyDay(d.i) : amt), h = Math.max(4, Math.round((k2 ? d.spent : b) / mx * 56)), red = k2 && d.spent > b + 100; return `<div class="wk-d"><i style="height:${h}px;${k2 ? 'background:' + (red ? '#C8261B' : '#101114') : 'border:1.5px dashed #9A9CA3'}" title="${dm(d.i)} : ${k2 ? money(Math.round(d.spent)) + ' dépensés' : money(b) + ' prévus'}"></i><span${d.i === t ? ' style="font-weight:700;color:#101114"' : ''}>${L[k]}</span></div>`; }).join('')}</div>`;
  const seg = (v, l) => `<label class="wk-seg${f.m === v ? ' on' : ''}"><input type="radio" name="wkm" class="vh" data-ch="wkMode" value="${v}" ${f.m === v ? 'checked' : ''}>${l}</label>`;
  const big = f.m === 'perso' ? `<div class="wk-step"><button class="wk-pm" data-a="wkStep" data-v="-50" aria-label="Moins 50 centimes">−</button><span class="wk-big"><input id="wk-amt" class="wk-in" inputmode="decimal" value="${esc(f.a)}" data-in="form" data-v="a" aria-label="Montant par jour pour la semaine"><span>€</span></span><button class="wk-pm" data-a="wkStep" data-v="50" aria-label="Plus 50 centimes">+</button></div>`
    : `<div class="wk-step"><span class="wk-big" style="justify-content:center">${amt != null ? H(amt).replace(/\s?€$/, '') : '–'}<span>€</span></span></div>`;
  const sub = f.m === 'def' ? 'Le montant des Réglages, pour toutes les semaines sans montant fixé.' : f.m === 'auto' ? (ws && ws.m === 'auto' && ws.a != null ? 'Figé le ' + dm(ws.at) + ' : ' : '') + 'votre solde disponible divisé par les jours restants jusqu\'à la paie. Au-delà, vous finissez le cycle dans le rouge.' : 'Votre engagement pour la semaine : courbe, point bas, veille de paie et historique en tiennent compte.';
  const changed = f.m !== (ws ? ws.m : 'def') || (f.m === 'perso' && wkAmt() !== (ws && ws.m === 'perso' ? ws.a : -1)) || (f.m === 'auto' && !!f.all !== !!S.daily.autoWeek);
  const pv = wkPreview();
  return head(cur ? 'Semaine en cours' : past ? 'Semaine passée' : 'Semaine à venir') + `<div class="wk-nav"><button class="wk-arr" data-a="weekNav" data-v="-1" aria-label="Semaine précédente" ${a <= mon - 56 ? 'disabled' : ''}>‹</button><span>${dm(a)} – ${dm(a + 6)}</span><button class="wk-arr" data-a="weekNav" data-v="1" aria-label="Semaine suivante" ${a >= mon + 56 ? 'disabled' : ''}>›</button></div>
${gauge}${pocketBlock(a)}${days}
<div class="wk-box"><div class="mut" style="font-size:13px">Par jour pour cette semaine</div>
<div class="wk-segs" role="radiogroup" aria-label="Montant par jour">${seg('def', 'Par défaut')}${seg('perso', 'Fixé')}${seg('auto', 'Maximum')}</div>
${big}<div id="wk-tot" class="mut" style="text-align:center;font-size:13px">${wkTotText()}</div>
<div class="mut" style="font-size:12.5px;text-align:center">${sub}</div>
${f.m === 'auto' ? `<label class="row" style="gap:10px;min-height:44px;font-size:13.5px"><span class="grow">Toutes les semaines</span><input class="sw" type="checkbox" role="switch" data-ch="wkAll" ${f.all ? 'checked' : ''}></label>` : ''}
<div id="wk-prev" class="wk-prev" style="${pv ? '' : 'display:none'}">${pv}</div>
${past && w.n && changed ? '<div class="mut" style="font-size:12px">Changer une semaine passée change l\'écart de ses saisies.</div>' : ''}
${f.error ? `<div class="warn">${esc(f.error)}</div>` : ''}
${changed ? `<div style="display:flex;justify-content:flex-end"><button id="wk-go" class="btn pri" data-a="weekSave">${wkGoText()}</button></div>` : `<div class="mut" style="font-size:12.5px;text-align:right">${ws ? 'Montant de cette semaine' : 'Montant par défaut appliqué'}</div>`}</div>
<button class="link" data-a="goHist" style="align-self:flex-start;font-size:13px">Voir l'historique des soldes</button>`;
}
/* sous-page Réglages › Calculs et budgets */
function pageCalc() {
  const sw = setSw;
  const wl = S.settings.wkLine === 'ecart' ? 'ecart' : 'budget', [ha, hb] = hActW(), opt = v => Array.from({ length: 24 }, (_, h) => `<option value="${h}"${h === v ? ' selected' : ''}>${h} h</option>`).join('');
    return `<div class="mut">Comment l'app compte votre quotidien et ce qu'elle affiche de la semaine. Le reste à vivre n'en dépend pas, sauf les heures actives qui répartissent le quotidien dans l'historique.</div>
<section><h2>Ligne de la semaine, à l'accueil</h2><div class="segs">${[['budget', 'Budget disponible'], ['ecart', 'Écart au prévu']].map(([v, l]) => `<button class="seg${wl === v ? ' on' : ''}" data-a="wkLineSet" data-v="${v}" aria-pressed="${wl === v}">${l}</button>`).join('')}</div>
<div class="sub" style="margin-top:6px">${wl === 'budget' ? 'Ce que vous pouvez dépenser maintenant : le montant du jour s\'ajoute chaque matin, vos dépenses s\'en retirent.' : 'Dépensé contre prévu à ce jour, le quotidien compté heure par heure, à 10 € près.'}</div></section>
<section><h2>Budget de la semaine</h2>${sw('Garder le reste pour la semaine suivante', 'pkCarry', S.daily.carry, 'Ce qui reste du budget dimanche soir, ou ce qui manque, passe à la semaine suivante. Sinon, le budget repart de zéro chaque lundi.')}</section>
<section><h2>Heures actives</h2><div class="row" style="min-height:52px;gap:8px"><span class="grow">De<span class="sub">Le quotidien est réparti sur ces heures ; le budget de la semaine se remplit à la première.</span></span><select class="in" style="max-width:86px" data-ch="hAct0">${opt(ha)}</select><span class="mut">à</span><select class="in" style="max-width:86px" data-ch="hAct1">${opt(hb)}</select></div></section>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  weekOpen: v => { const a = Number(v), ws = weekSet(a); ui.wk = a; ui.form = Object.assign(nf(), { m: ws ? ws.m : 'def', a: ((ws ? ws.a : S.daily.amount) / 100).toFixed(2).replace('.', ','), all: !!S.daily.autoWeek }); ui.sheet = 'week'; ui.flash = ''; },
  wkStep: v => { const f = ui.form, x = Math.max(0, Math.round(dec(f.a || '0') * 100) + Number(v)); f.a = (x / 100).toFixed(2).replace('.', ','); f.error = ''; },
  weekNav: v => { A.weekOpen(ui.wk + 7 * Number(v)); },
  weekSave: () => { const f = ui.form, a = ui.wk, n = E.copy(S), W = n.weekDly || (n.weekDly = {});
    if (f.m === 'perso') { const v = parse(f.a || ''); if (f.a === '' || !(v >= 0)) { f.error = 'Indiquez un montant par jour.'; return; } W[a] = { m: 'perso', a: v, at: T() }; }
    else if (f.m === 'auto') { const old = (S.weekDly || {})[a]; if (!(old && old.m === 'auto' && old.a != null)) { const x = E.copy(S); if (x.weekDly) delete x.weekDly[a]; const sm = E.summary(x, T()); W[a] = { m: 'auto', a: sm.perDay != null ? Math.max(0, sm.perDay) : S.daily.amount, at: T() }; } }
    else delete W[a];
    if (f.m === 'auto') n.daily.autoWeek = !!f.all; else if (a === E.weekMon(T())) n.daily.autoWeek = false;
    commit(n, f.m === 'def' ? 'Semaine au montant par défaut' : f.m === 'auto' ? 'Semaine au maximum' : 'Montant fixé pour la semaine'); ui.sheet = null; return true; },
  wkLineSet: v => { S.settings.wkLine = v === 'ecart' ? 'ecart' : 'budget'; save(); }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  wkMode: (el, k) => { ui.form.m = el.value; ui.form.error = ''; return render(); },
  wkAll: (el, k) => { ui.form.all = el.checked; return render(); },
  pkCarry: (el, k) => { const sh = ui.sheet, n = E.copy(S); n.daily.carry = el.checked; commit(n, el.checked ? 'Le reste passe à la semaine suivante' : 'Le budget repart de zéro chaque lundi'); ui.sheet = sh; return render(); },
  hAct0: (el, k) => { const a = (S.settings.hAct || [8, 22]).slice(); a[k === 'hAct0' ? 0 : 1] = Number(el.value); if (a[1] <= a[0]) a[1] = Math.min(24, a[0] + 1); S.settings.hAct = a; save(); return render(); },
  hAct1: (el, k) => { const a = (S.settings.hAct || [8, 22]).slice(); a[k === 'hAct0' ? 0 : 1] = Number(el.value); if (a[1] <= a[0]) a[1] = Math.min(24, a[0] + 1); S.settings.hAct = a; save(); return render(); }
});
/* Solde · « Et si… ? » : une dépense ou une rentrée possible, comparée sans rien enregistrer.
   Dépend de : E.summary sur une copie de S. */
/* ---------- Mouvements entre comptes ----------
   Adresses : cc:<banque> (compte courant), s:<livret ou assurance vie>, i:<compte de Bourse> (côté espèces).
   Un mouvement : { id, from, to, amount (centimes), i (jour), lab, t (horodatage), prog (programmé : date future), applied (déjà appliqué aux soldes saisis) }.
   - immédiat (aujourd'hui ou avant) : appliqué tout de suite aux soldes des comptes courants, jamais demandé à la mise à jour ;
   - programmé (date future) : entre dans la projection comme une opération, validée d'office à sa date ;
   - côté livret : une opération du livret (calculée) ; côté Bourse : versements et espèces du compte (calculés). */
/* Livret le mieux rémunéré qui peut encore recevoir ce montant (sinon le plus rémunéré non plein) */
/* ui.wif = { items: [{ sign: 'out'|'in', lab, amount, date (iso), every: bool }] } */
const wifItem = () => ({ sign: 'out', lab: '', amount: '', date: E.iso(Math.max(T(), S.anchor + 1)), every: false });
function wifState() {
  const n = E.copy(S), ok = [];
  (ui.wif.items || []).forEach((x, k) => { const m = parse(x.amount || ''), i = x.date ? E.toDay(x.date) : NaN; if (!(m > 0) || !(i > S.anchor)) return; const a = (x.sign === 'in' ? 1 : -1) * m, lab = (x.lab || '').trim() || (x.sign === 'in' ? 'Rentrée' : 'Dépense');
    if (x.every) n.monthly.push({ id: 'wif' + k, day: E.parts(i).d, amount: a, label: lab, on: true, from: i, every: 1, mk: 0, dest: '' }); else n.extras.push({ id: 'wif' + k, i, amount: a, label: lab });
    ok.push({ k, i, a, lab, every: x.every }); });
  return { n, ok };
}
function wifRes() {
  const t = T(), { n, ok } = wifState(), s0 = E.summary(S, t), s1 = E.summary(n, t), end = ui.range === 'cycle' ? s0.pay.i : s0.next.i, x0 = Math.max(t, S.anchor);
  const V0 = s0.P.v, V1 = s1.P.v, vals = [0]; for (let i = x0; i <= end; i++) vals.push(V0[i], V1[i]);
  const mn = Math.min(...vals), mx = Math.max(...vals) * 1.05 || 1, W = 340, H = 110, X = i => (i - x0) / (end - x0 + 1) * W, Y = v => H - 4 - (v - mn) / (mx - mn || 1) * (H - 12);
  const path = V => { let d = ''; for (let i = x0; i <= end; i++) d += (d ? 'V' : 'M' + X(i).toFixed(1) + ' ') + Y(V[i]).toFixed(1) + 'H' + X(i + 1).toFixed(1); return d; };
  const worse = s1.low.v < s0.low.v, col = !ok.length ? '#2236D9' : worse ? '#C8261B' : '#0F7A36';
  const cmp = (l, a, b) => `<div class="wif-k"><div class="mut" style="font-size:12px">${l}</div><div style="font-size:15px;font-weight:600">${a == null ? '–' : money(a)}${ok.length && b !== a ? ` → <span style="color:${b == null || a == null || b >= a ? '#0F7A36' : '#C8261B'}">${b == null ? '–' : money(b)}</span>` : ''}</div></div>`;
  const out = ok.filter(o => o.i > end && !o.every).length;
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:${H}px;display:block" role="img" aria-label="Solde prévu avec et sans votre hypothèse"><path d="M0 ${Y(0).toFixed(1)}H${W}" stroke="#9A9CA3" stroke-dasharray="2 4" vector-effect="non-scaling-stroke"/><path d="${path(V0)}" fill="none" stroke="#2236D9" stroke-width="2" vector-effect="non-scaling-stroke"/>${ok.length ? `<path d="${path(V1)}" fill="none" stroke="${col}" stroke-width="2" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/>` : ''}</svg>
<div class="mut" style="display:flex;justify-content:space-between;font-size:12px"><span>${dm(x0)}</span><span>${dm(end)}</span></div>
<div class="wif-g">${cmp('Reste à vivre', s0.rav, s1.rav)}${cmp('Par jour', s0.perDay, s1.perDay)}${cmp('Point bas, ' + dm((ok.length ? s1 : s0).low.i), s0.low.v, s1.low.v)}${cmp('Veille de paie', s0.eve.v, s1.eve.v)}</div>
${ok.length && s1.neg !== null && s0.neg === null ? `<div class="alert" style="font-size:13px">Le solde passerait sous zéro le ${dm(s1.neg)}.</div>` : ''}${out ? `<div class="mut" style="font-size:12px">${out > 1 ? 'Certaines dates tombent' : 'Une date tombe'} après le ${dm(end)} : ${ui.range === 'cycle' ? 'passez l\'accueil sur « Deux paies » pour les voir.' : 'hors de la période affichée.'}</div>` : ''}
<div class="mut" style="font-size:12px">${ok.length ? 'Pointillés : la courbe avec votre hypothèse. Rien n\'est enregistré.' : 'Indiquez un montant pour voir la différence. Rien n\'est enregistré.'}</div>`;
}
function wifSheet() {
  const W = ui.wif, row = (x, k) => `<div class="wif-it"><div style="display:flex;gap:8px;align-items:center"><button class="btn" style="min-width:40px;min-height:36px;padding:0;font-size:18px" data-a="wifSign" data-v="${k}" aria-label="${x.sign === 'in' ? 'Rentrée' : 'Dépense'}, toucher pour inverser">${x.sign === 'in' ? '+' : '−'}</button><input class="in" style="flex:1;text-align:left" maxlength="40" placeholder="${x.sign === 'in' ? 'ex. Remboursement' : 'ex. Console, week-end'}" value="${esc(x.lab)}" data-in="wif" data-v="${k}:lab" aria-label="Libellé">${W.items.length > 1 ? `<button class="link" data-a="wifDel" data-v="${k}" aria-label="Retirer" style="font-size:18px;padding:0 4px">×</button>` : ''}</div>
<div style="display:flex;gap:8px;align-items:center;margin-top:6px"><input class="in" style="flex:1;min-width:0" inputmode="decimal" placeholder="0,00 €" value="${esc(x.amount)}" data-in="wif" data-v="${k}:amount" aria-label="Montant"><input class="in" style="flex:1;min-width:0" type="date" min="${E.iso(S.anchor + 1)}" value="${esc(x.date)}" data-in="wif" data-v="${k}:date" aria-label="Date"><button class="btn" style="min-height:36px;font-size:12px;white-space:nowrap;${x.every ? 'background:#101114;color:#fff' : ''}" data-a="wifEvery" data-v="${k}" aria-pressed="${!!x.every}">Chaque mois</button></div></div>`;
  return head('Et si… ?') + `<div class="mut">Une dépense ou une rentrée possible : la courbe montre ce qui changerait.</div>${W.items.map(row).join('')}<button class="link" data-a="wifAdd" style="align-self:flex-start">+ Ajouter une dépense ou une rentrée</button>${rvPend().length && !W.items.some(x => x.rv) ? `<button class="row" data-a="wifRecv" style="min-height:48px"><span class="grow">Si tout ce qui est à recevoir arrivait demain<span class="sub">${rvPend().length} somme${rvPend().length > 1 ? 's' : ''}, ${rvTot().approx ? 'environ ' : ''}${money(rvTot().v)}</span></span><span class="mut">+</span></button>` : ''}<div id="wif-res" class="wif-res">${wifRes()}</div><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><button class="link" data-a="wifClear">Effacer</button><button class="btn" data-a="wifKeep">Garder comme opération${W.items.length > 1 ? 's' : ''}</button></div>`;
}
function wifLive() { const el = document.getElementById('wif-res'); if (el) el.innerHTML = wifRes(); }
/* actions de cet écran (data-a) */
Object.assign(A, {
  wifOpen: () => { if (!ui.wif) ui.wif = { items: [wifItem()] }; ui.sheet = 'wif'; ui.flash = ''; },
  wifAdd: () => { ui.wif.items.push(wifItem()); },
  wifDel: v => { ui.wif.items.splice(+v, 1); },
  wifSign: v => { const x = ui.wif.items[+v]; x.sign = x.sign === 'in' ? 'out' : 'in'; },
  wifEvery: v => { const x = ui.wif.items[+v]; x.every = !x.every; },
  wifRecv: () => { const W = ui.wif; W.items = W.items.filter(x => x.amount || x.lab); rvPend().forEach(r => W.items.push({ sign: 'in', lab: r.name, amount: plain(rvMid(r)), date: E.iso(Math.max(T(), S.anchor) + 1), every: false, rv: 1 })); if (!W.items.length) W.items.push(wifItem()); },
  wifClear: () => { ui.wif = { items: [wifItem()] }; },
  wifKeep: () => { const { ok } = wifState(); if (!ok.length) { ui.flash = 'Indiquez un montant et une date après le ' + dm(S.anchor); return; } const n = E.copy(S), now = Date.now();
    ok.forEach((o, z) => { if (o.every) n.monthly.push({ id: 'm' + (now + z), day: E.parts(o.i).d, amount: o.a, label: o.lab, on: true, from: o.i, dest: '', destFrom: o.i, every: 1, mk: 0 }); else n.extras.push({ id: 'x' + (now + z), i: o.i, amount: o.a, label: o.lab, dest: '' }); });
    ui.wif = null; commit(n, ok.length > 1 ? ok.length + ' opérations ajoutées' : 'Opération ajoutée'); return true; }
});
/* Solde · dépense du quotidien estimée d'après les mises à jour de soldes (calcul simple, sans IA).
   Dépend de : dailyEstimate (calc/history.js). */
/* le montant par jour suit l'estimation simple (dailyEstimate, calc/history.js) si l'ajustement automatique est actif et l'écart dépasse 50 c */
function autoDaily() {
  if (!S || !S.daily.on || S.daily.auto === false) return null; const e = dailyEstimate(); if (!e || Math.abs(e.v - S.daily.amount) < 50) return null;
  const old = S.daily.amount; S.daily.amount = e.v; save(); return { old, v: e.v, days: e.days };
}
/* sous-page Réglages › Dépenses du quotidien */
function pageDaily() {
  const sw = setSw;
  return `${sw('Les estimer chaque jour', 'dailyOn', S.daily.on, 'Courses, repas, sorties, sans les saisir une à une.')}${S.daily.on ? (() => { const e = dailyEstimate(); return `${sw('Ajuster automatiquement', 'dailyAuto', S.daily.auto !== false, aiF('daily') ? AI_NAME + ' analyse vos mises à jour de soldes des dernières semaines et écarte les dépenses exceptionnelles.' : 'D\'après vos mises à jour de soldes des 3 dernières semaines : l\'écart entre le solde estimé et le solde réel révèle votre vrai train de vie.')}${dailyAiCard(e)}${aiF('daily') ? '' : `<div style="border:1.5px solid #E3E4E8;border-radius:14px;padding:10px 12px">${e ? `<div class="mut" style="font-size:12px">Estimé sur ${e.days} jours, ${e.n} mises à jour</div><div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap"><span class="num" style="font-size:30px">${fmt(e.v)}</span><span class="mut">par jour</span>${e.v !== S.daily.amount ? `<button class="btn" data-a="useDailyEst" data-v="${e.v}" style="margin-left:auto">Utiliser</button>` : '<span class="up" style="margin-left:auto">✓ appliqué</span>'}</div>` : `<div class="mut">Mettez vos soldes à jour 2 ou 3 fois par semaine pendant une à deux semaines : l'app calculera votre dépense quotidienne réelle.</div><div style="height:6px;border-radius:3px;background:#E3E4E8;margin-top:8px;overflow:hidden"><span style="display:block;height:6px;width:${Math.min(100, Math.round(((S.log || []).filter(x => x.i >= T() - 21).length / 3) * 100))}%;background:#2236D9"></span></div>`}</div>`}`; })() : ''}${S.daily.on ? `<div><div class="mut">Par jour</div>${amountBox('dailyAmt', plain(S.daily.amount), 'data-ch="dailyAmt" aria-label="Montant par jour"', 'slim')}</div>` : ''}<div class="mut">${S.daily.on ? 'Le solde estimé baisse de ce montant chaque jour entre deux mises à jour.' : 'Le solde estimé ne bouge qu\'avec les opérations prévues : mettez vos soldes à jour souvent.'}</div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  useDailyEst: v => { const n = E.copy(S); n.daily.amount = Number(v); commit(n, fmt(Number(v)) + ' par jour'); }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  dailyAuto: (el, k) => { S.daily.auto = el.checked; if (el.checked) autoDaily(); save(); return render(); },
  dailyOn: (el, k) => { const n = E.copy(S); n.daily.on = el.checked; return commit(n, el.checked ? 'Dépenses du quotidien estimées' : 'Dépenses du quotidien ignorées'); },
  dailyAmt: (el, k) => { const n = E.copy(S); const m = parse(el.value); if (m >= 0) { n.daily.amount = m; return commit(n, plain(m) + ' € par jour'); } return false; /* valeur refusée : on redessine seulement */ }
});
/* Solde · fins de cycle : dernier solde connu avant chaque paie, comparé à la prévision.
   Dépend de : E.cycleEnd, S.history, S.cycles. */
/* ---------- historique des fins de cycle : dernier solde connu avant chaque paie ----------
   Points : saisies (src 'saisi'), soldes reconstitués depuis des relevés ('rec', écartés sauf si all), jours de l'ancien historique sans saisie ('imp'). */
function cyclePts(all) {
  const L = (S.log || []).filter(l => l.after != null && !l.err && (all || !l.rec)), real = new Set(L.filter(l => !l.rec).map(l => l.i));
  return L.map(l => ({ i: l.i, ts: hTs(l), v: l.after, src: l.rec ? 'rec' : 'saisi' })).concat((S.history || []).filter(h => !real.has(h.i) && !L.some(l => l.i === h.i)).map(h => ({ i: h.i, ts: h.i * 864e5, v: h.v, src: 'imp' }))).sort((a, b) => a.ts - b.ts);
}
function cycleRows(all) {
  const t = T(), conf = S.pay.list.map(p => p.i), guess = [], PT = cyclePts(all);
  if (PT.length) for (let k = E.mkey(PT[0].i); k <= E.mkey(t); k++) { if (conf.some(i => E.mkey(i) === k)) continue; guess.push(E.payOn(S, Math.floor(k / 12), k % 12)); }
  const pays = [...new Set(conf.concat(guess, Object.keys(S.cycles || {}).map(Number)))].filter(i => i <= t).sort((a, b) => a - b);
  const rows = []; let skip = 0;
  pays.forEach((p, n) => {
    const from = n ? pays[n - 1] : p - 40, h = PT.filter(x => x.i < p && x.i >= from).pop();
    if (!h) { skip++; return; }
    const f = S.cycles && S.cycles[p] !== undefined ? S.cycles[p] : null;
    rows.push({ p, v: h.v, at: h.i, f, gap: p - 1 - h.i, conf: conf.includes(p), src: h.src });
  });
  return { rows, skip };
}
function cyclesView() {
  const { rows, skip } = cycleRows(), bl = featOn('bilan');
  const R = rows.slice(-12), mx = Math.max(1, ...R.map(r => Math.abs(r.v)), ...R.filter(r => r.f !== null).map(r => Math.abs(r.f))), W = 340, H = 150, bw = W / Math.max(R.length, 1);
  const zero = R.some(r => r.v < 0 || (r.f || 0) < 0) ? H / 2 : H - 16, Y = v => zero - v / mx * (zero - 8);
  const bars = R.map((r, k) => `<rect x="${(k * bw + bw * .2).toFixed(1)}" y="${Math.min(Y(r.v), zero).toFixed(1)}" width="${(bw * .6).toFixed(1)}" height="${Math.abs(Y(r.v) - zero).toFixed(1)}" rx="3" fill="${r.v >= 0 ? '#2236D9' : '#C8261B'}"/>${r.f !== null ? `<path d="M${(k * bw + bw * .1).toFixed(1)} ${Y(r.f).toFixed(1)}h${(bw * .8).toFixed(1)}" stroke="#101114" stroke-width="2.5" stroke-dasharray="4 2"/>` : ''}<text x="${(k * bw + bw / 2).toFixed(1)}" y="${H - 2}" font-size="10" fill="#575A63" text-anchor="middle">${MOIS[E.parts(r.p).m]}</text>`).join('');
  return `<main class="page"><button class="link" data-a="view" data-v="" style="align-self:flex-start">‹ Solde</button><h1>Fins de cycle</h1>${featOn('compare') ? '<button class="row" data-a="view" data-v="cmp" style="min-height:52px"><span class="grow">Comparer les cycles<span class="sub">Les courbes superposées, jour après jour</span></span><span class="mut">›</span></button>' : ''}
${R.length ? `<section><svg viewBox="0 0 ${W} ${H}" style="width:100%;height:${H}px;display:block" role="img" aria-label="Solde à la fin de chaque cycle"><path d="M0 ${zero}H${W}" stroke="#D9DBE1"/>${bars}</svg>
<div class="mut" style="font-size:12px;display:flex;gap:14px;margin-top:6px"><span><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:#2236D9;margin-right:4px"></span>solde saisi avant la paie</span><span>- - - prévu au début du cycle</span></div></section>
<div>${R.slice().reverse().map(r => `<${bl ? `button class="row" data-a="bilanOpen" data-v="${r.p}"` : 'div class="row"'} style="min-height:58px;gap:10px"${bl ? ` aria-label="Bilan du cycle qui finit le ${dm(r.p - 1)}"` : ''}><span class="grow">Paie du ${dm(r.p)} ${E.parts(r.p).y}<span class="sub">saisi le ${dm(r.at)}${r.gap > 0 ? ', ' + days(r.gap) + ' avant la veille de paie' : ', la veille de paie'}${r.f !== null ? ' · prévu ' + money(r.f) : ' · pas de prévision notée'}</span></span><span style="text-align:right"><strong class="${tone(r.v)}">${money(r.v)}</strong>${r.f !== null ? `<span class="sub ${tone(r.v - r.f)}">${signed(r.v - r.f)}</span>` : ''}</span>${bl ? '<span class="mut" aria-hidden="true">›</span></button>' : '</div>'}`).join('')}</div>${bl ? '<div class="mut" style="font-size:12px">Touchez un cycle pour son bilan.</div>' : ''}` : '<div class="mut">Pas encore de fin de cycle avec un solde saisi.</div>'}
<div class="mut" style="font-size:12px">Seuls vos soldes réellement saisis sont montrés, jamais d'estimation. La prévision est celle notée par l'app au début de chaque cycle.${skip ? ' ' + skip + ' cycle' + (skip > 1 ? 's' : '') + ' sans saisie, non affiché' + (skip > 1 ? 's' : '') + '.' : ''} Pour un chiffre plus juste, mettez vos soldes à jour la veille de la paie.</div></main>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  surplusGo: v => { const L = E.cycleEnd(S, Number(v)), sp = L && L.diff ? Math.floor(L.diff / 1000) * 1000 : 0, best = bestLivret(sp), cc = (S.banks || [])[0]; ui.form = Object.assign(nf(), { from: cc ? 'cc:' + cc.id : '', to: best ? 's:' + best.id : '', amount: plain(sp), date: E.iso(T()), lab: 'Surplus du cycle', rule: false, seen: false, surplusFor: Number(v) }); ui.sheet = 'move'; },
  surplusNo: v => { S.surplusDone = Object.assign({}, S.surplusDone, { [v]: true }); save(); }
});
/* Solde · le bilan d'un cycle (vue ui.view = 'bilan', ui.bilan = jour de la paie qui le clôt) : le cycle raconté, de la fin au détail.
   Dépend de : E.cycleBook, E.cycleCurves, E.summary (calc/engine.js), hCycleStats (calc/history.js), Fins de cycle (cycles.js).
   Règles d'écriture (voir l'Aide) :
   - un chapô d'abord (le chiffre et son verdict), puis une section par idée : un petit libellé, une phrase, un graphique à la taille d'un mot ;
   - une section n'apparaît que si elle dit quelque chose ; peu de saisies, peu de sections ;
   - des chiffres, jamais en toutes lettres ; arrondis à l'euro dans les phrases, au centime pour un montant par jour ;
   - vouvoiement, phrases courtes et neutres : ni point d'exclamation, ni emoji, ni jugement ; un cycle difficile est « plus serré », sans reproche ;
   - chaque section mène à l'outil qui l'approfondit (comparer, fiche d'une banque, saisie du journal) ; la fin regarde le cycle qui commence. */
const blE = v => S.settings.hidden ? '•• €' : fmt(Math.round(v / 100) * 100).replace(/,00(\s?€)$/, '$1');
const blD = v => S.settings.hidden ? '•• €' : fmt(Math.round(v));
const blDot = x => /\.$/.test(x) ? x : x + '.';
const blW = (k, w) => `<section class="bl-sec"><div class="bl-h">${k}</div>${w}</section>`;
/* graphiques à la taille d'un mot (largeur de la colonne, 40 à 56 px de haut) */
function blCurve(P, f) {
  if (P.length < 2) return '';
  const W = 320, H = 52, vs = P.map(p => p.v).concat(f != null ? [f] : []), mn = Math.min(...vs), mx = Math.max(...vs), n = P[P.length - 1].d || 1, X = d => d / n * W, Y = v => 5 + (mx === mn ? .5 : (mx - v) / (mx - mn)) * (H - 10);
  const d = P.map((p, k) => (k ? 'L' : 'M') + X(p.d).toFixed(1) + ' ' + Y(p.v).toFixed(1)).join(''), e = P[P.length - 1];
  return `<svg class="bl-g" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${f != null ? `<line x1="0" x2="${W}" y1="${Y(f).toFixed(1)}" y2="${Y(f).toFixed(1)}" stroke="#8A8D96" stroke-dasharray="3 3" stroke-width="1" vector-effect="non-scaling-stroke"/>` : ''}<path d="${d}V${H}H0Z" fill="#2236D9" fill-opacity=".07"/><path d="${d}" fill="none" stroke="#2236D9" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg><i class="bl-dot" style="left:${(X(e.d) / W * 100).toFixed(2)}%;top:${(Y(e.v) / H * 100).toFixed(2)}%"></i>`;
}
function blWeeks(Wk, start) {
  if (Wk.length < 2) return '';
  const mx = Math.max(...Wk.map(w => Math.max(w.spent, w.prev)), 1), H = 46;
  return `<div class="bl-wk" aria-hidden="true">${Wk.map(w => { const over = w.ord < -1000; return `<div><span class="bl-wb${over ? ' over' : ''}" style="height:${Math.max(3, w.spent / mx * H).toFixed(0)}px"></span><i style="bottom:${(w.prev / mx * H + 16).toFixed(0)}px"></i><em>${dm(Math.max(w.a, start))}</em></div>`; }).join('')}</div>`;
}
function blGhost(G, start, end) {
  if (G.length < 2) return '';
  const W = 320, H = 44, P = [{ i: start, v: 0 }].concat(G), vs = P.map(p => p.v).concat(0), mn = Math.min(...vs), mx = Math.max(...vs), X = i => (i - start) / Math.max(1, end - start) * W, Y = v => 4 + (mx === mn ? .5 : (mx - v) / (mx - mn)) * (H - 8);
  const d = P.map((p, k) => (k ? 'H' + X(p.i).toFixed(1) + 'V' : 'M' + X(p.i).toFixed(1) + ' ') + Y(p.v).toFixed(1)).join(''), last = P[P.length - 1].v, col = Math.abs(last) <= 1000 ? '#575A63' : last > 0 ? '#0F7A36' : '#C8261B';
  return `<svg class="bl-g" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="${W}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" stroke="#D9DBE1" stroke-width="1" vector-effect="non-scaling-stroke"/><path d="${d}H${W}" fill="none" stroke="${col}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
}
function blRates(R, cur) {
  if (R.filter(r => r.rate != null).length < 2) return '';
  const mx = Math.max(...R.map(r => Math.abs(r.rate || 0)), .05), H = 40;
  return `<div class="bl-rt" aria-hidden="true">${R.map(r => r.rate == null ? `<div><span class="bl-rb na"></span><em>${MOIS[E.parts(r.last).m]}</em></div>` : `<div><span class="bl-rb${r.start === cur ? ' on' : ''}${r.rate < 0 ? ' neg' : ''}" style="height:${Math.max(3, Math.abs(r.rate) / mx * H).toFixed(0)}px"></span><em>${MOIS[E.parts(r.last).m]}</em></div>`).join('')}</div>`;
}
function blVs(A0, B0) {
  if (A0.length < 2 || B0.length < 2) return '';
  const ev = P => P.map(p => ({ d: p.d, v: p.v - P[0].v })), A1 = ev(A0), B1 = ev(B0), vs = A1.concat(B1).map(p => p.v).concat(0), mn = Math.min(...vs), mx = Math.max(...vs), n = Math.max(A1[A1.length - 1].d, B1[B1.length - 1].d, 1);
  const W = 320, H = 48, X = d => d / n * W, Y = v => 4 + (mx === mn ? .5 : (mx - v) / (mx - mn)) * (H - 8), ln = P => P.map((p, k) => (k ? 'L' : 'M') + X(p.d).toFixed(1) + ' ' + Y(p.v).toFixed(1)).join('');
  return `<svg class="bl-g" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${ln(B1)}" fill="none" stroke="#B9BBC2" stroke-width="1.6" vector-effect="non-scaling-stroke"/><path d="${ln(A1)}" fill="none" stroke="#2236D9" stroke-width="2" vector-effect="non-scaling-stroke"/></svg><div class="bl-leg"><span><i style="background:#2236D9"></i>ce cycle</span><span><i style="background:#B9BBC2"></i>le cycle d'avant</span></div>`;
}
function bilanView() {
  const t = T(), p = ui.bilan || E.lastPay(S, t), end = p - 1, start = E.lastPay(S, end), K = E.cycleCurves(S, t, 13), closes = K.slice(1).map(k => k.end + 1), ix = closes.indexOf(p);
  const B = E.cycleBook(S, start, end), st = hCycleStats(start, end), f = S.cycles && S.cycles[p] !== undefined ? S.cycles[p] : null, b = s => `<b>${s}</b>`;
  const nav = `<div class="bl-nav"><button class="bl-arr" data-a="bilanOpen" data-v="${start}" aria-label="Cycle d'avant" ${ix < 0 || ix >= closes.length - 1 ? 'disabled' : ''}>‹</button><span>Cycle du ${dm(start)} au ${dm(end)}${E.parts(end).y !== E.parts(t).y ? ' ' + E.parts(end).y : ''}</span><button class="bl-arr" data-a="bilanOpen" data-v="${ix > 0 ? closes[ix - 1] : ''}" aria-label="Cycle suivant" ${ix > 0 ? '' : 'disabled'}>›</button></div>`;
  const top = `<button class="link" data-a="view" data-v="cycles" style="align-self:flex-start">‹ Fins de cycle</button>${nav}`;
  if (B.end == null) return `<main class="page bl">${top}<h1 class="bl-t">Le bilan</h1><p class="bl-lede">Aucune mise à jour pendant ce cycle : il n'y a rien à raconter. Une saisie la veille de la paie suffit pour le prochain bilan.</p></main>`;
  /* 1. le chiffre et son verdict */
  const df = f != null ? B.end - f : null, late = B.endI < end - 1;
  const lede = df == null ? 'en fin de cycle.' : Math.abs(df) <= 1000 ? 'en fin de cycle, pile ce qui était prévu au départ.' : df > 0 ? `en fin de cycle, ${b(blE(df) + ' de mieux')} que prévu au départ.` : `en fin de cycle, ${b(blE(-df) + ' de moins')} que prévu au départ : un cycle plus serré.`;
  const cur = K.find(k => k.start === start), Pc = cur ? cur.pts.filter(x => !x.est) : [];
  const head = `<div class="bl-hero"><div class="num bl-big ${B.end < 0 ? 'down' : ''}">${blE(B.end)}</div><p class="bl-lede">${lede}</p>${late ? `<div class="bl-sub">${blDot("D'après votre dernière mise à jour du cycle, le " + dm(B.endI))}</div>` : ''}<div class="bl-gw">${blCurve(Pc, f)}</div>${f != null && Pc.length > 1 ? '<div class="bl-leg"><span><i style="background:#2236D9"></i>votre solde</span><span><i class="dash"></i>la fin prévue au départ</span></div>' : ''}</div>`;
  const thin = B.n < 3, S2 = [];
  /* 2. le quotidien */
  if (!thin && st.spend != null && st.plan) {
    const d = st.spend - st.plan, s1 = Math.abs(d) < 50 ? `${b(blD(st.spend))} par jour en moyenne, comme prévu.` : `${b(blD(st.spend))} par jour en moyenne, ${b(blD(Math.abs(d)) + (d < 0 ? ' de moins' : ' de plus'))} que les ${blD(st.plan)} prévus.`;
    const w1 = st.worst ? `La plus chère : la semaine du ${dm(st.worst.a)}, ${blE(st.worst.spent)} pour ${blE(st.worst.prev)} prévus.` : '', w2 = st.best ? `La plus légère : ${w1 ? 'celle' : 'la semaine'} du ${dm(st.best.a)}, ${blE(st.best.spent)} pour ${blE(st.best.prev)}.` : '';
    S2.push(blW('Le quotidien', `<p class="bl-s">${s1}</p>${blWeeks(st.weeks, start)}${w1 || w2 ? `<div class="bl-sub">${[w1, w2].filter(Boolean).join(' ')}</div>` : ''}`));
  }
  /* 3. les écarts, cumulés au fil du cycle (le fantôme, s'il est activé) */
  if (!thin && st.ecart != null && st.G.length > 1) {
    const w = ecartWord(st.ecart), s1 = w === 'dans le prévu' ? `Sur le cycle, vous restez ${b('dans le prévu')}, à 10 € près.` : `Sur le cycle, ${w === 'marge' ? 'une ' + b('marge de ' + blE(st.ecart)) : 'un ' + b('dépassement de ' + blE(-st.ecart))} sur le quotidien.`;
    const g = S.settings.ghost ? (w === 'dans le prévu' ? ' Votre fantôme finit à votre hauteur.' : ` Votre fantôme finit ${blE(Math.abs(st.ecart))} ${st.ecart > 0 ? 'derrière' : 'devant'} vous.`) : '';
    S2.push(blW('Au fil du cycle', `<p class="bl-s">${s1}${g}</p>${blGhost(st.G, start, end)}<div class="bl-sub">La ligne monte quand une mise à jour montre moins de dépenses que prévu.</div>`));
  }
  /* 4. ce que vous avez gardé de la paie (et sur les 6 derniers cycles) */
  if (B.rate != null) {
    const pc = Math.round(B.rate * 100), R0 = K.slice(1, 7).reverse().map(k => Object.assign(E.cycleBook(S, k.start, k.end), { start: k.start, last: k.end })), R = R0.slice(Math.max(0, R0.findIndex(r => r.rate != null))), ok = R.filter(r => r.rate != null), avg = ok.length >= 3 ? Math.round(ok.reduce((a, r) => a + r.rate, 0) / ok.length * 100) : null;
    const s1 = B.kept > 0 ? `${b(pc + ' %')} de votre paie gardés, soit ${b(blE(B.kept))}${B.moved > 0 ? `, dont ${blE(B.moved)} mis de côté sur l'épargne` : ''}.` : `Ce cycle a dépensé ${b(blE(-B.kept) + ' de plus')} que la paie${B.moved > 0 ? `, en comptant ${blE(B.moved)} mis de côté sur l'épargne` : ''}.`;
    S2.push(blW('Ce que vous avez gardé', `<p class="bl-s">${s1}</p>${blRates(R, start)}${avg != null ? `<div class="bl-sub">Sur ${ok.length} cycles : ${avg} % en moyenne.</div>` : ''}`));
  }
  /* 4 bis. l'argent qui dort : le plus bas du cycle, au regard du matelas (épargne/dort.js) */
  if (!thin) { const d = dortBilan(Pc, p === E.lastPay(S, t)); if (d) S2.push(d); }
  /* 5. contre le cycle d'avant, depuis la paie */
  const kk = K.findIndex(k => k.start === start), prev = kk >= 0 ? K[kk + 1] : null, Pp = prev ? prev.pts.filter(x => !x.est) : [];
  if (!thin && Pc.length > 1 && Pp.length > 1) {
    const e1 = Pc[Pc.length - 1].v - Pc[0].v, e0 = Pp[Pp.length - 1].v - Pp[0].v, dv = e1 - e0;
    const s1 = Math.abs(dv) <= 1000 ? 'Comme le cycle d\'avant, à 10 € près, depuis la paie.' : `${b(blE(Math.abs(dv)) + (dv > 0 ? ' de mieux' : ' de moins bien'))} que le cycle d'avant, depuis la paie.`;
    S2.push(blW('Contre le cycle d\'avant', `<p class="bl-s">${s1}</p>${blVs(Pc, Pp)}${featOn('compare') ? '<button class="bl-go" data-a="view" data-v="cmp">Comparer les cycles <span aria-hidden="true">›</span></button>' : ''}`));
  }
  /* 6. à retenir */
  const M = [];
  if (!thin && st.big) M.push(`<button class="bl-m" data-a="bilanPick" data-v="${st.big.k}"><span class="grow">Le plus gros écart : ${b(blE(st.big.ord))} le ${dm(st.big.i)}${st.big.note ? ` · « ${esc(st.big.note)} »` : ''}</span><span class="mut" aria-hidden="true">›</span></button>`);
  if (st.late) M.push(`<div class="bl-m"><span class="grow">${st.late} opération${st.late > 1 ? 's' : ''} passée${st.late > 1 ? 's' : ''} plus tard que prévu.</span></div>`);
  if (B.n >= 2) M.push((x => `<div class="bl-m"><span class="grow">${B.n} mises à jour, une tous les ${num(x, 1).replace(',0', '')} jour${x >= 2 ? 's' : ''}.</span></div>`)((end - start + 1) / B.n));
  if (M.length) S2.push(blW('À retenir', M.join('')));
  /* 7. les banques : de la veille de la paie à la fin du cycle */
  const L = (S.log || []).filter(l => !l.err && l.after != null), names = [...new Set(L.filter(l => l.i >= start && l.i <= end).flatMap(l => (l.banks || []).filter(x => !x.same).map(x => x.name)))];
  const bk = names.map(n => { const val = l => { const x = (l.banks || []).find(y => y.name === n); return x ? x.after : null; }, pre = L.filter(l => l.i < start && val(l) != null).pop(), inC = L.filter(l => l.i >= start && l.i <= end && val(l) != null), a0 = pre ? val(pre) : val(inC[0]), a1 = val(inC[inC.length - 1]), dv = a1 - a0;
    return `<button class="row bl-bk" data-a="histBank" data-v="${esc(n)}">${bankBadge(n, 24)}<span class="grow">${esc(n)}<span class="sub">${blE(a0)} → ${blE(a1)}</span></span>${inC.length > 1 ? hSpark(inC.map(l => ({ t: l.i, v: val(l) })), dv < 0 ? '#C8261B' : '#0F7A36') : ''}<span class="badge ${Math.abs(dv) < 1000 ? '' : dv > 0 ? 'up' : 'down'}" style="${Math.abs(dv) < 1000 ? 'background:#EEEFF2;color:#575A63' : ''}">${dv > 0 ? '+' : dv < 0 ? '−' : ''}${blE(Math.abs(dv))}</span></button>`; }).join('');
  if (bk) S2.push(blW('Vos banques', bk));
  /* 8. le cycle qui commence (seulement pour le dernier cycle terminé) */
  if (p === E.lastPay(S, t)) {
    const s = E.summary(S, t), big = E.ops(S, Math.max(t, S.anchor), s.pay.i).find(o => o.amount <= -10000 && o.kind !== 'voyage'), mon = E.weekMon(t);
    const s1 = s.perDay != null ? `${b(blE(s.rav))} à vivre jusqu'au ${dm(s.pay.i)}, soit ${b(blD(s.perDay) + ' par jour')}.` : `${b(blE(s.rav))} à vivre jusqu'au ${dm(s.pay.i)}.`;
    const s2 = [s.low ? blDot(`Point bas prévu : ${blE(s.low.v)} le ${dm(s.low.i)}`) : '', big ? blDot(`Prochaine grosse opération : ${esc(big.label.replace(' (date supposée)', ''))} (${blE(big.amount)}), le ${dm(big.i)}`) : ''].filter(Boolean).join(' ');
    S2.push(blW('Le cycle qui commence', `<p class="bl-s">${s1}</p>${s2 ? `<div class="bl-sub">${s2}</div>` : ''}<div class="bl-act">${S.daily && S.daily.on ? `<button class="btn pri" data-a="weekOpen" data-v="${mon}">Fixer la semaine</button>` : ''}<button class="btn" data-a="view" data-v="">Voir l'accueil</button></div>`));
  }
  return `<main class="page bl">${top}${head}${thin ? '<div class="bl-sub">Peu de mises à jour pendant ce cycle : le bilan s\'en tient à l\'essentiel.</div>' : ''}${S2.join('')}</main>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  bilanOpen: v => { if (!v) return true; ui.bilan = Number(v); ui.view = 'bilan'; ui.tab = 'home'; ui.sheet = null; window.scrollTo(0, 0); },
  bilanPick: v => { ui.view = null; ui.tab = 'settings'; ui.sub = 'hist'; ui.hview = ''; A.histPick(v); return true; }
});
/* Solde · « D'où vient ce chiffre ? » : le reste à vivre en cascade, feuille ui.sheet = 'rav', ouverte en touchant le grand chiffre de l'accueil.
   Dépend de : E.ravSteps (calc/engine.js), money, signed, dm, days, esc.
   Règle : rien n'est recalculé ici. Chaque ligne est une étape de E.summary, et ses deux égalités sont testées au centime (test/run.js).
   Dessin : une barre par étape sur un axe commun ; le gris est ce qui reste, la couleur ce que l'étape retire (rouge) ou ajoute (vert).
   Dessous, une case par jour jusqu'à la paie : le reste à vivre divisé par les jours comptés (un jour de voyage n'en prend pas). */
function ravSheet() {
  const t = T(), R = E.ravSteps(S, t), rows = [], ago = i => i === t ? 'auj.' : i === t - 1 ? 'hier' : dm(i);
  let run = R.saisi;
  const step = (d, label, when, c, late) => { rows.push({ d, prev: run, v: run + d, label, when: when || '', c: c || (d < 0 ? 'o' : 'n'), late }); run += d; };
  const op = e => step(e.amount, (e.kind === 'voyage' ? '✈️ ' : '') + esc(e.label), dm(e.late != null ? e.late : e.i), '', e.late != null);
  if (R.first - 1 > R.anchor) {
    rows.push({ hd: 'Depuis la saisie' }, { tot: 's', v: run, label: 'Solde saisi', when: ago(R.anchor) });
    R.before.forEach(op);
    if (R.dly) step(-R.dly, 'Quotidien estimé<em>' + days(R.first - 1 - R.anchor) + '</em>', '', 'q');
    rows.push({ tot: 's', v: R.base, label: 'Solde estimé', when: 'ce matin' });
  } else rows.push({ tot: 's', v: R.base, label: 'Solde saisi', when: ago(R.anchor) });
  run = R.base; rows.push({ hd: 'D\'ici la paie du ' + dm(R.pay.i) + (R.pay.assumed ? ' (supposée)' : '') });
  if (R.ops.length) R.ops.forEach(op); else rows.push({ none: 'Aucune opération prévue d\'ici là.' });
  if (R.saving) step(-R.saving, 'Mis de côté<em>fin du cycle</em>', '', 'm');
  rows.push({ tot: 'r', v: R.rav, label: 'Reste à vivre' });
  /* axe commun : de min(0, valeurs) à max(0, valeurs) */
  const vals = rows.filter(r => r.v != null).flatMap(r => [r.v, r.prev == null ? r.v : r.prev]), lo = Math.min(0, ...vals), sp = (Math.max(0, ...vals) - lo) || 1;
  const x = v => (v - lo) / sp * 100, pc = n => n.toFixed(2) + '%', seg = (a, b, c) => b > a ? `<i class="${c}" style="left:${pc(x(a))};width:${pc(x(b) - x(a))}"></i>` : '';
  const zl = lo < 0 ? `<i class="zl" style="left:${pc(x(0))}"></i>` : '';
  const bar = r => { if (r.tot) return r.v >= 0 ? seg(0, r.v, r.tot) : seg(r.v, 0, 'z'); const a = Math.min(r.prev, r.v), b = Math.max(r.prev, r.v); return (a >= 0 ? seg(0, a, 'c') : b <= 0 ? seg(b, 0, 'c') : '') + seg(a, b, r.c); };
  let k = 0;
  const cascade = rows.map(r => r.hd ? `<div class="cs-h">${r.hd}</div>` : r.none ? `<div class="cs-none">${r.none}</div>`
    : `<div class="cs-r${r.tot ? ' tot ' + r.tot : ''}" style="--k:${Math.min(k++, 14)}"><div class="cs-t"><span class="cs-d${r.late ? ' late' : ''}">${r.when || ''}</span><span class="cs-l">${r.label}</span><b${r.tot === 'r' ? ` class="num${r.v < 0 ? ' neg' : ''}"` : ''}>${r.tot ? money(r.v) : signed(r.d)}</b></div><div class="cs-b">${zl}${bar(r)}</div></div>`).join('');
  /* par jour : une case par jour compté, hachurée pour un jour de voyage ; aujourd'hui en creux s'il est déjà saisi */
  const D = R.days, nd = D.filter(d => !d.trip).length, off = R.first > t;
  const cells = (off ? '<i class="off"></i>' : '') + D.map((d, n) => `<i class="${d.trip ? 'tr' : 'on'}${(n || off) && !E.parts(d.i).wd ? ' wk' : ''}"></i>`).join('') + '<i class="pay"></i>';
  const key = [D.some(d => d.trip) ? '<span><i class="tr"></i>voyage, budget à part</span>' : '', off ? '<span><i class="off"></i>aujourd\'hui, déjà saisi</span>' : ''].filter(Boolean);
  const perDay = !D.length ? '<p class="cs-eq">La paie arrive demain : rien à partager par jour.</p>'
    : `<div class="cs-days${R.perDay < 0 ? ' neg' : ''}" aria-hidden="true">${cells}</div><div class="cs-dx"><span>${off ? 'auj.' : 'aujourd\'hui'}</span><span>paie, ${dm(R.pay.i)}</span></div>
<p class="cs-eq">${money(R.rav)} ÷ ${days(Math.max(1, nd))} = <b>${money(R.perDay)}</b> par jour</p>${key.length ? `<div class="cs-k${R.perDay < 0 ? ' neg' : ''}"><span><i class="on"></i>un jour compté</span>${key.join('')}</div>` : ''}`;
  return head('D\'où vient ce chiffre ?') + `<div class="cs">${cascade}</div><div class="cs-h">Par jour</div>${perDay}`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  ravOpen: () => { if (!featOn('cascade')) return; ui.form = nf(); ui.sheet = 'rav'; }
});
/* Solde · analyse des abonnements (vue ui.view = 'abos', feuille ui.sheet = 'abo'), ouverte depuis Réglages › Chaque mois.
   Seulement les abonnements, comparés entre eux : loyer, charges, assurances, crédits et ce qui dépasse 100 € par mois sont écartés d'office
   (E.aboGuess), et l'on corrige d'un toucher (r.abo).
   Dépend de : E.aboList, aboIncome, aboYear, aboCycle, aboWithout, aboInterest (calc/abonnements.js), bestLivret (epargne/projets.js),
   blE, blW (solde/bilan.js), dmy, ruleNote (solde/operations.js), l'avis de Claude (ia/abonnements.js).
   Règle : l'app calcule tout ; « Et sans… ? » est une simulation (ui.aboOff), rien n'est enregistré. Fonction optionnelle : featOn('abos').
   Dessin : le début de l'année, du 1er janvier au jour où vos rentrées auraient payé tous vos abonnements de l'année, la plus chère d'abord ;
   la bande est zoomée sur 1, 2, 3, 6 ou 12 mois pour que chaque abonnement s'y voie. Retirer un abonnement le fait disparaître et rapproche ce jour. */
function aboData() {
  const t = T(), L = E.aboList(S, t), out = E.aboOut(S, t); if (!L.length) return out.length ? { t, L, out, empty: true } : null;
  const inc = E.aboIncome(S, t), off = (ui.aboOff || []).filter(id => L.some(a => a.id === id)), y = E.parts(t).y, y0 = E.monthDay(y, 0, 1), tot = L.reduce((v, a) => v + a.year, 0);
  const full = inc > 0 ? tot / inc * 365 : 0, win = [1, 2, 3, 6, 12].map(m => E.monthDay(y + (m === 12 ? 1 : 0), m % 12, 1) - y0).find(w => w >= full * 1.25) || 365;
  return { t, L, out, inc, off, Y: E.aboYear(L, inc, off), C: E.aboCycle(S, t, L), W: E.aboWithout(S, t, off, L), tot, y0, yl: E.monthDay(y + 1, 0, 1) - y0, win };
}
const aboDate = (D, x) => dm(D.y0 + Math.min(D.yl - 1, Math.floor(x)));
/* durée en jours décimaux → texte court : « 2 jours », « 9 h » */
const aboDur = d => d >= 1.5 ? Math.round(d) + ' jours' : d >= .75 ? '1 jour' : Math.max(1, Math.round(d * 24)) + ' h';
/* deux jours de l'année : « du 18 au 20 août », « du 30 août au 2 sept. », « le 3 mars » */
const aboSpan = (D, x, y) => { const i = D.y0 + Math.floor(x), j = D.y0 + Math.min(D.yl - 1, Math.floor(y)), p = E.parts(i), q = E.parts(j); return i === j ? 'le ' + dm(i) : 'du ' + (p.m === q.m ? (p.d === 1 ? '1er' : p.d) : dm(i)) + ' au ' + dm(j); };
const aboFreq = a => (a.every > 1 ? FREQ[a.every] : 'chaque mois') + (a.next ? ', prochain le ' + dm(a.next.i) : '');
/* la bande de l'année : segments des échéances, part rendue par celles qu'on retire (hachurée verte), jour libre */
function aboYearHTML(D, small) {
  const Y = D.Y, W = D.win, pc = x => (Math.min(W, x) / W * 100).toFixed(2) + '%', hi = ui.sheet === 'abo' ? ui.form.id : null;
  const months = [...Array(12)].map((_, m) => E.monthDay(E.parts(D.t).y, m, 1) - D.y0).filter(x => x < W), weeks = W <= 62 ? [...Array(Math.floor(W / 7))].map((_, k) => (k + 1) * 7).filter(x => !months.includes(x)) : [];
  const ticks = W <= 31 ? [0, 9, 19].map(x => [x, x ? (x + 1) + ' ' + MOIS[0] : '1er ' + MOIS[0]]) : months.filter((x, m) => W <= 92 || m % 3 === 0).map(x => [x, MOIS[E.parts(D.y0 + x).m]]);
  const segs = Y.segs.map((g, k) => { const a = D.L.find(x => x.id === g.id), w = (g.to - g.from) / W * 100; return `<i class="ab-seg${k % 2 ? ' b' : ''}${hi && hi !== g.id ? ' dim' : ''}" style="left:${pc(g.from)};width:${pc(g.to - g.from)}">${!small && w > 13 ? `<span>${esc(a.label)}</span>` : ''}</i>`; }).join('');
  const gain = Y.gained > 0 ? `<i class="ab-gain" style="left:${pc(Y.free)};width:${pc(Y.gained)}"></i>` : '';
  const flag = Y.over ? '' : `<span class="ab-flag${Y.free / W < .2 ? ' l' : Y.free / W > .8 ? ' r' : ''}" style="left:${pc(Y.free)}"><b>tous payés le ${aboDate(D, Y.free)}</b></span>`;
  const mine = hi && Y.segs.find(g => g.id === hi), pin = small && mine ? `<i class="ab-pin" style="left:${pc((mine.from + mine.to) / 2)}"></i>` : '';
  return `<div class="ab-year${small ? ' sm' : ''}${pin ? ' pinned' : ''}" aria-hidden="true">${small ? pin : flag}<div class="ab-track">${weeks.map(x => `<i class="ab-mo wk" style="left:${pc(x)}"></i>`).join('')}${months.slice(1).map(x => `<i class="ab-mo" style="left:${pc(x)}"></i>`).join('')}${segs}${gain}</div>${small ? '' : `<div class="ab-mx">${ticks.map(([x, l]) => `<span style="left:${pc(x)}">${l}</span>`).join('')}</div>`}</div>`;
}
/* le cycle de paie : chaque échéance à son jour, déjà partie (grise) ou à venir (bleue), la paie aux deux bouts */
function aboCycleHTML(D) {
  const C = D.C; if (!C.items.length) return ''; const mx = Math.max(...C.items.map(o => o.a)), now = D.t - C.from, pc = x => (x / C.len * 100).toFixed(2) + '%';
  const by = {}; C.items.forEach(o => { (by[o.off] = by[o.off] || []).push(o); });
  const bars = Object.keys(by).map(Number).map(off => { const L2 = by[off], a = L2.reduce((v, o) => v + o.a, 0); return `<i class="ab-cb${off < now ? ' past' : ''}" style="left:${pc(off + .5)};height:${Math.max(6, Math.sqrt(a / mx) * 100).toFixed(1)}%" title="${esc(L2.map(o => o.label).join(', '))}"></i>`; }).join('');
  const top = C.items.slice().sort((x, y) => y.a - x.a).slice(0, 2);
  const sh = Math.round(C.earlyShare * 100);
  return blW('Au fil du cycle', `<p class="bl-s">${sh >= 50 ? `<b>${sh} %</b> de ces sommes partent dans les 10 jours qui suivent la paie.` : `Ils sont répartis sur tout le cycle : ${sh} % dans les 10 jours qui suivent la paie.`}</p>
<div class="ab-cyc" aria-hidden="true"><div class="ab-cp">${bars}<i class="ab-now" style="left:${pc(now)}"></i></div><div class="ab-cx"><span style="left:0">paie, ${dm(C.from)}</span>${now / C.len > .2 && now / C.len < .8 ? `<span style="left:${pc(now)}" class="n">aujourd'hui</span>` : ''}<span style="right:0">paie, ${dm(C.from + C.len)}</span></div></div>
<div class="bl-sub">${top.map(o => `${esc(o.label)} le ${dm(C.from + o.off)}`).join(' · ')}</div><div class="bl-sub ab-k"><i></i>déjà prélevées <i class="f"></i>à venir</div>`);
}
/* Et sans… ? : ce que rendrait l'arrêt des échéances retirées, recalculé par le moteur */
function aboSumHTML(D) {
  if (!D.off.length) return `<div class="bl-sub" style="margin:0 0 6px">Touchez − pour retirer un abonnement : rien n'est modifié, c'est une simulation.</div>`;
  const W = D.W, names = D.off.map(id => esc(D.L.find(a => a.id === id).label)), best = bestLivret(W.year), acc = best ? (S.savings || []).find(x => x.id === best.id) : null;
  const lines = [`<b>+${blE(W.year)} par an</b>, soit ${blD(Math.round(W.perDay))} de plus chaque jour.`,
    W.rav > 0 ? `Sur ce cycle, votre reste à vivre gagnerait <b>${blD(W.rav)}</b>${W.dayNow ? `, soit +${blD(W.dayNow)} par jour d'ici la paie` : ''}.` : 'Rien sur ce cycle : leur prochain prélèvement tombe après la paie.',
    acc && best.r > 0 ? `Versées chaque mois sur ${esc(dtLiv(acc))} (${dtRate(best.r)} %), ≈ <b>${blE(E.aboInterest(W.year, best.r))}</b> d'intérêts la première année.` : '',
    D.Y && !D.Y.over && D.Y.gained >= .5 ? `Vos rentrées les auraient payés <b>${aboDur(D.Y.gained)}</b> plus tôt, le ${aboDate(D, D.Y.free)}.` : ''].filter(Boolean);
  return `<div class="ab-sum"><div class="ab-sh">Sans ${names.length > 2 ? names.length + ' abonnements' : names.join(' et ')}</div>${lines.map(l => `<p>${l}</p>`).join('')}<button class="link" data-a="aboReset">Tout remettre</button></div>`;
}
function aboView() {
  const D = aboData(), back = '<button class="link" data-a="aboBack" style="align-self:flex-start">‹ Chaque mois</button><div class="bl-nav"><span>Vos abonnements</span></div>';
  if (!D) return `<main class="page" style="gap:0">${back}<p class="bl-lede" style="margin-top:14px">Aucun abonnement pour l'instant. Ajoutez-les dans Réglages › Chaque mois (musique, vidéo, forfait, box, cloud, salle de sport…) : l'app vous montrera ce qu'ils pèsent sur une année, et ce que changerait leur absence.</p></main>`;
  /* écartées : loyer, charges, assurances… (devinées) ou choisies ; on les remet d'un toucher */
  const outRows = D.out.map(o => `<div class="ab-r"><span class="ab-m st"><span class="ab-l">${esc(o.label)}<span class="sub">${blE(o.year)} par an${o.guessed ? '' : ' · écartée par vous'}</span></span></span><button class="btn ab-in-b" data-a="aboSet" data-v="${o.id}:1" aria-label="${esc(o.label)} : c'est un abonnement">Remettre</button></div>`).join('');
  const outSec = D.out.length ? `<section class="bl-sec" id="ab-out"><details${ui.aboOutOpen ? ' open' : ''}><summary class="ab-os"><span class="bl-h" style="margin:0">Écartées de l'analyse (${D.out.length})</span><span class="mut">${D.out.slice(0, 2).map(o => esc(o.label)).join(', ')}${D.out.length > 2 ? '…' : ''}</span></summary><div class="bl-sub" style="margin:2px 0 6px">Loyer, charges, assurances, crédits et ce qui dépasse 100 € par mois ne se comparent pas à un abonnement : l'app les écarte d'office. Un abonnement parmi elles ? Remettez-le.</div><div class="ab-list">${outRows}</div></details></section>` : '';
  if (D.empty) return `<main class="page" style="gap:0">${back}<p class="bl-lede" style="margin-top:14px">Aucun abonnement repéré parmi vos échéances. Si l'une en est un, remettez-la ci-dessous.</p>${outSec.replace('<details', '<details open')}</main>`;
  const mx = D.L[0].year || 1, Y = D.Y, n = D.L.length - D.off.length, kept = D.tot - (D.W ? D.W.year : 0);
  const rows = D.L.map(a => { const off = D.off.includes(a.id); return `<div class="ab-r${off ? ' off' : ''}"><button class="ab-m" data-a="aboOpen" data-v="${a.id}"><span class="ab-l">${esc(a.label)}<span class="sub">${a.every > 1 ? FREQ[a.every] : blD(a.next ? a.next.a : a.month) + ' par mois'}${a.since != null ? ' · depuis ' + MOIS_L[E.parts(a.since).m] + ' ' + E.parts(a.since).y : ''}</span></span><span class="ab-y">${blE(a.year)}<small>par an</small></span><i class="ab-bar" style="width:${(a.year / mx * 100).toFixed(1)}%"></i></button><button class="ab-x" data-a="aboTog" data-v="${a.id}" aria-pressed="${off}" aria-label="${off ? 'Remettre' : 'Sans'} ${esc(a.label)}">${off ? '↺' : '−'}</button></div>`; }).join('');
  const zoom = { 31: 'janvier', 59: 'janvier et février', 90: 'le premier trimestre', 181: 'le premier semestre' }[D.win];
  const year = Y ? blW('Votre année', `<p class="bl-s">${Y.over ? 'Vos abonnements dépassent vos rentrées régulières de l\'année.' : `Si tout ce qui rentre dans l'année payait d'abord vos abonnements, ils seraient tous payés le <b>${aboDate(D, Y.free)}</b> : <b>${aboDur(Y.free)}</b> de vos rentrées${D.off.length ? '' : `, ${(Y.share * 100).toFixed(Y.share < .1 ? 1 : 0).replace('.', ',')} %`}.`}</p>${aboYearHTML(D)}<div class="bl-sub">${zoom ? 'Vue sur ' + zoom + ', pour que chacun se voie. ' : ''}Rentrées régulières des 12 prochains mois (paies et échéances entrantes) : ${blE(D.inc)}.</div>`) : '';
  return `<main class="page" style="gap:0">${back}
<section class="bl-hero"><div class="ab-big"><span class="num bl-big">${blE(kept)}</span><span>par an</span></div><p class="bl-lede">Soit <b>${blD(Math.round(kept / 12))} par mois</b>, ${blD(Math.round(kept / 365))} par jour, pour ${n} abonnement${n > 1 ? 's' : ''}.</p>${D.out.length ? `<button class="link ab-outl" data-a="aboOutGo">${D.out.length} échéance${D.out.length > 1 ? 's' : ''} écartée${D.out.length > 1 ? 's' : ''} : ${D.out.slice(0, 2).map(o => esc(o.label)).join(', ')}${D.out.length > 2 ? '…' : ''}</button>` : ''}</section>
${year}
${blW('Et sans… ?', aboSumHTML(D) + `<div class="ab-list">${rows}</div>`)}
${aboCycleHTML(D)}
${typeof aboAIHTML === 'function' ? aboAIHTML(D) : ''}
${outSec}
<div class="bl-sub" style="padding:14px 0 24px">Abonnements de Réglages › Chaque mois en cours. Montants des 12 prochains mois, changements de prix compris.</div></main>`;
}
/* fiche d'un abonnement : ce qu'il coûte, ce qu'elle a coûté, ce que changerait son absence */
function aboSheet() {
  const D = aboData(), a = D && D.L.find(x => x.id === ui.form.id); if (!a) { ui.sheet = null; return ''; }
  const W = E.aboWithout(S, D.t, [a.id], D.L), best = bestLivret(a.year), acc = best ? (S.savings || []).find(x => x.id === best.id) : null, r = S.monthly.find(x => x.id === a.id);
  const eq = [['Par jour', blD(Math.round(a.perDay))], D.inc > 0 ? ['De vos rentrées', '≈ ' + aboDur(a.year / D.inc * 365) + ' par an'] : null, S.daily.on && S.daily.amount ? ['De votre quotidien', '≈ ' + aboDur(a.year / S.daily.amount) + ' par an'] : null, ['En 10 ans', blE(a.year * 10)]].filter(Boolean);
  /* dépense cumulée : marches des prélèvements passés, pointillé des 12 mois à venir */
  let chart = '';
  if (a.past.length) {
    const W2 = 320, H = 96, x0 = a.past[0].i, x1 = D.t + 365, X = i => ((i - x0) / (x1 - x0) * W2).toFixed(1), top = a.paid + a.year, Yv = v => (H - 4 - v / top * (H - 10)).toFixed(1);
    let cum = 0, p = `M0 ${Yv(0)}`; a.past.forEach(o => { p += `H${X(o.i)}V${Yv(cum += o.a)}`; }); p += `H${X(D.t)}`;
    const ch = a.steps.slice(1).filter(s => s.i >= x0 && s.i < D.t).map(s => { let c = 0; a.past.forEach(o => { if (o.i < s.i) c += o.a; }); return `<circle cx="${X(s.i)}" cy="${Yv(c)}" r="3.5" class="ab-pt"/>`; }).join('');
    chart = `<div class="ab-ch"><svg viewBox="0 0 ${W2} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${p}V${H}H0Z" class="ab-ar"/><path d="${p}" class="ab-ln"/><path d="M${X(D.t)} ${Yv(a.paid)}L${W2} ${Yv(top)}" class="ab-fu"/>${ch}</svg><div class="ab-cx"><span style="left:0">${MOIS[E.parts(x0).m]} ${E.parts(x0).y}</span>${X(D.t) / W2 > .32 && X(D.t) / W2 < .72 ? `<span style="left:${X(D.t) / W2 * 100}%" class="n">aujourd'hui</span>` : ''}<span style="right:0">dans un an</span></div></div>`;
  }
  const L2 = E.amtLog(r || {}), price = L2.length > 1 ? L2.slice(1).map((e, k) => `${money(-L2[k].a)} → <b>${money(-e.a)}</b> ${e.i > D.t ? 'à partir du' : 'le'} ${dmy(e.i)} (${(-e.a > -L2[k].a ? '+' : '−') + Math.round(Math.abs(e.a / L2[k].a - 1) * 100)} %)`).join('<br>') : '';
  const sans = [`<b>+${blE(a.year)} par an</b> pour vous, soit ${blD(Math.round(a.perDay))} par jour.`,
    W.rav > 0 ? `Sur ce cycle : <b>+${blD(W.rav)}</b> de reste à vivre${a.next ? `, le prélèvement du ${dm(a.next.i)} en moins` : ''}.` : `Rien sur ce cycle : ${a.next ? 'la prochaine tombe le ' + dm(a.next.i) + ', après la paie' : 'plus d\'échéance avant la paie'}.`,
    acc && best.r > 0 ? `Versé chaque mois sur ${esc(dtLiv(acc))} (${dtRate(best.r)} %), ≈ ${blE(E.aboInterest(a.year, best.r))} d'intérêts la première année.` : ''].filter(Boolean);
  return head(esc(a.label)) + `<div class="ab-big sh"><span class="num">${blE(a.year)}</span><span>par an</span></div><div class="mut" style="margin-top:-4px">${a.every > 1 ? money(a.next ? a.next.a : 0) + ' ' + FREQ[a.every] : money(a.next ? a.next.a : a.month) + ' chaque mois'}${a.next ? ' · prochain le ' + dm(a.next.i) : ''}</div>
<div class="ab-eq">${eq.map(([k, v]) => `<div><span class="ab-k2">${k}</span><strong>${v}</strong></div>`).join('')}</div>
${D.Y ? (g => `<div class="ab-in"><div class="ab-k2">Sa place dans votre année</div>${aboYearHTML(D, true)}${g ? `<p class="ab-p">Vos rentrées la paient en <b>${aboDur(g.to - g.from)}</b> : ${aboSpan(D, g.from, g.to)}, si les échéances passaient avant tout, de la plus chère à la moins chère.</p>` : ''}</div>`)(D.Y.segs.find(g => g.id === a.id)) : ''}
<div class="ab-in"><div class="ab-k2">Depuis le début</div><p class="ab-p">${a.n ? `<b>${blD(a.paid)}</b> payés depuis le ${dmy(a.since)}, en ${a.n} prélèvement${a.n > 1 ? 's' : ''}.` : `Pas encore prélevée depuis que Solde suit vos comptes, le ${dmy(a.known)}.`}</p>${chart}${price ? `<p class="ab-p mut">${price}</p>` : ''}</div>
<div class="ab-in"><div class="ab-k2">Sans lui</div>${sans.map(l => `<p class="ab-p">${l}</p>`).join('')}</div>
<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><button class="btn" data-a="aboStop" data-v="${a.id}">Arrêter…</button><button class="btn pri" data-a="aboEdit" data-v="${a.id}">Modifier</button></div>
<button class="link" data-a="aboSet" data-v="${a.id}:0" style="align-self:flex-start">Ce n'est pas un abonnement</button>`;
}
/* entrée, en tête de Réglages › Chaque mois : le total, la bande de l'année en petit, le jour libre */
function aboCard() {
  if (!featOn('abos')) return ''; const D = aboData(); if (!D || D.empty) return '';
  return `<button class="dt-card ab-card" data-a="aboGo"><span class="grow"><span class="dt-k">Vos abonnements</span><strong>${blE(D.tot)} par an</strong><span class="sub">${D.L.length} abonnement${D.L.length > 1 ? 's' : ''}, ${blD(Math.round(D.tot / 12))} par mois · ce que changerait leur absence</span>${D.Y ? aboYearHTML(D, true) : ''}</span><span class="mut" aria-hidden="true">›</span></button>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  aboGo: () => { ui.view = 'abos'; ui.tab = 'home'; ui.sheet = null; ui.aboOff = []; window.scrollTo(0, 0); },
  aboBack: () => { ui.view = null; ui.tab = 'settings'; ui.sub = 'monthly'; window.scrollTo(0, 0); },
  aboTog: v => { const o = ui.aboOff = (ui.aboOff || []).slice(), k = o.indexOf(v); if (k < 0) o.push(v); else o.splice(k, 1); },
  aboReset: () => { ui.aboOff = []; },
  aboOpen: v => { ui.form = Object.assign(nf(), { id: v }); ui.sheet = 'abo'; },
  aboEdit: v => { A.editRule(v); },
  /* abonnement ou pas, d'un toucher (r.abo) */
  aboSet: v => { const [id, on] = String(v).split(':'), n = E.copy(S), r = n.monthly.find(x => x.id === id); if (!r) return; r.abo = on === '1'; ui.aboOff = (ui.aboOff || []).filter(x => x !== id); if (ui.sheet === 'abo') ui.sheet = null; commit(n, r.label + (r.abo ? ' : compté comme abonnement' : ' : écarté de l\'analyse')); return true; },
  aboOutGo: () => { ui.aboOutOpen = true; render(); const el = document.getElementById('ab-out'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return true; },
  aboStop: v => { A.editRule(v); ui.form.act = 'stop'; }
});
/* Solde · le cash flow (vue ui.view = 'flux'), ouvert depuis la carte en tête de Réglages › Chaque mois : où va l'argent.
   Un diagramme de flux : à gauche ce qui rentre, au centre le total, à droite ce qu'il devient ; toucher une famille l'isole et en donne
   le détail. Trois périodes (ui.fxMode) : le mois type (un mois ordinaire, chaque échéance à part, ce qui reste en vide), ce cycle de paie,
   le mois moyen. L'image se partage (fluxShare).
   Dépend de : E.flux (calc/flux.js), dlyDay (calc/history.js), blE, blD (solde/bilan.js), FREQ et editRule (solde/operations.js), featOn,
   BR.shareImage (MainActivity).
   Règle : l'app calcule tout, avec le moteur du reste à vivre ; rien ne se saisit ici. Pas de catégories : les familles viennent de la nature
   des opérations (échéance, abonnement, quotidien, voyage, exceptionnel, épargne, investissement). Fonction optionnelle : featOn('flux').
   Un versement programmé (épargne ou Bourse) s'ouvre dans sa feuille (progEdit, epargne/programme.js).
   Dessin : un seul tracé (fluxLayout), rendu en SVG à l'écran et sur un canvas pour l'image partagée. */
const FX = {
  paie: ['Salaire', 'Salaire', '#101114'], reg: ['Rentrées régulières', 'Régulières', '#575A63'], excIn: ['Rentrées ponctuelles', 'Ponctuelles', '#8A8D96'],
  savIn: ['Repris à l\'épargne', 'De l\'épargne', '#12907A'], short: ['Pris sur le solde', 'Sur le solde', '#C8261B'],
  fixe: ['Échéances', 'Échéances', '#575A63'], abo: ['Abonnements', 'Abonnements', '#7B4FD6'], vie: ['Le quotidien', 'Le quotidien', '#2236D9'],
  trip: ['Voyages', 'Voyages', '#E0602B'], exc: ['Exceptionnel', 'Exceptionnel', '#E0A100'], sav: ['Épargne', 'Épargne', '#12907A'], inv: ['Investissement', 'Investissement', '#1E6B8F'], rest: ['Reste', 'Reste', '#0F7A36'],
  free: ['Libre', 'Libre', '#8A8D96'] };
/* un groupe du mois type peut être une seule échéance (k 'r:<id>', famille f, libellé l) : sa couleur est celle de sa famille */
const fxF = g => g.f || g.k, fxName = (g, short) => g.l || FX[fxF(g)][short ? 1 : 0];
/* un libellé en une ou deux lignes de w pixels au plus (Archivo 10,5 px : environ 5,2 px par signe), coupé à un espace, la fin tronquée */
function fxLines(s, w) {
  const n = Math.max(4, Math.floor(w / 5.2)), cut = t => t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; if (s.length <= n) return [s];
  const sp = s.lastIndexOf(' ', n); return sp > 2 ? [s.slice(0, sp), cut(s.slice(sp + 1))] : [cut(s)];
}
/* dans une phrase : « le quotidien en prend 38 % » */
const FX_IN = { fixe: 'les échéances', abo: 'les abonnements', vie: 'le quotidien', trip: 'les voyages', exc: 'l\'exceptionnel', sav: 'l\'épargne', inv: 'l\'investissement' };
const FX_MODES = [['type', 'Mois type'], ['cycle', 'Ce cycle'], ['month', 'Par mois']];
const FX_WORD = { type: 'rentrent sur un mois type', cycle: 'rentrent sur ce cycle', month: 'rentrent par mois', year: 'rentrent sur un an' };
/* le quotidien d'un jour : jour passé, le montant d'alors (semaine fixée, historique des montants) ; jour de voyage, rien (le voyage a son budget) */
const fxDay = t => i => E.tripAt(S, i) ? 0 : i < t ? dlyDay(i) : E.dailyOf(S, i);
function fluxData(mode) { const t = T(); return E.flux(S, t, mode || ui.fxMode || 'type', { abos: featOn('abos'), day: fxDay(t) }); }
/* les échéances du mois type regroupées par famille : la petite carte de Chaque mois */
const fluxFold = F => { const fold = L => L.reduce((out, g) => { const f = fxF(g), o = out.find(x => x.k === f); if (o) { o.a += g.a; o.items = o.items.concat(g.items); } else out.push({ k: f, a: g.a, items: g.items.slice() }); return out; }, []); return Object.assign({}, F, { src: fold(F.src), use: fold(F.use) }); };
/* rentrées réelles (sans ce qui est pris sur le solde) : la base des pourcentages */
const fxBase = F => F.tin - ((F.src.find(g => g.k === 'short') || {}).a || 0);
const fxPct = (F, a) => { const b = fxBase(F); return b > 0 ? Math.round(a / b * 100) : null; };
const fxPerDay = (F, a) => F.mode === 'month' ? a * 12 / 365 : a / F.days;

/* Le tracé : colonnes de nœuds (hauteur proportionnelle au montant), centre empilé, rubans en courbes de Bézier.
   Un petit montant garde une case assez haute pour son libellé (o.slot) : la barre reste à sa vraie taille, centrée dans sa case.
   Beaucoup de cases (le mois type, une par échéance) : le centre grandit (o.grow), pour que les rubans ne s'étirent pas trop. */
const FX_BIG = { W: 354, lx: 80, cx: 150, rx: 228, nw: 7, cw: 9, hc: 230, slot: 34, gap: 8, min: 2, top: 30, bot: 8, grow: 1, lab: 1 };
const FX_MINI = { W: 112, lx: 0, cx: 52, rx: 105, nw: 4, cw: 5, hc: 52, slot: 4, gap: 3, min: 1.5, top: 4, bot: 4 };
function fluxLayout(F, o) {
  const hc = o.grow ? Math.max(o.hc, Math.round(Math.max(F.src.length, F.use.length) * (o.slot + o.gap) * .62)) : o.hc, k = hc / (F.tin || 1);
  /* libellés (grand tracé) : un nom long passe sur deux lignes, sa case grandit d'autant */
  const col = (L, w) => { const items = L.map(g => { const lines = o.lab ? fxLines(fxName(g, 1), w) : null; return { k: g.k, f: fxF(g), l: g.l, a: g.a, lines, h: Math.max(o.min, g.a * k), sl: o.slot + (lines && lines.length > 1 ? 12 : 0) }; });
    return { items, H: items.reduce((s, n) => s + Math.max(n.h, n.sl), 0) + o.gap * Math.max(0, items.length - 1) }; };
  const Lc = col(F.src, o.lx - 6), Rc = col(F.use, o.W - o.rx - o.nw - 6), H = Math.max(Lc.H, Rc.H, hc), cy = o.top + (H - hc) / 2;
  const place = (C, x, side) => { let y = o.top + (H - C.H) / 2; return C.items.map(n => { const s = Math.max(n.h, n.sl), ny = y + (s - n.h) / 2; y += s + o.gap; return { k: n.k, f: n.f, l: n.l, a: n.a, lines: n.lines, side, x, y: ny, h: n.h, sy: ny - (s - n.h) / 2, s }; }); };
  const Ln = place(Lc, o.lx, 'src'), Rn = place(Rc, o.rx, 'use');
  /* un ruban : épaisseur = montant ; centré sur son nœud, empilé sur le centre */
  const rib = (x0, a0, b0, x1, a1, b1) => { const m = (x0 + x1) / 2; return `M${x0.toFixed(1)} ${a0.toFixed(1)}C${m.toFixed(1)} ${a0.toFixed(1)} ${m.toFixed(1)} ${a1.toFixed(1)} ${x1.toFixed(1)} ${a1.toFixed(1)}L${x1.toFixed(1)} ${b1.toFixed(1)}C${m.toFixed(1)} ${b1.toFixed(1)} ${m.toFixed(1)} ${b0.toFixed(1)} ${x0.toFixed(1)} ${b0.toFixed(1)}Z`; };
  const links = []; let c = cy;
  Ln.forEach(n => { const h = n.a * k, y0 = n.y + (n.h - h) / 2; links.push({ k: n.k, f: n.f, side: 'src', d: rib(o.lx + o.nw, y0, y0 + h, o.cx, c, c + h), pts: [o.lx + o.nw, y0, y0 + h, o.cx, c, c + h] }); c += h; });
  c = cy; Rn.forEach(n => { const h = n.a * k, y1 = n.y + (n.h - h) / 2; links.push({ k: n.k, f: n.f, side: 'use', d: rib(o.cx + o.cw, c, c + h, o.rx, y1, y1 + h), pts: [o.cx + o.cw, c, c + h, o.rx, y1, y1 + h] }); c += h; });
  /* le centre : plein pour ce qui est attribué, en creux pour le libre (en bas, il vient en dernier) */
  const fr = links.find(l => l.k === 'free'), fy = fr ? fr.pts[1] : cy + hc;
  return { o, W: o.W, H: o.top + H + o.bot, cy, hc, fy, nodes: Ln.concat(Rn), links };
}
/* SVG à l'écran ; sel : groupe isolé ; mini : la carte de Chaque mois (sans texte ni toucher). Le libre est un vide : contour en pointillés. */
function fluxSVG(F, L, sel, mini) {
  const o = L.o, col = f => FX[f][2], E2 = v => blE(v), sep = mini ? '' : ' stroke="#FDFDFC" stroke-width=".5"';
  const lk = L.links.map(l => { const on = sel === l.k ? ' on' : '', hit = mini ? '' : ` data-a="fxPick" data-v="${l.k}"`;
    return l.k === 'free' ? `<path class="fx-lk fx-free${on}" d="${l.d}" fill="${col('free')}" fill-opacity=".05" stroke="${col('free')}" stroke-opacity=".6" stroke-width="${mini ? .4 : .7}" stroke-dasharray="${mini ? '1.5 1.5' : '3 2.5'}"${hit}/>`
      : `<path class="fx-lk${on}" d="${l.d}" fill="${col(l.f)}" fill-opacity="${l.side === 'src' ? .16 : .24}"${sep}${hit}/>`; }).join('');
  const nd = L.nodes.map(n => n.k === 'free' ? `<rect class="fx-n fx-free${sel === n.k ? ' on' : ''}" x="${n.x + .35}" y="${(n.y + .35).toFixed(1)}" width="${o.nw - .7}" height="${Math.max(0, n.h - .7).toFixed(1)}" rx="${Math.min(2, o.nw / 2)}" fill="none" stroke="${col('free')}" stroke-width=".7" stroke-dasharray="2 1.6"/>`
    : `<rect class="fx-n${sel === n.k ? ' on' : ''}" x="${n.x}" y="${n.y.toFixed(1)}" width="${o.nw}" height="${n.h.toFixed(1)}" rx="${Math.min(2, o.nw / 2)}" fill="${col(n.f)}"/>`).join('');
  const r = mini ? 1.5 : 2.5, fh = L.cy + L.hc - L.fy;
  const ctr = `<rect x="${o.cx}" y="${L.cy.toFixed(1)}" width="${o.cw}" height="${(L.fy - L.cy).toFixed(1)}" rx="${r}" fill="#101114"/>` + (fh > .5 ? `<rect x="${o.cx + .4}" y="${(L.fy + .4).toFixed(1)}" width="${o.cw - .8}" height="${(fh - .8).toFixed(1)}" rx="${r}" fill="none" stroke="#101114" stroke-opacity=".55" stroke-width=".8" stroke-dasharray="${mini ? '1.5 1.5' : '3 2.5'}"/>` : '');
  if (mini) return `<svg class="fx-mini" viewBox="0 0 ${L.W} ${L.H.toFixed(0)}" aria-hidden="true">${lk}${nd}${ctr}</svg>`;
  /* libellés : nom et montant, à l'extérieur des colonnes ; une zone transparente par groupe pour le toucher */
  const lab = L.nodes.map(n => { const left = n.side === 'src', x = left ? n.x - 6 : n.x + o.nw + 6, p = fxPct(F, n.a), on = sel === n.k ? ' on' : '', an = left ? 'end' : 'start', Y = fxLabY(n);
    return `<g class="fx-lb${on}">${n.lines.map((t, j) => `<text x="${x}" y="${Y[j].toFixed(1)}" text-anchor="${an}" class="fx-t">${esc(t)}</text>`).join('')}<text x="${x}" y="${Y[Y.length - 1].toFixed(1)}" text-anchor="${an}" class="fx-v">${E2(n.a)}${!left && p != null ? `<tspan class="fx-p"> · ${p} %</tspan>` : ''}</text></g>
<rect class="fx-hit" x="${left ? 0 : n.x - 4}" y="${n.sy.toFixed(1)}" width="${left ? n.x + o.nw + 4 : L.W - n.x + 4}" height="${n.s.toFixed(1)}" data-a="fxPick" data-v="${n.k}"/>`; }).join('');
  const head = `<text x="${o.cx + o.cw / 2}" y="${(L.cy - 16).toFixed(1)}" text-anchor="middle" class="fx-c">RENTRÉES</text><text x="${o.cx + o.cw / 2}" y="${(L.cy - 4).toFixed(1)}" text-anchor="middle" class="fx-v">${E2(fxBase(F))}</text>`;
  const aria = side => F[side].map(g => fxName(g) + ' ' + blE(g.a)).join(', ');
  return `<svg class="fx-svg${sel ? ' fx-sel' : ''}" viewBox="0 0 ${L.W} ${L.H.toFixed(0)}" role="img" aria-label="Cash flow : ${esc(aria('src'))} ; ${esc(aria('use'))}">${lk}${nd}${ctr}${head}${lab}<rect class="fx-hit" x="${o.cx - 8}" y="${L.cy.toFixed(1)}" width="${o.cw + 16}" height="${L.hc}" data-a="fxPick" data-v=""/></svg>`;
}
/* hauteur des lignes d'un libellé : le nom (une ou deux lignes) puis le montant, centrés sur la barre */
const fxLabY = n => { const mid = n.y + n.h / 2; return n.lines.length > 1 ? [mid - 8, mid + 3.5, mid + 16.5] : [mid - 2, mid + 11]; };
/* la période en mots */
function fluxWhen(F) {
  if (F.mode === 'type') return 'Un mois ordinaire : la paie habituelle, les échéances en cours' + (F.daily ? ' et ' + blD(F.daily) + '\u00a0par\u00a0jour' : '');
  if (F.mode === 'month') return 'Moyenne des 12 prochains mois';
  if (F.mode === 'year') return 'Du ' + dmy(F.from) + ' au ' + dmy(F.to);
  return 'De la paie du ' + dm(F.from) + ' à la veille de la suivante, ' + F.days + ' jours';
}
/* le chapô : les deux familles qui pèsent le plus (les échéances une à une du mois type additionnées), puis le libre, le reste ou ce qui manque */
function fluxLede(F) {
  const fam = {}; F.use.forEach(g => { const f = fxF(g); if (FX_IN[f]) fam[f] = (fam[f] || 0) + g.a; });
  const U = Object.keys(fam).map(f => ({ f, a: fam[f] })).sort((a, b) => b.a - a.a), r = F.use.find(g => g.k === 'rest'), fr = F.use.find(g => g.k === 'free'), sh = F.src.find(g => g.k === 'short');
  const top = U.slice(0, 2).map((g, j) => (j ? FX_IN[g.f] : FX_IN[g.f].replace(/^./, c => c.toUpperCase())) + (j ? ' ' : /^les /.test(FX_IN[g.f]) ? ' en prennent ' : ' en prend ') + `<b>${fxPct(F, g.a)} %</b>`).join(', ');
  const end = fr ? `<b>${blE(fr.a)}</b> restent libres${fxPct(F, fr.a) != null ? ', ' + fxPct(F, fr.a) + ' %' : ''} : l'imprévu ou l'épargne les rempliront.`
    : r ? `Il reste <b>${blE(r.a)}</b>${fxPct(F, r.a) != null ? ', ' + fxPct(F, r.a) + ' % de ce qui rentre' : ''}.` : sh ? `Les sorties dépassent les rentrées de <b>${blE(sh.a)}</b> : la différence est prise sur votre solde.` : 'Tout ce qui rentre ressort.';
  const kept = (fam.sav || 0) + (fam.inv || 0), sv = kept && !U.slice(0, 2).some(g => g.f === 'sav' || g.f === 'inv') ? `<b>${blE(kept)}</b> partent ${fam.sav && fam.inv ? 'vers l\'épargne et la Bourse' : fam.inv ? 'vers la Bourse' : 'vers l\'épargne'}${fxPct(F, kept) != null ? ', ' + fxPct(F, kept) + ' %' : ''}. ` : '';
  return (top && fxBase(F) > 0 ? top + '. ' : '') + sv + end;
}
/* le détail d'un groupe isolé : son poids, ses opérations, et l'outil qui le règle (une échéance du mois type : sa feuille) */
const FX_GO = { fixe: ['Chaque mois', 'sub', 'monthly'], abo: ['Vos abonnements', 'aboGo', ''], vie: ['Montant par jour', 'sub', 'daily'], trip: ['Voyages', 'sub', 'trips'], exc: ['À venir, sur l\'accueil', 'tab', 'home'], sav: ['Épargne', 'tab', 'savings'], inv: ['Bourse', 'tab', 'invest'], paie: ['Paies', 'sub', 'pay'], reg: ['Chaque mois', 'sub', 'monthly'] };
const fxEvery = x => x.every > 1 ? FREQ[x.every] + ', ' + blE(x.full) : 'chaque mois';
function fluxDetail(F, k) {
  const g = F.src.concat(F.use).find(x => x.k === k); if (!g) return '';
  const f = fxF(g), c = FX[f][2], p = fxPct(F, g.a), pd = fxPerDay(F, g.a), mx = g.items.length ? g.items[0].a : 1, ty = F.mode === 'type', one = /^r:/.test(k) && g.items[0];
  const when = x => ty ? fxEvery(x) : F.mode === 'month' ? (x.n >= .95 ? Math.round(x.n) + ' fois par mois' : 'en moyenne, ' + Math.round(x.n * 12) + ' fois par an') : x.n > 1 ? x.n + ' fois' : 'le ' + dm(x.i);
  const rows = k === 'vie' ? `<p class="fx-p2">${!S.daily.on ? '' : ty ? `Votre budget de chaque jour, <b>${blD(F.daily)}</b>, sur un mois ordinaire : comme si chaque semaine se passait ainsi, sans voyage ni semaine fixée.`
      : `Votre budget de chaque jour, celui de la courbe : <b>${blD(Math.round(g.a / (g.items[0] && g.items[0].n || 1)))}</b> en moyenne${F.mode === 'month' ? '' : ' sur ' + g.items[0].n + ' jours'}, jours de voyage exclus.`}</p>`
    : k === 'free' ? `<p class="fx-p2">Ce qui reste une fois payés les échéances, les abonnements et le quotidien. Un vide, laissé tel quel : l'imprévu ou l'épargne le rempliront, l'app ne devine pas lequel.</p>`
    : k === 'rest' ? `<p class="fx-p2">Ce qui reste une fois tout payé, quotidien compris : de quoi épargner, ou une marge pour l'imprévu.</p>`
    : k === 'short' ? `<p class="fx-p2">${ty ? 'Un mois ordinaire coûte plus que ce qui rentre' : 'Les sorties prévues dépassent ce qui rentre sur la période'} : la différence vient de votre solde.</p>`
    : one ? `<p class="fx-p2">${one.every > 1 ? FREQ[one.every].replace(/^./, s => s.toUpperCase()) + ', <b>' + blE(one.full) + '</b> : ' + blE(one.a) + ' par mois.' : (one.ap ? 'Chaque mois, le lendemain de la paie.' : 'Chaque mois, le ' + one.day + '.')}${one.i != null ? ' Prochaine le ' + dm(one.i).replace(/\.?$/, '.') : ''}</p>`
    : g.items.map(x => `<div class="fx-row st"><span class="grow">${esc(x.label)}<span class="sub">${when(x)}</span><i class="fx-bar" style="width:${(x.a / mx * 100).toFixed(1)}%;background:${c}"></i></span><span class="amt">${blE(x.a)}</span></div>`).join('');
  const pg = featOn('prog') && (f === 'sav' || f === 'inv'), gk = pg ? ['Épargne programmée', 'progOpen', 'flux'] : FX_GO[k];
  const go = one ? `<button class="bl-go" data-a="${pg ? 'progEdit' : 'editRule'}" data-v="${esc(k.slice(2))}">Modifier ›</button>` : gk && (k !== 'abo' || featOn('abos')) ? `<button class="bl-go" data-a="${gk[1]}" data-v="${gk[2]}">${gk[0]} ›</button>` : '';
  const dot = k === 'free' ? `<i class="fx-dot fx-free"></i>` : `<i class="fx-dot" style="background:${c}"></i>`;
  return `<section class="bl-sec fx-det"><div class="fx-dh">${dot}<span class="bl-h" style="margin:0">${esc(fxName(g))}</span><button class="link fx-x" data-a="fxPick" data-v="" aria-label="Revenir à l'ensemble">Tout voir</button></div>
<div class="fx-dn"><span class="num">${blE(g.a)}</span><span class="mut">${p != null && k !== 'short' ? p + ' % de ce qui rentre · ' : ''}${blD(Math.round(pd))} par jour</span></div>${rows}${go}</section>`;
}
/* sans groupe isolé : la liste, à toucher */
const FX_ONE = { fixe: 'échéance', sav: 'épargne programmée', inv: 'investissement programmé', reg: 'rentrée' };
function fluxLegend(F) {
  const sub = g => g.l ? FX_ONE[g.f] + ', ' + fxEvery(g.items[0]) : g.k === 'vie' ? (F.mode === 'type' ? blD(F.daily) + ' par jour, chaque semaine pareille' : 'votre budget de chaque jour') : g.k === 'paie' && F.mode === 'type' ? 'la paie habituelle' : g.k === 'free' ? 'pour l\'imprévu ou l\'épargne'
    : g.items.length ? g.items.slice(0, 3).map(x => esc(x.label)).join(', ') + (g.items.length > 3 ? '…' : '') : g.k === 'rest' ? 'une fois tout payé' : g.k === 'short' ? 'les sorties dépassent les rentrées' : '';
  const row = g => { const p = fxPct(F, g.a), dot = g.k === 'free' ? '<i class="fx-dot fx-free"></i>' : `<i class="fx-dot" style="background:${FX[fxF(g)][2]}"></i>`;
    return `<button class="fx-row" data-a="fxPick" data-v="${esc(g.k)}">${dot}<span class="grow">${esc(fxName(g))}<span class="sub">${sub(g)}</span></span><span class="amt">${blE(g.a)}${p != null && g.k !== 'short' ? `<small>${p} %</small>` : ''}</span></button>`; };
  return `<section class="bl-sec"><div class="bl-h">Où il va</div>${F.use.map(row).join('')}</section><section class="bl-sec"><div class="bl-h">D'où il vient</div>${F.src.map(row).join('')}</section>`;
}
function fluxView() {
  const F = fluxData(), back = '<button class="link" data-a="fluxBack" style="align-self:flex-start">‹ Chaque mois</button><div class="bl-nav"><span>Cash flow</span></div>';
  const seg = `<div class="segs fx-seg" role="tablist">${FX_MODES.map(([m, l]) => `<button class="seg${F.mode === m ? ' on' : ''}" data-a="fxMode" data-v="${m}" aria-pressed="${F.mode === m}">${l}</button>`).join('')}</div>`;
  if (!F.tin) return `<main class="page" style="gap:0">${back}${seg}<p class="bl-lede" style="margin-top:14px">Rien ne rentre ni ne sort sur cette période. Ajoutez votre paie et ce qui revient chaque mois : l'app vous montrera où va l'argent.</p></main>`;
  const sel = ui.fxSel && F.src.concat(F.use).some(g => g.k === ui.fxSel) ? ui.fxSel : '', anim = ui.fxAnim; ui.fxAnim = false;
  const foot = F.mode === 'type' ? 'Un mois ordinaire, sans rien qui bouge : la paie habituelle, les opérations de Chaque mois en cours ramenées au mois (une trimestrielle pour un tiers) et votre budget de chaque jour actuel. Ni voyages, ni opérations exceptionnelles : le libre est là pour eux, ou pour l\'épargne.'
    : 'Calculé avec les montants du reste à vivre : opérations de Chaque mois, opérations exceptionnelles, voyages, paies et votre budget de chaque jour. Les sommes à recevoir n\'y sont qu\'une fois arrivées.';
  return `<main class="page" style="gap:0">${back}
<section class="bl-hero" style="padding-bottom:8px">${seg}<div class="ab-big"><span class="num bl-big">${blE(fxBase(F))}</span><span>${FX_WORD[F.mode]}</span></div><p class="bl-lede">${fluxLede(F)}</p><div class="bl-sub">${fluxWhen(F)}</div></section>
<div class="fx-chart${anim ? ' anim' : ''}">${fluxSVG(F, fluxLayout(F, FX_BIG), sel)}</div>
<div class="bl-sub fx-hint">${sel ? '' : 'Touchez une couleur pour l\'isoler.'}</div>
${sel ? fluxDetail(F, sel) : fluxLegend(F)}
<div class="fx-act"><button class="btn pri" data-a="fluxShare">Partager l'image</button></div>
<div class="bl-sub" style="padding:10px 0 24px">${foot}</div></main>`;
}
/* entrée, en tête de Réglages › Chaque mois : le mois type en petit diagramme, familles regroupées */
function fluxCard() {
  if (!featOn('flux')) return ''; const F = fluxData('type'); if (!F.tin || fxBase(F) <= 0) return '';
  const fr = F.use.find(g => g.k === 'free'), sh = F.src.find(g => g.k === 'short');
  const sub = fr ? blE(fr.a) + ' libres' : sh ? blE(sh.a) + ' de plus que la paie' : '';
  return `<button class="dt-card fx-card" data-a="fluxGo"><span class="grow"><span class="dt-k">Cash flow</span><strong>Où va l'argent</strong><span class="sub">${blE(fxBase(F))} par mois${sub ? ' · ' + sub : ''}</span></span>${fluxSVG(fluxFold(F), fluxLayout(fluxFold(F), FX_MINI), '', true)}<span class="mut" aria-hidden="true">›</span></button>`;
}

/* L'image à partager : le même tracé sur un canvas, à 1080 px de large, avec la période et le total. Montants masqués si l'app les masque. */
async function fluxImage(F) {
  try { await Promise.all(['400 30px Archivo', '650 30px Archivo', '750 30px Archivo'].map(f => document.fonts.load(f))); } catch (e) {}
  const cv = document.createElement('canvas'), c = cv.getContext('2d'), font = (w, px, cond) => { c.font = `${w} ${px}px Archivo, sans-serif`; try { c.fontStretch = cond ? 'condensed' : 'normal'; } catch (e) {} };
  /* la période, sur autant de lignes qu'il faut */
  const W = 1080, pad = 64, when = []; font(400, 30); fluxWhen(F).split(' ').forEach(w => { const l = when.length ? when[when.length - 1] + ' ' + w : w; if (when.length && c.measureText(l).width <= W - 2 * pad) when[when.length - 1] = l; else when.push(w); });
  const L = fluxLayout(F, FX_BIG), s = (W - 2 * pad) / L.W, head = 330 + 40 * (when.length - 1), foot = 110, H = Math.round(head + L.H * s + foot);
  cv.width = W; cv.height = H;
  c.fillStyle = '#FDFDFC'; c.fillRect(0, 0, W, H);
  font(650, 26); c.fillStyle = '#8A8D96'; c.fillText('CASH FLOW', pad, pad + 20);
  font(750, 120, true); c.fillStyle = '#101114'; c.fillText(blE(fxBase(F)), pad, pad + 150);
  const tw = c.measureText(blE(fxBase(F))).width; font(400, 36); c.fillStyle = '#575A63'; c.fillText(FX_WORD[F.mode], pad + tw + 20, pad + 150);
  font(400, 30); c.fillStyle = '#575A63'; when.forEach((l, j) => c.fillText(l, pad, pad + 210 + 40 * j));
  c.save(); c.translate(pad, head); c.scale(s, s);
  const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`, o = L.o;
  L.links.forEach(l => { const [x0, a0, b0, x1, a1, b1] = l.pts, m = (x0 + x1) / 2; c.beginPath(); c.moveTo(x0, a0); c.bezierCurveTo(m, a0, m, a1, x1, a1); c.lineTo(x1, b1); c.bezierCurveTo(m, b1, m, b0, x0, b0); c.closePath();
    if (l.k === 'free') { c.fillStyle = rgba(FX.free[2], .05); c.fill(); c.setLineDash([3, 2.5]); c.lineWidth = .7; c.strokeStyle = rgba(FX.free[2], .6); c.stroke(); c.setLineDash([]); }
    else { c.fillStyle = rgba(FX[l.f][2], l.side === 'src' ? .16 : .24); c.fill(); c.lineWidth = .5; c.strokeStyle = '#FDFDFC'; c.stroke(); } });
  L.nodes.forEach(n => { if (n.k === 'free') { c.setLineDash([2, 1.6]); c.lineWidth = .7; c.strokeStyle = FX.free[2]; c.strokeRect(n.x + .35, n.y + .35, o.nw - .7, Math.max(0, n.h - .7)); c.setLineDash([]); } else { c.fillStyle = FX[n.f][2]; c.fillRect(n.x, n.y, o.nw, n.h); } });
  c.fillStyle = '#101114'; c.fillRect(o.cx, L.cy, o.cw, L.fy - L.cy);
  if (L.cy + L.hc - L.fy > .5) { c.setLineDash([3, 2.5]); c.lineWidth = .8; c.strokeStyle = 'rgba(16,17,20,.55)'; c.strokeRect(o.cx + .4, L.fy + .4, o.cw - .8, L.cy + L.hc - L.fy - .8); c.setLineDash([]); }
  c.textAlign = 'center'; font(650, 10); c.fillStyle = '#8A8D96'; c.fillText('RENTRÉES', o.cx + o.cw / 2, L.cy - 16); font(700, 12.5); c.fillStyle = '#101114'; c.fillText(blE(fxBase(F)), o.cx + o.cw / 2, L.cy - 4);
  L.nodes.forEach(n => { const left = n.side === 'src', x = left ? n.x - 6 : n.x + o.nw + 6, p = fxPct(F, n.a), Y = fxLabY(n), yv = Y[Y.length - 1]; c.textAlign = left ? 'right' : 'left';
    font(400, 10.5); c.fillStyle = '#575A63'; n.lines.forEach((t, j) => c.fillText(t, x, Y[j])); font(700, 12.5); c.fillStyle = '#101114'; const v = blE(n.a); c.fillText(v, x, yv);
    if (!left && p != null) { const vw = c.measureText(v).width; font(500, 12.5); c.fillStyle = '#8A8D96'; c.fillText(' · ' + p + ' %', x + vw, yv); } });
  c.restore(); c.textAlign = 'left'; font(400, 24); c.fillStyle = '#8A8D96'; c.fillText('Solde · calculé sur le téléphone, le ' + dmy(T()), pad, H - 48);
  return cv.toDataURL('image/png');
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  fluxGo: () => { ui.view = 'flux'; ui.tab = 'home'; ui.sheet = null; ui.fxSel = ''; ui.fxAnim = true; window.scrollTo(0, 0); },
  fluxBack: () => { ui.view = null; ui.tab = 'settings'; ui.sub = 'monthly'; window.scrollTo(0, 0); },
  fxMode: v => { if (FX_MODES.some(([m]) => m === v) && (ui.fxMode || 'type') !== v) { ui.fxMode = v; ui.fxSel = ''; ui.fxAnim = true; } },
  fxPick: v => { ui.fxSel = v && ui.fxSel !== v ? v : ''; },
  fluxShare: () => {
    const F = fluxData(), name = 'solde-cash-flow-' + E.iso(T()) + '.png';
    fluxImage(F).then(url => {
      if (BR && BR.shareImage) { try { BR.shareImage(name, url.split(',')[1]); ui.flash = 'Image enregistrée dans Images › Solde'; } catch (e) { ui.flash = 'Partage impossible.'; } }
      else { const a = document.createElement('a'); a.href = url; a.download = name; a.click(); ui.flash = 'Image téléchargée'; }
      render();
    }, () => { ui.flash = 'Image impossible à créer.'; render(); });
    return true;
  }
});
/* Solde · mettre de côté : dans la zone bleue de l'accueil, ce qui peut partir sur un livret aujourd'hui, une fois, et la courbe jusqu'au
   point bas avant et après le virement. Les versements programmés (epargne/programme.js, réglés dans Réglages › Épargne programmée) sont
   déjà dans la courbe prévue : ce montant vient en plus, et la place du livret les compte. ± 50 € pour choisir, un verdict d'un mot, trois profils (prudent, équilibré, ambitieux), un toucher pour virer.
   Dépend de : E.aside, E.asideVerdict (calc/epargne.js), E.progPlans, E.progOcc (calc/programme.js), hSpread, hSleep, realPace (calc/history.js), E.matelas, bestLivret (epargne/projets.js),
   dtLiv, dtRate (epargne/dort.js), blE (solde/bilan.js), le virement (patrimoine/virements.js).
   Règles : le calcul fait foi, l'utilisateur choisit au plus d'un toucher ; rien quand la saisie est ancienne ou l'historique trop court ;
   « Pas ce mois » tait la carte jusqu'à la paie suivante (S.wakeNo, partagé avec « L'argent qui dort »). Fonction optionnelle « aside ». */
const AD_PROF = [['prudent', 'Prudent', 'Le matelas reste sur le compte, même si vous dépensez nettement plus que prévu.'], ['equi', 'Équilibré', 'La moitié du matelas reste, avec une dérive raisonnable.'], ['ambi', 'Ambitieux', 'Jusqu\'à presque 0 € au point bas : seule votre dérive habituelle est gardée.']];
/* le calcul et le livret. null : rien du tout (option coupée, montants masqués, aucun compte) ; { mini } : une ligne qui dit pourquoi
   la carte n'est pas là, et la ramène d'un toucher quand c'est possible ; sinon la carte, même à 0 € (un profil trop strict ne la cache pas). */
function asideData() {
  if (!featOn('aside') || S.settings.hidden) return null;
  const t = T(), lp = E.lastPay(S, t), from = S.banks.filter(b => !isWallet(b) && E.counted(b)).sort((a, b) => b.balance - a.balance)[0] || null; if (!from) return null;
  if (!(S.savings || []).length) return { mini: { txt: 'Ajoutez un livret pour y mettre de côté', a: 'tab', v: 'savings' } };
  if ((S.wakeNo || {})[lp]) return { mini: { txt: 'Masqué jusqu\'à la paie · Afficher', a: 'asideShow', v: lp } };
  const sl = hSleep(3), mat = S.settings.mat != null ? S.settings.mat : sl ? E.matelas(sl.shock) : 10000, pace = realPace();
  const o = { sp: hSpread(), mat, prof: S.settings.asideP || 'equi', pace: pace ? pace.v : null, n: (S.log || []).filter(l => !l.err && l.after != null && l.i > t - 90).length };
  const A0 = E.aside(S, t, o);
  if (A0.why === 'stale') return { mini: { txt: `Soldes saisis il y a ${days(t - S.anchor)} : mettez-les à jour pour le calculer`, a: 'openUpdate', v: '' } };
  if (A0.why) return { mini: { txt: `Encore ${3 - o.n} mise${3 - o.n > 1 ? 's' : ''} à jour avant un calcul fiable` } };
  const b0 = bestLivret(Math.max(A0.amt, 5000)), acc = b0 ? S.savings.find(a => a.id === b0.id) : null;
  if (!acc) return { mini: { txt: 'Vos livrets à plafond sont pleins', a: 'tab', v: 'savings' } };
  /* versements programmés vers ce livret d'ici la fin de l'horizon : leur place est déjà prise */
  const prog = E.progOcc(S, t, t, A0.to).filter(o => o.state === 'due' || o.state === 'next'), best = Object.assign({}, b0, { room: b0.room === Infinity ? Infinity : Math.max(0, b0.room - prog.filter(o => o.dest === b0.id).reduce((s, o) => s + o.a, 0)) });
  const A = E.aside(S, t, Object.assign({}, o, { room: best.room }));
  const max = Math.max(5000, Math.min(Math.floor((A.hard + 5000) / 5000) * 5000, best.room === Infinity ? Infinity : Math.floor(best.room / 5000) * 5000));
  const x = ui.asideAmt != null ? Math.max(0, Math.min(max, ui.asideAmt)) : A.amt;
  /* à 0 €, le profil le plus proche qui propose quelque chose */
  const alt = A.amt ? null : AD_PROF.map(p => p[0]).filter(k => k !== A.prof).map(k => ({ k, a: E.aside(S, t, Object.assign({}, o, { prof: k, room: best.room })).amt })).find(z => z.a > 0) || null;
  if (!A.amt && !alt && ui.asideAmt == null) return { mini: { txt: 'Compte trop juste ce cycle : rien à mettre de côté' } };
  return { A, x, max, best, acc, from, lp, mat, alt, qs: E.qStart(t), prog: prog.filter(o => o.i <= A.pay) };
}
/* la courbe : prévu (plein), après virement (tirets), « si ça dérape » (bande), le plancher du profil (hachures) */
function adChart(D) {
  const A = D.A, x = D.x, end = A.lowI < A.pay ? A.pay - 1 : A.lowI, P = A.pts.filter(p => p.i <= end), W = 320, H = 118;
  const top = Math.max(...P.map(p => p.v)) * 1.06 || 1, X = i => ((i - A.from) / Math.max(1, end + 1 - A.from) * W).toFixed(1), Y = v => (H - 2 - Math.max(0, Math.min(top, v)) / top * (H - 8)).toFixed(1);
  const step = f => P.map((p, k) => (k ? 'H' + X(p.i) + 'V' : 'M' + X(p.i) + ' ') + Y(f(p))).join('') + 'H' + W;
  const back = P.slice().reverse().map((p, k) => 'V' + Y(p.w - x) + 'H' + (k < P.length - 1 ? X(p.i) : X(P[0].i))).join('');
  const lw = P.find(p => p.i === A.lowI) || P[P.length - 1];
  return `<div class="ad-ch"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Solde prévu jusqu'au ${dm(end)}, avant et après un virement de ${blE(x)}">
<defs><pattern id="ad-h" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1.3" height="5" fill="#fff" fill-opacity=".55"/></pattern></defs>
${A.floor > 0 ? `<rect x="0" y="${Y(A.floor)}" width="${W}" height="${(H - 2 - Y(A.floor)).toFixed(1)}" fill="url(#ad-h)"/>` : ''}<line x1="0" x2="${W}" y1="${H - 2}" y2="${H - 2}" stroke="#fff" stroke-opacity=".5" vector-effect="non-scaling-stroke"/>
${A.pay <= end ? `<line x1="${X(A.pay)}" x2="${X(A.pay)}" y1="0" y2="${H - 2}" stroke="#fff" stroke-opacity=".45" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/>` : ''}<path d="${step(p => p.v - x)}${back}Z" fill="#fff" fill-opacity=".16"/>
<path d="${step(p => p.v)}" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
${x > 0 ? `<path d="${step(p => p.v - x)}" fill="none" stroke="#fff" stroke-width="1.8" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/>` : ''}</svg>
<i class="ad-pt" style="left:${(X(lw.i) / W * 100).toFixed(2)}%;top:${Y(lw.w - x)}px"></i>${A.floor > 0 ? `<span class="ad-fl" style="top:${(Number(Y(A.floor)) - 15).toFixed(1)}px">à garder · ${blE(A.floor)}</span>` : ''}${A.pay <= end ? `<span class="ad-pay" style="left:clamp(42px,${(X(A.pay) / W * 100).toFixed(2)}%,calc(100% - 42px))">paie · ${dm(A.pay)}</span>` : ''}</div>
<div class="ad-x"><span>Aujourd'hui</span><span>${dm(lw.i)} · au plus bas</span></div>`;
}
function asideHTML() {
  const D = asideData(); if (!D) return '';
  if (D.mini) { const m = D.mini, tag = m.a ? 'button' : 'div'; return `<${tag} class="ad ad-mini"${m.a ? ` data-a="${m.a}" data-v="${m.v}"` : ''}><span class="grow"><span class="mut">Mettre de côté</span><span class="ad-mt">${m.txt}</span></span>${m.a ? '<span aria-hidden="true">›</span>' : ''}</${tag}>`; }
  const A = D.A, x = D.x, v = E.asideVerdict(A, x), lw = A.pts.find(p => p.i === A.lowI), worst = lw.w - x, neg = A.pts.find(p => p.v - x < 0);
  const pl = k => AD_PROF.find(p => p[0] === k)[1];
  const verd = !A.amt && !x ? `Rien sans risque en ${pl(A.prof)}${D.alt ? ` · ${pl(D.alt.k)} : ${blE(D.alt.a)}` : ''}` : !x ? 'Rien de mis de côté' : v === 'ok' ? `Dans la marge · au pire ${blE(worst)} le ${dm(lw.i)}` : v === 'juste' ? `Juste · si ça dérape, ${worst < A.floor ? (A.floor ? 'sous le minimum à garder' : 'découvert possible') : 'peu de marge'}` : `Trop · découvert prévu le ${dm(neg ? neg.i : lw.i)}`;
  const pr = AD_PROF.find(p => p[0] === A.prof);
  return `<section class="ad" aria-label="Mettre de côté">
<div class="ad-h"><span class="mut">Mettre de côté</span><span class="mut">vers ${esc(dtLiv(D.acc))} · ${dtRate(D.best.r)} %</span></div>
<div class="ad-amt"><button class="ad-pm" data-a="asideStep" data-v="-5000" aria-label="50 € de moins">−</button><span class="num">${blE(x)}</span><button class="ad-pm" data-a="asideStep" data-v="5000" aria-label="50 € de plus">+</button></div>
<div class="ad-v ${x ? v : 'nul'}" role="status">${verd}</div>
${adChart(D)}
<div class="ad-k"><span><i class="l"></i>prévu</span><span><i class="d"></i>après virement</span><span><i class="b"></i>si ça dérape</span></div>
<div class="segs ad-p">${AD_PROF.map(([k, l]) => `<button class="seg${A.prof === k ? ' on' : ''}" data-a="asideProf" data-v="${k}" aria-pressed="${A.prof === k}">${l}</button>`).join('')}</div>
<div class="mut ad-s">${pr[2]}${A.conf === 'low' ? ' Estimation prudente : encore peu d\'historique, montant réduit de moitié.' : ''}</div>
<div class="mut ad-s">${blDot(`Virez d'ici le ${dm(D.qs - 1)} : intérêts dès le ${dm(D.qs)}`)}</div>
${D.prog.length ? `<div class="mut ad-s">${blDot(`Déjà programmés d'ici la paie, et comptés : ${D.prog.map(o => blE(o.a) + ' vers ' + esc(pgName(o.dest)) + ' le ' + dm(o.i)).join(', ')}`)}</div>` : ''}
<div class="ad-b"><button class="btn pri" data-a="asideGo"${x ? '' : ' aria-disabled="true"'}>Préparer le virement</button><button class="link" data-a="asideNo" data-v="${D.lp}">Pas ce mois</button></div>
${featOn('prog') ? `<button class="link ad-pg" data-a="progNew" data-k="${esc(D.acc.id)}">Chaque mois plutôt ? Programmer un versement ›</button>` : ''}
</section>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  asideStep: v => { const D = asideData(); if (!D) return; ui.asideAmt = Math.max(0, Math.min(D.max, D.x + Number(v))); },
  asideProf: v => { S.settings.asideP = AD_PROF.some(p => p[0] === v) ? v : 'equi'; ui.asideAmt = null; save(); },
  asideGo: () => { const D = asideData(); if (!D || !D.x) return; ui.form = Object.assign(nf(), { from: 'cc:' + D.from.id, to: 's:' + D.acc.id, amount: plain(D.x), date: E.iso(T()), lab: 'Mis de côté', rule: false, seen: false, wake: true, wr: D.best.r }); ui.asideAmt = null; ui.sheet = 'move'; },
  asideShow: v => { const w = Object.assign({}, S.wakeNo); delete w[v]; S.wakeNo = w; ui.asideAmt = null; save(); },
  asideNo: v => { S.wakeNo = Object.assign({}, S.wakeNo, { [v]: true }); ui.asideAmt = null; save(); }
});
/* Solde · ticket du dimanche : la semaine résumée façon ticket de caisse.
   Dépend de : E.ops, weekStat, E.summary. */
function isoWeek(i) { const d = new Date(i * 864e5), w = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - w + 3); const f = new Date(Date.UTC(d.getUTCFullYear(), 0, 4)); return 1 + Math.round(((d - f) / 864e5 - 3 + (f.getUTCDay() + 6) % 7) / 7); }
function recap() {
  const t = T(), we = t - (t + 4) % 7, ws = we - 6, s = E.summary(S, t), wk = isoWeek(we);
  const past = E.ops(S, ws - 1, we, true), spend = past.filter(e => e.kind === 'exceptionnel' && e.amount < 0), fixed = past.filter(e => e.kind !== 'exceptionnel');
  const next = E.ops(S, we, we + 7).filter(e => e.kind !== 'exceptionnel' || e.i > t);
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
  if (h1 && h1.i >= ws) sec.push(cap('SOLDES SAISIS') + (h0 ? L('le ' + dm(h0.i), money(h0.v)) : '') + L('le ' + dm(h1.i), money(h1.v), true) + (h0 ? L('écart', `<span style="color:${h1.v >= h0.v ? '#0F7A36' : '#C8261B'}">${signed(h1.v - h0.v)}</span>`) : ''));
  const ref = S.daily.on ? S.daily.amount : 1300, diff = s.perDay === null ? null : s.perDay - ref;
  sec.push(L('RESTE À VIVRE', money(s.rav), true) + L('jusqu’à la paie', days(s.pay.i - s.today)) + L('soit par jour', s.perDay === null ? 'paie demain' : money(s.perDay))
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
/* Historique · statistiques : par semaine, dépense réelle par jour, rythme réel, bilan par mois.
   Dépend de : hChain, weekStat, hActSplit (calc/history.js), E.summary. */
/* Historique : 8 dernières semaines */
function weeksBlock(CH) {
  const t = T(), mon = weekMon(t), W = []; for (let k = 7; k >= 0; k--) { const x = weekStat(mon - 7 * k, CH); if (x.n) W.push(x); }
  if (W.length < 2) return ''; const done = W.filter(x => x.a < mon), inM = done.filter(x => x.ord > 1000).length, inD = done.filter(x => x.ord < -1000).length, cum = done.slice(-4).reduce((s2, x) => s2 + x.ord, 0);
  const best = done.slice().sort((x, y) => y.ord - x.ord)[0], worst = done.slice().sort((x, y) => x.ord - y.ord)[0];
  const I = CH.filter(c => c.tot != null && !c.l.rec), nP = I.filter(c => Math.abs(c.ord) <= 1000).length, nD = I.filter(c => c.ord < -1000).length, nM = I.length - nP - nD, pc = v => I.length ? Math.round(v / I.length * 100) : 0;
  const card2 = (l, v, sub, cl) => `<div class="hs"><div class="mut" style="font-size:12px">${l}</div><div class="hs-v ${cl || ''}" style="font-size:22px">${v}</div><div class="sub">${sub}</div></div>`;
  return `<div style="margin-top:14px"><div class="mut" style="font-size:12.5px;margin-bottom:6px">Par semaine</div>
${done.length ? `<div class="hs-grid">${card2('Semaines en marge', inM + ' / ' + done.length, inD ? inD + ' en dépassement' : 'aucune en dépassement', inM >= inD ? 'up' : 'down')}${card2('Écart des 4 dernières', signed(cum), ecartWord(cum) + ' au total', Math.abs(cum) <= 1000 ? '' : tone(cum))}${best && best.ord > 1000 ? card2('Meilleure semaine', signed(best.ord), 'du ' + dm(best.a), 'up') : ''}${worst && worst.ord < -1000 ? card2('Semaine la plus chargée', signed(worst.ord), 'du ' + dm(worst.a), 'down') : ''}</div>` : ''}
${I.length >= 3 ? `<div style="margin-top:10px"><div class="mut" style="font-size:12px;margin-bottom:4px">Vos saisies</div><div class="ep-bar" role="img" aria-label="${pc(nP)} % dans le prévu, ${pc(nD)} % en dépassement, ${pc(nM)} % en marge" style="display:flex;height:10px;border-radius:5px;overflow:hidden;gap:2px"><span style="flex:${nP || 0};background:rgba(15,122,54,.7)"></span><span style="flex:${nD || 0};background:rgba(200,38,27,.8)"></span><span style="flex:${nM || 0};background:rgba(34,54,217,.8)"></span></div><div class="sub" style="margin-top:4px">${pc(nP)} % dans le prévu · ${pc(nD)} % en dépassement · ${pc(nM)} % en marge</div></div>` : ''}
<div class="hm-row hm-h" style="margin-top:8px"><span>Semaine</span><span>Dépensé</span><span>Écart</span><span>Prévu</span></div>${W.slice().reverse().map(x => `<div class="hm-row" role="button" tabindex="0" data-a="weekOpen" data-v="${x.a}" style="cursor:pointer"><span>du ${dm(x.a)}${x.a === mon ? '<small>en cours</small>' : weekSet(x.a) ? '<small>' + money(weekSet(x.a).a) + '/jour</small>' : ''}</span><span>${money(x.spent)}</span><span class="${Math.abs(x.ord) <= 1000 ? '' : tone(x.ord)}">${signed(x.ord)}<small>${ecartWord(x.ord)}</small></span><span>${money(x.prev)}</span></div>`).join('')}
<div class="sub" style="margin-top:4px">Dépensé : votre quotidien réel, hors opérations prévues et dépenses exceptionnelles. Prévu : le quotidien attendu sur la partie de la semaine couverte par vos saisies.</div></div>`;
}
/* Statistiques avancées : dépense réelle par jour, sa tendance semaine par semaine, bilan par mois, projection à la paie */
function hStatsAdv(V) {
  const t = T(), len = hActLen(), I = V.filter(c => c.tot != null && c.H > 0); if (I.length < 2) return '';
  const rate = hRate;
  const dly = S.daily.on ? S.daily.amount : 0, r30 = rate(I, t - 29, t), r30p = rate(I, t - 59, t - 30);
  /* rentrées probables des 30 derniers jours : écartées de la dépense réelle (hRise), on le dit */
  const nRise = I.filter(c => c.l.i >= t - 29 && hRise(c)).length;
  /* semaine par semaine (12 dernières) */
  const mon = t - (t + 3) % 7, W = []; for (let w = 11; w >= 0; w--) { const a = mon - 7 * w, x = rate(I, a, a + 6); if (x) W.push({ t: a, v: x.v / 100, b: dly / 100 }); }
  const vals = W.map(w => w.v), mean = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0, sd = vals.length > 1 ? Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / (vals.length - 1)) : null, cv = sd != null && mean ? sd / mean : null;
  /* par mois */
  const M = {}; I.forEach(c => { const p = E.parts(c.l.i), k = p.y * 12 + p.m, m = M[k] = M[k] || { y: p.y, m: p.m, ord: 0, exc: 0, n: 0 }; m.ord += c.ord; m.exc += c.exc || 0; if (!c.l.rec) m.n++; else m.nr = (m.nr || 0) + 1; });
  const months = Object.keys(M).map(Number).sort((a, b) => b - a).slice(0, 6).map(k => { const m = M[k], a = E.monthDay(m.y, m.m, 1), b = E.monthDay(m.m === 11 ? m.y + 1 : m.y, (m.m + 1) % 12, 1) - 1; return Object.assign({ r: rate(I, a, b) }, m); });
  /* projection à la paie au rythme réel */
  const s = E.summary(S, t), proj = r30 && dly && s.days > 0 ? Math.round(s.rav - (r30.v - dly) * s.days) : null;
  const card = (l, v, sub, cls) => `<div class="hs"><div class="mut" style="font-size:12px">${l}</div><div class="num ${cls || ''}" style="font-size:26px;margin-top:2px">${v}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
  const tr = r30 && r30p ? r30.v - r30p.v : null;
  return `<section><h2>Statistiques</h2>
<div class="hs-grid">${card('Dépense réelle par jour', r30 ? fmt(Math.round(r30.v / 10) * 10) : '–', (r30 ? '30 derniers jours · prévu ' + fmt(dly) : 'pas assez de saisies sur 30 jours') + (nRise ? ' · ' + nRise + ' rentrée' + (nRise > 1 ? 's' : '') + ' non prévue' + (nRise > 1 ? 's' : '') + ' écartée' + (nRise > 1 ? 's' : '') : ''), r30 && dly ? (r30.v > dly + 100 ? 'down' : r30.v < dly - 100 ? 'up' : '') : '')}${card('Tendance', tr == null ? '–' : (tr > 0 ? '+' : '−') + fmt(Math.abs(Math.round(tr / 10) * 10)), tr == null ? 'il faut 2 mois de saisies' : 'par jour, contre les 30 jours d\'avant', tr == null ? '' : tr > 100 ? 'down' : tr < -100 ? 'up' : '')}${card('Régularité', cv == null ? '–' : cv < .2 ? 'Stable' : cv < .45 ? 'Variable' : 'Très variable', cv == null ? 'il faut 2 semaines' : 'd\'une semaine à l\'autre (écart type ' + fmt(Math.round(sd * 100)) + ')')}${card('Exceptionnels', fmt(I.filter(c => c.l.i >= t - 29).reduce((a, c) => a + (c.exc || 0), 0)), 'sur 30 jours, hors calcul')}</div>
${(() => { const P = realPace(); if (!P) return ''; const ok = Math.abs(P.d) < 500; return `<div class="hs pace-card" id="h-pace" style="margin-top:8px;display:flex;flex-direction:column;gap:6px"><div class="mut" style="font-size:12px">À votre rythme réel</div><div style="font-size:15px;line-height:1.4">En dépensant ${fmt(P.v)} par jour comme ces 30 derniers jours, il vous resterait <strong class="${ok ? '' : tone(P.d)}">${money(P.proj)}</strong> la veille de la paie du ${dm(P.pay)}${ok ? ' : vous êtes dans le rythme prévu.' : `, ${P.d < 0 ? 'soit ' + money(-P.d) + ' de moins' : 'soit ' + money(P.d) + ' de plus'} que les ${money(P.rav)} prévus.`}</div>${P.sug !== P.dly ? `<button class="btn" data-a="useDailyEst" data-v="${P.sug}" style="align-self:flex-start">Prévoir ${fmt(P.sug)} par jour</button>` : ''}</div>`; })()}
${W.length > 1 ? `<div style="margin-top:14px"><div class="mut" style="font-size:12.5px">Dépense réelle par jour, semaine par semaine</div>${scrubChart('hweek', W, { H: 120, label: 'Dépense réelle par jour, par semaine', bl: 'prévu', up: false })}</div>` : ''}
${months.length ? `<div style="margin-top:14px"><div class="mut" style="font-size:12.5px;margin-bottom:2px">Par mois</div><div class="hm-row hm-h"><span>Mois</span><span>Réel / jour</span><span>Écarts</span><span>Saisies</span></div>${months.map(m => `<div class="hm-row"><span>${MOIS_L ? MOIS_L[m.m] : MOIS[m.m]} ${String(m.y).slice(2)}</span><span>${m.r ? fmt(Math.round(m.r.v / 10) * 10) : '–'}</span><span class="${Math.abs(m.ord) <= 1000 ? '' : tone(m.ord)}">${signed(m.ord)}${m.exc ? `<small> +${fmt(m.exc)} exc.</small>` : ''}</span><span>${m.n || (m.nr ? 'relevés' : 0)}</span></div>`).join('')}</div>` : ''}
${weeksBlock(hChain())}
</section>`;
}
/* Historique · détail d'une saisie : calcul de l'écart, virements internes probables, ponctualité, note et dépense exceptionnelle.
   Dépend de : hChain (calc/history.js), inspection.
   Règle : écart = variation réelle − opérations passées − quotidien attendu. */
function hSpark(P, col) {
  if (P.length < 2) return '<span class="mut" style="font-size:12px">une seule lecture</span>';
  const W = 120, H = 30, vs = P.map(p => p.v), mn = Math.min(...vs), mx = Math.max(...vs) || 1, Y = v => H - 3 - (mx === mn ? .5 : (v - mn) / (mx - mn)) * (H - 6), X = k => k / (P.length - 1) * W;
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true" style="display:block"><path d="${P.map((p, k) => (k ? 'L' : 'M') + X(k).toFixed(1) + ' ' + Y(p.v).toFixed(1)).join('')}" fill="none" stroke="${col}" stroke-width="1.8" stroke-linejoin="round"/><circle cx="${W}" cy="${Y(vs[vs.length - 1]).toFixed(1)}" r="2.6" fill="${col}"/></svg>`;
}
const hHm = l => l.at > 1e11 ? new Date(l.at).getHours() + ' h ' + String(new Date(l.at).getMinutes()).padStart(2, '0') : '';
const hHours = H => H >= hActLen() * 2 ? num(H / hActLen(), 1).replace(',0', '') + ' journées actives' : (() => { let h = Math.floor(H), m = Math.round((H - h) * 60); if (m === 60) { h++; m = 0; } return h + ' h ' + String(m).padStart(2, '0') + ' actives'; })();
const PEN = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>';
function hDetail(c) {
  const l = c.l, tr = hTransfers(l), edit = `<button class="ed-btn" data-a="histEdit" data-v="${c.k}" aria-label="Modifier : note, dépense exceptionnelle, erreur de saisie">${PEN}<span>Modifier</span></button>`;
  const banks = (l.banks || []).length ? `<div>${l.banks.map(b => `<div class="row" style="min-height:32px;font-size:13.5px"><span class="grow" style="display:flex;align-items:center;gap:8px">${bankBadge(b.name, 20)}${esc(b.name)}</span>${b.same ? `<span class="mut">${money(b.after)} · non saisi</span>` : `<span class="mut">${money(b.before)} → </span><span class="${tone(b.after - b.before)}" style="margin-left:4px">${money(b.after)}</span>`}</div>`).join('')}</div>` : '';
  const note = l.note ? `<div class="hl-note">« ${esc(l.note)} »</div>` : '';
  if (l.rec) return `<div class="hl-detail"><div class="sub" style="font-size:13px">Reconstitué depuis vos relevés : solde en fin de journée, calculé à rebours depuis votre première saisie.</div>${(l.ops || []).map(o => `<div class="row" style="min-height:30px;font-size:13.5px"><span class="grow">${esc(o.l)}<span class="sub">${esc(o.b)}${o.mv ? ' · virement entre vos comptes' : rbIsMonthly(Object.assign({ d: l.i }, o)) ? ' · opération mensuelle' : ''}</span></span><span class="${tone(o.a)}">${signed(o.a)}</span></div>`).join('')}${note}${banks}</div>`;
  if (c.gap) return `<div class="hl-detail"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><span class="sub" style="font-size:13px">Après un trou de ${c.gap} jours entre la fin des relevés et cette saisie : rien n'est comparé (variation ${signed(c.real)}).</span>${edit}</div>${note}${banks}</div>`;
  if (c.err || c.first) return `<div class="hl-detail"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><span class="sub" style="font-size:13px">${c.first ? 'Première saisie : point de départ, rien à comparer.' : 'Erreur de saisie : ignorée dans les calculs ; ses opérations validées comptent à la saisie suivante.'}</span>${edit}</div>${note}${banks}</div>`;
  const line = (lab, v, sub, strong) => `<div class="hl-calc${strong ? ' tot' : ''}"><span class="grow">${lab}${sub ? `<span class="sub">${sub}</span>` : ''}</span><span class="${strong ? tone(v) : ''}">${v ? signed(v) : '0,00 €'}</span></div>`;
  const lateNow = (l.late || []).map(s => hOp(s).l), oddNow = hOdd(hChain().filter(z => !z.err)).has(c.k) || (c.l.ok && Math.abs(c.ord) > 3000);
  return `<div class="hl-detail">
<div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><span class="mut" style="font-size:12.5px">Depuis la saisie du ${dm(c.prev.l.i)}${hHm(c.prev.l) ? ' à ' + hHm(c.prev.l) : ''}</span>${edit}</div>
<div class="hl-calc-box">
${line('Variation réelle', c.real, 'de ' + money(c.prev.l.after) + ' à ' + money(l.after))}
${line('Attendu · opérations passées', c.ops, c.pass.length ? c.pass.map(o => esc(o.l) + ' ' + signed(o.a)).join(' · ') : 'aucune')}
${line('Attendu · quotidien', c.daily, hHours(c.H) + ' × ' + (c.dlyVar ? 'le montant de chaque jour' : fmt(c.dly) + ' / jour'))}
${line((Math.abs(c.ord) <= 1000 ? 'Écart' : c.ord < 0 ? 'Dépassement' : 'Marge') + ' = réel − attendu', c.tot, Math.abs(c.ord) <= 1000 ? 'dans le prévu, à moins de 10 € près' : c.ord < 0 ? 'vous avez dépensé plus que prévu' : 'vous avez dépensé moins que prévu, ou reçu un peu plus', true)}
${c.exc ? line('dont dépense exceptionnelle', -c.exc, 'hors calcul de la dépense quotidienne') : ''}
</div>
${note}
${oddNow ? (l.ok ? `<div class="sub" style="display:flex;justify-content:space-between;align-items:center;gap:8px">Marqué comme normal.<button class="link" data-a="histOk" data-v="${c.k}" style="font-size:13px">Annuler</button></div>` : `<div class="odd-box"><span class="grow">Bien plus grand que vos écarts habituels. Rien à justifier.</span><span style="display:flex;flex-direction:column;gap:6px"><button class="btn" data-a="histOk" data-v="${c.k}" style="min-height:34px;font-size:13px">C'était normal</button>${c.ord < 0 ? `<button class="btn" data-a="histMove" data-v="${c.k}" style="min-height:34px;font-size:13px">C'était un virement</button>` : ''}</span></div>`) : ''}
${lateNow.length ? `<div class="sub">Pas encore passées : ${esc(lateNow.join(', '))}. Elles compteront à la saisie où elles passent.</div>` : ''}
${rvAsk(c)}${insOn() ? insBlock(c) : banks}${tr.map(t => `<div class="sub">Virement interne probable : ${money(t.v)} de ${esc(t.from)} vers ${esc(t.to)}, sans effet sur le calcul.</div>`).join('')}
</div>`;
}
function histEditSheet() {
  const f = ui.form, l = (S.log || [])[f.k]; if (!l) { ui.sheet = null; return ''; }
  return head('Saisie du ' + dm(l.i) + (hHm(l) ? ' à ' + hHm(l) : '')) + `<div class="mut">Solde saisi : ${money(l.after)}</div>
${field('Note', 'he-note', 'note', 'text', 'maxlength="80" placeholder="ex. carburant, cadeau, courses du mois"')}
<div><div class="mut">Dont dépense exceptionnelle</div>${amountBox('he-exc', f.exc, 'data-in="form" data-v="exc" aria-label="Dépense exceptionnelle"', 'slim')}<div class="sub">Une dépense hors habitudes (cadeau, réparation…). Elle reste visible dans l'historique mais n'apprend rien à votre dépense quotidienne${aiF('daily') ? ', ni à Claude Haiku' : ''}.</div></div>
<div><div class="mut" style="margin-bottom:6px">Cette saisie</div><div class="segs">${[['', 'Est correcte'], ['1', 'Était une erreur']].map(([v, t]) => `<button class="seg${(f.err ? '1' : '') === v ? ' on' : ''}" data-a="formSet" data-k="err" data-v="${v}" aria-pressed="${(f.err ? '1' : '') === v}">${t}</button>`).join('')}</div><div class="sub" style="margin-top:6px">Une erreur est ignorée dans les calculs ; ses opérations validées comptent à la saisie suivante.</div></div>
<button class="btn pri end" data-a="histEditSave">Enregistrer</button>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  histMove: v => { const l = (S.log || [])[+v]; if (!l) return; const c = hChain().find(x => x.k === +v), drop = (l.banks || []).slice().sort((a, b) => (a.after - a.before) - (b.after - b.before))[0], bk = drop ? (S.banks || []).find(b => b.name === drop.name) : (S.banks || [])[0]; ui.form = Object.assign(nf(), { mode: 'hist', from: bk ? 'cc:' + bk.id : '', to: '', amount: c ? plain(Math.round(Math.abs(c.ord) / 100) * 100) : '', lab: '', hi: l.i, ht: hTs(l) - 1 }); ui.sheet = 'move'; },
  histOk: v => { const l = (S.log || [])[+v]; if (!l) return; if (l.ok) delete l.ok; else l.ok = true; save(); },
  histEdit: v => { const l = (S.log || [])[+v]; if (!l) return; ui.form = Object.assign(nf(), { k: +v, note: l.note || '', exc: l.exc ? plain(l.exc) : '', err: !!l.err }); ui.sheet = 'histedit'; },
  histEditSave: () => { const f = ui.form, l = (S.log || [])[f.k]; if (!l) { ui.sheet = null; return; } const n = String(f.note || '').trim().slice(0, 80), x = Math.abs(parse(String(f.exc || '').trim() || '0') || 0); if (n) l.note = n; else delete l.note; if (x > 0) l.exc = x; else delete l.exc; delete l.ex; if (f.err) l.err = true; else delete l.err; save(); ui.sheet = null; ui.hsel = f.k; ui.flash = 'Saisie modifiée'; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  'histNote:': (el, k) => { const l = (S.log || [])[+k.slice(9)]; if (l) { const v = el.value.trim().slice(0, 80); if (v) l.note = v; else delete l.note; save(); } return render(); },
  'histExc:': (el, k) => { const l = (S.log || [])[+k.slice(8)]; if (l) { const v = parse(el.value.trim() || '0') || 0; if (v > 0) l.exc = Math.abs(v); else delete l.exc; delete l.ex; save(); } return render(); },
  'histErr:': (el, k) => { const l = (S.log || [])[+k.slice(8)]; if (l) { if (el.checked) l.err = true; else delete l.err; save(); } return render(); }
});
/* Historique des soldes · la page (Réglages › Historique) : périodes, courbe, bilan, jours, saisies, export CSV.
   Dépend de : hChain et la semaine (calc/history.js), détail, statistiques, inspection. */
function hRange() { if (ui.hr === '7d') ui.hr = '14d'; const r = ui.hr || '3m', t = T(); if (r === 'w') return E.weekMon(t); const d = { '3d': 2, '7d': 6, '14d': 13, '1m': 31, '3m': 92 }[r]; return d != null ? t - d : -1e9; }
function histPage() {
  const CH = hChain(); if (!CH.length) return '<div class="mut">Chaque fois que vous mettez vos soldes à jour, une ligne s\'ajoute ici : soldes, opérations passées et écart avec ce qui était prévu.</div>';
  const t = T(), r = ui.hr || '3m', from = hRange(), F = ui.hf || 'all', fb = ui.hfb || '', len = hActLen();
  const V = CH.filter(c => !c.err), Vr = V.filter(c => c.l.i >= from), I = Vr.filter(c => c.tot != null);
  const odd = hOdd(V), todo = I.filter(c => odd.has(c.k));
  /* par jour : somme des imprévus des intervalles qui se terminent ce jour-là */
  const DAY = {}; V.filter(c => c.tot != null && !c.l.rec).forEach(c => { const d = DAY[c.l.i] = DAY[c.l.i] || { ord: 0, tot: 0, n: 0, k: c.k }; d.ord += c.ord; d.tot += c.tot; d.n++; d.k = c.k; });
  const days = Object.keys(DAY).map(Number).sort((a, b) => a - b), daysR = days.filter(d => d >= from);
  const segs = `<div class="segs-wrap"><div class="segs segs-x" id="h-segs">${[['3d', '3 jours'], ['w', 'Cette semaine'], ['14d', '2 semaines'], ['1m', '1 mois'], ['3m', '3 mois'], ['all', 'Tout']].map(([k, l]) => `<button class="seg${r === k ? ' on' : ''}" data-a="histRange" data-v="${k}" aria-pressed="${r === k}">${l}</button>`).join('')}</div><span class="segs-more" aria-hidden="true">›</span></div>`;
  /* courbe : solde réel et solde prévu depuis le relevé précédent */
  const short = ['3d', 'w', '7d', '14d'].includes(r), iv = V.findIndex(c => c.l.i >= from), V0 = iv > 0 && short ? V.slice(iv - 1) : Vr;
  /* périodes longues : un point par jour (dernière saisie du jour, écart cumulé du jour) ; courtes : toutes les saisies */
  const Gd = []; V0.forEach(c => { const g = Gd[Gd.length - 1]; if (!short && g && g.c.l.i === c.l.i) { g.c = c; g.n++; if (c.tot != null) g.tot = (g.tot || 0) + c.tot; } else Gd.push({ c, n: 1, tot: c.tot }); });
  const Vc = Gd.map(g => g.c), P = Gd.map(g => ({ t: g.c.l.i, v: g.c.l.after / 100, b: (g.tot != null ? g.c.l.after - g.tot : g.c.l.after) / 100 }));
  /* en % : chaque point rapporté au solde attendu (option rel du graphe commun, E.relPct) ; la ligne 0 % est l'attendu */
  const pct = !!S.settings.histPct;
  const chart = P.length < 2 ? '<div class="mut" style="padding:12px 0">Il faut au moins deux mises à jour sur la période.</div>'
    : scrubChart('hist', P, { H: 160, label: pct ? 'Écart au solde attendu, en pourcentage' : 'Solde réel et solde attendu', bl: 'attendu', rel: pct });
  if (SC.hist && P.length > 1 && pct) { SC.hist.tip = (p, k) => { const c = Vc[k], g = Gd[k] && Gd[k].tot != null ? Gd[k].tot : 0; return `<strong>${(p.v > 0 ? '+' : p.v < 0 ? '−' : '') + num(Math.abs(p.v), 2)} %</strong> <span style="opacity:.75">${dm(p.t)}${c && hHm(c.l) ? ' · ' + hHm(c.l) : ''}</span><br><span style="opacity:.75">écart </span><span style="color:${g < -1000 ? '#FF9A8F' : g > 1000 ? '#9FB0FF' : '#C9CBD2'}">${signed(g)}</span><span style="opacity:.75"> sur ${fmt(Math.round(c ? c.l.after - g : 0))} attendus</span>`; }; SC.hist.onPick = k => { const c = Vc[k]; if (c) A.histPick(String(c.k)); }; }
  else if (SC.hist && P.length > 1) { SC.hist.tip = (p, k) => { const c = Vc[k], g = Gd[k] && Gd[k].tot != null ? Gd[k].tot : 0, nn = Gd[k] ? Gd[k].n : 1; return `<strong>${fmt(Math.round(p.v * 100))}</strong> <span style="opacity:.75">réel${nn > 1 ? ' · ×' + nn + ' saisies' : c && hHm(c.l) ? ' · ' + hHm(c.l) : ''}</span><br><span style="opacity:.75">${dm(p.t)} · attendu ${fmt(Math.round(p.b * 100))} · </span><span style="color:${g < -1000 ? '#FF9A8F' : g > 1000 ? '#9FB0FF' : '#C9CBD2'}">${signed(g)}</span>`; }; SC.hist.onPick = k => { const c = Vc[k]; if (c) A.histPick(String(c.k)); }; }
  /* bilan, par jour */
  const dv = daysR.map(d => DAY[d].ord), avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null, absA = avg(dv.map(Math.abs)), sA = avg(dv), within = dv.length ? dv.filter(v => Math.abs(v) <= 1000).length / dv.length * 100 : null;
  const l5 = dv.slice(-5).map(Math.abs), p5 = dv.slice(-10, -5).map(Math.abs), trend = l5.length >= 3 && p5.length >= 3 ? avg(l5) - avg(p5) : null;
  const upd = [...new Set(V.filter(c => !c.l.rec).map(c => c.l.i))], recent = V.filter(c => !c.l.rec && c.l.i > t - 28).length, since = upd.length ? t - upd[upd.length - 1] : null;
  let pause = 0; upd.filter(d => d >= from).forEach((d, k, a) => { if (k) pause = Math.max(pause, d - a[k - 1]); });
  const wk = i => Math.floor((i + 3) / 7), W = new Set(upd.map(wk)); let streak = 0, w = wk(t); if (!W.has(w)) w--; while (W.has(w)) { streak++; w--; }
  /* plus gros dépassement : seul un écart négatif est un vrai dépassement */
  const rec = I.filter(c => !c.l.rec && c.ord < 0).reduce((m, c) => !m || c.ord < m.ord ? c : m, null);
  const stat = (l, v, sub, cls) => `<div class="hs"><div class="mut" style="font-size:12px">${l}</div><div class="num ${cls || ''}" style="font-size:26px;margin-top:2px">${v}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
  const bilan = `<div class="hs-grid">${stat('Écart moyen', absA != null ? fmt(Math.round(absA)).replace(',00', '') : '–', sA == null ? 'par jour de saisie' : sA < -500 ? 'par jour, plutôt en dépassement' : sA > 500 ? 'par jour, plutôt en marge' : 'par jour, bien calé')}${stat('À 10 € près', within != null ? num(within, 0) + ' %' : '–', 'des jours de saisie')}${stat('Précision', trend == null ? '–' : trend < -300 ? 'En progrès' : trend > 300 ? 'En baisse' : 'Stable', trend == null ? 'il faut 6 jours de saisie' : '5 derniers jours contre 5 précédents', trend != null && trend < -300 ? 'up' : trend > 300 ? 'down' : '')}${stat('Rythme', num(recent / 4, 1).replace(',0', '') + ' / sem.', (streak > 1 ? 'série de ' + streak + ' semaines' : 'sur 4 semaines') + (pause > 6 ? ' · pause max ' + pause + ' j' : ''))}</div>
${rec && Math.abs(rec.ord) > 1000 ? `<button class="row" data-a="histPick" data-v="${rec.k}" style="min-height:48px"><span class="grow">Plus gros dépassement<span class="sub">le ${dm(rec.l.i)}${hHm(rec.l) ? ' à ' + hHm(rec.l) : ''}${rec.l.note ? ' · ' + esc(rec.l.note) : ''}</span></span><strong class="${tone(rec.ord)}">${signed(rec.ord)}</strong></button>` : ''}
${todo.length ? `<button class="row" data-a="histFilter" data-v="todo" style="min-height:52px"><span class="grow">${todo.length} écart${todo.length > 1 ? 's' : ''} inhabituel${todo.length > 1 ? 's' : ''}<span class="sub">Bien plus grands que vos écarts habituels. Rien à justifier : jetez un œil, ou touchez « C'était normal ».</span></span><span class="mut">›</span></button>` : ''}`;
  /* calendrier 12 semaines */
  const mon = t - (t + 3) % 7, start = mon - 7 * 11;
  const cell = d => { if (d > t) return '<span class="hc-cell" style="background:transparent"></span>'; const x = DAY[d]; if (!x) return upd.includes(d) ? '<span class="hc-cell" style="background:#D9DBE1"></span>' : '<span class="hc-cell"></span>'; const g = x.ord, a = Math.min(1, .35 + Math.abs(g) / 6000), col = Math.abs(g) <= 1000 ? `rgba(15,122,54,${.45 + Math.min(.4, Math.abs(g) / 2500)})` : g < 0 ? `rgba(200,38,27,${a})` : `rgba(34,54,217,${a})`; return `<button class="hc-cell${ui.hsel === x.k ? ' on' : ''}" data-a="histPick" data-v="${x.k}" aria-label="${dm(d)} : ${Math.abs(g) <= 1000 ? 'dans le prévu' : g < 0 ? 'dépassement' : 'marge'} ${signed(g)}" style="background:${col}"></button>`; };
  const cal = `<div class="hc">${Array.from({ length: 12 }, (_, w2) => `<div class="hc-col">${Array.from({ length: 7 }, (_, d) => cell(start + w2 * 7 + d)).join('')}</div>`).join('')}</div><div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px"><span class="mut" style="font-size:11px">${dm(start)}</span><span style="display:flex;gap:10px;font-size:11px;color:#575A63">${[['rgba(15,122,54,.7)', 'dans le prévu'], ['rgba(200,38,27,.8)', 'dépassement'], ['rgba(34,54,217,.8)', 'marge']].map(([c2, l]) => `<span style="display:inline-flex;align-items:center;gap:4px"><span style="width:9px;height:9px;border-radius:2px;background:${c2}"></span>${l}</span>`).join('')}</span></div>`;
  /* semaine type : dépense réelle hors opérations, répartie sur les heures actives, rentrées probables écartées (hWeekType) */
  const wd = hWeekType(V), wmax = Math.max(...wd.filter(v => v != null), 1), wTop = wd.some(v => v != null) ? wd.indexOf(Math.max(...wd.filter(v => v != null))) : -1, WD = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  const week = wTop >= 0 && wd[wTop] > 0 && wd.filter(v => v != null).length >= 4 ? `<div class="hw">${wd.map((v, k) => `<div class="hw-col"><span class="hw-bar${k === wTop ? ' top' : ''}" style="height:${v == null ? 0 : Math.max(4, Math.max(0, v) / wmax * 54)}px"></span><span class="hw-l">${WD[k]}</span></div>`).join('')}</div><div class="sub" style="margin-top:4px">Le ${['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'][wTop]} coûte le plus : ${fmt(Math.round(wd[wTop] / 50) * 50)} en moyenne, hors opérations prévues et dépenses exceptionnelles.</div>` : '';
  /* banques */
  const names = [...new Set(V.flatMap(c => (c.l.banks || []).map(b => b.name)))], trN = V.reduce((n, c) => n + hTransfers(c.l).length, 0);
  const banks = names.length ? names.map(n => { const Pn = V.filter(c => c.l.i >= t - 92 && (c.l.banks || []).some(b => b.name === n)).map(c => ({ t: c.l.i, v: c.l.banks.find(b => b.name === n).after })), last = Pn.length ? Pn[Pn.length - 1].v : null, ch = Pn.length > 1 ? last - Pn[0].v : null; return `<button class="row" data-a="histBank" data-v="${esc(n)}" style="min-height:58px;gap:10px" aria-label="${esc(n)} : historique détaillé">${bankBadge(n, 26)}<span class="grow">${esc(n)}<span class="sub">${ch != null ? signed(ch) + ' sur 3 mois' : 'pas de lecture sur 3 mois'}</span></span>${hSpark(Pn, ch != null && ch < 0 ? '#C8261B' : '#0F7A36')}<strong style="min-width:84px;text-align:right">${last != null ? money(last) : '–'}</strong><span class="mut" aria-hidden="true">›</span></button>`; }).join('') + (trN ? `<div class="sub" style="margin-top:4px">${trN} virement${trN > 1 ? 's' : ''} interne${trN > 1 ? 's' : ''} repéré${trN > 1 ? 's' : ''} entre vos banques : sans effet sur le calcul.</div>` : '') : '';
  /* ponctualité */
  const PU = hPunct().slice(0, 6), punct = PU.length ? PU.map(x => { const n = x.late + x.early + x.ok, shift = x.m && x.late >= 2 && x.late > x.early ? 1 : x.m && x.early >= 2 && x.early > x.late ? -1 : 0, nd = x.m ? Math.min(31, Math.max(1, x.m.day + shift)) : null; return `<div class="row" style="min-height:58px;gap:10px"><span class="grow">${esc(x.l)}<span class="sub">${x.late ? 'passée plus tard ' + x.late + ' fois' : ''}${x.late && x.early ? ' · ' : ''}${x.early ? 'en avance ' + x.early + ' fois' : ''} sur ${n}${x.m ? ' · prévue le ' + x.m.day : ''}</span></span>${shift ? `<button class="btn" data-a="histShift" data-v="${esc(x.m.id)}" data-k="${shift}" style="min-height:34px;font-size:13px">Passer au ${nd}</button>` : ''}</div>`; }).join('') : '<div class="mut">Aucune opération décalée pour l\'instant : vos prélèvements tombent à la date prévue.</div>';
  /* journal */
  const J0 = CH.filter(c => c.l.i >= from);
  const keep = c => (F === 'all' || (F === 'todo' && todo.includes(c)) || (F === 'big' && c.tot != null && Math.abs(c.ord) > 2000) || (F === 'late' && ((c.l.late || []).length || (c.l.early || []).length)) || (F === 'note' && (c.l.note || c.exc || c.err))) && (!fb || (c.l.banks || []).some(b => b.name === fb));
  const J = J0.filter(keep).reverse(), chip = (k, l) => `<button class="hf${F === k ? ' on' : ''}" data-a="histFilter" data-v="${k}">${l}</button>`;
  const row = c => { const l = c.l, open = ui.hsel === c.k, g = c.rec ? c.real : c.tot, q = c.rec || c.tot == null || Math.abs(c.ord) <= 1000;
    const tag = c.err ? '<span class="hl-ex">erreur</span>' : c.first ? '<span class="hl-ex">départ</span>' : c.exc ? '<span class="hl-ex">exceptionnel</span>' : odd.has(c.k) ? '<span class="hl-ask">inhabituel</span>' : '';
    return `<div class="hl${open ? ' open' : ''}${c.err ? ' err' : ''}" id="hl-${c.k}"><button class="row" data-a="histSel" data-v="${c.k}" aria-expanded="${open}" style="min-height:58px;gap:12px"><span class="hl-date"><strong>${E.parts(l.i).d}</strong><span>${MOIS[E.parts(l.i).m]}</span></span><span class="grow">${money(l.after)}<span class="sub">${l.rec ? 'reconstitué · ' + (l.ops || []).length + ' opération' + ((l.ops || []).length > 1 ? 's' : '') : (hHm(l) ? hHm(l) + ' · ' : '') + (c.tot != null ? 'attendu ' + money(l.after - c.tot) : c.err ? 'erreur, ignorée' : c.gap ? 'après ' + c.gap + ' j sans relevé' : 'point de départ')}${l.note ? ' · ' + esc(l.note) : ''}</span></span>${tag}${g != null ? `<span class="badge ${q ? '' : c.ord < 0 ? 'down' : 'up'}" style="${q ? 'background:#EEEFF2;color:#575A63' : ''}">${signed(g)}</span>` : ''}</button>${open ? hDetail(c) : ''}</div>`; };
  /* jours à plusieurs saisies : une carte avec bilan du jour et frise ; chaque saisie reste ouvrable */
  const hrs = l => { const d = new Date(hTs(l)); return d.getHours() + d.getMinutes() / 60; }, [wa, wb] = hActW(), fx = h => Math.max(0, Math.min(100, (h - wa) / (wb - wa) * 100));
  const colO = o => Math.abs(o) <= 1000 ? '#9A9CA3' : o < 0 ? '#C8261B' : '#0F7A36';
  const rowMini = c => { const l = c.l, open = ui.hsel === c.k, q = c.tot == null || Math.abs(c.ord) <= 1000, P2 = (c.pass || []).map(o => o.l).slice(0, 2).join(', ');
    const tag = c.err ? '<span class="hl-ex">erreur</span>' : c.exc ? '<span class="hl-ex">exceptionnel</span>' : odd.has(c.k) ? '<span class="hl-ask">inhabituel</span>' : '';
    return `<div class="hl hl-sub${open ? ' open' : ''}${c.err ? ' err' : ''}" id="hl-${c.k}"><button class="row" data-a="histSel" data-v="${c.k}" aria-expanded="${open}" style="min-height:48px;gap:10px"><span class="hl-time">${hHm(l) || '–'}</span><span class="grow">${money(l.after)}<span class="sub">${P2 ? esc(P2) : c.tot != null ? 'attendu ' + money(l.after - c.tot) : c.err ? 'erreur, ignorée' : c.gap ? 'après ' + c.gap + ' j sans relevé' : 'point de départ'}${l.note ? ' · ' + esc(l.note) : ''}</span></span>${tag}${c.tot != null ? `<span class="badge ${q ? '' : c.ord < 0 ? 'down' : 'up'}" style="${q ? 'background:#EEEFF2;color:#575A63' : ''}">${signed(c.tot)}</span>` : ''}</button>${open ? hDetail(c) : ''}</div>`; };
  /* bilan du jour : seule la part de chaque intervalle située ce jour-là (au prorata des heures actives) ; la part d'un intervalle commencé un autre jour est une estimation */
  /* un intervalle à cheval sur deux jours n'est réparti au prorata des heures que si les deux jours ont leur bilan et que la dépense est positive ; sinon il reste en entier sur le jour de la saisie qui le clôt */
  const dayN = {}; J.forEach(c => { if (!c.l.rec && !c.err) dayN[c.l.i] = (dayN[c.l.i] || 0) + 1; });
  const crosses = c => hTs(c.prev.l) < dayTs(c.l.i), split = c => crosses(c) && hSpend(c) >= 0 && (dayN[c.prev.l.i] || 0) > 1 && (dayN[c.l.i] || 0) > 1;
  const dayPart = (c, d) => { const t0 = hTs(c.prev.l), t1 = hTs(c.l); if (!(c.H > 0)) return null; const whole = crosses(c) && !split(c); if (whole && d !== c.l.i) return null; const a0 = whole ? t0 : Math.max(t0, dayTs(d)), a1 = whole ? t1 : Math.min(t1, dayTs(d + 1)); if (a1 <= a0) return null; const S2 = hActSplit(a0, a1), h = S2.reduce((t, x) => t + x.h, 0); if (!(h > 0)) return null; const sp = hSpend(c) * h / c.H, pv = S2.reduce((t, x) => t + dlyDay(x.i, c.l) * x.h, 0) / len; return { sp, pv, h, ord: pv - sp, est: !whole && t0 < dayTs(d), whole: whole && crosses(c) }; };
  const dline = (lab, v, sub, strong) => `<div class="hl-calc${strong ? ' tot' : ''}"><span class="grow">${lab}${sub ? `<span class="sub">${sub}</span>` : ''}</span><span class="${strong ? tone(v) : ''}">${v ? signed(v) : '0,00 €'}</span></div>`;
  const dayCard = G => { const d = G[0].l.i, last = G[G.length - 1], I2 = G.filter(c => c.tot != null && c.prev), nx = CH.find(c => c.prev && c.prev.l === last.l && c.tot != null && !c.gap), nxP = nx && split(nx) ? dayPart(nx, d) : null, PT = I2.map(c => dayPart(c, d)).concat(nxP ? [nxP] : []).filter(Boolean), sp = PT.reduce((t, x) => t + x.sp, 0), pv = PT.reduce((t, x) => t + x.pv, 0), ord = Math.round(pv - sp), ops = I2.reduce((t, c) => t + c.ops, 0), st = G[0].prev ? G[0].prev.l.after : null, P0 = I2[0] && crosses(I2[0]) ? dayPart(I2[0], d) : null, mes = I2.filter(c => !crosses(c)), mesS = mes.reduce((t, c) => t + (dayPart(c, d) || { sp: 0 }).sp, 0), zc = G.find(c => c.k === ui.hsel) || null, open = ui.hday === d || !!zc, vw = open ? (zc ? 'zoom' : I2.length ? 'day' : 'none') : '', q = Math.abs(ord) <= 1000, w2 = ecartWord(ord), H = PT.reduce((t, x) => t + x.h, 0), real = ops - sp, endB = last.l.after - (nxP ? nxP.sp : 0), stB = endB - real, stEst = !!(P0 && !P0.whole), PS = I2.flatMap(c => c.pass.filter(hPlanned));
    let x0 = G[0].prev && G[0].prev.l.i === d ? fx(hrs(G[0].prev.l)) : 0; const zt = c => open ? ` data-a="hZoom" data-v="${d}:${c.k}" aria-label="Saisie de ${hHm(c.l)}"` : '', dim = c => zc && zc !== c ? ' dim' : '', segs = G.map(c => { const x = fx(hrs(c.l)), h = `<${open ? 'button' : 'i'} class="dj-seg${dim(c)}${open ? ' t' : ''}"${zt(c)} style="left:${x0}%;width:${Math.max(0, x - x0)}%;--c:${c.tot == null ? '#D9DBE1' : colO(c.ord)}"></${open ? 'button' : 'i'}>`; x0 = x; return h; }).join('') + (nxP ? `<i class="dj-seg${zc ? ' dim' : ''}" style="left:${x0}%;width:${Math.max(0, 100 - x0)}%;--c:${colO(nx.ord)};opacity:.45"></i>` : ''), dots = G.map(c => `<${open ? 'button' : 'i'} class="dj-dot${zc === c ? ' on' : ''}${dim(c)}${open ? ' t' : ''}"${zt(c)} style="left:${fx(hrs(c.l))}%"></${open ? 'button' : 'i'}>`).join('');
    return `<div class="dj${open ? ' open' : ''}${zc ? ' zoom' : ''}">${G.map(c => `<span id="hl-${c.k}"></span>`).join('')}<button class="row" data-a="hDayT" data-v="${d}" aria-expanded="${open}" style="min-height:58px;gap:12px"><span class="hl-date"><strong>${E.parts(d).d}</strong><span>${MOIS[E.parts(d).m]}</span></span><span class="grow">${money(last.l.after)}<span class="sub">${G.length} saisies${st != null ? ' · ' + money(st) + ' → ' + money(last.l.after) : ''}</span></span>${I2.length ? `<span class="badge ${q ? '' : ord < 0 ? 'down' : 'up'}" style="${q ? 'background:#EEEFF2;color:#575A63' : ''}">${signed(ord)}</span>` : ''}</button>
<div class="dj-frise${open ? ' live' : ''}"${open ? ` data-a="hZoom" data-v="${d}:"` : ' role="img"'} aria-label="${G.length} saisies entre ${wa} h et ${wb} h">${segs}${dots}<span class="dj-h" style="left:0">${wa} h</span><span class="dj-h" style="right:0">${wb} h</span></div>
${I2.length ? `<div class="dj-sum"><span>Quotidien <strong>${money(Math.round(sp))}</strong> sur ${money(Math.round(pv))} prévus</span><span>Opérations <strong>${signed(ops)}</strong></span></div>` : ''}
${open ? `<div class="dj-hrs">${G.map(c => `<button class="dj-hr${zc === c ? ' on' : ''}" data-a="hZoom" data-v="${d}:${c.k}" style="--c:${c.tot == null ? '#D9DBE1' : colO(c.ord)}" aria-pressed="${zc === c}">${hHm(c.l) || '–'}</button>`).join('')}</div>` : ''}${open && !zc ? '<div class="dj-hint">Touchez une heure ou la frise pour isoler une saisie.</div>' : ''}
${zc ? `<div class="dj-zh"><span>Saisie de ${hHm(zc.l)}</span><button class="link" data-a="hZoom" data-v="${d}:" style="font-size:13px">‹ Toute la journée</button></div>${hDetail(zc)}` : ''}
${vw === 'day' && I2.length ? `<div class="dj-day"><div class="mut" style="font-size:12.5px">La journée comme une seule saisie</div><div class="hl-calc-box">
${dline('Variation réelle', real, 'de ' + (stEst ? '≈ ' : '') + money(Math.round(stB)) + (stEst ? ' à ' + wa + ' h' : ' le ' + dm(I2[0].prev.l.i) + ' ' + hHm(I2[0].prev.l)) + ' à ' + (nxP ? '≈ ' : '') + money(Math.round(endB)) + (nxP ? ' à ' + wb + ' h' : ' à ' + hHm(last.l)))}
${dline('Attendu · opérations passées', ops, PS.length ? PS.map(o => esc(o.l) + ' ' + signed(o.a)).join(' · ') : 'aucune')}
${dline('Attendu · quotidien', -Math.round(pv), hHours(H) + ' × ' + fmt(dlyDay(d)) + ' / jour')}
${dline((q ? 'Écart' : ord < 0 ? 'Dépassement' : 'Marge') + ' = réel − attendu', ord, q ? 'dans le prévu, à moins de 10 € près' : ord < 0 ? 'vous avez dépensé plus que prévu' : 'vous avez dépensé moins que prévu, ou reçu un peu plus', true)}
</div><div class="dj-br"><div class="dj-br-h">Quotidien, période par période</div>${P0 ? `<div><span>${P0.whole ? 'Depuis le ' + dm(I2[0].prev.l.i) + (hHm(I2[0].prev.l) ? ' ' + hHm(I2[0].prev.l) : '') + ' → ' + hHm(I2[0].l) : wa + ' h → ' + hHm(I2[0].l) + ' <em>estimé</em>'}</span><strong>${money(Math.round(P0.sp))}</strong></div>${P0.whole && P0.sp < -500 ? `<div class="dj-br-n">Le solde a monté de ${money(Math.round(-P0.sp))} sans opération prévue : rentrée probable, laissée sur ce jour.</div>${rvAsk(I2[0])}` : ''}` : ''}${mes.length ? `<div><span>${hHm(mes[0].prev.l)} → ${hHm(last.l)}</span><strong>${money(Math.round(mesS))}</strong></div>` : ''}${nxP ? `<div><span>${hHm(last.l)} → ${wb} h <em>estimé</em></span><strong>${money(Math.round(nxP.sp))}</strong></div>` : nx ? `<div class="dj-br-n">Après ${hHm(last.l)} : compté avec la saisie du ${dm(nx.l.i)}${hHm(nx.l) ? ' ' + hHm(nx.l) : ''}.</div>` : d === T() ? '<div class="dj-br-n">Journée en cours : le prévu s\'arrête à votre dernière saisie.</div>' : ''}${(P0 && !P0.whole) || nxP ? `<div class="dj-br-n">Estimé : réparti au prorata des heures, de ${wa} h à ${wb} h, faute de saisie à minuit.</div>` : ''}</div></div>` : ''}
${open && !zc && !I2.length ? `<div class="sub">Touchez une heure pour voir la saisie.</div>` : ''}</div>`; };
  const trSeen = {}, trMark = d => { const tr = (S.trips || []).find(x => d >= x.start && d <= x.end + 1 && !trSeen[x.id]); if (!tr) return ''; trSeen[tr.id] = 1; return `<button class="row hl-trip" data-a="openTrip" data-v="${tr.id}" style="min-height:44px"><span class="grow">✈️ ${esc(tr.name)}<span class="sub">du ${dm(tr.start)} au ${dm(tr.end)} · quotidien remplacé par ${money(Math.round(tr.budget / (tr.end - tr.start + 1)))}/jour</span></span><span class="mut">›</span></button>`; };
  const jList = () => { const out = []; for (let k = 0; k < J.length; k++) { const c = J[k]; out.push(trMark(c.l.i)); if (c.l.rec || c.err) { out.push(row(c)); continue; } const G = [c]; while (k + 1 < J.length && J[k + 1].l.i === c.l.i && !J[k + 1].l.rec && !J[k + 1].err) G.push(J[++k]); out.push(G.length > 1 ? dayCard(G.reverse()) : row(c)); } return out.join(''); };
  const [ha, hb] = hActW(), opt = (v, s) => Array.from({ length: 24 }, (_, h) => `<option value="${h}"${h === v ? ' selected' : ''}>${h} h</option>`).join('');
  return `${since != null && since >= 2 ? `<button class="wz-entry" data-a="openUpdate" style="margin:0"><span class="wz-ico" style="background:#101114;color:#fff">↻</span><span class="grow">Dernière mise à jour il y a ${since} jours<span class="sub">Recopiez vos soldes pour garder un historique précis</span></span><span class="mut">›</span></button>` : ''}
${ui.hview === 'stats' ? `<button class="link" data-a="histView" data-v="" style="align-self:flex-start;font-size:14px">‹ Historique des soldes</button>
${hStatsAdv(V)}
<section><h2>Régularité</h2>${cal}</section>
${week ? `<section><h2>Semaine type</h2>${week}</section>` : ''}
${banks ? `<section><h2>Par banque</h2>${banks}</section>` : ''}
<section><h2>Ponctualité des prélèvements</h2>${punct}</section>` : `${segs}
<section><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h2 style="margin:0">Réel et attendu</h2>${unitPill('histPct', pct, 'Courbe en pourcentage de l\'attendu')}<span class="mut" style="font-size:12px">${(() => { const a = Vr.filter(c => !c.l.rec).length, b = Vr.length - a; return a + ' mise' + (a > 1 ? 's' : '') + ' à jour' + (b ? ' · ' + b + ' reconstitué' + (b > 1 ? 's' : '') : ''); })()}</span></div>${chart}<div class="sub" style="margin-top:4px">${pct ? 'Courbe : l\'écart de chaque mise à jour rapporté au solde attendu. Ligne 0 % : le prévu. Une paie ou un loyer ne l\'écrase plus. Touchez un point pour ouvrir la mise à jour.' : 'Courbe : votre solde réel. Trait gris : le solde attendu d\'après la saisie précédente, les opérations passées et le quotidien. Touchez un point pour ouvrir la mise à jour.'}</div></section>
${featOn('compare') ? '<button class="row" data-a="view" data-v="cmp" style="min-height:56px;gap:12px"><span class="hd-ico" aria-hidden="true">≋</span><span class="grow">Comparer les cycles<span class="sub">Ce cycle contre les précédents, jour après jour</span></span><span class="mut">›</span></button>' : ''}
<section><h2>Bilan</h2>${bilan}</section>
${banks ? `<section><h2>Par banque</h2>${banks}</section>` : ''}
<section><div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">Journal</h2><button class="link" data-a="histCsv" style="font-size:13px">Exporter (CSV)</button></div>
<div class="hf-row">${chip('all', 'Toutes')}${todo.length ? chip('todo', 'Inhabituels · ' + todo.length) : ''}${chip('big', 'Écarts de plus de 20 €')}${chip('late', 'Opérations décalées')}${chip('note', 'Notes et exceptions')}</div>
<div class="sub" style="margin:2px 0 4px">À droite, l'écart depuis la saisie précédente : un dépassement si vous avez dépensé plus que prévu, une marge si moins ; en gris quand il fait moins de 10 € (dans le prévu). Touchez une saisie pour le détail, puis le crayon pour la modifier.</div>${J.length ? jList() : '<div class="mut" style="padding:10px 0">Aucune mise à jour ne correspond.</div>'}
</section>
<section><button class="row" data-a="histView" data-v="stats" style="min-height:60px;gap:12px"><span class="hd-ico" aria-hidden="true">▦</span><span class="grow">Statistiques détaillées<span class="sub">Dépense réelle, semaines, mois, régularité, semaine type, banques, ponctualité</span></span><span class="mut">›</span></button></section>
${insOn() ? `<section><h2>Inspection</h2><button class="row" data-a="chkOpen" style="min-height:52px"><span class="grow">Vérifier la cohérence<span class="sub">Totaux, soldes actuels, doublons de virements et d'opérations</span></span><span class="mut">›</span></button><button class="row" data-a="audOpen" style="min-height:52px"><span class="grow">Journal des modifications<span class="sub">${(() => { const n = audLoad().length; return n ? n + ' changement' + (n > 1 ? 's' : '') + ' de solde' : 'Les changements de solde, à partir de maintenant'; })()}</span></span><span class="mut">›</span></button><div class="sub">Dans chaque saisie : l'écart par compte et « Rapprocher avec la banque ».</div></section>` : ''}
<section><h2>Méthode</h2><div class="sub" style="font-size:13px;line-height:1.45">Entre deux saisies : écart = variation réelle − opérations passées − quotidien attendu. Négatif, c'est un dépassement ; positif, une marge. Sans saisie pendant plusieurs jours, le quotidien attendu s'additionne jour par jour. Le quotidien (${fmt(S.daily.on ? S.daily.amount : 0)} / jour) est réparti sur les heures actives ; la nuit ne coûte rien. Une opération pas encore passée compte quand elle passe.</div>
<div class="row" style="min-height:52px;gap:8px"><span class="grow">Heures actives</span><select class="in" style="max-width:86px" data-ch="hAct0">${opt(ha)}</select><span class="mut">à</span><select class="in" style="max-width:86px" data-ch="hAct1">${opt(hb)}</select></div></section>`}`;
}
function histCsv() {
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"', e = c => c == null ? '' : (c / 100).toFixed(2).replace('.', ','), H = ['date', 'heure', 'solde réel', 'variation réelle', 'opérations passées', 'quotidien prévu', 'écart', 'dont exceptionnel', 'heures actives', 'opérations', 'pas encore passées', 'banques', 'note', 'statut'];
  const L = hChain().map(c => { const l = c.l; return [E.iso(l.i), hHm(l), e(l.after), e(c.real), e(c.ops), e(c.daily), e(c.tot), e(c.exc || null), c.H != null ? c.H.toFixed(2).replace('.', ',') : '', (c.pass || []).map(o => o.l + ' ' + e(o.a)).join(' | '), (l.late || []).map(s => hOp(s).l).join(' | '), (l.banks || []).map(b => b.name + ' ' + e(b.before) + ' > ' + e(b.after)).join(' | '), l.note || '', c.err ? 'erreur' : c.first ? 'départ' : ''].map(q).join(';'); });
  return '﻿' + H.map(q).join(';') + '\n' + L.join('\n');
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  goHist: () => { ui.sheet = null; ui.tab = 'settings'; ui.sub = 'hist'; ui.view = null; ui.hsel = null; window.scrollTo(0, 0); },
  histRange: v => { ui.hr = v; },
  histView: v => { ui.hview = v || ''; window.scrollTo(0, 0); },
  paceOpen: () => { ui.tab = 'settings'; ui.sub = 'hist'; ui.view = null; render(); setTimeout(() => { const el = document.getElementById('h-pace'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 40); return true; },
  histFilter: v => { ui.hf = v; },
  /* ouverte depuis l'historique ou depuis la fiche du compte (Réglages › Comptes), qu'on retrouve alors d'un toucher */
  histBank: v => { const back = ui.sheet === 'bank' ? ui.form : null; ui.form = Object.assign(nf(), { bank: v, r: '3m', back }); ui.sheet = 'hbank'; },
  histSel: v => { ui.hsel = ui.hsel === +v ? null : +v; },
  hDayT: v => { const d = +v, isOpen = ui.hday === d || ((S.log || [])[ui.hsel] && S.log[ui.hsel].i === d); if (isOpen) { ui.hday = null; ui.hsel = null; } else { ui.hday = d; ui.hsel = null; } },
  hZoom: v => { const [d, k] = String(v).split(':'); ui.hday = +d; ui.hsel = k === '' || ui.hsel === +k ? null : +k; },
  histPick: v => { const k = +v, l = (S.log || [])[k]; if (!l) return; ui.hsel = k; ui.hf = 'all'; ui.hfb = ''; if (l.i < hRange()) ui.hr = 'all'; render(); setTimeout(() => { const el = document.getElementById('hl-' + k); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30); return true; },
  histShift: (v, el) => { const n = E.copy(S), r = n.monthly.find(x => x.id === v); if (!r) return; r.day = Math.min(31, Math.max(1, r.day + Number(el.dataset.k))); commit(n, r.label + ' : désormais le ' + r.day + ' du mois'); return true; },
  histCsv: () => { const txt = histCsv(), name = 'solde-historique-' + E.iso(T()) + '.csv'; if (BR && BR.shareFile) { try { BR.shareFile(name, txt, 'text/csv'); ui.flash = 'Historique enregistré dans Téléchargements'; } catch (e) { ui.flash = 'Export impossible.'; } } else if (BR) { try { ui.flash = 'Historique dans ' + BR.saveFile(name, txt); } catch (e) { ui.flash = 'Export impossible.'; } } else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); ui.flash = 'Historique exporté'; } }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  histPct: el => { S.settings.histPct = el.checked; save(); return render(); }
});
/* Historique · fiche d'une banque (feuille ouverte en touchant une banque) : son solde jour par jour, au doigt, puis toutes ses mises à jour.
   Ouverte depuis l'historique (Par banque) ou la fiche du compte (Réglages › Comptes, bankHistRow), avec un retour vers celle-ci.
   Dépend de : S.log (les saisies gardent le nom de chaque banque, pas son id), scrubChart (socle/graphe-doigt.js), histPick (historique.js).
   Règle : un jour sans saisie garde le dernier solde connu ; une banque « non saisie » dans une mise à jour n'en est pas une ; une saisie en erreur est montrée, barrée. */
const HB_R = [['1m', '1 mois', 31], ['3m', '3 mois', 92], ['1y', '1 an', 366], ['all', 'Tout', 1e9]];
/* les mises à jour d'une banque : [{ k (index dans S.log), l, i, before, after, err }], dans l'ordre */
const hbUpd = n => (S.log || []).map((l, k) => { const b = (l.banks || []).find(x => x.name === n); return b && !b.same && l.after != null ? { k, l, i: l.i, before: b.before, after: b.after, err: !!l.err } : null; }).filter(Boolean);
function hBankSheet() {
  const n = ui.form.bank, r = ui.form.r || '3m', t = T(), U = hbUpd(n), ok = U.filter(u => !u.err), d0 = t - HB_R.find(x => x[0] === r)[2];
  const first = ok.find(u => u.i >= d0), base = ok.filter(u => u.i < d0).pop(), x0 = base ? d0 : first ? first.i : t;
  /* jour par jour : le dernier solde saisi à la fin de chaque jour (un point par jour, jusqu'à aujourd'hui) */
  const P = []; let k = 0, cur = base ? base.after : null, at = {}; ok.forEach(u => { at[u.i] = (at[u.i] || 0) + 1; });
  for (let i = x0; i <= t; i++) { while (k < ok.length && ok[k].i <= i) { cur = ok[k].after; k++; } if (cur != null) P.push({ t: i, v: cur / 100 }); }
  const head2 = `<div style="display:flex;align-items:center;gap:10px">${bankBadge(n, 30)}<h2 style="margin:0;font-size:20px">${esc(n)}</h2></div>`;
  if (!ok.length) return (ui.form.back ? '<button class="link" data-a="hbBack" style="align-self:flex-start;font-size:13px">‹ Fiche du compte</button>' : '') + head(esc(n)) + '<div class="mut">Aucune mise à jour de cette banque pour l\'instant.</div>';
  const last = ok[ok.length - 1], R = ok.filter(u => u.i >= x0), vals = P.map(p => p.v * 100), hi = P.length ? P.reduce((m, p) => p.v > m.v ? p : m) : null, lo = P.length ? P.reduce((m, p) => p.v < m.v ? p : m) : null, ch = P.length > 1 ? Math.round((P[P.length - 1].v - P[0].v) * 100) : null;
  const segs = `<div class="segs">${HB_R.map(([v, l]) => `<button class="seg${r === v ? ' on' : ''}" data-a="hbRange" data-v="${v}" aria-pressed="${r === v}">${l}</button>`).join('')}</div>`;
  const chart = P.length < 2 ? '<div class="mut" style="padding:10px 0">Une seule mise à jour sur la période.</div>' : scrubChart('hbank', P, { H: 150, label: 'Solde de ' + n + ' jour par jour', up: ch == null || ch >= 0 });
  if (SC.hbank && P.length > 1) SC.hbank.tip = (p, j) => { const prev = j ? P[j - 1].v : null, dv = prev == null ? 0 : Math.round((p.v - prev) * 100), nb = at[p.t] || 0; return `<strong>${fmt(Math.round(p.v * 100))}</strong> <span style="opacity:.75">${dm(p.t)}</span><br><span style="opacity:.75">${nb ? nb + ' mise' + (nb > 1 ? 's' : '') + ' à jour' : 'pas de mise à jour, dernier solde connu'}</span>${dv ? ` · <span style="color:${dv < 0 ? '#FF9A8F' : '#9FE0B4'}">${signed(dv)}</span>` : ''}`; };
  const stat = (l, v, sub, cls) => `<div class="hs"><div class="mut" style="font-size:12px">${l}</div><div class="num ${cls || ''}" style="font-size:22px;margin-top:2px">${v}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
  const stats = `<div class="hs-grid">${stat('Variation', ch == null ? '–' : signed(ch), 'sur la période', ch == null ? '' : ch < 0 ? 'down' : 'up')}${stat('Mises à jour', String(R.length), R.length > 1 ? 'une tous les ' + num((t - R[0].i) / Math.max(1, R.length - 1), 1).replace(',0', '') + ' j' : 'sur la période')}${hi ? stat('Plus haut', money(Math.round(hi.v * 100)), 'le ' + dm(hi.t)) : ''}${lo ? stat('Plus bas', money(Math.round(lo.v * 100)), 'le ' + dm(lo.t), lo.v < 0 ? 'down' : '') : ''}</div>`;
  /* toutes les mises à jour de la période, la plus récente d'abord ; toucher ouvre la saisie dans le journal */
  const L = U.filter(u => u.i >= x0).reverse(), row = u => { const dv = u.after - u.before; return `<button class="row hb-r${u.err ? ' err' : ''}" data-a="hbPick" data-v="${u.k}" style="min-height:54px;gap:12px"><span class="hl-date"><strong>${E.parts(u.i).d}</strong><span>${MOIS[E.parts(u.i).m]}</span></span><span class="grow">${money(u.after)}<span class="sub">${hHm(u.l) ? hHm(u.l) + ' · ' : ''}${u.err ? 'erreur de saisie, ignorée' : 'avant ' + money(u.before)}${u.l.note ? ' · ' + esc(u.l.note) : ''}</span></span>${dv && !u.err ? `<span class="badge ${dv < 0 ? 'down' : 'up'}">${signed(dv)}</span>` : '<span class="badge" style="background:#EEEFF2;color:#575A63">=</span>'}</button>`; };
  return `${ui.form.back ? '<button class="link" data-a="hbBack" style="align-self:flex-start;font-size:13px">‹ Fiche du compte</button>' : ''}<div style="display:flex;justify-content:space-between;align-items:center">${head2}<button class="link" data-a="close">Fermer</button></div>
<div><div class="num" style="font-size:40px;line-height:1.05">${money(last.after)}</div><div class="mut" style="font-size:13px">saisi le ${dm(last.i)}${hHm(last.l) ? ' à ' + hHm(last.l) : ''}</div></div>
${segs}${chart}${stats}
<div class="hb-t">Mises à jour · ${L.length}</div>${L.map(row).join('') || '<div class="mut">Aucune sur la période.</div>'}`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  hbRange: v => { ui.form.r = v; },
  hbBack: () => { ui.form = ui.form.back; ui.sheet = 'bank'; },
  /* une mise à jour touchée s'ouvre dans le journal de l'historique, d'où qu'on vienne */
  hbPick: v => { ui.sheet = null; ui.tab = 'settings'; ui.sub = 'hist'; ui.hview = ''; A.histPick(v); return true; }
});
/* Historique · comparer les cycles (vue ui.view = 'cmp') : le cycle en cours et les précédents superposés, alignés sur le jour du cycle.
   Courbes cumulables (pastilles), en évolution depuis la paie ou en solde ; lecture au doigt ; bilan « au même jour ».
   Dépend de : E.cycleCurves (calc/engine.js), scrubWrap (socle/graphe-doigt.js). Ouverte depuis l'historique des soldes et les fins de cycle.
   Règle : le cycle en cours est réel jusqu'à la dernière saisie, prévu ensuite (pointillés) ; un cycle sans saisie n'est pas proposé. */
const CMP_S = [[0, 'Ce cycle', '#2236D9'], [1, 'Cycle précédent', '#101114'], [2, 'Il y a 2 cycles', '#8A8D96'], [3, 'Il y a 3 cycles', '#B9BBC2'], [12, 'Il y a un an', '#0F7A36']];
function cmpView() {
  const t = T(), C = ui.cmp = ui.cmp || { on: { 1: true }, mode: 'evo' }, K = E.cycleCurves(S, t, 13), evo = C.mode !== 'bal';
  const back = `<button class="link" data-a="goHist" style="align-self:flex-start">‹ Historique des soldes</button><h1>Comparer les cycles</h1>`;
  const avail = CMP_S.filter(([k]) => K[k] && K[k].pts.length > (k ? 1 : 0)), cur = K[0];
  if (!cur.pts.length || avail.length < 2) return `<main class="page">${back}<div class="mut">Il faut au moins une mise à jour dans ce cycle et dans un cycle précédent pour comparer.</div></main>`;
  /* séries choisies : le cycle en cours toujours, les autres au choix ; en évolution, chaque point moins le premier du cycle */
  const sel = avail.filter(([k]) => !k || C.on[k]), base = k => K[k].pts[0].v, val = (k, p) => evo ? p.v - base(k) : p.v;
  const at = (k, d) => { const P = K[k].pts; let x = null; for (const p of P) { if (p.d <= d) x = p; else break; } return x && x.d === d ? x : x && d > P[P.length - 1].d ? null : x; };
  const maxD = Math.max(...sel.map(([k]) => K[k].end - K[k].start)), dT = t - cur.start;
  const vs = sel.flatMap(([k]) => K[k].pts.map(p => val(k, p))).concat(evo ? [0] : []), mn0 = Math.min(...vs), mx0 = Math.max(...vs), pad = (mx0 - mn0) * .08 || 1000, mn = mn0 - pad, mx = mx0 + pad;
  const W = 340, H = 200, X = d => d / Math.max(1, maxD) * W, Y = v => 6 + (mx - v) / (mx - mn) * (H - 12);
  const line = (P, k) => P.map((p, j) => (j ? 'L' : 'M') + X(p.d).toFixed(1) + ' ' + Y(val(k, p)).toFixed(1)).join('');
  const step = niceStep((mx - mn) / 4), ticks = []; for (let v = Math.ceil(mn / step) * step; v <= mx; v += step) ticks.push(v);
  /* les anciens cycles dessous, le cycle en cours par-dessus : réel en trait plein, prévu en pointillés */
  const paths = sel.slice().reverse().map(([k, , col]) => { if (k) return `<path d="${line(K[k].pts, k)}" fill="none" stroke="${col}" stroke-width="${k === 1 ? 1.8 : 1.5}" stroke-opacity="${k === 1 ? .8 : 1}" ${k === 12 ? 'stroke-dasharray="5 3"' : ''} stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
    const R = cur.pts.filter(p => !p.est), F = cur.pts.filter(p => p.est), F2 = R.length && F.length ? [R[R.length - 1]].concat(F) : F;
    return `${F2.length > 1 ? `<path d="${line(F2, 0)}" fill="none" stroke="${col}" stroke-width="2" stroke-dasharray="3 4" stroke-opacity=".75" vector-effect="non-scaling-stroke"/>` : ''}${R.length > 1 ? `<path d="${line(R, 0)}" fill="none" stroke="${col}" stroke-width="2.6" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>` : ''}${R.length ? `<circle cx="${X(R[R.length - 1].d).toFixed(1)}" cy="${Y(val(0, R[R.length - 1])).toFixed(1)}" r="3.5" fill="${col}"/>` : ''}`; }).join('');
  const svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:${H}px;display:block" role="img" aria-label="Solde des cycles superposés, jour après jour">
${ticks.map(v => `<line x1="0" x2="${W}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="${evo && Math.abs(v) < step / 2 ? '#C9CBD2' : '#EEEFF2'}" stroke-width="1" ${evo && Math.abs(v) < step / 2 ? '' : 'stroke-dasharray="3 4"'} vector-effect="non-scaling-stroke"/>`).join('')}
${dT >= 0 && dT <= maxD ? `<line x1="${X(dT).toFixed(1)}" x2="${X(dT).toFixed(1)}" y1="0" y2="${H}" stroke="#2236D9" stroke-opacity=".25" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/>` : ''}${paths}</svg>
${ticks.map(v => `<span aria-hidden="true" class="cmp-ax" style="top:${(Y(v) - 15).toFixed(0)}px">${evo && v > 0 ? '+' : v < 0 ? '−' : ''}${S.settings.hidden ? '••' : Math.abs(Math.round(v / 100) || 0).toLocaleString('fr-FR') + ' €'}</span>`).join('')}`;
  /* lecture au doigt : un point par jour du cycle ; la bulle donne chaque cycle choisi ce jour-là et son écart au cycle en cours */
  const PD = Array.from({ length: maxD + 1 }, (_, d) => ({ t: cur.start + d, v: 0 }));
  const sg = v => (v > 0 ? '+' : v < 0 ? '−' : '') + (S.settings.hidden ? '••' : fmt(Math.abs(v)).replace(/,00\s?€$/, ' €'));
  const tip = (p, d) => { const c0 = at(0, d), v0 = c0 ? val(0, c0) : null; return `<span style="opacity:.75">${d + 1}${d ? 'e' : 'er'} jour du cycle · ${dm(cur.start + d)}</span>` + sel.map(([k, l, col]) => { const x = at(k, d); if (!x) return ''; const v = val(k, x), dv = k && v0 != null ? v0 - v : null; return `<br><span style="color:${k ? col === '#101114' ? '#fff' : col : '#9FB0FF'}">●</span> ${l} <strong>${evo ? sg(v) : money(v)}</strong>${!k && x.est ? ' <span style="opacity:.6">prévu</span>' : ''}${dv != null && Math.abs(dv) >= 100 ? ` <span style="color:${dv > 0 ? '#9FE0B4' : '#FF9A8F'}">ce cycle ${sg(dv)}</span>` : ''}`; }).join(''); };
  const chart = scrubWrap('cmp', `<div style="position:relative">${svg}</div>`, PD, { fx: d => d / Math.max(1, maxD), tip });
  /* pastilles cumulables : le cycle en cours est fixe */
  const chips = avail.map(([k, l, col]) => `<button class="hf cmp-c${!k || C.on[k] ? ' on' : ''}" data-a="cmpTog" data-v="${k}" aria-pressed="${!k || !!C.on[k]}" ${k ? '' : 'disabled'}><i style="background:${col}"></i>${l}</button>`).join('');
  const segs = `<div class="segs">${[['evo', 'Depuis la paie'], ['bal', 'Solde']].map(([v, l]) => `<button class="seg${(evo ? 'evo' : 'bal') === v ? ' on' : ''}" data-a="cmpMode" data-v="${v}" aria-pressed="${(evo ? 'evo' : 'bal') === v}">${l}</button>`).join('')}</div>`;
  /* au même jour du cycle (aujourd'hui) et en fin de cycle */
  const r0 = at(0, dT), rows = sel.filter(([k]) => k).map(([k, l, col]) => { const x = at(k, dT), last = K[k].pts[K[k].pts.length - 1], e0 = cur.pts[cur.pts.length - 1]; if (!x || !r0) return '';
    const dv = val(0, r0) - val(k, x), de = val(0, e0) - val(k, last);
    return `<div class="row cmp-r"><i style="background:${col}"></i><span class="grow">${l}<span class="sub">${dm(K[k].start)} – ${dm(K[k].end)} · fin du cycle ${evo ? sg(val(k, last)) : money(last.v)}${S.settings.hidden ? '' : `, ce cycle ${de >= 0 ? 'devant' : 'derrière'} de ${fmt(Math.abs(de)).replace(/,00\s?€$/, ' €')} à la fin (prévu)`}</span></span><span class="badge ${Math.abs(dv) < 1000 ? '' : dv > 0 ? 'up' : 'down'}" style="${Math.abs(dv) < 1000 ? 'background:#EEEFF2;color:#575A63' : ''}">${sg(dv)}</span></div>`; }).join('');
  const p1 = C.on[1] && avail.some(([k]) => k === 1) ? at(1, dT) : null, head1 = r0 && p1 ? (() => { const dv = val(0, r0) - val(1, p1); return Math.abs(dv) < 1000 ? `Au ${dT + 1}${dT ? 'e' : 'er'} jour, ce cycle est au niveau du précédent, à 10 € près.` : `Au ${dT + 1}${dT ? 'e' : 'er'} jour, ce cycle est <strong class="${dv > 0 ? 'up' : 'down'}">${S.settings.hidden ? '••' : fmt(Math.abs(dv)).replace(/,\d\d\s?€$/, ' €')}</strong> ${dv > 0 ? 'au-dessus' : 'en dessous'} du précédent${evo ? ', depuis la paie' : ''}.`; })() : '';
  return `<main class="page">${back}
${head1 ? `<div class="cmp-h">${head1}</div>` : ''}
${segs}<div class="cmp-chips">${chips}</div>
<section>${chart}<div class="mut" style="display:flex;justify-content:space-between;font-size:11px;margin-top:3px"><span>jour de paie</span><span>${Math.round(maxD / 2) + 1}e jour</span><span>veille de paie</span></div>
<div class="sub" style="margin-top:6px">${evo ? 'Chaque courbe part de 0 à la première mise à jour du cycle : on compare ce qui a été dépensé ou reçu depuis.' : 'Le solde de chaque cycle, jour par jour.'} Ce cycle est en bleu, réel jusqu'à la dernière mise à jour, prévu ensuite en pointillés. Glissez le doigt pour lire un jour.</div></section>
${rows ? `<section><h2>Au même jour, le ${dT + 1}${dT ? 'e' : 'er'}</h2>${rows}</section>` : ''}
</main>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  cmpTog: v => { const C = ui.cmp = ui.cmp || { on: { 1: true }, mode: 'evo' }; C.on[v] = !C.on[v]; },
  cmpMode: v => { const C = ui.cmp = ui.cmp || { on: { 1: true }, mode: 'evo' }; C.mode = v; }
});
/* ⚠ FONCTION DÉSACTIVÉE (RB_ON = false depuis la 3.26.5), GARDÉE VOLONTAIREMENT pour une réactivation possible (décision de l'auteur, 8 déc. 2026).
   Ne pas la supprimer au ménage ; pour la réactiver : RB_ON = true, puis essai avec de vrais relevés.
   Historique · reconstitution depuis des relevés CSV : soldes passés recalculés à rebours, 3 mois au plus.
   Dépend de : IA (aiTool), banques, hChain. */
/* ---------- Reconstituer l'historique (test) : relevés CSV → soldes passés, 3 mois au plus ----------
   Claude ne lit que l'en-tête et quelques lignes pour comprendre les colonnes ; les opérations sont lues et les soldes calculés sur le téléphone. */
const RB_MAX = 92, RB_ON = false;
function csvRows(text) {
  const lines = String(text || '').replace(/^﻿/, '').split(/\r?\n/).filter(x => x.trim()), sample = lines.slice(0, 6).join('\n');
  const d = [';', '\t', ','].map(c => [c, sample.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const split = line => { const out = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (ch === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; } else if (ch === d && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map(x => x.trim()); };
  return { lines, rows: lines.map(split), d };
}
function rbNum(v) {
  let x = String(v == null ? '' : v).replace(/[\s  "'€]|EUR/g, '').replace(/−/g, '-'); if (!x) return null;
  if (x.includes(',') && x.includes('.')) x = x.lastIndexOf(',') > x.lastIndexOf('.') ? x.replace(/\./g, '').replace(',', '.') : x.replace(/,/g, ''); else x = x.replace(',', '.');
  const n = Number(x); return isFinite(n) ? Math.round(n * 100) : null;
}
function rbDate(v, f) {
  const x = String(v || '').trim(); let m;
  if (f === 'AAAA-MM-JJ' && (m = x.match(/^(\d{4})-(\d{2})-(\d{2})/))) return E.toDay(m[1] + '-' + m[2] + '-' + m[3]);
  if ((m = x.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/))) { const y = m[3].length === 2 ? '20' + m[3] : m[3], a = f === 'MM/JJ/AAAA' ? m[2] : m[1], b = f === 'MM/JJ/AAAA' ? m[1] : m[2]; return E.toDay(y + '-' + b.padStart(2, '0') + '-' + a.padStart(2, '0')); }
  if ((m = x.match(/^(\d{4})-(\d{2})-(\d{2})/))) return E.toDay(m[1] + '-' + m[2] + '-' + m[3]);
  return null;
}
const rbFmt = v => /^\d{4}-\d{2}-\d{2}/.test(v) ? 'AAAA-MM-JJ' : 'JJ/MM/AAAA';
/* date d'achat écrite dans le libellé (cartes LCL : « CB LECLERC 27/11 », « … 271125 ») : prime sur la date de passage si elle la précède de 10 jours au plus */
function rbLabelDay(l, d, f) {
  if (!f || f === 'aucune') return d; let m, dd, mm, yy = E.parts(d).y;
  if (f === 'JJMMAA' && (m = l.match(/\b(\d{2})(\d{2})(\d{2})\b/))) { dd = m[1]; mm = m[2]; yy = 2000 + +m[3]; }
  else if ((m = l.match(/\b(\d{2})\/(\d{2})(?:\/(\d{2,4}))?\b/))) { dd = m[1]; mm = m[2]; if (m[3]) yy = m[3].length === 2 ? 2000 + +m[3] : +m[3]; else if (+mm > E.parts(d).m + 1) yy--; }
  else return d;
  const x = E.toDay(yy + '-' + mm + '-' + dd); return x != null && isFinite(x) && x <= d && d - x <= 10 ? x : d;
}
/* format connu (Boursorama) : lu sans IA */
function rbKnown(R) {
  const h = (R.rows[0] || []).map(norm), di = h.indexOf('dateop'), ai = h.indexOf('amount'), li = h.indexOf('label');
  if (di < 0 || ai < 0 || li < 0) return null; const r1 = R.rows[1] || [];
  return { entete: 1, date_col: di, date_format: rbFmt(r1[di] || ''), libelle_cols: [li], montant_col: ai, debit_col: -1, credit_col: -1, debit_positif: false, solde_col: -1, date_dans_libelle: 'aucune', banque: (S.banks || []).map(b => b.name).find(n => /bours/i.test(n)) || '', known: true };
}
const ci = v => v == null || v === '' ? -1 : Number(v);
/* une ligne du relevé lue avec la description des colonnes : { pd, a, l, bal } ou null */
const rbBalType = M => M && M.type === 'soldes';
/* cellule « LIBELLÉ -12.34 | LIBELLÉ +5.00 » : opérations du jour d'un relevé de soldes */
function rbOpsCell(v) { return String(v || '').split(/\s*\|\s*/).map(x => { const m = x.trim().match(/^(.*?)\s*([+\-−]\s?\d[\d\s\u202f]*(?:[.,]\d{1,2})?)\s*(?:€|EUR)?$/); if (!m) return null; const a = rbNum(m[2]); return a ? { l: m[1].replace(/\s+/g, ' ').trim().slice(0, 80) || 'Opération', a } : null; }).filter(Boolean); }
function rbRow(M, r) {
  if (!r) return null; const pd = rbDate(r[ci(M.date_col)], M.date_format); if (pd == null || !isFinite(pd)) return null;
  if (rbBalType(M)) { let bal = ci(M.solde_col) >= 0 ? rbNum(r[ci(M.solde_col)]) : null; if (bal == null) return null; if (M.flip) bal = -bal; return { pd, bal, a: null, l: 'Solde du jour', ops: ci(M.ops_col) >= 0 ? rbOpsCell(r[ci(M.ops_col)]) : null }; }
  let a = ci(M.montant_col) >= 0 ? rbNum(r[ci(M.montant_col)]) : null;
  if (a == null && (ci(M.debit_col) >= 0 || ci(M.credit_col) >= 0)) { const db = ci(M.debit_col) >= 0 ? rbNum(r[ci(M.debit_col)]) : null, cr = ci(M.credit_col) >= 0 ? rbNum(r[ci(M.credit_col)]) : null; a = db ? -Math.abs(db) : cr ? Math.abs(cr) : null; }
  if (!a) return null; if (M.flip) a = -a;
  const l = (M.libelle_cols || []).map(c => r[ci(c)] || '').filter(Boolean).join(' ').replace(/\s+/g, ' ').trim() || 'Opération';
  return { pd, a, l: l.slice(0, 80), bal: ci(M.solde_col) >= 0 ? rbNum(r[ci(M.solde_col)]) : null };
}
function rbOps(F) {
  const M = F.map; if (!M) return []; const out = [];
  F.R.rows.slice(Number(M.entete) || 0).forEach(r => { const x = rbRow(M, r); if (x) out.push(Object.assign(x, { d: rbBalType(M) ? x.pd : rbLabelDay(x.l, x.pd, M.date_dans_libelle) })); });
  return out;
}
/* comparaison avec les exemples lus par Claude : corrige le sens des montants ou l'ordre jour/mois si c'est la seule différence */
function rbVerify(F) {
  const M = F.map, X = (M.exemples || []).filter(e => e && e.ligne != null), res = () => X.map(e => { const x = rbRow(M, F.R.rows[ci(e.ligne)]), ea = Math.round(Number(rbBalType(M) ? e.solde != null ? e.solde : e.montant : e.montant) * 100), v = x && (rbBalType(M) ? x.bal : x.a); return { e, x, okD: x && E.iso(x.pd) === String(e.date).slice(0, 10), okA: x && v === ea, inv: x && v === -ea }; });
  if (!X.length) return { ok: true, R: [] }; let R = res();
  if (R.every(r => r.inv && !r.okA)) { M.flip = !M.flip; R = res(); }
  if (R.some(r => r.x && !r.okD) && M.date_format !== 'AAAA-MM-JJ') { const was = M.date_format; M.date_format = was === 'MM/JJ/AAAA' ? 'JJ/MM/AAAA' : 'MM/JJ/AAAA'; const R2 = res(); if (R2.filter(r => r.okD).length > R.filter(r => r.okD).length) R = R2; else M.date_format = was; }
  return { ok: R.every(r => r.okD && r.okA), R };
}
function rbDiag(F) {
  const v = rbVerify(F), n = rbOps(F).length; F.n = n; F.vok = v.ok;
  if (n && v.ok) return ''; return `Fichier ${F.name} : avec votre description, l'app lit ${n} ${rbBalType(F.map) ? 'solde' : 'opération'}${n > 1 ? 's' : ''}.` + v.R.filter(r => !(r.okD && r.okA)).slice(0, 3).map(r => ` Ligne ${r.e.ligne} : attendu ${r.e.date} ${r.e.montant} ; lu ${r.x ? E.iso(r.x.pd) + ' ' + ((rbBalType(F.map) ? r.x.bal : r.x.a) / 100) : 'rien (date ou ' + (rbBalType(F.map) ? 'solde' : 'montant') + ' illisible)'}, cellules ${JSON.stringify((F.R.rows[ci(r.e.ligne)] || []).slice(0, 12))}.`).join('');
}
/* opération qui ressemble à une opération mensuelle déclarée (même sens, nom proche, montant à 20 % près) */
function rbIsMonthly(o) {
  const n = norm(o.l), day = o.d != null ? E.parts(o.d).d : null;
  return (S.monthly || []).some(r => { if (Math.sign(r.amount) !== Math.sign(o.a)) return false; const ra = Math.abs(r.amount), oa = Math.abs(o.a), W = String(r.label || '').split(/[\s'’-]+/).map(norm).filter(w => w.length >= 4);
    return (W.some(w => n.includes(w)) && Math.abs(oa - ra) <= ra * .2) || (Math.abs(oa - ra) <= Math.max(100, ra * .02) && day != null && Math.abs(day - r.day) <= 5); });
}
const rbAnchor = () => (S.log || []).filter(l => l.after != null && !l.err && !l.rec).sort((a, b) => hTs(a) - hTs(b))[0] || null;
function rbCompute() {
  const R = ui.rb, A = rbAnchor(); if (!A) return { err: 'Faites d\'abord une mise à jour de vos soldes : l\'historique se calcule à rebours depuis elle.' };
  const ad = A.i, by = {};
  const kind = {}; R.files.forEach(F => { if (!F.map || !F.bank) return; const t = rbBalType(F.map) ? 'soldes' : 'ops'; if (kind[F.bank] && kind[F.bank] !== t) return; kind[F.bank] = t; (by[F.bank] = by[F.bank] || []).push(...rbOps(F)); });
  if (R.files.some(F => F.map && F.bank && kind[F.bank] !== (rbBalType(F.map) ? 'soldes' : 'ops'))) return { err: 'Pour un même compte, utilisez soit des opérations, soit des soldes du jour, pas les deux.' };
  const names = (A.banks || []).map(b => b.name); if (!names.length) return { err: 'Votre première saisie ne détaille pas les comptes.' };
  const B = names.map(n => { const seen = new Set(), ops = (by[n] || []).filter(o => { const k = o.d + '|' + o.a + '|' + o.l + '|' + o.bal; if (seen.has(k)) return false; seen.add(k); return true; }); return { n, bal: kind[n] === 'soldes', csv: !!by[n], all: ops, bal0: (A.banks.find(b => b.name === n) || {}).after || 0 }; });
  const firsts = B.filter(b => b.csv && b.all.length).map(b => Math.min(...b.all.map(o => o.pd)));
  if (!firsts.length) return { err: 'Aucune opération lue dans les fichiers.' };
  const start = Math.max(ad - RB_MAX, ...B.filter(b => b.csv && b.all.length).map(b => Math.min(...b.all.map(o => o.pd)) + (kind[b.n] === 'soldes' ? 1 : 0))), hour = A.at > 1e11 ? new Date(A.at).getHours() : 12;
  B.forEach(b => {
    if (b.bal) { /* soldes du jour : lus tels quels (dernier de la journée), jusqu'à la fin du relevé ; les opérations du jour (si le fichier les donne) expliquent la variation */
      const byDay = {}; b.all.forEach(o => { if (o.pd < ad) byDay[o.pd] = o; }); const ks = Object.keys(byDay).map(Number).sort((x, y) => x - y); b.cov = ks.length ? ks[ks.length - 1] : start - 1;
      const end = {}; let cur = null, prevV = null; b.ops = []; b.anchorOps = [];
      for (let d = start - 1; d <= b.cov; d++) { const o = byDay[d]; if (o) cur = o.bal; else if (cur == null) { const before = ks.filter(x => x < d).pop(); cur = before != null ? byDay[before].bal : null; } end[d] = cur;
        if (prevV != null && cur != null && d >= start && (cur !== prevV || (o && o.ops && o.ops.length))) { const L2 = o && o.ops ? o.ops : [], sum = L2.reduce((t, x) => t + x.a, 0), diff = cur - prevV; L2.forEach(x => b.ops.push({ d, pd: d, a: x.a, l: x.l })); if (Math.abs(diff - sum) > 1) b.ops.push({ d, pd: d, a: diff - sum, l: L2.length ? 'Écart non détaillé' : 'Variation du solde' }); }
        if (cur != null) prevV = cur; }
      b.end = end; b.first = end[start - 1]; b.last = end[b.cov]; b.ctrl = null; b.gap0 = b.cov >= ad - 1 && b.last != null ? b.bal0 - b.last : null; return; }
    /* date de passage (pd) : décide si l'opération était déjà dans le solde saisi ; date d'achat (d) : jour où elle compte dans la courbe */
    b.sameDay = R.same[b.n] != null ? R.same[b.n] : hour >= 12; b.anchorOps = b.all.filter(o => o.pd === ad);
    const inc = b.all.filter(o => o.pd >= start && (o.pd < ad || (o.pd === ad && b.sameDay))).map(o => Object.assign({}, o, { d: Math.max(o.d, start) }));
    b.ops = inc.filter(o => o.d < ad).sort((x, y) => x.d - y.d);
    const end = {}, endP = {}; let run = b.bal0 - inc.filter(o => o.d === ad).reduce((t, o) => t + o.a, 0), runP = b.bal0 - inc.filter(o => o.pd === ad).reduce((t, o) => t + o.a, 0);
    for (let d = ad - 1; d >= start - 1; d--) { end[d] = run; endP[d] = runP; run -= inc.filter(o => o.d === d).reduce((t, o) => t + o.a, 0); runP -= inc.filter(o => o.pd === d).reduce((t, o) => t + o.a, 0); }
    b.end = end; b.first = end[start - 1]; b.last = end[ad - 1]; const lastPd = b.all.length ? Math.max(...b.all.map(o => o.pd)) : start; b.cov = ad - 1; b.short = lastPd < ad - 1 ? lastPd : null;
    const withBal = inc.filter(o => o.bal != null), varies = new Set(withBal.map(o => o.bal)).size > 2;
    if (varies) { const days = [...new Set(withBal.filter(o => o.pd < ad).map(o => o.pd))]; b.ctrl = { n: days.length, ok: days.filter(d => withBal.some(o => o.pd === d && Math.abs(o.bal - endP[d]) <= 1)).length }; } else b.ctrl = null;
  });
  /* zone déclarée à la main : à partir de la première saisie, rien n'est ajouté (points strictement avant, à 22 h la veille au plus tard) */
  /* virements entre vos comptes : une sortie d'un compte et la même rentrée sur un autre à 3 jours près, comme pour les saisies */
  B.forEach(b => b.ops.forEach(o => { if (o.a >= 0 || o.mv) return; for (const c of B) { if (c === b) continue; const m = c.ops.find(x => !x.mv && x.a === -o.a && Math.abs(x.d - o.d) <= 3); if (m) { o.mv = m.mv = true; break; } } }));
  const cov = Math.min(...B.filter(b => b.csv).map(b => b.cov)), lim = hTs(A), days = [...new Set(B.flatMap(b => b.ops.map(o => o.d)))].filter(d => d <= cov && d < ad && new Date(E.iso(d) + 'T22:00:00').getTime() < lim).sort((a, b) => a - b), pts = [start - 1].concat(days);
  const val = (b, d) => { if (b.end[d] != null) return b.end[d]; const ks = Object.keys(b.end).map(Number).filter(x => x <= d && b.end[x] != null); return ks.length ? b.end[Math.max(...ks)] : b.bal0; };
  const points = pts.map(d => ({ d, bal: Object.fromEntries(B.map(b => [b.n, val(b, d)])), ops: B.flatMap(b => b.ops.filter(o => o.d === d).map(o => Object.assign({ l: o.l, a: o.a, b: b.n }, o.mv ? { mv: 1 } : {}))) }));
  return { A, ad, start, cov, B, points, short: B.filter(b => b.short != null), nMan: (S.log || []).filter(l => !l.rec && l.after != null).length };
}
const rbTodo = () => ui.rb.files.filter(F => aiReady() || !F.known);
function rbEstimate() { const txt = rbTodo().map(F => F.R.lines.slice(0, 25).concat(F.R.lines.slice(-3)).map(x => x.slice(0, 300)).join('\n')).join('\n'); return Math.round((txt.length * 1.6) / 3.2 + 1100 + 600 * ui.rb.files.length); }
/* Avis de Claude Sonnet sur la reconstitution, avant validation : du recul sur la cohérence, sans rien classer */
function rbAvisText(X) {
  const e = c => c == null ? '–' : (c / 100).toFixed(2), A = X.A, tot = X.points.length ? X.points[X.points.length - 1] : null, days = Math.max(1, X.cov - X.start + 1);
  const spend = X.points.reduce((t, p) => t + p.ops.filter(o => o.a < 0 && !o.mv && !rbIsMonthly(Object.assign({ d: p.d }, o))).reduce((x, o) => x - o.a, 0), 0);
  const L = ['Première saisie à la main : ' + E.iso(A.i) + ' ' + (hHm(A) || '') + ', total ' + e(A.after) + ' € (' + (A.banks || []).map(b => b.name + ' ' + e(b.after)).join(', ') + ').',
    'Période reconstituée : du ' + E.iso(X.start) + ' au ' + E.iso(X.cov) + ', ' + X.points.length + ' soldes de fin de journée.' + (X.cov < X.ad - 1 ? ' Trou sans relevé du ' + E.iso(X.cov + 1) + ' au ' + E.iso(X.ad) + '.' : ''),
    'Réglages de l\'app : dépenses du quotidien prévues ' + e(S.daily.amount) + ' €/jour ; salaire ' + e(hPayIn(X.ad - 40, X.ad + 40) || S.pay.salary) + ' € vers le ' + (S.pay.day || '?') + ' ; opérations mensuelles : ' + ((S.monthly || []).filter(r => r.on).map(r => r.label + ' ' + e(r.amount) + ' le ' + r.day).join(', ') || 'aucune') + '.',
    'Sorties hors opérations mensuelles déclarées et virements entre comptes sur la période : ' + e(spend) + ' €, soit ' + e(Math.round(spend / days)) + ' € par jour.'];
  X.B.forEach(b => {
    const wk = []; for (let d = X.start - 1; d <= X.cov; d += 7) if (b.end[d] != null) wk.push(E.iso(d).slice(5) + ' ' + e(b.end[d]));
    L.push('', '### ' + b.n + (b.csv ? b.bal ? ' (relevé de soldes du jour' + (b.ops.some(o => o.l !== 'Variation du solde') ? ', avec opérations' : '') + ')' : ' (relevé d\'opérations, soldes calculés à rebours)' : ' (pas de relevé, gardé constant)'),
      'Début ' + e(b.first) + ' €, fin du relevé ' + e(b.last) + ' € ; première saisie ' + e(b.bal0) + ' €.' + (b.gap0 != null ? ' Écart veille / première saisie : ' + e(b.gap0) + ' €.' : '') + (b.short != null ? ' Le relevé s\'arrête le ' + E.iso(b.short) + '.' : '') + (b.ctrl ? ' Contrôle par les soldes du relevé : ' + b.ctrl.ok + '/' + b.ctrl.n + ' jours.' : ''),
      'Solde chaque semaine : ' + wk.join(' ; '),
      'Plus gros mouvements : ' + b.ops.slice().sort((x, y) => Math.abs(y.a) - Math.abs(x.a)).slice(0, 10).map(o => E.iso(o.d).slice(5) + ' ' + o.l + ' ' + e(o.a)).join(' ; '));
  });
  return L.join('\n');
}
async function rbAvis() {
  const R = ui.rb, X = rbCompute(); if (X.err) return; R.avisBusy = true; R.avisErr = ''; render();
  const schema = { type: 'object', properties: { verdict: { type: 'string', enum: ['coherent', 'a_verifier', 'incoherent'] }, resume: { type: 'string', description: '2 à 3 phrases' }, points: { type: 'array', items: { type: 'object', properties: { niveau: { type: 'string', enum: ['ok', 'attention'] }, texte: { type: 'string', description: 'Une phrase, chiffrée' } }, required: ['niveau', 'texte'] } } }, required: ['verdict', 'resume', 'points'] };
  try {
    const j = await aiTool('Vous relisez, avec du recul, des soldes bancaires passés reconstitués par l\'app Solde à partir de relevés CSV, juste avant que l\'utilisateur les ajoute à son historique. Dites si l\'ensemble est cohérent et signalez précisément ce qui paraît faux ou à vérifier : trous de couverture, sauts inexpliqués, écart avec la première saisie, mouvements qui se compensent entre comptes, salaire, solde négatif. Puis, en une phrase, ce que ces relevés disent du rythme de dépense comparé aux réglages. Ne classez pas les opérations en catégories. Français, vouvoiement, chiffres en euros, sans détour.', rbAvisText(X), 'avis_reconstitution', schema, 3000, AI_SONNET);
    R.avis = { v: j.verdict, r: j.resume || '', p: arrOf(j, 'points') };
  } catch (e) { R.avisErr = e.code ? aiErrText(e) : e.message || 'Avis impossible.'; }
  R.avisBusy = false; render();
}
function rbAvisCard(X) {
  if (!aiReady()) return ''; const R = ui.rb, est = Math.round(rbAvisText(X).length / 3.2 + 900);
  const head2 = `<div style="display:flex;align-items:center;gap:8px">${aiMark(16, '#C96442')}<strong class="grow" style="font-family:var(--cl-serif)">Prendre du recul</strong><span class="sub">Claude Sonnet</span></div>`;
  if (R.avisBusy) return `<div class="rb-f">${head2}${aiLoading('Claude Sonnet relit la reconstitution…')}</div>`;
  if (R.avis) { const V = { coherent: ['Cohérent', 'up'], a_verifier: ['À vérifier', 'warn-t'], incoherent: ['Incohérent', 'down'] }[R.avis.v] || ['Avis', '']; return `<div class="rb-f">${head2}<div class="${V[1]}" style="font-weight:700">${V[0]}</div><div style="font-size:14px;line-height:1.45">${esc(R.avis.r)}</div>${R.avis.p.map(x => `<div class="chk"><span class="chk-i ${x.niveau === 'ok' ? 'ok' : 'ko'}" aria-hidden="true">${x.niveau === 'ok' ? '✓' : '!'}</span><span>${esc(x.texte)}</span></div>`).join('')}<button class="link" data-a="rbAvisAsk" style="align-self:flex-start;font-size:13px">Redemander</button></div>`; }
  if (R.avisConfirm) return `<div class="rb-tok"><strong>Attention à la consommation de jetons</strong><div style="margin-top:4px">Claude Sonnet reçoit un résumé de la reconstitution (soldes par semaine, plus gros mouvements, réglages) : environ ${num(est, 0)} jetons envoyés, quelques centimes. Il ne reçoit pas tout le relevé.</div><div style="display:flex;gap:10px;justify-content:flex-end;margin-top:8px"><button class="link" data-a="rbAvisNo">Annuler</button><button class="btn pri" data-a="rbAvisGo">Envoyer à Claude Sonnet</button></div></div>`;
  return `<button class="row" data-a="rbAvisAsk" style="min-height:58px;gap:10px"><span class="ai-dot">${aiMark(16, '#fff')}</span><span class="grow">Prendre du recul avec Claude Sonnet<span class="sub">Un avis sur la cohérence de la reconstitution avant de valider${R.avisErr ? ' · ' + esc(R.avisErr) : ''}</span></span><span class="mut">›</span></button>`;
}
function rbSheet() {
  const R = ui.rb, bankOpt = v => `<option value="">Quel compte ?</option>${(S.banks || []).map(b => `<option value="${esc(b.name)}"${b.name === v ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}`;
  let body = '';
  if (R.step === 'files') {
    const need = R.files.filter(F => !F.known).length;
    body = `<div class="mut">Exportez le relevé de chaque compte en CSV depuis l'app ou le site de la banque, sur les 3 derniers mois au plus. L'app calcule vos soldes passés à rebours depuis votre première mise à jour (${(() => { const A = rbAnchor(); return A ? dm(A.i) + ' ' + E.parts(A.i).y + (hHm(A) ? ' ' + hHm(A) : '') : 'aucune pour l\'instant'; })()}). Rien n'est ajouté à partir de là : la période saisie à la main est exclue.</div>
${R.loading ? '<div class="mut">Lecture des fichiers…</div>' : `<label class="btn" style="display:inline-flex;align-items:center;align-self:flex-start">${R.files.length ? 'Ajouter un autre fichier' : 'Choisir les fichiers CSV'}<input class="vh" type="file" multiple accept=".csv,text/csv,text/comma-separated-values,text/plain,application/vnd.ms-excel" data-ch="rbfile"></label>`}
${R.files.map((F, k) => rbFileCard(F, k)).join('')}
${R.err ? `<div class="warn">${esc(R.err)}</div>` : ''}${aiDetails()}
${R.files.length ? (R.confirm ? `<div class="rb-tok"><strong>Attention à la consommation de jetons</strong><div style="margin-top:4px">${AI_NAME} va lire l'en-tête et une vingtaine de lignes de ${rbTodo().length > 1 ? 'chacun des ' + rbTodo().length + ' fichiers' : 'ce fichier'} pour comprendre les colonnes : environ ${num(rbEstimate(), 0)} jetons envoyés, le double si l'app doit lui redemander une fois parce que sa lecture ne colle pas. Les opérations elles-mêmes sont lues sur le téléphone. Ces lignes contiennent des opérations réelles (libellés, montants) et partent chez Anthropic avec votre clé.</div><div style="display:flex;gap:10px;justify-content:flex-end;margin-top:8px"><button class="link" data-a="rbNo">Annuler</button><button class="btn pri" data-a="rbGo">Envoyer à ${AI_NAME}</button></div></div>`
  : `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">${aiReady() ? `<button class="${rbReady() ? 'link' : 'btn pri'}" data-a="rbRead">${R.read ? 'Relire avec ' + AI_NAME : 'Lire les colonnes avec ' + AI_NAME}</button>` : R.files.some(F => !F.map) ? '<button class="btn" data-a="rbManual">Choisir les colonnes à la main</button>' : '<span></span>'}${rbReady() ? '<button class="btn pri" data-a="rbNext">Continuer</button>' : ''}</div>${!aiReady() && R.files.some(F => !F.known) ? `<div class="mut" style="font-size:12px">Sans clé API Claude, choisissez les colonnes vous-même.</div>` : ''}`) : ''}`;
  } else if (R.step === 'busy') body = aiLoading(AI_NAME + ' lit les colonnes…');
  else {
    const X = rbCompute(); if (X.err) body = `<div class="warn">${esc(X.err)}</div><button class="link" data-a="rbBack" style="align-self:flex-start">‹ Fichiers</button>`;
    else {
      const n = X.points.length, ok = X.B.every(b => R.ok[b.n] && b.short == null), tot = X.points.map(p => Object.values(p.bal).reduce((a, b) => a + b, 0));
      const W = 320, H = 70, mn = Math.min(...tot), mx = Math.max(...tot), xs = i => i / Math.max(1, tot.length - 1) * W, ys = v => H - 4 - (v - mn) / (mx - mn || 1) * (H - 10);
      const card = b => `<div class="rb-f"><div style="display:flex;align-items:center;gap:8px">${bankBadge(b.n, 22)}<strong class="grow">${esc(b.n)}</strong><span class="sub">${b.csv ? b.bal ? 'soldes du jour' : b.ops.length + ' opérations' : 'pas de relevé'}</span></div>
${b.csv && b.bal ? `<div class="sub">Soldes du jour : ${dm(X.start - 1)} : ${money(b.first)} → ${dm(b.cov)} : ${money(b.last)}${b.ops.some(o => o.l !== 'Variation du solde' && o.l !== 'Écart non détaillé') ? ' · opérations du jour lues' : ''}</div><div class="sub ${b.gap0 != null && Math.abs(b.gap0) <= 100 ? 'up' : 'warn-t'}">Contrôle : votre première saisie (${money(b.bal0)}, le ${dm(X.ad)}${hHm(X.A) ? ' ' + hHm(X.A) : ''}) ${b.gap0 == null ? (b.cov < X.ad - 1 ? 'ne peut pas être comparée : le relevé s\'arrête le ' + dm(b.cov) : 'sans solde la veille pour comparer') : Math.abs(b.gap0) <= 100 ? 'concorde avec le solde de la veille' : 'diffère de ' + signed(b.gap0) + ' du solde de la veille'}</div>
<details><summary class="mut" style="font-size:13px">Voir les variations</summary>${b.ops.slice().reverse().map(o => `<div class="row" style="min-height:30px;font-size:13px"><span class="mut" style="width:48px;flex:none">${dm(o.d)}</span><span class="grow">${money(b.end[o.d])}</span><span class="${tone(o.a)}">${signed(o.a)}</span></div>`).join('')}</details>` : b.csv ? `<div class="sub">${dm(X.start - 1)} : ${money(b.first)} → ${dm(X.ad - 1)} : ${money(b.last)} · première saisie ${money(b.bal0)}</div>
${b.short != null ? `<div class="warn" style="font-size:13px">Le relevé s'arrête le ${dm(b.short)} : il manque les opérations jusqu'au ${dm(X.ad)}, et le calcul à rebours depuis votre première saisie serait faux. Exportez-le jusqu'au ${dm(X.ad)}, ou utilisez un relevé avec le solde du jour.</div>` : ''}${b.ctrl ? `<div class="sub ${b.ctrl.ok === b.ctrl.n ? 'up' : 'warn-t'}">Contrôle avec les soldes du relevé : ${b.ctrl.ok} jour${b.ctrl.ok > 1 ? 's' : ''} sur ${b.ctrl.n} concordent</div>` : '<div class="sub">Le relevé n\'a pas de solde jour par jour : pas de contrôle automatique, vérifiez le solde de départ.</div>'}
${b.anchorOps.length ? `<label class="row" style="gap:10px;min-height:48px"><span class="grow" style="font-size:13.5px">${b.anchorOps.length > 1 ? 'Les ' + b.anchorOps.length + ' opérations' : 'L\'opération'} passée${b.anchorOps.length > 1 ? 's' : ''} le ${dm(X.ad)} (${b.anchorOps.map(o => signed(o.a)).join(', ')}) ${b.anchorOps.length > 1 ? 'étaient' : 'était'} déjà dans votre saisie de ${hHm(X.A) || 'ce jour-là'}</span><input class="sw" type="checkbox" role="switch" data-ch="rbSame" data-v="${esc(b.n)}" ${b.sameDay ? 'checked' : ''}></label>` : ''}
<details><summary class="mut" style="font-size:13px">Voir les opérations</summary>${b.ops.slice().reverse().map(o => `<div class="row" style="min-height:30px;font-size:13px"><span class="mut" style="width:48px;flex:none">${dm(o.d)}</span><span class="grow" style="word-break:break-word">${esc(o.l)}</span><span class="${tone(o.a)}">${signed(o.a)}</span></div>`).join('')}</details>` : `<div class="sub">Gardé à ${money(b.bal0)} sur toute la période, faute de relevé.</div>`}
<label class="row" style="gap:10px;min-height:48px"><span class="grow" style="font-size:13.5px;font-weight:600">${b.csv ? 'J\'ai vérifié ces montants' : 'J\'accepte un solde constant'}</span><input type="checkbox" data-ch="rbOk" data-v="${esc(b.n)}" ${R.ok[b.n] && b.short == null ? 'checked' : ''} ${b.short != null ? 'disabled' : ''} style="width:22px;height:22px"></label></div>`;
      body = `<div class="mut">Du ${dm(X.start - 1)} ${E.parts(X.start - 1).y} au ${dm(Math.min(X.cov, X.ad - 1))} : <strong>${n} soldes</strong> à ajouter, un par jour où un compte bouge, en fin de journée.</div>${X.cov < X.ad - 1 ? `<div class="rb-man" style="border-color:#B4560A">Les relevés s'arrêtent le ${dm(X.cov)} : du ${dm(X.cov + 1)} à votre première saisie (${dm(X.ad)}), rien n'est connu. Cet intervalle ne sera pas analysé dans l'historique.</div>` : ''}
<div class="rb-man">Exclu : à partir du ${dm(X.ad)}${hHm(X.A) ? ' ' + hHm(X.A) : ''}, vos ${X.nMan} saisie${X.nMan > 1 ? 's' : ''} à la main restent seules. Les relevés ne servent qu'avant.</div>
<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:${H}px;display:block" role="img" aria-label="Solde total reconstitué"><path d="${tot.map((v, i) => (i ? 'L' : 'M') + xs(i).toFixed(1) + ' ' + ys(v).toFixed(1)).join('')}" fill="none" stroke="#2236D9" stroke-width="2" stroke-dasharray="5 3" vector-effect="non-scaling-stroke"/></svg>
${X.B.map(card).join('')}
${rbAvisCard(X)}
<div class="mut" style="font-size:12.5px">Avant d'ajouter, l'app enregistre une sauvegarde complète dans Téléchargements. Vous pourrez aussi tout retirer depuis cet écran.</div>
<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><button class="link" data-a="rbBack">‹ Fichiers</button><button class="btn pri" data-a="rbSave" ${ok ? '' : 'disabled'}>Sauvegarder puis ajouter</button></div>${ok ? '' : '<div class="mut" style="font-size:12px;text-align:right">Cochez chaque compte une fois vérifié.</div>'}`;
    }
  }
  const nRec = (S.log || []).filter(l => l.rec).length;
  return head('Reconstituer l\'historique') + `<div style="display:flex;gap:6px;align-items:center"><span class="hl-ex">test</span><span class="mut" style="font-size:12.5px">3 mois au plus · relevés CSV</span></div>${body}${nRec && R.step === 'files' ? `<button class="link" data-a="rbRemove" style="color:#C8261B;align-self:flex-start">${ui.rbArm ? 'Confirmer : retirer ' + nRec + ' soldes reconstitués' : 'Retirer l\'historique reconstitué (' + nRec + ' soldes)'}</button>` : ''}`;
}
/* lecture lancée tout de suite, champ vidé seulement après : sous Android, vider le champ avant peut couper l'accès aux fichiers */
const rbRead = f => new Promise((ok, ko) => { const rd = new FileReader(); rd.onload = () => ok(rd.result); rd.onerror = () => ko(rd.error || new Error('lecture impossible')); rd.readAsArrayBuffer(f); });
const rbReady = () => { const R = ui.rb; return R.files.length && R.files.every(F => F.map && F.bank && F.n > 0); };
function rbFileCard(F, k) {
  const ops = F.map ? rbOps(F) : [], n = ops.length, ds = ops.map(o => o.pd), M = F.map || {}, W = Math.max(...F.R.rows.slice(0, 30).map(r => r.length)), hdr = F.R.rows[Math.max(0, (Number(M.entete) || 1) - 1)] || [], ex = F.R.rows[Number(M.entete) || 1] || [];
  const opt = (v, none) => (none ? `<option value="-1"${ci(v) < 0 ? ' selected' : ''}>aucune</option>` : '') + Array.from({ length: W }, (_, j) => `<option value="${j}"${ci(v) === j ? ' selected' : ''}>${j + 1}${hdr[j] && Number(M.entete) ? ' · ' + esc(hdr[j].slice(0, 18)) : ''}${ex[j] ? ' « ' + esc(ex[j].slice(0, 16)) + ' »' : ''}</option>`).join('');
  const sel = (lab, f, none) => `<label class="lab" style="font-size:13px">${lab}<select class="in" style="max-width:62%" data-ch="rbCol" data-v="${k}|${f}">${opt(f === 'libelle' ? (M.libelle_cols || [])[0] : M[f], none)}</select></label>`;
  const bt = rbBalType(M), what = bt ? 'soldes du jour' : 'opérations';
  const status = !F.map ? '<span class="mut">colonnes pas encore lues</span>' : n ? `<span class="up">✓ ${n} ${what} ${bt ? 'lus' : 'lues'}</span>, du ${dm(Math.min(...ds))} au ${dm(Math.max(...ds))} ${E.parts(Math.max(...ds)).y}` : `<span class="warn-t">${bt ? 'Aucun solde lu' : 'Aucune opération lue'} : vérifiez les colonnes ci-dessous</span>`;
  return `<div class="rb-f"><div style="display:flex;justify-content:space-between;gap:8px"><span style="font-weight:600;word-break:break-all">${esc(F.name)}</span><button class="link" data-a="rbDrop" data-v="${k}" aria-label="Retirer">×</button></div>
<div class="sub">${F.R.lines.length} lignes · ${status}${F.ai ? ' · colonnes lues par ' + AI_NAME : F.known ? ' · format reconnu' : F.map ? ' · colonnes choisies à la main' : ''}${F.ai && F.vok === false ? ' · <span class="warn-t">ses exemples ne collent pas, vérifiez</span>' : ''}</div>
${n ? `<div class="rb-prev">${ops.slice(0, 3).map(o => `<div><span class="mut">${dm(o.pd)}</span> <span class="grow">${bt ? 'Solde du jour' : esc(o.l.slice(0, 34))}</span> <span class="${bt ? '' : tone(o.a)}">${bt ? money(o.bal) : signed(o.a)}</span></div>`).join('')}</div>` : ''}
<label class="lab" style="margin-top:2px">Compte<select class="in" data-ch="rbBank" data-v="${k}">${`<option value="">Quel compte ?</option>${(S.banks || []).map(b => `<option value="${esc(b.name)}"${b.name === F.bank ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}`}</select></label>
${F.map ? `<details${n ? '' : ' open'}><summary class="mut" style="font-size:13px">Colonnes</summary>
<label class="lab" style="font-size:13px">Le fichier contient<select class="in" data-ch="rbCol" data-v="${k}|type"><option value="operations"${bt ? '' : ' selected'}>Des opérations</option><option value="soldes"${bt ? ' selected' : ''}>Des soldes du jour</option></select></label>
<label class="lab" style="font-size:13px">Première ligne ${bt ? 'de solde' : 'd\'opération'}<input class="in" style="max-width:70px" inputmode="numeric" value="${(Number(M.entete) || 0) + 1}" data-ch="rbCol" data-v="${k}|entete"></label>
${sel(bt ? 'Date' : 'Date d\'opération', 'date_col')}<label class="lab" style="font-size:13px">Format<select class="in" data-ch="rbCol" data-v="${k}|date_format">${['JJ/MM/AAAA', 'AAAA-MM-JJ', 'MM/JJ/AAAA'].map(f => `<option${M.date_format === f ? ' selected' : ''}>${f}</option>`).join('')}</select></label>
${bt ? sel('Solde', 'solde_col') : sel('Libellé', 'libelle') + sel('Montant', 'montant_col', true) + (ci(M.montant_col) < 0 ? sel('Débit', 'debit_col', true) + sel('Crédit', 'credit_col', true) : '')}
<label class="row" style="gap:10px;min-height:44px;font-size:13px"><span class="grow">Inverser les signes</span><input type="checkbox" data-ch="rbCol" data-v="${k}|flip" ${M.flip ? 'checked' : ''}></label></details>` : ''}</div>`;
}
async function rbFiles(el) {
  const list = Array.from(el.files || []), reads = list.map(f => rbRead(f).then(buf => ({ f, buf }), e => ({ f, e })));
  if (!list.length) { ui.rb.err = 'Aucun fichier reçu. Réessayez, ou choisissez les fichiers un par un.'; return render(); }
  ui.rb.loading = true; render(); const got = await Promise.all(reads); try { el.value = ''; } catch (e) {} ui.rb.loading = false; ui.rb.err = '';
  for (const { f, buf, e } of got) {
    if (e) { ui.rb.err = f.name + ' : ' + (e.message || 'lecture impossible'); continue; }
    let txt = new TextDecoder('utf-8').decode(buf); if (txt.includes('�')) txt = new TextDecoder('windows-1252').decode(buf);
    const R = csvRows(txt); if (R.lines.length < 2) { ui.rb.err = f.name + ' : fichier vide ou illisible.'; continue; }
    const kn = rbKnown(R), F = { name: f.name, R, map: kn, known: !!kn, bank: kn ? kn.banque : '' }; if (kn) F.n = rbOps(F).length; ui.rb.files.push(F);
  }
  render();
}
function rbPrompt(F, k) {
  const L = F.R.lines, idx = F.R.rows.slice(0, 8).map((r, n) => `L${n} : ` + r.map((c, j) => `[${j}]«${c.slice(0, 40)}»`).join(' ')).join('\n');
  return `### Fichier ${k} : ${F.name} (${L.length} lignes, séparateur « ${F.R.d === '\t' ? 'tabulation' : F.R.d} »)\nLignes brutes :\n` + L.slice(0, 20).map((x, n) => n + ' | ' + x.slice(0, 300)).join('\n') + (L.length > 20 ? '\n…\n' + L.slice(-2).map((x, n) => (L.length - 2 + n) + ' | ' + x.slice(0, 300)).join('\n') : '') + `\nCellules numérotées (les ${Math.min(8, L.length)} premières lignes) :\n` + idx;
}
async function rbAsk() {
  const R = ui.rb, todo = R.files.map((F, k) => ({ F, k })).filter(x => aiReady() || !x.F.known); R.step = 'busy'; ui.aiErr = ''; ui.aiRaw = ''; render();
  const item = { type: 'object', properties: { index: { type: 'integer' }, type: { type: 'string', enum: ['operations', 'soldes'], description: 'operations : une ligne par opération (date, libellé, montant) ; soldes : une ligne par jour avec le solde du compte' }, banque: { type: 'string', description: 'Un des comptes listés, ou vide' }, entete: { type: 'integer', description: 'Numéro de la première ligne d\'opération (lignes numérotées à partir de 0)' }, date_col: { type: 'integer', description: 'Colonne de la date d\'opération' }, date_format: { type: 'string', enum: ['JJ/MM/AAAA', 'AAAA-MM-JJ', 'MM/JJ/AAAA'] }, libelle_cols: { type: 'array', items: { type: 'integer' } }, montant_col: { type: 'integer', description: 'Colonne du montant signé ; -1 si débit et crédit sont dans deux colonnes' }, debit_col: { type: 'integer', description: '-1 si absent' }, credit_col: { type: 'integer', description: '-1 si absent' }, solde_col: { type: 'integer', description: 'Solde après chaque opération (ou solde du jour), -1 si absent ou toujours le même' }, ops_col: { type: 'integer', description: 'Type soldes : colonne listant les opérations du jour (« LIBELLÉ -12.34 | … »), -1 si absente' }, date_dans_libelle: { type: 'string', enum: ['aucune', 'JJ/MM', 'JJMMAA', 'JJ/MM/AA'] }, exemples: { type: 'array', description: 'Trois lignes d\'opération lues par vous, pour contrôle', items: { type: 'object', properties: { ligne: { type: 'integer' }, date: { type: 'string', description: 'AAAA-MM-JJ, date de la colonne date_col' }, montant: { type: 'number', description: 'Type operations : en euros, négatif pour un débit' }, solde: { type: 'number', description: 'Type soldes : solde du jour en euros' }, libelle: { type: 'string' } }, required: ['ligne', 'date'] } } }, required: ['index', 'type', 'entete', 'date_col', 'date_format', 'libelle_cols', 'montant_col', 'debit_col', 'credit_col', 'exemples'] };
  const schema = { type: 'object', properties: { fichiers: { type: 'array', items: item } }, required: ['fichiers'] };
  const sys = 'Vous décrivez la structure de relevés bancaires français exportés en CSV (LCL, Boursorama, etc.), pour qu\'une app les lise elle-même ligne à ligne. Certains fichiers listent des opérations (type operations), d\'autres donnent un solde par jour (type soldes : indiquez alors date_col et solde_col, montant_col = -1, et le solde dans les exemples). Une colonne de solde à côté des opérations reste un fichier d\'opérations. Les lignes et les colonnes sont numérotées à partir de 0, exactement comme dans « Cellules numérotées ». Prenez la date d\'opération, pas la date de valeur. Si les débits et crédits sont dans deux colonnes, montant_col = -1. Si le libellé contient la date réelle d\'achat par carte (« CB LECLERC 27/11 », « CARTE 271125 »), indiquez son format dans date_dans_libelle. Donnez trois exemples de lignes d\'opération lues par vous (de préférence un débit et un crédit). Pour banque, choisissez le compte de l\'utilisateur qui correspond, d\'après le nom du fichier ou le contenu.';
  const head0 = 'Comptes de l\'utilisateur : ' + (S.banks || []).map(b => b.name).join(', ') + '.\n\n';
  const apply = (j, list) => { const A2 = arrOf(j, 'fichiers'); list.forEach(({ F, k }, z) => { const m = A2.find(x => Number(x.index) === k) || A2[z]; if (!m) return; F.map = Object.assign({ debit_col: -1, credit_col: -1, solde_col: -1, ops_col: -1, date_dans_libelle: 'aucune', libelle_cols: [] }, m); if (m.type !== 'soldes') F.map.type = 'operations'; F.known = false; F.ai = true; if (m.banque && (S.banks || []).some(b => b.name === m.banque) && !F.userBank) F.bank = m.banque; }); };
  try {
    let j = await aiTool(sys, head0 + todo.map(({ F, k }) => rbPrompt(F, k)).join('\n\n'), 'lecture_csv', schema, 3000, AI_MODEL); apply(j, todo); let raw = JSON.stringify(j, null, 1);
    /* contrôle par l'app ; une seule relance de Claude avec ce qui ne colle pas */
    const bad = todo.map(x => Object.assign(x, { diag: x.F.map ? rbDiag(x.F) : 'Fichier ' + x.F.name + ' : non décrit.' })).filter(x => x.diag);
    if (bad.length) { j = await aiTool(sys, head0 + bad.map(({ F, k }) => rbPrompt(F, k) + '\nVotre première description : ' + JSON.stringify(F.map) + '\nRésultat : ' + bad.find(b => b.k === k).diag + '\nCorrigez la description.').join('\n\n'), 'lecture_csv', schema, 3000, AI_MODEL); apply(j, bad); bad.forEach(({ F }) => rbDiag(F)); raw += '\n--- relance ---\n' + JSON.stringify(j, null, 1); }
    ui.aiRaw = raw.slice(0, 6000); R.read = true;
  } catch (e) { R.err = e.code ? aiErrText(e) : e.message || 'Lecture impossible.'; }
  R.step = 'files'; render();
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  /* désactivée (3.26.5) : ne fonctionne pas comme voulu ; RB_ON à true pour la réactiver */
  rbOpen: () => { if (!RB_ON) { ui.flash = 'Fonction désactivée pour l\'instant'; return; } ui.rb = { step: 'files', files: [], same: {}, ok: {}, err: '', confirm: false }; ui.rbArm = false; ui.aiRaw = ''; ui.sheet = 'rb'; },
  rbDrop: v => { ui.rb.files.splice(+v, 1); ui.rb.confirm = false; },
  rbRead: () => { const R = ui.rb; if (aiReady()) { R.confirm = true; return; } },
  rbManual: () => { ui.rb.files.forEach(F => { if (!F.map) { F.map = { type: 'operations', entete: 1, date_col: 0, date_format: rbFmt((F.R.rows[1] || [])[0] || ''), libelle_cols: [2], montant_col: 1, debit_col: -1, credit_col: -1, solde_col: -1, date_dans_libelle: 'aucune' }; F.n = rbOps(F).length; } }); },
  rbNext: () => { const R = ui.rb; if (!rbReady()) { R.err = 'Chaque fichier doit avoir un compte et des opérations lues.'; return; } R.err = ''; R.step = 'check'; },
  rbNo: () => { ui.rb.confirm = false; },
  rbAvisAsk: () => { ui.rb.avisConfirm = true; ui.rb.avis = null; },
  rbAvisNo: () => { ui.rb.avisConfirm = false; },
  rbAvisGo: () => { ui.rb.avisConfirm = false; rbAvis(); return true; },
  rbGo: () => { ui.rb.confirm = false; rbAsk(); return true; },
  rbBack: () => { ui.rb.step = 'files'; ui.rb.ok = {}; },
  rbSave: () => { const X = rbCompute(); if (X.err || !X.B.every(b => ui.rb.ok[b.n] && b.short == null)) return;
    const name = 'solde-sauvegarde-avant-reconstitution-' + E.iso(T()) + '.json', txt = JSON.stringify(S, null, 1); let where = '';
    try { if (BR && BR.saveFile) where = BR.saveFile(name, txt); else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); where = 'Téléchargements'; } } catch (e) { ui.rb.err = 'Sauvegarde impossible : rien n\'a été ajouté.'; ui.rb.step = 'files'; return; }
    const n = E.copy(S), batch = 'rb' + Date.now(), dly = X.A.dly != null ? X.A.dly : S.daily.amount;
    const add = X.points.map((p, z) => ({ i: p.d, at: new Date(E.iso(p.d) + 'T22:00:00').getTime(), est: 0, after: Object.values(p.bal).reduce((a, b) => a + b, 0), dly, rec: batch, ops: p.ops, banks: X.B.map(b => ({ name: b.n, before: z ? X.points[z - 1].bal[b.n] : p.bal[b.n], after: p.bal[b.n] })), done: [], late: [], early: [], pass: [] }));
    add.forEach(l => { l.est = l.after; });
    n.log = n.log.filter(l => !l.rec).concat(add).sort((a, b) => hTs(a) - hTs(b));
    auditSrc = 'Historique reconstitué'; ui.rb = null; commit(n, add.length + ' soldes ajoutés · sauvegarde dans ' + (where || 'Téléchargements')); return true; },
  rbRemove: () => { if (!ui.rbArm) { ui.rbArm = true; return; } ui.rbArm = false; const n = E.copy(S), k = n.log.filter(l => l.rec).length; n.log = n.log.filter(l => !l.rec); commit(n, k + ' soldes reconstitués retirés'); }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  rbBank: (el, k) => { const F = ui.rb.files[+el.dataset.v]; F.bank = el.value; F.userBank = true; ui.rb.err = ''; return render(); },
  rbCol: (el, k) => { const [i, f] = el.dataset.v.split('|'), F = ui.rb.files[+i], M = F.map; if (f === 'flip') M.flip = el.checked; else if (f === 'entete') M.entete = Math.max(0, (parseInt(el.value, 10) || 1) - 1); else if (f === 'libelle') M.libelle_cols = [Number(el.value)]; else if (f === 'date_format' || f === 'type') M[f] = el.value; else M[f] = Number(el.value); if (f === 'type' && el.value === 'soldes' && ci(M.solde_col) < 0) M.solde_col = 1; F.known = false; F.ai = false; F.vok = null; F.n = rbOps(F).length; return render(); },
  rbSame: (el, k) => { ui.rb.same[el.dataset.v] = el.checked; ui.rb.ok[el.dataset.v] = false; ui.rb.avis = null; return render(); },
  rbOk: (el, k) => { ui.rb.ok[el.dataset.v] = el.checked; return render(); }
});
/* Historique · mode inspection (option) : écart par compte, journal des modifications, cohérence, rapprochement d'un compte.
   Dépend de : hChain, journal d'audit (socle/etat.js), virements. */
/* comptes d'une saisie : ceux non saisis gardent leur dernière valeur connue (saisies d'avant la 3.28.1, qui ne les enregistraient pas) */
function lBanks(l) {
  const out = (l.banks || []).slice(), L = (S.log || []).filter(x => !x.err && hTs(x) <= hTs(l)).sort((a, b) => hTs(b) - hTs(a));
  (S.banks || []).forEach(b => { if (out.some(x => x.name === b.name)) return; const p = L.find(x => (x.banks || []).some(y => y.name === b.name && !y.same)); const v = p ? p.banks.find(y => y.name === b.name).after : null; if (v != null) out.push({ name: b.name, before: v, after: v, same: 1 }); });
  return out;
}
const insOn = () => !!(S && S.settings && S.settings.inspect);
const bankIdOf = name => { const b = (S.banks || []).find(x => x.name === name); return b ? 'cc:' + b.id : null; };
/* virements connus entre deux saisies, rattachés à leurs comptes (immédiats par horodatage, programmés par date et libellé) */
function insMoves(c) {
  const t0 = hTs(c.prev.l), t1 = hTs(c.l), labs = (c.pass || []).filter(o => o.k === 'move').map(o => o.l);
  return (S.moves || []).filter(m => m.prog ? m.i >= c.prev.l.i && m.i <= c.l.i && labs.includes(m.lab || 'Virement') : m.t > t0 && m.t <= t1);
}
/* par compte : solde à la saisie précédente + virements connus = attendu. Les opérations passées et le quotidien n'ont pas de compte :
   ils sont comptés sur le compte saisi qui a le plus bougé (le plus souvent le seul). Ainsi la somme des écarts par compte égale l'écart
   de la saisie : un virement de 120 € prévu ne fait plus paraître 120 € d'écart sur le compte qui l'a payé. */
function insBanks(c) {
  const M = insMoves(c), other = (c.pass || []).filter(o => o.k !== 'move'), daily = c.daily || 0, U = other.reduce((t, o) => t + o.a, 0) + daily;
  const rows = lBanks(c.l).map(b => { const pb = lBanks(c.prev.l).find(x => x.name === b.name), id = bankIdOf(b.name), mv = M.filter(m => id && (m.from === id || m.to === id)).map(m => ({ l: m.lab || 'Virement', a: m.to === id ? m.amount : -m.amount })), known = mv.reduce((t, x) => t + x.a, 0), base = pb ? pb.after : null;
    return { n: b.name, base, mv, known, after: b.after, same: !!b.same, gap: base == null ? null : b.after - base - known }; });
  const G = rows.filter(r => r.gap != null), moved = G.filter(r => !r.same), tgt = (other.length || daily) ? moved.slice().sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))[0] || G[0] || null : null;
  rows.forEach(r => { const u = r === tgt ? U : 0; r.own = r === tgt ? { ops: other, daily } : null; r.exp = r.base == null ? null : r.base + r.known + u; if (r.gap != null) r.gap -= u; });
  const sumAbs = G.reduce((t, r) => t + Math.abs(r.gap), 0), top = G.slice().sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))[0];
  const main = top && rows.length > 1 && Math.abs(top.gap) >= 500 && Math.abs(top.gap) >= sumAbs * .6 ? top : null;
  return { rows, other, tgt, several: moved.length > 1, main };
}
function insBlock(c) {
  const X = insBanks(c), t0 = hTs(c.prev.l), t1 = hTs(c.l), AU = audLoad().filter(a => a.t > t0 + 5000 && a.t <= t1 + 60000);
  const row = r => `<div class="ins-r"><div style="display:flex;align-items:center;gap:8px">${bankBadge(r.n, 20)}<span class="grow">${esc(r.n)}${r.same ? ' <span class="mut" style="font-size:12px">· non saisi, inchangé</span>' : ''}</span>${r.gap == null ? '<span class="mut" style="font-size:12px">nouveau compte</span>' : `<strong class="${Math.abs(r.gap) <= 100 ? '' : tone(r.gap)}">${signed(r.gap)}</strong>`}</div>
<div class="sub">${r.same && !r.own ? 'Non saisi cette fois : gardé à ' + money(r.after) + (r.mv.length ? r.mv.map(x => ' · ' + esc(x.l) + ' ' + signed(x.a)).join('') : '') : r.base == null ? 'Saisi ' + money(r.after) : money(r.base) + ' à la saisie précédente' + r.mv.concat(r.own ? r.own.ops : []).map(x => ' · ' + esc(x.l) + ' ' + signed(x.a)).join('') + (r.own && r.own.daily ? ' · quotidien ' + signed(r.own.daily) : '') + ' → attendu ' + money(r.exp) + ' · saisi ' + money(r.after)}</div>${r.gap != null && !r.same ? `<button class="link" data-a="rcOpen" data-v="${c.k}|${esc(r.n)}" style="font-size:12.5px;align-self:flex-start">Rapprocher avec la banque</button>` : ''}</div>`;
  return `<div class="ins"><div class="ins-h">Inspection · écart par compte</div>${X.rows.map(row).join('')}
${X.tgt ? `<div class="sub">Opérations et quotidien n'ont pas de compte : ils sont comptés sur ${esc(X.tgt.n)}${X.several ? ', le compte qui a le plus bougé' : ''}. Le total des écarts est celui de la saisie.</div>` : ''}
${X.main ? `<div class="ins-main">L'écart vient surtout de ${esc(X.main.n)} (${signed(X.main.gap)}).</div>` : ''}
${AU.length ? `<div class="ins-h" style="margin-top:4px">Soldes modifiés entre les deux saisies</div>${AU.map(audRow).join('')}` : ''}</div>`;
}
const audRow = a => `<div class="aud"><span class="mut" style="font-size:12px">${dm(Math.floor((a.t - new Date(a.t).getTimezoneOffset() * 60000) / 864e5))} ${new Date(a.t).getHours()} h ${String(new Date(a.t).getMinutes()).padStart(2, '0')} · ${esc(a.s)}</span>${a.c.map(x => `<span style="font-size:13px">${esc(x.n)} ${money(x.a)} → ${money(x.z)} <span class="${tone(x.z - x.a)}">(${signed(x.z - x.a)})</span></span>`).join('')}</div>`;
function audSheet() {
  const A2 = audLoad().slice().reverse();
  return head('Journal des modifications') + `<div class="mut">Chaque changement d'un solde bancaire dans l'app : mise à jour, virement, annulation, import, crayon… Gardé sur ce téléphone, hors sauvegarde.</div>${A2.length ? A2.slice(0, 120).map(audRow).join('') : '<div class="mut">Rien pour l\'instant : le journal commence avec cette version.</div>'}`;
}
/* Vérifier la cohérence */
function insCheck() {
  const out = [], ok = (x, l) => out.push({ ok: x, l }), L = S.log || [], last = L.filter(l => l.after != null && !l.err).slice(-1)[0], t = T();
  if (last) {
    const LB = lBanks(last);
    const sum = LB.reduce((a, b) => a + b.after, 0);
    ok(!LB.length || Math.abs(sum - last.after) <= 1, LB.length && Math.abs(sum - last.after) > 1 ? `Dernière saisie : le total (${money(last.after)}) ne correspond pas à la somme des comptes (${money(sum)}).` : 'Dernière saisie : total égal à la somme des comptes.');
    const lastAt = hTs(last), bad = [];
    (S.banks || []).forEach(b => { const lb = LB.find(x => x.name === b.name); if (!lb) return; const id = 'cc:' + b.id, mv = (S.moves || []).filter(m => m.applied && !m.hist && !m.prog && m.t > lastAt && (m.from === id || m.to === id)).reduce((a, m) => a + (m.to === id ? m.amount : -m.amount), 0), exp = lb.after + mv; if (Math.abs(exp - b.balance) > 1) bad.push(`${b.name} : ${money(b.balance)} dans l'app, ${money(exp)} attendu (saisie ${money(lb.after)}${mv ? ' ' + signed(mv) + ' de virements' : ''})`); });
    ok(!bad.length, bad.length ? 'Soldes actuels : ' + bad.join(' ; ') + '. Voir le journal des modifications.' : 'Soldes actuels : égaux à la dernière saisie plus les virements faits depuis.');
    const miss = (S.banks || []).filter(b => !LB.some(x => x.name === b.name)).map(b => b.name);
    if (miss.length) ok(false, 'Absent de la dernière saisie : ' + miss.join(', ') + '.');
  } else ok(true, 'Aucune saisie à vérifier pour l\'instant.');
  const M = S.moves || [], dup = [];
  M.forEach((a, x) => M.forEach((b, y) => { if (y <= x || a.from !== b.from || a.to !== b.to || a.amount !== b.amount) return; if (a.i === b.i || (a.t && b.t && Math.abs(a.t - b.t) < 600000)) dup.push(`${money(a.amount)} ${addrName(a.from)} → ${addrName(a.to)} le ${dm(a.i)}`); }));
  ok(!dup.length, dup.length ? 'Virement peut-être en double : ' + dup.join(' ; ') + '.' : 'Aucun virement en double.');
  const both = []; L.forEach(l => { const late = (l.late || []).map(x => hOp(x).l); (l.done || []).forEach(d => { const n = String(d).replace(' (date supposée)', ''); if (late.includes(n)) both.push(n + ' le ' + dm(l.i)); }); });
  ok(!both.length, both.length ? 'Opération à la fois passée et en retard dans une même saisie : ' + both.join(' ; ') + '.' : 'Aucune opération comptée à la fois passée et en retard.');
  const X = S.extras || [], dx = []; X.forEach((a, x) => { if (X.some((b, y) => y > x && b.i === a.i && b.amount === a.amount && b.label === a.label)) dx.push(a.label + ' le ' + dm(a.i)); const r = (S.monthly || []).find(r => r.on && r.amount === a.amount && r.label === a.label && E.parts(a.i).d === r.day); if (r) dx.push(a.label + ' le ' + dm(a.i) + ' (aussi en mensuel)'); });
  ok(!dx.length, dx.length ? 'Opération peut-être en double : ' + dx.join(' ; ') + '.' : 'Aucune opération en double.');
  return out;
}
function chkSheet() {
  const R = insCheck(), bad = R.filter(r => !r.ok).length;
  return head('Vérifier la cohérence') + `<div class="ins-main" style="${bad ? '' : 'color:#0F7A36'}">${bad ? bad + ' point' + (bad > 1 ? 's' : '') + ' à regarder' : 'Tout est cohérent'}</div>${R.map(r => `<div class="chk"><span class="chk-i ${r.ok ? 'ok' : 'ko'}" aria-hidden="true">${r.ok ? '✓' : '!'}</span><span>${esc(r.l)}</span></div>`).join('')}<div class="mut" style="font-size:12px">Ces contrôles relisent vos données ; ils ne changent rien.</div>`;
}
/* Rapprocher un compte : opérations de la banque tapées → reste inexpliqué */
function rcAmounts(txt) { return (String(txt || '').replace(/−/g, '-').match(/[+-]?\s*\d[\d\s ]*(?:[.,]\d{1,2})?/g) || []).map(x => { const pos = /^\+/.test(x.trim()), v = Math.round(Number(x.replace(/[+\-\s ]/g, '').replace(',', '.')) * 100); return v ? (pos ? v : -v) : 0; }).filter(Boolean); }
function rcCtx() { const f = ui.form, c = hChain().find(z => z.k === f.k); if (!c || !c.prev) return null; const r = insBanks(c).rows.find(x => x.n === f.bank); return r && r.base != null ? { c, r } : null; }
function rcRes() {
  const x = rcCtx(); if (!x) return ''; const { c, r } = x, A2 = rcAmounts(ui.form.txt), real = r.after - r.base, typed = A2.reduce((a, b) => a + b, 0), left = real - typed;
  return `<div class="hl-calc-box">
<div class="hl-calc"><span class="grow">Variation de ${esc(r.n)}<span class="sub">de ${money(r.base)} à ${money(r.after)}</span></span><span>${signed(real)}</span></div>
<div class="hl-calc"><span class="grow">Opérations de la banque<span class="sub">${A2.length ? A2.length + ' montant' + (A2.length > 1 ? 's' : '') + ' : ' + A2.map(signed).join(' · ') : 'aucune pour l\'instant'}</span></span><span>${signed(typed)}</span></div>
<div class="hl-calc tot"><span class="grow">Inexpliqué<span class="sub">${Math.abs(left) <= 1 ? 'tout est expliqué' : left > 0 ? esc(r.n) + ' a ' + money(left) + ' de plus que ces opérations : une rentrée, une opération annulée, ou un solde lu différemment (comptable / à venir)' : esc(r.n) + ' a ' + money(-left) + ' de moins : une opération manque à la liste'}</span></span><span class="${Math.abs(left) <= 1 ? '' : tone(left)}">${signed(left)}</span></div></div>`;
}
function rcSheet() {
  const x = rcCtx(); if (!x) { ui.sheet = null; return ''; } const { c, r } = x;
  return head('Rapprocher ' + esc(r.n)) + `<div class="mut">Du ${dm(c.prev.l.i)}${hHm(c.prev.l) ? ' ' + hHm(c.prev.l) : ''} au ${dm(c.l.i)}${hHm(c.l) ? ' ' + hHm(c.l) : ''}. Tapez les montants que la banque affiche sur cette période, séparés par des espaces ou des retours à la ligne. Sans signe, c'est un débit ; « + » pour une rentrée.</div>
${r.mv.length || (r.own && r.own.ops.length) ? `<div style="display:flex;flex-wrap:wrap;gap:6px">${r.mv.concat(r.own ? r.own.ops : []).map(m => `<button class="btn" style="min-height:32px;font-size:12.5px" data-a="rcAdd" data-v="${m.a}">${esc(m.l)} ${signed(m.a)}</button>`).join('')}</div>` : ''}
<textarea class="in" id="rc-txt" rows="3" style="text-align:left;resize:vertical;font-size:16px" placeholder="ex. -105  -12,50  +20" data-in="rc" aria-label="Montants de la banque">${esc(ui.form.txt || '')}</textarea>
<div id="rc-res">${rcRes()}</div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  chkOpen: () => { ui.sheet = 'chk'; },
  audOpen: () => { ui.sheet = 'aud'; },
  rcOpen: v => { const i = String(v).indexOf('|'); ui.form = Object.assign(nf(), { k: +String(v).slice(0, i), bank: String(v).slice(i + 1), txt: '' }); ui.sheet = 'rc'; },
  rcAdd: v => { const f = ui.form, a = Number(v); f.txt = ((f.txt || '').trim() + ' ' + (a > 0 ? '+' : '-') + (Math.abs(a) / 100).toFixed(2).replace('.', ',')).trim(); }
});
/* Prévisionnel · sommes à recevoir : montant sûr, environ ou fourchette, échéance floue ; « C'était… ? » sur une hausse inexpliquée ; feuille.
   Dépend de : historique (hSpend, hChain), formats.
   Règle : jamais dans le reste à vivre ; une fois reçue, la somme compte comme opération passée dans l'historique. */
/* À recevoir : sommes dues (remboursement, prime décalée), montant sûr, approximatif ou en fourchette, échéance floue.
   Les règles de calcul sont dans calc/previsionnel.js (PV) ; ici, les mêmes noms appliqués à S et à aujourd'hui, et le texte affiché. */
const rvPend = () => PV.rvPend(S);
const rvMid = PV.rvMid;
const rvAmt = r => r.mode === 'range' ? money(r.lo) + ' à ' + money(r.hi) : (r.mode === 'about' ? '≈ ' : '') + money(r.a);
const rvLate = r => PV.rvLate(r, T());
const rvDueTxt = r => { if (r.due === 'none' || r.dueI == null) return 'Échéance inconnue'; const p = E.parts(r.dueI), y = p.y !== E.parts(T()).y ? ' ' + p.y : ''; return r.due === 'year' ? 'D\'ici la fin de l\'année' + y : 'D\'ici fin ' + MOIS_L[p.m] + y; };
const rvTot = () => PV.rvTot(S, T());
const rvFit = PV.rvFit, rvMatch = PV.rvMatch;
/* hausse inexpliquée : le solde a monté sans opération prévue, ou un écart positif proche d'une somme attendue */
const rvRise = c => !!c && c.tot != null && !c.err && !c.rec && !c.gap && !!c.prev && rvPend().length > 0 && (hSpend(c) < -500 || (c.ord >= 1000 && rvPend().some(r => rvMatch(r, c.ord))));
function rvAsk(c, home) {
  if (!rvRise(c)) return ''; const x = Math.max(0, Math.round(c.ord)), P = rvPend().slice().sort((a, b) => (rvMatch(b, x) - rvMatch(a, x)) || Math.abs(rvMid(a) - x) - Math.abs(rvMid(b) - x));
  return `<div class="rv-ask${home ? ' home' : ''}"><div class="rv-q">${home ? `<strong>${money(x)} de plus que prévu</strong> depuis la saisie du ${dm(c.prev.l.i)}${hHm(c.prev.l) ? ' ' + hHm(c.prev.l) : ''}. C'était…` : 'Une somme attendue ? C\'était…'}</div><div class="rv-chips">${P.map(r => `<button class="rv-chip${rvMatch(r, x) ? ' fit' : ''}" data-a="rvGot" data-v="${r.id}:${c.k}"><span>${esc(r.name)}</span><span class="rv-chip-a">${rvAmt(r)}</span></button>`).join('')}${home ? `<button class="rv-chip no" data-a="rvNo" data-v="${c.k}">Rien de tout ça</button>` : ''}</div></div>`;
}
function recvSheet() {
  const f = ui.form, r = f.id ? (S.recv || []).find(x => x.id === f.id) : null, P = E.parts(T());
  const seg = (k, L) => `<div class="segs">${L.map(([v, l]) => `<button class="seg${f[k] === v ? ' on' : ''}" data-a="formSet" data-k="${k}" data-v="${v}" aria-pressed="${f[k] === v}">${l}</button>`).join('')}</div>`;
  const months = Array.from({ length: 12 }, (_, k) => { const y = P.y + Math.floor((P.m + k) / 12), m = (P.m + k) % 12; return [y + '-' + String(m + 1).padStart(2, '0'), MOIS[m] + (y !== P.y && (m === 0 || k === 0) ? ' ' + y : '')]; });
  const chip = (k, v, l, extra) => `<button class="rv-pick${f[k] === v ? ' on' : ''}" data-a="formSet" data-k="${k}" data-v="${esc(v)}" aria-pressed="${f[k] === v}">${extra || ''}${l}</button>`;
  const amt = f.mode === 'range' ? `<div class="rv-range"><div><div class="mut">Au moins</div>${amountBox('r-lo', f.lo, 'data-in="form" data-v="lo" aria-label="Au moins"', 'slim plus', '+')}</div><div><div class="mut">Au plus</div>${amountBox('r-hi', f.hi, 'data-in="form" data-v="hi" aria-label="Au plus"', 'slim plus', '+')}</div></div>` : amountBox('r-a', f.a, 'data-in="form" data-v="a" aria-label="Montant"', 'plus', f.mode === 'about' ? '≈' : '+');
  const got = !r ? '' : r.got ? `<div class="rv-done"><div><strong>Reçue le ${dm(r.got.i)}</strong><span class="sub">Comptée comme opération passée dans l'historique des soldes.</span></div>${amountBox('r-ga', f.ga, 'data-in="form" data-v="ga" aria-label="Montant reçu"', 'slim plus', '+')}<button class="link" data-a="recvUndo" style="align-self:flex-start">Pas encore reçue, finalement</button></div>`
    : f.gotOpen ? `<div class="rv-done"><strong>Marquer comme reçue</strong>${amountBox('r-ga', f.ga, 'data-in="form" data-v="ga" aria-label="Montant reçu"', 'slim plus', '+')}${field('Arrivée le', 'r-gd', 'gd', 'date', `max="${E.iso(T())}"`)}<button class="btn pri" data-a="recvGot" style="align-self:flex-start">Valider la réception</button></div>`
    : `<button class="row" data-a="formSet" data-k="gotOpen" data-v="1" style="min-height:48px"><span class="grow">Elle est arrivée ?<span class="sub">À défaut, l'app vous le proposera quand votre solde montera sans raison.</span></span><span class="mut">›</span></button>`;
  return head(f.id ? 'À recevoir' : 'Une somme à recevoir') + field('Pour quoi', 'r-name', 'name', 'text', 'placeholder="Remboursement TCO" maxlength="40"') +
    `<div class="rv-blk"><div class="rv-l">Montant</div>${seg('mode', [['sure', 'Sûr'], ['about', 'Environ'], ['range', 'Fourchette']])}${amt}</div>` +
    `<div class="rv-blk"><div class="rv-l">Échéance</div>${seg('due', [['month', 'Ce mois-ci'], ['by', 'D\'ici…'], ['year', 'Fin d\'année'], ['none', 'Inconnue']])}${f.due === 'by' ? `<div class="rv-picks">${months.map(([v, l]) => chip('dueM', v, l)).join('')}</div>` : ''}<div class="sub">${f.due === 'none' ? 'Aucune relance.' : 'Une relance dans la notification du jour si rien n\'est arrivé à l\'échéance.'}</div></div>` +
    (S.banks.length > 1 ? `<div class="rv-blk"><div class="rv-l">Sur quel compte</div><div class="rv-picks">${chip('bank', '', 'Peu importe')}${S.banks.map(b => chip('bank', b.name, esc(b.name), bankBadge(b.name, 18))).join('')}</div></div>` : '') +
    got + (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') +
    `<div class="mut" style="font-size:12.5px">Rien n'est compté dans votre reste à vivre avant l'arrivée de la somme.</div><div style="display:flex;justify-content:space-between;align-items:center">${f.id ? '<button class="btn danger" data-a="deleteRecv">Supprimer</button>' : '<span></span>'}<button class="btn pri" data-a="saveRecv">Enregistrer</button></div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  newRecv: () => { const P = E.parts(T()), y = P.y + Math.floor((P.m + 1) / 12), m = (P.m + 1) % 12; ui.form = Object.assign(nf(), { name: '', mode: 'about', a: '', lo: '', hi: '', due: 'none', dueM: y + '-' + String(m + 1).padStart(2, '0'), bank: '' }); ui.sheet = 'recv'; },
  openRecv: v => { const r = (S.recv || []).find(x => x.id === v); if (!r) return; const p = r.dueI != null ? E.parts(r.dueI) : E.parts(T() + 31); ui.form = Object.assign(nf(), { id: r.id, name: r.name, mode: r.mode, a: r.a ? plain(r.a) : '', lo: r.lo ? plain(r.lo) : '', hi: r.hi ? plain(r.hi) : '', due: r.due, dueM: p.y + '-' + String(p.m + 1).padStart(2, '0'), bank: r.bank || '', ga: plain(r.got ? r.got.a : rvMid(r)), gd: E.iso(T()) }); ui.sheet = 'recv'; },
  goRecv: () => { ui.tab = 'settings'; ui.sub = 'trips'; ui.view = null; window.scrollTo(0, 0); },
  saveRecv: () => {
    const f = ui.form, a = parse(f.a), lo = parse(f.lo), hi = parse(f.hi), P = E.parts(T()), name = (f.name || '').trim();
    if (!name) { f.error = 'Dites à quoi correspond cette somme.'; return; }
    if (f.mode === 'range') { if (!(lo > 0) || !(hi > lo)) { f.error = 'Indiquez une fourchette : au moins, puis au plus.'; return; } } else if (!(a > 0)) { f.error = 'Indiquez un montant.'; return; }
    const end = (y, m) => E.monthDay(y, m + 1, 1) - 1, [dy, dmo] = String(f.dueM || '').split('-').map(Number);
    const dueI = f.due === 'month' ? end(P.y, P.m) : f.due === 'year' ? end(P.y, 11) : f.due === 'by' && dy ? end(dy, dmo - 1) : null;
    const n = E.copy(S); n.recv = n.recv || []; const old = f.id ? n.recv.find(x => x.id === f.id) : null;
    const r = { id: f.id || 'r' + Date.now(), name, mode: f.mode, a: f.mode === 'range' ? null : a, lo: f.mode === 'range' ? lo : null, hi: f.mode === 'range' ? hi : null, due: f.due, dueI, bank: f.bank || '', got: old ? old.got : null };
    if (r.got && parse(f.ga) > 0) r.got = Object.assign({}, r.got, { a: parse(f.ga) });
    if (old) Object.assign(old, r); else n.recv.push(r); commit(n, f.id ? 'Somme à recevoir modifiée' : 'Ajoutée à recevoir : hors reste à vivre'); return true;
  },
  deleteRecv: () => { const n = E.copy(S), id = ui.form.id; n.recv = (n.recv || []).filter(x => x.id !== id); commit(n, 'Somme à recevoir supprimée'); return true; },
  recvGot: () => { const f = ui.form, a = parse(f.ga), i = f.gd ? E.toDay(f.gd) : NaN; if (!(a > 0)) { f.error = 'Indiquez le montant reçu.'; return; } if (!(i <= T())) { f.error = 'Indiquez une date passée.'; return; }
    const n = E.copy(S), r = n.recv.find(x => x.id === f.id); r.got = { t: i === T() ? Date.now() : new Date(E.iso(i) + 'T12:00:00').getTime(), a, i }; commit(n, r.name + ' reçue : ' + fmt(a)); return true; },
  recvUndo: () => { const n = E.copy(S), r = n.recv.find(x => x.id === ui.form.id); r.got = null; commit(n, r.name + ' : de nouveau attendue'); return true; },
  rvGot: v => { const [id, k] = String(v).split(':'), c = hChain().find(z => String(z.k) === k), n = E.copy(S), r = (n.recv || []).find(x => x.id === id); if (!c || !r) return; const a = rvFit(r, Math.max(0, Math.round(c.ord)));
    r.got = { t: hTs(c.l) - 60000, a, i: c.l.i }; commit(n, r.name + ' reçue : ' + fmt(a) + ', comptée dans l\'historique'); return true; },
  rvNo: v => { const n = E.copy(S); if (n.log[+v]) n.log[+v].rq = 1; commit(n, ''); return true; }
});
/* Prévisionnel · dépenses à débiter (faites, pas encore prélevées) et leur feuille.
   Règle : purement informatif, ni reste à vivre ni historique. */
/* À débiter : dépenses faites, pas encore prélevées. Purement informatif : ni reste à vivre, ni historique ; la prochaine saisie les verra une fois débitées.
   S.pend = [{ id, name, a, i (jour de la dépense), bank, done: { i } | null }] */
const pdPend = () => PV.pdPend(S), pdTot = () => PV.pdTot(S); /* calc/previsionnel.js */
function pendSheet() {
  const f = ui.form, x = f.id ? (S.pend || []).find(z => z.id === f.id) : null, chip = (v, l, extra) => `<button class="rv-pick${f.bank === v ? ' on' : ''}" data-a="formSet" data-k="bank" data-v="${esc(v)}" aria-pressed="${f.bank === v}">${extra || ''}${l}</button>`;
  return head(f.id ? 'À débiter' : 'Une dépense à débiter') + field('Pour quoi', 'p-name', 'name', 'text', 'placeholder="Restaurant, chèque" maxlength="40"') + amountBox('p-a', f.a, 'data-in="form" data-v="a" aria-label="Montant"', '', '−') + field('Payée le', 'p-i', 'i', 'date', `max="${E.iso(T())}"`) +
    (S.banks.length > 1 ? `<div class="rv-blk"><div class="rv-l">Sur quel compte</div><div class="rv-picks">${chip('', 'Peu importe')}${S.banks.map(b => chip(b.name, esc(b.name), bankBadge(b.name, 18))).join('')}</div></div>` : '') +
    (x ? x.done ? `<div class="rv-done"><strong>Débitée le ${dm(x.done.i)}</strong><button class="link" data-a="pendUndo" style="align-self:flex-start">Pas encore débitée, finalement</button></div>` : `<button class="btn" data-a="pendDone" style="align-self:flex-start">Elle est débitée</button>` : '') +
    (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') + `<div class="mut" style="font-size:12.5px">Simple rappel : rien n'est compté dans le reste à vivre. Une fois débitée, votre prochaine mise à jour des soldes l'inclut.</div><div style="display:flex;justify-content:space-between;align-items:center">${f.id ? '<button class="btn danger" data-a="deletePend">Supprimer</button>' : '<span></span>'}<button class="btn pri" data-a="savePend">Enregistrer</button></div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  newPend: () => { ui.form = Object.assign(nf(), { name: '', a: '', i: E.iso(T()), bank: '' }); ui.sheet = 'pend'; },
  openPend: v => { const x = (S.pend || []).find(z => z.id === v); if (!x) return; ui.form = Object.assign(nf(), { id: x.id, name: x.name, a: plain(x.a), i: E.iso(x.i), bank: x.bank || '' }); ui.sheet = 'pend'; },
  savePend: () => { const f = ui.form, a = Math.abs(parse(f.a)), i = f.i ? E.toDay(f.i) : T(), name = (f.name || '').trim();
    if (!name) { f.error = 'Dites à quoi correspond cette dépense.'; return; } if (!(a > 0)) { f.error = 'Indiquez un montant.'; return; } if (!(i <= T())) { f.error = 'Indiquez une date passée.'; return; }
    const n = E.copy(S); n.pend = n.pend || []; const old = f.id ? n.pend.find(z => z.id === f.id) : null, x = { id: f.id || 'd' + Date.now(), name, a, i, bank: f.bank || '', done: old ? old.done : null };
    if (old) Object.assign(old, x); else n.pend.push(x); commit(n, f.id ? 'Dépense modifiée' : 'À débiter : hors reste à vivre'); return true; },
  pendDone: () => { const n = E.copy(S), x = (n.pend || []).find(z => z.id === ui.form.id); if (!x) return; x.done = { i: T() }; commit(n, x.name + ' débitée'); return true; },
  pendUndo: () => { const n = E.copy(S), x = (n.pend || []).find(z => z.id === ui.form.id); if (!x) return; x.done = null; commit(n, x.name + ' : de nouveau à débiter'); return true; },
  deletePend: () => { const n = E.copy(S), id = ui.form.id; n.pend = (n.pend || []).filter(z => z.id !== id); commit(n, 'Dépense supprimée'); return true; }
});
/* Prévisionnel · voyages : vue d'un voyage, feuilles du voyage et de ses dépenses.
   Dépend de : E.tripAt, E.tripRest (calc/engine.js), la répartition du budget par jour dans calc/history.js (tripDly).
   Règle : le budget est réservé ; pendant le séjour le quotidien est suspendu et remplacé par le budget du voyage, réparti par jour. */
const tripOf = id => (S.trips || []).find(x => x.id === id);
function tripView() {
  const tr = tripOf(ui.tripId); if (!tr) { ui.view = null; return home(); }
  const t = T(), ex = S.extras.filter(e => e.trip === tr.id).sort((a, b) => b.i - a.i), spent = -ex.reduce((a, e) => a + e.amount, 0), rest = tr.budget - spent, len = tr.end - tr.start + 1;
  const left = t > tr.end ? 0 : tr.end - Math.max(t, tr.start) + 1, per = left ? Math.round(rest / left) : null, target = tr.budget / len, parts = fmt(rest).split(',');
  const day = [...Array(len)].map((_, k) => -ex.filter(e => e.i === tr.start + k).reduce((a, e) => a + e.amount, 0)), mx = Math.max(target * 1.4, ...day, 1), W = 340, H = 90, bw = W / len;
  const SD = (S.log || []).length ? weekDays(tr.start, len) : [], cov = SD.reduce((x, d) => x + d.cov, 0), sold = Math.round(SD.reduce((x, d) => x + d.spent, 0)), gap = tr.budget - spent, gw = ecartWord(gap);
  const solde = cov > 0 ? `<div style="font-size:13px;margin-top:6px;color:#DCE0FF;line-height:1.35">Selon vos soldes : environ ${money(sold)} dépensés ${t > tr.end ? 'pendant le voyage' : 'depuis le départ'}${SD.filter(d => d.cov > 0).length < Math.min(len, t - tr.start + 1) ? ' (sur ' + days(SD.filter(d => d.cov > 0).length) + ' couverts par vos saisies)' : ''}, contre ${money(spent)} saisis${Math.abs(sold - spent) > 1000 ? ' : ' + (sold > spent ? 'des dépenses manquent peut-être' : 'saisies au-dessus du réel') : ''}.</div>` : '';
  const bilan = t > tr.end ? `<div class="bleed blue" style="padding:14px 18px;margin-top:16px"><div class="mut">Bilan du voyage</div><div class="num" style="font-size:44px">${gw === 'dans le prévu' ? 'Dans le prévu' : (gap < 0 ? '−' : '+') + money(Math.abs(gap))}</div><div class="mut" style="font-size:12px">${money(spent)} dépensés sur ${money(tr.budget)}, soit ${money(Math.round(spent / len))} par jour pour ${money(Math.round(target))} prévus${gw === 'dans le prévu' ? '' : ' · ' + gw}</div>${solde}</div>` : '';
  const status = t < tr.start ? 'Départ dans ' + days(tr.start - t) : t > tr.end ? 'Voyage terminé' : 'Jour ' + (t - tr.start + 1) + ' sur ' + len;
  return `<main class="page" style="gap:0"><div style="display:flex;justify-content:space-between;align-items:center"><button class="link" data-a="view" data-v="">‹ Solde</button><button class="btn" data-a="editTrip" data-v="${tr.id}">Modifier</button></div>
<div style="margin-top:8px;font-size:13px" class="mut">✈️ ${esc(tr.name)} · du ${dm(tr.start)} au ${dm(tr.end)} · ${status}</div>
<div class="num" style="white-space:nowrap;color:${rest < 0 ? '#C8261B' : '#101114'}">${S.settings.hidden ? '<span style="font-size:86px">••••</span>' : `<span style="font-size:86px">${parts[0]}</span><span style="font-size:38px">,${parts[1]}</span>`}</div>
<div class="mut">restent sur ${money(tr.budget)} de budget</div>
<div style="height:10px;border-radius:5px;background:#E3E4E8;margin-top:10px;overflow:hidden"><div style="height:10px;width:${Math.min(100, Math.max(0, spent / tr.budget * 100)).toFixed(1)}%;background:${rest < 0 ? '#C8261B' : '#2236D9'}"></div></div>
${bilan || `<div class="bleed blue" style="padding:14px 18px;margin-top:16px"><div class="mut">${t < tr.start ? 'Par jour sur place' : 'Par jour, aujourd\'hui compris'}</div><div class="num" style="font-size:52px">${per === null ? '–' : money(t < tr.start ? Math.round(rest / len) : per)}</div><div class="mut" style="font-size:12px">Le reste du budget est retenu dans votre reste à vivre jusqu'au ${dm(tr.end)} inclus ; le quotidien est suspendu pendant le séjour.</div>${solde}</div>`}
<h2 style="margin-top:18px">Jour par jour</h2><svg viewBox="0 0 ${W} ${H}" style="width:100%;height:${H}px;display:block" role="img" aria-label="Dépenses par jour du voyage">${day.map((v, k) => `<rect x="${(k * bw + bw * .15).toFixed(1)}" y="${(H - 14 - v / mx * (H - 20)).toFixed(1)}" width="${(bw * .7).toFixed(1)}" height="${(v / mx * (H - 20)).toFixed(1)}" rx="2" fill="${v > target ? '#C8261B' : '#101114'}" ${tr.start + k > t ? 'opacity=".25"' : ''}/>`).join('')}<path d="M0 ${(H - 14 - target / mx * (H - 20)).toFixed(1)}H${W}" stroke="#2236D9" stroke-dasharray="4 3"/><text x="0" y="${H - 2}" font-size="10" fill="#575A63">${dm(tr.start)}</text><text x="${W}" y="${H - 2}" font-size="10" fill="#575A63" text-anchor="end">${dm(tr.end)}</text></svg>
<div class="mut" style="font-size:12px">Pointillés : ${money(Math.round(target))} par jour pour tenir le budget.</div>
<div style="display:flex;justify-content:space-between;align-items:center;margin-top:18px"><h2 style="margin:0">Dépenses</h2><button class="btn pri" data-a="newTripOp" data-v="${tr.id}">Ajouter</button></div>
${ex.length ? ex.map(e => `<button class="row" data-a="editTripOp" data-v="${e.id}"><span class="d">${dm(e.i)}</span><span class="grow">${esc(e.label)}</span><span class="${tone(e.amount)}">${signed(e.amount)}</span></button>`).join('') : '<div class="mut">Aucune dépense pour l\'instant. Ajoutez-les au fil du séjour, même approximatives.</div>'}</main>`;
}
function tripSheet() {
  const f = ui.form;
  return head(f.id ? 'Voyage' : 'Nouveau voyage') + field('Nom', 't-name', 'name', 'text', 'placeholder="Lisbonne"') + `<div class="two"><label class="lab" for="t-start">Départ<input id="t-start" class="in" type="date" value="${esc(f.start)}" data-in="form" data-v="start"></label><label class="lab" for="t-end">Retour<input id="t-end" class="in" type="date" value="${esc(f.end)}" data-in="form" data-v="end"></label></div>` +
    `<div class="mut">Budget total</div>` + amountBox('t-budget', f.budget, 'data-in="form" data-v="budget" aria-label="Budget"', 'minus', '−') +
    '<div class="mut">Transport et logement déjà payés ? Ne les comptez pas : seulement ce qui reste à dépenser sur place.</div>' +
    (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') + `<div style="display:flex;justify-content:space-between;align-items:center">${f.id ? '<button class="btn danger" data-a="deleteTrip">Supprimer</button>' : '<span></span>'}<button class="btn pri" data-a="saveTrip">Enregistrer</button></div>`;
}
function tripOpSheet() {
  const f = ui.form, tr = tripOf(f.tid);
  return head(f.id ? 'Dépense du voyage' : 'Dépense · ' + esc(tr.name)) + amountBox('f-amount', f.amount, 'data-in="form" data-v="amount" data-auto aria-label="Montant"', f.sign === 'in' ? 'plus' : 'minus', f.sign === 'in' ? '+' : '−') + signChips() + field('Libellé', 'f-label', 'label', 'text', 'placeholder="Restaurant"') + field('Date', 'f-date', 'date', 'date', `min="${E.iso(tr.start)}" max="${E.iso(tr.end)}"`) +
    `<div style="display:flex;flex-wrap:wrap;gap:6px">${['Restaurant', 'Courses', 'Transport', 'Visite', 'Souvenirs', 'Sortie'].map(l => `<button class="btn" style="min-height:30px;font-size:12px;padding:0 10px" data-a="formSet" data-k="label" data-v="${l}">${l}</button>`).join('')}</div>` +
    (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') + `<div style="display:flex;justify-content:space-between;align-items:center">${f.id ? '<button class="btn danger" data-a="deleteTripOp">Supprimer</button>' : '<span></span>'}<button class="btn pri" data-a="saveTripOp">Enregistrer</button></div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  openTrip: v => { ui.tripId = v; ui.view = 'trip'; ui.tab = 'home'; ui.sheet = null; window.scrollTo(0, 0); },
  newTrip: () => { ui.form = Object.assign(nf(), { name: '', start: E.iso(T() + 7), end: E.iso(T() + 10), budget: '' }); ui.sheet = 'trip'; },
  editTrip: v => { const tr = tripOf(v); ui.form = Object.assign(nf(), { id: tr.id, name: tr.name, start: E.iso(tr.start), end: E.iso(tr.end), budget: plain(tr.budget) }); ui.sheet = 'trip'; },
  saveTrip: () => {
    const f = ui.form, b = parse(f.budget), a = f.start ? E.toDay(f.start) : NaN, z = f.end ? E.toDay(f.end) : NaN;
    if (!f.name.trim()) { f.error = 'Donnez un nom au voyage.'; return; } if (!(z >= a)) { f.error = 'Le retour doit suivre le départ.'; return; } if (!(b > 0)) { f.error = 'Indiquez un budget.'; return; }
    const n = E.copy(S); n.trips = n.trips || []; const tr = { id: f.id || 't' + Date.now(), name: f.name.trim(), start: a, end: z, budget: b };
    if (f.id) Object.assign(n.trips.find(x => x.id === f.id), tr); else n.trips.push(tr);
    ui.tripId = tr.id; ui.view = 'trip'; ui.tab = 'home'; commit(n, f.id ? 'Voyage modifié' : 'Voyage créé : budget réservé'); return true;
  },
  deleteTrip: () => { const n = E.copy(S), id = ui.form.id; n.trips = n.trips.filter(x => x.id !== id); n.extras = n.extras.filter(e => e.trip !== id); ui.view = null; commit(n, 'Voyage supprimé'); return true; },
  newTripOp: v => { const tr = tripOf(v), t = T(); ui.form = Object.assign(nf(), { tid: v, sign: 'out', amount: '', label: '', date: E.iso(Math.min(Math.max(t, tr.start), tr.end)) }); ui.sheet = 'tripop'; },
  editTripOp: v => { const e = S.extras.find(x => x.id === v); ui.form = Object.assign(nf(), { tid: e.trip, id: e.id, sign: e.amount > 0 ? 'in' : 'out', amount: plain(Math.abs(e.amount)), label: e.label, date: E.iso(e.i) }); ui.sheet = 'tripop'; },
  saveTripOp: () => {
    const f = ui.form, tr = tripOf(f.tid), m = parse(f.amount), i = f.date ? E.toDay(f.date) : NaN, sg = f.sign === 'in' ? 1 : -1;
    if (!(m > 0)) { f.error = 'Indiquez un montant.'; return; } if (!(i >= tr.start && i <= tr.end)) { f.error = 'Date pendant le voyage.'; return; }
    const n = E.copy(S), x = { i, amount: sg * m, label: f.label.trim() || 'Dépense', trip: tr.id, dest: '' };
    if (f.id) Object.assign(n.extras.find(e => e.id === f.id), x); else n.extras.push(Object.assign({ id: 'x' + Date.now() }, x));
    commit(n, 'Dépense enregistrée'); return true;
  },
  deleteTripOp: () => { const n = E.copy(S); n.extras = n.extras.filter(e => e.id !== ui.form.id); commit(n, 'Dépense supprimée'); return true; }
});
/* Prévisionnel · page Réglages › Prévisionnel : à recevoir, à débiter, voyages, avec la règle du prévisionnel.
   Dépend de : previsionnel/recevoir.js, debiter.js, voyages.js. */
/* sous-page Réglages › Prévisionnel (à recevoir, à débiter, voyages) */
function pageTrips() {
  const P = rvPend().slice().sort((a, b) => rvLate(b) - rvLate(a) || (a.dueI == null) - (b.dueI == null) || (a.dueI || 0) - (b.dueI || 0)), G = (S.recv || []).filter(r => r.got).sort((a, b) => b.got.i - a.got.i), rt = rvTot(), TR = (S.trips || []).slice().sort((a, b) => b.start - a.start);
    const rvRow = r => `<button class="row rv-row" data-a="openRecv" data-v="${r.id}"><span class="grow">${esc(r.name)}<span class="sub${rvLate(r) ? ' rv-late' : ''}">${r.got ? 'Reçue le ' + dm(r.got.i) : (rvLate(r) ? 'En retard · ' : '') + rvDueTxt(r)}${r.bank && !r.got ? ' · ' + esc(r.bank) : ''}</span></span><span class="rv-amt${r.got ? ' got' : ''}">${r.got ? '+' + money(r.got.a) : rvAmt(r)}<span class="sub">${r.got ? 'reçue' : r.mode === 'sure' ? 'montant sûr' : r.mode === 'about' ? 'environ' : 'fourchette'}</span></span></button>`;
    const fz = featOn('frise') && pvFrise();
    if (fz) return fz + pvRest(G);
    return `${'<div class="pv-rule"><span>Ce qui doit sortir est mis de côté tout de suite.</span><span>Ce qui doit rentrer ne compte qu\'une fois arrivé.</span></div>'}
<section><div class="pv-h"><h2>À recevoir</h2><button class="btn" data-a="newRecv">Ajouter</button></div>${P.length ? `<div class="pv-tot"><span class="num">${rt.approx ? '≈ ' : ''}${money(rt.v)}</span><span class="mut">${rt.n} somme${rt.n > 1 ? 's' : ''} attendue${rt.n > 1 ? 's' : ''}${rt.late ? ' · ' + rt.late + ' en retard' : ''} · hors reste à vivre</span></div><div>${P.map(rvRow).join('')}</div>` : '<div class="pv-empty">Un remboursement, une prime décalée : une somme due, sans date ni montant exacts. Elle ne compte qu\'une fois arrivée ; quand votre solde monte sans raison, l\'app vous demande si c\'était elle.</div>'}${G.length ? `<details class="pv-got"><summary>Reçues (${G.length})</summary>${G.map(rvRow).join('')}</details>` : ''}</section>
${(() => { const L = pdPend().slice().sort((a, b) => a.i - b.i), D = (S.pend || []).filter(x => x.done).sort((a, b) => b.done.i - a.done.i).slice(0, 10), row = x => `<button class="row rv-row" data-a="openPend" data-v="${x.id}"><span class="grow">${esc(x.name)}<span class="sub">${x.done ? 'Débitée le ' + dm(x.done.i) : 'Payée le ' + dm(x.i)}${x.bank && !x.done ? ' · ' + esc(x.bank) : ''}</span></span><span class="rv-amt">−${money(x.a)}</span></button>`;
  return `<section><div class="pv-h"><h2>À débiter</h2><button class="btn" data-a="newPend">Ajouter</button></div>${L.length ? `<div class="pv-tot"><span class="num">−${money(pdTot())}</span><span class="mut">${L.length} dépense${L.length > 1 ? 's' : ''} pas encore prélevée${L.length > 1 ? 's' : ''} · hors reste à vivre</span></div><div>${L.map(row).join('')}</div>` : '<div class="pv-empty">Une dépense déjà faite mais pas encore sur le compte : carte à débit différé, chèque pas encaissé. Simple rappel : elle comptera quand elle sera débitée.</div>'}${D.length ? `<details class="pv-got"><summary>Débitées (${D.length})</summary>${D.map(row).join('')}</details>` : ''}</section>`; })()}
<section><div class="pv-h"><h2>Voyages</h2><button class="btn" data-a="newTrip">Ajouter</button></div>${TR.length ? `<div>${TR.map(tr => `<button class="row" data-a="openTrip" data-v="${tr.id}"><span class="grow">✈️ ${esc(tr.name)}<span class="sub">du ${dm(tr.start)} au ${dm(tr.end)} ${E.parts(tr.end).y}</span></span><span style="text-align:right">${money(tr.budget)}<span class="sub">reste ${money(E.tripRest(S, tr))}</span></span></button>`).join('')}</div>` : '<div class="pv-empty">Un budget réservé pour un séjour : ses dépenses sont suivies à part, le quotidien est suspendu pendant le voyage.</div>'}</section>`;
}
/* La règle du prévisionnel en frise : chaque somme en attente à sa date, et le moment où elle compte.
   Un voyage est mis de côté tout de suite : flèche vers aujourd'hui, ou vers la paie qui ouvre son cycle (E.tripReserve).
   Une somme à recevoir ne compte qu'à son arrivée : rond en pointillés à son échéance (aujourd'hui si elle est dépassée, à la fin sans échéance).
   À débiter : simple rappel, hors calcul, une ligne par dépense sous celle d'aujourd'hui. Lignes de hauteur fixe : le dessin (rail, ronds, flèches) se cale dessus. */
function pvFrise() {
  const t = T(), R = rvPend(), PD = pdPend(), TR = (S.trips || []).filter(tr => tr.end >= t);
  if (!R.length && !TR.length && !PD.length) return '';
  const s = E.summary(S, t), it = [{ k: 'now', i: t, o: 0 }], END = 1e9, res = TR.filter(tr => E.tripReserve(S, tr, t) <= t).reduce((a, tr) => a + Math.max(0, E.tripRest(S, tr)), 0);
  PD.slice().sort((a, b) => a.i - b.i).forEach(p => it.push({ k: 'pd', p, i: t, o: 1 }));
  R.forEach(r => it.push({ k: 'rv', r, i: r.dueI == null ? END : Math.max(r.dueI, t), o: 2, late: rvLate(r) }));
  TR.forEach(tr => it.push({ k: 'trip', tr, i: Math.max(tr.start, t), o: 3, res: E.tripReserve(S, tr, t) }));
  new Set([s.pay.i, ...it.filter(x => x.k === 'trip' && x.res > t).map(x => x.res)]).forEach(i => it.push({ k: 'pay', i, o: -1 }));
  it.sort((a, b) => a.i - b.i || a.o - b.o);
  const H = { now: 78, pd: 58, rv: 58, trip: 58, pay: 36 }; let y = 0;
  it.forEach(x => { x.h = H[x.k]; x.y = y + x.h / 2; y += x.h; });
  /* deuxième ligne : à gauche la date ou l'échéance (coupée si besoin), à droite comment la somme compte (jamais coupé) */
  const st = x => `style="height:${x.h}px"`, sub = (l, r, c) => `<div class="s"><span>${l}</span><b${c ? ` class="${c}"` : ''}>${r}</b></div>`;
  const due = r => { if (r.due === 'none' || r.dueI == null) return 'sans échéance'; const p = E.parts(r.dueI); return 'd\'ici fin ' + (r.due === 'year' ? p.y : MOIS[p.m] + (p.y !== E.parts(t).y ? ' ' + p.y : '')); };
  const span = (a, b) => { const p = E.parts(a), q = E.parts(b); return (p.m === q.m && p.y === q.y ? (p.d === 1 ? '1er' : p.d) : dm(a)) + ' → ' + dm(b); };
  const row = x => {
    if (x.k === 'now') { const c = featOn('cascade'), tag = c ? 'button' : 'div';
      return `<${tag} class="fz-r fz-now"${c ? ' data-a="ravOpen" aria-label="Reste à vivre : voir le calcul"' : ''} ${st(x)}><span class="fz-t">Aujourd'hui · reste à vivre</span><div class="l"><span class="num">${money(s.rav)}</span>${c ? '<span class="fz-how">Le calcul<i aria-hidden="true">›</i></span>' : ''}</div><div class="s"><span>${res ? 'voyages déjà déduits : ' + money(res) : 'jusqu\'à la paie du ' + dm(s.pay.i)}</span></div></${tag}>`; }
    if (x.k === 'pay') return `<div class="fz-r fz-pay" ${st(x)}><span>Paie · ${dm(x.i)}</span></div>`;
    if (x.k === 'pd') return `<button class="fz-r fz-pd" data-a="openPend" data-v="${x.p.id}" ${st(x)}><div class="l"><span>${esc(x.p.name)}</span><span>−${money(x.p.a)}</span></div>${sub('payée le ' + dm(x.p.i), 'rappel, non déduit', 'pd')}</button>`;
    if (x.k === 'rv') return `<button class="fz-r" data-a="openRecv" data-v="${x.r.id}" ${st(x)}><div class="l"><span>${esc(x.r.name)}</span><span class="g">${rvAmt(x.r)}</span></div>${sub((x.late ? '<em>En retard</em> · ' : '') + due(x.r), 'ajouté à son arrivée', 'g')}</button>`;
    const tr = x.tr, on = tr.start <= t, rest = E.tripRest(S, tr);
    return `<button class="fz-r" data-a="openTrip" data-v="${tr.id}" ${st(x)}><div class="l"><span>✈️ ${esc(tr.name)}</span><span>${rest > 0 ? '−' : ''}${money(rest)}</span></div>${sub(on ? 'en cours → ' + dm(tr.end) : span(tr.start, tr.end), x.res > t ? 'déduit à la paie' : !on ? 'déduit dès aujourd\'hui' : rest > 0 ? 'reste déduit' : 'budget dépensé')}</button>`;
  };
  /* dessin : rail (pointillé vers les sommes sans échéance), ronds, flèches des voyages dans la gouttière */
  const rx = 36, last = it[it.length - 1], lastD = it.filter(x => x.i < END).pop();
  let g = `<line class="rl" x1="${rx}" y1="${it[0].y}" x2="${rx}" y2="${lastD.y}"/>` + (lastD !== last ? `<line class="rl dot" x1="${rx}" y1="${lastD.y}" x2="${rx}" y2="${last.y}"/>` : ''), n = 0;
  it.forEach(x => { if (x.k !== 'trip' || x.tr.start <= t) return; const to = x.res > t ? it.find(z => z.k === 'pay' && z.i === x.res) : it[0]; if (!to || to.y >= x.y - 1) return;
    const gx = rx - 20 - 6 * (n++ % 3); g += `<path class="ar" d="M${rx - 7} ${x.y}C${gx} ${x.y} ${gx} ${to.y} ${rx - 13} ${to.y}"/><path class="ah" d="M${rx - 8} ${to.y}l-6 -3.6v7.2z"/>`; });
  g += it.map(x => x.k === 'pay' ? `<rect class="n-pay" x="${rx - 7}" y="${x.y - 1.25}" width="14" height="2.5" rx="1.25"/>` : `<circle class="n-${x.k}${x.late ? ' late' : ''}" cx="${rx}" cy="${x.y}" r="${x.k === 'pd' ? 4 : x.k === 'now' ? 6 : 5}"/>`).join('');
  const key = (svg, txt) => `<span><svg width="22" height="14" viewBox="0 0 22 14" aria-hidden="true">${svg}</svg><span>${txt}</span></span>`;
  const out = TR.some(tr => tr.start > t), inn = R.length;
  return `<div class="fz-h">Ce qui compte, et quand</div><div class="fz"><svg height="${y}" viewBox="0 0 46 ${y}" aria-hidden="true">${g}</svg>${it.map(row).join('')}</div>
<div class="fz-k">${out ? key('<path d="M16 12C5 12 5 4 12 4" fill="none" stroke="#2236D9" stroke-width="1.5"/><path d="M18 4l-6 -3.2v6.4z" fill="#2236D9"/>', '<b>Sortie prévue</b> déduite tout de suite') : ''}${inn ? key('<circle cx="11" cy="7" r="5" fill="none" stroke="#0F7A36" stroke-width="1.5" stroke-dasharray="2.2 1.8"/>', '<b>Rentrée attendue</b> ajoutée seulement à son arrivée') : ''}${PD.length ? key('<circle cx="11" cy="7" r="4" fill="#B9BBC2"/>', '<b>Déjà payé</b> pas encore débité : rappel') : ''}</div>`;
}
/* Sous la frise : elle liste déjà tout ce qui est en attente. Restent l'ajout, en une rangée, et ce qui est terminé, replié. */
function pvRest(G) {
  const t = T(), D = (S.pend || []).filter(x => x.done).sort((a, b) => b.done.i - a.done.i).slice(0, 10), V = (S.trips || []).filter(tr => tr.end < t).sort((a, b) => b.start - a.start);
  const r = (a, v, n, s, m) => `<button class="row rv-row" data-a="${a}" data-v="${v}"><span class="grow">${n}<span class="sub">${s}</span></span><span class="rv-amt">${m}</span></button>`;
  const fold = (l, L) => L.length ? `<details class="pv-got"><summary>${l} (${L.length})</summary>${L.join('')}</details>` : '';
  return `<section><div class="fz-h">Ajouter</div><div class="pv-add"><button class="btn" data-a="newRecv">+ À recevoir</button><button class="btn" data-a="newPend">+ Déjà payé</button><button class="btn" data-a="newTrip">+ Voyage</button></div></section>
${G.length || D.length || V.length ? `<section><div class="fz-h">Terminé</div>${fold('Reçues', G.map(x => r('openRecv', x.id, esc(x.name), 'Reçue le ' + dm(x.got.i), '+' + money(x.got.a))))}${fold('Débitées', D.map(x => r('openPend', x.id, esc(x.name), 'Débitée le ' + dm(x.done.i), '−' + money(x.a))))}${fold('Voyages passés', V.map(tr => r('openTrip', tr.id, '✈️ ' + esc(tr.name), 'du ' + dm(tr.start) + ' au ' + dm(tr.end) + ' ' + E.parts(tr.end).y, money(tr.budget))))}</section>` : ''}`;
}
/* Épargne · écran principal : livrets de l'année, plusieurs années, totaux, barres et tableau des intérêts.
   Dépend de : E.savingOps, E.savingAt, E.interest, E.rateAt (calc/engine.js).
   Règle : l'épargne n'entre jamais dans le reste à vivre. */
const YEAR = () => E.parts(T()).y, YEND = () => E.monthDay(YEAR(), 11, 31);
/* Épargne sur plusieurs années : année affichée (ui.svY : année ou 'all') */
const svYears = () => { const ys = (S.savings || []).map(a => a.start ? E.parts(a.start.i).y : YEAR()), y0 = Math.min(YEAR(), ...ys); const out = []; for (let y = y0; y <= YEAR(); y++) out.push(y); return out; };
/* période : une année, les 3 dernières années ou tout ; ui.svP = 'year' | '3y' | 'all', ui.svY = année choisie */
const svSel = () => { const Y = svYears(), P = ui.svP || 'year'; if (Y.length > 1 && (P === 'all' || (P === '3y' && Y.length > 3))) return P; return ui.svY && Y.includes(ui.svY) ? ui.svY : YEAR(); };
const svRange = () => { const v = svSel(); return v === 'all' || v === '3y'; };
const svY = () => svRange() ? YEAR() : svSel();
const svRangeYears = () => svYears().filter(y => svSel() !== '3y' || y >= YEAR() - 2);
function accInfoY(a, y) { const t = T(), end = E.monthDay(y, 11, 31), list = E.savingOps(S, a, Math.max(YEND(), end)), ty = E.SAVING_TYPES[a.type] || E.SAVING_TYPES.autre, at = Math.min(t, end); return { list, ty, v: E.savingAt(a, at, list), it: E.interest(a, y, t, list), r: E.rateAt(a, at), label: a.name || ty.label, at, past: y < YEAR() }; }
/* Une ligne par année pour un livret : solde au 31 déc. (ou aujourd'hui), variation nette, intérêts, taux moyen */
function svYearRows(a) { const out = []; svYears().forEach(y => { if (a.start && y < E.parts(a.start.i).y) return; const x = accInfoY(a, y), prev = E.savingAt(a, E.monthDay(y - 1, 11, 31), x.list), avg = x.it.rows.reduce((t, q) => t + q.bal, 0) / 24; out.push({ y, v: x.v, net: x.v - prev, int: x.it.total, acq: x.it.acquired, rate: avg > 0 ? x.it.total / avg * 100 : null, cur: y === YEAR() }); }); return out; }
/* Solde et intérêts cumulés sur la période choisie (3 ans ou tout), même présentation que l'année */
function svSpanChart(L) {
  const t = T(), first = Math.min(...L.map(a => a.start ? a.start.i : t)), yrs = svRangeYears(), d0 = Math.max(first, E.monthDay(yrs[0], 0, 1)), d1 = YEND(); if (!(d1 - d0 > 40)) return '';
  const lists = L.map(a => accInfoY(a, YEAR()).list), bal = []; for (let d = d0; d <= d1; d++) bal.push(L.reduce((s2, a, k) => s2 + E.savingAt(a, d, lists[k]), 0));
  const rows = []; let cum = 0; yrs.forEach(y => { const its = L.map((a, k) => E.interest(a, y, t, lists[k])); for (let q = 0; q < 24; q++) { const r0 = its[0].rows[q]; if (r0.e < d0) continue; cum += its.reduce((s2, it) => s2 + it.rows[q].int, 0); rows.push({ s: r0.s, cum }); } });
  if (!rows.length) return '';
  return dualChart(bal, rows, [], null, { d0, d1 });
}
function svSegs() {
  const Y = svYears(); if (Y.length < 2) return ''; const v = svSel(), P = svRange() ? v : 'year';
  const top = [['year', 'Une année'], ...(Y.length > 3 ? [['3y', '3 ans']] : []), ['all', 'Tout']];
  return `<div class="segs" style="margin-bottom:2px">${top.map(([k, l]) => `<button class="seg${P === k ? ' on' : ''}" data-a="svPeriod" data-v="${k}" aria-pressed="${P === k}">${l}</button>`).join('')}</div>${P === 'year' ? `<div class="hf-row" style="margin:6px 0 2px">${Y.map(y => `<button class="hf${v === y ? ' on' : ''}" data-a="svYear" data-v="${y}">${y}</button>`).join('')}</div>` : ''}`;
}
/* Barres d'intérêts par année */
function svBars(R) { const W = 340, H = 96, max = Math.max(1, ...R.map(r => r.int)), bw = Math.min(46, W / R.length - 12); return `<svg viewBox="0 0 ${W} ${H + 16}" style="width:100%;height:${H + 16}px;display:block" role="img" aria-label="Intérêts par année">${R.map((r, k) => { const x = (k + .5) * W / R.length - bw / 2, h = Math.max(2, r.int / max * (H - 18)); return `<rect x="${x.toFixed(1)}" y="${(H - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="${r.cur ? '#9BD3AE' : '#0F7A36'}"/><text x="${(x + bw / 2).toFixed(1)}" y="${(H - h - 4).toFixed(1)}" font-size="10" text-anchor="middle" fill="#101114">${S.settings.hidden ? '••' : Math.round(r.int / 100).toLocaleString('fr-FR') + ' €'}</text><text x="${(x + bw / 2).toFixed(1)}" y="${H + 12}" font-size="10.5" text-anchor="middle" fill="#575A63">${r.y}</text>`; }).join('')}</svg>`; }
function svTable(R) { return `<div class="sy-row sy-h"><span>Année</span><span>Solde</span><span>Variation</span><span>Intérêts</span><span>Taux moyen</span></div>${R.slice().reverse().map(r => `<div class="sy-row"><span>${r.y}${r.cur ? '<small>en cours</small>' : ''}</span><span>${money(r.v)}${r.cur ? '' : '<small>au 31 déc.</small>'}</span><span class="${r.net ? tone(r.net) : ''}">${signed(r.net)}</span><span class="up">+${money(r.int)}${r.cur ? '<small>estimés</small>' : ''}</span><span>${r.rate != null ? num(r.rate, 2) + ' %' : '–'}</span></div>`).join('')}`; }
function accInfo(a) { const t = T(), list = E.savingOps(S, a, YEND()), ty = E.SAVING_TYPES[a.type] || E.SAVING_TYPES.autre; return { list, ty, v: E.savingAt(a, t, list), it: E.interest(a, YEAR(), t, list), r: E.rateAt(a, t), label: a.name || ty.label }; }
function savings() {
  const L = S.savings || [], SEL = svSel(), y = svY(), past = !svRange() && y < YEAR(), CC = colOn() && S.collect && S.collect.on !== false && S.collect.cat === 'savings' && S.collect.v ? S.collect : null; let tot = CC ? colVal(CC) : 0, intY = 0, intAcq = 0;
  const rows = L.map((a, k) => { const x = accInfoY(a, y), uc = a.type === 'av' && !past ? avUcOf(a.id).reduce((t, z) => t + ucVal(z.h), 0) : 0; tot += x.v + uc; intY += x.it.total; intAcq += x.it.acquired; return Object.assign(x, { a, k, uc }); });
  const RY = svRangeYears(), ALLR = svRange() ? L.map(a => svYearRows(a).filter(r => RY.includes(r.y))) : null, byY = ALLR ? RY.map(yy => { const rs = ALLR.map(R => R.find(r => r.y === yy)).filter(Boolean); return { y: yy, v: rs.reduce((t, r) => t + r.v, 0), net: rs.reduce((t, r) => t + r.net, 0), int: rs.reduce((t, r) => t + r.int, 0), rate: (() => { const iv = rs.reduce((t, r) => t + (r.rate != null ? r.int : 0), 0), bv = rs.reduce((t, r) => t + (r.rate ? r.int / r.rate * 100 : 0), 0); return bv ? iv / bv * 100 : null; })(), cur: yy === YEAR() }; }).filter(r => r.v || r.int) : null;
  if (ALLR) { const intAll = byY.reduce((t, r) => t + (r.cur ? 0 : r.int), 0), intCur = (byY.find(r => r.cur) || {}).int || 0, dep = L.reduce((t, a) => t + (a.start ? a.start.v : 0), 0) + L.reduce((t, a) => { const x = accInfoY(a, YEAR()); return t + x.list.filter(o => o.i <= T() && o.i >= (a.start ? a.start.i : 0)).reduce((u, o) => u + (o.bal != null ? 0 : o.amount), 0); }, 0);
    return `<main class="page"><h1>Épargne</h1>${svSegs()}
<div class="bleed blue" style="padding:18px"><div class="mut">${SEL === '3y' ? 'Votre épargne, ' + RY[0] + ' à ' + YEAR() : 'Votre épargne depuis l\'ouverture de vos livrets'}</div><div class="num" style="font-size:64px;margin:4px 0 8px">${money(tot)}</div><span class="badge up">+${S.settings.hidden ? '••' : fmt(intAll + intCur)} d'intérêts depuis ${RY[0]}</span><div class="mut" style="margin-top:10px;font-size:12px">${money(intAll)} déjà versés les années précédentes, ${money(intCur)} estimés pour ${YEAR()}.</div></div>
<section><h2>Solde et intérêts${SEL === '3y' ? ' sur 3 ans' : ' depuis l\'ouverture'}</h2>${svSpanChart(L)}<div class="mut" style="font-size:12px">Même axe des dates, une échelle par courbe. Zone grise : à venir d'ici le 31 décembre.</div></section>
<section><h2>Intérêts par année</h2>${svBars(byY)}</section>
<section><h2>Année par année</h2>${svTable(byY)}<div class="mut" style="font-size:12px">Solde au 31 décembre, variation nette (versements moins retraits), intérêts de l'année et taux moyen obtenu sur le solde réellement placé, quinzaine par quinzaine.</div></section>
<div>${L.map((a, k) => { const R = ALLR[k], tI = R.reduce((t, r) => t + r.int, 0); return `<button class="row" data-a="openSaving" data-v="${k}" style="padding:10px 0;gap:12px">${bankBadge(a.bank)}<span class="grow">${esc(a.name || (E.SAVING_TYPES[a.type] || {}).label || 'Livret')}<span class="sub">depuis ${a.start ? MOIS_L[E.parts(a.start.i).m] + ' ' + E.parts(a.start.i).y : '–'} · ${(() => { const n = YEAR() - (a.start ? E.parts(a.start.i).y : YEAR()) + 1; return n + ' an' + (n > 1 ? 's' : ''); })()}</span></span><span style="text-align:right"><strong>${money(R.length ? R[R.length - 1].v : 0)}</strong><span class="sub up">+${money(tI)} d'intérêts${SEL === '3y' ? ' sur 3 ans' : ''}</span></span></button>`; }).join('')}</div>
<div class="mut" style="font-size:12px">Touchez un livret pour son historique année par année.</div></main>`; }
  return `<main class="page"><h1>Épargne</h1>${svSegs()}
<div class="bleed blue" style="padding:18px"><div class="mut">${past ? 'Votre épargne au 31 décembre ' + y : 'Total de votre épargne'}${CC && !past ? ', collection comprise' : ''}</div><div class="num" style="font-size:64px;margin:4px 0 8px">${money(tot)}</div>
${L.length ? `<span class="badge up">+${S.settings.hidden ? '••' : fmt(intY).replace(' €', ' €')} d'intérêts en ${y}</span><div class="mut" style="margin-top:10px;font-size:12px">${past ? 'Versés le 31 décembre ' + y + '.' : 'Dont ' + money(intAcq) + ' acquis à ce jour, versés le 31 décembre.'}</div>` : '<div class="mut">Livret A, LDDS, LEP, Livret Jeune : ajoutez-les avec +.</div>'}</div>
${past ? '' : progCard('sav') + dortCard()}${(() => { const nOps = rows.reduce((t, x) => t + x.list.filter(o => E.parts(o.i).y === y).length, 0); if (rows.length < 1 || nOps < 3) return ''; const bal = rows.map(x => yearBalance(x.a, x.list, y)).reduce((t, b) => t.map((v, k) => v + b[k])); const cum = rows[0].it.rows.map((q, k) => ({ s: q.s, cum: rows.reduce((t, x) => t + x.it.rows[k].cum, 0) })); return `<section><h2>Tous les livrets en ${y}</h2>${dualChart(bal, cum, [], y)}<div class="mut" style="font-size:12px">Même axe des dates, une échelle par courbe. Zone grise : à venir.</div></section>`; })()}
${CC && !past ? colCard(CC) : ''}${S.settings.real && rows.length && !past ? realMatch(rows, tot - (CC ? colVal(CC) : 0)) : ''}
<div>${rows.map(({ a, k, v, it, ty, r, label, uc }) => `<button class="row" data-a="openSaving" data-v="${k}" style="flex-wrap:wrap;padding:10px 0;gap:12px">${bankBadge(a.bank)}<span class="grow">${esc(label)}<span class="sub">${esc(a.bank || 'Banque non renseignée')} · ${uc ? 'fonds € ' + num(r) + ' % + UC' : num(r) + ' %'}</span></span><span style="text-align:right"><strong>${money(v + uc)}</strong><span class="sub up">+${money(it.total)} en ${y}</span></span>${ty.cap ? `<span style="flex-basis:100%;display:flex;align-items:center;gap:8px;margin-top:6px"><span style="flex:1;height:6px;border-radius:3px;background:#E3E4E8;overflow:hidden"><span style="display:block;height:6px;width:${Math.min(100, v / ty.cap * 100).toFixed(1)}%;background:${v >= ty.cap ? '#0F7A36' : '#2236D9'}"></span></span><span class="sub" style="white-space:nowrap">${v >= ty.cap ? 'plafond atteint' : money(ty.cap - v) + ' avant le plafond'}</span></span>` : ''}</button>`).join('')}</div>
${past ? '' : projSection()}${moveJournal('', 5) || `<button class="row" data-a="moveNew" data-v="" style="min-height:52px"><span class="grow">Faire un virement<span class="sub">Entre vos comptes courants, livrets et comptes de Bourse</span></span><span class="mut">›</span></button>`}
<div class="mut" style="font-size:12px">Touchez un livret pour ses opérations, ses taux et le détail des intérêts. Barème officiel à jour au 1er août 2026. L'épargne n'entre pas dans le reste à vivre.</div></main>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  svYear: v => { ui.svY = Number(v); ui.svP = 'year'; },
  svPeriod: v => { ui.svP = v; }
});
/* Épargne · graphiques : solde et intérêts cumulés sur un axe des dates commun, intérêts de l'année.
   Dépend de : graphe au doigt (socle/graphe-doigt.js), E.savingAt. */
/* Deux courbes sur un axe des dates commun (1er janv. → 31 déc.) : solde en haut, intérêts cumulés en bas */
function dualChart(bal, rows, marks, yy, span) {
  const y = yy || YEAR(), d0 = span ? span.d0 : E.monthDay(y, 0, 1), N = (span ? span.d1 : E.monthDay(y, 11, 31)) - d0 + 1, W = 340, H1 = 110, H2 = 80, G = 18, H = H1 + G + H2 + 14;
  const X = i => (i - d0) / N * W, bmax = Math.max(1, ...bal), imax = Math.max(1, rows[rows.length - 1].cum);
  const Yb = v => 6 + (1 - v / bmax) * (H1 - 6), Yi = v => H1 + G + (1 - v / imax) * (H2 - 4);
  let pb = ''; bal.forEach((v, k) => { pb += (k ? 'H' + (k / N * W).toFixed(1) + 'V' : 'M0 ') + Yb(v).toFixed(1); }); pb += 'H' + W;
  let pi = 'M0 ' + Yi(0).toFixed(1); rows.forEach(q => { pi += 'H' + X(q.s).toFixed(1) + 'V' + Yi(q.cum).toFixed(1); }); pi += 'H' + W;
  const t = T(), now = t >= d0 && t < d0 + N ? X(t) : W;
  const mk = (marks || []).map(m => `<path d="M${X(m.i).toFixed(1)} 2V${H - 14}" stroke="#E0A100" stroke-dasharray="3 3"/><text x="${Math.min(X(m.i) + 3, W - 34).toFixed(1)}" y="${H1 + G - 4}" font-size="10" fill="#8A4B00">${num(m.r)} %</text>`).join('');
  const lab = (txt, yy) => `<text x="2" y="${yy}" font-size="10" fill="#575A63">${txt}</text>`;
  const cumAt = i => { let c = 0; rows.forEach(q => { if (q.s <= i) c = q.cum; }); return c; }, P = bal.map((v, k) => ({ t: d0 + k, v: v / 100 }));
  return scrubWrap('sv' + (marks ? marks.length : 0) + bal.length, `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:${H}px;display:block" role="img" aria-label="Solde et intérêts cumulés sur l'année">
<path d="M${now.toFixed(1)} 0H${W}V${H - 14}H${now.toFixed(1)}Z" fill="#F0F1F4"/>${mk}
<path d="${pb}V${H1}H0Z" fill="#2236D9" fill-opacity=".12"/><path d="${pb}" fill="none" stroke="#2236D9" stroke-width="2"/>${lab('Solde · max ' + money(bmax), 12)}
<path d="M0 ${H1 + G / 2}H${W}" stroke="#E3E4E8"/>
<path d="${pi}" fill="none" stroke="#0F7A36" stroke-width="2"/>${lab('Intérêts cumulés · ' + money(Math.round(imax)), H1 + G + 10)}
${span ? (() => { const out = []; for (let yr = E.parts(d0).y; yr <= E.parts(d0 + N - 1).y; yr++) { const jx = Math.max(0, X(E.monthDay(yr, 0, 1))); if (jx < W - 30) out.push(`<path d="M${jx.toFixed(1)} ${H1 + G / 2 - 3}v6" stroke="#C9CBD2"/><text x="${(jx + 2).toFixed(1)}" y="${H - 2}" font-size="10" fill="#575A63">${yr}</text>`); } return out.join(''); })() : [0, 3, 6, 9].map(m => `<text x="${X(E.monthDay(y, m, 1)).toFixed(1)}" y="${H - 2}" font-size="10" fill="#575A63">${MOIS[m]}</text>`).join('')}<text x="${W}" y="${H - 2}" font-size="10" fill="#575A63" text-anchor="end">31 déc.</text></svg>`, P, { Y: v => Yb(v * 100), col: '#2236D9', tip: p => `<strong>${fmt(Math.round(p.v * 100))}</strong><br><span style="opacity:.75">${dm(p.t)}${span ? ' ' + E.parts(p.t).y : ''} · intérêts ${fmt(Math.round(cumAt(p.t)))}${p.t > T() ? ' · prévu' : ''}</span>` });
}
function yearBalance(a, list, yy) { const y = yy || YEAR(), d0 = E.monthDay(y, 0, 1), n = E.monthDay(y, 11, 31) - d0 + 1, out = []; for (let k = 0; k < n; k++) out.push(E.savingAt(a, d0 + k, list)); return out; }
function interestChart(a, it, yy) {
  const W = 340, H = 120, max = Math.max(1, it.rows[23].cum), X = k => k / 24 * W, Y = v => H - 16 - v / max * (H - 26);
  let d = 'M0 ' + Y(0); it.rows.forEach((q, k) => { d += 'H' + X(k).toFixed(1) + 'V' + Y(q.cum).toFixed(1); }); d += 'H' + W;
  const y = yy || YEAR(), marks = E.rateList(a).filter(x => E.parts(x.i).y === y).map(x => { const p = E.parts(x.i), k = p.m * 2 + (p.d >= 16 ? 1 : 0); return `<path d="M${X(k).toFixed(1)} 4V${H - 14}" stroke="#E0A100" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/><text x="${Math.min(X(k) + 3, W - 40).toFixed(1)}" y="12" font-size="10" fill="#8A4B00">${num(x.r)} %</text>`; }).join('');
  const now = E.parts(T()), kn = E.parts(T()).y === y ? now.m * 2 + (now.d >= 16 ? 1 : 0) : 24;
  const P = it.rows.map((q, k) => ({ t: q.s, v: q.cum / 100, q: q.gain }));
  return scrubWrap('it' + a.id, `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:${H}px;display:block" role="img" aria-label="Intérêts cumulés sur l'année"><path d="M${X(kn).toFixed(1)} 0H${W}V${H - 14}H${X(kn).toFixed(1)}Z" fill="#F0F1F4"/>${marks}<path d="${d}" fill="none" stroke="#0F7A36" stroke-width="2"/><text x="0" y="${H - 2}" font-size="10" fill="#575A63">janv.</text><text x="${W}" y="${H - 2}" font-size="10" fill="#575A63" text-anchor="end">31 déc.</text></svg>`, P, { fx: k => (k + 1) / 24, Y: v => Y(v * 100), col: '#0F7A36', tip: p => `<strong>${fmt(Math.round(p.v * 100))}</strong> cumulés<br><span style="opacity:.75">quinzaine du ${dm(p.t)}${p.t > T() ? ' · prévu' : ''}</span>` });
}
/* Épargne · un livret : fiche (opérations, taux, quinzaines), création et modification, opération, changement de taux.
   Dépend de : E.interest et la règle des quinzaines (calc/engine.js), carnet, assurance vie, parts sociales. */
function savingDetail() {
  const a = S.savings[ui.sk]; if (!a) { ui.sheet = null; return ''; }
  const SEL = svSel(), RG = svRange(), y = svY(), x = accInfoY(a, y), past = !RG && y < YEAR(), rl = E.rateList(a).filter(r => E.parts(r.i).y >= y - 1 && (past ? E.parts(r.i).y <= y : true)), R = svYearRows(a).filter(r => !RG || svRangeYears().includes(r.y));
  const yIn = x.list.filter(o => E.parts(o.i).y === y && o.i <= T()).reduce((t, o) => t + (o.bal != null ? Math.max(0, o.bal - E.savingAt(a, o.i - 1, x.list)) : Math.max(0, o.amount)), 0), viaBal = x.list.some(o => o.bal != null && E.parts(o.i).y === y);
  return head(esc(x.label)) + `<div class="mut" style="display:flex;align-items:center;gap:8px">${bankBadge(a.bank, 24)}${esc(a.bank || 'Banque non renseignée')} · ${esc(x.ty.label)}${x.ty.pel ? ' ouvert le ' + dm(a.open || a.start.i) + ' ' + E.parts(a.open || a.start.i).y : ''}${a.end ? ' · échéance le ' + dm(a.end) + ' ' + E.parts(a.end).y : ''}</div>
${svYearRows(a).length > 1 ? svSegs() : ''}<div style="display:flex;align-items:baseline;gap:10px"><span class="num" style="font-size:44px">${money(x.v)}</span><span class="up">${RG ? '+' + money(R.reduce((t, r) => t + r.int, 0)) + ' depuis ' + (R[0] ? R[0].y : y) : '+' + money(x.it.total) + ' en ' + y}</span></div>${past ? `<div class="mut" style="font-size:13px;margin-top:-6px">Solde au 31 décembre ${y}</div>` : ''}${RG ? `<h2 style="margin-top:6px">Solde et intérêts</h2>${svSpanChart([a])}<h2 style="margin-top:6px">Intérêts par année</h2>${svBars(R)}<h2 style="margin-top:6px">Année par année</h2>${svTable(R)}<div class="mut" style="font-size:12px">Depuis l'ouverture : ${money(R.reduce((t, r) => t + r.net, 0))} versés (versements moins retraits) et ${money(R.reduce((t, r) => t + r.int, 0))} d'intérêts, année en cours estimée.</div>` : ''}${a.parts ? `<div class="mut" style="font-size:13px">${num(a.parts.lots.reduce((t, l) => t + l.n, 0), 0)} parts à ${fmt(a.parts.nominal)} · rémunération ${y} versée en ${MOIS_L[a.parts.pay]} ${y + 1}${a.parts.reinvest ? ', réinvestie' : ''}</div><button data-a="pwEdit" class="wz-entry"><span class="wz-ico" aria-hidden="true">%</span><span class="grow" style="text-align:left">Modifier avec le guide<span class="sub">achats, valeur d'une part, taux votés</span></span><span class="mut" aria-hidden="true">›</span></button>` : ''}${a.type === 'av' ? (() => { const U = avUcOf(a.id), uv = U.reduce((t, z) => t + ucVal(z.h), 0); return `${uv ? `<div style="border:1.5px solid #E3E4E8;border-radius:14px;padding:10px 12px"><div class="mut" style="font-size:12px">Contrat complet</div><div class="num" style="font-size:30px">${money(x.v + uv)}</div>${avSplit(x.v, uv)}<div style="margin-top:6px">${U.map(({ h, k }) => { const L = lineEur(h, S.invest.cache[h.sym]); return `<button class="row" data-a="openDetail" data-v="${k}" style="min-height:44px"><span class="grow">${esc(shortName(h))}<span class="sub">unité de compte${isUnlisted(h) ? ' · non coté' : ' · ' + esc(h.sym)}</span></span><span style="text-align:right"><strong>${money(ucVal(h))}</strong>${L && L.ge != null ? `<span class="sub ${tone(L.ge)}">${L.ge >= 0 ? '+' : '−'}${fmt(Math.abs(Math.round(L.ge * 100)))}</span>` : ''}</span></button>`; }).join('')}</div><div class="mut" style="font-size:12px">Ci-dessous : le fonds €, ses intérêts et ses opérations.</div></div>` : ''}${a.av && a.av.open ? `<div style="margin:6px 0">${avClock(a.av.open, false)}</div>` : ''}<button data-a="avEdit" class="wz-entry"><span class="wz-ico" aria-hidden="true">€</span><span class="grow" style="text-align:left">Mettre à jour avec le guide<span class="sub">fonds €, unités de compte, rendement</span></span><span class="mut" aria-hidden="true">›</span></button>`; })() : ''}${x.ty.tax ? `<div class="mut" style="font-size:12.5px">Soit environ ${money(Math.round(x.it.total * (1 - x.ty.tax)))} net après ${x.ty.tax === 0.3 ? 'prélèvement forfaitaire de 30 %' : 'prélèvements sociaux'}.</div>` : ''}${x.ty.minYear ? `<div style="border-left:3px solid ${yIn >= x.ty.minYear ? '#0F7A36' : '#E0A100'};padding:6px 10px;background:${yIn >= x.ty.minYear ? '#E7F4EA' : '#FFF6DD'};font-size:13px">Versé en ${y}${viaBal ? ' (hausses entre relevés comprises)' : ''} : <strong>${money(yIn)}</strong> sur ${money(x.ty.minYear)} minimum par an${yIn >= x.ty.minYear ? ' ✓' : ' : il manque ' + money(x.ty.minYear - yIn) + ' pour éviter la clôture du plan.'}</div>` : ''}
${RG ? '' : (() => { const nOps = x.list.filter(o => E.parts(o.i).y === y).length; return nOps >= 3 ? `<h2 style="margin-top:6px">Solde et intérêts ${y}</h2>${dualChart(yearBalance(a, x.list, y), x.it.rows, E.rateList(a).filter(r => E.parts(r.i).y === y), y)}` : `<h2 style="margin-top:6px">Intérêts ${y}</h2>${interestChart(a, x.it, y)}`; })()}${RG ? '' : `<div class="mut" style="font-size:12px">Trait jaune : changement de taux. Zone grise : à venir. ${money(x.it.acquired)} acquis, ${money(x.it.total)} estimés au 31 décembre.</div>`}
<div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px"><h2 style="margin:0">Taux</h2><button class="link" data-a="newRate">Ajouter un changement</button></div>
${rl.map(r => `<${r.own ? 'button' : 'div'} class="row" ${r.own ? `data-a="editRate" data-v="${r.i}"` : ''} style="min-height:38px"><span class="grow">À partir du ${dm(r.i)} ${E.parts(r.i).y}<span class="sub">${r.own ? 'saisi par vous, touchez pour modifier' : 'barème officiel'}</span></span><strong>${num(r.r)} %</strong></${r.own ? 'button' : 'div'}>`).join('')}
${S.settings.passbook && !a.parts ? passbook(a, x) : ''}<div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px"><h2 style="margin:0">Opérations</h2><span style="display:flex;gap:12px"><button class="link" data-a="moveNew" data-v="s:${esc(a.id)}">Virement</button><button class="link" data-a="newSop">Ajouter</button></span></div><button data-a="openWiz" class="wz-entry" style="${a.parts || a.type === 'av' ? 'display:none' : ''}"><span class="wz-cal" aria-hidden="true"><b>${E.parts(T()).d}</b></span><span class="grow" style="text-align:left">Reprendre l'historique<span class="sub">un relevé par date, fins de mois ou trimestres</span></span><span class="beta">BETA</span><span class="mut" aria-hidden="true">›</span></button>
<button class="row" data-a="editStart" style="min-height:38px"><span class="grow">Solde de départ<span class="sub">au ${dm(a.start.i)} ${E.parts(a.start.i).y}</span></span><strong>${money(a.start.v)}</strong></button>
${x.list.filter(o => o.i >= a.start.i).slice().reverse().map(o => `<${o.auto ? 'div' : 'button'} class="row" ${o.auto ? '' : `data-a="editSop" data-v="${esc(o.id)}"`} style="min-height:38px"><span class="d">${dm(o.i)}</span><span class="grow">${esc(o.label || (o.bal != null ? 'Relevé' : o.amount > 0 ? 'Versement' : 'Retrait'))}${o.auto ? '<span class="sub">depuis vos opérations' + (o.i > T() ? ', prévu' : '') + '</span>' : ''}</span>${o.bal != null ? `<span><span class="sub" style="display:inline">solde </span><strong>${money(o.bal)}</strong></span>` : `<span class="${tone(o.amount)}">${signed(o.amount)}</span>`}</${o.auto ? 'div' : 'button'}>`).join('')}
<details style="margin-top:8px"><summary style="font-weight:700;cursor:pointer;min-height:36px">Détail par quinzaine</summary><div style="font-size:12.5px">${x.it.rows.map(q => `<div class="row" style="min-height:30px;${q.past ? '' : 'color:#8A8D96'}"><span style="width:96px">${E.parts(q.s).d} au ${E.parts(q.e).d} ${MOIS[E.parts(q.s).m]}</span><span class="grow" style="text-align:right">${money(q.bal)}</span><span style="width:52px;text-align:right">${num(q.rate)} %</span><span style="width:64px;text-align:right" class="up">${S.settings.hidden ? '••' : num(q.int / 100)} €</span></div>`).join('')}</div><div class="mut" style="font-size:12px;margin-top:6px">Chaque quinzaine rapporte 1/24 du taux annuel sur son plus petit solde : un versement compte à partir de la quinzaine suivante, un retrait dès le début de la sienne.</div></details>
<div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px"><button class="btn" data-a="editSaving">Modifier le livret</button><button class="btn danger" data-a="deleteSaving">Supprimer</button></div>`;
}
function savingSheet() {
  const f = ui.form, ty = E.SAVING_TYPES[f.type] || E.SAVING_TYPES.autre, isNew = f.k === undefined, T0 = E.SAVING_TYPES;
  const groups = [['Réglementés, sans impôt', k => !T0[k].group], ['Épargne logement', k => T0[k].group === 'log'], ['Autres placements', k => T0[k].group === 'autre']];
  const open = f.open ? E.toDay(f.open) : f.date ? E.toDay(f.date) : T();
  return head(isNew ? 'Nouvelle épargne' : 'Modifier') + groups.map(([g, t]) => `<div class="mut" style="font-size:12px">${g}</div><div style="display:flex;flex-wrap:wrap;gap:6px">${Object.keys(T0).filter(t).map(k => `<button class="btn" style="min-height:32px;font-size:12.5px;${f.type === k ? 'background:#101114;color:#fff' : ''}" data-a="formSet" data-k="type" data-v="${k}" aria-pressed="${f.type === k}">${T0[k].label}</button>`).join('')}</div>`).join('') +
    bankField('Banque', 'bank') + field('Nom (facultatif)', 's-name', 'name', 'text', `placeholder="${ty.label}"`) +
    (ty.pel ? field('Date d\'ouverture du plan', 's-open', 'open', 'date') + `<div class="mut">Taux fixe pour toute la durée : <strong>${num(E.pelRate(open))} %</strong> brut pour un PEL ouvert le ${dm(open)} ${E.parts(open).y}. Versements : 540 € par an minimum, 61 200 € au plus.</div><div class="mut" style="font-size:12px">Barème selon l'année d'ouverture : 2026 : 2 % · 2025 : 1,75 % · 2024 : 2,25 % · 2023 : 2 % · août 2016 à 2022 : 1 %.</div>` : '') +
    (f.type === 'cat' ? field('Échéance (facultatif)', 's-end', 'end', 'date') : '') +
    (isNew ? `<div><div class="mut">Solde de départ</div>${amountBox('s-bal', f.balance, 'data-in="form" data-v="balance" aria-label="Solde de départ"', 'slim')}</div>${field('À la date du', 's-date', 'date', 'date')}<div class="mut">Le 1er janvier pour calculer toute l'année, sinon le solde d'aujourd'hui.</div>` : '') +
    (isNew && (ty.own || ty.pel) && !ty.pel ? field(f.type === 'av' ? 'Rendement net du fonds € (%), frais de gestion déduits' : 'Taux de votre banque (%)', 's-rate', 'rate', 'text', 'inputmode="decimal"') : '') +
    (ty.cap ? `<div class="mut">Plafond : ${fmt(ty.cap)} hors intérêts.</div>` : '') + (ty.tax ? `<div class="mut">Intérêts imposables : ${ty.tax === 0.3 ? 'prélèvement forfaitaire de 30 %' : 'prélèvements sociaux de 17,2 %'}, net affiché en estimation.</div>` : '') +
    (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') + '<button class="btn pri end" data-a="saveSaving">Enregistrer</button>' +
    (isNew ? `<button data-a="savingMany" class="wz-entry"><span class="wz-cal" aria-hidden="true"><b>${E.parts(T()).d}</b></span><span class="grow" style="text-align:left">Vous avez des relevés ?<span class="sub">Reprenez l'historique date par date, sans solde de départ.</span></span><span class="beta">BETA</span><span class="mut" aria-hidden="true">›</span></button>` : '');
}
function sopSheet() {
  const f = ui.form;
  return head(f.mode === 'start' ? 'Solde de départ' : f.id ? 'Opération' : 'Nouvelle opération') + (f.mode === 'start' ? '' : `<div class="segs">${[['in', 'Versement', 'g'], ['out', 'Retrait', 'r'], ['bal', 'Relevé', '']].map(([k, l, c]) => `<button class="seg ${c}${f.sign === k ? ' on' : ''}" data-a="formSet" data-k="sign" data-v="${k}" aria-pressed="${f.sign === k}">${l}</button>`).join('')}</div>`) +
    amountBox('so-amt', f.amount, 'data-in="form" data-v="amount" data-auto aria-label="Montant"', f.mode === 'start' || f.sign === 'bal' ? 'slim' : f.sign === 'in' ? 'plus' : 'minus', f.mode === 'start' || f.sign === 'bal' ? '' : f.sign === 'in' ? '+' : '−') + (f.sign === 'bal' && f.mode !== 'start' ? '<div class="mut">Solde lu sur un relevé à cette date. Il remplace le calcul jusque-là : pratique pour reprendre le passé sans tout détailler.</div>' : '') +
    field('Date', 'so-date', 'date', 'date') + (f.mode === 'start' ? '' : field('Libellé (facultatif)', 'so-label', 'label')) +
    (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') + `<div style="display:flex;justify-content:space-between;align-items:center">${f.id ? '<button class="btn danger" data-a="deleteSop">Supprimer</button>' : '<button class="link" data-a="backSaving">‹ Retour</button>'}<button class="btn pri" data-a="saveSop">Enregistrer</button></div>`;
}
function srateSheet() {
  const f = ui.form;
  return head(f.orig ? 'Changement de taux' : 'Nouveau changement de taux') + `<div class="mut">Le taux s'applique à partir de la quinzaine qui contient cette date, jusqu'au changement suivant. Vous pouvez corriger une période passée.</div>` +
    field('À partir du', 'sr-date', 'date', 'date') + field('Taux annuel (%)', 'sr-rate', 'rate', 'text', 'inputmode="decimal" data-auto') +
    (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') + `<div style="display:flex;justify-content:space-between;align-items:center">${f.orig ? '<button class="btn danger" data-a="deleteRate">Supprimer</button>' : '<button class="link" data-a="backSaving">‹ Retour</button>'}<button class="btn pri" data-a="saveRate">Enregistrer</button></div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  newSaving: () => { ui.form = Object.assign(nf(), { type: 'livretA', balance: '', bank: '', name: '', date: E.iso(E.monthDay(YEAR(), 0, 1)), rate: '', open: '', end: '', how: 'one' }); ui.sheet = 'saving'; ui.flash = ''; },
  openSaving: v => { ui.sk = Number(v); ui.sheet = 'sdetail'; },
  backSaving: () => { ui.sheet = 'sdetail'; },
  savingMany: () => { ui.form.how = 'many'; return A.saveSaving(); },
  editSaving: () => { const a = S.savings[ui.sk]; ui.form = Object.assign(nf(), { k: ui.sk, type: a.type, bank: a.bank || '', name: a.name || '', open: a.open ? E.iso(a.open) : '', end: a.end ? E.iso(a.end) : '' }); ui.sheet = 'saving'; },
  saveSaving: () => {
    const f = ui.form, n = E.copy(S); n.savings = n.savings || [];
    const extra = { open: f.type === 'pel' && f.open ? E.toDay(f.open) : undefined, end: f.type === 'cat' && f.end ? E.toDay(f.end) : undefined };
    rememberBank(n, f.bank);
    if (f.k !== undefined) { const a = n.savings[f.k], own = k => !!(E.SAVING_TYPES[k] || {}).own; if (a.type !== f.type && own(f.type) !== own(a.type)) a.rates = []; Object.assign(a, extra, { type: f.type, bank: f.bank.trim(), name: f.name.trim() }); prev = S; S = n; save(); ui.sheet = 'sdetail'; ui.flash = ''; return; }
    const many = f.how === 'many', m = many ? 0 : parse(f.balance || '0'), i = many ? T() : f.date ? E.toDay(f.date) : NaN;
    if (!(m >= 0)) { f.error = 'Solde invalide.'; return; } if (!isFinite(i) || i > T()) { f.error = 'Date passée ou du jour.'; return; }
    const a = Object.assign({ id: 's' + Date.now(), type: f.type, bank: f.bank.trim(), name: f.name.trim(), start: { i, v: m }, ops: [], rates: [] }, extra);
    if (f.rate !== '') { const r = Number(String(f.rate).replace(',', '.')); if (!(r >= 0 && r < 20)) { f.error = 'Taux invalide.'; return; } a.rates = [{ i, r }]; }
    n.savings.push(a); prev = S; S = n; save(); ui.sk = n.savings.length - 1; ui.flash = many ? '' : 'Épargne ajoutée';
    if (many) { ui.sheet = 'sdetail'; openWizard(ui.sk, true); } else ui.sheet = 'sdetail';
  },
  deleteSaving: () => { const n = E.copy(S); n.savings.splice(ui.sk, 1); commit(n, 'Livret supprimé'); return true; },
  newSop: () => { ui.form = Object.assign(nf(), { mode: 'op', sign: 'in', amount: '', date: E.iso(T()), label: '' }); ui.sheet = 'sop'; },
  editSop: v => { const o = S.savings[ui.sk].ops.find(x => x.id === v); ui.form = Object.assign(nf(), { mode: 'op', id: v, sign: o.bal != null ? 'bal' : o.amount > 0 ? 'in' : 'out', amount: plain(Math.abs(o.bal != null ? o.bal : o.amount)), date: E.iso(o.i), label: o.label || '' }); ui.sheet = 'sop'; },
  editStart: () => { const a = S.savings[ui.sk]; ui.form = Object.assign(nf(), { mode: 'start', amount: plain(a.start.v), date: E.iso(a.start.i) }); ui.sheet = 'sop'; },
  saveSop: () => {
    const f = ui.form, m = parse(f.amount), i = f.date ? E.toDay(f.date) : NaN, n = E.copy(S), a = n.savings[ui.sk];
    if (!(m >= 0) || (f.mode !== 'start' && f.sign !== 'bal' && !(m > 0))) { f.error = 'Indiquez un montant.'; return; } if (!isFinite(i)) { f.error = 'Indiquez une date.'; return; }
    if (f.mode === 'start') { if (a.ops.some(o => o.i < i)) { f.error = 'Des opérations ou relevés précèdent cette date.'; return; } a.start = { i, v: m }; }
    else { if (i < a.start.i) { f.error = 'Date antérieure au solde de départ (' + dm(a.start.i) + ').'; return; } const o = f.sign === 'bal' ? { id: f.id || 'o' + Date.now(), i, bal: m, label: f.label.trim() } : { id: f.id || 'o' + Date.now(), i, amount: (f.sign === 'in' ? 1 : -1) * m, label: f.label.trim() }; a.ops = a.ops.filter(x => x.id !== o.id).concat(o).sort((x, y) => x.i - y.i); }
    prev = S; S = n; save(); ui.sheet = 'sdetail'; ui.flash = '';
  },
  deleteSop: () => { const n = E.copy(S), a = n.savings[ui.sk]; a.ops = a.ops.filter(x => x.id !== ui.form.id); prev = S; S = n; save(); ui.sheet = 'sdetail'; },
  newRate: () => { const a = S.savings[ui.sk]; ui.form = Object.assign(nf(), { date: E.iso(T()), rate: num(E.rateAt(a, T())) }); ui.sheet = 'srate'; },
  editRate: v => { const r = S.savings[ui.sk].rates.find(x => x.i === Number(v)); ui.form = Object.assign(nf(), { orig: r.i, date: E.iso(r.i), rate: num(r.r) }); ui.sheet = 'srate'; },
  saveRate: () => {
    const f = ui.form, r = Number(String(f.rate).replace(',', '.')), i = f.date ? E.toDay(f.date) : NaN;
    if (!(r >= 0 && r < 20)) { f.error = 'Taux invalide.'; return; } if (!isFinite(i)) { f.error = 'Indiquez une date.'; return; }
    const p = E.parts(i), q = E.monthDay(p.y, p.m, p.d >= 16 ? 16 : 1), n = E.copy(S), a = n.savings[ui.sk];
    a.rates = (a.rates || []).filter(x => x.i !== f.orig && x.i !== q).concat({ i: q, r }).sort((x, y) => x.i - y.i);
    prev = S; S = n; save(); ui.sheet = 'sdetail'; ui.flash = '';
  },
  deleteRate: () => { const n = E.copy(S), a = n.savings[ui.sk]; a.rates = a.rates.filter(x => x.i !== ui.form.orig); prev = S; S = n; save(); ui.sheet = 'sdetail'; }
});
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
/* Épargne · projets : un objectif suivi sur plusieurs livrets, notification une fois atteint ; meilleur livret pour un surplus.
   Dépend de : E.savingOps, E.savingAt. */
/* S.projects = [{ id, name, goal (centimes), accts: [id de livret], date: jour cible | null, hit: jour où l'objectif a été atteint }] */
function projInfo(p, quick) {
  const t = T(), L = (S.savings || []).filter(a => (p.accts || []).includes(a.id)), H = t + 1826;
  const lists = L.map(a => E.savingOps(S, a, H)), at = i => L.reduce((s, a, k) => s + E.savingAt(a, i, lists[k]), 0);
  const cur = at(t), left = Math.max(0, p.goal - cur), P = E.parts(t);
  /* à ce rythme : versements déjà prévus (opérations mensuelles, virements programmés), hors intérêts */
  let reach = cur >= p.goal ? t : null; if (quick) return { cur }; if (reach == null) for (let m = 1; m <= 60; m++) { const i = E.monthDay(P.y, P.m + m, 1) - 1; if (at(i) >= p.goal) { reach = i; break; } }
  let need = null, months = null;
  if (p.date && left) { months = Math.max(1, (E.parts(p.date).y - P.y) * 12 + E.parts(p.date).m - P.m); const r = L.length ? L.reduce((s, a) => s + E.rateAt(a, t), 0) / L.length : 0, gain = cur * r / 100 * months / 12; need = Math.max(0, Math.ceil((left - gain) / months / 100) * 100); }
  return { L, cur, left, reach, need, months, pct: p.goal ? Math.min(100, cur / p.goal * 100) : 0 };
}
const projAccts = p => (S.savings || []).filter(a => (p.accts || []).includes(a.id)).map(a => a.name || (E.SAVING_TYPES[a.type] || {}).label || 'Livret');
const monthYear = i => MOIS_L[E.parts(i).m] + ' ' + E.parts(i).y;
function projSection() {
  const P = S.projects || [];
  if (!(S.savings || []).length) return '';
  if (!P.length) return `<button class="row" data-a="projNew" style="min-height:52px"><span class="grow">Créer un projet d'épargne<span class="sub">Un objectif, un ou plusieurs livrets, une date si vous voulez</span></span><span class="mut">›</span></button>`;
  const card = (p, k) => { const x = projInfo(p), ok = x.cur >= p.goal, late = p.date && x.reach && x.reach > p.date;
    const line = ok ? 'Objectif atteint' + (p.hit ? ' le ' + dm(p.hit) + ' ' + E.parts(p.hit).y : '') : p.date ? (x.reach && x.reach <= p.date ? 'Vos versements prévus suffisent pour le ' + dm(p.date) + ' ' + E.parts(p.date).y : 'Environ ' + money(x.need) + ' par mois jusqu\'au ' + dm(p.date) + ' ' + E.parts(p.date).y + ', intérêts compris') : x.reach ? 'À ce rythme : atteint en ' + monthYear(x.reach) : 'Aucun versement prévu vers ' + (x.L.length > 1 ? 'ces livrets' : 'ce livret');
    return `<button class="row prj" data-a="projEdit" data-v="${k}"><span class="grow"><span style="display:flex;justify-content:space-between;gap:8px"><span>${esc(p.name || 'Projet')}</span><strong>${money(x.cur)}<span class="mut" style="font-weight:400"> / ${money(p.goal)}</span></strong></span><span class="prj-bar"><span style="width:${x.pct.toFixed(1)}%;background:${ok ? '#0F7A36' : '#2236D9'}"></span></span><span class="sub${late ? ' warn-t' : ''}">${esc(line)}</span><span class="sub">${esc(projAccts(p).join(' + ') || 'Aucun livret')}${ok ? '' : ' · reste ' + money(x.left)}</span></span></button>`; };
  return `<section><div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">Projets</h2><button class="link" data-a="projNew" style="font-size:13px">Nouveau projet</button></div>${P.map(card).join('')}<div class="mut" style="font-size:12px">Chaque projet suit la somme des livrets choisis. Un livret peut servir à plusieurs projets : il compte alors dans chacun.</div></section>`;
}
function projSheet() {
  const f = ui.form, L = S.savings || [], isNew = f.k === undefined;
  return head(isNew ? 'Nouveau projet' : 'Projet') + field('Nom', 'pj-name', 'name', 'text', 'maxlength="40" placeholder="ex. Voiture, apport, voyage"') +
    `<div><div class="mut">Objectif</div>${amountBox('pj-goal', f.goal, 'data-in="form" data-v="goal" aria-label="Objectif"', 'slim')}</div>
<div class="mut">Livrets comptés</div><div style="display:flex;flex-wrap:wrap;gap:6px">${L.map(a => { const on = (f.accts || []).includes(a.id); return `<button class="btn" style="min-height:32px;font-size:12.5px;${on ? 'background:#101114;color:#fff' : ''}" data-a="projAcc" data-v="${esc(a.id)}" aria-pressed="${on}">${esc(a.name || (E.SAVING_TYPES[a.type] || {}).label || 'Livret')} · ${money(accInfo(a).v)}</button>`; }).join('')}</div>
${field('Date cible (facultatif)', 'pj-date', 'date', 'date', `min="${E.iso(T() + 1)}"`)}<div class="mut" style="font-size:12px">Avec une date, l'app calcule ce qu'il faut verser chaque mois. Sans date, elle dit quand vos versements prévus l'atteindront.</div>
${f.error ? `<div class="warn">${esc(f.error)}</div>` : ''}<div style="display:flex;justify-content:space-between;align-items:center">${isNew ? '<span></span>' : `<button class="btn danger" data-a="projDel">${ui.projArm ? 'Confirmer' : 'Supprimer'}</button>`}<button class="btn pri" data-a="projSave">Enregistrer</button></div>`;
}
/* notification quand un projet atteint son objectif (une seule fois) */
function checkProjects() {
  if (!S || !(S.projects || []).length) return; let msg = null;
  S.projects.forEach(p => { if (p.hit || !p.goal) return; const x = projInfo(p, true); if (x.cur >= p.goal) { p.hit = T(); msg = p; } });
  if (!msg) return; try { keep(); } catch (e) {}
  const t = 'Projet « ' + (msg.name || 'Projet') + ' » atteint', b = 'Objectif de ' + fmt(msg.goal).replace(',00', '') + ' atteint.'; ui.flash = t; if (BR && BR.test && S.settings.caps !== false) try { BR.test(t, b); } catch (e) {}
}
function bestLivret(m) { const t = T(), L = (S.savings || []).filter(a => !['pel', 'cat', 'parts', 'av'].includes(a.type)).map(a => { const x = accInfo(a), ty = E.SAVING_TYPES[a.type] || {}; return { id: a.id, r: x.r, room: ty.cap ? ty.cap - x.v : Infinity }; }).filter(x => x.room > 0).sort((a, b) => (b.room >= m) - (a.room >= m) || b.r - a.r); return L[0] || null; }
/* actions de cet écran (data-a) */
Object.assign(A, {
  projNew: () => { const L = S.savings || []; ui.form = Object.assign(nf(), { name: '', goal: '', accts: L.length === 1 ? [L[0].id] : [], date: '' }); ui.projArm = false; ui.sheet = 'proj'; ui.flash = ''; },
  projEdit: v => { const p = (S.projects || [])[+v]; if (!p) return; ui.form = Object.assign(nf(), { k: +v, name: p.name || '', goal: plain(p.goal), accts: (p.accts || []).slice(), date: p.date ? E.iso(p.date) : '' }); ui.projArm = false; ui.sheet = 'proj'; ui.flash = ''; },
  projAcc: v => { const f = ui.form, A = f.accts || (f.accts = []), k = A.indexOf(v); if (k >= 0) A.splice(k, 1); else A.push(v); },
  projSave: () => { const f = ui.form, g = parse(f.goal || ''); if (!(g > 0)) { f.error = 'Indiquez un objectif.'; return; } if (!(f.accts || []).length) { f.error = 'Choisissez au moins un livret.'; return; } const d = f.date ? E.toDay(f.date) : null; if (d != null && !(d > T())) { f.error = 'La date cible doit être à venir.'; return; }
    const n = E.copy(S); n.projects = n.projects || []; const p = { id: f.k !== undefined ? n.projects[f.k].id : 'p' + Date.now(), name: (f.name || '').trim() || 'Projet', goal: g, accts: f.accts.slice(), date: d };
    if (f.k !== undefined) { const o = n.projects[f.k]; if (o.hit && o.goal === g) p.hit = o.hit; n.projects[f.k] = p; } else n.projects.push(p);
    commit(n, f.k !== undefined ? 'Projet modifié' : 'Projet créé'); return true; },
  projDel: () => { if (!ui.projArm) { ui.projArm = true; return; } ui.projArm = false; const n = E.copy(S); n.projects.splice(ui.form.k, 1); commit(n, 'Projet supprimé'); return true; }
});
/* Épargne · reprise de l'historique d'un livret par relevés (BETA) : assistant date par date.
   Dépend de : banques, livrets. */
function wizDates(f, a) {
  const t = T(), y = E.parts(t).y, y0 = f.from === 'prev' ? y - 1 : y, out = [];
  if (f.freq === 'y') { for (let k = y0; k <= y; k++) out.push(E.monthDay(k, 0, 1)); }
  else { const step = f.freq === 'q' ? 3 : 1; for (let k = y0 * 12; k <= E.mkey(t); k += step) { const i = E.monthDay(Math.floor(k / 12), k % 12, 1); if (i <= t) out.push(i - 1 >= E.monthDay(y0, 0, 1) - 1 ? i - 1 : i); } }
  out.push(t);
  return [...new Set(out)].filter(i => i <= t).sort((p, q) => p - q);
}
function wizHTML() {
  const W = ui.wiz; if (!W) return '';
  const a = S.savings[W.k]; if (!a) { ui.wiz = null; return ''; }
  const x = accInfo(a), ds = W.dates, val = i => parse(W.vals[E.iso(i)] || ''), filled = ds.filter(i => val(i) >= 0);
  const opt = (k, v, l, sub) => `<button data-a="wizSet" data-k="${k}" data-v="${v}" aria-pressed="${W[k] === v}" class="wz-opt${W[k] === v ? ' on' : ''}"><span>${l}</span><span class="sub">${sub}</span></button>`;
  /* frise des dates : trait plein = saisi, cercle = passé, bleu = en cours */
  const rail = `<div class="wz-rail" aria-hidden="true">${ds.map((i, n) => `<span class="${W.step === 'ask' && n === W.i ? 'cur' : val(i) >= 0 ? 'ok' : n < W.i || W.step === 'done' ? 'skip' : ''}"></span>`).join('')}</div><div class="wz-railt mut"><span>${dm(ds[0])} ${E.parts(ds[0]).y}</span><span>${dm(ds[ds.length - 1])}</span></div>`;
  let body = '';
  if (W.step === 'intro') body = `<h1 style="margin:6px 0 6px">Reprendre le passé</h1><p class="mut" style="margin:0 0 4px;font-size:14.5px;line-height:1.45">Une date à la fois, recopiez le solde lu sur un relevé de ${esc(x.label)}. Passez celles que vous n'avez pas : l'app relie les relevés entre eux.</p>
<h2 style="margin-top:18px">Rythme</h2><div class="wz-opts">${opt('freq', 'm', 'Fin de mois', 'le plus précis')}${opt('freq', 'q', 'Trimestre', '31 mars, 30 juin…')}${opt('freq', 'y', '1er janvier', 'un par an')}</div>
<h2 style="margin-top:16px">Depuis</h2><div class="wz-opts">${opt('from', 'cur', 'Janvier ' + YEAR(), 'cette année')}${opt('from', 'prev', 'Janvier ' + (YEAR() - 1), 'deux ans')}</div>
<div class="wz-foot"><button class="btn pri wz-wide" data-a="wizStart">Commencer · ${ds.length} dates</button></div>`;
  else if (W.step === 'ask') { const i = ds[W.i], p = E.parts(i), key = E.iso(i), est = a.start && i >= a.start.i && !W.fresh ? E.savingAt(a, i, x.list) : null;
    body = `${rail}<div class="wz-q"><div class="wz-leaf" aria-hidden="true"><span>${MOIS[p.m].replace('.', '')}</span><b>${p.d}</b><span>${p.y}</span></div><div><div class="mut" style="font-size:12.5px">Relevé ${W.i + 1} sur ${ds.length}</div><div style="font-size:21px;font-weight:700;line-height:1.15;margin-top:2px">Solde ${i === T() ? 'aujourd\'hui' : 'au ' + dm(i) + ' ' + p.y}</div>${est !== null ? `<div class="mut" style="font-size:13px;margin-top:4px">Estimé à cette date : ${money(est)}</div>` : ''}</div></div>
<label class="amount" for="wz-in" style="margin-top:22px;flex:none"><input id="wz-in" inputmode="decimal" enterkeyhint="next" placeholder="0,00" value="${esc(W.vals[key] || '')}" data-in="wizv" data-v="${key}" autocomplete="off" style="flex:1;min-width:0;border:0;background:none;font:750 64px Archivo,sans-serif;font-stretch:66%;font-variant-numeric:tabular-nums;outline:none;padding:0;color:#101114"><span class="num" style="font-size:30px">€</span></label>
<div class="wz-foot" style="display:flex;gap:8px"><button class="btn" data-a="wizPrev" aria-label="Précédent" style="min-width:48px">‹</button><button class="btn" data-a="wizSkip" style="flex:1">Je ne l'ai pas</button><button class="btn pri" data-a="wizNext" style="flex:1.2">${W.i < ds.length - 1 ? 'Suivant' : 'Terminer'}</button></div>`; }
  else { const pts = ds.map(i => [i, val(i)]).filter(q => q[1] >= 0), Wd = 340, Hd = 90, vmax = Math.max(1, ...pts.map(q => q[1])), X = i => (i - ds[0]) / ((ds[ds.length - 1] - ds[0]) || 1) * Wd, Y = v => Hd - 6 - v / vmax * (Hd - 16);
    body = `<h1 style="margin:6px 0 2px">${filled.length ? filled.length + ' relevé' + (filled.length > 1 ? 's' : '') : 'Aucun relevé'}</h1><div class="mut" style="font-size:13.5px">${esc(x.label)}${a.bank ? ' · ' + esc(a.bank) : ''}</div>
${pts.length > 1 ? `<svg viewBox="0 0 ${Wd} ${Hd}" style="width:100%;height:${Hd}px;display:block;margin-top:12px" role="img" aria-label="Soldes saisis"><path d="M${pts.map(q => X(q[0]).toFixed(1) + ' ' + Y(q[1]).toFixed(1)).join('L')}V${Hd}H${X(pts[0][0]).toFixed(1)}Z" fill="#2236D9" fill-opacity=".1"/><path d="M${pts.map(q => X(q[0]).toFixed(1) + ' ' + Y(q[1]).toFixed(1)).join('L')}" fill="none" stroke="#2236D9" stroke-width="2"/>${pts.map(q => `<circle cx="${X(q[0]).toFixed(1)}" cy="${Y(q[1]).toFixed(1)}" r="3.5" fill="#fff" stroke="#2236D9" stroke-width="2"/>`).join('')}</svg>` : ''}
<div class="wz-ledger">${ds.map((i, n) => `<button data-a="wizGo" data-v="${n}"><span>${dm(i)} ${E.parts(i).y}</span><i></i><span class="${val(i) >= 0 ? '' : 'mut'}">${val(i) >= 0 ? money(val(i)) : 'non connu'}</span></button>`).join('')}</div>
<div class="wz-foot" style="display:flex;gap:8px"><button class="btn" data-a="wizGo" data-v="${ds.length - 1}">‹ Revoir</button><button class="btn pri" style="flex:1" data-a="wizSave" ${filled.length ? '' : 'disabled'}>Enregistrer</button></div>`; }
  return `<div id="wiz" style="${ui.wizSeen ? 'animation:none' : ''}" role="dialog" aria-modal="true" aria-label="Reprendre le passé"><div style="display:flex;justify-content:space-between;align-items:center;min-height:40px"><span class="mut" style="font-size:13px;display:flex;align-items:center;gap:8px">${bankBadge(a.bank, 22)}${esc(x.label)}</span><button class="link" data-a="wizClose">Fermer</button></div><div class="wz-body">${body}</div></div>`;
}

function openWizard(k, fresh) {
  const a = S.savings[k], W = { k, fresh, step: 'intro', freq: 'm', from: 'cur', i: 0, vals: {} };
  (a.ops || []).filter(o => o.bal != null).forEach(o => { W.vals[E.iso(o.i)] = plain(o.bal); });
  W.dates = wizDates(W, a); ui.wiz = W;
}
function focusWiz() { setTimeout(() => { const el = document.getElementById('wz-in'); if (el) el.focus(); }, 60); }
/* actions de cet écran (data-a) */
Object.assign(A, {
  openWiz: () => { openWizard(ui.sk, false); },
  wizSet: (v, el) => { ui.wiz[el.dataset.k] = v; ui.wiz.dates = wizDates(ui.wiz, S.savings[ui.wiz.k]); },
  wizStart: () => { ui.wiz.step = 'ask'; ui.wiz.i = 0; focusWiz(); },
  wizNext: () => { const W = ui.wiz, v = W.vals[E.iso(W.dates[W.i])]; if (v && !(parse(v) >= 0)) return; if (W.i < W.dates.length - 1) { W.i++; focusWiz(); } else W.step = 'done'; },
  wizSkip: () => { const W = ui.wiz; delete W.vals[E.iso(W.dates[W.i])]; if (W.i < W.dates.length - 1) { W.i++; focusWiz(); } else W.step = 'done'; },
  wizPrev: () => { const W = ui.wiz; if (W.i > 0) { W.i--; focusWiz(); } else W.step = 'intro'; },
  wizGo: v => { ui.wiz.step = 'ask'; ui.wiz.i = Number(v); focusWiz(); },
  wizClose: () => { ui.wiz = null; },
  wizSave: () => {
    const W = ui.wiz; ui.form = Object.assign(nf(), { fresh: W.fresh }); W.dates.forEach(i => { const v = W.vals[E.iso(i)]; if (v && String(v).trim()) ui.form['w' + E.iso(i)] = v; });
    ui.sk = W.k; ui.wiz = null; return A.saveWiz();
  },
  saveWiz: () => {
    const f = ui.form, n = E.copy(S), a = n.savings[ui.sk], got = [];
    Object.keys(f).filter(k => /^w\d{4}-/.test(k) && String(f[k]).trim() !== '').forEach(k => got.push([E.toDay(k.slice(1)), parse(f[k])]));
    if (f.extra && String(f.extrav || '').trim() !== '') got.push([E.toDay(f.extra), parse(f.extrav)]);
    if (got.some(g => !(g[1] >= 0))) { f.error = 'Un des soldes est invalide.'; return; }
    if (!got.length) { ui.sheet = 'sdetail'; return; }
    got.sort((p, q) => p[0] - q[0]); const cnt = got.length;
    const days = new Set(got.map(g => g[0])); a.ops = a.ops.filter(o => !(o.bal != null && days.has(o.i)));
    if (f.fresh || got[0][0] < a.start.i) { if (!f.fresh && a.start.v) a.ops.push({ id: 'o' + Date.now() + 's', i: a.start.i, bal: a.start.v, label: 'Ancien départ' }); const g = got.shift(); a.start = { i: g[0], v: g[1] }; }
    got.forEach((g, k) => a.ops.push({ id: 'o' + Date.now() + k, i: g[0], bal: g[1], label: '' }));
    a.ops.sort((p, q) => p.i - q.i); prev = S; S = n; save(); ui.sheet = 'sdetail'; ui.flash = cnt + ' relevé' + (cnt > 1 ? 's' : '') + ' enregistré' + (cnt > 1 ? 's' : '');
  }
});
/* Épargne · parts sociales : guide plein écran (achats, valeur d'une part, taux votés). */
const COOP = ['Crédit Agricole', 'Crédit Mutuel', 'Banque Populaire', "Caisse d'Épargne", 'Crédit Coopératif'];
function openParts(k) {
  const a = k != null ? S.savings[k] : null, P = a && a.parts;
  ui.pw = P ? { k, step: 'bank', bank: a.bank || '', nominal: plain(P.nominal), lots: P.lots.map(l => ({ d: E.iso(l.i), n: String(l.n) })), rates: Object.fromEntries((a.rates || []).map(r => [E.parts(r.i).y, num(r.r)])), pay: P.pay, reinvest: !!P.reinvest }
    : { step: 'bank', bank: '', nominal: '', lots: [{ d: E.iso(E.monthDay(YEAR(), 0, 1)), n: '' }], rates: {}, pay: 5, reinvest: false };
  ui.sheet = null;
}
function pwTotal() { const el = document.getElementById('pw-total'); if (!el || !ui.pw) return; const nom = parse(ui.pw.nominal || ''), n = pwLots(ui.pw).reduce((t, l) => t + l.n, 0); el.innerHTML = nom > 0 && n ? `${num(n, n % 1 ? 2 : 0)} parts × ${fmt(nom)} = <strong style="color:#101114">${fmt(Math.round(n * nom))}</strong>` : ''; }
function pwLots(W) { return W.lots.map(l => ({ i: l.d ? E.toDay(l.d) : NaN, n: dec(l.n) })).filter(l => isFinite(l.i) && l.n > 0).sort((a, b) => a.i - b.i); }
function pwHTML() {
  const W = ui.pw; if (!W) return '';
  const steps = ['bank', 'nominal', 'lots', 'rate', 'done'], si = steps.indexOf(W.step), nom = parse(W.nominal || ''), lots = pwLots(W), nParts = lots.reduce((t, l) => t + l.n, 0);
  const y0 = lots.length ? E.parts(lots[0].i).y : YEAR(), years = []; for (let y = y0; y <= YEAR(); y++) years.push(y);
  const rail = `<div class="wz-rail" aria-hidden="true">${steps.map((x, n) => `<span class="${n === si ? 'cur' : n < si ? 'ok' : ''}"></span>`).join('')}</div>`;
  const foot = (next, label) => `<div class="wz-foot" style="display:flex;gap:8px">${si ? '<button class="btn" data-a="pwPrev" style="min-width:48px" aria-label="Précédent">‹</button>' : ''}<button class="btn pri" style="flex:1" data-a="${next}">${label || 'Suivant'}</button></div>`;
  let body = '';
  if (W.step === 'bank') body = `${rail}<h1 style="margin:16px 0 6px">Parts sociales</h1><p class="mut" style="margin:0 0 12px;font-size:14.5px;line-height:1.45">Quatre questions et c'est réglé : la banque, la valeur d'une part, vos achats, puis la rémunération votée chaque année.</p>
<h2>Quelle banque ?</h2><div class="wz-opts">${COOP.map(b => `<button class="wz-opt${W.bank === b ? ' on' : ''}" data-a="pwSet" data-k="bank" data-v="${esc(b)}" style="flex-direction:row;align-items:center;gap:10px">${bankBadge(b, 26)}<span>${esc(b)}</span></button>`).join('')}</div>
<label class="lab" for="pw-bank" style="margin-top:10px">Autre<input id="pw-bank" class="in" value="${COOP.includes(W.bank) ? '' : esc(W.bank)}" data-in="pw" data-v="bank" placeholder="nom de la banque"></label>${foot('pwNext')}`;
  else if (W.step === 'nominal') body = `${rail}<h1 style="margin:16px 0 6px">Valeur d'une part</h1><p class="mut" style="margin:0;font-size:14.5px">Elle figure sur vos relevés ou votre bulletin de souscription et ne change pas.</p>
<label class="amount" for="pw-nom" style="margin-top:22px;flex:none"><input id="pw-nom" inputmode="decimal" placeholder="0,00" value="${esc(W.nominal)}" data-in="pw" data-v="nominal" style="flex:1;min-width:0;border:0;background:none;font:750 64px Archivo,sans-serif;font-stretch:66%;outline:none;padding:0;color:#101114"><span class="num" style="font-size:30px">€</span></label>${foot('pwNext')}`;
  else if (W.step === 'lots') body = `${rail}<h1 style="margin:16px 0 6px">Vos achats</h1><p class="mut" style="margin:0 0 6px;font-size:14.5px">Une ligne par souscription. Une revente : nombre négatif.</p>
<div>${W.lots.map((l, k) => `<div class="row" style="gap:8px;min-height:56px"><input id="pw-d${k}" class="in" type="date" max="${E.iso(T())}" value="${esc(l.d)}" data-in="pw" data-v="lot:${k}:d" style="flex:1;text-align:left" aria-label="Date"><input id="pw-n${k}" class="in" inputmode="decimal" placeholder="parts" value="${esc(l.n)}" data-in="pw" data-v="lot:${k}:n" style="flex:0 0 84px" aria-label="Nombre de parts">${W.lots.length > 1 ? `<button class="link" data-a="pwDelLot" data-v="${k}" aria-label="Retirer" style="text-decoration:none;font-size:20px">×</button>` : ''}</div>`).join('')}</div>
<button class="btn" data-a="pwAddLot" style="align-self:flex-start;margin-top:8px">+ Un autre achat</button>
<div id="pw-total" class="mut" style="margin-top:12px">${nom > 0 && nParts ? `${num(nParts, nParts % 1 ? 2 : 0)} parts × ${fmt(nom)} = <strong style="color:#101114">${fmt(Math.round(nParts * nom))}</strong>` : ''}</div>${foot('pwNext')}`;
  else if (W.step === 'rate') body = `${rail}<h1 style="margin:16px 0 6px">Rémunération</h1><p class="mut" style="margin:0 0 6px;font-size:14.5px">Le taux est voté chaque année en assemblée générale. Laissez vide une année inconnue : la précédente est reprise.</p>
<div>${years.map(y => `<label class="row" style="min-height:48px;gap:10px"><span class="grow">Année ${y}</span><input id="pw-r${y}" class="in" inputmode="decimal" placeholder="${y === years[0] ? 'taux' : 'idem'}" value="${esc(W.rates[y] || '')}" data-in="pw" data-v="rate:${y}" style="flex:0 0 90px"><span class="mut">%</span></label>`).join('')}</div>
<h2 style="margin-top:14px">Versée en</h2><div style="display:flex;flex-wrap:wrap;gap:6px">${[3, 4, 5, 6].map(m => `<button class="btn" style="min-height:34px;font-size:13px;${W.pay === m ? 'background:#101114;color:#fff' : ''}" data-a="pwSet" data-k="pay" data-v="${m}">${MOIS_L[m]}</button>`).join('')}</div>
<label class="row" style="margin-top:8px"><span class="grow">Réinvestie en nouvelles parts</span><input class="sw" type="checkbox" role="switch" data-ch="pwReinvest" ${W.reinvest ? 'checked' : ''}></label>${foot('pwNext')}`;
  else { const rate = (() => { let r = 0; years.forEach(y => { if (W.rates[y]) r = dec(W.rates[y]); }); return r; })(), inc = Math.round(nParts * nom * rate / 100);
    body = `${rail}<h1 style="margin:16px 0 2px">${fmt(Math.round(nParts * nom))}</h1><div class="mut">${esc(W.bank || 'Banque')} · ${num(nParts, nParts % 1 ? 2 : 0)} parts à ${fmt(nom)}</div>
<div class="wz-ledger">${lots.map(l => `<div style="display:flex;align-items:baseline;gap:8px;min-height:36px"><span>${dm(l.i)} ${E.parts(l.i).y}</span><i style="flex:1;border-bottom:1.5px dotted #B8BAC1"></i><span style="font-weight:700">${l.n > 0 ? '+' : ''}${num(l.n, l.n % 1 ? 2 : 0)} parts</span></div>`).join('')}</div>
<div class="row" style="min-height:44px"><span class="grow">Rémunération récente</span><strong>${num(rate)} %</strong></div><div class="row" style="min-height:44px"><span class="grow">Soit par an, environ<span class="sub">brut, versé en ${MOIS_L[W.pay]}${W.reinvest ? ', réinvesti' : ''}</span></span><strong>${fmt(inc)}</strong></div>${foot('pwSave', 'Enregistrer')}`; }
  return `<div id="wiz" style="${ui.wizSeen ? 'animation:none' : ''}" role="dialog" aria-modal="true" aria-label="Parts sociales"><div style="display:flex;justify-content:space-between;align-items:center;min-height:40px"><span class="mut" style="font-size:13px">Parts sociales</span><button class="link" data-a="pwClose">Fermer</button></div><div class="wz-body">${body}${W.error ? `<div class="warn" style="margin-top:10px">${esc(W.error)}</div>` : ''}</div></div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  pwEdit: () => { openParts(ui.sk); },
  pwSet: (v, el) => { ui.pw[el.dataset.k] = el.dataset.k === 'pay' ? Number(v) : v; },
  pwClose: () => { ui.pw = null; },
  pwPrev: () => { const st = ['bank', 'nominal', 'lots', 'rate', 'done'], W = ui.pw; W.error = ''; W.step = st[Math.max(0, st.indexOf(W.step) - 1)]; },
  pwAddLot: () => { ui.pw.lots.push({ d: E.iso(T()), n: '' }); },
  pwDelLot: v => { ui.pw.lots.splice(Number(v), 1); },
  pwNext: () => {
    const W = ui.pw, st = ['bank', 'nominal', 'lots', 'rate', 'done']; W.error = '';
    if (W.step === 'bank' && !String(W.bank).trim()) { W.error = 'Choisissez ou tapez la banque.'; return; }
    if (W.step === 'nominal' && !(parse(W.nominal) > 0)) { W.error = 'Indiquez la valeur d\'une part.'; return; }
    if (W.step === 'lots') { const L = pwLots(W); if (!L.length || L[0].n <= 0) { W.error = 'Indiquez au moins un achat daté.'; return; } if (L.some(l => l.i > T())) { W.error = 'Pas de date dans le futur.'; return; } }
    W.step = st[st.indexOf(W.step) + 1];
  },
  pwSave: () => {
    const W = ui.pw, nom = parse(W.nominal), L = pwLots(W), n = E.copy(S); n.savings = n.savings || [];
    const rates = []; Object.keys(W.rates).filter(y => String(W.rates[y]).trim() !== '').sort().forEach(y => { const r = dec(W.rates[y]); if (r >= 0 && r < 30) rates.push({ i: E.monthDay(Number(y), 0, 1), r }); });
    const lots = L.map(l => ({ i: l.i, n: l.n })), first = lots[0];
    const ops = lots.slice(1).map((l, k) => ({ id: 'pp' + Date.now() + k, i: l.i, amount: Math.round(l.n * nom), label: (l.n > 0 ? 'Achat de ' : 'Revente de ') + num(Math.abs(l.n), l.n % 1 ? 2 : 0) + ' parts', pl: true }));
    const base = W.k != null ? n.savings[W.k] : { id: 's' + Date.now(), type: 'parts', name: '', ops: [] };
    Object.assign(base, { type: 'parts', bank: String(W.bank).trim(), start: { i: first.i, v: Math.round(first.n * nom) }, rates, parts: { nominal: nom, lots, pay: W.pay, reinvest: W.reinvest } });
    base.ops = (base.ops || []).filter(o => !o.pl).concat(ops).sort((a, b) => a.i - b.i);
    rememberBank(n, W.bank);
    if (W.k == null) n.savings.push(base);
    prev = S; S = n; save(); ui.sk = W.k != null ? W.k : n.savings.length - 1; ui.pw = null; ui.tab = 'savings'; ui.sheet = 'sdetail'; ui.flash = 'Parts sociales enregistrées';
  }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  pwReinvest: (el, k) => { ui.pw.reinvest = el.checked; return render(); }
});
/* Épargne · assurance vie : guide plein écran (fonds €, unités de compte, horloge des 8 ans).
   Dépend de : lignes de Bourse (unités de compte), comptes. */
/* ---------- assurance vie : guide plein écran (fonds € + unités de compte) ----------
   Le fonds € devient une épargne (intérêts au jour près). Chaque UC devient une ligne de Bourse, enveloppe « Assurance vie »,
   reliée au contrat (avId), valorisée à la main comme un titre non coté. */
const AV_INS = ['Linxea', 'Lucya Cardif', 'Boursorama Vie', 'Fortuneo Vie', 'Placement-direct', 'Yomoni', 'Nalo', 'Ramify', 'Crédit Agricole', 'BNP Paribas', 'Société Générale', 'LCL', "Caisse d'Épargne", 'Crédit Mutuel'];
const AV_GOLD = '#E0A100', AV_UC = '#2236D9';
function avUcOf(id) { return S.invest.holdings.map((h, k) => ({ h, k })).filter(x => x.h.avId === id); }
function ucVal(h) { return Math.round(E.position(h, T()).qty * (h.unlisted ? h.unlisted.price : 0) * 100); }
function openAv(k) {
  ui.search = { q: '', results: [], busy: false, error: '' };
  const a = k != null ? S.savings[k] : null;
  ui.av = a ? { k, fee: a.av && a.av.fee ? num(a.av.fee, 2) : '', step: 'who', bank: a.bank || '', contract: a.name || '', open: E.iso((a.av && a.av.open) || a.start.i), euro: plain(E.savingAt(a, T())), rate: (() => { const r = (a.rates || []).slice(-1)[0]; return r ? num(r.r) : ''; })(),
      uc: avUcOf(a.id).map(({ h }) => h.unlisted ? { sym: h.sym, name: h.name, inv: plain(Math.round((E.position(h, T()).cost || h.pru * h.qty) * 100)), val: plain(ucVal(h)) } : { sym: h.sym, name: h.name, quoted: true, inv: plain(Math.round((E.position(h, T()).cost || h.pru * h.qty) * 100)), qty: String(E.position(h, T()).qty || h.qty).replace('.', ',') }) }
    : { step: 'who', bank: '', contract: '', open: E.iso(T()), euro: '', rate: '', uc: [], fee: '' };
  ui.sheet = null;
}
/* Horloge des 8 ans : un segment par année, le dernier se remplit au fil des jours */
function avClock(open, big) { return envClock(open, 8, big, 'Contrat majeur.', 'Majeur le', ' Ensuite, 4 600 € de gains par an retirés sans impôt sur le revenu (9 200 € pour un couple).', ' Chaque année, 4 600 € de gains retirés sans impôt sur le revenu (9 200 € pour un couple).'); }
function envClock(open, N, big, doneT, dueT, dueTail, doneTail) {
  const t = T(), yrs = Math.max(0, (t - open) / 365.25), R = big ? 64 : 34, W = big ? 10 : 6, S0 = R + W, C = 2 * Math.PI * R, seg = C / N, gap = big ? 5 : 3.5;
  const arcs = [...Array(N)].map((_, n) => { const f = Math.max(0, Math.min(1, yrs - n)), len = seg - gap;
    return `<circle cx="${S0}" cy="${S0}" r="${R}" fill="none" stroke="#E3E4E8" stroke-width="${W}" stroke-dasharray="${len.toFixed(1)} ${(C - len).toFixed(1)}" stroke-dashoffset="${(-n * seg).toFixed(1)}"/>` +
      (f > 0 ? `<circle cx="${S0}" cy="${S0}" r="${R}" fill="none" stroke="${yrs >= N ? '#0F7A36' : '#101114'}" stroke-width="${W}" stroke-dasharray="${(len * f).toFixed(1)} ${(C - len * f).toFixed(1)}" stroke-dashoffset="${(-n * seg).toFixed(1)}"/>` : ''); }).join('');
  const y8 = E.toDay(E.iso(open).replace(/^\d{4}/, m => String(Number(m) + N))), full = Math.floor(yrs), mo = Math.floor((yrs - full) * 12);
  const age = full ? `${full} an${full > 1 ? 's' : ''}${mo ? ' ' + mo + ' m' : ''}` : `${mo} mois`;
  return `<div style="display:flex;align-items:center;gap:${big ? 18 : 12}px"><svg width="${2 * S0}" height="${2 * S0}" viewBox="0 0 ${2 * S0} ${2 * S0}" style="transform:rotate(-90deg);flex:none" aria-hidden="true">${arcs}</svg>
<div style="margin-left:${-(2 * S0 + (big ? 18 : 12))}px;width:${2 * S0}px;text-align:center;flex:none"><div class="num" style="font-size:${big ? 30 : 15}px;line-height:1">${yrs >= N ? N + '+' : age}</div>${big ? `<div class="mut" style="font-size:11.5px">sur ${N} ans</div>` : ''}</div>
<div style="font-size:${big ? 14.5 : 13}px;line-height:1.4">${yrs >= N ? `<strong style="color:#0F7A36">${doneT}</strong>${doneTail}` : `<strong>${dueT} ${dm(y8)} ${E.parts(y8).y}.</strong>${dueTail}`}</div></div>`;
}
function ucQuoteVal(sym, qty) { const q = S.invest.cache[sym]; return q && q.price && (!q.cur || q.cur === 'EUR') ? Math.round(q.price * qty * 100) : null; }
function avLines(W) { return W.uc.map(u => { const inv = parse(u.inv || ''), name = String(u.name || '').trim();
  if (u.quoted) { const qty = dec(u.qty || ''), qv = qty > 0 ? ucQuoteVal(u.sym, qty) : null; return { name, inv, qty, sym: u.sym, quoted: true, val: qv != null ? qv : inv, est: qv == null }; }
  return { name, inv, val: u.val !== '' && u.val != null ? parse(u.val) : inv, sym: u.sym }; }).filter(u => u.name && u.inv > 0 && (!u.quoted || u.qty > 0)); }
function avTotals(W) { const e = parse(W.euro || '') || 0, L = avLines(W), uc = L.reduce((t, u) => t + (isFinite(u.val) ? u.val : u.inv), 0), inv = L.reduce((t, u) => t + u.inv, 0); return { e, uc, inv, tot: e + uc, L }; }
function avSplit(e, uc) { const tot = e + uc; if (!(tot > 0)) return ''; const pe = Math.round(e / tot * 100);
  return `<div style="display:flex;height:14px;border-radius:7px;overflow:hidden;margin:10px 0 6px;gap:2px">${e > 0 ? `<span style="flex:${e};background:${AV_GOLD}"></span>` : ''}${uc > 0 ? `<span style="flex:${uc};background:repeating-linear-gradient(135deg,${AV_UC} 0 6px,#3D50E6 6px 9px)"></span>` : ''}</div>
<div style="display:flex;justify-content:space-between;font-size:13px"><span><i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${AV_GOLD};margin-right:6px"></i>Fonds € ${pe} %</span><span>Unités de compte ${100 - pe} %<i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${AV_UC};margin-left:6px"></i></span></div>`; }
function avLive() { const W = ui.av; if (!W) return; const el = document.getElementById('av-live'); if (el) { const x = avTotals(W); el.innerHTML = avSplit(x.e, x.uc) + (x.tot > 0 ? `<div class="mut" style="margin-top:6px">Total <strong style="color:#101114">${fmt(x.tot)}</strong></div>` : ''); } }
function avHTML() {
  const W = ui.av; if (!W) return '';
  const steps = ['who', 'open', 'euro', 'uc', 'done'], si = steps.indexOf(W.step), x = avTotals(W), od = W.open ? E.toDay(W.open) : T();
  const rail = `<div class="wz-rail" aria-hidden="true">${steps.map((_, n) => `<span class="${n === si ? 'cur' : n < si ? 'ok' : ''}"></span>`).join('')}</div>`;
  const foot = (next, label) => `<div class="wz-foot" style="display:flex;gap:8px">${si ? '<button class="btn" data-a="avPrev" style="min-width:48px" aria-label="Précédent">‹</button>' : ''}<button class="btn pri" style="flex:1" data-a="${next}">${label || 'Suivant'}</button></div>`;
  let body = '';
  if (W.step === 'who') body = `${rail}<h1 style="margin:16px 0 6px">Assurance vie</h1><p class="mut" style="margin:0 0 12px;font-size:14.5px;line-height:1.45">Le contrat, sa date d'ouverture, le fonds € puis vos unités de compte. Deux minutes, relevé en main.</p>
<h2>Chez qui ?</h2><div class="wz-opts">${AV_INS.map(b => `<button class="wz-opt${W.bank === b ? ' on' : ''}" data-a="avSet" data-k="bank" data-v="${esc(b)}" style="flex-direction:row;align-items:center;gap:10px">${bankBadge(b, 26)}<span>${esc(b)}</span></button>`).join('')}</div>
<label class="lab" for="av-bank" style="margin-top:10px">Autre<input id="av-bank" class="in" value="${AV_INS.includes(W.bank) ? '' : esc(W.bank)}" data-in="av" data-v="bank" placeholder="banque ou courtier"></label>
<label class="lab" for="av-ct">Nom du contrat (facultatif)<input id="av-ct" class="in" value="${esc(W.contract)}" data-in="av" data-v="contract" placeholder="ex. Lucya Cardif Vie"></label>${foot('avNext')}`;
  else if (W.step === 'open') body = `${rail}<h1 style="margin:16px 0 6px">Ouvert le</h1><p class="mut" style="margin:0 0 12px;font-size:14.5px">La date du premier versement, sur vos relevés. C'est elle qui lance l'horloge fiscale.</p>
<input id="av-open" class="in" type="date" max="${E.iso(T())}" value="${esc(W.open)}" data-ch="avOpen" style="text-align:left;font-size:18px">
<div style="margin-top:22px">${avClock(od, true)}</div>${foot('avNext')}`;
  else if (W.step === 'euro') body = `${rail}<h1 style="margin:16px 0 6px"><i style="display:inline-block;width:14px;height:14px;border-radius:3px;background:${AV_GOLD};margin-right:8px"></i>Fonds €</h1><p class="mut" style="margin:0;font-size:14.5px">Capital garanti, intérêts crédités chaque année. Laissez 0 si tout est en unités de compte.</p>
<label class="amount" for="av-e" style="margin-top:18px;flex:none"><input id="av-e" inputmode="decimal" placeholder="0,00" value="${esc(W.euro)}" data-in="av" data-v="euro" style="flex:1;min-width:0;border:0;background:none;font:750 56px Archivo,sans-serif;font-stretch:66%;outline:none;padding:0;color:#101114"><span class="num" style="font-size:28px">€</span></label>
<label class="row" style="min-height:52px;gap:10px;margin-top:6px"><span class="grow">Rendement net de l'an dernier<span class="sub">frais de gestion déduits, sur le relevé annuel</span></span><input id="av-r" class="in" inputmode="decimal" placeholder="2,5" value="${esc(W.rate)}" data-in="av" data-v="rate" style="flex:0 0 80px"><span class="mut">%</span></label>${foot('avNext')}`;
  else if (W.step === 'uc') { const sr = ui.search || { q: '', results: [] };
    body = `${rail}<h1 style="margin:16px 0 6px"><i style="display:inline-block;width:14px;height:14px;border-radius:3px;background:${AV_UC};margin-right:8px"></i>Unités de compte</h1><p class="mut" style="margin:0 0 10px;font-size:14.5px">Fonds, ETF, SCPI… sans garantie, ça monte et ça descend. Cherchez vos supports par nom ou ISIN : leur cours sera suivi.</p>
<div style="display:flex;gap:8px"><input id="q" class="in" value="${esc(sr.q)}" data-in="q" enterkeyhint="search" placeholder="ISIN ou nom, ex. LU1681043599" style="flex:1;text-align:left" aria-label="Chercher un support"><button class="btn" data-a="search">${sr.busy ? '…' : 'Chercher'}</button></div>
${sr.error ? `<div class="warn" style="margin-top:6px">${esc(sr.error)}</div>` : ''}${(sr.results || []).map(r => `<button class="row" data-a="avPickUc" data-v="${esc(r.sym)}" data-n="${esc(r.name)}" style="min-height:48px"><span class="grow">${esc(r.name)}<span class="sub">${esc(r.sym)} · ${esc(r.type)} · ${esc(r.ex)}</span></span><span class="link">Ajouter</span></button>`).join('')}
<div style="margin-top:10px">${W.uc.map((u, k) => u.quoted ? `<div style="border-bottom:1px solid #E3E4E8;padding:8px 0"><div style="display:flex;gap:8px;align-items:center"><span class="grow" style="font-weight:650">${esc(u.name)}<span class="sub">${esc(u.sym)} · cours suivi</span></span><button class="link" data-a="avDelUc" data-v="${k}" aria-label="Retirer" style="text-decoration:none;font-size:20px">×</button></div>
<div style="display:flex;gap:8px;margin-top:6px"><label class="lab" style="flex:1;font-size:12px">Versé (€)<input id="av-i${k}" class="in" inputmode="decimal" placeholder="0" value="${esc(u.inv)}" data-in="av" data-v="uc:${k}:inv"></label><label class="lab" style="flex:1;font-size:12px">Nombre de parts<input id="av-q${k}" class="in" inputmode="decimal" placeholder="sur le relevé" value="${esc(u.qty || '')}" data-in="av" data-v="uc:${k}:qty"></label></div></div>`
  : `<div style="border-bottom:1px solid #E3E4E8;padding:8px 0"><div style="display:flex;gap:8px;align-items:center"><input id="av-n${k}" class="in" value="${esc(u.name)}" data-in="av" data-v="uc:${k}:name" placeholder="nom du support" style="flex:1;text-align:left" aria-label="Nom"><button class="link" data-a="avDelUc" data-v="${k}" aria-label="Retirer" style="text-decoration:none;font-size:20px">×</button></div>
<div style="display:flex;gap:8px;margin-top:6px"><label class="lab" style="flex:1;font-size:12px">Versé (€)<input id="av-i${k}" class="in" inputmode="decimal" placeholder="0" value="${esc(u.inv)}" data-in="av" data-v="uc:${k}:inv"></label><label class="lab" style="flex:1;font-size:12px">Vaut aujourd'hui<input id="av-v${k}" class="in" inputmode="decimal" placeholder="idem" value="${esc(u.val)}" data-in="av" data-v="uc:${k}:val"></label></div><div class="mut" style="font-size:12px;margin-top:4px">non coté : valeur saisie à la main</div></div>`).join('')}</div>
<button class="link" data-a="avAddUc" style="align-self:flex-start;margin-top:10px">+ Support non coté (fonds maison, SCPI, fonds sans cours public)</button>${W.uc.length ? `<label class="row" style="min-height:52px;gap:10px;margin-top:6px"><span class="grow">Frais de gestion du contrat sur les UC<span class="sub">par an, sur le relevé (souvent 0,5 à 1 %)</span></span><input id="av-fee" class="in" inputmode="decimal" placeholder="0,5" value="${esc(W.fee || '')}" data-in="av" data-v="fee" style="flex:0 0 70px"><span class="mut">%</span></label>` : ''}
<div id="av-live">${avSplit(x.e, x.uc)}${x.tot > 0 ? `<div class="mut" style="margin-top:6px">Total <strong style="color:#101114">${fmt(x.tot)}</strong>${x.L.some(u => u.est) ? ' · cours à jour après l\'enregistrement' : ''}</div>` : ''}</div>${foot('avNext')}`; }
  else { const pv = x.uc - x.inv;
    body = `${rail}<div class="mut" style="margin-top:14px">${esc(W.contract || W.bank)}</div><h1 style="margin:0 0 2px">${fmt(x.tot)}</h1>${avSplit(x.e, x.uc)}
<div class="wz-ledger">${x.e > 0 ? `<div style="display:flex;align-items:baseline;gap:8px;min-height:36px"><span>Fonds €${W.rate ? ' · ' + esc(W.rate) + ' %' : ''}</span><i style="flex:1;border-bottom:1.5px dotted #B8BAC1"></i><span style="font-weight:700">${fmt(x.e)}</span></div>` : ''}${x.L.map(u => `<div style="display:flex;align-items:baseline;gap:8px;min-height:36px"><span>${esc(u.name)}${u.quoted ? `<span class="sub">${num(u.qty, u.qty % 1 ? 3 : 0)} parts · ${esc(u.sym)}</span>` : ''}</span><i style="flex:1;border-bottom:1.5px dotted #B8BAC1"></i><span style="font-weight:700">${u.est ? fmt(u.inv) + '<span class="sub">versé</span>' : fmt(u.val)}</span>${!u.est && u.val !== u.inv ? `<span class="${tone(u.val - u.inv)}" style="font-size:12px">${signed(u.val - u.inv)}</span>` : ''}</div>`).join('')}</div>
${x.L.length && pv ? `<div class="row" style="min-height:44px"><span class="grow">Plus-value sur les UC</span><strong class="${tone(pv)}">${signed(pv)}</strong></div>` : ''}
<div style="margin:14px 0 4px">${avClock(od, false)}</div>
<div class="mut" style="font-size:12.5px;margin-top:8px">Versé avant vos 70 ans, le contrat transmet jusqu'à 152 500 € par bénéficiaire hors succession.</div>${foot('avSave', 'Enregistrer')}`; }
  return `<div id="wiz" style="${ui.wizSeen ? 'animation:none' : ''}" role="dialog" aria-modal="true" aria-label="Assurance vie"><div style="display:flex;justify-content:space-between;align-items:center;min-height:40px"><span class="mut" style="font-size:13px">Assurance vie</span><button class="link" data-a="avClose">Fermer</button></div><div class="wz-body">${body}${W.error ? `<div class="warn" style="margin-top:10px">${esc(W.error)}</div>` : ''}</div></div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  avEdit: () => { openAv(ui.sk); },
  avSet: (v, el) => { ui.av[el.dataset.k] = v; },
  avClose: () => { ui.av = null; },
  avPrev: () => { const st = ['who', 'open', 'euro', 'uc', 'done'], W = ui.av; W.error = ''; W.step = st[Math.max(0, st.indexOf(W.step) - 1)]; },
  avAddUc: () => { ui.av.uc.push({ name: '', inv: '', val: '' }); },
  avPickUc: (v, el) => { if (!ui.av.uc.some(u => u.sym === v)) ui.av.uc.push({ sym: v, name: el.dataset.n, quoted: true, inv: '', qty: '' }); ui.search = { q: '', results: [], busy: false, error: '' }; },
  avDelUc: v => { ui.av.uc.splice(Number(v), 1); },
  avNext: () => {
    const W = ui.av, st = ['who', 'open', 'euro', 'uc', 'done']; W.error = '';
    if (W.step === 'who' && !String(W.bank).trim()) { W.error = 'Choisissez ou tapez l\'assureur.'; return; }
    if (W.step === 'open' && (!W.open || E.toDay(W.open) > T())) { W.error = 'Indiquez une date passée.'; return; }
    if (W.step === 'euro' && W.euro !== '' && !(parse(W.euro) >= 0)) { W.error = 'Montant invalide.'; return; }
    if (W.step === 'uc') { const x = avTotals(W); if (W.uc.some(u => (u.quoted || String(u.name || '').trim()) && !(parse(u.inv || '') > 0))) { W.error = 'Indiquez le montant versé sur chaque support.'; return; } if (W.uc.some(u => u.quoted && !(dec(u.qty || '') > 0))) { W.error = 'Indiquez le nombre de parts de chaque support coté (sur le relevé).'; return; } if (!(x.tot > 0)) { W.error = 'Le contrat est vide : un montant en fonds € ou une UC.'; return; } ui.search = { q: '', results: [], busy: false, error: '' }; }
    W.step = st[st.indexOf(W.step) + 1];
  },
  avSave: () => {
    const W = ui.av, x = avTotals(W), od = E.toDay(W.open), n = E.copy(S); n.savings = n.savings || [];
    const base = W.k != null ? n.savings[W.k] : { id: 's' + Date.now(), type: 'av', ops: [] }, r = dec(W.rate || '');
    Object.assign(base, { type: 'av', bank: String(W.bank).trim(), name: String(W.contract || '').trim(), av: { open: od, fee: String(W.fee || '').trim() !== '' && dec(W.fee) >= 0 && dec(W.fee) < 5 ? dec(W.fee) : 0 } });
    if (W.k == null || Math.abs(E.savingAt(S.savings[W.k], T()) - x.e) > 0) { base.start = { i: T(), v: x.e }; base.ops = []; }
    if (r >= 0 && r < 20 && String(W.rate).trim() !== '') base.rates = (base.rates || []).filter(q => q.i !== E.monthDay(YEAR(), 0, 1)).concat({ i: E.monthDay(YEAR(), 0, 1), r }).sort((a, b) => a.i - b.i);
    const keep = new Set(x.L.map(u => u.sym).filter(Boolean));
    n.invest.holdings = n.invest.holdings.filter(h => h.avId !== base.id || keep.has(h.sym));
    x.L.forEach((u, k) => {
      let h = u.sym && n.invest.holdings.find(z => z.sym === u.sym && z.avId === base.id);
      if (u.quoted) {
        const pru = u.inv / 100 / u.qty;
        if (!h) { h = { sym: u.sym, avId: base.id, above: 0, below: 0, orders: [{ id: oid(), i: od, side: 'buy', qty: u.qty, price: pru, fees: 0 }] }; n.invest.holdings.push(h); }
        else if (h.orders && h.orders.length === 1) Object.assign(h.orders[0], { qty: u.qty, price: pru });
        Object.assign(h, { name: u.name, env: 'Assurance vie', bank: base.bank, pruCur: 'EUR' }); delete h.unlisted; delete h.acc; syncPos(h); return;
      }
      if (!h) { const sym = 'X:AV' + base.id.slice(-5) + '-' + norm(u.name).toUpperCase().slice(0, 18) + '-' + k; h = { sym, avId: base.id, qty: 1, pru: u.inv / 100, orders: [{ id: oid(), i: od, side: 'buy', qty: 1, price: u.inv / 100, fees: 0 }], above: 0, below: 0 }; n.invest.holdings.push(h); }
      else if (Math.round((E.position(h, T()).cost || 0) * 100) !== u.inv && h.orders && h.orders.length === 1) { h.orders[0].price = u.inv / 100; }
      delete h.acc; Object.assign(h, { name: u.name, env: 'Assurance vie', bank: base.bank, unlisted: { price: u.val / 100 / (E.position(h, T()).qty || 1), cur: 'EUR', i: T() } });
      syncPos(h); n.invest.cache[h.sym] = manualQuote(h);
    });
    rememberBank(n, W.bank);
    if (W.k == null) n.savings.push(base);
    prev = S; S = n; save(); ui.sk = W.k != null ? W.k : n.savings.length - 1; ui.av = null; ui.pfs = {}; ui.tab = 'savings'; ui.sheet = 'sdetail'; ui.flash = 'Assurance vie enregistrée'; if (x.L.some(u => u.quoted)) refresh(false);
  }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  avOpen: (el, k) => { ui.av.open = el.value; return render(); }
});
/* Épargne · rendement réel : intérêts face à l'inflation (Insee).
   Dépend de : inflNow (socle/reseau.js). */
const INFL = 3.4;
function realMatch(rows, tot) {
  const inf = inflNow(), r = tot ? rows.reduce((a, x) => a + x.v * x.r, 0) / tot : 0, real = ((1 + r / 100) / (1 + inf / 100) - 1) * 100, gain = Math.round(tot * real / 100);
  const top = Math.max(r, inf) * 1.15 || 1, w = v => Math.max(0, v / top * 100).toFixed(2), up = real >= 0, col = up ? '#0F7A36' : '#C8261B';
  const bar = (lab, v, fill, gap) => `<div style="display:grid;grid-template-columns:72px 1fr 52px;align-items:center;gap:10px;min-height:30px"><span style="font-size:13px;color:#575A63">${lab}</span><span style="position:relative;height:10px;border-radius:5px;background:#EEEFF2"><span style="position:absolute;left:0;top:0;bottom:0;width:${w(v)}%;border-radius:5px;background:${fill}"></span>${gap ? `<span style="position:absolute;top:-3px;bottom:-3px;left:${w(gap[0])}%;width:${(w(gap[1]) - w(gap[0])).toFixed(2)}%;border-radius:3px;background:repeating-linear-gradient(135deg,${col} 0 2px,transparent 2px 5px);outline:1.5px solid ${col}"></span>` : ''}</span><span style="text-align:right;font-weight:700;font-variant-numeric:tabular-nums">${num(v)} %</span></div>`;
  const cell = (l, v, c) => `<div><div style="font-size:12px;color:#575A63">${l}</div><div class="num" style="font-size:24px${c ? ';color:' + c : ''}">${v}</div></div>`;
  return `<section style="border:1px solid #D9DBE1;border-radius:18px;padding:14px 16px">
<div style="display:flex;justify-content:space-between;align-items:baseline"><h2 style="margin:0">Rendement réel</h2><span class="mut" style="font-size:12px">taux actuels, sur 1 an</span></div>
<div style="display:flex;align-items:baseline;gap:10px;margin-top:4px"><span class="num" style="font-size:48px;white-space:nowrap;flex:none;color:${col}">${up ? '+' : '−'}${num(Math.abs(real))} %</span><span style="font-size:13px;color:#575A63">${up ? 'vos livrets battent l\'inflation' : 'l\'inflation dépasse vos livrets'}</span></div>
<div style="margin-top:6px">${bar('Livrets', r, '#2236D9', up ? null : [r, inf])}${bar('Inflation', inf, '#9A9CA3', up ? [inf, r] : null)}</div>
<div style="font-size:12px;color:#575A63;margin-top:2px">Zone hachurée : l'écart entre les deux.</div>
<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:12px;padding-top:12px;border-top:1px solid #E3E4E8">${cell('100 € placés', num(100 + r) + ' €')}${cell('Même panier', num(100 + inf) + ' €')}${cell('Pouvoir d\'achat', (up ? '+' : '−') + (S.settings.hidden ? '••' : num(Math.abs(gain) / 100, 0)) + ' €/an', col)}</div>
<div class="mut" style="font-size:11.5px;margin-top:8px">Sur ${money(tot)} d'épargne, taux pondérés par vos soldes. Inflation ${num(inf, 1)} % sur un an (${inflSrc()}), mise à jour automatiquement, modifiable dans Réglages, Affichage.</div></section>`;
}
/* Épargne · l'argent qui dort : la coupe du compte (ce qui sert, ce qui dort, le matelas), le réveil au bon moment (quinzaines des livrets),
   le matelas conseillé, la réserve de sécurité, l'argent déjà réveillé. Vue ui.view = 'dort' ; carte dans Épargne ; ligne sur l'accueil
   les jours qui suivent la paie ; section du bilan de cycle.
   Dépend de : hSleep (calc/history.js), E.wakeAmount, E.matelas, E.monthlySpend, E.summary (calc/engine.js), E.qStart, E.qOut, E.wakeGain
   (calc/epargne.js), bestLivret (epargne/projets.js), accInfo (epargne/epargne.js), le virement (patrimoine/virements.js), blE, blD, blW (solde/bilan.js).
   Règles : une suggestion prudente (le plus petit du plancher constaté et du point bas prévu, matelas déduit, arrondi à 50 € en dessous,
   rien sous 100 €) ; le ton du bilan : des chiffres, des phrases courtes, aucun reproche ; une action au plus d'un toucher. */
const DT_ILLIQ = ['pel', 'cat', 'parts', 'av'];
const dtLiv = a => a ? 'votre ' + (a.name || (E.SAVING_TYPES[a.type] || {}).label || 'livret') : 'un livret';
const dtRate = r => num(r, 2).replace(/,?0+$/, '');
/* tout ce que la vue, la carte, l'accueil et le bilan affichent ; null avant 2 cycles mesurables */
function dortData() {
  const t = T(), sl = hSleep(3); if (!sl) return null;
  const s = E.summary(S, t), auto = E.matelas(sl.shock), mat = S.settings.mat != null ? S.settings.mat : auto, low = s.low ? s.low.v : sl.floor;
  const pre = bestLivret(Math.max(0, Math.min(sl.floor, low) - mat)), amt = E.wakeAmount(sl.floor, low, mat, pre ? pre.room : null), best = amt ? bestLivret(amt) : pre;
  const acc = best ? (S.savings || []).find(a => a.id === best.id) : null, from = S.banks.filter(b => !isWallet(b) && E.counted(b)).sort((a, b) => b.balance - a.balance)[0] || null;
  const liqA = (S.savings || []).filter(a => !DT_ILLIQ.includes(a.type)), liq = liqA.reduce((v, a) => v + accInfo(a).v, 0);
  return { t, sl, s, low, lowI: s.low ? s.low.i : null, auto, mat, manual: S.settings.mat != null, amt, best, acc, from, qs: E.qStart(t), ms: E.monthlySpend(S, t), liq, nLiq: liqA.length,
    resM: S.settings.resM || 3, wk: E.wakeGain(S, t), gainY: amt && best ? Math.round(amt * best.r / 100) : 0, dz: Math.max(0, sl.floor - mat) };
}
/* le réservoir, en miniature : le matelas (hachures), ce qui dort (bleu), ce qui sert (bleu pâle) */
function dtTank(D, w, h) {
  w = w || 34; h = h || 46; const top = Math.max(1, D.sl.floor + D.sl.swing), ih = h - 4, f = v => Math.max(0, Math.min(1, v / top)) * ih, m = Math.min(D.mat, D.sl.floor), hm = f(m), hd = f(D.sl.floor - m), hs = f(D.sl.swing), y0 = h - 2, id = 'dt' + w;
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true" style="flex:none"><defs><clipPath id="${id}c"><rect x="2" y="2" width="${w - 4}" height="${ih}" rx="7"/></clipPath><pattern id="${id}h" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="#F4F5F7"/><rect width="1.4" height="5" fill="#B9BBC2"/></pattern></defs>
<g clip-path="url(#${id}c)"><rect x="2" y="${(y0 - hm).toFixed(1)}" width="${w - 4}" height="${hm.toFixed(1)}" fill="url(#${id}h)"/><rect x="2" y="${(y0 - hm - hd).toFixed(1)}" width="${w - 4}" height="${hd.toFixed(1)}" fill="#2236D9"/><rect x="2" y="${(y0 - hm - hd - hs).toFixed(1)}" width="${w - 4}" height="${hs.toFixed(1)}" fill="#2236D9" fill-opacity=".16"/></g><rect x="2" y="2" width="${w - 4}" height="${ih}" rx="7" fill="none" stroke="#C9CBD2" stroke-width="1.5"/></svg>`;
}
/* la coupe : les derniers cycles bout à bout, en marches ; sous le plus bas, ce qui dort (bleu), au fond le matelas (hachures) */
function dtCoupe(D) {
  const C = D.sl.cycles.slice().reverse(), W = 340, H = 184, tot = C.reduce((a, c) => a + c.end - c.start + 1, 0), fl = D.sl.floor, mat = D.mat;
  const mx = Math.max(...C.map(c => c.max), mat) * 1.08, Y = v => H - 3 - Math.max(0, v) / mx * (H - 12);
  let off = 0; const G = C.map(c => { const o = off; off += c.end - c.start + 1; return Object.assign({ o, len: c.end - c.start + 1 }, c); }), X = (c, i) => (c.o + i - c.start) / tot * W;
  const step = c => c.pts.map((p, k) => (k ? 'H' + X(c, p.i).toFixed(1) + 'V' : 'M' + X(c, p.i).toFixed(1) + ' ') + Y(p.v).toFixed(1)).join('') + 'H' + X(c, c.end + 1).toFixed(1);
  const cm = G.find(c => c.minI === D.sl.floorI && c.min === fl) || G[0], mxp = X(cm, D.sl.floorI), short = fl < mat;
  const svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Le solde des ${C.length} derniers cycles : au plus bas ${blE(fl)}, matelas ${blE(mat)}">
<defs><pattern id="dt-mh" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#F4F5F7"/><rect width="1.5" height="6" fill="#B9BBC2"/></pattern></defs>
<rect x="0" y="${Y(mat).toFixed(1)}" width="${W}" height="${(Y(0) - Y(mat)).toFixed(1)}" fill="url(#dt-mh)"/>
${short ? `<rect x="0" y="${Y(mat).toFixed(1)}" width="${W}" height="${(Y(fl) - Y(mat)).toFixed(1)}" fill="#C8261B" fill-opacity=".12"/>` : `<rect x="0" y="${Y(fl).toFixed(1)}" width="${W}" height="${(Y(mat) - Y(fl)).toFixed(1)}" fill="#2236D9"/><line x1="0" x2="${W}" y1="${Y(fl).toFixed(1)}" y2="${Y(fl).toFixed(1)}" stroke="#fff" stroke-opacity=".55" stroke-width="1" vector-effect="non-scaling-stroke"/>`}
${G.map(c => `<path d="${step(c)}V${Y(fl).toFixed(1)}H${X(c, c.pts[0].i).toFixed(1)}Z" fill="#2236D9" fill-opacity=".13"/>`).join('')}
${G.slice(1).map(c => `<line x1="${X(c, c.start).toFixed(1)}" x2="${X(c, c.start).toFixed(1)}" y1="0" y2="${Y(fl).toFixed(1)}" stroke="#C9CBD2" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/>`).join('')}
${G.map(c => `<path d="${step(c)}" fill="none" stroke="#101114" stroke-width="1.7" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`).join('')}</svg>`;
  const hd = Y(mat) - Y(fl), hm = Y(0) - Y(mat), pct = x => (x / W * 100).toFixed(2) + '%';
  return `<div class="dt-cp">${svg}<i class="dt-pt" style="left:${pct(mxp)};top:${Y(fl).toFixed(1)}px"></i><span class="dt-ptl" style="left:clamp(0px,calc(${pct(mxp)} - 60px),calc(100% - 120px));top:${(Y(fl) - 26).toFixed(1)}px">au plus bas · ${dm(D.sl.floorI)}</span>
${!short && hd >= 16 ? `<span class="dt-lb dort" style="top:${(Y(fl) + hd / 2 - 7).toFixed(1)}px">dort</span>` : ''}${hm >= 14 ? `<span class="dt-lb mat" style="top:${(Y(mat) + hm / 2 - 7).toFixed(1)}px">matelas</span>` : ''}
${G.map(c => `<span class="dt-mo" style="left:${pct(X(c, c.start) + c.len / tot * W / 2)}">${MOIS[E.parts(c.end).m]}</span>`).join('')}</div>`;
}
/* deux frises des quinzaines : virer avant la quinzaine qui vient, ou juste après */
function dtQ(t, q1, q2) {
  const end = q2 + 8, span = end - t, P = i => ((i - t) / span * 100).toFixed(2);
  const row = (lab, a, b) => `<div class="dt-qr"><span class="dt-ql">${lab}</span><span class="dt-qt">${b > a ? `<i class="w" style="left:${P(a)}%;width:${((b - a) / span * 100).toFixed(2)}%"></i>` : ''}<i class="e" style="left:${P(b)}%;right:0"></i></span></div>`;
  return `<div class="dt-q" aria-hidden="true">${row('D\'ici le ' + dm(q1 - 1), t, q1)}${row('Le ' + dm(q1) + ' ou après', q1, q2)}<div class="dt-qx"><span style="left:${P(q1)}%">${dm(q1)}</span><span style="left:${P(q2)}%">${dm(q2)}</span></div><div class="dt-qk"><span><i class="w"></i>attend</span><span><i class="e"></i>rapporte</span></div></div>`;
}
function dortView() {
  const D = dortData(), b = x => `<b>${x}</b>`, back = '<button class="link" data-a="dortBack" style="align-self:flex-start">‹ Épargne</button><div class="bl-nav"><span>L\'argent qui dort</span></div>';
  if (!D) return `<main class="page bl">${back}<h1 class="bl-t">Encore un peu de patience</h1><p class="bl-lede">Il faut 2 cycles de paie, avec 3 mises à jour chacun, pour savoir ce que votre compte n'utilise jamais.</p><div class="bl-sub">Mettez vos soldes à jour quelques fois par cycle, surtout la veille de la paie : c'est là que le compte est au plus bas.</div></main>`;
  const n = D.sl.cycles.length, fl = D.sl.floor;
  /* 1. le chiffre */
  const hero = `<div class="bl-hero"><div class="num bl-big">${blE(D.dz || fl)}</div><p class="bl-lede">${D.dz ? `dorment sur votre compte, au-delà de votre matelas de ${blE(D.mat)}. Au plus bas, ces ${n} derniers cycles, il restait ${b(blE(fl))}.` : `au plus bas, ces ${n} derniers cycles : votre compte travaille au plus juste.`}</p>${D.low < fl ? `<div class="bl-sub">${blDot(`Ce cycle, le point bas prévu descend plus bas : ${blE(D.low)} le ${dm(D.lowI)}. La suggestion en tient compte`)}</div>` : ''}</div>`;
  /* 2. la coupe et sa légende */
  const leg = `<div class="dt-leg"><div class="dt-l"><i class="dt-sw sert"></i><span class="grow">Ce qui sert<span class="sub">monte à la paie, redescend jusqu'au point bas</span></span><strong>${blE(D.sl.swing)}</strong></div>
<div class="dt-l"><i class="dt-sw dort"></i><span class="grow">Ce qui dort<span class="sub">jamais touché ces ${n} cycles, au-delà du matelas</span></span><strong>${blE(D.dz)}</strong></div>
<div class="dt-l"><i class="dt-sw mat"></i><span class="grow">Le matelas<span class="sub">à garder sur le compte, pour les imprévus</span></span><strong>${blE(D.mat)}</strong></div></div>`;
  /* 3. réveiller, au bon moment */
  let wk;
  if (!(S.savings || []).length) wk = `<p class="bl-s">${D.dz ? b(blE(D.dz)) + ' pourraient travailler pour vous. ' : ''}Ajoutez vos livrets (Épargne, +) : Solde saura où les placer.</p>`;
  else if (D.amt && D.acc) {
    const q1 = D.qs, q2 = E.qStart(q1), same = (x, y) => x && y && (x.toLowerCase().includes(y.toLowerCase()) || y.toLowerCase().includes(x.toLowerCase()));
    wk = `<p class="bl-s">${b(blE(D.amt))} peuvent travailler pour vous, sur ${esc(dtLiv(D.acc))}.</p><div class="bl-sub">À ${dtRate(D.best.r)} %, environ ${blE(D.gainY)} par an, sans rien changer à vos habitudes.</div>${dtQ(D.t, q1, q2)}
<p class="bl-s dt-when">${blDot(`Virez d'ici le ${b(dm(q1 - 1))} : ils rapporteront dès le ${dm(q1)}`)} ${blDot(`Le ${dm(q1)} ou après, ils attendraient le ${dm(q2)}`)}</p>${D.acc.bank && D.from && !same(D.acc.bank, D.from.name) ? `<div class="bl-sub">Votre livret est chez ${esc(D.acc.bank)}, l'argent part de ${esc(D.from.name)} : entre deux banques, comptez un jour ouvré.</div>` : ''}
<div class="bl-act"><button class="btn pri" data-a="dortWake">Préparer le virement de ${blE(D.amt)}</button></div>`;
  }
  else if (D.dz >= 10000 && !D.best) wk = `<p class="bl-s">Vos livrets à plafond sont pleins : ${b(blE(D.dz))} dorment sans place où aller.</p><div class="bl-sub">Un livret sans plafond, ou un placement à plus long terme, peut les accueillir.</div>`;
  else if (D.dz) wk = `<p class="bl-s">Moins de 100 € dorment au-delà du matelas : ${b('rien à réveiller')} pour l'instant.</p>`;
  else wk = `<p class="bl-s">${b('Rien à réveiller')} : votre compte descend jusqu'au matelas.</p>${fl < D.mat ? `<div class="bl-sub">${blDot(`Il lui manque ${blE(D.mat - fl)} pour couvrir un imprévu comme le plus gros de ces derniers cycles. Pour remonter de l'argent d'un livret, faites-le le ${dm(E.qOut(D.t))} : un retrait pèse sur toute sa quinzaine, et le 1er ou le 16 il ne coûte rien de plus`)}</div>` : ''}`;
  /* 4. le matelas */
  const matS = `<div class="dt-mat"><button class="wk-pm" data-a="dortMat" data-v="-5000" aria-label="Matelas : 50 € de moins" ${D.mat <= 0 ? 'disabled' : ''}>−</button><span class="num">${blE(D.mat)}</span><button class="wk-pm" data-a="dortMat" data-v="5000" aria-label="Matelas : 50 € de plus">+</button></div>
<p class="bl-s">${D.sl.shock >= 1000 ? `${blDot(`Votre plus gros imprévu ces derniers cycles : ${b(blE(D.sl.shock) + ' de plus')} que prévu, au cycle du ${dm(D.sl.shockStart)}`)} Le matelas conseillé le couvre, arrondi aux 50 € supérieurs.` : 'Pas d\'imprévu notable ces derniers cycles : 100 € suffisent.'}</p>
${D.manual ? `<div class="bl-sub">Choisi par vous. Conseil : ${blE(D.auto)}. <button class="link" data-a="dortMat" data-v="auto" style="font-size:13px">Revenir au conseil</button></div>` : '<div class="bl-sub">Le conseil suit vos prochains cycles de lui-même ; − et + fixent le vôtre.</div>'}`;
  /* 5. la réserve de sécurité, en mois de dépenses */
  let res;
  if (!D.nLiq) res = '<p class="bl-s">Ajoutez vos livrets pour mesurer votre réserve : combien de mois vous tiendriez sans rentrée.</p>';
  else if (!D.ms) res = '<p class="bl-s">Il faut 2 cycles complets pour connaître votre rythme réel de dépenses.</p>';
  else {
    const m = D.liq / D.ms, sc = Math.max(6, Math.min(12, Math.ceil(m))), P = x => (x / sc * 100).toFixed(2) + '%', etat = S.pay.status === 'etat';
    res = `<div class="dt-res"><span class="num">${num(m, 1).replace(/,0$/, '')}</span><span>mois</span></div><p class="bl-s">de dépenses couverts par vos livrets (${blE(D.liq)}), pour ${b(D.resM + ' conseillés')}.</p>
<div class="dt-bar" role="img" aria-label="${num(m, 1).replace(/,0$/, '')} mois sur ${D.resM} conseillés"><span class="f" style="width:${P(Math.min(m, sc))}"></span>${Array.from({ length: sc - 1 }, (_, k) => `<i class="tk" style="left:${P(k + 1)}"></i>`).join('')}<i class="tg" style="left:${P(D.resM)}"></i></div>
<div class="dt-bx"><span style="left:0;transform:none">0</span><span style="left:${P(D.resM)}">${D.resM} mois</span><span style="left:100%;transform:translateX(-100%)">${sc}</span></div>
<div class="segs" style="margin-top:10px">${[[3, '3 mois'], [6, '6 mois']].map(([v, l]) => `<button class="seg${D.resM === v ? ' on' : ''}" data-a="dortRes" data-v="${v}" aria-pressed="${D.resM === v}">${l}</button>`).join('')}</div>
<div class="bl-sub">Votre rythme réel : ${blE(D.ms)} par mois, tout compris, d'après vos derniers cycles. Trois mois suffisent pour un revenu stable${etat ? ', comme le vôtre' : ''} ; six pour un revenu irrégulier.</div>
<div class="bl-sub">${m >= D.resM ? 'Réserve complète : au-delà, votre épargne peut viser le long terme.' : blDot(`Il manque ${blE(D.resM * D.ms - D.liq)} pour ${D.resM} mois : c'est la première place de l'argent qui dort`)}</div>`;
  }
  /* 6. l'argent déjà réveillé */
  const cnt = D.wk.n ? blW('Grâce à Solde', `<p class="bl-s">${b(blE(D.wk.amount))} réveillés depuis ${MOIS_L[E.parts(D.wk.since).m]} ${E.parts(D.wk.since).y}, environ ${b(D.wk.gain < 1000 ? blD(D.wk.gain) : blE(D.wk.gain))} d'intérêts à ce jour.</p><div class="bl-sub">${D.wk.n > 1 ? D.wk.n + ' virements préparés ici, comptés chacun depuis sa quinzaine de départ.' : 'Un virement préparé ici, compté depuis sa quinzaine de départ.'}</div>`) : '';
  const how = blW('Comment c\'est calculé', `<div class="bl-sub">Ce qui dort : le plus bas de vos comptes du budget sur les ${n} derniers cycles, d'après vos mises à jour. Entre deux mises à jour, le solde a pu descendre un peu plus : c'est aussi à ça que sert le matelas.</div><div class="bl-sub">À réveiller : le plus petit entre ce plancher et le point bas prévu d'ici la paie, moins le matelas, arrondi aux 50 € inférieurs ; rien sous 100 €.</div><div class="bl-sub">Les livrets comptent les intérêts par quinzaine : un versement rapporte à partir du 16 ou du 1er qui suit, un retrait pèse sur toute sa quinzaine. D'où les dates conseillées.</div>`);
  return `<main class="page bl">${back}${hero}${blW('Votre compte, en coupe', dtCoupe(D) + leg)}${blW('Réveiller', wk)}${blW('Le matelas', matS)}${blW('La réserve de sécurité', res)}${cnt}${how}</main>`;
}
/* carte de l'onglet Épargne */
function dortCard() {
  if (!featOn('dort')) return '';
  const D = dortData();
  if (!D) return (S.log || []).length > 2 ? `<button class="dt-card off" data-a="dortOpen"><span class="grow"><span class="dt-k">L'argent qui dort</span><span class="sub">Ce que votre compte n'utilise jamais, et où le placer : après 2 cycles de mises à jour.</span></span><span class="mut" aria-hidden="true">›</span></button>` : '';
  return `<button class="dt-card" data-a="dortOpen">${dtTank(D)}<span class="grow"><span class="dt-k">L'argent qui dort</span><strong>${D.dz ? blE(D.dz) + ' dorment sur votre compte' : 'Votre compte travaille au plus juste'}</strong><span class="sub">${D.amt && D.acc ? `${blE(D.amt)} pourraient rapporter environ ${blE(D.gainY)} par an sur ${esc(dtLiv(D.acc))}` : `matelas de ${blE(D.mat)}${D.ms && D.nLiq ? ' · réserve de ' + num(D.liq / D.ms, 1).replace(/,0$/, '') + ' mois' : ''}`}</span></span><span class="mut" aria-hidden="true">›</span></button>`;
}
/* accueil, les jours qui suivent la paie p : ce dont le cycle a besoin, et ce qui peut partir sur un livret */
function dortHome(p) {
  if (!featOn('dort') || !p || (S.wakeNo || {})[p] || (S.moves || []).some(m => m.wake && m.i >= p)) return '';
  const D = dortData(); if (!D || !D.amt || !D.acc) return '';
  return `<div class="dt-home">${dtTank(D, 28, 38)}<div class="grow"><div>Votre cycle a besoin de <b>${blE(D.s.now - D.amt)}</b>, matelas compris : <b>${blE(D.amt)}</b> peuvent rejoindre ${esc(dtLiv(D.acc))}, ${blDot(`d'ici le ${dm(D.qs - 1)} pour rapporter dès le ${dm(D.qs)}`)}</div><div class="dt-hb"><button class="btn pri" data-a="dortWake" style="min-height:36px;font-size:13px">Préparer le virement</button><button class="link" data-a="dortOpen" style="font-size:13px">Le détail</button><button class="link" data-a="dortNo" data-v="${p}" style="font-size:13px">Plus tard</button></div></div></div>`;
}
/* bilan d'un cycle : son plus bas, au regard du matelas */
function dortBilan(Pc, latest) {
  if (!featOn('dort') || Pc.length < 2) return '';
  const sl = hSleep(3), mat = S.settings.mat != null ? S.settings.mat : sl ? E.matelas(sl.shock) : null; if (mat == null) return '';
  const mn = Pc.reduce((a, p) => p.v < a.v ? p : a), D = latest ? dortData() : null, b = x => `<b>${x}</b>`;
  return blW('L\'argent qui dort', `<p class="bl-s">${mn.v > mat ? `Au plus bas, le ${dm(mn.i)}, votre compte gardait ${b(blE(mn.v))} : ${b(blE(mn.v - mat))} au-delà du matelas de ${blE(mat)}.` : `Au plus bas, le ${dm(mn.i)}, il restait ${b(blE(mn.v))}, sous le matelas de ${blE(mat)}.`}</p>${D && D.amt ? `<button class="bl-go" data-a="dortOpen">Réveiller ${blE(D.amt)} <span aria-hidden="true">›</span></button>` : ''}`);
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  dortOpen: () => { ui.view = 'dort'; ui.tab = 'home'; ui.sheet = null; window.scrollTo(0, 0); },
  dortBack: () => { ui.view = null; ui.tab = 'savings'; window.scrollTo(0, 0); },
  dortMat: v => { const n = E.copy(S); if (v === 'auto') delete n.settings.mat; else { const D = dortData(); n.settings.mat = Math.max(0, (D ? D.mat : 10000) + Number(v)); } commit(n, 'Matelas : ' + (n.settings.mat != null ? blE(n.settings.mat) : 'le conseil')); return true; },
  dortRes: v => { S.settings.resM = Number(v) === 6 ? 6 : 3; save(); },
  dortWake: () => { const D = dortData(); if (!D || !D.amt || !D.acc || !D.from) return; ui.form = Object.assign(nf(), { from: 'cc:' + D.from.id, to: 's:' + D.acc.id, amount: plain(D.amt), date: E.iso(T()), lab: 'L\'argent qui dort', rule: false, seen: false, wake: true, wr: D.best.r }); ui.sheet = 'move'; },
  dortNo: v => { S.wakeNo = Object.assign({}, S.wakeNo, { [v]: true }); save(); }
});
/* Épargne · l'épargne programmée : sa page de réglages (Réglages › Épargne programmée, ui.sub = 'prog'), ouverte aussi depuis la carte
   d'Épargne, celle de Bourse et le cash flow (retour vers l'écran d'où l'on vient : ui.pgFrom). Feuille ui.sheet = 'prog' : programmer ou
   modifier un versement. C'est de la configuration, réglable tout le mois ; sur l'accueil, seulement les versements à valider le jour venu
   (le conseil « Mettre de côté », lui, reste dans la zone bleue : solde/de-cote.js).
   Un versement programmé est une échéance de Chaque mois dirigée vers un livret ou un compte de Bourse (r.dest ; r.sym : la ligne visée,
   facultative) : le moteur la compte dès aujourd'hui (reste à vivre, livret, Bourse, cash flow, bilan). Le jour venu, on la valide d'un
   toucher : fait, demain, ou pas ce mois (E.progMark) ; une fois les soldes mis à jour, la mise à jour l'a comptée.
   Dépend de : E.progPlans, progOcc, progDue, progMark, progSuggest (calc/programme.js), addrName, addrOf (patrimoine/virements.js),
   accInfo (epargne/epargne.js), dtRate (epargne/dort.js), blE (solde/bilan.js), FREQ (solde/operations.js).
   Règles : le calcul fait foi, l'utilisateur valide au plus d'un toucher ; rien n'est réécrit dans le passé (montant et jour changent à
   partir d'une échéance à venir, arrêter garde ce qui est passé ou validé). Fonction optionnelle « prog ». */
const PG_COL = { sav: '#12907A', inv: '#1E6B8F' }, PG_KIND = { sav: 'Épargne', inv: 'Bourse' };
/* le nom court d'une destination (sans la banque) */
const pgName = d => !d ? '' : d === 'bourse' ? 'Bourse' : addrName(addrOf(d)).split(' · ')[0];
const pgLine = sym => { const h = (S.invest.holdings || []).find(x => x.sym === sym); return h ? h.name || h.sym : ''; };
/* une couleur par versement : celle de sa famille, de plus en plus claire */
function pgCols(P) { const k = { sav: 0, inv: 0 }; return P.map(p => { const n = k[p.kind]++; return { c: PG_COL[p.kind], o: Math.max(.38, 1 - n * .22) }; }); }
/* le cycle en cours : de la dernière paie à la veille de la prochaine */
function pgCycle() { const t = T(), s = E.summary(S, t), lp = E.lastPay(S, t), nx = s.pay.i; return { t, from: isFinite(lp) && lp < nx && nx - lp <= 62 ? lp : nx - 31, to: nx - 1, pay: nx }; }
const pgWhen = (i, t) => i === t ? 'aujourd\'hui' : i === t - 1 ? 'hier' : i === t + 1 ? 'demain' : 'le ' + dm(i);

/* À valider : une carte par échéance passée depuis la dernière saisie ; compacte sur l'accueil */
function progDueHTML(home) {
  if (!featOn('prog')) return ''; const t = T(), D = E.progDue(S, t); if (!D.length) return '';
  const card = o => `<div class="pg-dc${home ? ' home' : ''}"><div class="pg-dt"><i class="pg-ic" style="--c:${PG_COL[o.kind]}"></i><span class="grow"><span class="pg-k">Virement programmé · ${pgWhen(o.i, t)}${o.late != null ? ', prévu le ' + dm(o.late) : ''}</span><b>${blE(o.a)} vers ${esc(pgName(o.dest))}</b><span class="sub">Faites-le depuis votre banque, puis validez : Solde le compte déjà.</span></span></div>
<div class="pg-db"><button class="btn pri" data-a="progOk" data-v="${esc(o.id)}">C'est fait</button><button class="btn" data-a="progLater" data-v="${esc(o.id)}">Demain</button><button class="link" data-a="progSkip" data-v="${esc(o.id)}">Pas ce mois</button></div></div>`;
  return home ? D.slice(0, 2).map(card).join('') + (D.length > 2 ? `<button class="link" data-a="progOpen" data-v="home" style="align-self:flex-start">${D.length - 2} autre${D.length > 3 ? 's' : ''} à valider ›</button>` : '') : `<section class="bl-sec pg-sec"><div class="bl-h">À valider</div>${D.map(card).join('')}</section>`;
}
/* La frise du cycle : chaque échéance à sa date, faite, à valider, à venir ou sautée ; aujourd'hui et la paie */
function pgFrise(C, O) {
  const W = 320, H = 70, y = 30, span = Math.max(1, C.pay - C.from), X = i => 10 + (i - C.from) / span * (W - 20), byDay = {};
  const dot = o => { const k = (byDay[o.i] = (byDay[o.i] || 0) + 1) - 1, x = X(o.i).toFixed(1), cy = y - k * 15, c = PG_COL[o.kind];
    if (o.state === 'skip') return `<g class="pg-d skip"><circle cx="${x}" cy="${cy}" r="5.5" fill="#E3E4E8"/><line x1="${(+x - 3.5).toFixed(1)}" y1="${cy + 3.5}" x2="${(+x + 3.5).toFixed(1)}" y2="${cy - 3.5}" stroke="#8A8D96" stroke-width="1.4"/></g>`;
    if (o.state === 'due') return `<g class="pg-d due"><circle class="pg-halo" cx="${x}" cy="${cy}" r="9" fill="#E0A100" fill-opacity=".22"/><circle cx="${x}" cy="${cy}" r="5.5" fill="#fff" stroke="#C77700" stroke-width="2"/></g>`;
    if (o.state === 'next') return `<circle cx="${x}" cy="${cy}" r="5" fill="#FDFDFC" stroke="${c}" stroke-width="1.6"/>`;
    return `<g><circle cx="${x}" cy="${cy}" r="6" fill="${c}"/><path d="M${(+x - 2.6).toFixed(1)} ${cy}l1.8 1.9 3.4-3.8" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></g>`; };
  const tx = X(Math.min(C.t, C.pay)).toFixed(1), days = [...new Set(O.map(o => o.i))];
  return `<div class="pg-fr"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Ce cycle : ${esc(O.map(o => pgName(o.dest) + ' le ' + dm(o.i) + ', ' + PG_ST[o.state]).join(' ; '))}">
<line x1="10" x2="${W - 10}" y1="${y}" y2="${y}" stroke="#D9DBE1" stroke-width="1.5"/><line x1="10" x2="${tx}" y1="${y}" y2="${y}" stroke="#101114" stroke-width="1.5"/>
<line x1="${tx}" x2="${tx}" y1="${y - 22}" y2="${y + 8}" stroke="#101114" stroke-width="1" stroke-dasharray="2 2"/><text x="${tx}" y="${y - 26}" text-anchor="middle" class="pg-ft b">aujourd'hui</text>
<rect x="${W - 12}" y="${y - 9}" width="3" height="18" rx="1.5" fill="#101114"/><text x="${W - 10}" y="${y + 24}" text-anchor="end" class="pg-ft">paie · ${dm(C.pay)}</text><text x="10" y="${y + 24}" class="pg-ft">${dm(C.from)}</text>
${O.map(dot).join('')}${days.filter(i => Math.abs(X(i) - 10) > 24 && Math.abs(X(i) - (W - 10)) > 44).map(i => `<text x="${X(i).toFixed(1)}" y="${y + 16}" text-anchor="middle" class="pg-ft">${E.parts(i).d}</text>`).join('')}</svg></div>`;
}
const PG_ST = { done: 'fait', ok: 'fait', due: 'à valider', next: 'à venir', skip: 'sauté' };
/* Ce cycle : la frise et une ligne par échéance, avec ce qu'on peut y faire */
function pgCycleHTML() {
  const C = pgCycle(), O = E.progOcc(S, C.t, C.from - 1, C.to); if (!O.length) return '';
  const act = o => o.state === 'next' ? `<button class="link pg-a" data-a="progSkip" data-v="${esc(o.id)}">Pas ce mois</button>` : o.state === 'skip' ? `<button class="link pg-a" data-a="progUndo" data-v="${esc(o.id)}">Rétablir</button>` : o.state === 'ok' ? `<button class="link pg-a" data-a="progUndo" data-v="${esc(o.id)}">Annuler</button>` : '';
  const row = o => `<div class="pg-r ${o.state}"><span class="d">${dm(o.i)}</span><span class="grow">${esc(pgName(o.dest))}<span class="sub"><i class="pg-st ${o.state}">${PG_ST[o.state]}</i>${o.state === 'ok' && o.okI != null ? ' le ' + dm(o.okI) : o.state === 'done' ? ' · mise à jour' : ''}${o.late != null && o.late !== o.i ? ' · prévu le ' + dm(o.late) : ''}</span></span><span class="amt">${blE(o.a)}</span>${act(o)}</div>`;
  const sum = st => O.filter(o => st.includes(o.state)).reduce((s, o) => s + o.a, 0), gone = sum(['done', 'ok']), todo = sum(['due', 'next']);
  return `<section class="bl-sec pg-sec"><div class="bl-h">Ce cycle</div><p class="pg-l">${gone ? `<b>${blE(gone)}</b> déjà partis` : 'Rien de parti pour l\'instant'}${todo ? `, <b>${blE(todo)}</b> encore prévus d'ici la paie` : ''}.</p>${pgFrise(C, O)}${O.map(row).join('')}</section>`;
}
/* Chaque mois : les versements en cours, livrets puis Bourse */
function pgPlansHTML(P) {
  const t = T(), cols = pgCols(P), sav = id => (S.savings || []).find(a => a.id === id);
  const sub = p => { const parts = [p.ap ? 'le lendemain de chaque paie' + (p.next != null ? ', prochain le ' + dm(p.next) : '') : 'le ' + (p.day === 1 ? '1er' : p.day) + (p.every > 1 ? ', ' + FREQ[p.every] : ' de chaque mois')];
    if (p.kind === 'sav') { const a = sav(p.dest); if (a) { const x = accInfo(a), cap = x.ty && x.ty.cap, m = P.filter(q => q.dest === p.dest).reduce((s, q) => s + q.month, 0); parts.push(dtRate(x.r) + ' %'); if (cap) { const left = cap - x.v, n = m > 0 ? Math.ceil(left / m) : null; if (left <= 0) parts.push('livret plein'); else if (n != null && n <= 120) { const pp = E.parts(t), k = pp.y * 12 + pp.m + n; parts.push('plein vers ' + MOIS[k % 12] + ' ' + Math.floor(k / 12)); } } } }
    else { if (p.sym && pgLine(p.sym)) parts.push('pour ' + pgLine(p.sym)); parts.push(blE(p.month * 12) + ' sur un an'); }
    return parts.join(' · '); };
  const row = (p, j) => `<button class="pg-p" data-a="progEdit" data-v="${esc(p.id)}"><i class="pg-sw" style="background:${cols[j].c};opacity:${cols[j].o}"></i><span class="grow">${esc(p.label)}<span class="sub">${esc(sub(p))}</span></span><span class="amt">${blE(p.a)}<small>${p.every > 1 ? FREQ[p.every] : 'par mois'}</small></span></button>`;
  const grp = k => { const L = P.map((p, j) => [p, j]).filter(([p]) => p.kind === k); return L.length ? `<div class="pg-g">${PG_KIND[k]}</div>${L.map(([p, j]) => row(p, j)).join('')}` : ''; };
  return `<section class="bl-sec pg-sec"><div class="bl-h">Chaque mois</div>${grp('sav')}${grp('inv')}<button class="btn pri pg-new" data-a="progNew">Programmer un versement</button></section>`;
}
/* Réglages › Épargne programmée : ce qui part chaque mois, ce qui reste à valider, ce cycle, les versements */
const PG_BACK = { savings: 'Épargne', invest: 'Bourse', flux: 'Cash flow', home: 'Solde' };
function pageProg() {
  const t = T(), P = E.progPlans(S, t), tot = P.reduce((s, p) => s + p.month, 0), pay = S.pay.salary || 0, cols = pgCols(P);
  let hero;
  if (P.length) hero = `<section class="bl-hero" style="padding-top:0"><div class="num bl-big">${blE(tot)}</div><p class="bl-lede">mis de côté chaque mois, avant de dépenser${pay ? ` : <b>${Math.round(tot / pay * 100)} %</b> de votre paie` : ''}. ${blE(tot * 12)} sur un an.</p>
<div class="pg-bar" aria-hidden="true">${P.map((p, j) => `<i style="flex:${p.month};background:${cols[j].c};opacity:${cols[j].o}"></i>`).join('')}</div><div class="pg-bl">${P.map((p, j) => `<span><i style="background:${cols[j].c};opacity:${cols[j].o}"></i>${esc(pgName(p.dest))} ${blE(p.month)}</span>`).join('')}</div></section>`;
  else { const G = E.progSuggest(S, t, { abos: featOn('abos') }); hero = `<section class="bl-hero" style="padding-top:0"><h2 class="bl-t">Épargner d'abord</h2><p class="bl-lede">Un versement part chaque mois vers un livret ou la Bourse. Solde le compte dès aujourd'hui dans votre reste à vivre ; le jour venu, vous le validez d'un toucher.</p>${G.amt ? `<div class="bl-sub">${blDot(`Conseillé : ${blE(G.amt)} par mois, la moitié de ce qui reste libre sur un mois type${G.kept != null ? ', sans dépasser ce que votre compte garde vraiment' : ''}`)}</div>` : ''}<button class="btn pri pg-new" data-a="progNew">Programmer un versement</button></section>`; }
  return `<div class="pg-page">${hero}${progDueHTML()}${pgCycleHTML()}${P.length ? pgPlansHTML(P) : ''}
<div class="bl-sub" style="padding:16px 0 8px">Un virement entre vos comptes n'est jamais une dépense : il ne compte ni dans votre quotidien ni dans vos écarts. Ce qui peut partir en plus ce cycle, une seule fois : « Mettre de côté », sur l'accueil.</div></div>`;
}
/* Carte d'Épargne (sav) ou de Bourse (inv) : les versements de la famille, ce qu'il reste à valider ; sinon l'invitation */
function progCard(k) {
  if (!featOn('prog')) return ''; const t = T(), P = E.progPlans(S, t).filter(p => p.kind === k), D = E.progDue(S, t).filter(o => o.kind === k);
  if (k === 'inv' && !P.length && !(S.invest.accounts || []).some(a => a.env !== 'Assurance vie')) return '';
  if (!P.length) return `<button class="dt-card pg-card off" data-a="progOpen" data-v="${k === 'inv' ? 'invest' : 'savings'}"><span class="grow"><span class="dt-k">${k === 'inv' ? 'Investir chaque mois' : 'Épargne programmée'}</span><span class="sub">${k === 'inv' ? 'Un versement vers votre compte de Bourse, chaque mois, validé d\'un toucher le jour venu.' : 'Un versement vers un livret, chaque mois, compté dès aujourd\'hui et validé d\'un toucher le jour venu.'}</span></span><span class="mut" aria-hidden="true">›</span></button>`;
  const tot = P.reduce((s, p) => s + p.month, 0), nx = E.progOcc(S, t, t, t + 62).find(o => o.kind === k && o.state === 'next'), cols = pgCols(P);
  return `<button class="dt-card pg-card" data-a="progOpen" data-v="${k === 'inv' ? 'invest' : 'savings'}"><span class="pg-cb" aria-hidden="true">${P.map((p, j) => `<i style="flex:${p.month};background:${cols[j].c};opacity:${cols[j].o}"></i>`).join('')}</span><span class="grow"><span class="dt-k">${k === 'inv' ? 'Investissement programmé' : 'Épargne programmée'}</span><strong>${blE(tot)} chaque mois</strong><span class="sub">${D.length ? `<b class="pg-warn">${D.length} à valider</b> · ` : ''}${esc([...new Set(P.map(p => pgName(p.dest)))].join(', '))}${nx ? ' · prochain le ' + dm(nx.i) : ''}</span></span><span class="mut" aria-hidden="true">›</span></button>`;
}

/* La feuille : programmer ou modifier un versement. Montant, destination (livrets, comptes de Bourse), ligne visée, jour ; le conseil, et
   l'effet sur le mois type et sur ce cycle, calculés à mesure. */
function pgDests() {
  const L = [];
  (S.savings || []).filter(a => !['pel', 'cat', 'parts', 'av'].includes(a.type)).forEach(a => { const x = accInfo(a), cap = x.ty && x.ty.cap; L.push({ d: a.id, k: 'sav', n: a.name || (E.SAVING_TYPES[a.type] || {}).label || 'Livret', s: dtRate(x.r) + ' %' + (cap ? ' · ' + (cap - x.v > 0 ? blE(cap - x.v) + ' de place' : 'plein') : '') }); });
  (S.invest.accounts || []).filter(x => x.env !== 'Assurance vie').forEach(x => L.push({ d: 'i:' + x.id, k: 'inv', n: envName(x.env) || 'Bourse', s: x.bank || 'compte de Bourse', acc: x }));
  return L;
}
/* les jours proposés : « après la paie » (ap : le lendemain de chaque paie, à sa vraie date, E.shapeDay ; jamais un jour fixe, une paie de
   l'État va du 22 au 29 et mettrait deux versements dans un cycle), puis des jours du mois */
const pgDayOpts = () => [['ap', 'le lendemain'], [1, ''], [5, ''], [10, ''], [15, '']];
/* la forme d'un versement d'après le jour choisi ('ap' ou 1 à 31) ; day : son jour du mois à titre indicatif (affichages qui n'en connaissent pas d'autre) */
function pgShape(d) { const t = T(); if (d !== 'ap') return { day: d, every: 1, mk: 0 }; const i = E.shapeNext({ day: 1, every: 1, mk: 0, ap: 1 }, t - 1, 1, S)[0]; return { day: E.parts(i).d, every: 1, mk: 0, ap: 1 }; }
const pgDay = f => f.day === 'ap' ? 'ap' : parseInt(f.day, 10) || 0, pgDayOk = d => d === 'ap' || (d >= 1 && d <= 31);
/* l'effet d'un versement de m par mois au jour d, vers dest : le libre du mois type, et la première échéance (dans ce cycle ou après la paie) */
function pgEffect(f, m, day) {
  const t = T(), n = E.copy(S); if (f.id) n.monthly = n.monthly.filter(r => r.id !== f.id);
  const free = g => ((E.flux(g, t, 'type', { abos: featOn('abos') }).use.find(x => x.k === 'free') || {}).a || 0);
  const sh = pgShape(day), f0 = free(n); n.monthly.push(Object.assign({ id: 'pg-try', amount: -m, label: 'x', on: true, from: t, dest: f.dest || 'x' }, sh)); const f1 = free(n);
  const first = E.shapeNext(sh, t - 1, 1, S)[0], s = E.summary(S, t), r0 = s.rav, r1 = E.summary(n, t).rav;
  return { f0, f1, first, pay: s.pay.i, r0, r1 };
}
function progSheet() {
  const f = ui.form, t = T(), L = pgDests(), m = parse(String(f.amount || '')) || 0, day = pgDay(f), sel = L.find(x => x.d === f.dest);
  const chip = x => `<button class="pg-ch${f.dest === x.d ? ' on' : ''}" data-a="formSet" data-k="dest" data-v="${esc(x.d)}" aria-pressed="${f.dest === x.d}"><i style="background:${PG_COL[x.k]}"></i><span>${esc(x.n)}<small>${esc(x.s)}</small></span></button>`;
  const grp = k => { const G = L.filter(x => x.k === k); return G.length ? `<div class="pg-g">${PG_KIND[k]}</div><div class="pg-chs">${G.map(chip).join('')}</div>` : ''; };
  const lines = sel && sel.acc ? (S.invest.holdings || []).filter(h => (h.acc ? h.acc === sel.acc.id : (h.env || '') === (sel.acc.env || '') && (h.bank || '') === (sel.acc.bank || '')) && E.position(h, t).qty > 0) : [];
  const G = E.progSuggest(S, t, { abos: featOn('abos'), except: f.id });
  const fx = m > 0 && pgDayOk(day) && f.dest ? pgEffect(f, m, day) : null;
  return head(f.id ? 'Versement programmé' : 'Programmer un versement') + `<div class="mut">Il part chaque mois de votre compte courant. Solde le compte dès aujourd'hui ; le jour venu, vous le validez d'un toucher.</div>
${amountBox('pg-amt', f.amount, 'data-in="form" data-v="amount" aria-label="Montant par mois"', '', '')}<div class="pg-pm">€ par mois</div>
${G.amt && parse(String(f.amount || '')) !== G.amt ? `<button class="pg-sg" data-a="progSug" data-v="${G.amt}"><b>Conseillé : ${blE(G.amt)}</b><span>${G.kept != null ? 'la moitié de votre libre sur un mois type, au plus ce que votre compte garde vraiment' : 'la moitié de votre libre sur un mois type'}</span></button>` : ''}
<div class="pg-lab">Vers</div>${L.length ? grp('sav') + grp('inv') : '<div class="mut">Ajoutez d\'abord un livret (Épargne) ou un compte de Bourse.</div>'}
${lines.length ? `<div class="pg-lab">Pour investir dans</div><div class="pg-chs">${lines.map(h => `<button class="pg-ch sm${f.sym === h.sym ? ' on' : ''}" data-a="formSet" data-k="sym" data-v="${esc(h.sym)}" aria-pressed="${f.sym === h.sym}"><span>${esc(h.name || h.sym)}</span></button>`).join('')}<button class="pg-ch sm${!f.sym ? ' on' : ''}" data-a="formSet" data-k="sym" data-v="" aria-pressed="${!f.sym}"><span>Je verrai</span></button></div>` : ''}
<div class="pg-lab">Le</div><div class="pg-days">${pgDayOpts().map(([d, l]) => `<button class="pg-dy${d === 'ap' ? ' ap' : ''}${day === d ? ' on' : ''}" data-a="formSet" data-k="day" data-v="${d}" aria-pressed="${day === d}"><b>${d === 'ap' ? 'Après la paie' : d === 1 ? '1er' : d}</b>${l ? `<small>${l}</small>` : ''}</button>`).join('')}<label class="pg-dy other${pgDayOpts().some(([d]) => d === day) ? '' : ' on'}"><input type="number" min="1" max="31" inputmode="numeric" value="${pgDayOpts().some(([d]) => d === day) ? '' : esc(String(f.day || ''))}" placeholder="autre" data-in="form" data-v="day" aria-label="Autre jour du mois"></label></div>
${fx ? `<div class="pg-fx"><div><span>Mois type, libre</span><b>${blE(fx.f0)} → ${blE(fx.f1)}</b></div><div><span>${fx.first < fx.pay ? 'Ce cycle, reste à vivre' : f.id ? 'Prochain versement' : 'Premier versement'}</span><b>${fx.first < fx.pay ? blE(fx.r0) + ' → ' + blE(fx.r1) : 'le ' + dm(fx.first) + ', après la paie'}</b></div>${fx.f1 < 0 ? '<div class="warn" style="font-size:13px">Plus que ce qui reste libre : un mois ordinaire puiserait dans votre solde.</div>' : ''}</div>` : ''}
${f.error ? `<div class="warn">${esc(f.error)}</div>` : ''}
<div style="display:flex;justify-content:space-between;align-items:center;gap:10px">${f.id ? '<button class="btn" data-a="progStop">Arrêter</button>' : '<span></span>'}<button class="btn pri" data-a="progSave">${f.id ? 'Enregistrer' : 'Programmer'}</button></div>
${f.id ? `<div class="mut" style="font-size:12.5px">Les changements valent à partir de la prochaine échéance ; arrêter garde celles déjà passées ou validées.</div><button class="link" data-a="editRule" data-v="${esc(f.id)}" style="align-self:flex-start">Toutes les options ›</button>` : ''}`;
}
/* la règle d'un versement, à partir du formulaire */
const pgLabel = f => { const n = pgName(f.dest), l = f.sym ? pgLine(f.sym) : ''; return l ? n + ' · ' + l : n; };
/* actions de cet écran (data-a) */
Object.assign(A, {
  progOpen: v => { if (!featOn('prog')) return; ui.pgFrom = PG_BACK[v] ? v : ''; ui.view = null; ui.tab = 'settings'; ui.sub = 'prog'; ui.sheet = null; window.scrollTo(0, 0); },
  progBack: () => { const b = ui.pgFrom; ui.pgFrom = ''; ui.sub = ''; ui.view = b === 'flux' && featOn('flux') ? 'flux' : null; ui.tab = b === 'savings' || b === 'invest' ? b : b === 'flux' || b === 'home' ? 'home' : 'settings'; window.scrollTo(0, 0); },
  progNew: (v, el) => { const d = el && el.dataset && el.dataset.k || ((S.savings || [])[0] ? S.savings[0].id : ''), G = E.progSuggest(S, T(), { abos: featOn('abos') }), a = el && el.dataset && el.dataset.amt ? Number(el.dataset.amt) : G.amt;
    ui.form = Object.assign(nf(), { dest: pgDests().some(x => x.d === d) ? d : (pgDests()[0] || {}).d || '', amount: a ? plain(a) : '', day: String(pgDayOpts()[0][0]), sym: '' }); ui.sheet = 'prog'; ui.flash = ''; },
  progEdit: v => { const r = S.monthly.find(x => x.id === v); if (!r) return; const p = E.progPlans(S, T()).find(x => x.id === v);
    ui.form = Object.assign(nf(), { id: r.id, dest: r.dest, amount: plain(p ? p.a : -r.amount), day: r.ap ? 'ap' : String(r.day), sym: r.sym || '', auto: r.label === pgLabel({ dest: r.dest, sym: r.sym }) }); ui.sheet = 'prog'; ui.flash = ''; },
  progSug: v => { ui.form.amount = plain(Number(v)); },
  progSave: () => {
    const f = ui.form, m = Math.abs(parse(String(f.amount || '').trim()) || 0), day = pgDay(f), t = T();
    if (!(m > 0)) { f.error = 'Indiquez un montant.'; return; } if (!f.dest) { f.error = 'Choisissez où il va.'; return; } if (!pgDayOk(day)) { f.error = 'Jour entre 1 et 31.'; return; }
    const n = E.copy(S), lab = pgLabel(f), sh = pgShape(day);
    if (!f.id) { n.monthly.push(Object.assign({ id: 'm' + Date.now(), amount: -m, label: lab, on: true, from: t, dest: f.dest, destFrom: t }, sh, f.sym ? { sym: f.sym } : {}));
      const first = E.shapeNext(sh, t - 1, 1, S)[0]; commit(n, blE(m) + ' chaque mois vers ' + pgName(f.dest) + ', le premier le ' + dm(first)); return true; }
    const r = n.monthly.find(x => x.id === f.id); if (!r) return;
    /* jour : la nouvelle forme commence au mois prochain si l'échéance de ce mois est déjà passée, sinon à sa prochaine date */
    if (!!sh.ap !== !!r.ap || (!sh.ap && day !== r.day) || (r.every || 1) !== 1) { const G = E.segs(r), g = G[G.length - 1], cur = g ? E.shapeNext(g, E.monthDay(E.parts(t).y, E.parts(t).m, 1) - 1, 1, S)[0] : null, k = E.mkey(t);
      const from = E.shapeNext(sh, t, 3, S).find(i => !(cur != null && cur <= t && E.mkey(i) === k)); E.ruleShape(r, from, sh); }
    /* montant : à partir de la prochaine échéance (celles d'aujourd'hui ou d'avant gardent le leur) */
    const nx = E.shapeNext(E.segs(r)[E.segs(r).length - 1], t, 1, n)[0]; if (nx != null && E.amtAt(r, nx) !== -m) E.amtSet(r, nx, -m);
    if (f.dest !== r.dest) { r.dest = f.dest; r.destFrom = t; }
    if (f.sym) r.sym = f.sym; else delete r.sym;
    if (f.auto || f.dest !== (S.monthly.find(x => x.id === f.id) || {}).dest) r.label = lab;
    commit(n, 'Versement modifié, à partir du ' + dm(nx != null ? nx : t)); return true;
  },
  progStop: () => { const f = ui.form, n = E.copy(S), r = n.monthly.find(x => x.id === f.id); if (!r) return; const t = T();
    /* gardées : celles d'avant la dernière saisie, et celles validées depuis */
    const ok = E.progOcc(S, t, S.anchor, t).filter(o => o.rule === r.id && o.state === 'ok').map(o => o.nominal), at = Math.max(S.anchor, ...ok);
    E.ruleStop(r, at); commit(n, r.label + ' : versements arrêtés'); return true; },
  progOk: v => { const n = E.copy(S), o = E.progDue(S, T()).find(x => x.id === v); if (!o || !E.progMark(n, T(), v, 'ok')) return; commit(n, blE(o.a) + ' versés sur ' + pgName(o.dest) + ' : c\'est noté'); return true; },
  progLater: v => { const n = E.copy(S); if (!E.progMark(n, T(), v, 'later')) return; commit(n, 'Reporté à demain'); return true; },
  progSkip: v => { const n = E.copy(S), o = E.progOcc(S, T(), S.anchor, T() + 400).find(x => x.id === v); if (!o || !E.progMark(n, T(), v, 'skip')) return; commit(n, 'Pas ce mois : ' + blE(o.a) + ' restent sur votre compte'); return true; },
  progUndo: v => { const n = E.copy(S); if (!E.progMark(n, T(), v, 'undo')) return; commit(n, 'Rétabli'); return true; }
});
/* Bourse · fiche d'une ligne : cours sur une période (Yahoo), statistiques, ordres, alertes.
   Dépend de : clôtures gardées (bourse/clotures.js), lineEur (bourse/lignes.js), graphe au doigt. */
const RANGES = [['1mo', '1M'], ['6mo', '6M'], ['ytd', 'YTD'], ['1y', '1A'], ['5y', '5A']];
/* la courbe de la fiche, lue dans les clôtures gardées (bourse/clotures.js) ; sans série, la synchronisation la télécharge */
function detailFromStore() {
  const d = ui.detail, h = d && S.invest.holdings[d.k]; if (!h) return;
  if (isUnlisted(h)) { d.data = null; d.error = ''; d.busy = false; return; }
  const s = clOf(h.sym), off = (ui.clFail || []).includes(h.sym);
  d.data = s ? { meta: s.m, pts: clPts(s, d.range).map(p => [p[0] * 86400 + 43200, p[1]]) } : null;
  d.busy = !s && !off; d.error = !s && off ? (BR ? 'Données indisponibles. Vérifiez la connexion.' : 'Les données se chargent dans l\'app Android.') : '';
}
function loadDetail() {
  detailFromStore(); const d = ui.detail, h = S.invest.holdings[d.k];
  if (h && !isUnlisted(h) && (!clOf(h.sym) || Date.now() - clOf(h.sym).t > CL_GAP)) clSync(false);
}
function detailSheet() {
  const d = ui.detail, h = S.invest.holdings[d.k], q = S.invest.cache[h.sym], m = d.data && d.data.meta, pts = d.data ? d.data.pts : [];
  const cur = q ? (q.cur === 'EUR' ? '€' : q.cur) : '';
  let chart = '';
  if (pts.length > 1) {
    const v = pts.map(p => p[1]), mn = Math.min(...v), mx = Math.max(...v), W = 340, H = 150, up = v[v.length - 1] >= v[0];
    const path = pts.map((p, k) => (k ? 'L' : 'M') + (k / (pts.length - 1) * W).toFixed(1) + ' ' + (H - 6 - (p[1] - mn) / ((mx - mn) || 1) * (H - 12)).toFixed(1)).join('');
    const ch = (v[v.length - 1] / v[0] - 1) * 100, f0 = new Date(pts[0][0] * 1000);
    chart = `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span class="mut">Depuis le ${f0.getDate()} ${MOIS[f0.getMonth()]} ${f0.getFullYear()}</span>${unitPill('pfPct', !!S.settings.pfPct, 'Courbes de la Bourse en pourcentage')}<strong class="${up ? 'up' : 'down'}">${ch >= 0 ? '+' : '−'}${num(Math.abs(ch))} %</strong></div>` + scrubChart('dt', pts.map(p => ({ t: Math.floor(p[0] / 86400), v: p[1] })), { H: 150, unit: cur, label: S.settings.pfPct ? 'Variation du cours en pourcentage' : 'Évolution du cours', rel: !!S.settings.pfPct, bl: 'début' }) + `<div class="mut" style="display:flex;justify-content:space-between;font-size:12px"><span>min ${num(mn)} ${cur}</span><span>max ${num(mx)} ${cur}</span></div>`;
  }
  const stat = (l, v) => v == null || v === '' ? '' : `<div class="row" style="min-height:36px"><span class="grow mut">${l}</span><span>${v}</span></div>`;
  const val = q ? q.price * h.qty : null, LE = lineEur(h, q), gain = LE ? LE.ge : null, pcur = h.pruCur === 'EUR' ? '€' : cur;
  return head(esc(h.name || h.sym)) + `<div class="mut" style="display:flex;align-items:center;gap:8px">${bankBadge(h.bank, 22)}${envTag(envOf(h))}${h.bank ? esc(h.bank) + ' · ' : ''}${isUnlisted(h) ? 'non coté' : esc(h.sym)}${m ? ' · ' + esc(m.fullExchangeName || m.exchangeName || '') + ' · ' + esc(m.instrumentType === 'ETF' ? 'ETF' : m.instrumentType === 'EQUITY' ? 'Action' : m.instrumentType || '') : ''}</div>
<div style="display:flex;align-items:baseline;gap:4px 10px;flex-wrap:wrap"><span class="num" style="font-size:44px;white-space:nowrap">${q ? num(q.price) + ' ' + esc(cur) : '–'}</span>${q && q.cur !== 'EUR' && fx(q.cur) ? `<span class="mut" style="white-space:nowrap">≈ ${num(q.price * fx(q.cur))} €</span>` : ''}${q && !q.manual ? `<span class="${tone(q.price - q.prev)}" style="white-space:nowrap">${q.price >= q.prev ? '+' : '−'}${num(Math.abs((q.price / q.prev - 1) * 100))} % aujourd'hui</span>` : ''}</div>
${isUnlisted(h) ? `<div class="mut">Valorisation saisie le ${dm(h.unlisted.i)} ${E.parts(h.unlisted.i).y}. Mettez-la à jour avec « Modifier » quand vous avez un nouveau prix.</div>` : `<div class="segs">${RANGES.map(([k, l]) => `<button class="seg${d.range === k ? ' on' : ''}" data-a="detailRange" data-v="${k}" aria-pressed="${d.range === k}">${l}</button>`).join('')}</div>`}
${isUnlisted(h) ? '' : d.busy ? '<div class="mut" style="height:150px">Chargement…</div>' : d.error ? `<div class="warn">${esc(d.error)}</div>` : chart + ((ui.clFail || []).includes(h.sym) && pts.length && clStale() !== null ? `<div class="mut" style="font-size:12px">Courbe arrêtée au ${dm(Math.floor(pts[pts.length - 1][0] / 86400))}, pas encore actualisée (pas de connexion ?).</div>` : '')}
<div>${terOf(h) != null && val ? stat('Frais de gestion', num(terOf(h), 2) + ' % · ' + fmt(Math.round((LE ? LE.ve : 0) * terOf(h))) + ' par an') : ''}${m ? stat('Plus haut sur 52 semaines', num(m.fiftyTwoWeekHigh) + ' ' + cur) + stat('Plus bas sur 52 semaines', num(m.fiftyTwoWeekLow) + ' ' + cur) + stat('Écart au plus haut', m.fiftyTwoWeekHigh ? num((q.price / m.fiftyTwoWeekHigh - 1) * 100, 1) + ' %' : '') : ''}
${stat('Quantité', num(h.qty, h.qty % 1 ? 3 : 0))}${stat('Valeur', val == null ? '' : q.cur === 'EUR' ? money(Math.round(val * 100)) : num(val) + ' ' + esc(cur) + (fx(q.cur) != null ? ' · ≈ ' + money(Math.round(val * fx(q.cur) * 100)) : ''))}${stat('Prix de revient unitaire', h.pru ? num(h.pru) + ' ' + pcur : 'non renseigné')}${LE && LE.ce != null && pcur !== '€' ? stat('Coût total en euros', money(Math.round(LE.ce * 100)) + (LE.fxKnown ? ((h.orders || []).every(o => o.fxSet) ? ' · montant du relevé' : ' · change du jour d\'achat') : ' · change du jour')) : ''}${LE && LE.gn != null ? `<div class="row" style="min-height:36px"><span class="grow mut">Plus-value en ${esc(cur)}</span><span class="${tone(LE.gn)}">${LE.gn >= 0 ? '+' : '−'}${num(Math.abs(LE.gn))} ${esc(cur)} · ${num(Math.abs(LE.gnp), 1)} %</span></div>` : ''}${gain == null ? '' : `<div class="row" style="min-height:36px"><span class="grow mut">Plus-value en euros${cur !== '€' ? '<span class="sub">change compris</span>' : ''}</span><span class="${tone(gain)}">${gain >= 0 ? '+' : '−'}${fmt(Math.abs(Math.round(gain * 100)))} · ${num(Math.abs(LE.gp), 1)} %</span></div>`}</div>
${(() => { const P = E.position(h), os = (h.orders || []).slice().sort((a, b) => b.i - a.i); return `${P.real ? `<div class="row" style="min-height:36px"><span class="grow mut">Plus-value réalisée</span><span class="${tone(P.real)}">${P.real >= 0 ? '+' : '−'}${num(Math.abs(P.real))} ${esc(pcur)}${pcur !== '€' && LE ? ' · ' + (LE.realE >= 0 ? '+' : '−') + fmt(Math.abs(Math.round(LE.realE * 100))) : ''}</span></div>` : ''}
<div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px"><h2 style="margin:0">Ordres</h2><span style="display:flex;gap:6px"><button class="btn" data-a="newOrder" data-v="${d.k}" data-k="buy">Acheter</button><button class="btn" data-a="newOrder" data-v="${d.k}" data-k="sell">Vendre</button></span></div>
${os.length ? orderRows(os.map(o => ({ o, h, k: d.k }))) : `<div class="mut">Aucun ordre : l'historique suppose la quantité actuelle depuis toujours.</div><button class="btn pri" data-a="datePos" data-v="${d.k}" style="align-self:flex-start">Dater ma position</button>`}`; })()}
<h2 style="margin-top:8px">Alertes de cours</h2><div class="mut">Vérifiées chaque jour à l'heure de la notification.</div>
<label class="lab" for="al-up">Si le cours dépasse (${esc(cur)})<input id="al-up" class="in" inputmode="decimal" placeholder="aucune" value="${h.above ? num(h.above) : ''}" data-ch="alert" data-v="above"></label>
<label class="lab" for="al-dn">Si le cours passe sous (${esc(cur)})<input id="al-dn" class="in" inputmode="decimal" placeholder="aucune" value="${h.below ? num(h.below) : ''}" data-ch="alert" data-v="below"></label>
<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><a class="link" href="https://finance.yahoo.com/quote/${encodeURIComponent(h.sym)}">Voir sur Yahoo Finance</a><button class="btn pri" data-a="editHolding" data-v="${d.k}">Modifier</button></div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  openDetail: v => { ui.detail = { k: Number(v), range: '1mo', data: null, busy: false, error: '' }; ui.sheet = 'detail'; loadDetail(); },
  detailRange: v => { ui.detail.range = v; loadDetail(); }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  alert: (el, k) => { const n = E.copy(S); const v = Number(String(el.value).replace(',', '.')); n.invest.holdings[ui.detail.k][el.dataset.v] = v > 0 ? v : 0; prev = S; S = n; save(); ui.flash = ''; return render(); }
});
/* Bourse · écran principal : portefeuille par compte, courbe du portefeuille reconstituée jour par jour.
   Dépend de : cours (bourse/cours.js), lignes et comptes, E.position (calc/engine.js). */
function sparkline(series, up) {
  if (!series || series.length < 2) return '';
  const mn = Math.min(...series), mx = Math.max(...series), w = 72, h = 26;
  const d = series.map((v, k) => (k ? 'L' : 'M') + (k / (series.length - 1) * w).toFixed(1) + ' ' + (h - 2 - (v - mn) / ((mx - mn) || 1) * (h - 4)).toFixed(1)).join('');
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${d}" fill="none" stroke="${up ? '#0F7A36' : '#C8261B'}" stroke-width="1.6"/></svg>`;
}
function invest() {
  if (ui.view === 'stats') return statsView();
  const H = S.invest.holdings, C = S.invest.cache;
  const CI = colOn() && S.collect && S.collect.on !== false && S.collect.cat === 'invest' && S.collect.v ? S.collect : null;
  /* la collection classée en Bourse : valeur retenue (colVal, comme le patrimoine) ; sa plus-value seulement si son prix d'achat est connu */
  const CG = CI ? colGain(CI) : null, CV = CI ? colVal(CI) / 100 : 0;
  let value = CV, cost = 0, dayCh = 0, other = 0, oldest = null;
  const rows = H.map((h, k) => {
    if (h.avId) return null;
    const q = C[h.sym];
    if (!q) return { h, k, q: null };
    if (!oldest || q.t < oldest) oldest = q.t;
    const v = q.price * h.qty, g = h.pru ? (q.price - h.pru) * h.qty : null, dc = (q.price - q.prev) * h.qty;
    const L = lineEur(h, q), fk = fx(q.cur), ve = L ? L.ve : null;
    if (L) { value += ve; if (L.ce != null) cost += L.ce; dayCh += dc * fk; } else other++;
    return { h, k, q, v, ve, ce: L ? L.ce : null, ge: L ? L.ge : null, g, dc, pct: q.prev ? (q.price / q.prev - 1) * 100 : 0, gp: L ? L.gp : null };
  }).filter(Boolean);
  const cashT = cashAll(); value += cashT; if (cost) cost += cashT + (CG ? CG.cost / 100 : 0);
  const gain = value - cost - (cost && CI && !CG ? CV : 0);
  const live = rows.filter(r => E.position(r.h, T()).qty > 0), sold = rows.filter(r => !(E.position(r.h, T()).qty > 0));
  const ago = oldest ? Math.max(0, Math.round((Date.now() - oldest) / 60000)) : null;
  const lineRow = r => `<button class="row" data-a="openDetail" data-v="${r.k}"><span class="grow">${esc(shortName(r.h))}<span class="sub">${envTag(envOf(r.h))}${isUnlisted(r.h) ? 'non coté' : esc(r.h.sym)} · ${num(r.h.qty, r.h.qty % 1 ? 3 : 0)} × ${r.q ? num(r.q.price) + ' ' + esc(r.q.cur) : '–'}</span></span>${r.q ? sparkline(r.q.series, r.q.price >= r.q.series[0]) : ''}<span style="text-align:right;min-width:92px">${r.q ? `<strong>${S.settings.hidden ? '••••' : num(r.v) + ' ' + esc(r.q.cur === 'EUR' ? '€' : r.q.cur)}</strong>${r.q.cur !== 'EUR' && r.ve != null ? `<span class="sub">≈ ${money(Math.round(r.ve * 100))}</span>` : ''}<span class="sub ${tone(r.pct)}">${r.pct >= 0 ? '+' : '−'}${num(Math.abs(r.pct))} % jour</span>${r.ge != null ? `<span class="sub ${tone(r.ge)}">${r.ge >= 0 ? '+' : '−'}${S.settings.hidden ? '••' : num(Math.abs(r.ge))} € · ${num(Math.abs(r.gp), 1)} %</span>` : ''}` : '<span class="sub">pas de cours</span>'}</span></button>`;
  return `<main class="page"><h1>Investissement</h1>
<div class="bleed blue" style="padding:18px"><div class="mut">Valeur du portefeuille</div><div class="num" style="font-size:64px;margin:4px 0 8px">${money(Math.round(value * 100))}</div>
${cost ? `<span class="badge ${gain >= 0 ? 'up' : 'down'}">${gain >= 0 ? '+' : '−'}${fmt(Math.abs(Math.round(gain * 100)))} · ${num(gain / (cost - cashT) * 100, 1)} %</span> ` : ''}${H.length && value ? `<span class="badge ${dayCh >= 0 ? 'up' : 'down'}">Jour ${dayCh >= 0 ? '+' : '−'}${fmt(Math.abs(Math.round(dayCh * 100)))}</span>` : ''}
<div class="mut" style="margin-top:12px;font-size:12px">${ui.invBusy ? 'Mise à jour des cours…' : ago === null ? 'Cours non chargés.' : ui.invOff ? 'Cours ' + qtWhen(oldest) + ', pas encore actualisés (pas de connexion ?).' : 'Cours d\'il y a ' + (ago < 60 ? ago + ' min' : Math.round(ago / 60) + ' h') + ', différés.'}${other ? ' Taux de change indisponible pour certaines lignes : non comptées.' : rows.some(r => r.q && r.q.cur !== 'EUR') ? ' Lignes hors euro converties au taux du jour.' : ''}</div></div>
${ui.invError ? `<div class="warn">${esc(ui.invError)}</div>` : ''}
${featOn('prog') ? progCard('inv') : (() => { const v = E.ops(S, S.anchor, T() + 62).filter(e => e.dest === 'bourse'); return v.length ? `<section><h2>Versements prévus</h2>${v.map(e => `<div class="row" style="min-height:36px"><span class="d">${dm(e.i)}</span><span class="grow">${esc(e.label)}</span><span class="pos">${money(-e.amount)}</span></div>`).join('')}<div class="mut" style="font-size:12px">Depuis vos opérations dirigées vers la Bourse. Indicatif.</div></section>` : ''; })()}
<section><div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">Évolution</h2><div class="segs" style="border:0">${[['1mo', '1M'], ['6mo', '6M'], ['ytd', 'YTD'], ['1y', '1A'], ['5y', '5A']].map(([k, l]) => `<button class="seg${(ui.pfRange || '6mo') === k ? ' on' : ''}" data-a="pfRange" data-v="${k}" style="padding:0 8px">${l}</button>`).join('')}</div></div>${pfChart()}<div class="mut" style="font-size:12px">${S.invest.holdings.some(h => h.orders && h.orders.length) ? 'Quantités détenues à chaque date, d\'après vos ordres.' : 'Avec vos quantités actuelles : ajoutez vos ordres datés pour une courbe exacte.'}</div></section>
<section style="gap:6px"><div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">Lignes</h2><button class="btn" data-a="refresh">Actualiser</button></div><button data-a="bgOpenNew" class="wz-entry" style="margin:8px 0"><span class="wz-ico" aria-hidden="true">+</span><span class="grow" style="text-align:left">Ajouter un compte avec le guide<span class="sub">PEA, compte-titres, PER, assurance vie</span></span><span class="mut" aria-hidden="true">›</span></button>
<div>${live.length ? (() => { const acc = r => envOf(r.h) + '|' + (r.h.bank || ''), keys = [...new Set(live.map(acc))], sorted = live.slice().sort((a, b) => ENVS.indexOf(envOf(a.h)) - ENVS.indexOf(envOf(b.h)) || String(a.h.bank || '').localeCompare(b.h.bank || '')); const metaOn = true; return sorted.map((r, n, arr) => { if ((keys.length < 2 && !metaOn) || (n && acc(arr[n - 1]) === acc(r))) return lineRow(r); const e = envOf(r.h), cs = cashOfEnv(e, r.h.bank), grp = arr.filter(x => acc(x) === acc(r)), v = grp.reduce((t, x) => t + (x.ve || 0), 0) + cs, c0 = grp.reduce((t, x) => t + (x.ce || 0), 0), c = c0 ? c0 + cs : 0, g = c ? v - c : null; return `<button ${r.h.acc ? `data-a="openAcct" data-v="${esc(r.h.acc)}"` : 'disabled'} style="display:flex;width:100%;text-align:left;background:none;border:0;border-bottom:2px solid ${ENVCOL[e] || '#9A9CA3'};font:inherit;color:inherit;align-items:center;gap:10px;margin-top:${n ? 16 : 4}px;padding:6px 0">${bankBadge(r.h.bank, 26)}<span class="grow"><strong>${esc(envName(e))}</strong>${r.h.bank ? `<span class="mut"> · ${esc(r.h.bank)}</span>` : ''}${envSub(e, r.h.bank) ? `<span class="sub">${esc(envSub(e, r.h.bank))}${cs ? ' · <span class="cash">' + money(Math.round(cs * 100)) + ' d\'espèces</span>' : ''}</span>` : cs ? `<span class="sub"><span class="cash">${money(Math.round(cs * 100))} d'espèces</span></span>` : BG[e] ? '<span class="sub">compléter le compte ›</span>' : ''}</span><span style="text-align:right"><strong>${money(Math.round(v * 100))}</strong>${c ? `<span class="sub ${tone(v - c)}">${v - c >= 0 ? '+' : '−'}${fmt(Math.abs(Math.round((v - c) * 100)))} · ${num((v - c) / (c - cs) * 100, 1)} %</span>` : ''}</span></button>` + lineRow(r); }).join(''); })() : '<div class="mut">Ajoutez un ETF ou une action avec +. Cherchez par nom, symbole ou ISIN.</div>'}${(S.invest.accounts || []).filter(a => a.env !== 'Assurance vie' && !live.some(r => r.h.acc === a.id)).map(a => { const e = a.env, b = a.bank || ''; return `<button data-a="openAcct" data-v="${esc(a.id)}" style="display:flex;width:100%;text-align:left;background:none;border:0;border-bottom:2px solid ${ENVCOL[e] || '#9A9CA3'};font:inherit;color:inherit;align-items:center;gap:10px;margin-top:16px;padding:6px 0">${bankBadge(b, 26)}<span class="grow"><strong>${esc(envName(e))}</strong>${b ? `<span class="mut"> · ${esc(b)}</span>` : ''}${envSub(e, b) ? `<span class="sub">${esc(envSub(e, b))}</span>` : ''}</span></button><button class="row" data-a="envAdd" data-v="${esc(e)}" data-k="${esc(b)}" style="min-height:44px"><span class="grow mut">Aucune ligne pour l'instant</span><span class="link">Ajouter</span></button>`; }).join('')}${CI ? colHead(CI, true) : ''}${sold.length ? `<button class="link" data-a="toggleSold" style="margin-top:14px;align-self:flex-start">${ui.showSold ? 'Masquer' : 'Voir'} les titres soldés (${sold.length})</button>${ui.showSold ? sold.map(r => { const p = E.position(r.h, T()), re = p.realE != null ? p.realE : p.real; return `<button class="row" data-a="openDetail" data-v="${r.k}" style="opacity:.75"><span class="grow">${esc(r.h.name || r.h.sym)}<span class="sub">${envTag(envOf(r.h))}${isUnlisted(r.h) ? 'non coté' : esc(r.h.sym)} · soldé le ${dm((r.h.orders || []).reduce((m, o) => Math.max(m, o.i), 0))}</span></span><span style="text-align:right"><span class="sub">réalisé</span><strong class="${tone(re)}">${re >= 0 ? '+' : '−'}${fmt(Math.abs(Math.round(re * 100)))}</strong></span></button>`; }).join('') : ''}` : ''}</div></section>
${aiBourseCard()}
${(() => { const PAL = ['#2236D9', '#0F7A36', '#E0A100', '#C8261B', '#7B3FB8', '#0E8A9A', '#575A63']; const vs = rows.filter(r => r.ve != null && r.ve > 0).sort((a, b) => b.ve - a.ve); if (vs.length < 2 || !value) return ''; return `<section><h2>Répartition</h2><div style="display:flex;height:14px;border-radius:7px;overflow:hidden">${vs.map((r, n) => `<span style="width:${(r.ve / value * 100).toFixed(2)}%;background:${PAL[n % 7]}"></span>`).join('')}</div><div style="display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:8px;font-size:12.5px">${vs.map((r, n) => `<span><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${PAL[n % 7]};margin-right:5px"></span>${esc(shortName(r.h))} ${num(r.ve / value * 100, 0)} %</span>`).join('')}</div></section>`; })()}
${(() => { const all = []; H.forEach((h, k) => { if (!h.avId) (h.orders || []).forEach(o => all.push({ o, h, k })); }); all.sort((a, b) => b.o.i - a.o.i); const shown = ui.allOrders ? all : all.slice(0, 4); return H.length ? `<section><div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">Ordres</h2><button class="btn pri" data-a="newOrder" data-v="">Passer un ordre</button></div>${all.length ? orderRows(shown) + (all.length > 4 ? `<button class="link" data-a="allOrders" style="align-self:flex-start;margin-top:6px">${ui.allOrders ? 'Réduire' : 'Voir les ' + all.length + ' ordres'}</button>` : '') : '<div class="mut">Ajoutez vos achats et ventes datés : la courbe et les plus-values deviennent exactes. Prix inconnu ? Laissez-le vide, l\'app prend le cours de clôture du jour.</div>'}</section>` : ''; })()}
${investStats()}
<div class="mut" style="font-size:12px">Cours issus de Yahoo Finance, source non officielle, à titre d'information. Le portefeuille n'entre pas dans le reste à vivre.</div>
${H.some(h => !isUnlisted(h) && !h.avId) ? `<button class="link mut" data-a="clForce" style="align-self:flex-start;font-size:12px;min-height:44px;font-weight:500"${ui.invBusy ? ' disabled' : ''}>Forcer la mise à jour des cours</button>` : ''}</main>`;
}
function pfChart() {
  const rg = ui.pfRange || '6mo', d = loadPf(rg);
  if (d.busy) return '<div class="mut" style="height:150px">Chargement…</div>';
  const warn = d.failed && d.failed.length ? `<div class="warn" style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span>Courbe incomplète : ${esc(d.failed.join(', '))} n'a pas chargé.</span><button class="btn" data-a="pfRetry">Réessayer</button></div>` : '';
  if (!d.pts || d.pts.length < 2) return warn + `<div class="mut" style="height:40px">${BR ? 'Pas assez de données.' : 'La courbe se charge dans l\'app Android.'}</div>`;
  const envs = [...new Set(d.pts.flatMap(p => Object.keys(p[3] || {})))].filter(e => e && d.pts.some(p => (p[3] || {})[e] > 0)), fe = envs.includes(ui.pfEnv) ? ui.pfEnv : '';
  const dated = S.invest.holdings.some(h => h.orders && h.orders.length);
  let P = d.pts.map(p => ({ t: E.toDay(p[0]), v: fe ? (p[3] || {})[fe] || 0 : p[1], b: dated ? (fe ? ((p[4] || {})[fe] || 0) : p[2]) : null }));
  const k0 = P.findIndex(p => p.v > 0); if (k0 > 0) P = P.slice(k0); if (P.length < 2) return warn + '<div class="mut">Pas encore de valeur sur cette période.</div>';
  const last = P[P.length - 1], base = dated ? last.b : P[0].v, ch = base ? (last.v / base - 1) * 100 : 0, chP = P[0].v ? (last.v / P[0].v - 1) * 100 : 0, up = last.v >= (dated ? last.b : P[0].v);
  const chips = envs.length > 1 ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${[''].concat(envs).map(e => `<button class="btn" data-a="pfEnv" data-v="${esc(e)}" style="min-height:30px;font-size:12px;padding:0 10px;${fe === e ? `background:${e ? ENVCOL[e] : '#101114'};border-color:${e ? ENVCOL[e] : '#101114'};color:#fff` : ''}">${e ? esc(envName(e)) : 'Tout'}</button>`).join('')}</div>` : '';
  const pct = !!S.settings.pfPct;
  return warn + chips + `<div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;gap:8px">${unitPill('pfPct', pct, 'Courbes de la Bourse en pourcentage')}${dated ? `<span><strong class="${tone(ch)}">${last.v - last.b >= 0 ? '+' : '−'}${fmt(Math.abs(Math.round((last.v - last.b) * 100)))} · ${ch >= 0 ? '+' : '−'}${num(Math.abs(ch))} %</strong><span class="mut" style="font-size:12px"> vs versé</span></span>` : `<span><strong class="${tone(chP)}">${chP >= 0 ? '+' : '−'}${num(Math.abs(chP))} %</strong><span class="mut" style="font-size:12px"> sur la période</span></span>`}</div>` + scrubChart('pf', P, { H: 150, up: pct ? undefined : up, label: pct ? 'Gain en pourcentage' : 'Évolution du portefeuille', rel: pct }) + `${clNote()}<div class="mut" style="font-size:12px;margin-top:4px">${pct ? (dated ? 'Courbe : la plus-value en % de ce que vous avez versé à chaque date ; ligne 0 % : le versé. Un versement ne la fait plus sauter.' : 'Courbe : la variation en % depuis le début de la période.') : dated ? 'Trait plein : la valeur · pointillés : le versé.' : ''}</div>`;
}
/* courbe du portefeuille sur une période, lue dans les clôtures gardées (bourse/clotures.js) : tout de suite, sans réseau ;
   refaite quand elles se complètent (clSync vide ui.pfs). Sans série pour un titre, la synchronisation est lancée et la courbe attend. */
function loadPf(range) {
  ui.pfs = ui.pfs || {}; if (ui.pfs[range]) return ui.pfs[range];
  const syms = clSyms(), miss = syms.filter(s => !clOf(s) && !(ui.clFail || []).includes(s));
  if (miss.length) { clSync(false); return ui.pfs[range] = { range, busy: true }; }
  if (!clRun && syms.some(s => clOf(s) && Date.now() - clOf(s).t > 3600000 && !(ui.clFail || []).includes(s))) setTimeout(() => clSync(false), 0);
  const t = T(), from = pfFrom(range, t), series = [], failed = [];
  for (const h of S.invest.holdings) {
    if (isUnlisted(h) || h.avId) continue;
    const s = clOf(h.sym); if (!s) { failed.push(h.sym); continue; }
    const fk = fx(s.cur); if (fk == null) { failed.push(h.sym + ' (change)'); continue; }
    /* avant sa première clôture de la période, un titre vaut sa dernière clôture d'avant (ou la première de la période) */
    const k0 = s.d.findIndex(d => d >= from), k = k0 < 0 ? s.d.length : k0;
    series.push({ h, fk, env: envOf(h), s, k, last: s.c[k ? k - 1 : 0] });
  }
  let days = [...new Set(series.flatMap(x => x.s.d.slice(x.k)))].sort((a, b) => a - b);
  if (range === '5y') days = days.filter((d, k) => k === days.length - 1 || E.weekMon(days[k + 1]) !== E.weekMon(d));
  const out = [], man = S.invest.holdings.filter(h => isUnlisted(h) && !h.avId && fx(h.unlisted.cur || 'EUR') != null), inc = series.map(x => x.h).concat(man);
  const fkOf = h => { const q = S.invest.cache[h.sym]; return q ? fx(q.cur) : 1; };
  days.forEach(di => {
    const e = {}; let v = 0;
    series.forEach(x => { while (x.k < x.s.d.length && x.s.d[x.k] <= di) { x.last = x.s.c[x.k]; x.k++; } const val = x.last * E.position(x.h, di).qty * x.fk; v += val; e[x.env] = (e[x.env] || 0) + val; });
    man.forEach(h => { const val = E.position(h, di).qty * h.unlisted.price * fx(h.unlisted.cur || 'EUR'), en = envOf(h); v += val; e[en] = (e[en] || 0) + val; });
    const ie = {}, av = {}, ai = {}; inc.forEach(h => { const en = envOf(h), iv = E.position(h, di, fkOf(h)).investedE; ie[en] = (ie[en] || 0) + iv; if (h.acc) ai[h.acc] = (ai[h.acc] || 0) + iv; });
    series.forEach(x => { if (x.h.acc) av[x.h.acc] = (av[x.h.acc] || 0) + x.last * E.position(x.h, di).qty * x.fk; }); man.forEach(h => { if (h.acc) av[h.acc] = (av[h.acc] || 0) + E.position(h, di).qty * h.unlisted.price * fx(h.unlisted.cur || 'EUR'); });
    out.push([E.iso(di), v, inc.reduce((tt, h) => tt + E.position(h, di, fkOf(h)).investedE, 0), e, ie, av, ai]);
  });
  return ui.pfs[range] = { range, busy: false, pts: out, failed };
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  toggleSold: () => { ui.showSold = !ui.showSold; },
  pfRange: v => { ui.pfRange = v; },
  pfEnv: v => { ui.pfEnv = v; },
  pfRetry: () => { ui.clFail = []; ui.pfs = {}; },
  refresh: () => { refresh(true); return true; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  pfPct: el => { S.settings.pfPct = el.checked; save(); return render(); }
});
/* Bourse · « Mes règles signées » (option) : règles d'investisseur, signature au doigt, rappel à chaque ordre.
   Dépend de : lineEur, E.position, fx.
   Règle : un ordre qui enfreint une règle est montré avec la signature, jamais bloqué. */
document.addEventListener('pointerdown', ev => { const c = ev.target.id === 'sigpad' ? ev.target : null; if (!c) return; ev.preventDefault(); const r = c.getBoundingClientRect(), d = window.devicePixelRatio || 1; if (c.width !== Math.round(r.width * d)) { c.width = Math.round(r.width * d); c.height = Math.round(r.height * d); } const g = c.getContext('2d'); g.lineWidth = 2.6 * d; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#1E2A5A'; g.beginPath(); g.moveTo((ev.clientX - r.left) * d, (ev.clientY - r.top) * d); sigDraw = { c, g, r, d }; c.dataset.ink = '1'; });
document.addEventListener('pointermove', ev => { if (!sigDraw) return; const { g, r, d } = sigDraw; g.lineTo((ev.clientX - r.left) * d, (ev.clientY - r.top) * d); g.stroke(); });
['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, () => { sigDraw = null; }));
const RULE_KINDS = { maxw: ['Aucune ligne au-dessus de', '% du portefeuille'], maxo: ['Pas d\'ordre de plus de', '€'], free: ['', ''] };
function rulesPage() {
  const R = S.rules || [];
  return `<div class="mut">Des règles que vous vous fixez à froid. Quand un ordre en enfreint une, l'app vous le rappelle avec votre signature.</div>
<div>${R.map((r, k) => `<div class="row" style="min-height:52px;gap:10px"><span class="num" style="font-size:20px;width:22px">${k + 1}</span><span class="grow">${esc(ruleText(r))}${r.kind !== 'free' ? '<span class="sub">vérifiée à chaque ordre</span>' : '<span class="sub">rappelée à chaque ordre</span>'}</span><button class="link" data-a="delRule2" data-v="${k}" aria-label="Retirer" style="text-decoration:none;font-size:20px">×</button></div>`).join('') || '<div class="mut">Aucune règle pour l\'instant.</div>'}</div>
<h2 style="margin-top:8px">Ajouter</h2><div class="segs">${[['maxw', 'Poids max'], ['maxo', 'Ordre max'], ['free', 'Règle libre']].map(([k, l]) => `<button class="seg${(ui.form.rk || 'maxw') === k ? ' on' : ''}" data-a="formSet" data-k="rk" data-v="${k}">${l}</button>`).join('')}</div>
${(ui.form.rk || 'maxw') === 'free' ? `<label class="lab" for="r-txt">Ma règle<input id="r-txt" class="in" data-in="form" data-v="rtxt" value="${esc(ui.form.rtxt || '')}" placeholder="Jamais d'achat sous le coup de l'émotion" style="text-align:left"></label>` : `<label class="lab" for="r-val">${RULE_KINDS[ui.form.rk || 'maxw'][0]} (${RULE_KINDS[ui.form.rk || 'maxw'][1]})<input id="r-val" class="in" inputmode="decimal" data-in="form" data-v="rval" value="${esc(ui.form.rval || '')}" placeholder="${(ui.form.rk || 'maxw') === 'maxw' ? '50' : '500'}"></label>`}
<button class="btn" data-a="addRule2" style="align-self:flex-start">Ajouter la règle</button>
<h2 style="margin-top:12px">Signature</h2><div class="mut" style="font-size:13px">${S.ruleSig ? 'Vos règles sont signées. Une nouvelle règle annule la signature : signez à nouveau.' : 'Signez du doigt dans le cadre.'}</div>
<div style="position:relative;border:1.5px solid #101114;border-radius:14px;background:#fff;height:150px;overflow:hidden">${S.ruleSig ? `<img src="${S.ruleSig}" alt="Votre signature" style="width:100%;height:100%;object-fit:contain">` : '<canvas id="sigpad" style="width:100%;height:100%;touch-action:none;display:block"></canvas><span class="mut" style="position:absolute;left:12px;bottom:8px;font-size:12px;pointer-events:none">Lu et approuvé</span>'}</div>
<div style="display:flex;gap:8px">${S.ruleSig ? '<button class="btn" data-a="sigClear">Signer à nouveau</button>' : '<button class="btn" data-a="sigClear">Effacer</button><button class="btn pri" data-a="sigSave">Signer</button>'}</div>`;
}
function ruleText(r) { return r.kind === 'free' ? r.text : RULE_KINDS[r.kind][0] + ' ' + num(r.v, 0) + ' ' + RULE_KINDS[r.kind][1]; }
/* Vérifie un ordre en préparation : renvoie les règles enfreintes */
function ruleBreaks(h, side, qty, price) {
  if (!S.settings.rulesOn || !(S.rules || []).length || !h) return [];
  const q = S.invest.cache[h.sym], fk = q ? fx(q.cur) || 1 : 1, px = price || (q ? q.price : 0), amt = qty * px * fk, out = [];
  let tot = 0, mine = 0; S.invest.holdings.forEach(x => { if (x.avId) return; const L = lineEur(x, S.invest.cache[x.sym]); if (L && E.position(x, T()).qty > 0) { tot += L.ve; if (x === h) mine += L.ve; } });
  const d = side === 'sell' ? -amt : amt, w = tot + d > 0 ? (mine + d) / (tot + d) * 100 : 0;
  (S.rules || []).forEach(r => { if (r.kind === 'maxw' && side === 'buy' && w > r.v) out.push({ r, why: shortName(h) + ' passerait à ' + num(w, 0) + ' %' }); if (r.kind === 'maxo' && amt > r.v) out.push({ r, why: 'cet ordre fait ' + fmt(Math.round(amt * 100)) }); });
  return out;
}
function ruleWarnHTML() {
  const f = ui.form, h = f.hk != null ? S.invest.holdings[f.hk] : null; if (!h || !S.settings.rulesOn) return '';
  const B = ruleBreaks(h, f.side, dec(f.qty || '') || 0, dec(f.price || '') || 0), free = (S.rules || []).filter(r => r.kind === 'free');
  if (!B.length) return free.length ? `<div class="mut" style="font-size:12.5px;border-left:3px solid #101114;padding-left:8px">Vos règles : ${free.map(r => esc(r.text)).join(' · ')}</div>` : '';
  return `<div style="border:1.5px solid #C8261B;border-radius:14px;padding:10px 12px;background:#FFF6F5"><div style="font-weight:700;color:#C8261B">Cet ordre enfreint ${B.length > 1 ? 'vos règles' : 'votre règle'}</div>${B.map(b => `<div style="margin-top:4px">« ${esc(ruleText(b.r))} »<span class="sub">${esc(b.why)}</span></div>`).join('')}${free.map(r => `<div style="margin-top:4px">« ${esc(r.text)} »</div>`).join('')}${S.ruleSig ? `<img src="${S.ruleSig}" alt="Votre signature" style="display:block;height:54px;margin-top:6px;opacity:.85">` : ''}<div class="mut" style="font-size:12px;margin-top:2px">Signé de votre main. Vous pouvez quand même enregistrer.</div></div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  addRule2: () => { const f = ui.form, k = f.rk || 'maxw', n = E.copy(S); n.rules = n.rules || []; if (k === 'free') { const t = String(f.rtxt || '').trim(); if (!t) { ui.flash = 'Écrivez votre règle'; return; } n.rules.push({ kind: 'free', text: t.slice(0, 120) }); } else { const v = dec(f.rval || ''); if (!(v > 0)) { ui.flash = 'Indiquez une valeur'; return; } n.rules.push({ kind: k, v }); } delete n.ruleSig; f.rtxt = ''; f.rval = ''; prev = S; S = n; save(); ui.flash = 'Règle ajoutée : signez à nouveau'; },
  delRule2: v => { const n = E.copy(S); n.rules.splice(Number(v), 1); delete n.ruleSig; prev = S; S = n; save(); },
  sigClear: () => { delete S.ruleSig; save(); },
  sigSave: () => { const c = document.getElementById('sigpad'); if (!c || !c.dataset.ink) { ui.flash = 'Signez dans le cadre'; return; } S.ruleSig = c.toDataURL('image/png'); save(); ui.flash = 'Règles signées'; }
});
/* Bourse · cours et change : cours Yahoo (prix, veille, série), taux de change, recherche d'un titre, actualisation.
   Dépend de : get (socle/reseau.js), ecbRate, clSync (bourse/clotures.js). Java : WidgetKit.quote applique la même règle de la veille pour les widgets.
   Règle : la veille est la clôture précédente donnée par Yahoo pour la séance ; à défaut, la dernière clôture d'un jour antérieur à la dernière cotation. */
async function quote(sym) {
  const u = q => get('https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(sym) + q);
  const [j, j1] = await Promise.all([u('?range=1mo&interval=1d').then(JSON.parse), u('?range=1d&interval=1d').then(JSON.parse, () => null)]);
  return Object.assign(E.yahooQuote(j, j1, sym), { t: Date.now() }); /* règle de la veille : calc/engine.js */
}
/* Conversion en euros : taux Yahoo (USDEUR=X…), pence anglais divisés par 100 */
function fx(cur) { if (!cur || cur === 'EUR') return 1; const F = S.invest.fx || {}; if (cur === 'GBp' || cur === 'GBX') return F.GBP ? F.GBP.r / 100 : null; return F[cur] ? F[cur].r : null; }
async function loadFx(force) {
  const F = S.invest.fx = S.invest.fx || {}, need = [...new Set(Object.values(S.invest.cache).map(q => q.cur === 'GBp' || q.cur === 'GBX' ? 'GBP' : q.cur).filter(c => c && c !== 'EUR'))];
  for (const c of need) { if (!force && F[c] && Date.now() - F[c].t < 6 * 3600000) continue; const b = await ecbRate(c); if (b) { F[c] = { r: b.r, t: Date.now(), src: 'BCE' }; continue; } try { const q = await quote(c + 'EUR=X'); if (q.price > 0) F[c] = { r: q.price, t: Date.now(), src: 'Yahoo' }; } catch (e) {} }
}
/* actualise les cours à chaque ouverture (une minute au moins entre deux lectures d'un même titre, contre les doublons), puis les
   clôtures gardées (bourse/clotures.js) ; force : tout relire ; full : les clôtures aussi, sur 5 ans. Hors connexion, on garde les cours reçus et une ligne grise le dit. */
const QT_GAP = 60000;
async function refresh(force, full) {
  if (!S || ui.invBusy || !S.invest.holdings.length) return;
  const C = S.invest.cache; S.invest.holdings.filter(isUnlisted).forEach(h => { C[h.sym] = manualQuote(h); });
  const stale = [...new Set(S.invest.holdings.filter(h => !isUnlisted(h) && (force || !C[h.sym] || Date.now() - C[h.sym].t > QT_GAP)).map(h => h.sym))];
  if (stale.length) {
    ui.invBusy = true; ui.invError = ''; render();
    const fails = [];
    for (const sym of stale) { try { const q = await quote(sym); C[sym] = q; S.invest.holdings.forEach(h => { if (h.sym === sym && !h.name) h.name = q.name; }); } catch (e) { fails.push(sym); } }
    /* sans aucun cours pour un titre : un avertissement ; avec un cours déjà reçu : la ligne grise du bloc bleu (ui.invOff) */
    const none = fails.filter(sym => !C[sym]); ui.invOff = fails.length > none.length;
    if (none.length) ui.invError = BR ? 'Cours indisponibles pour ' + none.join(', ') + '. Vérifiez la connexion ou le symbole.' : 'Les cours se chargent dans l\'app Android ; ce navigateur bloque la source.';
  }
  const had = Object.keys(S.invest.fx || {}).length; await loadFx(force); if (Object.keys(S.invest.fx || {}).length !== had) ui.pfs = {}; await ensureOrderFx();
  ui.invBusy = false;
  if (stale.length) { try { keep(); } catch (e) {} checkCaps(); syncWidgets(); }
  render();
  await clSync(!!full);
}
/* heure des cours affichés quand ils n'ont pas pu être actualisés : « de 17 h 35 » le jour même, sinon « du 16 déc. à 17 h 35 » */
const qtWhen = ms => { const d = new Date(ms), h = d.getHours() + ' h ' + String(d.getMinutes()).padStart(2, '0'); return d.toDateString() === new Date().toDateString() ? 'de ' + h : 'du ' + d.getDate() + ' ' + MOIS[d.getMonth()] + ' à ' + h; };
async function search() {
  const q = ui.search.q.trim(); if (q.length < 2) return;
  ui.search.busy = true; ui.search.error = ''; render();
  try {
    let j = { quotes: [] }; try { j = JSON.parse(await get('https://query1.finance.yahoo.com/v1/finance/search?q=' + encodeURIComponent(q) + '&quotesCount=8&newsCount=0')); } catch (e) { if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(q.toUpperCase())) throw e; }
    ui.search.results = (j.quotes || []).filter(x => x.symbol && /ETF|EQUITY|MUTUALFUND|INDEX/.test(x.quoteType || '')).map(x => ({ sym: x.symbol, name: x.longname || x.shortname || x.symbol, ex: x.exchDisp || '', type: x.quoteType === 'ETF' ? 'ETF' : x.quoteType === 'EQUITY' ? 'Action' : x.quoteType }));
    if (/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(q.toUpperCase())) { const F = await figiIsin(q.toUpperCase()); ui.search.results = F.concat(ui.search.results.filter(r => !F.some(f => f.sym === r.sym))); }
    if (!ui.search.results.length) ui.search.error = 'Aucun résultat.';
  } catch (e) { ui.search.error = BR ? 'Recherche impossible : vérifiez la connexion.' : 'La recherche fonctionne dans l\'app Android. Ici, saisissez le symbole (ex. CW8.PA).'; }
  ui.search.busy = false; render();
}
/* Bourse · clôtures gardées sur le téléphone : la série jour par jour de chaque titre (5 ans), lue par les courbes du portefeuille,
   du patrimoine, du bilan PDF et des fiches. Téléchargée une fois, puis seulement depuis la dernière clôture gardée moins 3 jours
   (Yahoo corrige parfois les dernières, et la séance du jour donne le cours le plus récent) ; « Forcer la mise à jour » recharge tout.
   Hors de S : ni sauvegarde, ni Miroir (des cours publics, qu'on retélécharge) ; le mode test a sa propre clé.
   Dépend de : get (socle/reseau.js), demo (socle/etat.js), fx (bourse/cours.js).
   Règle : une série n'est remplacée qu'après un téléchargement réussi ; ce qui est affiché est ce qui a déjà été reçu. */
const CL_KEY = () => demo ? 'solde.demo.cours' : 'solde.cours', CL_DAYS = 1830, CL_BACK = 3, CL_GAP = 60000;
let CL = null, clRun = null;
/* { sym: { d: [jours], c: [clôtures], t: dernier téléchargement (ms), cur, m: { fullExchangeName, instrumentType, fiftyTwoWeekHigh, fiftyTwoWeekLow } } } */
function clLoad() { if (!CL) { try { CL = JSON.parse(localStorage.getItem(CL_KEY()) || '{}') || {}; } catch (e) { CL = {}; } } return CL; }
function clSave() { try { localStorage.setItem(CL_KEY(), JSON.stringify(CL)); } catch (e) {} }
const clOf = sym => { const s = clLoad()[sym]; return s && s.d && s.d.length ? s : null; };
/* titres dont on garde la série : cotés, hors unités de compte d'assurance vie */
const clSyms = () => [...new Set(S.invest.holdings.filter(h => !isUnlisted(h) && !h.avId && h.sym).map(h => h.sym))];
/* télécharge une série : complète (5 ans) sans série gardée ou si full, sinon depuis la dernière clôture moins CL_BACK jours */
async function clFetch(sym, full) {
  const old = full ? null : clOf(sym), t = T(), from = old ? old.d[old.d.length - 1] - CL_BACK : t - CL_DAYS;
  const j = JSON.parse(await get('https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(sym) + '?period1=' + from * 86400 + '&period2=' + (t + 1) * 86400 + '&interval=1d'));
  const r = j.chart.result[0], q = r.indicators.quote[0].close, off = r.meta.gmtoffset || 0, M = new Map();
  if (old) old.d.forEach((d, k) => { if (d < from) M.set(d, old.c[k]); });
  (r.timestamp || []).forEach((ts, n) => { if (q[n] != null) M.set(Math.floor((ts + off) / 86400), Math.round(q[n] * 1e4) / 1e4); });
  const ds = [...M.keys()].filter(d => d >= t - CL_DAYS && d <= t).sort((a, b) => a - b), m = r.meta;
  if (!ds.length) throw new Error('vide');
  clLoad()[sym] = { d: ds, c: ds.map(d => M.get(d)), t: Date.now(), cur: m.currency || (old && old.cur) || 'EUR', m: { fullExchangeName: m.fullExchangeName || m.exchangeName || '', instrumentType: m.instrumentType || '', fiftyTwoWeekHigh: m.fiftyTwoWeekHigh, fiftyTwoWeekLow: m.fiftyTwoWeekLow } };
}
/* met les séries à jour (une synchronisation à la fois ; un titre ajouté pendant ce temps est pris au passage) ; force : tout retélécharger.
   Ensuite, courbes et fiche se relisent ; rien n'est redessiné si rien n'a changé. */
function clSync(force) {
  if (clRun) return clRun;
  clRun = (async () => {
    const fail = [], done = new Set(); let got = 0;
    for (;;) {
      const todo = clSyms().filter(sym => !done.has(sym) && (force || !clOf(sym) || Date.now() - clOf(sym).t >= CL_GAP)); if (!todo.length) break;
      for (const sym of todo) { done.add(sym); let ok = false; for (let k = 0; k < 2 && !ok; k++) { try { await clFetch(sym, force); ok = true; got++; } catch (e) {} } if (!ok) fail.push(sym); }
    }
    const was = (ui.clFail || []).join(); ui.clFail = fail; if (!got && was === fail.join()) return;
    clSave(); ui.pfs = {}; if (ui.detail && ui.sheet === 'detail') detailFromStore();
    if (ui.tab === 'invest' || ui.view === 'patri' || ui.view === 'rapport') render();
  })().finally(() => { clRun = null; });
  return clRun;
}
/* premier jour d'une période (1M, 6M, YTD, 1A, 5A) */
const pfFrom = (range, t) => range === 'ytd' ? E.monthDay(E.parts(t).y, 0, 1) : t - ({ '1mo': 31, '3mo': 92, '6mo': 183, '1y': 366, '5y': 1827 }[range] || 183);
/* clôtures d'une période, [jour, clôture] ; 5 ans : la dernière de chaque semaine */
function clPts(s, range) {
  const from = pfFrom(range, T()), P = []; s.d.forEach((d, n) => { if (d >= from) P.push([d, s.c[n]]); });
  return range === '5y' ? P.filter((p, k) => k === P.length - 1 || E.weekMon(P[k + 1][0]) !== E.weekMon(p[0])) : P;
}
/* dernière clôture reçue des titres que la synchronisation n'a pas pu actualiser, si elle manque au moins la séance d'hier (null sinon :
   la séance du jour, elle, est dite par la ligne des cours) */
const clStale = () => {
  let d = null, y = T() - 1; while ((y + 4) % 7 === 0 || (y + 4) % 7 === 6) y--;
  (ui.clFail || []).forEach(sym => { const s = clOf(sym); if (s && (d === null || s.d[s.d.length - 1] < d)) d = s.d[s.d.length - 1]; });
  return d !== null && d < y ? d : null;
};
/* ligne discrète sous une courbe : ce qu'on voit est ce qui a déjà été reçu */
const clNote = () => { const d = clStale(); return d === null ? '' : `<div class="mut" style="font-size:12px">Courbe arrêtée au ${dm(d)}, pas encore actualisée (pas de connexion ?).</div>`; };
Object.assign(A, {
  /* tout recharger : cours, change et 5 ans de clôtures ; une série n'est remplacée qu'une fois reçue */
  clForce: () => {
    if (ui.invBusy || clRun || !S.invest.holdings.length) return;
    ui.flash = 'Mise à jour forcée des cours…';
    (async () => { try { await refresh(true, true); } catch (e) {} ui.pfs = {}; ui.flash = (ui.clFail || []).length || ui.invError ? 'Mise à jour incomplète : vérifiez la connexion.' : 'Cours et courbes rechargés'; render(); })();
  }
});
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
  const fk = q ? fx(q.cur) : null; if (fk == null) return null;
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
const dec = v => Number(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.'));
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
/* Bourse · statistiques du portefeuille et page « Bourse en chiffres » (répartition, rendement interne, historique), sélecteur de titres.
   Dépend de : lignes, comptes, cours, E.position. */
function investStats(full) {
  const H = S.invest.holdings, t = T(), y = YEAR(); let fees = 0, buys = 0, sells = 0, n = 0, first = null, lastBuy = null, realY = 0, realAll = 0; const months = {}, feeAcc = {};
  H.forEach(h => {
    if (h.avId) return;
    const q = S.invest.cache[h.sym], cur = h.unlisted ? h.unlisted.cur : q && q.cur, k0 = h.pruCur === 'EUR' || !cur || cur === 'EUR' ? 1 : null;
    const P = E.position(h, t); realAll += P.realE != null ? P.realE : P.real;
    (h.orders || []).filter(o => o.i).forEach(o => {
      const k = k0 != null ? k0 : o.fx != null ? o.fx : (fx(cur) || 1), amt = o.qty * o.price * k, f = (o.fees || 0) * k, mk = E.mkey(o.i), acc = envName(envOf(h)) || 'Sans compte';
      n++; fees += f; feeAcc[acc] = feeAcc[acc] || { f: 0, a: 0 }; feeAcc[acc].f += f; feeAcc[acc].a += amt;
      if (o.side === 'buy') { buys += amt + f; months[mk] = (months[mk] || 0) + amt + f; if (!lastBuy || o.i > lastBuy.i) lastBuy = { i: o.i, h }; } else { sells += amt - f; months[mk] = (months[mk] || 0) - (amt - f); }
      if (first == null || o.i < first) first = o.i;
    });
    const Py = E.position(Object.assign({}, h, { orders: (h.orders || []).filter(o => E.parts(o.i).y < y) }), t); realY += (P.realE != null ? P.realE : P.real) - (Py.realE != null ? Py.realE : Py.real);
  });
  if (!n) return '';
  const c = v => Math.round(v * 100), pct = buys ? fees / (buys - fees) * 100 : 0, km = E.mkey(t), ks = [...Array(12)].map((_, i) => km - 11 + i), mx = Math.max(1, ...ks.map(k => Math.abs(months[k] || 0)));
  const tile = (label, val, sub, cls) => `<div style="border:1.5px solid #E3E4E8;border-radius:14px;padding:10px 12px;min-width:0"><div class="mut" style="font-size:12px">${label}</div><div class="num ${cls || ''}" style="font-size:24px;line-height:1.15;margin-top:2px">${val}</div><div class="mut" style="font-size:12px;line-height:1.3;margin-top:2px">${sub}</div></div>`;
  const accs = Object.entries(feeAcc).filter(([, x]) => x.f > 0), ago = lastBuy ? t - lastBuy.i : null;
  if (!full) { const F = feesYear(); return `<section><button class="row" data-a="openStats" style="min-height:56px"><span class="grow"><strong style="font-size:18px">En chiffres</strong><span class="sub">frais ${fmt(Math.round(F.tot * 100))} par an · réalisé ${realAll >= 0 ? '+' : '−'}${fmt(Math.abs(c(realAll)))} · investi ${fmt(c(buys - sells))}</span></span><span class="mut" aria-hidden="true">›</span></button></section>`; }
  return `<section><h2>Synthèse</h2><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
${tile('Frais payés', fmt(c(fees)), `${num(pct, 2)} % de vos achats · ${n} ordre${n > 1 ? 's' : ''}${accs.length > 1 ? '<br>' + accs.map(([a, x]) => esc(a) + ' ' + num(x.a ? x.f / x.a * 100 : 0, 2) + ' %').join(' · ') : ''}`)}
${tile('Plus-values réalisées', (realAll >= 0 ? '+' : '−') + fmt(Math.abs(c(realAll))), `dont ${y} : ${realY >= 0 ? '+' : '−'}${fmt(Math.abs(c(realY)))}<br>sur vos ventes`, tone(realAll))}
${tile('Argent investi', fmt(c(buys - sells)), `achats moins ventes, depuis ${MOIS_L[E.parts(first).m]} ${E.parts(first).y}`)}
${tile('Dernier achat', lastBuy ? dm(lastBuy.i) : '–', lastBuy ? (ago === 0 ? 'aujourd\'hui' : ago < 60 ? 'il y a ' + ago + ' jours' : 'il y a ' + Math.round(ago / 30) + ' mois') + '<br>' + esc((lastBuy.h.name || lastBuy.h.sym).split(' ').slice(0, 4).join(' ')) : '')}
</div>${(() => { const F = feesYear(); if (!(F.tot > 0) && !F.missing) return ''; const row = (l, v, sub) => v > 0 ? `<div style="display:flex;align-items:baseline;gap:8px;min-height:30px"><span>${l}${sub ? `<span class="sub">${sub}</span>` : ''}</span><i style="flex:1;border-bottom:1.5px dotted #B8BAC1"></i><span style="font-weight:650">${fmt(Math.round(v * 100))}</span></div>` : '';
  return `<div style="border:1.5px solid #E3E4E8;border-radius:14px;padding:10px 12px;margin-top:8px"><div class="mut" style="font-size:12px">Frais annuels estimés</div><div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap"><span class="num" style="font-size:28px">${fmt(Math.round(F.tot * 100))}</span><span class="mut">par an · ${num(F.pct, 2)} % du portefeuille</span></div>
${row('Gestion des fonds', F.ter, F.per.length ? F.per.map(x => esc(x.h.sym.split('.')[0]) + ' ' + num(x.r, 2) + ' %').join(' · ') : '')}${row('Contrat d\'assurance vie', F.av)}${row('Courtage', F.court, '12 derniers mois')}${row('Tenue de compte', F.fixed)}
${F.missing ? `<div class="mut" style="font-size:12px;margin-top:4px">${F.missing} ligne${F.missing > 1 ? 's' : ''} sans frais de gestion : ajoutez-les avec « Modifier » sur la ligne.</div>` : ''}</div>`; })()}
<div style="margin-top:14px"><div class="mut" style="font-size:12px;margin-bottom:6px">Investi chaque mois, 12 derniers mois</div><div style="display:flex;align-items:center;gap:3px;height:64px">${ks.map(k => { const v = months[k] || 0, hgt = Math.round(Math.abs(v) / mx * 30); return `<div style="flex:1;height:64px;display:flex;flex-direction:column;justify-content:center" title="${MOIS_L[k % 12]} : ${fmt(c(v))}"><div style="height:30px;display:flex;align-items:flex-end"><span style="display:block;width:100%;height:${v > 0 ? Math.max(2, hgt) : 0}px;background:#2236D9;border-radius:3px 3px 0 0"></span></div><div style="height:2px;background:${v ? '#101114' : '#E3E4E8'}"></div><div style="height:30px"><span style="display:block;width:100%;height:${v < 0 ? Math.max(2, hgt) : 0}px;background:#C8261B;border-radius:0 0 3px 3px"></span></div></div>`; }).join('')}</div>
<div style="display:flex;justify-content:space-between" class="mut"><span style="font-size:11px">${MOIS_C[ks[0] % 12]}</span><span style="font-size:11px">bleu : achats · rouge : ventes</span><span style="font-size:11px">${MOIS_C[km % 12]}</span></div></div></section>`;
}
/* Zones géographiques des titres connus (estimation, l'indice suivi) */
const ZONE_DB = { 'ESE.PA': { 'États-Unis': 1 }, 'ETZ.PA': { 'Europe': 1 }, 'CACC.PA': { 'France': 1 }, 'ANT': { 'États-Unis': 1 }, 'CW8.PA': { 'États-Unis': .72, 'Europe': .15, 'Japon': .05, 'Autres': .08 }, 'EWLD.PA': { 'États-Unis': .72, 'Europe': .15, 'Japon': .05, 'Autres': .08 } };
const ZCOL = { 'États-Unis': '#2236D9', 'Europe': '#0F7A36', 'France': '#0E8A9A', 'Japon': '#C8261B', 'Émergents': '#E0A100', 'Autres': '#9A9CA3', 'Non classé': '#D9DBE1' };
const xirr = E.xirr; /* calc/engine.js */
function flowsOf(hs) {
  const F = []; let val = 0;
  hs.forEach(h => { const q = S.invest.cache[h.sym], cur = h.unlisted ? h.unlisted.cur : q && q.cur, k0 = h.pruCur === 'EUR' || !cur || cur === 'EUR' ? 1 : null;
    (h.orders || []).filter(o => o.i).forEach(o => { const k = k0 != null ? k0 : o.fx != null ? o.fx : (fx(cur) || 1), amt = o.qty * o.price * k, f = (o.fees || 0) * k; F.push({ t: o.i, v: o.side === 'buy' ? -(amt + f) : amt - f }); });
    const L = lineEur(h, q); if (L && E.position(h, T()).qty > 0) val += L.ve; });
  F.sort((a, b) => a.t - b.t); if (val > 0) F.push({ t: T(), v: val }); return { F, val };
}
function statsView() {
  const t = T(), H = S.invest.holdings.map((h, k) => ({ h, k })).filter(x => !x.h.avId), c = v => Math.round(v * 100), sgn = v => (v >= 0 ? '+' : '−') + fmt(Math.abs(c(v)));
  const pc = (v, d) => (v >= 0 ? '+' : '−') + num(Math.abs(v), d == null ? 1 : d) + ' %';
  const all = flowsOf(H.map(x => x.h)), r = xirr(all.F), span = all.F.length ? t - all.F[0].t : 0;
  const gainTot = all.F.reduce((s, f) => s + f.v, 0); /* valeur + ventes − achats, frais compris */
  /* performance par ligne */
  const lines = H.map(({ h, k }) => { const q = S.invest.cache[h.sym], L = lineEur(h, q), P = E.position(h, t), fo = flowsOf([h]); const real = P.realE != null ? P.realE : P.real, first = (h.orders || []).reduce((m, o) => o.i && (m == null || o.i < m) ? o.i : m, null);
    return { h, k, L, live: P.qty > 0, real, latent: L && L.ge != null && P.qty > 0 ? L.ge : 0, ve: L && P.qty > 0 ? L.ve : 0, r: fo.F.length > 1 && first && t - first > 90 ? xirr(fo.F) : null, first }; });
  const tot = lines.reduce((s, x) => s + x.ve, 0), gl = lines.reduce((s, x) => s + x.latent + x.real, 0);
  const sorted = lines.filter(x => x.live || x.real).sort((a, b) => (b.latent + b.real) - (a.latent + a.real));
  /* exposition */
  const zones = {}; lines.filter(x => x.live).forEach(x => { const z = ZONE_DB[x.h.sym] || { 'Non classé': 1 }; Object.entries(z).forEach(([n, w]) => { zones[n] = (zones[n] || 0) + x.ve * w; }); });
  const cur = {}; lines.filter(x => x.live).forEach(x => { const z = ZONE_DB[x.h.sym]; const n = z ? (z['États-Unis'] >= .5 ? 'Dollar (sous-jacent)' : 'Euro') : (S.invest.cache[x.h.sym] || {}).cur === 'USD' ? 'Dollar (sous-jacent)' : 'Euro'; cur[n] = (cur[n] || 0) + x.ve; });
  const top = lines.filter(x => x.live).sort((a, b) => b.ve - a.ve)[0];
  /* risque : rendement pondéré par le temps, sans l'effet des versements */
  const d = loadPf('1y');
  let risk = '';
  const RK = d && d.pts ? E.pfRisk(d.pts, E.toDay) : null;
  if (RK) {
    const { idx, vol, dd, ddT, best, worst, twr, per } = RK;
    risk = `<section><h2>Performance et risque, 1 an</h2><div class="mut" style="font-size:12.5px;margin-top:-6px">Rendement pondéré par le temps : vos versements ne comptent pas comme un gain.</div>
${scrubChart('tw', idx.map(p => ({ t: p.t, v: p.v })), { H: 130, unit: 'base 100', label: 'Rendement pondéré par le temps' })}
<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px">${[['Rendement sur 1 an', pc(twr), tone(twr), 'hors versements'], ['Volatilité', num(vol, 1) + ' %', '', 'annualisée'], ['Pire baisse', pc(dd * 100), 'down', ddT ? 'creux le ' + dm(ddT) : ''], [per === 'semaine' ? 'Meilleure semaine' : 'Meilleur jour', pc(best.r * 100, 2), 'up', dm(best.t) + ' · pire ' + pc(worst.r * 100, 2) + ' le ' + dm(worst.t)]].map(([l, v, cl, sub]) => `<div style="border:1.5px solid #E3E4E8;border-radius:14px;padding:10px 12px"><div class="mut" style="font-size:12px">${l}</div><div class="num ${cl}" style="font-size:24px">${v}</div><div class="mut" style="font-size:12px">${sub}</div></div>`).join('')}</div></section>`;
  } else risk = `<section><h2>Performance et risque, 1 an</h2><div class="mut">${d && d.busy ? 'Chargement des cours…' : BR ? 'Pas assez d\'historique.' : 'Se calcule dans l\'app Android.'}</div></section>`;
  /* habitudes */
  const buys = []; H.forEach(({ h }) => (h.orders || []).forEach(o => { if (o.i && o.side === 'buy') { const q = S.invest.cache[h.sym], cu = h.unlisted ? h.unlisted.cur : q && q.cur, k = h.pruCur === 'EUR' || !cu || cu === 'EUR' ? 1 : o.fx || fx(cu) || 1; buys.push({ t: o.i, a: o.qty * o.price * k, f: (o.fees || 0) * k }); } }));
  const months = new Set(buys.map(b => E.mkey(b.t))); let streak = 0; for (let m = E.mkey(t); months.has(m) || (m === E.mkey(t) && streak === 0 && months.has(m - 1)); m--) { if (months.has(m)) streak++; else if (m !== E.mkey(t)) break; }
  const med = buys.length ? buys.map(b => b.a).sort((a, b) => a - b)[Math.floor(buys.length / 2)] : 0, small = buys.filter(b => b.a < 200), big = buys.filter(b => b.a >= 200);
  const rate = L => { const a = L.reduce((s, b) => s + b.a, 0); return a ? L.reduce((s, b) => s + b.f, 0) / a * 100 : null; };
  const span12 = buys.filter(b => b.t > t - 365), perMonth = span12.reduce((s, b) => s + b.a + b.f, 0) / 12;
  /* fiscalité de l'année */
  const y = YEAR(), fisc = {}; H.forEach(({ h }) => { const P = E.position(h, t), Py = E.position(Object.assign({}, h, { orders: (h.orders || []).filter(o => E.parts(o.i).y < y) }), t), rv = (P.realE != null ? P.realE : P.real) - (Py.realE != null ? Py.realE : Py.real); if (rv) { const e = envName(envOf(h)) || 'Sans compte'; fisc[e] = (fisc[e] || 0) + rv; } });
  /* projection */
  const proj = (yrs, rr) => { let v = all.val; for (let m = 0; m < yrs * 12; m++) v = v * Math.pow(1 + rr, 1 / 12) + perMonth; return v; };
  const card = (l, v, sub, cl) => `<div style="border:1.5px solid #E3E4E8;border-radius:14px;padding:10px 12px;min-width:0"><div class="mut" style="font-size:12px">${l}</div><div class="num ${cl || ''}" style="font-size:26px;line-height:1.15">${v}</div><div class="mut" style="font-size:12px;line-height:1.3">${sub}</div></div>`;
  const bar = (obj, cols) => { const T0 = Object.values(obj).reduce((s, v) => s + v, 0) || 1, E2 = Object.entries(obj).sort((a, b) => b[1] - a[1]); return `<div style="display:flex;height:14px;border-radius:7px;overflow:hidden;gap:2px">${E2.map(([n, v]) => `<span style="flex:${v};background:${cols[n] || '#9A9CA3'}"></span>`).join('')}</div><div style="display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:8px;font-size:12.5px">${E2.map(([n, v]) => `<span><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${cols[n] || '#9A9CA3'};margin-right:5px"></span>${esc(n)} ${num(v / T0 * 100, 0)} %</span>`).join('')}</div>`; };
  return `<main class="page"><div style="display:flex;justify-content:space-between"><button class="link" data-a="closeStats">‹ Bourse</button><button class="link" data-a="exportAi">Exporter pour une IA</button></div><h1 style="margin:0">En chiffres</h1>
<section><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
${card('Rendement annuel (TRI)', r == null ? '–' : pc(r * 100), r == null ? 'pas assez d\'ordres datés' : span < 365 ? 'annualisé, sur ' + Math.round(span / 30) + ' mois : à prendre avec recul' : 'annualisé, versements compris', r == null ? '' : tone(r))}
${card('Gain total', sgn(gainTot), 'latent et réalisé, frais déduits', tone(gainTot))}
</div><div class="mut" style="font-size:12px;margin-top:6px">Le TRI tient compte de la date de chaque versement : c'est le taux d'un livret qui aurait donné le même résultat.</div></section>
${investStats(true)}
${risk}
<section><h2>Par ligne</h2><div class="mut" style="font-size:12.5px;margin-top:-6px">Classées par gain, avec leur part dans le résultat total.</div>
${sorted.map(x => { const g = x.latent + x.real, share = gl ? g / Math.abs(gl) * 100 : 0, w = tot ? x.ve / tot * 100 : 0; return `<button class="row" data-a="openDetail" data-v="${x.k}" style="min-height:58px;flex-wrap:wrap"><span class="grow">${esc(shortName(x.h))}<span class="sub">${x.live ? 'poids ' + num(w, 0) + ' %' : 'soldé'}${x.r != null ? ' · TRI ' + pc(x.r * 100) : ''}${x.first ? ' · depuis ' + MOIS_C[E.parts(x.first).m] + ' ' + String(E.parts(x.first).y).slice(2) : ''}</span></span><span style="text-align:right"><strong class="${tone(g)}">${sgn(g)}</strong><span class="sub">${num(share, 0)} % du résultat</span></span><span style="flex-basis:100%;height:4px;border-radius:2px;background:#E3E4E8;overflow:hidden;margin-top:4px"><span style="display:block;height:4px;width:${Math.min(100, Math.abs(share)).toFixed(0)}%;background:${g >= 0 ? '#0F7A36' : '#C8261B'}"></span></span></button>`; }).join('')}</section>
<section><h2>Exposition</h2><div class="mut" style="font-size:12.5px;margin-top:-6px">Estimée d'après l'indice de chaque ETF.</div>${bar(zones, ZCOL)}
<div style="margin-top:12px">${bar(cur, { 'Euro': '#0F7A36', 'Dollar (sous-jacent)': '#2236D9' })}</div>
${top ? `<div class="mut" style="font-size:12.5px;margin-top:8px">Plus grosse ligne : ${esc(shortName(top.h))}, ${num(top.ve / tot * 100, 0)} % du portefeuille${top.ve / tot > .5 ? ' : une ligne pèse plus de la moitié.' : '.'}</div>` : ''}</section>
<section><h2>Habitudes</h2><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
${card('Série en cours', streak + ' mois', 'avec au moins un achat')}${card('Rythme', fmt(c(perMonth)), 'investis par mois, sur 12 mois')}
${card('Ordre médian', fmt(c(med)), buys.length + ' achats au total')}${card('Frais selon la taille', small.length && big.length ? num(rate(small), 2) + ' % · ' + num(rate(big), 2) + ' %' : rate(buys) != null ? num(rate(buys), 2) + ' %' : '–', small.length && big.length ? 'ordres sous 200 € · au-dessus' : 'de frais par ordre')}
</div>${small.length && big.length && rate(small) > rate(big) * 1.3 ? '<div class="mut" style="font-size:12.5px;margin-top:6px">Vos petits ordres coûtent proportionnellement plus cher : regrouper vos achats réduirait les frais.</div>' : ''}</section>
<section><h2>Fiscalité ${y}</h2>${Object.keys(fisc).length ? Object.entries(fisc).map(([e, v]) => `<div class="row" style="min-height:44px"><span class="grow">${esc(e)}<span class="sub">${e === 'PEA' ? 'rien à déclarer tant que vous ne retirez pas' : e === 'Compte-titres' ? 'plus-values à déclarer au printemps ' + (y + 1) : 'selon l\'enveloppe'}</span></span><strong class="${tone(v)}">${sgn(v)}</strong></div>`).join('') : '<div class="mut">Aucune vente cette année.</div>'}
<div class="mut" style="font-size:12px">Une moins-value sur compte-titres s'impute sur les plus-values des 10 années suivantes.</div></section>
<section><h2>Projection</h2><div class="mut" style="font-size:12.5px;margin-top:-6px">En continuant à ${fmt(c(perMonth))} par mois. Hypothèses, pas des promesses.</div>
${[[10, 'Dans 10 ans'], [20, 'Dans 20 ans']].map(([n, l]) => `<div class="row" style="min-height:48px"><span class="grow">${l}<span class="sub">versé ${fmt(c(all.val + perMonth * 12 * n))}</span></span><span style="text-align:right"><strong>${fmt(c(proj(n, .05)))}</strong><span class="sub">à 5 %/an · ${fmt(c(proj(n, .03)))} à 3 % · ${fmt(c(proj(n, .07)))} à 7 %</span></span></div>`).join('')}</section>
<div class="mut" style="font-size:12px">Hors assurance vie, rangée dans Épargne. Cours Yahoo Finance, différés.</div></main>`;
}
/* Sélecteur de titres : tous les titres connus, y compris soldés, regroupés par compte, avec filtre instantané */
function titlePicker(act) {
  const H = S.invest.holdings, C = S.invest.cache; if (!H.length) return '<div class="mut">Aucun titre pour l\'instant.</div>';
  const R = H.map((h, k) => ({ h, k, q: E.position(h, T()).qty, e: envOf(h) })), held = R.filter(r => r.q > 0).sort((a, b) => ENVS.indexOf(a.e) - ENVS.indexOf(b.e) || String(a.h.bank || '').localeCompare(b.h.bank || '') || String(a.h.name).localeCompare(b.h.name)), gone = R.filter(r => !(r.q > 0));
  const row = r => { const c = C[r.h.sym], col = ENVCOL[r.e] || '#9A9CA3', key = norm([r.h.name, r.h.sym, envName(r.e), r.h.bank].join(' '));
    return `<button class="tl-row" data-a="${act}" data-v="${r.k}" data-tl="${esc(key)}" style="display:flex;align-items:center;gap:10px;width:100%;text-align:left;background:#fff;border:1.5px solid #E3E4E8;border-radius:14px;padding:10px 12px 10px 0;margin-top:6px;font:inherit;color:inherit;overflow:hidden;${r.q > 0 ? '' : 'opacity:.7'}">
<span style="align-self:stretch;width:5px;background:${r.q > 0 ? col : `repeating-linear-gradient(180deg,${col} 0 4px,transparent 4px 7px)`};border-radius:0 3px 3px 0;flex:none"></span>
<span style="width:34px;height:34px;border-radius:10px;background:${col}1A;color:${col};display:grid;place-items:center;font:800 11px Archivo,sans-serif;flex:none;letter-spacing:-.02em">${esc(/^(X:|0P)/.test(r.h.sym) ? String(r.h.name || '?').split(/\s+/).filter(w => /^[A-Za-zÀ-ÿ0-9]/.test(w) && !/^\(/.test(w)).slice(0, 3).map(w => w[0]).join('').toUpperCase() : r.h.sym.split('.')[0].slice(0, 5).toUpperCase())}</span>
<span class="grow" style="min-width:0"><span style="display:block;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(shortName(r.h))}</span><span class="sub">${esc(envName(r.e) || 'Sans compte')}${r.h.bank ? ' · ' + esc(r.h.bank) : ''}</span></span>
<span style="text-align:right;flex:none">${r.q > 0 ? `<strong>${num(r.q, r.q % 1 ? 3 : 0)}</strong><span class="sub">${c && c.price ? num(c.price) + ' ' + esc(c.cur || '') : 'parts'}</span>` : '<span class="sub">soldé</span>'}</span></button>`; };
  let last = '', out = '';
  held.forEach(r => { const g = envKey(r.e, r.h.bank); if (g !== last) { out += `<div class="tl-h mut" style="margin-top:12px;font-size:12px;text-transform:uppercase;letter-spacing:.06em">${esc(envName(r.e) || 'Sans compte')}${r.h.bank ? ' · ' + esc(r.h.bank) : ''}</div>`; last = g; } out += row(r); });
  if (gone.length) out += `<div class="tl-h mut" style="margin-top:14px;font-size:12px;text-transform:uppercase;letter-spacing:.06em">Déjà détenus</div>` + gone.map(row).join('');
  return `${H.length > 5 ? `<input id="tl-q" class="in" data-in="tlq" placeholder="Filtrer : nom, symbole, compte" style="text-align:left" aria-label="Filtrer les titres">` : ''}<div id="tl-list">${out}</div><div id="tl-none" class="mut" style="display:none;margin-top:8px">Aucun titre ne correspond.</div>`;
}
function tlFilter(q) { const n = norm(q); let any = false; document.querySelectorAll('#tl-list .tl-row').forEach(b => { const ok = !n || b.getAttribute('data-tl').includes(n); b.style.display = ok ? '' : 'none'; if (ok) any = true; }); document.querySelectorAll('#tl-list .tl-h').forEach(h => { h.style.display = n ? 'none' : ''; }); const z = document.getElementById('tl-none'); if (z) z.style.display = any ? 'none' : ''; }
function acctField(f) {
  const L = accountsList(), cur = envKey(f.env || '', (f.bank || '').trim()), known = L.some(a => a.k === cur), other = f.acctOther || !L.length || (!known && (f.env || f.bank));
  const envChips = `<div class="mut">Enveloppe</div><div style="display:flex;flex-wrap:wrap;gap:6px">${ENVS.map(k => `<button class="btn" style="min-height:32px;font-size:12px;padding:0 10px;${f.env === k ? `background:${ENVCOL[k]};border-color:${ENVCOL[k]};color:#fff` : ''}" data-a="formSet" data-k="env" data-v="${k}" aria-pressed="${f.env === k}">${k}</button>`).join('')}</div>`;
  return `<div class="mut">Compte</div><div style="display:flex;flex-direction:column;gap:6px">${L.map(a => `<button class="row" data-a="pickAcct" data-v="${esc(a.k)}" aria-pressed="${!other && a.k === cur}" style="min-height:48px;border:1.5px solid ${!other && a.k === cur ? ENVCOL[a.env] || '#101114' : '#E3E4E8'};border-radius:12px;padding:0 10px;gap:10px;${!other && a.k === cur ? `box-shadow:inset 4px 0 0 ${ENVCOL[a.env] || '#101114'}` : ''}">${bankBadge(a.bank, 24)}<span class="grow"><strong>${esc(envName(a.env))}</strong>${a.bank ? `<span class="mut"> · ${esc(a.bank)}</span>` : ''}</span>${!other && a.k === cur ? '<span aria-hidden="true">✓</span>' : ''}</button>`).join('')}
<button class="row" data-a="pickAcct" data-v="" style="min-height:44px;border:1.5px dashed ${other ? '#101114' : '#D9DBE1'};border-radius:12px;padding:0 10px"><span class="grow">Autre compte</span></button></div>${other ? envChips + bankField('Banque ou courtier', 'bank') : ''}`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  closeStats: () => { ui.view = null; window.scrollTo(0, 0); },
  openStats: () => { ui.view = 'stats'; ui.tab = 'invest'; ui.sheet = null; window.scrollTo(0, 0); }
});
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
/* Bourse · comptes (enveloppe + banque) : liste, rattachement des lignes, espèces, versements nets, fiche d'un compte.
   Dépend de : lignes, virements (invFlow, depOf), graphe du portefeuille (loadPf). */
/* Fiche d'un compte : valeur, courbe, règles de l'enveloppe, lignes */
function acctSheet() {
  const a = (S.invest.accounts || []).find(x => x.id === ui.acc); if (!a) { ui.sheet = null; return ''; }
  const H = S.invest.holdings, R = H.map((h, k) => ({ h, k })).filter(x => x.h.acc === a.id), live = R.filter(x => E.position(x.h, T()).qty > 0);
  let v = 0, c = 0, ok = true; live.forEach(({ h }) => { const L = lineEur(h, S.invest.cache[h.sym]); if (!L) { ok = false; return; } v += L.ve; if (L.ce != null) c += L.ce; }); const cs = acctCash(a); v += cs; if (c) c += cs;
  const col = ENVCOL[a.env] || '#9A9CA3', g = v - c, rg = ui.pfRange || '6mo', d = loadPf(rg);
  let chart = '';
  if (d && d.pts && d.pts.length > 1) { let P = d.pts.map(q => ({ t: E.toDay(q[0]), v: (q[5] || {})[a.id] || 0, b: (q[6] || {})[a.id] })); const k0 = P.findIndex(q => q.v > 0); if (k0 >= 0) P = P.slice(k0); if (P.length > 1) chart = scrubChart('ac', P, { H: 140, label: S.settings.pfPct ? 'Gain du compte en pourcentage' : 'Évolution du compte', rel: !!S.settings.pfPct }); }
  const W = { env: a.env, open: a.open ? E.iso(a.open) : '', dep: a.dep ? plain(a.dep) : '', depY: a.depY ? plain(a.depY) : '', retire: a.retire ? String(a.retire) : '', abroad: a.abroad, step: 'done', net: netDep(a.id) };
  return head(esc(envName(a.env))) + `<div class="mut" style="display:flex;align-items:center;gap:8px;margin-top:-4px">${bankBadge(a.bank, 24)}${esc(a.bank || 'Banque non renseignée')}</div>
<div style="height:4px;background:${col};border-radius:2px"></div>
<div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap"><span class="num" style="font-size:44px">${money(Math.round(v * 100))}</span>${c ? `<span class="${tone(g)}">${g >= 0 ? '+' : '−'}${fmt(Math.abs(Math.round(g * 100)))} · ${num(g / (c - cs) * 100, 1)} %</span>` : ''}</div>
${!ok ? '<div class="mut" style="font-size:12px">Certains cours ne sont pas chargés.</div>' : ''}
<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><div class="segs" style="border:0">${[['1mo', '1M'], ['6mo', '6M'], ['ytd', 'YTD'], ['1y', '1A'], ['5y', '5A']].map(([k, l]) => `<button class="seg${rg === k ? ' on' : ''}" data-a="pfRange" data-v="${k}" style="padding:0 8px">${l}</button>`).join('')}</div>${unitPill('pfPct', !!S.settings.pfPct, 'Courbes de la Bourse en pourcentage')}</div>${chart || (d && d.busy ? '<div class="mut" style="height:140px">Chargement…</div>' : '')}
<label class="row" style="min-height:52px;gap:10px" for="cash-${esc(a.id)}"><span class="grow">Espèces<span class="sub">${a.cash != null ? 'saisies le ' + dm(a.cashI) + ', ajustées des ordres passés depuis' : a.dep ? 'estimées : versements moins achats nets' : 'non suivies'}</span></span><input id="cash-${esc(a.id)}" class="in" style="max-width:110px;text-align:right" inputmode="decimal" placeholder="${cs ? num(cs) : '0,00'}" value="${a.cash != null ? num(cs) : ''}" data-ch="acctCash:${esc(a.id)}"><span class="mut">€</span></label>
${a.env !== 'Autre' ? `<div style="margin-top:6px">${bgFacts(W)}</div>` : ''}${moveJournal('i:' + a.id, 4) || `<button class="link" data-a="moveNew" data-dir="to" data-v="i:${esc(a.id)}" style="align-self:flex-start">Verser sur ce compte</button>`}
<h2 style="margin:8px 0 0">Lignes</h2><div>${live.length ? live.map(({ h, k }) => { const L = lineEur(h, S.invest.cache[h.sym]); return `<button class="row" data-a="openDetail" data-v="${k}"><span class="grow">${esc(shortName(h))}<span class="sub">${isUnlisted(h) ? 'non coté' : esc(h.sym)} · ${num(E.position(h, T()).qty, h.qty % 1 ? 3 : 0)} parts</span></span><span style="text-align:right"><strong>${L ? money(Math.round(L.ve * 100)) : '–'}</strong>${L && L.ge != null ? `<span class="sub ${tone(L.ge)}">${L.ge >= 0 ? '+' : '−'}${fmt(Math.abs(Math.round(L.ge * 100)))}</span>` : ''}</span></button>`; }).join('') : '<div class="mut">Aucune ligne pour l\'instant.</div>'}</div>
<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn pri" data-a="envAdd" data-v="${esc(a.env)}" data-k="${esc(a.bank || '')}">Ajouter une ligne</button>${live.length ? '<button class="btn" data-a="newOrder" data-v="">Passer un ordre</button>' : ''}<button class="btn" data-a="bgEdit" data-v="${esc(a.env)}" data-k="${esc(a.bank || '')}">Modifier</button>${R.length ? '' : '<button class="btn danger" data-a="delAcct">Supprimer</button>'}</div>`;
}
const envKey = (e, b) => e + '|' + (b || '');
/* Tous les comptes connus : guides, lignes existantes, contrats d'assurance vie */
function accountsList() {
  const ks = new Set((S.invest.accounts || []).map(a => envKey(a.env, a.bank)));
  S.invest.holdings.forEach(h => { const e = envOf(h); if (e) ks.add(envKey(e, h.bank)); });
  (S.savings || []).filter(a => a.type === 'av').forEach(a => ks.add(envKey('Assurance vie', a.bank)));
  return [...ks].map(k => { const [env, bank] = k.split('|'); return { k, env, bank }; }).sort((a, b) => ENVS.indexOf(a.env) - ENVS.indexOf(b.env) || a.bank.localeCompare(b.bank));
}
const envMeta = (e, b) => (S.invest.accounts || []).find(a => a.env === e && (a.bank || '') === (b || '')) || null;
/* Les comptes existent par eux-mêmes : chaque ligne pointe vers son compte (acc), et le compte donne l'enveloppe et la banque.
   Renommer la banque d'un compte renomme donc toutes ses lignes. */
function syncAccounts(st) {
  if (!st || !st.invest) return; const I = st.invest, A = I.accounts = I.accounts || [];
  Object.entries(I.envs || {}).forEach(([k, m]) => { const [env, bank] = k.split('|'); if (!A.some(a => a.env === env && (a.bank || '') === bank)) A.push(Object.assign({ id: 'a' + Date.now().toString(36) + A.length, env, bank }, m)); });
  delete I.envs;
  I.holdings.forEach(h => {
    let a = h.acc && A.find(x => x.id === h.acc);
    if (a) { h.env = a.env; h.bank = a.bank || ''; return; }
    const e = envOf(h); if (!e) { delete h.acc; return; }
    a = A.find(x => x.env === e && (x.bank || '') === (h.bank || ''));
    if (!a) { a = { id: 'a' + Date.now().toString(36) + A.length, env: e, bank: h.bank || '' }; A.push(a); }
    h.acc = a.id;
  });
}
/* Espèces sur un compte-titres ou un PEA (en euros) : montant saisi à une date, ajusté des ordres passés depuis ; sinon versements déclarés moins achats nets */
function acctCash(a) {
  if (!a || a.env === 'Assurance vie') return 0; let c = null;
  if (a.cash != null) { const since = S.invest.holdings.filter(h => h.acc === a.id).reduce((t, h) => t + (h.orders || []).filter(o => o.i > (a.cashI || 0)).reduce((x, o) => x + (o.side === 'buy' ? o.qty * o.price + (o.fees || 0) : -(o.qty * o.price - (o.fees || 0))) * ordK(h, o), 0), 0); c = a.cash / 100 - since + invFlow(a.id, a.cashI || 0); }
  else { const dep = depOf(a); if (dep) c = dep / 100 - netDep(a.id); }
  return c != null && c >= 0.5 ? Math.round(c * 100) / 100 : 0;
}
const cashOfEnv = (e, b) => acctCash((S.invest.accounts || []).find(a => a.env === e && (a.bank || '') === (b || '')));
const cashAll = () => (S.invest.accounts || []).reduce((t, a) => t + acctCash(a), 0);
const netDep = accId => S.invest.holdings.filter(h => h.acc === accId).reduce((t, h) => t + (h.orders || []).reduce((x, o) => x + (o.side === 'buy' ? o.qty * o.price + (o.fees || 0) : -(o.qty * o.price - (o.fees || 0))) * ordK(h, o), 0), 0);
/* actions de cet écran (data-a) */
Object.assign(A, {
  openAcct: v => { const a = (S.invest.accounts || []).find(x => x.id === v); if (a && a.env === 'Assurance vie') { const k = (S.savings || []).findIndex(x => x.type === 'av' && (x.bank || '') === (a.bank || '')); if (k >= 0) { ui.sk = k; ui.sheet = 'sdetail'; return; } } ui.acc = v; ui.sheet = 'acct'; },
  delAcct: () => { const n = E.copy(S); n.invest.accounts = (n.invest.accounts || []).filter(a => a.id !== ui.acc); commit(n, 'Compte supprimé'); },
  pickAcct: v => { const f = ui.form; if (!v) { f.acctOther = true; return; } const [e, b] = v.split('|'); f.env = e; f.bank = b; f.acctOther = false; },
  envAdd: (v, el) => { ui.preEnv = { env: v, bank: el.dataset.k || '' }; ui.form = Object.assign(nf(), ui.preEnv); ui.search = { q: '', results: [], busy: false, error: '' }; ui.sheet = 'holding'; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  'acctCash:': (el, k) => { const a = (S.invest.accounts || []).find(x => x.id === k.slice(9)); if (a) { const raw = el.value.trim(); if (!raw) { delete a.cash; delete a.cashI; } else { a.cash = parse(raw) || 0; a.cashI = T(); } save(); } return render(); }
});
/* Bourse · guide par enveloppe (PEA, compte-titres, PER) : création et modification d'un compte, règles de l'enveloppe.
   Dépend de : comptes (bourse/comptes.js), banques. */
/* ---------- Bourse : un guide par enveloppe (PEA, compte-titres, PER) ----------
   Les infos de l'enveloppe vivent dans S.invest.envs["PEA|Boursorama"] : ouverture, versements, retraite, courtier étranger. */
const BG = {
  'PEA': { col: '#E0A100', brokers: ['Boursorama', 'Bourse Direct', 'Fortuneo', 'Trade Republic', 'Saxo', 'Crédit Agricole', 'BNP Paribas', 'Société Générale'], intro: 'Actions et ETF européens, gains sans impôt sur le revenu après 5 ans.' },
  'Compte-titres': { col: '#0E8A9A', brokers: ['Trade Republic', 'Degiro', 'Saxo', 'Interactive Brokers', 'Bourse Direct', 'Boursorama', 'Fortuneo'], intro: 'Tout le monde entier, sans plafond, imposé chaque année.' },
  'PER': { col: '#C2428A', brokers: ['Linxea', 'Yomoni', 'Nalo', 'Ramify', 'Boursorama', 'Crédit Agricole', 'BNP Paribas', 'Société Générale'], intro: 'Épargne retraite : versements déductibles, argent bloqué jusqu\'à la retraite.' }
};
const ABROAD = ['Trade Republic', 'Degiro', 'Saxo', 'Interactive Brokers'];
const PEA_CAP = 15000000;
function openBg(env, bank) {
  if (env === 'Assurance vie') { const k = (S.savings || []).findIndex(a => a.type === 'av' && (!bank || a.bank === bank)); openAv(k >= 0 ? k : null); return; }
  const m = env ? envMeta(env, bank) : null;
  ui.bg = { net: m ? netDep(m.id) : 0, accId: m ? m.id : null, step: env ? 'who' : 'kind', env: env || '', bank: bank || '', old: env ? envKey(env, bank) : null, open: m && m.open ? E.iso(m.open) : E.iso(T()), dep: m && m.dep ? plain(m.dep) : '', depY: m && m.depY ? plain(m.depY) : '', retire: m && m.retire ? String(m.retire) : '', abroad: m ? !!m.abroad : null, attach: true, fee: m && m.fee ? plain(m.fee) : '' };
  ui.sheet = null;
}
function bgFacts(W) {
  const od = W.open ? E.toDay(W.open) : T(), dep = Math.max(parse(W.dep || '') || 0, Math.round((W.net || 0) * 100));
  if (W.env === 'PEA') { const p = Math.min(1, dep / PEA_CAP);
    return `${envClock(od, 5, W.step !== 'done', 'Plan de plus de 5 ans.', 'Plus de 5 ans le', ' Ensuite, vos gains sortent sans impôt sur le revenu, seuls les prélèvements sociaux restent dus, et un retrait ne ferme plus le plan.', ' Vos gains sortent sans impôt sur le revenu (seuls les prélèvements sociaux restent dus), et un retrait ne ferme pas le plan.')}
${dep ? `<div style="margin-top:16px"><div style="display:flex;justify-content:space-between;font-size:13px"><span>Versé ${fmt(dep)}</span><span class="mut">plafond 150 000 €</span></div><div style="height:12px;border-radius:6px;background:#E3E4E8;margin-top:6px;overflow:hidden"><span style="display:block;height:100%;width:${(p * 100).toFixed(1)}%;background:repeating-linear-gradient(90deg,#E0A100 0 10px,#C98C00 10px 12px)"></span></div><div class="mut" style="font-size:12.5px;margin-top:4px">Encore ${fmt(Math.max(0, PEA_CAP - dep))} de versements possibles. Les gains, eux, n'ont pas de plafond.</div></div>` : ''}`; }
  if (W.env === 'PER') { const ry = Number(W.retire) || 0, left = ry ? ry - YEAR() : 0;
    return `${ry ? `<div style="display:flex;align-items:baseline;gap:10px"><span class="num" style="font-size:${W.step === 'done' ? 30 : 56}px;line-height:1">${Math.max(0, left)}</span><span>an${left > 1 ? 's' : ''} avant la retraite, en ${ry}</span></div><div style="display:flex;gap:3px;margin:10px 0 2px">${[...Array(Math.min(45, Math.max(1, left)))].map(() => '<span style="flex:1;height:18px;border-radius:2px;background:#C2428A;opacity:.85"></span>').join('')}</div><div class="mut" style="font-size:12px">un trait par année encore bloquée</div>` : ''}
<div style="font-size:14px;line-height:1.45;margin-top:10px">Versements déduits de votre revenu imposable, dans la limite d'environ 10 % de vos revenus professionnels. Argent bloqué jusqu'à la retraite, sauf achat de la résidence principale et accidents de la vie. Sortie en capital, en rente ou les deux.</div>
${parse(W.depY || '') > 0 ? `<div class="row" style="min-height:44px"><span class="grow">Versé en ${YEAR()}<span class="sub">à reporter sur la déclaration de revenus au printemps</span></span><strong>${fmt(parse(W.depY))}</strong></div>` : ''}`; }
  return `<div style="font-size:14px;line-height:1.45">Dividendes et plus-values imposés au prélèvement forfaitaire unique, l'année où vous les touchez. Une moins-value s'impute sur les plus-values des 10 années suivantes.</div>
${W.abroad ? `<div class="warn" style="margin-top:10px">Courtier étranger : vérifiez qu'il fournit un imprimé fiscal (IFU) français. Sinon, déclarez le compte chaque année (formulaire 3916) et vos dividendes et plus-values vous-même.</div>` : `<div class="mut" style="margin-top:10px;font-size:13px">Courtier français : il envoie l'IFU et votre déclaration est préremplie.</div>`}`;
}
function bgHTML() {
  const W = ui.bg; if (!W) return '';
  const steps = W.env === 'Compte-titres' ? ['kind', 'who', 'open', 'done'] : ['kind', 'who', 'open', 'money', 'done'], si = steps.indexOf(W.step), G = BG[W.env] || {}, col = G.col || '#101114';
  const rail = `<div class="wz-rail" aria-hidden="true">${steps.map((_, n) => `<span class="${n === si ? 'cur' : n < si ? 'ok' : ''}"></span>`).join('')}</div>`;
  const foot = (next, label) => `<div class="wz-foot" style="display:flex;gap:8px">${si ? '<button class="btn" data-a="bgPrev" style="min-width:48px" aria-label="Précédent">‹</button>' : ''}<button class="btn pri" style="flex:1" data-a="${next}">${label || 'Suivant'}</button></div>`;
  const tag = `<i style="display:inline-block;width:14px;height:14px;border-radius:3px;background:${col};margin-right:8px"></i>`;
  let body = '';
  if (W.step === 'kind') body = `${rail}<h1 style="margin:16px 0 6px">Quel compte ?</h1><p class="mut" style="margin:0 0 12px;font-size:14.5px">Chaque enveloppe a ses règles. Le guide les applique pour vous.</p>
<div style="display:flex;flex-direction:column;gap:8px">${[...Object.keys(BG), 'Assurance vie'].map(e => `<button class="wz-opt${W.env === e ? ' on' : ''}" data-a="bgKind" data-v="${e}" style="border-left:6px solid ${ENVCOL[e]}"><span>${esc(envName(e))}</span><span class="mut" style="font:400 13px Archivo,sans-serif">${e === 'Assurance vie' ? 'Fonds € garanti et unités de compte, fiscalité douce après 8 ans.' : BG[e].intro}</span></button>`).join('')}</div>`;
  else if (W.step === 'who') body = `${rail}<h1 style="margin:16px 0 6px">${tag}${esc(envName(W.env))}</h1><h2>Chez qui ?</h2><div class="wz-opts">${G.brokers.map(b => `<button class="wz-opt${W.bank === b ? ' on' : ''}" data-a="bgSet" data-k="bank" data-v="${esc(b)}" style="flex-direction:row;align-items:center;gap:10px">${bankBadge(b, 26)}<span>${esc(b)}</span></button>`).join('')}</div>
<label class="lab" for="bg-bank" style="margin-top:10px">Autre<input id="bg-bank" class="in" value="${G.brokers.includes(W.bank) ? '' : esc(W.bank)}" data-in="bg" data-v="bank" placeholder="banque ou courtier"></label>${foot('bgNext')}`;
  else if (W.step === 'open') body = `${rail}<h1 style="margin:16px 0 6px">${tag}Ouvert le</h1><p class="mut" style="margin:0 0 12px;font-size:14.5px">${W.env === 'PEA' ? 'La date du premier versement : elle lance le compte à rebours des 5 ans.' : W.env === 'PER' ? 'Sur votre relevé ou votre contrat.' : 'À peu près suffit.'}</p>
<input id="bg-open" class="in" type="date" max="${E.iso(T())}" value="${esc(W.open)}" data-ch="bgOpen" style="text-align:left;font-size:18px">
${W.env === 'PER' ? `<label class="row" style="min-height:52px;gap:10px;margin-top:10px"><span class="grow">Retraite prévue en</span><input id="bg-ret" class="in" inputmode="numeric" placeholder="${YEAR() + 35}" value="${esc(W.retire)}" data-ch="bgRetire" style="flex:0 0 90px"></label>` : ''}
<label class="row" style="min-height:52px;gap:10px;margin-top:10px"><span class="grow">Frais de tenue de compte<span class="sub">par an, droits de garde compris (0 chez beaucoup de courtiers en ligne)</span></span><input id="bg-fee" class="in" inputmode="decimal" placeholder="0" value="${esc(W.fee || '')}" data-in="bg" data-v="fee" style="flex:0 0 80px"><span class="mut">€</span></label>
${W.env === 'Compte-titres' ? `<label class="row" style="margin-top:10px"><span class="grow">Courtier à l'étranger<span class="sub">siège hors de France</span></span><input class="sw" type="checkbox" role="switch" data-ch="bgAbroad" ${W.abroad ? 'checked' : ''}></label>` : ''}
<div style="margin-top:22px">${W.env === 'Compte-titres' ? '' : W.env === 'PEA' ? envClock(W.open ? E.toDay(W.open) : T(), 5, true, 'Plan de plus de 5 ans.', 'Plus de 5 ans le', ' Ensuite, gains sans impôt sur le revenu.', ' Gains sans impôt sur le revenu.') : ''}</div>${foot('bgNext')}`;
  else if (W.step === 'money') body = W.env === 'PEA' ? `${rail}<h1 style="margin:16px 0 6px">${tag}Versements</h1><p class="mut" style="margin:0;font-size:14.5px">Le total versé depuis l'ouverture, liquidités comprises. ${W.net > 0 ? `D'après vos ordres : ${fmt(Math.round(W.net * 100))}. Laissez vide si c'est tout.` : 'Il compte pour le plafond de 150 000 €.'}</p>
<label class="amount" for="bg-dep" style="margin-top:18px;flex:none"><input id="bg-dep" inputmode="decimal" placeholder="0,00" value="${esc(W.dep)}" data-in="bg" data-v="dep" style="flex:1;min-width:0;border:0;background:none;font:750 56px Archivo,sans-serif;font-stretch:66%;outline:none;padding:0;color:#101114"><span class="num" style="font-size:28px">€</span></label>${foot('bgNext')}`
    : `${rail}<h1 style="margin:16px 0 6px">${tag}Versé en ${YEAR()}</h1><p class="mut" style="margin:0;font-size:14.5px">Ce que vous avez versé cette année : c'est le montant à déduire de vos revenus.</p>
<label class="amount" for="bg-depy" style="margin-top:18px;flex:none"><input id="bg-depy" inputmode="decimal" placeholder="0,00" value="${esc(W.depY)}" data-in="bg" data-v="depY" style="flex:1;min-width:0;border:0;background:none;font:750 56px Archivo,sans-serif;font-stretch:66%;outline:none;padding:0;color:#101114"><span class="num" style="font-size:28px">€</span></label>${foot('bgNext')}`;
  else { const loose = S.invest.holdings.filter(h => envOf(h) === W.env && !h.bank && !h.avId).length, mine = S.invest.holdings.filter(h => envOf(h) === W.env && (h.bank || '') === W.bank).length;
    body = `${rail}<div style="display:flex;align-items:center;gap:10px;margin-top:16px">${bankBadge(W.bank, 30)}<div><div class="mut" style="font-size:13px">${esc(W.bank)}</div><h1 style="margin:0">${esc(envName(W.env))}</h1></div></div>
<div style="height:4px;background:${col};border-radius:2px;margin:12px 0 16px"></div>${bgFacts(W)}
${loose ? `<label class="row" style="margin-top:10px"><span class="grow">Rattacher ${loose} ligne${loose > 1 ? 's' : ''} ${esc(envName(W.env))} sans courtier<span class="sub">à ${esc(W.bank)}</span></span><input class="sw" type="checkbox" role="switch" data-ch="bgAttach" ${W.attach ? 'checked' : ''}></label>` : ''}
<div class="mut" style="font-size:13px;margin-top:10px">${mine ? `${mine} ligne${mine > 1 ? 's' : ''} déjà dans ce compte.` : 'Ensuite, ajoutez vos ETF et actions : ils seront rangés dans ce compte.'}</div>
<div class="wz-foot" style="display:flex;flex-wrap:wrap;gap:8px"><button class="btn" style="flex:1 1 100%" data-a="bgSave" data-v="add">Enregistrer et ajouter une ligne</button><button class="btn" data-a="bgPrev" style="min-width:48px" aria-label="Précédent">‹</button><button class="btn pri" style="flex:1" data-a="bgSave">Enregistrer</button></div>`; }
  return `<div id="wiz" style="${ui.wizSeen ? 'animation:none' : ''}" role="dialog" aria-modal="true" aria-label="Guide ${esc(envName(W.env) || 'Bourse')}"><div style="display:flex;justify-content:space-between;align-items:center;min-height:40px"><span class="mut" style="font-size:13px">${W.env ? esc(envName(W.env)) : 'Nouveau compte'}</span><button class="link" data-a="bgClose">Fermer</button></div><div class="wz-body">${body}${W.error ? `<div class="warn" style="margin-top:10px">${esc(W.error)}</div>` : ''}</div></div>`;
}
/* Ligne sous l'en-tête d'un compte dans la liste Bourse */
function envSub(e, b) {
  const m = envMeta(e, b); if (!m) return '';
  if (e === 'PEA' && m.open) { const y = (T() - m.open) / 365.25, dp = depOf(m); return y >= 5 ? 'plus de 5 ans' + (dp ? ' · ' + fmt(dp) + ' versés' : '') : '5 ans le ' + dm(E.toDay(E.iso(m.open).replace(/^\d{4}/, x => String(Number(x) + 5)))) + ' ' + (E.parts(m.open).y + 5) + (dp ? ' · ' + fmt(dp) + ' versés sur 150 000 €' : ''); }
  if (e === 'PER' && m.retire) return 'bloqué jusqu\'en ' + m.retire;
  if (e === 'Compte-titres') return m.abroad ? 'courtier étranger · formulaire 3916' : 'IFU fourni';
  return '';
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  bgOpenNew: () => { openBg(null); },
  bgEdit: (v, el) => { openBg(v, el.dataset.k || ''); },
  bgKind: v => { if (v === 'Assurance vie') { ui.bg = null; openAv(null); return; } const W = ui.bg; W.env = v; if (!BG[v].brokers.includes(W.bank)) W.bank = ''; W.step = 'who'; W.error = ''; },
  bgSet: (v, el) => { ui.bg[el.dataset.k] = v; if (el.dataset.k === 'bank' && ui.bg.abroad == null) ui.bg.abroad = ABROAD.includes(v); },
  bgClose: () => { ui.bg = null; },
  bgPrev: () => { const W = ui.bg, st = W.env === 'Compte-titres' ? ['kind', 'who', 'open', 'done'] : ['kind', 'who', 'open', 'money', 'done']; W.error = ''; W.step = st[Math.max(0, st.indexOf(W.step) - 1)]; },
  bgNext: () => {
    const W = ui.bg, st = W.env === 'Compte-titres' ? ['kind', 'who', 'open', 'done'] : ['kind', 'who', 'open', 'money', 'done']; W.error = '';
    if (W.step === 'who') { if (!String(W.bank).trim()) { W.error = 'Choisissez ou tapez le courtier.'; return; } if (W.abroad == null) W.abroad = ABROAD.includes(W.bank.trim()); }
    if (W.step === 'open' && (!W.open || E.toDay(W.open) > T())) { W.error = 'Indiquez une date passée.'; return; }
    if (W.step === 'open' && W.env === 'PER' && W.retire && !(Number(W.retire) > YEAR() - 1 && Number(W.retire) < YEAR() + 60)) { W.error = 'Année de retraite invalide.'; return; }
    if (W.step === 'money' && W.env === 'PEA' && parse(W.dep || '0') > PEA_CAP) { W.error = 'Un PEA est plafonné à 150 000 € de versements.'; return; }
    W.step = st[st.indexOf(W.step) + 1];
  },
  bgSave: v => {
    const W = ui.bg, n = E.copy(S), bank = String(W.bank).trim(), A = n.invest.accounts = n.invest.accounts || [];
    let a = W.accId && A.find(x => x.id === W.accId); if (!a) a = A.find(x => x.env === W.env && (x.bank || '') === bank);
    if (!a) { a = { id: 'a' + Date.now().toString(36) }; A.push(a); }
    Object.assign(a, { env: W.env, bank, open: E.toDay(W.open), dep: W.env === 'PEA' ? parse(W.dep || '') || 0 : 0, depY: W.env === 'PER' ? parse(W.depY || '') || 0 : 0, y: YEAR(), retire: W.env === 'PER' ? Number(W.retire) || 0 : 0, abroad: W.env === 'Compte-titres' ? !!W.abroad : false, fee: parse(W.fee || '') > 0 ? parse(W.fee) : 0 });
    if (W.attach) n.invest.holdings.forEach(h => { if (envOf(h) === W.env && !h.bank && !h.avId) h.acc = a.id; });
    rememberBank(n, bank); ui.bg = null; ui.tab = 'invest';
    commit(n, envName(W.env) + ' enregistré');
    if (v === 'add') { ui.form = Object.assign(nf(), { env: W.env, bank }); ui.preEnv = { env: W.env, bank }; ui.search = { q: '', results: [], busy: false, error: '' }; ui.sheet = 'holding'; }
  }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  bgOpen: (el, k) => { ui.bg.open = el.value; return render(); },
  bgRetire: (el, k) => { ui.bg.retire = el.value.replace(/\D/g, ''); return render(); },
  bgAbroad: (el, k) => { ui.bg.abroad = el.checked; return; },
  bgAttach: (el, k) => { ui.bg.attach = el.checked; return; }
});
/* Bourse · ordres et devises : feuille d'un ordre, montants saisis en devise ou en euros, liste des ordres.
   Dépend de : ecbRate, lignes, règles signées. */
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
    `<div id="rule-warn">${f.id ? '' : ruleWarnHTML()}</div>` + (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') +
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
  return list.map(({ o, h, k }) => `<button class="row" data-a="editOrder" data-v="${k}" data-k="${o.id}" style="min-height:46px"><span class="d">${o.init && !o.i ? '?' : dm(o.i)}</span><span class="grow">${envTag(envOf(h))}${esc(shortName(h))}<span class="sub">${o.side === 'buy' ? 'Achat' : 'Vente'} ${num(o.qty, o.qty % 1 ? 3 : 0)} × ${o.pIn != null ? num(o.pIn) + ' €' : num(o.price) + ' ' + pcurOf(h)}${o.guess ? ' (estimé)' : ''}${o.fees ? ' · frais ' + (o.fIn != null ? num(o.fIn) + ' €' : num(o.fees) + ' ' + pcurOf(h)) : ''}${o.init && !o.i ? ' · date à préciser' : ''}</span></span>${(() => { const tot = o.qty * o.price + (o.side === 'buy' ? 1 : -1) * (o.fees || 0), sg = o.side === 'buy' ? '−' : '+', hid = S.settings.hidden, k = ordK(h, o); return `<span class="${o.side === 'buy' ? 'down' : 'up'}">${sg}${hid ? '••' : num(tot)} ${pcurOf(h)}</span>`; })()}</button>`).join('');
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  allOrders: () => { ui.allOrders = !ui.allOrders; },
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
    h.orders = base.concat(Object.assign({ id: f.id || oid(), i: day, side: f.init ? 'buy' : f.side, qty: q, price, fees, guess, init: f.init || undefined }, pIn != null ? { pIn } : {}, fIn != null ? { fIn } : {}, eur && gross > 0 ? { fx: eur / gross, fxSet: true } : rate ? { fx: rate, fxEcb: 1 } : {})).sort((a, b) => a.i - b.i);
    syncPos(h); ui.pfs = {}; commit(n, (guess ? 'Prix estimé à ' + num(price) + ' ' + curLab(nat) + '. ' : '') + 'Ordre enregistré'); refresh(false); return true;
  },
  curTog: v => { ui.form[v] = ui.form[v] === 'EUR' ? '' : 'EUR'; }
});
/* Patrimoine · paliers (« caps symboliques ») : une notification quand un compte, la Bourse ou le patrimoine passe un palier.
   Dépend de : patriData, lineEur, accInfo.
   Règle : un palier n'est annoncé qu'une fois ; le premier passage enregistre le niveau atteint sans notifier. */
const CAPS = [100, 250, 500, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 7500, 10000, 12500, 15000, 20000, 25000, 30000, 40000, 50000, 60000, 75000, 100000, 125000, 150000, 200000, 250000, 300000, 400000, 500000, 750000, 1000000].map(x => x * 100);
function capValues() {
  const out = {}, D = patriData();
  (S.savings || []).forEach(a => { out['s:' + a.id] = [accInfo(a).label, accInfo(a).v]; });
  const acc = {}; S.invest.holdings.forEach(h => { const L = lineEur(h, S.invest.cache[h.sym]); if (!L) return; const k = envKey(envOf(h), h.bank); acc[k] = (acc[k] || 0) + L.ve; });
  Object.entries(acc).forEach(([k, v]) => { const [e, b] = k.split('|'); out['b:' + k] = [(envName(e) || 'Bourse') + (b ? ' · ' + b : ''), Math.round(v * 100)]; });
  if (D.pea.v) out['bourse'] = ['Votre portefeuille Bourse', D.pea.v];
  out['patri'] = ['Votre patrimoine', D.cpt + D.liv.reduce((t, x) => t + x.v, 0) + D.pea.v + D.col];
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
  if (msg) { const t = `${msg.label} passe ${fmt(msg.c).replace(',00', '')}`, b = 'Nouveau palier franchi.'; ui.flash = t; if (BR && BR.test) try { BR.test(t, b); } catch (e) {} }
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  capsReset: () => { if (!ui.capsArm) { ui.capsArm = true; setTimeout(() => { if (ui.capsArm) { ui.capsArm = false; render(); } }, 4000); return; } ui.capsArm = false; S.caps = {}; checkCaps(); save(); ui.flash = 'Paliers repartis de vos montants actuels'; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  capsOn: (el, k) => { S.settings.caps = el.checked; if (el.checked) S.caps = {}; checkCaps(); save(); return render(); }
});
/* Patrimoine · virements entre comptes (courants, livrets, Bourse) : immédiats ou programmés, avertissements, journal.
   Dépend de : banques, livrets, comptes de Bourse. Le moteur compte les virements programmés côté compte courant (E.ops).
   Règle : un virement n'est jamais une dépense ; immédiat, il s'applique aux soldes saisis ; programmé, il entre dans la projection. */
function addrList() {
  const out = [];
  (S.banks || []).forEach(b => out.push({ a: 'cc:' + b.id, l: b.name, g: isWallet(b) ? 'Cartes prépayées' : 'Comptes courants' }));
  (S.savings || []).forEach(a => out.push({ a: 's:' + a.id, l: (a.name || (E.SAVING_TYPES[a.type] || {}).label || 'Livret') + (a.bank ? ' · ' + a.bank : ''), g: 'Épargne' }));
  (S.invest.accounts || []).filter(x => x.env !== 'Assurance vie').forEach(x => out.push({ a: 'i:' + x.id, l: (envName(x.env) || 'Bourse') + (x.bank ? ' · ' + x.bank : '') + ' (espèces)', g: 'Bourse' }));
  return out;
}
const addrName = a => { const x = addrList().find(y => y.a === a); return x ? x.l.replace(' (espèces)', '') : a === 'cc' ? 'Compte courant' : 'Compte supprimé'; };
const addrOf = d => !d ? '' : d === 'bourse' ? 'bourse' : /^(cc|s|i):/.test(d) ? d : 's:' + d;  /* destination d'une opération : id brut = livret */
/* Flux d'un compte de Bourse (en euros) : mouvements et opérations dirigées vers lui, passés */
function invFlow(accId, since) {
  const key = 'i:' + accId, t = T(), from = since == null ? -1e9 : since; let v = 0;
  (S.moves || []).forEach(m => { if (m.i > t || m.i <= from) return; if (m.to === key) v += m.amount; if (m.from === key) v -= m.amount; });
  E.ops(S, Math.max(from, t - 1200), t, true).forEach(e => { if (e.dest !== key) return; const r = e.rule ? (S.monthly || []).find(x => x.id === e.rule) : null; if (r && r.destFrom && e.i < r.destFrom) return; v += -e.amount; });
  return v / 100;
}
const depOf = a => (a && a.dep || 0) + Math.round(invFlow(a.id) * 100);
/* Avertissements d'un mouvement */
function moveWarn(f) {
  const W = [], m = parse(f.amount || '') || 0, t = T(), from = f.from || '', to = f.to || '', acc = id => (S.invest.accounts || []).find(x => x.id === id), sav = id => (S.savings || []).find(x => x.id === id);
  if (from && from === to) W.push(['err', 'Choisissez deux comptes différents.']);
  if (from.startsWith('i:')) { const a = acc(from.slice(2)); if (a && a.env === 'PEA') { const y = a.open ? (t - a.open) / 365.25 : 0; W.push(y >= 5 ? ['info', 'PEA de plus de 5 ans : retrait possible sans clôture ; les gains ne paient plus d\'impôt sur le revenu, seulement les prélèvements sociaux.'] : ['warn', 'Avant 5 ans, un retrait clôture en principe votre PEA (sauf exceptions : création d\'entreprise, invalidité, licenciement…). Les gains sont alors imposés.']); } if (a && a.env === 'PER') W.push(['warn', 'Un PER est bloqué jusqu\'à la retraite, sauf déblocage anticipé (achat de la résidence principale, accidents de la vie).']); }
  if (from.startsWith('s:')) { const a = sav(from.slice(2)); if (a) { if (a.type === 'av') { const o = a.av && a.av.open || (a.start && a.start.i); if (o && (t - o) / 365.25 < 8) W.push(['warn', 'Assurance vie de moins de 8 ans : les gains compris dans ce retrait sont imposés sans l\'abattement annuel.']); } if (a.type === 'pel') W.push(['warn', 'Un retrait sur un PEL entraîne sa clôture.']); if (a.type === 'cat') W.push(['warn', 'Compte à terme : un retrait avant l\'échéance fait souvent perdre tout ou partie des intérêts.']); if (a.type === 'parts') W.push(['info', 'Parts sociales : remboursées à leur valeur d\'achat, souvent avec un délai.']); if (m) { const x = accInfo(a); if (m > x.v) W.push(['warn', 'Le livret ne contient que ' + money(x.v) + '.']); } } }
  if (to.startsWith('s:') && m) { const a = sav(to.slice(2)); if (a) { const ty = E.SAVING_TYPES[a.type] || {}; if (ty.cap) { const v = E.savingAt(a, Math.max(t, E.toDay(f.date || E.iso(t))), E.savingOps(S, a, YEND() + 400)), room = Math.max(0, ty.cap - v); if (m > room) W.push(['cap', room ? 'Plafond de ' + fmt(ty.cap).replace(',00', '') + ' : seuls ' + money(room) + ' peuvent encore être versés sur ce livret.' : 'Ce livret est plein (plafond de ' + fmt(ty.cap).replace(',00', '') + ', hors intérêts) : le versement serait refusé par la banque.', room]); } } }
  if (to.startsWith('i:') && m) { const a = acc(to.slice(2)); if (a && a.env === 'PEA' && depOf(a) + m > PEA_CAP) W.push(['warn', 'Versements limités à 150 000 € sur un PEA : il reste ' + money(Math.max(0, PEA_CAP - depOf(a))) + '.']); }
  if (from.startsWith('cc:') && !to.startsWith('cc:') && m && f.mode !== 'hist') { const s = E.summary(S, t); if (s.rav - m < 0) W.push(['warn', 'Votre reste à vivre passerait sous zéro (' + money(s.rav - m) + ').']); else W.push(['info', 'Reste à vivre après le virement : ' + money(s.rav - m) + '.']); }
  return W;
}
function moveSheet() {
  const f = ui.form, L = addrList(), groups = [...new Set(L.map(x => x.g))], t = T();
  const sel = (k, lab) => `<label class="lab" for="mv-${k}">${lab}<select id="mv-${k}" class="in" style="flex:0 1 230px;text-align:right;font-size:14px" data-in="form" data-v="${k}"><option value="">Choisir</option>${groups.map(g => `<optgroup label="${g}">${L.filter(x => x.g === g).map(x => `<option value="${x.a}"${f[k] === x.a ? ' selected' : ''}>${esc(x.l)}</option>`).join('')}</optgroup>`).join('')}</select></label>`;
  const W = moveWarn(f), d = f.date ? E.toDay(f.date) : t, prog = d > t, cc = /^cc:/.test(f.from || '') || /^cc:/.test(f.to || ''), canRule = /^cc:/.test(f.from || '') && f.to && !/^cc:/.test(f.to) && !f.id && f.mode !== 'hist';
  return head(f.mode === 'hist' ? 'C\'était un virement' : f.id ? 'Virement' : 'Nouveau virement') + `<div class="mut">${f.mode === 'hist' ? 'Rattachez cet écart à un virement : il ne comptera plus comme une dépense.' : 'Entre vos comptes : il ne compte jamais comme une dépense du quotidien.'}</div>
${sel('from', 'De')}${sel('to', 'Vers')}
${amountBox('mv-amt', f.amount, 'data-in="form" data-v="amount" aria-label="Montant"', 'slim')}
${f.mode === 'hist' ? '' : `<label class="lab" for="mv-date">Date<input id="mv-date" class="in" type="date" value="${esc(f.date || E.iso(t))}" data-in="form" data-v="date"></label>`}
${field('Libellé (facultatif)', 'mv-lab', 'lab', 'text', 'maxlength="40" placeholder="ex. Renfort PEA, épargne de Noël"')}
${canRule ? `<label class="row" style="min-height:52px;gap:10px"><span class="grow">Chaque mois<span class="sub">Le ${E.parts(d).d} de chaque mois, comme une opération mensuelle</span></span><input class="sw" type="checkbox" role="switch" data-ch="mvRule" ${f.rule ? 'checked' : ''}></label>` : ''}
${!prog && cc && f.mode !== 'hist' && !f.rule && d >= S.anchor && (S.log || []).length && (S.log[S.log.length - 1].i === t) ? `<label class="row" style="min-height:52px;gap:10px"><span class="grow">Déjà dans mes soldes saisis<span class="sub">Cochez si votre dernière mise à jour d'aujourd'hui le comptait déjà</span></span><input class="sw" type="checkbox" role="switch" data-ch="mvSeen" ${f.seen ? 'checked' : ''}></label>` : ''}
${W.map(([k, x, room]) => `<div class="${k === 'info' ? 'mut' : 'warn'}" style="font-size:13px">${esc(x)}${k === 'cap' && room ? ` <button class="link" data-a="mvRoom" data-v="${room}" style="font-size:13px">Verser ${money(room)}</button>` : ''}</div>`).join('')}
<div class="mut" style="font-size:12px">${f.rule ? 'Programmé chaque mois, dans la projection du reste à vivre.' : prog ? 'Programmé : compté dans la projection, validé d\'office le ' + dm(d) + '.' : 'Immédiat : appliqué tout de suite, sans question à la mise à jour.'}</div>
<div style="display:flex;justify-content:space-between;align-items:center">${f.id ? '<button class="btn danger" data-a="moveDel">Supprimer</button>' : '<span></span>'}<button class="btn pri" data-a="moveSave">Enregistrer</button></div>`;
}
/* Journal des mouvements : virements et opérations dirigées vers un compte, filtré sur une adresse si besoin */
function moveRows(addr) {
  const t = T(), R = [];
  (S.moves || []).forEach(m => { if (addr && m.from !== addr && m.to !== addr) return; R.push({ i: m.i, from: m.from, to: m.to, v: m.amount, lab: m.lab, id: m.id, prog: m.i > t }); });
  E.ops(S, t - 180, t + 35, true).forEach(e => { const to = addrOf(e.dest); if (!to || to === 'bourse') return; if (addr && to !== addr && !(addr.startsWith('cc:'))) return; R.push({ i: e.i, from: 'cc', to, v: -e.amount, lab: e.label, rule: e.kind === 'mensuel', prog: e.i > t }); });
  return R.sort((a, b) => b.i - a.i);
}
function moveJournal(addr, max) {
  const R = moveRows(addr); if (!R.length) return '';
  const row = r => `<${r.id ? 'button' : 'div'} class="row" ${r.id ? `data-a="moveEdit" data-v="${esc(r.id)}"` : ''} style="min-height:50px;gap:10px"><span class="d" style="min-width:52px">${dm(r.i)}</span><span class="grow">${esc(r.from === 'cc' ? 'Compte courant' : addrName(r.from))} → ${esc(addrName(r.to))}<span class="sub">${r.lab ? esc(r.lab) + ' · ' : ''}${r.rule ? 'mensuel' : r.prog ? 'programmé' : 'fait'}</span></span><strong class="${addr ? (r.to === addr ? 'up' : '') : ''}">${addr ? (r.to === addr ? '+' : '−') : ''}${money(r.v)}</strong></${r.id ? 'button' : 'div'}>`;
  const shown = ui.mvAll ? R : R.slice(0, max || 6);
  return `<section><div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">Mouvements</h2><button class="link" data-a="moveNew" data-v="${esc(addr || '')}" style="font-size:13px">Nouveau virement</button></div>${shown.map(row).join('')}${R.length > shown.length ? `<button class="link" data-a="mvAll" style="align-self:flex-start">Voir les ${R.length}</button>` : ''}</section>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  /* De = le compte d'où l'on ouvre le virement (Vers vide) ; depuis l'accueil ou +, De = compte courant principal ; data-dir="to" : versement vers ce compte */
  moveNew: (v, el) => { const pre = v || (el && el.dataset && el.dataset.v) || '', cc = (S.banks || [])[0], main = cc ? 'cc:' + cc.id : '', toward = el && el.dataset && el.dataset.dir === 'to'; ui.form = Object.assign(nf(), { from: toward ? main : pre || main, to: toward ? pre : '', amount: '', date: E.iso(T()), lab: '', rule: false, seen: false }); ui.sheet = 'move'; ui.flash = ''; },
  moveEdit: v => { const m = (S.moves || []).find(x => x.id === v); if (!m) return; ui.form = Object.assign(nf(), { id: m.id, from: m.from, to: m.to, amount: plain(m.amount), date: E.iso(m.i), lab: m.lab || '', seen: !m.applied && !m.prog, mode: m.hist ? 'hist' : '', hi: m.i, ht: m.t }); ui.sheet = 'move'; },
  mvRoom: v => { ui.form.amount = plain(Number(v)); },
  mvAll: () => { ui.mvAll = !ui.mvAll; },
  moveSave: () => {
    const f = ui.form, m = Math.abs(parse(String(f.amount || '').trim()) || 0), t = T();
    if (!f.from || !f.to) { ui.flash = 'Choisissez les deux comptes'; return; } if (f.from === f.to) { ui.flash = 'Choisissez deux comptes différents'; return; } if (!(m > 0)) { ui.flash = 'Indiquez un montant'; return; }
    const n = E.copy(S); n.moves = n.moves || []; const lastAt = (n.log || []).length ? hTs(n.log[n.log.length - 1]) : 0;
    const shift = (mv, sg) => { const b1 = /^cc:/.test(mv.from) && n.banks.find(b => 'cc:' + b.id === mv.from), b2 = /^cc:/.test(mv.to) && n.banks.find(b => 'cc:' + b.id === mv.to); if (b1) b1.balance -= sg * mv.amount; if (b2) b2.balance += sg * mv.amount; };
    let keepT = null;
    if (f.id) { const old = n.moves.find(x => x.id === f.id); if (old) { if (old.applied && !old.hist && !(lastAt > old.t)) shift(old, -1); else if (!old.prog) keepT = old.t; n.moves = n.moves.filter(x => x.id !== f.id); } }
    const lab = String(f.lab || '').trim() || ('Virement vers ' + addrName(f.to));
    if (f.rule && /^cc:/.test(f.from)) { const d = E.toDay(f.date || E.iso(t)), dest = f.to.startsWith('s:') ? f.to.slice(2) : f.to; n.monthly.push({ id: 'm' + Date.now(), day: E.parts(d).d, amount: -m, label: lab, on: true, from: d, dest, destFrom: d, every: 1, mk: 0 }); commit(n, 'Virement mensuel ajouté'); return true; }
    const d = f.mode === 'hist' ? f.hi : E.toDay(f.date || E.iso(t)), mv = { id: f.id || 'v' + Date.now(), from: f.from, to: f.to, amount: m, i: d, lab, t: Date.now() };
    if (f.mode === 'hist') { mv.t = f.ht; mv.hist = true; }
    else if (keepT != null && d <= t) mv.t = keepT;
    else if (d > t) mv.prog = true;
    else if (d >= n.anchor && !f.seen) { shift(mv, 1); mv.applied = true; }
    else mv.t = d >= n.anchor && f.seen ? lastAt - 1 : new Date(E.iso(d) + 'T12:00:00').getTime();
    if (f.surplusFor) n.surplusDone = Object.assign({}, n.surplusDone, { [f.surplusFor]: true });
    /* virement préparé par « L'argent qui dort » : compté dans l'argent réveillé, avec le taux du livret ce jour-là */
    if (f.wake && !mv.prog) { mv.wake = true; mv.wr = f.wr || 0; }
    auditSrc = 'Virement · ' + lab; n.moves.push(mv); commit(n, mv.prog ? 'Virement programmé le ' + dm(d) : mv.wake ? money(m) + ' réveillés : ils rapporteront dès le ' + dm(E.qStart(d)) : 'Virement enregistré'); return true;
  },
  moveDel: () => { const f = ui.form, n = E.copy(S), old = (n.moves || []).find(x => x.id === f.id); if (!old) { ui.sheet = null; return; } const lastAt = (n.log || []).length ? hTs(n.log[n.log.length - 1]) : 0; if (old.applied && !old.hist && !(lastAt > old.t)) { const b1 = /^cc:/.test(old.from) && n.banks.find(b => 'cc:' + b.id === old.from), b2 = /^cc:/.test(old.to) && n.banks.find(b => 'cc:' + b.id === old.to); if (b1) b1.balance += old.amount; if (b2) b2.balance -= old.amount; } n.moves = n.moves.filter(x => x.id !== f.id); commit(n, 'Virement supprimé'); return true; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  mvRule: (el, k) => { ui.form.rule = el.checked; return render(); },
  mvSeen: (el, k) => { ui.form.seen = el.checked; return render(); }
});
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
/* Patrimoine · collections Pokémon (option cachée) : lecture de la page ZebraDex, historique de la valeur.
   Dépend de : BR.zbOpen, BR.zbRefresh, window.soldeZb (appelé par Java). */
function amountCents(raw) { let t = String(raw).replace(/[\s\u00a0\u202f]/g, ''); if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.'); else if (/\.\d{3}$/.test(t)) t = t.replace(/\./g, ''); const n = Number(t); return isFinite(n) ? Math.round(n * 100) : NaN; }
const colOn = () => !!(S && S.settings && S.settings.featCol);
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
/* actions de cet écran (data-a) */
Object.assign(A, {
  zbOpen: () => { BR.zbOpen(); return true; },
  zbRefresh: () => { if (ui.zbBusy) return; ui.zbBusy = true; ui.zbStep = 0; BR.zbRefresh(); setTimeout(() => { if (ui.zbBusy) { ui.zbBusy = false; ui.zbStep = 0; ui.flash = 'ZebraDex ne répond pas : réessayez ou ouvrez ZebraDex.'; render(); } }, 80000); },
  zbReset: () => { colOf().ctx = ''; save(); ui.flash = 'Le prochain import demandera le montant total'; },
  zbPick: v => { const a = ui.zb[Number(v)], c = colOf(); c.ctx = a.ctx; colSnap(ui.zb, a); colSet(a.v, 'ZebraDex'); ui.sheet = null; ui.flash = 'Collection : ' + fmt(a.v); }
});
/* Patrimoine · collections Pokémon (option cachée) : écran de la collection, plus-value, cartes. */
const colLabel = ctx => { const parts = String(ctx || '').split('€'), t = parts[parts.length - 1].replace(/^[\s\d,.  ]+/, '').trim(); return (t || String(ctx || '').trim()).slice(0, 60); };
function colSnap(list, pick) { const c = colOf(); c.snaps = (c.snaps || []).concat({ t: Date.now(), i: T(), items: list.filter(a => a !== pick).slice(0, 60).map(a => ({ k: colLabel(a.ctx), v: a.v })) }).slice(-60); }
/* Page de la collection : seulement ce qui sert au patrimoine (valeur, plus-value, dépenses et valeur dans le temps). Le détail reste le travail de ZebraDex. */
function collectView() {
  const c = S.collect || {}, t = T(), r = ui.colR || '3m', G = colGain(c), v = colVal(c), parts = fmt(v).split(',');
  const span = { '1m': 31, '3m': 92, '1y': 366 }[r], cut = L => (L || []).filter(h => !span || h.i >= t - span);
  const curve = (id, L, label, empty) => { const P = cut(L).map(h => ({ t: h.i, v: h.v / 100 })); if (P.length && P[P.length - 1].t < t) P.push({ t, v: P[P.length - 1].v }); return P.length > 1 ? scrubChart(id, P, { H: 150, label }) : `<div class="mut" style="padding:14px 0">${empty}</div>`; };
  const costNow = G ? G.cost : null, cost0 = (() => { const L = cut(c.costHist); return L.length ? L[0].v : null; })();
  return `<main class="page" style="gap:0">
<div style="display:flex;justify-content:space-between;align-items:center"><button class="link" data-a="view" data-v="">‹ Solde</button><button class="btn" data-a="colSettings">Réglages</button></div>
<div style="margin-top:12px;border:1.5px solid #E3E4E8;border-left:4px solid #C2428A;border-radius:18px;padding:14px 16px">
<div class="mut" style="font-size:13px">Collection${c.src ? ' · ' + esc(c.src) : ''}</div>
<div class="num" style="white-space:nowrap;margin-top:2px">${S.settings.hidden ? '<span style="font-size:64px">••••</span>' : `<span style="font-size:64px">${parts[0]}</span><span style="font-size:30px">,${parts[1]}</span>`}</div>
${G ? `<div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-top:4px"><strong class="${tone(G.g)}" style="font-size:22px">${signed(G.g)}</strong><span class="badge ${G.g >= 0 ? 'up' : 'down'}">${G.p >= 0 ? '+' : '−'}${num(Math.abs(G.p), 1)} %</span></div><div class="sub" style="margin-top:4px">Plus-value sur ${money(G.cost)} d'achat${c.t ? ' · valeurs du ' + dm(E.toDay(new Date(c.t).toISOString().slice(0, 10))) : ''}</div>` : `<div class="sub" style="margin-top:6px">Prix d'achat inconnu : importez la page Statistiques de ZebraDex pour la plus-value.</div>`}
</div>
<div class="segs" style="margin-top:16px">${[['1m', '1 mois'], ['3m', '3 mois'], ['1y', '1 an'], ['all', 'Tout']].map(([k, l]) => `<button class="seg${r === k ? ' on' : ''}" data-a="colRange" data-v="${k}" aria-pressed="${r === k}">${l}</button>`).join('')}</div>
<section style="margin-top:16px"><div style="display:flex;justify-content:space-between;align-items:baseline"><h2 style="margin:0">Vos dépenses</h2>${costNow != null ? `<span class="mut" style="font-size:13px">${money(costNow)}${cost0 != null && costNow !== cost0 ? ' · ' + signed(costNow - cost0) + ' sur la période' : ''}</span>` : ''}</div>${curve('colc', c.costHist, 'Total dépensé', 'La courbe apparaît après deux lectures du prix d\'achat ZebraDex.')}</section>
<section style="margin-top:16px"><div style="display:flex;justify-content:space-between;align-items:baseline"><h2 style="margin:0">Valeur de la collection</h2><span class="mut" style="font-size:13px">${money(v)}</span></div>${curve('colv', c.hist, 'Valeur', 'La courbe apparaît dès le deuxième import (un par jour au plus).')}</section>
${BR && BR.zbOpen ? `<div style="display:flex;gap:8px;margin-top:18px"><button class="btn pri" data-a="zbOpen" style="flex:1">${c.src === 'ZebraDex' ? 'Ouvrir ZebraDex' : 'Connecter ZebraDex'}</button>${c.src === 'ZebraDex' ? `<button class="btn" data-a="zbRefresh" style="flex:1">${ui.zbBusy ? 'Lecture ' + Math.min(4, (ui.zbStep || 0) + 1) + '/4…' : 'Actualiser'}</button>` : ''}</div><div class="mut" style="font-size:12px;margin-top:6px">Le détail des cartes et scellés reste dans ZebraDex ; Solde n'en garde que les montants utiles au patrimoine.</div>` : ''}
</main>`;
}





/* La collection présentée comme une enveloppe de Bourse : valeur, plus-value sur le prix d'achat, puis ses lignes */
function colHead(c, open) {
  const G = colGain(c), v = colVal(c), nC = (c.items || []).length, nS = (c.sealedItems || []).length;
  return `<button data-a="openCollect" style="display:flex;width:100%;text-align:left;background:none;border:0;border-bottom:2px solid #C2428A;font:inherit;color:inherit;align-items:center;gap:10px;padding:8px 0;margin-top:${open ? 16 : 0}px"><span aria-hidden="true" style="flex:none;width:26px;height:26px;border-radius:7px;background:#C2428A;color:#fff;display:grid;place-items:center;font:800 11px Archivo,sans-serif">${esc((c.src || 'C')[0].toUpperCase())}</span><span class="grow"><strong>Collection</strong><span class="mut"> · ${esc(c.src || 'valeur saisie')}</span><span class="sub">${[nC ? nC + ' carte' + (nC > 1 ? 's' : '') : '', nS ? nS + ' scellé' + (nS > 1 ? 's' : '') : '', G ? money(G.cost) + ' d\'achat' : 'prix d\'achat non renseigné'].filter(Boolean).join(' · ')}</span></span><span style="text-align:right"><strong>${money(v)}</strong>${G ? `<span class="sub ${tone(G.g)}">${G.g >= 0 ? '+' : '−'}${fmt(Math.abs(G.g))} · ${num(G.p, 1)} %</span>` : ''}</span></button>`;
}
function colCard(c) { return `<div style="margin:4px 0 6px">${colHead(c)}</div>`; }
function zbPickSheet() {
  return head('Quel est le total ?') + '<div class="mut">Montants lus sur la page ZebraDex, avec le texte qui les précède. Choisissez la valeur totale de la collection : Solde reprendra le même à chaque import.</div>' +
    (ui.zb || []).map((a, k) => `<button class="row" data-a="zbPick" data-v="${k}" style="min-height:52px"><span class="grow" style="font-size:13px;color:#575A63">…${esc(a.ctx.slice(-48))}</span><strong>${money(a.v)}</strong></button>`).join('');
}
/* sous-page Réglages › Collections */
function pageCollect() {
  const sw = setSw;
  const c = S.collect || {}, can = BR && BR.zbOpen; return `<div><div class="mut">Valeur de la collection</div><div class="num" style="font-size:52px">${money(c.v || 0)}</div><div class="mut" style="font-size:13px">${c.t ? 'mise à jour le ' + dm(E.toDay(new Date(c.t).toISOString().slice(0, 10))) + (c.src ? ' · ' + esc(c.src) : '') + (c.cards ? ' · ' + c.cards + ' cartes' : '') : 'pas encore de valeur'}</div></div>
<button class="btn pri" data-a="openCollect" style="align-self:flex-start">Voir la collection</button>
<h2 style="margin-top:6px">ZebraDex <span class="beta">BETA</span></h2><div class="mut">La page ZebraDex s'ouvre dans l'app : connectez-vous vous-même (Solde ne voit pas le mot de passe), ouvrez la page de votre collection, puis touchez « Importer ». Solde lit l'aperçu (valeur, cartes, scellés, séries), puis la page « Mes cartes » pour le détail de chaque carte.</div>
${can ? `<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn pri" data-a="zbOpen">${c.src === 'ZebraDex' ? 'Ouvrir ZebraDex' : 'Connecter ZebraDex'}</button>${c.src === 'ZebraDex' ? '<button class="btn" data-a="zbRefresh">' + (ui.zbBusy ? 'Lecture ' + Math.min(4, (ui.zbStep || 0) + 1) + '/4…' : 'Actualiser') + '</button>' : ''}</div>${c.ctx ? '<button class="link" data-a="zbReset" style="align-self:flex-start">Choisir un autre montant au prochain import</button>' : ''}` : '<div class="warn">Disponible dans l\'app Android.</div>'}
<div class="mut" style="font-size:12px">Lecture de la page à la demande, ou au plus une fois par jour à l'ouverture de Solde. Si ZebraDex change sa page, l'import peut cesser de marcher : la saisie manuelle reste possible.</div>
<h2 style="margin-top:6px">À la main</h2><div style="display:flex;gap:8px;align-items:center">${amountBox('colv', ui.form.colv || '', 'data-in="form" data-v="colv" aria-label="Valeur de la collection"', 'slim')}<button class="btn" data-a="colManual">Enregistrer</button></div>
${sw('Compter dans le patrimoine', 'colOn', c.on !== false, '')}<div class="mut" style="margin-top:4px">Classer la collection dans</div><div class="segs">${[['', 'À part'], ['savings', 'Épargne'], ['invest', 'Bourse']].map(([k, l]) => `<button class="seg${(c.cat || '') === k ? ' on' : ''}" data-a="colCat" data-v="${k}" aria-pressed="${(c.cat || '') === k}">${l}</button>`).join('')}</div><div class="mut" style="font-size:12px">Épargne ou Bourse : elle s'ajoute au total de l'onglet et se range dans ce bloc du patrimoine.</div>
${(c.hist || []).length > 1 ? `<h2 style="margin-top:6px">Historique</h2>${c.hist.slice(-8).reverse().map(h => `<div class="row" style="min-height:36px"><span class="grow">${dm(h.i)} ${E.parts(h.i).y}</span><strong>${money(h.v)}</strong></div>`).join('')}` : ''}`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  openCollect: () => { ui.tab = 'home'; ui.view = 'collect'; ui.sheet = null; window.scrollTo(0, 0); },
  colSettings: () => { ui.tab = 'settings'; ui.sub = 'collect'; ui.view = null; },
  colRange: v => { ui.colR = v; },
  colCat: v => { colOf().cat = v; save(); },
  colManual: () => { const m = parse(ui.form.colv || ''); if (!(m >= 0)) { ui.flash = 'Montant invalide'; return; } colSet(m, ''); ui.form.colv = ''; ui.flash = 'Valeur enregistrée'; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  colOn: (el, k) => { colOf().on = el.checked; save(); return render(); }
});
/* Patrimoine · écran : total, répartition, courbe par catégorie (comptes, livrets, Bourse, collection), réglages de la vue.
   Dépend de : livrets, Bourse, collections, S.history. */
const PGREEN = ['#0F7A36', '#5DAE70', '#A3D3AE', '#1F5E35', '#7DBE8C'], PCOL = ['#7B4FD6', '#E0602B', '#12907A', '#C2428A', '#4A8FD9'];
const SWATCH = ['#7B4FD6', '#C2428A', '#E0602B', '#C8261B', '#12907A', '#0F7A36', '#4A8FD9', '#575A63'];
const PBLUE = '#2236D9', PAMBER = '#E0A100', LETTER = { livretA: 'A', ldds: 'D', lep: 'E', jeune: 'J' };
const pset = () => Object.assign({ mode: 'nuances', mark: 'pastille', borders: false, colors: {}, noCpt: false }, S.settings.patri);
function peaNow() { let v = 0, c = 0; const e = {}; S.invest.holdings.forEach(h => { if (h.avId) return; const q = S.invest.cache[h.sym], L = lineEur(h, q); if (!L) return; const env = envOf(h), x = e[env] = e[env] || { v: 0, c: 0, n: 0 }; v += L.ve; x.v += L.ve; x.n++; if (L.ce != null) { c += L.ce; x.c += L.ce; } }); (S.invest.accounts || []).forEach(a => { const cs = acctCash(a); if (!cs) return; const x = e[a.env] = e[a.env] || { v: 0, c: 0, n: 0 }; x.v += cs; v += cs; if (x.c) x.c += cs; if (c) c += cs; }); const envs = ENVS.concat('').filter(k => e[k]).map(k => ({ env: k, v: Math.round(e[k].v * 100), g: e[k].c ? Math.round((e[k].v - e[k].c) * 100) : null, n: e[k].n })); return { v: Math.round(v * 100), g: c ? Math.round((v - c) * 100) : null, envs }; }
function patriData() {
  const p = pset(), liv = (S.savings || []).map(a => Object.assign(accInfo(a), { a })).sort((x, y) => y.v - x.v);
  liv.forEach((x, n) => { x.n = n; x.col = p.mode === 'couleurs' ? (p.colors[x.a.id] || PCOL[n % 5]) : PGREEN[n % 5]; x.letter = (LETTER[x.a.type] || (x.label.replace(/^livret\s+/i, '')[0] || 'L')).toUpperCase(); });
  liv.forEach(x => { if (x.a.type === 'av') { x.v += avUcOf(x.a.id).reduce((t, z) => t + ucVal(z.h), 0); } });
  const C = S.collect; return { p, liv, cpt: p.noCpt ? 0 : E.total(S), pea: peaNow(), col: colOn() && C && C.on !== false && C.v ? colVal(C) : 0, colCat: C && C.cat || '' };
}
/* motifs : rayures, points, lignes */
function cssPat(col, n) { return [`repeating-linear-gradient(45deg,${col} 0 2.5px,rgba(255,255,255,.55) 2.5px 4px),${col}`, `radial-gradient(rgba(255,255,255,.7) 1px,transparent 1.4px) 0 0/4px 4px,${col}`, `repeating-linear-gradient(0deg,${col} 0 2.5px,rgba(255,255,255,.55) 2.5px 4px),${col}`][n % 3]; }
function svgPat(id, col, n) { return `<pattern id="${id}" width="5" height="5" patternUnits="userSpaceOnUse"${n % 3 === 0 ? ' patternTransform="rotate(45)"' : ''}><rect width="5" height="5" fill="${col}"/>${n % 3 === 1 ? '<circle cx="2.5" cy="2.5" r="1" fill="#fff" fill-opacity=".7"/>' : '<rect width="5" height="1.8" fill="#fff" fill-opacity=".5"/>'}</pattern>`; }
function pmark(col, x, p) {
  if (x && p.mark === 'lettre') return `<span aria-hidden="true" style="width:22px;height:22px;border-radius:7px;background:${col};color:#fff;font-size:11px;font-weight:800;display:grid;place-items:center;flex:none">${esc(x.letter)}</span>`;
  return `<span aria-hidden="true" style="width:12px;height:12px;border-radius:3px;background:${x && p.mark === 'motif' ? cssPat(col, x.n) : col};flex:none"></span>`;
}
function patriSeries(D, range) {
  const t = T(), span = range === 'ytd' ? Math.max(7, t - E.monthDay(E.parts(t).y, 0, 1)) : { '1mo': 31, '3mo': 92, '6mo': 183, '1y': 365 }[range];
  let d0 = t - (span || 365 * 5);
  if (!span) { const firsts = [].concat(S.history.length ? [S.history[0].i] : [], D.liv.map(x => x.a.start ? x.a.start.i : t)); d0 = Math.max(d0, Math.min(t - 30, ...firsts)); }
  const step = Math.max(1, Math.round((t - d0) / 90)), days = []; for (let d = d0; d < t; d += step) days.push(d); days.push(t);
  const H = S.history, cpt = d => { if (D.p.noCpt) return 0; let v = 0; for (const h of H) if (h.i <= d) v = h.v; return d >= t ? D.cpt : v; };
  const pf = ((ui.pfs || {})[range] || {}).pts || [];
  const raw = pf.map(q => [E.toDay(q[0]), q[3] || {}]);
  const envAt = (env, d) => { const now = D.pea.envs.find(x => x.env === env); if (d >= t) return now ? now.v : 0; let v = 0; for (const q of raw) if (q[0] <= d) v = Math.round((q[1][env] || 0) * 100); return v; };
  const peaE = D.pea.envs.map(x => days.map(d => envAt(x.env, d)));
  const CH = (S.collect && S.collect.on !== false && S.collect.hist) || [], colAt = d => { if (!D.col) return 0; if (d >= t) return D.col; let v = 0; for (const h of CH) if (h.i <= d) v = h.v; return v; };
  return { col: days.map(colAt), days, cpt: days.map(d => Math.max(0, cpt(d))), liv: D.liv.map(x => { const U = x.a.type === 'av' ? avUcOf(x.a.id) : []; return days.map(d => E.savingAt(x.a, d, x.list) + U.reduce((t, z) => { const q = S.invest.cache[z.h.sym], fk = q ? fx(q.cur) || 1 : 1, pr = z.h.unlisted ? z.h.unlisted.price : q ? q.price : 0; return t + Math.round(E.position(z.h, d).qty * pr * fk * 100); }, 0)); }), peaE, pea: days.map((_, k) => peaE.reduce((t, a) => t + a[k], 0)), loaded: !!pf.length || !S.invest.holdings.length };
}
/* série d'une catégorie du patrimoine, par clé : cpt, liv, liv:i, pea, env:i, col */
function ptSeries(D, Z, key) {
  if (!key) return null; const [k, i] = String(key).split(':'), n = Z.days.length, sumL = d => Z.liv.reduce((t, l) => t + l[d], 0);
  if (k === 'cpt' && !D.p.noCpt) return { l: 'Comptes courants', c: PBLUE, v: Z.cpt };
  if (k === 'liv' && i == null && D.liv.length) return { l: 'Épargne réglementée', c: '#0F7A36', v: Z.days.map((_, d) => sumL(d)) };
  if (k === 'liv' && i != null && D.liv[+i]) return { l: D.liv[+i].label, c: D.liv[+i].col, v: Z.liv[+i] };
  if (k === 'pea' && S.invest.holdings.length) return { l: 'Bourse', c: PAMBER, v: Z.pea };
  if (k === 'env' && D.pea.envs[+i]) return { l: envName(D.pea.envs[+i].env), c: ENVCOL[D.pea.envs[+i].env] || '#9A9CA3', v: Z.peaE[+i] };
  if (k === 'col' && D.col) return { l: 'Collection', c: '#C2428A', v: Z.col };
  return null;
}
function patriIsoChart(IS, Z) {
  const W = 340, H = 180, n = Z.days.length, V = IS.v, lo = Math.min(...V), hi = Math.max(...V), pad = Math.max((hi - lo) * .12, Math.abs(hi) * .01, 100), y0 = Math.max(0, lo - pad), y1 = hi + pad;
  const X = k => k / (n - 1) * W, Y = v => H - (v - y0) / (y1 - y0) * H, ln = V.map((v, k) => X(k).toFixed(1) + ' ' + Y(v).toFixed(1)).join('L'), col = /^#/.test(IS.c) ? IS.c : '#101114';
  const panelFn = k => `<div style="display:flex;justify-content:space-between;align-items:baseline"><strong>${k === n - 1 ? 'Aujourd\'hui' : dm(Z.days[k]) + ' ' + E.parts(Z.days[k]).y}</strong><span class="num" style="font-size:22px">${money(V[k])}</span></div><div class="pt-grid"><span><span class="pt-l"><i style="background:${IS.c}"></i>${esc(IS.l)}</span><span class="pt-d ${tone(V[n - 1] - V[k])}">${k < n - 1 && V[n - 1] !== V[k] ? (V[n - 1] - V[k] >= 0 ? '+' : '−') + fmt(Math.abs(V[n - 1] - V[k])) + ' depuis' : '&nbsp;'}</span></span></div>`;
  return `<div id="pt-panel" class="pt-panel">${panelFn(n - 1)}</div>` + scrubWrap('pti', `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:${H}px;display:block" role="img" aria-label="${esc(IS.l)} seul"><path d="M${ln}L${W} ${H}L0 ${H}Z" fill="${IS.c}" fill-opacity=".18"/><path d="M${ln}" fill="none" stroke="${col}" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>`, Z.days.map((t, k) => ({ t, v: V[k] / 100 })), { panel: 'pt-panel', panelFn, Y: (v, k) => Y(V[k]), col, onPick: () => { ui.ptIso = null; render(); } }) +
    `<div class="mut" style="display:flex;justify-content:space-between;font-size:11px;margin-top:2px"><span>échelle propre : ${money(Math.round(y0))} en bas</span><span>${money(Math.round(y1))} en haut</span></div>`;
}
function patriChart(D, Z) {
  const p = D.p, W = 340, H = 180, n = Z.days.length, tot = Z.days.map((_, k) => Z.cpt[k] + Z.liv.reduce((t, l) => t + l[k], 0) + Z.pea[k] + Z.col[k]);
  const mx = Math.max(1, ...tot) * 1.04, X = k => k / (n - 1) * W, Y = v => H - v / mx * H;
  const layers = p.noCpt ? [] : [{ v: Z.cpt, f: PBLUE, g: 0, key: 'cpt' }];
  if (p.mode === 'bloc') layers.push({ v: Z.days.map((_, k) => Z.liv.reduce((t, l) => t + l[k], 0)), f: '#0F7A36', g: 1, key: 'liv' });
  else D.liv.forEach((x, i) => layers.push({ v: Z.liv[i], f: p.mark === 'motif' ? `url(#pp${i})` : x.col, g: 1, key: 'liv:' + i }));
  if (p.mode === 'bloc' || D.pea.envs.length < 2) layers.push({ v: Z.pea, f: PAMBER, g: 2, key: 'pea' }); else D.pea.envs.forEach((x, i) => layers.push({ v: Z.peaE[i], f: ENVCOL[x.env] || '#9A9CA3', g: 2, key: 'env:' + i }));
  if (D.col) { const cg = D.colCat === 'savings' ? 1 : D.colCat === 'invest' ? 2 : 3, at = layers.reduce((x, L, k) => L.g <= cg ? k + 1 : x, 0); layers.splice(at, 0, { v: Z.col, f: '#C2428A', g: cg, key: 'col' }); }
  /* toucher bref sur une couleur : isoler cette catégorie */
  const onPick = (k, py) => { if (py == null) return; const v = (H - py) / H * mx; let a = 0; const L = layers.find(x => (a += x.v[k]) > v && x.v[k] > 0) || layers.filter(x => x.v[k] > 0).pop(); if (L) { ui.ptIso = L.key; render(); } };
  let acc = Z.days.map(() => 0), out = '', tops = [];
  layers.forEach((L, i) => {
    const hi = acc.map((a, k) => a + L.v[k]);
    out += `<path d="M${hi.map((v, k) => X(k).toFixed(1) + ' ' + Y(v).toFixed(1)).join('L')}L${acc.map((v, k) => X(k).toFixed(1) + ' ' + Y(v).toFixed(1)).reverse().join('L')}Z" fill="${L.f}"/>`;
    if (!layers[i + 1] || layers[i + 1].g !== L.g) tops.push({ lo: acc, hi, g: L.g });
    acc = hi;
  });
  const defs = p.mark === 'motif' && p.mode !== 'bloc' ? D.liv.map((x, i) => svgPat('pp' + i, x.col, x.n)).join('') : '';
  let fr = '';
  if (p.borders) {
    const NAMES = ['Comptes', 'Livrets', 'Bourse', 'Collection'];
    tops.forEach(b => {
      const line = 'M' + b.hi.map((v, k) => X(k).toFixed(1) + ' ' + Y(v).toFixed(1)).join('L');
      if (b.g < 3 && tops.some(x => x.g > b.g)) fr += `<path d="${line}" fill="none" stroke="#fff" stroke-width="3.5"/><path d="${line}" fill="none" stroke="#101114" stroke-width="1.2"/>`;
      const h = Y(b.lo[n - 1]) - Y(b.hi[n - 1]);
      if (h > 18) { const cy = (Y(b.lo[n - 1]) + Y(b.hi[n - 1])) / 2, w = NAMES[b.g].length * 6.4 + 12; fr += `<rect x="${(W - 8 - w).toFixed(1)}" y="${(cy - 9).toFixed(1)}" width="${w.toFixed(1)}" height="18" rx="9" fill="#101114" fill-opacity=".72"/><text x="${(W - 8 - w / 2).toFixed(1)}" y="${(cy + 4).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">${NAMES[b.g]}</text>`; }
    });
  }
  const G = [['Comptes', PBLUE, Z.cpt], ['Livrets', '#0F7A36', Z.days.map((_, k) => Z.liv.reduce((t, l) => t + l[k], 0))], ['Bourse', PAMBER, Z.pea], ['Collection', '#C2428A', Z.col]].filter(g => g[2].some(v => v > 0));
  const panelFn = k => `<div style="display:flex;justify-content:space-between;align-items:baseline"><strong>${k === n - 1 ? 'Aujourd\'hui' : dm(Z.days[k]) + ' ' + E.parts(Z.days[k]).y}</strong><span class="num" style="font-size:22px">${money(tot[k])}</span></div><div class="pt-grid">${G.map(([l, c, v]) => `<span><span class="pt-l"><i style="background:${c}"></i>${l}<strong>${money(v[k])}</strong></span><span class="pt-d ${tone(v[n - 1] - v[k])}">${k < n - 1 && v[n - 1] !== v[k] ? (v[n - 1] - v[k] >= 0 ? '+' : '−') + fmt(Math.abs(v[n - 1] - v[k])) + ' depuis' : '&nbsp;'}</span></span>`).join('')}</div>`;
  return `<div id="pt-panel" class="pt-panel">${panelFn(n - 1)}</div>` + scrubWrap('pt', `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:${H}px;display:block" role="img" aria-label="Patrimoine empilé : comptes, livrets, Bourse"><defs>${defs}</defs>${out}${fr}<path d="M${W - .75} 0V${H}" stroke="#101114" stroke-width="1.5"/></svg>`, Z.days.map((t, k) => ({ t, v: tot[k] / 100 })), { panel: 'pt-panel', panelFn, Y: (v, k) => Y(tot[k]), col: '#101114', onPick });
}
function patri() {
  const D = patriData(), p = D.p, r = ui.patriR || '1y', livT = D.liv.reduce((t, x) => t + x.v, 0), tot = D.cpt + livT + D.pea.v + D.col, parts = fmt(tot).split(',');
  if (S.invest.holdings.length) loadPf(r);
  const Z = patriSeries(D, r), t0 = Z.cpt[0] + Z.liv.reduce((t, l) => t + l[0], 0) + Z.pea[0] + Z.col[0];
  const k30 = Z.days.findIndex(d => d >= T() - 30), t30 = k30 < 0 ? tot : Z.cpt[k30] + Z.liv.reduce((t, l) => t + l[k30], 0) + Z.pea[k30] + Z.col[k30];
  const pct = v => tot > 0 ? Math.round(v / tot * 100) : 0;
  const bar = (v, col) => `<span style="display:block;height:5px;border-radius:3px;background:#E3E4E8;margin-top:6px"><span style="display:block;height:5px;border-radius:3px;width:${Math.max(0, Math.min(100, pct(v)))}%;background:${col}"></span></span>`;
  const tapK = k => k ? ` data-a="ptIso" data-v="${k}" data-top="1"${ui.ptIso === k ? ' aria-pressed="true"' : ''}` : '';
  const line = (mark, col, l, sub, v, extra, ind, k) => `<${k ? 'button' : 'div'} class="row${k && ui.ptIso === k ? ' pt-sel' : ''}"${tapK(k)} style="min-height:54px;gap:12px${ind ? ';padding-left:20px' : ''}">${mark}<span class="grow" style="font-size:${ind ? 14 : 15}px;font-weight:650">${esc(l)}<span class="sub" style="font-weight:400">${sub}</span>${bar(v, col)}</span><span style="text-align:right"><strong>${money(v)}</strong><span class="sub">${pct(v)} %</span>${extra || ''}</span></${k ? 'button' : 'div'}>`;
  const hdr = (l, v, k) => `<button class="row${ui.ptIso === k ? ' pt-sel' : ''}"${tapK(k)} style="min-height:44px"><span class="grow" style="font-size:15px;font-weight:650">${l}</span><strong>${money(v)}</strong><span class="mut" style="margin-left:6px;font-size:12px">${pct(v)} %</span></button>`;
  const grp = (col, body) => p.borders ? `<div style="border:1px solid #D9DBE1;border-left:4px solid ${col};border-radius:14px;padding:0 12px;margin-top:10px">${body}</div>` : body;
  const banks = S.banks.map(b => b.name).join(', ');
  const livRows = D.liv.map((x, i) => line(pmark(x.col, x, p), x.col, x.label, esc(x.a.bank || x.ty.label) + ' · ' + num(x.r) + ' %' + (x.ty.cap ? ' · ' + (x.v >= x.ty.cap ? 'plafond atteint' : Math.round(x.v / x.ty.cap * 100) + ' % du plafond') : ''), x.v, '', true, 'liv:' + i)).join('');
  const legend = (p.noCpt ? [] : [['Comptes', PBLUE]]).concat(p.mode === 'bloc' ? [['Livrets', '#0F7A36']] : D.liv.map(x => [x.label, p.mark === 'motif' ? cssPat(x.col, x.n) : x.col]), p.mode === 'bloc' || D.pea.envs.length < 2 ? [['Bourse', PAMBER]] : D.pea.envs.map(x => [x.env === 'Compte-titres' ? 'CTO' : envName(x.env), ENVCOL[x.env] || '#9A9CA3']), D.col ? [['Collection', '#C2428A']] : []);
  const IS = ptSeries(D, Z, ui.ptIso), isoK = IS ? ui.ptIso : null;
  const pill = (v, l) => `<span class="badge ${v >= 0 ? 'up' : 'down'}">${signed(v)} ${l}</span>`, nz = Z.days.length, last = IS ? IS.v[nz - 1] : tot, first = IS ? IS.v[0] : t0, at30 = IS ? (k30 < 0 ? last : IS.v[k30]) : t30;
  return `<main class="page" style="gap:0">
<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><button class="link" data-a="view" data-v="">‹ Solde</button><span class="grow"></span><button class="btn" data-a="rpOpen" style="min-height:40px">Bilan PDF</button><button class="btn" data-a="patriOpen" aria-label="Personnaliser les couleurs" style="width:40px;padding:0;display:grid;place-items:center"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21a9 9 0 0 1 0 -18c4.97 0 9 3.582 9 8c0 1.06 -.474 2.078 -1.318 2.828c-.844 .75 -1.989 1.172 -3.182 1.172h-2.5a2 2 0 0 0 -1 3.75a1.3 1.3 0 0 1 -1 2.25"/><circle cx="7.5" cy="10.5" r="1" fill="currentColor"/><circle cx="12" cy="7.5" r="1" fill="currentColor"/><circle cx="16.5" cy="10.5" r="1" fill="currentColor"/></svg></button></div>
<div class="mut" style="margin-top:4px;display:flex;justify-content:space-between;align-items:baseline;gap:8px"><span>${IS ? esc(IS.l) : 'Patrimoine'} au ${dm(T())}</span>${IS ? `<button class="link" data-a="ptIso" data-v="">Tout le patrimoine</button>` : ''}</div>
<div class="num" style="white-space:nowrap">${S.settings.hidden ? '<span style="font-size:86px">••••</span>' : (() => { const q = fmt(IS ? last : tot).split(','); return `<span style="font-size:86px">${q[0]}</span><span style="font-size:38px">,${q[1]}</span>`; })()}</div>
<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${pill(last - first, { '1mo': 'sur 1 mois', '3mo': 'sur 3 mois', '6mo': 'sur 6 mois', '1y': 'sur 1 an', ytd: 'depuis le 1er janvier' }[r] || 'depuis le ' + dm(Z.days[0]) + ' ' + E.parts(Z.days[0]).y)}${r === '1mo' ? '' : pill(last - at30, 'sur 30 jours')}</div>
<div style="margin:16px 0 0">${IS ? patriIsoChart(IS, Z) : patriChart(D, Z)}</div>
<div class="mut" style="display:flex;justify-content:space-between;font-size:12px;margin-top:6px"><span>${dm(Z.days[0])} ${E.parts(Z.days[0]).y}</span><span>aujourd'hui</span></div>
<div style="display:flex;flex-wrap:wrap;gap:6px 12px;margin-top:8px;font-size:11.5px;color:#575A63">${legend.map(([l, c]) => `<span style="display:inline-flex;align-items:center;gap:5px"><span style="width:10px;height:10px;border-radius:3px;background:${c}"></span>${esc(l)}</span>`).join('')}</div>
<div class="segs-wrap" style="margin-top:12px"><div class="segs segs-x">${[['1mo', '1 mois'], ['3mo', '3 mois'], ['6mo', '6 mois'], ['ytd', 'Cette année'], ['1y', '1 an'], ['5y', 'Tout']].map(([k, l]) => `<button class="seg${r === k ? ' on' : ''}" data-a="patriR" data-v="${k}" aria-pressed="${r === k}">${l}</button>`).join('')}</div><span class="segs-more" aria-hidden="true">›</span></div>
<h2 style="margin-top:20px">Répartition</h2>
${p.noCpt ? '' : grp(PBLUE, line(pmark(PBLUE, null, p), PBLUE, 'Comptes courants', esc(banks || 'Aucune banque') + ' · disponible', D.cpt, '', false, 'cpt'))}
${D.liv.length ? grp('#0F7A36', `${hdr('Épargne réglementée', livT, 'liv')}${livRows}`) : ''}
${D.col && D.colCat === 'savings' ? line(pmark('#C2428A', null, p), '#C2428A', 'Collection', 'classée en épargne · ' + esc(S.collect.src || 'valeur saisie'), D.col, (() => { const G = colGain(S.collect); return G ? `<span class="sub ${tone(G.g)}" style="font-weight:650">${signed(G.g)} de plus-value</span>` : ''; })(), true) : ''}
${S.invest.holdings.length ? grp(PAMBER, D.pea.envs.length < 2 ? line(pmark(PAMBER, null, p), PAMBER, 'Bourse', (D.pea.envs[0] ? esc(envName(D.pea.envs[0].env)) + ' · ' : '') + S.invest.holdings.length + ' ligne' + (S.invest.holdings.length > 1 ? 's' : ''), D.pea.v, D.pea.g !== null ? `<span class="sub ${tone(D.pea.g)}" style="font-weight:650">${signed(D.pea.g)} latents</span>` : '', false, 'pea')
  : hdr('Bourse', D.pea.v, 'pea') + D.pea.envs.map((x, i) => line(pmark(ENVCOL[x.env] || '#9A9CA3', null, p), ENVCOL[x.env] || '#9A9CA3', envName(x.env), x.n + ' ligne' + (x.n > 1 ? 's' : ''), x.v, x.g !== null ? `<span class="sub ${tone(x.g)}" style="font-weight:650">${signed(x.g)} latents</span>` : '', true, 'env:' + i)).join('')) : ''}
${D.col && !D.colCat ? grp('#C2428A', line(pmark('#C2428A', null, p), '#C2428A', 'Collection', esc(S.collect.src || 'valeur saisie') + ' · ' + (S.collect.t ? 'mise à jour le ' + dm(E.toDay(new Date(S.collect.t).toISOString().slice(0, 10))) : ''), D.col, (() => { const G = colGain(S.collect); return G ? `<span class="sub ${tone(G.g)}" style="font-weight:650">${signed(G.g)} de plus-value</span>` : ''; })(), false, 'col')) : ''}
${D.col && D.colCat === 'invest' ? line(pmark('#C2428A', null, p), '#C2428A', 'Collection', 'classée en Bourse · ' + esc(S.collect.src || 'valeur saisie'), D.col, (() => { const G = colGain(S.collect); return G ? `<span class="sub ${tone(G.g)}" style="font-weight:650">${signed(G.g)} de plus-value</span>` : ''; })(), true) : ''}
<h2 style="margin-top:20px">Disponibilité</h2>
<div class="two"><div><div class="mut">Mobilisable tout de suite</div><div class="num" style="font-size:30px">${money(D.cpt + livT)}</div><div class="sub">${p.noCpt ? 'livrets' : 'comptes et livrets'}</div></div><div><div class="mut">Investi</div><div class="num" style="font-size:30px">${money(D.pea.v + (D.colCat === 'invest' ? D.col : 0))}</div><div class="sub">varie avec les marchés</div></div></div>
${(() => { const G = D.col ? colGain(S.collect) : null, B = D.pea.g; if (G == null && B == null) return ''; const tot2 = (G ? G.g : 0) + (B || 0); return `<div style="border:1.5px solid #E3E4E8;border-radius:14px;padding:10px 12px;margin-top:12px"><div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px"><span class="mut">Plus-values latentes</span><strong class="${tone(tot2)}" style="font-size:20px">${signed(tot2)}</strong></div><div class="sub" style="margin-top:2px">${[B != null ? 'Bourse ' + signed(B) : '', G ? 'Collection ' + signed(G.g) + ' (' + (G.p >= 0 ? '+' : '−') + num(Math.abs(G.p), 0) + ' % sur ' + money(G.cost) + ' d\'achat)' : ''].filter(Boolean).join(' · ')}. Comprises dans le patrimoine ; gagnées seulement à la vente.</div></div>`; })()}
<div class="mut" style="font-size:12px;margin-top:16px">${p.noCpt ? 'Comptes courants masqués.' : 'Comptes : soldes saisis' + (S.history.length ? ', 0 € avant le premier (' + dm(S.history[0].i) + ').' : '.')} Bourse : ${S.invest.holdings.some(h => h.orders && h.orders.length) ? 'd\'après vos ordres' : 'quantités actuelles'}${Z.loaded ? '' : ', courbe en chargement'}.</div></main>`;
}
function patriSheet() {
  const D = patriData(), p = D.p;
  const seg = (k, opts) => `<div class="segs">${opts.map(([v, l]) => `<button class="seg${p[k] === v ? ' on' : ''}" data-a="patriSet" data-k="${k}" data-v="${v}" aria-pressed="${p[k] === v}">${l}</button>`).join('')}</div>`;
  return `${head('Personnaliser')}
<div class="mut" style="margin-top:12px">Livrets réglementés</div>${seg('mode', [['bloc', 'Un seul bloc'], ['nuances', 'Nuances'], ['couleurs', 'Couleurs']])}
${p.mode === 'bloc' ? '' : `<div class="mut" style="margin-top:12px">Repère</div>${seg('mark', [['pastille', 'Pastille'], ['lettre', 'Lettre'], ['motif', 'Motif']])}`}
${p.mode === 'couleurs' ? D.liv.map(x => `<div class="row" style="gap:10px">${pmark(x.col, x, p)}<span class="grow">${esc(x.label)}</span><span style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">${SWATCH.map(c => `<button data-a="patriCol" data-k="${x.a.id}" data-v="${c}" aria-label="Couleur" aria-pressed="${x.col === c}" style="width:26px;height:26px;border-radius:13px;border:0;background:${c};box-shadow:${x.col === c ? '0 0 0 2px #fff,0 0 0 4px #101114' : 'none'}"></button>`).join('')}</span></div>`).join('') : ''}
<label class="row" style="margin-top:8px"><span class="grow">Inclure les comptes courants<span class="sub">Sinon, le patrimoine ne compte que l'épargne et la Bourse.</span></span><input class="sw" type="checkbox" role="switch" data-ch="patriCpt" ${p.noCpt ? '' : 'checked'}></label>
<label class="row"><span class="grow">Frontières entre comptes, livrets et Bourse<span class="sub">Trait sur la courbe, noms des blocs et cadres dans la répartition.</span></span><input class="sw" type="checkbox" role="switch" data-ch="patriBorders" ${p.borders ? 'checked' : ''}></label>
<div class="mut" style="font-size:12px">${D.liv.length ? '' : 'Ajoutez des livrets dans l\'onglet Épargne pour les distinguer.'}</div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  patriOpen: () => { ui.sheet = 'patri'; },
  patriR: v => { ui.patriR = v; },
  ptIso: (v, el) => { ui.ptIso = v && ui.ptIso !== v ? v : null; if (ui.ptIso && el && el.dataset.top) window.scrollTo({ top: 0, behavior: 'smooth' }); },
  patriSet: (v, el) => { S.settings.patri = Object.assign(pset(), { [el.dataset.k]: v }); save(); },
  patriCol: (v, el) => { const p = pset(); p.colors = Object.assign({}, p.colors, { [el.dataset.k]: v }); S.settings.patri = p; save(); }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  patriCpt: (el, k) => { S.settings.patri = Object.assign(pset(), { noCpt: !el.checked }); save(); return render(); },
  patriBorders: (el, k) => { S.settings.patri = Object.assign(pset(), { borders: el.checked }); save(); return render(); }
});
/* Patrimoine · bilan PDF : les données (rpData) et la mise en page (rpBuild) du document à envoyer.
   Dépend de : patrimoine (patriData, patriSeries), livrets (accInfo), Bourse (lineEur, acctCash, netDep, flowsOf, feesYear, ui.pfs),
   collections, Pdf.pdfDoc (calc/pdf.js) et ses polices (window.PDFF), E.pfRisk, E.envClock, E.savFlows, E.seriesStats, E.monthSteps.
   Deux modèles : « Présentation » (rpBuild, ici) et « Comptable » (rpCompta, rapport-compta.js), mêmes données.
   Règles d'écriture : un document sobre et éditorial, comme l'app. Noir pour le texte, gris pour le secondaire, une couleur par bloc
   (comptes bleu, épargne vert, Bourse ambre, collection rose), vert et rouge seulement pour un signe. Aucune phrase d'explication :
   l'information va dans un tableau, un chiffre clé ou une ligne de repère (date, source). Tout ce qui est estimé le dit dans son
   libellé. Rien ici n'écrit dans S. */
const RP_SEC = [['cpt', 'Comptes courants'], ['liv', 'Épargne'], ['inv', 'Bourse'], ['lines', 'Détail des lignes'], ['risk', 'Performance et risque'], ['flows', 'Mouvements'], ['col', 'Collection'], ['notes', 'Méthode']];
const RP_PRESETS = { essentiel: { cpt: false, liv: true, inv: true, lines: false, risk: false, flows: false, col: true, notes: false }, complet: { cpt: true, liv: true, inv: true, lines: true, risk: true, flows: true, col: true, notes: true } };
const RP_RANGES = [['6mo', '6 mois'], ['1y', '1 an'], ['5y', 'Tout']];
/* réglages du bilan, gardés dans S.settings.rpt : préréglage, sections, période des courbes, arrondi, noir et blanc, sous-titre */
function rpOpts() {
  const o = Object.assign({ style: 'pres', preset: 'essentiel', range: '1y', round: false, mono: false, sub: '' }, S.settings.rpt || {});
  o.sec = Object.assign({}, RP_PRESETS[o.preset] || RP_PRESETS.complet, o.preset === 'perso' ? (S.settings.rpt || {}).sec || {} : {});
  return o;
}
const dLong = i => { const p = E.parts(i); return (p.d === 1 ? '1er' : p.d) + ' ' + MOIS_L[p.m] + ' ' + p.y; };
const dShort = i => { const p = E.parts(i); return (p.d === 1 ? '1er' : p.d) + ' ' + MOIS_C[p.m] + ' ' + p.y; };
/* les courbes qu'il faut à la Bourse pour le bilan : la période choisie, 1 an (risque), 1 mois (derniers jours) */
const rpRanges = o => [...new Set([o.range, '1y', '1mo'])];
function rpLoad(o) { if (!S.invest.holdings.length) return; rpRanges(o).forEach(r => loadPf(r)); }
/* le document du modèle choisi : « Présentation » (rpBuild) ou « Comptable » (rpCompta, rapport-compta.js) */
const rpDoc = o => o.style === 'compta' ? rpCompta(o) : rpBuild(o);
const rpBusy = o => S.invest.holdings.length && rpRanges(o).some(r => !(ui.pfs || {})[r] || ui.pfs[r].busy);

/* ---------- données ---------- */
function rpData(o) {
  /* le total est celui de l'écran Patrimoine (comptes courants et collection selon ses réglages) ; les sections ne choisissent que les pages */
  const t = T(), D = patriData();
  const Z = patriSeries(D, o.range), n = Z.days.length, livS = Z.days.map((_, k) => Z.liv.reduce((s, l) => s + l[k], 0));
  const blocks = [['cpt', 'Comptes courants', Z.cpt, D.cpt], ['liv', 'Épargne réglementée', livS, D.liv.reduce((s, x) => s + x.v, 0)], ['inv', 'Bourse', Z.pea, D.pea.v], ['col', 'Collection', Z.col, D.col]]
    .filter(b => b[3] > 0 || b[2].some(v => v > 0)).map(([k, l, V, v]) => ({ k, l, V, v }));
  /* base des variations : le premier jour où chaque bloc a déjà une valeur ; avant, un bloc qui apparaît passerait pour un gain */
  let kb = Z.days.findIndex((_, k) => blocks.every(b => b.v <= 0 || b.V[k] > 0)); if (kb < 0 || kb >= n - 1) kb = null;
  blocks.forEach(b => { b.ch = kb == null ? null : b.v - b.V[kb]; });
  const total = blocks.reduce((s, b) => s + b.v, 0), TV = Z.days.map((_, k) => blocks.reduce((s, b) => s + b.V[k], 0)), kz = Math.max(0, Math.min(n - 2, TV.findIndex(v => v > 0)));
  const k30 = Z.days.findIndex(d => d >= t - 30), at30 = k30 >= 0 && kb != null && kb <= k30 ? TV[k30] : null;
  /* livrets : intérêts de l'année, plafond, mouvements */
  const y0 = E.monthDay(E.parts(t).y, 0, 1), liv = D.liv.map(x => Object.assign({}, x, { f30: E.savFlows(x.list, t - 29, t), fY: E.savFlows(x.list, y0, t), f12: E.savFlows(x.list, t - 364, t), clock: x.a.type === 'av' && x.a.av && x.a.av.open ? E.envClock('Assurance vie', x.a.av.open, t, E.parts, E.monthDay) : null }));
  /* Bourse : comptes, lignes, performance */
  const H = S.invest.holdings.filter(h => !h.avId), live = H.filter(h => E.position(h, t).qty > 0);
  const lines = live.map(h => { const q = S.invest.cache[h.sym] || {}, L = lineEur(h, q), P = E.position(h, t); return { h, q, L, qty: P.qty, ve: L ? Math.round(L.ve * 100) : 0, ge: L && L.ge != null ? Math.round(L.ge * 100) : null, gp: L ? L.gp : null, acc: (S.invest.accounts || []).find(a => a.id === h.acc) }; }).sort((a, b) => b.ve - a.ve);
  const accts = (S.invest.accounts || []).filter(a => a.env !== 'Assurance vie').map(a => {
    const L = lines.filter(l => l.h.acc === a.id), cash = Math.round(acctCash(a) * 100), v = L.reduce((s, l) => s + l.ve, 0) + cash, known = L.every(l => l.L && l.L.ce != null), c = L.reduce((s, l) => s + (l.L && l.L.ce != null ? Math.round(l.L.ce * 100) : 0), 0) + cash;
    let dep = null; try { dep = Math.round(netDep(a.id) * 100); } catch (e) {}
    return { a, v, cash, g: known && L.length ? v - c : null, dep, n: L.length, clock: E.envClock(a.env, a.open, t, E.parts, E.monthDay), capDep: a.env === 'PEA' ? depOf(a) : null };
  }).filter(x => x.v > 0 || x.n);
  const pf = r => (((ui.pfs || {})[r] || {}).pts || []).map(p => ({ t: E.toDay(p[0]), v: Math.round(p[1] * 100), b: Math.round(p[2] * 100) }));
  /* TRI : seulement après un an d'historique ; plus tôt, un rendement annualisé grossit des variations de quelques mois */
  let tri = null; try { const F = flowsOf(H).F; tri = live.length && F.length && t - F[0].t >= 365 ? xirr(F) : null; } catch (e) {}
  let fees = null; try { fees = live.length ? feesYear() : null; } catch (e) {}
  const invSide = (from, to, sd) => H.reduce((s, h) => s + (h.orders || []).filter(x => x.i >= from && x.i <= to && (sd ? x.side === sd : true)).reduce((a, x) => a + (x.side === 'buy' ? 1 : -1) * (x.qty * x.price + (x.side === 'buy' ? 1 : -1) * (x.fees || 0)) * ordK(h, x), 0), 0);
  const invFlow = (from, to) => invSide(from, to), invBS = (from, to) => ({ buy: Math.round(invSide(from, to, 'buy') * 100), sell: -Math.round(invSide(from, to, 'sell') * 100) });
  const inv = { v: D.pea.v, g: D.pea.g, accts, lines, tri, fees, cur: pf(o.range), m1: pf('1mo'), risk: E.pfRisk(((ui.pfs || {})['1y'] || {}).pts, E.toDay), f30: Math.round(invFlow(t - 29, t) * 100), fY: Math.round(invFlow(y0, t) * 100), f12: Math.round(invFlow(t - 364, t) * 100), bs: { m: invBS(t - 29, t), y: invBS(y0, t), a: invBS(t - 364, t) }, quoteT: Math.min(...live.map(h => (S.invest.cache[h.sym] || {}).t || Infinity)) };
  /* comptes courants : soldes saisis et leur variabilité sur 90 jours */
  const cd = []; for (let d = t - 90; d <= t; d++) cd.push(d);
  const cV = cd.map(d => d >= S.anchor ? E.total(S) : E.stepAt(S.history, d)), first = (S.history[0] || {}).i, cSt = E.seriesStats(cV.filter((_, k) => first != null && cd[k] >= first));
  const cpt = { v: E.total(S), banks: (S.banks || []).map(b => ({ b, v: b.balance || 0 })), days: cd, V: cV, st: cSt, first };
  const C = S.collect, col = D.col ? { v: D.col, G: colGain(C), src: C.src || 'valeur saisie', t: C.t, hist: (C.hist || []).filter(h => h.i >= Z.days[0] && h.v > 0) } : null;
  const plans = typeof E.progPlans === 'function' ? E.progPlans(S, t) : [];
  return { t, D, Z, blocks, total, TV, kb, kz, at30, liv, inv, cpt, col, plans, mSteps: E.monthSteps(Z.days, TV, E.mkey), it: liv.reduce((s, x) => s + x.it.total, 0), itAcq: liv.reduce((s, x) => s + (x.it.acquired || 0), 0) };
}

/* ---------- mise en page ---------- */
function rpBuild(o, R) {
  R = R || rpData(o);
  const doc = Pdf.pdfDoc(window.PDFF), W = doc.W, H = doc.H, X0 = 50, X1 = W - 50, CW = X1 - X0, TOP = 78, BOT = H - 58;
  const INK = '#101114', G1 = '#575A63', G2 = '#8A8D96', RULE = '#E3E4E8', RULE2 = '#D9DBE1', SURF = '#F4F5F7', UP = o.mono ? INK : '#0F7A36', DOWN = o.mono ? INK : '#C8261B', ACC = o.mono ? INK : '#2236D9';
  const COL = o.mono ? { cpt: '#101114', liv: '#575A63', inv: '#8A8D96', col: '#C4C6CC' } : { cpt: '#2236D9', liv: '#0F7A36', inv: '#D69C00', col: '#C2428A' };
  const SHADES = o.mono ? ['#575A63', '#8A8D96', '#B4B6BD', '#D2D4D9', '#3A3C42'] : ['#0F7A36', '#4E9E64', '#8CC79B', '#1F5E35', '#B9DDC2'];
  const LSH = o.mono ? ['#101114', '#575A63', '#8A8D96', '#B4B6BD', '#D2D4D9'] : ['#D69C00', '#2236D9', '#0E8A9A', '#7B4FD6', '#C2428A', '#575A63'];
  const M = c => o.round ? fmt(Math.round(c / 100) * 100).replace(',00', '') : fmt(c), SG = c => (c > 0 ? '+' : '') + M(c), PC = (v, d) => v == null || !isFinite(v) ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v), d == null ? 1 : d) + ' %';
  const tc = v => v > 0 ? UP : v < 0 ? DOWN : G1, rgLab = { '6mo': 'sur 6 mois', '1y': 'sur 1 an', '5y': 'depuis le ' + dShort(R.Z.days[0]) }[o.range];
  /* variations du total : sur la période, ou depuis que tous les blocs sont suivis (rpData, kb) ; aucune si trop récent */
  const vLab = R.kb == null ? null : R.kb === 0 ? rgLab : 'depuis le ' + dShort(R.Z.days[R.kb]);
  let pg = null, y = 0, secN = 0;
  const newPage = () => { pg = doc.page(); y = TOP; if (doc.pages.length > 1) { pg.text(X0, 46, 'BILAN DE PATRIMOINE', { f: 'sb', s: 6.8, c: G2, ls: .7 }); pg.text(X1, 46, 'Situation au ' + dLong(R.t), { s: 7, c: G2, a: 'r' }); pg.line(X0, 54, X1, 54, { c: RULE, lw: .6 }); } };
  const need = h => { if (!pg || y + h > BOT) newPage(); };
  const cap = (x, yy, s, st) => pg.text(x, yy, String(s).toUpperCase(), Object.assign({ f: 'sb', s: 6.8, c: G2, ls: .7 }, st || {}));
  const para = (s, st) => { st = st || {}; const size = st.s || 8.5, lh = size * 1.45, L = doc.wrap(s, st.f || 'r', size, st.w || CW); need(L.length * lh); L.forEach(l => { pg.text(st.x || X0, y + size, l, { f: st.f || 'r', s: size, c: st.c || G1 }); y += lh; }); return L.length * lh; };
  const label = (s, gap) => { need(34); y += gap == null ? 14 : gap; cap(X0, y, s); y += 10; };
  /* une section ouvre une page, sauf si la place restante suffit à sa hauteur estimée (est) */
  function section(title, sub, est) {
    if (!pg || BOT - y < (est || 1e4) + 40) newPage(); else y += 36; secN++;
    pg.text(X0, y + 8, String(secN).padStart(2, '0'), { f: 'sb', s: 8, c: ACC, ls: .5 }); pg.mark(title, y);
    pg.text(X0, y + 34, title, { f: 'num', s: 26, c: INK }); y += 44;
    if (sub) { pg.text(X0, y + 6, doc.fit(sub, 'r', 8.5, CW), { s: 8.5, c: G1 }); y += 12; }
    y += 6; pg.line(X0, y, X1, y, { c: INK, lw: .8 }); y += 6;
  }
  /* rangée de chiffres clés : libellé en capitales, valeur en grand, précision dessous ; filets verticaux entre les cases */
  function kpis(K) {
    const n = K.length, w = CW / n, h = 56; need(h + 8); y += 8;
    K.forEach((k, i) => { const x = X0 + i * w + (i ? 12 : 0); if (i) pg.line(X0 + i * w, y + 2, X0 + i * w, y + h - 4, { c: RULE, lw: .6 }); cap(x, y + 9, k.l);
      pg.text(x, y + 33, doc.fit(k.v, 'num', 19, w - 16), { f: 'num', s: 19, c: k.c || INK }); if (k.s) pg.text(x, y + 47, doc.fit(k.s, 'r', 7.5, w - 16), { s: 7.5, c: k.sc || G1 }); });
    y += h;
  }
  /* tableau : colonnes { l, w (poids), a: 'l'|'r' }, cellules texte ou { t, c, f, dot, bar } ; en-tête répété après un saut de page */
  function table(cols, rows, opt) {
    opt = opt || {}; const tw = cols.reduce((s, c) => s + c.w, 0), ws = cols.map(c => c.w / tw * CW), xs = ws.map((_, i) => X0 + ws.slice(0, i).reduce((s, v) => s + v, 0)), rh = opt.rh || 19;
    const hdr = () => { cols.forEach((c, i) => cap(c.a === 'r' ? xs[i] + ws[i] : xs[i] + (i ? 6 : 0), y + 9, c.l, { a: c.a === 'r' ? 'r' : 'l', s: 6.3 })); y += 14; pg.line(X0, y, X1, y, { c: RULE2, lw: .6 }); };
    need(14 + rh * Math.min(rows.length, 2) + 4); y += 4; hdr();
    const cell = (v, i, f, yy) => { const c = cols[i], o2 = v != null && typeof v === 'object' ? v : { t: v }, x = c.a === 'r' ? xs[i] + ws[i] : xs[i] + (i ? 6 : 0); let left = x;
      if (o2.dot) { pg.rect(x, yy - 6.4, 7, 7, { fill: o2.dot, r: 1.6 }); left += 12; }
      if (o2.bar != null) { const bw = Math.min(46, ws[i] * .42), bx = xs[i] + ws[i] - bw; pg.rect(bx, yy - 5, bw, 3.2, { fill: RULE, r: 1.6 }); pg.rect(bx, yy - 5, Math.max(1.6, bw * Math.min(1, o2.bar)), 3.2, { fill: o2.barC || ACC, r: 1.6 }); }
      const room = (o2.bar != null ? ws[i] - Math.min(46, ws[i] * .42) - 8 : ws[i] - 8) - (left - x);
      const txt = doc.fit(o2.t == null ? '' : String(o2.t), o2.f || f, 8.3, room); pg.text(o2.bar != null && c.a === 'r' ? xs[i] + ws[i] - Math.min(46, ws[i] * .42) - 6 : left, yy, txt, { f: o2.f || f, s: 8.3, c: o2.c || INK, a: c.a === 'r' ? 'r' : 'l' });
      if (o2.sub) pg.text(c.a === 'r' ? x : left, yy + 9, doc.fit(o2.sub, 'r', 6.8, room), { s: 6.8, c: o2.subC || G2, a: c.a === 'r' ? 'r' : 'l' }); };
    rows.forEach(r => { const h2 = r.some(v => v && typeof v === 'object' && v.sub) ? rh + 8 : rh; if (y + h2 > BOT) { newPage(); hdr(); } r.forEach((v, i) => cell(v, i, 'r', y + 12.5)); y += h2; pg.line(X0, y, X1, y, { c: RULE, lw: .45 }); });
    if (opt.total) { need(rh + 2); pg.line(X0, y, X1, y, { c: INK, lw: .7 }); opt.total.forEach((v, i) => cell(v, i, 'sb', y + 13)); y += rh + 2; }
  }
  /* barre empilée d'une répartition */
  function stackBar(parts, h) {
    const tot = parts.reduce((s, p) => s + Math.max(0, p.v), 0); if (!tot) return; need(h + 6); let x = X0;
    parts.forEach((p, i) => { const w = Math.max(0, p.v) / tot * CW; if (w < .2) return; pg.rect(x, y, Math.max(.6, w - (i < parts.length - 1 ? 1.5 : 0)), h, { fill: p.c, r: Math.min(2, w / 2) }); x += w; });
    y += h + 6;
  }
  /* graduations « rondes » d'un axe */
  const niceStep = span => { const raw = span / 4, p = Math.pow(10, Math.floor(Math.log10(raw || 1))), m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };
  const axisM = c => { const e = Math.round(c / 100); return Math.abs(e) >= 10000 ? num(e / 1000, Math.abs(e) % 1000 ? 1 : 0).replace(',0', '') + ' k€' : e.toLocaleString('fr-FR').replace(/ | /g, ' ') + ' €'; };
  /* courbe : days, séries { v (centimes), c, area, dash, lw } ; stack : empilées depuis 0 ; base : plancher de l'axe */
  function chart(x, yy, w, h, days, series, opt) {
    opt = opt || {}; const n = days.length; if (n < 2) { pg.rect(x, yy, w, h, { fill: SURF, r: 4 }); pg.text(x + w / 2, yy + h / 2 + 3, opt.empty || 'Courbe indisponible', { s: 8, c: G2, a: 'c' }); return; }
    let lay = series; if (opt.stack) { let acc = days.map(() => 0); lay = series.map(s => { const lo = acc, hi = acc.map((a, k) => a + s.v[k]); acc = hi; return Object.assign({}, s, { lo, hi }); }); }
    const all = lay.flatMap(s => s.hi || s.v).filter(v => v != null); let lo = opt.stack || opt.zero ? 0 : Math.min(...all), hi = Math.max(...all); if (hi === lo) { hi += 100; lo = Math.max(0, lo - 100); }
    const st = niceStep(hi - lo); let a0 = Math.floor(lo / st) * st, a1 = Math.ceil(hi / st) * st; if (opt.stack || opt.zero) a0 = Math.min(0, a0);
    const lw0 = Math.max(...[a0, a1].map(v => doc.width(axisM(v), 'r', 6.5))) + 6, px = x + lw0, pw = w - lw0, X = k => px + k / (n - 1) * pw, Y = v => yy + h - (v - a0) / (a1 - a0) * h;
    for (let v = a0; v <= a1 + st / 2; v += st) { pg.line(px, Y(v), px + pw, Y(v), { c: v === 0 ? RULE2 : '#EEEFF2', lw: v === 0 ? .7 : .5 }); pg.text(px - 6, Y(v) + 2.3, axisM(v), { s: 6.5, c: G2, a: 'r' }); }
    lay.forEach(s => {
      const top = s.hi || s.v, pts = top.map((v, k) => [X(k), Y(v)]);
      if (s.area || opt.stack) { const bot = s.lo ? s.lo.map((v, k) => [X(k), Y(v)]).reverse() : [[X(n - 1), Y(Math.max(a0, 0))], [X(0), Y(Math.max(a0, 0))]]; pg.path([['M', ...pts[0]], ...pts.slice(1).map(p => ['L', ...p]), ...bot.map(p => ['L', ...p]), ['Z']], { fill: s.c, op: s.op || (opt.stack ? .22 : .1) }); }
      pg.path([['M', ...pts[0]], ...pts.slice(1).map(p => ['L', ...p])], { stroke: s.c, lw: s.lw || 1.1, dash: s.dash, join: 'round', cap: 'round' });
    });
    if (opt.total) { const pts = opt.total.map((v, k) => [X(k), Y(v)]); pg.path([['M', ...pts[0]], ...pts.slice(1).map(p => ['L', ...p])], { stroke: INK, lw: 1.3, join: 'round', cap: 'round' }); }
    /* dates : début, milieu, fin */
    const ticks = n > 2 ? [0, Math.round((n - 1) / 3), Math.round((n - 1) * 2 / 3), n - 1] : [0, n - 1], span = days[n - 1] - days[0];
    ticks.forEach((k, j) => { const lab = span > 120 ? MOIS_C[E.parts(days[k]).m] + ' ' + E.parts(days[k]).y : dm(days[k]); pg.text(X(k), yy + h + 10, lab, { s: 6.5, c: G2, a: j === 0 ? 'l' : j === ticks.length - 1 ? 'r' : 'c' }); });
  }
  const legend = (items, yy) => { let x = X0; items.forEach(([l, c, dash]) => { if (dash) pg.line(x, yy - 2.6, x + 10, yy - 2.6, { c, lw: 1.1, dash: [2, 1.5] }); else pg.rect(x, yy - 6, 7, 7, { fill: c, r: 1.6 }); pg.text(x + 12, yy, l, { s: 7.5, c: G1 }); x += 12 + doc.width(l, 'r', 7.5) + 14; }); };

  /* ===== page 1 : la synthèse ===== */
  newPage();
  cap(X0, 64, 'Solde · bilan de patrimoine', { c: ACC });
  pg.text(X0, 100, doc.fit(o.title || 'Bilan de patrimoine', 'num', 34, CW), { f: 'num', s: 34 });
  pg.text(X0, 118, 'Situation au ' + dLong(R.t) + (o.sub ? ' · ' + o.sub : ''), { s: 10.5, c: G1 }); pg.mark('Synthèse', 64);
  y = 132; pg.line(X0, y, X1, y, { c: INK, lw: .8 });
  /* le total et ses variations */
  y += 22; cap(X0, y, 'Patrimoine total'); pg.text(X0, y + 44, M(R.total), { f: 'num', s: 48 });
  const vx = X0 + CW * .58, base = vLab ? R.TV[R.kb] : 0, vr = (R.at30 != null ? [['Sur 30 jours', R.total - R.at30]] : []).concat(vLab ? [[vLab[0].toUpperCase() + vLab.slice(1), R.total - base]] : []);
  if (vLab && base > 0) vr.push(['En pourcentage', null, PC((R.total / base - 1) * 100), tc(R.total - base)]);
  vr.forEach(([l, v, txt, col], i) => { const yy = y + 14 + i * 20; pg.text(vx, yy, l, { s: 8.5, c: G1 }); pg.text(X1, yy, txt || SG(v), { f: 'sb', s: 9.5, c: col || tc(v), a: 'r' }); if (i < vr.length - 1) pg.line(vx, yy + 6, X1, yy + 6, { c: RULE, lw: .45 }); });
  y += 66;
  /* répartition */
  label('Répartition', 10); stackBar(R.blocks.map(b => ({ v: b.v, c: COL[b.k] })), 9);
  const vc = v => v == null ? { t: '–', c: G2 } : { t: SG(v), c: tc(v) };
  /* sans base commune (un bloc sans historique), pas de colonne de variation plutôt qu'une colonne de tirets */
  const vCol = vLab ? [{ l: R.kb === 0 ? rgLab.replace(/^sur/, 'Sur') : 'Depuis le ' + dm(R.Z.days[R.kb]), w: 2.6, a: 'r' }] : [];
  table([{ l: 'Bloc', w: 4 }, { l: 'Montant', w: 2.2, a: 'r' }, { l: 'Part', w: 1.2, a: 'r' }].concat(vCol),
    R.blocks.map(b => [{ t: b.l, dot: COL[b.k] }, M(b.v), R.total ? num(b.v / R.total * 100, 1) + ' %' : '–'].concat(vLab ? [vc(b.ch)] : [])), { total: ['Total', M(R.total), '100 %'].concat(vLab ? [vc(R.total - base)] : []), rh: 18 });
  /* évolution */
  const kz = R.kz, cut = V => V.slice(kz);
  label('Évolution ' + (kz ? 'depuis le ' + dShort(R.Z.days[kz]) : rgLab), 16); need(176);
  chart(X0, y + 4, CW, 124, cut(R.Z.days), R.blocks.map(b => ({ v: cut(b.V), c: COL[b.k] })), { stack: true, total: cut(R.TV), empty: 'Pas encore assez d\'historique' }); y += 142;
  legend(R.blocks.map(b => [b.l, COL[b.k]]).concat([['Total', INK, true]]), y + 12); y += 18;
  /* chiffres clés */
  const livT = R.liv.reduce((s, x) => s + x.v, 0), invT = R.inv.v + (R.D.colCat === 'invest' ? R.D.col : 0), lat = (R.inv.g || 0) + (R.col && R.col.G ? R.col.G.g : 0);
  /* seulement les chiffres qui existent : sans Bourse ni livret, une case à 0 € ne dit rien */
  const KP = [{ l: 'Disponible', v: M(R.D.cpt + livT), s: R.D.p.noCpt ? 'livrets' : R.liv.length ? 'comptes et livrets' : 'comptes courants' }];
  if (invT > 0) KP.push({ l: 'Investi', v: M(invT), s: 'varie avec les marchés' });
  if ((R.inv.v > 0 && R.inv.g != null) || (R.col && R.col.G)) KP.push({ l: 'Plus-values latentes', v: SG(lat), c: tc(lat), s: 'gagnées à la vente seulement' });
  if (R.liv.length) KP.push({ l: 'Intérêts ' + E.parts(R.t).y, v: M(R.it), s: 'estimés, versés le 31 décembre' });
  if (KP.length > 1) kpis(KP);
  /* échéances et repères : un tableau, pas de phrases */
  const RQ = [];
  R.inv.accts.filter(x => x.clock && !x.clock.done).forEach(x => RQ.push({ i: x.clock.at, r: [{ t: envName(x.a.env), sub: x.a.bank || '' }, 'Fiscalité : ' + x.clock.years + ' ans', dShort(x.clock.at), '–'] }));
  R.liv.filter(x => x.clock && !x.clock.done).forEach(x => RQ.push({ i: x.clock.at, r: [{ t: x.label, sub: x.a.bank || '' }, 'Fiscalité : 8 ans', dShort(x.clock.at), '–'] }));
  if (R.it > 0) { const d31 = E.monthDay(E.parts(R.t).y, 11, 31); RQ.push({ i: d31, r: ['Intérêts des livrets', 'Versement, estimé', dShort(d31), { t: M(R.it), sub: 'dont ' + M(R.itAcq) + ' acquis' }] }); }
  R.plans.forEach(p => RQ.push({ i: p.next != null ? p.next : 1e9, r: [{ t: p.label, sub: p.kind === 'inv' ? 'Bourse' : 'Épargne' }, 'Versement programmé, ' + (p.every > 1 ? 'tous les ' + p.every + ' mois' : 'mensuel'), p.next != null ? dShort(p.next) : '–', M(p.a)] }));
  RQ.sort((a, b) => a.i - b.i);
  R.liv.filter(x => x.ty.cap && x.v >= x.ty.cap).forEach(x => RQ.push({ r: [{ t: x.label, sub: x.a.bank || '' }, 'Plafond atteint', '–', M(x.ty.cap)] }));
  if (RQ.length) { label('Échéances et repères', 16); table([{ l: 'Objet', w: 4.4 }, { l: 'Nature', w: 3 }, { l: 'Date', w: 1.8, a: 'r' }, { l: 'Montant', w: 2.2, a: 'r' }], RQ.map(q => q.r)); }

  /* ===== comptes courants ===== */
  if (o.sec.cpt && R.cpt.banks.length) {
    section('Comptes courants', 'Soldes au ' + dShort(S.anchor) + (R.D.p.noCpt ? ' · hors total, comme sur l\'écran Patrimoine' : ''), 280 + 19 * R.cpt.banks.length);
    const st = R.cpt.st; kpis([{ l: 'Solde total', v: M(R.cpt.v) }, { l: 'Moyenne', v: st ? M(Math.round(st.mean)) : '–', s: R.cpt.first != null && R.cpt.first > R.t - 90 ? 'depuis le ' + dShort(R.cpt.first) : 'sur 90 jours' }, { l: 'Écart type', v: st && st.n > 10 ? M(Math.round(st.sd)) : '–' }, { l: 'Plus bas', v: st ? M(st.min) : '–' }, { l: 'Plus haut', v: st ? M(st.max) : '–' }]);
    table([{ l: 'Compte', w: 5 }, { l: 'Nature', w: 3 }, { l: 'Solde', w: 2.4, a: 'r' }, { l: 'Part', w: 1.4, a: 'r' }],
      R.cpt.banks.map(x => [{ t: x.b.name, dot: COL.cpt }, x.b.kind === 'wallet' ? 'Carte prépayée' + (x.b.out ? ', hors budget' : '') : 'Compte courant', M(x.v), x.b.out || !R.cpt.v ? '–' : num(x.v / R.cpt.v * 100, 1) + ' %']), { total: ['Total', '', M(R.cpt.v), '100 %'] });
    label(R.cpt.first != null && R.cpt.first > R.t - 90 ? 'Solde des comptes depuis le ' + dShort(R.cpt.first) : 'Solde des comptes sur 90 jours', 16); need(140);
    const k0 = R.cpt.first != null ? Math.max(0, R.cpt.days.findIndex(d => d >= R.cpt.first)) : 0;
    chart(X0, y + 4, CW, 104, R.cpt.days.slice(k0), [{ v: R.cpt.V.slice(k0), c: COL.cpt, area: true }], { empty: 'Pas encore de soldes saisis' }); y += 122;
  }

  /* ===== épargne ===== */
  if (o.sec.liv && R.liv.length) {
    section('Épargne', 'Soldes au ' + dShort(R.t) + ' · intérêts versés le 31 décembre', 345 + 27 * R.liv.length + (o.sec.flows ? 80 + 19 * R.liv.length : 0));
    const wr = livT ? R.liv.reduce((s, x) => s + x.v * (x.r || 0), 0) / livT : 0, fl12 = R.liv.reduce((s, x) => s + x.f12.net, 0);
    kpis([{ l: 'Total', v: M(livT) }, { l: 'Intérêts ' + E.parts(R.t).y, v: M(R.it), s: 'estimés, dont ' + M(R.itAcq) + ' acquis' }, { l: 'Taux moyen', v: num(wr, 2) + ' %', s: 'pondéré par les soldes' }, { l: 'Versé net, 12 mois', v: SG(fl12), c: tc(fl12), s: 'versements moins retraits' }]);
    table([{ l: 'Produit', w: 4.2 }, { l: 'Taux', w: 1.3, a: 'r' }, { l: 'Solde', w: 2.2, a: 'r' }, { l: 'Plafond', w: 2.7, a: 'r' }, { l: 'Intérêts ' + E.parts(R.t).y, w: 2, a: 'r' }],
      R.liv.map((x, i) => [{ t: x.label, dot: SHADES[i % SHADES.length], sub: (x.a.bank || x.ty.label) + (x.clock ? ' · ' + (x.clock.done ? 'plus de 8 ans' : '8 ans le ' + dShort(x.clock.at)) : '') }, x.a.type === 'av' ? 'fonds €' : num(x.r || 0, 2) + ' %', M(x.v),
        x.ty.cap ? { t: M(x.ty.cap).replace(',00', ''), bar: x.v / x.ty.cap, barC: x.v >= x.ty.cap ? (o.mono ? INK : '#0F7A36') : SHADES[i % SHADES.length] } : '–', M(x.it.total)]),
      { total: ['Total', num(wr, 2) + ' %', M(livT), '', M(R.it)] });
    label('Évolution ' + rgLab, 16); need(150);
    chart(X0, y + 4, CW, 112, R.Z.days, R.liv.map((x, i) => ({ v: R.Z.liv[i], c: SHADES[i % SHADES.length] })), { stack: true, empty: 'Pas encore assez d\'historique' }); y += 130;
    legend(R.liv.map((x, i) => [x.label, SHADES[i % SHADES.length]]), y + 12); y += 16;
    if (o.sec.flows) {
      label('Mouvements', 18);
      table([{ l: 'Produit', w: 4.2 }, { l: '30 derniers jours', w: 2.4, a: 'r' }, { l: 'Depuis le 1er janvier', w: 2.6, a: 'r' }, { l: '12 mois', w: 2.2, a: 'r' }],
        R.liv.map((x, i) => [{ t: x.label, dot: SHADES[i % SHADES.length] }, ...[x.f30, x.fY, x.f12].map(f => f.n ? { t: SG(f.net), c: tc(f.net) } : { t: '–', c: G2 })]),
        { total: ['Total', ...['f30', 'fY', 'f12'].map(k => { const v = R.liv.reduce((s, x) => s + x[k].net, 0); return { t: SG(v), c: tc(v) }; })] });
    }
  }

  /* ===== Bourse ===== */
  const IV = R.inv;
  if (o.sec.inv && (IV.accts.length || IV.lines.length)) {
    section('Bourse', IV.quoteT < Infinity ? 'Cours du ' + dShort(E.toDay(new Date(IV.quoteT).toISOString().slice(0, 10))) + ' · plus-values latentes, acquises à la vente' : '');
    const ver = IV.v - (IV.g || 0);
    const KB = [{ l: 'Valeur', v: M(IV.v) }, { l: 'Coût d\'achat', v: IV.g != null ? M(ver) : '–', s: 'frais compris' },
      { l: 'Plus-value latente', v: IV.g != null ? SG(IV.g) : '–', c: tc(IV.g), s: IV.g != null && ver > 0 ? PC(IV.g / ver * 100) + ' sur le coût' : '' }, { l: 'Rendement annuel', v: IV.tri != null ? PC(IV.tri * 100) : '–', c: IV.tri != null ? tc(IV.tri) : INK, s: 'TRI' }];
    if (IV.fees && IV.fees.tot) KB.push({ l: 'Frais annuels', v: M(Math.round(IV.fees.tot * 100)), s: num(IV.fees.pct, 2) + ' % · estimés' });
    kpis(KB);
    table([{ l: 'Compte', w: 3.2 }, { l: 'Ouvert le', w: 1.8 }, { l: 'Fiscalité', w: 2.3 }, { l: 'Versé', w: 2, a: 'r' }, { l: 'Valeur', w: 2, a: 'r' }, { l: 'Plus-value', w: 2, a: 'r' }],
      IV.accts.map(x => [{ t: envName(x.a.env), dot: ENVCOL[x.a.env] && !o.mono ? ENVCOL[x.a.env] : COL.inv, sub: (x.a.bank || '') + (x.n ? ' · ' + x.n + ' ligne' + (x.n > 1 ? 's' : '') : '') }, x.a.open ? dShort(x.a.open) : '–',
        x.clock ? { t: x.clock.done ? x.clock.years + ' ans passés' : x.clock.years + ' ans le ' + dShort(x.clock.at), c: x.clock.done ? UP : INK } : x.a.env === 'PER' && x.a.retire ? 'bloqué jusqu\'en ' + x.a.retire : '–', x.capDep != null ? { t: M(x.capDep), sub: 'plafond ' + M(PEA_CAP).replace(',00', '') } : x.dep != null ? M(x.dep) : '–', M(x.v), x.g != null ? { t: SG(x.g), c: tc(x.g) } : '–']),
      { total: ['Total', '', '', '', M(IV.v), IV.g != null ? { t: SG(IV.g), c: tc(IV.g) } : ''] });
    /* courbes : la période, puis les 30 derniers jours */
    label('Évolution ' + rgLab + ' · 30 derniers jours', 16); need(150);
    const wA = CW * .62 - 10, cur = IV.cur, m1 = IV.m1;
    chart(X0, y + 4, wA, 112, cur.map(p => p.t), [{ v: cur.map(p => p.v), c: COL.inv, area: true }, { v: cur.map(p => p.b), c: G1, dash: [3, 2], lw: .9 }], { empty: BR ? (rpBusy(o) ? 'Cours en cours de lecture' : 'Cours indisponibles') : 'Courbe disponible dans l\'app Android' });
    chart(X0 + CW * .62 + 10, y + 4, CW * .38 - 10, 112, m1.map(p => p.t), [{ v: m1.map(p => p.v), c: COL.inv, area: true }], { empty: BR ? (rpBusy(o) ? 'Cours en cours de lecture' : 'Cours indisponibles') : 'Indisponible' }); y += 130;
    legend([['Valeur', COL.inv], ['Versé', G1, true]], y + 12); if (m1.length > 1) { const d = m1[m1.length - 1].v - m1[0].v; pg.text(X1, y + 12, '30 jours : ' + SG(d) + ' (' + PC(m1[0].v ? d / m1[0].v * 100 : 0) + ')', { s: 7.5, c: tc(d), a: 'r' }); } y += 16;
    if (o.sec.flows) { label('Versements', 18); table([{ l: 'Période', w: 4 }, { l: 'Achats moins ventes', w: 3, a: 'r' }], [['30 derniers jours', SG(IV.f30)], ['Depuis le 1er janvier', SG(IV.fY)], ['12 derniers mois', SG(IV.f12)]], { rh: 17 }); }
    if (o.sec.lines && IV.lines.length) {
      label('Composition', 18); const tv = IV.lines.reduce((s, l) => s + l.ve, 0);
      stackBar(IV.lines.map((l, i) => ({ v: l.ve, c: LSH[i % LSH.length] })), 7);
      table([{ l: 'Ligne', w: 4.4 }, { l: 'Qté', w: 1, a: 'r' }, { l: 'Prix moyen', w: 1.8, a: 'r' }, { l: 'Cours', w: 1.7, a: 'r' }, { l: 'Valeur', w: 2, a: 'r' }, { l: 'Poids', w: 1.2, a: 'r' }, { l: 'Plus-value', w: 2.1, a: 'r' }],
        IV.lines.map((l, i) => { const cu = l.q.cur || 'EUR', sym = cu === 'EUR' ? ' €' : ' ' + cu; return [{ t: shortName(l.h), dot: LSH[i % LSH.length], sub: (isUnlisted(l.h) ? 'non coté' : l.h.sym) + (l.acc ? ' · ' + envName(l.acc.env) : '') }, num(l.qty, l.qty % 1 ? 3 : 0), l.h.pru ? num(l.h.pru, 2) + (l.h.pruCur === 'EUR' ? ' €' : sym) : '–', l.q.price != null ? num(l.q.price, 2) + sym : '–', M(l.ve), tv ? num(l.ve / tv * 100, 1) + ' %' : '–', l.ge != null ? { t: SG(l.ge), c: tc(l.ge), sub: PC(l.gp) } : '–']; }));
    }
    if (o.sec.risk) {
      label('Performance et risque sur un an, hors versements', 18);
      const K = IV.risk;
      if (K) {
        kpis([{ l: 'Rendement', v: PC(K.twr), c: tc(K.twr), s: 'pondéré par le temps' }, { l: 'Volatilité', v: num(K.vol, 1) + ' %', s: 'annualisée' }, { l: 'Pire baisse', v: PC(K.dd * 100), c: K.dd < 0 ? DOWN : INK, s: K.ddT ? 'creux le ' + dShort(K.ddT) : 'aucune' }, { l: 'Meilleur jour', v: PC(K.best.r * 100, 2), c: UP, s: 'pire : ' + PC(K.worst.r * 100, 2) + ' le ' + dm(K.worst.t) }]);
        need(130); y += 6; chart(X0, y + 4, CW, 92, K.idx.map(p => p.t), [{ v: K.idx.map(p => Math.round(p.v * 100)), c: ACC }], {}); y += 108;
      } else para(BR ? (rpBusy(o) ? 'Les cours d\'un an sont en cours de lecture.' : 'Pas assez de cours sur un an pour mesurer le risque.') : 'Calculé dans l\'app Android, qui lit les cours.', { s: 8 });
    }
  }

  /* ===== collection ===== */
  if (o.sec.col && R.col) {
    section('Collection', (R.col.src === 'ZebraDex' ? 'ZebraDex' : 'Valeur saisie') + (R.col.t ? ' · relevé le ' + dShort(E.toDay(new Date(R.col.t).toISOString().slice(0, 10))) : '') + ' · valeur de marché estimée', R.col.hist.length > 1 ? 250 : 130);
    const G = R.col.G; kpis([{ l: 'Valeur', v: M(R.col.v) }, { l: 'Prix d\'achat', v: G ? M(G.cost) : '–' }, { l: 'Plus-value latente', v: G ? SG(G.g) : '–', c: G ? tc(G.g) : INK, s: G ? PC(G.p, 0) + ' sur l\'achat' : '' }, { l: 'Part du patrimoine', v: R.total ? num(R.col.v / R.total * 100, 1) + ' %' : '–' }]);
    const Hc = R.col.hist; if (Hc.length > 1) { label('Valeur ' + rgLab, 16); need(130); const dd = [], vv = []; for (let d = Hc[0].i; d <= R.t; d++) { dd.push(d); vv.push(E.stepAt(Hc, d)); } vv[vv.length - 1] = R.col.v; chart(X0, y + 4, CW, 96, dd, [{ v: vv, c: COL.col, area: true }], {}); y += 112; }
  }

  /* ===== méthode : un tableau bref, sans phrases ===== */
  if (o.sec.notes) {
    const qd = R.inv.quoteT < Infinity ? dShort(E.toDay(new Date(R.inv.quoteT).toISOString().slice(0, 10))) : '–';
    const N = [[R.cpt.banks.length && !R.D.p.noCpt, 'Comptes courants', 'Saisie dans Solde', dShort(S.anchor), 'Solde de la dernière saisie'],
      [R.liv.length, 'Livrets', 'Saisie, virements programmés', dShort(R.t), 'Intérêts par quinzaines, taux en vigueur'],
      [R.inv.accts.length || R.inv.lines.length, 'Bourse', 'Ordres saisis, Yahoo Finance', qd, 'Prix de revient frais compris, change BCE'],
      [R.col, 'Collection', R.col ? (R.col.src === 'ZebraDex' ? 'ZebraDex' : 'Saisie') : '', R.col && R.col.t ? dShort(E.toDay(new Date(R.col.t).toISOString().slice(0, 10))) : '–', 'Valeur de marché estimée'],
      [R.inv.accts.some(x => x.clock) || R.liv.some(x => x.clock), 'Fiscalité', 'Date d\'ouverture saisie', '–', 'Montants bruts, avant impôts']].filter(r => r[0]);
    section('Méthode et sources', '', 70 + 19 * N.length);
    table([{ l: 'Bloc', w: 2.6 }, { l: 'Source', w: 3.6 }, { l: 'Date', w: 1.8 }, { l: 'Calcul', w: 4.4 }], N.map(r => r.slice(1).map((v, k) => k ? v : { t: v, f: 'sb' })));
  }

  /* pieds de page : mention et numéro, une fois toutes les pages connues */
  doc.pages.forEach((P, k) => { P.line(X0, H - 40, X1, H - 40, { c: RULE, lw: .5 }); P.text(X0, H - 28, 'Établi avec Solde le ' + dLong(R.t) + ' · données saisies · montants indicatifs', { s: 6.8, c: G2 }); P.text(X1, H - 28, (k + 1) + ' / ' + doc.pages.length, { f: 'sb', s: 6.8, c: G1, a: 'r' }); });
  return doc;
}
/* Patrimoine · bilan PDF, modèle « Comptable » (rpCompta) : un état du patrimoine dense, en tableaux seuls, mêmes données que rpBuild.
   Dépend de : rpData (rapport.js), Pdf.pdfDoc (calc/pdf.js), E.parts, E.mkey, envName, shortName, isUnlisted, PEA_CAP.
   Règles : aucune couleur, aucune courbe, aucune phrase. Montants en euros sans symbole, deux décimales (ou arrondis), alignés à
   droite ; dates JJ/MM/AAAA ; tableaux encadrés, en-têtes sur fond gris, sous-totaux et total en gras. Le récapitulatif, l'évolution
   et les échéances sont toujours là ; les autres parties suivent les choix de l'écran (o.sec). Rien ici n'écrit dans S. */
function rpCompta(o, R) {
  R = R || rpData(o);
  const doc = Pdf.pdfDoc(window.PDFF), W = doc.W, Hp = doc.H, X0 = 36, X1 = W - 36, CW = X1 - X0, BOT = Hp - 42;
  const INK = '#101114', G1 = '#575A63', G2 = '#8A8D96', GRID = '#B4B6BD', HEAD = '#E9EAEE', SUBF = '#F4F5F7';
  const FS = 7.1, RH = 11.4, y0 = E.parts(R.t).y;
  /* formats : nombres à la française, espace insécable entre milliers */
  const nb = (v, d) => { const s = Math.abs(v).toFixed(d).split('.'); return (v < 0 && Math.abs(v) >= Math.pow(10, -d) / 2 ? '−' : '') + s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (d ? ',' + s[1] : ''); };
  const Mo = c => c == null ? '' : nb((o.round ? Math.round(c / 100) * 100 : c) / 100, o.round ? 0 : 2);
  const SMo = c => c == null ? '' : (Math.round(c) > 0 ? '+' : '') + Mo(c);
  const Pc = (v, d) => v == null || !isFinite(v) ? '' : nb(v, d == null ? 2 : d) + ' %';
  const SPc = (v, d) => v == null || !isFinite(v) ? '' : (v > 0 ? '+' : '') + Pc(v, d);
  const D8 = i => { if (i == null) return ''; const p = E.parts(i); return String(p.d).padStart(2, '0') + '/' + String(p.m + 1).padStart(2, '0') + '/' + p.y; };
  const msDay = ms => ms && ms < Infinity ? E.toDay(new Date(ms).toISOString().slice(0, 10)) : null;
  const arr = D8(R.t);
  let pg = null, y = 0, secN = 0;

  /* pages : en-tête complet sur la première, rappel discret ensuite */
  const newPage = () => {
    pg = doc.page();
    if (doc.pages.length === 1) {
      pg.text(X0, 46, 'ÉTAT DU PATRIMOINE', { f: 'sb', s: 13, ls: .6 }); pg.text(X1, 46, 'Arrêté au ' + arr, { f: 'sb', s: 9, a: 'r' });
      pg.text(X0, 59, doc.fit(o.sub || 'Établi avec Solde à partir des données saisies', 'r', 7.5, CW * .62), { s: 7.5, c: G1 }); pg.text(X1, 59, 'Montants en euros', { s: 7.5, c: G1, a: 'r' });
      pg.line(X0, 66, X1, 66, { c: INK, lw: 1.1 }); pg.line(X0, 68.2, X1, 68.2, { c: INK, lw: .4 }); y = 74;
    } else { pg.text(X0, 34, 'État du patrimoine au ' + arr, { s: 7, c: G1 }); pg.line(X0, 39, X1, 39, { c: INK, lw: .5 }); y = 46; }
  };
  const need = h => { if (!pg || y + h > BOT) newPage(); };
  /* titre de partie : numéro, capitales, filet */
  const sec = (title, est) => { need(Math.min(est || 60, 140)); y += secN ? 13 : 6; secN++; pg.mark(title, y); pg.text(X0, y + 8, secN + '. ' + title.toUpperCase(), { f: 'sb', s: 8.2, ls: .4 }); y += 11; pg.line(X0, y, X1, y, { c: INK, lw: .7 }); y += 3; };
  const subt = (s, right) => { need(RH * 3); y += 4; pg.text(X0, y + 7.5, s, { f: 'sb', s: 7.2, c: G1 }); if (right) pg.text(X1, y + 7.5, right, { s: 6.8, c: G2, a: 'r' }); y += 10; };

  /* tableau encadré : cols { l, w (poids), a }, lignes = tableaux de cellules, ou { k: 'grp'|'sub'|'tot', c: cellules, t: libellé } */
  function tbl(cols, rows, opt) {
    opt = opt || {}; const tw = cols.reduce((s, c) => s + c.w, 0), ws = cols.map(c => c.w / tw * CW), xs = ws.map((_, i) => X0 + ws.slice(0, i).reduce((s, v) => s + v, 0));
    let top = 0;
    const put = (v, i, f, yy, col) => { const c = cols[i], t = doc.fit(v == null ? '' : String(v), f, FS, ws[i] - 6); pg.text(c.a === 'r' ? xs[i] + ws[i] - 3 : c.a === 'c' ? xs[i] + ws[i] / 2 : xs[i] + 3, yy, t, { f, s: FS, c: col || INK, a: c.a || 'l' }); };
    const head = () => { top = y; if (opt.head === false) return; pg.rect(X0, y, CW, RH, { fill: HEAD }); cols.forEach((c, i) => put(c.l, i, 'sb', y + RH - 3.4, INK)); y += RH; pg.line(X0, y, X1, y, { c: INK, lw: .45 }); };
    /* ferme le cadre de la page : traits verticaux et bord */
    const close = () => { cols.forEach((_, i) => { if (i) pg.line(xs[i], top, xs[i], y, { c: GRID, lw: .3 }); }); pg.rect(X0, top, CW, y - top, { stroke: INK, lw: .6 }); };
    need(RH * (Math.min(rows.length, 3) + 1) + 2); head();
    rows.forEach(r => {
      const k = Array.isArray(r) ? '' : r.k, cells = Array.isArray(r) ? r : r.c || [];
      if (y + RH > BOT) { close(); newPage(); head(); }
      if (k === 'sub' || k === 'grp') pg.rect(X0, y, CW, RH, { fill: SUBF });
      if (k === 'tot') pg.line(X0, y, X1, y, { c: INK, lw: .7 });
      if (k === 'grp') pg.text(X0 + 3, y + RH - 3.4, doc.fit(r.t, 'sb', FS, CW - 6), { f: 'sb', s: FS, c: G1 });
      else cells.forEach((v, i) => { const o2 = v != null && typeof v === 'object' ? v : { t: v }; put(o2.t, i, k === 'sub' || k === 'tot' || o2.b ? 'sb' : 'r', y + RH - 3.4, o2.c); });
      y += RH; if (k !== 'tot') pg.line(X0, y, X1, y, { c: GRID, lw: .3 });
    });
    close(); y += 2;
  }
  /* indicateurs : paires libellé / valeur, n paires par ligne, sans en-tête */
  const kv = (items, n) => {
    n = n || 2; const L = items.filter(Boolean); if (!L.length) return; const rows = [];
    for (let k = 0; k < L.length; k += n) { const r = []; for (let j = 0; j < n; j++) { const it = L[k + j]; r.push(it ? it[0] : '', it ? it[1] : ''); } rows.push(r); }
    const cols = []; for (let j = 0; j < n; j++) cols.push({ l: '', w: n > 2 ? 2.4 : 3.4 }, { l: '', w: n > 2 ? 1.5 : 1.6, a: 'r' });
    tbl(cols, rows.map(r => r.map((v, i) => i % 2 ? { t: v, b: true } : { t: v, c: G1 })), { head: false });
  };

  /* données communes */
  const BL = { cpt: 'Comptes courants', liv: 'Épargne réglementée', inv: 'Valeurs mobilières', col: 'Objets de collection' };
  const k30 = R.Z.days.findIndex(d => d >= R.t - 30), ok30 = R.at30 != null && k30 >= 0;
  const vHead = R.kb == null ? null : R.kb === 0 ? { '6mo': 'Var. 6 mois', '1y': 'Var. 1 an', '5y': 'Var. depuis ' + D8(R.Z.days[0]) }[o.range] : 'Var. depuis ' + D8(R.Z.days[R.kb]);
  const livT = R.liv.reduce((s, x) => s + x.v, 0), wr = livT ? R.liv.reduce((s, x) => s + x.v * (x.r || 0), 0) / livT : 0;
  const IV = R.inv, hasInv = IV.accts.length || IV.lines.length, qd = msDay(IV.quoteT);

  /* ===== 1. récapitulatif ===== */
  newPage();
  sec('Récapitulatif', 160);
  const by = k => R.blocks.find(b => b.k === k), base = R.kb != null ? R.TV[R.kb] : null;
  const rowOf = (l, v, b30, ch, bs) => [l, Mo(v), R.total ? Pc(v / R.total * 100, 1) : ''].concat(ok30 ? [SMo(v - b30)] : [], vHead ? [SMo(ch), bs > 0 ? SPc(ch / bs * 100, 1) : ''] : []);
  const grp = (t, keys) => { const B = keys.map(by).filter(Boolean); if (!B.length) return []; const v = B.reduce((s, b) => s + b.v, 0), v30 = ok30 ? B.reduce((s, b) => s + b.V[k30], 0) : 0, ch = vHead ? B.reduce((s, b) => s + b.ch, 0) : 0, bs = vHead ? B.reduce((s, b) => s + b.V[R.kb], 0) : 0;
    return [{ k: 'grp', t }].concat(B.map(b => rowOf('   ' + BL[b.k], b.v, ok30 ? b.V[k30] : 0, b.ch, vHead ? b.V[R.kb] : 0)), B.length > 1 ? [{ k: 'sub', c: rowOf('Sous-total', v, v30, ch, bs) }] : []); };
  const colInv = R.D.colCat === 'invest';
  const RW = [].concat(grp('Actifs disponibles', ['cpt', 'liv']), grp('Actifs investis', colInv ? ['inv', 'col'] : ['inv']), colInv ? [] : grp('Autres actifs', ['col']));
  RW.push({ k: 'tot', c: rowOf('TOTAL DU PATRIMOINE', R.total, R.at30 || 0, base != null ? R.total - base : 0, base || 0) });
  tbl([{ l: 'Poste', w: 3.6 }, { l: 'Montant', w: 1.7, a: 'r' }, { l: '% du total', w: 1.1, a: 'r' }].concat(ok30 ? [{ l: 'Var. 30 jours', w: 1.6, a: 'r' }] : [], vHead ? [{ l: vHead, w: 1.9, a: 'r' }, { l: 'Var. %', w: 1.1, a: 'r' }] : []), RW);
  /* indicateurs */
  const disp = R.blocks.filter(b => b.k === 'cpt' || b.k === 'liv').reduce((s, b) => s + b.v, 0), pm = R.plans.reduce((s, p) => s + p.month, 0);
  const IR = [hasInv && IV.g != null ? ['Plus-values latentes, Bourse', SMo(IV.g)] : null, R.col && R.col.G ? ['Plus-values latentes, collection', SMo(R.col.G.g)] : null,
    R.liv.length ? ['Intérêts estimés ' + y0, Mo(R.it)] : null, R.liv.length ? ['dont acquis', Mo(R.itAcq)] : null,
    R.liv.length ? ['Taux moyen pondéré, livrets', Pc(wr)] : null, IV.tri != null ? ['Rendement annuel (TRI), Bourse', SPc(IV.tri * 100)] : null,
    pm ? ['Versements programmés, par mois', Mo(pm)] : null, R.total && R.blocks.length > 1 ? ['Part disponible', Pc(disp / R.total * 100, 1)] : null].filter(Boolean);
  if (IR.length) { subt('Indicateurs'); kv(IR, 2); }

  /* ===== comptes courants ===== */
  if (o.sec.cpt && R.cpt.banks.length) {
    sec('Comptes courants' + (R.D.p.noCpt ? ' (hors total)' : ''), RH * (R.cpt.banks.length + 6));
    tbl([{ l: 'Établissement', w: 4 }, { l: 'Nature', w: 3 }, { l: 'Solde au ' + D8(S.anchor), w: 2, a: 'r' }, { l: '% des comptes', w: 1.4, a: 'r' }],
      R.cpt.banks.map(x => [x.b.name, x.b.kind === 'wallet' ? 'Carte prépayée' + (x.b.out ? ', hors budget' : '') : 'Compte courant', Mo(x.v), x.b.out || !R.cpt.v ? '' : Pc(x.v / R.cpt.v * 100, 1)]).concat([{ k: 'tot', c: ['Total', '', Mo(R.cpt.v), R.cpt.v ? Pc(100, 1) : ''] }]));
    const st = R.cpt.st;
    if (st && st.n > 1) { const f = R.cpt.first != null && R.cpt.first > R.t - 90 ? R.cpt.first : R.t - 90; subt('Statistiques du ' + D8(f) + ' au ' + arr, 'solde total, jour par jour');
      kv([['Moyenne', Mo(Math.round(st.mean))], ['Écart type', st.n > 10 ? Mo(Math.round(st.sd)) : ''], ['Minimum', Mo(st.min)], ['Maximum', Mo(st.max)]], 2); }
  }

  /* ===== épargne réglementée ===== */
  if (o.sec.liv && R.liv.length) {
    sec('Épargne réglementée', RH * (R.liv.length + 4));
    tbl([{ l: 'Produit', w: 2.6 }, { l: 'Établissement', w: 1.9 }, { l: 'Taux', w: 1, a: 'r' }, { l: 'Solde', w: 1.7, a: 'r' }, { l: 'Plafond', w: 1.6, a: 'r' }, { l: 'Utilisé', w: 1.1, a: 'r' }, { l: 'Int. acquis', w: 1.5, a: 'r' }, { l: 'Int. estimés ' + y0, w: 1.8, a: 'r' }],
      R.liv.map(x => [x.label, x.a.bank || x.ty.label || '', x.a.type === 'av' ? 'fonds €' : Pc(x.r || 0), Mo(x.v), x.ty.cap ? Mo(x.ty.cap) : '', x.ty.cap ? Pc(x.v / x.ty.cap * 100, 1) : '', Mo(x.it.acquired || 0), Mo(x.it.total)])
        .concat([{ k: 'tot', c: ['Total', '', Pc(wr), Mo(livT), '', '', Mo(R.itAcq), Mo(R.it)] }]));
  }

  /* ===== valeurs mobilières ===== */
  if (o.sec.inv && hasInv) {
    sec('Valeurs mobilières', RH * (IV.accts.length + 5));
    if (IV.accts.length) {
      subt('Comptes', qd ? 'cours au ' + D8(qd) : '');
      tbl([{ l: 'Compte', w: 1.5 }, { l: 'Établissement', w: 1.8 }, { l: 'Ouverture', w: 1.3, a: 'c' }, { l: 'Éch. fiscale', w: 1.3, a: 'c' }, { l: 'Versé net', w: 1.6, a: 'r' }, { l: 'Plafond', w: 1.6, a: 'r' }, { l: 'Valeur', w: 1.7, a: 'r' }, { l: '+/− latente', w: 1.6, a: 'r' }, { l: 'Perf.', w: 1.1, a: 'r' }],
        IV.accts.map(x => [envName(x.a.env), x.a.bank || '', D8(x.a.open), x.clock ? (x.clock.done ? 'acquise' : D8(x.clock.at)) : x.a.env === 'PER' && x.a.retire ? 'retraite' : '', Mo(x.capDep != null ? x.capDep : x.dep), x.a.env === 'PEA' ? Mo(PEA_CAP) : '', Mo(x.v), x.g != null ? SMo(x.g) : '', x.g != null && x.v - x.g > 0 ? SPc(x.g / (x.v - x.g) * 100, 1) : ''])
          .concat([{ k: 'tot', c: ['Total', '', '', '', '', '', Mo(IV.v), IV.g != null ? SMo(IV.g) : '', IV.g != null && IV.v - IV.g > 0 ? SPc(IV.g / (IV.v - IV.g) * 100, 1) : ''] }]));
    }
    if (o.sec.lines && IV.lines.length) {
      /* liquidités des comptes : la valeur des positions boucle avec celle des comptes */
      const cash = IV.accts.reduce((s, x) => s + (x.cash || 0), 0), tl = IV.lines.reduce((s, l) => s + l.ve, 0), tv = tl + cash, tg = IV.lines.reduce((s, l) => s + (l.ge || 0), 0);
      subt('Positions');
      tbl([{ l: 'Libellé', w: 2.3 }, { l: 'Code', w: 1.1 }, { l: 'Compte', w: 1.1 }, { l: 'Quantité', w: 1, a: 'r' }, { l: 'PRU', w: 1.1, a: 'r' }, { l: 'Cours', w: 1.1, a: 'r' }, { l: 'Dev.', w: .7, a: 'c' }, { l: 'Date cours', w: 1.3, a: 'c' }, { l: 'Valeur', w: 1.5, a: 'r' }, { l: '+/− latente', w: 1.5, a: 'r' }, { l: 'Perf.', w: 1.2, a: 'r' }, { l: 'Poids', w: 1.1, a: 'r' }],
        IV.lines.map(l => { const cu = l.q.cur || 'EUR'; return [shortName(l.h), isUnlisted(l.h) ? 'non coté' : l.h.sym, l.acc ? envName(l.acc.env) : '', nb(l.qty, l.qty % 1 ? 3 : 0), l.h.pru ? nb(l.h.pru, 2) : '', l.q.price != null ? nb(l.q.price, 2) : '', l.h.pruCur === 'EUR' ? 'EUR' : cu, D8(msDay(l.q.t)), Mo(l.ve), l.ge != null ? SMo(l.ge) : '', SPc(l.gp, 1), tv ? Pc(l.ve / tv * 100, 1) : '']; })
          .concat(cash ? [['Liquidités', '', '', '', '', '', 'EUR', '', Mo(cash), '', '', tv ? Pc(cash / tv * 100, 1) : '']] : [], [{ k: 'tot', c: ['Total', '', '', '', '', '', '', '', Mo(tv), SMo(tg), tl - tg > 0 ? SPc(tg / (tl - tg) * 100, 1) : '', Pc(100, 1)] }]));
    }
    const K = o.sec.risk ? IV.risk : null, per = K && K.per === 'semaine' ? 'semaine' : 'séance';
    const IND = [IV.tri != null ? ['Rendement annuel (TRI)', SPc(IV.tri * 100)] : null, IV.fees && IV.fees.tot ? ['Frais annuels estimés', Mo(Math.round(IV.fees.tot * 100)) + ' · ' + Pc(IV.fees.pct)] : null];
    if (K) IND.push(['Rendement 1 an, hors versements', SPc(K.twr)], ['Volatilité annualisée', Pc(K.vol, 1)], ['Pire baisse', SPc(K.dd * 100)], ['Date du creux', D8(K.ddT)], ['Meilleure ' + per, SPc(K.best.r * 100) + ' · ' + D8(K.best.t)], ['Pire ' + per, SPc(K.worst.r * 100) + ' · ' + D8(K.worst.t)]);
    else if (o.sec.risk) IND.push(['Performance et risque, 1 an', BR && rpBusy(o) ? 'cours en lecture' : 'non disponible']);
    if (IND.some(Boolean)) { subt('Indicateurs'); kv(IND, 2); }
  }

  /* ===== collection ===== */
  if (o.sec.col && R.col) {
    const G = R.col.G; sec('Objets de collection', RH * 4);
    tbl([{ l: 'Désignation', w: 2.6 }, { l: 'Source', w: 1.5 }, { l: 'Relevé du', w: 1.3, a: 'c' }, { l: 'Prix d\'achat', w: 1.6, a: 'r' }, { l: 'Valeur estimée', w: 1.7, a: 'r' }, { l: '+/− latente', w: 1.6, a: 'r' }, { l: 'Perf.', w: 1.1, a: 'r' }],
      [['Collection', R.col.src === 'ZebraDex' ? 'ZebraDex' : 'Saisie', D8(msDay(R.col.t)), G ? Mo(G.cost) : '', Mo(R.col.v), G ? SMo(G.g) : '', G ? SPc(G.p, 1) : '']]);
  }

  /* ===== mouvements ===== */
  if (o.sec.flows && (R.liv.length || hasInv)) {
    sec('Mouvements', RH * (R.liv.length + 5));
    const fr = (a, b) => [a ? Mo(a) : '', b ? Mo(b) : ''];
    const RWm = R.liv.map(x => [x.label].concat(fr(x.f30.in, x.f30.out), fr(x.fY.in, x.fY.out), fr(x.f12.in, x.f12.out), [x.f12.n ? SMo(x.f12.net) : '']));
    if (hasInv) RWm.push(['Valeurs mobilières, achats / ventes'].concat(fr(IV.bs.m.buy, IV.bs.m.sell), fr(IV.bs.y.buy, IV.bs.y.sell), fr(IV.bs.a.buy, IV.bs.a.sell), [SMo(IV.bs.a.buy - IV.bs.a.sell)]));
    const sm = (f, g) => R.liv.reduce((s, x) => s + f(x), 0) + (hasInv ? g(IV.bs) : 0);
    RWm.push({ k: 'tot', c: ['Total'].concat(fr(sm(x => x.f30.in, b => b.m.buy), sm(x => x.f30.out, b => b.m.sell)), fr(sm(x => x.fY.in, b => b.y.buy), sm(x => x.fY.out, b => b.y.sell)), fr(sm(x => x.f12.in, b => b.a.buy), sm(x => x.f12.out, b => b.a.sell)), [SMo(sm(x => x.f12.net, b => b.a.buy - b.a.sell))]) });
    tbl([{ l: 'Poste', w: 3 }, { l: 'Entrées 30 j', w: 1.4, a: 'r' }, { l: 'Sorties 30 j', w: 1.4, a: 'r' }, { l: 'Entrées ' + y0, w: 1.5, a: 'r' }, { l: 'Sorties ' + y0, w: 1.5, a: 'r' }, { l: 'Entrées 12 m', w: 1.4, a: 'r' }, { l: 'Sorties 12 m', w: 1.4, a: 'r' }, { l: 'Net 12 m', w: 1.4, a: 'r' }], RWm);
  }

  /* ===== évolution : dernier relevé de chaque mois (de chaque trimestre au-delà de deux ans) ===== */
  const ks = []; for (let k = R.kz; k < R.Z.days.length; k++) { const mk = E.mkey(R.Z.days[k]), nx = R.Z.days[k + 1]; if (nx == null || E.mkey(nx) !== mk) ks.push(k); }
  const KS = ks.length > 24 ? ks.filter((k, j) => j === ks.length - 1 || E.parts(R.Z.days[k]).m % 3 === 2) : ks;
  if (KS.length > 1) {
    sec('Évolution', RH * Math.min(KS.length + 2, 14));
    subt(ks.length > 24 ? 'Fin de trimestre' : 'Fin de mois', 'dernier relevé de la période · variation du total, apports compris');
    const bw = Math.max(1.3, 6.4 / R.blocks.length);
    tbl([{ l: 'Période', w: 1.3 }, { l: 'Relevé du', w: 1.3, a: 'c' }].concat(R.blocks.map(b => ({ l: { cpt: 'Comptes', liv: 'Épargne', inv: 'Bourse', col: 'Collection' }[b.k], w: bw, a: 'r' })), [{ l: 'Total', w: 1.6, a: 'r' }, { l: 'Variation', w: 1.5, a: 'r' }, { l: 'Var. %', w: 1, a: 'r' }]),
      KS.map((k, j) => { const p = E.parts(R.Z.days[k]), prev = j ? R.TV[KS[j - 1]] : null, v = R.TV[k];
        return [MOIS_C[p.m] + ' ' + p.y, D8(R.Z.days[k])].concat(R.blocks.map(b => Mo(b.V[k])), [{ t: Mo(v), b: true }, prev != null ? SMo(v - prev) : '', prev ? SPc((v / prev - 1) * 100, 1) : '']); }));
  }

  /* ===== échéances ===== */
  const EC = [];
  IV.accts.filter(x => x.clock && !x.clock.done).forEach(x => EC.push([x.clock.at, envName(x.a.env) + (x.a.bank ? ', ' + x.a.bank : ''), 'Antériorité fiscale de ' + x.clock.years + ' ans', '']));
  R.liv.filter(x => x.clock && !x.clock.done).forEach(x => EC.push([x.clock.at, x.label, 'Antériorité fiscale de 8 ans', '']));
  if (R.it > 0) EC.push([E.monthDay(y0, 11, 31), 'Livrets', 'Versement des intérêts, estimé', Mo(R.it)]);
  R.plans.forEach(p => EC.push([p.next, p.label, 'Versement programmé, ' + (p.every > 1 ? 'tous les ' + p.every + ' mois' : 'mensuel'), Mo(p.a)]));
  EC.sort((a, b) => (a[0] == null ? 1e9 : a[0]) - (b[0] == null ? 1e9 : b[0]));
  R.liv.filter(x => x.ty.cap && x.v >= x.ty.cap).forEach(x => EC.push([null, x.label, 'Plafond atteint', Mo(x.ty.cap)]));
  if (EC.length) { sec('Échéances', RH * (EC.length + 3)); tbl([{ l: 'Date', w: 1.3, a: 'c' }, { l: 'Objet', w: 4.2 }, { l: 'Nature', w: 3.6 }, { l: 'Montant', w: 1.6, a: 'r' }], EC.map(e => [D8(e[0]), e[1], e[2], e[3]])); }

  /* ===== notes ===== */
  if (o.sec.notes) {
    const NT = [`Soldes déclaratifs saisis dans Solde ; dernière saisie le ${D8(S.anchor)} ; aucune connexion bancaire.`];
    if (R.liv.length) NT.push('Livrets : intérêts estimés par quinzaines, aux taux en vigueur ; montants bruts.');
    if (hasInv) NT.push(`Valeurs mobilières : quantités d'après les ordres saisis ; cours Yahoo Finance${qd ? ' au ' + D8(qd) : ''} ; change BCE ; PRU frais d'achat inclus.`, 'TRI : taux annuel équivalent, dates des versements comprises. Rendement hors versements : pondéré par le temps.');
    if (R.col) NT.push(`Collection : valeur de marché estimée (${R.col.src === 'ZebraDex' ? 'ZebraDex' : 'saisie'}${R.col.t ? ', relevé du ' + D8(msDay(R.col.t)) : ''}).`);
    if (vHead) NT.push('Variations : depuis le premier jour où tous les postes ont une valeur.');
    NT.push('Montants bruts, avant impôts et prélèvements sociaux. Document sans valeur de relevé officiel.');
    sec('Notes', NT.length * 10 + 20); y += 2;
    NT.forEach((s, k) => { const L = doc.wrap(s, 'r', 6.8, CW - 16); need(L.length * 9 + 1); pg.text(X0, y + 7, (k + 1) + '.', { s: 6.8, c: G1 }); L.forEach((l, j) => pg.text(X0 + 14, y + 7 + j * 9, l, { s: 6.8, c: G1 })); y += L.length * 9 + 1; });
  }

  /* pieds de page */
  doc.pages.forEach((P, k) => { P.line(X0, Hp - 30, X1, Hp - 30, { c: GRID, lw: .4 }); P.text(X0, Hp - 21, 'Établi avec Solde le ' + arr + ' · données déclaratives · montants indicatifs', { s: 6.4, c: G2 }); P.text(X1, Hp - 21, 'Page ' + (k + 1) + ' / ' + doc.pages.length, { s: 6.4, c: G1, a: 'r' }); });
  return doc;
}
/* Patrimoine · écran du bilan PDF (ui.view = 'rapport') : pour qui, contenu, période, présentation, aperçu des pages, partage.
   Dépend de : rpOpts, rpBuild, rpLoad, rpBusy (rapport.js), refresh (cours), BR.sharePdf (MainActivity : Téléchargements puis Partager).
   Règle : l'aperçu est le document lui-même (mêmes ordres de dessin, rendus en SVG) ; ce que l'on voit est ce qui part. */
const RP_STYLE = { pres: 'Courbes, couleurs et chiffres clés, pour lire d\'un coup d\'œil.', compta: 'Un état comptable : tableaux seuls, au centime, dense et sans couleur.' };
const RP_HELP = { essentiel: 'La synthèse, les livrets et la Bourse, sans détail technique. Pour la famille.', complet: 'Tout le détail : lignes, mouvements, risque, méthode.', perso: 'Les sections de votre choix.' };
function rapportView() {
  const o = rpOpts(); rpLoad(o);
  let doc = null, err = ''; try { doc = rpDoc(o); } catch (e) { err = e.message; }
  const n = doc ? doc.pages.length : 0, busy = rpBusy(o);
  const chip = ([k, l]) => { const on = !!o.sec[k], dis = (k === 'lines' || k === 'risk') && !o.sec.inv || k === 'col' && !(colOn() && S.collect && S.collect.v) || k === 'cpt' && !S.banks.length || k === 'inv' && !S.invest.holdings.length || k === 'liv' && !(S.savings || []).length;
    return dis ? '' : `<button class="rp-chip${on ? ' on' : ''}" data-a="rpSec" data-v="${k}" aria-pressed="${on}"><span aria-hidden="true">${on ? '✓' : '+'}</span>${l}</button>`; };
  return `<main class="page rp" style="gap:0">
<div style="display:flex;justify-content:space-between;align-items:center"><button class="link" data-a="rpBack">‹ ${ui.rpFrom === 'data' ? 'Réglages' : 'Patrimoine'}</button></div>
<h1 class="rp-t">Bilan de patrimoine</h1>
<p class="mut rp-lede">Un PDF à envoyer : ce que vous possédez au ${dLong(T())}.</p>
<div class="rp-prev" aria-label="Aperçu du document">${doc ? doc.pages.map((_, k) => `<div class="rp-pg" role="img" aria-label="Page ${k + 1} sur ${n}">${doc.toSVG(k)}</div>`).join('') : `<div class="warn">Aperçu impossible : ${esc(err)}</div>`}</div>
<div class="mut rp-n">${n} page${n > 1 ? 's' : ''} · A4${busy ? ' · lecture des cours…' : ' · glissez pour feuilleter'}</div>
<div class="rp-go"><button class="btn pri" data-a="rpShare"${ui.rpBusy ? ' disabled' : ''}>${ui.rpBusy ? 'Préparation…' : BR ? 'Partager le PDF' : 'Télécharger le PDF'}</button></div>
<div class="mut rp-foot">Enregistré aussi dans Téléchargements. Rien ne quitte le téléphone tant que vous ne le partagez pas.</div>
<h2 class="rp-h">Modèle</h2>
<div class="segs">${[['pres', 'Présentation'], ['compta', 'Comptable']].map(([k, l]) => `<button class="seg${o.style === k ? ' on' : ''}" data-a="rpStyle" data-v="${k}" aria-pressed="${o.style === k}">${l}</button>`).join('')}</div>
<div class="sub rp-help">${RP_STYLE[o.style] || ''}</div>
<h2 class="rp-h">Pour qui</h2>
<div class="segs">${[['essentiel', 'Essentiel'], ['complet', 'Complet'], ['perso', 'Sur mesure']].map(([k, l]) => `<button class="seg${o.preset === k ? ' on' : ''}" data-a="rpPreset" data-v="${k}" aria-pressed="${o.preset === k}">${l}</button>`).join('')}</div>
<div class="sub rp-help">${RP_HELP[o.preset] || ''}</div>
<h2 class="rp-h">Contenu</h2>
<div class="rp-chips">${RP_SEC.map(chip).join('')}</div>
<div class="sub rp-help">${o.style === 'compta' ? 'Le récapitulatif, l\'évolution et les échéances' : 'La synthèse'} ouvre${o.style === 'compta' ? 'nt' : ''} toujours le document. Son total est celui de l'écran Patrimoine, quelles que soient les parties choisies.</div>
<h2 class="rp-h">${o.style === 'compta' ? 'Évolution' : 'Courbes'}</h2>
<div class="segs">${RP_RANGES.map(([k, l]) => `<button class="seg${o.range === k ? ' on' : ''}" data-a="rpRange" data-v="${k}" aria-pressed="${o.range === k}">${l}</button>`).join('')}</div>
<h2 class="rp-h">Présentation</h2>
<label class="lab" for="rp-sub">Sous-titre<input id="rp-sub" class="in" maxlength="60" placeholder="Ex. : pour Papa et Maman" value="${esc(o.sub || '')}" data-ch="rpSub"></label>
${setSw('Montants arrondis à l\'euro', 'rpRound', o.round, 'Plus lisible ; le détail au centime reste dans l\'app.')}
${o.style === 'compta' ? '' : setSw('Noir et blanc', 'rpMono', o.mono, 'Pour l\'impression : plus de couleurs, seulement des gris.')}
</main>`;
}
/* attend la fin de la lecture des cours (au plus 25 s), puis rend le PDF ; base64 vers Android, sinon un téléchargement */
async function rpShare() {
  if (ui.rpBusy) return; const o = rpOpts(); ui.rpBusy = true; render();
  try { await refresh(false); } catch (e) {}
  rpLoad(o); for (let k = 0; k < 100 && rpBusy(o); k++) await new Promise(r => setTimeout(r, 250));
  const cp = o.style === 'compta', name = (cp ? 'etat-patrimoine-' : 'bilan-patrimoine-') + E.iso(T()) + '.pdf';
  try {
    const now = new Date(), bin = rpDoc(o).toPDF({ title: (cp ? 'État du patrimoine' : 'Bilan de patrimoine') + ' au ' + dLong(T()), subject: o.sub || '', date: now.getFullYear() + String(now.getMonth() + 1).padStart(2, '0') + String(now.getDate()).padStart(2, '0') + String(now.getHours()).padStart(2, '0') + String(now.getMinutes()).padStart(2, '0') });
    if (BR && BR.sharePdf) { BR.sharePdf(name, btoa(bin)); ui.flash = 'PDF enregistré dans Téléchargements'; }
    else if (BR) ui.flash = 'Mettez Solde à jour pour partager le PDF.';
    else { const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([u8], { type: 'application/pdf' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); ui.flash = 'PDF téléchargé'; }
  } catch (e) { ui.flash = 'PDF impossible : ' + e.message; }
  ui.rpBusy = false; render();
}
const rpSet = x => { S.settings.rpt = Object.assign({}, S.settings.rpt || {}, x); save(); };
/* actions de cet écran (data-a) */
Object.assign(A, {
  rpOpen: v => { ui.rpFrom = v || ''; ui.tab = 'home'; ui.view = 'rapport'; ui.sheet = null; window.scrollTo(0, 0); setTimeout(() => { refresh(false).catch(() => {}); }, 0); },
  rpBack: () => { if (ui.rpFrom === 'data' || ui.rpFrom === 'help') { ui.view = null; ui.tab = 'settings'; ui.sub = ui.rpFrom; } else ui.view = 'patri'; window.scrollTo(0, 0); },
  rpPreset: v => { const o = rpOpts(); rpSet(v === 'perso' ? { preset: 'perso', sec: (S.settings.rpt || {}).sec || o.sec } : { preset: v }); },
  /* toucher une section passe en « Sur mesure », à partir de ce qui est montré */
  rpSec: v => { const o = rpOpts(), sec = Object.assign({}, o.sec, { [v]: !o.sec[v] }); rpSet({ preset: 'perso', sec }); },
  rpRange: v => { rpSet({ range: v }); },
  rpStyle: v => { rpSet({ style: v === 'compta' ? 'compta' : 'pres' }); },
  rpShare: () => { rpShare(); return true; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  rpSub: el => { rpSet({ sub: String(el.value || '').trim().slice(0, 60) }); return render(); },
  rpRound: el => { rpSet({ round: el.checked }); return render(); },
  rpMono: el => { rpSet({ mono: el.checked }); return render(); }
});
/* Réglages · journal des versions (LOG) : une entrée par version, puces très courtes. Données seulement.
   Lu par : Réglages › Journal des versions, la vérification de mise à jour, et la CI (notes de la release : la 1re entrée). */
const LOG = [
  ['4.2.18', '17 déc.', ['Bourse : cours relus à chaque ouverture, le plus récent toujours pris.', 'Bourse : clôtures gardées sur le téléphone, courbes affichées tout de suite.', 'Bourse : « Forcer la mise à jour des cours », en bas de la page.', 'Bourse : hors connexion, une ligne grise dit l\'heure des cours affichés.', 'Widgets : cours relus environ tous les quarts d\'heure en séance.']],
  ['4.2.17', '17 déc.', ['Mise à jour : « net » et « brut » à la place de « hors prévu » dans la ligne grise.']],
  ['4.2.16', '17 déc.', ['Mise à jour : la variation hors opérations prévues dans la ligne grise du compte, pour tous.']],
  ['4.2.15', '17 déc.', ['Inspection : à la mise à jour, deux montants, avec et sans les opérations prévues.']],
  ['4.2.14', '16 déc.', ['PC : un menu à part dans Réglages, avec l\'état du lien.', 'PC : relié, hors de portée ou à réappairer, comme sur le PC.', 'PC : actif dès le premier appairage ; rien n\'écoute avant.']],
  ['4.2.13', '16 déc.', ['Mode test : six mois de données fictives pour tout essayer, sans toucher aux vôtres.']],
  ['4.2.12', '16 déc.', ['Nouvelle app (dépôt Solde-app) : identifiant et clé de signature neufs ; vos données passent par une sauvegarde.', 'Authenticité : le Journal des versions dit si votre copie est l\'officielle.', 'Sécurité : une sauvegarde reçue ne peut plus exécuter de code ni envoyer vos données.', 'Fonctions optionnelles : modèles Simplifié, Standard ou Avancé, d\'un toucher.', 'Miroir vers le PC (dev) : la version PC lit vos données, et peut vous renvoyer les siennes, avec votre accord.', 'Correctif : Aide, les fiches Cash flow et Budget de la semaine s\'ouvrent.']],
  ['4.2.8', '15 déc.', ['Mettre de côté : ce qui peut partir sur un livret, sous le montant par jour.', 'Mettre de côté : courbe avant et après virement, ± 50 €, verdict.', 'Mettre de côté : profil prudent, équilibré ou ambitieux.', 'Mettre de côté : masqué ou impossible, une ligne dit pourquoi et le ramène.', 'Épargne programmée : chaque mois vers un livret ou la Bourse, réglée dans Réglages.', 'Épargne programmée : à valider d\'un toucher le jour venu (fait, demain, pas ce mois).', 'Épargne programmée : « après la paie », le lendemain de chaque paie.', 'Cash flow : épargne et investissement séparés, virements faits compris.', 'Bilan : les versements programmés comptent comme gardés.', 'Dépense exceptionnelle : possible le jour même, même après une mise à jour.', 'Mise à jour : « Un achat à part ? », hors quotidien.', 'Patrimoine : bilan PDF à partager, modèle Présentation ou Comptable.', 'Bilan PDF : parties, période et présentation au choix, aperçu des pages.', 'Correctif : une paie cochée en avance clôt le cycle et demande la prochaine.', 'Correctif : Réglages › Paies montre la même prochaine paie que l\'accueil.', 'Correctif : confirmer une paie lointaine ne cache plus celles d\'avant.', 'Correctif : les pages ne glissent plus à gauche et à droite.', 'Correctif : Bourse › En chiffres, volatilité annualisée selon le pas des cours.', '◇ Correctif : plus-value de Bourse, prix d\'achat de la collection compris.']],
  ['4.2', '14 déc.', ['Reste à vivre : touchez-le, le calcul pas à pas.', 'Cash flow : où va l\'argent sur un mois type, en flux, image à partager.', 'Abonnements : comparés entre eux, coût sur un an, « Et sans… ? ».', 'Abonnements : l\'avis de Claude (IA), à la demande.', 'Échéances : nouveau prix, arrêt, reprise ou autre jour sans réécrire le passé.', 'Échéance passée annulée ou remboursée : notée d\'un toucher.', 'Bilan du cycle à chaque paie ; cycles comparés sur une courbe.', 'Épargne : l\'argent qui dort, matelas conseillé, virement calé sur les quinzaines.', 'Prévisionnel : frise de ce qui compte et quand, reste à vivre en tête.', 'Saisie sans ouvrir l\'app : notification, tuile du volet, raccourcis de l\'icône.', 'Comptes : fiche de chaque banque, sa courbe et ses mises à jour.', 'Paie : statut agent de l\'État, dates de paie automatiques.', 'Accueil : budget de chaque semaine ; fantôme et cône d\'incertitude en option.', 'Mise à jour : confirmation si le solde saisi est très loin de l\'estimation.', 'Inspection : écart détaillé par compte.', 'Réglages : chaque nouveauté se coupe dans Fonctions optionnelles.', 'Correctif : paie avancée, plus de seconde paie supposée dans le mois.', 'Correctif : pointeur du budget de la semaine en fin de journée.']],
  ['4.1.7', '8 déc.', ['Carte prépayée : dans le budget ou hors budget, au choix.']],
  ['4.1.6', '8 déc.', ['Porte-monnaie renommé carte prépayée.', 'Mise à jour : cartes prépayées en pastilles, ouvertes d\'un toucher.']],
  ['4.1.5', '8 déc.', ['Comptes : porte-monnaie (carte de cantine, titres-resto), rechargé par virement.']],
  ['4.1.4', '8 déc.', ['Statistiques : rentrées non prévues écartées de la dépense réelle.', 'Statistiques : choix de période retiré, banques sur 3 mois.']],
  ['4.1.3', '8 déc.', ['Bourse : courbes en %, au choix (portefeuille, compte, ligne).']],
  ['4.1.2', '8 déc.', ['Historique : interrupteur € / % en pilule, symboles visibles.']],
  ['4.1.1', '8 déc.', ['Historique : interrupteur € / % sur la courbe.']],
  ['4.1', '8 déc.', ['Historique : courbe Réel et attendu en %, au choix.']],
  ['4.0', '8 déc.', ['Code entièrement réorganisé.', 'Courbe de l\'accueil : semaines et leur budget.', 'Opération pas encore passée : garde sa date, jours de retard en rouge.', 'Opération exceptionnelle reportée : sa date se modifie de nouveau.', 'Bourse et widgets : variation du jour sur la clôture précédente de Yahoo.', 'Widget prochaines opérations : opération décochée à pointer, à sa date attendue.', 'Par jour : « à partir de demain » le jour d\'une saisie.', 'Dépense du quotidien estimée sur les 21 derniers jours exactement.', 'Calendrier retiré.', 'Mises à jour vérifiées sur le bon dépôt.']],
  ['3.39', '6 déc.', ['Patrimoine : lecture au doigt au-dessus de la courbe.', 'Point sur le total, la courbe ne bouge plus sous le doigt.', 'Toucher une couleur de la courbe ou une ligne de la répartition l\'isole, à sa propre échelle.']],
  ['3.38', '6 déc.', ['Patrimoine : 1 mois, 3 mois et cette année.', 'Choix de la période en bande défilante.']],
  ['3.37', '5 déc.', ['Accueil : « En attente » remplace « À recevoir ».', 'Dépenses à débiter, hors reste à vivre.', 'Export IA : sommes en attente.']],
  ['3.36.3', '5 déc.', ['Paies reçues : vraies dates, ajout possible après coup.', 'Date de paie retenue seule quand elle est sûre.', 'Export IA : dernier solde avant chaque paie, avec sa source.']],
  ['3.36.2', '5 déc.', ['Export IA : solde la veille de chaque paie.', 'Export IA : date de dernière saisie des livrets.']],
  ['3.36.1', '5 déc.', ['Export IA : libellés factuels.', 'Export IA : fréquence des opérations récurrentes, moyenne mensuelle juste.', 'Export IA : semaine en cours.']],
  ['3.36', '5 déc.', ['Semaine : budget disponible maintenant, crédité chaque matin.', 'Courbe du budget de la semaine, lecture au doigt.', 'Série de jours sous le montant du jour.', 'Reste gardé pour la semaine suivante, en option.', 'Accueil et notification du soir : budget disponible.', 'Réglages : Calculs et budgets.', 'Réglages rangés par usage, en quatre groupes.', 'Ligne de la semaine : budget disponible ou écart au prévu.']],
  ['3.35.1', '4 déc.', ['Historique : la frise du jour sert de zoom, une saisie à la fois.']],
  ['3.35', '4 déc.', ['Historique : journée repliée par défaut, onglets Journée et Saisies.', 'Vue Journée : la journée détaillée comme une seule saisie.']],
  ['3.34', '4 déc.', ['Réglages Voyages devient Prévisionnel.', 'À recevoir : sommes dues sans date ni montant exacts, hors reste à vivre.', 'Solde en hausse inexpliquée : « C\'était… ? », un toucher.', 'Et si : tout ce qui est à recevoir.']],
  ['3.33', '4 déc.', ['Quotidien par Haiku : calcul fait par l\'app, jour par jour, Haiku choisit dans une fourchette.', 'Un calcul par jour au plus.']],
  ['3.32.2', '4 déc.', ['Bilan du jour : détail du quotidien période par période.', 'Hausse inexpliquée laissée sur un seul jour : rentrée probable.', 'Écart avant 8 h plus jamais oublié.']],
  ['3.32.1', '3 déc.', ['Notifications : le contenu se règle dans l\'aperçu, ligne par ligne.']],
  ['3.32', '3 déc.', ['Voyage : quotidien suspendu pendant le séjour, bilan de fin, repère dans l\'historique.', 'Notification « Budget de la semaine » en fin de semaine, bouton Fixer la semaine.', 'Réglages Notifications réorganisés.', 'Le ticket du dimanche s\'ouvre depuis la notification.']],
  ['3.31.3', '3 déc.', ['Historique : période 7 jours retirée, rangée des périodes défilante plus visible.']],
  ['3.31.2', '3 déc.', ['Bilan du jour : la fin de soirée après la dernière saisie est comptée.']],
  ['3.31.1', '3 déc.', ['Bilan du jour limité au jour même, estimation signalée.', 'Détail des saisies plus large.']],
  ['3.31', '3 déc.', ['Historique : les saisies d\'un même jour regroupées, avec bilan du jour et frise.', 'Courbe : un point par jour sur les longues périodes.']],
  ['3.30', '3 déc.', ['Historique : périodes 3 jours, cette semaine, 7 jours, 2 semaines.', 'Historique réorganisé : statistiques détaillées dans une page à part.', 'Journal des versions plus court.']],
  ['3.29', '3 déc.', ['Fiche de la semaine repensée : jauge, jours, Par défaut / Fixé / Maximum.', 'Aperçu de l\'écart avant de fixer un montant.', 'Compte non saisi enregistré tel quel.']],
  ['3.28', '3 déc.', ['Montant par jour propre à une semaine.', 'Changements du montant par jour datés.']],
  ['3.27', '3 déc.', ['Écart, dépassement, marge : « imprévu » disparaît.', 'La semaine en cours sur l\'accueil.', 'Historique : section Par semaine.']],
  ['3.26.5', '3 déc.', ['Reconstitution de l\'historique désactivée.']],
  ['3.26.4', '2 déc.', ['Salaire non coché reconnu comme attendu.', 'Reconstitution : soldes du jour avec opérations, trou non analysé, avis Sonnet.']],
  ['3.26.3', '2 déc.', ['Reconstitution : relevés d\'opérations ou de soldes du jour.']],
  ['3.26.2', '2 déc.', ['Reconstitution : colonnes lues par Haiku, vérifiées et modifiables.']],
  ['3.26.1', '2 déc.', ['Reconstitution : import des fichiers réparé, saisies manuelles exclues.']],
  ['3.26', '2 déc.', ['En test : reconstituer l\'historique depuis des relevés CSV.']],
  ['3.25', '2 déc.', ['Bourse : devise de chaque montant, saisie possible en euros.', 'Espèces en devise converties en euros.']],
  ['3.24', '2 déc.', ['Mode inspection : écart par compte, journal des modifications, cohérence, rapprochement.']],
  ['3.23', '1er déc.', ['« Et si… ? » sous la courbe.', 'Projets d\'épargne sur plusieurs livrets.', 'Virement : compte d\'origine présélectionné.', 'Remise à zéro des paliers.']],
  ['3.22', '1er déc.', ['Virements entre comptes, immédiats ou programmés.', 'Avertissements PEA, AV, PER, PEL, livret plein.', 'Journal des mouvements.']],
  ['3.21.2', '1er déc.', ['Historique : marque « inhabituel » au lieu de « expliquer ? ».']],
  ['3.21.1', '1er déc.', ['Épargne : une année, 3 ans ou tout.']],
  ['3.21', '1er déc.', ['Épargne sur plusieurs années.']],
  ['3.20.1', '1er déc.', ['Guides : clavier et cadrage corrigés.']],
  ['3.20', '1er déc.', ['Guides interactifs dans Aide et guides.']],
  ['3.19.2', '1er déc.', ['« À votre rythme réel » sur l\'accueil.']],
  ['3.19.1', '1er déc.', ['Historique : crayon par saisie, section Statistiques.']],
  ['3.19', '1er déc.', ['Historique : nouvelle méthode de saisie à saisie.', 'Dépense exceptionnelle et erreur de saisie.']],
  ['3.18.2', '1er déc.', ['Historique : décalages de date séparés des écarts.']],
  ['3.18.1', '1er déc.', ['Bourse : espèces des PEA et comptes-titres.', 'Historique : moins de faux écarts.']],
  ['3.18', '1er déc.', ['Historique des soldes repensé : courbe, bilan, régularité, ponctualité, export.']],
  ['3.17.3', '1er déc.', ['◇ La collection comme une enveloppe de Bourse.', '◇ Page de la collection resserrée.']],
  ['3.17.2', '1er déc.', ['◇ Plus-value de la collection dans le patrimoine.']],
  ['3.17.1', '1er déc.', ['IA Bourse : commentaires gardés en mémoire.']],
  ['3.17', '1er déc.', ['Réglage Aide et guides.']],
  ['3.16.2', '1er déc.', ['IA : réflexion du modèle coupée et marge de jetons agrandie, pour des réponses complètes.', 'En cas d\'erreur, « Détails techniques » montre la réponse reçue.']],
  ['3.16.1', '1er déc.', ['IA : correction de l\'erreur « tool_choice not supported » sur les modèles récents.']],
  ['3.16', '1er déc.', ['IA : chaque fonction désactivable.', 'Bourse : mode Évolution.', 'Avis sur la répartition réparé.']],
  ['3.15.1', '1er déc.', ['Widget : opération à pointer gardée visible.', 'Widget Échéances retiré.']],
  ['3.15', '1er déc.', ['Bourse : commentaires de Claude Sonnet.']],
  ['3.14.1', '1er déc.', ['Le logo de Claude identifie désormais l\'IA, récupéré sur claude.ai comme ceux des banques.', 'Les zones IA prennent les couleurs de Claude : crème, terre cuite, texte à empattements.']],
  ['3.14', '1er déc.', ['Réglage Intelligence artificielle, clé gardée sur le téléphone.', 'Dépense du quotidien estimée par Claude Haiku.']],

  ['3.13', '30 nov.', ['Export Markdown pour une IA.']],
  ['3.12', '30 nov.', ['Taux de change officiels de la BCE (Frankfurter), y compris au jour de chaque ordre en devise.', 'Recherche par ISIN via OpenFIGI : plus de fonds et d\'ETF trouvés.', 'Inflation mise à jour automatiquement depuis l\'Insee pour le rendement réel.', '◇Collections : prix Cardmarket et TCGPlayer de chaque carte (TCGdex, pokemontcg.io), moyenne des sources et prix retenu au choix.']],
  ['3.11', '30 nov.', ['Dépenses du quotidien estimées automatiquement d\'après vos mises à jour de soldes sur 1 à 3 semaines.', 'Nouvelle catégorie de réglages « Fonctions optionnelles ».', 'Option Chiffre vivant : le reste à vivre s\'affine et le bleu se ternit au fil du cycle.', 'Option Livret à tampons : vos livrets en carnet d\'épargne, tampon des intérêts au 31 décembre.', 'Option Mes règles signées : vos règles d\'investisseur signées du doigt, rappelées quand un ordre les enfreint.']],
  ['3.10.1', '30 nov.', ['« En chiffres » devient une page d\'analyse : rendement annuel (TRI), rendement hors versements, volatilité, pire baisse, résultat par ligne, exposition géographique et monétaire, habitudes, fiscalité de l\'année et projection.']],
  ['3.10', '30 nov.', ['Comptes à part entière : chaque PEA, compte-titres ou PER a sa fiche (valeur, courbe, règles, lignes) ; renommer la banque suit partout.', 'Assurance vie d\'un seul tenant : fonds € et unités de compte réunis dans Épargne, sur une même fiche contrat.', 'Bourse réorganisée : lignes juste sous la courbe, noms courts et surnoms, « En chiffres » replié, doublon « Par compte » retiré.', 'Lecture au doigt sur toutes les courbes (livrets, collection), panneau daté sur le patrimoine.', 'Mode sombre OLED en BETA, dans le journal des versions.', 'Finitions : vouvoiement partout, entrées de guide unifiées, plus d\'émojis dans les notifications.']],
  ['3.9.10', '30 nov.', ['Widgets : reste à vivre, un titre, un compte, patrimoine, échéances et mise à jour rapide. Mode discret dans Réglages, Notifications.', 'Caps symboliques : une notification quand un compte, votre Bourse ou votre patrimoine franchit un palier.', 'Frais annuels estimés : gestion des fonds, contrat d\'assurance vie, courtage et tenue de compte.']],
  ['3.9.9', '30 nov.', ['Courbes Bourse : périodes YTD et 5 ans, échelle discrète, date et valeur en glissant le doigt.', 'Courbe du portefeuille filtrable par compte (PEA, compte-titres…).', 'Banques : pastilles centrées, logos réessayés à chaque ouverture avec plus de sources.']],
  ['3.9.8', '30 nov.', ['Bourse : les titres entièrement vendus ne s\'affichent plus dans les comptes (« Voir les titres soldés », avec la plus-value réalisée).', 'Passer un ordre : liste des titres connus par compte, avec filtre, y compris ceux déjà vendus.', 'Bourse en chiffres : frais payés, plus-values réalisées, argent investi et rythme mensuel.', 'Correction : noms de banque longs qui débordaient.']],
  ['3.9.7', '30 nov.', ['Ligne : choix du compte en un geste (PEA · Boursorama, Assurance vie · Linxea…).', 'Assurance vie : recherche des unités de compte cotées par nom ou ISIN, cours suivi.']],
  ['3.9.6', '30 nov.', ['Bourse : un guide par compte (PEA, compte-titres, PER, assurance vie) avec ses règles, ses dates clés et ses plafonds.', 'Touchez l\'en-tête d\'un compte pour le compléter.']],
  ['3.9.5', '30 nov.', ['Assurance vie : guide d\'ouverture avec fonds €, unités de compte et horloge des 8 ans.', 'Les unités de compte apparaissent en Bourse, enveloppe Assurance vie.', '◇Actualiser ZebraDex fonctionne sans ouvrir le site : la lecture en arrière-plan restait bloquée.']],
  ['3.9.4', '30 nov.', ['Parts sociales : sorties de la BETA.']],
  ['3.9.3', '30 nov.', ['Correction : les interrupteurs Collections et Jours ouvrés ne réagissaient pas.']],
  ['3.9.2', '30 nov.', ['Journal des versions : fonctions optionnelles activables ici.', '◇Actualisation ZebraDex suivie page par page (1/4 à 4/4).', '◇Historique fusionné intelligemment (lectures, saisies, courbe ZebraDex) et archivé par semaine puis par mois.']],
  ['3.9.1', '30 nov.', ['◇BETA : page Statistiques de ZebraDex lue (valeur, performances 7 et 15 jours, courbe valeur et prix d\'achat total).', '◇Prix d\'achat individuel retiré : ZebraDex s\'en charge.']],
  ['3.9', '30 nov.', ['◇BETA : Collection en onglets (Aperçu, Cartes, Scellés, Séries).', '◇Scellés lus sur ZebraDex.', '◇Prix d\'achat par carte ou scellé, comparé à la valeur actuelle.']],
  ['3.8.4', '30 nov.', ['◇BETA : lecture précise de ZebraDex : valeur totale, cartes, scellés, gradées, wishlist, séries et progression, puis chaque carte (code, rareté, valeur, variation, quantité).']],
  ['3.8.3', '30 nov.', ['◇BETA : écran Collection complet (courbe, variations, plus haut et plus bas, ce qui a bougé, classeur par rareté).']],
  ['3.8.2', '30 nov.', ['Correction : saisie des chiffres dans le guide des parts sociales et la recherche de banque.', '◇BETA : la collection peut être classée en Épargne ou en Bourse.']],
  ['3.8.1', '30 nov.', ['BETA : parts sociales avec un guide (banque, valeur d\'une part, achats, taux votés chaque année).', '◇BETA : valeur d\'une collection (ZebraDex ou saisie à la main) comptée dans le patrimoine.']],
  ['3.7.2', '30 nov.', ['Ordre en devise : montant débité en euros du relevé, pour un coût exact (change et frais de la banque compris).']],
  ['3.7.1', '30 nov.', ['Plus-value en devise et en euros, avec le change du jour d\'achat.', 'Courbe du portefeuille corrigée : creux dus aux jours manquants, ligne non chargée signalée.']],
  ['3.7', '30 nov.', ['Bourse : plus-values calculées en euros, prix d\'achat en devise ou en euros au choix.', 'Titres non cotés (ex. actions d\'une entreprise privée) avec une valeur saisie.', 'Banque ou courtier par ligne, et performance par compte.', 'Ajout d\'une banque : le choix du nom d\'abord, sans clavier.', 'Barème du PEL selon l\'année d\'ouverture.']],
  ['3.6.5', '30 nov.', ['Correction : la liste des banques et les logos n\'étaient pas inclus dans l\'app Android.']],
  ['3.6.4', '30 nov.', ['Banques classées : grandes banques, en ligne, néobanques, Bourse.', 'Logos téléchargés par le téléphone lui-même et gardés en cache.', 'Logos désactivés : plus aucune pastille.']],
  ['3.6.3', '30 nov.', ['Création d\'une épargne plus simple : solde de départ, ou accès direct à l\'assistant de relevés.']],
  ['3.6.2', '30 nov.', ['Assistant de relevés aux couleurs de l\'app : feuillet de calendrier, frise des dates, récapitulatif en pointillés.']],
  ['3.6.1', '30 nov.', ['Choix de la banque dans une grille avec recherche (la liste ne s\'ouvrait pas sur Android).', 'Assistant plein écran pour reprendre le passé, une date à la fois.', 'Logos : source plus nette, pastille gardée si l\'icône est floue.']],
  ['3.6', '30 nov.', ['Liste de banques proposée à la saisie, et vos banques à vous mémorisées.', 'Nouveaux placements : CEL, PEL (taux selon la date d\'ouverture, versement annuel minimum), livret bancaire, compte à terme, fonds euros.', 'Intérêts nets estimés pour les placements imposables.', 'Relevés : saisir un solde à une date plutôt qu\'un versement.', 'BETA : reprendre le passé d\'une épargne avec des relevés à des dates proposées.', 'BETA : logos des banques.']],
  ['3.5.1', '29 nov.', ['Bourse : lignes en dollars ou autres devises converties en euros, totaux par enveloppe complets.', 'Rendement réel plus sobre.', 'Icône des voyages.']],
  ['3.5', '29 nov.', ['Échéances par trimestre, semestre ou an.', 'Calendrier du mois dans « À venir ».', 'Mode voyage : budget réservé, dépenses à part, montant par jour.', 'Historique des fins de cycle, uniquement d\'après vos soldes saisis.', 'Rendement réel des livrets face à l\'inflation, en option.', 'Verrou par empreinte ou code du téléphone, en option.']],
  ['3.4', '29 nov.', ['Option jours ouvrés : échéances du week-end et des jours fériés reportées au jour ouvré suivant, paie supposée avancée au précédent.']],
  ['3.3.1', '28 nov.', ['Patrimoine : option pour masquer les comptes courants.', 'Comptes à 0 € avant la première saisie, au lieu de prolonger le solde.']],
  ['3.3', '28 nov.', ['Bourse : ordres d\'achat et de vente datés, avec prix estimé au cours de clôture si besoin.', 'Courbe du portefeuille selon les quantités détenues à chaque date, et montant versé.', 'Plus-value réalisée sur les ventes.', 'Enveloppes (PEA, CTO, assurance vie, PER) colorées et séparées, aussi dans le patrimoine.']],
  ['3.2', '28 nov.', ['Patrimoine : comptes, livrets et Bourse réunis, avec la courbe empilée et la répartition.', 'Personnalisation des couleurs : nuances, couleurs, lettres ou motifs, et frontières entre les blocs.', 'Ticket du dimanche : la semaine passée et la suivante, en notification et depuis l\'accueil.']],
  ['3.1', '28 nov.', ['Courbe du solde au-dessus des intérêts, sur le même axe des dates.', 'Courbe de tous les livrets réunis dans l\'onglet Épargne.']],
  ['3.0.1', '28 nov.', ['Correction : intérêts d\'un livret ouvert en cours d\'année.']],
  ['3.0', '28 nov.', ['Épargne : solde de départ et opérations propres à chaque livret, pour recalculer l\'année.', 'Taux modifiables a posteriori, barème officiel inclus.', 'Courbe et détail des intérêts par quinzaine.', 'Destination des dépenses : un livret ou la Bourse.']],
  ['2.9', '28 nov.', ['Le salaire apparaît dans Chaque mois et compte dans les rentrées.', 'La visite guidée présente les onglets Épargne et Bourse.']],
  ['2.8', '28 nov.', ['Onglet Épargne : livrets, taux, plafonds et intérêts par quinzaine.', 'Rappel quand les soldes ne sont plus à jour.', 'Sauvegarde automatique chaque semaine.', 'Vérification des nouvelles versions.', 'Bourse : courbe du portefeuille et enveloppes.']],
  ['2.7', '28 nov.', ['Icônes colorées dans les réglages.']],
  ['2.6', '28 nov.', ['Historique des mises à jour de soldes, avec l\'écart à l\'estimation.']],
  ['2.5', '27 nov.', ['Journal des versions dans Réglages.']],
  ['2.4.3', '27 nov.', ['Le grand widget affiche plus ou moins d\'opérations selon sa hauteur.']],
  ['2.4.2', '27 nov.', ['Grand widget réparé.', 'Retour du petit widget 2 × 1 du reste à vivre.']],
  ['2.4.1', '27 nov.', ['Le clavier ne recouvre plus les champs de saisie.']],
  ['2.4', '27 nov.', ['Notifications à 20 h par défaut, avec quatre types au choix.', 'Pas de notification les jours sans rien à signaler.', 'Grand widget des prochaines opérations.']],
  ['2.3', '27 nov.', ['Bilan de fin de cycle le jour de la paie.', 'Mise de côté retirée du reste à vivre.', 'Budget jusqu\'à dimanche.', 'Totaux annuels et hausses des opérations mensuelles.', 'Widget, bouton « Mettre à jour » dans la notification.', 'Alertes de cours, répartition du portefeuille, rappel d\'investissement.', 'Plein écran sans boutons sous l\'heure.']],
  ['2.2', '27 nov.', ['Réglages en catégories.', 'Fiche détaillée des ETF et actions.', 'Prélèvements à valider, y compris ceux passés en avance.', 'Une date et un montant par paie.', 'Visite guidée, modèles d\'opérations, rappel la veille.']],
  ['2.1', '27 nov.', ['Découverte au premier lancement.', 'Grande saisie des montants, en vert ou rouge.', 'Encadré « Pour bien démarrer ».']],
  ['2.0', '27 nov.', ['Nouvelle app : reste à vivre, plusieurs banques, opérations mensuelles et exceptionnelles, notifications, investissement.']]];
/* Réglages · vérification d'une nouvelle version de l'app (release GitHub) et authenticité de la copie installée.
   Dépend de : get (socle/reseau.js), LOG, BR.signer (MainActivity.SIGNER).
   Règle : le lien de téléchargement ne mène qu'aux releases du dépôt officiel ; l'empreinte affichée est celle que la CI
   vérifie et que le README publie. */
const REPO = 'minivoltrush/Solde-app', REPO_URL = 'https://github.com/' + REPO;
const repoLink = u => typeof u === 'string' && u.toLowerCase().startsWith(REPO_URL.toLowerCase() + '/releases/') ? u : REPO_URL + '/releases/latest';
/* l'empreinte de la clé qui a signé cette copie : officielle (celle de l'auteur) ou non */
function signHTML() {
  let s = {}; try { s = BR && BR.signer ? JSON.parse(BR.signer()) || {} : {}; } catch (e) {}
  if (!s.sha) return '';
  return `<div style="font-size:13px;line-height:1.45">${s.ok ? '<b style="color:#0F7A36">Copie officielle</b> : signée par la clé de l\'auteur.' : '<b style="color:#C8261B">Copie non officielle</b> : signée par une autre clé que celle de l\'auteur. Elle ne vient pas du dépôt officiel.'}<div class="mut" style="font-size:12px">Empreinte SHA-256 du certificat, à comparer avec le README du dépôt :</div><div style="font-family:monospace;font-size:11px;word-break:break-all;color:#575A63">${esc(s.sha)}</div></div>`;
}
async function checkUpdate(manual) {
  if (!BR) { if (manual) { ui.upd = 'La vérification fonctionne dans l\'app Android.'; render(); } return; }
  if (!manual && S && Date.now() - (S.settings.lastCheck || 0) < 864e5) return;
  try {
    const j = JSON.parse(await get('https://api.github.com/repos/' + REPO + '/releases/latest'));
    const v = String(j.name || '').replace(/^\D+/, ''), asset = (j.assets || [])[0];
    if (S) { S.settings.lastCheck = Date.now(); try { keep(); } catch (e) {} }
    const newer = v && v.split('.').map(Number).some((x, i, a) => { const c = String(LOG[0][0]).split('.').map(Number); for (let k = 0; k < Math.max(a.length, c.length); k++) { if ((a[k] || 0) !== (c[k] || 0)) return (a[k] || 0) > (c[k] || 0); } return false; });
    ui.upd = newer ? { v, url: repoLink(asset ? asset.browser_download_url : j.html_url) } : manual ? 'Vous avez la dernière version (' + LOG[0][0] + ').' : '';
  } catch (e) { if (manual) ui.upd = 'Vérification impossible : pas de connexion.'; }
  render();
}
/* sous-page Réglages › Journal des versions */
function pageLog() {
  return signHTML() + `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><button class="btn" data-a="checkUpd">Vérifier les mises à jour</button>${ui.upd && ui.upd.v ? `<a class="btn pri" style="display:inline-flex;align-items:center;text-decoration:none" href="${esc(ui.upd.url)}">Télécharger la ${esc(ui.upd.v)}</a>` : ''}</div>${typeof ui.upd === 'string' && ui.upd ? `<div class="mut">${esc(ui.upd)}</div>` : ''}` + `` + LOG.map(([v, d, items]) => [items.every(t => t.startsWith('◇')) ? v + 'P' : v, d, items.filter(t => colOn() || !t.startsWith('◇'))]).filter(x => x[2].length).map(([v, d, items], k) => `<section style="border-top:1px solid #E3E4E8;padding-top:10px"><div style="display:flex;justify-content:space-between;align-items:baseline"><h2 style="margin:0">Version ${v}${k ? '' : ' <span class="badge up" style="border:1px solid #0F7A36">installée</span>'}</h2><span class="mut">${d}</span></div><ul style="margin:6px 0 0;padding-left:18px;font-size:14px;line-height:1.5">${items.map(t => `<li>${esc(t.replace(/^◇/, ''))}</li>`).join('')}</ul></section>`).join('');
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  checkUpd: () => { checkUpdate(true); return true; }
});
/* Réglages · l'écran des réglages et toutes ses sous-pages (settings).
   Dépend de : presque tous les domaines (résumés des catégories, pages Historique, IA, Aide, Règles). */
/* interrupteur d'une ligne de réglage (libellé, data-ch, état, sous-titre, attributs) */
const setSw = (label, a, on, sub, extra) => `<label class="row"><span class="grow">${label}${sub ? `<span class="sub">${sub}</span>` : ''}</span><input class="sw" type="checkbox" role="switch" data-ch="${a}" ${on ? 'checked' : ''} ${extra || ''}></label>`;
function settings() {
  const n = S.notif, pays = E.paydays(S, T() + 100).filter(p => p.i > Math.max(T(), S.anchor)).slice(0, 4);
    const cats = [
    ['banks', 'Comptes', S.banks.length + (S.banks.length > 1 ? ' banques · ' : ' banque · ') + money(E.total(S))],
    ['monthly', 'Chaque mois', S.monthly.length ? S.monthly.filter(r => r.on).length + ' opérations et le salaire · ' + signed(Math.round(S.monthly.filter(r => r.on).reduce((t, r) => t + r.amount / (r.every || 1), 0)) + (pays[0] ? pays[0].amount : 0)) + ' par mois' : 'Salaire seul pour l\'instant'],
    ...(featOn('prog') ? [['prog', 'Épargne programmée', (() => { const t = T(), P = E.progPlans(S, t), d = E.progDue(S, t).length; return P.length ? blE(P.reduce((s, p) => s + p.month, 0)) + ' par mois · ' + [...new Set(P.map(p => pgName(p.dest)))].join(', ') + (d ? ' · ' + d + ' à valider' : '') : 'Chaque mois vers un livret ou la Bourse'; })()]] : []),
    ['pay', 'Paies', pays.length ? 'Prochaine le ' + dm(pays[0].i) + ' · ' + money(pays[0].amount) : 'À renseigner'],
    ['daily', 'Dépenses du quotidien', S.daily.on ? plain(S.daily.amount) + ' € par jour' : 'Non estimées'],
    ['calc', 'Calculs et budgets', (S.settings.wkLine === 'ecart' ? 'Semaine : écart au prévu' : 'Semaine : budget disponible') + (S.daily.carry ? ' · reste gardé' : '') + ' · ' + hActW().join(' h–') + ' h'],
    ['notif', 'Notifications', n.on ? (n.weekly ? 'Le lundi' : 'Chaque jour') + ' à ' + n.hour + ' h' + (n.minute ? ' ' + String(n.minute).padStart(2, '0') : '') + ' · ' + Object.keys(E.KINDS).filter(k => Object.assign({}, E.KINDS, n.kinds)[k]).length + ' types' : 'Désactivées'],
    ['trips', 'Prévisionnel', (() => { const n = (S.trips || []).length, r = rvTot(), a = [n ? n + ' voyage' + (n > 1 ? 's' : '') : '', r.n ? (r.approx ? '≈ ' : '') + money(r.v) + ' à recevoir' : '', pdPend().length ? money(pdTot()) + ' à débiter' : '']; return a.filter(Boolean).join(' · ') || 'Voyages et sommes en attente'; })()],
    ...(colOn() ? [['collect', 'Collections · BETA', S.collect && S.collect.v ? money(S.collect.v) + (S.collect.src ? ' · ' + S.collect.src : '') : 'Cartes, objets : leur valeur dans le patrimoine']] : []),
    ['ai', 'Intelligence artificielle', aiAvail() ? (aiHint() ? (S.settings.ai !== false ? AI_NAME + ' actif · clé sur ce téléphone' : 'Désactivée · clé sur ce téléphone') : 'Votre clé Claude, gardée sur ce téléphone') : 'Dans l\'app Android'],
    ['options', 'Fonctions optionnelles', (() => { const L = [...['cascade', 'abos', 'flux', 'frise', 'bilan', 'compare', 'dort', 'aside', 'prog'].map(featOn), S.settings.oled, S.settings.live, S.settings.passbook, S.settings.ghost, S.settings.cone, S.settings.wkAmt !== false, S.settings.wkSep, S.settings.surplus, S.settings.inspect, S.settings.rulesOn, colOn()], n = L.filter(Boolean).length; return n ? n + ' activée' + (n > 1 ? 's' : '') + ' sur ' + L.length : 'À activer selon vos envies'; })()],
    ['display', 'Affichage', S.settings.hidden ? 'Montants masqués' : 'Montants visibles'],
    ['data', 'Sauvegarde et export', 'Exporter, importer, export pour une IA'],
    ...(mirAvail() ? [['pc', 'PC', mirRowSub()]] : []),
    ['help', 'Aide et guides', 'Visite, guides d\'ouverture, fiches par placement et par fonction'],
    ['hist', 'Historique des soldes', (S.log || []).length ? ((() => { const n = S.log.filter(l => !l.rec).length; return n + ' mise' + (n > 1 ? 's' : '') + ' à jour'; })() + ' · dernière le ' + dm(S.log[S.log.length - 1].i)) : 'Aucune mise à jour pour l\'instant'],
    ['log', 'Journal des versions', 'Version ' + LOG[0][0] + ' · ' + LOG.length + ' mises à jour']];
  /* ordre : ce qu'on touche souvent d'abord, puis ce qu'on règle de temps en temps, l'app, enfin données et aide */
  const GROUPS = [['Au fil des jours', ['banks', 'hist', 'trips']], ['Budget', ['monthly', 'prog', 'pay', 'daily', 'calc']], ['L\'app', ['notif', 'display', 'ai', 'options', 'collect']], ['Données et aide', ['data', 'pc', 'help', 'log']]];
  const setRow = ([k, l, sub]) => `<button class="row" style="min-height:58px;gap:12px" data-a="sub" data-v="${k}">${icon(k)}<span class="grow" style="font-size:15px;font-weight:650">${l}<span class="sub" style="font-weight:400">${esc(sub)}</span></span><span class="mut" aria-hidden="true" style="font-size:18px">›</span></button>`;
  if (!ui.sub) { ui.pgFrom = ''; return `<main class="page"><h1>Réglages</h1>${GROUPS.map(([g, ks]) => { const R = ks.map(k => cats.find(c => c[0] === k)).filter(Boolean); return R.length ? `<section class="set-g"><h2>${g}</h2><div>${R.map(setRow).join('')}</div></section>` : ''; }).join('')}<div class="mut" style="font-size:12px">Solde, version ${LOG[0][0]}.</div></main>`; }
  const title = ui.sub === 'rules' ? 'Mes règles' : ui.sub === 'pc' ? 'PC' : cats.find(c => c[0] === ui.sub)[1];
  let body = '';
  const page = { banks: pageBanks, monthly: pageMonthly, pay: pagePay, daily: pageDaily, notif: pageNotif, collect: pageCollect, trips: pageTrips, display: pageDisplay, hist: histPage, calc: pageCalc, ai: aiPage, help: helpPage, options: pageOptions, prog: pageProg, rules: rulesPage, log: pageLog, data: pageData, pc: pagePC }[ui.sub];
  if (page) body = page();
  const back = ui.sub === 'prog' && ui.pgFrom ? `<button class="link" data-a="progBack" style="align-self:flex-start">‹ ${PG_BACK[ui.pgFrom]}</button>` : '<button class="link" data-a="sub" data-v="" style="align-self:flex-start">‹ Réglages</button>';
  return `<main class="page">${back}<div style="display:flex;align-items:center;gap:12px;margin-top:-12px">${icon(ui.sub).replace('class="ico"', 'class="ico big"')}<h1>${title}</h1></div>${ui.sub === 'hist' ? `<button class="row" data-a="view" data-v="cycles"><span class="grow" style="font-weight:650">Fins de cycle<span class="sub" style="font-weight:400">prévu contre réel, d'après vos saisies</span></span><span class="mut">›</span></button>` : ''}${body}</main>`;
}
/* sous-page Réglages › Affichage */
function pageDisplay() {
  const sw = setSw;
  return `${sw('Masquer les montants', 'hidden', S.settings.hidden, 'Utile en public. Aussi depuis l\'accueil.')}${BR && BR.lockAvailable ? sw('Verrouiller l\'app', 'lock', S.settings.lock, BR.lockAvailable() ? 'Empreinte ou code du téléphone à l\'ouverture et après 30 secondes en arrière-plan.' : 'Définissez d\'abord un verrouillage d\'écran sur le téléphone.', BR.lockAvailable() ? '' : 'disabled') : ''}${sw('Logos des banques · BETA', 'logos', S.settings.logos, 'Le téléphone télécharge l\'icône du site de chaque banque (ou via Google, DuckDuckGo), puis la garde en mémoire. Sans icône nette : pastille aux couleurs de la banque. Désactivé : aucun visuel.')}${sw('Rendement réel des livrets', 'realOn', S.settings.real, 'Vos intérêts face à l\'inflation, dans l\'onglet Épargne.')}${S.settings.real ? `<label class="lab" for="infl">Inflation sur un an (%)<input id="infl" class="in" inputmode="decimal" value="${S.settings.infl == null ? '' : num(S.settings.infl, 1)}" placeholder="${num(inflNow(), 1)} (auto)" data-ch="infl"></label><div class="mut" style="font-size:12px">Vide : chiffre officiel mis à jour chaque semaine (${inflSrc()}, ${num(S.settings.inflAuto ? S.settings.inflAuto.v : INFL, 1)} %).</div>` : ''}<button class="row" data-a="sub" data-v="help"><span class="grow">Visite guidée et aide</span><span class="mut">›</span></button>`;
}
/* sous-page Réglages › Fonctions optionnelles */
/* Modèles de fonctions : Simplifié (l'essentiel), Standard (les réglages d'origine), Avancé (tout, outils compris).
   Ils ne règlent que les fonctions d'usage : ni l'apparence (OLED, chiffre vivant, livret à tampons), ni les collections, ni le miroir,
   ni ce qui est en test (BETA). Simplifié garde l'épargne programmée si un versement est en cours, pour que son réglage reste visible. */
const FEAT_STD = ['cascade', 'abos', 'flux', 'frise', 'bilan', 'compare', 'dort', 'aside', 'prog', 'wkAmt'], FEAT_ADV = ['ghost', 'cone', 'wkSep', 'inspect', 'rulesOn'];
const FEAT_MODELS = [
  ['simple', 'Simplifié', 'L\'essentiel : le reste à vivre et son calcul, la courbe, les opérations, l\'épargne et la Bourse. Analyses et conseils coupés.'],
  ['std', 'Standard', 'Les réglages d\'origine : analyses et conseils en plus, sans les outils de pointe.'],
  ['adv', 'Avancé', 'Tout : en plus, le fantôme, le cône d\'incertitude, la séparation des semaines, le mode inspection et vos règles signées.']];
const featModelOn = m => m === 'adv' ? FEAT_STD.concat(FEAT_ADV) : m === 'std' ? FEAT_STD : ['cascade'].concat(E.progPlans(S, T()).length ? ['prog'] : []);
const featIsOn = k => FEAT_STD.includes(k) ? featOn(k) : !!S.settings[k];
const featModel = () => (FEAT_MODELS.find(([m]) => { const on = featModelOn(m); return FEAT_STD.concat(FEAT_ADV).every(k => featIsOn(k) === on.includes(k)); }) || [null])[0];
function featModelsHTML() {
  const cur = featModel(), M = FEAT_MODELS.find(([m]) => m === cur);
  const d = M ? M[2] + (cur === 'simple' && featIsOn('prog') ? ' Votre épargne programmée reste.' : '') : 'Personnalisé : vos choix ci-dessous ne suivent aucun modèle.';
  return `<section><h2>Modèle</h2><div class="segs" role="group" aria-label="Modèle de fonctions">${FEAT_MODELS.map(([m, l]) => `<button class="seg${cur === m ? ' on' : ''}" data-a="featModel" data-v="${m}" aria-pressed="${cur === m}">${l}</button>`).join('')}</div><div class="mut" style="font-size:13px;margin-top:8px">${esc(d)} L'apparence et les collections ne changent pas.</div></section>`;
}
Object.assign(A, {
  /* applique un modèle : chaque fonction d'usage allumée ou coupée, d'un seul geste (Annuler dans le bandeau) */
  featModel: v => {
    const M = FEAT_MODELS.find(([m]) => m === v); if (!M) return true;
    const on = featModelOn(v), n = E.copy(S); let c = 0;
    FEAT_STD.concat(FEAT_ADV).forEach(k => { if (featIsOn(k) !== on.includes(k)) c++; n.settings[k] = on.includes(k); });
    if (!c) return true;
    if (!on.includes('flux') && ui.view === 'flux') ui.view = null;
    commit(n, `Modèle ${M[1]} : ${c} fonction${c > 1 ? 's' : ''} changée${c > 1 ? 's' : ''}`); return true;
  }
});
function pageOptions() {
  const opt = (k, l, sub, on) => `<label class="row" style="gap:10px;min-height:64px"><span class="grow">${l}<span class="sub">${sub}</span></span><input class="sw" type="checkbox" role="switch" data-ch="${k}" ${on ? 'checked' : ''}></label>`;
    return `<div class="mut">Gardez ce qui vous sert, coupez ce qui vous encombre : une fonction coupée disparaît entièrement de l'app. Les plus utiles sont activées d'office.</div>
${featModelsHTML()}
<section><h2>Comprendre les chiffres</h2>${opt('cascade', 'D\'où vient ce chiffre ?', 'Touchez le reste à vivre de l\'accueil : le calcul pas à pas, en cascade, puis une case par jour jusqu\'à la paie. Activé d\'office.', featOn('cascade'))}${opt('abos', 'Analyse des abonnements', 'En tête de Réglages › Chaque mois : vos abonnements comparés entre eux (loyer et charges écartés), ce que chacun coûte sur un an et ce que changerait son absence. Avec l\'IA, l\'avis de Claude. Activée d\'office.', featOn('abos'))}${opt('flux', 'Cash flow', 'En tête de Réglages › Chaque mois : où va l\'argent, du salaire au quotidien, en un diagramme de flux à toucher. Le mois type, ce cycle ou le mois moyen ; l\'image se partage. Activé d\'office.', featOn('flux'))}${opt('frise', 'La frise du prévisionnel', 'En tête de Réglages › Prévisionnel : chaque somme en attente à sa date, et le moment où elle compte. Activée d\'office.', featOn('frise'))}</section>
<section><h2>Cycles de paie</h2>${opt('bilan', 'Le bilan du cycle', 'À la paie : ce que le cycle a coûté, semaine par semaine, et ce qu\'il a laissé. Ouvert depuis l\'accueil, la notification du jour de paie et les fins de cycle. Activé d\'office.', featOn('bilan'))}${opt('compare', 'Comparer les cycles', 'Ce cycle contre les précédents, courbes superposées jour après jour, depuis l\'historique, les fins de cycle et le bilan. Activé d\'office.', featOn('compare'))}</section>
<section><h2>Apparence</h2>${opt('oled', 'Mode sombre OLED', 'Fond noir intégral : économise la batterie des écrans OLED, confortable le soir.', S.settings.oled)}${opt('live', 'Chiffre vivant', 'Le reste à vivre s\'affiche large après la paie et s\'affine jusqu\'à la suivante ; le bleu de l\'app se ternit au fil du cycle et vire à l\'orage au point bas.', S.settings.live)}${opt('passbook', 'Livret à tampons', 'Vos livrets en carnet d\'épargne d\'autrefois : lignes réglées, solde à chaque opération et tampon des intérêts au 31 décembre.', S.settings.passbook)}</section>
<section><h2>Courbe de l'accueil</h2>${opt('ghost', 'Le fantôme', 'Une ligne en pointillés : vous, si chaque jour depuis la paie avait coûté exactement le montant prévu. L\'étiquette de la courbe dit votre avance ou votre retard, d\'après vos saisies.', S.settings.ghost)}${opt('cone', 'Le cône d\'incertitude', 'La partie à venir de la courbe s\'entoure d\'une bande : là où votre solde sera 9 fois sur 10, d\'après vos écarts passés. Plus vous êtes régulier, plus elle est fine. Il faut au moins 6 mises à jour.', S.settings.cone)}${opt('wkAmt', 'Budget de chaque semaine', 'En bas de la courbe, le budget de chaque semaine ; celui de la semaine en cours en gras. Activé d\'office.', S.settings.wkAmt !== false)}${opt('wkSep', 'Séparation des semaines', 'Un trait pointillé vertical à chaque lundi : gris au-dessus de la courbe, blanc dans le bleu. On voit d\'un coup d\'œil où commence chaque semaine.', S.settings.wkSep)}</section>
<section><h2>Épargne</h2>${opt('aside', 'Mettre de côté', 'Sous le montant par jour de l\'accueil : ce qui peut partir sur un livret, une fois, sans que le compte descende trop bas d\'ici la paie suivante, la courbe avant et après, un profil prudent, équilibré ou ambitieux. Activé d\'office.', featOn('aside'))}${opt('prog', 'Épargne programmée', 'Un versement chaque mois vers un livret ou la Bourse, réglé dans Réglages (ou depuis Épargne et Bourse), compté dès aujourd\'hui et validé d\'un toucher le jour venu, rappelé dans la notification. Activé d\'office.', featOn('prog'))}${opt('dort', 'L\'argent qui dort', 'Ce que votre compte n\'utilise jamais, et où le placer : une carte dans l\'onglet Épargne, une ligne sur l\'accueil après la paie, une section du bilan. Activé d\'office.', featOn('dort'))}${opt('surplus', 'Épargner le surplus · BETA', 'Quand un cycle se termine au-dessus de la prévision, l\'app propose de virer la différence vers votre livret le mieux rémunéré qui n\'est pas plein.', S.settings.surplus)}</section>
<section><h2>Outils</h2>${opt('inspect', 'Mode inspection', 'Pour comprendre un écart : écart par compte dans chaque saisie, journal des modifications de soldes, vérification de cohérence et rapprochement d\'un compte avec les opérations de la banque.', S.settings.inspect)}</section>
<section><h2>Investissement</h2>${opt('rulesOn', 'Mes règles signées', 'Écrivez vos règles d\'investisseur et signez-les du doigt. Un ordre qui en enfreint une vous montre votre signature.', S.settings.rulesOn)}${S.settings.rulesOn ? '<button class="row" data-a="sub" data-v="rules" style="min-height:52px"><span class="grow">Mes règles<span class="sub">' + ((S.rules || []).length ? (S.rules || []).length + ' règle' + ((S.rules || []).length > 1 ? 's' : '') + (S.ruleSig ? ' · signées' : ' · non signées') : 'Aucune pour l\'instant') + '</span></span><span class="mut">›</span></button>' : ''}</section>
<section><h2>Collections</h2>${opt('featCol', 'Collections Pokémon · ZebraDex', 'Valeur de vos cartes et scellés, importée de ZebraDex. Les versions propres aux collections finissent par P dans le journal.', colOn())}</section>`;
}
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  live: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  passbook: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  rulesOn: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  surplus: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  ghost: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  cone: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  wkAmt: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  wkSep: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  inspect: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  /* activées d'office (featOn) : coupées par false */
  cascade: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  frise: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  bilan: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  compare: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  dort: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  aside: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  prog: (el, k) => { S.settings[k] = el.checked; if (!el.checked && ui.sub === 'prog') ui.sub = ''; save(); return render(); },
  abos: (el, k) => { S.settings[k] = el.checked; save(); return render(); },
  flux: (el, k) => { S.settings[k] = el.checked; if (!el.checked && ui.view === 'flux') ui.view = null; save(); return render(); },
  oled: (el, k) => { S.settings.oled = el.checked; save(); return render(); },
  featCol: (el, k) => { const n = E.copy(S); n.settings.featCol = el.checked; return commit(n, el.checked ? 'Collections activées' : 'Collections masquées'); },
  lock: (el, k) => { const n = E.copy(S); n.settings.lock = el.checked; if (BR && BR.setLock && !demo) BR.setLock(el.checked); return commit(n, el.checked ? 'Verrou activé' : 'Verrou désactivé'); },
  logos: (el, k) => { const n = E.copy(S); n.settings.logos = el.checked; return commit(n, el.checked ? 'Logos activés' : 'Pastilles de couleur'); },
  realOn: (el, k) => { const n = E.copy(S); n.settings.real = el.checked; return commit(n, el.checked ? 'Rendement réel affiché dans Épargne' : 'Rendement réel masqué'); },
  infl: (el, k) => { const n = E.copy(S); if (!String(el.value).trim()) { delete n.settings.infl; return commit(n, 'Inflation automatique'); } const v = dec(el.value); if (v > -20 && v < 50) { n.settings.infl = v; return commit(n, 'Inflation : ' + num(v, 1) + ' %'); } return false; /* valeur refusée : on redessine seulement */ },
  hidden: (el, k) => { const n = E.copy(S); n.settings.hidden = el.checked; return commit(n); }
});
/* Réglages · notifications : réglages du contenu de la notification du jour (actions de l'aperçu).
   Dépend de : S.notif, E.KINDS ; l'aperçu lui-même est dans reglages/reglages.js. */
/* sous-page Réglages › Notifications (aperçu du contenu) */
function pageNotif() {
  const sw = setSw;
  const n = S.notif;
  const ex = fullPlan().find(p => p.t), K = Object.assign({}, E.KINDS, n.kinds), segs = (L, cur, a) => `<div class="segs">${L.map(([v, l]) => `<button class="seg${cur === v ? ' on' : ''}" data-a="${a}" data-v="${v}" aria-pressed="${cur === v}">${l}</button>`).join('')}</div>`, wkD = n.wkDay == null ? 6 : n.wkDay, JR = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
    let sm = null; try { sm = E.summary(S, T()); } catch (e) {}
    const nxt = E.ops(S, Math.max(T(), S.anchor), T() + 40).filter(o => o.kind !== 'voyage')[0], sg = c => (c > 0 ? '+' : '') + money(c);
    /* chaque ligne de l'aperçu est un contenu : touchée, elle s'active ou se coupe ; la pastille ouvre ses options */
    const L = [
      ['rav', 'Chaque jour', sm && sm.perDay != null ? money(sm.perDay) + ' par jour jusqu\'au ' + dm(sm.pay.i) : 'Votre montant par jour jusqu\'à la paie'],
      ['pk', 'Chaque jour', S.daily && S.daily.on && (S.log || []).length ? pkNotif() : 'Budget de la semaine : disponible maintenant'],
      ['soon', 'La veille', nxt ? 'Demain : ' + nxt.label.replace(' (date supposée)', '') + ' ' + sg(nxt.amount) : 'Demain : prélèvements et rentrées'],
      ['prog', 'Le jour venu', (pl => pl ? 'Virement à faire : ' + pl.label + ' ' + money(pl.a) : 'Virement à faire : votre épargne programmée')(featOn('prog') ? E.progPlans(S, T())[0] : null)],
      ['low', 'Si besoin', sm ? 'Point bas ' + money(sm.low.v) + ' le ' + dm(sm.low.i) : 'Point bas ou passage sous zéro', 'sous ' + money(n.low || 0), () => `${amountBox('nlow', plain(n.low), 'data-ch="notifLow" aria-label="Seuil du point bas"', 'slim')}<div class="mut">Prévenir quand le solde prévu passe sous ce montant.</div>`],
      ['stale', 'Si besoin', 'Soldes saisis il y a ' + (n.staleDays || 7) + ' jours : à mettre à jour', 'après ' + (n.staleDays || 7) + ' j', () => segs([[3, '3 jours'], [7, '7 jours'], [14, '14 jours']], n.staleDays || 7, 'staleDays')],
      ['cycle', 'Jour de paie', sm ? 'Fin de cycle estimée à ' + money(sm.eve.v) : 'Fin de cycle : prévu contre réel'],
      ['recv', 'Si en retard', rvPend().length ? rvPend()[0].name + ' : prévu ' + rvDueTxt(rvPend()[0]).toLowerCase() + ', toujours rien' : 'Une somme à recevoir pas arrivée à l\'échéance'],
      ['recap', 'Dimanche', 'Votre ticket de la semaine est prêt', S.settings.recapSpend ? 'détaillé' : 'simple', () => `${sw('Détailler les dépenses exceptionnelles', 'recapSpend', S.settings.recapSpend, 'Seulement si vous les saisissez toutes.')}<button class="link" data-a="view" data-v="recap" style="align-self:flex-start">Voir le ticket de la semaine ›</button>`],
      ['wk', n.weekly ? 'Lundi' : JR[wkD][0].toUpperCase() + JR[wkD].slice(1), (n.weekly ? 'Budget de cette semaine' : 'Budget de la semaine prochaine') + ' : Fixer la semaine', n.weekly ? '' : JR[wkD].slice(0, 3) + '.', n.weekly ? null : () => `${segs([[4, 'Vendredi'], [5, 'Samedi'], [6, 'Dimanche']], wkD, 'wkDay')}${S.daily.on ? '' : '<div class="mut">Sans effet tant que le quotidien est désactivé.</div>'}`]
    ];
    const line = ([k, when, txt, chip, more]) => { const on = !!K[k], op = ui.nopt === k && on && more; return `<div class="nc-l${on ? '' : ' off'}"><button class="nc-t" data-a="kindTog" data-v="${k}" aria-pressed="${on}"><span class="nc-w">${when}</span><span class="nc-x">${esc(txt)}</span></button>${chip && on && more ? `<button class="nc-c${op ? ' on' : ''}" data-a="kindOpt" data-v="${k}" aria-expanded="${!!op}">${chip}</button>` : ''}</div>${op ? `<div class="nc-o">${more()}</div>` : ''}`; };
    return `${!BR ? '<div class="mut">Les notifications fonctionnent dans l\'app Android.</div>' : BR.notifAllowed() ? '' : '<div class="warn">Notifications bloquées par Android : autorisez-les dans les réglages du téléphone.</div>'}
<section><h2>Notification du jour</h2>${sw('Recevoir la notification du jour', 'notifOn', n.on, 'Une seule par jour, et aucune s\'il n\'y a rien à signaler.', BR ? '' : 'disabled')}
${n.on ? `<label class="lab" for="nhour">Heure<input id="nhour" class="in" type="time" value="${String(n.hour).padStart(2, '0')}:${String(n.minute).padStart(2, '0')}" data-ch="notifTime"></label>${segs([[false, 'Chaque jour'], [true, 'Le lundi seulement']], n.weekly, 'notifWeekly')}` : ''}</section>
${n.on ? `<section><h2>Ce qu'elle contient</h2><div class="mut">Touchez une ligne pour l'activer ou la couper, la pastille pour ses options.</div>
<div class="glass nc"><div class="nc-h"><strong>Solde</strong><span>${String(n.hour).padStart(2, '0')}:${String(n.minute).padStart(2, '0')}</span></div>${L.map(line).join('')}${replyBtn()}</div>${replySub()}
<div class="sub" style="margin-top:8px;font-size:12.5px">${ex ? 'Prochaine le ' + esc(ex.d.split('-').reverse().slice(0, 2).join('/')) + ' : ' + esc(ex.t) + (ex.bt === 'week' ? ' · bouton Fixer la semaine' : '') : 'Rien à signaler dans les 60 jours.'}</div>${BR ? '<button class="btn" data-a="testNotif" style="align-self:flex-start;margin-top:8px">Envoyer un essai</button>' : ''}</section>` : ''}
${quickSection()}
<section><h2>Autres notifications</h2>${sw('Caps symboliques', 'capsOn', S.settings.caps !== false, 'Quand un compte, votre Bourse ou votre patrimoine passe 1 000 €, 5 000 €, 10 000 €…')}${S.settings.caps !== false ? `<button class="row" data-a="capsReset" style="min-height:48px;padding-left:14px"><span class="grow">${ui.capsArm ? 'Toucher encore pour confirmer' : 'Repartir de mes montants actuels'}<span class="sub">Oublie les paliers déjà franchis.</span></span></button>` : ''}
<label class="lab" for="rday">Rappel d'investissement : jour du mois (vide : aucun)<input id="rday" class="in" inputmode="numeric" value="${S.invest.remindDay || ''}" data-ch="remindDay"></label><div class="mut">Les alertes de cours se règlent sur la fiche de chaque ligne, dans Investissement.</div></section>
<section><h2>Écran verrouillé et widgets</h2><div class="mut">Sur l'écran verrouillé, les montants restent masqués.</div>${sw('Widgets discrets', 'wHide', !!S.settings.wHide, 'Les widgets de l\'écran d\'accueil affichent •••• à la place des montants.')}</section>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  staleDays: v => { S.notif.staleDays = Number(v); save(); },
  wkDay: v => { S.notif.wkDay = Number(v); save(); },
  kindTog: v => { const K = Object.assign({}, E.KINDS, S.notif.kinds); S.notif.kinds = Object.assign(K, { [v]: !K[v] }); if (!S.notif.kinds[v] && ui.nopt === v) ui.nopt = ''; save(); },
  kindOpt: v => { ui.nopt = ui.nopt === v ? '' : v; },
  notifWeekly: v => { S.notif.weekly = v === 'true'; save(); },
  testNotif: () => { const p = fullPlan().find(x => x.t) || { t: 'Solde', b: 'Rien à signaler.' }; if (BR.test2) BR.test2(p.t, p.b, p.x || '', p.bt || ''); else BR.test(p.t, p.b); ui.flash = 'Notification envoyée'; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  wHide: (el, k) => { S.settings.wHide = el.checked; save(); return render(); },
  recapSpend: (el, k) => { S.settings.recapSpend = el.checked; save(); return render(); },
  remindDay: (el, k) => { const n = E.copy(S); const d = parseInt(el.value || '0', 10); if (d >= 0 && d <= 31) { n.invest.remindDay = d; return commit(n, d ? 'Rappel le ' + d + ' du mois' : 'Rappel retiré'); } return false; /* valeur refusée : on redessine seulement */ },
  notifOn: (el, k) => { const n = E.copy(S); if (el.checked && BR && !BR.notifAllowed()) BR.askNotif(); n.notif.on = el.checked; return commit(n, el.checked ? 'Notifications activées' : 'Notifications coupées'); },
  notifTime: (el, k) => { if (!(el.value)) return false; const n = E.copy(S); const [h, m] = el.value.split(':').map(Number); n.notif.hour = h; n.notif.minute = m; return commit(n, 'Notification à ' + el.value); },
  notifLow: (el, k) => { const n = E.copy(S); const m = parse(el.value); if (m >= 0) { n.notif.low = m; return commit(n, 'Seuil enregistré'); } return false; /* valeur refusée : on redessine seulement */ }
});
/* Réglages · premier lancement : soldes, paie, quotidien, notifications, ou import d'un fichier.
   Dépend de : ui.ob, actions obNext/obBack/start (socle/actions.js). */
function onboarding() {
  const o = ui.ob, st = o.step || 0;
  const dots = `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px">${[1, 2, 3].map(n => `<div style="height:4px;border-radius:2px;background:${n <= st ? '#2236D9' : '#D9DBE1'}"></div>`).join('')}</div>`;
  const nav = label => `${ui.error ? `<div class="warn">${esc(ui.error)}</div>` : ''}<div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px">${st ? '<button class="link" data-a="obBack">Retour</button>' : '<span></span>'}<button class="btn pri big" data-a="obNext">${label}</button></div>`;
  let body;
  if (st === 0) body = `<h1 style="font-size:64px">Solde</h1><div style="font-size:19px;line-height:1.35;font-weight:650">Ce que vous pouvez dépenser par jour, jusqu'à la paie.</div>
<div>${['Vous donnez vos soldes et ce qui revient chaque mois.', 'L\'app calcule votre reste à vivre, jour après jour.', 'Une notification vous prévient le soir de ce qui arrive.'].map((t, n) => `<div class="row" style="border:0;align-items:flex-start"><span class="num pos" style="font-size:26px;width:24px">${n + 1}</span><span class="grow" style="font-size:15px;line-height:1.4">${t}</span></div>`).join('')}</div>
<div class="mut">Deux minutes suffisent. Tout reste sur ce téléphone.</div>` + nav('Commencer') + `<label class="link" style="display:inline-flex;align-items:center;align-self:flex-start">J'ai déjà une sauvegarde<input class="vh" type="file" accept=".json,application/json" data-ch="file"></label><button class="link" data-a="demoStart" style="align-self:flex-start">Tester d'abord, avec des données fictives</button>`;
  else if (st === 1) body = `<h1>Vos comptes</h1><div class="mut">Le solde affiché par chaque banque, maintenant.</div>${o.banks.map((b, k) => `<div><input id="obn${k}" class="in" style="border:0;font-size:14px;height:30px;color:#575A63" value="${esc(b.name)}" aria-label="Nom de la banque" data-in="obBank" data-k="${k}" data-v="name">${amountBox('obb' + k, b.balance, `data-in="obBank" data-k="${k}" data-v="balance" aria-label="Solde"`)}</div>`).join('')}<button class="link" data-a="obAddBank" style="align-self:flex-start">Ajouter une banque</button>` + nav('Continuer');
  else if (st === 2) body = `<h1>Votre paie</h1><div class="mut">Le calcul s'arrête la veille de la prochaine paie.</div><label class="lab" for="ob-pay">Prochaine paie<input id="ob-pay" class="in" type="date" min="${E.iso(T() + 1)}" value="${esc(o.pay)}" data-in="ob" data-v="pay"></label><div><div class="mut">Salaire net</div>${amountBox('ob-sal', o.salary, 'data-in="ob" data-v="salary" aria-label="Salaire net"')}</div>` + nav('Continuer');
  else body = `<h1>Au quotidien</h1><label class="row" style="border:0"><span class="grow">Estimer mes petites dépenses<span class="sub">Courses, repas, sorties : inutile de les saisir une à une.</span></span><input class="sw" type="checkbox" role="switch" data-ch="obDaily" ${o.daily ? 'checked' : ''}></label>${o.daily ? `<div><div class="mut">Par jour</div>${amountBox('ob-d', o.dailyAmount, 'data-in="ob" data-v="dailyAmount" aria-label="Montant par jour"')}</div>` : ''}${BR ? `<label class="row"><span class="grow">Notification chaque soir<span class="sub">À 20 h, modifiable dans Réglages.</span></span><input class="sw" type="checkbox" role="switch" data-ch="obNotif" ${o.notif ? 'checked' : ''}></label>` : ''}` + nav('Terminer');
  return `<main class="page" style="min-height:100dvh;justify-content:center;gap:18px">${st ? dots : ''}${body}</main>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  obNext: () => {
    const o = ui.ob; ui.error = '';
    if (o.step === 1) for (const b of o.banks) if (!isFinite(parse(b.balance || '0'))) { ui.error = 'Solde invalide pour ' + b.name + '.'; return; }
    if (o.step === 2) { if (!(o.pay && E.toDay(o.pay) > T())) { ui.error = 'Indiquez la date de la prochaine paie.'; return; } if (!isFinite(parse(o.salary || '0'))) { ui.error = 'Salaire invalide.'; return; } }
    if (o.step === 3) return A.start();
    o.step = (o.step || 0) + 1; window.scrollTo(0, 0);
  },
  obBack: () => { ui.ob.step--; ui.error = ''; },
  obAddBank: () => { ui.ob.banks.push({ name: 'Banque ' + (ui.ob.banks.length + 1), balance: '' }); },
  start: () => {
    const o = ui.ob, st = E.blank(T());
    for (const [k, b] of o.banks.entries()) { const m = parse(b.balance || '0'); if (!isFinite(m)) { ui.error = 'Solde invalide pour ' + b.name + '.'; return; } if (b.name.trim()) st.banks.push({ id: 'b' + k, name: b.name.trim(), balance: m }); }
    if (!st.banks.length) { ui.error = 'Ajoutez au moins une banque.'; return; }
    const pay = o.pay ? E.toDay(o.pay) : NaN; if (!(pay > T())) { ui.error = 'Indiquez la date de la prochaine paie.'; return; }
    const sal = parse(o.salary || '0'), d = parse(o.dailyAmount || '0'); if (!isFinite(sal) || !(d >= 0)) { ui.error = 'Montant invalide.'; return; }
    st.pay = { day: E.parts(pay).d, salary: sal, list: [{ i: pay, amount: sal }] }; st.daily = { on: o.daily, amount: d || 1300 };
    st.history = [{ i: T(), v: E.total(st) }];
    st.notif.on = !!(o.notif && BR); if (st.notif.on && !BR.notifAllowed()) BR.askNotif();
    S = st; save(); ui.error = ''; ui.coach = 0;
  }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  obDaily: (el, k) => { ui.ob.daily = el.checked; return render(); },
  obNotif: (el, k) => { ui.ob.notif = el.checked; return; }
});
/* Réglages · feuille d'une paie (date et montant, passée ou à venir).
   Dépend de : E.paydays. */
function paySheet() {
  const f = ui.form;
  return head('Paie') + `<div class="mut">${f.assumed ? 'Date et montant supposés : corrigez-les si vous les connaissez.' : f.orig == null ? 'Date à laquelle le salaire est arrivé sur le compte.' : 'Paie confirmée.'}</div>` + amountBox('p-amt', f.amount, 'data-in="form" data-v="amount" data-auto aria-label="Montant"', 'plus', '+') + field('Date', 'p-date', 'date', 'date', '') +
    (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') + `<div style="display:flex;justify-content:space-between;align-items:center">${f.assumed || f.orig == null ? '<span></span>' : `<button class="btn danger" data-a="delPay">Retirer</button>`}<button class="btn pri" data-a="savePay">Enregistrer</button></div>`;
}
/* sous-page Réglages › Paies */
/* statut : jour fixe, ou calendrier des agents de l'État (E.payEtat) ; avec ce dernier, les paies des 12 prochains mois, il ne reste que les montants */
const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
function pagePay() {
  const etat = S.pay.status === 'etat', t0 = Math.max(T(), S.anchor), pays = E.paydays(S, T() + (etat ? 370 : 100)).filter(p => p.i > t0).slice(0, etat ? 12 : 4);
  const seg = `<div class="segs">${[['', 'Jour fixe'], ['etat', 'Agent de l\'État']].map(([v, l]) => `<button class="seg${(S.pay.status || '') === v ? ' on' : ''}" data-a="payStatus" data-v="${v}" aria-pressed="${(S.pay.status || '') === v}">${l}</button>`).join('')}</div>`;
  const intro = etat ? `<div class="mut">La paie des agents de l'État suit un calendrier publié chaque année : le 3<sup>e</sup> jour ouvré avant la fin du mois, et le 22 décembre (ou le jour ouvré d'avant). Solde l'applique de lui-même, mois après mois : il ne reste que les montants à vérifier.</div><div class="sub" style="font-size:12.5px">Fonction publique territoriale ou hospitalière : la date dépend de votre employeur, gardez « Jour fixe ».</div>`
    : `<div class="mut">Chaque paie a sa date et son montant. Au-delà, l'app suppose le ${S.pay.day} du mois avec le dernier montant.</div>`;
  const row = p => `<button class="row" data-a="editPay" data-v="${p.i}"><span class="grow">${etat ? JOURS[E.parts(p.i).wd].replace(/^./, c => c.toUpperCase()) + ' ' : ''}${dm(p.i)} ${E.parts(p.i).y}${etat ? (p.assumed ? '' : '<span class="sub">montant confirmé</span>') : `<span class="sub">${p.assumed ? 'supposée, touchez pour confirmer' : 'confirmée'}</span>`}</span><span class="up">${money(p.amount)}</span></button>`;
  return `<section><h2>Votre paie</h2>${seg}</section>${intro}${etat ? `<h2 style="margin-top:4px">Les 12 prochaines paies</h2><div class="sub" style="font-size:12.5px;margin-top:-14px">Dates prévisionnelles du calendrier de l'État. Touchez une paie pour en changer le montant : prime, rappel, indemnité.</div>` : ''}<div>${pays.map(row).join('')}</div>${(() => { const got = S.pay.list.filter(p => p.i <= t0).slice(-6).reverse(); return `<h2 style="margin-top:8px">Paies reçues</h2><div class="mut">Les vraies dates d'arrivée du salaire, pour l'historique. Retenue seule si vous mettez à jour vos soldes le jour où il arrive et la veille, ou si vous la cochez « déjà passée » en avance.</div><div>${got.map(p => `<button class="row" data-a="editPay" data-v="${p.i}"><span class="grow">${dm(p.i)} ${E.parts(p.i).y}</span><span class="up">${money(p.amount)}</span></button>`).join('')}</div><button class="btn" data-a="addPastPay" style="align-self:flex-start">Ajouter une paie reçue</button>`; })()}
${etat ? '' : `<label class="lab" for="payday">Jour habituel<input id="payday" class="in" inputmode="numeric" value="${S.pay.day}" data-ch="payDay"></label>`}
<h2 style="margin-top:16px">Mise de côté</h2><div class="mut">Montant à garder à la fin de chaque cycle. Il est retiré du reste à vivre affiché.</div>${amountBox('saving', S.saving ? plain(S.saving) : '', 'data-ch="saving" aria-label="Mise de côté"', 'slim')}`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  /* passer au calendrier de l'État recale les paies à venir déjà confirmées sur la date officielle de leur mois (à 6 jours près), montants gardés */
  payStatus: v => { const n = E.normPay(E.copy(S)); if (v === 'etat') { n.pay.status = 'etat'; n.pay.list = n.pay.list.map(p => { if (p.i <= n.anchor) return p; const q = E.parts(p.i), j = E.payEtat(q.y, q.m); return Math.abs(j - p.i) <= 6 ? { i: j, amount: p.amount } : p; }).filter((p, k, a) => a.findIndex(x => x.i === p.i) === k); } else delete n.pay.status; commit(n, v === 'etat' ? 'Paie : calendrier des agents de l\'État' : 'Paie : jour fixe'); return true; },
  addPastPay: () => { const P = E.paydays(S, T()); ui.form = Object.assign(nf(), { mode: 'pay', orig: null, date: '', amount: plain(P.length ? P[P.length - 1].amount : S.pay.salary || 0), assumed: false }); ui.sheet = 'pay'; },
  editPay: v => { const p = E.paydays(S, T() + 100).find(x => x.i === Number(v)); ui.form = Object.assign(nf(), { mode: 'pay', orig: p.i, date: E.iso(p.i), amount: plain(p.amount), assumed: p.assumed }); ui.sheet = 'pay'; },
  savePay: () => {
    const f = ui.form, i = f.date ? E.toDay(f.date) : NaN, m = parse(f.amount);
    if (!(i > 0)) { f.error = 'Date invalide.'; return; } if (f.assumed && !(i > S.anchor)) { f.error = 'Date après la dernière mise à jour.'; return; } if (!(m >= 0)) { f.error = 'Montant invalide.'; return; }
    /* confirmer une paie supposée confirme aussi celles d'avant, telles quelles : la liste fait le calendrier jusqu'à sa dernière paie (E.paydays), elle les cacherait */
    const fill = f.assumed ? E.paydays(S, f.orig).filter(p => p.assumed && p.i > S.anchor && p.i < f.orig && Math.abs(p.i - i) > 12).map(p => ({ i: p.i, amount: p.amount })) : [];
    const n = E.normPay(E.copy(S)); n.pay.list = n.pay.list.filter(p => p.i !== f.orig && p.i !== i).concat(fill, { i, amount: m }).sort((a, b) => a.i - b.i);
    commit(n, 'Paie du ' + dm(i) + ' enregistrée'); return true;
  },
  delPay: v => { const n = E.normPay(E.copy(S)); n.pay.list = n.pay.list.filter(p => p.i !== Number(ui.form.orig)); commit(n, 'Paie retirée'); return true; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  payDay: (el, k) => { const n = E.copy(S); const d = parseInt(el.value, 10); if (d >= 1 && d <= 31) { n.pay.day = d; return commit(n, 'Jour de paie : le ' + d); } return false; /* valeur refusée : on redessine seulement */ },
  saving: (el, k) => { const n = E.copy(S); const m = parse(el.value || '0'); if (m >= 0) { n.saving = m; return commit(n, m ? money(m) + ' mis de côté par cycle' : 'Plus de mise de côté'); } return false; /* valeur refusée : on redessine seulement */ }
});
/* Réglages · feuille d'une banque (nom, solde).
   Dépend de : bankField (socle/banques.js). */
function bankSheet() {
  const f = ui.form;
  const w = f.kind === 'wallet';
  return head(w ? (f.id ? WALLET.l : WALLET.nouveau) : f.id ? 'Banque' : 'Nouvelle banque') + (w ? field('Nom', 'b-name', 'name', 'text', `placeholder="${WALLET.ex}" data-auto`) + setSw('Compter dans le budget', 'walletIn', f.inBudget !== false, f.inBudget !== false ? 'Son solde fait partie de votre argent disponible. Une recharge est un virement entre vos comptes ; ce que vous y consommez compte quand son solde baisse.' : 'Hors budget : son solde est un simple rappel (chèque cadeau, carte qu\'on veut seulement voir). Une recharge compte comme une dépense, le jour où elle part de votre banque.') : bankField('Banque', 'name')) + `<div class="mut">Solde actuel</div><div style="display:flex;gap:8px;align-items:center">${amountBox('b-bal', f.balance, 'data-in="form" data-v="balance" aria-label="Solde actuel"', 'slim')}<button class="btn" data-a="flip" data-v="b-bal" aria-label="Solde négatif">±</button></div>` +
    (f.id ? bankHistRow(f.id) : '') +
    (w && f.id ? `<button class="row" data-a="moveNew" data-dir="to" data-v="cc:${esc(f.id)}" style="min-height:48px"><span class="grow">Recharger<span class="sub">${f.inBudget !== false ? 'Un virement depuis une banque, jamais compté comme une dépense' : 'Depuis une banque ; hors budget, la recharge compte comme une dépense'}</span></span><span class="mut">›</span></button>` : '') + (f.error ? `<div class="warn">${esc(f.error)}</div>` : '') + `<div style="display:flex;justify-content:space-between;align-items:center">${f.id && S.banks.length > 1 ? '<button class="btn danger" data-a="deleteBank">Supprimer</button>' : '<span></span>'}<button class="btn pri" data-a="saveBank">Enregistrer</button></div>`;
}
/* fiche d'une banque : accès à son historique (Historique des soldes › Par banque), avec sa petite courbe sur 3 mois */
function bankHistRow(id) {
  const b = S.banks.find(x => x.id === id); if (!b) return '';
  const U = hbUpd(b.name).filter(u => !u.err), P = U.filter(u => u.i >= T() - 92).map(u => ({ t: u.i, v: u.after })), last = U[U.length - 1];
  return `<button class="row" data-a="histBank" data-v="${esc(b.name)}" style="min-height:56px;gap:10px"><span class="grow">Historique du solde<span class="sub">${U.length ? U.length + ' mise' + (U.length > 1 ? 's' : '') + ' à jour · dernière le ' + dm(last.i) : 'Aucune mise à jour pour l\'instant'}</span></span>${P.length > 1 ? hSpark(P, P[P.length - 1].v < P[0].v ? '#C8261B' : '#0F7A36') : ''}<span class="mut" aria-hidden="true">›</span></button>`;
}
/* sous-page Réglages › Comptes */
function pageBanks() {
  return `${S.banks.map(b => `<button class="row" data-a="editBank" data-v="${b.id}" style="gap:12px">${bankBadge(b.name)}<span class="grow">${esc(b.name)}${isWallet(b) ? `<span class="sub">${WALLET.l}${b.out ? ' · hors budget' : ''}</span>` : ''}</span><span class="${tone(b.balance)}">${money(b.balance)}</span></button>`).join('')}<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-a="addBank">Ajouter une banque</button><button class="btn" data-a="addWallet">Ajouter ${WALLET.un}</button></div>${(S.settings.myBanks || []).length ? `<div><div class="mut">Banques ajoutées par vous</div><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">${S.settings.myBanks.map(n => `<span class="btn" style="min-height:32px;font-size:12.5px;padding:0 4px 0 10px;gap:4px">${esc(n)}<button class="link" style="min-height:28px;padding:0 6px;text-decoration:none" data-a="forgetBank" data-v="${esc(n)}" aria-label="Retirer ${esc(n)}">×</button></span>`).join('')}</div></div>` : ''}<div class="mut" style="font-size:12px">${BANKS.length} banques proposées à la saisie ; tapez un autre nom pour en ajouter une.</div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  forgetBank: v => { const n = E.copy(S); n.settings.myBanks = (n.settings.myBanks || []).filter(x => x !== v); commit(n, 'Banque retirée de la liste'); return true; },
  addBank: () => { ui.form = Object.assign(nf(), { name: '', balance: '' }); ui.sheet = 'bank'; ui.picker = { key: 'name', q: '' }; },
  addWallet: () => { ui.form = Object.assign(nf(), { name: '', balance: '', kind: 'wallet', inBudget: true }); ui.sheet = 'bank'; },
  editBank: v => { const b = S.banks.find(x => x.id === v); ui.form = Object.assign(nf(), { id: b.id, name: b.name, balance: plain(b.balance), kind: b.kind || '', inBudget: !b.out }); ui.sheet = 'bank'; },
  saveBank: () => {
    const f = ui.form, m = parse(f.balance || '0'), n = E.copy(S);
    if (!f.name.trim()) { f.error = 'Indiquez un nom.'; return; } if (!isFinite(m)) { f.error = 'Solde invalide.'; return; }
    const w = f.kind === 'wallet'; if (!w) rememberBank(n, f.name);
    let b = f.id && n.banks.find(x => x.id === f.id);
    if (b) Object.assign(b, { name: f.name.trim(), balance: m }); else { b = Object.assign({ id: 'b' + Date.now(), name: f.name.trim(), balance: m }, w ? { kind: 'wallet' } : {}); n.banks.push(b); }
    if (w) { if (f.inBudget === false) b.out = true; else delete b.out; }
    commit(n, w ? WALLET.ok : 'Banque enregistrée'); return true;
  },
  deleteBank: () => { const n = E.copy(S); n.banks = n.banks.filter(b => b.id !== ui.form.id); commit(n, 'Banque supprimée'); return true; }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  walletIn: el => { ui.form.inBudget = el.checked; return render(); }
});
/* Réglages · données : sauvegarde automatique, export, import d'un fichier ou des données envoyées par le PC, sélecteur de fichiers Android.
   Dépend de : BR.saveFile, E.fromLegacy, E.migrateSaving, E.normPay, mirLost et mirClock (reglages/miroir.js). */
/* une sauvegarde lue (fichier, ou envoi du PC : legacy faux) : les données prêtes, ou null si elle n'est pas reconnue */
function impParse(o, legacy) {
  const n = o && o.app === 'solde' && o.v === 2 ? (o.savings = (o.savings || []).map(E.migrateSaving), E.normPay(o)) : legacy && o && o.historique_quotidien ? E.fromLegacy(o, T()) : null;
  return n && n.banks ? n : null;
}
/* feuille « Remplacer les données ? » ; envoyées par le PC (ui.impPC) : l'heure, ce que ce téléphone perdrait, Refuser */
function importSheet() {
  const n = ui.importing, pc = ui.impPC;
  const sum = `<div>Soldes au ${dm(n.anchor)} : <strong>${fmt(E.total(n))}</strong>, ${n.banks.length} banque${n.banks.length > 1 ? 's' : ''}, ${n.monthly.length} opérations mensuelles.</div>`;
  if (!pc) return head('Remplacer les données ?') + `${sum}${S ? '<div class="mut">Les données actuelles seront remplacées.</div>' : ''}<button class="btn pri end" data-a="confirmImport">${S ? 'Remplacer' : 'Commencer'}</button>`;
  const L = pc.lost, nl = L.log.length, nm = L.mv.length;
  const what = [nl ? `${nl} saisie${nl > 1 ? 's' : ''} (${nl > 1 ? 'dernière ' : ''}le ${dm(L.log[nl - 1].i)})` : '', nm ? `${nm} virement${nm > 1 ? 's' : ''}` : ''].filter(Boolean).join(' et ');
  const warn = !S ? '' : what ? `<div class="neg">Pas dans l'envoi : ${what} de ce téléphone. Remplacer les efface.</div><div class="mut">Pour les garder : sur le PC, reprenez d'abord les données du téléphone, puis renvoyez.</div>` : '<div class="pos">Toutes les saisies de ce téléphone y sont.</div>';
  return head('Données du PC') + `<div class="mut">Envoyées par le PC à ${mirClock(pc.at)}.</div>${sum}${warn}${S ? '<div class="mut">Vos données actuelles seront remplacées ; une copie est gardée dans Téléchargements.</div>' : ''}<div style="display:flex;gap:10px;justify-content:flex-end"><button class="btn" data-a="close">Refuser</button><button class="btn pri" data-a="confirmImport">${S ? 'Remplacer' : 'Commencer'}</button></div>`;
}
function autoBackup() {
  if (!S || !BR || demo || S.settings.autoBackup === false) return;
  const last = S.settings.lastBackup || 0; if (Date.now() - last < 7 * 864e5) return;
  try { BR.saveFile('solde-sauvegarde-auto-' + E.iso(T()) + '.json', JSON.stringify(S, null, 1)); S.settings.lastBackup = Date.now(); try { keep(); } catch (e) {} } catch (e) {}
}
async function exportData() {
  const name = 'solde-sauvegarde-' + E.iso(T()) + '.json', text = JSON.stringify(S, null, 1);
  if (BR) { try { ui.flash = 'Sauvegarde dans ' + BR.saveFile(name, text); } catch (e) { ui.flash = 'Export impossible.'; } return render(); }
  const host = window.claude && typeof window.claude.use === 'function' ? await window.claude.use('downloads').catch(() => null) : null;
  if (host) { try { await host.save({ filename: name, data: text }); ui.flash = 'Sauvegarde exportée'; } catch (e) { ui.flash = e && e.code === 'declined' ? 'Export annulé' : 'Export impossible ici.'; } return render(); }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  ui.flash = 'Sauvegarde exportée'; render();
}
function readFile(file) {
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const n = impParse(JSON.parse(rd.result), true);
      if (!n) throw new Error();
      ui.importing = n; ui.impPC = null; ui.sheet = 'import'; ui.error = '';
    } catch (e) { ui.error = 'Fichier non reconnu.'; ui.flash = S ? ui.error : ''; }
    render();
  };
  rd.readAsText(file);
}
/* Sélecteur de fichiers : au retour d'Android, l'app ne se redessine pas tant que le fichier n'est pas reçu (sinon le champ est remplacé et le fichier perdu) ; écoute posée sur le champ lui-même */
function onFilePick(ev) { const el = ev.target; el._done = true; ui.picking = 0; if (el.dataset.ch === 'file') { if (el.files[0]) readFile(el.files[0]); el.value = ''; return; } if (el.dataset.ch === 'rbfile') rbFiles(el).catch(e => { ui.rb.loading = false; ui.rb.err = 'Lecture impossible : ' + (e && e.message || e); render(); }); }
document.addEventListener('click', ev => { const el = ev.target; if (el && el.type === 'file') { ui.picking = Date.now(); el._done = false; el.addEventListener('change', onFilePick, { once: true }); } }, true);
window.addEventListener('focus', () => { if (ui.picking) setTimeout(() => { if (ui.picking && Date.now() - ui.picking > 1500) { ui.picking = 0; } }, 3000); });
/* sous-page Réglages › Sauvegarde et export */
function pageData() {
  if (demo) return demoData();
  const sw = setSw;
  return `${sw('Sauvegarde automatique chaque semaine', 'autoBackup', S.settings.autoBackup !== false, BR ? (S.settings.lastBackup ? 'Dernière le ' + new Date(S.settings.lastBackup).toLocaleDateString('fr-FR') + ', dans Téléchargements.' : 'Dans Téléchargements, à la prochaine ouverture.') : 'Dans l\'app Android.')}<div class="mut">Tout reste sur ce téléphone. Exportez de temps en temps, par exemple vers votre drive.</div><div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn pri" data-a="export">Exporter</button><label class="btn" style="display:inline-flex;align-items:center">Importer<input class="vh" type="file" accept=".json,application/json" data-ch="file"></label></div><button class="row" data-a="rpOpen" data-v="data" style="margin-top:6px"><span class="grow">Bilan de patrimoine<span class="sub">PDF à envoyer : livrets, Bourse, courbes et chiffres clés, à composer avant de partager.</span></span><span class="mut">›</span></button><button class="row" data-a="exportAi"><span class="grow">Exporter pour une IA<span class="sub">Fichier Markdown (.md) : budget, épargne, lignes, cours du jour, ordres, frais. À joindre dans un chat.</span></span><span class="mut">›</span></button><button class="btn danger" data-a="reset" style="align-self:flex-start;margin-top:14px">${ui.resetArm ? 'Confirmer l\'effacement' : 'Tout effacer'}</button>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  confirmImport: () => {
    const n = ui.importing, pc = ui.impPC; ui.importing = null; ui.impPC = null;
    /* données du PC : une copie de celles du téléphone d'abord, dans Téléchargements */
    if (pc && S && BR) try { BR.saveFile('solde-avant-pc-' + E.iso(T()) + '.json', JSON.stringify(S, null, 1)); } catch (e) {}
    if (S) commit(n, pc ? 'Données du PC en place' : 'Données importées'); else { S = n; save(); ui.sheet = null; render(); } return true;
  },
  export: () => { exportData(); return true; },
  reset: () => { if (demo) return A.demoQuit(); if (!ui.resetArm) { ui.resetArm = true; return; } try { localStorage.removeItem(KEY); localStorage.removeItem(CL_KEY()); } catch (e) {} CL = null; S = null; prev = null; ui.resetArm = false; ui.tab = 'home'; ui.ob.step = 0; syncNotifOff(); }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  autoBackup: (el, k) => { const n = E.copy(S); n.settings.autoBackup = el.checked; if (el.checked) n.settings.lastBackup = 0; prev = S; S = n; save(); autoBackup(); ui.flash = el.checked ? 'Sauvegarde automatique activée' : 'Sauvegarde automatique coupée'; return render(); }
});
/* Réglages · PC : le lien avec Solde sur ordinateur (Miroir.java). Menu à part, visible d'office (4.2.14) : on appaire un PC une fois,
   le petit serveur du téléphone ne s'ouvre qu'à partir de là (avant, rien n'écoute) ; ensuite le PC garde le lien ouvert tant que
   Solde est ouverte ici, et la page dit où il en est : Relié, Hors de portée, À réappairer, En pause.
   En retour, le PC peut envoyer ses données (Envoyer au téléphone) : mirIn les propose dans la feuille d'import (reglages/donnees.js).
   Dépend de : BR.mirrorState, mirrorSet, mirrorPut, mirrorPair, mirrorForget, mirrorTake (MainActivity, Miroir.java), mirLive et keep() (socle/etat.js).
   Règle : réglage propre au téléphone, gardé côté Android, jamais dans S ; ce qui vient du PC ne remplace rien sans un toucher. */
const mirAvail = () => !!(BR && BR.mirrorState) && !demo; /* mode test : le Miroir reste celui des vraies données */
function mirState() { try { return JSON.parse(BR.mirrorState()); } catch (e) { return { on: false }; } }
/* au démarrage : le serveur peut tourner avant que l'app lui ait donné ses données */
function mirInit() { if (!mirAvail()) return; const s = mirState(); mirLive = !!s.on; if (mirLive && S) try { BR.mirrorPut(JSON.stringify(S)); } catch (e) {} if (s.in) mirIn(true); }
/* un PC vient d'être appairé (MainActivity, window.soldeMirrorPaired) : le lien s'ouvre, l'app lui donne ses données */
window.soldeMirrorPaired = () => { if (!mirAvail()) return; mirInit(); ui.flash = 'PC appairé'; render(); };
/* ce que ce téléphone a et que les données du PC n'ont pas : ses saisies et ses virements, effacés si on remplace */
function mirLost(a, b) {
  if (!a) return { log: [], mv: [] };
  const k = e => e.i + ':' + (e.at || 0), hl = new Set((b.log || []).map(k)), hm = new Set((b.moves || []).map(m => m.id));
  return { log: (a.log || []).filter(e => !hl.has(k(e))), mv: (a.moves || []).filter(m => !hm.has(m.id)) };
}
/* données envoyées par le PC (Préférences › Téléphone › Envoyer au téléphone) : proposées, jamais appliquées d'office.
   Appelée par MainActivity (window.soldeMirrorIn) dès la réception, ou au démarrage si un envoi attend. */
function mirIn(quiet) {
  if (!mirAvail() || !BR.mirrorTake) return;
  let o = null; try { o = JSON.parse(BR.mirrorTake() || 'null'); } catch (e) {}
  if (!o) return;
  const n = o.s && impParse(o.s, false);
  if (!n) { ui.flash = 'Données du PC non reconnues'; if (!quiet) render(); return; }
  Object.assign(ui, { importing: n, impPC: { at: o.at || Date.now(), lost: mirLost(S, n) }, sheet: 'import', error: '' });
  if (!quiet) render();
}
window.soldeMirrorIn = () => mirIn(false);
const mirClock = ms => { const d = new Date(ms); return d.getHours() + ' h ' + String(d.getMinutes()).padStart(2, '0'); };
const mirWhen = ms => { const d = new Date(ms).toDateString(), t = Date.now(); return d === new Date(t).toDateString() ? 'à ' + mirClock(ms) : d === new Date(t - 864e5).toDateString() ? 'hier à ' + mirClock(ms) : 'le ' + new Date(ms).toLocaleDateString('fr-FR'); };
const mirLeft = s => Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0') + ' s';

/* l'état du lien. Le PC appairé garde une relève ouverte (wait) et la renouvelle au moins toutes les 25 s : vu depuis moins de 30 s, il est relié.
   off : aucun PC ; pair : appairage en cours ; pause : lien coupé ici ; ok : relié ; redo : un PC à l'ancien appairage frappe ; far : hors de portée */
const MIR_FRESH = 30000;
function mirStatus(s) {
  if (s.code) return 'pair';
  if (!s.paired) return 'off';
  if (!s.on) return 'pause';
  if (s.wait || Date.now() - (s.seen || 0) < MIR_FRESH) return 'ok';
  return s.no && s.no > (s.seen || 0) ? 'redo' : 'far';
}
const MIR_W = { off: 'Aucun PC appairé', pair: 'Appairage en cours', pause: 'En pause', ok: 'Relié', redo: 'À réappairer', far: 'Hors de portée' };
/* sous-titre de la ligne de Réglages */
function mirRowSub() {
  const s = mirState(), st = mirStatus(s);
  if (st === 'off') return 'Solde sur ordinateur : appairez un PC';
  if (st === 'far') return 'Hors de portée · ' + (s.seen ? 'dernier contact ' + mirWhen(s.seen) : 'pas encore connecté');
  return MIR_W[st];
}
/* le dessin : ce téléphone ⟷ le PC ; trait plein vert relié (deux points qui passent), pointillés sinon, rouge à réappairer */
function mirPic(st) {
  const col = { ok: '#0F7A36', redo: '#C8261B', pair: '#2236D9' }[st] || '#8A8D96', dash = st === 'ok' ? '' : ' stroke-dasharray="5 6"';
  const mid = st === 'ok' ? '<circle class="mir-flow" cx="84" cy="48" r="3.5" fill="#0F7A36"/><circle class="mir-flow d2" cx="84" cy="48" r="3.5" fill="#0F7A36"/>'
    : st === 'redo' ? '<path d="M147 41l14 14M161 41l-14 14" stroke="#C8261B" stroke-width="2.5" stroke-linecap="round"/>' : '';
  return `<svg class="mir-pic" viewBox="0 0 320 104" role="img" aria-label="Ce téléphone et le PC : ${MIR_W[st].toLowerCase()}">
<rect x="30" y="12" width="42" height="72" rx="8" fill="#fff" stroke="#101114" stroke-width="2"/><path d="M45 76h12" stroke="#101114" stroke-width="2" stroke-linecap="round"/>
<line x1="80" y1="48" x2="226" y2="48" stroke="${col}" stroke-width="2.5" stroke-linecap="round"${dash}/>${mid}
<rect x="238" y="20" width="62" height="44" rx="4" fill="#fff" stroke="#101114" stroke-width="2"/><path d="M228 70h82l-6 8h-70z" fill="#fff" stroke="#101114" stroke-width="2" stroke-linejoin="round"/>
<text x="51" y="100" text-anchor="middle">Ce téléphone</text><text x="269" y="100" text-anchor="middle">PC</text></svg>`;
}
/* sous-page Réglages › PC */
function pagePC() {
  if (demo) return '<div class="mut">Le mode test ne touche pas au lien avec le PC : il reste celui de vos vraies données, et le PC ne voit rien des données fictives. Quittez le mode test pour appairer un PC ou voir l\'état du lien.</div><button class="btn" data-a="demoQuit" style="align-self:flex-start">Quitter le mode test</button>';
  if (!mirAvail()) return '<div class="mut">Dans l\'app Android : la version PC de Solde se relie au téléphone par son partage de connexion.</div>';
  const s = mirState(), st = mirStatus(s);
  mirWatch(s);
  const say = {
    off: 'Pour Solde sur ordinateur : le PC connecté au partage de connexion du téléphone, en Wi-Fi ou par câble USB, affiche vos données en direct et peut vous envoyer les siennes. Rien n\'écoute sur le réseau avant l\'appairage.',
    pair: 'Sur le PC : Préférences › Téléphone (ou « Téléphone » en haut de la fenêtre), puis tapez ce code.',
    pause: 'Le téléphone ne répond plus au PC. L\'appairage est gardé : rallumez le lien quand vous voulez.',
    ok: 'Chaque modification part aussitôt vers le PC, chiffrée.' + (s.last ? ' Dernier envoi ' + mirWhen(s.last) + '.' : ''),
    redo: 'Un PC essaie de se connecter avec un ancien appairage. Appairez-le de nouveau.',
    far: (s.seen ? 'Dernier contact ' + mirWhen(s.seen) + '.' : 'Le PC ne s\'est pas encore connecté.') + ' Il doit être relié au partage de connexion du téléphone, Solde ouverte des deux côtés ; il réessaie de lui-même.'
  }[st];
  const code = st === 'pair' ? `<div class="mir-code num" aria-label="Code d'appairage">${s.code.slice(0, 3)} ${s.code.slice(3)}</div><div class="mut">Encore <span id="mir-left">${mirLeft(s.left)}</span>.</div>` : '';
  const btn = st === 'pair' ? '<button class="btn" data-a="mirPair" data-v="0">Annuler</button>'
    : !s.paired ? '<button class="btn pri" data-a="mirPair" data-v="1">Appairer un PC</button>'
    : `<button class="btn${st === 'redo' ? ' pri' : ''}" data-a="mirPair" data-v="1">Appairer un autre PC</button><button class="btn" data-a="mirForget">Oublier ce PC</button>`;
  return `<section class="mir-card">${mirPic(st)}<div class="mir-st st-${st}"><span class="mir-dot" aria-hidden="true"></span>${MIR_W[st]}</div><div class="mut">${say}</div>${code}<div class="mir-btns">${btn}</div></section>
${s.in ? '<button class="row" data-a="mirTake"><span class="grow" style="font-weight:650">Données reçues du PC<span class="sub" style="font-weight:400">À regarder avant de remplacer les vôtres.</span></span><span class="mut">›</span></button>' : ''}
${s.paired && st !== 'pair' ? setSw('Lien actif', 'mirror', s.on, 'Coupé, le téléphone ne répond plus au PC ; l\'appairage est gardé.') : ''}
<div class="mut">Le téléphone ne répond que quand Solde est ouverte et déverrouillée. Données chiffrées, réseau local seulement. Le PC peut aussi vous envoyer ses données : elles ne remplacent les vôtres que si vous acceptez.</div>`;
}
/* la page ouverte : l'état relu chaque seconde, redessiné quand il change ; le décompte de l'appairage à jour.
   Quitter la page arrête un appairage en cours. */
let mirTick = null, mirKey = '';
const mirSig = s => mirStatus(s) + '|' + !!s.paired + '|' + !!s.in;
function mirWatch(s0) {
  mirKey = mirSig(s0);
  if (mirTick) return;
  mirTick = setInterval(() => {
    const s = mirState(), here = ui.tab === 'settings' && ui.sub === 'pc';
    if (!here) { clearInterval(mirTick); mirTick = null; if (s.code) try { BR.mirrorPair(false); } catch (e) {} return; }
    const k = mirSig(s);
    if (k !== mirKey) { if (mirKey.startsWith('pair|false') && k.startsWith('off|')) ui.flash = 'Code expiré, recommencez'; return render(); }
    const el = document.getElementById('mir-left'); if (el) el.textContent = mirLeft(s.left);
  }, 1000);
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  mirPair: v => { if (mirAvail()) try { BR.mirrorPair(v === '1'); } catch (e) {} },
  mirForget: () => { if (!mirAvail()) return; try { BR.mirrorForget(); } catch (e) {} mirLive = false; ui.flash = 'PC oublié'; },
  mirTake: () => { mirIn(true); }
});
/* changements de cet écran (data-ch) : le lien en pause ou repris */
Object.assign(CHG, {
  mirror: el => {
    if (!mirAvail()) return false;
    let s = { on: false }; try { s = JSON.parse(BR.mirrorSet(el.checked)); } catch (e) {}
    mirLive = !!s.on; if (mirLive && S) try { BR.mirrorPut(JSON.stringify(S)); } catch (e) {}
    ui.flash = mirLive ? 'Lien avec le PC repris' : 'Lien avec le PC en pause'; return render();
  }
});
/* Aide · visite guidée de l'accueil au premier lancement (TOUR, coach).
   Dépend de : ui.coach, l'écran d'accueil (sélecteurs des éléments montrés). */
const TOUR = [
  ['#c-rav', 'Votre reste à vivre', 'Ce qu\'il reste d\'ici la paie, une fois vos opérations prévues déduites. Touchez-le pour voir le calcul pas à pas.'],
  ['#c-day', 'Par jour', 'Le même montant réparti sur les jours restants. La pastille le compare à votre dépense habituelle.'],
  ['#chart', 'La courbe', 'Glissez le doigt dessus pour lire votre solde prévu à chaque date.'],
  ['[data-a=openUpdate]', 'Mettez à jour', 'Quand vous consultez vos banques, recopiez les soldes ici : le calcul repart de vrais chiffres.'],
  ['.fab', 'Un imprévu ?', 'Une grosse dépense ou une rentrée à venir s\'ajoute avec +. Pas les petits achats.'],
  ['.tab[data-v=savings]', 'Épargne', 'Vos livrets : plafonds, taux et intérêts de l\'année. Ils n\'entrent pas dans le reste à vivre.'],
  ['.tab[data-v=invest]', 'Bourse', 'Vos ETF et actions : cours, courbe, alertes. Facultatif.'],
  ['.tab[data-v=settings]', 'Ce qui revient chaque mois', 'Loyer, abonnements, remboursements : à ajouter dans Réglages. On commence ?']];
function coach() {
  let el = document.getElementById('coach');
  if (ui.coach === null || !S || ui.tab !== 'home' || ui.sheet) { if (el) el.remove(); return; }
  const [sel, title, text] = TOUR[ui.coach], target = document.querySelector(sel);
  if (!target) { ui.coach = null; return; }
  if (!el) { el = document.createElement('div'); el.id = 'coach'; document.body.appendChild(el); }
  target.scrollIntoView({ block: 'center', behavior: 'instant' });
  requestAnimationFrame(() => {
    const r = target.getBoundingClientRect(), pad = 6, below = r.top < innerHeight / 2, last = ui.coach === TOUR.length - 1;
    el.innerHTML = `<div class="hole" style="left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px"></div>
<div class="tip glass" role="dialog" aria-live="polite" style="${below ? 'top:' + Math.min(r.bottom + 14, innerHeight - 190) : 'bottom:' + Math.max(innerHeight - r.top + 14, 20)}px"><div class="mut" style="font-size:12px">${ui.coach + 1} sur ${TOUR.length}</div><div style="font-size:17px;font-weight:700;margin:2px 0 4px">${title}</div><div style="font-size:14px;line-height:1.4">${text}</div>
<div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px"><button class="link" data-a="tourEnd">Passer</button><button class="btn pri" data-a="${last ? 'tourGo' : 'tourNext'}">${last ? 'Ajouter mon loyer' : 'Suivant'}</button></div></div>`;
  });
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  tourNext: () => { ui.coach++; },
  tourEnd: () => { ui.coach = null; S.settings.toured = true; save(); },
  tourGo: () => { ui.coach = null; S.settings.toured = true; save(); ui.tab = 'settings'; ui.sub = 'monthly'; A.newRule(); A.tpl('Loyer', { dataset: { d: '5', s: 'out' } }); },
  replayTour: () => { ui.tab = 'home'; ui.sub = ''; ui.coach = 0; window.scrollTo(0, 0); },
  showGuide: () => { S.settings.guide = true; save(); ui.tab = 'home'; ui.sub = ''; },
  guideOff: () => { S.settings.guide = false; save(); }
});
/* Aide · guides pas à pas des écrans les plus riches (GUIDES). Données et gestes de chaque étape.
   Dépend de : ui, les écrans guidés. */
/* ---------- Guides interactifs : visites pas à pas des écrans les plus riches ----------
   Chaque étape vise un élément de l'écran (sélecteur ou fonction) ; une étape dont l'élément n'existe pas est sautée. */
const gq = s => typeof s === 'function' ? s() : document.querySelector(s);
const gH2 = (txt, root) => { const h = [...(root || document).querySelectorAll('h2')].find(x => x.textContent.trim().startsWith(txt)); return h ? (h.closest('section') || h) : null; };
const GUIDES = {
  update: { t: 'Mettre à jour ses soldes', d: 'Le geste qui garde tout juste', go: () => { ui.tab = 'home'; ui.view = null; ui.sub = ''; ui.sheet = null; window.scrollTo(0, 0); }, end: () => { if (ui.sheet === 'update') ui.sheet = null; },
    steps: [
      { s: 'button[data-a=openUpdate]', t: 'Mettre à jour', x: 'Quand vous consultez vos banques, recopiez ici leurs soldes. Tout le reste se recalcule à partir de ces vrais chiffres.' },
      { s: () => { const i = document.querySelector('.sheet input[data-in=bal]'); return i ? i.closest('div[style*="padding:8px 0 4px"]') || i : null; }, t: 'Un solde par banque', x: 'Le solde affiché par votre banque, maintenant. L\'écart avec l\'estimation de l\'app s\'affiche à côté.', prep: () => { A.openUpdate(); } },
      { s: () => { const b = [...document.querySelectorAll('.sheet strong')].find(x => /passées \?/.test(x.textContent)); return b; }, t: 'Opérations passées ?', x: 'Décochez ce qui n\'apparaît pas encore sur votre compte : l\'opération sera comptée quand elle passera, sans faux écart.' },
      { s: () => [...document.querySelectorAll('.sheet strong')].find(x => /en avance/.test(x.textContent)), t: 'Passées en avance', x: 'Cochez une opération déjà débitée avant sa date, pour ne pas la compter deux fois.' },
      { s: '.sheet [data-a=saveUpdate]', t: 'Enregistrer', x: 'Chaque mise à jour devient un point de l\'historique des soldes. Deux ou trois par semaine suffisent pour que l\'app apprenne votre vraie dépense.' }] },
  hist: { t: 'Historique des soldes', d: 'Réel contre attendu, écarts, statistiques', go: () => { ui.tab = 'settings'; ui.sub = 'hist'; ui.view = null; ui.hview = ''; ui.hf = 'all'; ui.hfb = ''; ui.hsel = null; window.scrollTo(0, 0); }, end: () => { ui.hview = ''; },
    steps: [
      { s: () => gH2('Réel et attendu'), prep: () => { ui.hview = ''; }, t: 'L\'idée générale', x: 'Chaque mise à jour est un relevé. Entre deux relevés, l\'app compare ce qui s\'est passé à ce qui était attendu. La courbe montre votre solde réel, le trait gris ce qui était attendu. Glissez le doigt pour lire, touchez un point pour l\'ouvrir.' },
      { s: '.hl button.row', t: 'Le journal', x: 'Une ligne par saisie. Le montant à droite est l\'écart depuis la saisie précédente : gris sous 10 € (dans le prévu), rouge pour un dépassement, vert pour une marge.', prep: () => { ui.hsel = null; } },
      { s: '.hl-calc-box', t: 'Le calcul', x: 'Variation réelle, moins les opérations passées (loyer, abonnements…), moins le quotidien attendu, réparti sur vos heures actives : la nuit ne coûte rien. Ce qui reste, c\'est l\'écart : un dépassement s\'il est négatif, une marge s\'il est positif.', prep: () => { const c = hChain().filter(x => x.tot != null).pop(); ui.hsel = c ? c.k : null; } },
      { s: '.hl.open .ed-btn', t: 'Le crayon', x: 'Une note, une dépense exceptionnelle (visible, mais hors calcul de votre quotidien) ou une erreur de saisie : tout se règle ici, rarement.' },
      { s: () => gH2('Bilan'), t: 'Bilan', x: 'L\'écart moyen par jour de saisie, la part des jours à 10 € près, la précision dans le temps et votre rythme de mises à jour.', prep: () => { ui.hsel = null; ui.hview = ''; } },
      { s: '[data-a=histView][data-v=stats]', t: 'Statistiques détaillées', x: 'Les statistiques plus fines sont rangées ici : dépense réelle, semaines, mois, régularité, banques, ponctualité.', prep: () => { ui.hview = ''; } },
      { s: () => gH2('Statistiques'), prep: () => { ui.hview = 'stats'; }, t: 'Statistiques', x: 'Votre vraie dépense par jour sur 30 jours, sa tendance, sa régularité, l\'historique semaine par semaine et le bilan par mois.' },
      { s: '#h-pace', t: 'À votre rythme réel', x: 'Ce qu\'il vous resterait la veille de la paie en continuant comme ces 30 derniers jours. Un bouton aligne la dépense prévue sur la réalité.' },
      { s: () => gH2('Régularité'), t: 'Régularité', x: 'Un carré par jour sur 12 semaines : vert dans le prévu (à 10 € près), rouge un dépassement, bleu une marge. Touchez un carré pour ouvrir le jour.' },
      { s: () => gH2('Ponctualité'), t: 'Ponctualité', x: 'Les prélèvements qui passent souvent plus tard ou plus tôt que prévu, avec une proposition de nouvelle date.' },
      { s: () => gH2('Méthode'), prep: () => { ui.hview = ''; }, t: 'La méthode', x: 'La formule en une phrase, et vos heures actives : réglez-les si vos journées commencent ou finissent autrement.' }] },
  savings: { t: 'Épargne', d: 'Livrets, intérêts, rendement réel', go: () => { ui.tab = 'savings'; ui.view = null; ui.sub = ''; ui.sheet = null; window.scrollTo(0, 0); }, end: () => { if (ui.sheet === 'sdetail') ui.sheet = null; },
    steps: [
      { s: '.bleed.blue', t: 'Votre épargne', x: 'Le total de vos livrets, les intérêts de l\'année et ce qui est déjà acquis. L\'épargne n\'entre jamais dans le reste à vivre.' },
      { s: () => gH2('Tous les livrets'), t: 'L\'année en courbe', x: 'Le solde cumulé de vos livrets et, dessous, les intérêts qui s\'accumulent quinzaine par quinzaine. Glissez le doigt pour lire une date.' },
      { s: () => gH2('Rendement réel'), t: 'Rendement réel', x: 'Vos taux face à l\'inflation (chiffre officiel mis à jour chaque semaine) : ce que votre épargne gagne vraiment en pouvoir d\'achat.' },
      { s: () => gH2('Mouvements') || document.querySelector('main [data-a=moveNew]'), t: 'Virements', x: 'Vos virements entre comptes courants, livrets et comptes de Bourse : immédiats ou programmés, jamais comptés comme une dépense. L\'app prévient si un livret est plein ou si un retrait pose problème.' },
      { s: 'button.row[data-a=openSaving]', t: 'Un livret', x: 'Chaque ligne : solde, taux, plafond et intérêts de l\'année. Touchez-la pour le détail.' },
      { s: () => gH2('Taux', document.querySelector('.sheet')), t: 'Le détail', x: 'Les changements de taux, les opérations et le calcul des intérêts par quinzaine, tel que la banque le fait.', prep: () => { if ((S.savings || []).length) A.openSaving(0); } }] },
  invest: { t: 'Bourse', d: 'Comptes, lignes, ordres, analyses', go: () => { ui.tab = 'invest'; ui.view = null; ui.sub = ''; ui.sheet = null; window.scrollTo(0, 0); },
    steps: [
      { s: '.bleed.blue', t: 'Votre portefeuille', x: 'La valeur de tous vos comptes, la plus-value depuis l\'achat et la variation du jour. Cours différés d\'environ 15 minutes.' },
      { s: () => gH2('Évolution'), t: 'Évolution', x: 'La valeur dans le temps, d\'après vos ordres datés, face à ce que vous avez versé. Choisissez la période et filtrez par compte.' },
      { s: 'button[data-a=openAcct]', t: 'Un compte', x: 'Chaque enveloppe (PEA, compte-titres, PER…) avec sa banque, ses règles (horloge des 5 ans, versements, espèces) et sa plus-value. Touchez-la pour sa fiche.' },
      { s: 'button.row[data-a=openDetail]', t: 'Une ligne', x: 'Un titre : quantité, cours, plus-value et variation du jour. Touchez-le pour ses ordres, sa courbe et ses alertes.' },
      { s: '.wz-entry[data-a=bgOpenNew]', t: 'Ouvrir un compte', x: 'Le guide pas à pas : choisir le courtier, puis tout renseigner d\'un coup.' },
      { s: '.ai-card', t: 'Claude', x: 'Si l\'IA est active : l\'évolution de vos lignes expliquée, ou un avis sur votre répartition.' },
      { s: () => gH2('Répartition'), t: 'Répartition', x: 'Le poids de chaque ligne dans le portefeuille.' },
      { s: () => gH2('Ordres'), t: 'Ordres', x: 'Chaque achat ou vente avec ses frais : c\'est la base du prix de revient, de la plus-value et des versements par compte.' },
      { s: '[data-a=openStats]', t: 'En chiffres', x: 'La page d\'analyse : performance réelle (TRI), frais annuels, exposition, fiscalité et projection.' }] },
  patri: { t: 'Patrimoine', d: 'Tout ce que vous possédez', go: () => { ui.tab = 'home'; ui.view = 'patri'; ui.sub = ''; ui.sheet = null; window.scrollTo(0, 0); },
    steps: [
      { s: 'main .num', t: 'Votre patrimoine', x: 'Comptes, livrets, Bourse et collection additionnés, avec la variation sur la période et sur 30 jours.' },
      { s: 'main .scrub', t: 'La courbe', x: 'Chaque couleur est un type de placement. Glissez le doigt pour lire la composition à une date ; touchez une couleur, ou une ligne de la répartition, pour l\'isoler.' },
      { s: () => gH2('Répartition'), t: 'Répartition', x: 'Le détail par compte, livret et enveloppe, avec les plus-values latentes.' },
      { s: () => gH2('Disponibilité'), t: 'Disponibilité', x: 'Ce qui est mobilisable tout de suite contre ce qui est investi, et les plus-values comprises dans le total.' },
      { s: '[data-a=patriOpen]', t: 'Vos couleurs', x: 'Couleurs, repères et inclusion des comptes courants : la présentation se règle ici.' }] }
};
(window.visualViewport || window).addEventListener('resize', () => { if (ui.guide) guideShow(); });
/* Aide · moteur des guides pas à pas : entrée dans une étape, bulle et zone éclairée.
   Dépend de : GUIDES (aide/guides.js), render. */
function guideEnter(k) { const G = GUIDES[ui.guide.id], st = G.steps[k]; ui.guide.k = k; if (st && st.prep) st.prep(); }
function guideShow() {
  let el = document.getElementById('gcoach');
  if (!ui.guide || !S) { if (el) el.remove(); return; }
  const G = GUIDES[ui.guide.id], st = G.steps[ui.guide.k], target = st && gq(st.s);
  if (!target) { if (el) el.remove(); setTimeout(() => { if (!ui.guide) return; if (ui.guide.k + 1 < G.steps.length) guideEnter(ui.guide.k + 1); else { if (G.end) G.end(); ui.flash = ui.guide.seen ? '' : 'Rien à montrer ici pour l\'instant : ajoutez d\'abord quelques données.'; ui.guide = null; } render(); }, 0); return; }
  ui.guide.seen = true;
  if (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) document.activeElement.blur();
  if (!el) { el = document.createElement('div'); el.id = 'gcoach'; document.body.appendChild(el); }
  const tall = target.getBoundingClientRect().height > innerHeight * 0.42;
  target.scrollIntoView({ block: tall ? 'start' : 'center', behavior: 'instant' });
  const n = G.steps.length, k = ui.guide.k, last = k === n - 1, anim = !!document.querySelector('.sheet.enter');
  /* une fiche qui vient de s'ouvrir glisse encore : on mesure après son animation */
  setTimeout(() => requestAnimationFrame(() => {
    if (!ui.guide || ui.guide.k !== k || !document.body.contains(target)) return;
    /* élément haut : on le cale en haut, on n'éclaire que la partie visible au-dessus de la bulle, placée en bas */
    const r = target.getBoundingClientRect(), pad = 6, TIP = 236, vh = window.visualViewport ? window.visualViewport.height : innerHeight;
    const top = Math.max(8, r.top - pad), big = r.height + pad * 2 > vh - TIP - 40;
    const h = big ? Math.max(60, vh - TIP - 24 - top) : Math.min(vh - 16, r.height + pad * 2), below = !big && r.top + r.height / 2 < vh / 2;
    const pos = big ? 'bottom:16px' : below ? 'top:' + Math.min(top + h + 12, vh - TIP) + 'px' : 'bottom:' + Math.max(innerHeight - top + 12, 16) + 'px';
    el.innerHTML = `<div class="hole" style="left:${r.left - pad}px;top:${top}px;width:${r.width + pad * 2}px;height:${h}px"></div>
<div class="tip glass" role="dialog" aria-live="polite" style="${pos}"><div style="display:flex;justify-content:space-between;align-items:center"><span class="mut" style="font-size:12px">${esc(G.t)} · ${k + 1} sur ${n}</span><span class="g-dots">${G.steps.map((_, j) => `<i class="${j === k ? 'on' : ''}"></i>`).join('')}</span></div><div style="font-size:17px;font-weight:700;margin:4px 0">${esc(st.t)}</div><div style="font-size:14px;line-height:1.45">${esc(st.x)}</div>
<div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px"><button class="link" data-a="guideEnd">${last ? 'Fermer' : 'Quitter'}</button><span style="display:flex;gap:8px">${k ? '<button class="btn" data-a="guidePrev">Précédent</button>' : ''}<button class="btn pri" data-a="guideNext">${last ? 'Terminer' : 'Suivant'}</button></span></div></div>`;
  }), anim ? 400 : 0);
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  guideStart: v => { if (!GUIDES[v]) return; ui.coach = null; ui.guide = { id: v, k: 0 }; GUIDES[v].go(); guideEnter(0); },
  guideNext: () => { const G = GUIDES[ui.guide.id]; if (ui.guide.k + 1 >= G.steps.length) return A.guideEnd(); guideEnter(ui.guide.k + 1); },
  guidePrev: () => { let k = ui.guide.k - 1; const G = GUIDES[ui.guide.id]; while (k > 0 && !gq(G.steps[k].s) && !G.steps[k].prep) k--; guideEnter(Math.max(0, k)); },
  guideEnd: () => { const G = ui.guide && GUIDES[ui.guide.id]; if (G && G.end) G.end(); ui.guide = null; }
});
/* Aide · page d'aide : visite, guides d'ouverture, fiches par placement.
   Dépend de : E.SAVING_TYPES, HELP_FEATS (aide/fonctions.js). */
function rateNow(type) { const R = (E.SAVING_TYPES[type] || {}).rates || [], d = E.iso(T()); let r = null; R.forEach(x => { if (x[0] <= d) r = x[1]; }); return r; }
const capOf = type => fmt((E.SAVING_TYPES[type] || {}).cap || 0).replace(',00', '');
const pctOf = type => { const r = rateNow(type); return r == null ? '' : num(r, r % 1 ? (String(r).split('.')[1].length > 1 ? 2 : 1) : 0) + ' %'; };
function helpAssets() {
  return [
    { k: 'cc', t: 'Compte courant', s: 'L\'argent du quotidien, base du reste à vivre', p: ['Solde part de vos soldes bancaires, retire les opérations prévues jusqu\'à la paie et votre dépense du quotidien : c\'est le reste à vivre.', 'Mettez vos soldes à jour 2 ou 3 fois par semaine : les opérations passées sont pointées, les autres restent « à pointer ».', 'Une grosse dépense ou une rentrée à venir s\'ajoute avec le bouton + de l\'accueil.'], go: [['Mes banques', 'sub:banks'], ['Opérations mensuelles', 'sub:monthly']] },
    { k: 'la', t: 'Livret A et LDDS', s: 'Épargne de précaution, disponible à tout moment', p: ['Taux fixé par l\'État, aujourd\'hui ' + pctOf('livretA') + ', révisé en février et en août. Intérêts sans impôt ni prélèvements sociaux.', 'Plafonds de versement : ' + capOf('livretA') + ' pour le Livret A, ' + capOf('ldds') + ' pour le LDDS (intérêts capitalisés en plus).', 'Les intérêts se calculent par quinzaine : un dépôt compte à partir du 1er ou du 16 suivant, un retrait cesse de rapporter à la quinzaine précédente. Solde fait ce calcul.'], go: [['Ajouter un Livret A', 'add:livretA'], ['Ajouter un LDDS', 'add:ldds']] },
    { k: 'lep', t: 'LEP', s: 'Le livret le mieux rémunéré, sous conditions de revenus', p: ['Réservé aux foyers sous un plafond de revenu fiscal de référence, vérifié chaque année par la banque.', 'Taux aujourd\'hui : ' + pctOf('lep') + '. Plafond : ' + capOf('lep') + '. Intérêts sans impôt ni prélèvements sociaux.', 'À remplir avant le Livret A quand vous y avez droit.'], go: [['Ajouter un LEP', 'add:lep']] },
    { k: 'lj', t: 'Livret Jeune', s: 'De 12 à 25 ans', p: ['Plafond : ' + capOf('jeune') + '. Taux libre fixé par la banque, au moins celui du Livret A.', 'Intérêts sans impôt ni prélèvements sociaux. Il se clôt à la fin de l\'année de vos 25 ans.'], go: [['Ajouter un Livret Jeune', 'add:jeune']] },
    { k: 'log', t: 'CEL et PEL', s: 'Épargne logement', p: ['PEL : taux fixé à l\'ouverture pour toute la durée du plan, versement minimum de ' + fmt(E.SAVING_TYPES.pel.minYear).replace(',00', '') + ' par an, plafond ' + capOf('pel') + '. Un retrait clôt le plan.', 'CEL : taux révisé en même temps que le Livret A (environ deux tiers de celui-ci), plafond ' + capOf('cel') + ', argent disponible.', 'Ouverts depuis 2018, leurs intérêts sont imposés.'], go: [['Ajouter un PEL', 'add:pel'], ['Ajouter un CEL', 'add:cel']] },
    { k: 'cat', t: 'Comptes à terme et livrets bancaires', s: 'Taux libre fixé par la banque', p: ['Souvent un taux boosté quelques mois, puis bien plus bas : notez la date de fin dans la fiche pour ne pas l\'oublier.', 'Compte à terme : argent bloqué jusqu\'à l\'échéance, taux garanti. Intérêts imposés.'], go: [['Ajouter un compte à terme', 'add:cat'], ['Ajouter un livret bancaire', 'add:livret']] },
    { k: 'av', t: 'Assurance vie', s: 'Fonds en euros garanti et unités de compte', p: ['Le fonds en euros garantit le capital et rapporte un taux annoncé chaque année. Les unités de compte (fonds, ETF) ne sont pas garanties mais visent plus long terme.', 'Après 8 ans, les gains retirés bénéficient d\'un abattement annuel : Solde affiche cette horloge.', 'L\'argent reste disponible (rachat). Surveillez les frais sur versements et de gestion : Solde compte les frais de gestion du contrat dans vos frais annuels.'], go: [['Guide d\'ouverture', 'av']] },
    { k: 'pea', t: 'PEA', s: 'Actions et ETF européens, fiscalité douce après 5 ans', p: ['Plafond de ' + fmt(PEA_CAP).replace(',00', '') + ' de versements. Des ETF éligibles suivent aussi des indices mondiaux (S&P 500, MSCI World).', 'Après 5 ans, les gains ne paient plus d\'impôt sur le revenu, seulement les prélèvements sociaux. Avant 5 ans, un retrait clôt le plan dans la plupart des cas.', 'Dans Solde : versements nets, horloge des 5 ans, courbe, frais et performance dans « En chiffres ».'], go: [['Guide d\'ouverture', 'bg:PEA']] },
    { k: 'cto', t: 'Compte-titres', s: 'Tous les marchés, sans plafond', p: ['Actions, ETF et obligations du monde entier, sans limite de versement.', 'Dividendes et plus-values sont imposés l\'année où vous les touchez ou les réalisez.', 'Chez un courtier étranger (Trade Republic, Degiro…), le compte se déclare chaque année avec la déclaration de revenus : le guide vous le rappelle.'], go: [['Guide d\'ouverture', 'bg:Compte-titres']] },
    { k: 'per', t: 'PER', s: 'Épargne retraite', p: ['Les versements se déduisent du revenu imposable, dans une limite annuelle : plus votre taux d\'imposition est élevé, plus c\'est intéressant.', 'L\'argent est bloqué jusqu\'à la retraite, sauf exceptions (achat de la résidence principale, accidents de la vie). À la sortie, il est imposé.'], go: [['Guide d\'ouverture', 'bg:PER']] },
    { k: 'ps', t: 'Parts sociales', s: 'Le capital d\'une banque mutualiste', p: ['Crédit Agricole, Banque Populaire, Caisse d\'Épargne, Crédit Mutuel : vous devenez sociétaire.', 'Rémunération votée chaque année en assemblée générale et versée une fois par an. Les parts ne sont pas cotées : remboursées à leur valeur d\'achat, parfois avec un délai.', 'Intérêts imposés.'], go: [['Guide d\'ouverture', 'parts']] }
  ].concat(colOn() ? [{ k: 'col', t: 'Collections', s: 'Cartes et objets, à part du reste', p: ['Valeur importée de ZebraDex et comparée aux prix Cardmarket et TCGPlayer.', 'Comptée dans le patrimoine, jamais dans le reste à vivre : une valeur estimée n\'est pas de l\'argent disponible.'], go: [['Ouvrir les collections', 'col']] }] : []);
}
function helpPage() {
  const item = (x, grp) => { const open = ui.help === grp + x.k; return `<div class="help-it${open ? ' open' : ''}"><button class="row" data-a="helpOpen" data-v="${grp + x.k}" aria-expanded="${open}" style="min-height:58px"><span class="grow">${esc(x.t)}${x.s ? `<span class="sub">${esc(x.s)}</span>` : ''}</span><span class="mut help-chev">›</span></button>${open ? `<div class="help-body"><ul>${x.p.map(t => `<li>${esc(t)}</li>`).join('')}</ul><div style="display:flex;gap:8px;flex-wrap:wrap">${(x.go || []).map(([l, v], n) => `<button class="btn${n ? '' : ' pri'}" data-a="helpGo" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div></div>` : ''}</div>`; };
  return demoHelp() + `<section><h2>Guides interactifs</h2><div class="mut" style="font-size:12.5px">L'app vous montre chaque élément de l'écran, étape par étape.</div><button class="row" data-a="replayTour" style="min-height:56px;gap:12px"><span class="g-ico">▶</span><span class="grow">Accueil et reste à vivre<span class="sub">8 étapes</span></span><span class="mut">›</span></button>${Object.entries(GUIDES).map(([k, G]) => `<button class="row" data-a="guideStart" data-v="${k}" style="min-height:56px;gap:12px"><span class="g-ico">▶</span><span class="grow">${esc(G.t)}<span class="sub">${esc(G.d)} · ${G.steps.length} étapes</span></span><span class="mut">›</span></button>`).join('')}<button class="row" data-a="showGuide" style="min-height:52px"><span class="grow">Réafficher « Pour bien démarrer »<span class="sub">Les premiers réglages, sur l'accueil</span></span><span class="mut">›</span></button></section>
<section><h2>Guides d'ouverture</h2><div class="mut" style="font-size:12.5px">Pas à pas : choisir la banque ou le courtier, puis tout renseigner d'un coup.</div><div class="help-chips">${[['PEA', 'bg:PEA'], ['Compte-titres', 'bg:Compte-titres'], ['PER', 'bg:PER'], ['Assurance vie', 'av'], ['Parts sociales', 'parts']].map(([l, v]) => `<button class="btn" data-a="helpGo" data-v="${v}">${l}</button>`).join('')}</div></section>
<section><h2>Par placement</h2>${helpAssets().map(x => item(x, 'a:')).join('')}</section>
<section><h2>Fonctionnalités</h2>${HELP_FEATS.map(x => item(x, 'f:')).join('')}</section>
<div class="mut" style="font-size:12px">Repères généraux, à vérifier selon votre situation ; les taux et plafonds affichés sont ceux connus de l'app.</div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  helpOpen: v => { ui.help = ui.help === v ? '' : v; },
  helpGo: v => { const [k, x] = v.split(':'), y = v.slice(k.length + 1);
    if (k === 'sub') { ui.sub = y; window.scrollTo(0, 0); return; }
    if (k === 'demo') return demo ? A.demoQuit() : A.demoStart();
    if (k === 'tab') { ui.tab = y; ui.sub = ''; ui.view = null; window.scrollTo(0, 0); return; }
    if (k === 'add') { ui.tab = 'savings'; ui.sub = ''; A.newSaving(); ui.form.type = y; return; }
    if (k === 'bg') { openBg(null); A.bgKind(y); return; }
    if (k === 'av') { openAv(null); return; }
    if (k === 'parts') { openParts(null); return; }
    if (k === 'move') return A.moveNew('');
    if (k === 'prog') return A.progOpen('');
    if (k === 'rapport') return A.rpOpen('help');
    if (k === 'wif') { ui.tab = 'home'; ui.view = null; ui.sub = ''; return A.wifOpen(); }
    if (k === 'proj') { ui.tab = 'savings'; ui.sub = ''; ui.view = null; return A.projNew(); }
    if (k === 'tour') return A.replayTour();
    if (k === 'col') return A.openCollect(); }
});
/* Aide · fiches par fonctionnalité (HELP_FEATS). Données seulement : les explications de l'app vivent ici, pas dans le journal des versions. */
const HELP_FEATS = [
  { k: 'rav', t: 'Reste à vivre et courbe', p: ['Le grand chiffre de l\'accueil : ce qu\'il reste jusqu\'à la paie, opérations prévues et dépense du quotidien déduites. En dessous, le montant par jour.', 'Touchez-le (ou le « ? » à côté) : « D\'où vient ce chiffre ? » refait le calcul pas à pas. D\'abord votre solde : celui que vous avez saisi, ou, quelques jours après, le solde estimé ce matin (le quotidien et les opérations attendues depuis la saisie). Puis chaque opération d\'ici la paie, la mise de côté et le reste à vivre. Chaque barre montre ce qui reste (en gris) et ce que l\'étape retire (en rouge) ou ajoute (en vert).', 'Dessous, une case par jour jusqu\'à la paie : le reste à vivre divisé par les jours comptés. Un jour de voyage n\'en prend pas, le voyage a son budget ; le jour d\'une saisie, le partage commence demain.', 'Glissez le doigt sur la courbe pour lire le solde prévu à chaque date ; le point bas est signalé.', 'Réglages › Fonctions optionnelles, Courbe de l\'accueil : le budget de chaque semaine en bas de la courbe (en gras, la semaine en cours), activé au premier lancement ; en option, un trait pointillé vertical à chaque lundi (gris au-dessus de la courbe, blanc dans le bleu) pour voir où commence chaque semaine, et le fantôme.', 'Le fantôme, c\'est vous, si chaque jour depuis la paie avait coûté exactement le montant prévu : une ligne en pointillés gris. Il part de vos saisies : à chaque mise à jour, l\'écart avec le prévu l\'éloigne ou le rapproche de votre courbe. La loupe de la courbe dit votre avance (en vert) ou votre retard (en rouge) ce jour-là ; à 10 € près, vous êtes à égalité. Les rentrées non prévues ne comptent pas.', 'Le cône d\'incertitude (même réglage) : la partie à venir de la courbe s\'entoure d\'une bande, là où votre solde sera 9 fois sur 10. L\'app la tire de vos écarts des 90 derniers jours : leur moyenne par jour (si vous dépassez souvent, la bande descend sous la courbe prévue) et leur dispersion (plus vous êtes régulier, plus elle est fine). Elle part de votre dernière saisie et s\'élargit avec les jours : une mise à jour la resserre. Il faut au moins 6 mises à jour ; dépenses exceptionnelles et rentrées non prévues écartées. La loupe donne la fourchette du jour touché.'], go: [['Revoir la visite guidée', 'tour']] },
  { k: 'wif', t: 'Et si… ?', p: ['Sous la courbe de l\'accueil : ajoutez une dépense ou une rentrée possible, ponctuelle ou chaque mois, et voyez le reste à vivre, le montant par jour et le point bas changer.', 'Rien n\'est enregistré, sauf si vous touchez « Garder comme opération ».'], go: [['Essayer', 'wif']] },
  { k: 'upd', t: 'Mettre à jour ses soldes', p: ['Si le total saisi s\'écarte de l\'estimation de plus de 10 % (et de 50 € au moins), compte tenu des opérations cochées, l\'app demande de confirmer le solde avant d\'enregistrer : une faute de frappe ne finit pas dans l\'historique.', 'Recopiez vos soldes bancaires : l\'écart avec l\'estimation s\'affiche, et vous indiquez les opérations pas encore passées.', 'Dans la ligne grise d\'un compte, une fois son solde tapé : « avant », puis la variation nette et brute. Brut : tout ce qui a bougé sur le compte. Net : la même chose sans les opérations cochées (loyer, abonnements, virements…), calculée comme dans l\'historique ; elle suit les cases cochées. Les opérations n\'ont pas de compte : elles sont retirées du compte qui a le plus bougé. Sans opération cochée, net et brut sont égaux : seule la variation s\'affiche.', 'Ces mises à jour servent aussi à estimer votre vraie dépense par jour.', 'Une hausse du solde sans opération prévue, de plus de 5 € par jour (remboursement, caution…), est une rentrée probable : elle n\'est pas comptée comme une dépense négative dans la dépense réelle par jour, la semaine type et le bilan par mois.', 'Historique des soldes, courbe « Réel et attendu » : en €, ou en % pour lire l\'écart de chaque mise à jour rapporté au solde attendu ; une paie ou un loyer, prévus, ne l\'écrasent plus.', 'Une opération pas encore passée garde sa date prévue, avec ses jours de retard en rouge, jusqu\'à ce qu\'elle passe. Le calcul, lui, la compte au plus tôt le lendemain de la mise à jour.', 'Saisie rapide, sans ouvrir Solde : dans l\'app de votre banque, tirez le volet et touchez la tuile Solde. Une carte s\'ouvre par-dessus, un champ par compte : recopiez le chiffre affiché derrière, puis Enregistrer. Un appui long sur l\'icône de Solde propose aussi « Saisir » pour chaque banque (trois au plus) et « Fixer la semaine ». C\'est une vraie mise à jour, enregistrée à l\'ouverture suivante de Solde, comme depuis la notification ; « Tout dans Solde » ouvre la feuille complète. Si l\'app masque ses montants ou se verrouille, la carte ne montre pas les soldes d\'avant. Pour ajouter la tuile : Réglages › Notifications, Saisie rapide.', 'Le bilan du cycle : le jour de paie, la notification l\'ouvre ; l\'accueil propose « Lire le bilan » pendant 6 jours ; Fins de cycle garde celui de chaque cycle (les flèches passent d\'un cycle à l\'autre). En tête, le solde de fin de cycle et l\'écart avec la fin prévue au départ, puis une idée par section, chacune seulement si elle a quelque chose à dire : le quotidien (dépense réelle par jour contre le prévu, la semaine la plus chère et la plus légère), les écarts cumulés au fil du cycle (et le fantôme, s\'il est activé), ce que vous avez gardé de la paie, le cycle d\'avant, ce qu\'il faut retenir, vos banques, puis le cycle qui commence. « Gardé » : le solde de fin de cycle, moins celui d\'avant la paie, plus ce que vous avez viré sur l\'épargne pendant le cycle ; rapporté à la paie, c\'est la part que vous n\'avez pas dépensée (les autres rentrées y comptent aussi). Tout vient de vos mises à jour : peu de saisies, bilan court.', 'Comparer les cycles (Historique des soldes, ou Fins de cycle) : le cycle en cours et les précédents superposés, alignés sur le jour du cycle (le jour de paie à gauche, la veille de la paie suivante à droite). Ajoutez ou retirez des courbes d\'un toucher : cycle précédent, il y a 2 ou 3 cycles, il y a un an. « Depuis la paie » fait partir chaque courbe de 0 à la première mise à jour du cycle : on compare ce qui a été dépensé ou reçu depuis ; « Solde » compare les soldes eux-mêmes. Le cycle en cours est réel jusqu\'à la dernière mise à jour, prévu ensuite en pointillés ; un trait vertical marque aujourd\'hui. Glissez le doigt pour lire un jour ; dessous, l\'écart avec chaque cycle au même jour, et en fin de cycle.', 'Historique des soldes, Par banque, ou Réglages › Comptes, puis une banque et « Historique du solde » : sa fiche. Son solde jour par jour (glissez le doigt sur la courbe ; un jour sans mise à jour garde le dernier solde connu), la variation, le plus haut et le plus bas de la période, puis toutes ses mises à jour : touchez-en une pour l\'ouvrir dans le journal.'], go: [['Historique des soldes', 'sub:hist'], ['Saisie rapide', 'sub:notif']] },
  { k: 'month', t: 'Opérations mensuelles et paies', p: ['Une échéance déjà passée puis annulée (payée, puis rendue pour être repayée plus tard) : ouvrez-la, « Annulée ou rendue ? ». Elle est retirée de vos calculs, épargne comprise ; l\'argent rendu compte à sa date (s\'il arrive après votre dernière mise à jour) et le nouveau paiement rejoint les opérations à venir. Une échéance pas encore passée se décale ou s\'annule depuis « À venir ».', 'Une échéance qui s\'arrête (abonnement résilié) : ouvrez-la, touchez Arrêter et choisissez sa dernière échéance. Les échéances d\'avant restent comptées, versements vers l\'épargne compris ; elle rejoint « Terminées », d\'où on la reprend à une échéance choisie (les mois arrêtés restent vides). L\'interrupteur de la liste fait de même en un toucher. Un nouveau jour ou une nouvelle fréquence vaut aussi à partir d\'une échéance choisie. Supprimer complètement efface aussi le passé : l\'app le dit avant, chiffres à l\'appui.', 'Un loyer ou un abonnement change de prix ? Ouvrez l\'échéance, tapez le nouveau montant et choisissez à partir de quelle échéance il vaut. Les échéances d\'avant gardent leur montant : l\'historique, les bilans et les virements vers l\'épargne ne sont pas recalculés. La fiche garde la liste des montants successifs.', 'Agent de l\'État (Réglages › Paies, « Votre paie ») : la paie suit le calendrier publié chaque année par l\'administration, le 3e jour ouvré avant la fin du mois (hors week-ends et jours fériés), et le 22 décembre ou le jour ouvré d\'avant. Solde l\'applique de lui-même pour toutes les années à venir et montre les 12 prochaines paies : touchez-en une pour changer son montant (prime, rappel). Ce sont des dates prévisionnelles, comme celles du calendrier officiel ; une paie confirmée l\'emporte toujours. En passant à ce statut, les paies à venir déjà confirmées sont recalées sur la date officielle de leur mois, montants gardés. Fonction publique territoriale ou hospitalière : la date dépend de l\'employeur, gardez « Jour fixe ».', 'Loyer, abonnements, remboursements : une fois saisies, elles reviennent chaque mois, ou tous les 2, 3, 12 mois.', 'Chaque paie a sa date et son montant ; au-delà, Solde suppose le jour habituel.', 'Paie arrivée en avance : à la mise à jour, cochez-la dans « Passées en avance ? ». Elle clôt le cycle ce jour-là, et la feuille demande la prochaine paie, déjà remplie. Une paie confirmée à quelques jours près remplace la paie supposée de son mois.'], go: [['Opérations mensuelles', 'sub:monthly'], ['Paies', 'sub:pay']] },
  { k: 'abos', t: 'Vos abonnements', p: ['En tête de Réglages › Chaque mois (option activée d\'office) : vos abonnements comparés entre eux, sur les 12 prochains mois, changements de prix compris.', 'Seulement les abonnements : le loyer, les charges, l\'énergie, les assurances, les mutuelles, les crédits et ce qui dépasse 100 € par mois sont écartés d\'office, d\'après le libellé et le montant. Un oubli ? « C\'est un abonnement » dans la liste des écartées ; à l\'inverse, « Ce n\'est pas un abonnement » dans la fiche.', 'Votre année : si tout ce qui rentre dans l\'année (paies et échéances entrantes) payait d\'abord vos abonnements, du plus cher au moins cher, ils seraient tous payés le jour indiqué ; la bande est zoomée sur le début de l\'année pour que chacun se voie.', 'Et sans… ? : touchez − pour retirer un abonnement, en simulation. L\'app recalcule ce que vous gagneriez par an, par jour, sur le reste à vivre de ce cycle (calcul exact, comme s\'il s\'arrêtait aujourd\'hui) et les intérêts d\'un an sur votre meilleur livret (approché). Rien n\'est enregistré.', 'Au fil du cycle : chaque abonnement à son jour, entre deux paies. Touchez-en un pour sa fiche : par jour, en jours de rentrées et de quotidien, ce qu\'il a coûté depuis que Solde suit vos comptes, ses changements de prix.', 'Avec l\'IA active (Réglages › IA, « Abonnements · Avis ») : à la demande, Claude Sonnet repère doublons, prix élevés et hausses, et chiffre les économies possibles. Il reçoit les libellés, montants et fréquences de vos abonnements, vos rentrées et votre quotidien.'], go: [['Chaque mois', 'sub:monthly']] },
  { k: 'demo', t: 'Le mode test', s: 'Tout essayer sur des données fictives', p: ['Six mois de données inventées : deux comptes et une carte resto, la paie, les échéances, des saisies avec leurs écarts, un voyage passé et un à venir, des livrets, la Bourse.', 'Vos vraies données ne sont ni lues ni modifiées. Notifications, widgets, sauvegardes et Miroir restent les vôtres pendant le test.', 'Tout se manipule et s\'enregistre, dans le test seulement. Le bandeau bleu permet de recommencer ou de quitter à tout moment.', 'Les données fictives sont gardées pour la fois suivante ; au-delà d\'une semaine, elles sont refaites au jour.'], go: [['Tester ou quitter', 'demo:']] },
  { k: 'auth', t: 'Une copie authentique', p: ['Solde est publié sur GitHub, dans le dépôt minivoltrush/Solde-app : chaque version y est compilée et signée automatiquement. N\'installez l\'APK que depuis ses releases.', 'Réglages › Journal des versions dit si votre copie est l\'officielle : signée par la clé de l\'auteur (son empreinte est rappelée en dessous, la même que dans le README du dépôt et les notes de chaque release). Une copie signée par une autre clé ne vient pas de ce dépôt : ne lui confiez pas vos données.', 'Android refuse d\'installer une mise à jour signée par une autre clé que celle de l\'app en place : une fausse version ne peut pas remplacer la vôtre sans que vous la désinstalliez.', 'La page de l\'app n\'a aucun accès au réseau : les cours et Claude passent par le code Android, limité à quelques adresses. Une sauvegarde reçue d\'ailleurs ne peut ni exécuter de code ni envoyer vos données.'], go: [['Journal des versions', 'sub:log']] },
  { k: 'flux', t: 'Cash flow', p: ['En tête de Réglages › Chaque mois (option activée d\'office) : où va l\'argent, en un diagramme de flux. À gauche ce qui rentre (salaire, rentrées régulières et ponctuelles, argent repris à l\'épargne), au centre le total, à droite ce qu\'il devient.', 'Le mois type, d\'abord : un mois ordinaire, sans rien qui bouge. Votre paie habituelle et vos rentrées régulières ; chacune de vos échéances à part, ramenée au mois (une assurance trimestrielle compte pour un tiers) ; vos abonnements ensemble ; votre budget de chaque jour actuel, comme si chaque semaine se passait ainsi. Ce qui reste est laissé vide, en pointillés : l\'imprévu ou l\'épargne le rempliront.', 'Ce cycle et le mois moyen montrent ce qui est prévu, par familles tirées de ce que l\'app sait déjà, sans catégories à tenir : échéances, abonnements (si l\'analyse des abonnements est active), le quotidien (votre budget de chaque jour, celui de la courbe, jours de voyage exclus), voyages, exceptionnel, épargne (livrets) et investissement (Bourse) : versements programmés et virements déjà faits. Puis le reste, ou ce que les sorties prennent sur votre solde quand elles dépassent les rentrées.', 'Ce cycle va de la paie à la veille de la suivante (jours passés au montant d\'alors) ; le mois moyen est celui des 12 prochains mois, exceptions comprises. Les montants sont ceux du reste à vivre ; une somme à recevoir n\'y entre qu\'une fois arrivée.', 'Touchez une couleur, un nom ou une ligne pour l\'isoler : son poids, son détail, et l\'écran qui la règle (une échéance du mois type s\'ouvre directement). « Partager l\'image » enregistre le diagramme dans Images › Solde et ouvre le partage ; les montants y sont masqués si l\'app les masque.'], go: [['Chaque mois', 'sub:monthly']] },
  { k: 'pocket', t: 'Le budget de la semaine', p: ['Touchez la ligne « Cette semaine » de l\'accueil. Votre budget de la semaine se remplit au fil des jours : chaque matin, au début de vos heures actives, le montant du jour s\'ajoute ; ce que vous dépensez s\'en retire, d\'après vos mises à jour de soldes.', '« Disponible maintenant », c\'est ce que vous pouvez dépenser tout de suite en restant dans le prévu : ce que vous n\'avez pas dépensé lundi reste disponible mardi. Si vous avez dépensé plus, le budget est dépassé pour l\'instant, et se remplit à nouveau les jours suivants.', 'La courbe montre le disponible jour après jour ; en pointillés, ce qu\'il deviendrait sans autre dépense. Glissez le doigt dessus : le plus ou le moins de chaque jour, et le disponible le soir.', 'Une série s\'affiche quand plusieurs jours de suite restent sous le montant du jour.', 'Par défaut, le budget repart de zéro chaque lundi. Avec « Garder le reste pour la semaine suivante », ce qui reste, ou ce qui manque, passe à la semaine suivante.', 'La notification du soir peut donner le disponible du jour. Si vous n\'avez pas saisi vos soldes aujourd\'hui, c\'est un maximum : les dépenses depuis votre dernière saisie ne sont pas encore comptées.', 'C\'est une lecture : le reste à vivre et le montant par jour n\'en dépendent pas.', 'Réglages, Calculs et budgets : la ligne de la semaine de l\'accueil peut montrer le budget disponible (par défaut) ou l\'écart au prévu.'] },
  { k: 'daily', t: 'Dépenses du quotidien', p: ['Courses, repas, sorties : un montant par jour, plutôt que de tout saisir.', 'Ajusté automatiquement d\'après vos mises à jour de soldes, ou par Claude Haiku si l\'IA est active.', 'Avec Claude Haiku : l\'app calcule la dépense de chaque jour complet des 28 derniers jours (jours de rentrée probable écartés), puis Haiku choisit dans une fourchette autour de ce calcul et explique. Un calcul par jour au plus, sauf « Recalculer ».'], go: [['Dépenses du quotidien', 'sub:daily']] },
  { k: 'recv', t: 'À recevoir', p: ['Réglages, Prévisionnel : une somme due (remboursement, prime décalée), au montant sûr, approximatif ou en fourchette, avec une échéance floue ou inconnue.', 'Elle ne compte jamais dans le reste à vivre avant d\'arriver.', 'Quand votre solde monte sans opération prévue, l\'accueil demande « C\'était… ? » : un toucher la marque reçue, et l\'historique la compte comme opération passée.', 'Échéance dépassée : rappel dans la notification du jour, tous les 14 jours.'], go: [['Prévisionnel', 'sub:trips']] },
  { k: 'pend', t: 'À débiter', p: ['Réglages, Prévisionnel : une dépense déjà faite mais pas encore prélevée (carte à débit différé, chèque pas encaissé).', 'Simple rappel, comme les sommes à recevoir : elle n\'entre ni dans le reste à vivre ni dans l\'historique. Une fois débitée, la mise à jour suivante des soldes la contient.', 'L\'accueil réunit les deux sous « En attente ».'], go: [['Prévisionnel', 'sub:trips']] },
  { k: 'trip', t: 'Dépenses ponctuelles et voyages', p: ['Le bouton + ajoute une dépense ou une rentrée ponctuelle à une date. Aujourd\'hui aussi, même après une mise à jour du jour : elle sort tout de suite du reste à vivre, sans toucher au budget de la semaine, et la mise à jour suivante la propose comme passée. Pratique pour un achat choisi à part du quotidien (une collection, par exemple) : prévu, il ne passe pas pour un dépassement.', 'Déjà fait et déjà dans vos soldes ? En bas de la mise à jour, « ◇ Un achat à part ? » : son montant et un libellé. Il est enregistré avec la saisie comme une dépense exceptionnelle du jour, sans compter dans le quotidien, l\'écart ni le budget de la semaine.', 'Un voyage a son budget à part : ce qui n\'est pas dépensé est retiré du reste à vivre jusqu\'à la fin du séjour.', 'Ce budget est mis de côté dans le cycle de paie où le voyage commence : un voyage après la prochaine paie ne pèse pas encore sur le reste à vivre.', 'Réglages › Prévisionnel s\'ouvre sur une frise : en tête le reste à vivre d\'aujourd\'hui, puis chaque somme en attente à sa date, avec ce qu\'elle change. Une flèche bleue montre quand un voyage est déduit (aujourd\'hui, ou à la paie qui ouvre son cycle) ; une somme à recevoir reste en pointillés, ajoutée seulement à son arrivée ; une dépense déjà payée mais pas débitée est un rappel, non déduit. Touchez une ligne pour l\'ouvrir, « Le calcul » pour le détail du reste à vivre. Sous la frise : l\'ajout et ce qui est terminé.', 'Pendant le séjour, le quotidien est suspendu : le budget du voyage par jour le remplace dans le montant par jour, la semaine et l\'historique.', 'Voyage terminé : bilan dépensé contre budget, recoupé avec vos soldes quand vous en avez saisi pendant le séjour.'], go: [['Voyages', 'sub:trips']] },
  { k: 'move', t: 'Virements entre comptes', p: ['Carte prépayée (Réglages › Comptes) : une carte de cantine ou de titres-resto, rechargée depuis une banque. Elle compte comme un compte courant. Rechargez-la avec « Recharger » : c\'est un virement, pas une dépense. Ce que vous y consommez compte quand son solde baisse : à la mise à jour, touchez sa pastille pour saisir son solde (facultatif). Hors budget (interrupteur « Compter dans le budget » coupé), elle n\'est qu\'un rappel de son solde, comme un chèque cadeau : elle sort du reste à vivre, et une recharge compte comme une dépense le jour où elle part de votre banque.', 'Du compte courant vers un livret ou un compte de Bourse, d\'un livret à l\'autre, ou retour vers le compte courant : immédiat ou programmé, jamais compté comme une dépense.', 'Le régulier reste une opération mensuelle avec une destination. Côté PEA, les versements et les espèces suivent tout seuls.', 'L\'app prévient : livret plein, retrait de PEA avant 5 ans, assurance vie de moins de 8 ans, PER bloqué.'], go: [['Faire un virement', 'move:']] },
  { k: 'prog', t: 'Épargne programmée', p: ['Un versement qui part chaque mois de votre compte courant vers un livret ou un compte de Bourse. Il se règle dans Réglages › Épargne programmée, à tout moment du mois (aussi depuis la carte « Épargne programmée » des onglets Épargne et Bourse, ou « Chaque mois plutôt ? » sous Mettre de côté) : le montant, où il va (pour la Bourse, la ligne visée si vous le souhaitez), le jour. « Après la paie » : le lendemain de chaque paie, à sa vraie date (calendrier de l\'État, jour ouvré, paie arrivée en avance), donc un versement par cycle ; un jour fixe peut tomber avant la paie certains mois. L\'effet s\'affiche avant de valider : ce qui reste libre sur un mois type, et le reste à vivre de ce cycle si le premier versement y tombe.', 'Le conseil : la moitié de ce qui reste libre sur un mois type (l\'autre moitié pour l\'imprévu), sans dépasser ce que votre compte a vraiment gardé, en médiane, sur vos trois derniers cycles complets. Arrondi aux 10 € inférieurs.', 'Solde le compte dès aujourd\'hui : il sort du reste à vivre comme une échéance, rejoint le livret (intérêts compris) ou les versements de la Bourse, et apparaît dans le cash flow, en épargne ou en investissement. Ce n\'est jamais une dépense : ni quotidien, ni écart ; le bilan du cycle le compte comme gardé.', 'Le jour venu, faites le virement depuis votre banque. La notification du jour le rappelle, l\'accueil et la page Épargne programmée le montrent « à valider » : « C\'est fait », « Demain » (il passe au lendemain, comme une opération pas encore passée) ou « Pas ce mois » (il ne compte plus, ni reste à vivre ni livret ; « Rétablir » le ramène). Un versement passé avant votre dernière mise à jour est déjà compté par elle.', 'La frise de la page montre le cycle, de la paie à la suivante : chaque versement à sa date, fait (plein), à valider (cerclé d\'orange), à venir (vide) ou sauté (barré).', 'Modifier le montant ou le jour vaut à partir de la prochaine échéance ; « Arrêter » garde celles déjà passées ou validées. « Toutes les options » ouvre l\'échéance complète (fréquence, périodes).'], go: [['Mettre de côté', 'prog']] },
  { k: 'aside', t: 'Mettre de côté', p: ['Sous le montant par jour de l\'accueil : ce qui peut partir sur un livret aujourd\'hui, en une fois, versements programmés déjà comptés, choisi par ± 50 €, et la courbe jusqu\'au point bas, avant (trait plein) et après le virement (tirets).', 'Un virement est définitif : il abaisse toute la courbe, ce cycle et le suivant. Le calcul regarde donc jusqu\'à la veille de la paie suivante, dans un cas défavorable mais plausible (la bande « si ça dérape »), tiré de la dispersion de vos écarts.', 'Trois profils. Prudent : le matelas reste sur le compte, même si vous dépensez nettement plus que prévu (9 fois sur 10). Équilibré : la moitié du matelas, et une dérive raisonnable (3 fois sur 4). Ambitieux : jusqu\'à presque 0 € au point bas, seule votre dérive habituelle est gardée ; en cas d\'imprévu, l\'argent se rapatrie du livret.', 'Le matelas suit vos derniers cycles : votre plus gros imprévu des 6 derniers. Sans imprévu, il baisse ; et des dépenses régulières resserrent la bande. Bien gérer donne donc des suggestions plus grosses, même en Prudent.', 'Le verdict : « Dans la marge » tant que le montant tient le profil, « Juste » s\'il entame la marge, « Trop » si la courbe prévue passe sous zéro.', 'Précautions : rien si votre dernière saisie a plus de 3 jours ou s\'il y a moins de 3 saisies sur 90 jours. Avec moins de 6 saisies comparables, la bande est remplacée par une marge forfaitaire (la moitié du quotidien par jour, plus l\'excès de votre rythme réel) et le montant est divisé par deux.', 'Des montants ronds de 50 €, jamais plus que la place du livret. « Pas ce mois » la réduit à une ligne jusqu\'à la paie : touchez-la pour la ramener. Si la carte ne peut rien calculer (soldes anciens, trop peu de saisies, livrets pleins), la même ligne dit pourquoi. Un profil trop strict ne la cache pas : elle affiche 0 € et le profil qui propose quelque chose. Le virement compte ensuite dans l\'argent réveillé de « L\'argent qui dort ».'], go: [['Solde', 'tab:home']] },
  { k: 'dort', t: 'L\'argent qui dort', p: ['Dans l\'onglet Épargne, la carte « L\'argent qui dort » : ce que votre compte n\'utilise jamais, et où le placer. Il faut 2 cycles de paie avec 3 mises à jour chacun.', 'La coupe du compte montre vos 3 derniers cycles en trois couches : ce qui sert (monte à la paie, redescend jusqu\'au point bas), ce qui dort (jamais touché, au-delà du matelas) et le matelas (à garder pour les imprévus).', 'Le matelas conseillé couvre votre plus gros imprévu de ces derniers cycles (le plus grand dépassement cumulé depuis une paie), arrondi aux 50 € supérieurs, 100 € au moins. − et + fixent le vôtre ; « Revenir au conseil » le rend automatique.', 'À réveiller : le plus petit entre le plus bas de ces cycles et le point bas prévu d\'ici la paie, moins le matelas, arrondi aux 50 € inférieurs ; rien sous 100 €. Solde vise votre meilleur livret qui a encore de la place et prépare le virement d\'un toucher.', 'Le bon moment : les livrets comptent les intérêts par quinzaine. Un versement rapporte à partir du 16 (versé du 1er au 15) ou du 1er du mois suivant (versé du 16 à la fin) : virer le 15 plutôt que le 16, c\'est une quinzaine d\'intérêts de plus. Un retrait pèse sur toute sa quinzaine : le faire le 1er ou le 16 ne coûte rien de plus. Entre deux banques, comptez un jour ouvré.', 'La réserve de sécurité : combien de mois vous tiendriez sans rentrée, avec vos livrets disponibles (PEL, compte à terme, parts sociales et assurance vie à part), à votre rythme réel de dépenses tout compris (la paie moins ce que vous avez gardé, sur vos derniers cycles). Trois mois pour un revenu stable, six pour un revenu irrégulier.', 'Les jours qui suivent la paie, l\'accueil dit ce dont le cycle a besoin et ce qui peut rejoindre un livret ; « Plus tard » l\'écarte jusqu\'à la paie suivante. Le bilan de cycle rappelle le plus bas du cycle. « Grâce à Solde » additionne les virements préparés ici et, à peu près, ce qu\'ils ont rapporté depuis leur quinzaine de départ.'], go: [['Épargne', 'tab:savings']] },
  { k: 'proj', t: 'Projets d\'épargne', p: ['Dans l\'onglet Épargne : un objectif (ex. 5 000 €) suivi sur la somme d\'un ou plusieurs livrets.', 'Avec une date cible, l\'app calcule ce qu\'il faut verser chaque mois ; sans date, elle dit quand vos versements prévus l\'atteindront. Une notification quand c\'est atteint.'], go: [['Créer un projet', 'proj']] },
  { k: 'inspect', t: 'Mode inspection', p: ['À activer dans Réglages › Fonctions optionnelles, pour comprendre un écart.', 'Dans chaque saisie de l\'historique : l\'écart par compte (solde précédent, virements connus, opérations passées et quotidien → attendu, puis saisi) et les soldes modifiés entre les deux saisies. Les opérations et le quotidien n\'ont pas de compte : ils sont comptés sur le compte saisi qui a le plus bougé, si bien que le total des écarts par compte est l\'écart de la saisie.', '« Rapprocher avec la banque » : tapez les montants que la banque affiche (les virements et opérations prévus s\'ajoutent d\'un toucher), l\'app dit ce qui reste inexpliqué.', 'Dans l\'historique : « Vérifier la cohérence » et le journal des modifications de soldes.'] },
  { k: 'rebuild', t: 'Reconstituer l\'historique (désactivé)', p: ['Mis de côté pour l\'instant : ne fonctionne pas encore comme voulu. Les soldes déjà reconstitués se retirent depuis Réglages › Intelligence artificielle.', 'Réglages › Intelligence artificielle › En test : ajoutez vos soldes des 3 derniers mois à partir des relevés CSV de vos banques.', 'Claude Haiku lit l\'en-tête et quelques lignes de chaque fichier pour comprendre les colonnes et savoir s\'il liste des opérations ou des soldes du jour, après un avertissement sur les jetons ; sans clé, vous choisissez les colonnes à la main. Les soldes sont calculés sur le téléphone, à rebours depuis votre première mise à jour.', 'Vous cochez chaque compte une fois vérifié ; une sauvegarde complète est enregistrée avant d\'ajouter, et tout se retire en une fois.'] },
  { k: 'week', t: 'La semaine et son montant par jour', p: ['Touchez « Cette semaine » sur l\'accueil : la jauge (dépensé sur le budget, repère « à ce jour »), et la dépense de chaque jour, en pointillés pour les jours à venir.', 'Par jour pour cette semaine : Par défaut (le montant des Réglages), Fixé (votre engagement pour la semaine, à 50 centimes près avec − et +) ou Maximum (solde disponible divisé par les jours restants jusqu\'à la paie, figé au début de la semaine). Les semaines à venir se préparent avec ›.', 'En bougeant le montant, l\'app montre l\'écart qu\'aurait eu la semaine avant que vous validiez : rien ne change tant que vous n\'avez pas touché « Fixer ».', 'Chaque changement du montant habituel est daté : il ne s\'applique qu\'à partir de son jour, pas aux jours d\'avant.'] },
  { k: 'notif', t: 'Notifications et widgets', p: ['Saisir un solde sans ouvrir l\'app : la notification du jour porte un bouton par compte (LCL, BoursoBank…). Touchez-en un, tapez le solde affiché par votre banque (312,40) et validez : la notification confirme « Solde saisi ». C\'est une vraie mise à jour, à l\'heure exacte où vous l\'avez tapée, avec les choix par défaut de la feuille Mettre à jour : les opérations attendues avant ce jour sont passées, celles du jour pas encore. Le reste à vivre se recalcule à l\'ouverture suivante de Solde, qui l\'annonce ; « Annuler » la retire. Au plus 3 boutons tiennent dans une notification : au-delà, ou le jour où « Fixer la semaine » s\'y ajoute, c\'est le bouton Mettre à jour. Les cartes prépayées n\'ont pas de bouton. Pour couper : Réglages › Notifications, touchez les boutons sous l\'aperçu.', 'Un message à l\'heure choisie : reste à vivre, prélèvements du lendemain, point bas, soldes à mettre à jour, ticket de la semaine.', 'Widgets à poser sur l\'écran d\'accueil : reste à vivre, prochaines opérations, un titre, un compte, patrimoine, mise à jour rapide. Mode discret dans les notifications.', 'Widgets « un titre » et « un compte » : en séance, les cours sont relus environ tous les quarts d\'heure, téléphone allumé seulement ; la nuit et le week-end, toutes les 3 heures. Android peut espacer ces lectures pour la batterie.', 'Notification « Budget de la semaine » (Réglages, Notifications) : en fin de semaine, le bouton « Fixer la semaine » ouvre la suivante.'], go: [['Notifications', 'sub:notif']] },
  { k: 'bourse', t: 'Bourse', p: ['Les courbes de la Bourse (portefeuille, compte, ligne) passent en % avec l\'interrupteur € / % : la plus-value rapportée au versé à chaque date, ou la variation depuis le début de la période. Un versement ou une vente ne fait plus sauter la courbe.', 'Chaque ordre (achat, vente, frais) se saisit dans sa ligne ; Solde en déduit le prix de revient, la plus-value et les versements par compte.', 'Courbes 1 mois à 5 ans, filtre par compte, « En chiffres » pour la performance réelle, les frais, l\'exposition et la fiscalité.', 'Cours Yahoo Finance différés ; conversion au taux de la BCE.', 'Les cours sont relus à chaque ouverture de la Bourse : le plus récent de la séance est toujours pris. Sans connexion, vous voyez les derniers reçus, et une ligne grise donne leur heure.', 'Les clôtures de chaque titre, jour par jour sur 5 ans, sont gardées sur le téléphone : les courbes (Bourse, Patrimoine, bilan PDF, fiche d\'une ligne) s\'affichent tout de suite, puis Solde ne télécharge que les derniers jours. Elles ne sont ni dans la sauvegarde ni envoyées au PC. Un doute sur un chiffre ? « Forcer la mise à jour des cours », en bas de la Bourse, retélécharge tout ; une série n\'est remplacée qu\'une fois reçue.'], go: [['Aller à la Bourse', 'tab:invest']] },
  { k: 'opt', t: 'Fonctions optionnelles', p: ['En tête, trois modèles d\'un seul geste : Simplifié (l\'essentiel, analyses et conseils coupés), Standard (les réglages d\'origine), Avancé (tout, fantôme, cône, inspection et règles signées compris). Ils ne touchent ni l\'apparence ni les collections ; ensuite chaque fonction se règle à la main.', 'Activées d\'office : « D\'où vient ce chiffre ? », l\'analyse des abonnements, la frise du prévisionnel, le bilan du cycle, la comparaison des cycles, l\'argent qui dort, l\'épargne programmée, Mettre de côté et le budget de chaque semaine sur la courbe. Si l\'une vous encombre, coupez-la.', 'À activer selon vos envies : mode OLED, Chiffre vivant, fantôme, cône d\'incertitude et séparation des semaines sur la courbe de l\'accueil, Livret à tampons, Épargner le surplus, mode inspection, Mes règles signées, Collections.', 'Coupée, une fonction disparaît entièrement de l\'app ; vos données restent.'], go: [['Fonctions optionnelles', 'sub:options']] },
  { k: 'ai', t: 'Intelligence artificielle', p: ['Avec votre clé API Claude, chiffrée et gardée sur ce téléphone : dépenses du quotidien par Claude Haiku, évolution expliquée et avis sur la répartition par Claude Sonnet.', 'Chaque fonction s\'active à part ; tout se coupe d\'un geste.'], go: [['Intelligence artificielle', 'sub:ai']] },
  { k: 'rapport', t: 'Bilan de patrimoine (PDF)', p: ['Un document à envoyer, à vos parents par exemple : Patrimoine › « Bilan PDF », ou Réglages › Sauvegarde et export. Deux modèles, mêmes chiffres. « Présentation » : la synthèse (total, répartition, évolution, chiffres clés, échéances et repères), puis une partie par bloc avec ses courbes. « Comptable » : un état du patrimoine dense, en tableaux seuls, au centime et sans couleur (récapitulatif par actifs disponibles et investis, comptes, livrets, comptes-titres, positions, mouvements, évolution fin de mois, échéances, notes).', 'Son total est celui de l\'écran Patrimoine, avec les mêmes réglages. « Essentiel » garde l\'essentiel ; « Complet » ajoute le détail ; touchez une partie pour composer le vôtre. Période de 6 mois, 1 an ou tout l\'historique, montants arrondis, noir et blanc pour l\'impression, sous-titre au choix.', 'Les variations partent du jour où tous les blocs ont une valeur : un bloc ajouté récemment ne passe pas pour un gain. Dans l\'évolution fin de mois du modèle Comptable, la variation est celle du total, apports compris. Le rendement annuel (TRI) n\'apparaît qu\'après un an de versements. La volatilité et la pire baisse se calculent sur la performance hors versements, comme dans Bourse › En chiffres.', 'Le PDF est fabriqué sur le téléphone : rien n\'est envoyé ailleurs avant que vous le partagiez.'], go: [['Ouvrir le bilan', 'rapport:']] },
  { k: 'data', t: 'Sauvegarde et export', p: ['Tout reste sur le téléphone. Sauvegarde automatique chaque semaine dans Téléchargements, import d\'une sauvegarde, et export Markdown à envoyer à une IA.'], go: [['Sauvegarde et export', 'sub:data']] },
  { k: 'pc', t: 'Solde sur PC', p: ['Réglages › PC : la version PC de Solde affiche vos données en direct, quand le PC est connecté au partage de connexion du téléphone, en Wi-Fi ou par câble USB. Données chiffrées, réseau local seulement.', 'On appaire le PC une fois : « Appairer un PC », puis le code à 6 chiffres tapé sur le PC. Avant, le téléphone n\'ouvre rien sur le réseau ; ensuite il répond au PC tant que Solde est ouverte et déverrouillée.', 'Le PC garde le lien ouvert et réessaie de lui-même, de plus en plus espacé. Les deux côtés disent où ils en sont : Relié (chaque modification part aussitôt), Hors de portée (avec l\'heure du dernier contact), À réappairer (le PC a un ancien appairage). « Lien actif » coupé, le téléphone ne répond plus au PC et garde l\'appairage.', 'En retour, le PC peut vous envoyer ses données (Envoyer au téléphone, sur le PC). Une feuille dit quand elles sont arrivées et ce que ce téléphone perdrait : les saisies et les virements qu\'il a et que l\'envoi n\'a pas. Rien n\'est remplacé sans votre accord, et une copie de vos données part d\'abord dans Téléchargements. Pour ne rien perdre : sur le PC, reprenez d\'abord les données du téléphone, modifiez-les, puis envoyez-les.'], go: [['PC', 'sub:pc']] }
];
/* IA · appel à Claude via la clé de l'utilisateur (gardée par Android), marque IA, erreurs.
   Dépend de : BR.aiAsk (Java : MainActivity ajoute la clé, jamais renvoyée au WebView).
   Règle : l'IA est discrète et désactivable ; elle choisit, l'app calcule. */
/* ---------- IA (Claude, via la clé API de l'utilisateur) ----------
   La clé ne transite jamais par cette page : elle est chiffrée côté Android (Keystore) et ajoutée à la requête par le code Java.
   Ici : la marque IA (originale, propre à Solde), l'animation de chargement, l'appel au modèle. */
const AI_MODEL = 'claude-haiku-5-5', AI_NAME = 'Claude Haiku';
let aiHintC = null;
function aiHint() { if (aiHintC == null) { try { aiHintC = BR && BR.aiKeyHint ? String(BR.aiKeyHint() || '') : ''; } catch (e) { aiHintC = ''; } } return aiHintC; }
const aiAvail = () => !!(BR && BR.aiAsk);
const aiReady = () => aiAvail() && S.settings.ai !== false && !!aiHint();
/* Marque IA de Solde : une étincelle à quatre branches, dans les couleurs de l'app */
function aiMark(sz, col) { return `<svg class="ai-mark" width="${sz || 16}" height="${sz || 16}" viewBox="0 0 24 24" aria-hidden="true"><path fill="${col || 'currentColor'}" d="M12 2.5c.7 4.9 2.6 6.8 7.5 7.5-4.9.7-6.8 2.6-7.5 7.5-.7-4.9-2.6-6.8-7.5-7.5 4.9-.7 6.8-2.6 7.5-7.5z"/><path fill="${col || 'currentColor'}" d="M19 15.5c.3 2 1 2.7 3 3-2 .3-2.7 1-3 3-.3-2-1-2.7-3-3 2-.3 2.7-1 3-3z" opacity=".55"/></svg>`; }
/* Chargement : l'étincelle pivote d'un quart de tour en respirant, le texte se lit en balayage. Se pose n'importe où. */
/* Logo Claude : récupéré sur le site claude.ai par le téléphone, comme les logos des banques (rien d'intégré à l'app) ; étincelle de Solde en attendant */
const claudeLogo = () => { try { return logoOf({ domain: 'claude.ai' }); } catch (e) { return null; } };
function aiIco(sz, onBlue) { const d = claudeLogo(); return d ? `<img src="${d}" alt="Claude" style="flex:none;width:${sz}px;height:${sz}px;border-radius:${Math.round(sz * .24)}px;object-fit:contain;background:#fff${onBlue ? '' : ';box-shadow:0 0 0 1px #E3E4E8'}">` : aiMark(sz, onBlue ? '#fff' : null); }
const aiLoading = txt => `<span class="ai-load" role="status">${aiMark(18)}<span class="ai-shim">${esc(txt || AI_NAME + ' réfléchit…')}</span></span>`;
const aiTag = (txt) => `<span class="ai-tag">${aiIco(16)}${esc(txt || AI_NAME)}</span>`;
function aiAsk(system, user, max, model) {
  if (!aiAvail()) return Promise.reject(new Error('Disponible dans l\'app Android.'));
  const body = JSON.stringify({ model: model || AI_MODEL, max_tokens: max || 400, system, messages: [{ role: 'user', content: user }] });
  return new Promise((ok, ko) => { const id = ++reqId; waiting[id] = { ok, ko }; BR.aiAsk(body, id); setTimeout(() => { if (waiting[id]) { delete waiting[id]; ko(new Error('délai dépassé')); } }, 90000); })
    .then(t => { const j = JSON.parse(t); return (j.content || []).filter(c => c.type === 'text').map(c => c.text).join(''); });
}
/* Réponse structurée garantie : le modèle doit remplir un outil dont le schéma est imposé (pas de JSON à extraire d'un texte) */
/* Appel brut : renvoie la réponse JSON de l'API, ou une erreur avec code et corps */
function aiRaw(obj) {
  return new Promise((ok, ko) => { const id = ++reqId; waiting[id] = { ok, ko }; BR.aiAsk(JSON.stringify(obj), id); setTimeout(() => { if (waiting[id]) { delete waiting[id]; ko(new Error('délai dépassé')); } }, 120000); }).then(t => { ui.aiRaw = t.slice(0, 3000); return JSON.parse(t); });
}
/* Les modèles récents réfléchissent avant de répondre : cette réflexion consomme le budget de jetons et interdit l'outil imposé.
   On la coupe (thinking désactivé) quand le modèle l'accepte, on laisse une grande marge de jetons, et on propose l'outil (« auto ») ;
   à défaut d'appel d'outil, on lit le JSON du texte. Les tableaux renvoyés sous forme de texte sont relus. */
async function aiTool(system, user, name, schema, max, model, extra) {
  if (!aiAvail()) throw new Error('Disponible dans l\'app Android.');
  const base = { model: model || AI_MODEL, max_tokens: Math.max(max || 0, 8000), system: system + '\n\nRépondez uniquement en appelant l\'outil « ' + name + ' », une seule fois, avec la réponse complète, sans aucun texte autour.', tools: [{ name, description: 'Enregistre la réponse dans l\'app Solde. À appeler une seule fois avec la réponse complète.', input_schema: schema }], tool_choice: { type: 'auto' }, messages: [{ role: 'user', content: user }] };
  let j;
  if (extra && !S.settings.aiNoTemp) Object.assign(base, extra);
  const send = async b => { try { return await aiRaw(b); } catch (e) { if (e.code === 400 && b.temperature != null && /temperature/i.test(String(e.body || ''))) { S.settings.aiNoTemp = true; save(); const c = Object.assign({}, b); delete c.temperature; return aiRaw(c); } throw e; } };
  if (S.settings.aiNoThinkOff) j = await send(base);
  else { try { j = await send(Object.assign({ thinking: { type: 'disabled' } }, base)); } catch (e) { if (e.code === 400 && /thinking/i.test(String(e.body || ''))) { S.settings.aiNoThinkOff = true; save(); j = await send(base); } else throw e; } }
  const fix = o => { if (o && typeof o === 'object') Object.keys(o).forEach(k => { const v = o[k]; if (typeof v === 'string' && /^\s*[\[{]/.test(v)) { try { o[k] = JSON.parse(v); } catch (e) {} } }); return o; };
  const u = (j.content || []).filter(c => c.type === 'tool_use').pop(); if (u && u.input && Object.keys(u.input).length) return fix(u.input);
  const txt = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('').replace(/```(?:json)?/g, ''), m = txt.match(/\{[\s\S]*\}/);
  if (m) { try { return fix(JSON.parse(m[0])); } catch (e) {} }
  throw new Error(j.stop_reason === 'max_tokens' ? 'Réponse coupée : trop longue' : 'Réponse inattendue (' + (j.stop_reason || '?') + ')' + (txt.trim() ? ' : ' + txt.trim().slice(0, 90) : ''));
}
/* Premier tableau trouvé sous la clé attendue, ou ailleurs dans la réponse */
const arrOf = (j, k) => Array.isArray(j[k]) ? j[k] : Object.values(j).find(Array.isArray) || [];
const aiDetails = () => ui.aiRaw ? `<details style="font-size:12px"><summary class="mut">Détails techniques</summary><pre style="white-space:pre-wrap;word-break:break-all;font-size:11px;max-height:220px;overflow:auto">${esc(ui.aiRaw)}</pre></details>` : '';
/* Fonctions IA activables une à une (en plus de l'interrupteur général) */
const AI_FEATS = [['daily', 'Dépenses du quotidien', 'Claude Haiku'], ['news', 'Bourse · Évolution expliquée', 'Claude Sonnet'], ['mix', 'Bourse · Avis sur la répartition', 'Claude Sonnet'], ['abos', 'Abonnements · Avis', 'Claude Sonnet']];
const aiF = k => aiReady() && (S.settings.aiF || {})[k] !== false;
function aiErrText(e) {
  const c = e && e.code, b = String(e && e.body || ''); let m = ''; try { m = JSON.parse(b).error.message || ''; } catch (x) {}
  if (c === 401) return 'Clé refusée par Anthropic. Vérifiez-la ou créez-en une nouvelle.';
  if (c === 403) return 'Cette clé n\'a pas accès au modèle ' + AI_NAME + '.';
  if (c === 429) return 'Trop de demandes pour le moment. Réessayez dans une minute.';
  if (c === 529 || c === 503) return 'Le service d\'Anthropic est surchargé. Réessayez plus tard.';
  if (c === 400 && /credit/i.test(m)) return 'Crédit épuisé sur votre compte Anthropic.';
  if (c === 0) return 'Pas de connexion à Anthropic.';
  return (m || (e && e.message) || 'Erreur inconnue').slice(0, 140);
}
/* IA · dépense du quotidien : l'app calcule les jours complets et une fourchette, Claude Haiku choisit dedans.
   Dépend de : dailyStats (calc/history.js), aiTool.
   Règle : au plus un calcul par jour, température 0, montant borné par la fourchette. */
/* Dépense du quotidien : l'app fait le calcul (jours complets, règles fixes), Claude Haiku ne fait que choisir dans une fourchette et expliquer.
   Les jours retenus et la fourchette viennent de dailyStats (calc/history.js). */
async function aiDaily(force) {
  if (!aiF('daily') || !S.daily.on || ui.aiBusy) return null; const I = dailyStats(); if (!I) return null;
  const C = S.daily.ai; if (!force && C && C.sig && C.sig.slice(0, 10) === E.iso(T())) return null;
  ui.aiBusy = true; ui.aiErr = ''; render();
  const e = c => Math.round(c) / 100, J = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  const sys = 'Vous fixez le montant par jour des dépenses courantes d\'une personne (courses, repas, sorties). Les calculs sont déjà faits par l\'app, ne les refaites pas : vous recevez la dépense de chaque jour complet (hors loyer, abonnements et autres opérations prévues), la médiane, la moyenne réduite (10 % extrêmes retirés), la moyenne des 7 derniers jours et une proposition calculée. Choisissez un montant entre ' + e(I.lo) + ' et ' + e(I.hi) + ' euros. Gardez la proposition sauf raison nette visible dans les jours (tendance récente, semaine inhabituelle) et dites-le. Vouvoyez, une phrase.';
  const usr = JSON.stringify({ montant_actuel: e(S.daily.amount), proposition_calculee: e(I.prop), mediane: e(I.med), moyenne_reduite: e(I.trim), moyenne_7_derniers_jours: e(I.rec), jours: I.ok.map(d => ({ jour: E.iso(d.i) + ' ' + J[(d.i + 4) % 7], depense: e(d.v) })), jours_ecartes_hausse_inexpliquee: I.ex });
  try {
    const j = await aiTool(sys, usr, 'estimation', { type: 'object', properties: { par_jour: { type: 'number', description: 'euros par jour' }, confiance: { type: 'string', enum: ['faible', 'moyenne', 'bonne'] }, explication: { type: 'string', description: 'une phrase, vouvoiement, 150 caractères maximum' } }, required: ['par_jour', 'confiance', 'explication'] }, 400, null, { temperature: 0 });
    let v = Math.round(Number(j.par_jour) * 2) * 50; if (!(v >= 0)) throw new Error('Montant illisible'); v = Math.min(I.hi, Math.max(I.lo, v));
    S.daily.ai = { v, conf: ['faible', 'moyenne', 'bonne'].includes(j.confiance) ? j.confiance : 'moyenne', why: String(j.explication || '').slice(0, 200), ex: I.ex.slice(0, 6), t: Date.now(), sig: I.sig, days: I.days, n: I.n, prop: I.prop };
    ui.aiBusy = false;
    if (S.daily.auto !== false && Math.abs(v - S.daily.amount) >= 50) { S.daily.amount = v; ui.flash = 'AI:' + AI_NAME + ' a ajusté vos dépenses du quotidien à ' + fmt(v) + ' par jour'; }
    save(); render(); return S.daily.ai;
  } catch (e2) { ui.aiBusy = false; ui.aiErr = aiErrText(e2); render(); return null; }
}
/* Après une mise à jour de soldes : Haiku si l'IA est active, sinon le calcul simple */
function dailyAfterUpdate(msg) {
  if (aiF('daily') && S.daily.on && S.daily.auto !== false && dailyStats()) { aiDaily(false).then(r => { if (!r && ui.aiErr) { const ad = autoDaily(); if (ad) { ui.flash = 'Dépenses du quotidien ajustées à ' + fmt(ad.v) + ' par jour (calcul simple, IA indisponible)'; render(); } } }); return null; }
  const ad = autoDaily(); if (ad) { ui.flash = (msg ? msg + ' · d' : 'D') + 'épenses du quotidien ajustées à ' + fmt(ad.v) + ' par jour'; render(); } return ad;
}
function dailyAiCard(local) {
  if (!aiAvail()) return '';
  if (!aiF('daily')) return aiHint() ? '' : `<button class="row" data-a="sub" data-v="ai" style="min-height:52px;gap:10px"><span class="ai-invite" style="display:grid">${aiIco(22)}</span><span class="grow" style="font-family:var(--cl-serif);font-size:15.5px">Confier ce calcul à ${AI_NAME}<span class="sub">Avec votre clé API, gardée sur ce téléphone</span></span><span class="mut">›</span></button>`;
  const A = S.daily.ai, I = dailyStats();
  let inner;
  if (ui.aiBusy) inner = aiLoading(AI_NAME + ' lit vos mises à jour…');
  else if (A) inner = `<div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap"><span class="num" style="font-size:30px">${fmt(A.v)}</span><span class="mut">par jour · confiance ${A.conf}</span>${A.v !== S.daily.amount ? `<button class="btn" data-a="useDailyEst" data-v="${A.v}" style="margin-left:auto">Utiliser</button>` : '<span class="up" style="margin-left:auto">✓ appliqué</span>'}</div>${A.why ? `<div class="ai-why">${esc(A.why)}</div>` : ''}<div class="mut" style="font-size:12px">${A.n} jours complets sur ${A.days}${A.ex.length ? ' · ' + A.ex.length + ' jour' + (A.ex.length > 1 ? 's' : '') + ' de rentrée probable écarté' + (A.ex.length > 1 ? 's' : '') : ''}${A.prop != null && A.prop !== A.v ? ' · calcul : ' + fmt(A.prop) : ''}${local ? ' · calcul simple : ' + fmt(local.v) : ''}</div>`;
  else inner = I ? `<div class="mut">Pas encore d'estimation.</div>` : `<div class="mut">Mettez vos soldes à jour 2 ou 3 fois par semaine pendant une à deux semaines.</div>`;
  return `<div class="ai-card"><div style="display:flex;align-items:center;gap:8px">${aiTag()}<span class="grow"></span>${I && !ui.aiBusy ? '<button class="link" data-a="aiDaily" style="font-size:13px">Recalculer</button>' : ''}</div>${inner}${ui.aiErr ? `<div class="warn" style="font-size:13px">${esc(ui.aiErr)}</div>${aiDetails()}` : ''}</div>`;
}
/* IA · page Réglages › Intelligence artificielle (clé, fonctions activables). */
function aiPage() {
  if (!aiAvail()) return `<div class="mut">L'IA fonctionne dans l'app Android, où votre clé peut être gardée chiffrée sur le téléphone.</div>`;
  const h = aiHint(), on = S.settings.ai !== false;
  return `<div class="ai-local"><div style="display:flex;align-items:center;gap:10px"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#C96442" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 11h14v10H5z"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg><strong style="font-size:17px">Votre clé reste sur ce téléphone.</strong></div>
<ul><li>Chiffrée par le coffre-fort d'Android, avec une clé qui ne peut pas en sortir.</li><li>Jamais dans les sauvegardes, l'export pour une IA ni le code de l'app.</li><li>Envoyée uniquement à Anthropic (api.anthropic.com), directement depuis le téléphone. Solde n'a aucun serveur.</li></ul></div>
${h ? `<div class="row" style="min-height:58px;gap:10px"><span class="grow">Clé API Claude<span class="sub">Enregistrée sur ce téléphone · ${esc(h)}</span></span>${ui.aiTest === 'ok' ? '<span class="up">✓ valide</span>' : ''}</div>
<div style="display:flex;gap:12px;flex-wrap:wrap"><button class="link" data-a="aiTest">Tester la clé</button><button class="link" data-a="aiReplace">Remplacer</button><button class="link" data-a="aiClear" style="color:#C8261B">${ui.aiClearArm ? 'Confirmer la suppression' : 'Supprimer la clé'}</button></div>`
    : `<label class="lab" for="ai-key">Clé API Claude<input id="ai-key" class="in" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="sk-ant-…"></label><div class="mut" style="font-size:12.5px">Créez-la dans la console Anthropic, rubrique API Keys. La facturation passe par votre compte Anthropic.</div><button class="btn pri" data-a="aiSave" style="align-self:flex-start">Enregistrer et tester</button>`}
${ui.aiTest === 'busy' ? aiLoading('Vérification de la clé…') : ui.aiTest && ui.aiTest !== 'ok' ? `<div class="warn">${esc(ui.aiTest)}</div>` : ''}
${h ? `<label class="row" style="gap:10px;min-height:64px"><span class="grow">Utiliser l'IA<span class="sub">Désactivée, aucune donnée n'est envoyée et l'app revient aux calculs simples. La clé reste enregistrée.</span></span><input class="sw" type="checkbox" role="switch" data-ch="aiOn" ${on ? 'checked' : ''}></label>` : ''}
<section><h2>Ce que fait l'IA</h2><div class="mut" style="font-size:12.5px">Chaque fonction s'active à part. Désactivée, elle n'envoie rien et disparaît de l'app.</div>${AI_FEATS.filter(([k]) => k !== 'abos' || featOn('abos')).map(([k, l, m]) => `<label class="row" style="min-height:70px;gap:12px"><span class="ai-dot">${aiMark(16, '#fff')}</span><span class="grow">${l}<span class="sub">${m} · ${{ daily: 'lit les dates et montants de vos mises à jour de soldes, écarte les dépenses exceptionnelles et estime votre dépense par jour. Ni noms de banques ni libellés.', news: 'sous vos lignes, explique l\'évolution du jour ou de la semaine à partir des cours et des titres Yahoo Finance.', mix: 'sous vos lignes, donne son avis sur la concentration, les zones, les enveloppes et les frais.', abos: 'dans Vos abonnements, à la demande : repère doublons, prix élevés et hausses. Lit libellés, montants et fréquences de vos abonnements.' }[k]}</span></span><input class="sw" type="checkbox" role="switch" data-ch="aiF:${k}" ${(S.settings.aiF || {})[k] !== false ? 'checked' : ''} ${on ? '' : 'disabled'}></label>`).join('')}
<div class="mut" style="font-size:12.5px">Coût : moins d'un centime pour les dépenses du quotidien ; quelques centimes par commentaire Bourse, au plus un toutes les 4 heures pour l'évolution et une fois par semaine pour la répartition, sauf si vous actualisez.</div></section>
<section><h2>En test</h2><div class="row" aria-disabled="true" style="min-height:64px;gap:10px;opacity:.45"><span class="grow">Reconstituer mon historique <span class="hl-ex" style="margin-left:4px">désactivé</span><span class="sub">Ne fonctionne pas encore comme voulu : mis de côté pour l'instant.</span></span></div>${(() => { const n = (S.log || []).filter(l => l.rec).length; return n ? `<button class="link" data-a="rbRemove" style="color:#C8261B;align-self:flex-start">${ui.rbArm ? 'Confirmer : retirer ' + n + ' soldes reconstitués' : 'Retirer l\'historique reconstitué (' + n + ' soldes)'}</button>` : ''; })()}</section>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  aiSave: () => { const el = document.getElementById('ai-key'), k = el ? el.value.trim() : ''; if (!/^sk-ant-[\w-]{20,}$/.test(k)) { ui.aiTest = 'Ce n\'est pas une clé API Claude (elle commence par sk-ant-).'; return; } try { aiHintC = BR.aiSetKey(k); } catch (e) { ui.aiTest = 'Enregistrement impossible sur ce téléphone.'; return; } if (el) el.value = ''; if (S.settings.ai == null) S.settings.ai = true; save(); A.aiTest(); return true; },
  aiTest: () => { ui.aiTest = 'busy'; render(); aiAsk('Répondez uniquement : OK', 'Test', 5).then(() => { ui.aiTest = 'ok'; render(); if (S.daily.on && !S.daily.ai) aiDaily(false); }).catch(e => { ui.aiTest = aiErrText(e); render(); }); return true; },
  aiReplace: () => { try { BR.aiClear(); } catch (e) {} aiHintC = ''; ui.aiTest = ''; },
  aiClear: () => { if (!ui.aiClearArm) { ui.aiClearArm = true; setTimeout(() => { ui.aiClearArm = false; render(); }, 4000); return; } ui.aiClearArm = false; try { BR.aiClear(); } catch (e) {} aiHintC = ''; ui.aiTest = ''; ui.flash = 'Clé supprimée de ce téléphone'; },
  aiDaily: () => { aiDaily(true); return true; },
  aiGoSettings: () => { ui.tab = 'settings'; ui.sub = 'ai'; ui.view = null; window.scrollTo(0, 0); }
});
/* changements de cet écran (data-ch) */
Object.assign(CHG, {
  aiOn: (el, k) => { S.settings.ai = el.checked; save(); return render(); },
  'aiF:': (el, k) => { S.settings.aiF = Object.assign({}, S.settings.aiF, { [k.slice(4)]: el.checked }); ui.aiBErr = ''; save(); return render(); }
});
/* IA · commentaire de Claude Sonnet sous les lignes de Bourse (évolution du jour ou de la semaine, avis sur la répartition).
   Dépend de : aiAsk, cours, lignes. */
const AI_SONNET = 'claude-sonnet-5-5';
async function yNews(q) { try { const j = JSON.parse(await get('https://query1.finance.yahoo.com/v1/finance/search?q=' + encodeURIComponent(q) + '&newsCount=8&quotesCount=0')); return (j.news || []).map(n => ({ titre: n.title, source: n.publisher, t: n.providerPublishTime })); } catch (e) { return []; } }
function aiBLines() {
  const t = T(), H = S.invest.holdings.filter(h => !h.avId && E.position(h, t).qty > 0); let tot = 0;
  const R = H.map(h => { const q = S.invest.cache[h.sym] || {}, L = lineEur(h, q), ser = q.series || []; if (L) tot += L.ve; return { h, q, L, wk: ser.length > 5 ? (q.price / ser[ser.length - 6] - 1) * 100 : null }; });
  R.forEach(r => { r.w = r.L && tot ? r.L.ve / tot * 100 : null; }); return { R, tot };
}
const r1 = v => v == null || !isFinite(v) ? null : Math.round(v * 10) / 10;
const BMODES = () => ['news', 'mix'].filter(aiF);
/* Commentaires gardés en mémoire (dans les données de l'app) : l'évolution vaut pour la journée, l'avis sur la répartition pour 7 jours */
const dayOf = t => E.iso(E.toDay(new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, 10)));
function aiFresh(C, mode) { if (!C || C.v !== 2) return false; return mode === 'news' ? dayOf(C.t) === E.iso(T()) : Date.now() - C.t < 7 * 864e5; }
function bMode() { const M = BMODES(); return M.includes(S.settings.aiBMode) ? S.settings.aiBMode : M[0]; }
const pcs = v => v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v), 1) + ' %';
async function aiBourse(force) {
  const mode = bMode(); if (!mode || ui.aiB) return; const per = S.settings.aiBPer || 'week', key = mode === 'news' ? 'news-' + per : 'mix';
  const { R, tot } = aiBLines(); if (!R.length) return;
  const sig = R.map(r => r.h.sym + ':' + E.position(r.h, T()).qty).join(','), C = (S.invest.ai || {})[key];
  if (aiFresh(C, mode) && !(force && mode === 'news')) return; /* évolution : une fois par jour, ou sur Actualiser ; répartition : une fois par semaine */
  ui.aiB = key; ui.aiBErr = ''; render();
  try {
    if (mode === 'news') {
      const lim = Date.now() / 1000 - (per === 'day' ? 36 : 7 * 24) * 3600, clean = N => { const seen = {}; return N.filter(n => n.t > lim && n.titre && !seen[n.titre] && (seen[n.titre] = 1)).map(n => ({ titre: n.titre, source: n.source, date: new Date(n.t * 1000).toISOString().slice(0, 10) })); };
      for (const r of R) { let N = await yNews(isUnlisted(r.h) ? (r.h.name || r.h.sym) : r.h.sym); if (clean(N).length < 2) N = N.concat(await yNews(shortName(r.h))); r.news = clean(N).slice(0, 6); }
      const mk = clean((await yNews('stock market')).concat(await yNews('Bourse de Paris'))).slice(0, 8);
      const sys = 'Vous expliquez à un particulier français l\'évolution ' + (per === 'day' ? 'du jour' : 'de la semaine') + ' de chacune de ses lignes de Bourse, dans son app de budget. Pour chaque ligne : d\'abord le mouvement (sens, ampleur, déroulé sur la période d\'après les clôtures), puis une tentative d\'explication. Croisez les titres d\'articles de la ligne, ceux du marché en général, le marché suivi pour un ETF (indice, zone, secteur) et l\'effet de change pour une ligne cotée en devise. Quand un article l\'explique, base = "articles". Quand c\'est le mouvement général du marché ou de l\'indice, base = "marché". Quand vous avancez une piste plausible sans élément fourni qui la confirme, base = "hypothèse" et formulez-la au conditionnel. N\'inventez ni chiffre ni événement daté. Ton direct, vouvoiement, français simple, aucune recommandation d\'achat ou de vente.';
      const usr = JSON.stringify({ periode: per === 'day' ? 'jour' : 'semaine', date: E.iso(T()), lignes: R.map(r => ({ nom: shortName(r.h), nom_complet: r.h.name, symbole: r.h.sym, devise: r.q.cur || 'EUR', poids_pct: r1(r.w), variation_jour_pct: r.q.prev ? r1((r.q.price / r.q.prev - 1) * 100) : null, variation_semaine_pct: r1(r.wk), clotures_recentes: (r.q.series || []).slice(-6).map(v => Math.round(v * 100) / 100), articles: r.news })), actualite_marche: mk });
      const j = await aiTool(sys, usr, 'evolution', { type: 'object', properties: { resume: { type: 'string', description: 'une phrase de synthèse sur le portefeuille, 160 caractères maximum' }, lignes: { type: 'array', items: { type: 'object', properties: { ligne: { type: 'string', description: 'nom court de la ligne' }, variation_pct: { type: 'number', description: 'variation sur la période retenue, en %' }, mouvement: { type: 'string', description: 'le déroulé en quelques mots, ex. « rebond vendredi après trois jours de baisse »' }, explication: { type: 'string', description: '1 ou 2 phrases, 240 caractères maximum' }, base: { type: 'string', enum: ['articles', 'marché', 'hypothèse'] } }, required: ['ligne', 'variation_pct', 'mouvement', 'explication', 'base'] } } }, required: ['resume', 'lignes'] }, 1600, AI_SONNET);
      j.lignes = arrOf(j, 'lignes'); if (!j.lignes.length) throw new Error('Réponse sans lignes');
      S.invest.ai = S.invest.ai || {}; S.invest.ai[key] = { v: 2, resume: String(j.resume || '').slice(0, 240), lignes: j.lignes.slice(0, 8).map(x => ({ l: String(x.ligne || '').slice(0, 40), p: Number(x.variation_pct), m: String(x.mouvement || '').slice(0, 120), x: String(x.explication || '').slice(0, 320), b: x.base })), t: Date.now(), sig, n: R.reduce((a, r) => a + r.news.length, 0) + mk.length };
    } else {
      const D = patriData(), F = feesYear(), zones = {}; R.forEach(r => { const z = ZONE_DB[r.h.sym] || { 'Non classé': 1 }; Object.entries(z).forEach(([k, v]) => { zones[k] = (zones[k] || 0) + v * (r.w || 0); }); });
      const pat = D.cpt + D.liv.reduce((a, x) => a + x.v, 0) + D.pea.v;
      const sys = 'Vous donnez un avis franc et argumenté sur la répartition du portefeuille boursier d\'un particulier français (jeune actif), dans son app de budget. Regardez : concentration par ligne, diversification géographique et sectorielle, doublons entre fonds, usage des enveloppes (PEA, compte-titres, assurance vie, PER) et leur fiscalité, frais, poids de la Bourse dans le patrimoine, cohérence avec ses règles. Appuyez-vous sur les données fournies et signalez ce qui manque. Ton direct, vouvoiement, français simple, sans formules creuses ni renvoi systématique à un conseiller. 3 à 5 points, les plus importants d\'abord.';
      const usr = JSON.stringify({ date: E.iso(T()), valeur_portefeuille_eur: Math.round(tot), part_du_patrimoine_hors_collection_pct: pat ? r1(D.pea.v / pat * 100) : null, epargne_reglementee_eur: Math.round(D.liv.reduce((a, x) => a + x.v, 0) / 100), lignes: R.map(r => ({ nom: shortName(r.h), nom_complet: r.h.name, symbole: r.h.sym, enveloppe: envName(envOf(r.h)) || 'inconnue', banque: r.h.bank || null, poids_pct: r1(r.w), plus_value_pct: r.L && r.L.gp != null ? r1(r.L.gp) : null, frais_courants_pct: terOf(r.h), non_cote: isUnlisted(r.h) })), zones_estimees_pct: Object.fromEntries(Object.entries(zones).map(([k, v]) => [k, r1(v)])), frais_annuels_eur: Math.round(F.tot), comptes: (S.invest.accounts || []).map(a => ({ enveloppe: envName(a.env), banque: a.bank || null, ouvert: a.open ? E.iso(a.open) : null })), regles: (S.rules || []).map(ruleText) });
      const j = await aiTool(sys, usr, 'avis', { type: 'object', properties: { resume: { type: 'string', description: 'votre avis en une phrase, 160 caractères maximum' }, points: { type: 'array', items: { type: 'object', properties: { ligne: { type: 'string', description: 'nom court de la ligne concernée, ou chaîne vide si général' }, texte: { type: 'string', description: '1 ou 2 phrases, 240 caractères maximum' } }, required: ['ligne', 'texte'] } } }, required: ['resume', 'points'] }, 1400, AI_SONNET);
      j.points = arrOf(j, 'points'); if (!j.points.length) throw new Error('Réponse sans points');
      S.invest.ai = S.invest.ai || {}; S.invest.ai[key] = { v: 2, resume: String(j.resume || '').slice(0, 240), points: j.points.slice(0, 6).map(p => ({ l: String(p.ligne || '').slice(0, 40), x: String(p.texte || '').slice(0, 320) })), t: Date.now(), sig };
    }
    ui.aiB = ''; save(); render();
  } catch (e) { ui.aiB = ''; ui.aiBErr = aiErrText(e); render(); }
}
function aiBourseCard() {
  if (!aiAvail()) return '';
  if (!aiReady()) return aiHint() ? '' : `<button class="row" data-a="aiGoSettings" style="min-height:52px;gap:10px"><span class="ai-invite" style="display:grid">${aiIco(22)}</span><span class="grow" style="font-family:var(--cl-serif);font-size:15.5px">L'avis de Claude sur vos lignes<span class="sub">Évolution expliquée ou avis sur la répartition, avec votre clé API</span></span><span class="mut">›</span></button>`;
  const M = BMODES(), mode = bMode(); if (!mode) return ''; const { R } = aiBLines(); if (!R.length) return '';
  const per = S.settings.aiBPer || 'week', key = mode === 'news' ? 'news-' + per : 'mix', C0 = (S.invest.ai || {})[key], C = C0 && C0.v === 2 ? C0 : null;
  if (!ui.aiBAsked) ui.aiBAsked = {}; if (!ui.aiBAsked[key] && !ui.aiB) { ui.aiBAsked[key] = 1; setTimeout(() => aiBourse(false), 400); }
  const seg = (k, v, l, on) => `<button class="ai-seg${on ? ' on' : ''}" data-a="aiBSet" data-k="${k}" data-v="${v}">${l}</button>`;
  const hm = t => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }), agoTxt = !C ? '' : mode === 'news' ? (aiFresh(C, mode) ? 'Aujourd\'hui à ' + hm(C.t) + ' · prochain demain ou sur Actualiser' : 'Du ' + dm(E.toDay(dayOf(C.t)))) : 'Avis du ' + dm(E.toDay(dayOf(C.t))) + ' · prochain le ' + dm(E.toDay(dayOf(C.t + 7 * 864e5)));
  const BASE = { articles: 'd\'après l\'actualité', 'marché': 'mouvement du marché', 'hypothèse': 'hypothèse' };
  let body;
  if (ui.aiB === key && !C) body = aiLoading(mode === 'news' ? 'Claude cherche ce qui a fait bouger vos lignes…' : 'Claude étudie votre répartition…');
  else if (C && mode === 'news') body = `<div class="ai-why" style="font-weight:600">${esc(C.resume)}</div><div style="display:flex;flex-direction:column;gap:10px">${C.lignes.map(x => `<div class="ai-pt"><div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap"><strong>${esc(x.l)}</strong><span class="ai-chg ${x.p > 0.05 ? 'up' : x.p < -0.05 ? 'down' : ''}">${pcs(isFinite(x.p) ? x.p : null)}</span><span class="ai-mv">${esc(x.m)}</span></div><div>${esc(x.x)}</div><div class="ai-base${x.b === 'hypothèse' ? ' hyp' : ''}">${BASE[x.b] || ''}</div></div>`).join('')}</div><div class="mut" style="font-size:12px">${agoTxt} · d'après ${C.n} titre${C.n > 1 ? 's' : ''} Yahoo Finance et les cours · pas un conseil en investissement</div>`;
  else if (C) body = `<div class="ai-why" style="font-weight:600">${esc(C.resume)}</div><div style="display:flex;flex-direction:column;gap:8px">${C.points.map(p => `<div class="ai-pt">${p.l ? `<strong>${esc(p.l)}</strong> ` : ''}${esc(p.x)}</div>`).join('')}</div><div class="mut" style="font-size:12px">${agoTxt} · pas un conseil en investissement</div>`;
  else body = `<div class="mut">${mode === 'news' ? 'Pas encore de commentaire.' : 'Pas encore d\'avis.'}</div>`;
  return `<div class="ai-card" style="margin-top:4px"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">${aiTag('Claude Sonnet')}<span class="grow"></span>${ui.aiB || mode !== 'news' ? '' : `<button class="link" data-a="aiBRefresh" style="font-size:13px">Actualiser</button>`}</div>
${M.length > 1 || mode === 'news' ? `<div style="display:flex;gap:6px;flex-wrap:wrap">${M.length > 1 ? `<span class="ai-segs">${seg('mode', 'news', 'Évolution', mode === 'news')}${seg('mode', 'mix', 'Répartition', mode === 'mix')}</span>` : ''}${mode === 'news' ? `<span class="ai-segs">${seg('per', 'day', 'Jour', per === 'day')}${seg('per', 'week', 'Semaine', per === 'week')}</span>` : ''}</div>` : ''}
${ui.aiB === key && C ? aiLoading(mode === 'news' ? 'Mise à jour du commentaire…' : 'Mise à jour de l\'avis…') : ''}${body}${ui.aiBErr ? `<div class="warn" style="font-size:13px">${esc(ui.aiBErr)}</div>${aiDetails()}` : ''}</div>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  aiBRefresh: () => { aiBourse(true); return true; },
  aiBSet: (v, el) => { const k = el.dataset.k; if (k === 'mode') S.settings.aiBMode = v; else S.settings.aiBPer = v; ui.aiBErr = ''; save(); }
});
/* IA · l'avis de Claude sur les abonnements et échéances (section de la vue « Abonnements et échéances »), à la demande.
   Dépend de : aiTool, aiF, aiErrText, aiTag, aiLoading, aiDetails (ia/ia.js), AI_SONNET, dayOf (ia/bourse.js), aboData (solde/abonnements.js).
   Règle : l'app calcule les montants, Claude les commente ; réponse gardée dans S.aboAI avec la signature des échéances. Activable à part
   (AI_FEATS 'abos'), et seulement si l'analyse des abonnements est active. */
const aboSig = D => D.L.map(a => a.id + ':' + a.year).join(',');
function aboAIHTML(D) {
  if (!featOn('abos') || !aiF('abos')) return '';
  const C = S.aboAI, sig = aboSig(D);
  let body;
  if (ui.aiAbo) body = aiLoading('Claude lit vos abonnements…');
  else if (C && C.points) body = `${C.resume ? `<p class="bl-s">${esc(C.resume)}</p>` : ''}${(e => e > 0 ? `<div class="ab-ecot">Jusqu'à <b>${blE(Math.round(e * 100))} par an</b> d'économies possibles, à vérifier.</div>` : '')(C.points.reduce((v, p) => v + p.economie_an, 0))}${C.points.map(p => { const a = p.echeance && D.L.find(x => x.label.toLowerCase() === p.echeance.toLowerCase()), tag = a ? `button class="ab-ai" data-a="aboOpen" data-v="${a.id}"` : 'div class="ab-ai"';
      return `<${tag}><span class="grow"><strong>${esc(p.titre)}</strong><span>${esc(p.texte)}</span></span>${p.economie_an > 0 ? `<span class="ab-eco">${blE(Math.round(p.economie_an * 100))}<small>par an possibles</small></span>` : ''}</${a ? 'button' : 'div'}>`; }).join('')}
<div class="ab-aif">${aiTag('Claude Sonnet')}<span>le ${dm(E.toDay(dayOf(C.t)))}${C.sig !== sig ? ', avant vos derniers changements' : ''}</span><button class="link" data-a="aboAI">Relancer</button></div>`;
  else body = `<p class="bl-s">Claude repère les doublons, les prix au-dessus des offres courantes, les hausses et les échéances qu'on oublie, et chiffre ce que vous pourriez économiser.</p><button class="btn ab-ask" data-a="aboAI">${aiMark(15)}Demander l'avis de Claude</button><div class="bl-sub">Envoie à Anthropic les libellés, montants et fréquences de vos abonnements, vos rentrées régulières et votre quotidien. Quelques centimes par avis.</div>`;
  return blW('L\'avis de Claude', body + (ui.aiAboErr ? `<div class="warn" style="margin-top:8px">${esc(ui.aiAboErr)}</div>${aiDetails()}` : ''));
}
async function aiAbos() {
  const D = aboData(); if (!D || ui.aiAbo) return; ui.aiAbo = true; ui.aiAboErr = ''; render();
  const FQ = { 1: 'mensuelle', 3: 'trimestrielle', 6: 'semestrielle', 12: 'annuelle' }, eur = c => Math.round(c) / 100;
  const sys = 'Vous analysez les abonnements d\'un particulier en France (musique, vidéo, forfait mobile, box internet, stockage en ligne, salle de sport, presse, logiciels…), dans son application de budget ; le loyer, les charges, les assurances et les crédits en sont écartés. L\'app a déjà calculé les montants : servez-vous-en, ne les recalculez pas. '
    + 'Cherchez ce qui peut vraiment lui servir : deux abonnements qui font doublon (deux services de musique ou de vidéo, deux forfaits, un stockage en ligne déjà inclus dans un autre abonnement), '
    + 'un prix nettement au-dessus des offres courantes en France aujourd\'hui, une hausse de prix récente, un abonnement annuel qui pèse sans qu\'on y pense, '
    + 'et les leviers concrets (offre annuelle ou familiale moins chère, forfait sans engagement, résiliation en trois clics obligatoire en France depuis 2023). '
    + 'Chiffrez une économie annuelle plausible et prudente quand c\'est possible, 0 sinon : ce sont des ordres de grandeur, et vous ne connaissez pas le détail des contrats, dites « à vérifier » quand il le faut. '
    + 'Écrivez en français, au vouvoiement, sobrement, sans morale ni emoji. Trois à six points, du plus utile au moins utile ; si tout semble raisonnable, dites-le en un seul point.';
  const usr = JSON.stringify({ date: E.iso(D.t), rentrees_regulieres_par_an_eur: eur(D.inc), quotidien_par_jour_eur: S.daily.on ? eur(S.daily.amount) : null,
    abonnements: D.L.map(a => ({ libelle: a.label, frequence: FQ[a.every] || 'tous les ' + a.every + ' mois', montant_eur: eur(a.next ? a.next.a : a.month), par_an_eur: eur(a.year), depuis: a.since != null ? E.iso(a.since) : null,
      prix: a.steps.length > 1 ? a.steps.map(s => ({ depuis: s.i ? E.iso(s.i) : 'début', montant_eur: eur(s.a) })) : undefined })) });
  const schema = { type: 'object', properties: { resume: { type: 'string', description: 'une phrase de synthèse, 160 caractères maximum' },
    points: { type: 'array', items: { type: 'object', properties: { echeance: { type: 'string', description: 'libellé exact de l\'abonnement concerné, tel que reçu ; vide si le point en concerne plusieurs ou aucune' }, titre: { type: 'string', description: '50 caractères maximum' }, texte: { type: 'string', description: 'deux phrases au plus, 240 caractères maximum' }, economie_an: { type: 'number', description: 'économie annuelle possible en euros, 0 si aucune' } }, required: ['titre', 'texte', 'economie_an'] } } }, required: ['resume', 'points'] };
  try {
    const j = await aiTool(sys, usr, 'avis', schema, 3000, AI_SONNET);
    const P = arrOf(j, 'points').filter(p => p && p.titre).slice(0, 6).map(p => ({ echeance: String(p.echeance || ''), titre: String(p.titre), texte: String(p.texte || ''), economie_an: Math.max(0, Number(p.economie_an) || 0) }));
    if (!P.length) throw new Error('Réponse vide');
    S.aboAI = { t: Date.now(), sig: aboSig(D), resume: String(j.resume || ''), points: P }; save();
  } catch (e) { ui.aiAboErr = aiErrText(e); }
  ui.aiAbo = false; render();
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  aboAI: () => { aiAbos(); return true; }
});
/* IA · export Markdown : photo complète et lisible des finances, à partager avec une IA.
   Dépend de : tous les domaines (lecture seule). */
function aiMarkdown() {
  const t = T(), e = c => c == null ? '–' : fmt(Math.round(c)), eu = v => v == null ? '–' : fmt(Math.round(v * 100)), pc = (v, d) => v == null || !isFinite(v) ? '–' : (v >= 0 ? '+' : '−') + num(Math.abs(v), d == null ? 1 : d) + ' %';
  const iso = i => E.iso(i), cell = s => String(s == null ? '' : s).replace(/\|/g, '/').replace(/\n/g, ' '), row = a => '| ' + a.map(cell).join(' | ') + ' |', tab = (h, R) => R.length ? [row(h), row(h.map(() => '---')), ...R.map(row)].join('\n') : '_Aucune donnée._';
  const s = E.summary(S, t), D = patriData(), L = [];
  const now = new Date(), stamp = now.toLocaleDateString('fr-FR') + ' à ' + now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  L.push('# Solde · export pour analyse', '', `Exporté le ${stamp} depuis l'app Solde ${LOG[0][0]}.`, '');
  L.push('## Conventions', '- Montants en euros, format français (espace des milliers, virgule décimale). Les lignes hors euro sont converties au taux BCE.', '- Dates au format AAAA-MM-JJ.', '- Cours Yahoo Finance, parfois différés ; « cours lu à » donne l\'heure de lecture.', `- Soldes bancaires saisis à la main, dernière saisie le ${iso(S.anchor)}. Les montants marqués « estimé » ou « projection » sont calculés par l\'app à partir de cette saisie.`, '- Reste à vivre = solde estimé + toutes les opérations prévues jusqu\'à la veille de la paie, hors dépense quotidienne, − mis de côté. Reste à vivre par jour = reste à vivre ÷ jours restants hors voyage.', '');
  /* Synthèse */
  const parts = [['Comptes courants', D.cpt]].concat(D.liv.map(x => [x.label + (x.a.bank ? ' (' + x.a.bank + ')' : ''), x.v]), [['Bourse', D.pea.v]], D.col ? [['Collection', D.col]] : []).filter(p => p[1] > 0), tot = parts.reduce((a, p) => a + p[1], 0);
  L.push('## Patrimoine', '', `**Total : ${e(tot)}**`, '', tab(['Poste', 'Valeur', 'Part'], parts.map(([l, v]) => [l, e(v), num(v / tot * 100, 1) + ' %'])), '');
  /* Budget */
  const np = s.pay, pk = S.daily && S.daily.on && (S.log || []).length ? pocket(E.weekMon(t)) : null, ws = pk ? weekStat(E.weekMon(t)) : null;
  L.push('## Budget jusqu\'à la prochaine paie', '', tab(['Indicateur', 'Valeur'], [
    ['Solde des comptes courants, estimé aujourd\'hui', e(s.now)], ['Reste à vivre jusqu\'à la paie (projection)', e(s.rav)], ['Prochaine paie', iso(s.pay.i) + (s.pay.assumed ? ' (date supposée)' : '') + ', dans ' + s.days + ' j'], ['Reste à vivre par jour, aujourd\'hui compris', e(s.perDay)],
    ['Dépense quotidienne prévue', S.daily.on ? e(S.daily.amount) + ' par jour' : 'désactivée'], ['Montant de la prochaine paie', np ? e(np.amount) + (np.assumed ? ' (montant supposé)' : '') : '–'],
    ['Point bas prévu avant la paie', s.low ? e(s.low.v) + ' le ' + iso(s.low.i) : '–'], ['Passage sous zéro prévu avant la paie', s.neg != null ? 'oui, le ' + iso(s.neg) : 'non'], ['Mis de côté, retiré du reste à vivre', e(s.saving)]]), '');
  if (pk && ws) L.push('### Semaine en cours (' + iso(E.weekMon(t)) + ' au ' + iso(E.weekMon(t) + 6) + ')', '', tab(['Indicateur', 'Valeur'], [['Budget de la semaine (quotidien × 7)', e(weekBudget(E.weekMon(t)))], ['Dépensé, d\'après les saisies', e(ws.spent)], ['Prévu sur la même période', e(ws.prev)], ['Écart (prévu − dépensé)', e(ws.ord)], ['Disponible maintenant (crédité chaque matin, moins le dépensé)', e(pk.now)]].concat(pk.carry ? [['Dont report de la semaine précédente', e(pk.carry)]] : [])), '');
  L.push('### Comptes courants', '', tab(['Banque', 'Solde saisi'], (S.banks || []).map(b => [b.name, e(b.balance)])), `Soldes saisis le ${iso(S.anchor)}.`, '');
  const M = (S.monthly || []).filter(m => m.on !== false);
  L.push('### Opérations récurrentes', '', tab(['Jour', 'Libellé', 'Montant', 'Fréquence'], M.slice().sort((a, b) => a.day - b.day).map(m => [m.day, m.label, e(m.amount), (m.every || 1) > 1 ? (FREQ[m.every] || 'tous les ' + m.every + ' mois') : 'chaque mois'])), `Moyenne par mois (montant ÷ fréquence) : ${e(M.reduce((a, m) => a + m.amount / (m.every || 1), 0))}, salaire non compris.`, '');
  const next = E.ops(S, t, t + 45).filter(o => o.i >= t && o.amount);
  L.push('### Opérations prévues (45 prochains jours)', '', tab(['Date', 'Libellé', 'Montant'], next.map(o => [iso(o.i), o.label, e(o.amount)])), '');
  const CY = cycleRows(true).rows.slice(-12), SRC = { saisi: 'saisi', rec: 'reconstitué depuis les relevés', imp: 'ancien historique importé' };
  if (CY.length) L.push('### Dernier solde connu des comptes courants avant chaque paie', '', tab(['Paie du', 'Solde', 'Du', 'Source', 'Jours avant la veille'], CY.map(r => [iso(r.p) + (r.conf ? '' : ' (date supposée)'), e(r.v), iso(r.at), SRC[r.src], r.gap ? r.gap + ' j' : '0'])), 'Aucune projection. « Du » = jour du solde, strictement avant le jour de paie. Une paie sans solde dans le cycle précédent est omise.', '');
  { const R = rvPend(), Dp = pdPend(); if (R.length || Dp.length) L.push('### En attente (hors reste à vivre)', '', tab(['Sens', 'Libellé', 'Montant', 'Date'], R.map(r => ['à recevoir', r.name, rvAmt(r), rvDueTxt(r)]).concat(Dp.map(x => ['à débiter', x.name, e(-x.a), 'payée le ' + iso(x.i)]))), 'À recevoir : compté une fois arrivé. À débiter : dépense faite, pas encore prélevée des comptes, donc pas encore dans les soldes saisis.', ''); }
  if ((S.trips || []).length) L.push('### Budgets de voyage', '', tab(['Nom', 'Du', 'Au', 'Budget'], S.trips.map(x => [x.name, iso(x.start), iso(x.end), e(x.budget)])), '');
  const HL = hChain().filter(c => !c.err).slice(-30);
  if (HL.length) L.push('### Historique des mises à jour de soldes (30 dernières)', '', tab(['Date', 'Solde réel', 'Variation', 'Opérations passées', 'Quotidien prévu', 'Écart', 'Note'], HL.map(c => [iso(c.l.i) + (hHm(c.l) ? ' ' + hHm(c.l) : ''), e(c.l.after), c.real != null ? e(c.real) : 'départ', c.ops != null ? e(c.ops) : '', c.daily != null ? e(c.daily) : '', c.tot != null ? e(c.tot) + (c.exc ? ' (dont ' + e(c.exc) + ' exceptionnel)' : '') : '', c.l.note || ''])), 'Écart = variation réelle − opérations passées − quotidien prévu au prorata des heures actives ; négatif : dépassement (plus dépensé que prévu), positif : marge.', 'Bilan du jour : une période à cheval sur deux jours est partagée au prorata des heures si les deux jours ont plusieurs saisies. Sinon, ou si le solde a monté sans opération prévue (rentrée probable), elle reste en entier sur le jour de la saisie qui la clôt.', '');
  /* Épargne */
  const svWhen = x => { const own = (x.a.ops || []).filter(o => o.i <= t).map(o => o.i).concat(x.a.start ? [x.a.start.i] : []), last = own.length ? Math.max(...own) : null, auto = last == null ? [] : x.list.filter(o => o.auto && o.i > last && o.i <= t); return last == null ? '–' : iso(last) + (auto.length ? ' + ' + auto.length + ' virement' + (auto.length > 1 ? 's' : '') + ' programmé' + (auto.length > 1 ? 's' : '') + ' depuis' : ''); };
  L.push('## Épargne', '', tab(['Produit', 'Banque', 'Solde au ' + iso(t), 'Dernière saisie', 'Taux actuel', 'Intérêts ' + YEAR() + ' (estimés)', 'Plafond'], D.liv.map(x => [x.label, x.a.bank || '', e(x.v), svWhen(x), x.a.type === 'av' ? 'fonds € + UC' : num(x.r) + ' %', e(x.it.total), x.ty.cap ? e(x.ty.cap) + ' (' + Math.round(x.v / x.ty.cap * 100) + ' %)' : '–'])), 'Solde au jour = dernière saisie + virements programmés passés depuis (calculés, non vérifiés).', `Inflation sur un an : ${num(inflNow(), 1)} % (${inflSrc()}).`, '');
  if ((S.projects || []).length) L.push('### Projets d\'épargne', '', tab(['Projet', 'Objectif', 'Livrets', 'Atteint', 'Date cible', 'Estimation'], S.projects.map(p => { const x = projInfo(p); return [p.name, e(p.goal), projAccts(p).join(' + '), e(x.cur) + ' (' + Math.round(x.pct) + ' %)', p.date ? E.iso(p.date) : '–', x.cur >= p.goal ? 'atteint' : p.date ? (x.reach && x.reach <= p.date ? 'versements prévus suffisants' : '≈ ' + e(x.need) + ' / mois') : x.reach ? 'atteint en ' + monthYear(x.reach) : 'aucun versement prévu']; })), '');
  /* Bourse */
  const H = S.invest.holdings, live = H.filter(h => E.position(h, t).qty > 0), bv = live.reduce((a, h) => { const x = lineEur(h, S.invest.cache[h.sym]); return a + (x ? x.ve : 0); }, 0);
  const fl = flowsOf(H.filter(h => !h.avId)), r = xirr(fl.F), F = feesYear();
  L.push('## Bourse', '', tab(['Indicateur', 'Valeur'], [['Valeur des titres', eu(bv)], ['Plus-value latente', D.pea.g != null ? e(D.pea.g) : '–'], ['Rendement annualisé (TRI, frais compris)', r != null ? pc(r * 100) : 'pas assez d\'historique'], ['Frais annuels estimés', eu(F.tot) + ' (' + num(F.pct, 2) + ' % du portefeuille)']]), '');
  L.push('### Comptes', '', tab(['Compte', 'Banque', 'Ouvert le', 'Versements nets', 'Valeur'], (S.invest.accounts || []).map(a => { const v = H.filter(h => h.acc === a.id && E.position(h, t).qty > 0).reduce((x, h) => { const y = lineEur(h, S.invest.cache[h.sym]); return x + (y ? y.ve : 0); }, 0); let n = null; try { n = netDep(a.id); } catch (er) {} return [envName(a.env) || a.env, a.bank || '', a.open ? iso(a.open) : '–', n != null ? eu(n) : '–', eu(v)]; })), '');
  L.push('### Lignes détenues', '', tab(['Titre', 'Symbole', 'Compte', 'Quantité', 'PRU', 'Cours', 'Cours lu à', 'Jour', '1 mois', 'Valeur', '+/- latente', 'Poids', 'Frais courants'], live.map(h => { const q = S.invest.cache[h.sym] || {}, x = lineEur(h, q), P = E.position(h, t), ser = q.series || [], cur = q.cur || 'EUR', ter = terOf(h);
    return [h.name || h.sym, h.sym, (envName(envOf(h)) || '') + (h.bank ? ' · ' + h.bank : ''), num(P.qty, P.qty % 1 ? 4 : 0), h.pru ? num(h.pru, 2) + ' ' + (h.pruCur || cur) : '–', q.price != null ? num(q.price, 2) + ' ' + cur : '–', q.t ? new Date(q.t).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : (isUnlisted(h) ? 'non coté' : '–'), q.prev ? pc((q.price / q.prev - 1) * 100, 2) : '–', ser.length > 1 ? pc((q.price / ser[0] - 1) * 100) : '–', x ? eu(x.ve) : '–', x && x.ge != null ? eu(x.ge) + ' (' + pc(x.gp) + ')' : '–', x && bv ? num(x.ve / bv * 100, 1) + ' %' : '–', ter != null ? num(ter, 2) + ' %' : '–']; })), '');
  const ser = live.filter(h => (S.invest.cache[h.sym] || {}).series && S.invest.cache[h.sym].series.length > 1);
  if (ser.length) L.push('### Clôtures du dernier mois', '', ...ser.map(h => { const q = S.invest.cache[h.sym]; return '- ' + (h.name || h.sym) + ' (' + (q.cur || 'EUR') + ') : ' + q.series.map(v => num(v, 2)).join(' · '); }), '');
  const O = []; H.forEach(h => (h.orders || []).forEach(o => O.push([o.i, h, o]))); O.sort((a, b) => a[0] - b[0]);
  L.push('### Historique des ordres (détaillé)', '', tab(['Date', 'Titre', 'Symbole', 'Compte', 'Sens', 'Quantité', 'Prix unitaire', 'Devise', 'Montant brut', 'Frais', 'Taux de change', 'Montant en €', 'Origine'], O.map(([i, h, o]) => { const q = S.invest.cache[h.sym] || {}, cur = h.unlisted ? h.unlisted.cur : (q.cur || 'EUR'), k = h.pruCur === 'EUR' || cur === 'EUR' ? 1 : o.fx != null ? o.fx : (fx(cur) || null), gross = o.qty * o.price, eur = k != null ? (o.side === 'buy' ? -(gross + (o.fees || 0)) : gross - (o.fees || 0)) * k : null; return [i ? iso(i) : 'date inconnue', h.name || h.sym, h.sym, (envName(envOf(h)) || '–') + (h.bank ? ' · ' + h.bank : ''), o.side === 'buy' ? 'achat' : 'vente', num(o.qty, o.qty % 1 ? 4 : 0), num(o.price, 4).replace(/0{1,2}$/, ''), cur, num(gross, 2) + ' ' + cur, o.fees ? num(o.fees, 2) : '0', o.fx ? num(o.fx, 4) + (o.fxSet ? ' (saisi)' : o.fxEcb ? ' (BCE)' : '') : cur === 'EUR' ? '–' : 'taux du jour', eur != null ? (eur >= 0 ? '+' : '−') + num(Math.abs(eur), 2) + ' €' : '–', o.init ? 'ligne existante' : o.guess ? 'estimé' : 'ordre']; })), 'Montant en € : négatif pour un achat (sortie d\'argent, frais compris), positif pour une vente.', '');
  const MV = moveRows('').filter(r => r.i <= T()).slice(0, 40);
  if (MV.length) L.push('### Mouvements entre comptes (40 derniers)', '', tab(['Date', 'De', 'Vers', 'Montant', 'Libellé', 'Type'], MV.map(r => [iso(r.i), r.from === 'cc' ? 'Compte courant' : addrName(r.from), addrName(r.to), e(r.v), r.lab || '', r.rule ? 'mensuel' : 'ponctuel'])), '');
  const sold = H.filter(h => !(E.position(h, t).qty > 0) && (h.orders || []).length);
  if (sold.length) L.push('### Titres soldés', '', tab(['Titre', 'Plus-value réalisée'], sold.map(h => { const P = E.position(h, t); return [h.name || h.sym, eu(P.realE != null ? P.realE : P.real)]; })), '');
  L.push('### Frais sur un an', '', tab(['Type', 'Montant'], [['Frais courants des fonds (TER)', eu(F.ter)], ['Frais de contrat d\'assurance vie', eu(F.av)], ['Courtage (12 derniers mois)', eu(F.court)], ['Tenue de compte', eu(F.fixed)]]), '');
  if ((S.rules || []).length) L.push('### Règles que je me suis fixées', '', ...S.rules.map(x => '- ' + ruleText(x)), '');
  /* Collection */
  const C = S.collect; if (D.col && C) { L.push('## Collection (' + (C.src || 'ZebraDex') + ')', '', `Valeur retenue (total ${C.src || 'ZebraDex'}) : ${e(D.col)}${C.priceRef && C.priceRef !== 'zb' ? ' (prix : ' + (MK_REFS.find(z => z[0] === C.priceRef) || ['', ''])[1] + ')' : ''}.`, '');
    const I = (C.items || []).concat(C.sealedItems || []).slice(0, 60); if (I.length) L.push('Articles suivis (y compris éventuellement hors total, ex. liste de souhaits) :', '', tab(['Article', 'Série', 'Qté', 'Prix unitaire'], I.map(x => [x.name, x.series || '', x.qty || 1, e(x.type === 'sealed' || !C.mk ? Math.round(x.price * 100) : mkPrice(C, x))])), ''); }
  return L.join('\n');
}
async function exportAi() {
  ui.flash = 'Mise à jour des cours…'; render();
  try { await refresh(false); } catch (er) {}
  const name = 'solde-analyse-' + E.iso(T()) + '.md'; let text;
  try { text = aiMarkdown(); } catch (er) { ui.flash = 'Export impossible : ' + er.message; return render(); }
  if (BR && BR.shareFile) { try { BR.shareFile(name, text, 'text/markdown'); ui.flash = 'Export enregistré dans Téléchargements'; } catch (er) { ui.flash = 'Export impossible.'; } return render(); }
  if (BR) { try { ui.flash = 'Fichier dans ' + BR.saveFile(name, text); } catch (er) { ui.flash = 'Export impossible.'; } return render(); }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  ui.flash = 'Fichier exporté'; render();
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  exportAi: () => { exportAi(); return true; }
});
/* Android · notifications : plan des 60 prochains jours envoyé au téléphone (fullPlan, syncNotif).
   Dépend de : E.plan (calc/engine.js), budget de la semaine (solde/semaine.js), à recevoir (previsionnel/recevoir.js). Java : Notifs.java lit ce plan.
   Règle : E.plan rédige le reste à vivre ; on y ajoute l'invite de la semaine, la relance à recevoir, le ticket et le masquage des montants. */
function fullPlan() {
  const plan = E.plan(S, T(), fmt, dm), rd = S.invest.remindDay;
  if (rd) plan.forEach(p => { if (Number(p.d.slice(8)) === rd) { if (!p.t) p.t = 'Rappel : investissement du mois'; else p.b += ' Rappel : votre investissement du mois.'; } });
  plan.forEach(p => { if (p.t === 'Votre ticket de la semaine est prêt') p.x = 'recap'; });
  /* jour de paie : la notification ouvre le bilan du cycle qui vient de finir */
  if (featOn('bilan')) plan.forEach(p => { if (/^Paie aujourd'hui : fin de cycle/.test(p.t) && !p.x) p.x = 'bilan'; });
  const n = S.notif || {}, K = Object.assign({}, E.KINDS, n.kinds), wd = n.weekly ? 0 : (n.wkDay == null ? 6 : n.wkDay);
  if (K.wk && S.daily && S.daily.on) plan.forEach(p => {
    const d = E.toDay(p.d); if ((d + 3) % 7 !== wd) return; const mon = n.weekly ? d : E.weekMon(d) + 7;
    if ((S.weekDly || {})[mon] || [0, 1, 2, 3, 4, 5, 6].every(k => E.tripAt(S, mon + k))) return;
    const q = n.weekly ? 'Budget de cette semaine' : 'Budget de la semaine prochaine', txt = 'Par jour du ' + dm(mon) + ' au ' + dm(mon + 6) + ' : ' + fmt(S.daily.amount) + ' par défaut, à fixer si besoin.';
    if (!p.t) { p.t = q + ' ?'; p.b = txt + (p.b ? ' ' + p.b : ''); p.x = 'week'; } else p.b += ' ' + q + ' à fixer.';
    p.bt = 'week';
  });
  if (K.recv) plan.forEach(p => { const d = E.toDay(p.d), L = rvPend().filter(r => r.dueI != null && d > r.dueI && (d - r.dueI - 1) % 14 === 0); if (!L.length) return; const txt = L.map(r => r.name + ' : prévu ' + rvDueTxt(r).toLowerCase() + ', toujours rien').join(' · ') + '.';
    if (!p.t) { p.t = 'À recevoir : toujours rien'; p.b = txt + (p.b ? ' ' + p.b : ''); } else p.b += ' ' + txt; });
  /* poche : connue seulement pour aujourd'hui (les dépenses des jours suivants ne le sont pas encore) */
  const pkN = K.pk && S.daily && S.daily.on && (S.log || []).length ? pkNotif() : null;
  if (pkN) plan.forEach(p => { if (p.d !== E.iso(T())) return; if (!p.t) { p.t = pkN; } else p.b = (p.b ? p.b + ' ' : '') + pkN + '.'; });
  if (S.settings.hidden) plan.forEach(p => { p.w = 'Touchez pour voir'; p.n.forEach(x => { x.a = '••••'; }); });
  return plan;
}
function syncNotif() {
  if (!BR || !S || demo) return; /* mode test : les notifications restent celles des vraies données */
  try {
    if (BR.setAlerts) BR.setAlerts(JSON.stringify(S.invest.holdings.filter(h => h.above || h.below).map(h => ({ sym: h.sym, name: h.name || h.sym, above: h.above || 0, below: h.below || 0 }))));
    const n = S.notif, plan = fullPlan();
    if (BR.setReply) BR.setReply(JSON.stringify(replyBanks()));
    if (BR.setQuick) BR.setQuick(JSON.stringify(quickBanks()));
    BR.setPlan(JSON.stringify(plan), n.on, n.hour, n.minute, n.weekly);
  } catch (e) {}
  syncWidgets();
}
function syncNotifOff() { if (BR) try { BR.setPlan('[]', false, 8, 30, false); } catch (e) {} }
/* Android · saisir hors de l'app : boutons de la notification (ReplyReceiver.java), saisie rapide par-dessus une autre app (QuickEntry.java,
   ouverte par la tuile du volet QuickTile ou un raccourci de l'icône) ; puis l'enregistrement des soldes tapés, à l'ouverture.
   Dépend de : BR.setReply, BR.setQuick, BR.replyPull, BR.addTile, E.replyGroups, E.fromReply (calc/engine.js).
   Règle : une saisie tapée dans la notification vaut une mise à jour faite dans l'app, avec ses choix par défaut ; elle s'annule comme elle. */
/* comptes proposés : les banques (pas les cartes prépayées), si l'option est active ; Android n'en montre que si tous tiennent (3 boutons en tout) */
/* saisie rapide : toutes les banques avec leur solde actuel ; soldes masqués si l'app masque ses montants ou se verrouille */
const quickBanks = () => ({ banks: S.banks.filter(b => !isWallet(b)).map(b => ({ id: b.id, n: b.name, b: b.balance })), hid: !!(S.settings.hidden || S.settings.lock) });
const replyBanks = () => S.notif.reply === false ? [] : S.banks.filter(b => !isWallet(b)).map(b => ({ id: b.id, n: b.name }));
/* au lancement et au retour dans l'app : enregistre les soldes tapés depuis la dernière ouverture */
function replyPull() {
  if (!BR || !BR.replyPull || !S || demo) return false; /* mode test : les saisies tapées attendent les vraies données */
  let R; try { R = JSON.parse(BR.replyPull() || '[]'); } catch (e) { return false; }
  if (!R.length) return false;
  const day = t => { const d = new Date(t); return E.monthDay(d.getFullYear(), d.getMonth(), d.getDate()); };
  let n = S; const got = {};
  E.replyGroups(R, day).forEach(g => { const m = E.fromReply(n, g); if (m) { n = m; Object.assign(got, g.bal); } });
  const ids = Object.keys(got); if (!ids.length) return false;
  auditSrc = 'Notification';
  const src = new Set(R.map(r => r.s || 'n')), msg = (ids.length > 1 ? 'Soldes enregistrés' : 'Solde enregistré') + (src.size > 1 ? ' hors de l\'app' : src.has('q') ? ' depuis la saisie rapide' : ' depuis la notification') + ' : ' + ids.map(id => { const b = n.banks.find(x => x.id === id); return (b ? b.name : '') + ' ' + money(got[id]); }).join(', ');
  commit(n, msg); dailyAfterUpdate(msg); return true;
}
/* aperçu de Réglages › Notifications : la rangée de boutons de la notification ; touchée, elle active ou coupe la saisie depuis la notification */
const replyFit = () => { const B = S.banks.filter(b => !isWallet(b)); return B.length && B.length <= 3 ? B : null; };
function replyBtn() {
  const on = S.notif.reply !== false, B = replyFit();
  return `<button class="nc-a${on && B ? '' : ' off'}" data-a="replyTog" aria-pressed="${on}" aria-label="Saisir un solde depuis la notification : ${on ? 'activé' : 'coupé'}">${on && B ? B.map(b => `<span>${PEN_S}${esc(b.name)}</span>`).join('') : '<span>Mettre à jour</span>'}</button>`;
}
function replySub() {
  const on = S.notif.reply !== false, B = replyFit();
  return `<div class="sub" style="font-size:12.5px;margin-top:8px">${!on ? 'Saisie depuis la notification coupée : touchez les boutons de l\'aperçu pour l\'activer.' : B ? 'Touchez le nom d\'un compte dans la notification et tapez son solde : il est saisi sans ouvrir l\'app, à l\'heure exacte.' + (B.length === 3 ? ' Le jour où « Fixer la semaine » s\'affiche, c\'est Mettre à jour.' : '') : 'Plus de 3 comptes : la notification garde le bouton Mettre à jour.'}</div>`;
}
const PEN_S = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/></svg>';
/* Réglages › Notifications : la saisie rapide, la tuile du volet et les raccourcis de l'icône */
function quickSection() {
  if (!BR || !BR.setQuick) return '';
  const B = S.banks.filter(b => !isWallet(b)), sc = B.length <= 3 ? B.map(b => '« Saisir ' + esc(b.name) + ' »').join(', ') : '« Mettre à jour »';
  return `<section><h2>Saisie rapide</h2><div class="sub" style="font-size:13px">Dans l'app de votre banque, tirez le volet et touchez la tuile Solde : une carte s'ouvre par-dessus, un champ par compte. Vous recopiez le chiffre que vous avez sous les yeux, c'est enregistré.</div>
${BR.canAddTile && BR.canAddTile() ? `<button class="row" data-a="addTile" style="min-height:52px;gap:10px"><span class="grow">Ajouter la tuile Solde au volet<span class="sub">Android vous demande de confirmer</span></span><span class="mut">›</span></button>` : '<div class="sub" style="font-size:12.5px;margin-top:6px">Pour l\'ajouter : tirez le volet, touchez le crayon, glissez la tuile Solde.</div>'}
<div class="row" style="min-height:52px"><span class="grow">Raccourcis de l'icône<span class="sub">Appui long sur l'icône de Solde : ${sc}, « Fixer la semaine ». Glissez-en un pour l'épingler.</span></span></div></section>`;
}
/* actions de cet écran (data-a) */
Object.assign(A, {
  addTile: () => { BR.addTile(); return true; },
  replyTog: () => { S.notif.reply = S.notif.reply === false; save(); ui.flash = S.notif.reply ? 'Saisie depuis la notification activée' : 'Saisie depuis la notification coupée'; }
});
/* Android · résumé envoyé aux widgets (widgetSnap, syncWidgets).
   Dépend de : E.summary, E.cycleProg, patrimoine, Bourse, livrets. Java : WidgetKit.java dessine ce résumé ;
   la liste « prochaines opérations » du widget vient du plan des notifications (E.plan), pas d'ici. */
let lastWidget = '';
function widgetSnap() {
  const t = T(), s = E.summary(S, t), D = patriData();
  const lines = S.invest.holdings.map(h => { const q = S.invest.cache[h.sym], L = lineEur(h, q), qty = E.position(h, t).qty; if (!q || !(qty > 0)) return null; const e = envOf(h);
    return { id: h.sym, name: shortName(h), env: envName(e) || '', col: ENVCOL[e] || '#9A9CA3', bank: h.bank || '', qty, price: q.price, prev: q.prev, cur: q.cur || 'EUR', fx: fx(q.cur) || 1, manual: !!q.manual || isUnlisted(h), ve: L ? L.ve : null, ce: L ? L.ce : null, series: (q.series || []).slice(-30), t: q.t }; }).filter(Boolean);
  const accts = [], groups = {};
  lines.forEach(l => { const k = envKey(envOf(S.invest.holdings.find(h => h.sym === l.id)), l.bank); (groups[k] = groups[k] || []).push(l); });
  Object.entries(groups).forEach(([k, L]) => { const [e, b] = k.split('|'), m = envMeta(e, b), av = e === 'Assurance vie' ? (S.savings || []).find(a => a.type === 'av' && (a.bank || '') === b) : null, euro = av ? accInfo(av).v / 100 : 0;
    let extra = ''; if (m && m.open && (e === 'PEA' || e === 'PER')) { const y = (t - m.open) / 365.25; extra = e === 'PEA' ? (y >= 5 ? 'Plus de 5 ans' : '5 ans le ' + dm(m.open) + ' ' + (E.parts(m.open).y + 5)) : m.retire ? 'Bloqué jusqu\'en ' + m.retire : ''; }
    if (av && av.av && av.av.open) { const y = (t - av.av.open) / 365.25; extra = y >= 8 ? 'Contrat de plus de 8 ans' : '8 ans le ' + dm(av.av.open) + ' ' + (E.parts(av.av.open).y + 8); }
    accts.push({ id: 'b:' + k, name: (envName(e) || 'Bourse') + (b ? ' · ' + b : ''), col: ENVCOL[e] || '#9A9CA3', kind: 'bourse', v: Math.round((L.reduce((x, l) => x + (l.ve || 0), 0) + euro + cashOfEnv(e, b)) * 100), b: L.every(l => l.ce != null) ? Math.round((L.reduce((x, l) => x + l.ce, 0) + euro + cashOfEnv(e, b)) * 100) : null, fixed: Math.round((L.filter(l => l.manual).reduce((x, l) => x + (l.ve || 0), 0) + euro) * 100), lines: L.filter(l => !l.manual).map(l => ({ id: l.id, qty: l.qty, cur: l.cur })), extra }); });
  (S.savings || []).forEach(a => { const x = accInfo(a); accts.push({ id: 's:' + a.id, name: x.label + (a.bank ? ' · ' + a.bank : ''), col: '#0F7A36', kind: 'livret', v: x.v, b: null, fixed: x.v, lines: [], extra: x.ty.cap ? 'Plafond ' + fmt(x.ty.cap).replace(',00', '') + ' · ' + Math.round(x.v / x.ty.cap * 100) + ' %' : num(x.r) + ' % · +' + fmt(x.it.total) + ' en ' + YEAR() }); });
  const parts = [['Comptes', D.cpt, '#9A9CA3']].concat(D.liv.map(x => [x.label, x.v, x.col]), [['Bourse', D.pea.v, '#2236D9'], ['Collection', D.col, '#C2428A']]).filter(p => p[1] > 0).map(([l, v, c]) => ({ l, v, c }));
  return { hide: !!S.settings.wHide, t: Date.now(), rav: { v: s.rav, perDay: s.perDay, days: s.days, pay: dm(s.pay.i), prog: E.cycleProg(S, t, s), neg: s.neg != null }, lines, accts, patri: { v: parts.reduce((x, p) => x + p.v, 0), parts }, fees: Math.round(feesYear().tot * 100) };
}
function syncWidgets() { if (!BR || !BR.setWidgets || !S || demo) return; try { const j = JSON.stringify(widgetSnap()); if (j !== lastWidget) { lastWidget = j; BR.setWidgets(j); } } catch (e) {} }
/* Socle · événements : clic (data-a), saisie (data-in), changement (data-ch), clavier ; points d'entrée appelés par Android (window.solde*).
   Dépend de : A et tous les domaines.
   Règle : MainActivity.runAction n'envoie à soldeAction que les actions de sa liste blanche. */
document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-a]'); if (!el) return;
  const f = A[el.dataset.a]; if (!f) return; ev.preventDefault(); ui.lastAct = el.dataset.a;
  if (f(el.dataset.v, el) !== true) render();
});
document.addEventListener('input', ev => {
  const el = ev.target, k = el.dataset.in; if (!k) return;
  if (el.inputMode === 'decimal') { const v = el.value.replace(/\./g, ',').replace(/[^\d,\-]/g, ''); if (v !== el.value) el.value = v; }
  if (k === 'pickq') { ui.picker.q = el.value; pickFilter(); return; }
  if (k === 'wizv') { ui.wiz.vals[el.dataset.v] = el.value; return; }
  if (k === 'tlq') { tlFilter(el.value); return; }
  if (k === 'rc') { ui.form.txt = el.value; const r = document.getElementById('rc-res'); if (r) r.innerHTML = rcRes(); return; }
  if (k === 'wif') { const [i, f] = el.dataset.v.split(':'), x = ui.wif && ui.wif.items[+i]; if (x) { x[f] = el.value; wifLive(); } return; }
  if (k === 'bg') { ui.bg[el.dataset.v] = el.value; return; }
  if (k === 'av') { const v = el.dataset.v, W = ui.av; if (v.startsWith('uc:')) { const [, i, f] = v.split(':'); W.uc[Number(i)][f] = el.value; } else W[v] = el.value; avLive(); return; }
  if (k === 'pw') { const v = el.dataset.v, W = ui.pw; if (v.startsWith('lot:')) { const [, i, f] = v.split(':'); W.lots[Number(i)][f] = el.value; } else if (v.startsWith('rate:')) W.rates[v.slice(5)] = el.value; else W[v] = el.value; pwTotal(); return; }
  if (k === 'form') { ui.form[el.dataset.v] = el.value; if (ui.sheet === 'week' && el.dataset.v === 'a') wkLive(); if ((ui.sheet === 'order' || ui.sheet === 'holding') && ui.form.nat) cfLive(); if (ui.sheet === 'op' && ui.form.mode === 'rule' && ui.form.id && (el.dataset.v === 'day' || el.dataset.v === 'next')) { const w = document.getElementById('rule-eff'); if (w) w.innerHTML = ruleEffHTML(); } if (ui.sheet === 'order' && !ui.form.id) { const w = document.getElementById('rule-warn'); if (w) w.innerHTML = ruleWarnHTML(); } }
  else if (k === 'bal') {
    ui.form.bal[el.dataset.v] = el.value;
    updLines();
  }
  else if (k === 'q') ui.search.q = el.value;
  else if (k === 'np') { ui.form.np[el.dataset.v] = el.value; updLines(); }
  else if (k === 'sep') { ui.form.sep[el.dataset.v] = el.value; updLines(); }
  else if (k === 'ob') ui.ob[el.dataset.v] = el.value;
  else if (k === 'obBank') ui.ob.banks[Number(el.dataset.k)][el.dataset.v] = el.value;
});
document.addEventListener('focusin', ev => { const el = ev.target; if (el.matches && el.matches('input[inputmode=decimal]')) setTimeout(() => { try { el.select(); } catch (e) {} }, 0); });
document.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.id === 'q') { ev.preventDefault(); search(); } });
/* Gestionnaire « change » (data-ch) : chaque écran déclare ses cas dans la table CHG (socle/actions.js), clé exacte ou préfixe « xxx: ».
   Un cas qui renvoie false (valeur refusée) laisse l'écran se redessiner ; une clé inconnue aussi. */
document.addEventListener('change', ev => {
  if (ui.sheet === 'move' && ev.target.dataset && ev.target.dataset.in === 'form') { ui.form[ev.target.dataset.v] = ev.target.value; return render(); } /* avertissements du virement à jour */
  const el = ev.target, k = el.dataset.ch; if (!k) return;
  if (k === 'file' || k === 'rbfile') { if (!el._done) onFilePick(ev); return; }
  const f = CHG[k] || (k.includes(':') && CHG[k.slice(0, k.indexOf(':') + 1)]);
  if (f && f(el, k) !== false) return;
  render();
});

/* Barres système et clavier transmis par Android (le clavier ne réduit pas la vue en plein écran) */
window.soldeInsets = (top, bot, kb) => {
  const r = document.documentElement.style;
  r.setProperty('--top', top + 'px'); r.setProperty('--bot', (kb ? 0 : bot) + 'px'); r.setProperty('--kb', kb + 'px');
  document.documentElement.classList.toggle('kb', kb > 0);
  if (kb > 0) setTimeout(() => { const el = document.activeElement; if (el && el.matches('input')) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 80);
};
window.soldeAction = a => { if (demo) { ui.flash = 'Mode test : quittez-le pour retrouver vos données.'; return render(); } if (S && a === 'bilan') { if (featOn('bilan')) A.bilanOpen(String(E.lastPay(S, T()))); else { ui.tab = 'home'; ui.view = null; ui.sheet = null; } render(); return; } if (S && a === 'invest') { ui.tab = 'invest'; ui.view = null; ui.sheet = null; render(); return; } if (S && a === 'savings') { ui.tab = 'savings'; ui.view = null; ui.sheet = null; render(); return; } if (S && a === 'patri') { ui.tab = 'home'; ui.sheet = null; ui.view = 'patri'; render(); return; } if (S && a && a.startsWith('line:')) { const k = S.invest.holdings.findIndex(h => h.sym === a.slice(5)); ui.tab = 'invest'; ui.view = null; render(); if (k >= 0) { A.openDetail(String(k)); render(); } return; } if (S && a === 'update') { ui.tab = 'home'; ui.view = null; ui.coach = null; A.openUpdate(); render(); } if (S && a === 'week') { const t = T(), mon = E.weekMon(t); ui.tab = 'home'; ui.view = null; ui.sub = ''; ui.coach = null; A.weekOpen(t - mon >= 4 ? mon + 7 : mon); render(); return; } if (S && a === 'recap') { ui.tab = 'home'; ui.sheet = null; ui.coach = null; ui.view = 'recap'; render(); } };
window.soldeBack = () => { if (ui.bg) { ui.bg = null; render(); return true; } if (ui.av) { ui.av = null; render(); return true; } if (ui.pw) { ui.pw = null; render(); return true; } if (ui.picker) { ui.picker = null; render(); return true; } if (ui.wiz) { ui.wiz = null; render(); return true; } if (ui.sheet) { ui.sheet = null; render(); return true; } if (ui.view === 'dort') { A.dortBack(); render(); return true; } if (ui.view) { ui.view = null; render(); return true; } if (S && ui.tab !== 'home') { ui.tab = 'home'; render(); return true; } return false; };
window.soldeResume = () => { if (ui.picking && Date.now() - ui.picking < 300000) return; if (S) { try { replyPull(); } catch (e) {} syncNotif(); if (colOn() && S.collect && S.collect.src === 'ZebraDex' && S.collect.ctx && Date.now() - (S.collect.t || 0) > 864e5 && BR && BR.zbRefresh && !ui.zbBusy) { ui.zbBusy = true; BR.zbRefresh(); } render(); if (ui.tab === 'invest') refresh(false); } };
document.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.id === 'wz-in' && ui.wiz) { ev.preventDefault(); A.wizNext(); render(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden) window.soldeResume(); });
/* Socle · démarrage : chargement de S, premier rendu, envoi à Android, sauvegarde automatique, vérifications différées.
   Toujours le dernier fragment de build.py : il utilise tout le reste. */
load(); if (S) { S.savings = (S.savings || []).map(E.migrateSaving); syncAccounts(S); try { replyPull(); } catch (e) {} } try { mirInit(); } catch (e) {} render(); syncNotif(); autoBackup(); checkUpdate(false);
/* Widgets : résumé envoyé au lancement, puis à chaque sauvegarde */
setTimeout(() => { if (S && BR) loadInflation(false); try { checkCaps(); } catch (e) {} try { checkProjects(); } catch (e) {} try { dailyAfterUpdate(); } catch (e) {} syncWidgets(); }, 1500);
window.soldeSnap = () => JSON.stringify(widgetSnap());
})();
