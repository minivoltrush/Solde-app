package io.github.minivoltrush.solde;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.Closeable;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.SecureRandom;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.X509EncodedKeySpec;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import static java.nio.charset.StandardCharsets.UTF_8;

/* Miroir PC (développement) : tant que Solde est ouverte et déverrouillée (MainActivity), le PC connecté au partage de connexion
   du téléphone (Wi-Fi ou câble USB : le téléphone est sa passerelle) reçoit les données, au format de la sauvegarde.
   Depuis la 4.2.14, le PC appairé garde toujours une relève en attente (ou la retente, de plus en plus espacée) : chaque requête
   authentifiée est notée (vu, attente), et les deux côtés savent s'ils sont reliés.
   En retour, le PC peut envoyer ses données (Envoyer au téléphone) : gardées en mémoire, jamais appliquées ici ; l'app les
   propose (reglages/miroir.js) et ne remplace les siennes qu'une fois acceptées.
   Java pur, sans classe Android : test/miroir.js le lance sur la JVM et joue le PC. Le client PC (Solde-desktop, electron/miroir.js)
   suit le même protocole ; un changement ici se reporte là-bas.
   Protocole 1, port 48765, réseau local seulement (jamais une adresse publique) :
   - POST /solde/appairer {pk, h} : seulement pendant l'appairage (2 min, 5 essais, code à usage unique). Échange ECDH P-256 ;
     chaque côté prouve qu'il connaît le code par un HMAC sur les clés publiques ; la clé du miroir (32 octets) n'est jamais transmise.
   - GET /solde/donnees?v=&n=&w=&m= : v = version déjà reçue, n = nombre aléatoire, w = 1 pour attendre, m = HMAC de la requête.
     200 {v, t, iv, d} : données chiffrées en AES-GCM (authentifiées avec v, n et t) ; 204 : rien de neuf (au bout de 25 s si w = 1) ;
     403 : pas la bonne clé (PC non appairé, ou oublié).
   Protocole 2 (4.2.11), en plus :
   - POST /solde/envoi {v, n, t, iv, d} : n = nombre aléatoire (jamais deux fois), t = heure des données sur le PC,
     d = données du PC en AES-GCM (clé HMAC(clé, "chiffre-envoi"), authentifiées avec "envoi|n|t") ; 8 Mo au plus, un envoi à la fois.
     200 {ok} reçu ; 403 pas la bonne clé, données abîmées ou rejouées ; 413 trop gros ; 409 un envoi déjà en cours. */
final class Miroir {
  static int PORT = 48765;
  static long ATTENTE = 25000, APPAIRAGE = 120000; /* modifiables par les tests */
  static int ENVOI_MAX = 8 << 20;
  interface Hote {
    void cle(byte[] k); /* garder la clé (null : oubliée) */
    default void recu() { } /* le PC a envoyé ses données */
    default void appaire() { } /* un PC vient d'être appairé */
  }

  private final Hote hote;
  private byte[] cle;
  private String json, ver = "", code, pc = "";
  private long quand, codeFin, livre, vu, refus; /* vu : dernière requête authentifiée du PC ; refus : dernière requête d'un PC à la mauvaise clé */
  private int essais, clients, tours, appairages, attente; /* attente : relèves du PC en cours (le lien est ouvert) */
  private boolean marche, recoit;
  private String recu, recuDe = ""; private long recuT, recuQuand; /* données envoyées par le PC, en attente de l'accord */
  private final java.util.ArrayDeque<String> vus = new java.util.ArrayDeque<>(); /* nombres déjà reçus : un envoi ne se rejoue pas */
  private ServerSocket srv;
  private static final SecureRandom ALEA = new SecureRandom();

  Miroir(Hote h, byte[] k) { hote = h; cle = k; }

