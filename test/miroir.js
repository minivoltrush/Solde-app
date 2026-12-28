/* Miroir PC : le vrai serveur du téléphone (android/…/Miroir.java) lancé sur la JVM par test/miroir/Banc.java,
   et ce test dans le rôle du PC (relève, et depuis la 4.2.11 envoi des données du PC), avec le protocole que suit la coquille PC (Solde-desktop, electron/miroir.js).
   node test/miroir.js : doit finir par « MIROIR : tout va bien ». Il faut javac et java (sinon le test est sauté). */
'use strict';
const { spawn, execFileSync } = require('child_process');
const crypto = require('crypto'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), readline = require('readline');

const ROOT = path.join(__dirname, '..'), PORT = 28765 + 7, /* sous la plage des ports éphémères : une connexion sortante ne peut pas l'avoir pris */ ATTENTE = 1500, APPAIRAGE = 4000;
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (c) return; fails++; console.log('ÉCHEC : ' + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const hmac = (k, m) => crypto.createHmac('sha256', k).update(m).digest();

try { execFileSync('javac', ['-version'], { stdio: 'ignore' }); } catch (e) { console.log('MIROIR : javac absent, test sauté'); process.exit(0); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'miroir-'));
execFileSync('javac', ['-encoding', 'UTF-8', '-d', tmp, path.join(ROOT, 'android/app/src/main/java/io/github/minivoltrush/solde/Miroir.java'), path.join(__dirname, 'miroir/Banc.java')], { stdio: ['ignore', 'ignore', 'inherit'] });

/* le téléphone : une commande, une ligne en réponse */
const java = spawn('java', ['-cp', tmp, 'io.github.minivoltrush.solde.Banc', String(PORT), String(ATTENTE), String(APPAIRAGE)], { stdio: ['pipe', 'pipe', 'inherit'] });
const lines = readline.createInterface({ input: java.stdout }), waiting = [];
lines.on('line', l => { const w = waiting.shift(); if (w) w(l); });
const tel = cmd => new Promise(r => { waiting.push(r); java.stdin.write(cmd + '\n'); });
const etat = async cmd => JSON.parse(await tel(cmd));

/* le PC */
function req(method, p, body, timeout = 8000) {
  return new Promise(resolve => {
    const r = http.request({ host: '127.0.0.1', port: PORT, method, path: p, agent: false, timeout, headers: body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {} }, res => {
      const b = []; res.on('data', d => b.push(d)); res.on('end', () => resolve({ code: res.statusCode, body: Buffer.concat(b).toString('utf8') }));
    });
    r.on('timeout', () => r.destroy(new Error('délai')));
    r.on('error', e => resolve({ code: 0, err: e.code || e.message }));
    if (body) r.write(body); r.end();
  });
}
async function pair(code, abime) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pk = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  const h = hmac(Buffer.from(code), 'solde-appairer-pc|' + pk).toString('hex');
  const r = await req('POST', '/solde/appairer', JSON.stringify({ v: 1, pk, h: abime ? h.replace(/^./, c => c === '0' ? '1' : '0') : h }));
  if (r.code !== 200) return { code: r.code, e: r.body ? JSON.parse(r.body).e : r.err };
  const o = JSON.parse(r.body);
  const preuve = crypto.timingSafeEqual(Buffer.from(o.h, 'hex'), hmac(Buffer.from(code), 'solde-appairer-tel|' + pk + '|' + o.pk));
  const lui = crypto.createPublicKey({ key: Buffer.from(o.pk, 'base64'), format: 'der', type: 'spki' });
  return { code: 200, preuve, key: hmac(crypto.diffieHellman({ privateKey, publicKey: lui }), 'solde-miroir-cle|' + pk + '|' + o.pk) };
}
async function donnees(key, v, w, opt = {}) {
  const nn = crypto.randomBytes(16).toString('hex'), m = hmac(hmac(key, 'mac'), `donnees|${v}|${nn}|${w}`).toString('hex');
  const r = await req('GET', `/solde/donnees?v=${v}&n=${nn}&w=${w}&m=${opt.m || m}`, null, opt.timeout);
  if (r.code !== 200) return r;
  const o = JSON.parse(r.body), buf = Buffer.from(o.d, 'base64');
  if (opt.abime) buf[3] ^= 1;
  try {
    const dec = crypto.createDecipheriv('aes-256-gcm', hmac(key, 'chiffre'), Buffer.from(o.iv, 'hex'));
    dec.setAAD(Buffer.from(`donnees|${o.v}|${nn}|${o.t}`)); dec.setAuthTag(buf.subarray(buf.length - 16));
    return { code: 200, v: o.v, t: o.t, json: Buffer.concat([dec.update(buf.subarray(0, buf.length - 16)), dec.final()]).toString('utf8') };
  } catch (e) { return { code: 200, refus: true }; }
}
const envoyer = obj => tel('data ' + Buffer.from(JSON.stringify(obj)).toString('base64'));
/* le PC envoie ses données (protocole 2, POST /solde/envoi) */
function corpsEnvoi(key, json, opt = {}) {
  const nn = opt.n || crypto.randomBytes(16).toString('hex'), t = opt.t || 1765900000000, iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', hmac(key, 'chiffre-envoi'), iv); c.setAAD(Buffer.from(`envoi|${nn}|${t}`));
  const d = Buffer.concat([c.update(Buffer.from(json, 'utf8')), c.final(), c.getAuthTag()]);
  if (opt.abime) d[5] ^= 1;
  return JSON.stringify({ v: 2, n: nn, t: opt.autreT || t, iv: iv.toString('hex'), d: d.toString('base64') });
}
const recu = async () => { const b = Buffer.from(await tel('take'), 'base64').toString('utf8'); return b ? JSON.parse(b) : null; };
async function joignable() { for (let k = 0; k < 50; k++) { const r = await req('POST', '/x', '{}', 500); if (r.code) return true; await sleep(100); } return false; }

