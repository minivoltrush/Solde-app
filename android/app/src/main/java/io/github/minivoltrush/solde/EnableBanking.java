package io.github.minivoltrush.solde;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.spec.PKCS8EncodedKeySpec;
import java.util.Base64;

/* Synchro bancaire (4.3, pré-release) : client minimal d'Enable Banking, sans Android, testé sur la JVM (test/enable-banking.js).
   L'identifiant et la clé privée (.pem) de l'application Enable Banking de l'utilisateur sont gardés chiffrés par MainActivity
   (Keystore), jamais rendus au WebView : seul ce code signe le jeton (JWT RS256, une heure) et n'appelle qu'api.enablebanking.com,
   sur les chemins de PATHS (comptes, soldes, opérations, autorisation ; aucun paiement). */
final class EnableBanking {
  static final String API = "https://api.enablebanking.com";
  static String base = API; // les tests le remplacent par un serveur local
  private static final String ID = "[A-Za-z0-9_-]{6,80}", Q = "(\\?[A-Za-z0-9_=&%.:+-]{0,300})?";
  private static final String[][] PATHS = {
    { "GET", "/application" }, { "GET", "/aspsps" + Q }, { "POST", "/auth" }, { "POST", "/sessions" },
    { "GET", "/sessions/" + ID }, { "DELETE", "/sessions/" + ID },
    { "GET", "/accounts/" + ID + "/(balances|details)" }, { "GET", "/accounts/" + ID + "/transactions" + Q } };

  static boolean allowed(String method, String path) {
    if (method == null || path == null || path.contains("..")) return false;
    for (String[] p : PATHS) if (p[0].equals(method) && path.matches(p[1])) return true;
    return false;
  }
  static boolean appIdOk(String id) { return id != null && id.matches(ID); }

  /** Clé privée RSA d'un fichier .pem : PKCS#8 (« PRIVATE KEY ») ou PKCS#1 (« RSA PRIVATE KEY »), enveloppée alors en PKCS#8. */
  static PrivateKey key(String pem) throws GeneralSecurityException {
    if (pem == null) throw new GeneralSecurityException("clé absente");
    boolean pkcs1 = pem.contains("BEGIN RSA PRIVATE KEY");
    byte[] der;
    try { der = Base64.getMimeDecoder().decode(pem.replaceAll("-----(BEGIN|END)[A-Z ]+-----", "").replaceAll("\\s", "")); }
    catch (IllegalArgumentException e) { throw new GeneralSecurityException("clé illisible"); }
    if (der.length < 64) throw new GeneralSecurityException("clé illisible");
    if (pkcs1) der = wrap(der);
    return KeyFactory.getInstance("RSA").generatePrivate(new PKCS8EncodedKeySpec(der));
  }
  /* PrivateKeyInfo ::= SEQUENCE { INTEGER 0, SEQUENCE { rsaEncryption, NULL }, OCTET STRING { clé PKCS#1 } } */
  private static byte[] wrap(byte[] pkcs1) {
    byte[] alg = { 0x02, 0x01, 0x00, 0x30, 0x0d, 0x06, 0x09, 0x2a, (byte) 0x86, 0x48, (byte) 0x86, (byte) 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00 };
    byte[] oct = tlv(0x04, pkcs1);
    byte[] body = new byte[alg.length + oct.length];
    System.arraycopy(alg, 0, body, 0, alg.length); System.arraycopy(oct, 0, body, alg.length, oct.length);
    return tlv(0x30, body);
  }
  private static byte[] tlv(int tag, byte[] v) {
    ByteArrayOutputStream o = new ByteArrayOutputStream(); o.write(tag);
    int n = v.length;
    if (n < 0x80) o.write(n);
    else { int k = n > 0xffffff ? 4 : n > 0xffff ? 3 : n > 0xff ? 2 : 1; o.write(0x80 | k); for (int s = (k - 1) * 8; s >= 0; s -= 8) o.write((n >> s) & 0xff); }
    o.write(v, 0, n); return o.toByteArray();
  }

  private static String b64(byte[] b) { return Base64.getUrlEncoder().withoutPadding().encodeToString(b); }
  /** Jeton signé pour l'application appId, valable une heure à partir de now (secondes). */
  static String jwt(String appId, PrivateKey k, long now) throws GeneralSecurityException {
    if (!appIdOk(appId)) throw new GeneralSecurityException("identifiant refusé");
    String h = b64(("{\"typ\":\"JWT\",\"alg\":\"RS256\",\"kid\":\"" + appId + "\"}").getBytes(StandardCharsets.UTF_8));
    String p = b64(("{\"iss\":\"enablebanking.com\",\"aud\":\"api.enablebanking.com\",\"iat\":" + now + ",\"exp\":" + (now + 3600) + "}").getBytes(StandardCharsets.UTF_8));
    Signature s = Signature.getInstance("SHA256withRSA"); s.initSign(k); s.update((h + "." + p).getBytes(StandardCharsets.UTF_8));
    return h + "." + p + "." + b64(s.sign());
  }

  /** Requête signée : { code HTTP, texte de la réponse }. Refusée hors de PATHS. */
  static String[] call(String appId, PrivateKey k, String method, String path, String body) throws Exception {
    if (!allowed(method, path)) throw new SecurityException("chemin refusé");
    HttpURLConnection c = (HttpURLConnection) new URL(base + path).openConnection();
    c.setConnectTimeout(15000); c.setReadTimeout(30000); c.setInstanceFollowRedirects(false); c.setRequestMethod(method);
    c.setRequestProperty("Authorization", "Bearer " + jwt(appId, k, System.currentTimeMillis() / 1000));
    c.setRequestProperty("Accept", "application/json");
    if (body != null && "POST".equals(method)) {
      c.setDoOutput(true); c.setRequestProperty("Content-Type", "application/json");
      try (OutputStream o = c.getOutputStream()) { o.write(body.getBytes(StandardCharsets.UTF_8)); }
    }
    int code = c.getResponseCode();
    InputStream in = code < 400 ? c.getInputStream() : c.getErrorStream();
    ByteArrayOutputStream bo = new ByteArrayOutputStream(); byte[] buf = new byte[8192]; int n, tot = 0;
    if (in != null) { while ((n = in.read(buf)) > 0 && tot < 4000000) { bo.write(buf, 0, n); tot += n; } in.close(); }
    return new String[] { String.valueOf(code), bo.toString("UTF-8") };
  }
}
