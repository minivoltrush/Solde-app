package io.github.minivoltrush.solde;

import java.util.Arrays;
import java.util.List;

/* Accès à Internet : le seul endroit qui décide si une connexion a le droit de partir, et vers qui (reglages/acces-internet.js, page
   « Accès à Internet »). Java pur, sans Android : testé sur la JVM par test/acces.js ; Net.java le branche sur le téléphone.
   Règle : toute connexion de l'app passe par Net.ouvrir ou, pour ce qui n'est pas une adresse (ZebraDex, fichier de Drive, copie d'Android),
   par Net.ok. Le Miroir vers le PC n'en dépend pas : il ne sort pas du réseau local.
   L'état : « tout » (tout est coupé), « attend » (première ouverture : rien ne part avant le choix), puis les services coupés un par un,
   séparés par des virgules. Vide : tout est permis, comme avant la 4.4.4. */
final class Acces {
  private Acces() {}
  /* cours : Yahoo ; change : BCE (Frankfurter) et ISIN (OpenFIGI) ; maj : GitHub ; insee ; logos ; claude : Anthropic ; zebra : ZebraDex ;
     banque : Enable Banking ; drive : le fichier de sauvegardes ; copie : la sauvegarde automatique d'Android */
  static final List<String> SERVICES = Arrays.asList("cours", "change", "maj", "insee", "logos", "claude", "zebra", "banque", "drive", "copie");
  static final String[][] ADRESSES = {
    { "https://query1.finance.yahoo.com/", "cours" }, { "https://query2.finance.yahoo.com/", "cours" },
    { "https://api.frankfurter.dev/", "change" }, { "https://api.openfigi.com/", "change" },
    { "https://api.github.com/repos/minivoltrush/", "maj" }, { "https://bdm.insee.fr/", "insee" }, { "https://api.anthropic.com/", "claude" } };

  /** absents de la copie du Play Store : lui seul met l'app à jour, et les collections viennent d'un autre site (BuildConfig.PLAY ; PL_OFF, socle/acces.js) */
  static final List<String> HORS_PLAY = Arrays.asList("maj", "zebra");

  /** le service d'une adresse demandée par la page, ou null si elle n'est pas dans la liste (jamais permise) */
  static String service(String url) { if (url != null) for (String[] a : ADRESSES) if (url.startsWith(a[0])) return a[1]; return null; }

  static boolean permis(String etat, String service) {
    if (service == null || !SERVICES.contains(service)) return false;
    if (etat == null || etat.isEmpty()) return true;
    List<String> l = Arrays.asList(etat.split(","));
    return !l.contains("tout") && !l.contains("attend") && !l.contains(service);
  }

  /** l'état demandé par la page, réduit aux mots connus : un mot inconnu n'ouvre ni ne coupe rien */
  static String propre(String etat) {
    StringBuilder b = new StringBuilder();
    if (etat != null) for (String m : etat.split(",")) if (m.equals("tout") || m.equals("attend") || SERVICES.contains(m)) { if (b.length() > 0) b.append(','); b.append(m); }
    return b.toString();
  }
}