  /* ---------- côté app ---------- */
  synchronized void donnees(String j) { if (j == null || j.equals(json)) return; json = j; quand = System.currentTimeMillis(); ver = hex(alea(8)); notifyAll(); }
  synchronized void appairer() { code = String.format("%06d", ALEA.nextInt(1000000)); codeFin = System.currentTimeMillis() + APPAIRAGE; essais = 0; }
  synchronized void finAppairage() { code = null; }
  synchronized void oublier() { cle = null; recu = null; vu = refus = 0; hote.cle(null); notifyAll(); }
  /* les données envoyées par le PC, une seule fois : {t (heure sur le PC), at (reçues), pc, s (les données)} ; "" s'il n'y a rien */
  synchronized String prendre() {
    if (recu == null) return "";
    String r = "{\"t\":" + recuT + ",\"at\":" + recuQuand + ",\"pc\":\"" + recuDe + "\",\"s\":" + recu + "}";
    recu = null; return r;
  }
  synchronized boolean apparie() { return cle != null; }
  synchronized boolean ouvert() { if (code != null && System.currentTimeMillis() > codeFin) code = null; return code != null; } /* appairage en cours */
  /* état pour l'écran du téléphone : on (lien actif), run, paired, code et secondes restantes, n (appairages réussis), last (dernier envoi),
     pc (adresse du PC), in (des données du PC attendent), seen (dernière requête du PC), wait (une relève est ouverte), no (PC refusé) */
  synchronized String etat(boolean on) {
    long reste = !ouvert() ? 0 : Math.max(0, (codeFin - System.currentTimeMillis() + 999) / 1000);
    return "{\"on\":" + on + ",\"run\":" + marche + ",\"paired\":" + (cle != null) + ",\"code\":\"" + (code == null ? "" : code) + "\",\"left\":" + reste
      + ",\"n\":" + appairages + ",\"last\":" + livre + ",\"pc\":\"" + pc + "\",\"in\":" + (recu != null)
      + ",\"seen\":" + vu + ",\"wait\":" + (attente > 0) + ",\"no\":" + refus + "}";
  }

  /* ---------- serveur : démarré et arrêté par MainActivity (premier plan, déverrouillée) ---------- */
  synchronized void demarrer() {
    if (marche) return;
    marche = true; final int tour = ++tours;
    Thread t = new Thread(() -> boucle(tour), "miroir"); t.setDaemon(true); t.start();
  }
  synchronized void arreter() { marche = false; tours++; fermer(srv); srv = null; notifyAll(); }
  private void boucle(int tour) {
    ServerSocket s = null;
    for (int k = 0; k < 10 && s == null; k++) {
      try { s = new ServerSocket(); s.setReuseAddress(true); s.bind(new InetSocketAddress(PORT)); }
      catch (IOException e) { fermer(s); s = null; try { Thread.sleep(200); } catch (InterruptedException x) { return; } }
    }
    synchronized (this) { if (s == null || tour != tours) { if (tour == tours) marche = false; fermer(s); return; } srv = s; }
    while (true) {
      final Socket c;
      try { c = s.accept(); } catch (IOException e) { return; }
      synchronized (this) { if (clients >= 6) { fermer(c); continue; } clients++; }
      Thread t = new Thread(() -> { try { traiter(c); } catch (Exception e) { } finally { fermer(c); synchronized (Miroir.this) { clients--; } } }, "miroir-pc");
      t.setDaemon(true); t.start();
    }
  }

  private void traiter(Socket c) throws Exception {
    InetAddress a = c.getInetAddress();
    if (!local(a)) return;
    c.setSoTimeout(5000);
    InputStream in = new BufferedInputStream(c.getInputStream());
    String l = ligne(in); if (l == null) return;
    String[] p = l.split(" ");
    if (p.length < 3) return;
    int len = 0; String h;
    for (int k = 0; (h = ligne(in)) != null && !h.isEmpty(); k++) {
      if (k > 40) return;
      int i = h.indexOf(':');
      if (i > 0 && h.substring(0, i).trim().equalsIgnoreCase("content-length")) try { len = Integer.parseInt(h.substring(i + 1).trim()); } catch (NumberFormatException e) { return; }
    }
    boolean envoi = p[0].equals("POST") && p[1].equals("/solde/envoi");
    if (len < 0 || len > (envoi ? ENVOI_MAX : 4096)) { repondre(c, 413, null); return; }
    if (envoi) { boolean pris; synchronized (this) { pris = recoit; recoit = true; } if (pris) { repondre(c, 409, "{\"e\":\"occupe\"}"); return; } c.setSoTimeout(15000); }
    try { lire(c, a, p, in, len, envoi); } finally { if (envoi) synchronized (this) { recoit = false; } }
  }
  private void lire(Socket c, InetAddress a, String[] p, InputStream in, int len, boolean envoi) throws Exception {
    byte[] corps = new byte[len];
    for (int lu = 0; lu < len; ) { int n = in.read(corps, lu, len - lu); if (n < 0) return; lu += n; }
    if (envoi) reception(c, a, new String(corps, UTF_8));
    else if (p[0].equals("POST") && p[1].equals("/solde/appairer")) appairage(c, new String(corps, UTF_8));
    else if (p[0].equals("GET") && p[1].startsWith("/solde/donnees?")) envoi(c, a, requete(p[1].substring(15)));
    else repondre(c, 404, null);
  }

