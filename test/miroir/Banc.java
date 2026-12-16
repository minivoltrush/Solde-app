package io.github.minivoltrush.solde;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.PrintStream;
import java.net.InetAddress;
import java.util.Base64;

/* Banc d'essai de Miroir.java sur la JVM, piloté par test/miroir.js : une commande par ligne sur l'entrée,
   une ligne en réponse (l'état du miroir, la clé gardée, les données reçues du PC en base64 ou le verdict « local »). */
public class Banc {
  public static void main(String[] a) throws Exception {
    Miroir.PORT = Integer.parseInt(a[0]); Miroir.ATTENTE = Long.parseLong(a[1]); Miroir.APPAIRAGE = Long.parseLong(a[2]);
    final byte[][] gardee = { null };
    final int[] recus = { 0 }, appaires = { 0 };
    Miroir m = new Miroir(new Miroir.Hote() { public void cle(byte[] k) { gardee[0] = k; } public void recu() { recus[0]++; } public void appaire() { appaires[0]++; } }, null);
    BufferedReader in = new BufferedReader(new InputStreamReader(System.in, "UTF-8"));
    PrintStream out = new PrintStream(System.out, true, "UTF-8");
    String l;
    while ((l = in.readLine()) != null) {
      String[] p = l.split(" ", 2);
      String r = null;
      switch (p[0]) {
        case "state": break;
        case "start": m.demarrer(); break;
        case "stop": m.arreter(); break;
        case "pair": m.appairer(); break;
        case "unpair": m.finAppairage(); break;
        case "data": m.donnees(new String(Base64.getDecoder().decode(p[1]), "UTF-8")); break;
        case "forget": m.oublier(); break;
        case "key": r = gardee[0] == null ? "null" : Miroir.hex(gardee[0]); break;
        case "take": r = Base64.getEncoder().encodeToString(m.prendre().getBytes("UTF-8")); break;
        case "recus": r = String.valueOf(recus[0]); break;
        case "appaires": r = String.valueOf(appaires[0]); break;
        case "ouvert": r = String.valueOf(m.ouvert()); break;
        case "max": Miroir.ENVOI_MAX = Integer.parseInt(p[1]); break;
        case "local": r = String.valueOf(Miroir.local(InetAddress.getByName(p[1]))); break;
        default: r = "?";
      }
      out.println(r != null ? r : m.etat(true));
    }
  }
}
