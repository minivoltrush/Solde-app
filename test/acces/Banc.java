package io.github.minivoltrush.solde;

import java.io.BufferedReader;
import java.io.InputStreamReader;

/* Banc d'essai d'Acces.java sur la JVM (test/acces.js) : une question par ligne, champs séparés par une tabulation.
   « p état service » : permis ? « a adresse » : son service ; « e état » : l'état une fois nettoyé ; « l » : les services et les adresses. */
public class Banc {
  public static void main(String[] x) throws Exception {
    BufferedReader in = new BufferedReader(new InputStreamReader(System.in, "UTF-8")); StringBuilder out = new StringBuilder(); String l;
    while ((l = in.readLine()) != null) {
      String[] p = l.split("\t", -1); String r;
      if (p[0].equals("p")) r = Acces.permis(p[1], p[2]) ? "1" : "0"; else if (p[0].equals("a")) r = String.valueOf(Acces.service(p[1])); else if (p[0].equals("e")) r = Acces.propre(p[1]);
      else { StringBuilder b = new StringBuilder(String.join(",", Acces.SERVICES)); for (String[] a : Acces.ADRESSES) b.append(' ').append(a[0]).append('=').append(a[1]); r = b.toString(); }
      out.append(r).append('\n');
    }
    System.out.print(out);
  }
}