  private void appairage(Socket c, String corps) throws Exception {
    String pk = champ(corps, "pk"), h = champ(corps, "h"), k;
    synchronized (this) {
      if (code != null && System.currentTimeMillis() > codeFin) code = null;
      if (code == null) k = null;
      else if (pk == null || h == null || !MessageDigest.isEqual(unhex(h), hmac(code.getBytes(UTF_8), "solde-appairer-pc|" + pk))) { if (++essais >= 5) code = null; k = ""; }
      else { k = code; code = null; }
    }
    if (k == null) { repondre(c, 409, "{\"e\":\"ferme\"}"); return; }
    if (k.isEmpty()) { repondre(c, 403, "{\"e\":\"code\"}"); return; }
    KeyPairGenerator g = KeyPairGenerator.getInstance("EC"); g.initialize(new ECGenParameterSpec("secp256r1"));
    KeyPair moi = g.generateKeyPair();
    PublicKey lui = KeyFactory.getInstance("EC").generatePublic(new X509EncodedKeySpec(Base64.getDecoder().decode(pk)));
    KeyAgreement ka = KeyAgreement.getInstance("ECDH"); ka.init(moi.getPrivate()); ka.doPhase(lui, true);
    String mpk = Base64.getEncoder().encodeToString(moi.getPublic().getEncoded());
    byte[] nouvelle = hmac(ka.generateSecret(), "solde-miroir-cle|" + pk + "|" + mpk);
    String preuve = hex(hmac(k.getBytes(UTF_8), "solde-appairer-tel|" + pk + "|" + mpk));
    synchronized (this) { cle = nouvelle; appairages++; vu = refus = 0; hote.cle(nouvelle); notifyAll(); }
    repondre(c, 200, "{\"v\":1,\"pk\":\"" + mpk + "\",\"h\":\"" + preuve + "\"}");
    hote.appaire();
  }

