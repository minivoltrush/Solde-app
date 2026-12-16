package io.github.minivoltrush.solde;

import android.app.RemoteInput;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import org.json.JSONArray;
import org.json.JSONObject;

/* Saisie d'un solde depuis la notification du jour (réponse directe d'Android, aucune permission).
   Le montant tapé est mis en file ; l'app l'enregistre à sa prochaine ouverture (MainActivity.Bridge.replyPull, puis E.replyGroups et E.fromReply).
   La notification est aussitôt redessinée : le compte saisi est confirmé, les boutons des autres comptes restent. */
public class ReplyReceiver extends BroadcastReceiver {
  static final Object LOCK = new Object();

  @Override public void onReceive(Context c, Intent i) {
    Bundle r = RemoteInput.getResultsFromIntent(i);
    String id = i.getStringExtra("bank"), name = i.getStringExtra("name");
    CharSequence v = r == null ? null : r.getCharSequence(Notifs.KEY);
    if (id == null || v == null) return;
    long a = cents(v.toString());
    if (a == Long.MIN_VALUE) { Notifs.reshow(c, "« " + v.toString().trim() + " » : montant non compris. Exemple : 312,40", null); return; }
    if (!push(c, id, a, "n")) return;
    Notifs.reshow(c, null, new String[]{ id, name == null ? "" : name, Notifs.eur(a) });
  }

  /* « 1 243,18 », « 1243.18 », « 1.243,18 € », « -12,5 » → centimes ; Long.MIN_VALUE si ce n'est pas un montant.
     Même règle que parse() côté app (src/ui/socle/formats.js) pour les formes usuelles. */
  static long cents(String s) {
    String t = s.replaceAll("[\\s\\u00a0\\u202f€]", "").replace('−', '-');
    if (t.contains(",")) t = t.replace(".", "").replace(',', '.');
    if (!t.matches("-?\\d{1,9}(\\.\\d{1,2})?")) return Long.MIN_VALUE;
    return Math.round(Double.parseDouble(t) * 100);
  }

  /* ajoute un solde tapé hors de l'app à la file (src : "n" notification, "q" saisie rapide) */
  static boolean push(Context c, String id, long a, String src) {
    synchronized (LOCK) {
      SharedPreferences p = Notifs.prefs(c);
      try {
        JSONArray q = new JSONArray(p.getString("replies", "[]"));
        q.put(new JSONObject().put("id", id).put("a", a).put("t", System.currentTimeMillis()).put("s", src));
        p.edit().putString("replies", q.toString()).commit(); return true;
      } catch (Exception e) { return false; }
    }
  }

  /* file lue et vidée d'un coup (appelée par MainActivity.Bridge.replyPull) */
  static String pull(Context c) {
    synchronized (LOCK) { SharedPreferences p = Notifs.prefs(c); String q = p.getString("replies", "[]"); p.edit().putString("replies", "[]").commit(); return q; }
  }
}
