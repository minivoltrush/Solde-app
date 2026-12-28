/* Accès à Internet : la règle du téléphone (Acces.java, sur la JVM par test/acces/Banc.java) et celle de la page (socle/acces.js) disent la même
   chose : mêmes services, mêmes adresses, mêmes réponses. Et le barrage est unique : aucune connexion du code Android ne s'ouvre ailleurs.
   node test/acces.js : doit finir par « ACCÈS : tout va bien ». Il faut javac et java (sinon la partie Java est sautée). */
'use strict';
const { execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.join(__dirname, '..'), J = path.join(ROOT, 'android/app/src/main/java/io/github/minivoltrush/solde'); let bad = 0, n = 0;
const ok = (a, b, m) => { n++; if (a === b) return; bad++; if (bad < 9) console.log('ÉCHEC : ' + m + ' : ' + a + ' au lieu de ' + b); };
/* la page, sur un faux pont qui rend l'état donné */
const src = fs.readFileSync(path.join(ROOT, 'src/ui/socle/acces.js'), 'utf8');
const page = (etat, canal) => new Function('BR', 'S', 'demo', src + '\nreturn { ids: NET_IDS, url: NET_URL, ok: netOk, of: netOf, can: netUrl, off: PL_OFF };')({ netState: () => JSON.stringify({ set: true, etat }), canal: () => canal || '' }, null, false);
const P0 = page(''), ETATS = ['', 'tout', 'attend', 'tout,cours', 'cours', 'cours,change,maj', 'logos,claude,zebra', 'inconnu', P0.ids.join()];
const URLS = ['https://query1.finance.yahoo.com/v8/finance/chart/X', 'https://query2.finance.yahoo.com/a', 'https://api.frankfurter.dev/v1/latest', 'https://api.openfigi.com/v3/mapping', 'https://api.github.com/repos/minivoltrush/Solde-app/releases/latest', 'https://bdm.insee.fr/series/x', 'https://api.anthropic.com/v1/messages',
  'https://api.github.com/repos/autre/depot', 'https://example.com/', 'http://query1.finance.yahoo.com/', 'https://query1.finance.yahoo.com.example.com/', 'https://api.github.com/user'];
ok(P0.of(URLS[7]), undefined, 'un autre dépôt n\'est pas permis'); ok(P0.of(URLS[10]), undefined, 'une adresse qui imite Yahoo n\'est pas permise');
P0.ids.forEach(s => { ok(page('tout').ok(s), false, 'tout coupé : ' + s); ok(page('attend').ok(s), false, 'avant le choix : ' + s); ok(P0.ok(s), true, 'sans choix : ' + s); ok(page(s).ok(s), false, 'coupé seul : ' + s); });
/* la copie du Play Store : ni recherche de versions, ni collections ; la page et le téléphone refusent les mêmes services */
P0.ids.forEach(s => ok(page('', 'play').ok(s), !P0.off.includes(s), 'Play Store : ' + s)); ok(page('tout', 'play').ok('cours'), false, 'Play Store, tout coupé');
ok((fs.readFileSync(path.join(J, 'Acces.java'), 'utf8').match(/HORS_PLAY = Arrays\.asList\(([^)]*)\)/) || [])[1].replace(/[" ]/g, ''), P0.off.join(), 'mêmes services hors du Play Store');
ok(/static boolean ok\([^)]*\) \{ return !\(BuildConfig\.PLAY && Acces\.HORS_PLAY\.contains\(service\)\) && Acces\.permis\(/.test(fs.readFileSync(path.join(J, 'Net.java'), 'utf8')), true, 'refusés par le téléphone aussi');
/* le barrage unique : une connexion s'ouvre dans Net.java, sinon dans le client de la banque, dont le seul appel est gardé */
const files = fs.readdirSync(J).filter(f => f.endsWith('.java')), read = f => fs.readFileSync(path.join(J, f), 'utf8');
ok(files.filter(f => /openConnection\(|new Socket\(|openStream\(|DownloadManager/.test(read(f))).join(), 'EnableBanking.java,Net.java', 'fichiers qui ouvrent une connexion');
ok(files.filter(f => f !== 'EnableBanking.java' && /EnableBanking\.(call|appel|http)\w*\(/.test(read(f))).join(), 'MainActivity.java', 'qui appelle la banque');
ok(/if \(!Net\.ok\(MainActivity\.this, "banque"\)\)/.test(read('MainActivity.java')), true, 'appel de la banque gardé');
ok(files.filter(f => /\.loadUrl\(\s*(?!"file:)/.test(read(f))).join(), 'MainActivity.java,ZebraActivity.java', 'pages d\'Internet ouvertes dans l\'app (ZebraDex, en arrière-plan ou à l\'écran)');
ok(/void zbRefresh\(\) \{[\s\S]{0,400}?!Net\.ok\(MainActivity\.this, "zebra"\)/.test(read('MainActivity.java')) && /onCreate[\s\S]{0,300}?Net\.ok\(this, "zebra"\)/.test(read('ZebraActivity.java')), true, 'ZebraDex gardé');
ok(/setBlockNetworkLoads\(true\)/.test(read('MainActivity.java')), true, 'la page principale ne charge rien d\'Internet');
let java = true; try { execFileSync('javac', ['-version'], { stdio: 'ignore' }); } catch (e) { java = false; console.log('ACCÈS : javac absent, partie Java sautée'); }
if (java) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'acces-'));
  try {
    execFileSync('javac', ['-encoding', 'UTF-8', '-d', tmp, path.join(J, 'Acces.java'), path.join(__dirname, 'acces/Banc.java')], { stdio: ['ignore', 'ignore', 'inherit'] });
    const Q = [['l']]; ETATS.forEach(e => P0.ids.concat('autre').forEach(s => Q.push(['p', e, s]))); URLS.forEach(u => Q.push(['a', u])); Q.push(['e', 'tout,rien,cours'], ['e', 'attend'], ['e', '']);
    const R = execFileSync('java', ['-cp', tmp, 'io.github.minivoltrush.solde.Banc'], { input: Q.map(q => q.join('\t')).join('\n') + '\n', stdio: ['pipe', 'pipe', 'ignore'] }).toString().split('\n'); let k = 0;
    ok(R[k++], P0.ids.join() + ' ' + P0.url.map(x => x.join('=')).join(' '), 'mêmes services et mêmes adresses');
    ETATS.forEach(e => { const p = page(e); P0.ids.forEach(s => ok(R[k++], p.ok(s) ? '1' : '0', `état « ${e} », ${s}`)); ok(R[k++], '0', 'service inconnu'); });
    URLS.forEach(u => ok(R[k++], String(P0.of(u) || null), u));
    ok(R.slice(k, k + 3).join('|'), 'tout,cours|attend|', 'état nettoyé');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
console.log(bad ? `ACCÈS : ${bad} échecs sur ${n}` : `ACCÈS : tout va bien (${n} contrôles)`); process.exit(bad ? 1 : 0);