(async () => {
  try {
    /* réseau local seulement */
    for (const [ip, v] of [['192.168.42.129', true], ['10.0.0.2', true], ['172.20.1.1', true], ['127.0.0.1', true], ['fe80::1', true], ['fd12::1', true], ['100.64.1.1', false], ['8.8.8.8', false], ['2001:db8::1', false], ['172.32.0.1', false]])
      ok(await tel('local ' + ip) === String(v), 'adresse ' + ip + ' : locale ' + v);

    /* arrêté : rien n'écoute */
    ok((await req('POST', '/solde/appairer', '{}', 800)).code === 0, 'serveur arrêté : connexion refusée');
    await tel('start'); ok(await joignable(), 'serveur démarré');
    ok((await req('GET', '/autre')).code === 404, 'autre chemin : 404');

    /* appairage fermé, puis code faux, puis 5 essais */
    ok((await pair('123456')).code === 409, 'appairage fermé : 409');
    let s = await etat('pair'); ok(/^\d{6}$/.test(s.code) && s.left > 0 && !s.paired && await tel('ouvert') === 'true', 'code à 6 chiffres, délai, pas encore appairé');
    const faux = s.code === '000000' ? '111111' : '000000';
    let r = await pair(faux); ok(r.code === 403 && r.e === 'code', 'code faux : 403 code');
    r = await pair(s.code, true); ok(r.code === 403, 'HMAC abîmé : 403');
    for (let k = 0; k < 3; k++) await pair(faux);
    r = await pair(s.code); ok(r.code === 409, 'après 5 essais : appairage fermé (' + r.code + ')');
    ok((await etat('state')).code === '' && await tel('ouvert') === 'false', 'code effacé après 5 essais');

    /* appairage réussi : même clé des deux côtés, jamais transmise ; code à usage unique */
    s = await etat('pair');
    r = await pair(s.code); ok(r.code === 200 && r.preuve, 'appairage : 200 et preuve du téléphone');
    const k1 = r.key; ok(await tel('key') === k1.toString('hex'), 'même clé des deux côtés');
    ok((await pair(s.code)).code === 409, 'code à usage unique');
    s = await etat('state'); ok(s.paired && s.n === 1 && s.code === '' && await tel('ouvert') === 'false', 'état : appairé, 1 appairage, appairage fermé');
    ok(await tel('appaires') === '1' && s.seen === 0 && !s.wait, 'appairé : l\'app prévenue, le PC pas encore passé');

    /* données : attendues avant le premier envoi de l'app, puis tout de suite */
    ok((await donnees(k1, '', 0)).code === 204, 'pas encore de données : 204');
    const S1 = { app: 'solde', v: 2, banks: [{ name: 'Banque é', balance: 123456 }], note: '€ ✈️ ' + 'x'.repeat(300000) };
    const t0 = Date.now(), att = donnees(k1, '', 1);
    await sleep(300); s = await etat('state');
    ok(s.wait && Math.abs(s.seen - Date.now()) < 1000, 'relève en attente : lien ouvert, PC vu à l\'instant');
    await envoyer(S1);
    r = await att; ok(r.code === 200 && r.json === JSON.stringify(S1) && Date.now() - t0 < ATTENTE, 'attente réveillée par l\'envoi de l\'app, données intactes (300 Ko, accents)');
    const v1 = r.v;
    s = await etat('state'); ok(s.last > 0 && s.pc === '127.0.0.1' && !s.wait && s.seen >= s.last - 5, 'état : dernier envoi, adresse du PC, plus de relève ouverte');
    ok((await donnees(k1, v1, 0)).code === 204, 'rien de neuf : 204 tout de suite (w = 0)');
    let t1 = Date.now(); r = await donnees(k1, v1, 1); ok(r.code === 204 && Date.now() - t1 >= ATTENTE - 100, 'rien de neuf : 204 au bout de l\'attente');
    await envoyer(S1); ok((await donnees(k1, v1, 0)).code === 204, 'mêmes données : pas de nouvelle version');
    const S2 = Object.assign({}, S1, { note: 'deux' });
    await envoyer(S2); r = await donnees(k1, v1, 0); ok(r.code === 200 && r.json === JSON.stringify(S2) && r.v !== v1, 'nouvelles données : nouvelle version');
    ok((await donnees(k1, '', 0, { abime: true })).refus, 'données abîmées : refusées par le PC');

    /* requêtes sans la bonne clé */
    ok((await donnees(crypto.randomBytes(32), '', 0)).code === 403, 'autre clé : 403');
    ok((await donnees(k1, '', 0, { m: '00'.repeat(32) })).code === 403, 'signature fausse : 403');
    ok((await req('GET', '/solde/donnees?v=&n=x&w=0&m=zz')).code === 403, 'requête incomplète : 403');
    s = await etat('state'); ok(s.no > 0 && s.no >= s.seen, 'PC à la mauvaise clé : refus noté');
    await sleep(5); await donnees(k1, '', 0); s = await etat('state'); ok(s.seen > s.no, 'le bon PC repasse : vu après le refus');

    /* le PC envoie ses données : gardées en attente, l'app prévenue, rendues une seule fois */
    const P1 = JSON.stringify({ app: 'solde', v: 2, banks: [{ name: 'Banque du PC é', balance: 98765 }], note: '€ ✈️ ' + 'y'.repeat(400000) });
    const c1 = corpsEnvoi(k1, P1, { t: 1765912345678 });
    r = await req('POST', '/solde/envoi', c1);
    ok(r.code === 200 && JSON.parse(r.body).ok === 1, 'envoi du PC : 200 (' + r.code + ')');
    for (let k = 0; k < 40 && await tel('recus') !== '1'; k++) await sleep(50); /* la réponse part vers le PC avant que l'app soit prévenue */
    ok(await tel('recus') === '1' && (await etat('state')).in === true, 'envoi du PC : l\'app prévenue, données en attente');
    let e1 = await recu();
    ok(e1 && JSON.stringify(e1.s) === P1 && e1.t === 1765912345678 && e1.pc === '127.0.0.1' && Math.abs(e1.at - Date.now()) < 5000, 'envoi du PC : données intactes (400 Ko, accents), heure du PC, adresse');
    ok(await recu() === null && (await etat('state')).in === false, 'envoi du PC : rendu une seule fois');
    r = await req('POST', '/solde/envoi', c1); ok(r.code === 403 && await tel('recus') === '1', 'envoi rejoué : 403');
    ok((await req('POST', '/solde/envoi', corpsEnvoi(crypto.randomBytes(32), P1))).code === 403, 'envoi avec une autre clé : 403');
    ok((await req('POST', '/solde/envoi', corpsEnvoi(k1, P1, { abime: true }))).code === 403, 'envoi abîmé : 403');
    ok((await req('POST', '/solde/envoi', corpsEnvoi(k1, P1, { t: 5, autreT: 6 }))).code === 403, 'heure du PC changée en chemin : 403');
    ok((await req('POST', '/solde/envoi', '{"v":2,"n":"zz","t":1,"iv":"00","d":"AA"}')).code === 403, 'envoi mal formé : 403');
    await tel('max 2000');
    ok((await req('POST', '/solde/envoi', corpsEnvoi(k1, 'x'.repeat(3000)))).code === 413, 'envoi trop gros : 413');
    await tel('max 8388608');
    ok(await recu() === null && await tel('recus') === '1', 'refusés : rien en attente');
    r = await req('POST', '/solde/envoi', corpsEnvoi(k1, '{"a":1}')); await req('POST', '/solde/envoi', corpsEnvoi(k1, '{"a":2}'));
    ok(r.code === 200 && JSON.stringify((await recu()).s) === '{"a":2}', 'deux envois : le dernier attend');
    r = await donnees(k1, '', 0); ok(r.code === 200, 'après les envois : la relève marche toujours');

    /* arrêt pendant une attente : réponse, puis plus rien n'écoute ; reprise */
    const att2 = donnees(k1, r.v, 1); await sleep(200); await tel('stop');
    ok((await att2).code === 204, 'arrêt : l\'attente répond 204');
    ok((await req('POST', '/solde/appairer', '{}', 800)).code === 0, 'arrêté : connexion refusée');
    await tel('start'); ok(await joignable(), 'redémarré');
    ok((await donnees(k1, '', 0)).code === 200, 'après reprise : données toujours là');

    /* nouvel appairage : l'ancienne clé ne sert plus ; oublier */
    s = await etat('pair'); r = await pair(s.code); const k2 = r.key;
    ok(r.code === 200 && !k2.equals(k1), 'nouvel appairage : nouvelle clé');
    ok((await donnees(k1, '', 0)).code === 403 && (await donnees(k2, '', 0)).code === 200, 'ancienne clé refusée, nouvelle acceptée');
    ok((await req('POST', '/solde/envoi', corpsEnvoi(k1, '{"a":3}'))).code === 403 && (await req('POST', '/solde/envoi', corpsEnvoi(k2, '{"a":4}'))).code === 200, 'envoi : ancienne clé refusée, nouvelle acceptée');
    const att3 = donnees(k2, (await donnees(k2, '', 0)).v, 1); await sleep(200); await tel('forget');
    ok((await att3).code === 403, 'oublié pendant une attente : 403');
    ok(await recu() === null, 'oublié : l\'envoi en attente est effacé');
    ok((await req('POST', '/solde/envoi', corpsEnvoi(k2, '{"a":5}'))).code === 403, 'oublié : envoi refusé');
    ok(await tel('key') === 'null' && !(await etat('state')).paired, 'oublié : plus de clé');
    s = await etat('pair'); ok(s.seen === 0 && s.no > 0, 'oublié : passages effacés, l\'ancien PC noté refusé');
    await tel('unpair');

    /* délai d'appairage */
    s = await etat('pair'); await sleep(APPAIRAGE + 300);
    ok((await pair(s.code)).code === 409 && (await etat('state')).code === '', 'code expiré : appairage fermé');

    /* l'échange ECDH tient sur beaucoup de clés (zéros en tête de la clé partagée) */
    let bons = 0;
    for (let k = 0; k < 48; k++) { const e = await etat('pair'); const p = await pair(e.code); if (p.code === 200 && p.preuve && await tel('key') === p.key.toString('hex')) bons++; }
    ok(bons === 48, 'ECDH : 48 appairages sur 48 (' + bons + ')');
  } catch (e) { fails++; console.log('ERREUR : ' + (e && e.stack || e)); }
  java.stdin.end(); java.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(fails ? `MIROIR : ${fails} échec(s) sur ${n}` : `MIROIR : tout va bien (${n} vérifications)`);
  process.exit(fails ? 1 : 0);
})();
