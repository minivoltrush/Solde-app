/* Synchro bancaire : le vrai client du téléphone (android/…/EnableBanking.java) lancé sur la JVM par test/enable-banking/Banc.java,
   face à un faux serveur Enable Banking local. Vérifie la lecture des clés .pem (PKCS#8 et PKCS#1), le jeton JWT RS256 (en-tête, contenu,
   signature vérifiée avec la clé publique), la liste des chemins permis (aucun paiement) et l'envoi des requêtes signées.
   node test/enable-banking.js : doit finir par « ENABLE BANKING : tout va bien ». Il faut javac, java et openssl (sinon le test est sauté).
   Clés générées pour le test, jamais gardées. */
'use strict';
const { spawn, execFileSync } = require('child_process');
const crypto = require('crypto'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), readline = require('readline');

const ROOT = path.join(__dirname, '..');
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (c) return; fails++; console.log('ÉCHEC : ' + m); };
const b64 = s => Buffer.from(s, 'utf8').toString('base64'), un = s => Buffer.from(s, 'base64').toString('utf8');

for (const c of [['javac', '-version'], ['openssl', 'version']]) try { execFileSync(c[0], [c[1]], { stdio: 'ignore' }); } catch (e) { console.log('ENABLE BANKING : ' + c[0] + ' absent, test sauté'); process.exit(0); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eb-'));
execFileSync('javac', ['-encoding', 'UTF-8', '-d', tmp, path.join(ROOT, 'android/app/src/main/java/io/github/minivoltrush/solde/EnableBanking.java'), path.join(__dirname, 'enable-banking/Banc.java')], { stdio: ['ignore', 'ignore', 'inherit'] });
const k8 = path.join(tmp, 'k8.pem'), k1 = path.join(tmp, 'k1.pem'), pub = path.join(tmp, 'pub.pem');
execFileSync('openssl', ['genpkey', '-algorithm', 'RSA', '-pkeyopt', 'rsa_keygen_bits:2048', '-out', k8], { stdio: 'ignore' });
execFileSync('openssl', ['pkey', '-in', k8, '-traditional', '-out', k1], { stdio: 'ignore' });
execFileSync('openssl', ['pkey', '-in', k8, '-pubout', '-out', pub], { stdio: 'ignore' });

const java = spawn('java', ['-cp', tmp, 'io.github.minivoltrush.solde.Banc'], { stdio: ['pipe', 'pipe', 'inherit'] });
const lines = readline.createInterface({ input: java.stdout }), waiting = [];
lines.on('line', l => { const w = waiting.shift(); if (w) w(l); });
const tel = cmd => new Promise(r => { waiting.push(r); java.stdin.write(cmd + '\n'); });

const APP = '0a1b2c3d-4e5f-4a6b-8c9d-0e1f2a3b4c5d';
const seen = [];
const srv = http.createServer((req, res) => {
  const b = []; req.on('data', x => b.push(x)); req.on('end', () => {
    seen.push({ method: req.method, url: req.url, auth: req.headers.authorization || '', type: req.headers['content-type'] || '', body: Buffer.concat(b).toString('utf8') });
    if (req.url === '/accounts/acc-123456/balances') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ balances: [{ balance_type: 'CLBD', balance_amount: { amount: '6500.00', currency: 'EUR' } }] })); }
    if (req.url === '/sessions') { res.writeHead(200); return res.end(JSON.stringify({ session_id: 'ses-1', accounts: [] })); }
    res.writeHead(422); res.end('{"message":"Erreur fictive"}');
  });
});

