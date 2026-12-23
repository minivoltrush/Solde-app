package io.github.minivoltrush.solde;
import java.io.*; import java.nio.charset.StandardCharsets; import java.nio.file.*; import java.time.LocalDate; import java.util.*;
/* Banc de Sauvegarde.java, lancé par test/sauvegarde.js */
public class Banc {
  static int n = 0, ko = 0;
  static void ok(boolean c, String m) { n++; if (!c) { ko++; System.out.println("ÉCHEC : " + m); } }
  static String err(Run r) { try { r.go(); return ""; } catch (Sauvegarde.CodeFaux e) { return "code"; } catch (Exception e) { return "autre"; } }
  interface Run { void go() throws Exception; }
  public static void main(String[] a) throws Exception {
    File d = new File(a[0]); String J1 = "{\"app\":\"solde\",\"n\":\"é € \\n <b>\"}";
    TreeMap<String, String> m = new TreeMap<>(); m.put("2026-12-22", "{\"v\":1}"); m.put("2026-12-23", J1);
    byte[] sel = Sauvegarde.sel(), k = Sauvegarde.cle("café 12", sel, 2000);
    String clair = new String(Sauvegarde.ecrire(m, null, null, 0), StandardCharsets.UTF_8), code = new String(Sauvegarde.ecrire(m, k, sel, 2000), StandardCharsets.UTF_8);
    ok(!Sauvegarde.aUnCode(clair) && Sauvegarde.aUnCode(code), "avec ou sans code"); ok(Sauvegarde.lire(clair, "").equals(m), "aller-retour sans code"); ok(Sauvegarde.lire(code, "café 12").equals(m), "aller-retour avec code");
    ok(Sauvegarde.lire(code + "reste d'une ancienne version plus longue\nencore", "café 12").equals(m), "fin d'un ancien fichier ignorée");
    ok(err(() -> Sauvegarde.lire(code, "cafe 12")).equals("code") && err(() -> Sauvegarde.lire(code, "")).equals("code"), "mauvais code refusé");
    ok(err(() -> Sauvegarde.lire(code.replace(" 2000 ", " 2001 "), "café 12")).equals("code"), "première ligne modifiée refusée");
    ok(err(() -> Sauvegarde.lire(code.substring(0, code.length() - 9), "café 12")).equals("autre"), "fichier coupé refusé"); ok(err(() -> Sauvegarde.lire("{\"app\":1}\nx\n", "")).equals("autre") && err(() -> Sauvegarde.lire("", "")).equals("autre"), "autre fichier refusé");
    ok(!code.equals(new String(Sauvegarde.ecrire(m, k, sel, 2000), StandardCharsets.UTF_8)), "deux écritures, deux chiffrés"); ok(!code.contains("solde\"") && code.split("\n").length == 2, "rien de lisible");
    /* 200 jours d'affilée : 7 dernières, puis une par semaine sur 8 semaines */
    LocalDate t = LocalDate.parse("2026-12-23"); TreeMap<String, String> r = null; int max = 0; for (int i = 200; i >= 0; i--) { r = Sauvegarde.ajouter(d, t.minusDays(i).toString(), "{\"i\":" + i + "}"); max = Math.max(max, r.size()); }
    List<String> L = new ArrayList<>(r.keySet()); ok(max == 15 && L.size() == 15, "15 copies au plus : " + max); ok(L.get(14).equals("2026-12-23") && L.get(8).equals("2026-12-17"), "les 7 dernières : " + L);
    boolean semaines = true; for (int i = 1; i < 8; i++) { long e = LocalDate.parse(L.get(i)).toEpochDay() - LocalDate.parse(L.get(i - 1)).toEpochDay(); if (e < 1 || e > 7) semaines = false; } ok(semaines, "une par semaine avant : " + L); ok(LocalDate.parse(L.get(0)).isBefore(t.minusDays(50)), "deux mois couverts : " + L.get(0));
    r = Sauvegarde.ajouter(d, "2026-12-23", "{\"i\":99}"); ok(r.size() == 15 && r.get("2026-12-23").equals("{\"i\":99}"), "le même jour remplace"); ok(new File(d, "tmp").exists() == false && d.listFiles().length == 15, "dossier net");
    ok(err(() -> Sauvegarde.ajouter(d, "../x", "{}")).equals("autre"), "jour invalide refusé"); Sauvegarde.vider(d); ok(d.listFiles().length == 0, "vidé");
    System.out.println(ko == 0 ? "SAUVEGARDE : tout va bien (" + n + " vérifications)" : "SAUVEGARDE : " + ko + " échec(s)"); System.exit(ko == 0 ? 0 : 1);
  }
}
