package io.github.minivoltrush.solde;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONObject;

/* Accès à Internet, côté téléphone : garde l'état choisi (hors de S : il ne suit ni une sauvegarde ni le PC), ouvre les connexions permises et
   note l'heure de la dernière, service par service. La règle est dans Acces.java. */
final class Net {
  private Net() {}
  private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("acces_internet", Context.MODE_PRIVATE); }
  static boolean ok(Context c, String service) { return !(BuildConfig.PLAY && Acces.HORS_PLAY.contains(service)) && Acces.permis(prefs(c).getString("etat", ""), service); }
  /** une connexion qui part : son heure, pour « Dernier contact » */
  static void note(Context c, String service) { prefs(c).edit().putLong("vu_" + service, System.currentTimeMillis()).apply(); }
  /** ouvre une adresse au nom d'un service ; refuse si l'accès est coupé */
  static HttpURLConnection ouvrir(Context c, String url, String service) throws IOException {
    if (!ok(c, service)) throw new SecurityException("accès coupé");
    note(c, service); return (HttpURLConnection) new URL(url).openConnection();
  }
  /** { set : un choix a déjà été fait, etat, at : quand, vu : { service : dernière connexion (ms) } } */
  static String lire(Context c) {
    try {
      SharedPreferences p = prefs(c); JSONObject vu = new JSONObject(); for (String s : Acces.SERVICES) if (p.contains("vu_" + s)) vu.put(s, p.getLong("vu_" + s, 0));
      return new JSONObject().put("set", p.contains("etat")).put("etat", p.getString("etat", "")).put("at", p.getLong("at", 0)).put("vu", vu).toString();
    } catch (Exception e) { return "{}"; }
  }
  static void ecrire(Context c, String etat) { prefs(c).edit().putString("etat", Acces.propre(etat)).putLong("at", System.currentTimeMillis()).commit(); }
}
