package io.github.minivoltrush.solde;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;

/* Banc d'essai d'EnableBanking.java (test/enable-banking.js) : une commande par ligne, une ligne en réponse (texte en Base64). */
public class Banc {
  static String b64(String s) { return java.util.Base64.getEncoder().encodeToString(s.getBytes(StandardCharsets.UTF_8)); }
  static String un(String s) { return new String(java.util.Base64.getDecoder().decode(s), StandardCharsets.UTF_8); }
  public static void main(String[] a) throws Exception {
    BufferedReader in = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
    for (String l; (l = in.readLine()) != null; ) {
      String[] p = l.split(" ", -1); String out;
      try {
        switch (p[0]) {
          case "base": EnableBanking.base = p[1]; out = "ok"; break;
          case "allowed": out = String.valueOf(EnableBanking.allowed(p[1], un(p[2]))); break;
          case "appid": out = String.valueOf(EnableBanking.appIdOk(un(p[1]))); break;
          case "key": EnableBanking.key(new String(Files.readAllBytes(Paths.get(p[1])), StandardCharsets.UTF_8)); out = "ok"; break;
          case "keytext": EnableBanking.key(un(p[1])); out = "ok"; break;
          case "jwt": out = EnableBanking.jwt(p[2], EnableBanking.key(new String(Files.readAllBytes(Paths.get(p[1])), StandardCharsets.UTF_8)), Long.parseLong(p[3])); break;
          case "call": { String[] r = EnableBanking.call(p[2], EnableBanking.key(new String(Files.readAllBytes(Paths.get(p[1])), StandardCharsets.UTF_8)), p[3], un(p[4]), p.length > 5 && !p[5].isEmpty() ? un(p[5]) : null); out = r[0] + " " + b64(r[1]); break; }
          default: out = "?";
        }
      } catch (Exception e) { out = "erreur " + b64(e.getClass().getSimpleName() + ": " + e.getMessage()); }
      System.out.println(out); System.out.flush();
    }
  }
}
