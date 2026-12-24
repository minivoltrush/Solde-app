package io.github.minivoltrush.solde;

import android.app.RemoteInput;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import org.json.JSONArray;
import org.json.JSONObject;

/* Saisie d'un solde, ou d'un achat avec la carte à débit différé, depuis la notification du jour (réponse directe d'Android, aucune permission).
   Le montant tapé est mis en file ; l'app l'enregistre à sa prochaine ouverture (MainActivity.Bridge.replyPull, puis E.replyGroups et E.fromReply).
   La notification est aussitôt redessinée : le compte saisi est confirmé, les boutons des autres comptes restent. */
public class ReplyReceiver extends BroadcastReceiver {
  static final Object LOCK = new Object();

  @Override public void onReceive(Context c, Intent i) {
    Bundle r = RemoteInput.getResultsFromIntent(i);
    String id = i.getStringExtra("bank"), name = i.getStringExtra("name");
    CharSequence v = r == null ? null : r.getCharSequence(Notifs.KEY);
    if (id == null || v == null) return;
    if ("card".equals(id)) {
      String[] p = achat(v.toString());
      if (p == null) { Notifs.reshow(c, "« " + v.toString().trim() + " » : montant non compris. Exemple : 12,50 Boulangerie", null); return; }
      if (push(c, id, Long.parseLong(p[0]), p[1], "n")) Notifs.reshow(c, null, new String[]{ id, p[1], Notifs.eur(Long.parseLong(p[0])) });
      return;
    }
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

  /* un achat tapé d'un trait, « 12,50 Boulangerie », « Boulangerie 12,50 » ou « 45 » → { centimes, lieu }, null sans montant. Plusieurs nombres
     (« 2 pains 3,20 ») : celui qui a des centimes, à défaut le premier. */
  static String[] achat(String s) {
    java.util.List<String> T = new java.util.ArrayList<>();
    for (String x : s.replace('\u00a0', ' ').replace('\u202f', ' ').replace('−', '-').replace("€", " ").trim().split("\\s+")) {
      int n = T.size(); /* « 1 243,18 » : l'espace des milliers */
      if (n > 0 && T.get(n - 1).matches("-?\\d{1,3}") && x.matches("\\d{3}([.,]\\d{1,2})?")) T.set(n - 1, T.get(n - 1) + x); else T.add(x);
    }
    int at = -1; for (int k = 0; k < T.size(); k++) if (T.get(k).matches("-?\\d{1,7}([.,]\\d{1,2})?") && (at < 0 || T.get(k).matches(".*[.,].*") && !T.get(at).matches(".*[.,].*"))) at = k;
    if (at < 0) return null; long a = cents(T.remove(at)); if (a == Long.MIN_VALUE || a == 0) return null;
    String l = String.join(" ", T).trim(); return new String[]{ String.valueOf(a), l.length() > 60 ? l.substring(0, 60) : l };
  }

  /* ajoute un solde (ou un achat, id "card", et son lieu l) tapé hors de l'app à la file (src : "n" notification, "q" saisie rapide) */
  static boolean push(Context c, String id, long a, String src) { return push(c, id, a, null, src); }
  static boolean push(Context c, String id, long a, String l, String src) {
    synchronized (LOCK) {
      SharedPreferences p = Notifs.prefs(c);
      try {
        JSONArray q = new JSONArray(p.getString("replies", "[]"));
        q.put(new JSONObject().put("id", id).put("a", a).put("l", l).put("t", System.currentTimeMillis()).put("s", src));
        p.edit().putString("replies", q.toString()).commit(); Volet.sync(c, false); return true;
      } catch (Exception e) { return false; }
    }
  }

  /* file lue et vidée d'un coup (appelée par MainActivity.Bridge.replyPull) */
  static String pull(Context c) {
    synchronized (LOCK) { SharedPreferences p = Notifs.prefs(c); String q = p.getString("replies", "[]"); p.edit().putString("replies", "[]").commit(); return q; }
  }
}
