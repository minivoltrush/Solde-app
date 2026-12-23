/* Sauvegardes hors du téléphone : le format, le code et le tri des copies (android/…/Sauvegarde.java), sur la JVM par test/sauvegarde/Banc.java.
   node test/sauvegarde.js : doit finir par « SAUVEGARDE : tout va bien ». Il faut javac et java (sinon le test est sauté). */
'use strict';
const { execFileSync, spawnSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.join(__dirname, '..');
try { execFileSync('javac', ['-version'], { stdio: 'ignore' }); } catch (e) { console.log('SAUVEGARDE : javac absent, test sauté'); process.exit(0); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sauvegarde-'));
execFileSync('javac', ['-encoding', 'UTF-8', '-d', tmp, path.join(ROOT, 'android/app/src/main/java/io/github/minivoltrush/solde/Sauvegarde.java'), path.join(__dirname, 'sauvegarde/Banc.java')], { stdio: 'inherit' });
const r = spawnSync('java', ['-Dstdout.encoding=UTF-8', '-Dfile.encoding=UTF-8', '-cp', tmp, 'io.github.minivoltrush.solde.Banc', path.join(tmp, 'copies')], { stdio: 'inherit' });
fs.rmSync(tmp, { recursive: true, force: true }); process.exit(r.status || 0);
