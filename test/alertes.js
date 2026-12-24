/* Alertes de cours : la règle du téléphone (android/…/Alertes.java, sur la JVM par test/alertes/Banc.java) et celle de l'app (E.alertHits,
   src/calc/ligne.js), qui annonce combien de fois une alerte aurait sonné, disent la même chose ; « une seule fois » ne sonne qu'une fois.
   node test/alertes.js : doit finir par « ALERTES : tout va bien ». Il faut javac et java (sinon le test est sauté). */
'use strict';
const { execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.join(__dirname, '..'), E = require('../src/calc/engine.js');
try { execFileSync('javac', ['-version'], { stdio: 'ignore' }); } catch (e) { console.log('ALERTES : javac absent, test sauté'); process.exit(0); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'alertes-')); let bad = 0, n = 0;
const ok = (a, b, m) => { n++; if (a === b) return; bad++; if (bad < 9) console.log('ÉCHEC : ' + m + ' : ' + a + ' au lieu de ' + b); };
/* hasard rejouable */
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const C = [];
for (let k = 0; k < 400; k++) {
  let v = 5 + rnd() * 200; const c = Array.from({ length: 2 + Math.floor(rnd() * 60) }, () => Math.round((v = Math.max(1, v * (1 + (rnd() - .5) * .08))) * 100) / 100);
  C.push({ side: k % 2 ? 'above' : 'below', v: k % 5 ? Math.round(c[Math.floor(rnd() * c.length)] * (1 + (rnd() - .5) * .06) * 100) / 100 : c[Math.floor(rnd() * c.length)], once: k % 3 === 0, c });
}
C.push({ side: 'below', v: 5, once: false, c: [6, 5, 5, 4, 5.01, 5, 6] }, { side: 'above', v: 5, once: true, c: [4, 5, 4, 5] }, { side: 'above', v: 5, once: false, c: [9, 9, 9] });
try {
  execFileSync('javac', ['-encoding', 'UTF-8', '-d', tmp, path.join(ROOT, 'android/app/src/main/java/io/github/minivoltrush/solde/Alertes.java'), path.join(__dirname, 'alertes/Banc.java')], { stdio: ['ignore', 'ignore', 'inherit'] });
  const past = x => x.side === 'above' ? x.c[0] >= x.v : x.c[0] <= x.v;
  const R = execFileSync('java', ['-cp', tmp, 'io.github.minivoltrush.solde.Banc'], { input: C.map(x => [x.side, x.v, x.once ? 1 : 0, past(x) ? 1 : 0].concat(x.c).join(' ')).join('\n') + '\n', stdio: ['pipe', 'pipe', 'ignore'] }).toString().trim().split('\n');
  C.forEach((x, k) => { const L = E.alertHits({ d: x.c.map((_, i) => 20000 + i), c: x.c }, 20100, x.v, x.side).map(i => i - 20000); ok(R[k], (x.once ? L.slice(0, 1) : L).join(',') || '-', `alerte ${k} (${x.side} ${x.v}${x.once ? ', une fois' : ''})`); });
  ok(R.slice(-3).join(' | '), '1,5 | 1 | -', 'cas choisis');
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
console.log(bad ? `ALERTES : ${bad} échecs sur ${n}` : `ALERTES : tout va bien (${n} contrôles)`); process.exit(bad ? 1 : 0);
