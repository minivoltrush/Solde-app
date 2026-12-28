/* La recherche de l'Aide (calc/recherche.js), sur ses vraies pages : ce que trouvent les mots qu'on tape. Les données de src/ui/aide/ sont lues
   avec des réglages ordinaires, sans puis avec la carte à débit différé. Où mènent les boutons : test/browser.py. */
const fs = require('fs'), path = require('path'), DIR = path.join(__dirname, '..', 'src/ui/aide'), rd = f => fs.readFileSync(path.join(DIR, f), 'utf8');
module.exports = function (E, eq) {
  const src = rd('aide.js'), a = src.indexOf('function rateNow'), z = src.indexOf('/* un texte de l\'Aide ;'); eq('aide : le début du fichier se lit', a > 0 && z > a, true);
  const load = cd => new Function('E', 'cd', `const cdOn = () => cd, SY_ON = false, RB_ON = false, syPre = () => false, T = () => E.toDay('2026-12-24'), fmt = c => (c / 100).toFixed(2), num = x => String(x), colOn = () => false, plOn = () => false,
    PEA_CAP = 15000000, TOUR = [1], ui = {}, A = {}, document = { querySelectorAll: () => [] }, window = { addEventListener() {} };
    ${rd('guides.js').replace(/^\(window\.visualViewport.*$/m, '')}\n${rd('gestes.js')}\n${rd('fonctions.js')}\n${src.slice(a, z)}\nreturn { pages: helpPages(), themes: HELP_TH };`)(E, cd);
  const N = load(false), C = load(true), F = E.finder(N.pages), G = E.finder(C.pages), tops = (f, q, n) => f.find(q, n).map(r => r.p.id);
  /* la première page trouvée */
  const first = (f, L, m) => Object.entries(L).forEach(([q, id]) => eq('aide' + m + ' : « ' + q + ' »', tops(f, q, 1)[0], id));
  first(F, { 'mettre à jour': 'd:maj', 'mise à jour': 'd:maj', maj: 'd:maj', loyer: 'f:month', 'ajouter un loyer': 'd:mois', 'résilier netflix': 'd:arreter', 'livret a': 'a:la', lep: 'a:lep', pea: 'a:pea', PER: 'a:per', retraite: 'a:per', virement: 'f:move', 'comment faire un virement ?': 'f:move',
    'ma paie est en avance': 'd:paie', salaire: 'd:paie', vacances: 'f:trip', 'on me doit de l\'argent': 'f:recv', remboursement: 'f:recv', widget: 'f:notif', notification: 'f:notif', sauvegarde: 'f:data', 'changer de téléphone': 'd:copie', 'découvert': 'f:rav',
    'impôts': 'f:fisc', impot: 'f:fisc', dividende: 'f:bourse', semaine: 'f:pocket', 'masquer mes montants': 'd:cacher', empreinte: 'd:cacher', pdf: 'f:rapport', pc: 'f:pc', ordinateur: 'f:pc', claude: 'f:ai', maison: 'f:biens', voiture: 'f:car', leasing: 'f:car', loa: 'd:voiture', lld: 'f:car', 'comparer un crédit et une location': 'd:voiture', 'crédit immobilier': 'f:biens',
    historique: 'g:hist', 'écart': 'g:hist', 'mode test': 'f:demo', 'cash flow': 'f:flux', patrimoine: 'f:patri', envie: 'f:poche', poche: 'f:poche', 'courses': 'd:jour', 'reste à vivre': 'f:rav', 'carte bleue différée': 'd:differe', 'ajouter un livret': 'd:livret' }, '');
  first(G, { retrait: 'd:retrait', 'espèces': 'd:retrait', liquide: 'd:retrait', achat: 'd:achat', 'noter un achat': 'd:achat', 'supprimer un achat': 'd:corriger', 'mise à jour': 'd:cocher', 'montant débité': 'd:debite', 'chèque': 'd:cheque', carte: 'f:carte' }, ' (carte)');
  /* en tapant : dès deux lettres, et malgré une faute */
  eq('aide : le début d\'un mot suffit', ['ab', 'abo', 'abonn'].every(q => tops(F, q, 3).includes('f:abos')) && tops(F, 'vir', 1)[0] === 'f:move', true);
  eq('aide : une faute de frappe', [['virment', 'f:move'], ['abonement', 'f:abos'], ['notifcation', 'f:notif'], ['patrimione', 'f:patri'], ['sauvgarde', 'f:data']].filter(([q, id]) => tops(F, q, 3).indexOf(id) < 0).join(), '');
  eq('aide : retrait n\'est pas retraite', tops(F, 'retrait', 12).includes('a:per'), false);
  eq('aide : rien d\'inventé', ['xyzzy', 'qqqq', '', '  ', '?!'].map(q => F.find(q, 5).length).join(), '0,0,0,0,0');
  eq('aide : au plus n pages, jamais deux fois la même', (R => R.length <= 6 && new Set(R).size === R.length)(tops(F, 'argent', 6)), true);
  /* la phrase qui répond, le paragraphe où elle est, et les mots montrés */
  { const r = F.find('annulée puis rendue', 1)[0], b = r.p.p[r.at]; eq('aide : la réponse et son paragraphe', r.p.id + ' ' + (Array.isArray(b) ? b[0] : ''), 'f:month Annulée, puis rendue'); }
  eq('aide : pas d\'extrait quand le titre répond', (r => r.p.id + r.cut + r.at)(F.find('patrimoine', 1)[0]), 'f:patri-1');
  eq('aide : l\'extrait montre le mot', F.find('dividende', 5).filter(r => r.cut).every(r => { const m = E.findMarks(r.cut, 'dividende')[0]; return m && m[1] <= 75; }), true);
  eq('aide : les mots montrés', E.findMarks('Des virements, un Virement et des vis', 'virement').map(([i, j]) => 'Des virements, un Virement et des vis'.slice(i, j)).join(), 'virements,Virement');
  /* les données : une page se cherche, se range et mène à d'autres */
  const all = new Map(N.pages.concat(C.pages).map(p => [p.id, p])), TH = new Set(N.themes.map(t => t[0])), bad = f => [...all.values()].filter(p => !f(p)).map(p => p.id).join();
  eq('aide : aucune page en double', [N, C].map(x => x.pages.length - new Set(x.pages.map(p => p.id)).size).join(), '0,0');
  eq('aide : titre, sous-titre court, thème, mots à chercher', bad(p => p.t && p.t.length <= 48 && p.s && p.s.length <= 60 && TH.has(p.th) && p.kw), '');
  eq('aide : « voir aussi » mène à une page', bad(p => (p.see || []).every(id => all.has(id) && id !== p.id)), '');
  eq('aide : étapes courtes, paragraphes titrés courts', bad(p => (p.e || []).every(x => x.length <= 130) && (p.p || []).every(x => !Array.isArray(x) || (x.length === 2 && x[0].length <= 42 && /^[«‹A-ZÀ-Ý]/.test(x[1])))), '');
  eq('aide : images et vidéos rangées dans src/aide/', bad(p => (p.img || []).concat(p.vid ? [p.vid] : []).every(x => x.src && (x.alt || x.l) && fs.existsSync(path.join(__dirname, '..', 'src/aide', x.src)))), '');
  eq('aide : une dizaine de gestes au plus sous la recherche', [N, C].map(x => x.pages.filter(p => p.top).length).every(n => n >= 6 && n <= 10), true);
};