(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  /* clés */
  ok(await tel('key ' + k8) === 'ok', 'clé PKCS#8 lue');
  ok(await tel('key ' + k1) === 'ok', 'clé PKCS#1 lue');
  ok(fs.readFileSync(k1, 'utf8').includes('BEGIN RSA PRIVATE KEY'), 'la clé PKCS#1 du test est bien au format PKCS#1');
  ok(/^erreur /.test(await tel('keytext ' + b64('-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----'))), 'clé abîmée refusée');
  ok(/^erreur /.test(await tel('keytext ' + b64('pas une clé'))), 'texte quelconque refusé');
  /* identifiant de l'application */
  ok(await tel('appid ' + b64(APP)) === 'true', 'identifiant accepté');
  for (const bad of ['', 'a"b', 'x'.repeat(90), '../../x', 'abc def']) ok(await tel('appid ' + b64(bad)) === 'false', 'identifiant refusé : ' + JSON.stringify(bad));
  /* jeton */
  const now = 1797000000, jwt = await tel('jwt ' + k8 + ' ' + APP + ' ' + now), [h, p, s] = jwt.split('.');
  const H = JSON.parse(Buffer.from(h, 'base64url').toString()), P = JSON.parse(Buffer.from(p, 'base64url').toString());
  ok(H.alg === 'RS256' && H.typ === 'JWT' && H.kid === APP, 'en-tête du jeton');
  ok(P.iss === 'enablebanking.com' && P.aud === 'api.enablebanking.com' && P.iat === now && P.exp === now + 3600, 'contenu du jeton');
  ok(crypto.verify('sha256', Buffer.from(h + '.' + p), fs.readFileSync(pub, 'utf8'), Buffer.from(s, 'base64url')), 'signature du jeton vérifiée');
  const jwt1 = await tel('jwt ' + k1 + ' ' + APP + ' ' + now);
  ok(jwt1 === jwt, 'même jeton avec la clé PKCS#1 (RSA PKCS#1 v1.5 est déterministe)');
  /* chemins */
  const allow = [['GET', '/application'], ['GET', '/aspsps?country=FR&psu_type=personal'], ['POST', '/auth'], ['POST', '/sessions'], ['GET', '/sessions/ses-1234567'], ['DELETE', '/sessions/ses-1234567'],
    ['GET', '/accounts/acc-123456/balances'], ['GET', '/accounts/acc-123456/details'], ['GET', '/accounts/acc-123456/transactions?date_from=2026-09-21&continuation_key=abc%3D']];
  for (const [m, u] of allow) ok(await tel('allowed ' + m + ' ' + b64(u)) === 'true', 'chemin permis : ' + m + ' ' + u);
  const deny = [['POST', '/payments'], ['GET', '/payments/p1'], ['GET', '/accounts/../application'], ['POST', '/application'], ['GET', 'https://ailleurs.example/x'], ['GET', '/aspsps?x=<script>'], ['GET', '//ailleurs.example/aspsps'], ['PUT', '/auth'], ['GET', '/accounts/acc-123456/transactions/extra']];
  for (const [m, u] of deny) ok(await tel('allowed ' + m + ' ' + b64(u)) === 'false', 'chemin refusé : ' + m + ' ' + u);
  /* requêtes signées vers le faux serveur */
  ok(await tel('base http://127.0.0.1:' + port) === 'ok', 'serveur local');
  const r1 = (await tel(['call', k8, APP, 'GET', b64('/accounts/acc-123456/balances')].join(' '))).split(' ');
  ok(r1[0] === '200' && JSON.parse(un(r1[1])).balances[0].balance_amount.amount === '6500.00', 'GET soldes : réponse rendue');
  ok(seen[0] && seen[0].method === 'GET' && /^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(seen[0].auth), 'GET soldes : jeton envoyé');
  const tok = seen[0].auth.slice(7).split('.');
  ok(crypto.verify('sha256', Buffer.from(tok[0] + '.' + tok[1]), fs.readFileSync(pub, 'utf8'), Buffer.from(tok[2], 'base64url')), 'jeton reçu vérifié');
  const body = JSON.stringify({ code: 'c0de' }), r2 = (await tel(['call', k8, APP, 'POST', b64('/sessions'), b64(body)].join(' '))).split(' ');
  ok(r2[0] === '200' && seen[1].body === body && /json/.test(seen[1].type), 'POST session : corps JSON envoyé');
  const r3 = (await tel(['call', k8, APP, 'GET', b64('/application')].join(' '))).split(' ');
  ok(r3[0] === '422' && /fictive/.test(un(r3[1])), 'erreur rendue avec son texte');
  const before = seen.length, r4 = await tel(['call', k8, APP, 'POST', b64('/payments'), b64('{}')].join(' '));
  ok(/^erreur /.test(r4) && /chemin refusé/.test(un(r4.split(' ')[1])) && seen.length === before, 'paiement refusé avant tout envoi');
  java.stdin.end(); srv.close(); fs.rmSync(tmp, { recursive: true, force: true });
  console.log(n + ' vérifications');
  console.log(fails ? 'ENABLE BANKING : ' + fails + ' échec(s)' : 'ENABLE BANKING : tout va bien');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ENABLE BANKING : erreur', e); process.exit(1); });
