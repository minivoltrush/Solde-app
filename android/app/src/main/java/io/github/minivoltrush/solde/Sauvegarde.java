package io.github.minivoltrush.solde;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.SecureRandom;
import java.util.*;
import java.util.zip.*;
import javax.crypto.Cipher;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.*;

/* Sauvegardes gardées hors du téléphone (Google Drive, ou tout emplacement choisi dans le sélecteur d'Android) : un seul fichier, qui contient
   les dernières copies. Java pur, sans Android : testé sur la JVM par test/sauvegarde.js. Le lien avec Drive est dans MainActivity (bk…).

   Le fichier : deux lignes de texte.
     SOLDE-COPIES 1 <sel> <tours> <iv>   (« - » aux trois quand il n'y a pas de code)
     <base64 du contenu>
   Le contenu, compressé (gzip) : pour chaque copie, une ligne « AAAA-MM-JJ », puis une ligne, les données de l'app en JSON.
   Avec un code : clé PBKDF2-HMAC-SHA256, contenu en AES-256-GCM, la première ligne authentifiée avec lui.
   Seules les deux premières lignes sont lues : un emplacement qui ne raccourcit pas le fichier en l'écrasant laisse une fin sans effet. */
final class Sauvegarde {
  static final String TETE = "SOLDE-COPIES 1 ";
  static final int TOURS = 210000, JOURS = 7, SEMAINES = 8;
  private Sauvegarde() {}

  /* le code ne va pas avec le fichier, ou le fichier est abîmé */
  static final class CodeFaux extends Exception { CodeFaux() { super("code"); } }

  static byte[] sel() { byte[] b = new byte[16]; new SecureRandom().nextBytes(b); return b; }
  static byte[] cle(String code, byte[] sel, int tours) throws Exception {
    return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(new PBEKeySpec(code.toCharArray(), sel, tours, 256)).getEncoded();
  }
  private static String b64(byte[] b) { return Base64.getEncoder().encodeToString(b); }

  /* ---------- le fichier ---------- */
  static byte[] ecrire(SortedMap<String, String> copies, byte[] cle, byte[] sel, int tours) throws Exception {
    ByteArrayOutputStream bo = new ByteArrayOutputStream();
    try (Writer w = new OutputStreamWriter(new GZIPOutputStream(bo), StandardCharsets.UTF_8)) {
      for (Map.Entry<String, String> e : copies.entrySet()) { w.write(e.getKey()); w.write('\n'); w.write(e.getValue().replace('\n', ' ').replace('\r', ' ')); w.write('\n'); }
    }
    byte[] data = bo.toByteArray(); String tete = TETE + "- - -";
    if (cle != null) {
      byte[] iv = new byte[12]; new SecureRandom().nextBytes(iv); tete = TETE + b64(sel) + " " + tours + " " + b64(iv);
      Cipher c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(cle, "AES"), new GCMParameterSpec(128, iv)); c.updateAAD(tete.getBytes(StandardCharsets.UTF_8)); data = c.doFinal(data);
    }
    return (tete + "\n" + b64(data) + "\n").getBytes(StandardCharsets.UTF_8);
  }
  static boolean aUnCode(String texte) { String[] p = tete(texte); return p != null && !"-".equals(p[2]); }
  private static String[] tete(String texte) { if (texte == null || !texte.startsWith(TETE)) return null; int n = texte.indexOf('\n'); if (n < 0) return null; String[] p = texte.substring(0, n).trim().split(" "); return p.length == 5 ? p : null; }
  static TreeMap<String, String> lire(String texte, String code) throws Exception {
    String[] p = tete(texte); if (p == null) throw new IOException("format");
    int a = texte.indexOf('\n') + 1, b = texte.indexOf('\n', a); if (b < 0) throw new IOException("incomplet");
    byte[] data; try { data = Base64.getDecoder().decode(texte.substring(a, b).trim()); } catch (IllegalArgumentException e) { throw new IOException("format"); }
    if (!"-".equals(p[2])) {
      int tours = Integer.parseInt(p[3]); if (tours < 1000 || tours > 5000000) throw new IOException("format");
      Cipher c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(cle(code == null || code.isEmpty() ? " " : code, Base64.getDecoder().decode(p[2]), tours), "AES"), new GCMParameterSpec(128, Base64.getDecoder().decode(p[4])));
      c.updateAAD(texte.substring(0, a - 1).trim().getBytes(StandardCharsets.UTF_8));
      try { data = c.doFinal(data); } catch (javax.crypto.AEADBadTagException e) { throw new CodeFaux(); }
    }
    TreeMap<String, String> m = new TreeMap<>(); long lu = 0;
    try (BufferedReader r = new BufferedReader(new InputStreamReader(new GZIPInputStream(new ByteArrayInputStream(data)), StandardCharsets.UTF_8))) {
      String j, s; while ((j = r.readLine()) != null && (s = r.readLine()) != null) { if (!jour(j)) throw new IOException("format"); lu += s.length(); if (lu > 200000000L) throw new IOException("taille"); m.put(j, s); }
    }
    if (m.isEmpty()) throw new IOException("vide");
    return m;
  }

  /* ---------- les copies, gardées dans le dossier privé de l'app avant de partir ensemble ---------- */
  static boolean jour(String j) { return j != null && j.matches("\\d{4}-\\d{2}-\\d{2}"); }
  /* celles qu'on garde : les 7 dernières, puis la dernière de chaque semaine (lundi) sur les 8 semaines d'avant */
  static TreeSet<String> gardees(Collection<String> jours) {
    TreeSet<String> out = new TreeSet<>(); Set<Long> sem = new HashSet<>(); int n = 0;
    for (String j : new TreeSet<>(jours).descendingSet()) {
      if (n < JOURS) { out.add(j); n++; continue; }
      long s = Math.floorDiv(java.time.LocalDate.parse(j).toEpochDay() + 3, 7L); if (sem.size() < SEMAINES && sem.add(s)) out.add(j);
    }
    return out;
  }
  static TreeMap<String, String> dossier(File d) throws IOException {
    TreeMap<String, String> m = new TreeMap<>(); File[] L = d.listFiles(); if (L == null) return m;
    for (File f : L) { String j = f.getName().replace(".json", ""); if (f.getName().endsWith(".json") && jour(j)) m.put(j, new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8)); }
    return m;
  }
  /* ajoute (ou remplace) la copie du jour, retire celles qu'on ne garde plus, rend le tout */
  static TreeMap<String, String> ajouter(File d, String jour, String json) throws IOException {
    if (!jour(jour)) throw new IOException("jour"); d.mkdirs();
    File tmp = new File(d, "tmp"); Files.write(tmp.toPath(), json.getBytes(StandardCharsets.UTF_8)); Files.move(tmp.toPath(), new File(d, jour + ".json").toPath(), StandardCopyOption.REPLACE_EXISTING);
    TreeMap<String, String> m = dossier(d); TreeSet<String> g = gardees(m.keySet());
    for (String j : new ArrayList<>(m.keySet())) if (!g.contains(j)) { m.remove(j); new File(d, j + ".json").delete(); }
    return m;
  }
  static void vider(File d) { File[] L = d.listFiles(); if (L != null) for (File f : L) f.delete(); }
}
