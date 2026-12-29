/* Socle · état de l'app : S (données), ui (état d'interface), chargement, sauvegarde (save), validation (commit), journal d'audit des soldes.
   Dépend de : E (calc/engine.js), makeHistory (calc/history.js). Fragment de l'IIFE assemblée par build.py.
   Règle : toute modification passe par save() ou commit() ; save() met aussi à jour la vraie dépense des projets (tr.use), l'historique du montant par jour, sa répartition du lundi (wdTrack), la semaine figée, les fins de cycle, les comptes, les paliers, les projets, puis Android.
   S s'écrit par keep() : dans le WebView (localStorage) et, Miroir vers le PC actif, au serveur du téléphone (BR.mirrorPut, reglages/miroir.js).
   Mode test (socle/mode-test.js) : S vient de E.demo et s'écrit sous DEMO_KEY, jamais sous KEY ni vers le PC. */
const E = window.Engine, KEY = 'solde.v2', BR = window.AndroidBridge || null;
const PV = window.Previsionnel; /* calc/previsionnel.js : à recevoir, à débiter */
/* Fonction optionnelle activée d'office (Réglages › Fonctions optionnelles) : coupée seulement par S.settings[k] === false.
   Clés : cascade (« D'où vient ce chiffre ? »), abos (analyse des abonnements), frise (prévisionnel), vgPop (le récap d'un projet s'ouvre seul à la fin), bilan (bilan d'un cycle), compare (comparer les cycles), dort (l'argent qui dort), envies (les poches d'un livret ; la clé a gardé le nom de la fonction d'avant la 4.4.5). */
const featOn = k => !S || !S.settings || (S.settings[k] !== false && !(CD_OFF.has(k) && cdOn()));
/* Carte à débit différé (option settings.carte, calc/carte.js) : le solde du compte n'y suit pas les achats. Tant qu'elle est active, ce qui compare
   deux soldes ou lit la veille de la paie se met en veille (CD_OFF) : le réglage de l'utilisateur ne change pas, il est retrouvé quand on l'arrête.
   cdW(a, b) : le mot habituel, ou celui de la carte. */
const CD_OFF = new Set(['envies', 'aside', 'dort', 'surplus', 'bilan', 'compare', 'ghost', 'cone', 'crop', 'age', 'etale']);
const cdOn = () => !!S && E.cardOn(S), cdW = (a, b) => cdOn() ? b : a;
/* le dernier jour dont la dépense est connue : celui de la dernière saisie ; aujourd'hui avec la carte, où tout achat est noté */
const seenDay = () => cdOn() ? T() : (S.log || []).reduce((m, l) => l.err ? m : Math.max(m, l.i), -1), hasLog = () => cdOn() || (S.log || []).length > 0;
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let S = null, prev = null, storageOk = true, shownSheet = null;
/* historique des soldes : src/history.js */
let hxNow = 0;
const HX = makeHistory(E, () => S, () => T(), { rbIsMonthly: o => rbIsMonthly(o), now: () => hxNow || Date.now() });
/* lire l'historique et la semaine tels qu'ils seront à l'heure ts d'aujourd'hui, sans autre dépense d'ici là : pour écrire d'avance (la notification) */
const hxAt = (ts, f) => { hxNow = ts; try { return f(); } finally { hxNow = 0; } };
const { hByPay, hByDay, hScore, hStreak, hOp, hActW, hActLen, hTs, hActSplit, hPlanned, dlyDay, lifeDay, hPayIn, hChain, hSpend, hDays, hWSplit, dayTs, ecartWord, weekStat, weekMon, weekBudget, weekParts, weekSet, weekDays, ownDays, pocket, pkCred, pkDay, pkUnk, pkRav, ravWk, pkWeeks, pkSpan, pkCycle, pkStreak, hTransfers, hOdd, hPunct, hRate, realPace, paceTrips, paceWin, PACE, PACES, dailyEstimate, hReal, dailyDays, dailyStats, hShare, hSprCash, hSprSee, hPassed, hSprTo, hCash, hRise, hWeekType, hRows, hWdTry, hGhost, hSpread, hCone, hCycleStats, hSleep, hSince, hBetween, hBefore } = HX;
/* l'historique d'un autre état que S : ce que donnerait une saisie (mise à jour), une dépense de projet pas encore rattachée (voyages.js) */
let hxS = null;
const HXO = makeHistory(E, () => hxS, () => T(), { rbIsMonthly: o => rbIsMonthly(o) }), chainOf = st => { hxS = st; HXO.clear(); try { return HXO.hChain(); } finally { hxS = null; } };
/* lire l'historique de cet autre état : f reçoit ses fonctions (HX) */
const histOf = (st, f) => { hxS = st; HXO.clear(); try { return f(HXO); } finally { hxS = null; HXO.clear(); } };
/* dépenses de projet d'avant la 4.3.27 : rattachées une fois à la saisie où elles sont sorties (E.tripOld) ; jour réel des
   opérations passées avant la 4.4.9.3 (E.realOld) ; au chargement et à chaque import */
