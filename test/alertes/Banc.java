package io.github.minivoltrush.solde;

import java.io.BufferedReader;
import java.io.InputStreamReader;

/* Banc d'essai d'Alertes.java sur la JVM (test/alertes.js) : une alerte par ligne, « côté prix unefois déjà cours cours… » (déjà : le cours
   d'avant le premier était-il passé ?) ; en réponse, les rangs des cours où elle sonne. */
public class Banc {
  public static void main(String[] a) throws Exception {
    BufferedReader in = new BufferedReader(new InputStreamReader(System.in, "UTF-8")); StringBuilder out = new StringBuilder(); String l;
    while ((l = in.readLine()) != null) {
      String[] p = l.split(" "); Alertes.Etat e = new Alertes.Etat(); e.in = "1".equals(p[3]); StringBuilder r = new StringBuilder();
      for (int k = 4; k < p.length; k++) {
        double px = Double.parseDouble(p[k]); if (!Alertes.controle(e, p[0], Double.parseDouble(p[1]), px, "1".equals(p[2]), "j" + (k - 4))) continue;
        if (!("j" + (k - 4)).equals(e.d) || e.p != px) throw new Exception("la dernière sonnerie n'est pas gardée"); r.append(r.length() > 0 ? "," : "").append(k - 4);
      }
      out.append(r.length() > 0 ? r : "-").append("\n");
    }
    System.out.print(out);
  }
}
