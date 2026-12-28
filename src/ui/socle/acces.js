/* Socle · accès à Internet : ce que l'app a le droit de contacter. La décision est tenue par Android (Acces.java, Net.java : mêmes services,
   mêmes adresses, à changer ensemble) ; ici, on la lit pour ne rien demander en vain et pour le dire à l'écran.
   Dépend de : BR.netState, BR.netSet (sinon localStorage, dans un navigateur) ; qtSyms, isUnlisted, CL_KEY (bourse/).
   Règle : le choix appartient au téléphone, jamais à S (une sauvegarde ou le PC ne rouvre rien). Sans choix et avec des données (app d'avant
   la 4.4.4) : tout est permis. Première installation : « attend », rien ne part avant le choix. */
const NET_KEY = 'solde.net', NET_IDS = ['cours', 'change', 'maj', 'insee', 'logos', 'claude', 'zebra', 'banque', 'drive', 'copie'];
/* à garder comme ADRESSES d'Acces.java */
const NET_URL = [['https://query1.finance.yahoo.com/', 'cours'], ['https://query2.finance.yahoo.com/', 'cours'], ['https://api.frankfurter.dev/', 'change'], ['https://api.openfigi.com/', 'change'],
  ['https://api.github.com/repos/minivoltrush/', 'maj'], ['https://bdm.insee.fr/', 'insee'], ['https://api.anthropic.com/', 'claude']];
/* « Autoriser ce que j'utilise » : ces accès-là s'ouvrent avec leur option, quand on l'allume */
const NET_LATER = ['logos', 'claude', 'zebra'];
let NET = null;
function netRead() {
  if (NET) return NET; let j = {}; try { j = JSON.parse((BR ? BR.netState && BR.netState() : localStorage.getItem(NET_KEY)) || '{}') || {}; } catch (e) {}
  return NET = { set: !!j.set, at: j.at || 0, vu: j.vu || {}, L: String(j.etat || '').split(',').filter(Boolean) };
}
/* la copie du Play Store (canal « play ») : lui seul la met à jour, et les collections n'y sont pas. Comme HORS_PLAY d'Acces.java */
const PL_OFF = ['maj', 'zebra'], plOn = () => { try { return !!(BR && BR.canal && BR.canal() === 'play'); } catch (e) { return false; } };
const netHas = m => netRead().L.includes(m), netAll = () => netHas('tout'), netAsk = () => netHas('attend');
const netOk = s => !(PL_OFF.includes(s) && plOn()) && !netAll() && !netAsk() && !netHas(s);
const netOf = url => (NET_URL.find(x => String(url).startsWith(x[0])) || [])[1];
const netUrl = url => { const s = netOf(url); return !s || netOk(s); };
function netWrite(L) {
  const etat = [...new Set(L)].join(); try { if (BR) { if (BR.netSet) BR.netSet(etat); } else localStorage.setItem(NET_KEY, JSON.stringify({ set: true, at: Date.now(), etat })); } catch (e) {}
  const vu = netRead().vu; NET = { set: true, at: Date.now(), vu, L: L.slice() };
  if (S && !netAsk()) { netClean(); syncWidgets(); syncNotif(); }
}
/* un accès ouvert ou coupé ; « Tout couper » garde le détail pour le jour où on le lève */
const netPut = (s, on) => netWrite(netRead().L.filter(m => m !== s).concat(on ? [] : [s]));
const netMaster = cut => netWrite(netRead().L.filter(m => m !== 'tout' && m !== 'attend').concat(cut ? ['tout'] : []));
/* première installation : rien n'a encore été choisi ni enregistré */
function netFirst() { if (!S && !demo && !netRead().set && !netRead().L.length) netWrite(['attend']); }
/* l'option d'une fonction et son accès vont ensemble : l'allumer l'autorise, sauf si tout est coupé */
const netJoin = (s, on) => { if (netAll()) return false; if (netOk(s) !== !!on) netPut(s, on); return true; };
/* la Bourse sans cours : ses titres cotés ne se chiffrent plus, et l'app le dit au lieu de compter une partie. Rien d'autre à vérifier ailleurs :
   les cours gardés sont effacés, et un titre sans cours n'est jamais chiffré (lineEur) */
const qtCut = () => !!S && !netOk('cours') && qtSyms().length > 0;
const QT_CUT = 'La Bourse n\'est pas comptée : vous avez coupé l\'accès aux cours.';
function netClean() {
  if (!S || netAsk() || netOk('cours') || !S.invest) return; const C = S.invest.cache || {}, own = new Set(S.invest.holdings.filter(isUnlisted).map(h => h.sym)), gone = Object.keys(C).filter(k => !own.has(k)), had = CL ? Object.keys(CL).length : !!localStorage.getItem(CL_KEY());
  gone.forEach(k => { delete C[k]; }); ui.invError = ''; ui.invOff = false; ui.clFail = []; if (!gone.length && !had) return;
  CL = {}; try { localStorage.removeItem(CL_KEY()); } catch (e) {} ui.pfs = {}; if (gone.length) try { keep(); } catch (e) {}
}