const tripUp = st => { try { if (st && st.banks) st = E.tripOld(st, T(), chainOf); } catch (e) {} try { return st && st.banks ? E.realOld(st) : st; } catch (e) { return st; } };
/* la vraie dépense des projets (tr.use), relue dans l'historique d'un état : une copie avant de s'en servir ; S à chaque save(), par HX */
const tripLive = st => { if (!st || !(st.trips || []).length) return st; hxS = st; HXO.clear(); try { return E.tripUsed(st, HXO.tripUse()); } catch (e) { return st; } finally { hxS = null; HXO.clear(); } };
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
  ob: { step: 0, notif: true, banks: [{ name: 'Banque principale', balance: '' }], pay: '', payDay: '27', salary: '', dailyAmount: '15' },
  search: { q: '', results: [], busy: false, error: '' }, invBusy: false, invError: '' };

/* Miroir vers le PC (reglages/miroir.js) : actif, chaque écriture part aussi au serveur du téléphone */
let mirLive = false;
/* Mode test : drapeau et données fictives à part (socle/mode-test.js) ; fixé au chargement, changé seulement en rechargeant la page */
const DEMO_ON = 'solde.demoOn', DEMO_KEY = 'solde.demo';
let demo = false;
/* les données fictives vont toujours jusqu'à aujourd'hui : elles continuent là où le test les a laissées (E.demoTo), ou sont refaites après un mois sans ouvrir le test */
const demoNext = st => { try { return E.demoTo(st, T(), Date.now()); } catch (e) { return st; } };
function demoLoad() { let st = null; try { const t = localStorage.getItem(DEMO_KEY); if (t) st = E.potSafe(E.normPay(JSON.parse(t)), T()); } catch (e) {} const was = st; st = demoNext(st && st.anchor >= T() - 31 ? tripUp(st) : E.demo(T())); if (st !== was) try { localStorage.setItem(DEMO_KEY, JSON.stringify(st)); } catch (e) {} S = tripLive(st); }
function load() { try { demo = localStorage.getItem(DEMO_ON) === '1'; } catch (e) {} if (demo) return demoLoad(); try { const t = localStorage.getItem(KEY); if (t) { S = E.normPay(JSON.parse(t)); if (!S.notif.kinds) Object.assign(S.notif, { kinds: Object.assign({}, E.KINDS), hour: 20, minute: 0 }); E.potSafe(S, T()); E.cardOld(S); E.locSafe(S); E.carSafe(S); S = tripLive(tripUp(S)); } } catch (e) { storageOk = false; } }
function keep() { const t = JSON.stringify(S); if (demo) { localStorage.setItem(DEMO_KEY, t); return; } if (mirLive) try { BR.mirrorPut(t); } catch (e) {} try { localStorage.setItem(KEY, t); } catch (e) { keepFull(t); } }
/* plus de place : les cours gardés (ils se retéléchargent) et le mode test la laissent aux données ; sinon le dire, sans rien perdre en mémoire */
function keepFull(t) {
  try { ['solde.cours', 'solde.demo', 'solde.demo.cours'].forEach(k => localStorage.removeItem(k)); localStorage.setItem(KEY, t); }
  catch (e) { setTimeout(() => { ui.flash = 'Stockage plein : exportez vos données (Réglages › Sauvegarde et export).'; render(); }); } /* après le message de l'action */
}
function dailyHistTrack() { if (!S || !S.daily) return; const H = S.dailyHist || (S.dailyHist = []), a = S.daily.on ? S.daily.amount : 0, t = T(), last = H[H.length - 1]; if (last && last.a === a) return; if (last && last.i === t) last.a = a; else H.push({ i: t, a }); }
function save() {
  HX.clear(); try { E.tripUsed(S, HX.tripUse()); } catch (e) {}
  try { audTrack(); } catch (e) {}
  try { dailyHistTrack(); wdTrack(); weekAutoFreeze(); } catch (e) {}
  noteCycle(); try { syncAccounts(S); } catch (e) {} try { checkCaps(); } catch (e) {} try { checkProjects(); } catch (e) {}
  try { keep(); storageOk = true; } catch (e) { storageOk = false; }
  syncNotif();
}
function noteCycle() {
  if (!S || cdOn()) return; /* carte : pas de veille de paie à noter */ S.cycles = S.cycles || {};
  const s = E.summary(S, T()); if (S.cycles[s.pay.i] === undefined) S.cycles[s.pay.i] = s.eve.v;
}
function commit(next, msg) { ui.mv = mvArm(); prev = S; S = next; auditSrc = auditSrc || msg || ''; ui.etSaid = etSettle(); save(); ui.flash = [msg, ui.etSaid].filter(Boolean).join(' · '); ui.sheet = null; render(); mvRun(); }