  private void envoi(Socket c, InetAddress a, Map<String, String> q) throws Exception {
    String v = q.get("v"), n = q.get("n"), w = q.get("w"), m = q.get("m"), j = null, jv = null;
    byte[] k; long t = 0; boolean ok;
    synchronized (this) { k = cle; }
    ok = k != null && v != null && n != null && w != null && m != null && v.length() <= 32 && n.length() >= 16 && n.length() <= 64
      && MessageDigest.isEqual(unhex(m), hmac(hmac(k, "mac"), "donnees|" + v + "|" + n + "|" + w));
    if (ok) synchronized (this) {
      long fin = System.currentTimeMillis() + ("1".equals(w) ? ATTENTE : 0);
      vu = System.currentTimeMillis(); pc = a.getHostAddress(); attente++;
      try { while (marche && cle == k && (json == null || ver.equals(v))) { long r = fin - System.currentTimeMillis(); if (r <= 0) break; wait(r); } }
      finally { attente--; if (cle == k) vu = System.currentTimeMillis(); }
      ok = cle == k;
      if (ok && json != null && !ver.equals(v)) { j = json; jv = ver; t = quand; }
    }
    else synchronized (this) { refus = System.currentTimeMillis(); }
    if (!ok) { repondre(c, 403, "{\"e\":\"appairage\"}"); return; }
    if (j == null) { repondre(c, 204, null); return; }
    byte[] iv = alea(12);
    Cipher ci = Cipher.getInstance("AES/GCM/NoPadding");
    ci.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(hmac(k, "chiffre"), "AES"), new GCMParameterSpec(128, iv));
    ci.updateAAD(("donnees|" + jv + "|" + n + "|" + t).getBytes(UTF_8));
    String d = Base64.getEncoder().encodeToString(ci.doFinal(j.getBytes(UTF_8)));
    repondre(c, 200, "{\"v\":\"" + jv + "\",\"t\":" + t + ",\"iv\":\"" + hex(iv) + "\",\"d\":\"" + d + "\"}");
    synchronized (this) { livre = vu = System.currentTimeMillis(); }
  }

  /* données du PC : vérifiées par le chiffrement authentifié, gardées en mémoire, l'app prévenue ; jamais appliquées ici */
  private void reception(Socket c, InetAddress a, String corps) throws Exception {
    String n = champ(corps, "n"), iv = champ(corps, "iv"), d = brut(corps, "d");
    Matcher mt = Pattern.compile("\"t\"\\s*:\\s*(\\d{1,16})").matcher(corps);
    byte[] k; synchronized (this) { k = cle; }
    String j = null;
    if (k != null && n != null && n.length() >= 16 && n.length() <= 64 && n.matches("[0-9a-f]+") && iv != null && d != null && mt.find()) {
      long t = Long.parseLong(mt.group(1)); byte[] v = unhex(iv);
      synchronized (this) { if (vus.contains(n)) v = new byte[0]; }
      if (v.length == 12) try {
        Cipher ci = Cipher.getInstance("AES/GCM/NoPadding");
        ci.init(Cipher.DECRYPT_MODE, new SecretKeySpec(hmac(k, "chiffre-envoi"), "AES"), new GCMParameterSpec(128, v));
        ci.updateAAD(("envoi|" + n + "|" + t).getBytes(UTF_8));
        j = new String(ci.doFinal(Base64.getDecoder().decode(d)), UTF_8);
        synchronized (this) {
          if (cle != k || vus.contains(n)) j = null;
          else { vus.addLast(n); while (vus.size() > 64) vus.removeFirst(); recu = j; recuT = t; recuQuand = vu = System.currentTimeMillis(); recuDe = pc = a.getHostAddress(); }
        }
      } catch (Exception e) { j = null; }
    }
    if (j == null) { synchronized (this) { refus = System.currentTimeMillis(); } repondre(c, 403, "{\"e\":\"appairage\"}"); return; }
    repondre(c, 200, "{\"ok\":1}");
    hote.recu();
  }

  /* ---------- outils ---------- */
  /* réseau local (partage de connexion, câble) ou la machine elle-même : 10/8, 172.16/12, 192.168/16, fe80::/10, fc00::/7, boucle */
  static boolean local(InetAddress a) {
    if (a.isLoopbackAddress() || a.isSiteLocalAddress() || a.isLinkLocalAddress()) return true;
    byte[] b = a.getAddress(); return b.length == 16 && (b[0] & 0xfe) == 0xfc;
  }
  private static String ligne(InputStream in) throws IOException {
    ByteArrayOutputStream b = new ByteArrayOutputStream(); int x;
    while ((x = in.read()) >= 0) { if (x == '\n') break; if (b.size() > 2048) throw new IOException("ligne trop longue"); b.write(x); }
    if (x < 0 && b.size() == 0) return null;
    String s = b.toString("UTF-8"); return s.endsWith("\r") ? s.substring(0, s.length() - 1) : s;
  }
  private static Map<String, String> requete(String s) {
    Map<String, String> q = new HashMap<>();
    for (String kv : s.split("&")) { int i = kv.indexOf('='); if (i > 0) q.put(kv.substring(0, i), kv.substring(i + 1)); }
    return q;
  }
  /* une longue chaîne (les données en base64) : sans limite de taille, sans échappement */
  private static String brut(String json, String k) { Matcher m = Pattern.compile("\"" + k + "\"\\s*:\\s*\"").matcher(json); if (!m.find()) return null; int j = json.indexOf('"', m.end()); return j < 0 ? null : json.substring(m.end(), j); }
  private static String champ(String json, String k) { Matcher m = Pattern.compile("\"" + k + "\"\\s*:\\s*\"([^\"]{1,400})\"").matcher(json); return m.find() ? m.group(1) : null; }
  private static void repondre(Socket c, int code, String corps) throws IOException {
    byte[] b = corps == null ? new byte[0] : corps.getBytes(UTF_8);
    String st = code == 200 ? "OK" : code == 204 ? "No Content" : code == 403 ? "Forbidden" : code == 404 ? "Not Found" : code == 409 ? "Conflict" : "Payload Too Large";
    String h = "HTTP/1.1 " + code + " " + st + "\r\n" + (code == 204 ? "" : "Content-Type: application/json\r\nContent-Length: " + b.length + "\r\n") + "Cache-Control: no-store\r\nConnection: close\r\n\r\n";
    OutputStream o = c.getOutputStream(); o.write(h.getBytes(UTF_8)); o.write(b); o.flush();
  }
  static byte[] hmac(byte[] k, String msg) throws Exception { Mac m = Mac.getInstance("HmacSHA256"); m.init(new SecretKeySpec(k, "HmacSHA256")); return m.doFinal(msg.getBytes(UTF_8)); }
  private static byte[] alea(int n) { byte[] b = new byte[n]; ALEA.nextBytes(b); return b; }
  static String hex(byte[] b) { StringBuilder s = new StringBuilder(); for (byte x : b) s.append(String.format("%02x", x)); return s.toString(); }
  private static byte[] unhex(String s) {
    if (s == null || s.length() % 2 != 0 || s.length() > 128) return new byte[0];
    byte[] b = new byte[s.length() / 2];
    for (int i = 0; i < b.length; i++) { int hi = Character.digit(s.charAt(2 * i), 16), lo = Character.digit(s.charAt(2 * i + 1), 16); if (hi < 0 || lo < 0) return new byte[0]; b[i] = (byte) (hi * 16 + lo); }
    return b;
  }
  private static void fermer(Closeable c) { if (c != null) try { c.close(); } catch (IOException e) { } }
}
